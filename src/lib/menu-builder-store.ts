import { menuWeekGaps, type MenuDayGap } from '@meal/shared';
import type { MenuWeekView } from '@/lib/api-types';
import { createStore } from 'zustand/vanilla';

export interface DraftItem {
  /** Existing menu item; absent for a dish added in this session. Keeping it marks a BR-14 replace. */
  id?: string;
  dishId: string;
}

export interface DraftDay {
  date: string;
  isServing: boolean;
  items: DraftItem[];
  dessertIds: string[];
}

export interface MenuBuilderState {
  days: DraftDay[];
  /** The week as the server has it, to compare with and to go back to. */
  saved: DraftDay[];
  dirty: boolean;
  load: (view: MenuWeekView) => void;
  addDish: (date: string, dishId: string) => void;
  removeItem: (date: string, index: number) => void;
  replaceItem: (date: string, index: number, dishId: string) => void;
  moveItem: (date: string, index: number, delta: -1 | 1) => void;
  setServing: (date: string, isServing: boolean) => void;
  addDessert: (date: string, dessertId: string) => void;
  removeDessert: (date: string, dessertId: string) => void;
  /** Puts one day back as the server has it. */
  restoreDay: (date: string) => void;
}

/**
 * The menu builder's working copy of one week (plan 6.1: Zustand only for the menu builder).
 * Rules enforced while editing: the same dish appears once per day (BR-11) and a non-serving day
 * holds no dishes (BR-08). The API checks the same again.
 */
export function createMenuBuilderStore() {
  return createStore<MenuBuilderState>()((set, get) => {
    const updateDay = (date: string, fn: (d: DraftDay) => DraftDay) =>
      set((s) => ({ dirty: true, days: s.days.map((d) => (d.date === date ? fn(d) : d)) }));

    return {
      days: [],
      saved: [],
      dirty: false,
      load: (view) => {
        const days = view.days.map((d) => ({
          date: d.date,
          isServing: d.isServing,
          items: d.items.map((i) => ({ id: i.id, dishId: i.dishId })),
          dessertIds: d.desserts.map((x) => x.id),
        }));
        set({ dirty: false, days, saved: days });
      },
      addDish: (date, dishId) =>
        updateDay(date, (d) => {
          if (!d.isServing || d.items.some((i) => i.dishId === dishId)) return d;
          // BR-14: a dish taken off and put back is the same item, so its meals are not touched.
          const before = get()
            .saved.find((x) => x.date === date)
            ?.items.find((i) => i.dishId === dishId);
          const back = before && !d.items.some((i) => i.id === before.id);
          return { ...d, items: [...d.items, back ? before : { dishId }] };
        }),
      removeItem: (date, index) =>
        updateDay(date, (d) => ({ ...d, items: d.items.filter((_, i) => i !== index) })),
      replaceItem: (date, index, dishId) =>
        updateDay(date, (d) =>
          d.items.some((i, j) => j !== index && i.dishId === dishId)
            ? d
            : { ...d, items: d.items.map((i, j) => (j === index ? { ...i, dishId } : i)) },
        ),
      moveItem: (date, index, delta) =>
        updateDay(date, (d) => {
          const target = index + delta;
          if (target < 0 || target >= d.items.length) return d;
          const items = [...d.items];
          [items[index], items[target]] = [items[target]!, items[index]!];
          return { ...d, items };
        }),
      setServing: (date, isServing) =>
        updateDay(date, (d) =>
          isServing ? { ...d, isServing } : { ...d, isServing, items: [], dessertIds: [] },
        ),
      addDessert: (date, dessertId) =>
        updateDay(date, (d) =>
          !d.isServing || d.dessertIds.includes(dessertId)
            ? d
            : { ...d, dessertIds: [...d.dessertIds, dessertId] },
        ),
      removeDessert: (date, dessertId) =>
        updateDay(date, (d) => ({ ...d, dessertIds: d.dessertIds.filter((x) => x !== dessertId) })),
      restoreDay: (date) =>
        set((s) => {
          const before = s.saved.find((d) => d.date === date);
          if (!before) return s;
          const days = s.days.map((d) => (d.date === date ? before : d));
          return { days, dirty: JSON.stringify(days) !== JSON.stringify(s.saved) };
        }),
    };
  });
}

export type MenuBuilderStore = ReturnType<typeof createMenuBuilderStore>;

/**
 * A changed day can go back to what is saved, as long as that had dishes: on a day that was empty,
 * undoing would only wipe the work just done.
 */
export function canRestoreDay(saved: readonly DraftDay[], day: DraftDay): boolean {
  const before = saved.find((d) => d.date === day.date);
  return (
    before !== undefined &&
    before.items.length > 0 &&
    JSON.stringify(before) !== JSON.stringify(day)
  );
}

/**
 * BR-14: the days where saved dishes were taken off and other dishes added. It looks like a
 * replacement, but the API only moves meals to a dish put in place of another (same item id):
 * here everyone who ordered must choose again. The two are never paired by guessing.
 */
export function removedAndAdded(
  saved: readonly DraftDay[],
  days: readonly DraftDay[],
): Array<{ date: string; removed: string[]; added: string[] }> {
  return days
    .map((d) => {
      const kept = new Set(d.items.map((i) => i.id));
      const before = saved.find((x) => x.date === d.date)?.items ?? [];
      return {
        date: d.date,
        removed: before.filter((i) => !kept.has(i.id)).map((i) => i.dishId),
        added: d.items.filter((i) => i.id === undefined).map((i) => i.dishId),
      };
    })
    .filter((d) => d.removed.length > 0 && d.added.length > 0);
}

/**
 * The serving days that keep the draft from being published: each needs at least one main dish
 * and one dessert (product owner, 2026-10-23). The API checks the same again.
 */
export function draftGaps(days: readonly DraftDay[]): Array<{ date: string; gaps: MenuDayGap[] }> {
  return menuWeekGaps(
    days.map((d) => ({
      date: d.date,
      isServing: d.isServing,
      mainCount: d.items.length,
      dessertCount: d.dessertIds.length,
    })),
  );
}
