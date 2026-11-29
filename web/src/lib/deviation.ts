// 실시간 어긋남 안내(HANDOFF '실시간 어긋남 안내', meta.realtime.deviation.rule):
// 지금 시각을 10분 단위로 내린 칸의 예보 80% 범위와 견줘, 환산 A와 환산 B가 둘 다 범위 아래면 below, 둘 다 위면 above.
// 하나만 벗어나거나 B를 낼 수 없으면 안내하지 않아요(채점의 '환산에 따라 다름'과 같은 생각). 예보는 바꾸지 않아요.
import type { ConversionB, DeviationCopy, ForecastDay } from '../data/types';
import { floorTo, formatClock, seriesIndex } from './clock';
import { formatCount } from './format';

export type DeviationKind = 'below' | 'above';

export interface Deviation {
  kind: DeviationKind;
  /** 본문 한 줄(공연 전·퇴장 중에 따라 다름) */
  text: string;
  /** '실제 1,155대 · 예보 범위 1,462~2,147대 (15:00 기준)' */
  detail: string;
  /** '예보는 공연 전에 고정해서 바꾸지 않아요.' */
  fixed: string;
}

export interface DeviationInput {
  day: ForecastDay;
  mode: 'pre' | 'exit';
  nowMinutes: number;
  /** 환산 A(/api/now value) */
  value: number;
  /** 기관 실시간 값(/api/now raw) */
  raw: number | null;
  conversion: ConversionB | null | undefined;
  copy: DeviationCopy;
}

const fill = (template: string, values: Record<string, string>) =>
  template.replace(/\{(\w+)\}/g, (all, key: string) => values[key] ?? all);

export function deviationFor({ day, mode, nowMinutes, value, raw, conversion, copy }: DeviationInput): Deviation | null {
  const slot = floorTo(nowMinutes, day.series.step_min);
  const i = seriesIndex(day.series, slot);
  if (i === null) return null;
  const lo = day.series.lo[i];
  const hi = day.series.hi[i];
  if (lo === undefined || hi === undefined || raw === null || !conversion || conversion.b <= 0) return null;
  const b = (raw - conversion.a) / conversion.b;
  const side = (v: number) => (v < lo ? -1 : v > hi ? 1 : 0);
  const sa = side(value);
  if (sa === 0 || sa !== side(b)) return null;
  const kind: DeviationKind = sa < 0 ? 'below' : 'above';
  const key = mode === 'pre' ? (kind === 'below' ? 'below_pre' : 'above_pre') : kind === 'above' ? 'above_exit' : 'below_exit';
  return {
    kind,
    text: copy[key],
    detail: fill(copy.detail, {
      value: formatCount(Math.round(value)),
      lo: formatCount(lo),
      hi: formatCount(hi),
      time: formatClock(slot),
    }),
    fixed: copy.fixed,
  };
}
