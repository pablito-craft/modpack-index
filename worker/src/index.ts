import type { Source } from '../../src/shared/types';
import type { Env } from './env';
import { HttpError } from './errors';
import { handleHook } from './hook';
import { handleApi } from './packs-api';

async function loadSources(env: Env): Promise<Source[]> {
  const response = await fetch(`https://raw.githubusercontent.com/${env.INDEX_REPO}/main/sources.json`, {
    headers: { 'User-Agent': 'modpack-index' },
  });
  if (!response.ok) throw new HttpError(502, 'Unable to load sources.json');
  return (await response.json()) as Source[];
}

export async function route(req: Request, env: Env): Promise<Response> {
  const { pathname } = new URL(req.url);
  if (pathname === '/hook' && req.method === 'POST') return handleHook(req, env, await loadSources(env));
  if (pathname.startsWith('/api/')) return handleApi(req, env);
  return new Response('not found', { status: 404 });
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    try {
      return await route(req, env);
    } catch (error) {
      if (error instanceof HttpError) return Response.json({ error: error.message }, { status: error.status });
      console.error(error);
      return Response.json({ error: 'internal error' }, { status: 500 });
    }
  },
};
