# 다른 주차장(서2문·서1문·남3문·남4문): 2025년 공연일에 얼마나 찼는지, 공연이 끝날 때 얼마나 나갔는지, 공연장까지 거리
# 실행: python3 analysis/other_lots.py   (run_all.sh로 중간 결과를 만든 뒤. 다른 곳에 두었으면 PF_WORK=경로)
# 결과: spatial/other_lots_2025.json (이미 있으면 덮어쓰지 않음)
import sys, os, json, math, datetime as dt
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from core import *
gin_ = D_['gin']; gout_ = D_['gout']
OUT = os.path.join(PROJ, 'spatial', 'other_lots_2025.json')
if os.path.exists(OUT) and '--force' not in sys.argv:
    sys.exit('이미 있어서 덮어쓰지 않습니다: ' + OUT)
now = (dt.datetime.utcnow() + dt.timedelta(hours=9)).strftime('%Y-%m-%dT%H:%M:%S+09:00')
LOTS = {  # 코드: (이름, 입출차 기록의 입구 문 번호, OSM 주차장 면, 면 중심 위도·경도, 짝지은 근거)
    'main': ('본 주차장(동2·남2·북2문)', [0, 1, 2], None, None, None),
    'S3': ('남3문 주차장', [5], 'way/636520128 「올림픽공원 주차장5」', (37.5161102, 127.1184782), '남3문에서 약 45m'),
    'S4': ('남4문 주차장', [6], 'way/531417171 「올림픽공원 주차장4」', (37.5174816, 127.1158657), '남4문에서 약 120m'),
    'W2': ('서2문 주차장', [4], 'way/76425845 「올림픽공원 주차장2」', (37.5214865, 127.1159028), '서2문에서 약 90m'),
    'W1': ('서1문 주차장', [3], 'way/510948241 「올림픽공원 주차장3」', (37.5191978, 127.1150892), '서1문에서 약 180m'),
}
# 1) 주차장끼리 이어져 있는지: 들어온 문과 같은 주차장 문으로 나간 비율
ok = (dwell >= 0) & (dwell <= 7*1440)
same = {}
for k, (nm, gs, *_r) in LOTS.items():
    m = ok & np.isin(gin_, gs)
    same[k] = round(float(np.isin(gout_[m], gs).mean()), 4)
# 2) 10분 격자 주차대수(받은 비율로 환산)
S = {}
for k, (nm, gs, *_r) in LOTS.items():
    m = ok & np.isin(gin_, gs)
    S[k] = (np.sort(tin[m]), np.sort(tout[m]))
def occ_at(k, t):  # t: 2025-01-01 00:00부터 분
    a, b = S[k]; return np.searchsorted(a, t, 'right') - np.searchsorted(b, t, 'right')
def frac(d): return f[int(dstr(d)[5:7])]
def occ_series(k, d):
    return occ_at(k, d*1440 + TG) / frac(d)
USE_MONTHS = [m for m in range(1, 13) if f[m] >= 0.5]   # 표본이 절반 넘는 달(1~3월)과 온전한 날만 쓰는 10~12월
def usable(d): return okday(d) and int(dstr(d)[5:7]) in USE_MONTHS
# 3) 공연일: spatial/gate_flows_2025.json의 107일 중 쓸 수 있는 달
G = json.load(open(os.path.join(PROJ, 'spatial', 'gate_flows_2025.json'), encoding='utf-8'))
evdays = []
for r in G['per_day']:
    d = doy(r['date'])
    if not usable(d): continue
    X = hm(r['exit_start'][:5]) + (1440 if r['exit_start'].endswith('+') else 0)
    evdays.append((r['date'], d, X, r))
def stats(vals):
    v = np.array(vals, float)
    return dict(n=int(len(v)), median=round(float(np.median(v))), q25=round(float(np.quantile(v, .25))), q75=round(float(np.quantile(v, .75))), max=round(float(v.max())))
