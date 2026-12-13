import type { PackFull } from '../shared/types';

export async function loadPrevious(
  baseUrl: string,
  fetchFn: typeof fetch = fetch,
): Promise<{ packs: Map<string, PackFull>; icons: Map<string, Uint8Array> }> {
  const base = baseUrl.replace(/\/+$/, '');
  const packs = new Map<string, PackFull>();
  const icons = new Map<string, Uint8Array>();
  const headers = { 'User-Agent': 'modpack-index' };

  const indexResponse = await fetchFn(`${base}/index.json`, { headers });
  if (!indexResponse.ok) return { packs, icons };
  const index = (await indexResponse.json()) as { packs: { id: string }[] };

  for (const { id } of index.packs) {
    const response = await fetchFn(`${base}/packs/${id}.json`, { headers });
    if (!response.ok) continue;
    const pack = (await response.json()) as PackFull;
    packs.set(id, pack);
    if (pack.icon) {
      const iconResponse = await fetchFn(`${base}/${pack.icon}`, { headers });
      if (iconResponse.ok) icons.set(id, new Uint8Array(await iconResponse.arrayBuffer()));
    }
  }
  return { packs, icons };
}
