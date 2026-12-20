import { useEffect, useState } from 'react';

/**
 * Year-end production closure — Bangkok calendar dates.
 * Keep in sync with backend/src/lib/productionPause.js
 */
export const PRODUCTION_PAUSE = {
  timeZone: 'Asia/Bangkok',
  /** First day the site banner is shown. */
  announceFrom: '2026-12-20',
  /** Inclusive first day of workshop closure. */
  pauseStart: '2026-12-27',
  /** Inclusive last day of workshop closure. */
  pauseEnd: '2027-01-03',
  /** First production day after the pause. */
  resume: '2027-01-04',
} as const;

export type ProductionPauseLang = 'en' | 'th';

export const PRODUCTION_PAUSE_COPY: Record<
  ProductionPauseLang,
  { banner: string; checkoutNote: string; emailNote: string; line: string }
> = {
  en: {
    banner:
      'Workshop closed 27 Dec 2026 – 3 Jan 2027. You can still order — production resumes 4 Jan, then our usual 5–14 day timeline.',
    checkoutNote:
      'Includes year-end closure. Production resumes 4 Jan, then 5–14 days nationwide.',
    emailNote:
      'Our print workshop is closed 27 Dec 2026 – 3 Jan 2027. Production for this order starts from 4 January, then ships on our usual 5–14 day timeline.',
    line:
      'Heads up: our print workshop will be closed from 27 December 2026 through 3 January 2027 (Bangkok time). You can still design and checkout as usual — thank you! Orders paid during the closure (or placed just before it) will start production from 4 January, then ship on our usual 5–14 business day timeline nationwide. If you need shirts before the holidays, please order by 25–26 December.',
  },
  th: {
    banner:
      'หยุดผลิต 27 ธ.ค. 2569 – 3 ม.ค. 2570 สั่งซื้อได้ตามปกติ — เริ่มผลิตอีกครั้ง 4 ม.ค. แล้วจัดส่งตามระยะ 5–14 วัน',
    checkoutNote:
      'รวมช่วงหยุดปีใหม่ เริ่มผลิตอีกครั้ง 4 ม.ค. จากนั้น 5–14 วันทั่วประเทศ',
    emailNote:
      'โรงพิมพ์หยุดผลิต 27 ธ.ค. 2569 – 3 ม.ค. 2570 คำสั่งซื้อนี้จะเริ่มผลิตตั้งแต่วันที่ 4 มกราคม จากนั้นจัดส่งตามระยะ 5–14 วันตามปกติ',
    line:
      'แจ้งล่วงหน้า: โรงพิมพ์หยุดผลิตตั้งแต่วันที่ 27 ธันวาคม 2569 ถึง 3 มกราคม 2570 (เวลาไทย) ยังออกแบบและชำระเงินได้ตามปกติ ขอบคุณค่ะ! คำสั่งซื้อที่ชำระในช่วงหยุด (หรือก่อนหน้านั้นไม่นาน) จะเริ่มผลิตตั้งแต่วันที่ 4 มกราคม จากนั้นจัดส่งตามระยะ 5–14 วันทั่วประเทศ หากต้องการรับเสื้อก่อนวันหยุด แนะนำสั่งภายใน 25–26 ธันวาคม',
  },
};

export function bangkokYmd(date: Date = new Date()): string {
  return date.toLocaleDateString('en-CA', { timeZone: PRODUCTION_PAUSE.timeZone });
}

function ymdToDate(ymd: string): Date {
  return new Date(`${ymd}T12:00:00+07:00`);
}

export function isAnnouncementPeriod(now: Date = new Date()): boolean {
  const ymd = bangkokYmd(now);
  return ymd >= PRODUCTION_PAUSE.announceFrom && ymd <= PRODUCTION_PAUSE.pauseEnd;
}

export function isProductionPaused(now: Date = new Date()): boolean {
  const ymd = bangkokYmd(now);
  return ymd >= PRODUCTION_PAUSE.pauseStart && ymd <= PRODUCTION_PAUSE.pauseEnd;
}

/** Start of the 5–14 day clock: resume date for orders paid during the closure. */
export function fulfillmentStartDate(paidAt: Date = new Date()): Date {
  if (isProductionPaused(paidAt)) return ymdToDate(PRODUCTION_PAUSE.resume);
  return paidAt;
}

/** False until mount so prerendered marketing HTML does not bake in today's date. */
export function useAnnouncementPeriod(): boolean {
  const [on, setOn] = useState(false);
  useEffect(() => {
    setOn(isAnnouncementPeriod());
  }, []);
  return on;
}
