import { renderAdmins, renderBuilds, renderPacks, showError, type ApiAdmin, type ApiBuild, type ApiPack } from './render';
import { strings } from './strings';

async function api<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
  const response = await fetch(path, {
    method,
    credentials: 'same-origin',
    headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = (await response.json().catch(() => ({}))) as { error?: string } & T;
  if (!response.ok) throw new Error(data.error ?? strings.loadFailed);
  return data;
}

const app = document.getElementById('app') as HTMLElement;
const panels = {
  packs: document.getElementById('panel-packs') as HTMLElement,
  builds: document.getElementById('panel-builds') as HTMLElement,
  admins: document.getElementById('panel-admins') as HTMLElement,
};
const status = document.getElementById('status') as HTMLElement;
let me: { email: string; role: ApiAdmin['role'] };

async function guard(action: () => Promise<void>): Promise<void> {
  try {
    showError(status, null);
    await action();
  } catch (error) {
    showError(status, (error as Error).message);
  }
}

async function loadPacks() {
  const packs = await api<ApiPack[]>('/api/packs');
  renderPacks(panels.packs, packs, (id) => {
    if (!confirm(strings.packs.confirmRemove)) return;
    void guard(async () => {
      await api(`/api/packs/${encodeURIComponent(id)}`, 'DELETE');
      await loadPacks();
    });
  });
  const form = document.createElement('form');
  const input = Object.assign(document.createElement('input'), { name: 'repo', required: true, placeholder: strings.packs.placeholder });
  const submit = Object.assign(document.createElement('button'), { type: 'submit', textContent: strings.packs.add });
  form.append(input, submit);
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    void guard(async () => {
      await api('/api/packs', 'POST', { repo: input.value.trim() });
      await loadPacks();
    });
  });
  panels.packs.append(form);
}

async function loadBuilds() {
  renderBuilds(panels.builds, await api<ApiBuild[]>('/api/builds'));
  const button = Object.assign(document.createElement('button'), { type: 'button', textContent: strings.builds.rebuild });
  button.addEventListener('click', () => void guard(async () => {
    await api('/api/rebuild', 'POST');
    await loadBuilds();
  }));
  panels.builds.append(button);
}

async function loadAdmins() {
  const admins = await api<ApiAdmin[]>('/api/admins');
  renderAdmins(panels.admins, admins, me.role, {
    onAdd: (email, role) => void guard(async () => {
      await api('/api/admins', 'POST', { email, role });
      await loadAdmins();
    }),
    onRemove: (email) => {
      if (!confirm(strings.admins.confirmRemove)) return;
      void guard(async () => {
        await api(`/api/admins/${encodeURIComponent(email)}`, 'DELETE');
        await loadAdmins();
      });
    },
  });
}

function select(tab: keyof typeof panels) {
  for (const [name, panel] of Object.entries(panels)) panel.hidden = name !== tab;
  void guard(async () => {
    if (tab === 'packs') await loadPacks();
    if (tab === 'builds') await loadBuilds();
    if (tab === 'admins') await loadAdmins();
  });
}

document.querySelectorAll<HTMLButtonElement>('nav button').forEach((button) =>
  button.addEventListener('click', () => select(button.dataset.tab as keyof typeof panels)),
);

void guard(async () => {
  me = await api('/api/me');
  (document.getElementById('who') as HTMLElement).textContent = me.email;
  app.hidden = false;
  select('packs');
});
