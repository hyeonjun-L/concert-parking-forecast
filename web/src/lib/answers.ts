// 답 카드에 들어갈 값을 데이터에서 골라요. 새로 계산하지 않고 정해진 칸을 읽기만 해요.
import type { ForecastDay } from '../data/types';
import { clockToMinutes, floorTo, formatClock, seriesIndex } from './clock';

/** HANDOFF: 퇴장 중 '지금 나가면'은 지금을 10분 단위로 내린 뒤 30·60분 뒤의 series.mid 값을 써요 */
export const LEAVE_AFTER_MIN = [30, 60] as const;

export interface LeaveValue {
  /** 'HH:MM' (10분 칸) */
  time: string;
  /** 실제 지금부터 몇 분 뒤인지(라벨용) */
  after: number;
  cars: number;
}

export function leaveNowValues(day: ForecastDay, nowMinutes: number): LeaveValue[] | null {
  const base = floorTo(nowMinutes, day.series.step_min);
  const values: LeaveValue[] = [];
  for (const offset of LEAVE_AFTER_MIN) {
    const m = base + offset;
    const index = seriesIndex(day.series, m);
    const cars = index === null ? undefined : day.series.mid[index];
    if (cars === undefined) return null;
    values.push({ time: formatClock(m), after: m - nowMinutes, cars });
  }
  return values;
}

/** 퇴장 뒤 남는 차 막대: 높이 = 값 ÷ 첫 값 × 30px (메모 3절 DrainBars) */
export const DRAIN_BAR_MAX_PX = 30;

export function drainBars(day: ForecastDay): { after: number; cars: number; height: number }[] {
  const first = day.summary.drain[0]?.cars ?? 0;
  return day.summary.drain.map((d) => ({
    after: d.after_min,
    cars: d.cars,
    height: first > 0 ? Math.round((d.cars / first) * DRAIN_BAR_MAX_PX) : 0,
  }));
}

/** 붐비는 시간(끝 시각 포함)이 지났는지. 지나기 전에는 '지났어요' 줄을 빼요(사용자 결정). */
export function busyIsOver(day: ForecastDay, nowMinutes: number): boolean {
  const busy = day.summary.busy;
  return busy === null || nowMinutes > clockToMinutes(busy.to);
}
