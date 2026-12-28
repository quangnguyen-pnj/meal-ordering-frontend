'use client';

import type { MyDayView } from '@/lib/api-types';
import { Ban, CircleAlert, CircleCheck, Minus, Plus } from 'lucide-react';
import { dishNameOf } from '@/components/dish-name';
import { cn } from '@/lib/utils';
import { t } from '@/messages';

type Item = MyDayView['items'][number];

/** The round + / − buttons inside a tile: buttons only, so a scanner can never type a number. */
function RoundButton({
  label,
  onClick,
  disabled,
  children,
}: {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className="flex h-8 w-8 sm:h-11 sm:w-11  shrink-0 items-center justify-center rounded-full bg-card text-foreground shadow-block transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-40 [&_svg]:h-4 [&_svg]:w-4"
    >
      {children}
    </button>
  );
}

/**
 * One dish of the day (CR 2026-12-25). A tap on a free tile orders one portion; the tile then turns
 * the primary colour, shows a check and − n + to change the count (BR-20: any number, several
 * dishes a day). Tapping a chosen tile again does nothing, so a portion is never lost by accident:
 * − down to 0 removes it. A locked day shows the count only.
 */
export function DishTile({
  item,
  quantity,
  locked,
  onChange,
}: {
  item: Item;
  quantity: number;
  locked: boolean;
  onChange: (quantity: number) => void;
}) {
  const chosen = quantity > 0;
  const name = dishNameOf(item.displayName, item.type);
  return (
    <div
      className={cn(
        'relative flex min-h-28 flex-col gap-1 rounded-lg p-3 transition-colors',
        chosen ? 'bg-primary/10 ring-2 ring-primary' : 'bg-card shadow-block',
        locked && !chosen && 'opacity-55',
      )}
    >
      <span
        className="flex items-center gap-1.5 text-xs font-semibold"
        style={{ color: item.type.color }}
      >
        <span
          aria-hidden
          className="h-2.5 w-2.5 shrink-0 rounded-full"
          style={{ backgroundColor: item.type.color }}
        />
        {item.type.name}
      </span>

      <span className="pr-7 text-sm font-semibold leading-snug">{name}</span>

      {item.replacedAfterClose ? (
        <span className="flex items-start gap-1 text-sm font-medium text-destructive">
          <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
          {t('week.replacedAfterClose', { from: item.replacedAfterClose.from })}
        </span>
      ) : null}
      {chosen ? (
        <CircleCheck className="absolute right-2.5 top-2.5 h-5 w-5 text-primary" aria-hidden />
      ) : null}

      <div className="mt-auto pt-3">
        {locked ? (
          chosen ? (
            <span className="text-sm font-semibold tabular-nums">
              {t('meals.portions', { count: quantity })}
            </span>
          ) : null
        ) : chosen ? (
          <div className="flex items-center justify-between gap-1">
            <RoundButton
              label={t('meals.decrease', { dish: item.displayName })}
              onClick={() => onChange(quantity - 1)}
            >
              <Minus aria-hidden />
            </RoundButton>

            <span
              className="whitespace-nowrap text-sm font-semibold tabular-nums"
              aria-live="polite"
            >
              {t('meals.portions', { count: quantity })}
            </span>

            <RoundButton
              label={t('meals.increase', { dish: item.displayName })}
              onClick={() => onChange(quantity + 1)}
            >
              <Plus aria-hidden />
            </RoundButton>
          </div>
        ) : (
          <span className="flex items-center gap-1.5 text-sm font-medium text-primary">
            <Plus className="h-4 w-4" aria-hidden />
            {t('meals.choose')}
          </span>
        )}
      </div>

      {/* The whole free tile is the button; once chosen, only − and + act. */}
      {!locked && !chosen ? (
        <button
          type="button"
          aria-label={t('meals.chooseLabel', { dish: item.displayName })}
          onClick={() => onChange(1)}
          className="absolute inset-0 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        />
      ) : null}
    </div>
  );
}

/** "Không đặt cơm": clears the day; shown as the day's state while nothing is ordered. */
export function NoMealTile({
  active,
  locked,
  onClear,
}: {
  active: boolean;
  locked: boolean;
  onClear: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      aria-label={t('meals.noneLabel')}
      disabled={locked}
      onClick={onClear}
      className={cn(
        'relative flex min-h-28 flex-col items-start justify-between gap-2 rounded-lg p-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-default',
        active
          ? 'bg-muted text-foreground ring-2 ring-foreground/25'
          : 'bg-card shadow-block hover:bg-accent',
        locked && !active && 'opacity-55',
      )}
    >
      <Ban className="h-5 w-5 text-muted-foreground" aria-hidden />
      <span className="text-sm font-semibold leading-snug">{t('meals.none')}</span>
      {active ? (
        <CircleCheck
          className="absolute right-2.5 top-2.5 h-5 w-5 text-foreground/60"
          aria-hidden
        />
      ) : null}
    </button>
  );
}
