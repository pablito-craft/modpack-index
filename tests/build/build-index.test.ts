import { describe, expect, it } from 'vitest';
import { buildIndex } from '../../src/build/build-index';
import type { GithubSource } from '../../src/build/github';
import type { RawMod } from '../../src/build/pack-files';
import type { CategoryDef, ModEntry, PackFull } from '../../src/shared/types';

const names = { 'pt-BR': 'x', 'en-US': 'x', es: 'x' };
const categories: CategoryDef[] = [
  { id: 'adventure', name: names, subcategories: [{ id: 'exploration', name: names }] },
];
const enrich = async (mods: RawMod[]): Promise<ModEntry[]> =>
  mods.map((m) => ({ file: m.file, name: m.name, version: null, slug: null, url: null, source: m.source, side: m.side }));

function repoFiles(version: string, withBirb = true) {
  const files: Record<string, string> = {
    'pack.toml': `name = "P"\nversion = "${version}"\n[versions]\nminecraft = "1.21.1"\nneoforge = "21.1.1"\n`,
    'index.toml': 'hash-format = "sha256"\n',
  };
  if (withBirb) files['birb-pack.toml'] = 'category = "adventure"\nsubcategory = "exploration"\n';
  return files;
}

function fakeGithub(repos: Record<string, Record<string, string>>): GithubSource {
  return {
    async getText(repo, path) {
      return repos[repo]?.[path] ?? null;
    },
    async getBytes(repo, path) {
      return path === 'icon.png' && repos[repo] ? new Uint8Array([9]) : null;
    },
    async getRepoInfo(repo) {
      if (!repos[repo]) throw new Error('not found');
      return { description: 'd', defaultBranch: 'main' };
    },
  };
}

const previousPack = (repo: string, version: string): PackFull => ({
  schemaVersion: 1,
  id: repo.split('/')[1] as string,
  name: 'Old',
  description: '',
  icon: null,
  version,
  minecraft: '1.21.1',
  loader: { type: 'neoforge', version: '1' },
  category: 'adventure',
  subcategory: 'exploration',
  repo,
  packUrl: 'https://example.com/pack.toml',
  updatedAt: '2026-01-01T00:00:00.000Z',
  modCount: 0,
  mods: [],
});

describe('buildIndex', () => {
  it('builds every source and collects icons by id', async () => {
    const result = await buildIndex({
      sources: [{ repo: 'o/a' }, { repo: 'o/b' }],
      categories,
      gh: fakeGithub({ 'o/a': repoFiles('1'), 'o/b': repoFiles('2') }),
      enrich,
      previous: new Map(),
      force: false,
    });
    expect(result.packs.map((p) => p.id)).toEqual(['a', 'b']);
    expect([...result.icons.keys()]).toEqual(['a', 'b']);
    expect(result.errors).toEqual([]);
  });

  it('keeps the previous entry of a failing pack and reports the error', async () => {
    const result = await buildIndex({
      sources: [{ repo: 'o/a' }],
      categories,
      gh: fakeGithub({ 'o/a': repoFiles('2', false) }),
      enrich,
      previous: new Map([['a', previousPack('o/a', '1')]]),
      previousIcons: new Map([['a', new Uint8Array([7])]]),
      force: false,
    });
    expect(result.packs[0]?.version).toBe('1');
    expect(result.icons.get('a')).toEqual(new Uint8Array([7]));
    expect(result.errors).toHaveLength(1);
    expect(result.errors[0]?.message).toMatch(/birb-pack\.toml/);
  });

  it('drops packs whose repo left sources.json', async () => {
    const result = await buildIndex({
      sources: [{ repo: 'o/a' }],
      categories,
      gh: fakeGithub({ 'o/a': repoFiles('1') }),
      enrich,
      previous: new Map([['gone', previousPack('o/gone', '1')]]),
      force: false,
    });
    expect(result.packs.map((p) => p.id)).toEqual(['a']);
  });

  it('reuses previous data and icon when the version did not change', async () => {
    const result = await buildIndex({
      sources: [{ repo: 'o/a' }],
      categories,
      gh: fakeGithub({ 'o/a': repoFiles('1') }),
      enrich,
      previous: new Map([['a', previousPack('o/a', '1')]]),
      previousIcons: new Map([['a', new Uint8Array([7])]]),
      force: false,
    });
    expect(result.packs[0]?.name).toBe('Old');
    expect(result.icons.get('a')).toEqual(new Uint8Array([7]));
  });

  it('rebuilds everything with force', async () => {
    const result = await buildIndex({
      sources: [{ repo: 'o/a' }],
      categories,
      gh: fakeGithub({ 'o/a': repoFiles('1') }),
      enrich,
      previous: new Map([['a', previousPack('o/a', '1')]]),
      force: true,
    });
    expect(result.packs[0]?.name).toBe('P');
  });

  it('rejects a pack whose data violates the schema and keeps the previous entry', async () => {
    const result = await buildIndex({
      sources: [{ repo: 'o/___' }, { repo: 'o/a' }],
      categories,
      gh: fakeGithub({ 'o/___': repoFiles('1'), 'o/a': repoFiles('1') }),
      enrich,
      previous: new Map(),
      force: false,
    });
    expect(result.packs.map((p) => p.id)).toEqual(['a']);
    expect(result.errors[0]).toMatchObject({ repo: 'o/___' });
    expect(result.errors[0]?.message).toMatch(/schema/i);
  });
});
