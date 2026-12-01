// 공연일 주차 예보 Worker
// - 화면은 정적 자산이 내보내고, /api/*만 여기로 와요(wrangler.jsonc의 run_worker_first).
// - 크론(5분): 기관 실시간 주차대수를 받아 D1 samples 표에 한 줄씩 남겨요.
// - /api/now: 마지막 값을 채점과 같은 환산 A로 바꿔 돌려줘요(계산은 realtime.ts).
//   ?at=ISO를 주면 그 시각까지의 마지막 기록으로 답해요(?now= 캡처용).
// - /api/history: D1 기록을 realtime/parking.csv와 같은 열의 CSV로 내려줘요(계산은 history.ts).
//   Mac 수집기 없이도 채점할 수 있고, 누구나 같은 값을 받아 채점을 다시 해 볼 수 있어요.
// 키(KEY_REALTIME)는 secret으로만 받고, 응답·로그·D1 어디에도 남기지 않아요.
import { buildHistory, dayBounds, parseRange, type HistoryRow } from './history';
import {
  anchorFor,
  buildNow,
  floorOf,
  floorWindow,
  kstDate,
  kstIso,
  prevDate,
  resolveOffset,
  type SlotValue,
} from './realtime';

const REALTIME_URL = 'https://www.ksponco.or.kr/online/main/parkingorsApi.do';
const USER_AGENT = 'olpark-parking-worker/0.1 (personal open-data project)';
const TRACE_URL = 'https://www.cloudflare.com/cdn-cgi/trace';
const STEP_MS = 5 * 60_000;
const TIMEOUT_MS = 10_000;
const RETRY_WAIT_MS = 3_000;
const CONTEXT_TTL_MS = 10 * 60_000;

interface Sample {
  ok: boolean;
  value: number | null;
  httpStatus: number | null;
  elapsedMs: number;
  attempts: number;
  note: string;
}

interface Egress {
  colo: string | null;
  loc: string | null;
}

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

// collect-realtime.mjs의 parseParkingSum과 같은 규칙이에요.
export function parseParkingSum(text: string): number | null {
  try {
    const j: unknown = JSON.parse(text);
    const o = (Array.isArray(j) ? j[0] : j) as { parking_sum?: unknown } | null | undefined;
    if (o == null || o.parking_sum === '' || o.parking_sum == null) return null;
    const v = Number(o.parking_sum);
    return Number.isFinite(v) ? v : null;
  } catch {
    return null;
  }
}

// 오류 문구에 키가 섞여 들어가지 않게 가려요.
function redact(text: string, key: string): string {
  return text.split(key).join('***').split(encodeURIComponent(key)).join('***').replace(/[\r\n]+/g, ' ');
}

