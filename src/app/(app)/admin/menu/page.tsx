import { ScreenGuard } from '@/components/screen-guard';
import { MenuScreen } from '@/components/screens/menu-screen';
import { parseMenuLink } from '@/lib/admin-tasks';

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

/** `?canteen=…&week=YYYY-MM-DD` from the admin task; anything else opens the coming week. */
export default async function MenuPage({ searchParams }: { searchParams: SearchParams }) {
  const { canteenId, weekStart } = parseMenuLink(await searchParams);
  return (
    <ScreenGuard href="/admin/menu">
      <MenuScreen initialCanteenId={canteenId} initialWeekStart={weekStart} />
    </ScreenGuard>
  );
}
