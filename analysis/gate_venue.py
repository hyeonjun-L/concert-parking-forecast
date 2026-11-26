# KOPIS 일별 공연장 판매 수를 2025년 공연일 문별 흐름에 붙여 본다
# 실행: python3 analysis/gate_venue.py  (gateflow.py와 fetch-kopis.mjs 결과가 있어야 함)
# 결과: spatial/gate_venue_2025.json
import json, csv, collections, os, datetime as dt
import numpy as np
PROJ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
K = collections.defaultdict(dict)
for r in csv.DictReader(open(os.path.join(PROJ, 'kopis', 'olympicpark_daily.csv'), encoding='utf-8')):
    if int(r['prfdtcnt']) > 0:
        K[r['date']][r['hall'].split('(')[0].strip()] = (int(r['prfdtcnt']), int(r['totnmrs']))
G = json.load(open(os.path.join(PROJ, 'spatial', 'gate_flows_2025.json'), encoding='utf-8'))
H = {'KSPO DOME': 'KSPO DOME', '핸드볼경기장': '티켓링크 라이브 아레나', '올림픽홀': '올림픽홀', '아트홀·뮤즈라이브': ('우리금융아트홀', '뮤즈라이브')}
def tix(day, key):
    keys = key if isinstance(key, tuple) else (key,)
    return sum(v[1] for h, v in K.get(day, {}).items() if h.startswith(keys))
rows = []
for r in G['per_day']:
    t = {n: tix(r['date'], k) for n, k in H.items()}
    rows.append(dict(date=r['date'], dow=r['dow'], wave_cars=r['wave_cars'], exit_share=r['exit_share'], clear_min=r['clear_min'], tickets=t,
                     kspo_shows=K.get(r['date'], {}).get('KSPO DOME', (0, 0))[0], tickets_all=sum(v[1] for v in K.get(r['date'], {}).values())))
use = [x for x in rows if x['tickets_all'] > 0]
X = np.array([[1, x['wave_cars']/1000] + [x['tickets'][n]/10000 for n in H] for x in use]); Y = np.array([x['exit_share']['남2'] for x in use])
b = np.linalg.lstsq(X, Y, rcond=None)[0]; b0 = np.linalg.lstsq(X[:, :2], Y, rcond=None)[0]
similar = [x for x in rows if x['tickets']['KSPO DOME'] >= 8000 and x['tickets']['핸드볼경기장'] == 0]
single = [x for x in rows if x['kspo_shows'] == 1 and x['tickets_all'] > 0]
ratio = sorted([dict(date=x['date'], wave_cars=x['wave_cars'], tickets_all=x['tickets_all'], per100=round(100*x['wave_cars']/x['tickets_all'], 1),
                     events=[e[:30] for e in next(r for r in G['per_day'] if r['date'] == x['date'])['events'][:2]]) for x in single], key=lambda z: -z['per100'])
pr = np.array([z['per100'] for z in ratio])
doc = dict(title='문별 흐름과 KOPIS 공연장 판매 수, 2025년 공연일', created_at_kst=(dt.datetime.utcnow()+dt.timedelta(hours=9)).strftime('%Y-%m-%dT%H:%M:%S+09:00'),
           sources=['spatial/gate_flows_2025.json', 'kopis/olympicpark_daily.csv (KOPIS 공연 시설별 통계, 연계기관 발권분 기준이라 실제 관객 수와 다를 수 있음)'],
           coverage=dict(event_days=len(rows), with_kopis=len(use)),
           south2_share_model=dict(note='남2문 출구 비중 = 상수 + 물결(천 대) + 공연장별 판매(만 장)', coef=dict(zip(['상수', '물결'] + list(H), [round(float(v), 4) for v in b])),
                                   resid_sd=round(float((Y - X@b).std()), 4), resid_sd_wave_only=round(float((Y - X[:, :2]@b0).std()), 4)),
           similar_days=dict(rule='KSPO DOME 판매 8,000장 이상, 핸드볼경기장 공연 없음', days=similar),
           wave_per_100_tickets=dict(rule='KSPO DOME 공연이 1회인 날, 퇴장 물결 대수 ÷ 그날 올림픽공원 전체 판매 × 100 (물결에는 평소 나가는 차도 섞여 있음)',
                                     days=len(pr), median=round(float(np.median(pr)), 1), q25=round(float(np.quantile(pr, .25)), 1), q75=round(float(np.quantile(pr, .75)), 1), table=ratio))
json.dump(doc, open(os.path.join(PROJ, 'spatial', 'gate_venue_2025.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print('공연일', len(rows), '중 KOPIS', len(use), '| 남2 모형 잔차', doc['south2_share_model']['resid_sd'], '(물결만', doc['south2_share_model']['resid_sd_wave_only'], ')', doc['south2_share_model']['coef'])
print('닮은 날', len(similar), '| 100장당 물결 중앙값', doc['wave_per_100_tickets']['median'], doc['wave_per_100_tickets']['q25'], '~', doc['wave_per_100_tickets']['q75'])
