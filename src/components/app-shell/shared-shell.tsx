'use client';

import type { BannerView, SessionUser } from '@/lib/api-types';
import { LogOut } from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useSessionControls } from '@/components/app-shell/shared-session';
import { useGuardedNavigate, useUnsavedChanges } from '@/components/app-shell/unsaved-changes';
import { Button } from '@/components/ui/button';
import { visibleNav } from '@/lib/nav';
import { cn } from '@/lib/utils';
import { t } from '@/messages';
import { BannerArea } from './banner-area';

/** Vietnamese names put the given name last, so the avatar shows its first letter. */
function initial(name: string): string {
  const given = name.trim().split(/\s+/).at(-1) ?? '';
  return given.charAt(0).toLocaleUpperCase('vi-VN') || '?';
}

/**
 * CR 2026-12-25: the frame of a shared (QR) session on a unit's tablet or a shared laptop. No
 * sidebar and no admin screens: who is signed in, the three employee screens as large tabs, and
 * "Xong", which signs out for the next person. The same on tablets and laptops, only wider.
 */
export function SharedShell({
  user,
  banners,
  children,
}: {
  user: SessionUser;
  banners: readonly BannerView[];
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const { signOut } = useSessionControls();
  const { confirmLeave } = useUnsavedChanges();
  const guard = useGuardedNavigate((href) => router.push(href));
  const tabs = visibleNav(user.roles).mine;

  async function done() {
    if (await confirmLeave()) await signOut();
  }

  return (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-30 bg-card shadow-block print:hidden">
        <div className="mx-auto grid w-full max-w-6xl grid-cols-[1fr_auto] items-center gap-x-4 gap-y-2 px-4 py-2.5 md:px-6 lg:grid-cols-[auto_1fr_auto]">
          <div className="flex min-w-0 items-center gap-3">
            <span
              aria-hidden
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary text-sm font-semibold text-primary-foreground"
            >
              {initial(user.name)}
            </span>
            <div className="min-w-0 leading-tight">
              <p className="truncate text-sm font-semibold">{user.name}</p>
              <p className="truncate text-xs text-muted-foreground">{user.employeeCode}</p>
            </div>
          </div>

          <nav
            aria-label={t('nav.label')}
            className="col-span-2 row-start-2 lg:col-span-1 lg:col-start-2 lg:row-start-1 lg:justify-self-center"
          >
            <ul className="flex gap-1 rounded-lg bg-muted p-1">
              {tabs.map((item) => {
                const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
                return (
                  <li key={item.href} className="flex-1 lg:flex-none">
                    <Link
                      href={item.href}
                      onClick={(e) => guard(e, item.href)}
                      aria-current={active ? 'page' : undefined}
                      className={cn(
                        'flex min-h-11 items-center justify-center gap-2 whitespace-nowrap rounded-md px-3 text-sm font-medium text-muted-foreground transition-colors sm:px-4',
                        active
                          ? 'bg-card text-primary shadow-block'
                          : 'hover:bg-card/60 hover:text-foreground',
                      )}
                    >
                      <item.icon className="h-4 w-4 shrink-0" aria-hidden />
                      {t(item.labelKey)}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </nav>

          <Button
            className="col-start-2 row-start-1 lg:col-start-3"
            onClick={() => void done()}
            aria-label={t('shared.doneLabel')}
          >
            <LogOut className="h-4 w-4" aria-hidden />
            {t('shared.done')}
          </Button>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-6 p-4 md:p-6">
        <div className="empty:hidden print:hidden">
          <BannerArea userId={user.id} initial={banners} />
        </div>
        {children}
      </main>
    </div>
  );
}
