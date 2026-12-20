/**
 * Year-end production closure — Bangkok calendar dates.
 * Keep in sync with pimsuea-frontend/src/content/productionPause.ts
 */
const PRODUCTION_PAUSE = {
  timeZone: 'Asia/Bangkok',
  announceFrom: '2026-12-20',
  pauseStart: '2026-12-27',
  pauseEnd: '2027-01-03',
  resume: '2027-01-04',
};

const COPY = {
  en: 'Our print workshop is closed 27 Dec 2026 – 3 Jan 2027. Production for this order starts from 4 January, then ships on our usual 5–14 day timeline.',
  th: 'โรงพิมพ์หยุดผลิต 27 ธ.ค. 2569 – 3 ม.ค. 2570 คำสั่งซื้อนี้จะเริ่มผลิตตั้งแต่วันที่ 4 มกราคม จากนั้นจัดส่งตามระยะ 5–14 วันตามปกติ',
};

function bangkokYmd(date = new Date()) {
  return date.toLocaleDateString('en-CA', { timeZone: PRODUCTION_PAUSE.timeZone });
}

function ymdToDate(ymd) {
  return new Date(`${ymd}T12:00:00+07:00`);
}

function isAnnouncementPeriod(now = new Date()) {
  const ymd = bangkokYmd(now);
  return ymd >= PRODUCTION_PAUSE.announceFrom && ymd <= PRODUCTION_PAUSE.pauseEnd;
}

function isProductionPaused(now = new Date()) {
  const ymd = bangkokYmd(now);
  return ymd >= PRODUCTION_PAUSE.pauseStart && ymd <= PRODUCTION_PAUSE.pauseEnd;
}

function fulfillmentStartDate(paidAt = new Date()) {
  if (isProductionPaused(paidAt)) return ymdToDate(PRODUCTION_PAUSE.resume);
  return paidAt;
}

function pauseNote(locale) {
  return COPY[locale === 'th' ? 'th' : 'en'];
}

module.exports = {
  PRODUCTION_PAUSE,
  bangkokYmd,
  isAnnouncementPeriod,
  isProductionPaused,
  fulfillmentStartDate,
  pauseNote,
};
