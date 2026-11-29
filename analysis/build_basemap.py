#!/usr/bin/env python3
# 지도 배경 만들기: OpenStreetMap 도형을 한 번 받아(fetch) 화면용 GeoJSON 한 파일로 정리(build)합니다.
#
# 실행 (저장소 맨 위에서)
#   python3 analysis/build_basemap.py          받기(원본이 없을 때만) + 정리
#   python3 analysis/build_basemap.py fetch    받기만. 원본이 있으면 건너뜁니다(--force로 다시 받기)
#   python3 analysis/build_basemap.py build    정리만. 받은 원본으로 다시 만듭니다(네트워크 없음)
#   python3 analysis/build_basemap.py query    Overpass 쿼리만 보여 줍니다
#
# - 표준 라이브러리만 씁니다. 키가 필요 없습니다(Overpass API는 공개 API).
# - 받은 원본: spatial/basemap_osm_raw.json (Overpass 응답 그대로), 쿼리: spatial/basemap_osm_query.overpassql
# - 결과: web/public/data/basemap.geojson (경위도 EPSG:4326, 지물 종류는 properties.kind)
# - 읽기만 하는 파일: web/public/data/map.geojson(범위·피할 자리), spatial/places.geojson(주차 구역 개략 위치)
# - 고정 파일(forecast/, analysis/verify.py, realtime/, raw/)은 읽지도 쓰지도 않습니다.
# - 출처 표시: © OpenStreetMap contributors. 결과 파일도 ODbL 1.0을 따릅니다.
import os, sys, json, math, time, gzip, ssl, argparse
import urllib.request, urllib.parse, urllib.error

HERE = os.path.dirname(os.path.abspath(__file__)); PROJ = os.path.dirname(HERE)
def P(p): return os.path.join(PROJ, p)

RAW = 'spatial/basemap_osm_raw.json'
QUERY_FILE = 'spatial/basemap_osm_query.overpassql'
OUT = 'web/public/data/basemap.geojson'
MAP = 'web/public/data/map.geojson'
PLACES = 'spatial/places.geojson'

# 받을 범위 (남, 서, 북, 동): map.geojson 지물 범위(남2문·북2문·남3문 주차장·역 3번 출구)에서 사방 약 450m 넓힌 값
FETCH_BBOX = (37.5104, 127.1133, 37.5282, 127.1359)
DATA_PAD_M = 350   # 자르는 범위 = 지물 범위 + 350m (화면 비율이 달라도 가장자리가 비지 않게). meta.data_bbox
# D안 지도 화면 범위 [서, 남, 동, 북]: web/design/canvas 아트보드의 표시 위치를 map.geojson 좌표에 맞춰 역산한 값.
# OpenLayers에서 view.fit(transformExtent(bbox, 'EPSG:4326', 'EPSG:3857'), {size})로 같은 화면이 나옵니다.
VIEWS = {'mobile': {'size': [358, 402], 'bbox': [127.117708, 37.512712, 127.13149, 37.525016], 'm_per_px': 3.40},
         'desktop': {'size': [430, 478], 'bbox': [127.117556, 37.512648, 127.131708, 37.525152], 'm_per_px': 2.91}}
LABEL_MARGIN_M = 15  # 큰길 이름은 두 화면 모두에서 가장자리 15m 안쪽에만 둡니다
AVOID_R = {'gate': 150, 'station_exit': 110, 'other_lot': 110, 'venue': 70, 'parking_zone': 60}  # 표시 둘레에서 비울 거리(m)
PILL_DIR = {'north2': (-1, 0), 'south2': (1, 0), 'east2': (0, -1)}  # 문 라벨 알약 방향(D안 5절: 북2 왼쪽, 남2 오른쪽, 동2 아래)
BOTTOM_RESERVE_M = 110  # 화면 아래 약 30px(축척 막대·출처 표시)에는 큰길 이름을 두지 않습니다

ENDPOINTS = [os.environ['OVERPASS_URL']] if os.environ.get('OVERPASS_URL') else [
    'https://overpass-api.de/api/interpreter',
    'https://overpass.private.coffee/api/interpreter',
    'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
]
UA = 'concert-parking-forecast/1.0 (+https://github.com/hyeonjun-L/concert-parking-forecast)'

# 공연장 건물: OSM id는 spatial/places.geojson의 source와 같습니다
VENUE_OSM = {'way/75956855': 'kspo', 'way/75956846': 'olympic_hall', 'way/75956853': 'handball', 'way/75956852': 'woori'}
# 다른 주차장: analysis/other_lots.py의 OSM 주차장 면과 같습니다
LOT_OSM = {'way/636520128': 'S3', 'way/531417171': 'S4', 'way/76425845': 'W2', 'way/510948241': 'W1'}

