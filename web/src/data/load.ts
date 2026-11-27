import type { ActualFile, AppData, ForecastFile, MapFile, Meta, OtherLotsFile, VerificationFile } from './types';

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

export async function loadAll(): Promise<AppData> {
  const [meta, map, otherLots] = await Promise.all([
    getJson<Meta>('meta.json'),
    getJson<MapFile>('map.geojson'),
    getJson<OtherLotsFile>('other-lots.json'),
  ]);
  // 예보 묶음이 여러 개가 되면 다시 정해요. 지금은 가장 최근 묶음 하나예요.
  const set = meta.forecasts.at(-1);
  if (!set) throw new Error('meta.json: forecasts가 비어 있어요');
  const [forecast, verification, actual] = await Promise.all([
    getJson<ForecastFile>(set.forecast),
    getJson<VerificationFile>(set.verification),
    getActual(set.actual),
  ]);
  return { meta, set, forecast, verification, map, otherLots, actual };
}
