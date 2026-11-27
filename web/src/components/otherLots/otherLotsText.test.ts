import { describe, expect, it } from 'vitest';
import forecastJson from '../../../public/data/forecast-2026-11-27_29.json';
import otherLotsJson from '../../../public/data/other-lots.json';
import type { ForecastFile, OtherLotsFile } from '../../data/types';
import { fill, forecastVenues, lotShortName, walkText } from './otherLotsText';

const forecast = forecastJson as ForecastFile;
const otherLots = otherLotsJson as OtherLotsFile;
const sat = forecast.days[1]!;
const [s3, s4] = otherLots.lots as [OtherLotsFile['lots'][number], OtherLotsFile['lots'][number]];

describe('fill', () => {
  it('copy 틀에 값을 넣어요 = 시안 문장', () => {
    expect(fill(otherLots.copy.show_line, { show: '16', busy: '146' })).toBe('공연 중에는 16대 안팎이었어요(붐비는 날 146대)');
    expect(fill(otherLots.copy.main_compare, { p90_lo: '55', p90_hi: '72' })).toBe(
      '본 주차장은 공연장까지 1~4분이지만, 공연이 끝나면 90%가 빠지기까지 55~72분 걸렸어요.',
    );
  });
});

describe('걷는 시간 문구', () => {
  it('예보에 더한 공연장만(우리금융아트홀 빼고)', () => {
    expect(forecastVenues(sat).map((v) => v.key)).toEqual(['kspo', 'olympic_hall']);
  });
  it('시간이 같으면 카드는 공연장을 이어서, 목록은 시간만 = 시안', () => {
    expect(walkText(s3, sat, 'card')).toBe('KSPO DOME·올림픽홀까지 걸어서 약 15분');
    expect(walkText(s4, sat, 'row')).toBe('걸어서 약 20분');
  });
  it('시간이 다르면 공연장마다 나눠요', () => {
    const lot = { ...s3, walk: { ...s3.walk, olympic_hall: { ...s3.walk.olympic_hall, label: '약 10분' } } };
    expect(walkText(lot, sat, 'card')).toBe('KSPO DOME 약 15분 · 올림픽홀 약 10분');
  });
});

describe('lotShortName', () => {
  it('남3문 주차장 → 남3문', () => {
    expect(lotShortName('남3문 주차장')).toBe('남3문');
  });
});
