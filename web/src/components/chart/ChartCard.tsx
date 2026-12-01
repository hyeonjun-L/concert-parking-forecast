import { useId } from 'react';
import { COPY } from '../../copy';
import type { AppData, ForecastDay } from '../../data/types';
import type { RealtimeState } from '../../data/useRealtime';
import { finishedActualDay } from '../../lib/actual';
import { formatClock } from '../../lib/clock';
import { NowNote } from '../NowNote';
import { VerdictBadge } from '../VerdictBadge';
import styles from './ChartCard.module.css';
import { ChartSummary, ChartSummaryCompare } from './ChartSummary';
import { chartAriaLabel, type ChartMode } from './chartLayout';
import { ForecastChart } from './ForecastChart';

interface Props {
  data: AppData;
  day: ForecastDay;
  mode: ChartMode;
  /** 오늘이 아닌 날이면 null: 지금 선과 NowNote를 그리지 않아요 */
  nowMinutes: number | null;
  desktop: boolean;
  realtime: { state: RealtimeState; retry: () => void };
  /** false면 지금 값 상자를 그리지 않아요(?now=로 미래 시각을 고정했을 때) */
  showNowNote?: boolean;
}

function Legend({ align, withActual, withActualB = false }: { align: 'start' | 'end'; withActual: boolean; withActualB?: boolean }) {
  return (
    <div aria-hidden="true" className={`${styles.legend} ${align === 'start' ? styles.legendStart : ''}`}>
      <span className={styles.legendItem}>
        <span className={styles.swatchLine} />
        {COPY.chart.legendForecast}
      </span>
      <span className={styles.legendItem}>
        <span className={styles.swatchBand} />
        {COPY.chart.legendBand}
      </span>
      {withActual && (
        <span className={styles.legendItem}>
          <span className={styles.swatchActual} />
          {withActualB ? COPY.chart.legendActualA : COPY.chart.legendActual}
        </span>
      )}
      {withActual && withActualB && (
        <span className={styles.legendItem}>
          <span className={styles.swatchActualB} />
          {COPY.chart.legendActualB}
        </span>
      )}
    </div>
  );
}

/** 본 주차장 예상 주차대수 카드: 제목·범례 → 그래프 → 요약 → 지금 값 → 80% 범위 설명 */
export function ChartCard({ data, day, mode, nowMinutes, desktop, realtime, showNowNote = true }: Props) {
  const titleId = useId();
  const nowText = nowMinutes === null ? null : formatClock(nowMinutes);
  const ended = mode === 'ended';
  const { verification, forecast, meta } = data;
  // 실제 값(actual-*.json)은 끝난 공연에서, 그날 채점을 마친 날만 그려요(lib/actual.ts).
  const actualDay = ended ? finishedActualDay(data.actual, day.date) : null;
  const hasActual = actualDay !== null;
  const actualExitStart = hasActual ? (verification.actual.exit_start[day.date] ?? null) : null;
  // 환산 B(점선·비교표 둘째 줄): 화면용 실제 값 파일에 있을 때만
  const actualB = actualDay?.series_b ?? null;
  const summaryB = actualDay?.summary_b ?? null;

  return (
    <section className={styles.card} aria-labelledby={titleId}>
      {ended ? (
        <>
          <div className={styles.titleRow}>
            <h2 id={titleId} className={styles.title}>
              {hasActual ? COPY.chart.titleWithActual : COPY.chart.title}
            </h2>
            {!hasActual && <VerdictBadge kind="pending" label={verification.verdict_kinds.pending} />}
          </div>
          <div className={styles.legendBelow}>
            <Legend align="start" withActual={hasActual} withActualB={actualB !== null} />
            {!hasActual && (
              <p className={styles.note}>{COPY.chart.beforeScoring}</p>
            )}
          </div>
        </>
      ) : (
        <div className={styles.titleRow}>
          <h2 id={titleId} className={styles.title}>
            {COPY.chart.title}
          </h2>
          <Legend align="end" withActual={false} />
        </div>
      )}
      <ForecastChart
        forecast={forecast}
        day={day}
        mode={mode}
        nowMinutes={ended ? null : nowMinutes}
        actual={actualDay?.series ?? null}
        actualB={actualB}
        desktop={desktop}
        ariaLabel={chartAriaLabel(
          day,
          ended ? null : nowText,
          actualDay ? { peak: actualDay.summary.peak, exitStart: actualExitStart, peakB: summaryB?.peak ?? null } : null,
        )}
      />
      {actualDay ? (
        <ChartSummaryCompare day={day} actual={actualDay.summary} actualB={summaryB} actualExitStart={actualExitStart} />
      ) : (
        <ChartSummary day={day} />
      )}
      {!ended && nowText !== null && showNowNote && (
        <NowNote state={realtime.state} nowText={nowText} explain={meta.realtime.explain} onRetry={realtime.retry} />
      )}
      <p className={styles.note}>{COPY.chart.rangeNote}</p>
    </section>
  );
}
