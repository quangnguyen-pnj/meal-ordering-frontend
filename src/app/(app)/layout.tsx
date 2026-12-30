import type { BannerView } from '@/lib/api-types';
import { redirect } from 'next/navigation';
import { AppShell } from '@/components/app-shell/app-shell';
import { getSession, serverGet } from '@/lib/server-api';

export const dynamic = 'force-dynamic';

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await getSession();
  if (!user) redirect('/login');
  if (user.pinMustChange) redirect('/change-pin');

  // Admin tasks (BR-06, BR-34, BR-43) and the caller's notices (BR-14).
  const banners = await serverGet<{ items: BannerView[] }>('/me/banners');

  return (
    <AppShell user={user} banners={banners?.items ?? []}>
      {children}
    </AppShell>
  );
}
