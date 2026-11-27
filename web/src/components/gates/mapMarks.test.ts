import { describe, expect, it } from 'vitest';
import basemapJson from '../../../public/data/basemap.geojson?raw';
import forecastJson from '../../../public/data/forecast-2026-11-27_29.json';
import mapJson from '../../../public/data/map.geojson?raw';
import otherLotsJson from '../../../public/data/other-lots.json';
import type { BasemapFile } from '../../data/basemap';
import type { ForecastFile, MapFile, OtherLotsFile } from '../../data/types';
import { layoutMarks, lotWalkLabel, MARK_DESKTOP, MARK_MOBILE, mapAriaLabel, venuesOfDay, type Measure } from './mapMarks';
import { makeProjector } from './mapProjection';

const basemap = JSON.parse(basemapJson) as BasemapFile;
const map = JSON.parse(mapJson) as MapFile;
const forecast = forecastJson as ForecastFile;
const otherLots = otherLotsJson as OtherLotsFile;
const [fri, sat] = forecast.days as [ForecastFile['days'][number], ForecastFile['days'][number]];

const EM: Record<string, number> = { ' ': 0.23, ':': 0.27, ',': 0.27, '%': 0.85, '·': 0.3, '©': 0.8 };
const measure: Measure = (text, font) =>
  [...text].reduce((w, ch) => w + font.size * (/[가-힣]/.test(ch) ? 1 : (EM[ch] ?? 0.56)), 0);

const layout = (desktop: boolean, day = sat) => {
  const view = desktop ? basemap.meta.views.desktop : basemap.meta.views.mobile;
  const projector = makeProjector(view.bbox, view.size[0], view.size[1]);
  return {
    projector,
    marks: layoutMarks({
      projector,
      spec: desktop ? MARK_DESKTOP : MARK_MOBILE,
      day,
      map,
      otherLots,
      roadLabels: basemap.features.filter((f) => f.properties.kind === 'road_label'),
      attribution: basemap.attribution,
      measure,
    }),
  };
};

const near = (actual: number, expected: number, tol = 1.5) => expect(Math.abs(actual - expected)).toBeLessThanOrEqual(tol);

describe('투영: meta.views로 맞추면 D안과 같은 화면', () => {
  it('축척이 meta의 m_per_px와 같아요', () => {
    near(layout(false).projector.metersPerPixel, basemap.meta.views.mobile.m_per_px, 0.01);
    near(layout(true).projector.metersPerPixel, basemap.meta.views.desktop.m_per_px, 0.01);
  });
});

describe('모바일 358×402 — MobileFull 아트보드 좌표', () => {
  const { marks } = layout(false);
  const gate = (k: string) => marks.gates.find((g) => g.key === k)!;
  it('문 원: 위치와 반지름(rmax 22, 넓이 ∝ 대수)', () => {
    near(gate('south2').cx, 110.7);
    near(gate('south2').cy, 343.9);
    near(gate('south2').r, 22, 0.1);
    near(gate('north2').cx, 268.4);
    near(gate('north2').cy, 30.1);
    near(gate('north2').r, 20.5, 0.1);
    near(gate('east2').cx, 333.8);
    near(gate('east2').cy, 320.4);
    near(gate('east2').r, 20.2, 0.1);
  });
  it('문 라벨 알약: 북2 왼쪽, 남2 오른쪽, 동2 아래(오른쪽 끝 안쪽으로)', () => {
    expect(gate('north2').pill.label.text).toBe('북2문 32%');
    near(gate('north2').pill.x + gate('north2').pill.width, 243.9);
    near(gate('south2').pill.x, 136.7);
    near(gate('east2').pill.y, 344.7);
    near(gate('east2').pill.x + gate('east2').pill.width, 356);
  });
  it('주차 구역 칩, 공연장, 역, 남3문', () => {
    const p1 = marks.zones.find((z) => z.key === 'P1')!;
    near(p1.x + p1.width / 2, 181.35);
    near(p1.y + p1.height / 2, 317.8);
    expect(p1.label.text).toBe('P1');
    const kspo = marks.venues.find((v) => v.key === 'kspo')!;
    near(kspo.cx, 253.6);
    near(kspo.cy, 189.1);
    expect(kspo.label).toMatchObject({ anchor: 'end' });
    expect(marks.venues.find((v) => v.key === 'olympic_hall')!.label.anchor).toBe('middle');
    near(marks.station!.x + 8, 338);
    near(marks.station!.y + 8, 289.1);
    expect(marks.station!.label.text).toBe('역 3번 출구');
    near(marks.lot!.cx, 20);
    near(marks.lot!.cy, 291);
    expect(marks.lot!.label.text).toBe('남3문 주차장');
  });
  it('축척 막대 100m = 29.4px, 출처는 오른쪽 아래', () => {
    near(marks.scale.x2 - marks.scale.x1, 29.4, 0.3);
    expect(marks.scale.y).toBe(388);
    expect(marks.attribution.label).toMatchObject({ text: '© OpenStreetMap contributors', x: 349, y: 393 });
  });
  it('토요일 공연장: KSPO·올림픽홀·우리금융아트홀(예보에 더하지 않은 공연 포함), 핸드볼은 공연 없음', () => {
    const today = Object.fromEntries(marks.venues.map((v) => [v.key, v.today]));
    expect(today).toEqual({ kspo: true, olympic_hall: true, woori: true, handball: false });
  });
});

describe('데스크톱 430×478 — Desktop 아트보드 좌표', () => {
  const { marks } = layout(true);
  const gate = (k: string) => marks.gates.find((g) => g.key === k)!;
  it('문 원(rmax 26)과 자세한 라벨', () => {
    near(gate('south2').cx, 134.1);
    near(gate('south2').cy, 407.6);
    near(gate('south2').r, 26, 0.1);
    near(gate('north2').r, 24.2, 0.1);
    near(gate('east2').r, 23.9, 0.1);
    expect(gate('south2').pill.label.text).toBe('남2문 37% · 736대');
  });
  it('구역 칩 면수, 역 이름 전체, 남3문 걷는 시간', () => {
    expect(marks.zones.find((z) => z.key === 'P5')!.label.text).toBe('P5 176면');
    expect(marks.station!.label).toMatchObject({ text: '올림픽공원역 3번 출구', anchor: 'middle' });
    expect(marks.lot!.label.text).toBe('남3문 주차장 · 걸어서 약 15분');
    near(marks.lot!.label.x, 20);
    near(marks.lot!.label.y, 369.7);
    expect(marks.venues.find((v) => v.key === 'olympic_hall')!.label.anchor).toBe('start');
  });
  it('축척 막대 100m = 34.4px', () => {
    near(marks.scale.x2 - marks.scale.x1, 34.4, 0.3);
  });
});

describe('보조 함수', () => {
  it('그날 공연장', () => {
    expect([...venuesOfDay(fri)].sort()).toEqual(['kspo', 'olympic_hall']);
  });
  it('남3문 걷는 시간은 예보에 더한 공연장(KSPO·올림픽홀) 기준', () => {
    expect(lotWalkLabel(otherLots.lots[0]!, sat)).toBe('약 15분');
  });
  it('지도 aria-label', () => {
    expect(mapAriaLabel(sat, '남3문 주차장')).toBe(
      '문별 퇴장 지도. 남2문 37% 736대, 북2문 32% 638대, 동2문 31% 623대. 서쪽에 별도 주차장인 남3문 주차장. 위치는 개략.',
    );
  });
});
