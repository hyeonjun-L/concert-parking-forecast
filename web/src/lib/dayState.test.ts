import { describe, expect, it } from 'vitest';
import forecastJson from '../../public/data/forecast-2026-11-27_29.json';
import type { ForecastFile } from '../data/types';
import { clockToMinutes, DAY_MIN } from './clock';
import { dateStatus, dayPhase, defaultDate, SERVICE_DAY_SHIFT_MIN, serviceDate } from './dayState';
import { parseNowParam } from './now';

const forecast = forecastJson as ForecastFile;
const dates = forecast.days.map((d) => d.date);
const [fri, sat, sun] = forecast.days as [
  ForecastFile['days'][number],
  ForecastFile['days'][number],
  ForecastFile['days'][number],
];
const at = (iso: string) => {
  const p = parseNowParam(iso);
  if (!p || !('ms' in p)) throw new Error(iso);
  return p.ms;
};

describe('serviceDate: 날짜는 02:00에 넘어가요', () => {
  it('01:59까지는 전날, 02:00부터 그날이에요', () => {
    expect(serviceDate(at('2026-11-28T01:59'))).toBe('2026-11-27');
    expect(serviceDate(at('2026-11-28T02:00'))).toBe('2026-11-28');
    expect(serviceDate(at('2026-11-28T00:30'))).toBe('2026-11-27');
  });
  it('02:00 경계가 데이터의 시계열 끝과 같아요', () => {
    for (const day of forecast.days) {
      expect(clockToMinutes(day.series.end) - DAY_MIN).toBe(SERVICE_DAY_SHIFT_MIN);
    }
  });
});

describe('dateStatus', () => {
  it('오늘·예정·끝남으로 나눠요', () => {
    expect(dates.map((d) => dateStatus(d, '2026-11-28'))).toEqual(['past', 'today', 'upcoming']);
  });
});

describe('defaultDate', () => {
  it('오늘 예보가 있으면 오늘이에요', () => {
    expect(defaultDate(dates, '2026-11-28')).toBe('2026-11-28');
  });
  it('주말 전에는 가장 가까운 예정일이에요', () => {
    expect(defaultDate(dates, '2026-11-26')).toBe('2026-11-27');
  });
  it('주말이 끝나면 마지막 날이에요(B안)', () => {
    expect(defaultDate(dates, '2026-11-30')).toBe('2026-11-29');
    expect(defaultDate(dates, serviceDate(at('2026-11-30T10:00')))).toBe('2026-11-29');
  });
  it('일요일 밤 01:59까지는 아직 일요일이 오늘이에요', () => {
    expect(defaultDate(dates, serviceDate(at('2026-11-30T01:59')))).toBe('2026-11-29');
  });
  it('날짜가 하나도 없을 때만 고르지 않아요', () => {
    expect(defaultDate([], '2026-11-28')).toBeNull();
  });
});

describe('dayPhase: 공연 전 → 퇴장 중(exit_window_end까지) → 끝난 공연', () => {
  it('토요일: 퇴장 시작 20:20, 퇴장 창 끝 23:30', () => {
    expect(sat.summary.exit_start).toBe('20:20');
    expect(sat.exit_window_end).toBe('23:30');
    expect(dayPhase(sat, at('2026-11-28T14:00'))).toBe('pre');
    expect(dayPhase(sat, at('2026-11-28T20:19'))).toBe('pre');
    expect(dayPhase(sat, at('2026-11-28T20:20'))).toBe('exit');
    expect(dayPhase(sat, at('2026-11-28T20:35'))).toBe('exit');
    expect(dayPhase(sat, at('2026-11-28T23:29'))).toBe('exit');
    expect(dayPhase(sat, at('2026-11-28T23:30'))).toBe('ended');
  });
  it('금요일: 퇴장 창 끝이 다음 날 01:00이에요', () => {
    expect(fri.exit_window_end).toBe('01:00(다음 날)');
    expect(dayPhase(fri, at('2026-11-27T21:19'))).toBe('pre');
    expect(dayPhase(fri, at('2026-11-27T21:20'))).toBe('exit');
    expect(dayPhase(fri, at('2026-11-28T00:59'))).toBe('exit');
    expect(dayPhase(fri, at('2026-11-28T01:00'))).toBe('ended');
  });
  it('일요일: 퇴장 19:20, 퇴장 창 끝 22:30', () => {
    expect(dayPhase(sun, at('2026-11-29T19:25'))).toBe('exit');
    expect(dayPhase(sun, at('2026-11-29T22:30'))).toBe('ended');
  });
  it('앞날은 공연 전, 지난날은 끝난 공연이에요', () => {
    expect(dayPhase(sun, at('2026-11-28T14:00'))).toBe('pre');
    expect(dayPhase(fri, at('2026-11-28T14:00'))).toBe('ended');
  });
});
