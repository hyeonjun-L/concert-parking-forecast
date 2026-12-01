import { describe, expect, it } from 'vitest';
import forecastJson from '../../../public/data/forecast-2026-11-27_29.json';
import type { ForecastFile } from '../../data/types';
import { clockToMinutes } from '../../lib/clock';
import { chartAriaLabel, FRAME_DESKTOP, FRAME_MOBILE, layoutChart, type ChartInput, type Measure } from './chartLayout';

const forecast = forecastJson as ForecastFile;
const [fri, sat] = forecast.days as [ForecastFile['days'][number], ForecastFile['days'][number]];

// 글자 폭 어림(Noto Sans KR에 가깝게): 한글 1em, 숫자 0.56em, 띄어쓰기 0.23em, 콜론·쉼표 0.27em
const EM: Record<string, number> = { ' ': 0.23, ':': 0.27, ',': 0.27, '~': 0.6 };
const measure: Measure = (text, font) =>
  [...text].reduce((w, ch) => w + font.size * (/[가-힣]/.test(ch) ? 1 : (EM[ch] ?? 0.56)), 0);

const base = (over: Partial<ChartInput>): ChartInput => ({
  width: 326,
  frame: FRAME_MOBILE,
  range: forecast.chart.mobile_range,
  yMax: forecast.chart.y_max,
  threshold: forecast.chart.busy_threshold,
  day: sat,
  mode: 'pre',
  nowMinutes: clockToMinutes('14:00'),
  hasActual: false,
  measure,
  ...over,
});

const text = (l: ReturnType<typeof layoutChart>, key: string) => l.texts.find((t) => t.key === key);
const line = (l: ReturnType<typeof layoutChart>, key: string) => l.vlines.find((v) => v.key === key);

describe('모바일 공연 전 (토 14:00) — MobileFull 아트보드 좌표', () => {
  const l = layoutChart(base({}));
  it('2,000대 기준선과 라벨', () => {
    expect(l.thresholdY).toBe(88.3);
    expect(text(l, 'threshold')).toMatchObject({ text: '2,000대', x: 1, y: 82.3 });
  });
  it('세로선 위치와 시작 높이', () => {
    expect(line(l, 'now')).toMatchObject({ x: 50.2, y1: 20, y2: 174 });
    expect(line(l, 'exit')).toMatchObject({ x: 209, y1: 6 });
    expect(line(l, 'secondExit')).toMatchObject({ x: 217.3, y1: 36 });
    expect(line(l, 'show-18:00')).toMatchObject({ x: 150.5, y1: 24 });
  });
  it('라벨 자리', () => {
    expect(text(l, 'exit')).toMatchObject({ text: '퇴장 시작 20:20', x: 214, y: 15.5, anchor: 'start' });
    expect(text(l, 'secondExit')).toMatchObject({ text: '두 번째 퇴장 20:40', x: 222.3, y: 38, anchor: 'start' });
    expect(text(l, 'show-18:00')).toMatchObject({ text: '공연 시작 18:00', x: 145.5, y: 166, anchor: 'end' });
    expect(text(l, 'pill')).toMatchObject({ text: '지금 14:00' });
  });
  it('최대 점과 라벨(띠 상한 7px 위)', () => {
    expect(l.peak).toEqual({ x: 137.9, y: 65.8 });
    expect(text(l, 'peak')).toMatchObject({ text: '최대 2,525대', x: 137.9, y: 42.7 });
  });
  it('눈금 12·15·18·21·00시', () => {
    expect(l.ticks.map((t) => t.x)).toEqual([0, 75.2, 150.5, 225.7, 300.9]);
    expect(l.texts.filter((t) => t.kind === 'tick').map((t) => t.text)).toEqual(['12:00', '15:00', '18:00', '21:00', '00:00']);
  });
});

describe('모바일 퇴장 중 (토 20:35) — MobileExit 아트보드', () => {
  const l = layoutChart(base({ mode: 'exit', nowMinutes: clockToMinutes('20:35') }));
  it('퇴장 시작은 둘째 줄 선 왼쪽, 선은 36부터', () => {
    expect(text(l, 'exit')).toMatchObject({ x: 204, y: 38, anchor: 'end', halo: true });
    expect(line(l, 'exit')).toMatchObject({ y1: 36 });
    expect(line(l, 'now')).toMatchObject({ x: 215.2 });
  });
  it('최대 라벨은 빼고 점만 둬요', () => {
    expect(text(l, 'peak')).toBeUndefined();
    expect(l.peak).not.toBeNull();
  });
});

