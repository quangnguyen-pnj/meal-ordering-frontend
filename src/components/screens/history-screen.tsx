'use client';

import { ChevronLeft, ChevronRight } from 'lucide-react';
import { addDays, isoWeekdayOf } from '@meal/shared';
import type { HistoryView } from '@/lib/api-types';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { LoadingRows, Refreshing } from '@/components/ui/skeleton';
import { api } from '@/lib/api';
import { apiErrorText } from '@/lib/errors';
import { formatDate, formatDayMonth, formatWeekRange } from '@/lib/utils';
import { t } from '@/messages';
import { weekdayName } from './day-meals';

const STATUS_VARIANT = {
  REGISTERED: 'success',
  NOT_REGISTERED: 'outline',
  CANCELLED: 'destructive',
} as const;

type HistoryDay = HistoryView['items'][number];

/** Monday of the day's week. */
const mondayOf = (date: string) => addDays(date, 1 - isoWeekdayOf(date));

/** Days grouped by week, newest week first, in the order the API gives within a week. */
function byWeek(items: readonly HistoryDay[]): Array<{ weekStart: string; days: HistoryDay[] }> {
  const weeks = new Map<string, HistoryDay[]>();
  for (const d of items) {
    const key = mondayOf(d.date);
    weeks.set(key, [...(weeks.get(key) ?? []), d]);
  }
  return [...weeks.entries()]
    .sort(([a], [b]) => b.localeCompare(a))
    .map(([weekStart, days]) => ({ weekStart, days }));
}

/**
 * /history: past days as cards grouped by week (CR 2026-12-25): the meals eaten, the status, and,
 * in small print, the forecast taken at closeAt and an adjustment after finalization (BR-46).
 */
export function HistoryScreen() {
  // Null: the API picks the last 4 weeks up to today (server time).
  const [range, setRange] = useState<{ from: string; to: string } | null>(null);
  const query = useQuery({
    queryKey: ['/registrations/me/history', range],
    queryFn: () =>
      api.get<HistoryView>(
        `/registrations/me/history${range ? `?from=${range.from}&to=${range.to}` : ''}`,
      ),
    // Earlier / later keeps the last range on screen (dimmed) instead of flashing a skeleton.
    placeholderData: keepPreviousData,
  });
  const data = query.data;
  // The range on screen moves at once, even while the last one is still shown.
  const shown = range ?? data;
  const shift = (days: number) =>
    shown && setRange({ from: addDays(shown.from, days), to: addDays(shown.to, days) });

  return (
    <Card variant="page">
      <CardHeader>
        <CardTitle>{t('history.title')}</CardTitle>
        <CardDescription>{t('history.intro')}</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-6">
        {query.error ? <Alert variant="destructive">{apiErrorText(query.error)}</Alert> : null}
        {shown ? (
          <div className="flex flex-wrap items-center gap-3">
            <Button variant="outline" size="sm" onClick={() => shift(-28)}>
              <ChevronLeft className="h-4 w-4" aria-hidden />
              {t('history.earlier')}
            </Button>
            <span className="font-medium">
              {t('history.range', { from: formatDate(shown.from), to: formatDate(shown.to) })}
            </span>
            <Button variant="outline" size="sm" disabled={range === null} onClick={() => shift(28)}>
              {t('history.later')}
              <ChevronRight className="h-4 w-4" aria-hidden />
            </Button>
          </div>
        ) : null}
        {query.isLoading ? <LoadingRows /> : null}
        <Refreshing busy={query.isPlaceholderData} className="flex flex-col gap-6 empty:hidden">
          {data && data.items.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t('history.empty')}</p>
          ) : null}
          {data
            ? byWeek(data.items).map((w) => (
                <section key={w.weekStart} className="flex flex-col gap-3">
                  <h2 className="font-medium">
                    {t('history.weekOf', { range: formatWeekRange(w.weekStart) })}
                  </h2>
                  <ul className="flex flex-col gap-2">
                    {w.days.map((d) => (
                      <li
                        key={d.date}
                        className="flex flex-col gap-2 rounded-xl bg-card p-4 shadow-block sm:flex-row sm:items-center sm:gap-6"
                      >
                        <div className="flex shrink-0 items-center justify-between gap-3 sm:w-48 sm:flex-col sm:items-start sm:gap-1">
                          <span className="text-sm font-medium">
                            {weekdayName(d.date)} {formatDayMonth(d.date)}
                          </span>
                          <Badge variant={STATUS_VARIANT[d.status]}>
                            {t(`history.status.${d.status}`)}
                          </Badge>
                        </div>
                        <div className="flex min-w-0 flex-1 flex-col gap-1">
                          {d.meals.length > 0 ? (
                            <ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
                              {d.meals.map((m) => (
                                <li key={m.displayName}>
                                  <span className="font-semibold tabular-nums">{m.actual} ×</span>{' '}
                                  {m.displayName}
                                  {m.cancelled > 0 ? (
                                    <span className="ml-1 text-sm text-destructive">
                                      ({t('history.cancelled', { count: m.cancelled })})
                                    </span>
                                  ) : null}
                                </li>
                              ))}
                            </ul>
                          ) : (
                            <p className="text-sm text-muted-foreground">{t('history.noMeal')}</p>
                          )}
                          <p className="text-xs text-muted-foreground">
                            {d.forecast !== null
                              ? t('history.forecastShort', { count: d.forecast })
                              : null}
                            {d.adjusted && d.effectiveTotal !== null ? (
                              <>
                                {d.forecast !== null ? ' · ' : ''}
                                {t('history.effective')}: {d.effectiveTotal} (
                                {t('history.adjusted')})
                              </>
                            ) : null}
                          </p>
                        </div>
                      </li>
                    ))}
                  </ul>
                </section>
              ))
            : null}
        </Refreshing>
      </CardContent>
    </Card>
  );
}