per_day = []; agg = {k: {'before': [], 'show': [], 'exit_out': []} for k in LOTS}
aggd = {k: {g: {'before': [], 'show': [], 'exit_out': []} for g in ('평일', '토', '일·휴일')} for k in LOTS}
for s, d, X, r in evdays:
    grp = '토' if wd(s) == 5 else ('일·휴일' if is_we(d) else '평일')
    row = dict(date=s, dow=WD[wd(s)], group=grp, exit_start=r['exit_start'], events=r['events'][:2], lots={})
    for k in LOTS:
        c = occ_series(k, d)
        win = (TG >= X-300) & (TG < X-120)     # 도착 무렵: 퇴장 시작 5시간 전~2시간 전
        shw = (TG >= X-120) & (TG < X)         # 공연 중: 퇴장 시작 2시간 전~퇴장 시작
        a, b = S[k]; nout = (np.searchsorted(b, d*1440+X+120) - np.searchsorted(b, d*1440+X-10)) / frac(d)
        v = dict(before_max=round(float(c[win].max())), show_mean=round(float(c[shw].mean())), exit_out=round(float(nout)))
        row['lots'][k] = v
        for key, val in (('before', v['before_max']), ('show', v['show_mean']), ('exit_out', v['exit_out'])):
            agg[k][key].append(val); aggd[k][grp][key].append(val)
    per_day.append(row)
# 4) 기록 최대: 쓸 수 있는 날의 하루 최대(06~02시). 10~12월 온전한 날은 표본 없이 그대로
days_ok = [d for d in range(365) if usable(d)]
dmax = {k: np.array([occ_series(k, d).max() for d in days_ok]) for k in LOTS}
exact = [i for i, d in enumerate(days_ok) if int(dstr(d)[5:7]) >= 10]
rec = {}
for k in LOTS:
    i = int(np.argmax(dmax[k])); ie = exact[int(np.argmax(dmax[k][exact]))]
    rec[k] = dict(max_all=round(float(dmax[k][i])), max_all_date=dstr(days_ok[i]), p95_daily_max=round(float(np.quantile(dmax[k], .95))),
                  max_oct_dec=round(float(dmax[k][ie])), max_oct_dec_date=dstr(days_ok[ie]))
# 5) 주말 낮에 기록 최대의 90% 넘게 찬 날(나들이객 많은 날 주의)
busy = {}
for k in LOTS:
    if k == 'main': continue
    thr = 0.9 * rec[k]['max_oct_dec']; hits = []
    for d in days_ok:
        if not is_we(d): continue
        c = occ_series(k, d); w = (TG >= 12*60) & (TG < 18*60)
        if c[w].max() >= thr: hits.append(dstr(d))
    busy[k] = dict(threshold=round(thr), weekend_days=sum(1 for d in days_ok if is_we(d)), days=hits)
