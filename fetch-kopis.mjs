// KOPIS(공연예술통합전산망) 공연 시설별 통계: 올림픽공원 공연장별 하루 상연 횟수와 티켓 판매 수를 날짜마다 받는다.
// 실행: KEY_KOPIS='...' node fetch-kopis.mjs                  (기본: 2025-01-01~2025-12-31, 2026-01-09~2026-01-11)
//       KEY_KOPIS='...' node fetch-kopis.mjs 2025-12-05 2025-12-07   (기간 지정)
// 결과: kopis/daily/YYYYMMDD.xml(원본), kopis/olympicpark_daily.csv(정리본, 상연이나 판매가 있는 줄만)
// 이미 받은 날은 건너뛴다. 키는 파일이나 화면에 남기지 않는다.
import { mkdir, readFile, writeFile, rename, readdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const KEY = process.env.KEY_KOPIS;
if (!KEY) { console.error("KEY_KOPIS 환경변수가 없습니다. 예: KEY_KOPIS='...' node fetch-kopis.mjs"); process.exit(1); }
const BASE = process.env.KOPIS_URL ?? 'http://www.kopis.or.kr/openApi/restful/prfstsPrfByFct';
const ROOT = path.dirname(fileURLToPath(import.meta.url));
const DIR = path.join(ROOT, 'kopis', 'daily');
const CSV = path.join(ROOT, 'kopis', 'olympicpark_daily.csv');
const DELAY_MS = Number(process.env.DELAY_MS ?? 700);
const FACILITY = '올림픽공원';
const RANGES = process.argv.length >= 4 ? [[process.argv[2], process.argv[3]]] : [['2025-01-01', '2025-12-31'], ['2026-01-09', '2026-01-11']];

class StopError extends Error {}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ymd = (d) => d.toISOString().slice(0, 10).replace(/-/g, '');

function dayList() {
  const out = [];
  for (const [a, b] of RANGES) {
    const end = new Date(b + 'T00:00:00Z');
    for (let d = new Date(a + 'T00:00:00Z'); d <= end; d.setUTCDate(d.getUTCDate() + 1)) out.push(ymd(d));
  }
  return [...new Set(out)];
}

async function getDay(day) {
  const url = new URL(BASE);
  url.search = new URLSearchParams({ service: KEY, cpage: '1', rows: '100', stdate: day, eddate: day, sharea: '11', shprfnmfct: FACILITY }).toString();
  let last = '';
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const res = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0', Accept: 'application/xml' }, signal: AbortSignal.timeout(30000) });
      const text = await res.text();
      if (/Request Blocked/i.test(text)) throw new Error('Request Blocked');
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const code = text.match(/<returncode>\s*(\d+)\s*<\/returncode>/);
      if (code && code[1] !== '00' && code[1] !== '04') {
        const msg = text.match(/<errmsg>([^<]*)<\/errmsg>/);
        throw new StopError(`KOPIS 오류 ${code[1]} ${msg ? msg[1].trim() : ''}`.trim());
      }
      return code && code[1] === '04' ? '' : text;          // 04: 자료 없음
    } catch (e) {
      if (e instanceof StopError) throw e;
      last = e.name === 'TimeoutError' ? '30초 안에 응답 없음' : e.message;
      if (attempt < 3) await sleep(3000 * attempt);
    }
  }
  throw new Error(last);
}

const FIELDS = ['prfnmfct', 'prfnmplc', 'seatcnt', 'prfcnt', 'prfprocnt', 'prfdtcnt', 'totnmrs'];
function parse(day, xml) {
  const rows = [];
  for (const m of xml.matchAll(/<prfst>([\s\S]*?)<\/prfst>/g)) {
    const r = {};
    for (const f of FIELDS) { const v = m[1].match(new RegExp(`<${f}>([^<]*)</${f}>`)); r[f] = v ? v[1].trim() : ''; }
    if (Number(r.prfdtcnt) > 0 || Number(r.totnmrs) > 0) rows.push(r);
  }
  return rows;
}
const q = (s) => (/[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);

async function writeCsv() {
  const files = (await readdir(DIR)).filter((f) => /^\d{8}\.xml$/.test(f)).sort();
  const lines = ['date,facility,hall,seatcnt,prfcnt,prfprocnt,prfdtcnt,totnmrs'];
  for (const f of files) {
    const day = f.slice(0, 8), date = `${day.slice(0, 4)}-${day.slice(4, 6)}-${day.slice(6, 8)}`;
    for (const r of parse(day, await readFile(path.join(DIR, f), 'utf8'))) lines.push([date, r.prfnmfct, r.prfnmplc, r.seatcnt, r.prfcnt, r.prfprocnt, r.prfdtcnt, r.totnmrs].map(q).join(','));
  }
  await writeFile(CSV + '.tmp', lines.join('\n') + '\n');
  await rename(CSV + '.tmp', CSV);
  return { days: files.length, rows: lines.length - 1 };
}

await mkdir(DIR, { recursive: true });
const todo = dayList().filter((d) => !existsSync(path.join(DIR, d + '.xml')));
console.log(`받을 날짜 ${todo.length}일 (이미 받은 날은 건너뜀)`);
let ok = 0, fail = [];
try {
  for (const [i, day] of todo.entries()) {
    try {
      const xml = await getDay(day);
      const p = path.join(DIR, day + '.xml');
      await writeFile(p + '.tmp', xml);
      await rename(p + '.tmp', p);
      ok++;
      const halls = parse(day, xml).filter((r) => Number(r.prfdtcnt) > 0).map((r) => `${r.prfnmplc.replace(/\(.*$/, '').trim()} ${Number(r.totnmrs).toLocaleString()}장`);
      if (halls.length || (i + 1) % 30 === 0) console.log(`[${i + 1}/${todo.length}] ${day} ${halls.join(', ') || '공연 없음'}`);
    } catch (e) {
      if (e instanceof StopError) throw e;
      fail.push(day);
      console.log(`[${i + 1}/${todo.length}] ${day} 실패: ${e.message}`);
      if (fail.length >= 10 && ok === 0) throw new StopError('처음부터 10번 연속 실패해서 멈춥니다. 키와 네트워크를 확인하세요.');
    }
    await sleep(DELAY_MS);
  }
} catch (e) {
  console.error('멈춤: ' + e.message);
  process.exitCode = 1;
}
const s = await writeCsv();
console.log(`\n이번에 받은 날 ${ok}일, 실패 ${fail.length}일${fail.length ? ' (' + fail.join(' ') + ')' : ''}`);
console.log(`정리본: kopis/olympicpark_daily.csv (${s.days}일 파일, ${s.rows}줄)`);
if (fail.length) { console.log('같은 명령을 다시 실행하면 빠진 날만 이어서 받습니다.'); process.exitCode = 1; }
