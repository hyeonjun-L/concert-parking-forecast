// 경위도 → 화면 px. OpenLayers의 view.fit(transformExtent(bbox, 4326, 3857), { size })와 같은 계산이에요.
// (지도 위 표시를 OL 없이 먼저 그릴 수 있게 직접 계산해요. OL 지도도 이 center·resolution을 그대로 써요.)
import type { Bbox } from '../../data/basemap';

const EARTH_RADIUS = 6378137;
const DEG = Math.PI / 180;

/** EPSG:4326 → EPSG:3857 */
export function toMercator(lon: number, lat: number): [number, number] {
  return [lon * DEG * EARTH_RADIUS, Math.log(Math.tan(Math.PI / 4 + (lat * DEG) / 2)) * EARTH_RADIUS];
}

function latOfMercatorY(y: number): number {
  return (2 * Math.atan(Math.exp(y / EARTH_RADIUS)) - Math.PI / 2) / DEG;
}

export interface Projector {
  width: number;
  height: number;
  /** EPSG:3857 중심 */
  center: [number, number];
  /** EPSG:3857 단위/px */
  resolution: number;
  /** 지도 가운데 위도에서 실제 1px이 몇 m인지(축척 막대용) */
  metersPerPixel: number;
  toPixel: (lon: number, lat: number) => [number, number];
}

export function makeProjector(bbox: Bbox, width: number, height: number): Projector {
  const [minX, minY] = toMercator(bbox[0], bbox[1]);
  const [maxX, maxY] = toMercator(bbox[2], bbox[3]);
  const resolution = Math.max((maxX - minX) / width, (maxY - minY) / height);
  const center: [number, number] = [(minX + maxX) / 2, (minY + maxY) / 2];
  return {
    width,
    height,
    center,
    resolution,
    metersPerPixel: resolution * Math.cos(latOfMercatorY(center[1]) * DEG),
    toPixel: (lon, lat) => {
      const [x, y] = toMercator(lon, lat);
      return [(x - center[0]) / resolution + width / 2, (center[1] - y) / resolution + height / 2];
    },
  };
}
