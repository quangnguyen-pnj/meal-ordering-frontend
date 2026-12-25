import type { MyDayRegistrationView, MyDayView, MyRegistrationWeekView } from '@/lib/api-types';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MealsScreen } from './meals-screen';

// CR 2026-12-25: "Đặt cơm", today and the week on one screen.

const controls = vi.hoisted(() => ({
  autoSignOut: null as { idleSeconds: number; successSeconds: number } | null,
  signOut: vi.fn(async () => undefined),
}));
vi.mock('@/components/app-shell/shared-session', () => ({
  useSessionControls: () => controls,
}));

afterEach(() => {
  vi.unstubAllGlobals();
  controls.autoSignOut = null;
  controls.signOut.mockClear();
});

const MAN = { id: 'MAN', name: 'Mặn', color: '#b45309' };
const CHAY = { id: 'CHAY', name: 'Chay', color: '#15803d' };

const day = (
  date: string,
  quantities: { ga?: number; chay?: number } = {},
  window: MyDayView['window'] = 'OPEN',
): MyDayView => ({
  date,
  window,
  lockAt: `${date}T01:00:00.000Z`,
  items: [
    {
      menuItemId: `${date}-ga`,
      displayName: '[Mặn] Cơm gà',
      type: MAN,
      quantity: quantities.ga ?? 0,
      forecast: 0,
      replacedAfterClose: null,
    },
    {
      menuItemId: `${date}-chay`,
      displayName: '[Chay] Đậu hũ',
      type: CHAY,
      quantity: quantities.chay ?? 0,
      forecast: 0,
      replacedAfterClose: null,
    },
  ],
  needsReselect: [],
  desserts: ['Chuối'],
  actualTotal: (quantities.ga ?? 0) + (quantities.chay ?? 0),
  forecastTotal: null,
  changed: false,
  extra: false,
});

const week = (days: MyDayView[], forecastTaken = false): MyRegistrationWeekView => ({
  state: 'PUBLISHED',
  weekStart: '2026-12-28',
  currentWeekStart: '2026-12-21',
  canteenName: 'Nhà ăn A',
  closeAt: '2026-12-24T17:00:00.000Z',
  forecastTaken,
  noForecast: false,
  days,
  totalMeals: 0,
});

const todayView: MyDayRegistrationView = {
  state: 'DAY',
  date: '2026-12-24',
  canteenName: 'Nhà ăn A',
  closeAt: '2026-12-17T17:00:00.000Z',
  forecastTaken: true,
  now: '2026-12-24T00:00:00.000Z',
  attendance: null,
  closed: null,
  day: day('2026-12-24', { ga: 1 }),
};

/** Answers the API like the server: the week, today, and a week save. */
function stubApi(view: MyRegistrationWeekView, saved?: MyRegistrationWeekView) {
  const fetch = vi.fn(async (url: string, init?: RequestInit) => {
    if (url.startsWith('/api/registrations/me/day')) {
      return new Response(JSON.stringify(todayView), { status: 200 });
    }
    if (init?.method === 'PUT') {
      const body = JSON.parse(String(init.body)) as { days: Array<{ date: string }> };
      return new Response(
        JSON.stringify({ changedDays: body.days.map((d) => d.date), view: saved ?? view }),
        { status: 200 },
      );
    }
    return new Response(JSON.stringify(view), { status: 200 });
  });
  vi.stubGlobal('fetch', fetch);
  return fetch;
}

const show = () =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MealsScreen />
    </QueryClientProvider>,
  );

