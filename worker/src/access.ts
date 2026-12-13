import type { Env } from './env';
import { HttpError } from './errors';

interface Jwk extends JsonWebKey {
  kid?: string;
}

const JWKS_TTL_MS = 10 * 60 * 1000;
const jwksCache = new Map<string, { keys: Jwk[]; expires: number }>();

export function clearJwksCache(): void {
  jwksCache.clear();
}

async function getKeys(domain: string, fetchFn: typeof fetch, refresh = false): Promise<Jwk[]> {
  const cached = jwksCache.get(domain);
  if (!refresh && cached && cached.expires > Date.now()) return cached.keys;
  const response = await fetchFn(`https://${domain}/cdn-cgi/access/certs`);
  if (!response.ok) throw new HttpError(401, 'Unable to load Access keys');
  const { keys } = (await response.json()) as { keys: Jwk[] };
  jwksCache.set(domain, { keys, expires: Date.now() + JWKS_TTL_MS });
  return keys;
}

const decoder = new TextDecoder();
function fromB64url(value: string): Uint8Array<ArrayBuffer> {
  const padded = value.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(value.length / 4) * 4, '=');
  return Uint8Array.from(atob(padded), (c) => c.charCodeAt(0));
}

export async function verifyAccessJwt(
  req: Request,
  env: Env,
  fetchFn: typeof fetch = fetch,
): Promise<{ email: string }> {
  const token = req.headers.get('Cf-Access-Jwt-Assertion');
  if (!token) throw new HttpError(401, 'Missing Access token');
  const parts = token.split('.');
  if (parts.length !== 3) throw new HttpError(401, 'Malformed token');
  const [rawHeader, rawClaims, rawSignature] = parts as [string, string, string];

  try {
    const header = JSON.parse(decoder.decode(fromB64url(rawHeader))) as { alg?: string; kid?: string };
    if (header.alg !== 'RS256') throw new HttpError(401, 'Unsupported algorithm');
    let jwk = (await getKeys(env.ACCESS_TEAM_DOMAIN, fetchFn)).find((k) => k.kid === header.kid);
    if (!jwk) jwk = (await getKeys(env.ACCESS_TEAM_DOMAIN, fetchFn, true)).find((k) => k.kid === header.kid);
    if (!jwk) throw new HttpError(401, 'Unknown signing key');
    const key = await crypto.subtle.importKey('jwk', jwk, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, [
      'verify',
    ]);
    const valid = await crypto.subtle.verify(
      'RSASSA-PKCS1-v1_5',
      key,
      fromB64url(rawSignature),
      new TextEncoder().encode(`${rawHeader}.${rawClaims}`),
    );
    if (!valid) throw new HttpError(401, 'Invalid signature');

    const claims = JSON.parse(decoder.decode(fromB64url(rawClaims))) as {
      aud?: string | string[];
      exp?: number;
      nbf?: number;
      iss?: string;
      email?: string;
    };
    const audiences = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
    if (!audiences.includes(env.ACCESS_AUD)) throw new HttpError(401, 'Wrong audience');
    if (claims.iss !== `https://${env.ACCESS_TEAM_DOMAIN}`) throw new HttpError(401, 'Wrong issuer');
    if (typeof claims.exp !== 'number' || claims.exp * 1000 <= Date.now()) throw new HttpError(401, 'Token expired');
    if (typeof claims.nbf === 'number' && claims.nbf * 1000 > Date.now()) throw new HttpError(401, 'Token not valid yet');
    if (typeof claims.email !== 'string' || !claims.email) throw new HttpError(401, 'Token has no email');
    return { email: claims.email.toLowerCase() };
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw new HttpError(401, 'Invalid token');
  }
}
