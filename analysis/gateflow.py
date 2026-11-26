# 문별 흐름: 2025년 공연일 퇴장 물결의 입구·출구 문, 문별 빠지는 속도, 평소와 비교, 이번 주말 문별 퇴장 예보
# 실행: python3 analysis/gateflow.py   (run_all.sh로 중간 결과를 만든 뒤)
# 결과: spatial/gate_flows_2025.json, spatial/gate_forecast_2026-11-27_29.json(이미 있으면 덮어쓰지 않음)
import sys, os, json, csv, datetime as dt
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from core import *
gout = D_['gout']; GN = ['동2', '남2', '북2']
OUT = os.path.join(PROJ, 'spatial'); os.makedirs(OUT, exist_ok=True)
now = (dt.datetime.utcnow() + dt.timedelta(hours=9)).strftime('%Y-%m-%dT%H:%M:%S+09:00')
ev_all = events()
cand = []
for s in sorted(ev_all):
    if not s.startswith('2025-'): continue
    d = doy(s)
    if d < 0 or d >= 365 or not okday(d): continue
    if max(ev_all[s]) < 19: continue                    # 저녁까지 이어지는 공연만
    P_, X = findX(d)
    k = main & (tout >= d*1440+X-10) & (tout < d*1440+X+120) & (dwell >= 30) & (tin >= d*1440+360)
    w = 1/f[int(s[5:7])]
    if k.sum()*w < 300: continue                        # 퇴장 물결(환산) 300대 미만은 제외
    cand.append((s, d, X, k, w))
