export function toPackId(repo: string): string {
  const name = repo.split('/').pop() ?? repo;
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}
