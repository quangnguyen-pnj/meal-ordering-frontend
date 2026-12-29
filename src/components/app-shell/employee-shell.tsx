'use client';

import type { BannerView, SessionUser } from '@/lib/api-types';
import { LogOut, QrCode } from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useState } from 'react';
import { useSessionControls } from '@/components/app-shell/shared-session';
import { useGuardedNavigate, useUnsavedChanges } from '@/components/app-shell/unsaved-changes';
import { LoginQrDialog } from '@/components/login-qr-dialog';
import { Button } from '@/components/ui/button';
import { visibleNav } from '@/lib/nav';
import { cn } from '@/lib/utils';
import { t } from '@/messages';
import { BannerArea } from './banner-area';
import { pageWidth } from './page-width';

/** Vietnamese names put the given name last, so the avatar shows its first letter. */
function initial(name: string): string {
  const given = name.trim().split(/\s+/).at(-1) ?? '';
  return given.charAt(0).toLocaleUpperCase('vi-VN') || '?';
}

/**
 * CR 2026-12-25: the frame of every session that holds the employee role only: a QR session on a
 * unit's tablet or a shared laptop, and an employee signed in with the PIN or SSO, so a worker sees
 * the same screen however they sign in. No sidebar: who is signed in, the three employee screens as
 * large tabs, and "Xong", which signs out for the next person. A PIN or SSO session also gets
 * "Mã QR đăng nhập" (a QR session does not: that QR was just scanned, and the device is shared).
 * The same on tablets and laptops, only wider. Admin sessions keep the sidebar (StandardShell).
 */
export function EmployeeShell({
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
  const [qrOpen, setQrOpen] = useState(false);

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

          <div className="col-start-2 row-start-1 flex items-center gap-2 lg:col-start-3">
            {user.signedInWithQr ? null : (
              <Button
                variant="ghost"
                size="icon"
                onClick={() => setQrOpen(true)}
                aria-label={t('loginQr.menu')}
              >
                <QrCode className="h-4 w-4" aria-hidden />
              </Button>
            )}
            <Button onClick={() => void done()} aria-label={t('shared.doneLabel')}>
              <LogOut className="h-4 w-4" aria-hidden />
              {t('shared.done')}
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-6 p-4 md:p-6">
        <div className={cn('mx-auto flex w-full flex-1 flex-col gap-6', pageWidth(pathname))}>
          <div className="empty:hidden print:hidden">
            <BannerArea userId={user.id} initial={banners} />
          </div>
          {children}
        </div>
      </main>
      {user.signedInWithQr ? null : (
        <LoginQrDialog open={qrOpen} onClose={() => setQrOpen(false)} subject={user} mode="own" />
      )}
    </div>
  );
}