# 6) 들어온 시각: 하루 입차의 시간대 분포(쓸 수 있는 날)
entry_hours = {}
for k, (nm, gs, *_r) in LOTS.items():
    m = ok & np.isin(gin_, gs) & np.isin(day, days_ok)
    h = np.bincount((tin[m] % 1440)//60, minlength=24); sh = h/h.sum()
    entry_hours[k] = dict(share_17_20=round(float(sh[17:20].sum()), 3), share_after_22=round(float(sh[22:].sum()), 3),
                          first_hour=int(np.argmax(sh >= 0.005)), last_hour=int(23 - np.argmax(sh[::-1] >= 0.005)))
# 7) 공연장까지 거리와 걷는 시간(직선 × 1.3, 분당 75m로 어림)
P = {ft['properties']['name']: ft['geometry']['coordinates'] for ft in json.load(open(os.path.join(PROJ, 'spatial', 'places.geojson'), encoding='utf-8'))['features']}
VEN = {'KSPO DOME': 'KSPO DOME(올림픽체조경기장)', '올림픽홀': '올림픽홀·뮤즈라이브', '핸드볼경기장': '티켓링크 라이브 아레나(핸드볼경기장)', '우리금융아트홀': '우리금융아트홀(올림픽역도경기장)'}
def dist(lat1, lon1, lat2, lon2):
    x = (lon2-lon1)*111320*math.cos(math.radians((lat1+lat2)/2)); y = (lat2-lat1)*110574; return math.hypot(x, y)
walk = {}
for k, (nm, gs, osm, ll, why) in LOTS.items():
    if not ll: continue
    walk[k] = {}
    for v, pn in VEN.items():
        lon, lat = P[pn]; m_ = dist(ll[0], ll[1], lat, lon); mins = m_*1.3/75
        walk[k][v] = dict(straight_m=round(m_), walk_min=round(mins, 1), walk_label=f'약 {max(5, int(5*round(mins/5)))}분')
lots_out = []
for k, (nm, gs, osm, ll, why) in LOTS.items():
    lots_out.append(dict(id=k, name=nm, gates=[['동2문', '남2문', '북2문', '서1문', '서2문', '남3문', '남4문'][g] for g in gs],
                         location=(dict(lat=ll[0], lon=ll[1], source='OpenStreetMap ' + osm, match=why + '(출입문과 가장 가까운 OSM 주차장 면으로 짝지음, 개략)') if ll else None),
                         same_lot_exit_share=same[k], record=rec[k], entry_hours=entry_hours[k],
                         event_days={key: stats(agg[k][key]) for key in ('before', 'show', 'exit_out')},
                         event_days_by_group={g: {key: stats(v2) for key, v2 in aggd[k][g].items() if v2} for g in aggd[k] if aggd[k][g]['show']},
                         busy_weekend_daytime=busy.get(k), walk_to=walk.get(k)))
doc = dict(
    title='올림픽공원 다른 주차장(서2문·서1문·남3문·남4문) 공연일 기록, 2025년 입출차 기록', created_at_kst=now,
    method=['주차장 구분: 입출차 기록(전체구역)의 입구 문. 들어온 문과 같은 주차장 문으로 나간 비율(same_lot_exit_share)이 99.8% 이상이라 따로인 주차장으로 봄',
            '주차대수: 입차~출차 사이(0~7일)에 있는 차를 10분 단위로 셈. 표본이 절반 넘는 달(%s월)은 받은 비율로 환산, 10~12월은 하루치가 온전한 날만' % ','.join(map(str, [m for m in USE_MONTHS if m < 10])),
            '공연일: spatial/gate_flows_2025.json의 공연일 중 위 조건을 맞춘 날. before = 퇴장 시작 5시간 전~2시간 전 최대(도착 무렵), show = 퇴장 시작 2시간 전~퇴장 시작 평균(공연 중), exit_out = 퇴장 시작 10분 전~120분 뒤에 나간 차',
            '면수: 기관 누리집에 다른 주차장 면수가 없어 기록 최대(record)를 함께 적음. 면수가 아님',
            '걷는 시간: 주차장 면 중심에서 공연장까지 직선 거리 × 1.3을 분당 75m로 나눈 어림값',
            '요금: 공원 전체 같은 요금(10분당 600원, 하루 최대 20,000원, 기관 누리집 2026-11-27 확인)',
            '입출차 자료 135/242쪽 기준(예보 v1·v2와 같은 자료)'],
    sources=['한국체육산업개발 올림픽공원 주차장 입출차정보(전체구역) 2025', '올림픽공원 누리집 주차 안내(https://www.ksponco.or.kr/olympicpark/parkingInfo?mid=a20111000000, 2026-11-27 확인)', '© OpenStreetMap contributors (주차장 면 위치)'],
    use_months=USE_MONTHS, event_days=len(evdays), lots=lots_out, per_day=per_day)
json.dump(doc, open(OUT, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print('저장:', OUT, '공연일', len(evdays), '달', USE_MONTHS)
