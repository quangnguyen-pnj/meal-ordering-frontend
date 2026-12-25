'use client';

import type { MyDayView } from '@/lib/api-types';
import { weekdayName } from '@/components/screens/day-meals';
import { dishNameOf } from '@/components/dish-name';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { forecastGrid } from '@/lib/registration-draft';
import { formatCloseAt, formatDayMonth } from '@/lib/utils';
import { t } from '@/messages';

/**
 * "Dự trù đã chốt" (BR-07, CR 2026-12-25): the forecast taken at closeAt, read-only, one card per
 * serving day listing the dishes and portions, like the review and success screens. A forecast on
 * a dish replaced or removed after the snapshot (BR-14) shows as its own line, so each day still
 * adds up to the snapshot (`forecastGrid`).
 */
export function ForecastSheet({
  open,
  onOpenChange,
  days,
  closeAt,
  noForecast,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  days: readonly MyDayView[];
  closeAt: string;
  noForecast: boolean;
}) {
  const grid = forecastGrid(days);
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="w-full gap-0 p-0 sm:max-w-md">
        <SheetHeader className="px-5 pb-4 pr-14 pt-5">
          <SheetTitle>{t('meals.forecastTitle')}</SheetTitle>
          <SheetDescription>
            {noForecast
              ? t('week.forecastTable.noForecast')
              : `${t('week.forecastTable.closedAt', { time: formatCloseAt(closeAt) })} · ${t('meals.portions', { count: grid.total })}`}
          </SheetDescription>
        </SheetHeader>

        <div className="flex-1 overflow-y-auto bg-canvas px-5 py-4">
          {noForecast ? null : grid.total === 0 ? (
            <p className="text-sm text-muted-foreground">{t('week.forecastTable.empty')}</p>
          ) : (
            <ul className="flex flex-col gap-3">
              {days.map((day) => {
                const rows = grid.rows.filter((r) => (r.byDate[day.date] ?? 0) > 0);
                const other = grid.other[day.date] ?? 0;
                const total = grid.dayTotals[day.date] ?? 0;
                return (
                  <li
                    key={day.date}
                    className="flex flex-col gap-2 rounded-lg bg-card p-3 shadow-block"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-medium">
                        {weekdayName(day.date)} {formatDayMonth(day.date)}
                      </span>
                      <span className="text-xs font-medium tabular-nums text-muted-foreground">
                        {t('meals.portions', { count: total })}
                      </span>
                    </div>
                    {total === 0 ? (
                      <p className="text-sm text-muted-foreground">{t('meals.none')}</p>
                    ) : (
                      <ul className="flex flex-col gap-1 text-sm">
                        {rows.map((r) => (
                          <li key={r.displayName} className="flex items-center gap-2">
                            <span
                              aria-hidden
                              className="h-2.5 w-2.5 shrink-0 rounded-full"
                              style={{ backgroundColor: r.type.color }}
                            />
                            <span className="font-semibold tabular-nums">
                              {r.byDate[day.date]} ×
                            </span>
                            <span>
                              <span className="font-semibold" style={{ color: r.type.color }}>
                                {r.type.name}
                              </span>{' '}
                              {dishNameOf(r.displayName, r.type)}
                            </span>
                          </li>
                        ))}
                        {other > 0 ? (
                          <li className="text-xs text-muted-foreground">
                            {t('week.forecastTable.other')}: {other}
                          </li>
                        ) : null}
                      </ul>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}
