'use client';

import type { MyDayView } from '@/lib/api-types';
import { Check, CircleCheckBig, LogOut, PencilLine } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { AppDialog } from '@/components/app-dialog';
import { weekdayName } from '@/components/screens/day-meals';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { dishNameOf } from '@/components/dish-name';
import { dayChange, type DayChange, type Draft } from '@/lib/registration-draft';
import { cn, formatDayMonth } from '@/lib/utils';
import { t } from '@/messages';

const CHANGE_STYLE: Record<DayChange, string> = {
  NEW: 'bg-success/15 text-success',
  CHANGED: 'bg-primary/10 text-primary',
  REMOVED: 'bg-muted text-muted-foreground',
};

/** One day's meals as short lines, or "Không đặt cơm". */
function MealLines({ day, quantities }: { day: MyDayView; quantities: Record<string, number> }) {
  const chosen = day.items.filter((i) => (quantities[i.menuItemId] ?? 0) > 0);
  if (chosen.length === 0) {
    return <p className="text-sm text-muted-foreground">{t('meals.none')}</p>;
  }
  return (
    <ul className="flex flex-col gap-1 text-sm">
      {chosen.map((i) => (
        <li key={i.menuItemId} className="flex items-center gap-2">
          <span
            aria-hidden
            className="h-2.5 w-2.5 shrink-0 rounded-full"
            style={{ backgroundColor: i.type.color }}
          />
          <span className="font-semibold tabular-nums">{quantities[i.menuItemId]} ×</span>
          <span>
            <span className="font-semibold" style={{ color: i.type.color }}>
              {i.type.name}
            </span>{' '}
            {dishNameOf(i.displayName, i.type)}
          </span>
        </li>
      ))}
    </ul>
  );
}

const dayLabel = (date: string) => `${weekdayName(date)} ${formatDayMonth(date)}`;

/**
 * The short summary before saving (CR 2026-12-25): only the changed days, each tagged Mới / Đổi /
 * Bỏ, and one large "Xác nhận đặt cơm". The save replaces the week's state, so a second tap while it
 * runs is ignored (the button is disabled) and a repeated save changes nothing.
 */
export function ReviewDialog({
  open,
  onClose,
  days,
  draft,
  changed,
  saving,
  error,
  onConfirm,
}: {
  open: boolean;
  onClose: () => void;
  days: readonly MyDayView[];
  draft: Draft;
  changed: readonly string[];
  saving: boolean;
  error: string | null;
  onConfirm: () => void;
}) {
  const changedDays = days.filter((d) => changed.includes(d.date));
  return (
    <AppDialog
      open={open}
      onClose={() => !saving && onClose()}
      title={t('meals.reviewTitle')}
      description={t('meals.reviewIntro')}
      className="sm:max-w-lg"
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={saving}>
            <PencilLine className="h-4 w-4" aria-hidden />
            {t('meals.keepEditing')}
          </Button>
          <Button onClick={onConfirm} disabled={saving}>
            <Check className="h-4 w-4" aria-hidden />
            {saving ? t('common.saving') : t('meals.confirm')}
          </Button>
        </>
      }
    >
      <ul className="flex max-h-[55vh] flex-col gap-2 overflow-y-auto">
        {changedDays.map((day) => {
          const change = dayChange(day, draft);
          return (
            <li key={day.date} className="flex flex-col gap-2 rounded-lg bg-muted/60 p-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-medium">{dayLabel(day.date)}</span>
                {change ? (
                  <span
                    className={cn(
                      'rounded-full px-2.5 py-0.5 text-xs font-semibold',
                      CHANGE_STYLE[change],
                    )}
                  >
                    {t(`meals.change.${change}`)}
                  </span>
                ) : null}
              </div>
              <MealLines day={day} quantities={draft[day.date] ?? {}} />
            </li>
          );
        })}
      </ul>
      {error ? (
        <Alert variant="destructive" role="alert">
          {error}
        </Alert>
      ) : null}
    </AppDialog>
  );
}

export interface SavedResult {
  /** The days the API saved (`changedDays`), with their stored meals afterwards. */
  days: MyDayView[];
}

/** Whole seconds left of `seconds`, counted on the monotonic clock; calls onDone at 0. */
function useCountdown(seconds: number | null, onDone: () => void): number | null {
  const [left, setLeft] = useState(seconds);
  const done = useRef(onDone);
  useEffect(() => {
    done.current = onDone;
  }, [onDone]);
  useEffect(() => {
    if (seconds === null) return undefined;
    const started = performance.now();
    setLeft(seconds);
    let finished = false;
    const id = setInterval(() => {
      const remaining = Math.ceil(seconds - (performance.now() - started) / 1000);
      setLeft(Math.max(0, remaining));
      if (remaining <= 0 && !finished) {
        finished = true;
        done.current();
      }
    }, 250);
    return () => clearInterval(id);
  }, [seconds]);
  return left;
}

/**
 * After a save (CR 2026-12-25): a large check and the days actually saved. In a shared session it
 * signs out by itself after `session.sharedSuccessSeconds`; "Xong" signs out now and "Đặt tiếp"
 * stays. Elsewhere "Xong" returns to the week.
 */
export function SuccessView({
  result,
  successSeconds,
  onDone,
  onContinue,
}: {
  result: SavedResult;
  /** Set in a shared session: sign out after this many seconds. */
  successSeconds: number | null;
  onDone: () => void;
  onContinue: () => void;
}) {
  const left = useCountdown(successSeconds, onDone);
  return (
    <section
      role="status"
      className="mx-auto flex w-full max-w-2xl flex-col items-center gap-5 rounded-xl bg-card p-6 text-center shadow-block md:p-8"
    >
      <CircleCheckBig className="h-14 w-14 text-success" aria-hidden />
      <div className="flex flex-col gap-1">
        <h2 className="text-xl font-semibold">{t('meals.successTitle')}</h2>
        <p className="text-sm text-muted-foreground">
          {t('meals.successDays', { count: result.days.length })}
        </p>
      </div>
      <ul className="flex w-full flex-col gap-2 text-left">
        {result.days.map((day) => (
          <li
            key={day.date}
            className="flex flex-col gap-1 rounded-lg bg-muted/60 p-3 sm:flex-row sm:items-start sm:justify-between sm:gap-4"
          >
            <span className="shrink-0 text-sm font-medium">{dayLabel(day.date)}</span>
            <MealLines
              day={day}
              quantities={Object.fromEntries(day.items.map((i) => [i.menuItemId, i.quantity]))}
            />
          </li>
        ))}
      </ul>
      {successSeconds !== null && left !== null ? (
        <p className="text-sm text-muted-foreground" aria-live="polite">
          {t('meals.successSignOut', { seconds: left })}
        </p>
      ) : null}
      <div className="flex w-full flex-col-reverse gap-3 sm:flex-row sm:justify-center">
        {successSeconds !== null ? (
          <Button variant="outline" onClick={onContinue}>
            <PencilLine className="h-4 w-4" aria-hidden />
            {t('meals.continue')}
          </Button>
        ) : null}
        <Button className="sm:min-w-40" onClick={onDone}>
          {successSeconds !== null ? <LogOut className="h-4 w-4" aria-hidden /> : null}
          {t('shared.done')}
        </Button>
      </div>
    </section>
  );
}
