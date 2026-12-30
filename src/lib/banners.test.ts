import type { BannerView } from '@/lib/api-types';
import { describe, expect, it } from 'vitest';
import { menuChangeNoticeIds } from './banners';

describe('notices', () => {
  it('BR-14: "Đặt cơm" gets the ids of replaced and removed dishes to mark read, not the tasks', () => {
    const notice = (n: string, notificationType: BannerView['notificationType']): BannerView => ({
      id: `notification:${n}`,
      severity: 'info',
      kind: 'NOTIFICATION',
      notificationId: n,
      notificationType,
      params: { date: '2027-03-01' },
    });
    const task: BannerView = {
      id: 'day-not-finalized:2027-03-01',
      severity: 'warning',
      kind: 'DAY_NOT_FINALIZED',
      params: { date: '2027-03-01' },
    };
    expect(
      menuChangeNoticeIds([
        notice('n1', 'MENU_DISH_REPLACED'),
        task,
        notice('n2', 'MENU_DISH_REMOVED'),
      ]),
    ).toEqual(['n1', 'n2']);
  });
});
