'use client';

import type { MyDayRegistrationView } from '@/lib/api-types';
import { Clock, Lock, PencilLine, TriangleAlert, UserCheck, UserX } from 'lucide-react';
import { useEffect, useState } from 'react';
import { weekdayName } from '@/components/screens/day-meals';
import { CancelledNote } from '@/components/meals/cancelled-note';
import { ReplacedNote } from '@/components/meals/replaced-note';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { dishNameOf } from '@/components/dish-name';
import { cancelledMeals, replacedDish } from '@/lib/registration-draft';
import { cn, formatDayMonth, formatVnTime } from '@/lib/utils';
import { t } from '@/messages';

/** Minutes until `lockAt`, counted from the server's `now` plus time elapsed on this page. */
export function useMinutesLeft(lockAt: string | null, serverNow: string | null): number | null {
  const [elapsed, setElapsed] = useState(0);
  useEffect(() => {
    const started = performance.now();
    setElapsed(0);
    const id = setInterval(() => setElapsed(performance.now() - started), 15_000);
    return () => clearInterval(id);
  }, [serverNow]);
  if (!lockAt || !serverNow) return null;
  const ms = Date.parse(lockAt) - (Date.parse(serverNow) + elapsed);
  return Math.max(0, Math.ceil(ms / 60_000));
}

export function formatMinutes(total: number): string {
  const hours = Math.floor(total / 60);
  const minutes = total % 60;
  return hours > 0 ? t('today.hoursMinutes', { hours, minutes }) : t('today.minutes', { minutes });
}

/** A short fact: icon and a few words. */
function Fact({
  icon: Icon,
  tone = 'muted',
  children,
}: {
  icon: typeof Clock;
  tone?: 'muted' | 'good' | 'bad';
  children: React.ReactNode;
}) {
  return (
    <li
      className={cn(
        'flex items-center gap-2 text-sm font-medium',
        tone === 'muted' && 'text-muted-foreground',
        tone === 'good' && 'text-success',
        tone === 'bad' && 'text-destructive',
      )}
    >
      <Icon className="h-4 w-4 shrink-0" aria-hidden />
      <span>{children}</span>
    </li>
  );
}

/**
 * CR 2026-12-25: today at the top of "Đặt cơm", in place of the former /today: what the person eats
 * today, until when it can change (BR-23, BR-24), their check-in (BR-30 to BR-33), a leave flag
 * (BR-35) and the finalized count (BR-43, BR-46). "Đổi món hôm nay" opens today in the week below.
 */
export function TodayCard({
  view,
  loading,
  onChangeToday,
}: {
  view: MyDayRegistrationView | undefined;
  loading: boolean;
  /** Absent when today cannot be changed here (locked, or no menu). */
  onChangeToday?: () => void;
}) {
  const day = view?.state === 'DAY' ? view : null;
  const left = useMinutesLeft(day?.day.lockAt ?? null, day?.now ?? null);

  if (loading) return <Skeleton className="h-28 rounded-xl" />;
  if (!view || view.state === 'UNASSIGNED') return null;

  const dateLabel = `${weekdayName(view.date)} ${formatDayMonth(view.date)}`;
  const eyebrow = (
    <p className="text-xs font-semibold uppercase tracking-wide text-primary">
      {t('meals.todayEyebrow', { date: dateLabel })}
    </p>
  );

  if (!day) {
    return (
      <section className="flex flex-col gap-2 rounded-xl bg-card p-4 shadow-block sm:p-5">
        {eyebrow}
        <p className="font-medium">{t('meals.todayNoMenu')}</p>
      </section>
    );
  }

  const meals = day.day.items.filter((i) => i.quantity > 0);
  const locked = day.day.window === 'LOCKED' || left === 0;
  const lock = formatVnTime(day.day.lockAt);
  const attendance = day.attendance;

  return (
    <section
      aria-label={t('meals.today')}
      className="flex flex-col gap-4 rounded-xl bg-card p-4 shadow-block sm:p-5 md:flex-row md:items-center md:justify-between md:gap-6"
    >
      <div className="flex min-w-0 flex-col gap-3">
        {eyebrow}
        {meals.length > 0 ? (
          <ul className="flex flex-wrap gap-2">
            {meals.map((m) => {
              const from = replacedDish(m);
              return (
                <li
                  key={m.menuItemId}
                  className="flex items-start gap-2 rounded-lg bg-muted/70 px-3 py-1.5 text-sm font-medium"
                >
                  <span
                    aria-hidden
                    className="mt-[5px] h-2.5 w-2.5 shrink-0 rounded-full"
                    style={{ backgroundColor: m.type.color }}
                  />
                  <span className="whitespace-nowrap tabular-nums">{m.quantity} ×</span>
                  <span>
                    <span style={{ color: m.type.color }}>{m.type.name}</span>{' '}
                    <span className="font-semibold">{dishNameOf(m.displayName, m.type)}</span>
                    {from ? <ReplacedNote from={dishNameOf(from, m.type)} /> : null}
                  </span>
                </li>
              );
            })}
          </ul>
        ) : day.day.needsReselect.length > 0 ? (
          <p className="font-medium">{t('meals.status.reselect')}</p>
        ) : cancelledMeals(day.day).length === 0 ? (
          <p className="font-medium">{t('meals.todayNone')}</p>
        ) : null}
        <CancelledNote day={day.day} />

        <ul className="flex flex-wrap gap-x-5 gap-y-1.5">
          {day.closed ? (
            <Fact icon={Lock}>{t('meals.finalized', { count: day.closed.effectiveTotal })}</Fact>
          ) : locked ? (
            <Fact icon={Lock}>{t('meals.todayLocked', { lock })}</Fact>
          ) : left !== null ? (
            <Fact icon={Clock}>{t('meals.todayOpen', { lock, left: formatMinutes(left) })}</Fact>
          ) : null}
          {attendance ? (
            attendance.state === 'PRESENT' ? (
              <Fact icon={UserCheck} tone="good">
                {attendance.firstCheckInAt
                  ? t('today.checkedInAt', { time: formatVnTime(attendance.firstCheckInAt) })
                  : t('today.attendance.PRESENT')}
              </Fact>
            ) : attendance.state === 'UNKNOWN' ? (
              <Fact icon={Clock}>
                {t('today.beforeCutoff', { cutoff: formatVnTime(attendance.cutoffAt) })}
              </Fact>
            ) : (
              <Fact icon={UserX} tone="bad">
                {t(`today.attendance.${attendance.state}`, {
                  cutoff: formatVnTime(attendance.cutoffAt),
                })}
              </Fact>
            )
          ) : null}
          {attendance?.leave ? (
            <Fact icon={TriangleAlert}>
              {t(`today.leave.${attendance.leave.dayType}`, {
                name: attendance.leave.leaveTypeName,
              })}
            </Fact>
          ) : null}
        </ul>
        {locked && !day.closed ? (
          <p className="text-sm text-muted-foreground">{t('meals.todayLockedHint')}</p>
        ) : null}
      </div>

      {!locked && onChangeToday ? (
        <Button variant="outline" className="shrink-0" onClick={onChangeToday}>
          <PencilLine className="h-4 w-4" aria-hidden />
          {t('meals.changeToday')}
        </Button>
      ) : null}
    </section>
  );
}
