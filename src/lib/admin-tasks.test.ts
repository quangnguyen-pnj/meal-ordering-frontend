import type { BannerView } from '@/lib/api-types';
import { describe, expect, it } from 'vitest';
import { menuTarget, parseMenuLink, toAdminTasks } from './admin-tasks';

const menu = (weekStart = '2027-03-01', canteenId = 'ct_gv'): BannerView => ({
  id: `menu-not-published:${canteenId}:${weekStart}`,
  severity: 'warning',
  kind: 'MENU_NOT_PUBLISHED',
  params: { canteen: 'Nhà ăn Gò Vấp', weekStart },
});
const finalize = (date = '2027-02-24'): BannerView => ({
  id: `day-not-finalized:${date}`,
  severity: 'warning',
  kind: 'DAY_NOT_FINALIZED',
  params: { date },
});
const syncFailed: BannerView = {
  id: 'attendance-sync-failed:2027-02-24',
  severity: 'error',
  kind: 'ATTENDANCE_SYNC_FAILED',
  params: { date: '2027-02-24', at: '2027-02-24T01:05:00Z' },
};
const held = (outcome: string): BannerView => ({
  id: 'attendance-cutoff-held:2027-02-24',
  severity: 'warning',
  kind: 'ATTENDANCE_CUTOFF_HELD',
  params: { date: '2027-02-24', outcome, withMeals: 74, presentWithMeals: 34 },
});
const notice: BannerView = {
  id: 'notification:n1',
  severity: 'info',
  kind: 'NOTIFICATION',
  notificationId: 'n1',
  notificationType: 'MENU_DISH_REPLACED',
  params: { date: '2027-03-01', from: 'A', to: 'B' },
};

describe('admin tasks', () => {
  it('BR-14: an employee notice is not a task', () => {
    expect(toAdminTasks([notice])).toEqual([]);
  });

  it('BR-06 / BR-03: an unpublished menu names its week, canteen and the last registration minute', () => {
    const view = menu();
    const [task] = toAdminTasks([view], {
      menuWeeks: {
        // closeAt is exclusive: 00:00 Friday in Vietnam.
        [view.id]: { status: 'NEW', closeAt: '2027-02-25T17:00:00Z', publishWindow: 'ON_TIME' },
      },
    });
    expect(task).toMatchObject({
      tone: 'later',
      overdue: false,
      title: 'Công bố thực đơn tuần sau',
      details: ['01/03 – 07/03/2027 · Nhà ăn Gò Vấp', 'Nhân viên đăng ký đến 23:59 Thứ Năm 25/02'],
    });
    expect(task!.action.href).toBe('/admin/menu?canteen=ct_gv&week=2027-03-01');
  });

  it('BR-06: a saved draft is still to be published', () => {
    const view = menu();
    const [task] = toAdminTasks([view], {
      menuWeeks: {
        [view.id]: { status: 'DRAFT', closeAt: '2027-02-25T17:00:00Z', publishWindow: 'ON_TIME' },
      },
    });
    expect(task!.details).toContain('Đã lưu nháp, chưa công bố');
  });

  it('BR-04: past the regular close the menu is overdue, and no deadline is shown', () => {
    const view = menu();
    const [task] = toAdminTasks([view], {
      menuWeeks: {
        [view.id]: { status: 'NEW', closeAt: '2027-02-27T03:00:00Z', publishWindow: 'LATE' },
      },
    });
    expect(task).toMatchObject({ tone: 'now', overdue: true });
    expect(task!.details.join()).not.toContain('đăng ký đến');
  });

  it('without the menu week the task still shows, and claims no deadline or lateness', () => {
    const [task] = toAdminTasks([menu()]);
    expect(task).toMatchObject({ tone: 'later', overdue: false });
    expect(task!.details).toEqual(['01/03 – 07/03/2027 · Nhà ăn Gò Vấp']);
  });

  it('a week across the new year keeps both dates right', () => {
    const [task] = toAdminTasks([menu('2026-12-28')]);
    expect(task!.details[0]).toBe('28/12 – 03/01/2027 · Nhà ăn Gò Vấp');
  });

  it('BR-43 / BR-45: finalizing names the day, the automatic time, and that the file is sent after', () => {
    const [task] = toAdminTasks([finalize()], { autoFinalizeAt: '11:45' });
    expect(task).toMatchObject({
      tone: 'now',
      overdue: false,
      title: 'Chốt số suất ăn hôm nay',
      details: ['Thứ Tư 24/02/2027 · tự chốt lúc 11:45'],
    });
    expect(task!.action.href).toBe('/admin/reconciliation');
    // The time is a setting: unknown means unsaid, never a default hour.
    expect(toAdminTasks([finalize()])[0]!.details[0]).toBe('Thứ Tư 24/02/2027');
  });

  it('BR-34: a failed sync and a held cutoff lead to /admin/today', () => {
    const [failed, tooFew] = toAdminTasks([syncFailed, held('HELD_TOO_FEW_PRESENT')]);
    expect(failed).toMatchObject({
      tone: 'error',
      details: ['Lấy dữ liệu từ DMP thất bại lúc 08:05'],
    });
    expect(tooFew!.details[0]).toContain('Chỉ 34/74 người có suất đã chấm công');
    expect(tooFew!.action.path).toBe('/admin/today');
    expect(toAdminTasks([held('HELD_SYNC_FAILED')])[0]!.details[0]).toContain('Chưa có dữ liệu');
  });

  it('puts today before next week, and what changes the count before finalizing it', () => {
    const views = [menu(), finalize(), held('HELD_SYNC_FAILED'), syncFailed];
    expect(toAdminTasks(views).map((x) => x.id.split(':')[0])).toEqual([
      'attendance-sync-failed',
      'attendance-cutoff-held',
      'day-not-finalized',
      'menu-not-published',
    ]);
  });

  it('reads the canteen and week from the banner id only when it has them', () => {
    expect(menuTarget(menu())).toEqual({ canteenId: 'ct_gv', weekStart: '2027-03-01' });
    expect(menuTarget({ ...menu(), id: 'menu-not-published' })).toBeNull();
    expect(menuTarget(finalize())).toBeNull();
  });

  it('a menu link is used only with a real Monday', () => {
    expect(parseMenuLink({ canteen: 'ct_gv', week: '2027-03-01' })).toEqual({
      canteenId: 'ct_gv',
      weekStart: '2027-03-01',
    });
    for (const week of ['2027-03-02', '2027-02-31', 'x', ['2027-03-01']])
      expect(parseMenuLink({ week }).weekStart).toBeUndefined();
  });
});
