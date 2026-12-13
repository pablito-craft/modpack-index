import type { Source } from '../../src/shared/types';
import type { Env } from './env';
import { HttpError } from './errors';

const encoder = new TextEncoder();

function toBase64(text: string): string {
  let binary = '';
  for (const byte of encoder.encode(text)) binary += String.fromCharCode(byte);
  return btoa(binary);
}

function fromBase64(value: string): string {
  const binary = atob(value.replace(/\s/g, ''));
  return new TextDecoder().decode(Uint8Array.from(binary, (c) => c.charCodeAt(0)));
}

function headers(env: Env): Record<string, string> {
  return {
    Authorization: `Bearer ${env.GITHUB_TOKEN}`,
    Accept: 'application/vnd.github+json',
    'User-Agent': 'modpack-index',
  };
}

export async function readSources(env: Env, fetchFn: typeof fetch = fetch): Promise<{ list: Source[]; sha: string }> {
  const response = await fetchFn(`https://api.github.com/repos/${env.INDEX_REPO}/contents/sources.json?ref=main`, {
    headers: headers(env),
  });
  if (!response.ok) throw new HttpError(502, 'Unable to read sources.json');
  const data = (await response.json()) as { sha: string; content: string };
  return { list: JSON.parse(fromBase64(data.content)) as Source[], sha: data.sha };
}

export async function updateSources(
  env: Env,
  actorEmail: string,
  mutate: (list: Source[]) => Source[],
  message: string,
  fetchFn: typeof fetch = fetch,
): Promise<void> {
  for (let attempt = 1; attempt <= 2; attempt++) {
    const { list, sha } = await readSources(env, fetchFn);
    const next = mutate(list);
    const response = await fetchFn(`https://api.github.com/repos/${env.INDEX_REPO}/contents/sources.json`, {
      method: 'PUT',
      headers: { ...headers(env), 'Content-Type': 'application/json' },
      body: JSON.stringify({
        message: `${message}\n\nRequested-by: ${actorEmail}`,
        content: toBase64(`${JSON.stringify(next, null, 2)}\n`),
        sha,
        branch: 'main',
      }),
    });
    if (response.ok) return;
    if ((response.status === 409 || response.status === 422) && attempt === 1) continue;
    if (response.status === 409 || response.status === 422) throw new HttpError(409, 'sources.json changed, try again');
    throw new HttpError(502, `GitHub rejected the commit (${response.status})`);
  }
}
