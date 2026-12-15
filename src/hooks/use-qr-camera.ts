import type { Html5Qrcode } from 'html5-qrcode';
import { useCallback, useEffect, useRef, useState } from 'react';

export type QrCameraError = 'camera-denied' | 'camera-unavailable' | 'no-camera' | 'unknown';

/**
 * Camera QR scanning with html5-qrcode (the library plc-frontend uses), loaded on demand so the
 * login page does not ship it to laptops. Prefers the rear camera. Stops after the first QR found
 * and releases the camera on unmount.
 */
export function useQrCamera(elementId: string, onDetected: (text: string) => void) {
  const scannerRef = useRef<Html5Qrcode | null>(null);
  const onDetectedRef = useRef(onDetected);
  // Bumped on each start and on unmount, so a superseded start (Strict Mode) gives up.
  const epochRef = useRef(0);
  const [scanning, setScanning] = useState(false);
  const [error, setError] = useState<QrCameraError | null>(null);

  useEffect(() => {
    onDetectedRef.current = onDetected;
  }, [onDetected]);

  const release = useCallback(async () => {
    const scanner = scannerRef.current;
    scannerRef.current = null;
    if (scanner?.isScanning) {
      await scanner.stop().catch(() => undefined);
    }
    setScanning(false);
  }, []);

  const start = useCallback(async () => {
    const epoch = ++epochRef.current;
    setError(null);
    await release();
    const { Html5Qrcode, Html5QrcodeSupportedFormats } = await import('html5-qrcode');
    if (epoch !== epochRef.current || !document.getElementById(elementId)) return;

    const scanner = new Html5Qrcode(elementId, {
      formatsToSupport: [Html5QrcodeSupportedFormats.QR_CODE],
      verbose: false,
    });
    scannerRef.current = scanner;
    try {
      await scanner.start(
        { facingMode: 'environment' },
        {
          fps: 15,
          qrbox: (width: number, height: number) => {
            const side = Math.floor(Math.min(width, height, 320) * 0.8);
            return { width: side, height: side };
          },
        },
        (text) => {
          if (epoch !== epochRef.current) return;
          epochRef.current += 1; // one detection only
          void release();
          onDetectedRef.current(text);
        },
        () => undefined, // "no QR in this frame"
      );
      if (epoch !== epochRef.current) {
        await release();
        return;
      }
      setScanning(true);
    } catch (e) {
      scannerRef.current = null;
      if (epoch === epochRef.current) setError(classify(e));
    }
  }, [elementId, release]);

  useEffect(
    () => () => {
      epochRef.current += 1;
      void release();
    },
    [release],
  );

  return { start, scanning, error };
}

function classify(e: unknown): QrCameraError {
  const text = `${e instanceof Error ? `${e.name} ${e.message}` : String(e)}`.toLowerCase();
  if (text.includes('notallowed') || text.includes('permission')) return 'camera-denied';
  if (text.includes('notreadable') || text.includes('in use')) return 'camera-unavailable';
  if (text.includes('notfound') || text.includes('no camera') || text.includes('overconstrained')) {
    return 'no-camera';
  }
  return 'unknown';
}
