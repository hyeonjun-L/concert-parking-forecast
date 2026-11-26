// 올림픽공원 2025 입출차정보(전체구역) 수집 스크립트 (3판: 호출을 아끼는 방식)
//
// 사용법:  KEY_INOUT='서비스키' node fetch-inout.mjs
//
// 배경: 이 API는 뒤쪽 페이지일수록 응답이 느려서, 서버가 바쁘면 60초 제한에 걸려 504를 돌려준다.
// 그래서 이렇게 동작한다.
//   - 한 페이지(10,000건)는 한 번만 시도하고, 실패하면 바로 다음 페이지로 넘어간다. (예전처럼 6번씩 두드리지 않음)
//   - 실패한 페이지는 5,000건·2,500건으로 나눠 받아 본다. 나눠도 소용없으면 그만둔다.
//   - 연속으로 실패하면 서버가 바쁜 것으로 보고 한동안 쉰다.
//   - 한 바퀴가 끝나면 쉬었다가, 빠진 페이지만 다시 돈다.
//   - 하루 호출 한도(개발 계정 1,000건)를 넘지 않게 MAX_CALLS(기본 600)에서 멈춘다.
// 이미 받은 페이지는 건너뛰므로 언제든 다시 실행하면 이어서 받는다. 켜 두고 다른 일을 해도 된다.
//
// 저장: raw/inout_p0001.json … (10,000건 단위). 나눠 받은 조각은 raw/parts/ 에 두었다가 다 모이면 합친다.
// 환경변수(선택): MAX_CALLS=600  MAX_ROUNDS=6  MAX_HOURS=12  DELAY_MS=8000
import { mkdir, readFile, writeFile, rename, readdir, rm } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const KEY = process.env.KEY_INOUT;
if (!KEY) {
  console.error("KEY_INOUT 환경변수가 없습니다. 예: KEY_INOUT='...' node fetch-inout.mjs");
  process.exit(1);
}

const num = (name, def) => Number(process.env[name] ?? def);
const BASE = process.env.INOUT_URL ?? 'https://api.kcisa.kr/openapi/API_CPM_008/request';
const OUT = process.env.RAW_DIR ?? path.join(path.dirname(fileURLToPath(import.meta.url)), 'raw');
const PARTS = path.join(OUT, 'parts');
const BLOCK = 10000;               // 저장 단위(한 페이지)
const SPLIT_SIZES = [5000, 2500];  // 실패했을 때 나눠 받는 크기
const DELAY_MS = num('DELAY_MS', 8000);            // 호출 사이 대기
const TIMEOUT_MS = num('TIMEOUT_MS', 70000);       // 서버가 60초에 504를 주므로 조금 더 기다림
const WAIT_429_MS = num('WAIT_429_MS', 20000);     // "너무 잦다"는 응답 뒤 대기
const MAX_CALLS = num('MAX_CALLS', 600);           // 이번 실행에서 쓸 호출 수
const MAX_ROUNDS = num('MAX_ROUNDS', 6);           // 빠진 페이지를 도는 횟수
const MAX_HOURS = num('MAX_HOURS', 12);            // 이 시간이 지나면 멈춤
const ROUND_PAUSE_MS = num('ROUND_PAUSE_MS', 600000);  // 바퀴 사이 휴식 (10분)
const COOL_AFTER = num('COOL_AFTER', 8);           // 연속 실패가 이만큼 쌓이면
const COOL_MS = num('COOL_MS', 900000);            // 이만큼 쉰다 (15분)

const startedAt = Date.now();
const sleep = (ms) => new Promise((r) => setTimeout(r, Math.max(0, ms)));
const hhmm = () => new Date(Date.now() + 9 * 3600000).toISOString().slice(11, 16);
const log = (m) => console.log(`[${hhmm()}] ${m}`);
const pad = (p) => String(p).padStart(4, '0');
const pageFile = (p) => path.join(OUT, `inout_p${pad(p)}.json`);
const partFile = (p, off, size) => path.join(PARTS, `p${pad(p)}_o${off}_s${size}.json`);

class StopError extends Error {}

let calls = 0;
let total = 0;
let consecutiveFails = 0;
let deepestOk = 0;
let quickErrors = 0;
const stats = {}; // 크기별 { ok, fail, ms: [], recent: [] }
const stat = (size) => (stats[size] ??= { ok: 0, fail: 0, ms: [], recent: [] });

