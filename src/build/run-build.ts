import type { CategoryDef, PackFull, Source } from '../shared/types';
import { buildIndex, type BuildIndexResult } from './build-index';
import type { GithubSource } from './github';
import type { enrichMods } from './modrinth';
import { writeDist } from './write-dist';

export interface RunBuildArgs {
  out: string;
  force: boolean;
  sources: Source[];
  categories: CategoryDef[];
  gh: GithubSource;
  enrich: typeof enrichMods;
  loadPrevious: () => Promise<{ packs: Map<string, PackFull>; icons: Map<string, Uint8Array> }>;
}

export async function runBuild(args: RunBuildArgs): Promise<BuildIndexResult> {
  const previous = await args.loadPrevious();
  const result = await buildIndex({
    sources: args.sources,
    categories: args.categories,
    gh: args.gh,
    enrich: args.enrich,
    previous: previous.packs,
    previousIcons: previous.icons,
    force: args.force,
  });
  await writeDist(args.out, result, args.categories);
  return result;
}
