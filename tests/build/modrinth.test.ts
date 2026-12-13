import { describe, expect, it } from 'vitest';
import { enrichMods } from '../../src/build/modrinth';
import type { RawMod } from '../../src/build/pack-files';

const mod = (id: string | null, source: RawMod['source'] = 'modrinth'): RawMod => ({
  file: `${id ?? 'x'}.jar`,
  name: `file-${id ?? 'x'}`,
  side: 'both',
  source,
  modrinthVersionId: id,
  curseforgeIds: null,
});

const noSleep = { sleep: async () => {} };

function fakeModrinth(opts: { missing?: string[]; failures?: number[] } = {}) {
  const calls: string[] = [];
  const statuses = [...(opts.failures ?? [])];
  const fn = (async (input: string | URL | Request) => {
    const url = new URL(String(input));
    calls.push(url.pathname + url.search);
    const status = statuses.shift();
    if (status) return new Response('x', { status });
    const ids = JSON.parse(url.searchParams.get('ids') ?? '[]') as string[];
    if (url.pathname === '/v2/versions') {
      const body = ids
        .filter((id) => !(opts.missing ?? []).includes(id))
        .map((id) => ({ id, project_id: `P${id}`, version_number: `v-${id}`, name: `n-${id}` }));
      return Response.json(body);
    }
    return Response.json(ids.map((id) => ({ id, slug: `slug-${id.slice(1)}`, title: `Title ${id.slice(1)}` })));
  }) as typeof fetch;
  return { fn, calls };
}

describe('enrichMods', () => {
  it('maps modrinth ids to project title, version number and url', async () => {
    const { fn } = fakeModrinth();
    const [entry] = await enrichMods([mod('abc')], fn, noSleep);
    expect(entry).toMatchObject({
      name: 'Title abc',
      version: 'v-abc',
      slug: 'slug-abc',
      url: 'https://modrinth.com/mod/slug-abc',
      source: 'modrinth',
    });
  });

  it('chunks requests to at most 100 ids and keeps the input order', async () => {
    const { fn, calls } = fakeModrinth();
    const mods = Array.from({ length: 250 }, (_, i) => mod(`m${i}`));
    const out = await enrichMods(mods, fn, noSleep);
    expect(out.map((m) => m.version)).toEqual(mods.map((m) => `v-${m.modrinthVersionId}`));
    expect(calls.filter((c) => c.startsWith('/v2/versions')).length).toBe(3);
  });

  it('falls back to the file name when a version is missing', async () => {
    const { fn } = fakeModrinth({ missing: ['gone'] });
    const [entry] = await enrichMods([mod('gone')], fn, noSleep);
    expect(entry).toMatchObject({ name: 'file-gone', version: null, slug: null, url: null, source: 'modrinth' });
  });

  it('retries once after a 429', async () => {
    const { fn } = fakeModrinth({ failures: [429] });
    const [entry] = await enrichMods([mod('abc')], fn, noSleep);
    expect(entry?.version).toBe('v-abc');
  });

  it('falls back after repeated server errors without throwing', async () => {
    const { fn } = fakeModrinth({ failures: [500, 500, 500, 500] });
    const [entry] = await enrichMods([mod('abc')], fn, noSleep);
    expect(entry).toMatchObject({ name: 'file-abc', version: null });
  });

  it('does not request anything for non-modrinth mods', async () => {
    const { fn, calls } = fakeModrinth();
    const [entry] = await enrichMods([mod(null, 'curseforge')], fn, noSleep);
    expect(calls).toEqual([]);
    expect(entry).toMatchObject({ source: 'curseforge', name: 'file-x', version: null });
  });
});
