import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { CategoryDef } from '../../src/shared/types';
import {
  ValidationError,
  parseBirbPack,
  parseIndexToml,
  parseModFile,
  parsePackToml,
} from '../../src/build/pack-files';

const fx = (name: string) => readFileSync(new URL(`../fixtures/${name}`, import.meta.url), 'utf8');
const names = { 'pt-BR': 'x', 'en-US': 'x', es: 'x' };
const categories: CategoryDef[] = [
  { id: 'adventure', name: names, subcategories: [{ id: 'exploration', name: names }] },
  { id: 'magic', name: names, subcategories: [{ id: 'spells', name: names }] },
];

describe('parsePackToml', () => {
  it('reads the pablito pack', () => {
    expect(parsePackToml(fx('pablito-pack.toml'))).toEqual({
      name: '[1.21.1] Pablito: Reborn',
      description: null,
      version: '0.0.3',
      minecraft: '1.21.1',
      loader: { type: 'neoforge', version: '21.1.268' },
    });
  });

  it('reads the mine crossed pack with its description', () => {
    const pack = parsePackToml(fx('mine-crossed-pack.toml'));
    expect(pack.minecraft).toBe('26.1.2');
    expect(pack.description).toBe('Simple modpack made to test the "Crossed" mod');
  });

  it('rejects two loaders', () => {
    const text = fx('pablito-pack.toml') + 'fabric = "0.16.0"\n';
    expect(() => parsePackToml(text)).toThrow(ValidationError);
  });

  it('rejects a missing version', () => {
    const text = fx('pablito-pack.toml').replace(/^version = .*$/m, '');
    expect(() => parsePackToml(text)).toThrow(/version/);
  });
});

describe('parseBirbPack', () => {
  it('accepts a valid pair', () => {
    expect(parseBirbPack(fx('birb-pack.toml'), categories)).toEqual({
      category: 'adventure',
      subcategory: 'exploration',
    });
  });

  it('rejects an unknown category', () => {
    expect(() => parseBirbPack('category = "nope"\nsubcategory = "x"', categories)).toThrow(ValidationError);
  });

  it('rejects a subcategory that belongs to another category', () => {
    expect(() => parseBirbPack('category = "adventure"\nsubcategory = "spells"', categories)).toThrow(
      /subcategory/,
    );
  });
});

describe('parseIndexToml', () => {
  it('lists only mod metafiles', () => {
    const files = parseIndexToml(fx('index.toml'));
    expect(files).toContain('mods/ArmorStatues-v21.1.0-1.21.1-NeoForge.jar.pw.toml');
    expect(files.every((f) => f.startsWith('mods/') && f.endsWith('.pw.toml'))).toBe(true);
    expect(files.some((f) => f.startsWith('resourcepacks/'))).toBe(false);
  });
});

describe('parseModFile', () => {
  it('reads a modrinth mod', () => {
    expect(parseModFile(fx('appleskin.pw.toml'))).toEqual({
      file: 'appleskin-neoforge-mc1.21-3.0.9.jar',
      name: 'appleskin-neoforge-mc1.21-3.0.9',
      side: 'both',
      source: 'modrinth',
      modrinthVersionId: 'uAKA6Laj',
      curseforgeIds: null,
    });
  });

  it('reads a curseforge mod', () => {
    const mod = parseModFile(fx('curseforge.pw.toml'));
    expect(mod.source).toBe('curseforge');
    expect(mod.curseforgeIds).toEqual({ projectId: 404468, fileId: 9434081 });
    expect(mod.modrinthVersionId).toBeNull();
  });
});
