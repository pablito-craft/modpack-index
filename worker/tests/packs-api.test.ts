import { beforeEach, describe, expect, it, vi } from 'vitest';
import { clearJwksCache } from '../src/access';
import { addAdmin, getAdmin } from '../src/admins';
import { handleApi } from '../src/packs-api';
import { createWorld } from './fake-github';

beforeEach(() => clearJwksCache());

async function call(world: Awaited<ReturnType<typeof createWorld>>, path: string, opts: Parameters<typeof world.request>[1] = {}) {
  const res = await handleApi(await world.request(path, opts), world.env, world.fetchFn);
  const text = await res.text();
  return { status: res.status, json: text ? JSON.parse(text) : null };
}

describe('auth and csrf', () => {
  it('rejects requests without a token with 401', async () => {
    const world = await createWorld();
    expect((await call(world, '/api/me', { email: null })).status).toBe(401);
  });

  it('rejects authenticated emails that are not admins with 403', async () => {
    const world = await createWorld();
    expect((await call(world, '/api/me', { email: 'stranger@example.com' })).status).toBe(403);
  });

  it('rejects mutations from another origin with 403 and changes nothing', async () => {
    const world = await createWorld();
    const res = await call(world, '/api/packs', { method: 'POST', body: { repo: 'pablito-craft/new-pack' }, origin: 'https://evil.test' });
    expect(res.status).toBe(403);
    expect(world.state.puts).toEqual([]);
    expect((await call(world, '/api/rebuild', { method: 'POST', origin: null })).status).toBe(403);
  });

  it('returns the caller identity', async () => {
    const world = await createWorld();
    expect((await call(world, '/api/me')).json).toEqual({ email: 'owner@example.com', role: 'owner' });
  });
});

describe('packs', () => {
  it('lists the packs from sources.json with ids', async () => {
    const world = await createWorld();
    expect((await call(world, '/api/packs')).json).toEqual([{ id: 'pablito-reborn', repo: 'pablito-craft/pablito-reborn' }]);
  });

  it('adds a valid pack, commits sources.json with the author and dispatches the build', async () => {
    const world = await createWorld();
    const res = await call(world, '/api/packs', { method: 'POST', body: { repo: 'pablito-craft/new-pack' } });
    expect(res.status).toBe(201);
    expect(res.json).toEqual({ id: 'new-pack', repo: 'pablito-craft/new-pack' });
    expect(world.state.sources.map((s) => s.repo)).toEqual(['pablito-craft/pablito-reborn', 'pablito-craft/new-pack']);
    expect(world.state.puts[0]?.message).toContain('owner@example.com');
    expect(world.state.dispatches).toEqual([{ event_type: 'pack-updated' }]);
  });

  it('rejects a duplicate repo with 409', async () => {
    const world = await createWorld();
    const res = await call(world, '/api/packs', { method: 'POST', body: { repo: 'Pablito-Craft/Pablito-Reborn' } });
    expect(res.status).toBe(409);
    expect(world.state.puts).toEqual([]);
  });

  it('rejects an invalid category with 422 and no commit', async () => {
    const world = await createWorld();
    world.state.repos['pablito-craft/new-pack']!.files['birb-pack.toml'] = 'category = "nope"\nsubcategory = "x"\n';
    const res = await call(world, '/api/packs', { method: 'POST', body: { repo: 'pablito-craft/new-pack' } });
    expect(res.status).toBe(422);
    expect(res.json.error).toMatch(/category/);
    expect(world.state.puts).toEqual([]);
  });

  it('rejects a repo without birb-pack.toml, without pack.toml, or malformed names with 422', async () => {
    const world = await createWorld();
    delete world.state.repos['pablito-craft/new-pack']!.files['birb-pack.toml'];
    const missingBirb = await call(world, '/api/packs', { method: 'POST', body: { repo: 'pablito-craft/new-pack' } });
    expect(missingBirb.status).toBe(422);
    expect(missingBirb.json.error).toMatch(/birb-pack\.toml/);
    expect((await call(world, '/api/packs', { method: 'POST', body: { repo: 'pablito-craft/ghost' } })).status).toBe(422);
    expect((await call(world, '/api/packs', { method: 'POST', body: { repo: 'not a repo' } })).status).toBe(422);
    expect((await call(world, '/api/packs', { method: 'POST', body: {} })).status).toBe(422);
  });

  it('retries once when the sources.json blob sha is stale', async () => {
    const world = await createWorld({ failNextPut: 1 });
    const res = await call(world, '/api/packs', { method: 'POST', body: { repo: 'pablito-craft/new-pack' } });
    expect(res.status).toBe(201);
    expect(world.state.sources).toHaveLength(2);
  });

  it('fails with 409 when the conflict persists', async () => {
    const world = await createWorld({ failNextPut: 2 });
    const res = await call(world, '/api/packs', { method: 'POST', body: { repo: 'pablito-craft/new-pack' } });
    expect(res.status).toBe(409);
    expect(world.state.sources).toHaveLength(1);
  });

  it('removes a pack and dispatches, and 404s for unknown ids', async () => {
    const world = await createWorld();
    expect((await call(world, '/api/packs/ghost', { method: 'DELETE' })).status).toBe(404);
    expect((await call(world, '/api/packs/pablito-reborn', { method: 'DELETE' })).status).toBe(200);
    expect(world.state.sources).toEqual([]);
    expect(world.state.dispatches).toHaveLength(1);
  });
});