function record(size, ok, ms) {
  const s = stat(size);
  ok ? (s.ok++, s.ms.push(ms)) : s.fail++;
  s.recent.push(ok ? 1 : 0);
  if (s.recent.length > 8) s.recent.shift();
  consecutiveFails = ok ? 0 : consecutiveFails + 1;
}
const recentRate = (size) => {
  const r = stat(size).recent;
  return r.length ? r.reduce((a, b) => a + b, 0) / r.length : null;
};

// 호출 한 번. 성공하면 { ok:true, items, text, total, ms }, 실패하면 { ok:false, reason, ms }
async function call(numOfRows, pageNo) {
  const url = `${BASE}?serviceKey=${encodeURIComponent(KEY)}&numOfRows=${numOfRows}&pageNo=${pageNo}`;
  for (let wait429 = 0; ; wait429++) {
    if (calls >= MAX_CALLS) throw new StopError(`이번 실행의 호출 한도(${MAX_CALLS}회)에 도달했습니다.`);
    if (Date.now() - startedAt > MAX_HOURS * 3600000) throw new StopError(`${MAX_HOURS}시간이 지나 멈춥니다.`);
    calls++;
    const t0 = Date.now();
    try {
      const res = await fetch(url, { headers: { accept: 'application/json' }, signal: AbortSignal.timeout(TIMEOUT_MS) });
      const text = await res.text();
      const ms = Date.now() - t0;
      if (res.status === 429) {
        if (wait429 >= 2) return { ok: false, reason: 'HTTP 429', ms };
        await sleep(WAIT_429_MS);
        continue;
      }
      if (!res.ok) return { ok: false, reason: `HTTP ${res.status}`, ms };
      let json;
      try { json = JSON.parse(text); } catch { return { ok: false, reason: '응답 해석 실패', ms }; }
      const code = json?.response?.header?.resultCode;
      if (code !== '0000') {
        // 점검·일시 오류일 수도, 한도 초과·키 오류일 수도 있다. 곧바로 같은 오류가 반복되면 멈춘다.
        const reason = `resultCode ${code} ${json?.response?.header?.resultMsg ?? ''}`.trim();
        quickErrors = ms < 5000 ? quickErrors + 1 : 0;
        if (quickErrors >= 5) throw new StopError(`서버가 같은 오류를 계속 돌려줍니다: ${reason}`);
        return { ok: false, reason, ms };
      }
      quickErrors = 0;
      const body = json.response.body ?? {};
      const raw = body.items?.item ?? [];
      const items = Array.isArray(raw) ? raw : [raw];
      return { ok: true, items, text, total: Number(body.totalCount), ms };
    } catch (e) {
      if (e instanceof StopError) throw e;
      const ms = Date.now() - t0;
      return { ok: false, reason: e?.name === 'TimeoutError' ? '응답 시간 초과' : `요청 실패(${e?.cause?.code ?? e?.message ?? e})`, ms };
    }
  }
}

// 페이지 p 안에서 off 위치부터 size건을 요청했을 때 와야 하는 건수
const expectedRows = (p, off, size) => Math.max(0, Math.min(total, (p - 1) * BLOCK + off + size) - ((p - 1) * BLOCK + off));

const complete = new Set();
async function isComplete(p) {
  if (complete.has(p)) return true;
  if (!existsSync(pageFile(p))) return false;
  try {
    const j = JSON.parse(await readFile(pageFile(p), 'utf8'));
    const raw = j?.response?.body?.items?.item ?? [];
    const n = Array.isArray(raw) ? raw.length : 1;
    if (n === expectedRows(p, 0, BLOCK)) { complete.add(p); return true; }
  } catch {}
  return false;
}

async function writeAtomic(file, text) {
  await writeFile(file + '.tmp', text);
  await rename(file + '.tmp', file);
}

async function listParts(p) {
  if (!existsSync(PARTS)) return [];
  const re = new RegExp(`^p${pad(p)}_o(\\d+)_s(\\d+)\\.json$`);
  return (await readdir(PARTS)).map((f) => f.match(re)).filter(Boolean).map((m) => ({ off: Number(m[1]), size: Number(m[2]) }));
}

