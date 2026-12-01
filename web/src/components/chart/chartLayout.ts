// ForecastChart의 좌표와 라벨 자리 계산(구현 메모 4절). 그리기와 나눠서 테스트해요.
// 값은 모두 데이터에서 오고, 여기 숫자는 아트보드의 픽셀 배치예요.
import { COPY } from '../../copy';
import type { ForecastDay } from '../../data/types';
import { clockToMinutes, formatClock } from '../../lib/clock';
import { formatCount, formatRange } from '../../lib/format';

export type ChartMode = 'pre' | 'exit' | 'ended';
export interface Font {
  size: number;
  weight: number;
}
export type Measure = (text: string, font: Font) => number;

export interface ChartFrame {
  height: number;
  plotTop: number;
  plotBottom: number;
  axisLabelY: number;
  /** 범위 끝 시각에도 눈금을 둘지(데스크톱 02:00) */
  endTick: boolean;
}

// 위 24px은 라벨 줄, 플롯 높이는 모바일 150·데스크톱 270이에요.
export const FRAME_MOBILE: ChartFrame = { height: 196, plotTop: 24, plotBottom: 174, axisLabelY: 191, endTick: false };
export const FRAME_DESKTOP: ChartFrame = { height: 316, plotTop: 24, plotBottom: 294, axisLabelY: 311, endTick: true };

// 라벨 줄: 기준선 y와, 그 줄 라벨이 붙는 세로선이 시작하는 y (아트보드: 맨 윗줄 15.5/6, 둘째 줄 38/36)
const ROWS = [
  { baseline: 15.5, lineTop: 6 },
  { baseline: 38, lineTop: 36 },
  { baseline: 54, lineTop: 52 },
] as const;
const LABEL_GAP = 5;
const PILL = { top: 1, height: 20, padX: 10, baseline: 15.5 };
const NOW_LINE_TOP = 20;
const PEAK_LABEL_LIFT = 7;
const THRESHOLD_LABEL = { x: 1, lift: 6 };
const SHOW_LABEL_DROP = 8;
const BOTTOM_ROW_STEP = 16;
const TICK_LEN = 4;
const TICK_STEP_MIN = 180;
const COLLISION_PAD = 2;
const ACTUAL_DOT_EVERY_MIN = 60;

export type TextKind = 'threshold' | 'peak' | 'exit' | 'secondExit' | 'showStart' | 'tick' | 'pill';
export type LineKind = 'showStart' | 'exit' | 'secondExit' | 'now';
type Anchor = 'start' | 'middle' | 'end';

export interface TextItem {
  key: string;
  kind: TextKind;
  text: string;
  x: number;
  y: number;
  anchor: Anchor;
  /** 흰 테두리(halo)로 선 위에서도 읽히게 */
  halo: boolean;
}

export interface VLine {
  key: string;
  kind: LineKind;
  x: number;
  y1: number;
  y2: number;
}

export interface ChartInput {
  width: number;
  frame: ChartFrame;
  range: readonly [string, string];
  yMax: number;
  threshold: number;
  day: ForecastDay;
  mode: ChartMode;
  /** 그 날짜 00:00부터의 분. null이면 지금 선을 그리지 않아요 */
  nowMinutes: number | null;
  /** 실제 선이 있으면 최대 라벨을 '예상 최대'로 적어요 */
  hasActual: boolean;
  /** 끝난 공연의 실제 10분 값(actual-*.json, 환산 A). 없으면 실제 선을 그리지 않아요 */
  actual?: { start: string; step_min: number; value: (number | null)[] } | null;
  /** 같은 날 환산 B 10분 값(actual-*.json series_b). 있으면 점선으로 함께 그려요 */
  actualB?: { start: string; step_min: number; value: (number | null)[] } | null;
  measure: Measure;
}

