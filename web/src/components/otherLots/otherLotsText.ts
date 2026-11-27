import { COPY } from '../../copy';
import type { ForecastDay, OtherLot, VenueKey } from '../../data/types';

/** '{show}'처럼 중괄호 자리에 값을 넣어요(other-lots.json의 copy 틀) */
export function fill(template: string, values: Record<string, string>): string {
  return template.replace(/\{(\w+)\}/g, (all, key: string) => values[key] ?? all);
}

/** 그날 예보에 더한 공연장(순서 유지, 중복 없이). 걷는 시간은 이 공연장 기준이에요(README 답 4). */
export function forecastVenues(day: ForecastDay): { key: VenueKey; name: string }[] {
  const seen = new Set<VenueKey>();
  const out: { key: VenueKey; name: string }[] = [];
  for (const p of day.performances) {
    if (!p.in_forecast || !p.venue_key || seen.has(p.venue_key)) continue;
    seen.add(p.venue_key);
    out.push({ key: p.venue_key, name: p.venue });
  }
  return out;
}

/**
 * 걷는 시간 문구(메모 10절).
 * - 시간이 같으면: 카드 'KSPO DOME·올림픽홀까지 걸어서 약 15분', 목록 '걸어서 약 20분'
 * - 다르면: 'KSPO DOME 약 15분 · 올림픽홀 약 10분'
 */
export function walkText(lot: OtherLot, day: ForecastDay, place: 'card' | 'row'): string | null {
  const venues = forecastVenues(day);
  if (venues.length === 0) return null;
  const labels = venues.map((v) => lot.walk[v.key].label);
  const first = labels[0]!;
  if (labels.every((l) => l === first)) {
    return place === 'card'
      ? COPY.otherLots.walkTogether(venues.map((v) => v.name).join(COPY.otherLots.venueJoin), first)
      : COPY.otherLots.walkOnly(first);
  }
  return venues.map((v, i) => COPY.otherLots.walkEach(v.name, labels[i]!)).join(COPY.otherLots.partJoin);
}

/** '남3문 주차장' → '남3문'(작년 나간 차 비교 칸 이름) */
export const lotShortName = (name: string) => name.replace(/\s*주차장$/, '');
