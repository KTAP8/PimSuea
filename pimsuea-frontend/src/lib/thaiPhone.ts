/**
 * Thai phone numbers only. Mirrors backend/src/utils/phone.js — keep in sync.
 * Returns the 0-prefixed form (mobile 10 digits, landline 9 digits) or null.
 */
export function normalizeThaiPhone(raw: string | null | undefined): string | null {
  const compact = (raw ?? '').trim().replace(/[\s\-.()]/g, '');
  const local = compact.replace(/^\+?660?/, '0');
  return /^(0[689]\d{8}|0[2-57]\d{7})$/.test(local) ? local : null;
}
