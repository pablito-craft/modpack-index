export interface GithubSource {
  getText(repo: string, path: string, ref: string): Promise<string | null>;
  getBytes(repo: string, path: string, ref: string): Promise<Uint8Array | null>;
  getRepoInfo(repo: string): Promise<{ description: string | null; defaultBranch: string }>;
}

export class RepoNotFoundError extends Error {}

export function rawUrl(repo: string, path: string, ref: string): string {
  const encoded = path.split('/').map(encodeURIComponent).join('/');
  return `https://raw.githubusercontent.com/${repo}/${encodeURIComponent(ref)}/${encoded}`;
}

const ATTEMPTS = 4;
const defaultSleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export function createGithubSource(
  token?: string,
  fetchFn: typeof fetch = fetch,
  options: { sleep?: (ms: number) => Promise<void>; attempts?: number } = {},
): GithubSource {
  const sleep = options.sleep ?? defaultSleep;
  const attempts = options.attempts ?? ATTEMPTS;
  const headers: Record<string, string> = { 'User-Agent': 'modpack-index' };
  const authHeaders = token ? { ...headers, Authorization: `Bearer ${token}` } : headers;

  async function get(url: string, withAuth: boolean): Promise<Response | null> {
    for (let attempt = 1; ; attempt++) {
      const response = await fetchFn(url, { headers: withAuth ? authHeaders : headers });
      if (response.status === 404) return null;
      if (response.ok) return response;
      const retryable = response.status === 429 || response.status >= 500;
      if (!retryable || attempt === attempts) throw new Error(`GET ${url} failed with ${response.status}`);
      const retryAfter = Number(response.headers.get('retry-after'));
      await sleep(retryAfter > 0 ? retryAfter * 1000 : 500 * 2 ** attempt);
    }
  }

  return {
    async getText(repo, path, ref) {
      const response = await get(rawUrl(repo, path, ref), false);
      return response ? response.text() : null;
    },
    async getBytes(repo, path, ref) {
      const response = await get(rawUrl(repo, path, ref), false);
      return response ? new Uint8Array(await response.arrayBuffer()) : null;
    },
    async getRepoInfo(repo) {
      const response = await get(`https://api.github.com/repos/${repo}`, true);
      if (!response) throw new RepoNotFoundError(`Repository ${repo} not found`);
      const data = (await response.json()) as { description: string | null; default_branch: string };
      return { description: data.description, defaultBranch: data.default_branch };
    },
  };
}