# 종류: (그리는 순서, 도형, 단순화 허용 오차 m, 남길 최소 넓이 m² 또는 최소 길이 m)
KINDS = {
    'park':       (10, 'area', 1.5, 2000),
    'green':      (20, 'area', 1.5, 150),
    'sport':      (30, 'area', 1.0, 100),
    'water':      (40, 'area', 1.0, 50),
    'waterway':   (45, 'line', 1.5, 15),
    'plaza':      (50, 'area', 1.0, 100),
    'parking':    (60, 'area', 1.0, 150),
    'path':       (70, 'line', 1.0, 8),
    'road_minor': (80, 'line', 1.0, 5),
    'road_major': (90, 'line', 1.5, 5),
    'building':   (100, 'area', 0.8, 20),
    'road_label': (110, 'point', 0, 0),
}
KEEP_NAME = {'park', 'water', 'waterway', 'plaza', 'parking', 'building', 'road_minor', 'road_major'}
MAJOR = {'motorway', 'trunk', 'primary', 'secondary', 'motorway_link', 'trunk_link', 'primary_link', 'secondary_link'}
MINOR = {'tertiary', 'tertiary_link', 'unclassified', 'residential', 'living_street', 'service', 'road'}
PATHS = {'footway', 'path', 'pedestrian', 'cycleway', 'steps', 'track', 'bridleway'}
SKIP_SERVICE = {'parking_aisle', 'driveway', 'drive-through'}
SKIP_FOOTWAY = {'sidewalk', 'crossing', 'traffic_island'}
LINE_WATERWAY = {'river', 'stream', 'canal', 'ditch', 'drain'}
GREEN_LANDUSE = {'grass', 'forest', 'meadow', 'recreation_ground', 'village_green', 'flowerbed'}
GREEN_NATURAL = {'wood', 'scrub', 'grassland', 'heath'}
WATER_LANDUSE = {'reservoir', 'basin'}
TUNNEL = {'yes', 'culvert', 'building_passage'}


# ---------------------------------------------------------------- 쿼리·받기
def build_query(bbox):
    s, w, n, e = bbox
    b = '(%s,%s,%s,%s)' % (s, w, n, e)
    flt = [
        '["building"]',
        '["leisure"~"^(park|garden|pitch)$"]',
        '["landuse"~"^(grass|forest|meadow|recreation_ground|village_green|flowerbed|reservoir|basin)$"]',
        '["natural"~"^(water|wood|scrub|grassland|heath)$"]',
        '["amenity"="parking"]',
    ]
    lines = []
    for f in flt:
        lines += ['way%s%s;' % (f, b), 'relation%s%s;' % (f, b)]
    lines += ['way["waterway"]%s;' % b, 'way["highway"]%s;' % b]
    return '[out:json][timeout:120];\n(\n  ' + '\n  '.join(lines) + '\n);\nout geom;\n'


CURL_HINT = """자동으로 받지 못했어요. 저장소 맨 위에서 아래 두 줄을 실행해 주세요(쿼리 파일은 방금 저장했어요).
  curl -sS --fail -A 'concert-parking-forecast/1.0' --data-urlencode data@%s https://overpass-api.de/api/interpreter -o %s
  python3 analysis/build_basemap.py build""" % (QUERY_FILE, RAW)
SSL_HINT = """인증서 확인 오류예요. python.org에서 설치한 파이썬이면 '/Applications/Python 3.x/Install Certificates.command'를
한 번 실행한 뒤 다시 돌리거나, 아래 curl 명령으로 받아 주세요."""


