import { mkdtemp, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { GithubSource } from '../../src/build/github';
import type { RawMod } from '../../src/build/pack-files';
import { runBuild } from '../../src/build/run-build';
import type { CategoryDef, ModEntry, PackFull } from '../../src/shared/types';

const names = { 'pt-BR': 'x', 'en-US': 'x', es: 'x' };
const categories: CategoryDef[] = [
  { id: 'adventure', name: names, subcategories: [{ id: 'exploration', name: names }] },
];
const enrich = async (mods: RawMod[]): Promise<ModEntry[]> =>
  mods.map((m) => ({ file: m.file, name: m.name, version: null, slug: null, url: null, source: m.source, side: m.side }));

const failingGithub: GithubSource = {
  async getText() {
    throw new Error('GET failed with 502');
  },
  async getBytes() {
    return null;
  },
  async getRepoInfo() {
    return { description: null, defaultBranch: 'main' };
  },
};

const previousPack: PackFull = {
  schemaVersion: 1,
  id: 'a',
  name: 'Old',
  description: '',
  icon: null,
  version: '1',
  minecraft: '1.21.1',
  loader: { type: 'neoforge', version: '1' },
  category: 'adventure',
  subcategory: 'exploration',
  repo: 'o/a',
  packUrl: 'https://example.com/pack.toml',
  updatedAt: '2026-01-01T00:00:00.000Z',
  modCount: 0,
  mods: [],
};

describe('runBuild', () => {
  it('always loads previous data, so a forced rebuild keeps a pack that fails', async () => {
    const out = await mkdtemp(join(tmpdir(), 'run-'));
    let loaded = 0;
    const result = await runBuild({
      out,
      force: true,
      sources: [{ repo: 'o/a' }],
      categories,
      gh: failingGithub,
      enrich,
      loadPrevious: async () => {
        loaded++;
        return { packs: new Map([['a', previousPack]]), icons: new Map() };
      },
    });
    expect(loaded).toBe(1);
    expect(result.errors).toHaveLength(1);
    const index = JSON.parse(await readFile(join(out, 'index.json'), 'utf8'));
    expect(index.packs.map((p: { id: string }) => p.id)).toEqual(['a']);
  });

  it('does not write anything when loading previous data fails', async () => {
    const out = join(await mkdtemp(join(tmpdir(), 'run-')), 'dist');
    await expect(
      runBuild({
        out,
        force: false,
        sources: [],
        categories,
        gh: failingGithub,
        enrich,
        loadPrevious: async () => {
          throw new Error('network down');
        },
      }),
    ).rejects.toThrow(/network down/);
    await expect(readFile(join(out, 'index.json'), 'utf8')).rejects.toThrow();
  });
});
