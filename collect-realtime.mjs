// 올림픽공원 실시간 주차대수 수집기
//
// 하는 일
//   1) 실시간 주차대수(동2·남2·북2문 합계)를 5분마다 realtime/parking.csv 에 한 줄씩 저장합니다.
//      실패한 회차도 빈 값으로 기록해서 공백이 보이게 합니다.
//   2) 기관의 '주차장 예상 이용률 서비스' 페이지를 1시간마다 저장합니다.
//      (나중에 "기관 예상값 / 우리 예보 / 실제"를 비교하기 위한 것. 끄려면 FORECAST=0)
//
// 한 번만 받아 보기(동작 확인용):
//   KEY_REALTIME='...' node collect-realtime.mjs --once
//
// 계속 실행(터미널을 닫아도 유지, 맥이 쉬는 상태로 들어가지 않게):
//   cd ~/Developer/공공데이터공모
//   KEY_REALTIME='...' nohup caffeinate -i node collect-realtime.mjs >> realtime-collect.log 2>&1 &
//
// 확인:  tail -n 5 realtime/parking.csv
// 종료:  kill $(cat realtime/collector.pid)
//
// 저장 파일
//   realtime/parking.csv              5분마다 한 줄
//   realtime/kspo_forecast.csv        기관 예상 이용률 (1시간마다, 날짜·시간대별 한 줄)
//   realtime/forecast_html/*.html     위 페이지 원문
//   realtime/collector.pid            실행 중인 프로세스 번호 (중복 실행 방지)
//
// 환경변수(필수): KEY_REALTIME = 실시간 주차현황 apiKey (기관 공공데이터 안내에 공개된 값. 주소 전체를 바꾸려면 REALTIME_URL)
// 환경변수(선택): INTERVAL_MIN=5  FORECAST=1  FORECAST_EVERY_MIN=60  TIMEOUT_MS=20000  OUT_DIR=...
import { appendFile, mkdir, writeFile } from 'node:fs/promises';
import { existsSync, readFileSync, writeFileSync, unlinkSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const OUT = process.env.OUT_DIR ?? path.join(HERE, 'realtime');
// 실시간 주차현황 호출 주소. apiKey는 기관 공공데이터 안내에 공개된 값이지만 저장소에 두지 않고 환경변수로 받습니다.
const REALTIME_KEY = process.env.KEY_REALTIME;
const REALTIME_URL =
  process.env.REALTIME_URL ??
  (REALTIME_KEY
    ? `https://www.ksponco.or.kr/online/main/parkingorsApi.do?apiKey=${encodeURIComponent(REALTIME_KEY)}`
    : '');
if (!REALTIME_URL) {
  console.error("KEY_REALTIME 환경변수가 없습니다. 예: KEY_REALTIME='...' node collect-realtime.mjs");
  console.error('값은 기관 공공데이터 안내(실시간 주차현황)에 공개된 apiKey입니다.');
  process.exit(1);
}
const FORECAST_URL = process.env.FORECAST_URL ?? 'https://www.ksponco.or.kr/online/main/parking.do';
const STEP = Math.round(Number(process.env.INTERVAL_MIN ?? 5) * 60000);
const FORECAST_ON = (process.env.FORECAST ?? '1') !== '0';
const FORECAST_STEP = Math.round(Number(process.env.FORECAST_EVERY_MIN ?? 60) * 60000);
const TIMEOUT = Number(process.env.TIMEOUT_MS ?? 20000);
const RETRY_WAITS = (process.env.RETRY_MS ?? '5000,15000').split(',').map(Number).filter((n) => n >= 0);
const UA = 'olpark-parking-collector/0.1 (personal open-data project)';
const ONCE = process.argv.includes('--once');

const PARKING_CSV = path.join(OUT, 'parking.csv');
const FORECAST_CSV = path.join(OUT, 'kspo_forecast.csv');
const HTML_DIR = path.join(OUT, 'forecast_html');
const PID_FILE = path.join(OUT, 'collector.pid');

const sleep = (ms) => new Promise((r) => setTimeout(r, Math.max(0, ms)));
// 시스템 시간대와 상관없이 한국 시간으로 표기
const kst = (ms) => new Date(ms + 9 * 3600000).toISOString().replace(/\.\d{3}Z$/, '+09:00');
const log = (msg) => console.log(`[${kst(Date.now())}] ${msg}`);
const csv = (s) => {
  const t = String(s ?? '').replace(/[\r\n]+/g, ' ').slice(0, 200);
  return /[",]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
};

async function request(url, { method = 'GET', body, headers = {} } = {}) {
  const res = await fetch(url, {
    method,
    body,
    headers: { 'user-agent': UA, ...headers },
    signal: AbortSignal.timeout(TIMEOUT),
  });
  const buf = Buffer.from(await res.arrayBuffer());
  return { ok: res.ok, status: res.status, buf };
}

async function appendWithHeader(file, header, lines) {
  if (!existsSync(file)) await writeFile(file, header + '\n');
  await appendFile(file, lines.join('\n') + '\n');
}

function parseParkingSum(text) {
  try {
    const j = JSON.parse(text);
    const o = Array.isArray(j) ? j[0] : j;
    if (o == null || o.parking_sum === '' || o.parking_sum == null) return null;
    const v = Number(o.parking_sum);
    return Number.isFinite(v) ? v : null;
  } catch {
    return null;
  }
}

// 실시간 주차대수 한 번 수집. 절대 예외를 밖으로 던지지 않고, 이번 회차의 시작 시각(구간)을 돌려준다.
async function sample() {
  const started = Date.now();
  const slot = Math.floor(started / STEP) * STEP;
  let value = null;
  let status = 0;
  let note = '';
  let attempts = 0;
  try {
    for (let i = 0; i <= RETRY_WAITS.length; i++) {
      attempts++;
      try {
        const r = await request(REALTIME_URL);
        status = r.status;
        const text = r.buf.toString('utf8');
        value = r.ok ? parseParkingSum(text) : null;
        if (value !== null) { note = ''; break; }
        note = r.ok ? `본문 해석 실패: ${text.slice(0, 120)}` : `HTTP ${r.status}`;
      } catch (e) {
        status = 0;
        note = e?.name === 'TimeoutError' ? '응답 시간 초과' : `요청 실패: ${e?.cause?.code ?? e?.message ?? e}`;
      }
      if (i < RETRY_WAITS.length) await sleep(RETRY_WAITS[i]);
    }
    const now = Date.now();
    await appendWithHeader(
      PARKING_CSV,
      'slot_kst,fetched_at_kst,parking_sum,ok,http_status,elapsed_ms,attempts,note',
      [[kst(slot), kst(now), value ?? '', value !== null ? 1 : 0, status, now - started, attempts, csv(note)].join(',')],
    );
    log(value !== null ? `주차대수 ${value.toLocaleString('en-US')}대` : `수집 실패 (${note})`);
  } catch (e) {
    log(`기록 중 오류: ${e?.message ?? e}`);
  }
  return slot;
}

function parseForecast(html) {
  const rows = [];
  const re = /<th[^>]*>\s*(\d{4}-\d{2}-\d{2})(?:&nbsp;|\s)+(\d{2}:\d{2})(?::\d{2})?\s*<\/th>[\s\S]*?<td[^>]*>\s*([\d.]+)\s*%\s*<\/td>/g;
  for (const m of html.matchAll(re)) rows.push({ date: m[1], time: m[2], percent: Number(m[3]) });
  const shown = html.match(/실시간 주차대수[\s\S]{0,200}?<strong[^>]*>\s*([\d,]+)\s*대/);
  const cap = html.match(/\/\s*([\d,]+)\s*대\s*가능/);
  const num = (m) => (m ? Number(m[1].replace(/,/g, '')) : '');
  return { rows, shown: num(shown), capacity: num(cap) };
}

// 기관 '예상 이용률 서비스' 페이지 저장. 실패해도 수집기는 계속 돈다.
async function snapshotForecast() {
  try {
    const now = Date.now();
    const stamp = kst(now).slice(0, 16).replace(/[-:]/g, '').replace('T', '-');
    const first = await request(FORECAST_URL);
    if (!first.ok) throw new Error(`HTTP ${first.status}`);
    const firstHtml = first.buf.toString('utf8');
    const dates = [...new Set([...firstHtml.matchAll(/<option[^>]*value="(\d{4}-\d{2}-\d{2})"/g)].map((m) => m[1]))];
    const pages = [{ date: dates[0] ?? 'default', buf: first.buf, html: firstHtml }];
    for (const d of dates.slice(1)) {
      await sleep(2000);
      const r = await request(FORECAST_URL, {
        method: 'POST',
        headers: { 'content-type': 'application/x-www-form-urlencoded' },
        body: `selectdate=${encodeURIComponent(d)}`,
      });
      if (r.ok) pages.push({ date: d, buf: r.buf, html: r.buf.toString('utf8') });
      else log(`예상 이용률 ${d} 페이지 실패: HTTP ${r.status}`);
    }
    await mkdir(HTML_DIR, { recursive: true });
    const lines = [];
    for (const p of pages) {
      await writeFile(path.join(HTML_DIR, `${stamp}_${p.date}.html`), p.buf);
      const f = parseForecast(p.html);
      for (const row of f.rows) {
        lines.push([kst(now), p.date, `${row.date}T${row.time}:00+09:00`, row.percent, f.shown, f.capacity].join(','));
      }
    }
    if (lines.length) {
      await appendWithHeader(
        FORECAST_CSV,
        'captured_at_kst,requested_date,target_kst,percent,realtime_shown,capacity_shown',
        lines,
      );
    }
    log(`기관 예상 이용률 저장: ${pages.length}개 날짜, ${lines.length}행`);
  } catch (e) {
    log(`기관 예상 이용률 저장 실패: ${e?.name === 'TimeoutError' ? '응답 시간 초과' : e?.message ?? e}`);
  }
}

function isAlive(pid) {
  try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; }
}

function lock() {
  if (existsSync(PID_FILE)) {
    const old = Number(readFileSync(PID_FILE, 'utf8').trim());
    if (old && old !== process.pid && isAlive(old)) {
      console.error(`이미 실행 중입니다 (PID ${old}). 종료하려면: kill ${old}`);
      process.exit(1);
    }
  }
  writeFileSync(PID_FILE, String(process.pid));
  const release = () => {
    try { if (readFileSync(PID_FILE, 'utf8').trim() === String(process.pid)) unlinkSync(PID_FILE); } catch {}
  };
  process.on('exit', release);
  for (const sig of ['SIGINT', 'SIGTERM', 'SIGHUP']) {
    process.on(sig, () => { log(`${sig} 수신, 종료합니다`); process.exit(0); });
  }
}

// 예기치 못한 오류가 나도 수집을 멈추지 않는다
process.on('uncaughtException', (e) => log(`예외: ${e?.stack ?? e}`));
process.on('unhandledRejection', (e) => log(`처리되지 않은 오류: ${e?.stack ?? e}`));

await mkdir(OUT, { recursive: true });

if (ONCE) {
  await sample();
  if (FORECAST_ON) await snapshotForecast();
  process.exit(0);
}

lock();
log(`수집 시작: ${STEP / 60000}분 간격, 저장 위치 ${OUT}${FORECAST_ON ? `, 기관 예상 이용률 ${FORECAST_STEP / 60000}분마다` : ''}`);

let lastSlot = await sample();
let lastForecastSlot = -1;
if (FORECAST_ON) { await snapshotForecast(); lastForecastSlot = lastSlot; }

for (;;) {
  let next = lastSlot + STEP;
  const now = Date.now();
  if (next < now - STEP) next = Math.floor(now / STEP) * STEP; // 오래 멈췄다 깨어난 경우 지금 구간으로 건너뜀
  if (next > now) await sleep(next - now + 200);
  lastSlot = await sample();
  if (FORECAST_ON && Math.floor(lastSlot / FORECAST_STEP) !== Math.floor(lastForecastSlot / FORECAST_STEP)) {
    await snapshotForecast();
    lastForecastSlot = lastSlot;
  }
}
