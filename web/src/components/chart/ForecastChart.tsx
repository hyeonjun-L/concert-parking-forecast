import { useMemo, useRef } from 'react';
import type { ForecastDay, ForecastFile } from '../../data/types';
import { measureText, useFontsVersion } from '../../lib/measureText';
import { useElementWidth } from '../../lib/useElementWidth';
import { FRAME_DESKTOP, FRAME_MOBILE, layoutChart, type ChartMode, type TextKind } from './chartLayout';
import styles from './ForecastChart.module.css';

interface Props {
  forecast: ForecastFile;
  day: ForecastDay;
  mode: ChartMode;
  /** 그 날짜 00:00부터의 분. 오늘이 아니면 null */
  nowMinutes: number | null;
  /** 끝난 공연의 실제 10분 값(환산 A). 있으면 실제 선을 그려요 */
  actual: { start: string; step_min: number; value: (number | null)[] } | null;
  /** 같은 날 환산 B 10분 값. 있으면 점선으로 함께 그려요 */
  actualB?: { start: string; step_min: number; value: (number | null)[] } | null;
  desktop: boolean;
  ariaLabel: string;
}

const TEXT_CLASS: Record<TextKind, string | undefined> = {
  threshold: styles.tThreshold,
  peak: styles.tPeak,
  exit: styles.tExit,
  secondExit: styles.tSub,
  showStart: styles.tSub,
  tick: styles.tTick,
  pill: styles.tPill,
};

export function ForecastChart({ forecast, day, mode, nowMinutes, actual, actualB = null, desktop, ariaLabel }: Props) {
  const hasActual = actual !== null;
  const wrapRef = useRef<HTMLDivElement>(null);
  const width = useElementWidth(wrapRef);
  const fontsVersion = useFontsVersion();
  const frame = desktop ? FRAME_DESKTOP : FRAME_MOBILE;
  const range = desktop ? forecast.chart.desktop_range : forecast.chart.mobile_range;

  const layout = useMemo(
    () =>
      width > 0
        ? layoutChart({
            width,
            frame,
            range,
            yMax: forecast.chart.y_max,
            threshold: forecast.chart.busy_threshold,
            day,
            mode,
            nowMinutes,
            hasActual,
            actual,
            actualB,
            measure: measureText,
          })
        : null,
    // fontsVersion: 글꼴이 내려오면 라벨 폭을 다시 재요(계산에는 안 쓰지만 다시 돌리는 신호예요).
    [width, frame, range, forecast, day, mode, nowMinutes, hasActual, actual, actualB, fontsVersion],
  );

  return (
    <div ref={wrapRef} className={styles.wrap} style={{ height: frame.height }}>
      {layout && (
        <svg
          className={styles.svg}
          width={layout.width}
          height={layout.height}
          viewBox={`0 0 ${layout.width} ${layout.height}`}
          role="img"
          aria-label={ariaLabel}
        >
          <line className={styles.base} x1={0} y1={layout.baseY} x2={layout.width} y2={layout.baseY} />
          {layout.ticks.map((t) => (
            <line key={t.key} className={styles.base} x1={t.x} y1={t.y1} x2={t.x} y2={t.y2} />
          ))}
          <path className={styles.band} d={layout.bandPath} />
          <line className={styles.threshold} x1={0} y1={layout.thresholdY} x2={layout.width} y2={layout.thresholdY} />
          {layout.vlines.map((v) => (
            <line key={v.key} className={styles[`v_${v.kind}`]} x1={v.x} y1={v.y1} x2={v.x} y2={v.y2} />
          ))}
          <path className={styles.forecast} d={layout.linePath} />
          {/* 환산 B 점선(끝난 공연): A 선 밑에 깔아 겹치는 곳에서는 A 선이 보이게 해요 */}
          {layout.actualBPaths.map((d, i) => (
            <path key={`actualB-${i}`} className={styles.actualB} d={d} />
          ))}
          {/* 실제 선(끝난 공연, 환산 A): 검정 1.75, 정시마다 흰 점 r 2.6 (메모 4절 6번) */}
          {layout.actualPaths.map((d, i) => (
            <path key={`actual-${i}`} className={styles.actual} d={d} />
          ))}
          {layout.actualDots.map((p) => (
            <circle key={`dot-${p.x}`} className={styles.actualDot} cx={p.x} cy={p.y} r={2.6} />
          ))}
          {layout.peak && <circle className={styles.peak} cx={layout.peak.x} cy={layout.peak.y} r={5} />}
          {layout.pill && (
            <rect
              className={styles.pill}
              x={layout.pill.x}
              y={layout.pill.y}
              width={layout.pill.width}
              height={layout.pill.height}
              rx={layout.pill.height / 2}
            />
          )}
          {layout.texts.map((t) => (
            <text
              key={t.key}
              className={`${TEXT_CLASS[t.kind] ?? ''} ${t.halo ? styles.halo : ''}`}
              x={t.x}
              y={t.y}
              textAnchor={t.anchor}
            >
              {t.text}
            </text>
          ))}
        </svg>
      )}
    </div>
  );
}
