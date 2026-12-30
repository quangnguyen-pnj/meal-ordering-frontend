'use client';

import type { SessionUser } from '@/lib/api-types';
import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { useUnsavedChanges } from '@/components/app-shell/unsaved-changes';
import { loginErrorText } from '@/components/login-form';
import { Button } from '@/components/ui/button';
import { useIdleTimer } from '@/hooks/use-idle-timer';
import { useKeyboardWedgeScanner } from '@/hooks/use-keyboard-wedge-scanner';
import { ApiError, api } from '@/lib/api';
import { t } from '@/messages';

export type AutoSignOut = NonNullable<SessionUser['autoSignOut']>;

interface SessionControls {
  /** Who is signed in; '' outside the signed-in shell. */
  userId: string;
  /**
   * Set when the session signs out by itself (CR 2026-12-25): QR sessions and employees without an
   * admin role; null for admins.
   */
  autoSignOut: AutoSignOut | null;
  /** Ends the session here and goes back to the scan screen. */
  signOut: () => Promise<void>;
}

const Context = createContext<SessionControls>({
  userId: '',
  autoSignOut: null,
  signOut: () => Promise.resolve(),
});

export function useSessionControls(): SessionControls {
  return useContext(Context);
}

/** The web's heartbeat spacing; the API allows a 60 s grace on top of the idle limit. */
const HEARTBEAT_MS = 30_000;

/** The idle warning shows during the last seconds before the sign-out. */
const WARN_MS = 15_000;

/**
 * CR 2026-12-25, for every signed-in screen:
 * - a login QR scanned while someone is signed in signs the scanned person in (the scanner sends
 *   Enter, which never reaches a focused button); the same person keeps their screen and edits;
 * - in a session that signs out by itself (QR, or an employee without an admin role), the idle
 *   timer: a warning in the last 15 seconds, then sign-out, and a heartbeat to the API while the
 *   person uses the screen without calling it.
 */
export function SessionControlsProvider({
  user,
  children,
}: {
  user: SessionUser;
  children: React.ReactNode;
}) {
  const router = useRouter();
  const qc = useQueryClient();
  const unsaved = useUnsavedChanges();
  const autoSignOut = user.autoSignOut ?? null;
  const [switching, setSwitching] = useState(false);
  const lastBeat = useRef(0);

  const leave = useCallback(() => {
    // Someone else uses this device next: nothing of this person stays in the cache.
    unsaved.setDirty(false);
    qc.removeQueries();
    router.replace('/login');
    router.refresh();
  }, [qc, router, unsaved]);

  const signOut = useCallback(async () => {
    await api.post('/auth/logout').catch(() => undefined);
    leave();
  }, [leave]);

  const onScan = useCallback(
    async (qrText: string) => {
      // The two digits that may have reached a focused field before the scan was recognised.
      if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
      setSwitching(true);
      try {
        const res = await api.post<{ user: SessionUser | null }>('/auth/qr/login', {
          qrText: qrText.trim(),
        });
        const next = res.user;
        if (!next) throw new ApiError(401, 'QR_INVALID', 'Not a login QR');
        if (next.id === user.id) {
          toast.info(t('shared.sameUser'));
          router.refresh();
          return;
        }
        // The previous person's session cookie was replaced; their edits go with them.
        unsaved.setDirty(false);
        qc.removeQueries();
        router.replace('/meals');
        router.refresh();
        toast.success(t('shared.switched', { name: next.name }));
      } catch (error) {
        toast.error(loginErrorText(error));
      } finally {
        setSwitching(false);
      }
    },
    [qc, router, unsaved, user.id],
  );
  useKeyboardWedgeScanner((text) => void onScan(text), !switching);

  const onActivity = useCallback(() => {
    const now = performance.now();
    if (now - lastBeat.current < HEARTBEAT_MS) return;
    lastBeat.current = now;
    api.post('/auth/activity').catch((error: unknown) => {
      // The server already ended the session (idle limit): back to the scan screen.
      if (error instanceof ApiError && error.status === 401) leave();
    });
  }, [leave]);

  const { secondsLeft } = useIdleTimer({
    idleMs: (autoSignOut?.idleSeconds ?? 0) * 1000,
    warnMs: WARN_MS,
    onExpire: () => void signOut(),
    onActivity,
    enabled: autoSignOut !== null,
  });

  const value = useMemo(
    () => ({ userId: user.id, autoSignOut, signOut }),
    [user.id, autoSignOut, signOut],
  );

  return (
    <Context.Provider value={value}>
      {children}
      {secondsLeft !== null ? (
        <IdleWarning secondsLeft={secondsLeft} unsaved={unsaved.isDirty()} />
      ) : null}
      {switching ? (
        <div
          role="status"
          className="fixed inset-0 z-50 flex items-center justify-center bg-foreground/30"
        >
          <p className="rounded-xl bg-card px-5 py-3 text-sm font-medium shadow-overlay">
            {t('shared.switching')}
          </p>
        </div>
      ) : null}
    </Context.Provider>
  );
}

/** The last seconds before an idle sign-out. Any touch keeps the session (the timer sees it). */
function IdleWarning({ secondsLeft, unsaved }: { secondsLeft: number; unsaved: boolean }) {
  return (
    <div
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="idle-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-foreground/40 p-4"
    >
      <div className="flex w-full max-w-sm flex-col items-center gap-4 rounded-xl bg-card p-6 text-center shadow-overlay">
        <h2 id="idle-title" className="text-lg font-semibold">
          {t('shared.idleTitle')}
        </h2>
        <p className="text-muted-foreground">{t('shared.idleBody')}</p>
        <p className="text-4xl font-bold tabular-nums text-primary" aria-live="polite">
          {t('shared.idleSeconds', { seconds: secondsLeft })}
        </p>
        {unsaved ? <p className="font-medium text-destructive">{t('shared.idleUnsaved')}</p> : null}
        <Button className="w-full">{t('shared.stay')}</Button>
      </div>
    </div>
  );
}
