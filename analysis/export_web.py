# 화면용 데이터 만들기: 고정한 예보·검증 파일과 공간 자료를 읽기만 해서 web/public/data/에 JSON을 씁니다.
# 실행: python3 analysis/export_web.py   (표준 라이브러리만. 고정 파일은 고치지 않습니다)
# 예보 쪽 지표 값은 analysis/verify.py의 같은 함수로 계산해 채점과 숫자가 같습니다.
# 묶음: 첫 묶음(2026-11-27_29, forecast/ 바로 아래 파일)과 forecast/sets/<묶음>/ 폴더의 묶음을 모두 내보내요.
#   묶음마다 forecast-<묶음>.json, verification-<묶음>.json을 쓰고, meta.sets에 날짜순으로 적어요.
#   meta.forecasts는 지금 화면이 읽는 첫 묶음 하나만 그대로 둬요(화면이 meta.sets로 바꾸면 없앨 예정).
import os, sys, json, csv, hashlib, re, statistics, datetime as dt
HERE = os.path.dirname(os.path.abspath(__file__)); PROJ = os.path.dirname(HERE)
sys.path.insert(0, HERE)
import verify as V                      # 불러오기만 함(실행·저장 없음)
import verify_set as VS                 # 묶음 값 넣기(verify.py 함수를 그대로 씀)
SET = '2026-11-27_29'
SETS_DIR = os.path.join(PROJ, 'forecast', 'sets')
_LEGACY_V = {k: getattr(V, k) for k in ('DAYS', 'THU', 'FRI', 'CHAIN', 'ANCHOR', 'FIT_FROM', 'FIT_TO', 'VERSIONS', 'load_forecast')}
def use_legacy():
    for k, v in _LEGACY_V.items():
        setattr(V, k, v)
OUT = os.environ.get('PF_WEB_OUT') or os.path.join(PROJ, 'web', 'public', 'data'); os.makedirs(OUT, exist_ok=True)  # PF_WEB_OUT: 시험용 출력 폴더
NOW = (dt.datetime.utcnow() + dt.timedelta(hours=9)).strftime('%Y-%m-%dT%H:%M:%S+09:00')
REPO = 'https://github.com/hyeonjun-L/concert-parking-forecast'
ACTUAL = 'actual-%s.json' % SET          # analysis/export_actual.py가 만드는 실제 값·판정 파일(있으면 합침)
def P(p): return os.path.join(PROJ, p)
def rd(p): return open(P(p), encoding='utf-8')
def sha(p):
    h = hashlib.sha256()
    with open(P(p), 'rb') as f: h.update(f.read())
    return h.hexdigest()