describe('금요일(퇴장이 늦은 날) 모바일', () => {
  const l = layoutChart(base({ day: fri, nowMinutes: clockToMinutes('14:00') }));
  it('오른쪽 끝을 넘는 라벨(두 번째 퇴장 22:40)은 선 왼쪽으로 뒤집어요', () => {
    expect(text(l, 'secondExit')).toMatchObject({ text: '두 번째 퇴장 22:40', anchor: 'end' });
  });
  it('공연 시작이 두 번이면 세로선도 두 개고, 라벨은 겹치지 않게 다른 줄이에요', () => {
    const shows = l.texts.filter((t) => t.kind === 'showStart');
    expect(shows.map((t) => t.text)).toEqual(['공연 시작 19:00', '공연 시작 20:00']);
    expect(new Set(shows.map((t) => t.y)).size).toBe(2);
    expect(l.vlines.filter((v) => v.kind === 'showStart')).toHaveLength(2);
  });
  it('모든 라벨이 화면 안에 있어요', () => {
    for (const t of l.texts) {
      const w = measure(t.text, { size: 12, weight: 700 });
      const left = t.anchor === 'start' ? t.x : t.anchor === 'end' ? t.x - w : t.x - w / 2;
      expect(left).toBeGreaterThanOrEqual(-0.5);
      expect(left + w).toBeLessThanOrEqual(326.5);
    }
  });
});

describe('데스크톱', () => {
  const l = layoutChart(
    base({ width: 660, frame: FRAME_DESKTOP, range: forecast.chart.desktop_range, nowMinutes: clockToMinutes('14:00') }),
  );
  it('06:00~02:00, 3시간 눈금과 끝 02:00', () => {
    expect(l.texts.filter((t) => t.kind === 'tick').map((t) => t.text)).toEqual([
      '06:00',
      '09:00',
      '12:00',
      '15:00',
      '18:00',
      '21:00',
      '00:00',
      '02:00',
    ]);
    expect(l.ticks.map((t) => t.x)).toEqual([0, 99, 198, 297, 396, 495, 594, 660]);
  });
  it('Desktop 아트보드 좌표', () => {
    expect(l.thresholdY).toBe(139.7);
    expect(line(l, 'exit')).toMatchObject({ x: 473 });
    expect(line(l, 'now')).toMatchObject({ x: 264 });
    expect(l.peak).toEqual({ x: 379.5, y: 99.2 });
    expect(text(l, 'peak')).toMatchObject({ y: 63.3 });
  });
});

describe('끝난 공연·지금 표시', () => {
  it('끝난 공연에는 지금 선이 없어요', () => {
    const l = layoutChart(base({ mode: 'ended', nowMinutes: clockToMinutes('14:00') }));
    expect(line(l, 'now')).toBeUndefined();
    expect(l.pill).toBeNull();
  });
  it('실제 선이 있으면 최대 라벨이 예상 최대예요', () => {
    const l = layoutChart(base({ mode: 'ended', nowMinutes: null, hasActual: true }));
    expect(text(l, 'peak')?.text).toBe('예상 최대 2,525대');
  });
  it('범위 밖 시각(모바일 12:00 전)에는 지금 선을 그리지 않아요', () => {
    const l = layoutChart(base({ nowMinutes: clockToMinutes('10:00') }));
    expect(line(l, 'now')).toBeUndefined();
  });
});

describe('실제 선(끝난 공연)', () => {
  const value = sat.series.mid.map((v, i) => (i >= 84 && i <= 86 ? null : v + 40)); // 20:00~20:20 빈 값
  const l = layoutChart(
    base({ mode: 'ended', nowMinutes: null, hasActual: true, actual: { start: '06:00', step_min: 10, value } }),
  );
  it('빈 값에서 선이 끊겨요(두 조각)', () => {
    expect(l.actualPaths).toHaveLength(2);
  });
  it('흰 점은 정시마다(모바일 12:00~01:00, 20:00은 빈 값이라 빼요)', () => {
    expect(l.actualDots).toHaveLength(13);
    expect(l.actualDots[0]).toMatchObject({ x: 0 });
    expect(l.actualDots.at(-1)).toMatchObject({ x: 326 });
  });
  it('실제 값이 없으면 선도 점도 없어요', () => {
    const none = layoutChart(base({}));
    expect(none.actualPaths).toEqual([]);
    expect(none.actualDots).toEqual([]);
    expect(none.actualBPaths).toEqual([]);
  });
});

