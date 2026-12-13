import type { Source } from '../../src/shared/types';
import type { Env } from './env';

const GITHUB_COMMIT_LIMIT = 20;
const encoder = new TextEncoder();

export async function verifyHmac(secret: string, body: string, header: string | null): Promise<boolean> {
  if (!header?.startsWith('sha256=')) return false;
  const hex = header.slice('sha256='.length);
  if (!/^[0-9a-f]{64}$/.test(hex)) return false;
  const expected = new Uint8Array(hex.match(/../g)!.map((b) => parseInt(b, 16)));
  const key = await crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, [
    'verify',
  ]);
  return crypto.subtle.verify('HMAC', key, expected, encoder.encode(body));
}

interface PushPayload {
  ref?: string;
  repository?: { full_name?: string; default_branch?: string };
  commits?: { added?: string[]; modified?: string[]; removed?: string[] }[];
}

export async function dispatchWorkflow(env: Env, force: boolean, fetchFn: typeof fetch = fetch): Promise<void> {
  const body: Record<string, unknown> = { event_type: 'pack-updated' };
  if (force) body.client_payload = { force: true };
  const response = await fetchFn(`https://api.github.com/repos/${env.INDEX_REPO}/dispatches`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${env.GITHUB_TOKEN}`,
      Accept: 'application/vnd.github+json',
      'User-Agent': 'modpack-index',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });
  if (!response.ok) throw new Error(`dispatch failed with ${response.status}`);
}

export async function handleHook(
  req: Request,
  env: Env,
  loadSources: () => Promise<Source[]>,
  fetchFn: typeof fetch = fetch,
): Promise<Response> {
  const body = await req.text();
  if (!(await verifyHmac(env.WEBHOOK_SECRET, body, req.headers.get('X-Hub-Signature-256')))) {
    return new Response('invalid signature', { status: 401 });
  }
  if (req.headers.get('X-GitHub-Event') !== 'push') return new Response('ignored', { status: 202 });

  let payload: PushPayload;
  try {
    payload = JSON.parse(body) as PushPayload;
  } catch {
    return new Response('invalid payload', { status: 400 });
  }
  const repo = payload.repository?.full_name?.toLowerCase();
  const source = (await loadSources()).find((s) => s.repo.toLowerCase() === repo);
  const branch = source?.branch ?? payload.repository?.default_branch;
  const commits = payload.commits ?? [];
  const truncated = commits.length >= GITHUB_COMMIT_LIMIT;
  const touchesPack = commits.some((c) =>
    [...(c.added ?? []), ...(c.modified ?? []), ...(c.removed ?? [])].includes('pack.toml'),
  );
  if (!source || payload.ref !== `refs/heads/${branch}` || !(touchesPack || truncated)) return new Response('ignored', { status: 202 });

  await dispatchWorkflow(env, false, fetchFn);
  return new Response('dispatched', { status: 202 });
}
