'use client';

import type { MyDayView } from '@/lib/api-types';
import { CircleCheck, CircleX, Lock, TriangleAlert } from 'lucide-react';
import { weekdayShort } from '@/components/screens/day-meals';
import {
  cancelledMeals,
  dayTotal,
  hasReplacedDish,
  isEditable,
  type Draft,
} from '@/lib/registration-draft';
import { cn, formatDayMonth } from '@/lib/utils';
import { t } from '@/messages';

export type DayStatus = 'locked' | 'cancelled' | 'reselect' | 'unsaved' | 'saved' | 'none';

export function dayStatus(day: MyDayView, draft: Draft, changed: readonly string[]): DayStatus {
  if (!isEditable(day)) {
    // BR-14: the lock cancelled every meal of the day.
    return cancelledMeals(day).length > 0 && dayTotal(draft, day.date) === 0
      ? 'cancelled'
      : 'locked';
  }
  if (changed.includes(day.date)) return 'unsaved';
  if (day.needsReselect.length > 0) return 'reselect';
  return dayTotal(draft, day.date) > 0 ? 'saved' : 'none';
}

const STATUS_STYLE: Record<DayStatus, string> = {
  locked: 'text-muted-foreground',
  cancelled: 'text-destructive',
  reselect: 'text-destructive',
  unsaved: 'text-warning-foreground',
  saved: 'text-success',
  none: 'text-muted-foreground',
};

function StatusLine({ status, count }: { status: DayStatus; count: number }) {
  const text =
    status === 'saved'
      ? t('meals.status.saved', { count })
      : status === 'locked' && count > 0
        ? `${t('meals.status.locked')} · ${count}`
        : t(`meals.status.${status}`);
  return (
    <span className={cn('flex items-center gap-1.5 text-xs font-medium', STATUS_STYLE[status])}>
      {status === 'saved' ? <CircleCheck className="h-4 w-4 shrink-0" aria-hidden /> : null}
      {status === 'locked' ? <Lock className="h-4 w-4 shrink-0" aria-hidden /> : null}
      {status === 'cancelled' ? <CircleX className="h-4 w-4 shrink-0" aria-hidden /> : null}
      {status === 'reselect' ? <TriangleAlert className="h-4 w-4 shrink-0" aria-hidden /> : null}
      {status === 'unsaved' ? (
        <span aria-hidden className="h-2.5 w-2.5 shrink-0 rounded-full bg-warning" />
      ) : null}
      <span className="truncate">{text}</span>
    </span>
  );
}

/**
 * The serving days of the week as large buttons (CR 2026-12-25), each with its state: saved with
 * the number of portions, not saved yet, nothing ordered, locked, cancelled at the lock, or a dish
 * to choose again; plus "Nhà ăn đổi món" when the caterer changed the person's dish. The selected
 * day is filled with the primary colour and its dishes show right below.
 */
export function DayStrip({
  days,
  draft,
  changed,
  selected,
  today,
  onSelect,
}: {
  days: readonly MyDayView[];
  draft: Draft;
  changed: readonly string[];
  selected: string | null;
  today: string | null;
  onSelect: (date: string) => void;
}) {
  return (
    <div
      role="tablist"
      aria-label={t('meals.daysLabel')}
      className="grid gap-2 sm:gap-3"
      style={{ gridTemplateColumns: `repeat(${Math.max(days.length, 1)}, minmax(0, 1fr))` }}
    >
      {days.map((day) => {
        const active = day.date === selected;
        const status = dayStatus(day, draft, changed);
        return (
          <button
            key={day.date}
            type="button"
            role="tab"
            aria-selected={active}
            aria-controls="meals-day-panel"
            onClick={() => onSelect(day.date)}
            className={cn(
              'flex min-h-20 min-w-0 flex-col justify-between gap-1.5 rounded-lg px-2 py-2.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 sm:p-3',
              active
                ? 'bg-primary text-primary-foreground shadow-raised [&_span]:!text-primary-foreground'
                : 'bg-muted/60 hover:bg-muted',
            )}
          >
            <span className="flex flex-col leading-tight">
              <span className="flex items-baseline gap-1.5">
                <span className="text-base font-semibold">{weekdayShort(day.date)}</span>
                {day.date === today ? (
                  <span className="truncate text-xs font-semibold uppercase text-primary">
                    {t('meals.today')}
                  </span>
                ) : null}
              </span>
              <span className="text-xs tabular-nums opacity-80">{formatDayMonth(day.date)}</span>
            </span>
            <span className="flex flex-col gap-1">
              <StatusLine status={status} count={dayTotal(draft, day.date)} />
              {/* BR-14: next to the state, not in place of it: the meal is still ordered. */}
              {hasReplacedDish(day) ? (
                <span className="text-xs text-muted-foreground">{t('meals.replaced.label')}</span>
              ) : null}
            </span>
          </button>
        );
      })}
    </div>
  );
}