def fetch(raw_path, force):
    raw = P(raw_path)
    if os.path.exists(raw) and not force:
        print('원본이 이미 있어요: %s (다시 받으려면 --force)' % raw_path)
        return True
    q = build_query(FETCH_BBOX)
    os.makedirs(os.path.dirname(P(QUERY_FILE)), exist_ok=True)
    with open(P(QUERY_FILE), 'w', encoding='utf-8') as f:
        f.write(q)
    body = urllib.parse.urlencode({'data': q}).encode('utf-8')
    for url in ENDPOINTS:
        for attempt in (1, 2):
            print('받는 중: %s (%d번째, 최대 3분) ...' % (url, attempt), flush=True)
            t0 = time.time()
            try:
                req = urllib.request.Request(url, data=body, headers={
                    'User-Agent': UA, 'Content-Type': 'application/x-www-form-urlencoded'})
                with urllib.request.urlopen(req, timeout=200) as r:
                    data = r.read()
            except urllib.error.HTTPError as e:
                msg = e.read()[:400].decode('utf-8', 'replace').strip().replace('\n', ' ')
                print('  HTTP %d (%.0f초) %s' % (e.code, time.time() - t0, msg[:200]))
                if e.code == 400:
                    print('쿼리 오류예요. 위 메시지를 알려 주세요.')
                    return False
                if e.code in (429, 502, 503, 504) and attempt == 1:
                    print('  30초 뒤 다시 시도해요.'); time.sleep(30); continue
                break
            except (urllib.error.URLError, OSError) as e:
                reason = getattr(e, 'reason', e)
                print('  연결 실패 (%.0f초): %s' % (time.time() - t0, reason))
                if 'CERTIFICATE_VERIFY_FAILED' in str(reason):
                    print(SSL_HINT); print(CURL_HINT)
                    return False
                break
            try:
                js = json.loads(data.decode('utf-8'))
            except ValueError:
                print('  JSON이 아니에요. 앞부분: %r' % data[:200]); break
            if js.get('remark'):
                print('  서버가 끝까지 처리하지 못했어요: %s' % js['remark'][:200])
                if attempt == 1:
                    print('  30초 뒤 다시 시도해요.'); time.sleep(30); continue
                break
            n = len(js.get('elements', []))
            if n == 0:
                print('  받은 지물이 0개예요.'); break
            tmp = raw + '.tmp'
            with open(tmp, 'wb') as f:
                f.write(data)
            os.replace(tmp, raw)
            print('저장: %s (%.1f MB, 지물 %d개, OSM 기준 시각 %s, %.0f초)' % (
                raw_path, len(data) / 1e6, n, js.get('osm3s', {}).get('timestamp_osm_base'), time.time() - t0))
            return True
    print(CURL_HINT)
    return False


# ---------------------------------------------------------------- 좌표·도형 계산 (지역 평면, m)
class Proj:
    def __init__(self, lon0, lat0):
        phi = math.radians(lat0)
        self.lon0, self.lat0 = lon0, lat0
        self.ky = 111132.954 - 559.822 * math.cos(2 * phi) + 1.175 * math.cos(4 * phi)
        self.kx = 111412.84 * math.cos(phi) - 93.5 * math.cos(3 * phi) + 0.118 * math.cos(5 * phi)

    def fwd(self, lon, lat): return ((lon - self.lon0) * self.kx, (lat - self.lat0) * self.ky)

    def inv(self, x, y): return (round(self.lon0 + x / self.kx, 6), round(self.lat0 + y / self.ky, 6))


def _layer(t):
    try: return int(float(str(t.get('layer', '0')).split(';')[0]))
    except ValueError: return 0


def classify(t):
    """OSM 태그로 종류를 정합니다. 넓이 종류는 닫힌 길이나 multipolygon일 때만 씁니다."""
    hw = t.get('highway')
    if hw:
        if t.get('tunnel') in TUNNEL or t.get('indoor') == 'yes' or t.get('location') == 'underground':
            return None
        if t.get('area') == 'yes':
            return 'plaza' if hw in ('pedestrian', 'footway') else None
        if hw in MAJOR: return 'road_major'
        if hw in MINOR: return None if (hw == 'service' and t.get('service') in SKIP_SERVICE) else 'road_minor'
        if hw in PATHS: return None if (hw == 'footway' and t.get('footway') in SKIP_FOOTWAY) else 'path'
        return None
    ww = t.get('waterway')
    if ww in LINE_WATERWAY:
        return None if t.get('tunnel') in TUNNEL or t.get('location') == 'underground' else 'waterway'
    b = t.get('building')
    if b and b not in ('no', 'roof'):
        return None if (t.get('location') == 'underground' or _layer(t) < 0) else 'building'
    if t.get('amenity') == 'parking':
        if t.get('parking') == 'underground' or t.get('location') == 'underground' or _layer(t) < 0:
            return None
        return 'parking'
    if t.get('natural') == 'water' or t.get('landuse') in WATER_LANDUSE or ww == 'riverbank':
        return 'water'
    lei = t.get('leisure')
    if lei == 'park': return 'park'
    if lei == 'pitch': return 'sport'
    if lei == 'garden' or t.get('landuse') in GREEN_LANDUSE or t.get('natural') in GREEN_NATURAL:
        return 'green'
    return None


def ring_area(r):  # 닫힌 고리, 반시계면 +
    return 0.5 * sum(r[i][0] * r[i + 1][1] - r[i + 1][0] * r[i][1] for i in range(len(r) - 1))


def seg_dist(p, a, b):
    ax, ay = a; bx, by = b; px, py = p
    dx, dy = bx - ax, by - ay
    L2 = dx * dx + dy * dy
    t = 0.0 if L2 == 0 else max(0.0, min(1.0, ((px - ax) * dx + (py - ay) * dy) / L2))
    return math.hypot(px - ax - t * dx, py - ay - t * dy)


