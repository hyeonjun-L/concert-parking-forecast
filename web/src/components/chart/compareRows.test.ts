import { describe, expect, it } from 'vitest';
import actualJson from '../../../public/data/actual-2026-11-27_29.json';
import forecastJson from '../../../public/data/forecast-2026-11-27_29.json';
import type { ActualFile, ForecastFile } from '../../data/types';
import { finishedActualDay } from '../../lib/actual';
import { compareRows } from './compareRows';

const forecast = forecastJson as ForecastFile;
const actual = actualJson as ActualFile;
const dayOf = (date: string) => forecast.days.find((d) => d.date === date)!;
const actualOf = (date: string) => finishedActualDay(actual, date)!;

describe('끝난 공연 비교표: 실제 칸에 환산 A·B를 함께', () => {
  it('일(11/29): 최대·붐비는 시간은 A·B 두 줄, 퇴장 시작은 한 줄(환산과 상관없음)', () => {
    const a = actualOf('2026-11-29');
    const rows = compareRows(dayOf('2026-11-29'), a.summary, a.summary_b ?? null, '19:30');
    expect(rows.map((r) => r.actual)).toEqual([
      ['A 2,280대 · 16:50', 'B 2,564대 · 16:50'],
      ['A 16:10~18:00', 'B 15:50~19:30'],
      ['19:30'],
    ]);
    expect(rows.map((r) => r.forecast)).toEqual(['2,615대 · 16:30', '15:00~19:30', '19:20']);
  });
  it('토(11/28): A로는 2,000대를 넘지 않아 붐비는 시간이 —, B로는 17:20~20:20', () => {
    const a = actualOf('2026-11-28');
    const rows = compareRows(dayOf('2026-11-28'), a.summary, a.summary_b ?? null, '20:40');
    expect(rows[0]!.actual).toEqual(['A 1,926대 · 17:40', 'B 2,158대 · 17:40']);
    expect(rows[1]!.actual).toEqual(['A —', 'B 17:20~20:20']);
  });
  it('환산 B 요약이 없으면(예전 파일) 지금처럼 한 줄', () => {
    const a = actualOf('2026-11-27');
    const rows = compareRows(dayOf('2026-11-27'), a.summary, null, '21:30');
    expect(rows.map((r) => r.actual)).toEqual([['2,133대 · 20:00'], ['18:40~21:20'], ['21:30']]);
  });
});

describe('화면용 실제 값 파일의 환산 B', () => {
  it('채점을 마친 날마다 B 10분 값과 요약이 있고, B 최대는 공식 직선식으로 계산한 값', () => {
    const peaks = ['2026-11-27', '2026-11-28', '2026-11-29'].map((d) => actualOf(d).summary_b?.peak?.value);
    expect(peaks).toEqual([2362, 2158, 2564]);
    for (const d of actual.days) expect(d.series_b?.value).toHaveLength(d.series.value.length);
  });
});
