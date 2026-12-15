'use client';

import { Download, Printer, QrCode, RefreshCw } from 'lucide-react';
import QRCode from 'qrcode';
import { Fragment, useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { AppDialog } from '@/components/app-dialog';
import { useConfirm } from '@/components/confirm-dialog';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { ApiError, api } from '@/lib/api';
import type { LoginQrView } from '@/lib/api-types';
import { formatVnDateTime } from '@/lib/utils';
import { errorMessage, t } from '@/messages';

export interface LoginQrSubject {
  name: string;
  employeeCode: string;
}

/**
 * A login QR (change request 2026-12-15): the signed-in employee's own (`mode="own"`, from the
 * account menu) or an employee's, for an admin to print (`mode="admin"`, from /admin/employees).
 * The QR is a credential, so it is never cached after the dialog closes.
 */
export function LoginQrDialog({
  open,
  onClose,
  subject,
  mode,
  returnFocusTo,
}: {
  open: boolean;
  onClose: () => void;
  subject: LoginQrSubject;
  mode: 'own' | 'admin';
  returnFocusTo?: HTMLElement | null;
}) {
  const qc = useQueryClient();
  const [confirm, confirmDialog] = useConfirm();
  const path =
    mode === 'own' ? '/auth/qr' : `/employees/${encodeURIComponent(subject.employeeCode)}/qr`;
  const key = ['loginQr', path];

  const current = useQuery({
    queryKey: key,
    queryFn: () => api.get<LoginQrView>(path),
    enabled: open,
    staleTime: 0,
    gcTime: 0,
  });

  const issue = useMutation({
    mutationFn: (_reissue: boolean) => api.post<LoginQrView>(path),
    onSuccess: (view, reissue) => {
      qc.setQueryData(key, view);
      if (reissue) toast.success(t('loginQr.issued'));
    },
  });

  async function reissue() {
    const ok = await confirm({
      title: t('loginQr.reissueTitle'),
      description:
        mode === 'own'
          ? t('loginQr.reissueConfirm')
          : t('loginQr.reissueConfirmAdmin', { name: subject.name }),
      confirmLabel: t('loginQr.reissue'),
      destructive: true,
    });
    if (ok) issue.mutate(true);
  }

  const view = current.data;
  const image = useQrImage(view?.qrText ?? null);
  const error = current.error ?? issue.error;
  const fileName = `ma-qr-dang-nhap-${subject.employeeCode}.png`;

  const footer = view?.qrText ? (
    <div className="flex flex-col sm:flex-row mt-5 gap-2">
      <Button variant="outline" onClick={() => void reissue()} disabled={issue.isPending}>
        <RefreshCw aria-hidden size={16} />
        {t('loginQr.reissue')}
      </Button>

      {mode === 'admin' ? (
        <Button onClick={() => image && printCard(image, subject)} disabled={!image}>
          <Printer aria-hidden size={16} />
          {t('loginQr.print')}
        </Button>
      ) : (
        <Button asChild>
          <a href={image ?? undefined} download={fileName} aria-disabled={!image}>
            <Download aria-hidden size={16} />
            {t('loginQr.download')}
          </a>
        </Button>
      )}
    </div>
  ) : view ? (
    <Button onClick={() => issue.mutate(false)} disabled={issue.isPending}>
      <QrCode aria-hidden size={16} />
      {t('loginQr.issue')}
    </Button>
  ) : null;

  return (
    <>
      <AppDialog
        open={open}
        onClose={onClose}
        title={t('loginQr.title')}
        description={mode === 'own' ? t('loginQr.ownIntro') : t('loginQr.adminIntro')}
        className="sm:max-w-md"
        returnFocusTo={returnFocusTo}
        footer={footer}
      >
        {error ? (
          <Alert variant="destructive" role="alert">
            {error instanceof ApiError ? errorMessage(error.code) : errorMessage('INTERNAL')}
          </Alert>
        ) : null}

        {current.isPending ? (
          <Skeleton className="mx-auto h-56 w-56" />
        ) : view?.qrText ? (
          <figure className="flex flex-col items-center gap-3">
            <div className="rounded-lg bg-white p-2 shadow-sm ring-1 ring-border">
              {image ? (
                // A data: URL made in the browser: next/image adds nothing here.
                <img
                  src={image}
                  alt={t('loginQr.imageAlt', { name: subject.name })}
                  className="h-56 w-56"
                />
              ) : (
                <Skeleton className="h-56 w-56" />
              )}
            </div>

            <figcaption className="text-center">
              <p className="font-medium">{subject.name}</p>
              <p className="text-sm font-medium text-muted-foreground">
                {subject.employeeCode}
                {view.issuedAt
                  ? ` · ${t('loginQr.issuedAt', { time: formatVnDateTime(view.issuedAt) })}`
                  : ''}
              </p>
            </figcaption>
          </figure>
        ) : view ? (
          <p className="py-6 text-center text-sm text-muted-foreground">
            {mode === 'own' ? t('loginQr.none') : t('loginQr.noneAdmin')}
          </p>
        ) : null}
      </AppDialog>

      {confirmDialog}
    </>
  );
}

/** PNG data URL of the QR, large enough to print sharply. */
function useQrImage(text: string | null): string | null {
  const [image, setImage] = useState<{ text: string; url: string } | null>(null);
  useEffect(() => {
    if (!text) return undefined;
    let live = true;
    QRCode.toDataURL(text, { errorCorrectionLevel: 'M', margin: 2, width: 512 })
      .then((url) => {
        if (live) setImage({ text, url });
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [text]);
  return image && image.text === text ? image.url : null;
}

const escapeHtml = (value: string) =>
  value.replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] ?? c,
  );

/** Prints a badge-sized card through a hidden frame (no pop-up to be blocked). */
function printCard(image: string, subject: LoginQrSubject) {
  const frame = document.createElement('iframe');
  frame.setAttribute('aria-hidden', 'true');
  frame.style.cssText = 'position:fixed;width:0;height:0;border:0;opacity:0';
  document.body.appendChild(frame);
  const doc = frame.contentDocument;
  const win = frame.contentWindow;
  if (!doc || !win) {
    frame.remove();
    return;
  }
  const name = escapeHtml(subject.name);
  const code = escapeHtml(subject.employeeCode);
  doc.open();
  doc.write(`<!doctype html><html lang="vi"><head><meta charset="utf-8">
<title>${escapeHtml(t('loginQr.printTitle', { name: subject.name }))}</title>
<style>
  @page { margin: 12mm; }
  body { font-family: system-ui, sans-serif; margin: 0; }
  .card { width: 54mm; padding: 4mm; border: 0.3mm solid #999; border-radius: 3mm; text-align: center; }
  img { width: 46mm; height: 46mm; }
  .name { font-size: 11pt; font-weight: 600; margin: 2mm 0 0; }
  .code { font-size: 9pt; color: #444; margin: 1mm 0 0; }
</style></head><body><div class="card">
<img src="${image}" alt=""><p class="name">${name}</p><p class="code">${code}</p>
</div></body></html>`);
  doc.close();
  const img = doc.querySelector('img');
  const go = () => {
    win.focus();
    win.print();
    // Removed later: some browsers print asynchronously after print() returns.
    setTimeout(() => frame.remove(), 1000);
  };
  if (img && !img.complete) img.addEventListener('load', go, { once: true });
  else go();
}
