import { describe, expect, it } from 'vitest';
import { loadPrevious } from '../../src/build/previous';

const make = (routes: Record<string, Response | (() => Response)>) =>
  (async (input: string | URL | Request) => {
    const route = routes[String(input)];
    if (!route) return new Response('', { status: 404 });
    return typeof route === 'function' ? route() : route.clone();
  }) as typeof fetch;

describe('loadPrevious', () => {
  it('loads packs and icons from a published site', async () => {
    const pack = { id: 'a', icon: 'icons/a-12345678.png', mods: [] };
    const fetchFn = make({
      'https://site/index.json': Response.json({ packs: [{ id: 'a' }] }),
      'https://site/packs/a.json': Response.json(pack),
      'https://site/icons/a-12345678.png': new Response(new Uint8Array([4, 5])),
    });
    const { packs, icons } = await loadPrevious('https://site/', fetchFn);
    expect(packs.get('a')).toEqual(pack);
    expect(icons.get('a')).toEqual(new Uint8Array([4, 5]));
  });

  it('returns empty maps when the site does not exist yet', async () => {
    const { packs, icons } = await loadPrevious('https://site', make({}));
    expect(packs.size).toBe(0);
    expect(icons.size).toBe(0);
  });
});
