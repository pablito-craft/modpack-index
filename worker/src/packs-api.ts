import { RepoNotFoundError, createGithubSource } from '../../src/build/github';
import { ValidationError, parseBirbPack, parsePackToml } from '../../src/build/pack-files';
import { toPackId } from '../../src/shared/slug';
import type { CategoryDef } from '../../src/shared/types';
import { verifyAccessJwt } from './access';
import { addAdmin, getAdmin, listAdmins, removeAdmin, type Admin } from './admins';
import type { Env } from './env';
import { HttpError } from './errors';
import { readSources, updateSources } from './github-commit';
import { dispatchWorkflow } from './hook';

const MUTATIONS_PER_MINUTE = 20;

async function enforceRateLimit(env: Env, email: string): Promise<void> {
  const key = `rate:${email}:${Math.floor(Date.now() / 60000)}`;
  const used = Number((await env.ADMINS.get(key)) ?? 0);
  if (used >= MUTATIONS_PER_MINUTE) throw new HttpError(429, 'Too many changes, try again in a minute');
  await env.ADMINS.put(key, String(used + 1), { expirationTtl: 120 });
}

function audit(admin: Admin, action: string, detail: Record<string, unknown> = {}): void {
  console.log(JSON.stringify({ action, email: admin.email, at: new Date().toISOString(), ...detail }));
}

const REPO = /^(?!\.{1,2}\/)[A-Za-z0-9_.-]+\/(?!\.{1,2}$)[A-Za-z0-9_.-]+$/;

async function readBody(req: Request): Promise<Record<string, unknown>> {
  try {
    const body = (await req.json()) as unknown;
    if (body && typeof body === 'object' && !Array.isArray(body)) return body as Record<string, unknown>;
  } catch {
    throw new HttpError(400, 'Invalid JSON body');
  }
  throw new HttpError(422, 'Body must be an object');
}

async function validateNewPack(env: Env, repo: string, fetchFn: typeof fetch): Promise<void> {
  const gh = createGithubSource(env.GITHUB_TOKEN, fetchFn, { attempts: 1 });
  let info;
  try {
    info = await gh.getRepoInfo(repo);
  } catch (error) {
    if (error instanceof RepoNotFoundError) throw new HttpError(422, `Repository ${repo} not found or not accessible`);
    throw new HttpError(502, 'GitHub is unavailable, try again');
  }
  const packText = await gh.getText(repo, 'pack.toml', info.defaultBranch);
  if (packText === null) throw new HttpError(422, `${repo}: pack.toml not found`);
  const birbText = await gh.getText(repo, 'birb-pack.toml', info.defaultBranch);
  if (birbText === null) throw new HttpError(422, `${repo}: birb-pack.toml not found`);
  const categoriesText = await gh.getText(env.INDEX_REPO, 'categories.json', 'main');
  if (categoriesText === null) throw new HttpError(502, 'categories.json is unavailable');
  try {
    parsePackToml(packText);
    parseBirbPack(birbText, JSON.parse(categoriesText) as CategoryDef[]);
  } catch (error) {
    if (error instanceof ValidationError) throw new HttpError(422, error.message);
    throw error;
  }
}

