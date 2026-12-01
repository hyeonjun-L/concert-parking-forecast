// web/public/data/*.json 형식 (analysis/export_web.py가 만들어요). 화면은 읽기만 해요.

export type VenueKey = 'kspo' | 'olympic_hall' | 'handball' | 'woori';
export type GateKey = 'south2' | 'north2' | 'east2';
export type DayType = '평일' | '토' | '일·휴일';
export type VerdictKind = 'pending' | 'correct' | 'split' | 'wrong' | 'void';
/** 'HH:MM'. 06:00보다 이른 시각은 다음 날이에요. '01:00(다음 날)'처럼 꼬리가 붙기도 해요. */
export type ClockTime = string;
/** 'YYYY-MM-DD' (한국 날짜) */
export type IsoDate = string;

// ---------- meta.json ----------
/** 옛 칸 meta.forecasts[]의 항목. meta.sets[]도 이 칸들을 모두 가져요 */
export interface ForecastSetRef {
  id: string;
  dates: IsoDate[];
  forecast: string;
  verification: string;
  /** 실제 값 파일 이름. 그 묶음 채점을 시작하기 전에는 null */
  actual: string | null;
}

/** 환산 B 직선식: 기록 기준 값 = (실시간 값 − a) ÷ b */
export interface ConversionB {
  a: number;
  b: number;
  formula?: string;
  note?: string;
}

/** meta.sets[] (날짜순, HANDOFF '여러 묶음') */
export interface SetRef extends ForecastSetRef {
  /** '2026-12-04(금)~06(일)' */
  label: string;
  /** 묶음 첫 공연 시작(ISO, KST) */
  first_show: string;
  version: string;
  versions: string[];
  fixed_at: string;
  short_hash: string;
  /** 내보낸 시각 기준이에요. 화면은 dates와 '지금'으로 다시 정해요 */
  status: 'upcoming' | 'live' | 'ended';
  graded_days: IsoDate[];
  /** 그 묶음의 환산 B. 보정값을 저장하기 전에는 null */
  conversion_b: ConversionB | null;
}

export interface DeviationCopy {
  below_pre: string;
  above_pre: string;
  above_exit: string;
  below_exit: string;
  /** '실제 {value}대 · 예보 범위 {lo}~{hi}대 ({time} 기준)' */
  detail: string;
  fixed: string;
}

export interface VenueInfo {
  key: VenueKey | null;
  venue: string;
  /** 화면용 이름(예: '핸드볼경기장(티켓링크 라이브 아레나)') */
  display_name: string;
  nearest_zone: string;
  /** 화면용 구역 표기(예: 'P2·올림픽홀 지하') */
  zone_label: string;
  walk: string;
  spaces: number;
  gate_order: string;
  /** 가까운 문 순서, 짧은 이름(예: ['북2', '동2', '남2']) */
  gate_order_label: string[];
  featured: boolean;
}

export interface Meta {
  service: string;
  description: string;
  generated_at: string;
  /** 옛 칸: 첫 묶음 하나. meta.sets가 없을 때만 써요 */
  forecasts: ForecastSetRef[];
  /** 모든 예보 묶음(날짜순). 없으면 forecasts를 써요 */
  sets?: SetRef[];
  default_set?: string;
  venues: VenueInfo[];
  realtime: {
    endpoint: string;
    conversion: string;
    anchors: Record<string, number>;
    explain: string;
    /** 첫 묶음 채점의 환산 B. 고른 묶음에 conversion_b가 없을 때 써요 */
    conversion_b?: ConversionB | null;
    deviation?: { rule: string; copy: DeviationCopy };
  };
  /** '자료와 한계' 목록 */
  notices: string[];
  /** 출품작 안내(맨 아래 따로) */
  entry_notice: string;
  sources: string[];
  repo: string;
}

// ---------- forecast-*.json ----------
export interface Range3 {
  mid: number;
  lo: number;
  hi: number;
}

export interface Performance {
  name: string;
  venue: string;
  venue_key: VenueKey | null;
  start: ClockTime[];
  in_forecast: boolean;
  running_min?: number;
  exit_start?: ClockTime;
  event_cars?: Range3;
  scale_note?: string | null;
  running_note?: string | null;
  /** 공연 차량 근거(12월 묶음부터) */
  cars_note?: string;
  note?: string;
  /** 예보에 넣지 않은 공연의 일자별 시간 변동 안내 */
  time_note?: string;
}

