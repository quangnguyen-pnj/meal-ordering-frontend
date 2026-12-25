import { useEffect, useRef, useState } from 'react';

const ACTIVITY_EVENTS = ['pointerdown', 'keydown', 'wheel', 'touchstart'] as const;

/**
 * CR 2026-12-25: counts the time since the last touch, click, key or wheel on the page. Within the
 * last `warnMs` it returns the whole seconds left, so the screen can warn; at `idleMs` it calls
 * `onExpire` once. Any activity starts the count again and calls `onActivity`.
 *
 * Uses the monotonic `performance.now()`, never the wall clock.
 */
export function useIdleTimer({
  idleMs,
  warnMs,
  onExpire,
  onActivity,
  enabled = true,
}: {
  idleMs: number;
  warnMs: number;
  onExpire: () => void;
  onActivity?: () => void;
  enabled?: boolean;
}): { secondsLeft: number | null } {
  const [secondsLeft, setSecondsLeft] = useState<number | null>(null);
  const callbacks = useRef({ onExpire, onActivity });
  useEffect(() => {
    callbacks.current = { onExpire, onActivity };
  }, [onExpire, onActivity]);

  useEffect(() => {
    if (!enabled) {
      setSecondsLeft(null);
      return undefined;
    }
    let last = performance.now();
    let expired = false;

    const onEvent = () => {
      if (expired) return;
      last = performance.now();
      setSecondsLeft(null);
      callbacks.current.onActivity?.();
    };
    for (const name of ACTIVITY_EVENTS) {
      window.addEventListener(name, onEvent, { capture: true, passive: true });
    }

    const tick = setInterval(() => {
      if (expired) return;
      const left = idleMs - (performance.now() - last);
      if (left <= 0) {
        expired = true;
        setSecondsLeft(null);
        callbacks.current.onExpire();
      } else if (left <= warnMs) {
        setSecondsLeft(Math.ceil(left / 1000));
      }
    }, 250);

    return () => {
      clearInterval(tick);
      for (const name of ACTIVITY_EVENTS) {
        window.removeEventListener(name, onEvent, { capture: true });
      }
    };
  }, [enabled, idleMs, warnMs]);

  return { secondsLeft };
}
