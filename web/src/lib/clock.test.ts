import { describe, expect, it } from 'vitest';
import forecastJson from '../../public/data/forecast-2026-11-27_29.json';
import type { ForecastFile } from '../data/types';
import { clockToMinutes, DAY_MIN, floorTo, formatClock, kstDate, minutesInDay, NEXT_DAY_BEFORE_HOUR, seriesIndex } from './clock';
import { parseNowParam } from './now';

const forecast = forecastJson as ForecastFile;
const at = (iso: string) => {
  const p = parseNowParam(iso);
  if (!p || !('ms' in p)) throw new Error(iso);
  return p.ms;
};

describe('clockToMinutes', () => {
  it('06:00부터는 그날, 그보다 이르면 다음 날이에요', () => {
    expect(clockToMinutes('06:00')).toBe(360);
    expect(clockToMinutes('21:20')).toBe(1280);
    expect(clockToMinutes('00:30')).toBe(DAY_MIN + 30);
    expect(clockToMinutes('05:59')).toBe(DAY_MIN + 359);
  });

  it('다음 날 표시가 붙은 형식을 읽어요', () => {
    expect(clockToMinutes('01:00(다음 날)')).toBe(DAY_MIN + 60);
    expect(clockToMinutes('02:00(다음 날)')).toBe(DAY_MIN + 120);
    expect(clockToMinutes('다음 날 00:10')).toBe(DAY_MIN + 10);
  });

  it('형식이 아니면 오류예요', () => {
    expect(() => clockToMinutes('해당 없음')).toThrow();
  });

  it('다음 날 경계가 데이터의 시계열 시작과 같아요', () => {
    for (const day of forecast.days) {
      expect(day.series.start).toBe(`${String(NEXT_DAY_BEFORE_HOUR).padStart(2, '0')}:00`);
    }
  });
});

describe('formatClock / floorTo', () => {
  it('하루를 넘긴 분도 시계 모양으로 적어요', () => {
    expect(formatClock(1470)).toBe('00:30');
    expect(formatClock(1235)).toBe('20:35');
  });
  it('10분 단위로 내려요', () => {
    expect(floorTo(1235, 10)).toBe(1230);
    expect(floorTo(1230, 10)).toBe(1230);
  });
});

describe('한국 시간', () => {
  it('브라우저 시간대와 상관없이 한국 날짜·분을 내요', () => {
    expect(kstDate(at('2026-11-28T00:30'))).toBe('2026-11-28');
    expect(minutesInDay('2026-11-28', at('2026-11-28T20:35'))).toBe(1235);
    expect(minutesInDay('2026-11-27', at('2026-11-28T00:30'))).toBe(DAY_MIN + 30);
  });
});

describe('seriesIndex', () => {
  const day = forecast.days[0]!;
  it('06:00이 0번, 다음 날 02:00이 마지막(120번)이에요', () => {
    expect(seriesIndex(day.series, 360)).toBe(0);
    expect(seriesIndex(day.series, clockToMinutes(day.series.end))).toBe(day.series.mid.length - 1);
    expect(seriesIndex(day.series, 1260)).toBe(90);
  });
  it('칸에 맞지 않거나 범위 밖이면 null이에요', () => {
    expect(seriesIndex(day.series, 1235)).toBeNull();
    expect(seriesIndex(day.series, 350)).toBeNull();
    expect(seriesIndex(day.series, clockToMinutes(day.series.end) + 10)).toBeNull();
  });
});
