import type { MyDayView, MyRegistrationWeekView } from '@/lib/api-types';
import { ChevronDown, ChevronUp, TriangleAlert } from 'lucide-react';
import { useState } from 'react';
import { weekdayName } from '@/components/screens/day-meals';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { isEditable } from '@/lib/registration-draft';
import { formatDayMonth, formatVnTime, vnDateOf } from '@/lib/utils';
import { t } from '@/messages';

/** With more days than this, the later ones wait behind "Xem thêm": the box must not fill a phone. */
const SHOWN_DAYS = 2;

export interface ReselectDay {
  weekStart: string;
  day: MyDayView;
}

/** BR-14: the days, in date order, with a removed dish that can still be chosen again. */
export function reselectDays(
  weeks: ReadonlyArray<MyRegistrationWeekView | undefined>,
): ReselectDay[] {
  return weeks
    .flatMap((w) =>
      w?.state === 'PUBLISHED' ? w.days.map((day) => ({ weekStart: w.weekStart, day })) : [],
    )
    .filter(({ day }) => isEditable(day) && day.needsReselect.length > 0)
    .sort((a, b) => a.day.date.localeCompare(b.day.date));
}

/**
 * BR-14: the only place that asks to choose a removed dish again, under the title of "Đặt cơm".
 * It follows the registration itself, so it stays until the day is saved again (or locks) and
 * cannot be dismissed: the meal is cancelled at the lock otherwise. `days` is in date order, so the
 * nearest deadlines are always in view and the next day moves up when one is saved.
 */
export function ReselectAlert({
  days,
  onOpen,
}: {
  days: readonly ReselectDay[];
  onOpen: (target: ReselectDay) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  if (days.length === 0) return null;
  const folds = days.length > SHOWN_DAYS;
  const shown = expanded ? days : days.slice(0, SHOWN_DAYS);
  const Chevron = expanded ? ChevronUp : ChevronDown;
  return (
    <Alert variant="warning" role="status" className="flex items-start gap-3">
      <span className="shrink-0">
        <TriangleAlert className="h-6 w-6 text-yellow-700" strokeWidth={2.25} aria-hidden />
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-3">
        <p>
          <strong className="font-semibold">
            {folds
              ? t('meals.reselect.removedDays', { count: days.length })
              : t('meals.reselect.removed')}
          </strong>{' '}
          {t('meals.reselect.please')}
        </p>
        <ul className="flex flex-col gap-3">
          {shown.map((target) => {
            const { day } = target;
            const when = { weekday: weekdayName(day.date), date: formatDayMonth(day.date) };
            return (
              <li
                key={day.date}
                className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between sm:gap-6"
              >
                <div className="flex min-w-0 flex-col gap-1">
                  <p>
                    {t('meals.reselect.day', when)}{' '}
                    <strong className="font-semibold">
                      {day.needsReselect.map((n) => n.displayName).join(', ')}
                    </strong>
                  </p>
                  <p>
                    {t('meals.reselect.deadline')}{' '}
                    <strong className="whitespace-nowrap font-semibold">
                      {t('meals.reselect.deadlineAt', {
                        lock: formatVnTime(day.lockAt),
                        date: formatDayMonth(vnDateOf(day.lockAt)),
                      })}
                    </strong>
                  </p>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  className="shrink-0 self-start sm:self-auto"
                  aria-label={t('meals.reselect.actionLabel', when)}
                  onClick={() => onOpen(target)}
                >
                  {t('meals.reselect.action')}
                </Button>
              </li>
            );
          })}
        </ul>
        {folds && (
          <Button
            variant="ghost"
            size="sm"
            className="-ml-3 self-start"
            aria-expanded={expanded}
            onClick={() => setExpanded(!expanded)}
          >
            {expanded
              ? t('meals.reselect.less')
              : t('meals.reselect.more', { count: days.length - SHOWN_DAYS })}
            <Chevron className="h-4 w-4" aria-hidden />
          </Button>
        )}
      </div>
    </Alert>
  );
}
