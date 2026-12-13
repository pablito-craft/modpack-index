import type { Env } from './env';
import { HttpError } from './errors';

export interface Admin {
  email: string;
  role: 'owner' | 'admin';
  addedBy: string;
  addedAt: string;
}

const PREFIX = 'admin:';
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const normalize = (email: string) => email.trim().toLowerCase();

function configuredOwner(env: Env): Admin {
  return { email: normalize(env.OWNER_EMAIL), role: 'owner', addedBy: 'system', addedAt: '1970-01-01T00:00:00.000Z' };
}

export async function getAdmin(env: Env, email: string): Promise<Admin | null> {
  const key = normalize(email);
  if (key === normalize(env.OWNER_EMAIL)) return configuredOwner(env);
  const raw = await env.ADMINS.get(PREFIX + key);
  return raw ? (JSON.parse(raw) as Admin) : null;
}

export async function listAdmins(env: Env): Promise<Admin[]> {
  const { keys } = await env.ADMINS.list({ prefix: PREFIX });
  const stored = await Promise.all(keys.map(async (k) => JSON.parse((await env.ADMINS.get(k.name)) ?? 'null') as Admin | null));
  const owner = configuredOwner(env);
  return [owner, ...stored.filter((a): a is Admin => a !== null && a.email !== owner.email)];
}

function requireOwner(by: Admin): void {
  if (by.role !== 'owner') throw new HttpError(403, 'Only owners can manage admins');
}

export async function addAdmin(env: Env, by: Admin, email: string, role: Admin['role']): Promise<Admin> {
  requireOwner(by);
  const key = normalize(email);
  if (!EMAIL.test(key)) throw new HttpError(422, 'Invalid email');
  if (role !== 'owner' && role !== 'admin') throw new HttpError(422, 'Invalid role');
  if (key === normalize(env.OWNER_EMAIL)) throw new HttpError(409, 'Already the configured owner');
  if (await env.ADMINS.get(PREFIX + key)) throw new HttpError(409, 'Admin already exists');
  const admin: Admin = { email: key, role, addedBy: by.email, addedAt: new Date().toISOString() };
  await env.ADMINS.put(PREFIX + key, JSON.stringify(admin));
  return admin;
}

export async function removeAdmin(env: Env, by: Admin, email: string): Promise<void> {
  requireOwner(by);
  const key = normalize(email);
  if (key === normalize(env.OWNER_EMAIL)) throw new HttpError(409, 'The configured owner cannot be removed');
  if (!(await env.ADMINS.get(PREFIX + key))) throw new HttpError(404, 'Admin not found');
  await env.ADMINS.delete(PREFIX + key);
}
