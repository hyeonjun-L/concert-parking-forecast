import { describe, expect, it } from 'vitest';
import forecastJson from '../../../public/data/forecast-2026-11-27_29.json';
import mapJson from '../../../public/data/map.geojson?raw';
import metaJson from '../../../public/data/meta.json';
import type { ForecastFile, MapFile, Meta } from '../../data/types';
import { gateKeysOf, orderVenues } from './venueList';

const forecast = forecastJson as ForecastFile;
const meta = metaJson as Meta;
const map = JSON.parse(mapJson) as MapFile;
const [fri, sat] = forecast.days as [ForecastFile['days'][number], ForecastFile['days'][number]];

describe('orderVenues', () => {
  it('토요일: 공연 있는 곳(공연 목록 순) 먼저 = 아트보드 순서', () => {
    expect(orderVenues(meta.venues, sat).map((v) => [v.venue.display_name, v.today])).toEqual([
      ['KSPO DOME', true],
      ['올림픽홀', true],
      ['우리금융아트홀', true],
      ['핸드볼경기장(티켓링크 라이브 아레나)', false],
    ]);
  });
  it('금요일: 공연은 두 곳, 나머지는 meta 순서', () => {
    expect(orderVenues(meta.venues, fri).map((v) => [v.venue.key, v.today])).toEqual([
      ['kspo', true],
      ['olympic_hall', true],
      ['woori', false],
      ['handball', false],
    ]);
  });
});

describe('gateKeysOf', () => {
  it('가까운 문 이름을 문 키로 바꿔요', () => {
    expect(gateKeysOf('북2문/동2문/남2문', map)).toEqual(['north2', 'east2', 'south2']);
  });
});