describe('환산 B 점선(끝난 공연)', () => {
  const value = sat.series.mid.map((v, i) => (i >= 84 && i <= 86 ? null : v + 40));
  const valueB = sat.series.mid.map((v, i) => (i === 90 ? null : v + 200)); // 21:00 빈 값
  const actual = { start: '06:00', step_min: 10, value };
  const actualB = { start: '06:00', step_min: 10, value: valueB };
  const l = layoutChart(base({ mode: 'ended', nowMinutes: null, hasActual: true, actual, actualB }));
  it('B 선도 빈 값에서 끊기고(두 조각), 흰 점은 A 선에만 찍어요', () => {
    expect(l.actualBPaths).toHaveLength(2);
    expect(l.actualDots).toHaveLength(13);
  });
  it('B 선은 같은 시각의 A 선보다 위(값이 크면 y가 작아요)', () => {
    const firstY = (d: string) => Number(d.split(',')[1]!.split('L')[0]);
    expect(firstY(l.actualBPaths[0]!)).toBeLessThan(firstY(l.actualPaths[0]!));
  });
  it('A 선이 없으면 B 선만 그리지 않아요', () => {
    const onlyB = layoutChart(base({ mode: 'ended', nowMinutes: null, hasActual: false, actualB }));
    expect(onlyB.actualBPaths).toEqual([]);
  });
});

describe('chartAriaLabel', () => {
  it('실제 값이 있으면 실제 최대·퇴장 시작을 붙여요', () => {
    expect(chartAriaLabel(sat, null, { peak: { time: '17:30', value: 2570 }, exitStart: '20:30' })).toBe(
      '11/28(토) 본 주차장 주차대수 그래프. 붐비는 시간 15:40~20:20, 최대 2,525대(17:30, 80% 범위 2,150~2,900), 퇴장 시작 20:20. 실제 최대 2,570대(17:30), 실제 퇴장 시작 20:30.',
    );
  });
  it('환산 B 최대가 있으면 실제 최대를 A·B로 나눠 적어요', () => {
    expect(
      chartAriaLabel(sat, null, {
        peak: { time: '17:40', value: 1926 },
        peakB: { time: '17:40', value: 2158 },
        exitStart: '20:40',
      }),
    ).toBe(
      '11/28(토) 본 주차장 주차대수 그래프. 붐비는 시간 15:40~20:20, 최대 2,525대(17:30, 80% 범위 2,150~2,900), 퇴장 시작 20:20. 실제(환산 A) 최대 1,926대(17:40), 실제(환산 B) 최대 2,158대(17:40), 실제 퇴장 시작 20:40.',
    );
  });
  it('핵심 숫자를 문장으로 적어요', () => {
    expect(chartAriaLabel(sat, '14:00')).toBe(
      '11/28(토) 본 주차장 예상 주차대수 그래프. 붐비는 시간 15:40~20:20, 최대 2,525대(17:30, 80% 범위 2,150~2,900), 퇴장 시작 20:20, 지금 14:00.',
    );
  });
});

describe('공연 시작 라벨이 지금 선에 얹히지 않게 (모바일 토 15:25)', () => {
  const l = layoutChart(base({ nowMinutes: clockToMinutes('15:25') }));
  const now = line(l, 'now')!;
  const label = text(l, 'show-18:00')!;
  it('라벨이 지금 선을 가로지르지 않아요', () => {
    const w = measure(label.text, { size: 12, weight: 500 });
    const left = label.anchor === 'end' ? label.x - w : label.x;
    expect(now.x < left - 2 || now.x > left + w + 2).toBe(true);
  });
  it('지금 선과 멀면 예전 자리(선 왼쪽 아래) 그대로', () => {
    expect(text(layoutChart(base({})), 'show-18:00')).toMatchObject({ x: 145.5, y: 166, anchor: 'end' });
  });
});

describe('두 번째 퇴장 라벨도 지금 선을 피해요 (모바일 토 21:50, 퇴장 중)', () => {
  const l = layoutChart(base({ mode: 'exit', nowMinutes: clockToMinutes('21:50') }));
  it('라벨이 지금 선을 가로지르지 않아요', () => {
    const now = line(l, 'now')!;
    const label = text(l, 'secondExit')!;
    const w = measure(label.text, { size: 12, weight: 500 });
    const left = label.anchor === 'end' ? label.x - w : label.x;
    expect(now.x < left - 2 || now.x > left + w + 2).toBe(true);
  });
});
