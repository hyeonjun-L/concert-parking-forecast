import { describe, expect, it } from 'vitest';
import verificationJson from '../../public/data/verification-2026-11-27_29.json';
import type { VerificationFile } from '../data/types';
import { actualCell, forecastCell, formatFixedAt, formatWindow, scoringDone, vsSentence } from './verification';

const verification = verificationJson as unknown as VerificationFile;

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
  it('지금은 채점 전이에요', () => {
    expect(scoringDone(verification.verdicts)).toBe(false);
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
    expect(actualCell('exit_start', 'pending', null)).toEqual({ kind: 'pending', text: '[채점 후 기입]' });
    expect(actualCell('half', 'void', null)).toEqual({ kind: 'void', text: '자료 부족' });
    expect(actualCell('fri_event_cars', null, null)).toEqual({ kind: 'none' });
    expect(actualCell('event_level', 'correct', 1610)).toEqual({ kind: 'value', text: '1,610대' });
    expect(actualCell('exit_start', 'correct', '다음 날 00:10')).toEqual({ kind: 'value', text: '다음 날 00:10' });
  });
  it('기관 비교는 문장으로 = MobileEnded 시안 문장', () => {
    expect(vsSentence({ a: { ours: 200, inst: 450 }, b: { ours: 500, inst: 450 } })).toBe(
      '환산 A에선 우리 오차가 더 작고, 환산 B에선 더 커요.',
    );
    expect(vsSentence({ a: { ours: 200, inst: 450 }, b: { ours: 300, inst: 450 } })).toBe('두 환산 모두에서 우리 오차가 더 작아요.');
    expect(vsSentence({ a: { ours: 600, inst: 450 }, b: null })).toBe('환산 A에선 우리 오차가 더 커요.');
  });
});
