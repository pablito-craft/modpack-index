import { describe, expect, it } from 'vitest';
import { handleHook, verifyHmac } from '../src/hook';
import { hmacHeader, makeEnv } from './helpers';

const sources = [{ repo: 'pablito-craft/pablito-reborn' }];

async function post(payload: unknown, opts: { event?: string; secret?: string; fetchFn?: typeof fetch; loader?: () => Promise<{ repo: string; branch?: string }[]> } = {}) {
  const body = JSON.stringify(payload);
  const req = new Request('https://x/hook', {
    method: 'POST',
    body,
    headers: {
      'X-GitHub-Event': opts.event ?? 'push',
      'X-Hub-Signature-256': await hmacHeader(opts.secret ?? 'secret', body),
    },
  });
  const calls: { url: string; body: string }[] = [];
  const fetchFn =
    opts.fetchFn ??
    ((async (url: string, init?: RequestInit) => {
      calls.push({ url: String(url), body: String(init?.body) });
      return new Response(null, { status: 204 });
    }) as typeof fetch);
  const res = await handleHook(req, makeEnv(), opts.loader ?? (async () => sources), fetchFn);
  return { res, calls };
}

const push = (files: string[], repo = 'pablito-craft/pablito-reborn', ref = 'refs/heads/main') => ({
  ref,
  repository: { full_name: repo, default_branch: 'main' },
  commits: [{ added: [], removed: [], modified: files }],
});

describe('verifyHmac', () => {
  it('accepts a valid signature and rejects invalid or missing ones', async () => {
    const good = await hmacHeader('secret', 'body');
    expect(await verifyHmac('secret', 'body', good)).toBe(true);
    expect(await verifyHmac('secret', 'body', await hmacHeader('other', 'body'))).toBe(false);
    expect(await verifyHmac('secret', 'body', null)).toBe(false);
    expect(await verifyHmac('secret', 'body', 'sha256=zz')).toBe(false);
  });
});

describe('handleHook', () => {
  it('rejects a bad signature with 401', async () => {
    const { res, calls } = await post(push(['pack.toml']), { secret: 'wrong' });
    expect(res.status).toBe(401);
    expect(calls).toEqual([]);
  });

  it('ignores pushes that do not touch pack.toml', async () => {
    const { res, calls } = await post(push(['mods/x.pw.toml']));
    expect(res.status).toBe(202);
    expect(calls).toEqual([]);
  });

  it('ignores repositories that are not in sources.json', async () => {
    const { res, calls } = await post(push(['pack.toml'], 'someone/else'));
    expect(res.status).toBe(202);
    expect(calls).toEqual([]);
  });

  it('ignores pushes to other branches and non-push events', async () => {
    expect((await post(push(['pack.toml'], undefined, 'refs/heads/dev'))).calls).toEqual([]);
    expect((await post({ zen: 'x' }, { event: 'ping' })).calls).toEqual([]);
  });

  it('dispatches pack-updated when pack.toml changed', async () => {
    const { res, calls } = await post(push(['pack.toml', 'index.toml']));
    expect(res.status).toBe(202);
    expect(calls).toHaveLength(1);
    expect(calls[0]?.url).toBe('https://api.github.com/repos/pablito-craft/modpack-index/dispatches');
    expect(JSON.parse(calls[0]?.body ?? '{}')).toEqual({ event_type: 'pack-updated' });
  });

  it('does not load sources.json when the signature is invalid', async () => {
    let loaded = 0;
    const { res } = await post(push(['pack.toml']), { secret: 'wrong', loader: async () => { loaded++; return sources; } });
    expect(res.status).toBe(401);
    expect(loaded).toBe(0);
  });

  it('follows the branch configured in sources.json', async () => {
    const custom = [{ repo: 'pablito-craft/pablito-reborn', branch: 'release' }];
    const onRelease = await post(push(['pack.toml'], undefined, 'refs/heads/release'), { loader: async () => custom });
    expect(onRelease.calls).toHaveLength(1);
    const onMain = await post(push(['pack.toml']), { loader: async () => custom });
    expect(onMain.calls).toEqual([]);
  });

  it('dispatches when GitHub truncated the commit list', async () => {
    const many = { ...push(['README.md']), commits: Array.from({ length: 20 }, () => ({ added: [], removed: [], modified: ['README.md'] })) };
    expect((await post(many)).calls).toHaveLength(1);
  });
});