// 조각이 페이지 전체를 빈틈없이 덮으면 한 파일로 합친다
async function tryAssemble(p) {
  const parts = await listParts(p);
  const need = expectedRows(p, 0, BLOCK);
  const chosen = [];
  let pos = 0;
  while (pos < need) {
    const next = parts.filter((x) => x.off === pos).sort((a, b) => b.size - a.size)[0];
    if (!next) return false;
    chosen.push(next);
    pos += next.size;
  }
  const items = [];
  for (const c of chosen) {
    const j = JSON.parse(await readFile(partFile(p, c.off, c.size), 'utf8'));
    const raw = j?.response?.body?.items?.item ?? [];
    items.push(...(Array.isArray(raw) ? raw : [raw]));
  }
  const ids = new Set(items.map((x) => x.LOCAL_ID));
  if (items.length !== need || ids.size !== items.length) {
    log(`p${p}: 조각을 합쳤더니 건수가 맞지 않아 버립니다 (${items.length}건, 고유 ${ids.size}건, 예상 ${need}건)`);
    for (const c of parts) await rm(partFile(p, c.off, c.size), { force: true });
    return false;
  }
  const merged = {
    response: {
      header: { resultCode: '0000', resultMsg: 'OK' },
      body: { numOfRows: String(BLOCK), pageNo: String(p), totalCount: String(total), items: { item: items } },
    },
  };
  await writeAtomic(pageFile(p), JSON.stringify(merged));
  for (const c of parts) await rm(partFile(p, c.off, c.size), { force: true });
  complete.add(p);
  return true;
}

// 나눠 받기가 저장된 페이지와 어긋나지 않는지 한 번 확인한다 (앞쪽 페이지라 빠르다)
let splitAllowed = true;
let alignmentChecked = false;
async function checkAlignment() {
  alignmentChecked = true;
  if (!(await isComplete(1))) return;
  const size = SPLIT_SIZES[0];
  const r = await call(size, 2); // 1페이지의 뒤쪽 절반과 같아야 한다
  if (!r.ok) return; // 확인을 못 했으면 그대로 진행하고, 합칠 때 건수·중복으로 다시 거른다
  const saved = JSON.parse(await readFile(pageFile(1), 'utf8')).response.body.items.item;
  const same = r.items.length === size && r.items.every((x, i) => x.LOCAL_ID === saved[size + i]?.LOCAL_ID);
  if (!same) {
    splitAllowed = false;
    log('나눠 받은 결과가 저장된 페이지와 순서가 달라서, 나눠 받기는 쓰지 않습니다.');
  }
}

// parts 가 [off, off+len) 구간(와야 하는 건수까지)을 빈틈없이 덮는지
function covered(parts, p, off, len) {
  const end = off + Math.min(len, expectedRows(p, off, len));
  let pos = off;
  while (pos < end) {
    const next = parts.filter((x) => x.off === pos && x.off + x.size <= off + len).sort((a, b) => b.size - a.size)[0];
    if (!next) return false;
    pos += next.size;
  }
  return true;
}

async function fetchParts(p, start, len, level) {
  const size = SPLIT_SIZES[level];
  for (let off = start; off < start + len; off += size) {
    const exp = expectedRows(p, off, size);
    if (exp === 0) continue;
    if (covered(await listParts(p), p, off, size)) continue;
    await sleep(DELAY_MS);
    const pageNo = ((p - 1) * BLOCK + off) / size + 1;
    const r = await call(size, pageNo);
    const ok = r.ok && r.items.length === exp;
    record(size, ok, r.ms);
    log(`  p${p} 조각 ${size}건(위치 ${off}) ${ok ? '저장' : `실패: ${r.ok ? `건수 불일치 ${r.items.length}건` : r.reason}`} (${(r.ms / 1000).toFixed(0)}초)`);
    if (ok) {
      await mkdir(PARTS, { recursive: true });
      await writeAtomic(partFile(p, off, size), r.text);
    } else if (level + 1 < SPLIT_SIZES.length && splitStillWorth()) {
      await fetchParts(p, off, size, level + 1);
    }
  }
}

// 나눠 받기를 충분히 해 봤는데도 거의 안 되면 호출만 낭비이므로 그만둔다
function splitStillWorth() {
  if (!splitAllowed) return false;
  const tries = SPLIT_SIZES.flatMap((s) => stat(s).recent);
  if (tries.length >= 6 && tries.reduce((a, b) => a + b, 0) / tries.length <= 0.2) {
    splitAllowed = false;
    log('나눠 받아도 거의 실패해서, 이번 바퀴에서는 나눠 받기를 그만둡니다.');
    return false;
  }
  return true;
}

// 10,000건 요청이 계속 실패하고 나눠 받기는 잘 되면, 처음부터 나눠 받는다
function startWithSplit() {
  const full = stat(BLOCK).recent;
  const half = recentRate(SPLIT_SIZES[0]);
  return splitAllowed && full.length >= 4 && full.slice(-4).every((x) => x === 0) && half !== null && stat(SPLIT_SIZES[0]).recent.length >= 4 && half >= 0.6;
}

