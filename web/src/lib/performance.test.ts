import { describe, expect, it } from 'vitest';
import forecastJson from '../../public/data/forecast-2026-11-27_29.json';
import type { ForecastFile } from '../data/types';
import { performanceScale } from './performance';

const forecast = forecastJson as unknown as ForecastFile;

describe('공연 카드 규모', () => {
  it('예보에 더한 공연은 공연 차량 가운데 값', () => {
    expect(performanceScale({ in_forecast: true, event_cars: { mid: 1400, lo: 1050, hi: 1650 } })).toBe('공연 차량 약 1,400대');
  });
  it('더하지 않은 공연은 그렇다고 적어요', () => {
    expect(performanceScale({ in_forecast: false })).toBe('예보에 따로 안 더함');
  });
  it('실제 자료: 11/28 조용필 1,400대, 최현우는 더하지 않음', () => {
    const day = forecast.days.find((d) => d.date === '2026-11-28');
    const texts = day?.performances.map(performanceScale);
    expect(texts).toEqual(['공연 차량 약 1,400대', '공연 차량 약 280대', '예보에 따로 안 더함']);
  });
});
