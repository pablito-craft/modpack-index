import { readFile } from 'node:fs/promises';
import { buildIndex } from './build-index';
import { createGithubSource } from './github';
import { enrichMods } from './modrinth';
import { loadPrevious } from './previous';
import { writeDist } from './write-dist';
import type { CategoryDef, Source } from '../shared/types';

function arg(name: string): string | undefined {
  const index = process.argv.indexOf(name);
  return index >= 0 ? process.argv[index + 1] : undefined;
}

async function main() {
  const out = arg('--out') ?? 'dist';
  const force = process.argv.includes('--force');
  const previousUrl = arg('--previous-url');
  const sources = JSON.parse(await readFile('sources.json', 'utf8')) as Source[];
  const categories = JSON.parse(await readFile('categories.json', 'utf8')) as CategoryDef[];

  const previous = previousUrl && !force ? await loadPrevious(previousUrl) : { packs: new Map(), icons: new Map() };
  const result = await buildIndex({
    sources,
    categories,
    gh: createGithubSource(process.env.GITHUB_TOKEN),
    enrich: enrichMods,
    previous: previous.packs,
    previousIcons: previous.icons,
    force,
  });

  await writeDist(out, result, categories);
  for (const error of result.errors) console.error(`ERROR ${error.repo}: ${error.message}`);
  console.log(`Wrote ${result.packs.length} packs to ${out}`);
  if (result.errors.length > 0) process.exitCode = 1;
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
