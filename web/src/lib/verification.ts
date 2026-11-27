// 검증 기록 칸에 들어갈 글자를 데이터에서 골라요. 판정·값은 analysis/verify.py 결과를 그대로 보여요.
import { COPY } from '../copy';
import type { InstitutionError, Range3, VerdictKind, VerificationFile, VerificationKey } from '../data/types';
import { formatCount, formatRange } from './format';

/** '17:00~21:00' → '17~21시' (정시가 아니면 그대로) */
export function formatWindow(text: string): string {
  const m = /^(\d{2}):00~(\d{2}):00$/.exec(text.trim());
  return m ? COPY.verification.window(String(Number(m[1])), String(Number(m[2]))) : text;
}

/** '2026-11-26T13:48:54+09:00' → '2026-11-26 13:48' (한국 시각 그대로) */
export function formatFixedAt(iso: string): string {
  return `${iso.slice(0, 10)} ${iso.slice(11, 16)}`;
}

/** 해당 있는 칸이 모두 채점됐으면 '채점 끝' */
export function scoringDone(verdicts: VerificationFile['verdicts']): boolean {
  const all = Object.values(verdicts).flatMap((byDate) => Object.values(byDate));
  return all.some((v) => v !== null) && all.every((v) => v !== 'pending');
}

const cars = (n: number) => `${formatCount(n)}${COPY.unitCars}`;
const isRange = (v: unknown): v is Range3 => typeof v === 'object' && v !== null && 'mid' in v;

/** 예보 칸: 값(굵게) + 보조 줄(공연 중 평균의 80% 범위) */
export function forecastCell(key: VerificationKey, value: string | number | Range3 | undefined): { main: string; sub?: string } | null {
  if (value === undefined) return null;
  if (isRange(value)) return { main: cars(value.mid), sub: formatRange(value.lo, value.hi) };
  if (typeof value === 'number') return { main: cars(value) };
  if (key === 'vs_institution') return { main: formatWindow(value) };
  return { main: value };
}

export function vsSentence(v: { a: InstitutionError; b: InstitutionError | null }): string {
  const s = COPY.verification.vsSentence;
  const aSmaller = v.a.ours < v.a.inst;
  if (!v.b) return aSmaller ? s.onlyASmaller : s.onlyALarger;
  const bSmaller = v.b.ours < v.b.inst;
  if (aSmaller && bSmaller) return s.bothSmaller;
  if (!aSmaller && !bSmaller) return s.bothLarger;
  return aSmaller ? s.aSmallerBLarger : s.aLargerBSmaller;
}

export type ActualCell =
  | { kind: 'none' } // 해당 없음(판정 null): '—'
  | { kind: 'pending'; text: string } // 채점 전: '[채점 후 기입]'
  | { kind: 'void'; text: string } // 무효: '자료 부족'
  | { kind: 'value'; text: string };

/** 실제 칸: 판정 상태에 따라 자리표시·자료 부족·실제 값 */
export function actualCell(key: VerificationKey, verdict: VerdictKind | null | undefined, actual: unknown): ActualCell {
  if (verdict === null || verdict === undefined) return { kind: 'none' };
  if (verdict === 'pending') return { kind: 'pending', text: COPY.verification.pendingActual };
  if (verdict === 'void' || actual === null || actual === undefined) return { kind: 'void', text: COPY.verification.voidActual };
  if (key === 'vs_institution' && typeof actual === 'object') {
    return { kind: 'value', text: vsSentence(actual as { a: InstitutionError; b: InstitutionError | null }) };
  }
  if (typeof actual === 'number') return { kind: 'value', text: cars(actual) };
  return { kind: 'value', text: String(actual) };
}
