import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { RepoNotFoundError, createGithubSource, type GithubSource } from '../../src/build/github';
import { buildPack } from '../../src/build/build-pack';
import { ValidationError, type RawMod } from '../../src/build/pack-files';
import type { CategoryDef, ModEntry } from '../../src/shared/types';

const fx = (name: string) => readFileSync(new URL(`../fixtures/${name}`, import.meta.url), 'utf8');
const names = { 'pt-BR': 'x', 'en-US': 'x', es: 'x' };
const categories: CategoryDef[] = [
  { id: 'adventure', name: names, subcategories: [{ id: 'exploration', name: names }] },
];

function fakeGithub(files: Record<string, string | Uint8Array>, description: string | null = 'Repo description'): GithubSource {
  const fetched: string[] = [];
  const gh: GithubSource & { fetched: string[] } = {
    fetched,
    async getText(_repo, path) {
      fetched.push(path);
      if (path.startsWith('mods/')) {
        const file = path.replace(/^mods\//, '').replace(/\.pw\.toml$/, '');
        return `name = "${file}"\nfilename = "${file}"\nside = "both"\n[update.modrinth]\nmod-id = "m"\nversion = "v"\n`;
      }
      const value = files[path];
      return typeof value === 'string' ? value : null;
    },
    async getBytes(_repo, path) {
      const value = files[path];
      return value instanceof Uint8Array ? value : null;
    },
    async getRepoInfo() {
      return { description, defaultBranch: 'main' };
    },
  };
  return gh;
}

const enrich = async (mods: RawMod[]): Promise<ModEntry[]> =>
  mods.map((m) => ({ file: m.file, name: m.name, version: '1', slug: null, url: null, source: m.source, side: m.side }));

const baseFiles = () => ({
  'pack.toml': fx('pablito-pack.toml'),
  'index.toml': fx('index.toml'),
  'birb-pack.toml': fx('birb-pack.toml'),
  'icon.png': new Uint8Array([1, 2, 3]),
});

const source = { repo: 'pablito-craft/pablito-reborn' };
const now = () => new Date('2026-12-13T00:00:00Z');

describe('buildPack', () => {
  it('builds metadata from the pack repository', async () => {
    const result = await buildPack({ source, categories, gh: fakeGithub(baseFiles()), enrich, now });
    expect(result.skipped).toBe(false);
    expect(result.icon).toEqual(new Uint8Array([1, 2, 3]));
    expect(result.pack).toMatchObject({
      schemaVersion: 1,
      id: 'pablito-reborn',
      name: '[1.21.1] Pablito: Reborn',
      description: 'Repo description',
      version: '0.0.3',
      minecraft: '1.21.1',
      loader: { type: 'neoforge', version: '21.1.268' },
      category: 'adventure',
      subcategory: 'exploration',
      repo: 'pablito-craft/pablito-reborn',
      packUrl: 'https://raw.githubusercontent.com/pablito-craft/pablito-reborn/main/pack.toml',
      updatedAt: '2026-12-13T00:00:00.000Z',
    });
    expect(result.pack.modCount).toBe(result.pack.mods.length);
    expect(result.pack.modCount).toBeGreaterThan(100);
  });

  it('skips packs whose version did not change', async () => {
    const first = await buildPack({ source, categories, gh: fakeGithub(baseFiles()), enrich, now });
    const gh = fakeGithub(baseFiles());
    const second = await buildPack({ source, categories, gh, enrich, previous: first.pack, now });
    expect(second.skipped).toBe(true);
    expect(second.pack).toEqual(first.pack);
    expect((gh as unknown as { fetched: string[] }).fetched.some((p) => p.startsWith('mods/'))).toBe(false);
  });

  it('applies a category change even when the version did not change', async () => {
    const wide: CategoryDef[] = [
      { id: 'adventure', name: names, subcategories: [{ id: 'exploration', name: names }, { id: 'story', name: names }] },
    ];
    const first = await buildPack({ source, categories: wide, gh: fakeGithub(baseFiles()), enrich, now });
    const files = { ...baseFiles(), 'birb-pack.toml': 'category = "adventure"\nsubcategory = "story"\n' };
    const second = await buildPack({ source, categories: wide, gh: fakeGithub(files), enrich, previous: first.pack, now });
    expect(second.skipped).toBe(true);
    expect(second.pack).toMatchObject({ category: 'adventure', subcategory: 'story', version: '0.0.3' });
    expect(second.pack.mods).toBe(first.pack.mods);
  });

  it('fails with a clear error when birb-pack.toml is missing', async () => {
    const files: Record<string, string | Uint8Array> = baseFiles();
    delete files['birb-pack.toml'];
    await expect(buildPack({ source, categories, gh: fakeGithub(files), enrich, now })).rejects.toThrow(
      /birb-pack\.toml/,
    );
    await expect(buildPack({ source, categories, gh: fakeGithub(files), enrich, now })).rejects.toBeInstanceOf(
      ValidationError,
    );
  });

  it('returns a null icon when icon.png is absent', async () => {
    const files: Record<string, string | Uint8Array> = baseFiles();
    delete files['icon.png'];
    const result = await buildPack({ source, categories, gh: fakeGithub(files), enrich, now });
    expect(result.icon).toBeNull();
  });

  it('prefers the pack.toml description over the repository one', async () => {
    const files = { ...baseFiles(), 'pack.toml': fx('mine-crossed-pack.toml') };
    const result = await buildPack({ source, categories, gh: fakeGithub(files), enrich, now });
    expect(result.pack.description).toBe('Simple modpack made to test the "Crossed" mod');
  });

  it('derives a stable id for repositories with dots and uppercase', async () => {
    const result = await buildPack({
      source: { repo: 'pablito-craft/Pablito.Reborn' },
      categories,
      gh: fakeGithub(baseFiles()),
      enrich,
      now,
    });
    expect(result.pack.id).toBe('pablito-reborn');
  });
});

describe('createGithubSource', () => {
  it('returns null on 404 and text on 200 from raw.githubusercontent.com', async () => {
    const seen: string[] = [];
    const fetchFn = (async (input: string | URL | Request) => {
      seen.push(String(input));
      return String(input).endsWith('missing.toml') ? new Response('', { status: 404 }) : new Response('hello');
    }) as typeof fetch;
    const gh = createGithubSource(undefined, fetchFn);
    expect(await gh.getText('o/r', 'a.toml', 'main')).toBe('hello');
    expect(await gh.getText('o/r', 'missing.toml', 'main')).toBeNull();
    expect(seen[0]).toBe('https://raw.githubusercontent.com/o/r/main/a.toml');
  });

  it('retries 5xx and 429 responses and then succeeds', async () => {
    const statuses = [502, 429];
    const fetchFn = (async () => {
      const status = statuses.shift();
      return status ? new Response('', { status }) : new Response('ok');
    }) as typeof fetch;
    const gh = createGithubSource(undefined, fetchFn, { sleep: async () => {} });
    expect(await gh.getText('o/r', 'a.toml', 'main')).toBe('ok');
  });

  it('throws after repeated server errors', async () => {
    const fetchFn = (async () => new Response('', { status: 500 })) as typeof fetch;
    const gh = createGithubSource(undefined, fetchFn, { sleep: async () => {} });
    await expect(gh.getText('o/r', 'a.toml', 'main')).rejects.toThrow(/500/);
  });

  it('throws RepoNotFoundError only for a missing repository', async () => {
    const gone = createGithubSource(undefined, (async () => new Response('', { status: 404 })) as typeof fetch);
    await expect(gone.getRepoInfo('o/r')).rejects.toBeInstanceOf(RepoNotFoundError);
    const down = createGithubSource(undefined, (async () => new Response('', { status: 500 })) as typeof fetch, { sleep: async () => {} });
    await expect(down.getRepoInfo('o/r')).rejects.not.toBeInstanceOf(RepoNotFoundError);
  });
});
