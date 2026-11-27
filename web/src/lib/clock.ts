// 예보 날짜 안의 시각을 '그날 00:00부터 몇 분'으로 다뤄요.
// 시계열이 06:00~다음 날 02:00이라 06:00보다 이른 시각은 다음 날이에요(예: '00:30' → 24:30).
// '01:00(다음 날)', '다음 날 00:10'처럼 다음 날 표시가 붙은 값도 읽어요.
import type { IsoDate } from '../data/types';

const KST_OFFSET_MS = 9 * 3_600_000;
export const DAY_MIN = 24 * 60;
/** 이 시(hour)보다 이르면 다음 날로 봐요 = 시계열 시작(series.start '06:00') */
export const NEXT_DAY_BEFORE_HOUR = 6;

export function clockToMinutes(text: string): number {
  const m = /(\d{1,2}):(\d{2})/.exec(text);
  if (!m) throw new Error(`시각 형식이 아니에요: "${text}"`);
  const hour = Number(m[1]);
  const minute = Number(m[2]);
  const nextDay = text.includes('다음 날') || hour < NEXT_DAY_BEFORE_HOUR;
  return hour * 60 + minute + (nextDay ? DAY_MIN : 0);
}

/** 1470 → '00:30' */
export function formatClock(minutes: number): string {
  const m = ((Math.floor(minutes) % DAY_MIN) + DAY_MIN) % DAY_MIN;
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
}

/** 한국 날짜 00:00의 epoch ms */
export function dayStartMs(date: IsoDate): number {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  return Date.UTC(y, m - 1, d) - KST_OFFSET_MS;
}

/** 그 날짜 00:00(한국)부터 지난 분. 다음 날 새벽이면 1440을 넘어요 */
export function minutesInDay(date: IsoDate, ms: number): number {
  return Math.floor((ms - dayStartMs(date)) / 60_000);
}

/** 한국 날짜 'YYYY-MM-DD' */
export function kstDate(ms: number): IsoDate {
  return new Date(ms + KST_OFFSET_MS).toISOString().slice(0, 10);
}

export function floorTo(minutes: number, step: number): number {
  return Math.floor(minutes / step) * step;
}

/** 시계열에서 그 시각(분)의 칸 번호. 칸에 딱 맞지 않거나 범위 밖이면 null */
export function seriesIndex(series: { start: string; step_min: number; mid: number[] }, minutes: number): number | null {
  const offset = minutes - clockToMinutes(series.start);
  if (offset < 0 || offset % series.step_min !== 0) return null;
  const index = offset / series.step_min;
  return index < series.mid.length ? index : null;
}
