import { describe, expect, it } from 'vitest';
import {
  anchorFor,
  buildNow,
  dayStartMs,
  floorOf,
  floorWindow,
  lastPerSlot,
  median,
  prevDate,
  resolveOffset,
  type SlotValue,
} from './realtime';

const MIN = 60_000;
const at = (date: string, hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number) as [number, number];
  return dayStartMs(date) + (h * 60 + m) * MIN;
};
/** 그날 hh:mm부터 5분 간격으로 n개 */
const slots = (date: string, from: string, values: number[]): SlotValue[] =>
  values.map((value, i) => ({ slot_ms: at(date, from) + i * 5 * MIN, value }));

const anchors = { 평일: 167, 토: 145, '일·휴일': 125 };
const dayTypes = { '2026-11-27': '평일', '2026-11-28': '토', '2026-11-29': '일·휴일' };

describe('날짜', () => {
  it('전날', () => {
    expect(prevDate('2026-11-28')).toBe('2026-11-27');
    expect(prevDate('2026-12-01')).toBe('2026-11-30');
  });
  it('새벽 구간은 03:00 이상 05:00 미만(한국 시각)', () => {
    const [from, to] = floorWindow('2026-11-28');
    expect(new Date(from).toISOString()).toBe('2026-11-27T18:00:00.000Z');
    expect(to - from).toBe(120 * MIN);
  });
});

describe('median (Python statistics.median과 같게)', () => {
  it('홀수·짝수', () => {
    expect(median([3, 1, 2])).toBe(2);
    expect(median([1, 2, 3, 4])).toBe(2.5);
  });
});

describe('floorOf', () => {
  it('24개(03:00~04:55) 중앙값, 05:00은 넣지 않아요', () => {
    const rows = [...slots('2026-11-28', '03:00', Array.from({ length: 24 }, (_, i) => 1000 + i)), ...slots('2026-11-28', '05:00', [9999])];
    expect(floorOf(rows, '2026-11-28')).toEqual({ floor: 1011.5, n: 24 });
  });
  it('12개 미만이면 없음', () => {
    expect(floorOf(slots('2026-11-28', '03:00', Array(11).fill(1000)), '2026-11-28')).toEqual({ floor: null, n: 11 });
  });
  it('같은 칸이 여러 번이면 마지막 값', () => {
    const s = at('2026-11-28', '03:00');
    expect(lastPerSlot([{ slot_ms: s, value: 1 }, { slot_ms: s, value: 2 }])).toEqual([{ slot_ms: s, value: 2 }]);
  });
});

describe('anchorFor', () => {
  it('예보가 있는 날은 day_type, 없는 날은 요일', () => {
    expect(anchorFor('2026-11-28', anchors, dayTypes)).toBe(145);
    expect(anchorFor('2026-11-29', anchors, dayTypes)).toBe(125);
    expect(anchorFor('2026-11-30', anchors, dayTypes)).toBe(167); // 월
    expect(anchorFor('2026-12-05', anchors, dayTypes)).toBe(145); // 토
  });
});

describe('resolveOffset', () => {
  const anchorOf = (d: string) => anchorFor(d, anchors, dayTypes);
  it('채점 스크립트의 보정값이 있으면 그 값(금 898)', () => {
    expect(resolveOffset('2026-11-27', { calibration: { '2026-11-27': 898 }, floors: {}, anchorOf })).toEqual({
      offset: 898,
      date: '2026-11-27',
      source: 'today',
    });
  });
  it('없으면 D1 새벽 바닥 − 기준값(토 145)', () => {
    expect(resolveOffset('2026-11-28', { calibration: {}, floors: { '2026-11-28': 1050 }, anchorOf })).toEqual({
      offset: 905,
      date: '2026-11-28',
      source: 'today',
    });
  });
  it('그날 값이 모자라면 전날 보정값(previous)', () => {
    expect(
      resolveOffset('2026-11-28', { calibration: { '2026-11-27': 898 }, floors: { '2026-11-28': null }, anchorOf }),
    ).toEqual({ offset: 898, date: '2026-11-27', source: 'previous' });
  });
  it('둘 다 없으면 null', () => {
    expect(resolveOffset('2026-11-28', { calibration: {}, floors: {}, anchorOf })).toBeNull();
  });
});

describe('buildNow', () => {
  const latest = { fetched_at_ms: at('2026-11-27', '14:50') + 51_000, value: 2260 };
  const off = { offset: 898, date: '2026-11-27', source: 'today' as const };
  it('화면 값 = 실시간 값 − 보정값', () => {
    expect(buildNow(latest, off, latest.fetched_at_ms + 60_000)).toEqual({
      at: '2026-11-27T14:50:51+09:00',
      raw: 2260,
      value: 1362,
      offset: 898,
      offset_date: '2026-11-27',
      offset_source: 'today',
      status: 'ok',
    });
  });
  it('15분 넘게 새 값이 없으면 stale', () => {
    expect(buildNow(latest, off, latest.fetched_at_ms + 16 * MIN).status).toBe('stale');
  });
  it('보정값이 반 대면 화면 값은 반올림', () => {
    expect(buildNow(latest, { ...off, offset: 897.5 }, latest.fetched_at_ms).value).toBe(1363);
  });
  it('값이나 보정값이 없으면 error', () => {
    expect(buildNow(null, off, 0).status).toBe('error');
    expect(buildNow(latest, null, 0)).toMatchObject({ status: 'error', raw: 2260, value: null });
  });
});
