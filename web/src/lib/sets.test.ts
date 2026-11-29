import { describe, expect, it } from 'vitest';
import { defaultSetId, legacySetRef, setChipLabel, setStatus } from './sets';

const sets = [
  { id: '2026-11-27_29', dates: ['2026-11-27', '2026-11-28', '2026-11-29'] },
  { id: '2026-12-04_06', dates: ['2026-12-04', '2026-12-05', '2026-12-06'] },
  { id: '2026-12-12_13', dates: ['2026-12-12', '2026-12-13'] },
  { id: '2026-12-18_20', dates: ['2026-12-18', '2026-12-19', '2026-12-20'] },
];

describe('묶음 상태', () => {
  it('첫날 전은 예정, 날짜 안은 진행 중, 마지막 날 뒤는 끝남', () => {
    expect(setStatus(sets[1]!.dates, '2026-12-03')).toBe('upcoming');
    expect(setStatus(sets[1]!.dates, '2026-12-04')).toBe('live');
    expect(setStatus(sets[1]!.dates, '2026-12-06')).toBe('live');
    expect(setStatus(sets[1]!.dates, '2026-12-07')).toBe('ended');
  });
});

describe('처음 여는 묶음 (오늘 → 가장 가까운 예정 → 마지막)', () => {
  it('오늘이 든 묶음', () => {
    expect(defaultSetId(sets, '2026-11-28')).toBe('2026-11-27_29');
    expect(defaultSetId(sets, '2026-12-13')).toBe('2026-12-12_13');
  });
  it('묶음 사이 날(월요일 등)은 가장 가까운 예정 묶음', () => {
    expect(defaultSetId(sets, '2026-11-30')).toBe('2026-12-04_06');
    expect(defaultSetId(sets, '2026-12-07')).toBe('2026-12-12_13');
    expect(defaultSetId(sets, '2026-11-01')).toBe('2026-11-27_29');
  });
  it('모두 지났으면 마지막 묶음, 묶음이 없으면 null', () => {
    expect(defaultSetId(sets, '2026-12-25')).toBe('2026-12-18_20');
    expect(defaultSetId([], '2026-12-25')).toBeNull();
  });
  it('순서가 섞여 있어도 날짜로 골라요', () => {
    expect(defaultSetId([...sets].reverse(), '2026-11-30')).toBe('2026-12-04_06');
  });
});

describe('묶음 칩 글자', () => {
  it('같은 달은 끝 날짜만, 달이 바뀌면 월까지', () => {
    expect(setChipLabel(sets[0]!.dates)).toBe('11/27~29');
    expect(setChipLabel(sets[2]!.dates)).toBe('12/12~13');
    expect(setChipLabel(['2026-12-31', '2027-01-01', '2027-01-03'])).toBe('12/31~1/3');
    expect(setChipLabel(['2026-12-04'])).toBe('12/4');
  });
  it('옛 meta.forecasts 항목도 묶음 정보로 채워요', () => {
    const ref = legacySetRef({ id: 'x', dates: sets[0]!.dates, forecast: 'f.json', verification: 'v.json', actual: null }, '2026-11-30');
    expect(ref).toMatchObject({ id: 'x', label: '11/27~29', status: 'ended', conversion_b: null, graded_days: [] });
  });
});
