// 표기만 바꿔요. 값을 새로 계산하지 않아요.

const countFormat = new Intl.NumberFormat('ko-KR');

/** 2525 → '2,525' */
export function formatCount(n: number): string {
  return countFormat.format(n);
}

/** (2150, 2900) → '2,150~2,900' */
export function formatRange(lo: number, hi: number): string {
  return `${formatCount(lo)}~${formatCount(hi)}`;
}

const WEEKDAYS = '일월화수목금토';

/** 날짜 탭 글자: ('2026-11-28', '토') → '11/28 (토)' (아트보드 날짜 버튼) */
export function formatTabDate(iso: string, dow: string): string {
  const [, m, d] = iso.split('-').map(Number) as [number, number, number];
  return `${m}/${d} (${dow})`;
}

/** '2026-11-30' → '11/30(월)' (한국 날짜 그대로) */
export function formatDateLabel(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number) as [number, number, number];
  const weekday = WEEKDAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
  return `${m}/${d}(${weekday})`;
}
