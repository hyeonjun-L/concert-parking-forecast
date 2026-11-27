// 문별 퇴장 지도 위 표시(구현 메모 5절·10절 지도 표시)의 자리 계산. 오프셋은 D안 아트보드 값이에요.
import { COPY } from '../../copy';
import type { BasemapFeature } from '../../data/basemap';
import type { ForecastDay, GateKey, MapFile, OtherLotsFile, VenueKey } from '../../data/types';
import { formatCount } from '../../lib/format';
import type { Projector } from './mapProjection';

export type Measure = (text: string, font: { size: number; weight: number }) => number;
type Anchor = 'start' | 'middle' | 'end';

/** 모바일·데스크톱 차이: 문 원 최대 반지름, 라벨을 자세히 쓸지(데스크톱 'P5 176면', '남2문 37% · 736대' 등) */
export interface MarkSpec {
  rmax: number;
  detailed: boolean;
}
export const MARK_MOBILE: MarkSpec = { rmax: 22, detailed: false };
export const MARK_DESKTOP: MarkSpec = { rmax: 26, detailed: true };

const PILL = { height: 20, padX: 8, gap: 4, edge: 2, textDy: 14, font: { size: 12, weight: 700 } };
const CHIP = { height: 16, padX: 5, textDy: 3.8, font: { size: 10.5, weight: 700 } };
const VENUE = { side: 10, dy: 4, topDy: -12 };
const STATION = { size: 16, glyphDy: 3.8, leftDx: -13, dy: 4, topDy: -15, font: { size: 11, weight: 500 } };
const LOT = { r: 9.5, glyphDy: 4, rightDx: 14, rightDy: 4, belowDx: -8, belowDy: 24 };
const SCALE = { x: 12, bottom: 14, labelGap: 5, labelDy: 1, meters: 100 };
const ATTRIBUTION = { height: 18, padX: 5, inset: 4, textInset: 9, font: { size: 10.5, weight: 400 } };

/** 문 라벨 자리(메모 5절): 북2문은 원 왼쪽, 남2문은 오른쪽, 동2문은 아래 */
const GATE_LABEL_SIDE: Record<GateKey, 'left' | 'right' | 'below'> = { north2: 'left', south2: 'right', east2: 'below' };
/** 공연장 라벨 자리(아트보드): 올림픽홀은 모바일 위·데스크톱 오른쪽 */
const VENUE_LABEL_SIDE: Record<VenueKey, { mobile: 'left' | 'right' | 'top'; desktop: 'left' | 'right' | 'top' }> = {
  kspo: { mobile: 'left', desktop: 'left' },
  handball: { mobile: 'right', desktop: 'right' },
  woori: { mobile: 'left', desktop: 'left' },
  olympic_hall: { mobile: 'top', desktop: 'right' },
};

export interface TextMark {
  text: string;
  x: number;
  y: number;
  anchor: Anchor;
}

export interface MapMarks {
  roadLabels: (TextMark & { key: string; rotation: number })[];
  zones: { key: string; x: number; y: number; width: number; height: number; label: TextMark }[];
  venues: { key: string; cx: number; cy: number; today: boolean; label: TextMark }[];
  station: { x: number; y: number; size: number; glyph: TextMark; label: TextMark } | null;
  lot: { cx: number; cy: number; r: number; glyph: TextMark; label: TextMark } | null;
  gates: {
    key: GateKey;
    cx: number;
    cy: number;
    r: number;
    pill: { x: number; y: number; width: number; height: number; label: TextMark };
  }[];
  scale: { x1: number; x2: number; y: number; label: TextMark };
  attribution: { x: number; y: number; width: number; height: number; label: TextMark };
}

export interface MarksInput {
  projector: Projector;
  spec: MarkSpec;
  day: ForecastDay;
  map: MapFile;
  otherLots: OtherLotsFile;
  roadLabels: BasemapFeature[];
  attribution: string;
  measure: Measure;
}

const r1 = (n: number) => Math.round(n * 10) / 10;
const clamp = (v: number, lo: number, hi: number) => Math.min(Math.max(v, lo), hi);

