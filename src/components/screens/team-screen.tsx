'use client';

import type { TeamDayView } from '@/lib/api-types';
import { useQuery } from '@tanstack/react-query';
import { Ban, UtensilsCrossed, Users } from 'lucide-react';
import { useMemo, useState } from 'react';
import { SearchField } from '@/components/filter-field';
import { Alert } from '@/components/ui/alert';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { LoadingRows, Refreshing } from '@/components/ui/skeleton';
import { useDebounced } from '@/hooks/use-debounced';
import { ApiError, api } from '@/lib/api';
import { apiErrorText } from '@/lib/errors';
import { formatDate } from '@/lib/utils';
import { t } from '@/messages';

interface DishGroup {
  displayName: string;
  portions: number;
  people: Array<{ key: string; name: string; quantity: number }>;
}

/** "[Mặn] Cá kho" → type "Mặn" and dish "Cá kho" (BR-12); anything else stays whole. */
function splitDisplayName(displayName: string): { type: string | null; dish: string } {
  const match = /^\[([^\]]+)\]\s*(.*)$/.exec(displayName);
  return match ? { type: match[1]!, dish: match[2]! } : { type: null, dish: displayName };
}

/** Colleagues grouped by the dish they eat today, most portions first; those not eating last. */
export function groupByDish(members: TeamDayView['members']): {
  groups: DishGroup[];
  notEating: TeamDayView['members'];
} {
  const groups = new Map<string, DishGroup>();
  for (const m of members) {
    for (const meal of m.meals) {
      let g = groups.get(meal.displayName);
      if (!g) {
        g = { displayName: meal.displayName, portions: 0, people: [] };
        groups.set(meal.displayName, g);
      }
      g.portions += meal.quantity;
      g.people.push({ key: m.key, name: m.name, quantity: meal.quantity });
    }
  }
  return {
    groups: [...groups.values()].sort(
      (a, b) => b.portions - a.portions || a.displayName.localeCompare(b.displayName, 'vi'),
    ),
    notEating: members.filter((m) => !m.eating || m.meals.length === 0),
  };
}

/**
 * /team (BR-27): what colleagues of the caller's meal unit eat today, grouped by dish so "who has
 * what" reads at a glance (CR 2026-12-25). Name, dish, quantity and eating / not eating only;
 * never a reason for absence or leave.
 */
export function TeamScreen() {
  const [q, setQ] = useState('');
  const term = useDebounced(q.trim());
  const query = useQuery({
    queryKey: ['/team', term],
    queryFn: () => api.get<TeamDayView>(`/team${term ? `?q=${encodeURIComponent(term)}` : ''}`),
    placeholderData: (prev) => prev,
  });
  const data = query.data;
  const eating = data?.members.filter((m) => m.eating).length ?? 0;
  const meals =
    data?.members.reduce((s, m) => s + m.meals.reduce((x, y) => x + y.quantity, 0), 0) ?? 0;
  const grouped = useMemo(() => groupByDish(data?.members ?? []), [data]);

  return (
    <Card variant="page">
      <CardHeader>
        <CardTitle>{t('team.title')}</CardTitle>
        <CardDescription>
          {data
            ? t('team.unit', { unit: data.unitName, date: formatDate(data.date) })
            : t('team.intro')}
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <SearchField
            id="team-q"
            label={t('common.search')}
            value={q}
            onChange={setQ}
            className="w-full sm:w-80"
          />
          {data ? (
            <ul className="flex flex-wrap gap-2">
              <li className="flex items-center gap-2 rounded-full bg-card px-3 py-1.5 text-sm font-medium shadow-block">
                <Users className="h-4 w-4 text-primary" aria-hidden />
                {t('team.eatingCount', { eating, total: data.members.length })}
              </li>
              <li className="flex items-center gap-2 rounded-full bg-card px-3 py-1.5 text-sm font-medium shadow-block">
                <UtensilsCrossed className="h-4 w-4 text-primary" aria-hidden />
                {t('team.mealsCount', { meals })}
              </li>
            </ul>
          ) : null}
        </div>

        {query.error ? (
          // No meal unit means no team (BR-60): the API answers 403 or 404.
          query.error instanceof ApiError && [403, 404].includes(query.error.status) ? (
            <Alert variant="warning">{t('week.unassigned')}</Alert>
          ) : (
            <Alert variant="destructive">{apiErrorText(query.error)}</Alert>
          )
        ) : null}
        {query.isLoading ? <LoadingRows /> : null}

        {data ? (
          <Refreshing busy={query.isPlaceholderData} className="flex flex-col gap-4">
            {data.members.length === 0 ? (
              <p className="text-sm text-muted-foreground">{t('team.empty')}</p>
            ) : null}
            {grouped.groups.map((g) => {
              const { type, dish } = splitDisplayName(g.displayName);
              return (
                <section
                  key={g.displayName}
                  aria-label={g.displayName}
                  className="flex flex-col gap-3 rounded-xl bg-card p-4 shadow-block md:p-5"
                >
                  <header className="flex flex-wrap items-baseline justify-between gap-2">
                    <h2 className="font-medium">
                      {type ? <span className="text-primary">{type} </span> : null}
                      {dish}
                    </h2>
                    <p className="text-sm font-medium text-muted-foreground">
                      {t('team.mealsCount', { meals: g.portions })} ·{' '}
                      {t('team.people', { count: g.people.length })}
                    </p>
                  </header>
                  <ul className="flex flex-wrap gap-2">
                    {g.people.map((p) => (
                      <li key={p.key} className="rounded-md bg-muted/70 px-2.5 py-1 text-sm">
                        {p.name}
                        {p.quantity > 1 ? (
                          <span className="ml-1.5 font-semibold text-primary">×{p.quantity}</span>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                </section>
              );
            })}
            {grouped.notEating.length > 0 ? (
              <section
                aria-label={t('team.notEatingGroup')}
                className="flex flex-col gap-3 rounded-xl bg-muted/50 p-4 md:p-5"
              >
                <header className="flex flex-wrap items-baseline justify-between gap-2">
                  <h2 className="flex items-center gap-2 font-medium text-muted-foreground">
                    <Ban className="h-4 w-4" aria-hidden />
                    {t('team.notEatingGroup')}
                  </h2>
                  <p className="text-sm font-medium text-muted-foreground">
                    {t('team.people', { count: grouped.notEating.length })}
                  </p>
                </header>
                <ul className="flex flex-wrap gap-2">
                  {grouped.notEating.map((m) => (
                    <li key={m.key} className="rounded-md bg-card px-2.5 py-1 text-sm">
                      {m.name}
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}
          </Refreshing>
        ) : null}
      </CardContent>
    </Card>
  );
}
