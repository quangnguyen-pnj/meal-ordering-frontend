import type { BannerView } from '@/lib/api-types';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { TaskMenu } from './task-menu';
import { useAdminTasks, useBanners } from './use-banners';

let pathname = '/meals';
vi.mock('next/navigation', () => ({
  usePathname: () => pathname,
  useRouter: () => ({ push: vi.fn() }),
}));

afterEach(() => {
  vi.unstubAllGlobals();
  pathname = '/meals';
});

const menu = (weekStart: string): BannerView => ({
  id: `menu-not-published:ct_gv:${weekStart}`,
  severity: 'warning',
  kind: 'MENU_NOT_PUBLISHED',
  params: { canteen: 'Nhà ăn Gò Vấp', weekStart },
});
const finalize = (date: string): BannerView => ({
  id: `day-not-finalized:${date}`,
  severity: 'warning',
  kind: 'DAY_NOT_FINALIZED',
  params: { date },
});

/** The API's current answer; changing `items` is what another admin, or midnight, does. */
const stubApi = (state: { items: BannerView[]; factsFail?: boolean; late?: boolean }) => {
  const fetch = vi.fn(async (url: string) => {
    if (url === '/api/me/banners') return Response.json({ items: state.items });
    if (state.factsFail) return new Response('{}', { status: 500 });
    if (url === '/api/admin/settings')
      return Response.json({ items: [{ key: 'close.autoFinalizeAt', value: '12:00' }] });
    return Response.json({
      status: 'NEW',
      closeAt: '2027-02-25T17:00:00Z',
      publishWindow: state.late ? 'LATE' : 'ON_TIME',
    });
  });
  vi.stubGlobal('fetch', fetch);
  return fetch;
};

function Shell({ initial }: { initial: BannerView[] }) {
  return <TaskMenu tasks={useAdminTasks('u1', useBanners('u1', initial))} />;
}

const show = (initial: BannerView[]) => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const ui = () => (
    <QueryClientProvider client={client}>
      <Shell initial={initial} />
    </QueryClientProvider>
  );
  const result = render(ui());
  return {
    ...result,
    goTo: (path: string) => {
      pathname = path;
      result.rerender(ui());
    },
  };
};

describe('TaskMenu', () => {
  it('shows nothing and asks the API nothing without a task', () => {
    const fetch = stubApi({ items: [] });
    const { container } = show([]);
    expect(container).toBeEmptyDOMElement();
    expect(fetch).not.toHaveBeenCalled();
  });

  it('names the first task on the button and lists all of them with links', async () => {
    const items = [menu('2027-03-01'), finalize('2027-02-24')];
    stubApi({ items });
    show(items);
    const button = screen.getByRole('button', { name: '2 việc cần làm: Chốt số suất ăn hôm nay' });
    expect(button).toHaveTextContent('Chốt số suất ăn hôm nay');
    // Rings again and again while urgent, but not over the open list.
    expect(button.querySelector('svg')).toHaveClass('animate-bell');
    await userEvent.click(button);
    expect(button.querySelector('svg')).not.toHaveClass('animate-bell');
    expect(await screen.findByText(/tự chốt lúc 12:00/)).toBeVisible();
    expect(await screen.findByText(/23:59 Thứ Năm 25\/02/)).toBeVisible();
    expect(screen.getAllByRole('link').map((a) => a.getAttribute('href'))).toEqual([
      '/admin/reconciliation',
      '/admin/menu?canteen=ct_gv&week=2027-03-01',
    ]);
    // Closing the list never hides the task (no dismissal).
    await userEvent.keyboard('{Escape}');
    expect(screen.getByRole('button', { name: /2 việc cần làm/ })).toBeVisible();
  });

  it('BR-06: shows only the bell and the count while the menu still has time', async () => {
    const items = [menu('2027-03-01')];
    stubApi({ items });
    show(items);
    const button = screen.getByRole('button', {
      name: '1 việc cần làm: Công bố thực đơn tuần sau',
    });
    expect(button).toHaveTextContent(/^1$/);
    expect(button.querySelector('svg')).toHaveClass('animate-bell-once');
    await userEvent.click(button);
    // Still neutral once the deadline is known.
    expect(await screen.findByText(/23:59 Thứ Năm 25\/02/)).toBeVisible();
    expect(button).toHaveTextContent(/^1$/);
  });

  it('BR-06: names the menu task on the button once it is overdue', async () => {
    const items = [menu('2027-03-01')];
    stubApi({ items, late: true });
    show(items);
    await waitFor(() =>
      expect(screen.getByRole('button')).toHaveTextContent('Công bố thực đơn tuần sau'),
    );
  });

  it('does not link to the screen that is already open', async () => {
    pathname = '/admin/reconciliation';
    const items = [finalize('2027-02-24')];
    stubApi({ items });
    show(items);
    await userEvent.click(screen.getByRole('button'));
    expect(screen.queryByRole('link')).toBeNull();
    expect(screen.getByText('Thực hiện ngay trên màn hình này.')).toBeVisible();
  });

  it('BR-43: a task another admin has done goes away without a reload', async () => {
    const state = { items: [finalize('2027-02-24')] };
    stubApi(state);
    const { goTo } = show(state.items);
    expect(screen.getByRole('button')).toBeVisible();
    state.items = [];
    goTo('/history');
    await waitFor(() => expect(screen.queryByRole('button')).toBeNull());
  });

  it('BR-06 / BR-43: finishing one day or week does not hide the next one', async () => {
    const state = { items: [finalize('2027-02-24'), menu('2027-03-01')] };
    stubApi(state);
    const { goTo } = show(state.items);
    state.items = [];
    goTo('/history');
    await waitFor(() => expect(screen.queryByRole('button')).toBeNull());
    state.items = [finalize('2027-03-01'), menu('2027-03-08')];
    goTo('/meals');
    await userEvent.click(await screen.findByRole('button', { name: /2 việc cần làm/ }));
    expect(screen.getByText(/Thứ Hai 01\/03\/2027/)).toBeVisible();
    expect(screen.getByText(/08\/03 – 14\/03\/2027/)).toBeVisible();
  });

  it('still shows the task when its deadline cannot be read', async () => {
    const items = [menu('2027-03-01')];
    const fetch = stubApi({ items, factsFail: true });
    show(items);
    await waitFor(() => expect(fetch).toHaveBeenCalled());
    await userEvent.click(screen.getByRole('button', { name: /Công bố thực đơn tuần sau/ }));
    expect(screen.getByText('01/03 – 07/03/2027 · Nhà ăn Gò Vấp')).toBeVisible();
    expect(screen.queryByText('Quá hạn')).toBeNull();
  });
});
