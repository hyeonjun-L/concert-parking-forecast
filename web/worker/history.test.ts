import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  buildHistory,
  CLOSED_MAX_AGE,
  csvCell,
  HISTORY_COLUMNS,
  historyLine,
  isClosed,
  isDate,
  OPEN_MAX_AGE,
  parseRange,
  type HistoryRange,
  type HistoryRow,
  type HistorySource,
} from './history';
import worker from './index';
import { dayStartMs, kstIso } from './realtime';

const MIN = 60_000;
const at = (date: string, hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number) as [number, number];
  return dayStartMs(date) + (h * 60 + m) * MIN;
};
const row = (date: string, hhmm: string, value: number | null, extra: Partial<HistoryRow> = {}): HistoryRow & { slot_ms: number } => ({
  slot_ms: at(date, hhmm),
  slot_kst: kstIso(at(date, hhmm)),
  fetched_at_kst: kstIso(at(date, hhmm) + 1_000),
  value,
  ok: value === null ? 0 : 1,
  http_status: value === null ? null : 200,
  elapsed_ms: 60,
  attempts: 1,
  note: null,
  ...extra,
});
const range = (params: string, nowMs: number) => {
  const r = parseRange(new URLSearchParams(params), nowMs);
  if ('error' in r) throw new Error(r.error);
  return r;
};

describe('CSV 한 줄(수집기 collect-realtime.mjs와 같게)', () => {
  it('머리글이 realtime/parking.csv와 같아요', () => {
    expect(HISTORY_COLUMNS).toBe('slot_kst,fetched_at_kst,parking_sum,ok,http_status,elapsed_ms,attempts,note');
  });
  it('성공한 줄: 메모는 빈칸', () => {
    expect(historyLine(row('2026-12-01', '00:00', 480))).toBe(
      '2026-12-01T00:00:00+09:00,2026-12-01T00:00:01+09:00,480,1,200,60,1,',
    );
  });
  it('실패한 줄: 값·상태 코드는 빈칸, ok=0', () => {
    expect(historyLine(row('2026-12-01', '00:05', null, { elapsed_ms: 23_012, attempts: 2, note: '응답 시간 초과' }))).toBe(
      '2026-12-01T00:05:00+09:00,2026-12-01T00:05:01+09:00,,0,,23012,2,응답 시간 초과',
    );
  });
  it('메모: 쉼표·따옴표는 감싸고, 줄바꿈은 빈칸, 200자까지', () => {
    expect(csvCell('HTTP 500, 다시')).toBe('"HTTP 500, 다시"');
    expect(csvCell('본문 "x"')).toBe('"본문 ""x"""');
    expect(csvCell('a\r\nb\nc')).toBe('a b c');
    expect(csvCell(null)).toBe('');
    expect(csvCell('가'.repeat(250))).toBe('가'.repeat(200));
  });
});

describe('기간', () => {
  const now = at('2026-12-02', '10:00');
  it('날짜 모양과 실제로 있는 날짜만', () => {
    expect(isDate('2026-11-27')).toBe(true);
    for (const s of ['2026-02-30', '2026-13-01', '2026-1-1', '20261127', '', '0026-01-01']) expect(isDate(s)).toBe(false);
  });
  it('아무것도 없으면 오늘 하루, from만 있으면 오늘까지', () => {
    expect(range('', now)).toEqual({ from: '2026-12-02', to: '2026-12-02', days: ['2026-12-02'] });
    expect(range('from=2026-11-30', now).days).toEqual(['2026-11-30', '2026-12-01', '2026-12-02']);
    expect(range('to=2026-11-30', now).days).toEqual(['2026-11-30']);
  });
  it('달이 바뀌어도 하루씩, 10일까지', () => {
    expect(range('from=2026-11-23&to=2026-12-02', now).days).toHaveLength(10);
    expect(parseRange(new URLSearchParams('from=2026-11-22&to=2026-12-02'), now)).toEqual({
      error: '한 번에 10일까지 받을 수 있어요. 기간을 나눠 주세요',
    });
  });
  it('잘못된 값·앞뒤가 바뀐 값·오늘 뒤는 안 돼요', () => {
    for (const p of ['from=2026-11-31', 'to=12/01', 'from=2026-12-01&to=2026-11-30', 'to=2026-12-03', 'from=2026-12-03']) {
      expect(parseRange(new URLSearchParams(p), now)).toHaveProperty('error');
    }
  });
  it('하루가 끝나고 1시간 뒤부터 지난 날', () => {
    expect(isClosed('2026-12-01', at('2026-12-02', '00:59'))).toBe(false);
    expect(isClosed('2026-12-01', at('2026-12-02', '01:00'))).toBe(true);
  });
});