describe('input hardening', () => {
  it('rejects dot segments and names that reduce to an empty id', async () => {
    const world = await createWorld();
    for (const repo of ['../user', 'owner/..', './x', 'owner/___', 'owner/.']) {
      expect((await call(world, '/api/packs', { method: 'POST', body: { repo } })).status).toBe(422);
    }
  });

  it('does not duplicate a repo added concurrently by someone else', async () => {
    const world = await createWorld({ failNextPut: 1, injectOnConflict: { repo: 'pablito-craft/new-pack' } });
    const res = await call(world, '/api/packs', { method: 'POST', body: { repo: 'pablito-craft/new-pack' } });
    expect(res.status).toBe(409);
    expect(world.state.sources.filter((s) => s.repo === 'pablito-craft/new-pack')).toHaveLength(1);
  });

  it('reports GitHub outages as 502, not as a missing repository', async () => {
    const world = await createWorld();
    expect((await call(world, '/api/packs', { method: 'POST', body: { repo: 'pablito-craft/flaky' } })).status).toBe(502);
    expect((await call(world, '/api/packs', { method: 'POST', body: { repo: 'pablito-craft/ghost' } })).status).toBe(422);
  });
});

describe('rebuild and builds', () => {
  it('dispatches a forced rebuild', async () => {
    const world = await createWorld();
    expect((await call(world, '/api/rebuild', { method: 'POST' })).status).toBe(202);
    expect(world.state.dispatches).toEqual([{ event_type: 'pack-updated', client_payload: { force: true } }]);
  });

  it('lists recent builds with only the public fields', async () => {
    const world = await createWorld();
    expect((await call(world, '/api/builds')).json).toEqual([
      { id: 7, status: 'completed', conclusion: 'success', createdAt: '2026-12-13T00:00:00Z', url: 'https://gh/run/7' },
    ]);
  });
});

describe('admins', () => {
  it('lets the owner add, list and remove admins', async () => {
    const world = await createWorld();
    const added = await call(world, '/api/admins', { method: 'POST', body: { email: 'a@example.com', role: 'admin' } });
    expect(added.status).toBe(201);
    expect((await call(world, '/api/admins')).json.map((a: { email: string }) => a.email).sort()).toEqual([
      'a@example.com',
      'owner@example.com',
    ]);
    expect((await call(world, '/api/admins/a%40example.com', { method: 'DELETE' })).status).toBe(200);
    expect(await getAdmin(world.env, 'a@example.com')).toBeNull();
  });

  it('forbids a plain admin from managing admins but allows reading packs', async () => {
    const world = await createWorld();
    await addAdmin(world.env, (await getAdmin(world.env, 'owner@example.com'))!, 'a@example.com', 'admin');
    const post = await call(world, '/api/admins', { method: 'POST', email: 'a@example.com', body: { email: 'b@example.com', role: 'admin' } });
    expect(post.status).toBe(403);
    expect((await call(world, '/api/packs', { email: 'a@example.com' })).status).toBe(200);
  });
});

describe('rate limit and action log', () => {
  it('logs every mutating action with the actor', async () => {
    const world = await createWorld();
    const log = vi.spyOn(console, 'log').mockImplementation(() => {});
    await call(world, '/api/rebuild', { method: 'POST' });
    const entries = log.mock.calls.map((c) => JSON.parse(String(c[0])));
    log.mockRestore();
    expect(entries).toContainEqual(expect.objectContaining({ action: 'rebuild', email: 'owner@example.com' }));
  });

  it('answers 429 after 20 mutations in the same minute and does not dispatch more builds', async () => {
    const world = await createWorld();
    vi.spyOn(console, 'log').mockImplementation(() => {});
    for (let i = 0; i < 20; i++) expect((await call(world, '/api/rebuild', { method: 'POST' })).status).toBe(202);
    expect((await call(world, '/api/rebuild', { method: 'POST' })).status).toBe(429);
    expect(world.state.dispatches).toHaveLength(20);
    expect((await call(world, '/api/packs')).status).toBe(200);
    vi.restoreAllMocks();
  });
});
