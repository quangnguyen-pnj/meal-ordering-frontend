import type { BannerView } from '@/lib/api-types';

/**
 * React Query key of the caller's banners (GET /me/banners). The user id is part of it, so a
 * sign-in as someone else in the same tab never shows the previous person's notices.
 */
export const bannersKey = (userId: string) => [...BANNERS_KEY, userId] as const;
/** Prefix of every user's banners key, to refetch them after a change that may add a notice. */
export const BANNERS_KEY = ['/me/banners'] as const;

/** How often an open page checks for new notices (BR-14), on top of navigation and focus. */
export const BANNERS_REFRESH_MS = 60_000;

/**
 * Unread notices of a replaced or removed dish (BR-14): a sign that the caller's week has changed.
 * They are not shown themselves: "Đặt cơm" shows the change on the day it concerns. The other
 * banner kinds are admin tasks (lib/admin-tasks.ts).
 */
export const menuChangeNoticeIds = (views: readonly BannerView[]): string[] =>
  views.flatMap((b) => (b.kind === 'NOTIFICATION' && b.notificationId ? [b.notificationId] : []));
