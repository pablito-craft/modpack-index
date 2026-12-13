import { parse } from 'smol-toml';
import type { CategoryDef, LoaderType, ModSource, Side } from '../shared/types';

export class ValidationError extends Error {}

const LOADERS: LoaderType[] = ['neoforge', 'forge', 'fabric', 'quilt'];

type Table = Record<string, unknown>;

function parseToml(text: string, label: string): Table {
  try {
    return parse(text) as Table;
  } catch (error) {
    throw new ValidationError(`${label} is not valid TOML: ${(error as Error).message}`);
  }
}

function requireString(table: Table, key: string, label: string): string {
  const value = table[key];
  if (typeof value !== 'string' || value.trim() === '') {
    throw new ValidationError(`${label}: missing "${key}"`);
  }
  return value;
}

export interface ParsedPack {
  name: string;
  description: string | null;
  version: string;
  minecraft: string;
  loader: { type: LoaderType; version: string };
}

export function parsePackToml(text: string): ParsedPack {
  const root = parseToml(text, 'pack.toml');
  const versions = (root.versions ?? {}) as Table;
  const loaders = LOADERS.filter((l) => typeof versions[l] === 'string');
  if (loaders.length !== 1) {
    throw new ValidationError(`pack.toml: expected exactly one known loader, found ${loaders.length}`);
  }
  const type = loaders[0] as LoaderType;
  const description = typeof root.description === 'string' && root.description.trim() ? root.description : null;
  return {
    name: requireString(root, 'name', 'pack.toml'),
    description,
    version: requireString(root, 'version', 'pack.toml'),
    minecraft: requireString(versions, 'minecraft', 'pack.toml [versions]'),
    loader: { type, version: versions[type] as string },
  };
}

export function parseBirbPack(text: string, categories: CategoryDef[]): { category: string; subcategory: string } {
  const root = parseToml(text, 'birb-pack.toml');
  const category = requireString(root, 'category', 'birb-pack.toml');
  const subcategory = requireString(root, 'subcategory', 'birb-pack.toml');
  const def = categories.find((c) => c.id === category);
  if (!def) throw new ValidationError(`birb-pack.toml: unknown category "${category}"`);
  if (!def.subcategories.some((s) => s.id === subcategory)) {
    throw new ValidationError(`birb-pack.toml: unknown subcategory "${subcategory}" for category "${category}"`);
  }
  return { category, subcategory };
}

export function parseIndexToml(text: string): string[] {
  const root = parseToml(text, 'index.toml');
  const files = Array.isArray(root.files) ? (root.files as Table[]) : [];
  return files
    .map((f) => f.file)
    .filter((f): f is string => typeof f === 'string' && f.startsWith('mods/') && f.endsWith('.pw.toml'));
}

export interface RawMod {
  file: string;
  name: string;
  side: Side;
  source: ModSource;
  modrinthVersionId: string | null;
  curseforgeIds: { projectId: number; fileId: number } | null;
}

export function parseModFile(text: string): RawMod {
  const root = parseToml(text, '.pw.toml');
  const update = (root.update ?? {}) as Table;
  const modrinth = update.modrinth as Table | undefined;
  const curseforge = update.curseforge as Table | undefined;
  const side = root.side === 'client' || root.side === 'server' ? root.side : 'both';
  const file = requireString(root, 'filename', '.pw.toml');
  const base: RawMod = {
    file,
    name: typeof root.name === 'string' && root.name ? root.name : file,
    side,
    source: 'other',
    modrinthVersionId: null,
    curseforgeIds: null,
  };
  if (modrinth && typeof modrinth.version === 'string') {
    return { ...base, source: 'modrinth', modrinthVersionId: modrinth.version };
  }
  if (curseforge && typeof curseforge['project-id'] === 'number' && typeof curseforge['file-id'] === 'number') {
    return {
      ...base,
      source: 'curseforge',
      curseforgeIds: { projectId: curseforge['project-id'], fileId: curseforge['file-id'] },
    };
  }
  return base;
}
