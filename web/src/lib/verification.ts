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

export interface CoreTally {
  /** 판정이 나온 핵심 지표 칸 수(채점 전·해당 없음 제외) */
  total: number;
  correct: number;
  split: number;
  wrong: number;
  void: number;
}

/** 핵심 지표(metrics)의 판정을 날짜 범위 안에서 셈. 채점 전(pending)과 해당 없음(null)은 빼요 */
export function coreTally(v: Pick<VerificationFile, 'metrics' | 'verdicts'>, dates: string[]): CoreTally {
  const t: CoreTally = { total: 0, correct: 0, split: 0, wrong: 0, void: 0 };
  for (const m of v.metrics) {
    for (const d of dates) {
      const k = v.verdicts[m.key]?.[d];
      if (k === null || k === undefined || k === 'pending') continue;
      t[k] += 1;
      t.total += 1;
    }
  }
  return t;
}

/** 80% 범위 적중률(%) — 채점한 값이 없으면 null */
export function coveragePercent(c: VerificationFile['coverage']): { a: number; b: number } | null {
  if (!c || !c.A || !c.B || c.A.n <= 0 || c.B.n <= 0) return null;
  return { a: Math.round((c.A.hit / c.A.n) * 100), b: Math.round((c.B.hit / c.B.n) * 100) };
}

/** 고정한 판이 여럿이면 '…주 예보 · …참고' 한 줄, 하나뿐이면 null */
export function versionsLine(lock: VerificationFile['lock']): string | null {
  const vs = lock.versions ?? [];
  const main = vs.find((v) => v.role === '주 예보') ?? vs[0];
  if (vs.length < 2 || !main) return null;
  const refs = vs.filter((v) => v !== main).map((v) => v.version);
  return COPY.verification.versionsLine(main.version, refs.join('·'));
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

/** 기관 비교의 평균 오차 한 줄: '평균 오차(우리·기관) A 398·289대, B 226·289대' */
export function vsNumbers(v: { a: InstitutionError; b: InstitutionError | null }): string {
  const pair = (e: InstitutionError) => COPY.verification.vsPair(formatCount(e.ours), formatCount(e.inst));
  return COPY.verification.vsNumbers(pair(v.a), v.b ? pair(v.b) : null);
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
  | { kind: 'pending'; text: string } // 채점 전: '채점 뒤 표시'
  | { kind: 'void'; text: string } // 무효: '자료 부족'
  | { kind: 'value'; text: string; sub?: string };

/** 실제 칸: 판정 상태에 따라 자리표시·자료 부족·실제 값. 대수 지표는 환산 B 값이 있으면 A·B를 함께 */
export function actualCell(key: VerificationKey, verdict: VerdictKind | null | undefined, actual: unknown, actualB?: unknown): ActualCell {
  if (verdict === null || verdict === undefined) return { kind: 'none' };
  if (verdict === 'pending') return { kind: 'pending', text: COPY.verification.pendingActual };
  if (verdict === 'void' || actual === null || actual === undefined) return { kind: 'void', text: COPY.verification.voidActual };
  if (key === 'vs_institution' && typeof actual === 'object') {
    const vs = actual as { a: InstitutionError; b: InstitutionError | null };
    return { kind: 'value', text: vsSentence(vs), sub: vsNumbers(vs) };
  }
  if (typeof actual === 'number') {
    if (typeof actualB === 'number') return { kind: 'value', text: COPY.verification.actualAB(formatCount(actual), formatCount(actualB)) };
    return { kind: 'value', text: cars(actual) };
  }
  return { kind: 'value', text: String(actual) };
}
