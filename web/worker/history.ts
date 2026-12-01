// /api/history 계산(순수 함수). D1에 남은 크론 기록을 realtime/parking.csv와 같은 열의 CSV로 내려줘요(읽기 전용).
// - ?from=YYYY-MM-DD&to=YYYY-MM-DD: 한국 날짜, 둘 다 포함. to가 없으면 오늘, from이 없으면 to 하루. 한 번에 10일까지.
// - 열과 쓰는 규칙이 수집기(collect-realtime.mjs)와 같아서 analysis/verify.py의 load_realtime이 그대로 읽어요.
//   같은 칸을 여러 번 받았으면 받은 순서대로 모두 내보내요(채점은 칸마다 마지막 성공 값을 써요).
// - 날짜별로 캐시해요. 지난 날(그날이 끝나고 1시간 뒤부터)은 하루, 아직 끝나지 않은 날은 1분이에요.
//   같은 날을 여러 번 물어도 D1을 다시 읽지 않게 해서, 무료 한도(하루 500만 행 읽기)를 넘겨 크론 기록까지 멈추는 일을 막아요.
import { dayStartMs, kstDate } from './realtime';

export const HISTORY_COLUMNS = 'slot_kst,fetched_at_kst,parking_sum,ok,http_status,elapsed_ms,attempts,note';
export const HISTORY_MAX_DAYS = 10;
const DAY_MS = 86_400_000;
/** 그날 마지막 칸(23:55) 기록이 늦게 들어와도 빠지지 않게, 하루가 끝나고 1시간 뒤부터 지난 날로 봐요 */
export const CLOSE_AFTER_MS = 60 * 60_000;
/** 캐시 시간(초) */
export const CLOSED_MAX_AGE = 86_400;
export const OPEN_MAX_AGE = 60;

/** D1 samples 한 줄(내보내는 열만) */
export interface HistoryRow {
  slot_kst: string;
  fetched_at_kst: string;
  value: number | null;
  ok: number;
  http_status: number | null;
  elapsed_ms: number;
  attempts: number;
  note: string | null;
}

/** collect-realtime.mjs의 csv()와 같아요: 줄바꿈은 빈칸, 200자까지, 쉼표·따옴표가 있으면 따옴표로 감싸요 */
export function csvCell(s: unknown): string {
  const t = String(s ?? '')
    .replace(/[\r\n]+/g, ' ')
    .slice(0, 200);
  return /[",]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
}

/** 수집기가 쓰는 한 줄과 같은 모양이에요(값·상태 코드가 없으면 빈칸) */
export function historyLine(r: HistoryRow): string {
  return [
    r.slot_kst,
    r.fetched_at_kst,
    r.value ?? '',
    r.ok ? 1 : 0,
    r.http_status ?? '',
    r.elapsed_ms,
    r.attempts,
    csvCell(r.note),
  ].join(',');
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/** YYYY-MM-DD 모양이고 실제로 있는 날짜인가(2026-02-30은 아니에요) */
export const isDate = (s: string): boolean => DATE_RE.test(s) && kstDate(dayStartMs(s)) === s;

export const nextDate = (date: string): string => kstDate(dayStartMs(date) + DAY_MS);

/** 그날 00:00 이상 다음 날 00:00 미만(epoch ms) */
export const dayBounds = (date: string): [number, number] => [dayStartMs(date), dayStartMs(date) + DAY_MS];

/** 그날이 끝나고 1시간이 지났나(그 뒤로는 기록이 바뀌지 않아요) */
export const isClosed = (date: string, nowMs: number): boolean => nowMs >= dayStartMs(date) + DAY_MS + CLOSE_AFTER_MS;

export interface HistoryRange {
  from: string;
  to: string;
  days: string[];
}

export function parseRange(params: URLSearchParams, nowMs: number): HistoryRange | { error: string } {
  const today = kstDate(nowMs);
  const to = params.get('to') ?? today;
  const from = params.get('from') ?? to;
  if (!isDate(from) || !isDate(to)) return { error: 'from·to는 한국 날짜 YYYY-MM-DD로 써 주세요(예: 2026-11-27)' };
  if (from > today || to > today) return { error: `from·to는 오늘(${today})까지예요` };
  if (from > to) return { error: 'from이 to보다 뒤예요' };
  const days: string[] = [];
  for (let d = from; d <= to; d = nextDate(d)) {
    days.push(d);
    if (days.length > HISTORY_MAX_DAYS) return { error: `한 번에 ${HISTORY_MAX_DAYS}일까지 받을 수 있어요. 기간을 나눠 주세요` };
  }
  return { from, to, days };
}

export interface HistorySource {
  nowMs: number;
  /** 날짜별로 캐시해 둔 줄(머리글 없이 줄 사이만 \n, 기록이 없는 날은 ''). 캐시에 없으면 undefined */
  cached(date: string): Promise<string | undefined>;
  /** 캐시에 넣어요(응답은 기다리지 않아요) */
  store(date: string, lines: string, maxAge: number): void;
  /** 날짜마다 D1 행(칸, 받은 순서), dates와 같은 순서 */
  query(dates: string[]): Promise<HistoryRow[][]>;
}

export interface HistoryResult {
  csv: string;
  /** 응답 캐시 시간(초): 모두 지난 날이면 하루, 아니면 1분 */
  maxAge: number;
  /** 캐시에서 꺼낸 날 수 */
  hits: number;
}

export async function buildHistory(range: HistoryRange, src: HistorySource): Promise<HistoryResult> {
  const parts = await Promise.all(range.days.map((d) => src.cached(d)));
  const missing = range.days.filter((_, i) => parts[i] === undefined);
  if (missing.length) {
    const rows = await src.query(missing);
    if (rows.length !== missing.length) throw new Error(`D1 결과 수가 달라요: ${rows.length}/${missing.length}`);
    missing.forEach((date, i) => {
      const lines = rows[i]!.map(historyLine).join('\n');
      parts[range.days.indexOf(date)] = lines;
      src.store(date, lines, isClosed(date, src.nowMs) ? CLOSED_MAX_AGE : OPEN_MAX_AGE);
    });
  }
  const body = [HISTORY_COLUMNS, ...parts.filter((p): p is string => !!p)].join('\n') + '\n';
  const closed = range.days.every((d) => isClosed(d, src.nowMs));
  return { csv: body, maxAge: closed ? CLOSED_MAX_AGE : OPEN_MAX_AGE, hits: range.days.length - missing.length };
}
