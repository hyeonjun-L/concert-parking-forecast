import { lazy, Suspense, useMemo, useRef } from 'react';
import type { AppData, ForecastDay } from '../../data/types';
import { useBasemap } from '../../data/useBasemap';
import { GATE_COLOR } from '../../lib/gateColors';
import { measureText, useFontsVersion } from '../../lib/measureText';
import { useElementSize } from '../../lib/useElementSize';
import { useNearViewport } from '../../lib/useNearViewport';
import styles from './GateMap.module.css';
import { layoutMarks, MARK_DESKTOP, MARK_MOBILE, mapAriaLabel, venuesOfDay, type MapMarks } from './mapMarks';
import { makeProjector } from './mapProjection';

// OpenLayers는 지도 칸이 화면에 가까워질 때 따로 불러와요(첫 화면을 가볍게).
const OlBasemap = lazy(() => import('./OlBasemap'));

/** 배경을 받기 전 자리 비율(D안 지도 크기: 모바일 358×402, 데스크톱 430×478) */
const PLACEHOLDER_RATIO = { mobile: '358 / 402', desktop: '430 / 478' };

function Marks({ marks, width, height }: { marks: MapMarks; width: number; height: number }) {
  return (
    <svg className={styles.overlay} width={width} height={height} viewBox={`0 0 ${width} ${height}`} aria-hidden="true">
      {marks.roadLabels.map((t) => (
        <text
          key={t.key}
          className={styles.road}
          x={t.x}
          y={t.y}
          textAnchor="middle"
          dominantBaseline="central"
          transform={`rotate(${t.rotation} ${t.x} ${t.y})`}
        >
          {t.text}
        </text>
      ))}
      {marks.zones.map((z) => (
        <g key={z.key}>
          <rect className={styles.zone} x={z.x} y={z.y} width={z.width} height={z.height} rx={4} />
          <text className={styles.zoneText} x={z.label.x} y={z.label.y} textAnchor="middle">
            {z.label.text}
          </text>
        </g>
      ))}
      {marks.venues.map((v) => (
        <g key={v.key}>
          <rect
            className={v.today ? styles.venueToday : styles.venueNone}
            x={v.cx - 5}
            y={v.cy - 5}
            width={10}
            height={10}
            transform={`rotate(45 ${v.cx} ${v.cy})`}
          />
          <text
            className={`${styles.halo} ${v.today ? styles.venueTextToday : styles.venueTextNone}`}
            x={v.label.x}
            y={v.label.y}
            textAnchor={v.label.anchor}
          >
            {v.label.text}
          </text>
        </g>
      ))}
      {marks.station && (
        <g>
          <rect className={styles.station} x={marks.station.x} y={marks.station.y} width={16} height={16} rx={4} />
          <text className={styles.stationGlyph} x={marks.station.glyph.x} y={marks.station.glyph.y} textAnchor="middle">
            {marks.station.glyph.text}
          </text>
          <text
            className={`${styles.halo} ${styles.stationText}`}
            x={marks.station.label.x}
            y={marks.station.label.y}
            textAnchor={marks.station.label.anchor}
          >
            {marks.station.label.text}
          </text>
        </g>
      )}
      {marks.lot && (
        <g>
          <circle className={styles.lot} cx={marks.lot.cx} cy={marks.lot.cy} r={marks.lot.r} />
          <text className={styles.lotGlyph} x={marks.lot.glyph.x} y={marks.lot.glyph.y} textAnchor="middle">
            {marks.lot.glyph.text}
          </text>
          <text
            className={`${styles.halo} ${styles.lotText}`}
            x={marks.lot.label.x}
            y={marks.lot.label.y}
            textAnchor={marks.lot.label.anchor}
          >
            {marks.lot.label.text}
          </text>
        </g>
      )}
      {marks.gates.map((g) => (
        <g key={g.key} style={{ color: GATE_COLOR[g.key] }}>
          <circle className={styles.gateArea} cx={g.cx} cy={g.cy} r={g.r} />
          <circle className={styles.gateDot} cx={g.cx} cy={g.cy} r={3.5} />
          <rect
            className={styles.gatePill}
            x={g.pill.x}
            y={g.pill.y}
            width={g.pill.width}
            height={g.pill.height}
            rx={g.pill.height / 2}
          />
          <text className={styles.gateText} x={g.pill.label.x} y={g.pill.label.y} textAnchor="middle">
            {g.pill.label.text}
          </text>
        </g>
      ))}
      <g className={styles.scale}>
        <line x1={marks.scale.x1} y1={marks.scale.y} x2={marks.scale.x2} y2={marks.scale.y} />
        <line x1={marks.scale.x1} y1={marks.scale.y - 4} x2={marks.scale.x1} y2={marks.scale.y} />
        <line x1={marks.scale.x2} y1={marks.scale.y - 4} x2={marks.scale.x2} y2={marks.scale.y} />
        <text x={marks.scale.label.x} y={marks.scale.label.y}>
          {marks.scale.label.text}
        </text>
      </g>
      <rect
        className={styles.attributionBox}
        x={marks.attribution.x}
        y={marks.attribution.y}
        width={marks.attribution.width}
        height={marks.attribution.height}
        rx={4}
      />
      <text className={styles.attribution} x={marks.attribution.label.x} y={marks.attribution.label.y} textAnchor="end">
        {marks.attribution.label.text}
      </text>
    </svg>
  );
}

interface Props {
  data: AppData;
  day: ForecastDay;
  desktop: boolean;
}

/** 문별 퇴장 지도: 배경(basemap.geojson, OpenLayers) + 위 표시(SVG). 지도 전체가 role="img"예요. */
export function GateMap({ data, day, desktop }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const near = useNearViewport(ref);
  const basemap = useBasemap(near);
  const { width, height } = useElementSize(ref);
  const fontsVersion = useFontsVersion();
  const variant = desktop ? 'desktop' : 'mobile';
  const view = basemap.status === 'ready' ? basemap.data.meta.views[variant] : null;

  const projector = useMemo(
    () => (view && width > 0 && height > 0 ? makeProjector(view.bbox, width, height) : null),
    [view, width, height],
  );
  const marks = useMemo(
    () =>
      projector && basemap.status === 'ready'
        ? layoutMarks({
            projector,
            spec: desktop ? MARK_DESKTOP : MARK_MOBILE,
            day,
            map: data.map,
            otherLots: data.otherLots,
            roadLabels: basemap.data.features.filter((f) => f.properties.kind === 'road_label'),
            attribution: basemap.data.attribution,
            measure: measureText,
          })
        : null,
    // fontsVersion: 글꼴이 내려오면 알약·칩 폭을 다시 재요.
    [projector, basemap, desktop, day, data, fontsVersion],
  );

  const lotName = data.map.features.find((f) => f.properties.kind === 'other_lot')?.properties.name ?? '';
  const ratio = view ? `${view.size[0]} / ${view.size[1]}` : PLACEHOLDER_RATIO[variant];

  return (
    <div ref={ref} className={styles.map} style={{ aspectRatio: ratio }} role="img" aria-label={mapAriaLabel(day, lotName)}>
      {projector && basemap.status === 'ready' && (
        <Suspense fallback={null}>
          <OlBasemap
            basemap={basemap.data}
            center={projector.center}
            resolution={projector.resolution}
            venuesKey={[...venuesOfDay(day)].sort().join(',')}
          />
        </Suspense>
      )}
      {marks && <Marks marks={marks} width={width} height={height} />}
    </div>
  );
}