rows = []; WAVE = np.zeros(3); ENT = np.zeros(3); OD = np.zeros((3, 3)); clear = {g: [] for g in range(3)}
for s, d, X, k, w in cand:
    ex = np.bincount(gout[k], minlength=8)[:3].astype(float); en = np.bincount(gin[k], minlength=8)[:3].astype(float)
    WAVE += ex/ex.sum(); ENT += en/en.sum()
    od = np.array([[((gin[k] == a) & (gout[k] == b)).sum() for b in range(3)] for a in range(3)], float); OD += od/od.sum()
    ct = {}
    for g in range(3):
        t = np.sort(tout[k & (gout == g)]-(d*1440+X))
        if len(t)*w >= 80:
            ct[g] = (float(np.quantile(t, .5)), float(np.quantile(t, .9))); clear[g].append((ct[g], k.sum()*w))
    peak = {g: float((np.bincount((tout[k & (gout == g)]-(d*1440+X-10))//10, minlength=13)*w).max()) for g in range(3)}
    au = feat(d)
    rows.append(dict(date=s, dow=WD[wd(s)], exit_start=tt(X), wave_cars=round(float(k.sum()*w)), sample=int(k.sum()), complete_day=int(s[5:7]) >= 10,
                     exit_share={GN[g]: round(float(ex[g]/ex.sum()), 3) for g in range(3)}, entry_share={GN[g]: round(float(en[g]/en.sum()), 3) for g in range(3)},
                     clear_min={GN[g]: [round(v) for v in ct[g]] for g in ct}, peak10={GN[g]: round(peak[g]) for g in range(3)},
                     events=[n[:40] for n in (au['names'] if au else [])]))
n = len(cand); WAVE /= n; ENT /= n; OD /= n
nb = [d for d in range(365) if okday(d) and dstr(d) not in ev_all]
kn = main & np.isin(day, nb) & ((tout % 1440) >= 1080) & ((tout % 1440) < 1380) & (dwell >= 30)
NX = np.bincount(gout[kn], minlength=8)[:3].astype(float); NX /= NX.sum()
ke = main & np.isin(day, nb) & (dwell >= 30); NE = np.bincount(gin[ke], minlength=8)[:3].astype(float); NE /= NE.sum()
odn = np.array([[((gin[kn] == a) & (gout[kn] == b)).sum() for b in range(3)] for a in range(3)], float); odn /= odn.sum()
wv = np.array([r['wave_cars'] for r in rows], float)
coef = {g: np.polyfit(wv, np.array([r['exit_share'][g] for r in rows]), 1) for g in GN}
big = [c for g in range(3) for c in clear[g]]
def med(g, i, minwave=0): return round(float(np.median([c[0][i] for c in clear[g] if c[1] >= minwave])))
doc = dict(
    title='올림픽공원 본 주차장(동2·남2·북2문) 문별 흐름, 2025년 입출차 기록', created_at_kst=now,
    method=['공연일: 연계 데이터에 19시 이후까지 공연이 있고 퇴장 물결(환산) 300대 이상인 2025년 날',
            '퇴장 물결: 퇴장이 가장 가파른 60분의 시작(퇴장 시작) 10분 전부터 120분 뒤까지 나간 본 주차장 차 중 30분 이상 머문 차',
            '비중은 날마다 구한 뒤 평균(월별 표본 비율과 무관). 대수는 받은 비율로 환산',
            '평소: 공연이 없는 날 18~23시에 나간 차(출구), 하루 동안 들어온 차(입구)',
            '입출차 자료 135/242쪽 기준(예보 v1·v2와 같은 자료)'],
    days=n,
    exit_share_event={GN[g]: round(float(WAVE[g]), 3) for g in range(3)}, exit_share_normal_evening={GN[g]: round(float(NX[g]), 3) for g in range(3)},
    entry_share_event={GN[g]: round(float(ENT[g]), 3) for g in range(3)}, entry_share_normal={GN[g]: round(float(NE[g]), 3) for g in range(3)},
    same_gate_share={'event': round(float(np.trace(OD)), 3), 'normal_evening': round(float(np.trace(odn)), 3)},
    od_event={'rows': '입구', 'cols': '출구', 'gates': GN, 'matrix': [[round(float(x), 3) for x in r] for r in OD]},
    od_normal_evening={'rows': '입구', 'cols': '출구', 'gates': GN, 'matrix': [[round(float(x), 3) for x in r] for r in odn]},
    exit_share_vs_wave={'note': '출구 비중 = a + b × 퇴장 물결 대수(공연일 직선 맞춤)', **{g: {'a': round(float(coef[g][1]), 4), 'b_per_1000': round(float(coef[g][0]*1000), 4),
                        'corr': round(float(np.corrcoef(wv, [r['exit_share'][g] for r in rows])[0, 1]), 2)} for g in GN}},
    clear_min_median={GN[g]: {'half': med(g, 0), 'p90': med(g, 1), 'half_wave1500+': med(g, 0, 1500), 'p90_wave1500+': med(g, 1, 1500)} for g in range(3)},
    peak10_complete_days={GN[g]: {r['date']: r['peak10'][GN[g]] for r in rows if r['complete_day']} for g in range(3)},
    per_day=rows)
json.dump(doc, open(os.path.join(OUT, 'gate_flows_2025.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
# 이번 주말 문별 퇴장 예보: 예보 v2의 퇴장 물결 크기에 맞춘 출구 비중
fp = os.path.join(OUT, 'gate_forecast_2026-11-27_29.json')
if os.path.exists(fp):
    print('이미 있는 문별 예보는 덮어쓰지 않습니다:', fp)
else:
    fc = {}
    for r in csv.DictReader(open(os.path.join(PROJ, 'forecast', 'forecast_2026-11-27_29_v2.csv'), encoding='utf-8')):
        m = int((dt.datetime.fromisoformat(r['target_kst'][:19])-dt.datetime.fromisoformat(r['date'])).total_seconds()//60)
        fc.setdefault(r['date'], {})[m] = (float(r['mid']), float(r['lo80']), float(r['hi80']))
    XS = {'2026-11-27': 21*60+20, '2026-11-28': 20*60+20, '2026-11-29': 19*60+20}
    days_out = []
    for D, x in XS.items():
        f_ = fc[D]; wave = f_[x-10][0]-f_[x+120][0]
        sh = {g: float(np.polyval(coef[g], wave)) for g in GN}; s_ = sum(sh.values()); sh = {g: v/s_ for g, v in sh.items()}
        days_out.append(dict(date=D, exit_start='%02d:%02d' % (x//60, x % 60), wave_cars=round(wave),
                             gates={g: dict(share=round(sh[g], 3), cars=round(sh[g]*wave), half_min=doc['clear_min_median'][g]['half_wave1500+'],
                                            p90_min=doc['clear_min_median'][g]['p90_wave1500+']) for g in GN}))
    json.dump(dict(title='문별 퇴장 예보 2026-11-27~29 (예보 v2 기반)', created_at_kst=now,
                   method=['퇴장 물결 크기 = 예보 v2 가운데 값의 (가정한 퇴장 시작 10분 전 − 120분 뒤)',
                           '출구 비중 = gate_flows_2025.json의 물결 크기별 직선 맞춤, 세 문 합이 1이 되게 조정',
                           '빠지는 시간 = 2025년 물결 1,500대 이상 공연일의 문별 중앙값(퇴장 시작 기준)',
                           '실시간 값은 세 문 합계만 있어 이번 주말에 문별로는 검증할 수 없음'],
                   days=days_out), open(fp, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print('공연일', n, '일 | 출구 비중(공연):', doc['exit_share_event'], '| 평소 저녁:', doc['exit_share_normal_evening'])
print('빠지는 시간:', doc['clear_min_median'])
print(open(fp, encoding='utf-8').read()[:1500])