describe('buildHistory', () => {
  const now = at('2026-12-02', '10:00');
  const rows: Record<string, HistoryRow[]> = {
    '2026-11-30': [row('2026-11-30', '23:50', 1100), row('2026-11-30', '23:55', 1099)],
    '2026-12-01': [],
    '2026-12-02': [row('2026-12-02', '00:00', 480), row('2026-12-02', '00:00', 481), row('2026-12-02', '00:05', null)],
  };
  const source = (cached: Record<string, string> = {}) => {
    const stored: [string, string, number][] = [];
    const queried: string[][] = [];
    const src: HistorySource = {
      nowMs: now,
      cached: async (d) => cached[d],
      store: (d, lines, maxAge) => void stored.push([d, lines, maxAge]),
      query: async (dates) => {
        queried.push(dates);
        return dates.map((d) => rows[d] ?? []);
      },
    };
    return { src, stored, queried };
  };

  it('머리글, 날짜·칸 순서, 같은 칸 여러 번은 그대로, 기록 없는 날은 건너뛰어요', async () => {
    const { src } = source();
    const r = await buildHistory(range('from=2026-11-30', now), src);
    const lines = r.csv.split('\n');
    expect(lines[0]).toBe(HISTORY_COLUMNS);
    expect(lines.slice(1, -1).map((l) => l.split(',').slice(0, 3).join(','))).toEqual([
      '2026-11-30T23:50:00+09:00,2026-11-30T23:50:01+09:00,1100',
      '2026-11-30T23:55:00+09:00,2026-11-30T23:55:01+09:00,1099',
      '2026-12-02T00:00:00+09:00,2026-12-02T00:00:01+09:00,480',
      '2026-12-02T00:00:00+09:00,2026-12-02T00:00:01+09:00,481',
      '2026-12-02T00:05:00+09:00,2026-12-02T00:05:01+09:00,',
    ]);
    expect(r.csv.endsWith('\n')).toBe(true);
    expect(r.maxAge).toBe(OPEN_MAX_AGE);
  });
  it('캐시에 있는 날은 D1에 묻지 않고, 새로 읽은 날만 넣어요(지난 날 하루, 오늘 1분)', async () => {
    const { src, stored, queried } = source({ '2026-11-30': 'cached-line' });
    const r = await buildHistory(range('from=2026-11-30', now), src);
    expect(queried).toEqual([['2026-12-01', '2026-12-02']]);
    expect(stored.map(([d, , age]) => [d, age])).toEqual([
      ['2026-12-01', CLOSED_MAX_AGE],
      ['2026-12-02', OPEN_MAX_AGE],
    ]);
    expect(stored[0]![1]).toBe('');
    expect(r.csv.split('\n')[1]).toBe('cached-line');
    expect(r.hits).toBe(1);
  });
  it('모두 지난 날이면 응답도 하루 캐시', async () => {
    const { src } = source();
    expect((await buildHistory(range('from=2026-11-30&to=2026-12-01', now), src)).maxAge).toBe(CLOSED_MAX_AGE);
  });
  it('D1 결과 수가 다르면 캐시에 넣지 않고 멈춰요', async () => {
    const { src, stored } = source();
    src.query = async () => [];
    const r: HistoryRange = range('to=2026-12-01', now);
    await expect(buildHistory(r, src)).rejects.toThrow('D1 결과 수가 달라요');
    expect(stored).toEqual([]);
  });
});

// index.ts의 /api/history 연결(D1·Cache API는 가짜)
describe('/api/history', () => {
  const all = [row('2026-11-30', '23:55', 1099), row('2026-12-01', '11:20', 1774), row('2026-12-02', '00:00', 480)];
  let cache: Map<string, { body: string; cacheControl: string | null }>;
  let batches: number;
  let pending: Promise<unknown>[];
  const env = {
    DB: {
      prepare: (sql: string) => ({ bind: (from: number, to: number) => ({ sql, from, to }) }),
      batch: async (stmts: { from: number; to: number }[]) => {
        batches++;
        return stmts.map(({ from, to }) => ({ results: all.filter((r) => r.slot_ms >= from && r.slot_ms < to) }));
      },
    },
  } as unknown as Env;
  const ctx = { waitUntil: (p: Promise<unknown>) => void pending.push(p) } as unknown as ExecutionContext;
  const get = (query: string) =>
    worker.fetch(new Request(`https://example.test/api/history${query}`) as Parameters<typeof worker.fetch>[0], env, ctx);

  beforeEach(() => {
    cache = new Map();
    batches = 0;
    pending = [];
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(at('2026-12-02', '10:00'));
    vi.stubGlobal('caches', {
      default: {
        match: async (key: string) => {
          const hit = cache.get(key);
          return hit ? new Response(hit.body) : undefined;
        },
        put: async (key: string, res: Response) => {
          cache.set(key, { body: await res.text(), cacheControl: res.headers.get('cache-control') });
        },
      },
    });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('CSV로 답하고, 두 번째는 캐시에서 꺼내요', async () => {
    const first = await get('?from=2026-11-30&to=2026-12-01');
    expect(first.status).toBe(200);
    expect(first.headers.get('content-type')).toBe('text/csv; charset=utf-8');
    expect(first.headers.get('cache-control')).toBe(`public, max-age=${CLOSED_MAX_AGE}`);
    expect(first.headers.get('x-history-cache')).toBe('0/2');
    const body = await first.text();
    expect(body.split('\n').length).toBe(4); // 머리글 + 2줄 + 끝 줄바꿈
    await Promise.all(pending);
    expect([...cache.values()].map((v) => v.cacheControl)).toEqual([
      `public, max-age=${CLOSED_MAX_AGE}`,
      `public, max-age=${CLOSED_MAX_AGE}`,
    ]);

    const second = await get('?from=2026-11-30&to=2026-12-01');
    expect(second.headers.get('x-history-cache')).toBe('2/2');
    expect(await second.text()).toBe(body);
    expect(batches).toBe(1);
  });
  it('오늘이 들어가면 1분만 캐시해요', async () => {
    const res = await get('');
    expect(res.headers.get('cache-control')).toBe(`public, max-age=${OPEN_MAX_AGE}`);
    expect((await res.text()).split('\n')[1]).toMatch(/^2026-12-02T00:00:00\+09:00,.*,480,1,200,/);
  });
  it('잘못된 기간은 400', async () => {
    const res = await get('?from=2026-11-01&to=2026-12-01');
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: '한 번에 10일까지 받을 수 있어요. 기간을 나눠 주세요' });
  });
});