export interface Series {
  start: ClockTime;
  step_min: number;
  end: string;
  mid: number[];
  lo: number[];
  hi: number[];
}

export interface DaySummary {
  peak: { time: ClockTime } & Range3;
  busy: { from: ClockTime; to: ClockTime } | null;
  show_start: ClockTime;
  exit_start: ClockTime;
  second_exit: ClockTime | null;
  /** 주 공연 말고 예보에 더한 공연들의 퇴장 시작(공연 차량 많은 순) */
  other_exits?: { name: string; venue_key: VenueKey | null; exit_start: ClockTime }[];
  drain: { after_min: number; cars: number }[];
}

export interface GateExit {
  key: GateKey;
  name: string;
  share: number;
  cars: number;
  half_min: number;
  p90_min: number;
}

export interface InstitutionForecast {
  from: ClockTime;
  to: ClockTime;
  /** 기관 예보가 아직 없으면 null, 시각마다 다르면 배열 */
  percent: number | number[] | null;
  capacity: number | null;
  captured_at: string | null;
  note: string;
}

export interface ForecastDay {
  date: IsoDate;
  dow: string;
  label: string;
  day_type: DayType;
  performances: Performance[];
  series: Series;
  summary: DaySummary;
  gates: GateExit[];
  institution_forecast: InstitutionForecast | null;
  exit_window_end: string;
}

export interface ForecastFile {
  id: string;
  /** 묶음 이름(예: '2026-12-04(금)~06(일)') */
  label?: string;
  version: string;
  fixed_at: string;
  generated_at: string;
  generator: string;
  unit: string;
  chart: {
    y_max: number;
    busy_threshold: number;
    mobile_range: [ClockTime, ClockTime];
    desktop_range: [ClockTime, ClockTime];
  };
  range_note: string;
  days: ForecastDay[];
}

// ---------- verification-*.json ----------
export type CoreMetricKey = 'exit_start' | 'half' | 'event_level' | 'vs_institution';
export type ReferenceMetricKey = 'show_avg' | 'rise' | 'fri_event_cars';
export type VerificationKey = CoreMetricKey | ReferenceMetricKey;

export interface CoreMetric {
  key: CoreMetricKey;
  group: string;
  name: string;
  tolerance: string;
  conversion: string;
  /** exit_start 'HH:MM', half 'N분', event_level 대수, vs_institution 시간대 문자열('해당 없음' 포함) */
  forecast: Record<IsoDate, string | number>;
}

export interface ReferenceMetric {
  key: ReferenceMetricKey;
  name: string;
  tolerance: string;
  /** show_avg는 {mid, lo, hi}, rise 'HH:MM', fri_event_cars 대수(금요일만) */
  forecast: Record<IsoDate, string | number | Range3>;
}

/** 기관 예보 시각들의 평균 절대 오차(실시간 단위). inst는 a·b가 같아요 */
export interface InstitutionError {
  ours: number;
  inst: number;
}

type ByDate<T> = Record<IsoDate, T | null>;

/** 환산 A 실제 값. 형식은 예보 값과 같고, void이거나 해당 없는 칸은 null (HANDOFF '월요일에 추가될 데이터') */
export interface VerificationActual {
  /** 'HH:MM', 하루를 넘기면 '다음 날 HH:MM' */
  exit_start: ByDate<string>;
  /** 'N분' */
  half: ByDate<string>;
  event_level: ByDate<number>;
  vs_institution: ByDate<{ a: InstitutionError; b: InstitutionError | null }>;
  show_avg: ByDate<number>;
  /** 'HH:MM' */
  rise: ByDate<string>;
  fri_event_cars: ByDate<number>;
}

