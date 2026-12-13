import { makeEnv, makeKeyPair, signJwt } from './helpers';
import type { Env } from '../src/env';

export interface FakeState {
  sources: { repo: string; branch?: string }[];
  sha: number;
  puts: { message: string; content: unknown }[];
  dispatches: unknown[];
  failNextPut: number;
  injectOnConflict?: { repo: string };
  repos: Record<string, { files: Record<string, string>; defaultBranch?: string }>;
  categories: unknown;
}

const goodPack = 'name = "P"\nversion = "1"\n[versions]\nminecraft = "1.21.1"\nneoforge = "21.1.1"\n';

export async function createWorld(over: Partial<FakeState> = {}) {
  const { privateKey, jwk } = await makeKeyPair();
  const names = { 'pt-BR': 'x', 'en-US': 'x', es: 'x' };
  const state: FakeState = {
    sources: [{ repo: 'pablito-craft/pablito-reborn' }],
    sha: 1,
    puts: [],
    dispatches: [],
    failNextPut: 0,
    repos: {
      'pablito-craft/new-pack': {
        files: { 'pack.toml': goodPack, 'birb-pack.toml': 'category = "adventure"\nsubcategory = "exploration"\n' },
      },
    },
    categories: [{ id: 'adventure', name: names, subcategories: [{ id: 'exploration', name: names }] }],
    ...over,
  };
  const env: Env = makeEnv();

  const fetchFn = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = new URL(String(input));
    const method = init?.method ?? 'GET';
    if (url.hostname === env.ACCESS_TEAM_DOMAIN) return Response.json({ keys: [jwk] });
    if (url.hostname === 'raw.githubusercontent.com') {
      const [owner, repo, , ...rest] = url.pathname.slice(1).split('/');
      const path = rest.map(decodeURIComponent).join('/');
      if (`${owner}/${repo}` === env.INDEX_REPO && path === 'categories.json') return Response.json(state.categories);
      const text = state.repos[`${owner}/${repo}`]?.files[path];
      return text === undefined ? new Response('', { status: 404 }) : new Response(text);
    }
    if (url.pathname === `/repos/${env.INDEX_REPO}/contents/sources.json`) {
      if (method === 'GET') {
        const content = Buffer.from(JSON.stringify(state.sources)).toString('base64');
        return Response.json({ sha: `sha${state.sha}`, content });
      }
      const body = JSON.parse(String(init?.body)) as { message: string; content: string; sha: string };
      if (state.failNextPut > 0) {
        state.failNextPut--;
        if (state.injectOnConflict) state.sources.push(state.injectOnConflict);
        state.sha++;
        return new Response('conflict', { status: 409 });
      }
      if (body.sha !== `sha${state.sha}`) return new Response('stale', { status: 409 });
      state.sources = JSON.parse(Buffer.from(body.content, 'base64').toString('utf8'));
      state.puts.push({ message: body.message, content: state.sources });
      state.sha++;
      return Response.json({ ok: true });
    }
    if (url.pathname === `/repos/${env.INDEX_REPO}/dispatches`) {
      state.dispatches.push(JSON.parse(String(init?.body)));
      return new Response(null, { status: 204 });
    }
    if (url.pathname === `/repos/${env.INDEX_REPO}/actions/runs`) {
      return Response.json({
        workflow_runs: [
          { id: 7, status: 'completed', conclusion: 'success', created_at: '2026-12-13T00:00:00Z', html_url: 'https://gh/run/7', extra: 1 },
        ],
      });
    }
    const repoMatch = url.pathname.match(/^\/repos\/([^/]+\/[^/]+)$/);
    if (url.hostname === 'api.github.com' && repoMatch) {
      if (repoMatch[1] === 'pablito-craft/flaky') return new Response('', { status: 503 });
      const repo = state.repos[repoMatch[1] as string];
      return repo
        ? Response.json({ description: 'd', default_branch: repo.defaultBranch ?? 'main' })
        : new Response('', { status: 404 });
    }
    return new Response('unexpected ' + url.href, { status: 500 });
  }) as typeof fetch;

  const now = Math.floor(Date.now() / 1000);
  async function request(path: string, opts: { method?: string; email?: string | null; body?: unknown; origin?: string | null } = {}) {
    const headers: Record<string, string> = {};
    if (opts.email !== null) {
      headers['Cf-Access-Jwt-Assertion'] = await signJwt(privateKey, {
        aud: [env.ACCESS_AUD],
        email: opts.email ?? env.OWNER_EMAIL,
        exp: now + 600,
        iss: `https://${env.ACCESS_TEAM_DOMAIN}`,
      });
    }
    const method = opts.method ?? 'GET';
    if (method !== 'GET' && opts.origin !== null) headers.Origin = opts.origin ?? 'https://index.test';
    if (opts.body !== undefined) headers['Content-Type'] = 'application/json';
    return new Request(`https://index.test${path}`, {
      method,
      headers,
      body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
    });
  }

  return { env, state, fetchFn, request };
}
