import { strings } from './strings';

export interface ApiPack {
  id: string;
  repo: string;
}
export interface ApiAdmin {
  email: string;
  role: 'owner' | 'admin';
  addedBy?: string;
}
export interface ApiBuild {
  id: number;
  status: string;
  conclusion: string | null;
  createdAt: string;
  url: string;
}

function el<K extends keyof HTMLElementTagNameMap>(tag: K, text?: string, attrs: Record<string, string> = {}): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
  return node;
}

function table(headers: string[]): { table: HTMLTableElement; body: HTMLTableSectionElement } {
  const t = el('table');
  const head = el('thead');
  const row = el('tr');
  for (const h of headers) row.append(el('th', h));
  head.append(row);
  const body = el('tbody');
  t.append(head, body);
  return { table: t, body };
}

export function renderPacks(root: HTMLElement, packs: ApiPack[], onRemove: (id: string) => void): void {
  root.replaceChildren();
  if (packs.length === 0) {
    root.append(el('p', strings.packs.empty));
    return;
  }
  const { table: t, body } = table([strings.packs.id, strings.packs.repo, '']);
  for (const pack of packs) {
    const row = el('tr');
    const button = el('button', strings.packs.remove, { type: 'button', 'data-id': pack.id });
    button.addEventListener('click', () => onRemove(pack.id));
    const action = el('td');
    action.append(button);
    row.append(el('td', pack.id), el('td', pack.repo), action);
    body.append(row);
  }
  root.append(t);
}

export function renderBuilds(root: HTMLElement, builds: ApiBuild[]): void {
  root.replaceChildren();
  if (builds.length === 0) {
    root.append(el('p', strings.builds.empty));
    return;
  }
  const { table: t, body } = table([strings.builds.status, strings.builds.date, strings.builds.run]);
  for (const build of builds) {
    const row = el('tr');
    const link = el('a', `#${build.id}`, { href: build.url, rel: 'noopener noreferrer' });
    const cell = el('td');
    cell.append(link);
    row.append(el('td', build.conclusion ?? build.status), el('td', build.createdAt), cell);
    body.append(row);
  }
  root.append(t);
}

export function renderAdmins(
  root: HTMLElement,
  admins: ApiAdmin[],
  role: ApiAdmin['role'],
  handlers: { onAdd: (email: string, role: ApiAdmin['role']) => void; onRemove: (email: string) => void },
): void {
  root.replaceChildren();
  const isOwner = role === 'owner';
  const { table: t, body } = table([strings.admins.email, strings.admins.role, '']);
  for (const admin of admins) {
    const row = el('tr');
    const action = el('td');
    if (isOwner && admin.addedBy !== 'system') {
      const button = el('button', strings.admins.remove, { type: 'button', 'data-email': admin.email });
      button.addEventListener('click', () => handlers.onRemove(admin.email));
      action.append(button);
    }
    row.append(el('td', admin.email), el('td', admin.role), action);
    body.append(row);
  }
  root.append(t);

  if (!isOwner) return;
  const form = el('form');
  const email = el('input', undefined, { name: 'email', type: 'email', required: '', placeholder: strings.admins.email });
  const select = el('select', undefined, { name: 'role' });
  for (const value of ['admin', 'owner']) select.append(el('option', value, { value }));
  form.append(email, select, el('button', strings.admins.add, { type: 'submit' }));
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    handlers.onAdd(email.value.trim(), select.value as ApiAdmin['role']);
  });
  root.append(form);
}

export function showError(root: HTMLElement, message: string | null): void {
  root.querySelector('[role="alert"]')?.remove();
  if (message) root.prepend(el('p', message, { role: 'alert', class: 'error' }));
}