async function fetchPage(p) {
  if ((await listParts(p)).length && (await tryAssemble(p))) return true;
  if (!startWithSplit()) {
    const r = await call(BLOCK, p);
    const ok = r.ok && r.items.length === expectedRows(p, 0, BLOCK);
    record(BLOCK, ok, r.ms);
    if (ok) {
      await writeAtomic(pageFile(p), r.text);
      complete.add(p);
      for (const c of await listParts(p)) await rm(partFile(p, c.off, c.size), { force: true }); // 예전에 받아 둔 조각 정리
      log(`p${p} 저장 (${(r.ms / 1000).toFixed(0)}초)`);
      return true;
    }
    log(`p${p} 실패: ${r.ok ? `건수 불일치 ${r.items.length}건` : r.reason} (${(r.ms / 1000).toFixed(0)}초)`);
  }
  if (!splitStillWorth()) return false;
  if (!alignmentChecked) {
    await sleep(DELAY_MS);
    await checkAlignment();
    if (!splitAllowed) return false;
  }
  await fetchParts(p, 0, BLOCK, 0);
  const done = await tryAssemble(p);
  log(done ? `p${p} 저장 (나눠 받음)` : `p${p} 나눠 받기도 일부 실패 (받은 조각은 보관)`);
  return done;
}

async function missingPages(pages) {
  const out = [];
  for (let p = 1; p <= pages; p++) if (!(await isComplete(p))) out.push(p);
  return out;
}

function summary(pages, missing) {
  const med = (a) => (a.length ? [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)] : null);
  console.log('--- 요약 ---');
  console.log(`받은 페이지 ${pages - missing.length}/${pages}, 호출 ${calls}회, 가장 뒤쪽 성공 p${deepestOk || '-'}`);
  for (const size of [BLOCK, ...SPLIT_SIZES]) {
    const s = stats[size];
    if (!s) continue;
    const m = med(s.ms);
    console.log(`  ${size}건 요청: 성공 ${s.ok}회, 실패 ${s.fail}회${m ? `, 성공 응답 중앙값 ${(m / 1000).toFixed(0)}초, 최대 ${(Math.max(...s.ms) / 1000).toFixed(0)}초` : ''}`);
  }
  if (missing.length) console.log(`못 받은 페이지 ${missing.length}개: ${missing.join(', ')}`);
}

await mkdir(OUT, { recursive: true });

// 전체 건수: 받아 둔 1페이지에서 읽고, 없으면 새로 받는다
if (existsSync(pageFile(1))) {
  total = Number(JSON.parse(await readFile(pageFile(1), 'utf8')).response.body.totalCount);
} else {
  const r = await call(BLOCK, 1);
  if (!r.ok) { console.error(`1페이지를 받지 못했습니다: ${r.reason}`); process.exit(1); }
  total = r.total;
  await writeAtomic(pageFile(1), r.text);
}
const pages = Math.ceil(total / BLOCK);
console.log(`전체 ${total.toLocaleString()}건, ${pages}페이지 (3판: 페이지당 한 번만 시도, 호출 한도 ${MAX_CALLS}회)`);

let missing = await missingPages(pages);
try {
  for (let round = 1; round <= MAX_ROUNDS && missing.length; round++) {
    log(`${round}바퀴: 받을 페이지 ${missing.length}개 (p${missing[0]}~p${missing.at(-1)})`);
    splitAllowed = true; // 바퀴마다 나눠 받기를 다시 허용하고, 지난 바퀴의 성적은 잊는다
    for (const size of SPLIT_SIZES) stat(size).recent.length = 0;
    let saved = 0;
    for (const p of missing) {
      await sleep(DELAY_MS);
      if (await fetchPage(p)) { saved++; deepestOk = Math.max(deepestOk, p); }
      if (consecutiveFails >= COOL_AFTER) {
        log(`연속 ${consecutiveFails}번 실패. 서버가 바쁜 것으로 보고 ${Math.round(COOL_MS / 60000)}분 쉽니다. (호출 ${calls}회)`);
        consecutiveFails = 0;
        await sleep(COOL_MS);
      }
    }
    missing = await missingPages(pages);
    log(`${round}바퀴 끝: 이번에 ${saved}개 저장, 남은 페이지 ${missing.length}개, 호출 ${calls}회`);
    if (missing.length && round < MAX_ROUNDS) await sleep(ROUND_PAUSE_MS);
  }
} catch (e) {
  if (!(e instanceof StopError)) throw e;
  log(e.message);
  missing = await missingPages(pages);
}

summary(pages, missing);
if (!missing.length) console.log(`완료: ${total.toLocaleString()}건`);
else console.log('나중에 같은 명령을 다시 실행하면 빠진 페이지만 이어서 받습니다.');
process.exit(missing.length ? 1 : 0);
