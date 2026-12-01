// 끝난 공연의 예상·실제 비교표 줄(ChartSummaryCompare). 그리기와 나눠서 테스트해요.
// 실제 칸은 환산 B 요약이 있으면 'A …'·'B …' 두 줄, 없으면 환산 A 한 줄이에요(채점도 두 환산을 다 봐요).
// 퇴장 시작은 실시간 값에 바로 계산해 환산과 상관없어서 한 줄이에요.
import { COPY } from '../../copy';
import type { ActualDaySummary, ForecastDay } from '../../data/types';
import { formatCount } from '../../lib/format';

export interface CompareRow {
  label: string;
  forecast: string;
  /** 실제 칸의 줄들 */
  actual: string[];
}

export const carsAt = (value: number, time: string) => `${formatCount(value)}${COPY.unitCars} · ${time}`;

const peakText = (s: ActualDaySummary) => (s.peak ? carsAt(s.peak.value, s.peak.time) : COPY.empty);
const busyText = (s: ActualDaySummary) => (s.busy ? `${s.busy.from}~${s.busy.to}` : COPY.empty);

export function compareRows(
  day: ForecastDay,
  actual: ActualDaySummary,
  actualB: ActualDaySummary | null,
  actualExitStart: string | null,
): CompareRow[] {
  const { peak, busy, exit_start } = day.summary;
  const both = (pick: (s: ActualDaySummary) => string) =>
    actualB ? [COPY.chart.actualLineA(pick(actual)), COPY.chart.actualLineB(pick(actualB))] : [pick(actual)];
  return [
    { label: COPY.summary.peak, forecast: carsAt(peak.mid, peak.time), actual: both(peakText) },
    { label: COPY.summary.busy, forecast: busy ? `${busy.from}~${busy.to}` : COPY.empty, actual: both(busyText) },
    { label: COPY.summary.exitStart, forecast: exit_start, actual: [actualExitStart ?? COPY.empty] },
  ];
}
