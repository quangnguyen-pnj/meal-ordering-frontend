'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useRef } from 'react';
import { useConfirm } from '@/components/confirm-dialog';
import { t } from '@/messages';

interface UnsavedChanges {
  /** The screen reports whether it holds edits that are not saved yet. */
  setDirty: (dirty: boolean) => void;
  isDirty: () => boolean;
  /** True when there is nothing to lose, or the user agrees to drop the edits. */
  confirmLeave: () => Promise<boolean>;
}

const noop: UnsavedChanges = {
  setDirty: () => undefined,
  isDirty: () => false,
  confirmLeave: () => Promise.resolve(true),
};

const Context = createContext<UnsavedChanges>(noop);

/**
 * CR 2026-12-25: one place that knows whether "Đặt cơm" holds unsaved edits, so the menu, the
 * week buttons, "Xong" and closing the tab all ask before throwing them away.
 */
export function UnsavedChangesProvider({ children }: { children: React.ReactNode }) {
  const dirty = useRef(false);
  const [confirm, confirmDialog] = useConfirm();

  useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => {
      if (!dirty.current) return;
      event.preventDefault();
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, []);

  const value = useMemo<UnsavedChanges>(
    () => ({
      setDirty: (next) => {
        dirty.current = next;
      },
      isDirty: () => dirty.current,
      confirmLeave: async () => {
        if (!dirty.current) return true;
        const ok = await confirm({
          title: t('meals.leaveConfirm'),
          confirmLabel: t('meals.discard'),
          destructive: true,
        });
        if (ok) dirty.current = false;
        return ok;
      },
    }),
    [confirm],
  );

  return (
    <Context.Provider value={value}>
      {children}
      {confirmDialog}
    </Context.Provider>
  );
}

export function useUnsavedChanges(): UnsavedChanges {
  return useContext(Context);
}

/** Reports the screen's unsaved state for as long as it is mounted. */
export function useReportUnsaved(dirty: boolean) {
  const { setDirty } = useUnsavedChanges();
  useEffect(() => {
    setDirty(dirty);
  }, [dirty, setDirty]);
  useEffect(() => () => setDirty(false), [setDirty]);
}

/** A click handler for a link that leaves the screen: asks first when edits would be lost. */
export function useGuardedNavigate(navigate: (href: string) => void) {
  const { isDirty, confirmLeave } = useUnsavedChanges();
  return useCallback(
    (event: React.MouseEvent, href: string) => {
      if (!isDirty()) return;
      event.preventDefault();
      void confirmLeave().then((ok) => ok && navigate(href));
    },
    [isDirty, confirmLeave, navigate],
  );
}