def simplify(pts, tol):  # Douglas-Peucker (열린 선)
    if len(pts) <= 2 or tol <= 0: return pts[:]
    keep = [False] * len(pts); keep[0] = keep[-1] = True
    stack = [(0, len(pts) - 1)]
    while stack:
        i, j = stack.pop()
        dmax, idx = 0.0, -1
        for k in range(i + 1, j):
            d = seg_dist(pts[k], pts[i], pts[j])
            if d > dmax: dmax, idx = d, k
        if idx > 0 and dmax > tol:
            keep[idx] = True; stack += [(i, idx), (idx, j)]
    return [p for p, k in zip(pts, keep) if k]


def simplify_ring(r, tol):
    if len(r) < 5 or tol <= 0: return r[:]
    far = max(range(1, len(r) - 1), key=lambda k: (r[k][0] - r[0][0]) ** 2 + (r[k][1] - r[0][1]) ** 2)
    out = simplify(r[:far + 1], tol)[:-1] + simplify(r[far:], tol)
    return out if len(out) >= 4 else r[:]


def clip_ring(r, box):  # Sutherland-Hodgman, 사각형으로 자르기
    xmin, ymin, xmax, ymax = box
    xs = [p[0] for p in r]; ys = [p[1] for p in r]
    if min(xs) >= xmin and max(xs) <= xmax and min(ys) >= ymin and max(ys) <= ymax: return r[:]
    if max(xs) < xmin or min(xs) > xmax or max(ys) < ymin or min(ys) > ymax: return None
    pts = r[:-1]
    for edge in range(4):
        if not pts: return None
        def inside(p):
            return (p[0] >= xmin, p[0] <= xmax, p[1] >= ymin, p[1] <= ymax)[edge]
        def cut(a, b):
            if edge < 2:
                x = (xmin, xmax)[edge]; t = (x - a[0]) / (b[0] - a[0]); return (x, a[1] + t * (b[1] - a[1]))
            y = (ymin, ymax)[edge - 2]; t = (y - a[1]) / (b[1] - a[1]); return (a[0] + t * (b[0] - a[0]), y)
        out = []
        for i in range(len(pts)):
            cur, prev = pts[i], pts[i - 1]
            ci, pi = inside(cur), inside(prev)
            if ci:
                if not pi: out.append(cut(prev, cur))
                out.append(cur)
            elif pi:
                out.append(cut(prev, cur))
        pts = out
    if len(pts) < 3: return None
    return pts + [pts[0]]


def clip_line(pts, box):  # Liang-Barsky, 사각형 밖으로 나가면 여러 조각
    xmin, ymin, xmax, ymax = box
    parts, cur = [], []
    for a, b in zip(pts, pts[1:]):
        dx, dy = b[0] - a[0], b[1] - a[1]
        t0, t1, ok = 0.0, 1.0, True
        for p, q in ((-dx, a[0] - xmin), (dx, xmax - a[0]), (-dy, a[1] - ymin), (dy, ymax - a[1])):
            if p == 0:
                if q < 0: ok = False; break
            else:
                t = q / p
                if p < 0:
                    if t > t1: ok = False; break
                    t0 = max(t0, t)
                else:
                    if t < t0: ok = False; break
                    t1 = min(t1, t)
        if not ok:
            if len(cur) >= 2: parts.append(cur)
            cur = []; continue
        pa = a if t0 == 0 else (a[0] + t0 * dx, a[1] + t0 * dy)
        pb = b if t1 == 1 else (a[0] + t1 * dx, a[1] + t1 * dy)
        if cur and cur[-1] == pa: cur.append(pb)
        else:
            if len(cur) >= 2: parts.append(cur)
            cur = [pa, pb]
        if t1 < 1:
            parts.append(cur); cur = []
    if len(cur) >= 2: parts.append(cur)
    return parts


def line_len(pts): return sum(math.hypot(b[0] - a[0], b[1] - a[1]) for a, b in zip(pts, pts[1:]))


def pip(pt, ring):  # 점이 고리 안에 있는지(짝홀)
    x, y = pt; c = False
    for (x1, y1), (x2, y2) in zip(ring, ring[1:]):
        if (y1 > y) != (y2 > y) and x < x1 + (y - y1) * (x2 - x1) / (y2 - y1): c = not c
    return c