export interface ChartLayout {
  width: number;
  height: number;
  baseY: number;
  bandPath: string;
  linePath: string;
  /** 실제 선(환산 A): 빈 값(null)에서 끊긴 조각들 */
  actualPaths: string[];
  /** 실제 선의 흰 점: 1시간마다(사용자 결정, 시안과 같은 간격). 환산 A 선에만 찍어요 */
  actualDots: { x: number; y: number }[];
  /** 환산 B 점선: 빈 값에서 끊긴 조각들(점은 없음) */
  actualBPaths: string[];
  thresholdY: number;
  vlines: VLine[];
  peak: { x: number; y: number } | null;
  pill: { x: number; y: number; width: number; height: number } | null;
  texts: TextItem[];
  ticks: { key: string; x: number; y1: number; y2: number }[];
}

export const FONTS: Record<TextKind, Font> = {
  threshold: { size: 12, weight: 700 },
  peak: { size: 13, weight: 800 },
  exit: { size: 12, weight: 700 },
  secondExit: { size: 12, weight: 500 },
  showStart: { size: 12, weight: 500 },
  tick: { size: 12, weight: 400 },
  pill: { size: 12, weight: 700 },
};

interface Box {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

function textBox(x: number, y: number, anchor: Anchor, width: number, font: Font): Box {
  const left = anchor === 'start' ? x : anchor === 'end' ? x - width : x - width / 2;
  return { left, right: left + width, top: y - font.size * 0.8, bottom: y + font.size * 0.25 };
}

const overlaps = (a: Box, b: Box) =>
  a.left < b.right + COLLISION_PAD &&
  b.left < a.right + COLLISION_PAD &&
  a.top < b.bottom + COLLISION_PAD &&
  b.top < a.bottom + COLLISION_PAD;

/** 글자 상자가 세로선을 가로지르는지(선이 상자 높이와 겹치고, 상자 가로 범위 안에 있으면) */
const crossesLine = (b: Box, l: VLine) =>
  l.x > b.left - COLLISION_PAD && l.x < b.right + COLLISION_PAD && l.y1 < b.bottom && l.y2 > b.top;

const round1 = (n: number) => Math.round(n * 10) / 10;

const LINE_ORDER: Record<LineKind, number> = { showStart: 0, exit: 1, secondExit: 2, now: 3 };

export function layoutChart(input: ChartInput): ChartLayout {
  const { width: W, frame, day, measure } = input;
  const start = clockToMinutes(input.range[0]);
  const end = clockToMinutes(input.range[1]);
  const xOf = (min: number) => ((min - start) / (end - start)) * W;
  const yOf = (v: number) => frame.plotBottom - ((frame.plotBottom - frame.plotTop) * v) / input.yMax;
  const inRange = (min: number) => min >= start && min <= end;

  // 예보 선과 80% 띠: 10분 값을 직선으로 이어요(메모 4절에서 허용).
  const s = day.series;
  const s0 = clockToMinutes(s.start);
  const points: { x: number; mid: number; lo: number; hi: number }[] = [];
  s.mid.forEach((mid, i) => {
    const min = s0 + i * s.step_min;
    if (!inRange(min)) return;
    points.push({ x: xOf(min), mid: yOf(mid), lo: yOf(s.lo[i] ?? mid), hi: yOf(s.hi[i] ?? mid) });
  });
  const linePath = points.map((p, i) => `${i ? 'L' : 'M'}${round1(p.x)},${round1(p.mid)}`).join('');
  const bandPath = points.length
    ? points.map((p, i) => `${i ? 'L' : 'M'}${round1(p.x)},${round1(p.hi)}`).join('') +
      [...points]
        .reverse()
        .map((p) => `L${round1(p.x)},${round1(p.lo)}`)
        .join('') +
      'Z'
    : '';

  // 실제 선(끝난 공연): 빈 값에서 끊어요. 환산 A 선에는 정시마다 흰 점, 환산 B 점선에는 점이 없어요.
  const seriesPaths = (
    series: { start: string; step_min: number; value: (number | null)[] },
    dots: { x: number; y: number }[] | null,
  ) => {
    const paths: string[] = [];
    const s0 = clockToMinutes(series.start);
    let segment: string[] = [];
    const flush = () => {
      if (segment.length > 1) paths.push(segment.join(''));
      segment = [];
    };
    series.value.forEach((v, i) => {
      const min = s0 + i * series.step_min;
      if (v === null || !inRange(min)) {
        flush();
        return;
      }
      const x = round1(xOf(min));
      const y = round1(yOf(v));
      segment.push(`${segment.length ? 'L' : 'M'}${x},${y}`);
      if (dots && min % ACTUAL_DOT_EVERY_MIN === 0) dots.push({ x, y });
    });
    flush();
    return paths;
  };
  const actualDots: { x: number; y: number }[] = [];
  const actualPaths = input.actual ? seriesPaths(input.actual, actualDots) : [];
  // B 선은 A 선이 있을 때만 그려요(채점을 마친 날)
  const actualBPaths = input.actual && input.actualB ? seriesPaths(input.actualB, null) : [];

  const boxes: Box[] = [];
  const texts: TextItem[] = [];
  const vlines: VLine[] = [];
  const fits = (b: Box) => b.left >= 0 && b.right <= W;
  const free = (b: Box) => boxes.every((o) => !overlaps(o, b));

  // 2,000대 기준선 라벨(왼쪽 위)
  const thresholdY = yOf(input.threshold);
  texts.push({
    key: 'threshold',
    kind: 'threshold',
    text: `${formatCount(input.threshold)}${COPY.unitCars}`,
    x: THRESHOLD_LABEL.x,
    y: round1(thresholdY - THRESHOLD_LABEL.lift),
    anchor: 'start',
    halo: true,
  });

  // '지금' 알약: 맨 윗줄, 선 가운데(끝에 닿으면 안쪽으로 밀어요)
  let pill: ChartLayout['pill'] = null;
  if (input.mode !== 'ended' && input.nowMinutes !== null && inRange(input.nowMinutes)) {
    const x = xOf(input.nowMinutes);
    const text = `${COPY.chart.now} ${formatClock(input.nowMinutes)}`;
    const w = measure(text, FONTS.pill) + PILL.padX * 2;
    const left = Math.min(Math.max(x - w / 2, 0), W - w);
    pill = { x: round1(left), y: PILL.top, width: round1(w), height: PILL.height };
    boxes.push({ left, right: left + w, top: PILL.top, bottom: PILL.top + PILL.height });
    texts.push({ key: 'pill', kind: 'pill', text, x: round1(left + w / 2), y: PILL.baseline, anchor: 'middle', halo: false });
    vlines.push({ key: 'now', kind: 'now', x: round1(x), y1: NOW_LINE_TOP, y2: frame.plotBottom });
  }

  // 선 옆 라벨: 정해 둔 순서대로 줄과 쪽을 바꿔 보며, 화면 안이고 다른 라벨과 겹치지 않는 첫 자리에 둬요.
  type Try = { row: 0 | 1 | 2; side: 'right' | 'left' };
  const besideLine = (key: string, kind: TextKind, text: string, lineX: number, tries: Try[]) => {
    const font = FONTS[kind];
    const w = measure(text, font);
    const candidate = (t: Try) => {
      const x = t.side === 'right' ? lineX + LABEL_GAP : lineX - LABEL_GAP;
      const anchor: Anchor = t.side === 'right' ? 'start' : 'end';
      const y = ROWS[t.row].baseline;
      return { t, x, y, anchor, box: textBox(x, y, anchor, w, font) };
    };
    const all = tries.map(candidate);
    // '지금' 선(진한 실선)을 가로지르지 않는 자리를 먼저 찾아요
    const nowLine = vlines.find((v) => v.kind === 'now');
    const offNow = (b: Box) => !nowLine || !crossesLine(b, nowLine);
    const chosen =
      all.find((c) => fits(c.box) && free(c.box) && offNow(c.box)) ??
      all.find((c) => fits(c.box) && free(c.box)) ??
      all.find((c) => fits(c.box)) ??
      all[0]!;
    boxes.push(chosen.box);
    texts.push({ key, kind, text, x: round1(chosen.x), y: chosen.y, anchor: chosen.anchor, halo: chosen.t.row > 0 });
    return ROWS[chosen.t.row].lineTop;
  };

  // 퇴장 시작: 공연 전·끝난 공연은 맨 윗줄 오른쪽(넘치면 왼쪽), 퇴장 중은 둘째 줄 왼쪽
  const exitMin = clockToMinutes(day.summary.exit_start);
  if (inRange(exitMin)) {
    const x = xOf(exitMin);
    const tries: Try[] =
      input.mode === 'exit'
        ? [
            { row: 1, side: 'left' },
            { row: 1, side: 'right' },
            { row: 2, side: 'left' },
            { row: 2, side: 'right' },
          ]
        : [
            { row: 0, side: 'right' },
            { row: 0, side: 'left' },
            { row: 1, side: 'left' },
            { row: 1, side: 'right' },
            { row: 2, side: 'left' },
            { row: 2, side: 'right' },
          ];
    const top = besideLine('exit', 'exit', `${COPY.chart.exitStart} ${day.summary.exit_start}`, x, tries);
    vlines.push({ key: 'exit', kind: 'exit', x: round1(x), y1: top, y2: frame.plotBottom });
  }

  // 두 번째 퇴장: 둘째 줄 오른쪽(넘치면 왼쪽)
  if (day.summary.second_exit) {
    const m = clockToMinutes(day.summary.second_exit);
    if (inRange(m)) {
      const x = xOf(m);
      const top = besideLine('secondExit', 'secondExit', `${COPY.chart.secondExit} ${day.summary.second_exit}`, x, [
        { row: 1, side: 'right' },
        { row: 1, side: 'left' },
        { row: 2, side: 'right' },
        { row: 2, side: 'left' },
      ]);
      vlines.push({ key: 'secondExit', kind: 'secondExit', x: round1(x), y1: top, y2: frame.plotBottom });
    }
  }

  // 최대 점과 라벨(띠 상한 7px 위 가운데). 퇴장 중이거나 다른 라벨과 겹치면 라벨 없이 점만 둬요.
  let peak: ChartLayout['peak'] = null;
  const peakMin = clockToMinutes(day.summary.peak.time);
  if (inRange(peakMin)) {
    const x = xOf(peakMin);
    peak = { x: round1(x), y: round1(yOf(day.summary.peak.mid)) };
    if (input.mode !== 'exit') {
      const text = `${input.hasActual ? COPY.chart.peakForecast : COPY.chart.peak} ${formatCount(day.summary.peak.mid)}${COPY.unitCars}`;
      const w = measure(text, FONTS.peak);
      const cx = Math.min(Math.max(x, w / 2), W - w / 2);
      const y = yOf(day.summary.peak.hi) - PEAK_LABEL_LIFT;
      const box = textBox(cx, y, 'middle', w, FONTS.peak);
      if (free(box)) {
        boxes.push(box);
        texts.push({ key: 'peak', kind: 'peak', text, x: round1(cx), y: round1(y), anchor: 'middle', halo: true });
      }
    }
  }

  // 공연 시작(예보에 더한 공연의 시작 시각): 선 왼쪽 아래. 겹치면 한 줄 위로 올려요.
  const starts = [...new Set(day.performances.filter((p) => p.in_forecast).flatMap((p) => p.start))].sort(
    (a, b) => clockToMinutes(a) - clockToMinutes(b),
  );
  for (const t of starts) {
    const m = clockToMinutes(t);
    if (!inRange(m)) continue;
    const x = xOf(m);
    vlines.push({ key: `show-${t}`, kind: 'showStart', x: round1(x), y1: frame.plotTop, y2: frame.plotBottom });
    const text = `${COPY.chart.showStart} ${t}`;
    const w = measure(text, FONTS.showStart);
    // 메모: 겹치면 두 번째 라벨을 다른 줄로 옮겨요. 그래서 같은 쪽(왼쪽)에서 줄을 먼저 바꿔 보고, 그다음 오른쪽을 봐요.
    const candidates = (['left', 'right'] as const).flatMap((side) =>
      [0, 1, 2].map((k) => {
        const y = frame.plotBottom - SHOW_LABEL_DROP - k * BOTTOM_ROW_STEP;
        const lx = side === 'left' ? x - LABEL_GAP : x + LABEL_GAP;
        const anchor: Anchor = side === 'left' ? 'end' : 'start';
        return { lx, y, anchor, box: textBox(lx, y, anchor, w, FONTS.showStart) };
      }),
    );
    // 세로선 위에 글자가 얹히지 않게 해요: 다른 세로선을 모두 피하는 자리 → '지금' 선(진한 실선)만 피하는 자리 → 예전 규칙
    const others = vlines.filter((v) => v.key !== `show-${t}`);
    const nowLine = others.find((v) => v.kind === 'now');
    const clearOf = (b: Box, lines: VLine[]) => lines.every((l) => !crossesLine(b, l));
    const chosen =
      candidates.find((c) => fits(c.box) && free(c.box) && clearOf(c.box, others)) ??
      candidates.find((c) => fits(c.box) && free(c.box) && (!nowLine || !crossesLine(c.box, nowLine))) ??
      candidates.find((c) => fits(c.box) && free(c.box)) ??
      candidates[0]!;
    boxes.push(chosen.box);
    texts.push({ key: `show-${t}`, kind: 'showStart', text, x: round1(chosen.lx), y: chosen.y, anchor: chosen.anchor, halo: true });
  }

  // 눈금: 범위 시작부터 3시간 간격(+데스크톱은 끝 02:00)
  const tickMins: number[] = [];
  for (let m = start; m <= end; m += TICK_STEP_MIN) tickMins.push(m);
  if (frame.endTick && tickMins.at(-1) !== end) tickMins.push(end);
  const ticks = tickMins.map((m) => {
    const x = round1(xOf(m));
    texts.push({
      key: `tick-${m}`,
      kind: 'tick',
      text: formatClock(m),
      x,
      y: frame.axisLabelY,
      anchor: x <= 0 ? 'start' : x >= W ? 'end' : 'middle',
      halo: false,
    });
    return { key: `tick-${m}`, x, y1: frame.plotBottom, y2: frame.plotBottom + TICK_LEN };
  });

  vlines.sort((a, b) => LINE_ORDER[a.kind] - LINE_ORDER[b.kind]);
  return {
    width: W,
    height: frame.height,
    baseY: frame.plotBottom,
    bandPath,
    linePath,
    actualPaths,
    actualDots,
    actualBPaths,
    thresholdY: round1(thresholdY),
    vlines,
    peak,
    pill,
    texts,
    ticks,
  };
}

/** svg aria-label: 핵심 숫자를 문장으로 (메모 4절 접근성). 실제 값이 있으면 실제 최대·퇴장 시작도 붙여요.
 *  환산 B 최대(peakB)가 있으면 실제 최대를 환산 A·B로 나눠 적어요. */
export function chartAriaLabel(
  day: ForecastDay,
  nowText: string | null,
  actual?: {
    peak: { time: string; value: number } | null;
    exitStart: string | null;
    peakB?: { time: string; value: number } | null;
  } | null,
): string {
  const { busy, peak, exit_start } = day.summary;
  const parts: string[] = [];
  if (busy) parts.push(`${COPY.summary.busy} ${busy.from}~${busy.to}`);
  parts.push(
    `${COPY.chart.peak} ${formatCount(peak.mid)}${COPY.unitCars}(${peak.time}, ${COPY.summary.range} ${formatRange(peak.lo, peak.hi)})`,
  );
  parts.push(`${COPY.chart.exitStart} ${exit_start}`);
  if (nowText) parts.push(`${COPY.chart.now} ${nowText}`);
  const title = actual ? COPY.chart.titleWithActual : COPY.chart.title;
  let label = `${day.label} ${title} 그래프. ${parts.join(', ')}.`;
  if (actual) {
    const a: string[] = [];
    const peakText = (p: { time: string; value: number }) => `${COPY.chart.peak} ${formatCount(p.value)}${COPY.unitCars}(${p.time})`;
    if (actual.peakB) {
      if (actual.peak) a.push(`${COPY.chart.legendActualA} ${peakText(actual.peak)}`);
      a.push(`${COPY.chart.legendActualB} ${peakText(actual.peakB)}`);
    } else if (actual.peak) {
      a.push(`${COPY.chart.legendActual} ${peakText(actual.peak)}`);
    }
    if (actual.exitStart) a.push(`${COPY.chart.legendActual} ${COPY.chart.exitStart} ${actual.exitStart}`);
    if (a.length) label += ` ${a.join(', ')}.`;
  }
  return label;
}
