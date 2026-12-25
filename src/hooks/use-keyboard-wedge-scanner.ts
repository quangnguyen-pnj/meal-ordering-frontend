import { useEffect, useRef } from 'react';
import { isLoginQrText } from '@/lib/login-qr';

/** A USB scanner types a character every few ms; people need far longer between keys. */
const MAX_KEY_GAP_MS = 60;

/**
 * Listens for a USB QR scanner in keyboard ("wedge") mode anywhere on the page: a fast burst of
 * keys that forms a login QR, ended by Enter or Tab. Works without focusing any field. The burst's
 * Enter is swallowed so it does not also submit a focused form or press a focused button. From the
 * eighth fast digit on, the keys are swallowed too (no person types eight digits that fast, and a
 * PIN has six), so at most seven digits reach a focused field; the caller clears those.
 *
 * Timing uses the events' own timestamps, never the wall clock.
 */
export function useKeyboardWedgeScanner(onScan: (text: string) => void, enabled = true) {
  const onScanRef = useRef(onScan);
  useEffect(() => {
    onScanRef.current = onScan;
  }, [onScan]);

  useEffect(() => {
    if (!enabled) return undefined;
    let buffer = '';
    let last = -Infinity;

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.altKey || event.metaKey) {
        buffer = '';
        return;
      }
      const fast = event.timeStamp - last <= MAX_KEY_GAP_MS;
      last = event.timeStamp;

      if (event.key === 'Enter' || event.key === 'Tab') {
        const text = buffer;
        buffer = '';
        if (fast && isLoginQrText(text)) {
          event.preventDefault();
          event.stopPropagation();
          onScanRef.current(text);
        }
        return;
      }
      if (event.key.length !== 1) return; // Shift and other non-printing keys
      buffer = fast ? buffer + event.key : event.key;
      if (buffer.length > 64) buffer = buffer.slice(-64);
      if (fast && buffer.length >= 8 && /^\d+$/.test(buffer)) event.preventDefault();
    };

    // Capture phase: seen before a focused form handles the Enter.
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [enabled]);
}
