// web/public/data/basemap.geojson (analysis/build_basemap.py가 만듦, 고치지 않아요). 구현 메모 5·5-1절.

export type BasemapKind =
  | 'park'
  | 'green'
  | 'sport'
  | 'water'
  | 'waterway'
  | 'plaza'
  | 'parking'
  | 'path'
  | 'road_minor'
  | 'road_major'
  | 'building'
  | 'road_label';

/** [서, 남, 동, 북] (WGS84) */
export type Bbox = [number, number, number, number];

export interface BasemapView {
  size: [number, number];
  bbox: Bbox;
  m_per_px: number;
}

export interface BasemapFeature {
  type: 'Feature';
  geometry: { type: string; coordinates: unknown };
  properties: {
    kind: BasemapKind;
    name?: string;
    venue_key?: string;
    lot?: string;
    zone?: string;
    /** road_label: OpenLayers Text rotation(라디안, 시계 방향) */
    ol_rotation?: number;
    rank?: number;
  };
}

export interface BasemapFile {
  type: 'FeatureCollection';
  name: string;
  attribution: string;
  license: string;
  meta: {
    views: { mobile: BasemapView; desktop: BasemapView };
    data_bbox: Bbox;
    focus_bbox: Bbox;
  };
  features: BasemapFeature[];
}

export async function loadBasemap(): Promise<BasemapFile> {
  const res = await fetch('/data/basemap.geojson', { cache: 'no-cache' });
  if (!res.ok) throw new Error(`basemap.geojson: HTTP ${res.status}`);
  const type = res.headers.get('content-type') ?? '';
  if (!type.includes('json')) throw new Error(`basemap.geojson: JSON이 아니에요(${type || '형식 없음'})`);
  return (await res.json()) as BasemapFile;
}
