// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { renderAdmins, renderBuilds, renderPacks, showError } from '../../admin/render';

const root = () => document.createElement('div');

describe('renderPacks', () => {
  it('renders one row per pack and calls onRemove with the id', () => {
    const el = root();
    const onRemove = vi.fn();
    renderPacks(el, [{ id: 'a', repo: 'o/a' }, { id: 'b', repo: 'o/b' }], onRemove);
    expect(el.querySelectorAll('tbody tr')).toHaveLength(2);
    el.querySelector<HTMLButtonElement>('button[data-id="b"]')!.click();
    expect(onRemove).toHaveBeenCalledWith('b');
  });

  it('inserts user strings as text, never as markup', () => {
    const el = root();
    renderPacks(el, [{ id: 'x', repo: '<img src=x onerror=alert(1)>/y' }], () => {});
    expect(el.querySelector('img')).toBeNull();
    expect(el.textContent).toContain('<img src=x onerror=alert(1)>/y');
  });

  it('shows an empty state', () => {
    const el = root();
    renderPacks(el, [], () => {});
    expect(el.querySelector('tbody tr')).toBeNull();
    expect(el.textContent).not.toBe('');
  });
});

describe('renderAdmins', () => {
  const admins = [
    { email: 'o@x.com', role: 'owner' as const, addedBy: 'system' },
    { email: 'a@x.com', role: 'admin' as const, addedBy: 'o@x.com' },
  ];

  it('shows add and remove controls for owners', () => {
    const el = root();
    const handlers = { onAdd: vi.fn(), onRemove: vi.fn() };
    renderAdmins(el, admins, 'owner', handlers);
    expect(el.querySelector('form')).not.toBeNull();
    el.querySelector<HTMLButtonElement>('button[data-email="a@x.com"]')!.click();
    expect(handlers.onRemove).toHaveBeenCalledWith('a@x.com');
    expect(el.querySelector('button[data-email="o@x.com"]')).toBeNull();
  });

  it('offers Remove for stored owners but never for the configured one', () => {
    const el = root();
    renderAdmins(
      el,
      [
        { email: 'o@x.com', role: 'owner', addedBy: 'system' },
        { email: 'b@x.com', role: 'owner', addedBy: 'o@x.com' },
      ],
      'owner',
      { onAdd: vi.fn(), onRemove: vi.fn() },
    );
    expect(el.querySelector('button[data-email="b@x.com"]')).not.toBeNull();
    expect(el.querySelector('button[data-email="o@x.com"]')).toBeNull();
  });

  it('submits the add form with email and role', () => {
    const el = root();
    const onAdd = vi.fn();
    renderAdmins(el, admins, 'owner', { onAdd, onRemove: vi.fn() });
    el.querySelector<HTMLInputElement>('input[name="email"]')!.value = 'new@x.com';
    el.querySelector<HTMLSelectElement>('select[name="role"]')!.value = 'admin';
    el.querySelector('form')!.dispatchEvent(new Event('submit', { cancelable: true }));
    expect(onAdd).toHaveBeenCalledWith('new@x.com', 'admin');
  });

  it('hides all controls for plain admins', () => {
    const el = root();
    renderAdmins(el, admins, 'admin', { onAdd: vi.fn(), onRemove: vi.fn() });
    expect(el.querySelector('form')).toBeNull();
    expect(el.querySelector('button')).toBeNull();
  });
});

describe('renderBuilds and showError', () => {
  it('renders builds with a link to each run', () => {
    const el = root();
    renderBuilds(el, [{ id: 7, status: 'completed', conclusion: 'success', createdAt: '2026-12-13T00:00:00Z', url: 'https://gh/run/7' }]);
    expect(el.querySelector('a')?.getAttribute('href')).toBe('https://gh/run/7');
  });

  it('shows errors in an element with role alert', () => {
    const el = root();
    showError(el, 'categoria inválida');
    expect(el.querySelector('[role="alert"]')?.textContent).toBe('categoria inválida');
    showError(el, null);
    expect(el.querySelector('[role="alert"]')).toBeNull();
  });
});