def assemble(ways):
    """관계의 길들을 이어 닫힌 고리로 만듭니다. (고리들, 못 닫은 수)"""
    rings, open_, bad = [], [], 0
    for w in ways:
        if len(w) < 2: continue
        (rings if (len(w) >= 4 and w[0] == w[-1]) else open_).append(list(w))
    while open_:
        cur = open_.pop(); grown = True
        while cur[0] != cur[-1] and grown:
            grown = False
            for k, w in enumerate(open_):
                if w[0] == cur[-1]: cur = cur + w[1:]
                elif w[-1] == cur[-1]: cur = cur + w[::-1][1:]
                elif w[-1] == cur[0]: cur = w[:-1] + cur
                elif w[0] == cur[0]: cur = w[::-1][:-1] + cur
                else: continue
                open_.pop(k); grown = True; break
        if cur[0] == cur[-1] and len(cur) >= 4: rings.append(cur)
        else: bad += 1
    return rings, bad


# ---------------------------------------------------------------- 큰길 이름 자리
def chain_parts(parts, tol=3.0):
    def close(a, b): return abs(a[0] - b[0]) <= tol and abs(a[1] - b[1]) <= tol
    pool, chains = [list(p) for p in parts if len(p) >= 2], []
    while pool:
        cur = pool.pop(); grown = True
        while grown:
            grown = False
            for k, p in enumerate(pool):
                if close(p[0], cur[-1]): cur = cur + p[1:]
                elif close(p[-1], cur[-1]): cur = cur + p[::-1][1:]
                elif close(p[-1], cur[0]): cur = p[:-1] + cur
                elif close(p[0], cur[0]): cur = p[::-1][:-1] + cur
                else: continue
                pool.pop(k); grown = True; break
        chains.append(cur)
    return chains


def _at(pts, cum, s):
    lo, hi = 0, len(cum) - 1
    while hi - lo > 1:
        mid = (lo + hi) // 2
        if cum[mid] <= s: lo = mid
        else: hi = mid
    seg = cum[hi] - cum[lo]
    t = 0.0 if seg == 0 else (s - cum[lo]) / seg
    a, b = pts[lo], pts[hi]
    return (a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1]))


def road_labels(named, box, avoid):
    """이름별로 길을 이어, 곧게 뻗고(굽음 6m 이하) 화면 안쪽이며 표시 둘레(avoid: x, y, 반지름 m)를 비운 자리 하나를 고릅니다."""
    xmin, ymin, xmax, ymax = box
    def inside(p): return xmin <= p[0] <= xmax and ymin <= p[1] <= ymax
    out = []
    for name, parts in named.items():
        chains = chain_parts(parts)
        vis = max(sum(line_len(seg) for seg in clip_line(ch, box)) for ch in chains)
        best = None
        for half in (100, 75, 55):
            cands = []
            for ci, ch in enumerate(chains):
                cum = [0.0]
                for a, b in zip(ch, ch[1:]): cum.append(cum[-1] + math.hypot(b[0] - a[0], b[1] - a[1]))
                L = cum[-1]; s = half
                while s <= L - half:
                    win = [_at(ch, cum, s - half + i * 10) for i in range(int(2 * half / 10) + 1)]
                    a, b = win[0], win[-1]
                    chord = math.hypot(b[0] - a[0], b[1] - a[1])
                    if all(inside(p) for p in win) and chord >= 1.9 * half and \
                            max(seg_dist(p, a, b) for p in win) <= 6:
                        c = _at(ch, cum, s)
                        room = min(min(math.hypot(p[0] - q[0], p[1] - q[1]) for p in (a, c, b)) - q[2] for q in avoid)
                        if room >= 0:
                            cands.append((s, c, a, b, ci, room))
                    s += 10
            if cands:
                for cid in set(x[4] for x in cands):
                    ss = [x[0] for x in cands if x[4] == cid]; mid = (min(ss) + max(ss)) / 2
                    for s, c, a, b, _, dmin in (x for x in cands if x[4] == cid):
                        score = min(dmin, 100) - 0.1 * abs(s - mid)
                        if best is None or score > best[0]:
                            best = (score, c, a, b, half, dmin)
                break
        if best:
            _, c, a, b, half, dmin = best
            ang = math.degrees(math.atan2(b[1] - a[1], b[0] - a[0]))
            if ang > 90: ang -= 180
            if ang <= -90: ang += 180
            out.append(dict(name=name, c=c, rot=round(-math.radians(ang), 3) + 0.0, straight=2 * half,
                            clear=round(dmin), vis=round(vis)))
    out.sort(key=lambda x: -x['vis'])
    return out


