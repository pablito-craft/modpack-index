import { beforeEach, describe, expect, it } from 'vitest';
import { clearJwksCache, verifyAccessJwt } from '../src/access';
import { makeEnv, makeKeyPair, signJwt } from './helpers';

const now = Math.floor(Date.now() / 1000);
const claims = (over: Record<string, unknown> = {}) => ({
  aud: ['aud-123'],
  email: 'User@Example.com',
  exp: now + 600,
  iss: 'https://team.cloudflareaccess.com',
  ...over,
});

async function setup() {
  const { privateKey, jwk } = await makeKeyPair();
  const fetchFn = (async () => Response.json({ keys: [jwk] })) as typeof fetch;
  const request = async (token: string) =>
    new Request('https://x/api/me', { headers: { 'Cf-Access-Jwt-Assertion': token } });
  return { privateKey, fetchFn, request };
}

beforeEach(() => clearJwksCache());

describe('verifyAccessJwt', () => {
  it('returns the lowercased email of a valid token', async () => {
    const { privateKey, fetchFn, request } = await setup();
    const token = await signJwt(privateKey, claims());
    expect(await verifyAccessJwt(await request(token), makeEnv(), fetchFn)).toEqual({ email: 'user@example.com' });
  });

  it('rejects a wrong audience', async () => {
    const { privateKey, fetchFn, request } = await setup();
    const token = await signJwt(privateKey, claims({ aud: ['other'] }));
    await expect(verifyAccessJwt(await request(token), makeEnv(), fetchFn)).rejects.toMatchObject({ status: 401 });
  });

  it('rejects an expired token', async () => {
    const { privateKey, fetchFn, request } = await setup();
    const token = await signJwt(privateKey, claims({ exp: now - 10 }));
    await expect(verifyAccessJwt(await request(token), makeEnv(), fetchFn)).rejects.toMatchObject({ status: 401 });
  });

  it('rejects a wrong issuer', async () => {
    const { privateKey, fetchFn, request } = await setup();
    const token = await signJwt(privateKey, claims({ iss: 'https://evil.example.com' }));
    await expect(verifyAccessJwt(await request(token), makeEnv(), fetchFn)).rejects.toMatchObject({ status: 401 });
  });

  it('rejects a token signed by another key', async () => {
    const { fetchFn, request } = await setup();
    const other = await makeKeyPair();
    const token = await signJwt(other.privateKey, claims());
    await expect(verifyAccessJwt(await request(token), makeEnv(), fetchFn)).rejects.toMatchObject({ status: 401 });
  });

  it('rejects a missing header and an unsupported algorithm', async () => {
    const { privateKey, fetchFn } = await setup();
    await expect(verifyAccessJwt(new Request('https://x/'), makeEnv(), fetchFn)).rejects.toMatchObject({ status: 401 });
    const none = await signJwt(privateKey, claims(), { alg: 'none', kid: 'k1' });
    const req = new Request('https://x/', { headers: { 'Cf-Access-Jwt-Assertion': none } });
    await expect(verifyAccessJwt(req, makeEnv(), fetchFn)).rejects.toMatchObject({ status: 401 });
  });
});
