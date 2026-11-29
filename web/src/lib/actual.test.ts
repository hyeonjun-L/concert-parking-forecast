import { describe, expect, it } from 'vitest';
import type { ActualFile } from '../data/types';
import { finishedActualDay } from './actual';

const series = { start: '06:00', step_min: 10, value: [1, 2, null] };
const file: ActualFile = {
  id: 'x',
  method: 'A',
  days: [
    { date: '2026-11-27', complete: true, series, summary: { peak: { time: '20:00', value: 2133 }, busy: null } },
    { date: '2026-11-28', complete: false, series, summary: null },
    { date: '2026-11-29', series, summary: { peak: null, busy: null } },
  ],
};

describe('채점을 마친 날의 실제 값만', () => {
  it('complete인 날은 돌려줘요', () => {
    expect(finishedActualDay(file, '2026-11-27')?.summary.peak?.value).toBe(2133);
  });
  it('아직 채점 전(complete false, summary null)이면 null — 퇴장 창이 끝난 직후에도 화면이 깨지지 않게', () => {
    expect(finishedActualDay(file, '2026-11-28')).toBeNull();
  });
  it('옛 형식(complete 없음)은 summary가 있으면 써요, 파일이나 날이 없으면 null', () => {
    expect(finishedActualDay(file, '2026-11-29')).not.toBeNull();
    expect(finishedActualDay(file, '2026-11-30')).toBeNull();
    expect(finishedActualDay(null, '2026-11-27')).toBeNull();
  });
});
