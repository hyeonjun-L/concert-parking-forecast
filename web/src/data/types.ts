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
export interface ForecastSetRef {
  id: string;
  dates: IsoDate[];
  forecast: string;
  verification: string;
  /** 실제 값 파일 이름. 월요일 채점 전에는 null */
  actual: string | null;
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
  forecasts: ForecastSetRef[];
  venues: VenueInfo[];
  realtime: {
    endpoint: string;
    conversion: string;
    anchors: Record<string, number>;
    explain: string;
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
  note?: string;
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
  percent: number;
  capacity: number;
  captured_at: string;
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
  };
  calibration: {
    saved: string;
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
  // 아래는 선택 필드라 화면에서 쓰지 않아요: actual_b, verdict_notes, graded_at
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

export interface ActualFile {
  id: string;
  method: 'A';
  days: {
    date: IsoDate;
    series: { start: ClockTime; step_min: number; value: (number | null)[] };
    summary: ActualDaySummary;
  }[];
}

export interface AppData {
  meta: Meta;
  set: ForecastSetRef;
  forecast: ForecastFile;
  verification: VerificationFile;
  map: MapFile;
  otherLots: OtherLotsFile;
  actual: ActualFile | null;
}
