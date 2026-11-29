import type { ActualFile, AppData, ForecastFile, MapFile, Meta, OtherLotsFile, SetData, SetRef, VerificationFile } from './types';
import { serviceDate } from '../lib/dayState';
import { defaultSetId, legacySetRef } from '../lib/sets';

const DATA_BASE = '/data/';

// 월요일에 데이터만 바꿔 배포해도 바로 보이게, 매번 서버에 새 판인지 물어봐요(no-cache = 재검증).
async function getJson<T>(name: string): Promise<T> {
  const res = await fetch(DATA_BASE + name, { cache: 'no-cache' });
  if (!res.ok) throw new Error(`${name}: HTTP ${res.status}`);
  // SPA 설정 때문에 없는 파일이 index.html로 올 수 있어서 형식도 확인해요.
  const type = res.headers.get('content-type') ?? '';
  if (!type.includes('json')) throw new Error(`${name}: JSON이 아니에요(${type || '형식 없음'})`);
  return (await res.json()) as T;
}

// 실제 값은 없어도 화면이 떠야 해요(채점 전). 못 읽으면 없는 것으로 보고 경고만 남겨요.
async function getActual(name: string | null | undefined): Promise<ActualFile | null> {
  if (!name) return null;
  try {
    return await getJson<ActualFile>(name);
  } catch (e) {
    console.warn('[data] 실제 값 파일을 읽지 못해 채점 전으로 보여요:', e);
    return null;
  }
}

/** 묶음 하나의 예보·검증·실제 값. 예보나 검증을 못 읽으면 null(그 묶음만 빼요) */
async function getSet(set: SetRef): Promise<SetData | null> {
  try {
    const [forecast, verification, actual] = await Promise.all([
      getJson<ForecastFile>(set.forecast),
      getJson<VerificationFile>(set.verification),
      getActual(set.actual),
    ]);
    return { set: { ...set, label: forecast.label ?? set.label }, forecast, verification, actual };
  } catch (e) {
    console.warn(`[data] 묶음 ${set.id}을 읽지 못해 빼요:`, e);
    return null;
  }
}

export async function loadAll(): Promise<AppData> {
  const [meta, map, otherLots] = await Promise.all([
    getJson<Meta>('meta.json'),
    getJson<MapFile>('map.geojson'),
    getJson<OtherLotsFile>('other-lots.json'),
  ]);
  // 예보 묶음 전부(meta.sets, 날짜순). 옛 데이터면 meta.forecasts를 써요.
  const today = serviceDate(Date.now());
  const refs: SetRef[] = meta.sets?.length ? meta.sets : meta.forecasts.map((f) => legacySetRef(f, today));
  if (!refs.length) throw new Error('meta.json: 예보 묶음이 비어 있어요');
  const sets = (await Promise.all(refs.map(getSet))).filter((s): s is SetData => s !== null);
  if (!sets.length) throw new Error('예보 묶음을 하나도 읽지 못했어요');
  // 처음 값은 지금 기준 기본 묶음이에요. 화면은 ?now=와 사용자가 고른 묶음으로 다시 골라요.
  const id = defaultSetId(sets.map((s) => s.set), today);
  const first = sets.find((s) => s.set.id === id) ?? sets[sets.length - 1]!;
  return { meta, map, otherLots, sets, ...first };
}
