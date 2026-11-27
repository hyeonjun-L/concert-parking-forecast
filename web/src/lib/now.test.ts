import { describe, expect, it } from 'vitest';
import { formatKst, parseNowParam } from './now';

describe('parseNowParam', () => {
  it('없으면 null이에요', () => {
    expect(parseNowParam(null)).toBeNull();
    expect(parseNowParam('')).toBeNull();
  });
  it('한국 시각으로 읽어요', () => {
    const p = parseNowParam('2026-11-28T14:00');
    expect(p && 'ms' in p && formatKst(p.ms)).toBe('2026-11-28 14:00');
    expect(p && 'ms' in p && new Date(p.ms).toISOString()).toBe('2026-11-28T05:00:00.000Z');
  });
  it('초가 붙어도 읽어요', () => {
    const p = parseNowParam('2026-11-28T20:35:30');
    expect(p && 'ms' in p && formatKst(p.ms)).toBe('2026-11-28 20:35');
  });
  it('형식이 다르거나 없는 날짜·시각이면 오류예요', () => {
    expect(parseNowParam('2026-11-28 14:00')).toHaveProperty('error');
    expect(parseNowParam('2026-11-31T10:00')).toHaveProperty('error');
    expect(parseNowParam('2026-11-28T25:00')).toHaveProperty('error');
  });
});
