/**
 * The text inside a login QR (change request 2026-12-15): 42 digits, issued and checked by the API
 * (`LoginQrCodec`). Digits only so a USB scanner "typing" it survives any keyboard layout and
 * Vietnamese input method. The web only uses the shape to tell a scan from typing; the API alone
 * decides whether a QR is valid.
 */
export const LOGIN_QR_LENGTH = 42;

const SHAPE = new RegExp(`^\\d{${LOGIN_QR_LENGTH}}$`);

export function isLoginQrText(text: string): boolean {
  return SHAPE.test(text.trim());
}
