import { COPY } from '../../copy';
import type { ActualDaySummary, ForecastDay } from '../../data/types';
import { formatCount, formatRange } from '../../lib/format';
import styles from './ChartCard.module.css';

const carsAt = (value: number, time: string) => `${formatCount(value)}${COPY.unitCars} · ${time}`;

/** 끝난 공연(실제 값 있음): 예상·실제 표(MobileEnded 아트보드). 실제 퇴장 시작은 verification 값이에요. */
export function ChartSummaryCompare({
  day,
  actual,
  actualExitStart,
}: {
  day: ForecastDay;
  actual: ActualDaySummary;
  actualExitStart: string | null;
}) {
  const { peak, busy, exit_start } = day.summary;
  const rows = [
    {
      label: COPY.summary.peak,
      forecast: carsAt(peak.mid, peak.time),
      actual: actual.peak ? carsAt(actual.peak.value, actual.peak.time) : COPY.empty,
    },
    {
      label: COPY.summary.busy,
      forecast: busy ? `${busy.from}~${busy.to}` : COPY.empty,
      actual: actual.busy ? `${actual.busy.from}~${actual.busy.to}` : COPY.empty,
    },
    { label: COPY.summary.exitStart, forecast: exit_start, actual: actualExitStart ?? COPY.empty },
  ];
  return (
    <table className={styles.compareTable}>
      <thead>
        <tr>
          <th scope="col" />
          <th scope="col">{COPY.chart.legendForecast}</th>
          <th scope="col">{COPY.chart.legendActual}</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => (
          <tr key={r.label}>
            <th scope="row">{r.label}</th>
            <td className={styles.compareForecast}>{r.forecast}</td>
            <td>{r.actual}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** 그래프 아래 3칸: 최대(시각·80% 범위), 붐비는 시간, 퇴장 시작 */
export function ChartSummary({ day }: { day: ForecastDay }) {
  const { peak, busy, exit_start } = day.summary;
  return (
    <dl className={styles.summary}>
      <div>
        <dt>{COPY.summary.peak}</dt>
        <dd>
          {formatCount(peak.mid)}
          {COPY.unitCars}
          <span className={styles.summarySub}>
            {peak.time} · {COPY.summary.range} {formatRange(peak.lo, peak.hi)}
          </span>
        </dd>
      </div>
      <div>
        <dt>{COPY.summary.busy}</dt>
        <dd>{busy ? `${busy.from}~${busy.to}` : COPY.empty}</dd>
      </div>
      <div>
        <dt>{COPY.summary.exitStart}</dt>
        <dd>{exit_start}</dd>
      </div>
    </dl>
  );
}
