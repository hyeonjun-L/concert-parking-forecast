// '지금'은 항상 한국 시간(Asia/Seoul, UTC+9, 서머타임 없음)으로 다뤄요. 브라우저 시간대와 상관없어요.

const KST_OFFSET_MS = 9 * 3_600_000;
const NOW_PARAM = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/;

export interface KstParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  /** 0 = 일요일 */
  weekday: number;
}

export function kstParts(ms: number): KstParts {
  const d = new Date(ms + KST_OFFSET_MS);
  return {
    year: d.getUTCFullYear(),
    month: d.getUTCMonth() + 1,
    day: d.getUTCDate(),
    hour: d.getUTCHours(),
    minute: d.getUTCMinutes(),
    weekday: d.getUTCDay(),
  };
}

const pad = (n: number) => String(n).padStart(2, '0');

/** 'YYYY-MM-DD HH:MM' */
export function formatKst(ms: number): string {
  const p = kstParts(ms);
  return `${p.year}-${pad(p.month)}-${pad(p.day)} ${pad(p.hour)}:${pad(p.minute)}`;
}

/** 'HH:MM' */
export function formatKstClock(ms: number): string {
  const p = kstParts(ms);
  return `${pad(p.hour)}:${pad(p.minute)}`;
}

export type NowParam = { ms: number } | { error: string } | null;

/** ?now=2026-11-28T14:00 (한국 시각으로 읽어요). 없으면 null */
export function parseNowParam(value: string | null): NowParam {
  if (value == null || value.trim() === '') return null;
  const m = NOW_PARAM.exec(value.trim());
  if (!m) return { error: `?now= 형식이 달라요: "${value}" (예: 2026-11-28T14:00)` };
  const [y, mo, d, h, mi, s] = m.slice(1).map((x) => (x === undefined ? 0 : Number(x))) as [
    number,
    number,
    number,
    number,
    number,
    number,
  ];
  const ms = Date.UTC(y, mo - 1, d, h, mi, s) - KST_OFFSET_MS;
  const back = kstParts(ms);
  // 2026-02-30T25:00처럼 넘치는 값은 Date가 알아서 넘겨 버리니 되돌려 비교해요.
  if (back.year !== y || back.month !== mo || back.day !== d || back.hour !== h || back.minute !== mi || s > 59) {
    return { error: `?now= 날짜나 시각이 맞지 않아요: "${value}"` };
  }
  return { ms };
}