def hm(m): return '%02d:%02d' % (int(m) // 60 % 24, int(m) % 60)
def tmin(s): h, m = map(int, s.split(':')); return h * 60 + m
WD = '월화수목금토일'

pl = json.load(rd('spatial/places.geojson'))['features']
lots_doc = json.load(rd('spatial/other_lots_2025.json'))
lots = {x['id']: x for x in lots_doc['lots']}
flows = json.load(rd('spatial/gate_flows_2025.json'))
vcsv = list(csv.DictReader(rd('spatial/parking_by_venue.csv')))

VENUES = [  # (화면 키, 짧은 이름, places.geojson 이름, other_lots walk_to 이름)
    ('kspo', 'KSPO DOME', 'KSPO DOME(올림픽체조경기장)', 'KSPO DOME'),
    ('olympic_hall', '올림픽홀', '올림픽홀·뮤즈라이브', '올림픽홀'),
    ('handball', '핸드볼경기장', '티켓링크 라이브 아레나(핸드볼경기장)', '핸드볼경기장'),
    ('woori', '우리금융아트홀', '우리금융아트홀(올림픽역도경기장)', '우리금융아트홀'),
]
VKEY = {'KSPO DOME': 'kspo', '올림픽홀': 'olympic_hall', '우리금융아트홀': 'woori', '티켓링크 라이브 아레나(핸드볼경기장)': 'handball'}
GATES = [('south2', '남2'), ('north2', '북2'), ('east2', '동2')]

# ---------- 1) 예보 ----------
def build_forecast(C):
  fj, fc, gf = C['fj'], C['fc'], C['gf']
  days = []
  for D, cfg in V.DAYS.items():
    d = dt.date.fromisoformat(D)
    s = next(x for x in fj['summary'] if x['date'] == D)
    f = fc[D]
    jser = next(x for x in fj['series'] if x['date'] == D)
    assert [int(round(f[m]['mid'])) for m in V.GRID] == [int(v) for v in jser['mid']], 'CSV/JSON mid 불일치 ' + D
    perfs = []
    for e in fj['events']:
        st = e['start'].get(D)
        if not st:
            continue
        times = [t.strip() for t in st.split(',')]
        p = dict(name=e['name'], venue=e['venue'], venue_key=e.get('venue_key') or VKEY.get(e['venue']), start=times,
                 in_forecast=e['in_forecast'] if 'in_forecast' in e else ('event_cars' in e))
        if p['in_forecast']:
            # 퇴장 시작: 예보 파일에 날짜별 값(v3는 퇴장 늦춤 포함)이 있으면 그 값, 없으면 시작 + 공연 시간 + 10분
            ex = e['exit_start'].get(D) if isinstance(e.get('exit_start'), dict) else None
            p.update(running_min=e['running_min'], exit_start=ex or hm(tmin(times[0]) + e['running_min'] + 10),
                     event_cars=e['event_cars'], scale_note=e.get('audience_note') or e.get('audience_basis'),
                     running_note=e.get('running_note') or e.get('running_basis'))
            if e.get('cars_basis'):
                p['cars_note'] = e['cars_basis']
        else:
            p['note'] = '예보에 따로 더하지 않음(2025년 관객 자료가 없어 바탕 곡선에 섞여 있다고 봄)'
            if e.get('start_note'):
                p['time_note'] = e['start_note']
        perfs.append(p)
    main_ev = max((p for p in perfs if p['in_forecast']), key=lambda p: p['event_cars']['mid'])
    second = sorted([p for p in perfs if p['in_forecast'] and p is not main_ev], key=lambda p: -p['event_cars']['mid'])
    g = next(x for x in gf['days'] if x['date'] == D)
    gates = sorted([dict(key=k, name=n + '문', share=g['gates'][n]['share'], cars=g['gates'][n]['cars'],
                         half_min=g['gates'][n]['half_min'], p90_min=g['gates'][n]['p90_min']) for k, n in GATES],
                   key=lambda x: x['p90_min'])
    inst = C['inst'](D, cfg) if cfg['inst'] else None
    # 퇴장 시작과 남는 차는 고정한 예보 곡선(CSV)에서 채점과 같은 방법(verify.exit_start)으로 뽑아요.
    # 12월 묶음 예보 파일의 요약은 가정한 퇴장 시각(시작 + 공연 시간 + 10분) 기준이라 채점 값과 10분 다를 수 있어서예요.
    Xc = V.exit_start({m: f[m]['mid'] for m in f}, cfg['S'])
    if Xc is None:
        exit_hm, left = s['exit_start'], [s['at_exit_start'], s['after_30min'], s['after_60min'], s['after_90min']]
    else:
        exit_hm, left = hm(Xc), [int(round(f[Xc + k]['mid'])) if Xc + k in f else None for k in (0, 30, 60, 90)]
    days.append(dict(
        date=D, dow=WD[d.weekday()], label='%d/%d(%s)' % (d.month, d.day, WD[d.weekday()]),
        day_type='토' if d.weekday() == 5 else ('일·휴일' if d.weekday() == 6 else '평일'),
        performances=perfs,
        series=dict(start='06:00', step_min=10, end='02:00(다음 날)',
                    mid=[int(round(f[m]['mid'])) for m in V.GRID],
                    lo=[int(round(f[m]['lo80'])) for m in V.GRID],
                    hi=[int(round(f[m]['hi80'])) for m in V.GRID]),
        summary=dict(peak=dict(time=s['peak_time'], mid=s['peak_mid'], lo=s['peak_lo80'], hi=s['peak_hi80']),
                     busy={'from': s['above_2000'][0], 'to': s['above_2000'][1]} if s.get('above_2000') else None,
                     show_start=main_ev['start'][0], exit_start=exit_hm,
                     second_exit=second[0]['exit_start'] if second else None,
                     other_exits=[dict(name=p['name'], venue_key=p['venue_key'], exit_start=p['exit_start']) for p in second],
                     drain=[dict(after_min=k, cars=c) for k, c in zip((0, 30, 60, 90), left)]),
        gates=gates, institution_forecast=inst,
        exit_window_end=hm(cfg['END']) + ('(다음 날)' if cfg['END'] >= 1440 else '')))
  return dict(
    id=C['id'], label=C['label'], version=C['version'], fixed_at=fj['created_at_kst'], generated_at=NOW, generator='analysis/export_web.py',
    unit='예상 주차대수: 입출차 기록으로 복원한, 그 시각 본 주차장(동2·남2·북2문) 안에 있는 차 수',
    chart=dict(y_max=3500, busy_threshold=2000, mobile_range=['12:00', '01:00'], desktop_range=['06:00', '02:00']),
    range_note=fj['assumptions']['range'], days=days)

# ---------- 2) 검증 ----------
def parse_cal(path):
    """verify(_set).py --save로 저장한 보정값 기록에서 새벽 보정값 A 표와 직선식 B를 읽어요. 없으면 ([], None)"""
    if not path or not os.path.exists(P(path)):
        return [], None
    md = rd(path).read()
    cal = [dict(date=m.group(1), floor=int(m.group(2).replace(',', '')), n=int(m.group(3)), anchor=int(m.group(4)),
                offset_a=int(m.group(5).replace(',', '')))
           for m in re.finditer(r'^\| (\d{4}-\d\d-\d\d) \| ([\d,]+) \| (\d+) \| (\d+) \| ([\d,]+) \|$', md, re.M)]
    mb = re.search(r'직선식 B: 실시간 = ([\d.]+) \+ ([\d.]+) × 기록 기준 \(10분 값 (\d+)개, 잔차 표준편차 (\d+)대\)', md)
    lb = dict(a=float(mb.group(1)), b=float(mb.group(2)), n=int(mb.group(3)), resid_sd=int(mb.group(4))) if mb else None
    return cal, lb


def build_verification(C):
    fc = C['fc']
    F = {D: V.fc_metrics(fc[D], cfg) for D, cfg in V.DAYS.items()}
    dates = list(V.DAYS)
    def per(fn): return {D: fn(F[D], D) for D in dates}
    cal, lb = parse_cal(C['cal_path'])
    lock = dict(fixed_at=C['fj']['created_at_kst'], plan=C['plan'], files=[dict(path=p, sha256=sha(p)) for p in C['lock_files']],
                short_hash=C['short_hash'], repo=REPO)
    if C.get('versions'):
        lock['versions'] = C['versions']
    verification = dict(
        id=C['id'], version=C['version'], generated_at=NOW,
        lock=lock,
        calibration=dict(saved=C['cal_path'] if cal or lb else None, days=cal, linear_b=lb),
        judge_rule='실시간 값을 두 방법(A: 새벽 값으로 맞춘 덧셈, B: 공연 없는 날로 맞춘 직선)으로 바꿔, 둘 다 기준 안이면 맞음, 하나만이면 환산에 따라 다름, 둘 다 밖이면 틀림',
        verdict_kinds={'pending': '채점 전', 'correct': '맞음', 'split': '환산에 따라 다름', 'wrong': '틀림', 'void': '무효(자료 부족)'},
        metrics=[
            dict(key='exit_start', group='① 언제 빠지나', name='퇴장 시작 시각', tolerance='±20분', conversion='영향 없음',
                 forecast=per(lambda x, D: V.hm(x['exit']))),
            dict(key='half', group='① 언제 빠지나', name='절반 빠지는 시간', tolerance='±15분', conversion='영향 없음',
                 forecast=per(lambda x, D: '%d분' % round(x['half']))),
            dict(key='event_level', group='② 공연이 얼마나 채우나', name='금: 금−목 공연분 / 토·일: 공연 차량 수', tolerance='±25%',
                 conversion='금: 보정값이 빠짐, 토·일: 바탕 곡선 영향',
                 forecast=per(lambda x, D: round(x['ev_show'] if D == V.FRI else x['ev_drop']))),
            dict(key='vs_institution', group='③ 기관 예보보다 나은가', name='기관 예보 시간대 평균 절대 오차',
                 tolerance='A·B 둘 다에서 우리 오차가 작으면 나음', conversion='같은 단위로 맞춤',
                 forecast={D: ('%s~%s' % (hm(c['inst'][0]), hm(c['inst'][1])) if c['inst'] else '해당 없음') for D, c in V.DAYS.items()}),
        ],
        reference=[
            dict(key='show_avg', name='공연 중 평균 (80% 범위)', tolerance='실제 값이 범위 안',
                 forecast=per(lambda x, D: dict(mid=round(x['show']), lo=round(x['show_lo']), hi=round(x['show_hi'])))),
            dict(key='rise', name='차는 시각', tolerance='±40분', forecast=per(lambda x, D: V.hm(x['rise']))),
            dict(key='fri_event_cars', name='금요일 공연 차량 수', tolerance='±25%',
                 forecast={V.FRI: round(F[V.FRI]['ev_drop'])} if V.FRI in V.DAYS else {}),
        ],
        scoring_date=C['scoring_date'],
        note=C['note'])
    keys = [m['key'] for m in verification['metrics'] + verification['reference']]
    def applies(k, D): return not (k == 'vs_institution' and V.DAYS[D]['inst'] is None) and not (k == 'fri_event_cars' and D != V.FRI)
    verification['verdicts'] = {k: {D: ('pending' if applies(k, D) else None) for D in dates} for k in keys}
    verification['actual'] = {k: {D: None for D in dates} for k in keys}
    # 채점 결과(analysis/export_actual.py가 만든 actual 파일)가 있으면 끝난 날의 실제 값과 판정을 합칩니다
    act_path = os.path.join(OUT, C['actual'])
    if os.path.exists(act_path):
        sc = json.load(open(act_path, encoding='utf-8'))['scores']
        for k in keys:
            for D in dates:
                if verification['verdicts'][k][D] is None:
                    continue                                   # 해당 없는 칸은 그대로 null
                v = sc['verdicts'].get(k, {}).get(D)
                if v and v != 'pending':
                    verification['verdicts'][k][D] = v
                    verification['actual'][k][D] = sc['actual'].get(k, {}).get(D)
        verification['actual_b'] = sc.get('actual_b')
        if sc.get('verdict_notes'):
            verification['verdict_notes'] = sc['verdict_notes']
        if sc.get('coverage'):
            verification['coverage'] = sc['coverage']
        verification['graded_at'] = sc.get('graded_at')
        verification['graded_days'] = sc.get('complete_days')
    return verification, cal, lb


# ---------- 묶음 읽기 ----------
def legacy_ctx():
    use_legacy()
    fj = json.load(rd('forecast/forecast_%s_v2.json' % SET))
    snap = fj['kspo_forecast_snapshot']
    def inst(D, cfg):
        return {'from': hm(cfg['inst'][0]), 'to': hm(cfg['inst'][1]), 'percent': 112, 'capacity': snap['capacity'],
                'captured_at': snap['captured_at'], 'note': '30분 간격 모두 112%'}
    return dict(id=SET, label='2026-11-27(금)~29(일)', version='v2', versions_all=['v2', 'v1'], fj=fj, fc=V.load_forecast('v2')[0],
                gf=json.load(rd('spatial/gate_forecast_%s.json' % SET)), inst=inst,
                plan='forecast/verification_plan.md', cal_path='forecast/verification_calibration_20261127.md',
                lock_files=('forecast/forecast_%s_v2.csv' % SET, 'forecast/forecast_%s_v2.json' % SET, 'analysis/verify.py', 'forecast/verification_plan.md'),
                short_hash='0cf8621e…e47c5', scoring_date='2026-11-30', actual=ACTUAL, first_show='2026-11-27T19:00:00+09:00',
                note='actual과 verdicts는 11/30(월) 채점(verify.py --save forecast/verification_result_20261130.md) 뒤에 채웁니다. 판정이 없는 칸(금요일 ③)은 null')


INST_ROWS = V.load_inst()


def set_ctx(sid):
    sdir = os.path.join(SETS_DIR, sid)
    _, plan, pp, vers, late = VS.prepare(sdir)          # verify.py 값을 이 묶음 값으로 바꿈
    main = V.VERSIONS[0]
    r = lambda name: os.path.relpath(os.path.join(sdir, name), PROJ)
    fj = json.load(open(os.path.join(sdir, 'forecast_%s.json' % main), encoding='utf-8'))
    def inst(D, cfg):
        cap, pts = V.inst_points(INST_ROWS, D, cfg)
        base = {'from': hm(cfg['inst'][0]), 'to': hm(cfg['inst'][1])}
        if not pts:
            return dict(base, percent=None, capacity=None, captured_at=None, note='기관 예보가 아직 없어요. 공연 며칠 전부터 누리집에 나와요.')
        pcts = sorted({p for _, (_, p) in pts})
        capa = next(x['capacity'] for x in INST_ROWS if x['day'] == D and x['cap'] == cap)
        return dict(base, percent=pcts[0] if len(pcts) == 1 else pcts, capacity=int(capa), captured_at=cap.strftime('%Y-%m-%dT%H:%M:00+09:00'),
                    note=('30분 간격 모두 %g%%' % pcts[0]) if len(pcts) == 1 else '30분 간격 %g~%g%%' % (pcts[0], pcts[-1]))
    files = [r('forecast_%s.%s' % (v, ext)) for v in reversed(V.VERSIONS) for ext in ('csv', 'json')]
    files += [r('schedule.json'), r('plan.json'), r('plan.md'), 'analysis/verify.py', 'analysis/verify_set.py']
    h = sha(r('forecast_%s.csv' % main))
    versions = [dict(version=v, role='주 예보' if v == main else '참고', fixed_at=json.load(open(os.path.join(sdir, 'forecast_%s.json' % v), encoding='utf-8'))['created_at_kst'],
                     csv_sha256=sha(r('forecast_%s.csv' % v))) for v in V.VERSIONS]
    return dict(id=sid, label=plan['label'], version=main, versions_all=list(V.VERSIONS), versions=versions, fj=fj, fc=V.load_forecast(main)[0],
                gf=json.load(open(os.path.join(sdir, 'gates_%s.json' % main), encoding='utf-8')), inst=inst,
                plan=r('plan.md'), cal_path=r('calibration.md'), lock_files=files, short_hash='%s…%s' % (h[:8], h[-5:]),
                scoring_date=plan['chain'][-1], actual='actual-%s.json' % sid, first_show=plan['first_show_kst'],
                note='actual과 verdicts는 끝난 날부터 채워요(analysis/export_actual.py --set %s). 공식 기록은 analysis/verify_set.py --save예요. 판정이 없는 칸은 null'
                     % os.path.relpath(sdir, PROJ))


CTX = [legacy_ctx()]
built = {}
built[SET] = (build_forecast(CTX[0]),) + build_verification(CTX[0])
forecast, verification, cal, _lb0 = built[SET]
dates = list(V.DAYS)
mb_legacy = _lb0
for _sid in sorted(os.listdir(SETS_DIR)) if os.path.isdir(SETS_DIR) else []:
    if not os.path.exists(os.path.join(SETS_DIR, _sid, 'plan.json')):
        continue
    _c = set_ctx(_sid)
    CTX.append(_c)
    built[_sid] = (build_forecast(_c),) + build_verification(_c)
use_legacy()

# ---------- 3) 지도 ----------
feat = []
def add(kind, key, name, lon, lat, **props):
    feat.append(dict(type='Feature', geometry=dict(type='Point', coordinates=[round(lon, 6), round(lat, 6)]),
                     properties=dict(kind=kind, key=key, name=name, **props)))
byname = {x['properties']['name']: x for x in pl}
for k, n in GATES:
    x = byname[n + '문']
    add('gate', k, n + '문', *x['geometry']['coordinates'], confidence=x['properties'].get('confidence'))
for k, short, full, _ in VENUES:
    x = byname[full]
    add('venue', k, short, *x['geometry']['coordinates'], full_name=full, confidence=x['properties'].get('confidence'))
for z in ('P1', 'P2', 'P4', 'P5', 'P6', 'P7'):
    x = byname[z]
    add('parking_zone', z, z, *x['geometry']['coordinates'], spaces=x['properties'].get('spaces'), confidence=x['properties'].get('confidence'))
x = byname['올림픽공원역 3번 출구(5·9호선)']
add('station_exit', 'olympic_park_exit3', '올림픽공원역 3번 출구', *x['geometry']['coordinates'], lines='5·9호선', confidence=x['properties'].get('confidence'))
s3 = lots['S3']['location']
add('other_lot', 'S3', '남3문 주차장', s3['lon'], s3['lat'], confidence='개략(OSM 주차장 면 중심)')
mapgj = dict(type='FeatureCollection', attribution='© OpenStreetMap contributors · 올림픽공원 안내도(위치 개략, 약 100m)', features=feat)

# ---------- 4) 다른 주차장 ----------
SUB = {'S3': '소마미술관 지하·지상', 'W2': '올림픽파크텔·올림픽회관'}
CAUTION = {'S4': '주말 낮에 가득 찬 날이 있었어요', 'W1': '주말 낮에 가득 찬 날이 있었어요', 'W2': '평일 낮에는 차가 많았어요'}
NAMES = {'S3': '남3문 주차장', 'S4': '남4문 주차장', 'W2': '서2문 주차장', 'W1': '서1문 주차장'}
ol = []
for k in ('S3', 'S4', 'W2', 'W1'):
    L = lots[k]
    ol.append(dict(id=k, name=NAMES[k], sub=SUB.get(k), featured=(k == 'S3'),
                   location=dict(lat=L['location']['lat'], lon=L['location']['lon']),
                   walk={vk: dict(label=L['walk_to'][vn]['walk_label'], minutes=L['walk_to'][vn]['walk_min'],
                                  straight_m=L['walk_to'][vn]['straight_m']) for vk, _s, _f, vn in VENUES},
                   show_median=L['event_days']['show']['median'], busy_day=L['record']['p95_daily_max'],
                   exit_out_median=L['event_days']['exit_out']['median'], caution=CAUTION.get(k)))
cm = flows['clear_min_median']
p90s = sorted(cm[g]['p90_wave1500+'] for g in cm)
other_lots = dict(
    generated_at=NOW, source='spatial/other_lots_2025.json (2025년 공연일 %d일 중앙값)' % lots_doc['event_days'],
    lots=ol,
    main=dict(walk_label='1~4분', exit_out_median=lots['main']['event_days']['exit_out']['median'], p90_clear_min=[p90s[0], p90s[-1]]),
    copy=dict(
        title='다른 주차장', chip='2025년 기록',
        transit='대형 공연 날에는 대중교통을 권해요(기관 안내) · 5·9호선 올림픽공원역',
        exit_label='작년 공연이 끝날 때 나간 차',
        show_line='공연 중에는 {show}대 안팎이었어요(붐비는 날 {busy}대)',
        walk_notice='밤에 15분쯤 걸어야 해요. 걷기 힘드시면 본 주차장이나 대중교통을 이용하세요.',
        more='다른 주차장 3곳 더 보기', less='다른 주차장 3곳 접기',
        main_compare='본 주차장은 공연장까지 1~4분이지만, 공연이 끝나면 90%가 빠지기까지 {p90_lo}~{p90_hi}분 걸렸어요.',
        caption=('작년(2025) 공연일 53일의 입출차 기록이에요. 이 주차장들은 실시간 값이 없어 지금 자리가 있는지는 알 수 없어요. '
                 '붐비는 날 대수는 면수가 아니에요. 걷는 시간은 직선 거리로 어림했어요. '
                 '요금은 본 주차장과 같아요(소형 10분당 600원, 하루 최대 20,000원).')))

# ---------- 5) 메타 ----------
# 화면의 /api/now는 기관 실시간 값을 그대로 받아요(계수기 변동을 되돌리지 않아요).
# 채점은 고정 규칙(verify.clean)으로 변동을 되돌린 값으로 보정값 A와 직선식 B를 내요(예: 12-01 11:20 -601대).
# 그래서 화면에 넘기는 직선식 B는 a를 그 전에 생긴 변동만큼 옮기고, 기관 숫자와의 차이 문구도 되돌리지 않은 값으로 적어요.
ANCHORS = {'평일': 167, '토': 145, '일·휴일': 125}
_RAW = V.load_realtime()
_STEPS = V.clean(_RAW, True)[2]                  # [(시각, 변동 대수)]
_NOW_KST = dt.datetime.utcnow() + dt.timedelta(hours=9)


def step_sum(before):
    """before(한국 시각) 전에 생긴 계수기 변동의 합. 그 뒤 실시간 값 = 변동을 되돌린 값 + 이 합"""
    return sum(d for t, d in _STEPS if t < before)


def screen_b(lb, before, label):
    """채점의 직선식 B(실시간 = a + b × 기록 기준)를 화면이 받는 실시간 값에 맞게 옮겨요. b는 그대로예요."""
    if not lb:
        return None
    s = step_sum(before)
    out = dict(a=round(lb['a'] + s, 1), b=lb['b'], formula='(실시간 값 − a) ÷ b',
               note='%s 채점의 직선식 B(실시간 = %s + %s × 기록 기준)예요.' % (label, lb['a'], lb['b']))
    if s:
        out.update(scoring_a=lb['a'], step_shift=s)
        out['note'] += ' 그 전에 생긴 계수기 변동(%+d대)만큼 a를 옮겨, 화면이 받는 실시간 값에 맞췄어요.' % s
    return out


def latest_gap():
    """가장 최근 새벽(03~05시 값 12개 이상) 실시간 중앙값 − 그날 새벽 기준값. 변동을 되돌리지 않은 값, 100대 단위"""
    by_day = {}
    for t, v in V.clean(_RAW, False)[0].items():
        if 3 <= t.hour < 5:
            by_day.setdefault(t.date(), []).append(v)
    for d in sorted(by_day, reverse=True):
        if len(by_day[d]) >= 12:
            kind = '토' if d.weekday() == 5 else ('일·휴일' if d.weekday() == 6 else '평일')
            return int(round((statistics.median(by_day[d]) - ANCHORS[kind]) / 100.0) * 100)
    return None


_offs = [c['offset_a'] for c in cal]
_GAP = latest_gap() or (int(round(sum(_offs) / len(_offs) / 100.0) * 100) if _offs else 900)   # 기관 숫자와 기록 기준의 차이
VFEAT = {'KSPO DOME(올림픽체조경기장)': 'kspo', '올림픽홀': 'olympic_hall',
         '티켓링크 라이브 아레나(핸드볼경기장)': 'handball', '우리금융아트홀(올림픽역도경기장)': 'woori'}
# 화면에 쓰는 이름과 구역 표시(featured 4곳). 다른 곳은 CSV 값을 그대로 씁니다
VDISPLAY = {'kspo': ('KSPO DOME', 'P5'), 'olympic_hall': ('올림픽홀', 'P2·올림픽홀 지하'),
            'woori': ('우리금융아트홀', 'P7'), 'handball': ('핸드볼경기장(티켓링크 라이브 아레나)', 'P6')}
def gate_short(s): return [g.strip()[:-1] if g.strip().endswith('문') else g.strip() for g in s.split('/') if g.strip()]
def venue_row(r):
    k = VFEAT.get(r['venue'])
    disp, zl = VDISPLAY.get(k, (r['venue'], r['nearest_zone']))
    assert zl.split('·')[0] == r['nearest_zone'].split(',')[0].strip(), (r['venue'], zl, r['nearest_zone'])
    return dict(key=k, venue=r['venue'], display_name=disp, nearest_zone=r['nearest_zone'], zone_label=zl, walk=r['walk'],
                spaces=int(r['zone_spaces']), gate_order=r['gate_order'], gate_order_label=gate_short(r['gate_order']),
                featured=r['venue'] in VFEAT)
# 모든 묶음(날짜순). status: 서비스 날짜(02:00 전은 전날) 기준 upcoming·live·ended
_svc = ((dt.datetime.utcnow() + dt.timedelta(hours=9)) - dt.timedelta(hours=2)).date().isoformat()
SETS_META = []
for _c in sorted(CTX, key=lambda c: c['fj']['summary'][0]['date']):
    _f, _v, _cal, _lb = built[_c['id']]
    _ds = [d['date'] for d in _f['days']]
    SETS_META.append(dict(
        id=_c['id'], label=_c['label'], dates=_ds, first_show=_c['first_show'], version=_c['version'], versions=_c['versions_all'],
        fixed_at=_c['fj']['created_at_kst'], short_hash=_c['short_hash'],
        forecast='forecast-%s.json' % _c['id'], verification='verification-%s.json' % _c['id'],
        actual=_c['actual'] if os.path.exists(os.path.join(OUT, _c['actual'])) else None,
        status='upcoming' if _svc < _ds[0] else ('live' if _svc <= _ds[-1] else 'ended'),
        graded_days=_v.get('graded_days') or [],
        conversion_b=screen_b(_lb, dt.datetime.fromisoformat(_ds[0]), _c['label'])))
_live = [x for x in SETS_META if x['status'] == 'live']
_next = [x for x in SETS_META if x['status'] == 'upcoming']
DEFAULT_SET = (_live or _next or SETS_META[-1:])[0]['id']
meta = dict(
    service='공연일 주차 예보', description='올림픽공원 공연 날, 주차장이 언제 차고 언제 빠지는지 알려 드려요', generated_at=NOW,
    forecasts=[dict(id=SET, dates=dates, forecast='forecast-%s.json' % SET, verification='verification-%s.json' % SET,
                    actual=ACTUAL if os.path.exists(os.path.join(OUT, ACTUAL)) else None)],
    sets=SETS_META, default_set=DEFAULT_SET,
    venues=[venue_row(r) for r in vcsv],
    realtime=dict(endpoint='/api/now', conversion='A(덧셈): 지금 실시간 값 − (그날 03~05시 실시간 중앙값 − 새벽 기준값)',
                  anchors=ANCHORS,
                  # 묶음에 직선식 B가 아직 없을 때 써요(지금 실시간 값에 맞게 옮긴 11/27~29 값)
                  conversion_b=screen_b(mb_legacy, _NOW_KST, '2026-11-27(금)~29(일)'),
                  explain=('기관 누리집의 실시간 주차대수와 입출차 기록은 세는 기준이 달라 약 {:,}대 차이가 나요. '
                           '그날 새벽(03~05시) 값으로 맞춰 예보와 같은 기준으로 바꿔 보여 드려요.').format(_GAP),
                  deviation=dict(
                      rule=('고른 날이 오늘이고 /api/now가 ok이며 공연 전·퇴장 중일 때만 봐요. 지금 시각을 10분 단위로 내린 칸의 '
                            '예보 80% 범위(lo~hi)와 비교해, 환산 A(value)와 환산 B(conversion_b로 raw를 바꾼 값)가 둘 다 범위 아래면 '
                            'below, 둘 다 위면 above예요. 하나만 벗어나면 안내하지 않아요. 예보는 바꾸지 않아요.'),
                      copy=dict(
                          below_pre='지금은 예보 범위보다 적어요. 붐비기 시작하는 시각이 예보보다 늦어질 수 있어요.',
                          above_pre='지금은 예보 범위보다 많아요. 예보보다 일찍 붐빌 수 있어요.',
                          above_exit='지금은 예보 범위보다 많아요. 예보보다 천천히 빠지고 있어요.',
                          below_exit='지금은 예보 범위보다 적어요. 예보보다 빨리 빠지고 있어요.',
                          detail='실제 {value}대 · 예보 범위 {lo}~{hi}대 ({time} 기준)',
                          fixed='예보는 공연 전에 고정해서 바꾸지 않아요.'))),
    notices=['예보는 2025년 입출차 기록으로 만든 추정이라 실제와 다를 수 있어요.',
             '공연 판매 수: 공연예술통합전산망(KOPIS). 연계기관 발권분 기준이라 실제 관객 수와 다를 수 있어요.',
             '지도: © OpenStreetMap contributors. 출입문과 주차 구역 위치는 개략(약 100m)이에요.',
             '문별 수치는 2025년 공연일 기록 기준이고, 이번 공연에서는 따로 검증하지 못해요.',
             '화면의 주차대수는 모두 입출차 기록 기준이에요. 기관 누리집의 실시간 주차대수와 기준이 달라요.'],
    entry_notice='한국체육산업개발(주) 공공데이터를 활용한 경진대회 출품작이며, 기관의 공식 서비스가 아니에요.',
    sources=['한국체육산업개발(주): 올림픽공원 주차장 입출차정보(전체구역), 차량·공연·날씨 연계 데이터, 실시간 주차현황, 주차장 예상 이용률 서비스, 안내도·주차 안내',
             '예술경영지원센터: 공연예술통합전산망(KOPIS) 공연시설별 통계·공연상세',
             '© OpenStreetMap contributors (ODbL)'],
    repo=REPO)

outs = {'meta.json': meta, 'map.geojson': mapgj, 'other-lots.json': other_lots}
for _sid, (_f, _v, _cal, _lb) in built.items():
    outs['forecast-%s.json' % _sid] = _f
    outs['verification-%s.json' % _sid] = _v
for name, obj in outs.items():
    with open(os.path.join(OUT, name), 'w', encoding='utf-8') as f:
        json.dump(obj, f, ensure_ascii=False, indent=1)
print('저장:', ', '.join(outs), '→', os.path.relpath(OUT, PROJ))
