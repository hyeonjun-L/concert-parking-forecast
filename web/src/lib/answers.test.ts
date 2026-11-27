import { describe, expect, it } from 'vitest';
import forecastJson from '../../public/data/forecast-2026-11-27_29.json';
import type { ForecastFile } from '../data/types';
import { busyIsOver, drainBars, leaveNowValues } from './answers';
import { clockToMinutes } from './clock';

const forecast = forecastJson as ForecastFile;
const [fri, sat, sun] = forecast.days as [
  ForecastFile['days'][number],
  ForecastFile['days'][number],
  ForecastFile['days'][number],
];

describe('leaveNowValues: 10분 내림 + 30·60분 뒤', () => {
  it('토 20:35 → 21:00 894대(25분 뒤), 21:30 312대(55분 뒤) = MobileExit 아트보드', () => {
    expect(leaveNowValues(sat, clockToMinutes('20:35'))).toEqual([
      { time: '21:00', after: 25, cars: 894 },
      { time: '21:30', after: 55, cars: 312 },
    ]);
  });
  it('10분 칸 정각이면 딱 30·60분 뒤예요', () => {
    expect(leaveNowValues(sat, clockToMinutes('20:20'))?.map((v) => v.after)).toEqual([30, 60]);
  });
  it('금요일 퇴장 창 끝 직전(다음 날 00:59)에도 값이 있어요', () => {
    const v = leaveNowValues(fri, clockToMinutes('00:59'));
    expect(v?.map((x) => x.time)).toEqual(['01:20', '01:50']);
  });
  it('시계열 밖이면 null이에요', () => {
    expect(leaveNowValues(sat, clockToMinutes('01:50'))).toBeNull();
  });
});

describe('drainBars', () => {
  it('높이는 값 ÷ 첫 값 × 30px = 아트보드(30·17·6·3)', () => {
    expect(drainBars(sat).map((b) => b.height)).toEqual([30, 17, 6, 3]);
    expect(drainBars(sat).map((b) => b.cars)).toEqual([2050, 1179, 406, 226]);
  });
});

describe('busyIsOver', () => {
  it('일요일은 퇴장(19:20) 뒤에도 19:30까지는 아직 붐벼요', () => {
    expect(sun.summary.busy?.to).toBe('19:30');
    expect(busyIsOver(sun, clockToMinutes('19:25'))).toBe(false);
    expect(busyIsOver(sun, clockToMinutes('19:30'))).toBe(false);
    expect(busyIsOver(sun, clockToMinutes('19:31'))).toBe(true);
  });
  it('토요일 20:35는 지났어요', () => {
    expect(busyIsOver(sat, clockToMinutes('20:35'))).toBe(true);
  });
});
