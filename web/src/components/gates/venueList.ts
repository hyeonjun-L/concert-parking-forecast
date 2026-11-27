import type { ForecastDay, GateKey, MapFile, VenueInfo, VenueKey } from '../../data/types';

/** 공연장별 가까운 주차 구역: featured 4곳을 그날 공연이 있는 곳(공연 목록 순) → 나머지(meta 순)로 (사용자 결정) */
export function orderVenues(venues: VenueInfo[], day: ForecastDay): { venue: VenueInfo; today: boolean }[] {
  const featured = venues.filter((v) => v.featured && v.key);
  const dayKeys = [...new Set(day.performances.flatMap((p) => (p.venue_key ? [p.venue_key] : [])))];
  const first = dayKeys.flatMap((k) => featured.filter((v) => v.key === k));
  const rest = featured.filter((v) => !dayKeys.includes(v.key as VenueKey));
  return [...first.map((venue) => ({ venue, today: true })), ...rest.map((venue) => ({ venue, today: false }))];
}

/** gate_order('북2문/동2문/남2문')의 문 키. 점 색을 찾으려고 지도 데이터의 문 이름으로 맞춰요. */
export function gateKeysOf(gateOrder: string, map: MapFile): (GateKey | null)[] {
  const byName = new Map<string, GateKey>();
  for (const f of map.features) if (f.properties.kind === 'gate') byName.set(f.properties.name, f.properties.key as GateKey);
  return gateOrder.split('/').map((name) => byName.get(name.trim()) ?? null);
}
