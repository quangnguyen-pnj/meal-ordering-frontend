import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { isLoginQrText } from '@/lib/login-qr';
import { LoginForm } from './login-form';
import { LoginQrDialog } from './login-qr-dialog';

// Change request 2026-12-15: sign-in with a login QR issued by the app.

const replace = vi.fn();
vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace, refresh: vi.fn(), back: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock('qrcode', () => ({
  default: { toDataURL: vi.fn(async () => 'data:image/png;base64,QR') },
}));

const QR = '123456789012' + '0'.repeat(30);

afterEach(() => {
  vi.unstubAllGlobals();
  replace.mockClear();
});

const wrap = (ui: React.ReactElement) =>
  render(<QueryClientProvider client={new QueryClient()}>{ui}</QueryClientProvider>);

const reply = (status: number, body?: unknown) =>
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => new Response(body === undefined ? null : JSON.stringify(body), { status })),
  );

/** What a USB scanner in keyboard mode sends: one key every `gapMs`, then Enter. */
function scan(text: string, gapMs = 5) {
  // Later than any real event's timeStamp (jsdom stamps them with epoch milliseconds).
  let at = 1e13;
  for (const key of [...text.split(''), 'Enter']) {
    const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
    Object.defineProperty(event, 'timeStamp', { value: at });
    at += gapMs;
    (document.activeElement ?? document.body).dispatchEvent(event);
  }
}

/** The media queries a device answers: a phone or tablet, or a laptop (fine pointer, >= 1024 px). */
const device = (kind: 'phone' | 'laptop') =>
  vi.stubGlobal(
    'matchMedia',
    vi.fn((query: string) => ({
      matches:
        kind === 'phone'
          ? query === '(pointer: coarse)'
          : query === '(pointer: fine) and (min-width: 1024px)',
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })),
  );

describe('login QR text', () => {
  it('is 42 digits, so an employee code or a product barcode is never taken for one', () => {
    expect(isLoginQrText(QR)).toBe(true);
    expect(isLoginQrText(` ${QR}\n`)).toBe(true);
    expect(isLoginQrText('PNJP000001')).toBe(false);
    expect(isLoginQrText('8935049501503')).toBe(false);
    expect(isLoginQrText(`${QR}1`)).toBe(false);
  });
});

describe('LoginForm with a USB scanner', () => {
  it('signs in from a scan anywhere on the page and lands on /today', async () => {
    reply(200, { user: { pinMustChange: false } });
    wrap(<LoginForm />);
    scan(QR);
    await waitFor(() => expect(replace).toHaveBeenCalledWith('/today'));
    expect(fetch).toHaveBeenCalledWith(
      '/api/auth/qr/login',
      expect.objectContaining({ method: 'POST', body: JSON.stringify({ qrText: QR }) }),
    );
  });

  it('clears what the scanner typed into a focused field', async () => {
    reply(200, { user: { pinMustChange: false } });
    wrap(<LoginForm />);
    const code = screen.getByLabelText('Mã nhân viên');
    await userEvent.type(code, 'PNJ');
    scan(QR);
    await waitFor(() => expect(code).toHaveValue(''));
  });

  it('ignores the same digits typed by a person, and other fast bursts', async () => {
    reply(200, {});
    wrap(<LoginForm />);
    scan(QR, 150);
    scan('8935049501503');
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(fetch).not.toHaveBeenCalled();
  });

  it('explains a revoked or unknown QR', async () => {
    reply(401, { statusCode: 401, code: 'QR_INVALID', message: 'Invalid login QR' });
    wrap(<LoginForm />);
    scan(QR);
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Mã QR không hợp lệ hoặc đã được cấp lại',
    );
    expect(replace).not.toHaveBeenCalled();
  });

  it('shows the scanner option on a laptop, without a camera button', () => {
    device('laptop');
    wrap(<LoginForm />);
    expect(
      screen.getByRole('button', { name: 'Đăng nhập với mã QR (dùng máy quét)' }),
    ).toBeEnabled();
    expect(screen.queryByRole('button', { name: 'Quét mã QR' })).not.toBeInTheDocument();
  });

  it('shows the scan being signed in on the scanner option', async () => {
    device('laptop');
    vi.stubGlobal(
      'fetch',
      vi.fn(() => new Promise<Response>(() => undefined)),
    );
    wrap(<LoginForm />);
    scan(QR);
    expect(
      await screen.findByRole('button', { name: 'Đang đăng nhập bằng mã QR…' }),
    ).toBeDisabled();
    expect(
      screen.queryByRole('button', { name: 'Đăng nhập với mã QR (dùng máy quét)' }),
    ).not.toBeInTheDocument();
  });

  it('offers the camera on phones and tablets, without the scanner option', () => {
    device('phone');
    wrap(<LoginForm />);
    expect(screen.getByRole('button', { name: 'Quét mã QR' })).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Đăng nhập với mã QR (dùng máy quét)' }),
    ).not.toBeInTheDocument();
  });
});

describe('LoginQrDialog', () => {
  const subject = { name: 'Nguyễn Văn A', employeeCode: 'PNJP000001' };

  it('lets an employee without a QR create one, then shows it with a download', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ qrText: null, issuedAt: null })))
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ qrText: QR, issuedAt: '2026-12-15T02:00:00.000Z' })),
      );
    vi.stubGlobal('fetch', fetchMock);
    wrap(<LoginQrDialog open onClose={vi.fn()} subject={subject} mode="own" />);
    await userEvent.click(await screen.findByRole('button', { name: 'Tạo mã QR' }));
    expect(fetchMock).toHaveBeenLastCalledWith(
      '/api/auth/qr',
      expect.objectContaining({ method: 'POST' }),
    );
    expect(await screen.findByAltText('Mã QR đăng nhập của Nguyễn Văn A')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Tải ảnh' })).toHaveAttribute(
      'download',
      'ma-qr-dang-nhap-PNJP000001.png',
    );
    expect(screen.getByText(/Cấp lúc 15\/12\/2026 09:00/)).toBeInTheDocument();
  });

  it('asks before reissuing, since the printed badge stops working', async () => {
    const fetchMock = vi.fn(
      async () =>
        new Response(JSON.stringify({ qrText: QR, issuedAt: '2026-12-15T02:00:00.000Z' })),
    );
    vi.stubGlobal('fetch', fetchMock);
    wrap(<LoginQrDialog open onClose={vi.fn()} subject={subject} mode="admin" />);
    await screen.findByAltText('Mã QR đăng nhập của Nguyễn Văn A');
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/employees/PNJP000001/qr',
      expect.objectContaining({ method: 'GET' }),
    );
    expect(screen.getByRole('button', { name: 'In thẻ' })).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Cấp mã mới' }));
    expect(await screen.findByText(/Mã QR cũ của Nguyễn Văn A/)).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await userEvent.click(screen.getByRole('button', { name: 'Cấp mã mới' }));
    await waitFor(() =>
      expect(fetchMock).toHaveBeenLastCalledWith(
        '/api/employees/PNJP000001/qr',
        expect.objectContaining({ method: 'POST' }),
      ),
    );
  });
});
