import { describe, expect, it } from 'vitest';
import forecastJson from '../../public/data/forecast-2026-11-27_29.json';
import metaJson from '../../public/data/meta.json';
import type { DeviationCopy, ForecastFile, Meta } from '../data/types';
import { clockToMinutes } from './clock';
import { deviationFor } from './deviation';

const forecast = forecastJson as ForecastFile;
const meta = metaJson as unknown as Meta;
const sat = forecast.days[1]!;
const copy = meta.realtime.deviation!.copy as DeviationCopy;
const conv = { a: 939.7, b: 0.8853 };
// 15:00 칸의 80% 범위
const i15 = (clockToMinutes('15:00') - clockToMinutes(sat.series.start)) / sat.series.step_min;
const lo = sat.series.lo[i15]!;
const hi = sat.series.hi[i15]!;
const rawFor = (record: number) => conv.a + conv.b * record; // 환산 B가 record가 되는 실시간 값

const base = { day: sat, mode: 'pre' as const, nowMinutes: clockToMinutes('15:07'), conversion: conv, copy };

describe('실시간 어긋남 안내', () => {
  it('A·B 둘 다 범위 아래면 below, 공연 전 문구와 15:00 칸 기준 설명', () => {
    const d = deviationFor({ ...base, value: lo - 300, raw: rawFor(lo - 200) });
    expect(d?.kind).toBe('below');
    expect(d?.text).toBe(copy.below_pre);
    expect(d?.detail).toContain('(15:00 기준)');
    expect(d?.detail).toContain(`예보 범위 ${lo.toLocaleString('ko-KR')}~${hi.toLocaleString('ko-KR')}대`);
    expect(d?.fixed).toBe(copy.fixed);
  });
  it('둘 다 위면 above, 퇴장 중에는 퇴장 문구', () => {
    expect(deviationFor({ ...base, value: hi + 100, raw: rawFor(hi + 100) })?.text).toBe(copy.above_pre);
    expect(deviationFor({ ...base, mode: 'exit', value: hi + 100, raw: rawFor(hi + 100) })?.text).toBe(copy.above_exit);
    expect(deviationFor({ ...base, mode: 'exit', value: lo - 100, raw: rawFor(lo - 100) })?.text).toBe(copy.below_exit);
  });
  it('하나만 벗어나거나 둘 다 범위 안이면 안내하지 않아요', () => {
    expect(deviationFor({ ...base, value: lo - 300, raw: rawFor(lo + 10) })).toBeNull();
    expect(deviationFor({ ...base, value: lo + 10, raw: rawFor(lo + 10) })).toBeNull();
  });
  it('환산 B를 낼 수 없으면(raw·직선식 없음) 안내하지 않아요', () => {
    expect(deviationFor({ ...base, value: lo - 300, raw: null })).toBeNull();
    expect(deviationFor({ ...base, value: lo - 300, raw: rawFor(lo - 300), conversion: null })).toBeNull();
  });
  it('시계열 밖 시각(05:00 = 다음 날 05:00)은 안내하지 않아요', () => {
    expect(deviationFor({ ...base, nowMinutes: clockToMinutes('05:00'), value: 0, raw: 0 })).toBeNull();
  });
});
