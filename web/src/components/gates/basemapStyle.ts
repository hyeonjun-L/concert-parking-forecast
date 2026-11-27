// 배경 지도 모양(구현 메모 5-1 표). 색과 굵기를 바꿀 때는 메모 표와 이 파일을 함께 고쳐요.
// 선 굵기는 화면 px이고 모바일·데스크톱이 같아요. 선 끝·꺾임은 둥글게 그려요.
import type { FeatureLike } from 'ol/Feature';
import Fill from 'ol/style/Fill';
import Stroke from 'ol/style/Stroke';
import Style from 'ol/style/Style';
import type { BasemapKind } from '../../data/basemap';

const fill = (color: string) => new Fill({ color });
const stroke = (color: string, width: number) => new Stroke({ color, width, lineCap: 'round', lineJoin: 'round' });

// 그리는 순서(아래부터): 면 → 길 테두리(작은 길 → 큰길) → path → 길(작은 길 → 큰길) → 건물. 길 이름은 SVG로 그 위에 그려요.
const Z = {
  park: 1,
  green: 2,
  sport: 3,
  water: 4,
  plaza: 5,
  parking: 6,
  minorCasing: 7,
  majorCasing: 8,
  path: 9,
  minor: 10,
  major: 11,
  building: 12,
};

const STYLES: Partial<Record<BasemapKind, Style | Style[]>> = {
  park: new Style({ fill: fill('#E2EBDC'), stroke: stroke('#CFDCC6', 0.75), zIndex: Z.park }),
  green: new Style({ fill: fill('#D5E3CD'), zIndex: Z.green }),
  sport: new Style({ fill: fill('#DAE5D2'), stroke: stroke('#C9D7C1', 0.5), zIndex: Z.sport }),
  water: new Style({ fill: fill('#C9DCEB'), zIndex: Z.water }),
  waterway: new Style({ stroke: stroke('#C9DCEB', 2), zIndex: Z.water }),
  plaza: new Style({ fill: fill('#F6F7F9'), zIndex: Z.plaza }),
  parking: new Style({ fill: fill('#E1E5EA'), stroke: stroke('#CFD5DC', 0.75), zIndex: Z.parking }),
  path: new Style({ stroke: stroke('#FFFFFF', 1.2), zIndex: Z.path }),
  // 같은 종류의 테두리를 먼저 다 그리고 흰 길을 그려야 교차로가 이어져 보여요(zIndex가 다른 두 스타일).
  road_minor: [
    new Style({ stroke: stroke('#D9DFE6', 4.5), zIndex: Z.minorCasing }),
    new Style({ stroke: stroke('#FFFFFF', 3), zIndex: Z.minor }),
  ],
  road_major: [
    new Style({ stroke: stroke('#CDD4DC', 8.5), zIndex: Z.majorCasing }),
    new Style({ stroke: stroke('#FFFFFF', 6.5), zIndex: Z.major }),
  ],
  building: new Style({ fill: fill('#DCE1E7'), stroke: stroke('#C9D0D8', 0.5), zIndex: Z.building }),
};

// 공연장 건물: 고른 날 공연이 있으면 진하게(5절 마름모와 같은 기준)
const VENUE_TODAY = new Style({ fill: fill('#C9D4E1'), stroke: stroke('#8EA2BA', 1), zIndex: Z.building });
const VENUE_NONE = new Style({ fill: fill('#DCE1E7'), stroke: stroke('#AEB8C4', 1), zIndex: Z.building });

export function basemapStyle(venuesOfDay: ReadonlySet<string>) {
  return (feature: FeatureLike): Style | Style[] | undefined => {
    const kind = feature.get('kind') as BasemapKind;
    const venueKey = feature.get('venue_key') as string | undefined;
    if (kind === 'building' && venueKey) return venuesOfDay.has(venueKey) ? VENUE_TODAY : VENUE_NONE;
    return STYLES[kind];
  };
}
