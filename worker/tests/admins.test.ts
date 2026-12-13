import { describe, expect, it } from 'vitest';
import { addAdmin, getAdmin, listAdmins, removeAdmin } from '../src/admins';
import { makeEnv } from './helpers';

describe('admins', () => {
  it('treats OWNER_EMAIL as an owner without a KV entry, case-insensitively', async () => {
    const env = makeEnv();
    expect(await getAdmin(env, 'OWNER@example.com')).toMatchObject({ email: 'owner@example.com', role: 'owner' });
    expect(await getAdmin(env, 'nobody@example.com')).toBeNull();
  });

  it('lets an owner add and list admins with normalized emails', async () => {
    const env = makeEnv();
    const owner = (await getAdmin(env, 'owner@example.com'))!;
    await addAdmin(env, owner, 'New@Example.com', 'admin');
    expect(await getAdmin(env, 'new@example.com')).toMatchObject({ role: 'admin', addedBy: 'owner@example.com' });
    const emails = (await listAdmins(env)).map((a) => a.email).sort();
    expect(emails).toEqual(['new@example.com', 'owner@example.com']);
  });

  it('forbids non-owners from adding or removing admins', async () => {
    const env = makeEnv();
    const owner = (await getAdmin(env, 'owner@example.com'))!;
    await addAdmin(env, owner, 'a@example.com', 'admin');
    const admin = (await getAdmin(env, 'a@example.com'))!;
    await expect(addAdmin(env, admin, 'b@example.com', 'admin')).rejects.toMatchObject({ status: 403 });
    await expect(removeAdmin(env, admin, 'owner@example.com')).rejects.toMatchObject({ status: 403 });
  });

  it('never removes the configured owner', async () => {
    const env = makeEnv();
    const owner = (await getAdmin(env, 'owner@example.com'))!;
    await addAdmin(env, owner, 'second@example.com', 'owner');
    const second = (await getAdmin(env, 'second@example.com'))!;
    await expect(removeAdmin(env, second, 'owner@example.com')).rejects.toMatchObject({ status: 409 });
  });

  it('removes a regular admin and rejects unknown ones', async () => {
    const env = makeEnv();
    const owner = (await getAdmin(env, 'owner@example.com'))!;
    await addAdmin(env, owner, 'a@example.com', 'admin');
    await removeAdmin(env, owner, 'a@example.com');
    expect(await getAdmin(env, 'a@example.com')).toBeNull();
    await expect(removeAdmin(env, owner, 'a@example.com')).rejects.toMatchObject({ status: 404 });
  });

  it('rejects an invalid email or role', async () => {
    const env = makeEnv();
    const owner = (await getAdmin(env, 'owner@example.com'))!;
    await expect(addAdmin(env, owner, 'not-an-email', 'admin')).rejects.toMatchObject({ status: 422 });
    await expect(addAdmin(env, owner, 'a@example.com', 'root' as 'admin')).rejects.toMatchObject({ status: 422 });
  });

  it('does not overwrite an existing admin', async () => {
    const env = makeEnv();
    const owner = (await getAdmin(env, 'owner@example.com'))!;
    await addAdmin(env, owner, 'a@example.com', 'admin');
    await expect(addAdmin(env, owner, 'A@example.com', 'owner')).rejects.toMatchObject({ status: 409 });
    expect((await getAdmin(env, 'a@example.com'))?.role).toBe('admin');
  });
});
