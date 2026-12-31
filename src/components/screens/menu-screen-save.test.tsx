import type { MenuWeekView } from '@/lib/api-types';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MenuScreen } from './menu-screen';

const MAN = { id: 'dt_MAN', name: 'Mặn', color: '#b91c1c' };
const CHAY = { id: 'dt_CHAY', name: 'Chay', color: '#15803d' };
const dish = (id: string, name: string, type = MAN) => ({
  id,
  name,
  type,
  displayName: `[${type.name}] ${name}`,
});
const DISHES = [
  dish('dau', 'Đậu hũ', CHAY),
  dish('thit', 'Thịt luộc'),
  dish('ca', 'Cá kho'),
  dish('ga', 'Gà chiên'),
  dish('nam', 'Nấm kho', CHAY),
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
        items: DISHES.slice(0, 3).map((d) => ({
          id: `i-${d.id}`,
          dishId: d.id,
          dishName: d.name,
          type: d.type,
          displayName: d.displayName,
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
          items: DISHES,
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

/** Takes one of Tuesday's dishes off: 0 is the only vegetarian one, 1 and 2 are savory. */
async function remove(index: number) {
  const day = await screen.findByRole('region', { name: /Thứ Ba/ });
  await userEvent.click(within(day).getAllByRole('button', { name: 'Bỏ' })[index]!);
  return day;
}

async function add(day: HTMLElement, name: RegExp) {
  await userEvent.click(within(day).getByRole('button', { name: 'Thêm món' }));
  await userEvent.click(await screen.findByRole('option', { name }));
  await userEvent.keyboard('{Escape}');
}

const saveButton = () => screen.getByRole('button', { name: 'Lưu thay đổi' });

describe('MenuScreen, saving a published week', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('BR-14: asks before a day loses its last dish of a type, even with another type added', async () => {
    const saves = show();
    await add(await remove(0), /Gà chiên/);
    await userEvent.click(saveButton());
    const dialog = await screen.findByRole('alertdialog');
    expect(dialog).toHaveTextContent('Thứ Ba 02/03[Chay] Đậu hũ');
    expect(dialog).not.toHaveTextContent('Gà chiên');
    expect(saves).toHaveLength(0);
    await userEvent.click(within(dialog).getByRole('button', { name: 'Vẫn lưu' }));
    await waitFor(() => expect(saves).toHaveLength(1));
    expect(saves[0]!.days[0]!.items).toEqual([
      { id: 'i-thit', dishId: 'thit' },
      { id: 'i-ca', dishId: 'ca' },
      { dishId: 'ga' },
    ]);
  });

  it('BR-14: going back saves nothing, and the day can be undone', async () => {
    const saves = show();
    const day = await remove(0);
    await userEvent.click(saveButton());
    await userEvent.click(await screen.findByRole('button', { name: 'Quay lại' }));
    expect(saves).toHaveLength(0);
    await userEvent.click(within(day).getByRole('button', { name: 'Hoàn tác Thứ Ba' }));
    expect(day).toHaveTextContent('Đậu hũ');
    expect(within(day).queryByRole('button', { name: /Hoàn tác/ })).toBeNull();
    expect(saveButton()).toBeDisabled();
  });

  it('BR-14: does not ask while a dish of the same type is left or added', async () => {
    const saves = show();
    const day = await remove(1);
    await userEvent.click(within(day).getAllByRole('button', { name: 'Bỏ' })[0]!);
    await add(day, /Nấm kho/);
    await userEvent.click(saveButton());
    await waitFor(() => expect(saves).toHaveLength(1));
    expect(screen.queryByRole('alertdialog')).toBeNull();
  });

  it('does not ask for a draft: nobody has ordered yet', async () => {
    const saves = show('DRAFT');
    await remove(0);
    await userEvent.click(screen.getByRole('button', { name: 'Lưu nháp' }));
    await waitFor(() => expect(saves).toHaveLength(1));
  });
});