describe('MealsScreen', () => {
  it("shows today's meal on top, above the week", async () => {
    stubApi(week([day('2026-12-28'), day('2026-12-29')]));
    show();
    const today = await screen.findByRole('region', { name: 'Hôm nay' });
    expect(today).toHaveTextContent('Thứ Năm 24/12');
    expect(today).toHaveTextContent(/1 ×\s*Mặn\s*Cơm gà/);
    expect(within(today).getByRole('button', { name: /Đổi món hôm nay/ })).toBeVisible();
  });

  it('BR-20: orders several dishes and portions on one day and stays on that day', async () => {
    stubApi(week([day('2026-12-28'), day('2026-12-29')]));
    show();
    await userEvent.click(await screen.findByRole('button', { name: 'Chọn 1 suất [Mặn] Cơm gà' }));
    await userEvent.click(screen.getByRole('button', { name: 'Thêm 1 suất [Mặn] Cơm gà' }));
    await userEvent.click(screen.getByRole('button', { name: 'Chọn 1 suất [Chay] Đậu hũ' }));

    expect(screen.getByRole('button', { name: 'Bớt 1 suất [Mặn] Cơm gà' })).toBeVisible();
    expect(screen.getByRole('button', { name: 'Bớt 1 suất [Chay] Đậu hũ' })).toBeVisible();
    // Choosing never moves on to the next day (product owner, 2026-12-25).
    expect(screen.getByRole('tab', { selected: true })).toHaveTextContent('T2');
    expect(screen.getByRole('tabpanel')).toHaveTextContent('3 suất');
    expect(screen.getByText('1 ngày chưa lưu')).toBeVisible();
  });

  it('reviews only the changed days, saves them and lists what was saved', async () => {
    const saved = week([day('2026-12-28', { ga: 2, chay: 1 }), day('2026-12-29')]);
    const fetch = stubApi(week([day('2026-12-28'), day('2026-12-29')]), saved);
    show();
    await userEvent.click(await screen.findByRole('button', { name: 'Chọn 1 suất [Mặn] Cơm gà' }));
    await userEvent.click(screen.getByRole('button', { name: 'Thêm 1 suất [Mặn] Cơm gà' }));
    await userEvent.click(screen.getByRole('button', { name: 'Chọn 1 suất [Chay] Đậu hũ' }));
    await userEvent.click(screen.getByRole('button', { name: /Xem lại & lưu/ }));

    const dialog = await screen.findByRole('dialog', { name: 'Xem lại trước khi lưu' });
    const rows = within(dialog)
      .getAllByRole('listitem')
      .filter((li) => li.textContent?.includes('Thứ'));
    expect(rows).toHaveLength(1);
    expect(rows[0]).toHaveTextContent('Thứ Hai 28/12');
    expect(rows[0]).toHaveTextContent('Mới');
    await userEvent.click(within(dialog).getByRole('button', { name: /Xác nhận đặt cơm/ }));

    expect(await screen.findByText('Đặt cơm thành công')).toBeVisible();
    expect(screen.getByText('Đã lưu 1 ngày')).toBeVisible();
    const put = fetch.mock.calls.find(([, init]) => init?.method === 'PUT');
    expect(JSON.parse(String(put![1]!.body))).toEqual({
      weekStart: '2026-12-28',
      days: [
        {
          date: '2026-12-28',
          lines: [
            { menuItemId: '2026-12-28-ga', quantity: 2 },
            { menuItemId: '2026-12-28-chay', quantity: 1 },
          ],
        },
      ],
    });
  });

  it('"Không đặt cơm" clears the day, reviewed as removed', async () => {
    stubApi(week([day('2026-12-28', { ga: 1 }), day('2026-12-29')]));
    show();
    await userEvent.click(await screen.findByRole('button', { name: 'Không đặt cơm ngày này' }));
    expect(screen.getByRole('button', { name: 'Chọn 1 suất [Mặn] Cơm gà' })).toBeVisible();
    await userEvent.click(screen.getByRole('button', { name: /Xem lại & lưu/ }));
    expect(await screen.findByRole('dialog')).toHaveTextContent('Bỏ');
  });

  it('BR-24: a locked day shows its meals and cannot be changed', async () => {
    stubApi(week([day('2026-12-28', { ga: 1 }, 'LOCKED'), day('2026-12-29')]));
    show();
    await userEvent.click(await screen.findByRole('tab', { name: /T2/ }));
    const panel = screen.getByRole('tabpanel');
    expect(panel).toHaveTextContent('Đã khóa');
    expect(within(panel).queryByRole('button', { name: /Chọn 1 suất/ })).toBeNull();
    expect(within(panel).queryByRole('button', { name: /Thêm 1 suất/ })).toBeNull();
  });

  it('BR-07: the forecast is behind a link once taken', async () => {
    stubApi(week([day('2026-12-28'), day('2026-12-29')], true));
    show();
    await userEvent.click(await screen.findByRole('button', { name: /Dự trù đã chốt/ }));
    expect(await screen.findByRole('dialog', { name: 'Dự trù đã chốt' })).toBeVisible();
  });

  it('a shared session signs out by itself after the success screen', async () => {
    controls.autoSignOut = { idleSeconds: 120, successSeconds: 1 };
    stubApi(week([day('2026-12-28'), day('2026-12-29')]));
    show();
    await userEvent.click(await screen.findByRole('button', { name: 'Chọn 1 suất [Mặn] Cơm gà' }));
    await userEvent.click(screen.getByRole('button', { name: /Xem lại & lưu/ }));
    await userEvent.click(await screen.findByRole('button', { name: /Xác nhận đặt cơm/ }));
    expect(await screen.findByText(/Tự đăng xuất sau \d giây/)).toBeVisible();
    await waitFor(() => expect(controls.signOut).toHaveBeenCalledTimes(1), { timeout: 3000 });
  });
});
