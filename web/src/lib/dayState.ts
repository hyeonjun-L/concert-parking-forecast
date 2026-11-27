// 날짜 탭 상태(오늘·예정·끝남), 기본으로 고를 날, 고른 날의 상태(공연 전·퇴장 중·끝난 공연).
// 정한 규칙:
// - 날짜는 02:00에 넘어가요(시계열 끝). 금요일 밤 00:30은 아직 금요일이에요.
// - 퇴장 중은 퇴장 시작부터 그날 exit_window_end(채점의 퇴장 창 끝)까지예요.
// - 기본 선택: 오늘 → 가장 가까운 예정일 → 둘 다 없으면 마지막 날(B안). 날짜가 하나도 없을 때만 고르지 않아요.
import type { ForecastDay, IsoDate } from '../data/types';
import { clockToMinutes, kstDate, minutesInDay } from './clock';

/** 02:00 = series.end('02:00(다음 날)')에서 하루를 뺀 값 */
export const SERVICE_DAY_SHIFT_MIN = 120;

export type DateStatus = 'today' | 'upcoming' | 'past';
export type DayPhase = 'pre' | 'exit' | 'ended';

export function serviceDate(ms: number): IsoDate {
  return kstDate(ms - SERVICE_DAY_SHIFT_MIN * 60_000);
}

export function dateStatus(date: IsoDate, today: IsoDate): DateStatus {
  if (date === today) return 'today';
  return date > today ? 'upcoming' : 'past';
}

export function defaultDate(dates: IsoDate[], today: IsoDate): IsoDate | null {
  const sorted = [...dates].sort();
  if (sorted.includes(today)) return today;
  return sorted.find((d) => d > today) ?? sorted.at(-1) ?? null;
}

export function dayPhase(day: ForecastDay, ms: number): DayPhase {
  const m = minutesInDay(day.date, ms);
  if (m < clockToMinutes(day.summary.exit_start)) return 'pre';
  if (m < clockToMinutes(day.exit_window_end)) return 'exit';
  return 'ended';
}