# ---------------------------------------------------------------- 정리
def build(raw_path, out_path):
    raw = json.load(open(P(raw_path), encoding='utf-8'))
    if raw.get('remark'):
        sys.exit('원본에 서버 오류 메모가 있어요(일부만 받았을 수 있음): %s\n--force로 다시 받아 주세요.' % raw['remark'][:200])
    osm_base = raw.get('osm3s', {}).get('timestamp_osm_base')
    mp = json.load(open(P(MAP), encoding='utf-8'))
    pts = [(f['properties'], f['geometry']['coordinates']) for f in mp['features'] if f['geometry']['type'] == 'Point']
    lons = [c[0] for _, c in pts]; lats = [c[1] for _, c in pts]
    focus = (min(lons), min(lats), max(lons), max(lats))
    pr = Proj((focus[0] + focus[2]) / 2, (focus[1] + focus[3]) / 2)
    fx0, fy0 = pr.fwd(focus[0], focus[1]); fx1, fy1 = pr.fwd(focus[2], focus[3])
    box = (fx0 - DATA_PAD_M, fy0 - DATA_PAD_M, fx1 + DATA_PAD_M, fy1 + DATA_PAD_M)
    vb = [pr.fwd(v['bbox'][0], v['bbox'][1]) + pr.fwd(v['bbox'][2], v['bbox'][3]) for v in VIEWS.values()]
    common = (max(b[0] for b in vb), max(b[1] for b in vb), min(b[2] for b in vb), min(b[3] for b in vb))
    def lonlat_box(b): return list(pr.inv(b[0], b[1]) + pr.inv(b[2], b[3]))
    warn = []
    s, w, n, e = FETCH_BBOX
    db = lonlat_box(box)
    if db[0] < w or db[1] < s or db[2] > e or db[3] > n:
        warn.append('자르는 범위 %s가 받은 범위 %s를 넘어요. FETCH_BBOX를 넓혀 다시 받아야 해요.' % (db, FETCH_BBOX))
    avoid = [pr.fwd(*c) + (AVOID_R.get(pp.get('kind'), 60),) for pp, c in pts]
    for pp, c in pts:  # 문 라벨 알약 자리(데스크톱 알약이 가장 길어 약 330m)
        if pp.get('key') in PILL_DIR:
            gx, gy = pr.fwd(*c); dx, dy = PILL_DIR[pp['key']]
            avoid += [(gx + dx * d, gy + dy * d, 45) for d in (90, 170, 250, 330)]

    stats = {'원소': len(raw.get('elements', [])), '종류 없음': 0, '닫히지 않은 넓이': 0, '못 닫은 관계 고리': 0,
             '범위 밖·작음': 0}
    feats, named = [], {}
    for el in raw.get('elements', []):
        t = el.get('tags') or {}
        kind = classify(t)
        if not kind:
            stats['종류 없음'] += 1; continue
        order, gtype, tol, minv = KINDS[kind]
        oid = '%s/%d' % (el['type'], el['id'])
        props = {'kind': kind}
        if kind in KEEP_NAME and t.get('name'): props['name'] = t['name']
        if kind == 'parking' and t.get('ref'): props['ref'] = t['ref']
        if oid in VENUE_OSM: props['venue_key'] = VENUE_OSM[oid]
        if oid in LOT_OSM: props['lot'] = LOT_OSM[oid]

        if gtype == 'line':
            if el['type'] != 'way': stats['종류 없음'] += 1; continue
            line = [pr.fwd(g['lon'], g['lat']) for g in el.get('geometry', []) if g]
            parts = [simplify(p, tol) for p in clip_line(line, box)]
            parts = [p for p in parts if line_len(p) >= minv]
            if not parts:
                stats['범위 밖·작음'] += 1; continue
            if kind == 'road_major' and props.get('name'):
                named.setdefault(props['name'], []).extend(parts)
            coords = [[list(pr.inv(*q)) for q in p] for p in parts]
            coords = [[q for i, q in enumerate(c) if i == 0 or q != c[i - 1]] for c in coords]
            coords = [c for c in coords if len(c) >= 2]
            if not coords:
                stats['범위 밖·작음'] += 1; continue
            geom = {'type': 'LineString', 'coordinates': coords[0]} if len(coords) == 1 else \
                   {'type': 'MultiLineString', 'coordinates': coords}
            feats.append((order, 0, oid, props, geom)); continue

        # 넓이
        polys = []
        if el['type'] == 'way':
            ring = [(g['lon'], g['lat']) for g in el.get('geometry', []) if g]
            if len(ring) < 4 or ring[0] != ring[-1]:
                stats['닫히지 않은 넓이'] += 1; continue
            polys = [(ring, [])]
        else:
            if t.get('type') != 'multipolygon':
                stats['종류 없음'] += 1; continue
            outer, inner = [], []
            for m in el.get('members', []):
                if m.get('type') != 'way' or not m.get('geometry'): continue
                g = [(q['lon'], q['lat']) for q in m['geometry'] if q]
                (inner if m.get('role') == 'inner' else outer).append(g)
            orings, b1 = assemble(outer); irings, b2 = assemble(inner)
            stats['못 닫은 관계 고리'] += b1 + b2
            polys = [(o, [h for h in irings if pip(h[0], o)]) for o in orings]
        out_polys, area = [], 0.0
        for o, hs in polys:
            om = clip_ring([pr.fwd(*q) for q in o], box)
            if not om: continue
            om = simplify_ring(om, tol)
            a = ring_area(om)
            if abs(a) < 1: continue
            if a < 0: om = om[::-1]
            hm = []
            for h in hs:
                h2 = clip_ring([pr.fwd(*q) for q in h], box)
                if not h2: continue
                h2 = simplify_ring(h2, tol)
                ha = ring_area(h2)
                if abs(ha) < 1: continue
                if ha > 0: h2 = h2[::-1]
                hm.append(h2)
            area += abs(a) - sum(abs(ring_area(h)) for h in hm)
            rings = []
            for r in [om] + hm:
                c = [list(pr.inv(*q)) for q in r]
                c = [q for i, q in enumerate(c) if i == 0 or q != c[i - 1]]
                if c[0] != c[-1]: c.append(c[0])
                rings.append(c if len(c) >= 4 else None)
            if rings[0] is None: continue
            out_polys.append([r for r in rings if r])
        if not out_polys or area < minv:
            stats['범위 밖·작음'] += 1; continue
        geom = {'type': 'Polygon', 'coordinates': out_polys[0]} if len(out_polys) == 1 else \
               {'type': 'MultiPolygon', 'coordinates': out_polys}
        feats.append((order, -area, oid, props, geom))

    # 주차 구역 개략 점(P1·P1A·P1B·P2·P4~P7)이 들어가는 주차장 면에 zone을 붙입니다
    zone_pts = []
    try:
        for f in json.load(open(P(PLACES), encoding='utf-8'))['features']:
            if f['properties'].get('kind') == 'parking_zone':
                zone_pts.append((f['properties']['name'], f['geometry']['coordinates']))
    except (OSError, ValueError, KeyError):
        warn.append('%s를 읽지 못해 주차 구역 표시(zone)를 건너뛰었어요.' % PLACES)
    zone_hits = {}
    for order, neg, oid, props, geom in feats:
        if props['kind'] != 'parking': continue
        outers = [geom['coordinates'][0]] if geom['type'] == 'Polygon' else [p[0] for p in geom['coordinates']]
        hit = [nm for nm, c in zone_pts if any(pip(c, o) for o in outers)]
        if hit:
            props['zone'] = ','.join(hit)
            for nm in hit: zone_hits.setdefault(nm, []).append('%s%s' % (oid, (' 「%s」' % props['name']) if props.get('name') else ''))

    # 큰길 이름 자리
    inner = (common[0] + LABEL_MARGIN_M, common[1] + BOTTOM_RESERVE_M, common[2] - LABEL_MARGIN_M, common[3] - LABEL_MARGIN_M)
    labels = road_labels(named, inner, avoid)
    for i, lb in enumerate(labels, 1):
        feats.append((KINDS['road_label'][0], 0, None,
                      {'kind': 'road_label', 'name': lb['name'], 'ol_rotation': lb['rot'], 'rank': i,
                       'straight_m': lb['straight']},
                      {'type': 'Point', 'coordinates': list(pr.inv(*lb['c']))}))

    feats.sort(key=lambda x: (x[0], x[1]))
    counts = {}
    for f in feats: counts[f[3]['kind']] = counts.get(f[3]['kind'], 0) + 1
    head = {
        'type': 'FeatureCollection', 'name': 'basemap',
        'attribution': '© OpenStreetMap contributors',
        'license': 'ODbL 1.0 (https://opendatacommons.org/licenses/odbl/1-0/)',
        'meta': {
            'source': 'OpenStreetMap, Overpass API', 'copyright': 'https://www.openstreetmap.org/copyright',
            'osm_base': osm_base, 'query_file': QUERY_FILE, 'script': 'analysis/build_basemap.py',
            'focus_bbox': [round(v, 6) for v in focus], 'data_bbox': db, 'views': VIEWS,
            'bbox_note': '[서, 남, 동, 북]. focus = map.geojson 지물 범위, data = focus + %dm(도형을 자른 범위), '
                         'views = D안 지도 화면 범위(view.fit에 그대로 쓰면 같은 화면)' % DATA_PAD_M,
            'kind_order': [k for k, _ in sorted(KINDS.items(), key=lambda x: x[1][0])],
            'counts': counts,
            'road_label_note': 'ol_rotation은 OpenLayers Text style의 rotation(라디안, 시계 방향)이에요. 두 화면 모두 안쪽이고 '
                               '문·역·공연장·구역 표시 둘레를 비운 자리예요. rank 1이 화면 안에서 가장 긴 길이에요.',
        },
    }
    out = P(out_path)
    os.makedirs(os.path.dirname(out), exist_ok=True)
    tmp = out + '.tmp'
    with open(tmp, 'w', encoding='utf-8') as f:
        h = json.dumps(head, ensure_ascii=False, separators=(',', ':'))
        f.write(h[:-1] + ',"features":[\n')
        for i, (_, _, oid, props, geom) in enumerate(feats):
            ft = {'type': 'Feature'}
            if oid: ft['id'] = oid
            ft['properties'] = props; ft['geometry'] = geom
            f.write(json.dumps(ft, ensure_ascii=False, separators=(',', ':')) + (',\n' if i < len(feats) - 1 else '\n'))
        f.write(']}\n')
    os.replace(tmp, out)

    # ---- 확인용 출력
    data = open(out, 'rb').read()
    print('저장: %s (%d KB, gzip %d KB), OSM 기준 시각 %s' % (out_path, len(data) // 1024, len(gzip.compress(data)) // 1024, osm_base))
    print('종류별 개수: ' + ', '.join('%s %d' % (k, counts.get(k, 0)) for k in head['meta']['kind_order']))
    print('원소 처리: ' + ', '.join('%s %d' % kv for kv in stats.items()))
    byid = {oid: (props, geom) for _, _, oid, props, geom in feats if oid}
    def gap(pt_lonlat, geom):
        p = pr.fwd(*pt_lonlat)
        polys = [geom['coordinates']] if geom['type'] == 'Polygon' else geom['coordinates']
        best = None
        for poly in polys:
            ring = [pr.fwd(*q) for q in poly[0]]
            if pip(p, ring): return 0
            d = min(seg_dist(p, a, b) for a, b in zip(ring, ring[1:]))
            best = d if best is None else min(best, d)
        return round(best)
    mpt = {pp.get('key'): c for pp, c in pts}
    print('공연장 건물(map.geojson 점과의 거리, 0 = 건물 안):')
    for oid, key in VENUE_OSM.items():
        if oid in byid: print('  %-12s %s 「%s」 %dm' % (key, oid, byid[oid][0].get('name', ''), gap(mpt[key], byid[oid][1])))
        else: warn.append('공연장 %s(%s) 건물이 결과에 없어요.' % (key, oid))
    print('다른 주차장 면:')
    for oid, key in LOT_OSM.items():
        if oid in byid:
            extra = (', map.geojson 점과 %dm' % gap(mpt[key], byid[oid][1])) if key in mpt else ''
            print('  %-3s %s 「%s」%s' % (key, oid, byid[oid][0].get('name', ''), extra))
        else: print('  %-3s %s 결과에 없음(범위 밖이거나 OSM에서 바뀜)' % (key, oid))
    print('주차 구역 점이 들어간 주차장 면(구역 위치는 개략 약 100m):')
    for nm, _ in zone_pts: print('  %-4s %s' % (nm, ', '.join(zone_hits.get(nm, [])) or '없음'))
    print('큰길 이름 자리 (화면 안 길이순):')
    for i, lb in enumerate(labels, 1):
        print('  %d. %s: 화면 안 %dm, 곧은 구간 %dm, 표시 둘레와의 여유 %dm' % (i, lb['name'], lb['vis'], lb['straight'], lb['clear']))
    unlabeled = sorted(set(named) - set(lb['name'] for lb in labels))
    if unlabeled: print('  자리를 못 찾은 큰길: ' + ', '.join(unlabeled))
    for wmsg in warn: print('확인 필요: ' + wmsg)


def main():
    ap = argparse.ArgumentParser(description='OpenStreetMap 배경 도형 받기·정리 (공연일 주차 예보 지도)')
    ap.add_argument('step', nargs='?', default='all', choices=['all', 'fetch', 'build', 'query'])
    ap.add_argument('--force', action='store_true', help='원본이 있어도 다시 받기')
    ap.add_argument('--raw', default=RAW, help='원본 경로 (기본 %(default)s)')
    ap.add_argument('--out', default=OUT, help='결과 경로 (기본 %(default)s)')
    a = ap.parse_args()
    if a.step == 'query':
        print(build_query(FETCH_BBOX)); return
    if a.step in ('all', 'fetch'):
        if not fetch(a.raw, a.force): sys.exit(1)
        if a.step == 'fetch': return
    build(a.raw, a.out)


if __name__ == '__main__':
    main()
