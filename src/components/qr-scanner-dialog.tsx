'use client';

import { useEffect, useId } from 'react';
import { AppDialog } from '@/components/app-dialog';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { useQrCamera } from '@/hooks/use-qr-camera';
import { t } from '@/messages';

/**
 * Camera QR scanning in a dialog (phones and tablets). Calls onDetected once with the raw text;
 * the caller decides what it means.
 */
export function QrScannerDialog({
  open,
  onClose,
  onDetected,
}: {
  open: boolean;
  onClose: () => void;
  onDetected: (text: string) => void;
}) {
  return (
    <AppDialog
      open={open}
      onClose={onClose}
      title={t('qrScanner.title')}
      description={t('qrScanner.instruction')}
      className="sm:max-w-md"
      footer={
        <Button variant="outline" onClick={onClose}>
          {t('qrScanner.close')}
        </Button>
      }
    >
      {/* Mounted only while open, so the camera is released as soon as the dialog closes. */}
      {open ? <CameraView onDetected={onDetected} /> : null}
    </AppDialog>
  );
}

function CameraView({ onDetected }: { onDetected: (text: string) => void }) {
  const elementId = `qr-camera-${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const { start, scanning, error } = useQrCamera(elementId, onDetected);

  useEffect(() => {
    void start();
  }, [start]);

  return (
    <div className="flex flex-col gap-3">
      <div className="relative aspect-square w-full overflow-hidden rounded-md bg-muted">
        <div id={elementId} className="h-full w-full [&_video]:h-full [&_video]:object-cover" />
        {!scanning && !error ? (
          <p className="absolute inset-0 flex items-center justify-center text-sm text-muted-foreground">
            {t('qrScanner.starting')}
          </p>
        ) : null}
      </div>
      {error ? (
        <Alert variant="destructive" role="alert" className="flex flex-col items-start gap-3">
          <span>{t(`qrScanner.errors.${error}`)}</span>
          <Button size="sm" variant="outline" onClick={() => void start()}>
            {t('qrScanner.retry')}
          </Button>
        </Alert>
      ) : null}
    </div>
  );
}
