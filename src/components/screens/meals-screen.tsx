'use client';

import { addDays } from '@meal/shared';
import type {
  MyDayRegistrationView,
  MyDayView,
  MyRegistrationWeekView,
  SaveRegistrationResult,
} from '@/lib/api-types';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowRight,
  CakeSlice,
  CircleCheck,
  ClipboardList,
  Lock,
  Clock,
  Undo2,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useSessionControls } from '@/components/app-shell/shared-session';
import { useMarkNoticesRead, useMenuChangeNotices } from '@/components/app-shell/use-banners';
import { useReportUnsaved, useUnsavedChanges } from '@/components/app-shell/unsaved-changes';
import { CancelledNote } from '@/components/meals/cancelled-note';
import { DayStrip } from '@/components/meals/day-strip';
import { DishTile, NoMealTile } from '@/components/meals/dish-tile';
import { ReselectAlert, reselectDays, type ReselectDay } from '@/components/meals/reselect-alert';
import { ReviewDialog, SuccessView, type SavedResult } from '@/components/meals/save-flow';
import { TodayCard } from '@/components/meals/today-card';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { CardDescription, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { ApiError, api } from '@/lib/api';
import { apiErrorText } from '@/lib/errors';
import {
  cancelledMeals,
  changedDates,
  clearDay,
  dayTotal,
  draftFromDays,
  isEditable,
  rebaseDraft,
  saveBody,
  setQuantity,
  type Draft,
} from '@/lib/registration-draft';
import { cn, formatCloseAt, formatDayMonth, formatVnTime, formatWeekRange } from '@/lib/utils';
import { t } from '@/messages';
import { ForecastSheet } from '@/components/meals/forecast-sheet';
import { weekdayName } from './day-meals';

const WEEK = '/registrations/me/week';
const DAY_KEY = ['/registrations/me/day'];
const weekUrl = (weekStart: string | null) =>
  `${WEEK}${weekStart ? `?weekStart=${weekStart}` : ''}`;

/** Today when it can still change, else the first day that can, else today or the first day. */
function defaultDay(days: readonly MyDayView[], today: string | null): MyDayView | undefined {
  const todays = days.find((d) => d.date === today);
  if (todays && isEditable(todays)) return todays;
  return days.find(isEditable) ?? todays ?? days[0];
}

/**
 * "Đặt cơm" (CR 2026-12-25): what the signed-in person is registering. Today on top (the former
 * /today), then the week (the former /week): "Tuần này" / "Tuần sau", the days with their state,
 * and the selected day's dishes as large tiles. Several dishes and several portions a day (BR-20);
 * choosing never moves to another day by itself (product owner). One "Xem lại & lưu" opens a short
 * review, then the success screen. The forecast taken at closeAt (BR-07) is behind a link.
 */
export function MealsScreen() {
  const qc = useQueryClient();
  const { userId, autoSignOut, signOut } = useSessionControls();
  const { confirmLeave } = useUnsavedChanges();

  const [weekStart, setWeekStart] = useState<string | null>(null);
  const weekQuery = useQuery({
    queryKey: [WEEK, weekStart],
    queryFn: () => api.get<MyRegistrationWeekView>(weekUrl(weekStart)),
  });
  const dayQuery = useQuery({
    queryKey: DAY_KEY,
    queryFn: () => api.get<MyDayRegistrationView>('/registrations/me/day'),
  });
  const data = weekQuery.data;
  const published = data?.state === 'PUBLISHED' ? data : null;
  const shownWeek = weekStart ?? data?.weekStart ?? null;
  // Kept across week changes so the buttons do not flicker while the next week loads.
  const [thisWeek, setThisWeek] = useState<string | null>(null);
  if (data?.currentWeekStart && data.currentWeekStart !== thisWeek) {
    setThisWeek(data.currentWeekStart);
  }
  // The week not shown, so a dish to choose again (BR-14) is seen whichever week is open.
  const otherWeek = !thisWeek ? null : shownWeek === thisWeek ? addDays(thisWeek, 7) : thisWeek;
  const otherQuery = useQuery({
    queryKey: [WEEK, otherWeek],
    queryFn: () => api.get<MyRegistrationWeekView>(weekUrl(otherWeek)),
    enabled: otherWeek !== null,
  });
  const toReselect = reselectDays([data, otherQuery.data]);
  const today = dayQuery.data?.date ?? null;

  const [draft, setDraft] = useState<Draft>({});
  // Days where "Không đặt cơm" was pressed and no dish chosen since (see changedDates).
  const [noMeal, setNoMeal] = useState<readonly string[]>([]);
  // Set before refetching after 409 DAY_LOCKED: the open days keep the person's choices.
  const keepEdits = useRef<{
    draft: Draft;
    changed: string[];
    noMeal: readonly string[];
  } | null>(null);
  useEffect(() => {
    const keep = keepEdits.current;
    keepEdits.current = null;
    setNoMeal(keep?.noMeal ?? []);
    if (!published) setDraft({});
    else
      setDraft(
        keep
          ? rebaseDraft(published.days, keep.draft, keep.changed)
          : draftFromDays(published.days),
      );
  }, [published]);

  const days = useMemo(() => published?.days ?? [], [published]);
  const changed = changedDates(days, draft, noMeal);
  useReportUnsaved(changed.length > 0);

  // BR-14: a notice of a replaced or removed dish means the weeks loaded here may be old. Reload
  // them, so that the day (or ReselectAlert) shows it, then mark the notice read. Not over unsaved choices: a reload would
  // replace them. Each notice is tried once per visit.
  const menuNotices = useMenuChangeNotices(userId);
  const markRead = useMarkNoticesRead(userId);
  const seenNotices = useRef(new Set<string>());
  const canReload = data !== undefined && changed.length === 0;
  useEffect(() => {
    const fresh = menuNotices.filter((id) => !seenNotices.current.has(id));
    if (!canReload || fresh.length === 0) return;
    fresh.forEach((id) => seenNotices.current.add(id));
    void Promise.all(
      [[WEEK], DAY_KEY].map((queryKey) =>
        qc.invalidateQueries({ queryKey }, { throwOnError: true }),
      ),
    ).then(
      () => markRead(fresh),
      () => undefined, // Still unread, so the next visit tries again.
    );
  }, [menuNotices, canReload, qc, markRead]);

  const [selected, setSelected] = useState<string | null>(null);
  const day = days.find((d) => d.date === selected) ?? defaultDay(days, today);
  const panel = useRef<HTMLDivElement>(null);
  const scrollToPanel = useRef(false);
  useEffect(() => {
    if (scrollToPanel.current && day && day.date === selected) {
      scrollToPanel.current = false;
      panel.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [day, selected]);

  const [reviewOpen, setReviewOpen] = useState(false);
  const [forecastOpen, setForecastOpen] = useState(false);
  const [saved, setSaved] = useState<SavedResult | null>(null);

  const save = useMutation({
    mutationFn: () =>
      api.put<SaveRegistrationResult<MyRegistrationWeekView>>(
        WEEK,
        saveBody(published!.weekStart, days, draft, noMeal),
      ),
    onSuccess: (res) => {
      qc.setQueryData([WEEK, weekStart], res.view);
      void qc.invalidateQueries({ queryKey: DAY_KEY });
      setReviewOpen(false);
      const view = res.view.state === 'PUBLISHED' ? res.view : null;
      setSaved({ days: (view?.days ?? []).filter((d) => res.changedDays.includes(d.date)) });
    },
    onError: (error) => {
      if (error instanceof ApiError && error.code === 'DAY_LOCKED') {
        keepEdits.current = { draft, changed, noMeal };
        void qc.invalidateQueries({ queryKey: [WEEK, weekStart] });
      }
    },
  });
  const saveError = save.error
    ? save.error instanceof ApiError && save.error.code === 'DAY_LOCKED'
      ? t('meals.dayLocked')
      : apiErrorText(save.error)
    : null;

  async function goToWeek(next: string) {
    if (next === shownWeek || !(await confirmLeave())) return;
    setWeekStart(next);
    setSelected(null);
  }

  /** Opens a day of either week and scrolls to its dishes. */
  async function openDay(date: string, week: string | null) {
    if (week && shownWeek !== week) {
      if (!(await confirmLeave())) return;
      setWeekStart(week);
    }
    if (day?.date === date) panel.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    else scrollToPanel.current = true;
    setSelected(date);
  }

  const changeToday = () => {
    if (today) void openDay(today, thisWeek);
  };
  const reselect = (target: ReselectDay) => void openDay(target.day.date, target.weekStart);

  if (saved) {
    return (
      <SuccessView
        result={saved}
        successSeconds={autoSignOut?.successSeconds ?? null}
        onDone={() => (autoSignOut ? void signOut() : setSaved(null))}
        onContinue={() => setSaved(null)}
      />
    );
  }

  const todayView = dayQuery.data;
  const canChangeToday =
    todayView?.state === 'DAY' && todayView.day.window !== 'LOCKED' ? changeToday : undefined;
  const weeks = thisWeek
    ? [
        { start: thisWeek, label: t('meals.thisWeek') },
        { start: addDays(thisWeek, 7), label: t('meals.nextWeek') },
      ]
    : [];
  const lockTime = days[0] ? formatVnTime(days[0].lockAt) : '';
  const deadline = published
    ? published.noForecast || published.forecastTaken
      ? lockTime
        ? t('meals.dailyLock', { lock: lockTime })
        : null
      : t('meals.deadline', { time: formatCloseAt(published.closeAt) })
    : null;
  const anyEditable = days.some(isEditable);

  return (
    <div className="flex flex-col gap-6">
      {/* The same page header as every other screen (CardTitle is the page's h1). */}
      <div className="flex flex-col gap-2">
        <CardTitle>{t('meals.title')}</CardTitle>
        <CardDescription>{t('meals.intro')}</CardDescription>
      </div>

      <ReselectAlert days={toReselect} onOpen={reselect} />

      <TodayCard view={todayView} loading={dayQuery.isLoading} onChangeToday={canChangeToday} />

      <section
        aria-labelledby="meals-register"
        className="flex flex-col gap-5 rounded-xl bg-card p-4 shadow-block sm:p-5"
      >
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex min-w-0 flex-col gap-1 mb-2">
            <h2 id="meals-register" className="text-base font-semibold">
              {t('meals.registerTitle')}
            </h2>

            <div className="flex flex-col lg:flex-row flex-wrap lg:items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
              {shownWeek ? (
                <span className="font-medium tabular-nums text-foreground">
                  {formatWeekRange(shownWeek)}
                </span>
              ) : null}

              <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
                {deadline ? (
                  <span className="flex items-center gap-1.5">
                    {published?.forecastTaken ? (
                      <Lock className="h-4 w-4" aria-hidden />
                    ) : (
                      <Clock className="h-4 w-4" aria-hidden />
                    )}
                    {deadline}
                  </span>
                ) : null}

                {published?.forecastTaken ? (
                  <Button
                    variant="link"
                    className="h-auto p-0 text-sm underline"
                    onClick={() => setForecastOpen(true)}
                  >
                    <ClipboardList className="h-4 w-4" aria-hidden />
                    {t('meals.forecastLink')}
                  </Button>
                ) : null}
              </p>
            </div>
          </div>

          {weeks.length > 0 ? (
            <div
              role="group"
              aria-label={t('meals.weekLabel')}
              className="grid w-full grid-cols-2 gap-1 rounded-lg bg-muted p-1 sm:w-auto"
            >
              {weeks.map((w) => {
                const active = w.start === shownWeek;
                return (
                  <button
                    key={w.start}
                    type="button"
                    aria-pressed={active}
                    onClick={() => void goToWeek(w.start)}
                    className={cn(
                      'flex min-h-11 flex-col items-center justify-center rounded-md px-1 leading-tight sm:px-4 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                      active
                        ? 'bg-card text-primary shadow-block'
                        : 'text-muted-foreground hover:bg-card/60 hover:text-foreground',
                    )}
                  >
                    <span className="text-sm font-medium">{w.label}</span>
                    <span className="text-xs tabular-nums">{formatDayMonth(w.start)}</span>
                  </button>
                );
              })}
            </div>
          ) : null}
        </div>

        {weekQuery.error ? (
          <Alert variant="destructive">{apiErrorText(weekQuery.error)}</Alert>
        ) : null}
        {weekQuery.isLoading ? (
          <div className="flex flex-col gap-4">
            <Skeleton className="h-24 rounded-xl" />
            <Skeleton className="h-64 rounded-xl" />
          </div>
        ) : null}
        {data?.state === 'UNASSIGNED' ? (
          <Alert variant="warning">{t('week.unassigned')}</Alert>
        ) : null}
        {data?.state === 'NOT_PUBLISHED' ? (
          <Alert>{t('week.notPublished', { canteen: data.canteenName })}</Alert>
        ) : null}

        {published && day ? (
          <>
            <DayStrip
              days={days}
              draft={draft}
              changed={changed}
              selected={day.date}
              today={today}
              onSelect={setSelected}
            />
            <DayPanel
              ref={panel}
              day={day}
              quantities={draft[day.date] ?? {}}
              changed={changed.includes(day.date)}
              onQuantity={(itemId, q) => {
                setDraft((d) => setQuantity(d, day.date, itemId, q));
                setNoMeal((dates) => dates.filter((date) => date !== day.date));
              }}
              onClear={() => {
                setDraft((d) => clearDay(d, day));
                setNoMeal((dates) => [...dates.filter((date) => date !== day.date), day.date]);
              }}
            />
          </>
        ) : null}
      </section>

      {published && anyEditable ? (
        <div className="sticky bottom-3 z-20 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-card px-4 py-3 shadow-overlay md:px-5">
          <p className="flex items-center gap-2 text-sm font-medium">
            {changed.length > 0 ? (
              <>
                <span aria-hidden className="h-2.5 w-2.5 shrink-0 rounded-full bg-warning" />
                {t('meals.pending', { count: changed.length })}
              </>
            ) : (
              <>
                <CircleCheck className="h-4 w-4 shrink-0 text-success" aria-hidden />
                {t('meals.allSaved')}
              </>
            )}
          </p>

          <div className="flex flex-1 justify-end gap-2 sm:flex-none">
            {changed.length > 0 ? (
              <Button
                variant="outline"
                onClick={() => {
                  setDraft(draftFromDays(days));
                  setNoMeal([]);
                }}
              >
                <Undo2 className="h-4 w-4" aria-hidden />
                {t('meals.undo')}
              </Button>
            ) : null}
            <Button
              disabled={changed.length === 0}
              onClick={() => {
                save.reset();
                setReviewOpen(true);
              }}
            >
              {t('meals.review')}
              <ArrowRight className="h-4 w-4" aria-hidden />
            </Button>
          </div>
        </div>
      ) : null}

      <ReviewDialog
        open={reviewOpen}
        onClose={() => setReviewOpen(false)}
        days={days}
        draft={draft}
        changed={changed}
        saving={save.isPending}
        error={saveError}
        onConfirm={() => save.mutate()}
      />

      {published ? (
        <ForecastSheet
          open={forecastOpen}
          onOpenChange={setForecastOpen}
          days={days}
          closeAt={published.closeAt}
          noForecast={published.noForecast}
        />
      ) : null}
    </div>
  );
}

/** The selected day: its name and state, the tiles, desserts. */
function DayPanel({
  ref,
  day,
  quantities,
  changed,
  onQuantity,
  onClear,
}: {
  ref: React.Ref<HTMLDivElement>;
  day: MyDayView;
  quantities: Record<string, number>;
  /** The day has unsaved choices. */
  changed: boolean;
  onQuantity: (menuItemId: string, quantity: number) => void;
  onClear: () => void;
}) {
  const locked = !isEditable(day);
  const total = dayTotal({ [day.date]: quantities }, day.date);
  // BR-14: while a meal waits for a new choice, "no meal" is not chosen until the person says so.
  const noMeal = total === 0 && (day.needsReselect.length === 0 || changed);
  return (
    <div
      ref={ref}
      id="meals-day-panel"
      role="tabpanel"
      className="flex scroll-mt-36 flex-col gap-4 rounded-lg bg-muted/50 p-3 sm:p-4 md:p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-semibold">
          {t('meals.dayTitle', { weekday: weekdayName(day.date), date: formatDayMonth(day.date) })}
        </h3>

        <div className="flex items-center gap-3 text-sm font-medium">
          {locked ? (
            <span className="flex items-center gap-1.5 text-muted-foreground">
              <Lock className="h-4 w-4" aria-hidden />
              {t('meals.locked')}
            </span>
          ) : day.window === 'AFTER_CLOSE' ? (
            <span className="flex items-center gap-1.5 text-muted-foreground">
              <Clock className="h-4 w-4" aria-hidden />
              {t('meals.editableUntil', { lock: formatVnTime(day.lockAt) })}
            </span>
          ) : null}

          <span className="rounded-full bg-card px-3 py-1 font-semibold tabular-nums shadow-block">
            {t('meals.dayTotal', { count: total })}
          </span>
        </div>
      </div>

      <CancelledNote day={day} />

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-4">
        {day.items.map((item) => (
          <DishTile
            key={item.menuItemId}
            item={item}
            quantity={quantities[item.menuItemId] ?? 0}
            locked={locked}
            onChange={(q) => onQuantity(item.menuItemId, q)}
          />
        ))}
        {/* A meal cancelled at the lock (BR-14) was not the person's choice of "no meal". */}
        {cancelledMeals(day).length === 0 ? (
          <NoMealTile active={noMeal} locked={locked} onClear={onClear} />
        ) : null}
      </div>

      {day.desserts.length > 0 ? (
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <CakeSlice className="h-4 w-4 shrink-0" aria-hidden />
          {t('meals.dessert', { list: day.desserts.join(', ') })}
        </p>
      ) : null}
    </div>
  );
}
