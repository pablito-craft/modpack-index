import { mkdtemp, readFile, readdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { writeDist } from '../../src/build/write-dist';
import type { CategoryDef, PackFull } from '../../src/shared/types';

const names = { 'pt-BR': 'x', 'en-US': 'x', es: 'x' };
const categories: CategoryDef[] = [
  { id: 'adventure', name: names, subcategories: [{ id: 'exploration', name: names }] },
];
const pack = (id: string): PackFull => ({
  schemaVersion: 1,
  id,
  name: 'P',
  description: 'd',
  icon: null,
  version: '1',
  minecraft: '1.21.1',
  loader: { type: 'neoforge', version: '1' },
  category: 'adventure',
  subcategory: 'exploration',
  repo: `o/${id}`,
  packUrl: 'https://raw.githubusercontent.com/o/a/main/pack.toml',
  updatedAt: '2026-12-13T00:00:00.000Z',
  modCount: 1,
  mods: [{ file: 'a.jar', name: 'A', version: '1', slug: 'a', url: null, source: 'modrinth', side: 'both' }],
});

const read = async (dir: string, p: string) => JSON.parse(await readFile(join(dir, p), 'utf8'));

describe('writeDist', () => {
  it('writes index, packs, icons, categories and schemas', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'dist-'));
    await writeDist(dir, { packs: [pack('a')], icons: new Map([['a', new Uint8Array([1, 2])]]) }, categories);
    const index = await read(dir, 'index.json');
    expect(index.schemaVersion).toBe(1);
    expect(index.packs[0].id).toBe('a');
    expect(index.packs[0]).not.toHaveProperty('mods');
    expect(index.packs[0].icon).toMatch(/^icons\/a-[0-9a-f]{8}\.png$/);
    const full = await read(dir, 'packs/a.json');
    expect(full.mods).toHaveLength(1);
    expect(full.icon).toBe(index.packs[0].icon);
    expect(await readdir(join(dir, 'icons'))).toHaveLength(1);
    expect((await read(dir, 'categories.json'))[0].id).toBe('adventure');
    expect(await readdir(join(dir, 'schema'))).toContain('pack.schema.json');
  });

  it('keeps the icon name stable for identical bytes and leaves null when absent', async () => {
    const dirA = await mkdtemp(join(tmpdir(), 'dist-'));
    const dirB = await mkdtemp(join(tmpdir(), 'dist-'));
    const icons = new Map([['a', new Uint8Array([5])]]);
    await writeDist(dirA, { packs: [pack('a')], icons }, categories);
    await writeDist(dirB, { packs: [pack('a'), pack('b')], icons }, categories);
    expect((await read(dirA, 'packs/a.json')).icon).toBe((await read(dirB, 'packs/a.json')).icon);
    expect((await read(dirB, 'packs/b.json')).icon).toBeNull();
  });

  it('refuses to write data that violates the schema', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'dist-'));
    const bad = { ...pack('a'), minecraft: '' };
    await expect(writeDist(dir, { packs: [bad], icons: new Map() }, categories)).rejects.toThrow(/schema/i);
  });
});
