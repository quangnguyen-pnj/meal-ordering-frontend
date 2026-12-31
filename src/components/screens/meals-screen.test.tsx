import type {
  BannerView,
  MyDayRegistrationView,
  MyDayView,
  MyRegistrationWeekView,
} from '@/lib/api-types';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { TodayCard } from '@/components/meals/today-card';
import { bannersKey } from '@/lib/banners';
import { MealsScreen } from './meals-screen';

// CR 2026-12-25: "Đặt cơm", today and the week on one screen.

const controls = vi.hoisted(() => ({
  userId: 'u1',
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
      replacedFrom: null,
      replacedAfterClose: null,
    },
    {
      menuItemId: `${date}-chay`,
      displayName: '[Chay] Đậu hũ',
      type: CHAY,
      quantity: quantities.chay ?? 0,
      forecast: 0,
      replacedFrom: null,
      replacedAfterClose: null,
    },
  ],
  needsReselect: [],
  cancelledAtLock: [],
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

  describe('BR-14: a dish to choose again', () => {
    const REMOVED = [{ displayName: '[Mặn] Cá kho', quantity: 1 }];
    /** This week 21/12 has nothing to do; next week's 29/12 lost its dish until it is saved. */
    const stubWeeks = (dates: Record<string, MyDayView[]>, banners: BannerView[] = []) => {
      const state = { dates, banners };
      const fetch = vi.fn(async (url: string, init?: RequestInit) => {
        if (url.includes('/me/day')) return Response.json(todayView);
        if (url === '/api/me/banners') return Response.json({ items: state.banners });
        if (url.includes('/read')) {
          state.banners = [];
          return Response.json({});
        }
        const start = /weekStart=([\d-]+)/.exec(url)?.[1] ?? '2026-12-28';
        const view = { ...week(state.dates[start] ?? []), weekStart: start };
        if (init?.method === 'PUT') return Response.json({ changedDays: ['2026-12-29'], view });
        return Response.json(view);
      });
      vi.stubGlobal('fetch', fetch);
      return { fetch, state };
    };
    const pending = { ...day('2026-12-29'), needsReselect: REMOVED };

    it('asks once, under the page title, with the key words in bold', async () => {
      stubWeeks({ '2026-12-28': [day('2026-12-28'), pending] });
      show();
      const alert = await screen.findByRole('status');
      expect(alert).toHaveTextContent(
        'Món bạn đặt đã bị bỏ khỏi thực đơn. Vui lòng chọn lại đúng hạn, nếu không suất sẽ bị hủy.Thứ Ba 29/12: [Mặn] Cá khoHạn chọn lại: 08:00 ngày 29/12',
      );
      expect([...alert.querySelectorAll('strong')].map((s) => s.textContent)).toEqual([
        'Món bạn đặt đã bị bỏ khỏi thực đơn.',
        '[Mặn] Cá kho',
        '08:00 ngày 29/12',
      ]);
      const title = screen.getByRole('heading', { name: 'Đặt cơm' });
      const today = await screen.findByRole('region', { name: 'Hôm nay' });
      expect(title.compareDocumentPosition(alert)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
      expect(alert.compareDocumentPosition(today)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
      await userEvent.click(screen.getByRole('tab', { name: /T3/ }));
      expect(screen.getAllByText(/bị bỏ khỏi thực đơn/)).toHaveLength(1);
    });

    it('says it once for several days, with the deadline and one button a day', async () => {
      const two = [REMOVED[0]!, { displayName: '[Mặn] Thịt luộc', quantity: 1 }];
      stubWeeks({
        '2026-12-28': [
          { ...day('2026-12-29'), needsReselect: two },
          { ...day('2026-12-31'), needsReselect: REMOVED },
        ],
      });
      show();
      const alert = await screen.findByRole('status');
      expect(within(alert).getAllByText(/bị bỏ khỏi thực đơn/)).toHaveLength(1);
      const rows = within(alert).getAllByRole('listitem');
      expect(rows).toHaveLength(2);
      expect(rows[0]).toHaveTextContent(
        'Thứ Ba 29/12: [Mặn] Cá kho, [Mặn] Thịt luộcHạn chọn lại: 08:00 ngày 29/12',
      );
      expect(rows[1]).toHaveTextContent(
        'Thứ Năm 31/12: [Mặn] Cá khoHạn chọn lại: 08:00 ngày 31/12',
      );
      for (const row of rows) expect(within(row).getAllByRole('button')).toHaveLength(1);
      expect(within(alert).queryByRole('button', { name: /Xem thêm/ })).toBeNull();
    });

    it('shows the two nearest days of several, the others behind "Xem thêm"', async () => {
      const dates = ['2026-12-31', '2026-12-29', '2027-01-01', '2026-12-30'];
      stubWeeks({
        '2026-12-28': dates.map((d) => ({ ...day(d), needsReselect: REMOVED })),
      });
      show();
      const alert = await screen.findByRole('status');
      const shown = () =>
        within(alert)
          .getAllByRole('listitem')
          .map((row) => row.textContent?.match(/\d\d\/\d\d/)?.[0]);
      expect(alert).toHaveTextContent('Món bạn đặt đã bị bỏ khỏi thực đơn ở 4 ngày.');
      expect(shown()).toEqual(['29/12', '30/12']);
      const more = within(alert).getByRole('button', { name: 'Xem thêm 2 ngày' });
      expect(more).toHaveAttribute('aria-expanded', 'false');
      await userEvent.click(more);
      expect(shown()).toEqual(['29/12', '30/12', '31/12', '01/01']);
      await userEvent.click(within(alert).getByRole('button', { name: 'Thu gọn' }));
      expect(shown()).toEqual(['29/12', '30/12']);
    });

    it('also asks for the week that is not open, and opens that day', async () => {
      Element.prototype.scrollIntoView = vi.fn();
      stubWeeks({
        '2026-12-28': [day('2026-12-28')],
        '2026-12-21': [{ ...day('2026-12-24'), needsReselect: REMOVED }],
      });
      show();
      await userEvent.click(
        await screen.findByRole('button', { name: 'Chọn lại món Thứ Năm 24/12' }),
      );
      expect(await screen.findByRole('tab', { selected: true })).toHaveTextContent('24/12');
      expect(Element.prototype.scrollIntoView).toHaveBeenCalled();
    });

    it('"Không đặt cơm" is not chosen until pressed; saving it gives the meal up', async () => {
      const other = { ...day('2026-12-30'), needsReselect: REMOVED };
      const { fetch, state } = stubWeeks({ '2026-12-28': [pending, other] });
      show();
      const none = await screen.findByRole('button', { name: 'Không đặt cơm ngày này' });
      const review = screen.getByRole('button', { name: /Xem lại & lưu/ });
      expect(none).toHaveAttribute('aria-pressed', 'false');
      expect(review).toBeDisabled();

      await userEvent.click(none);
      expect(none).toHaveAttribute('aria-pressed', 'true');
      expect(screen.getByText('1 ngày chưa lưu')).toBeVisible();
      await userEvent.click(screen.getByRole('button', { name: 'Hoàn tác' }));
      expect(none).toHaveAttribute('aria-pressed', 'false');
      expect(review).toBeDisabled();

      await userEvent.click(none);
      await userEvent.click(review);
      // The removed dish is named by the alert only; the person removes nothing they can see.
      const dialog = await screen.findByRole('dialog');
      expect(within(dialog).getByRole('listitem')).toHaveTextContent(
        /^Thứ Ba 29\/12Không đặt cơm$/,
      );
      state.dates = { '2026-12-28': [day('2026-12-29'), other] };
      await userEvent.click(within(dialog).getByRole('button', { name: /Xác nhận/ }));
      await screen.findByText('Đã lưu 1 ngày');
      const put = fetch.mock.calls.find(([, init]) => init?.method === 'PUT');
      expect(JSON.parse(String(put![1]!.body)).days).toEqual([{ date: '2026-12-29', lines: [] }]);
      await userEvent.click(screen.getByRole('button', { name: 'Xong' }));
      expect(screen.getByRole('status')).toHaveTextContent('Thứ Tư 30/12');
      expect(screen.getByRole('status')).not.toHaveTextContent('Thứ Ba 29/12');
    });

    it('choosing a dish after "Không đặt cơm" and taking it off leaves the meal waiting', async () => {
      stubWeeks({ '2026-12-28': [pending] });
      show();
      await userEvent.click(await screen.findByRole('button', { name: 'Không đặt cơm ngày này' }));
      await userEvent.click(screen.getByRole('button', { name: 'Chọn 1 suất [Mặn] Cơm gà' }));
      await userEvent.click(screen.getByRole('button', { name: 'Bớt 1 suất [Mặn] Cơm gà' }));
      expect(screen.getByText('Đã lưu hết')).toBeVisible();
    });

    it('today does not say "no meal" while a meal waits for a new choice', () => {
      const view = {
        ...todayView,
        day: { ...day('2026-12-24'), needsReselect: REMOVED },
      } as MyDayRegistrationView;
      render(<TodayCard view={view} loading={false} />);
      const today = screen.getByRole('region', { name: 'Hôm nay' });
      expect(today).toHaveTextContent('Cần chọn lại');
      expect(today).not.toHaveTextContent('Hôm nay bạn không đặt cơm');
    });

    it('is not shown for a locked day', async () => {
      stubWeeks({ '2026-12-28': [{ ...pending, window: 'LOCKED' }, day('2026-12-30')] });
      show();
      await screen.findByRole('tab', { name: /T3/ });
      expect(screen.queryByRole('status')).toBeNull();
    });

    it('after the lock, names the cancelled dish inside the day, without an alert', async () => {
      const cancelled = {
        ...day('2026-12-29', {}, 'LOCKED'),
        cancelledAtLock: REMOVED,
      };
      stubWeeks({ '2026-12-28': [cancelled, day('2026-12-30')] });
      show();
      const tab = await screen.findByRole('tab', { name: /T3/ });
      expect(tab).toHaveTextContent('Đã hủy');
      expect(screen.queryByRole('status')).toBeNull();
      await userEvent.click(tab);
      const panel = screen.getByRole('tabpanel');
      expect(panel).toHaveTextContent(
        'Món [Mặn] Cá kho đã bị bỏ khỏi thực đơn. Suất này đã bị hủy vì chưa chọn lại trước 08:00.',
      );
      expect(within(panel).queryByRole('button', { name: /Không đặt cơm/ })).toBeNull();
      await userEvent.click(screen.getByRole('tab', { name: /T4/ }));
      expect(screen.queryByText(/đã bị hủy/)).toBeNull();
    });

    it('keeps the other meals of a day that lost one dish at the lock', async () => {
      const partly = {
        ...day('2026-12-29', { ga: 1 }, 'LOCKED'),
        cancelledAtLock: REMOVED,
      };
      stubWeeks({ '2026-12-28': [partly] });
      show();
      const tab = await screen.findByRole('tab', { name: /T3/ });
      expect(tab).toHaveTextContent('Đã khóa · 1');
      expect(screen.getByRole('tabpanel')).toHaveTextContent('đã bị hủy');
    });

    it('today says the meal was cancelled, not that nothing was ordered', () => {
      const view = {
        ...todayView,
        day: { ...day('2026-12-28', {}, 'LOCKED'), cancelledAtLock: REMOVED },
      } as MyDayRegistrationView;
      render(<TodayCard view={view} loading={false} />);
      const today = screen.getByRole('region', { name: 'Hôm nay' });
      expect(today).toHaveTextContent('đã bị hủy vì chưa chọn lại trước 08:00');
      expect(today).not.toHaveTextContent('Hôm nay bạn không đặt cơm');
    });

    it('still works with an API that does not send cancelledAtLock yet', async () => {
      const { cancelledAtLock: _, ...old } = day('2026-12-29', {}, 'LOCKED');
      stubWeeks({ '2026-12-28': [old as MyDayView] });
      show();
      expect(await screen.findByRole('tab', { name: /T3/ })).toHaveTextContent('Đã khóa');
      expect(screen.getByRole('tabpanel')).toBeVisible();
    });

    it('goes away once the day is saved', async () => {
      const { state } = stubWeeks({ '2026-12-28': [pending] });
      show();
      await screen.findByRole('status');
      await userEvent.click(screen.getByRole('button', { name: 'Chọn 1 suất [Mặn] Cơm gà' }));
      expect(screen.getByRole('status')).toBeVisible(); // Chosen, not saved yet.
      state.dates['2026-12-28'] = [day('2026-12-29', { ga: 1 })];
      await userEvent.click(screen.getByRole('button', { name: /Xem lại & lưu/ }));
      await userEvent.click(await screen.findByRole('button', { name: /Xác nhận đặt cơm/ }));
      await waitFor(() => expect(screen.queryByText(/bị bỏ khỏi thực đơn/)).toBeNull());
    });

    it('reloads the week for a notice that arrives while the page is open, then marks it read', async () => {
      const { fetch, state } = stubWeeks({ '2026-12-28': [day('2026-12-29', { ga: 1 })] });
      const client = new QueryClient();
      render(
        <QueryClientProvider client={client}>
          <MealsScreen />
        </QueryClientProvider>,
      );
      await screen.findByRole('tab', { name: /T3/ });
      state.dates['2026-12-28'] = [pending];
      state.banners = [
        {
          id: 'notification:n2',
          severity: 'info',
          kind: 'NOTIFICATION',
          notificationId: 'n2',
          notificationType: 'MENU_DISH_REMOVED',
          params: { date: '2026-12-29', dish: '[Mặn] Cá kho', lockTime: '08:00' },
        },
      ];
      act(() => void client.setQueryData(bannersKey('u1'), state.banners));
      expect(await screen.findByText(/Vui lòng chọn lại/)).toBeVisible();
      await waitFor(() =>
        expect(fetch).toHaveBeenCalledWith('/api/me/notifications/n2/read', expect.anything()),
      );
    });
  });

  describe('BR-14: a dish the caterer replaced', () => {
    const FROM = { from: '[Mặn] Cá kho' };
    const replaced = (date: string, window?: MyDayView['window']): MyDayView => {
      const d = day(date, { ga: 1 }, window);
      return { ...d, items: [{ ...d.items[0]!, replacedFrom: FROM }, d.items[1]!] };
    };
    const stubWeeks = (dates: Record<string, MyDayView[]>) => {
      const fetch = vi.fn(async (url: string) => {
        if (url.includes('/me/day')) return Response.json(todayView);
        if (url === '/api/me/banners') return Response.json({ items: [] });
        if (url.includes('/read')) return Response.json({});
        const start = /weekStart=([\d-]+)/.exec(url)?.[1] ?? '2026-12-28';
        return Response.json({ ...week(dates[start] ?? []), weekStart: start });
      });
      vi.stubGlobal('fetch', fetch);
      return fetch;
    };

    it('is told on the day and on the dish, not in an alert', async () => {
      stubWeeks({ '2026-12-28': [replaced('2026-12-28'), day('2026-12-29', { ga: 1 })] });
      show();
      const tab = await screen.findByRole('tab', { name: /T2/ });
      expect(tab).toHaveTextContent('1 suất');
      expect(tab).toHaveTextContent('Nhà ăn đổi món');
      expect(screen.getByRole('tab', { name: /T3/ })).not.toHaveTextContent('Nhà ăn đổi món');
      const panel = screen.getByRole('tabpanel');
      // The dish to eat is the strong text; what it replaces is a small grey line under it.
      expect(within(panel).getByText('Cơm gà')).toHaveClass('font-semibold');
      expect(within(panel).getByText('Nhà ăn đổi món, thay cho Cá kho')).toHaveClass('text-xs');
      expect(screen.queryByRole('status')).toBeNull();
      expect(screen.queryByRole('alert')).toBeNull();
    });

    it('is not told on the week buttons, so they keep their size when the week changes', async () => {
      stubWeeks({ '2026-12-28': [day('2026-12-28')], '2026-12-21': [replaced('2026-12-24')] });
      show();
      await screen.findByRole('tab', { name: /T2/ });
      const button = await screen.findByRole('button', { name: /Tuần này/ });
      expect(button).toHaveTextContent(/^Tuần này21\/12$/);
      await userEvent.click(button);
      expect(await screen.findByText('Nhà ăn đổi món')).toBeVisible();
      expect(button).toHaveTextContent(/^Tuần này21\/12$/);
    });

    it("says the same under the dish in today's card, also when there are several", () => {
      const view = { ...todayView, day: replaced('2026-12-24') } as MyDayRegistrationView;
      const { rerender } = render(<TodayCard view={view} loading={false} />);
      const note = 'Nhà ăn đổi món, thay cho Cá kho';
      expect(screen.getByText('Cơm gà')).toHaveClass('font-semibold');
      expect(screen.getByText(note).closest('li')).toHaveTextContent('Cơm gà');

      const both = view as Extract<MyDayRegistrationView, { state: 'DAY' }>;
      const items = both.day.items.map((i) => ({ ...i, quantity: 1 }));
      rerender(<TodayCard view={{ ...both, day: { ...both.day, items } }} loading={false} />);
      // Only the dish that was changed says it.
      expect(screen.getByText(note).closest('li')).toHaveTextContent('Cơm gà');
      expect(screen.getAllByText(/thay cho/)).toHaveLength(1);
    });

    it('still names it with an API that only sends replacedAfterClose', async () => {
      const d = day('2026-12-28', { ga: 1 });
      const { replacedFrom: _, ...item } = d.items[0]!;
      stubWeeks({
        '2026-12-28': [
          { ...d, items: [{ ...item, replacedAfterClose: FROM } as (typeof d.items)[number]] },
        ],
      });
      show();
      expect(await screen.findByText('Nhà ăn đổi món, thay cho Cá kho')).toBeVisible();
    });

    it('reloads the week for its notice, then marks it read', async () => {
      const dates = { '2026-12-28': [day('2026-12-28', { ga: 1 })] };
      const fetch = stubWeeks(dates);
      const client = new QueryClient();
      render(
        <QueryClientProvider client={client}>
          <MealsScreen />
        </QueryClientProvider>,
      );
      await screen.findByRole('tab', { name: /T2/ });
      expect(screen.queryByText('Nhà ăn đổi món')).toBeNull();
      dates['2026-12-28'] = [replaced('2026-12-28')];
      const notice: BannerView = {
        id: 'notification:n1',
        severity: 'info',
        kind: 'NOTIFICATION',
        notificationId: 'n1',
        notificationType: 'MENU_DISH_REPLACED',
        params: { date: '2026-12-28', from: '[Mặn] Cá kho', to: '[Mặn] Cơm gà' },
      };
      act(() => void client.setQueryData(bannersKey('u1'), [notice]));
      expect(await screen.findByText('Nhà ăn đổi món')).toBeVisible();
      await waitFor(() =>
        expect(fetch).toHaveBeenCalledWith('/api/me/notifications/n1/read', expect.anything()),
      );
    });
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
