// /api/now 계산(순수 함수). 환산 A는 채점(analysis/verify.py)과 같은 방법이에요.
// - 칸마다 마지막 성공 값(load_realtime)
// - 새벽 바닥 = 그날 03:00 이상 05:00 미만 값의 중앙값, 12개 미만이면 없음(floor_of)
// - 보정값 = 바닥 − 새벽 기준값, 그날 값이 없으면 전날 보정값(calibrate)
// - 화면 값 = 지금 실시간 값 − 보정값
// 채점 스크립트가 이미 낸 보정값(verification.calibration)이 있으면 그 값을 먼저 써요(채점과 숫자가 같게).
// 이상값 제외·계수기 변동 보정(clean)은 화면 표시라 넣지 않았어요(중앙값이라 영향이 작아요).

const KST_OFFSET_MS = 9 * 3_600_000;
const FLOOR_FROM_MIN = 3 * 60;
const FLOOR_TO_MIN = 5 * 60;
export const FLOOR_MIN_COUNT = 12;
/** HANDOFF: 15분 넘게 새 값이 없으면 stale */
export const STALE_MS = 15 * 60_000;

export const kstIso = (ms: number): string =>
  new Date(ms + KST_OFFSET_MS).toISOString().replace(/\.\d{3}Z$/, '+09:00');

export const kstDate = (ms: number): string => new Date(ms + KST_OFFSET_MS).toISOString().slice(0, 10);

export function dayStartMs(date: string): number {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  return Date.UTC(y, m - 1, d) - KST_OFFSET_MS;
}

export const prevDate = (date: string): string => kstDate(dayStartMs(date) - 1);

/** 그날 03:00 이상 05:00 미만(epoch ms) */
export function floorWindow(date: string): [number, number] {
  const start = dayStartMs(date);
  return [start + FLOOR_FROM_MIN * 60_000, start + FLOOR_TO_MIN * 60_000];
}

/** Python statistics.median과 같아요(짝수 개면 가운데 두 값의 평균) */
export function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
}

export interface SlotValue {
  slot_ms: number;
  value: number;
}

/** 같은 칸이 여러 번이면 마지막 값(받은 순서대로 넣어 주세요) */
export function lastPerSlot(rows: SlotValue[]): SlotValue[] {
  const bySlot = new Map<number, number>();
  for (const r of rows) bySlot.set(r.slot_ms, r.value);
  return [...bySlot].map(([slot_ms, value]) => ({ slot_ms, value }));
}

export function floorOf(rows: SlotValue[], date: string): { floor: number | null; n: number } {
  const [from, to] = floorWindow(date);
  const values = lastPerSlot(rows)
    .filter((r) => r.slot_ms >= from && r.slot_ms < to)
    .map((r) => r.value);
  return { floor: values.length >= FLOOR_MIN_COUNT ? median(values) : null, n: values.length };
}

const weekdayType = (date: string): string => {
  const day = new Date(dayStartMs(date) + KST_OFFSET_MS).getUTCDay();
  return day === 6 ? '토' : day === 0 ? '일·휴일' : '평일';
};

/** 새벽 기준값: 예보가 있는 날은 그 날의 day_type, 없는 날은 요일로(공휴일은 따로 보지 않아요) */
export function anchorFor(date: string, anchors: Record<string, number>, dayTypes: Record<string, string>): number | null {
  return anchors[dayTypes[date] ?? weekdayType(date)] ?? null;
}

export interface OffsetSources {
  /** 채점 스크립트가 낸 보정값(verification.calibration.days[].offset_a) */
  calibration: Record<string, number>;
  /** D1 값으로 낸 새벽 바닥(12개 미만이면 null) */
  floors: Record<string, number | null>;
  anchorOf: (date: string) => number | null;
}

export interface ResolvedOffset {
  offset: number;
  date: string;
  source: 'today' | 'previous';
}

export function resolveOffset(date: string, src: OffsetSources): ResolvedOffset | null {
  const own = (d: string): number | null => {
    const fromScoring = src.calibration[d];
    if (fromScoring !== undefined) return fromScoring;
    const floor = src.floors[d];
    const anchor = src.anchorOf(d);
    return floor != null && anchor != null ? floor - anchor : null;
  };
  const today = own(date);
  if (today !== null) return { offset: today, date, source: 'today' };
  const prev = prevDate(date);
  const before = own(prev);
  return before === null ? null : { offset: before, date: prev, source: 'previous' };
}

/** HANDOFF /api/now 응답 */
export interface NowBody {
  at: string | null;
  raw: number | null;
  value: number | null;
  offset: number | null;
  offset_date: string | null;
  offset_source: 'today' | 'previous' | null;
  status: 'ok' | 'stale' | 'error';
}

export function buildNow(
  latest: { fetched_at_ms: number; value: number } | null,
  offset: ResolvedOffset | null,
  atMs: number,
): NowBody {
  if (!latest || !offset) {
    return {
      at: latest ? kstIso(latest.fetched_at_ms) : null,
      raw: latest?.value ?? null,
      value: null,
      offset: null,
      offset_date: null,
      offset_source: null,
      status: 'error',
    };
  }
  return {
    at: kstIso(latest.fetched_at_ms),
    raw: latest.value,
    value: Math.round(latest.value - offset.offset),
    offset: offset.offset,
    offset_date: offset.date,
    offset_source: offset.source,
    status: atMs - latest.fetched_at_ms > STALE_MS ? 'stale' : 'ok',
  };
}
