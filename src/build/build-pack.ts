import type { CategoryDef, ModEntry, PackFull, Source } from '../shared/types';
import { toPackId } from '../shared/slug';
import { rawUrl, type GithubSource } from './github';
import type { enrichMods } from './modrinth';
import {
  ValidationError,
  parseBirbPack,
  parseIndexToml,
  parseModFile,
  parsePackToml,
  type RawMod,
} from './pack-files';

const CONCURRENCY = 8;

export interface BuildPackArgs {
  source: Source;
  categories: CategoryDef[];
  gh: GithubSource;
  enrich: typeof enrichMods;
  previous?: PackFull;
  now?: () => Date;
}

export interface BuildPackResult {
  pack: PackFull;
  icon: Uint8Array | null;
  skipped: boolean;
}

async function mapLimited<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const index = next++;
      results[index] = await fn(items[index] as T);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return results;
}

export async function buildPack(args: BuildPackArgs): Promise<BuildPackResult> {
  const { source, categories, gh, enrich, previous } = args;
  const now = args.now ?? (() => new Date());
  const info = await gh.getRepoInfo(source.repo);
  const ref = source.branch ?? info.defaultBranch;

  const packText = await gh.getText(source.repo, 'pack.toml', ref);
  if (packText === null) throw new ValidationError(`${source.repo}: pack.toml not found`);
  const parsed = parsePackToml(packText);

  const birbText = await gh.getText(source.repo, 'birb-pack.toml', ref);
  if (birbText === null) throw new ValidationError(`${source.repo}: birb-pack.toml not found`);
  const { category, subcategory } = parseBirbPack(birbText, categories);

  if (previous && previous.version === parsed.version) {
    const pack = previous.category === category && previous.subcategory === subcategory ? previous : { ...previous, category, subcategory };
    return { pack, icon: null, skipped: true };
  }

  const indexText = await gh.getText(source.repo, 'index.toml', ref);
  if (indexText === null) throw new ValidationError(`${source.repo}: index.toml not found`);
  const rawMods: RawMod[] = await mapLimited(parseIndexToml(indexText), CONCURRENCY, async (path) => {
    const text = await gh.getText(source.repo, path, ref);
    if (text === null) throw new ValidationError(`${source.repo}: ${path} not found`);
    return parseModFile(text);
  });
  const mods: ModEntry[] = await enrich(rawMods);
  const icon = await gh.getBytes(source.repo, 'icon.png', ref);

  const pack: PackFull = {
    schemaVersion: 1,
    id: toPackId(source.repo),
    name: parsed.name,
    description: parsed.description ?? info.description ?? '',
    icon: null,
    version: parsed.version,
    minecraft: parsed.minecraft,
    loader: parsed.loader,
    category,
    subcategory,
    repo: source.repo,
    packUrl: rawUrl(source.repo, 'pack.toml', ref),
    updatedAt: now().toISOString(),
    modCount: mods.length,
    mods,
  };
  return { pack, icon, skipped: false };
}