async function fetchRealtime(key: string | undefined): Promise<Sample> {
  const started = Date.now();
  if (!key) {
    return { ok: false, value: null, httpStatus: null, elapsedMs: 0, attempts: 0, note: 'KEY_REALTIME 없음' };
  }
  const url = `${REALTIME_URL}?apiKey=${encodeURIComponent(key)}`;
  let httpStatus: number | null = null;
  let note = '';
  let attempts = 0;
  for (let i = 0; i < 2; i++) {
    attempts++;
    try {
      const res = await fetch(url, {
        headers: { 'user-agent': USER_AGENT },
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      httpStatus = res.status;
      const text = await res.text();
      const value = res.ok ? parseParkingSum(text) : null;
      if (value !== null) {
        return { ok: true, value, httpStatus, elapsedMs: Date.now() - started, attempts, note: '' };
      }
      note = res.ok ? `본문 해석 실패: ${text.slice(0, 120)}` : `HTTP ${res.status}`;
    } catch (e) {
      httpStatus = null;
      const err = e as { name?: string; message?: string };
      note = err?.name === 'TimeoutError' ? '응답 시간 초과' : `요청 실패: ${err?.message ?? String(e)}`;
    }
    if (i === 0) await wait(RETRY_WAIT_MS);
  }
  return { ok: false, value: null, httpStatus, elapsedMs: Date.now() - started, attempts, note: redact(note, key) };
}

// 이 실행이 어느 데이터센터에서 돌았는지 남겨요(크론에는 request.cf가 없어서).
async function egress(): Promise<Egress> {
  try {
    const res = await fetch(TRACE_URL, { signal: AbortSignal.timeout(3_000) });
    const fields = new Map(
      (await res.text())
        .trim()
        .split('\n')
        .map((line) => {
          const i = line.indexOf('=');
          return [line.slice(0, i), line.slice(i + 1)] as const;
        }),
    );
    return { colo: fields.get('colo') ?? null, loc: fields.get('loc') ?? null };
  } catch {
    return { colo: null, loc: null };
  }
}

// 5분 칸 시작 시각(수집기와 같은 규칙: 시작 시각을 5분 단위로 내림)
const slotOf = (ms: number) => Math.floor(ms / STEP_MS) * STEP_MS;

async function record(db: D1Database, slotMs: number, fetchedAtMs: number, s: Sample, where: Egress): Promise<void> {
  await db
    .prepare(
      `INSERT INTO samples (slot_ms, slot_kst, fetched_at_ms, fetched_at_kst, source, value, ok, http_status, elapsed_ms, attempts, colo, loc, note)
       VALUES (?, ?, ?, ?, 'cron', ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(
      slotMs,
      kstIso(slotMs),
      fetchedAtMs,
      kstIso(fetchedAtMs),
      s.value,
      s.ok ? 1 : 0,
      s.httpStatus,
      s.elapsedMs,
      s.attempts,
      where.colo,
      where.loc,
      s.note || null,
    )
    .run();
}

function json(body: unknown, status = 200, cache = 'no-store'): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': cache },
  });
}

// ---------- /api/now ----------

interface Context {
  anchors: Record<string, number>;
  dayTypes: Record<string, string>;
  calibration: Record<string, number>;
  loadedAt: number;
}

let contextCache: Context | null = null;

/** 새벽 기준값(meta.json), 날짜 종류(forecast), 채점 보정값(verification)을 정적 데이터에서 읽어요. */
async function loadContext(env: Env, base: string): Promise<Context> {
  if (contextCache && Date.now() - contextCache.loadedAt < CONTEXT_TTL_MS) return contextCache;
  const get = async <T,>(name: string): Promise<T> => {
    const res = await env.ASSETS.fetch(new URL(`/data/${name}`, base));
    if (!res.ok) throw new Error(`${name}: HTTP ${res.status}`);
    return (await res.json()) as T;
  };
  const meta = await get<{
    realtime: { anchors: Record<string, number> };
    forecasts: { forecast: string; verification: string }[];
    sets?: { forecast: string; verification: string }[];
  }>('meta.json');
  const dayTypes: Record<string, string> = {};
  const calibration: Record<string, number> = {};
  // 묶음 전부(meta.sets). 옛 데이터면 meta.forecasts
  for (const set of meta.sets?.length ? meta.sets : meta.forecasts) {
    const [forecast, verification] = await Promise.all([
      get<{ days: { date: string; day_type: string }[] }>(set.forecast),
      get<{ calibration?: { days?: { date: string; offset_a: number }[] } }>(set.verification),
    ]);
    for (const d of forecast.days) dayTypes[d.date] = d.day_type;
    for (const c of verification.calibration?.days ?? []) calibration[c.date] = c.offset_a;
  }
  contextCache = { anchors: meta.realtime.anchors, dayTypes, calibration, loadedAt: Date.now() };
  return contextCache;
}

async function now(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url);
  const atParam = url.searchParams.get('at');
  const atMs = atParam ? Date.parse(atParam) : Date.now();
  if (Number.isNaN(atMs)) return json({ error: 'at은 ISO 시각이어야 해요(예: 2026-11-28T11:35:00Z)' }, 400);

  const latest = await env.DB.prepare(
    `SELECT slot_ms, fetched_at_ms, value FROM samples
     WHERE source = 'cron' AND ok = 1 AND fetched_at_ms <= ?
     ORDER BY fetched_at_ms DESC LIMIT 1`,
  )
    .bind(atMs)
    .first<{ slot_ms: number; fetched_at_ms: number; value: number }>();
  if (!latest) return json(buildNow(null, null, atMs));

  const ctx = await loadContext(env, url.origin);
  const date = kstDate(latest.slot_ms);
  const floors: Record<string, number | null> = {};
  for (const d of [date, prevDate(date)]) {
    if (ctx.calibration[d] !== undefined) continue;
    const [from, to] = floorWindow(d);
    // 그 시각(at)까지 받은 값만 세요. 지난 시각을 물어도 그때 화면과 같은 보정값이 나와요.
    const rows = await env.DB.prepare(
      `SELECT slot_ms, value FROM samples
       WHERE source = 'cron' AND ok = 1 AND slot_ms >= ? AND slot_ms < ? AND fetched_at_ms <= ?
       ORDER BY fetched_at_ms`,
    )
      .bind(from, to, atMs)
      .all<SlotValue>();
    floors[d] = floorOf(rows.results, d).floor;
  }
  const offset = resolveOffset(date, {
    calibration: ctx.calibration,
    floors,
    anchorOf: (d) => anchorFor(d, ctx.anchors, ctx.dayTypes),
  });
  // 지난 시각(?at=)은 바뀌지 않으니 길게, 지금 값은 1분만 캐시해요.
  return json(buildNow(latest, offset, atMs), 200, atParam ? 'public, max-age=3600' : 'public, max-age=60');
}

// ---------- /api/history ----------

// 칸·받은 순서대로(수집기 파일과 같은 순서). (source, slot_ms) 색인을 타요.
const HISTORY_SQL = `SELECT slot_kst, fetched_at_kst, value, ok, http_status, elapsed_ms, attempts, note FROM samples
  WHERE source = 'cron' AND slot_ms >= ? AND slot_ms < ?
  ORDER BY slot_ms, fetched_at_ms, id`;

/** 날짜별 캐시 키. 줄 모양을 바꾸면 v를 올려요(지난 날은 하루 동안 캐시에 남아요) */
const historyKey = (origin: string, date: string) => `${origin}/api/history/day/${date}?v=1`;

async function history(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
  const url = new URL(request.url);
  const nowMs = Date.now();
  const range = parseRange(url.searchParams, nowMs);
  if ('error' in range) return json({ error: range.error }, 400);
  const cache = caches.default;
  const result = await buildHistory(range, {
    nowMs,
    async cached(date) {
      try {
        const hit = await cache.match(historyKey(url.origin, date));
        return hit ? await hit.text() : undefined;
      } catch {
        return undefined; // 캐시를 못 읽으면 D1에서 읽어요
      }
    },
    store(date, lines, maxAge) {
      const res = new Response(lines, { headers: { 'cache-control': `public, max-age=${maxAge}` } });
      ctx.waitUntil(cache.put(historyKey(url.origin, date), res).catch(() => undefined));
    },
    async query(dates) {
      const stmt = env.DB.prepare(HISTORY_SQL);
      const results = await env.DB.batch<HistoryRow>(dates.map((d) => stmt.bind(...dayBounds(d))));
      return results.map((r) => r.results);
    },
  });
  return new Response(result.csv, {
    headers: {
      'content-type': 'text/csv; charset=utf-8',
      'content-disposition': `inline; filename="parking_${range.from}_${range.to}.csv"`,
      'cache-control': `public, max-age=${result.maxAge}`,
      // 캐시에서 꺼낸 날 / 물은 날(배포 뒤 캐시가 도는지 확인용)
      'x-history-cache': `${result.hits}/${range.days.length}`,
    },
  });
}

export default {
  async fetch(request, env, ctx) {
    const { pathname } = new URL(request.url);
    if (pathname === '/api/now') {
      try {
        return await now(request, env);
      } catch (e) {
        console.error(JSON.stringify({ kind: 'now', error: String(e) }));
        return json(buildNow(null, null, Date.now()), 500);
      }
    }
    if (pathname === '/api/history') {
      try {
        return await history(request, env, ctx);
      } catch (e) {
        console.error(JSON.stringify({ kind: 'history', error: String(e) }));
        return json({ error: 'history_failed' }, 500);
      }
    }
    if (pathname.startsWith('/api/')) return json({ error: 'not_found' }, 404);
    return new Response('Not found', { status: 404 });
  },

  async scheduled(controller, env) {
    const [s, where] = await Promise.all([fetchRealtime(env.KEY_REALTIME), egress()]);
    const fetchedAt = Date.now();
    let stored = true;
    try {
      await record(env.DB, slotOf(controller.scheduledTime), fetchedAt, s, where);
    } catch (e) {
      stored = false;
      console.error(JSON.stringify({ kind: 'cron', error: 'D1 기록 실패', detail: String(e) }));
    }
    console.log(
      JSON.stringify({
        kind: 'cron',
        cron: controller.cron,
        fetched_at_kst: kstIso(fetchedAt),
        ok: s.ok,
        value: s.value,
        http_status: s.httpStatus,
        elapsed_ms: s.elapsedMs,
        attempts: s.attempts,
        colo: where.colo,
        loc: where.loc,
        note: s.note,
        stored,
      }),
    );
  },
} satisfies ExportedHandler<Env>;
