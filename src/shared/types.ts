export type LoaderType = 'neoforge' | 'forge' | 'fabric' | 'quilt';
export type Side = 'both' | 'client' | 'server';
export type ModSource = 'modrinth' | 'curseforge' | 'other';

export interface LocalizedName {
  'pt-BR': string;
  'en-US': string;
  es: string;
}

export interface PackMeta {
  schemaVersion: 1;
  id: string;
  name: string;
  description: string;
  icon: string | null;
  version: string;
  minecraft: string;
  loader: { type: LoaderType; version: string };
  category: string;
  subcategory: string;
  repo: string;
  packUrl: string;
  updatedAt: string;
  modCount: number;
}

export interface ModEntry {
  file: string;
  name: string;
  version: string | null;
  slug: string | null;
  url: string | null;
  source: ModSource;
  side: Side;
}

export interface PackFull extends PackMeta {
  mods: ModEntry[];
}

export interface CategoryDef {
  id: string;
  name: LocalizedName;
  subcategories: { id: string; name: LocalizedName }[];
}

export interface Source {
  repo: string;
  branch?: string;
}
