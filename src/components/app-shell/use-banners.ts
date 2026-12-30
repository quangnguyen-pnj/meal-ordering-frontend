'use client';

import type { BannerView, MenuWeekView, SettingView } from '@/lib/api-types';
import { useMutation, useQueries, useQuery, useQueryClient } from '@tanstack/react-query';
import { usePathname } from 'next/navigation';
import { useEffect, useRef } from 'react';
import { menuTarget, toAdminTasks, type AdminTask } from '@/lib/admin-tasks';
import { api } from '@/lib/api';
import { BANNERS_REFRESH_MS, bannersKey, menuChangeNoticeIds } from '@/lib/banners';

const fetchBanners = () => api.get<{ items: BannerView[] }>('/me/banners').then((r) => r.items);

/**
 * GET /me/banners: the admin tasks and the caller's unread notices (BR-14). Called once per shell.
 * The layout renders the first list on the server. The shared layout is not rendered again on
 * client navigation, so the list is refetched here on every page change, on focus and every
 * minute: a notice, or a task another admin has just done, shows up without a reload.
 */
export function useBanners(userId: string, initial: readonly BannerView[]): BannerView[] {
  const pathname = usePathname();
  const { data, refetch } = useQuery({
    queryKey: bannersKey(userId),
    queryFn: fetchBanners,
    initialData: [...initial],
    // The server just fetched the first list; do not fetch it again on mount.
    staleTime: BANNERS_REFRESH_MS / 2,
    refetchInterval: BANNERS_REFRESH_MS,
    refetchOnWindowFocus: true,
  });
  const lastPath = useRef(pathname);
  useEffect(() => {
    if (pathname === lastPath.current) return;
    lastPath.current = pathname;
    void refetch();
  }, [pathname, refetch]);
  return data;
}

/** The caller's unread notices of a changed menu, from the list the shell keeps fresh. */
export function useMenuChangeNotices(userId: string): string[] {
  const { data } = useQuery({
    queryKey: bannersKey(userId),
    queryFn: fetchBanners,
    enabled: false, // The shell fetches it.
  });
  return menuChangeNoticeIds(data ?? []);
}

/** Marks the caller's notices as read; they leave the list at once. */
export function useMarkNoticesRead(userId: string): (ids: readonly string[]) => void {
  const qc = useQueryClient();
  const key = bannersKey(userId);
  const { mutate } = useMutation({
    mutationFn: (ids: readonly string[]) =>
      Promise.all(ids.map((id) => api.post(`/me/notifications/${id}/read`))),
    onMutate: (ids) =>
      qc.setQueryData<BannerView[]>(key, (prev) =>
        prev?.filter((b) => !b.notificationId || !ids.includes(b.notificationId)),
      ),
    // A failed call brings the notice back.
    onSettled: () => qc.invalidateQueries({ queryKey: key }),
  });
  return mutate;
}

/** Deadlines move slowly; a finished task goes away with the banner list, not with these. */
const FACTS_REFRESH_MS = 5 * BANNERS_REFRESH_MS;

/**
 * The admin tasks in the banner list, with their deadlines. Only HC admins get these banners, and
 * they may read both endpoints (menu.manage, settings.manage). Nothing is fetched without a task.
 */
export function useAdminTasks(userId: string, views: readonly BannerView[]): AdminTask[] {
  const menus = views.flatMap((v) => {
    const target = menuTarget(v);
    return target ? [{ id: v.id, ...target }] : [];
  });

  const weeks = useQueries({
    queries: menus.map(({ canteenId, weekStart }) => ({
      // Not the menu builder's own key: refetching that one would drop its unsaved edits. Under
      // the banners key, so saving or publishing a menu refreshes it too.
      queryKey: [...bannersKey(userId), 'menu-week', canteenId, weekStart],
      queryFn: () =>
        api.get<MenuWeekView>(
          `/admin/menu/weeks?${new URLSearchParams({ canteenId, weekStart }).toString()}`,
        ),
      staleTime: FACTS_REFRESH_MS,
      refetchInterval: FACTS_REFRESH_MS,
    })),
  });

  const settings = useQuery({
    // Not the settings page's own key: the shell would fill it before that page hydrates, and the
    // page would then differ from what the server rendered.
    queryKey: [...bannersKey(userId), 'settings'],
    queryFn: () => api.get<{ items: SettingView[] }>('/admin/settings'),
    enabled: views.some((v) => v.kind === 'DAY_NOT_FINALIZED'),
    staleTime: FACTS_REFRESH_MS,
  });

  const auto = settings.data?.items.find((s) => s.key === 'close.autoFinalizeAt')?.value;

  return toAdminTasks(views, {
    menuWeeks: Object.fromEntries(menus.map((m, i) => [m.id, weeks[i]?.data])),
    autoFinalizeAt: typeof auto === 'string' ? auto : undefined,
  });
}