export interface VerificationFile {
  id: string;
  version: string;
  generated_at: string;
  lock: {
    fixed_at: string;
    plan: string;
    files: { path: string; sha256: string }[];
    short_hash: string;
    repo: string;
    /** 고정한 판이 여럿이면 모두(12월 묶음부터) */
    versions?: { version: string; role: string; fixed_at: string; csv_sha256: string }[];
  };
  calibration: {
    /** 보정값을 저장하기 전에는 null */
    saved: string | null;
    days: { date: IsoDate; floor: number; n: number; anchor: number; offset_a: number }[];
    linear_b: { a: number; b: number; n: number; resid_sd: number } | null;
  };
  judge_rule: string;
  verdict_kinds: Record<VerdictKind, string>;
  metrics: CoreMetric[];
  reference: ReferenceMetric[];
  /** 채점 날짜 'YYYY-MM-DD' */
  scoring_date: IsoDate;
  note: string;
  /** 채점 전에는 pending, 해당 없는 칸은 null */
  verdicts: Record<VerificationKey, Record<IsoDate, VerdictKind | null>>;
  actual: VerificationActual;
  /** 채점을 마친 날(14~24시 10분 값)의 80% 범위 적중 수. 채점 전에는 없거나 n이 0 */
  coverage?: Record<'A' | 'B', { hit: number; n: number }> | null;
  /** 채점을 마친 날 */
  graded_days?: IsoDate[];
  /** 환산 B(직선)로 바꾼 실제 값. 시각 지표는 null */
  actual_b?: Partial<Record<VerificationKey, Record<IsoDate, unknown>>> | null;
  // 아래는 선택 필드라 화면에서 쓰지 않아요: verdict_notes, graded_at
}

// ---------- map.geojson ----------
interface FeatureBase<K extends string, P> {
  type: 'Feature';
  geometry: { type: 'Point'; coordinates: [number, number] };
  properties: { kind: K; key: string; name: string; confidence?: string | null } & P;
}

export type MapFeature =
  | FeatureBase<'gate', { key: GateKey }>
  | FeatureBase<'venue', { key: VenueKey; full_name: string }>
  | FeatureBase<'parking_zone', { spaces: number }>
  | FeatureBase<'station_exit', { lines: string; /** 모바일 지도용 짧은 이름(있으면 씀) */ short_name?: string }>
  | FeatureBase<'other_lot', Record<never, never>>;

export interface MapFile {
  type: 'FeatureCollection';
  attribution: string;
  features: MapFeature[];
}

// ---------- other-lots.json ----------
export interface OtherLot {
  id: 'S3' | 'S4' | 'W2' | 'W1';
  name: string;
  sub: string | null;
  featured: boolean;
  location: { lat: number; lon: number };
  walk: Record<VenueKey, { label: string; minutes: number; straight_m: number }>;
  show_median: number;
  busy_day: number;
  exit_out_median: number;
  caution: string | null;
}

export interface OtherLotsFile {
  generated_at: string;
  source: string;
  lots: OtherLot[];
  main: { walk_label: string; exit_out_median: number; p90_clear_min: [number, number] };
  copy: {
    title: string;
    chip: string;
    transit: string;
    exit_label: string;
    show_line: string;
    walk_notice: string;
    more: string;
    less: string;
    main_compare: string;
    caption: string;
  };
}

// ---------- actual-*.json (월요일에 생겨요, HANDOFF '월요일에 추가될 데이터') ----------
export interface ActualDaySummary {
  /** 12:00~23:50 가장 큰 값(같으면 이른 시각). 값이 하나도 없으면 null */
  peak: { time: ClockTime; value: number } | null;
  /** 2,000대 이상인 첫 시각~마지막 시각(끝 시각 포함) */
  busy: { from: ClockTime; to: ClockTime } | null;
}

export interface ActualDay {
  date: IsoDate;
  /** 그날 채점(퇴장 창 끝까지 자료)이 끝났는지. false면 summary가 null이에요 */
  complete?: boolean;
  series: { start: ClockTime; step_min: number; value: (number | null)[] };
  summary: ActualDaySummary | null;
  /** 환산 B(직선) 10분 값. 공식 채점의 범위 적중률 B와 같은 식이에요. 없으면 그래프에 B 선을 그리지 않아요 */
  series_b?: { start: ClockTime; step_min: number; value: (number | null)[] } | null;
  /** 환산 B 요약(최대·붐비는 시간). 채점을 마친 날만 있어요 */
  summary_b?: ActualDaySummary | null;
}

export interface ActualFile {
  id: string;
  method: 'A';
  days: ActualDay[];
}

/** 묶음 하나를 화면에 그리는 데 필요한 파일 */
export interface SetData {
  set: SetRef;
  forecast: ForecastFile;
  verification: VerificationFile;
  actual: ActualFile | null;
}

/** 화면 데이터. set·forecast·verification·actual은 지금 고른 묶음이에요 */
export interface AppData {
  meta: Meta;
  /** 읽은 묶음 전부(날짜순) */
  sets: SetData[];
  set: SetRef;
  forecast: ForecastFile;
  verification: VerificationFile;
  map: MapFile;
  otherLots: OtherLotsFile;
  actual: ActualFile | null;
}
