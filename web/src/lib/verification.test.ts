import { describe, expect, it } from 'vitest';
import verificationJson from '../../public/data/verification-2026-11-27_29.json';
import setJson from '../../public/data/verification-2026-12-04_06.json';
import type { VerificationFile } from '../data/types';
import { actualCell, coreTally, coveragePercent, forecastCell, formatFixedAt, formatWindow, scoringDone, versionsLine, vsSentence } from './verification';

const verification = verificationJson as unknown as VerificationFile;
// 공연 전 묶음: 실제 묶음 파일에서 판정만 '채점 전'으로 되돌려요(해당 없음 null은 그대로). 묶음이 채점돼도 테스트가 그대로 돌아요.
const scoredSet = setJson as unknown as VerificationFile;
const upcoming: VerificationFile = {
  ...scoredSet,
  verdicts: Object.fromEntries(
    Object.entries(scoredSet.verdicts).map(([k, byDate]) => [
      k,
      Object.fromEntries(Object.entries(byDate).map(([d, v]) => [d, v === null ? null : 'pending'])),
    ]),
  ) as VerificationFile['verdicts'],
};

describe('표기', () => {
  it('시간대: 17:00~21:00 → 17~21시', () => {
    expect(formatWindow('17:00~21:00')).toBe('17~21시');
    expect(formatWindow('16:30~20:00')).toBe('16:30~20:00');
  });
  it('고정 시각: 한국 시각 그대로', () => {
    expect(formatFixedAt(verification.lock.fixed_at)).toBe('2026-11-26 13:48');
  });
});

describe('채점 끝 판정', () => {
  it('공연 전 묶음은 채점 전이에요', () => {
    expect(scoringDone(upcoming.verdicts)).toBe(false);
  });
  it('해당 있는 칸이 모두 판정되면 채점 끝', () => {
    const done = Object.fromEntries(
      Object.entries(verification.verdicts).map(([k, byDate]) => [
        k,
        Object.fromEntries(Object.entries(byDate).map(([d, v]) => [d, v === null ? null : 'correct'])),
      ]),
    ) as VerificationFile['verdicts'];
    expect(scoringDone(done)).toBe(true);
  });
});

describe('예보 칸', () => {
  it('대수는 쉼표와 단위, 공연 중 평균은 범위를 아래에', () => {
    expect(forecastCell('event_level', 1488)).toEqual({ main: '1,488대' });
    expect(forecastCell('show_avg', { mid: 2300, lo: 1954, hi: 2645 })).toEqual({ main: '2,300대', sub: '1,954~2,645' });
    expect(forecastCell('vs_institution', '17:00~21:00')).toEqual({ main: '17~21시' });
    expect(forecastCell('exit_start', '21:20')).toEqual({ main: '21:20' });
    expect(forecastCell('fri_event_cars', undefined)).toBeNull();
  });
});

describe('실제 칸', () => {
  it('판정 상태에 따라', () => {
    expect(actualCell('exit_start', 'pending', null)).toEqual({ kind: 'pending', text: '채점 뒤 표시' });
    expect(actualCell('half', 'void', null)).toEqual({ kind: 'void', text: '자료 부족' });
    expect(actualCell('fri_event_cars', null, null)).toEqual({ kind: 'none' });
    expect(actualCell('event_level', 'correct', 1610)).toEqual({ kind: 'value', text: '1,610대' });
    expect(actualCell('event_level', 'split', 1218, 1441)).toEqual({ kind: 'value', text: 'A 1,218 · B 1,441대' });
    expect(actualCell('exit_start', 'correct', '19:30', null)).toEqual({ kind: 'value', text: '19:30' });
    expect(actualCell('exit_start', 'correct', '다음 날 00:10')).toEqual({ kind: 'value', text: '다음 날 00:10' });
  });
  it('기관 비교는 문장으로 = MobileEnded 시안 문장', () => {
    expect(vsSentence({ a: { ours: 200, inst: 450 }, b: { ours: 500, inst: 450 } })).toBe(
      '환산 A에선 우리 오차가 더 작고, 환산 B에선 더 커요.',
    );
    expect(vsSentence({ a: { ours: 200, inst: 450 }, b: { ours: 300, inst: 450 } })).toBe('두 환산 모두에서 우리 오차가 더 작아요.');
    expect(vsSentence({ a: { ours: 600, inst: 450 }, b: null })).toBe('환산 A에선 우리 오차가 더 커요.');
    expect(actualCell('vs_institution', 'split', { a: { ours: 398, inst: 289 }, b: { ours: 226, inst: 289 } })).toEqual({
      kind: 'value',
      text: '환산 A에선 우리 오차가 더 크고, 환산 B에선 더 작아요.',
      sub: '평균 오차(우리·기관) A 398·289대, B 226·289대',
    });
  });
});

describe('결과 모음', () => {
  const metrics = [{ key: 'exit_start' }, { key: 'half' }, { key: 'vs_institution' }] as unknown as VerificationFile['metrics'];
  const verdicts = {
    exit_start: { a: 'correct', b: 'correct', c: 'pending' },
    half: { a: 'correct', b: 'wrong', c: 'pending' },
    vs_institution: { a: null, b: 'split', c: 'pending' },
    show_avg: { a: 'wrong', b: 'wrong', c: 'wrong' },
  } as unknown as VerificationFile['verdicts'];
  it('핵심 지표만, 채점 전·해당 없음은 빼고 셈', () => {
    expect(coreTally({ metrics, verdicts }, ['a', 'b', 'c'])).toEqual({ total: 5, correct: 3, split: 1, wrong: 1, void: 0 });
    expect(coreTally({ metrics, verdicts }, ['c'])).toEqual({ total: 0, correct: 0, split: 0, wrong: 0, void: 0 });
  });
  it('범위 적중률은 반올림한 %, 값이 없으면 null', () => {
    expect(coveragePercent({ A: { hit: 88, n: 175 }, B: { hit: 108, n: 175 } })).toEqual({ a: 50, b: 62 });
    expect(coveragePercent({ A: { hit: 0, n: 0 }, B: { hit: 0, n: 0 } })).toBeNull();
    expect(coveragePercent(null)).toBeNull();
    expect(coveragePercent(undefined)).toBeNull();
  });
  it('공연 전 묶음은 판정이 없어요', () => {
    expect(coreTally(upcoming, upcoming.scoring_date ? Object.keys(upcoming.verdicts.exit_start) : []).total).toBe(0);
  });
});

describe('고정한 판', () => {
  it('판이 하나면 줄 없음, 여럿이면 주 예보와 참고', () => {
    expect(versionsLine({ ...verification.lock, versions: undefined })).toBeNull();
    expect(
      versionsLine({
        ...verification.lock,
        versions: [
          { version: 'v3', role: '주 예보', fixed_at: '2026-11-29T23:32:58+09:00', csv_sha256: 'a' },
          { version: 'v2', role: '참고', fixed_at: '2026-11-28T17:03:00+09:00', csv_sha256: 'b' },
        ],
      }),
    ).toBe('v3 주 예보 · v2 참고(함께 채점)');
  });
});
