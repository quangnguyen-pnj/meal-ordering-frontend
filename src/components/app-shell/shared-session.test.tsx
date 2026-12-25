import type { SessionUser } from '@/lib/api-types';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, renderHook, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useIdleTimer } from '@/hooks/use-idle-timer';
import { SessionControlsProvider } from './shared-session';
import { EmployeeShell } from './employee-shell';
import { UnsavedChangesProvider } from './unsaved-changes';

// CR 2026-12-25: a QR session on a shared tablet or laptop.

const replace = vi.fn();
const push = vi.fn();
vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace, push, refresh: vi.fn() }),
  usePathname: () => '/meals',
}));
const toast = vi.hoisted(() => ({ info: vi.fn(), success: vi.fn(), error: vi.fn() }));
vi.mock('sonner', () => ({ toast }));

afterEach(() => {
  vi.unstubAllGlobals();
  replace.mockClear();
  push.mockClear();
  Object.values(toast).forEach((f) => f.mockClear());
});

const user = (over: Partial<SessionUser> = {}): SessionUser => ({
  id: 'emp-1',
  employeeCode: 'PNJP000070',
  name: 'Lê Kiều',
  email: null,
  roles: ['EMPLOYEE'],
  factoryId: 'fac',
  mealUnitId: 'mu',
  deptAdminOrgUnitIds: [],
  pinMustChange: false,
  signedInWithQr: true,
  autoSignOut: { idleSeconds: 120, successSeconds: 8 },
  ...over,
});

const QR = '123456789012' + '0'.repeat(30);

/** What a USB scanner in keyboard mode sends: one key every 5 ms, then Enter. */
function scan(text: string) {
  let at = 1e13;
  for (const key of [...text.split(''), 'Enter']) {
    const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
    Object.defineProperty(event, 'timeStamp', { value: at });
    at += 5;
    (document.activeElement ?? document.body).dispatchEvent(event);
  }
}

const mount = (who: SessionUser) =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <UnsavedChangesProvider>
        <SessionControlsProvider user={who}>
          <EmployeeShell user={who} banners={[]}>
            <p>screen</p>
          </EmployeeShell>
        </SessionControlsProvider>
      </UnsavedChangesProvider>
    </QueryClientProvider>,
  );

describe('shared session', () => {
  it('shows who is signed in, the three employee screens and "Xong", never an admin screen', () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('{"items":[]}', { status: 200 })),
    );
    mount(user());
    expect(screen.getByText('Lê Kiều')).toBeVisible();
    expect(screen.getByText('PNJP000070')).toBeVisible();
    const links = screen.getAllByRole('link').map((a) => a.getAttribute('href'));
    expect(links).toEqual(['/meals', '/team', '/history']);
    expect(screen.getByRole('button', { name: 'Xong, đăng xuất' })).toBeVisible();
  });

  it('a QR session has no "Mã QR đăng nhập" button: the device is shared', () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('{"items":[]}', { status: 200 })),
    );
    mount(user());
    expect(screen.queryByRole('button', { name: 'Mã QR đăng nhập' })).toBeNull();
  });

  it('an employee signed in with the PIN gets the same tabs, plus their own QR', () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('{"items":[]}', { status: 200 })),
    );
    mount(user({ signedInWithQr: false }));
    const links = screen.getAllByRole('link').map((a) => a.getAttribute('href'));
    expect(links).toEqual(['/meals', '/team', '/history']);
    expect(screen.getByRole('button', { name: 'Mã QR đăng nhập' })).toBeVisible();
    expect(screen.getByRole('button', { name: 'Xong, đăng xuất' })).toBeVisible();
  });

  it('"Xong" signs out and returns to the scan screen', async () => {
    const fetch = vi.fn(async () => new Response(null, { status: 204 }));
    vi.stubGlobal('fetch', fetch);
    mount(user());
    act(() => screen.getByRole('button', { name: 'Xong, đăng xuất' }).click());
    await waitFor(() => expect(replace).toHaveBeenCalledWith('/login'));
    expect(fetch).toHaveBeenCalledWith('/api/auth/logout', expect.anything());
  });

  it('a scan by another person hands the device to them', async () => {
    const fetch = vi.fn(
      async () =>
        new Response(JSON.stringify({ user: user({ id: 'emp-2', name: 'Trần An' }) }), {
          status: 200,
        }),
    );
    vi.stubGlobal('fetch', fetch);
    mount(user());
    act(() => scan(QR));
    await waitFor(() => expect(replace).toHaveBeenCalledWith('/meals'));
    expect(fetch).toHaveBeenCalledWith('/api/auth/qr/login', expect.anything());
    expect(toast.success).toHaveBeenCalledWith('Đã chuyển sang Trần An.');
  });

  it('a scan by the same person keeps their screen', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(JSON.stringify({ user: user() }), { status: 200 })),
    );
    mount(user());
    act(() => scan(QR));
    await waitFor(() => expect(toast.info).toHaveBeenCalledWith('Bạn đang đăng nhập.'));
    expect(replace).not.toHaveBeenCalled();
  });
});

describe('useIdleTimer', () => {
  it('warns in the last seconds, starts again on a touch, and expires once', async () => {
    const onExpire = vi.fn();
    const onActivity = vi.fn();
    const { result } = renderHook(() =>
      useIdleTimer({ idleMs: 1500, warnMs: 1200, onExpire, onActivity }),
    );
    await waitFor(() => expect(result.current.secondsLeft).not.toBeNull());
    act(() => {
      window.dispatchEvent(new Event('pointerdown'));
    });
    expect(onActivity).toHaveBeenCalled();
    expect(result.current.secondsLeft).toBeNull();
    await waitFor(() => expect(onExpire).toHaveBeenCalledTimes(1), { timeout: 3000 });
  });

  it('does nothing outside a shared session', async () => {
    const onExpire = vi.fn();
    renderHook(() => useIdleTimer({ idleMs: 50, warnMs: 20, onExpire, enabled: false }));
    await new Promise((r) => setTimeout(r, 200));
    expect(onExpire).not.toHaveBeenCalled();
  });
});
