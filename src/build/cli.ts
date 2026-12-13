import { readFile } from 'node:fs/promises';
import { createGithubSource } from './github';
import { enrichMods } from './modrinth';
import { loadPrevious } from './previous';
import { runBuild } from './run-build';
import type { CategoryDef, Source } from '../shared/types';

function arg(name: string): string | undefined {
  const index = process.argv.indexOf(name);
  return index >= 0 ? process.argv[index + 1] : undefined;
}

async function main() {
  const out = arg('--out') ?? 'dist';
  const previousUrl = arg('--previous-url');
  const sources = JSON.parse(await readFile('sources.json', 'utf8')) as Source[];
  const categories = JSON.parse(await readFile('categories.json', 'utf8')) as CategoryDef[];

  const result = await runBuild({
    out,
    force: process.argv.includes('--force'),
    sources,
    categories,
    gh: createGithubSource(process.env.GITHUB_TOKEN),
    enrich: enrichMods,
    loadPrevious: async () =>
      previousUrl ? loadPrevious(previousUrl) : { packs: new Map(), icons: new Map() },
  });

  for (const error of result.errors) console.error(`ERROR ${error.repo}: ${error.message}`);
  console.log(`Wrote ${result.packs.length} packs to ${out}`);
  if (result.errors.length > 0) process.exitCode = 1;
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
