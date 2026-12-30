import { isoWeekdayOf, lastAcceptedMinute, toVnDateTime } from '@meal/shared';
import type { BannerView, MenuWeekView } from '@/lib/api-types';
import { formatDate, formatDayMonth, formatVnTime, formatWeekRange } from '@/lib/utils';
import { t, vi } from '@/messages';

/**
 * Something an admin has to do. The API decides which tasks exist (GET /me/banners, computed on
 * every request from the menu, the day's finalization and the attendance sync), so a task goes
 * away for every admin once anyone has done it. This file only orders and words them.
 */
export interface AdminTask {
  id: string;
  /**
   * error: something failed. now: today's work, or a deadline already missed. later: routine work
   * with time left. A display choice, not a business rule.
   */
  tone: 'error' | 'now' | 'later';
  title: string;
  details: string[];
  overdue: boolean;
  /** `path` is the screen that does the task; `href` may also pick what it opens on. */
  action: { path: string; href: string; label: string };
}

/** Facts the banner itself does not carry. Each is optional: without it the task shows less. */
export interface TaskFacts {
  /** By banner id: the unpublished menu week, for its deadline and draft state (BR-03, BR-04). */
  menuWeeks?: Readonly<
    Record<string, Pick<MenuWeekView, 'status' | 'closeAt' | 'publishWindow'> | undefined>
  >;
  /** Setting close.autoFinalizeAt, "HH:mm" (BR-43). */
  autoFinalizeAt?: string;
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const asDate = (v: unknown) => (typeof v === 'string' && DATE.test(v) ? v : null);

const weekday = (date: string) => vi.weekdays[isoWeekdayOf(date) as keyof typeof vi.weekdays];

/** Canteen and week of a menu banner; its id is `menu-not-published:<canteenId>:<weekStart>`. */
export function menuTarget(view: BannerView): { canteenId: string; weekStart: string } | null {
  if (view.kind !== 'MENU_NOT_PUBLISHED') return null;
  const [, canteenId, weekStart] = view.id.split(':');
  return canteenId && asDate(weekStart) ? { canteenId, weekStart: weekStart! } : null;
}

function menuTask(view: BannerView, facts: TaskFacts): AdminTask {
  const target = menuTarget(view);
  const week = facts.menuWeeks?.[view.id];
  const weekStart = asDate(view.params.weekStart);
  // The server's own verdict: past the regular closeAt the publish window is LATE (BR-04).
  const overdue = week !== undefined && week.publishWindow !== 'ON_TIME';
  const details = [
    [weekStart ? formatWeekRange(weekStart) : '', String(view.params.canteen ?? '')]
      .filter(Boolean)
      .join(' · '),
  ];
  if (overdue) details.push(t('tasks.menu.late'));
  else if (week) {
    const last = lastAcceptedMinute(new Date(week.closeAt));
    const date = toVnDateTime(last).date;
    details.push(
      t('tasks.menu.due', {
        day: `${weekday(date)} ${formatDayMonth(date)}`,
        time: formatVnTime(last.toISOString()),
      }),
    );
  }
  if (week?.status === 'DRAFT') details.push(t('tasks.menu.draft'));
  return {
    id: view.id,
    tone: overdue ? 'now' : 'later',
    title: t('tasks.menu.title'),
    details,
    overdue,
    action: {
      path: '/admin/menu',
      href: target
        ? `/admin/menu?${new URLSearchParams({ canteen: target.canteenId, week: target.weekStart })}`
        : '/admin/menu',
      label: t('tasks.menu.action'),
    },
  };
}

function toTask(view: BannerView, facts: TaskFacts): AdminTask | null {
  const date = asDate(view.params.date);
  const day = date ? `${weekday(date)} ${formatDate(date)}` : '';
  const adminToday = {
    path: '/admin/today',
    href: '/admin/today',
    label: t('tasks.openAdminToday'),
  };

  switch (view.kind) {
    case 'ATTENDANCE_SYNC_FAILED':
      return {
        id: view.id,
        tone: 'error',
        title: t('tasks.sync.title'),
        details: [
          t('tasks.sync.failed', {
            at: typeof view.params.at === 'string' ? formatVnTime(view.params.at) : '',
          }),
        ],
        overdue: false,
        action: adminToday,
      };

    case 'ATTENDANCE_CUTOFF_HELD':
      return {
        id: view.id,
        tone: 'now',
        title: t('tasks.held.title'),
        details: [
          view.params.outcome === 'HELD_TOO_FEW_PRESENT'
            ? t('tasks.held.tooFew', {
                present: String(view.params.presentWithMeals ?? ''),
                total: String(view.params.withMeals ?? ''),
              })
            : t('tasks.held.noData'),
        ],
        overdue: false,
        action: adminToday,
      };

    case 'DAY_NOT_FINALIZED':
      return {
        id: view.id,
        tone: 'now',
        title: t('tasks.finalize.title'),
        details: [
          [
            day,
            facts.autoFinalizeAt ? t('tasks.finalize.auto', { time: facts.autoFinalizeAt }) : '',
          ]
            .filter(Boolean)
            .join(' · '),
        ],
        // Never overdue: at close.autoFinalizeAt the system finalizes the day itself (BR-43).
        overdue: false,
        action: {
          path: '/admin/reconciliation',
          href: '/admin/reconciliation',
          label: t('tasks.finalize.action'),
        },
      };

    case 'MENU_NOT_PUBLISHED':
      return menuTask(view, facts);

    default:
      return null; // NOTIFICATION: news for an employee (BR-14), not an admin's task.
  }
}

/** What to do first: a failed sync and a held cutoff change the count that finalizing locks. */
const ORDER: Partial<Record<BannerView['kind'], number>> = {
  ATTENDANCE_SYNC_FAILED: 0,
  ATTENDANCE_CUTOFF_HELD: 1,
  DAY_NOT_FINALIZED: 2,
  MENU_NOT_PUBLISHED: 3,
};

export function toAdminTasks(views: readonly BannerView[], facts: TaskFacts = {}): AdminTask[] {
  return [...views]
    .sort((a, b) => (ORDER[a.kind] ?? 9) - (ORDER[b.kind] ?? 9))
    .map((v) => toTask(v, facts))
    .filter((task) => task !== null);
}

/** A Monday `?week=` and a canteen id from the task link; anything else is ignored. */
export function parseMenuLink(params: Record<string, string | string[] | undefined>): {
  canteenId?: string;
  weekStart?: string;
} {
  const { canteen, week } = params;
  return {
    canteenId: typeof canteen === 'string' && canteen ? canteen : undefined,
    weekStart: typeof week === 'string' && isMonday(week) ? week : undefined,
  };
}

function isMonday(date: string): boolean {
  try {
    return isoWeekdayOf(date) === 1;
  } catch {
    return false; // not a calendar date
  }
}
