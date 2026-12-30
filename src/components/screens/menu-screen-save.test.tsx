import type { MenuWeekView } from '@/lib/api-types';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MenuScreen } from './menu-screen';

const MAN = { id: 'dt_MAN', name: 'Mặn', color: '#b91c1c' };
const DISHES = [
  { id: 'ca', name: 'Cá kho' },
  { id: 'thit', name: 'Thịt luộc' },
  { id: 'ga', name: 'Gà chiên' },
];
const week = (status: string) =>
  ({
    id: 'w1',
    canteenId: 'c1',
    canteenName: 'Nhà ăn',
    weekStart: '2027-03-01',
    status,
    publishedAt: null,
    closeAt: '2027-02-25T17:00:00.000Z',
    closeAtIsExpected: false,
    publishWindow: 'ON_TIME',
    latestCloseAt: '2027-02-28T17:00:00.000Z',
    weekOver: false,
    lockedDates: [],
    days: [
      {
        date: '2027-03-02',
        isServing: true,
        items: DISHES.slice(0, 2).map((d) => ({
          id: `i-${d.id}`,
          dishId: d.id,
          dishName: d.name,
          type: MAN,
          displayName: `[Mặn] ${d.name}`,
        })),
        desserts: [{ id: 'chuoi', name: 'Chuối' }],
        mix: null,
      },
    ],
  }) as unknown as MenuWeekView;

function show(status = 'PUBLISHED') {
  const saves: Array<{ days: Array<{ items: unknown[] }> }> = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      if (init?.method === 'PUT') {
        saves.push(JSON.parse(String(init.body)));
        return Response.json({
          menu: week(status),
          effects: { movedRegistrations: 0, flaggedRegistrations: 1, notifiedEmployees: 1 },
        });
      }
      if (url.includes('/canteens'))
        return Response.json({
          items: [{ id: 'c1', code: 'A', name: 'Nhà ăn' }],
          currentWeekStart: '2027-02-22',
          upcomingWeekStart: '2027-03-01',
        });
      if (url.includes('/menu/weeks')) return Response.json(week(status));
      if (url.includes('/admin/dishes'))
        return Response.json({
          items: DISHES.map((d) => ({ ...d, type: MAN, displayName: `[Mặn] ${d.name}` })),
        });
      return Response.json({ items: [] });
    }),
  );
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MenuScreen />
    </QueryClientProvider>,
  );
  return saves;
}

/** Takes the first dish off Tuesday and adds "Gà chiên" with the picker. */
async function removeThenAdd() {
  const day = await screen.findByRole('region', { name: /Thứ Ba/ });
  await userEvent.click(within(day).getAllByRole('button', { name: 'Bỏ' })[0]!);
  await userEvent.click(within(day).getByRole('button', { name: 'Thêm món' }));
  await userEvent.click(await screen.findByRole('option', { name: /Gà chiên/ }));
  await userEvent.keyboard('{Escape}');
  return day;
}

describe('MenuScreen, saving a published week', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('BR-14: asks before saving dishes taken off with others added', async () => {
    const saves = show();
    await removeThenAdd();
    await userEvent.click(screen.getByRole('button', { name: 'Lưu thay đổi' }));
    const dialog = await screen.findByRole('alertdialog');
    expect(dialog).toHaveTextContent('Bỏ[Mặn] Cá kho');
    expect(dialog).toHaveTextContent('Thêm[Mặn] Gà chiên');
    expect(saves).toHaveLength(0);
    await userEvent.click(within(dialog).getByRole('button', { name: 'Vẫn lưu' }));
    await waitFor(() => expect(saves).toHaveLength(1));
    expect(saves[0]!.days[0]!.items).toEqual([{ id: 'i-thit', dishId: 'thit' }, { dishId: 'ga' }]);
  });

  it('BR-14: going back saves nothing, and the day can be undone', async () => {
    const saves = show();
    const day = await removeThenAdd();
    await userEvent.click(screen.getByRole('button', { name: 'Lưu thay đổi' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Quay lại' }));
    expect(saves).toHaveLength(0);
    await userEvent.click(within(day).getByRole('button', { name: 'Hoàn tác Thứ Ba' }));
    expect(day).toHaveTextContent('Cá kho');
    expect(day).not.toHaveTextContent('Gà chiên');
    expect(within(day).queryByRole('button', { name: /Hoàn tác/ })).toBeNull();
    expect(screen.getByRole('button', { name: 'Lưu thay đổi' })).toBeDisabled();
  });

  it('does not ask when a dish is only taken off', async () => {
    const saves = show();
    const day = await screen.findByRole('region', { name: /Thứ Ba/ });
    await userEvent.click(within(day).getAllByRole('button', { name: 'Bỏ' })[0]!);
    // Taking a dish off can still be undone.
    await userEvent.click(within(day).getByRole('button', { name: 'Hoàn tác Thứ Ba' }));
    expect(day).toHaveTextContent('Cá kho');
    await userEvent.click(within(day).getAllByRole('button', { name: 'Bỏ' })[0]!);
    await userEvent.click(screen.getByRole('button', { name: 'Lưu thay đổi' }));
    await waitFor(() => expect(saves).toHaveLength(1));
  });

  it('does not ask for a draft: nobody has ordered yet', async () => {
    const saves = show('DRAFT');
    await removeThenAdd();
    await userEvent.click(screen.getByRole('button', { name: 'Lưu nháp' }));
    await waitFor(() => expect(saves).toHaveLength(1));
  });
});