async function route(req: Request, env: Env, admin: Admin, fetchFn: typeof fetch): Promise<Response> {
  const { pathname } = new URL(req.url);
  const method = req.method;
  const json = (value: unknown, status = 200) => Response.json(value, { status });

  if (pathname === '/api/me' && method === 'GET') return json({ email: admin.email, role: admin.role });

  if (pathname === '/api/packs' && method === 'GET') {
    const { list } = await readSources(env, fetchFn);
    return json(list.map((s) => ({ id: toPackId(s.repo), repo: s.repo })));
  }

  if (pathname === '/api/packs' && method === 'POST') {
    const body = await readBody(req);
    const repo = typeof body.repo === 'string' ? body.repo.trim() : '';
    if (!REPO.test(repo) || toPackId(repo) === '') throw new HttpError(422, 'repo must look like owner/name');
    const { list } = await readSources(env, fetchFn);
    if (list.some((s) => s.repo.toLowerCase() === repo.toLowerCase() || toPackId(s.repo) === toPackId(repo))) {
      throw new HttpError(409, 'Pack already in sources.json');
    }
    await validateNewPack(env, repo, fetchFn);
    audit(admin, 'add-pack', { repo });
    await updateSources(env, admin.email, (current) => {
        if (current.some((s) => toPackId(s.repo) === toPackId(repo))) throw new HttpError(409, 'Pack already in sources.json');
        return [...current, { repo }];
      }, `feat(sources): add ${repo}`, fetchFn);
    await dispatchWorkflow(env, false, fetchFn);
    return json({ id: toPackId(repo), repo }, 201);
  }

  const packMatch = pathname.match(/^\/api\/packs\/([^/]+)$/);
  if (packMatch && method === 'DELETE') {
    const id = decodeURIComponent(packMatch[1] as string);
    const { list } = await readSources(env, fetchFn);
    if (!list.some((s) => toPackId(s.repo) === id)) throw new HttpError(404, 'Pack not found');
    audit(admin, 'remove-pack', { id });
    await updateSources(env, admin.email, (current) => current.filter((s) => toPackId(s.repo) !== id), `feat(sources): remove ${id}`, fetchFn);
    await dispatchWorkflow(env, false, fetchFn);
    return json({ id });
  }

  if (pathname === '/api/rebuild' && method === 'POST') {
    audit(admin, 'rebuild');
    await dispatchWorkflow(env, true, fetchFn);
    return json({ queued: true }, 202);
  }

  if (pathname === '/api/builds' && method === 'GET') {
    const response = await fetchFn(`https://api.github.com/repos/${env.INDEX_REPO}/actions/runs?per_page=10`, {
      headers: { Authorization: `Bearer ${env.GITHUB_TOKEN}`, Accept: 'application/vnd.github+json', 'User-Agent': 'modpack-index' },
    });
    if (!response.ok) throw new HttpError(502, 'Unable to load builds');
    const data = (await response.json()) as {
      workflow_runs: { id: number; status: string; conclusion: string | null; created_at: string; html_url: string }[];
    };
    return json(
      data.workflow_runs.map((r) => ({
        id: r.id,
        status: r.status,
        conclusion: r.conclusion,
        createdAt: r.created_at,
        url: r.html_url,
      })),
    );
  }

  if (pathname === '/api/admins' && method === 'GET') return json(await listAdmins(env));

  if (pathname === '/api/admins' && method === 'POST') {
    const body = await readBody(req);
    audit(admin, 'add-admin', { target: String(body.email ?? ''), role: body.role });
    const created = await addAdmin(env, admin, String(body.email ?? ''), body.role as Admin['role']);
    return json(created, 201);
  }

  const adminMatch = pathname.match(/^\/api\/admins\/([^/]+)$/);
  if (adminMatch && method === 'DELETE') {
    const target = decodeURIComponent(adminMatch[1] as string);
    audit(admin, 'remove-admin', { target });
    await removeAdmin(env, admin, target);
    return json({ removed: true });
  }

  throw new HttpError(404, 'Not found');
}

export async function handleApi(req: Request, env: Env, fetchFn: typeof fetch = fetch): Promise<Response> {
  try {
    const { email } = await verifyAccessJwt(req, env, fetchFn);
    const admin = await getAdmin(env, email);
    if (!admin) throw new HttpError(403, 'Not an administrator');
    if (req.method !== 'GET' && req.headers.get('Origin') !== new URL(req.url).origin) {
      throw new HttpError(403, 'Origin not allowed');
    }
    if (req.method !== 'GET') await enforceRateLimit(env, admin.email);
    return await route(req, env, admin, fetchFn);
  } catch (error) {
    if (error instanceof HttpError) return Response.json({ error: error.message }, { status: error.status });
    throw error;
  }
}
