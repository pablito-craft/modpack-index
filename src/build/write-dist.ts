import { createHash } from 'node:crypto';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import categoriesSchema from '../../schema/categories.schema.json';
import indexSchema from '../../schema/index.schema.json';
import packSchema from '../../schema/pack.schema.json';
import sourcesSchema from '../../schema/sources.schema.json';
import type { CategoryDef, PackFull } from '../shared/types';
import { indexSchemaError, packSchemaError } from './validate';

const SCHEMAS = {
  'sources.schema.json': sourcesSchema,
  'categories.schema.json': categoriesSchema,
  'pack.schema.json': packSchema,
  'index.schema.json': indexSchema,
};

const json = (value: unknown) => `${JSON.stringify(value, null, 2)}\n`;

export async function writeDist(
  dir: string,
  result: { packs: PackFull[]; icons: Map<string, Uint8Array> },
  categories: CategoryDef[],
  now: () => Date = () => new Date(),
): Promise<void> {
  const packs = result.packs.map((pack): PackFull => {
    const bytes = result.icons.get(pack.id);
    const icon = bytes ? `icons/${pack.id}-${createHash('sha256').update(bytes).digest('hex').slice(0, 8)}.png` : null;
    return { ...pack, icon };
  });

  const summaries = packs.map(({ mods: _mods, ...summary }) => summary);
  const index = { schemaVersion: 1, generatedAt: now().toISOString(), packs: summaries };

  for (const pack of packs) {
    const problem = packSchemaError(pack);
    if (problem) throw new Error(`Pack ${pack.id} ${problem}`);
  }
  const indexProblem = indexSchemaError(index);
  if (indexProblem) throw new Error(`index.json ${indexProblem}`);

  await rm(dir, { recursive: true, force: true });
  await mkdir(join(dir, 'packs'), { recursive: true });
  await mkdir(join(dir, 'icons'), { recursive: true });
  await mkdir(join(dir, 'schema'), { recursive: true });

  await writeFile(join(dir, 'index.json'), json(index));
  await writeFile(join(dir, 'categories.json'), json(categories));
  for (const pack of packs) {
    await writeFile(join(dir, 'packs', `${pack.id}.json`), json(pack));
    const bytes = result.icons.get(pack.id);
    if (bytes && pack.icon) await writeFile(join(dir, pack.icon), bytes);
  }
  for (const [name, schema] of Object.entries(SCHEMAS)) {
    await writeFile(join(dir, 'schema', name), json(schema));
  }
}
