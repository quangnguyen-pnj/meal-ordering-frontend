'use client';

import { LoaderCircle, LogIn, QrCode, ScanQrCode } from 'lucide-react';
import { zodResolver } from '@hookform/resolvers/zod';
import { PinLoginSchema, type PinLoginInput } from '@meal/shared';
import type { SessionUser } from '@/lib/api-types';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { QrScannerDialog } from '@/components/qr-scanner-dialog';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { PinInput } from '@/components/ui/pin-input';
import { Separator } from '@/components/ui/separator';
import { useKeyboardWedgeScanner } from '@/hooks/use-keyboard-wedge-scanner';
import { useIsLaptop, useIsTouch } from '@/hooks/use-media-query';
import { ApiError, api } from '@/lib/api';
import { isLoginQrText } from '@/lib/login-qr';
import { formatVnTime, safeNextPath } from '@/lib/utils';
import { errorMessage, t } from '@/messages';

export function loginErrorText(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 0) return t('network');
    if (error.code === 'PIN_LOCKED' && error.lockedUntil) {
      return t('login.lockedUntil', { time: formatVnTime(error.lockedUntil) });
    }
    return errorMessage(error.code);
  }
  return errorMessage('INTERNAL');
}

export function LoginForm() {
  const router = useRouter();
  const qc = useQueryClient();
  const params = useSearchParams();
  const ssoFailed = params.get('error') === 'sso_failed';

  const form = useForm<PinLoginInput>({
    resolver: zodResolver(PinLoginSchema),
    defaultValues: { employeeCode: '', pin: '' },
  });

  const onSignedIn = ({ user }: { user: SessionUser | null }) => {
    // Someone else may have used this tab before: drop their cached data (security.md).
    qc.removeQueries();
    router.replace(user?.pinMustChange ? '/change-pin' : safeNextPath(params.get('next')));
    router.refresh();
  };

  const login = useMutation({
    mutationFn: (input: PinLoginInput) =>
      api.post<{ user: SessionUser | null }>('/auth/pin/login', input),
    onMutate: () => qrLogin.reset(),
    onSuccess: onSignedIn,
    onError: () => form.resetField('pin'),
  });

  // Login QR (CR 2026-12-15): the scanned text goes to the API as is; a text that cannot be a
  // login QR (another QR, a product barcode) is refused here without a request.
  const qrLogin = useMutation({
    mutationFn: (qrText: string) => {
      if (!isLoginQrText(qrText)) {
        return Promise.reject(new ApiError(401, 'QR_INVALID', 'Not a login QR'));
      }
      return api.post<{ user: SessionUser | null }>('/auth/qr/login', { qrText: qrText.trim() });
    },
    onSuccess: onSignedIn,
  });

  const isTouch = useIsTouch();
  // Laptops show the USB scanner option; a scan works on any device, the option only explains it
  // and shows the sign-in in progress.
  const isLaptop = useIsLaptop();
  const [cameraOpen, setCameraOpen] = useState(false);

  function signInWithQr(text: string) {
    setCameraOpen(false);
    // A USB scanner may have typed into a focused field before its Enter: clear the form.
    form.reset();
    login.reset();
    qrLogin.mutate(text);
  }

  function onCameraScan(text: string) {
    // Feedback on phones; the camera button was tapped, so the browser allows it.
    try {
      navigator.vibrate?.(150);
    } catch {
      // Best effort only.
    }
    signInWithQr(text);
  }

  // Laptops with a USB scanner (keyboard mode): a scan anywhere on the page signs in.
  useKeyboardWedgeScanner(signInWithQr, !qrLogin.isPending && !login.isPending);

  const pinError = form.formState.errors.pin;
  const codeError = form.formState.errors.employeeCode;

  return (
    <div className="flex flex-col gap-5">
      {ssoFailed ? <Alert variant="destructive">{t('login.ssoFailed')}</Alert> : null}

      {/* On a laptop the scanner option shows the sign-in in progress itself. */}
      {qrLogin.isPending && !isLaptop ? (
        <Alert role="status">{t('login.qrSigningIn')}</Alert>
      ) : qrLogin.isError ? (
        <Alert variant="destructive" role="alert">
          {loginErrorText(qrLogin.error)}
        </Alert>
      ) : null}

      <div className="flex flex-col gap-1.5">
        <Button asChild variant="outline" className="w-full">
          {/* Full navigation, not client routing: the API answers with a redirect to Microsoft. */}
          <a href="/api/auth/entra/login">
            <LogIn size={18} strokeWidth={2.25} className="text-primary" aria-hidden />
            {t('login.microsoft')}
          </a>
        </Button>
        {/* <p className="text-center text-xs text-muted-foreground">{t('login.microsoftHint')}</p> */}
      </div>

      <div className="flex flex-row gap-2">
        {isTouch && (
          <Button
            type="button"
            variant="outline"
            className="w-full"
            onClick={() => setCameraOpen(true)}
            disabled={qrLogin.isPending}
          >
            <QrCode size={18} strokeWidth={2.25} className="text-primary" />
            {t('login.scanQr')}
          </Button>
        )}

        {/* // Nothing to start: the page listens for the scanner all the time. A click only says so. */}
        <Button
          type="button"
          variant="outline"
          // Busy, the label is the status: keep it readable rather than faded like a disabled button.
          className="w-full aria-busy:opacity-100"
          onClick={() => toast.info(t('login.scannerReady'))}
          disabled={qrLogin.isPending}
          aria-busy={qrLogin.isPending || undefined}
        >
          {qrLogin.isPending ? (
            <LoaderCircle
              size={18}
              strokeWidth={2.25}
              className="animate-spin text-primary"
              aria-hidden
            />
          ) : (
            <ScanQrCode size={18} strokeWidth={2.25} className="text-primary" aria-hidden />
          )}
          <span role="status">
            {qrLogin.isPending
              ? t('login.qrSigningIn')
              : isTouch
                ? t('login.scannerShort')
                : t('login.scanner')}
          </span>
        </Button>
      </div>

      <div className="flex items-center gap-3 text-xs text-muted-foreground" aria-hidden>
        <Separator className="flex-1" />
        <span className="shrink-0">{t('login.or')}</span>
        <Separator className="flex-1" />
      </div>

      <form
        // POST, never the default GET: a submit before hydration must not put the PIN in the URL.
        method="post"
        noValidate
        onSubmit={form.handleSubmit((values) => login.mutate(values))}
        className="flex flex-col gap-5"
      >
        <div className="flex flex-col gap-2">
          <Label htmlFor="employeeCode">{t('login.employeeCode')}</Label>
          <Input
            id="employeeCode"
            autoComplete="username"
            autoCapitalize="characters"
            placeholder={t('login.employeeCodePlaceholder')}
            aria-invalid={codeError ? true : undefined}
            {...form.register('employeeCode')}
          />
          {codeError ? (
            <p role="alert" className="text-sm text-destructive">
              {t('common.requiredField')}
            </p>
          ) : null}
        </div>

        <div className="flex flex-col gap-2">
          <Label htmlFor="pin">{t('login.pin')}</Label>
          <PinInput
            id="pin"
            autoComplete="current-password"
            aria-invalid={pinError ? true : undefined}
            {...form.register('pin')}
          />
          {pinError ? (
            <p role="alert" className="text-sm text-destructive">
              {t('login.pinFormat')}
            </p>
          ) : null}
        </div>

        {login.isError ? (
          <Alert variant="destructive" role="alert">
            {loginErrorText(login.error)}
          </Alert>
        ) : null}

        <Button type="submit" disabled={login.isPending}>
          <LogIn size={18} strokeWidth={2.25} aria-hidden />
          {login.isPending ? t('login.submitting') : t('login.submit')}
        </Button>
      </form>

      <p className="text-sm text-muted-foreground">{t('login.help')}</p>

      {isTouch ? (
        <QrScannerDialog
          open={cameraOpen}
          onClose={() => setCameraOpen(false)}
          onDetected={onCameraScan}
        />
      ) : null}
    </div>
  );
}
