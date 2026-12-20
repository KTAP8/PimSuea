/**
 * Thai phone numbers only. Mirrored in pimsuea-frontend/src/lib/thaiPhone.ts — keep in sync.
 * Returns the 0-prefixed form (mobile 10 digits, landline 9 digits) or null.
 */
function normalizeThaiPhone(raw) {
  const compact = String(raw ?? '').trim().replace(/[\s\-.()]/g, '');
  const local = compact.replace(/^\+?660?/, '0').replace(/^(?=[2-9])/, '0'); // "+66" label: leading 0 is optional
  return /^(0[689]\d{8}|0[2-57]\d{7})$/.test(local) ? local : null;
}

const INVALID_PHONE_MESSAGE =
  'กรุณากรอกเบอร์โทรศัพท์ไทยที่ถูกต้อง / Please use a Thai phone number, e.g. 081 234 5678';

module.exports = { normalizeThaiPhone, INVALID_PHONE_MESSAGE };
