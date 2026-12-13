import type { ModEntry } from '../shared/types';
import type { RawMod } from './pack-files';

const API = 'https://api.modrinth.com/v2';
const CHUNK = 100;
const ATTEMPTS = 4;

interface Options {
  sleep?: (ms: number) => Promise<void>;
}

interface VersionDto {
  id: string;
  project_id: string;
  version_number: string;
}

interface ProjectDto {
  id: string;
  slug: string | null;
  title: string;
}

const defaultSleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

async function getJson<T>(path: string, ids: string[], fetchFn: typeof fetch, sleep: Options['sleep']): Promise<T[]> {
  const url = `${API}${path}?ids=${encodeURIComponent(JSON.stringify(ids))}`;
  for (let attempt = 1; attempt <= ATTEMPTS; attempt++) {
    const response = await fetchFn(url, { headers: { 'User-Agent': 'modpack-index' } });
    if (response.ok) return (await response.json()) as T[];
    const retryable = response.status === 429 || response.status >= 500;
    if (!retryable || attempt === ATTEMPTS) throw new Error(`Modrinth request failed (${response.status})`);
    const retryAfter = Number(response.headers.get('retry-after'));
    await (sleep ?? defaultSleep)(retryAfter > 0 ? retryAfter * 1000 : 500 * 2 ** attempt);
  }
  throw new Error('Modrinth request failed');
}

function chunks<T>(items: T[]): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += CHUNK) out.push(items.slice(i, i + CHUNK));
  return out;
}

export async function enrichMods(
  mods: RawMod[],
  fetchFn: typeof fetch = fetch,
  options: Options = {},
): Promise<ModEntry[]> {
  const ids = [...new Set(mods.map((m) => m.modrinthVersionId).filter((id): id is string => id !== null))];
  const versions = new Map<string, VersionDto>();
  for (const chunk of chunks(ids)) {
    for (const v of await getJson<VersionDto>('/versions', chunk, fetchFn, options.sleep)) versions.set(v.id, v);
  }
  const projectIds = [...new Set([...versions.values()].map((v) => v.project_id))];
  const projects = new Map<string, ProjectDto>();
  for (const chunk of chunks(projectIds)) {
    for (const p of await getJson<ProjectDto>('/projects', chunk, fetchFn, options.sleep)) projects.set(p.id, p);
  }

  return mods.map((mod): ModEntry => {
    const base = { file: mod.file, side: mod.side, source: mod.source };
    const version = mod.modrinthVersionId ? versions.get(mod.modrinthVersionId) : undefined;
    const project = version ? projects.get(version.project_id) : undefined;
    if (!version || !project) {
      return { ...base, name: mod.name, version: null, slug: null, url: null };
    }
    return {
      ...base,
      name: project.title,
      version: version.version_number,
      slug: project.slug,
      url: project.slug ? `https://modrinth.com/mod/${project.slug}` : null,
    };
  });
}
