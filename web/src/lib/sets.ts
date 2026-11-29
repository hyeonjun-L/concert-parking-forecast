// 예보 묶음(meta.sets) 고르기와 이름. 날짜 규칙은 날짜 탭(dayState.ts)과 같아요.
// - 처음 여는 묶음: 오늘이 든 묶음 → 가장 가까운 예정 묶음 → 마지막 묶음 (meta.default_set과 같은 규칙)
// - '오늘'은 서비스 날짜(02:00 전은 전날)예요. ?now=로 바꾼 시각에도 그대로 맞아요.
import type { ForecastSetRef, IsoDate, SetRef } from '../data/types';

export type SetStatus = SetRef['status'];

export function setStatus(dates: IsoDate[], today: IsoDate): SetStatus {
  const sorted = [...dates].sort();
  const first = sorted[0];
  const last = sorted.at(-1);
  if (first === undefined || last === undefined) return 'ended';
  if (today < first) return 'upcoming';
  return today <= last ? 'live' : 'ended';
}

export function defaultSetId(sets: { id: string; dates: IsoDate[] }[], today: IsoDate): string | null {
  const sorted = [...sets].sort((a, b) => (a.dates[0] ?? '').localeCompare(b.dates[0] ?? ''));
  const live = sorted.find((s) => setStatus(s.dates, today) === 'live');
  if (live) return live.id;
  const next = sorted.find((s) => setStatus(s.dates, today) === 'upcoming');
  return (next ?? sorted.at(-1))?.id ?? null;
}

/** ['2026-12-04', …, '2026-12-06'] → '12/4~6', 달이 바뀌면 '12/31~1/3' */
export function setChipLabel(dates: IsoDate[]): string {
  const sorted = [...dates].sort();
  const md = (iso: string) => iso.split('-').slice(1).map(Number) as [number, number];
  const first = sorted[0];
  const last = sorted.at(-1);
  if (first === undefined || last === undefined) return '';
  const [m1, d1] = md(first);
  if (first === last) return `${m1}/${d1}`;
  const [m2, d2] = md(last);
  return m1 === m2 ? `${m1}/${d1}~${d2}` : `${m1}/${d1}~${m2}/${d2}`;
}

/** meta.sets가 없는 옛 데이터: meta.forecasts 항목을 묶음 정보로 채워요(이름은 날짜로) */
export function legacySetRef(ref: ForecastSetRef, today: IsoDate): SetRef {
  return {
    ...ref,
    label: setChipLabel(ref.dates),
    first_show: '',
    version: '',
    versions: [],
    fixed_at: '',
    short_hash: '',
    status: setStatus(ref.dates, today),
    graded_days: [],
    conversion_b: null,
  };
}
