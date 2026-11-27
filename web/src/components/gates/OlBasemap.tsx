// 배경 지도(OpenLayers 벡터 레이어 하나). 이 파일은 지도 칸이 화면에 가까워질 때 따로 불러와요.
// 끌기·확대는 끄고(사용자 결정) 고정 그림으로 써요. 컨트롤도 없어요(출처·축척은 위 SVG에 그려요).
import 'ol/ol.css';
import GeoJSON from 'ol/format/GeoJSON';
import VectorLayer from 'ol/layer/Vector';
import OlMap from 'ol/Map';
import VectorSource from 'ol/source/Vector';
import View from 'ol/View';
import { useEffect, useMemo, useRef } from 'react';
import type { BasemapFile } from '../../data/basemap';
import { basemapStyle } from './basemapStyle';
import styles from './GateMap.module.css';

interface Props {
  basemap: BasemapFile;
  /** EPSG:3857 */
  center: [number, number];
  resolution: number;
  /** 그날 공연장 키(쉼표로 이음) */
  venuesKey: string;
}

export default function OlBasemap({ basemap, center, resolution, venuesKey }: Props) {
  const target = useRef<HTMLDivElement>(null);
  const mapRef = useRef<OlMap | null>(null);
  const layerRef = useRef<VectorLayer | null>(null);
  const venues = useMemo(() => new Set(venuesKey.split(',').filter(Boolean)), [venuesKey]);

  useEffect(() => {
    if (!target.current) return;
    // 길 이름(road_label)은 글자 간격·회전을 위해 SVG로 그려요.
    const features = new GeoJSON().readFeatures(
      { type: 'FeatureCollection', features: basemap.features.filter((f) => f.properties.kind !== 'road_label') },
      { dataProjection: 'EPSG:4326', featureProjection: 'EPSG:3857' },
    );
    const layer = new VectorLayer({ source: new VectorSource({ features }) });
    const map = new OlMap({
      target: target.current,
      layers: [layer],
      controls: [],
      interactions: [],
      view: new View(),
    });
    mapRef.current = map;
    layerRef.current = layer;
    return () => {
      map.setTarget(undefined);
      map.dispose();
      mapRef.current = null;
      layerRef.current = null;
    };
  }, [basemap]);

  // 크기가 바뀌면(화면 회전 등) 같은 범위가 꽉 차게 다시 맞춰요.
  const [cx, cy] = center;
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    map.updateSize();
    map.getView().setCenter([cx, cy]);
    map.getView().setResolution(resolution);
  }, [cx, cy, resolution, basemap]);

  useEffect(() => {
    layerRef.current?.setStyle(basemapStyle(venues));
  }, [venues, basemap]);

  return <div ref={target} className={styles.ol} />;
}