/** 그날 공연이 있는 공연장(예보에 더하지 않은 공연도 포함). 마름모 색·건물 색·'오늘 공연' 칩의 기준 */
export function venuesOfDay(day: ForecastDay): Set<VenueKey> {
  return new Set(day.performances.flatMap((p) => (p.venue_key ? [p.venue_key] : [])));
}

/** 남3문 걷는 시간: 예보에 더한 공연장 기준. 모두 같으면 그 값, 다르면 null */
export function lotWalkLabel(lot: OtherLotsFile['lots'][number], day: ForecastDay): string | null {
  const labels = new Set(
    day.performances.filter((p) => p.in_forecast && p.venue_key).map((p) => lot.walk[p.venue_key as VenueKey].label),
  );
  return labels.size === 1 ? [...labels][0]! : null;
}

export const gatePercent = (share: number) => Math.round(share * 100);

export function mapAriaLabel(day: ForecastDay, lotName: string): string {
  const gates = day.gates
    .map((g) => `${g.name} ${COPY.gates.percent(gatePercent(g.share))} ${formatCount(g.cars)}${COPY.unitCars}`)
    .join(', ');
  return COPY.gates.mapAria(gates, lotName);
}

export function layoutMarks(input: MarksInput): MapMarks {
  const { projector, spec, day, map, otherLots, measure } = input;
  const W = projector.width;
  const H = projector.height;
  const at = (coords: [number, number]) => projector.toPixel(coords[0], coords[1]);
  const today = venuesOfDay(day);

  const roadLabels = input.roadLabels.flatMap((f) => {
    if (f.geometry.type !== 'Point' || !f.properties.name) return [];
    const [x, y] = at(f.geometry.coordinates as [number, number]);
    return [
      {
        key: f.properties.name,
        text: f.properties.name,
        x: r1(x),
        y: r1(y),
        anchor: 'middle' as const,
        rotation: ((f.properties.ol_rotation ?? 0) * 180) / Math.PI,
      },
    ];
  });

  const zones: MapMarks['zones'] = [];
  const venues: MapMarks['venues'] = [];
  let station: MapMarks['station'] = null;
  let lot: MapMarks['lot'] = null;
  const gateMarks: MapMarks['gates'] = [];
  const maxCars = Math.max(...day.gates.map((g) => g.cars));

  for (const f of map.features) {
    const [x, y] = at(f.geometry.coordinates);
    const p = f.properties;
    if (p.kind === 'parking_zone') {
      const text = spec.detailed ? `${p.name} ${COPY.gates.spaces(formatCount(p.spaces))}` : p.name;
      const width = measure(text, CHIP.font) + CHIP.padX * 2;
      zones.push({
        key: p.key,
        x: r1(x - width / 2),
        y: r1(y - CHIP.height / 2),
        width: r1(width),
        height: CHIP.height,
        label: { text, x: r1(x), y: r1(y + CHIP.textDy), anchor: 'middle' },
      });
    } else if (p.kind === 'venue') {
      const side = VENUE_LABEL_SIDE[p.key as VenueKey]?.[spec.detailed ? 'desktop' : 'mobile'] ?? 'right';
      const label: TextMark =
        side === 'top'
          ? { text: p.name, x: r1(x), y: r1(y + VENUE.topDy), anchor: 'middle' }
          : side === 'left'
            ? { text: p.name, x: r1(x - VENUE.side), y: r1(y + VENUE.dy), anchor: 'end' }
            : { text: p.name, x: r1(x + VENUE.side), y: r1(y + VENUE.dy), anchor: 'start' };
      venues.push({ key: p.key, cx: r1(x), cy: r1(y), today: today.has(p.key as VenueKey), label });
    } else if (p.kind === 'station_exit') {
      // 모바일은 짧은 이름('역 3번 출구'). 데이터에 short_name이 있으면 그걸 쓰고,
      // 없으면 역 이름 앞부분('올림픽공원')을 떼요.
      const text = spec.detailed ? p.name : (p.short_name ?? p.name.replace(/^올림픽공원/, ''));
      const half = STATION.size / 2;
      const w = measure(text, STATION.font);
      // 지도 끝에 닿으면 안쪽으로(흰 테두리까지 들어오게 알약과 같은 2px 여백)
      const inset = w / 2 + PILL.edge;
      const label: TextMark = spec.detailed
        ? { text, x: r1(clamp(x, inset, W - inset)), y: r1(y + STATION.topDy), anchor: 'middle' }
        : { text, x: r1(x + STATION.leftDx), y: r1(y + STATION.dy), anchor: 'end' };
      station = {
        x: r1(x - half),
        y: r1(y - half),
        size: STATION.size,
        glyph: { text: COPY.gates.stationGlyph, x: r1(x), y: r1(y + STATION.glyphDy), anchor: 'middle' },
        label,
      };
    } else if (p.kind === 'other_lot') {
      const data = otherLots.lots.find((l) => l.id === p.key);
      const walk = data ? lotWalkLabel(data, day) : null;
      const label: TextMark =
        spec.detailed && walk
          ? { text: `${p.name} · ${COPY.gates.walk(walk)}`, x: r1(x + LOT.belowDx), y: r1(y + LOT.belowDy), anchor: 'start' }
          : spec.detailed
            ? { text: p.name, x: r1(x + LOT.belowDx), y: r1(y + LOT.belowDy), anchor: 'start' }
            : { text: p.name, x: r1(x + LOT.rightDx), y: r1(y + LOT.rightDy), anchor: 'start' };
      lot = {
        cx: r1(x),
        cy: r1(y),
        r: LOT.r,
        glyph: { text: COPY.gates.lotGlyph, x: r1(x), y: r1(y + LOT.glyphDy), anchor: 'middle' },
        label,
      };
    } else if (p.kind === 'gate') {
      const gate = day.gates.find((g) => g.key === p.key);
      if (!gate) continue;
      // 원 넓이는 퇴장 대수에 비례: r = rmax × √(대수 ÷ 그날 최대)
      const r = spec.rmax * Math.sqrt(gate.cars / maxCars);
      const pct = COPY.gates.percent(gatePercent(gate.share));
      const text = spec.detailed ? `${gate.name} ${pct} · ${formatCount(gate.cars)}${COPY.unitCars}` : `${gate.name} ${pct}`;
      const width = measure(text, PILL.font) + PILL.padX * 2;
      const side = GATE_LABEL_SIDE[gate.key];
      const px =
        side === 'left' ? x - r - PILL.gap - width : side === 'right' ? x + r + PILL.gap : x - width / 2;
      const py = side === 'below' ? y + r + PILL.gap : y - PILL.height / 2;
      const left = clamp(px, PILL.edge, W - PILL.edge - width);
      gateMarks.push({
        key: gate.key,
        cx: r1(x),
        cy: r1(y),
        r: r1(r),
        pill: {
          x: r1(left),
          y: r1(py),
          width: r1(width),
          height: PILL.height,
          label: { text, x: r1(left + width / 2), y: r1(py + PILL.textDy), anchor: 'middle' },
        },
      });
    }
  }

  // 축척 막대(왼쪽 아래)와 출처(오른쪽 아래)
  const scaleY = H - SCALE.bottom;
  const scaleX2 = SCALE.x + SCALE.meters / projector.metersPerPixel;
  const attrW = measure(input.attribution, ATTRIBUTION.font) + ATTRIBUTION.padX * 2;
  return {
    roadLabels,
    zones,
    venues,
    station,
    lot,
    gates: gateMarks,
    scale: {
      x1: SCALE.x,
      x2: r1(scaleX2),
      y: scaleY,
      label: { text: COPY.gates.scaleLabel, x: r1(scaleX2 + SCALE.labelGap), y: scaleY + SCALE.labelDy, anchor: 'start' },
    },
    attribution: {
      x: r1(W - ATTRIBUTION.inset - attrW),
      y: H - ATTRIBUTION.inset - ATTRIBUTION.height,
      width: r1(attrW),
      height: ATTRIBUTION.height,
      label: { text: input.attribution, x: W - ATTRIBUTION.textInset, y: H - ATTRIBUTION.textInset, anchor: 'end' },
    },
  };
}
