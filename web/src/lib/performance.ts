import { COPY } from '../copy';
import type { Performance } from '../data/types';
import { formatCount } from './format';

/** 공연 카드의 규모 한 줄: 예보에 더한 공연 차량(가운데 값). 더하지 않은 공연은 그렇다고 적어요 */
export function performanceScale(p: Pick<Performance, 'in_forecast' | 'event_cars'>): string {
  if (p.in_forecast && p.event_cars) return COPY.performances.cars(formatCount(p.event_cars.mid));
  return COPY.performances.notAdded;
}
