import { toPackId } from '../shared/slug';
import type { CategoryDef, PackFull, Source } from '../shared/types';
import { buildPack } from './build-pack';
import type { GithubSource } from './github';
import type { enrichMods } from './modrinth';
import { packSchemaError } from './validate';

export interface BuildIndexArgs {
  sources: Source[];
  categories: CategoryDef[];
  gh: GithubSource;
  enrich: typeof enrichMods;
  previous: Map<string, PackFull>;
  previousIcons?: Map<string, Uint8Array>;
  force: boolean;
  now?: () => Date;
}

export interface BuildIndexResult {
  packs: PackFull[];
  icons: Map<string, Uint8Array>;
  errors: { repo: string; message: string }[];
}

export async function buildIndex(args: BuildIndexArgs): Promise<BuildIndexResult> {
  const packs: PackFull[] = [];
  const icons = new Map<string, Uint8Array>();
  const errors: BuildIndexResult['errors'] = [];

  for (const source of args.sources) {
    const id = toPackId(source.repo);
    const previous = args.previous.get(id);
    const previousIcon = args.previousIcons?.get(id);
    try {
      const result = await buildPack({
        source,
        categories: args.categories,
        gh: args.gh,
        enrich: args.enrich,
        previous: args.force ? undefined : previous,
        now: args.now,
      });
      if (!result.skipped) {
        const problem = packSchemaError({ ...result.pack, icon: null });
        if (problem) throw new Error(`${source.repo} ${problem}`);
      }
      packs.push(result.pack);
      const icon = result.skipped ? previousIcon : result.icon;
      if (icon) icons.set(id, icon);
    } catch (error) {
      errors.push({ repo: source.repo, message: (error as Error).message });
      if (previous) {
        packs.push(previous);
        if (previousIcon) icons.set(id, previousIcon);
      }
    }
  }
  return { packs, icons, errors };
}
