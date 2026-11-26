#!/usr/bin/env python3
"""공연일 주차 예보 검증 (2026-11-27~29)

기준 문서: forecast/verification_plan.md (첫 공연 전에 고정)
입력: forecast/forecast_2026-11-27_29_v2.csv, forecast/forecast_2026-11-27_29_v1.csv,
      realtime/parking.csv, realtime/kspo_forecast.csv
실행(프로젝트 폴더에서):
  python3 analysis/verify.py                    지금까지 모인 자료로 결과를 화면에 출력
  python3 analysis/verify.py --save 경로.md      같은 내용을 파일로도 저장(같은 이름이 있으면 저장하지 않음)
  python3 analysis/verify.py --forecast-table   예보 쪽 지표 값만 출력
  python3 analysis/verify.py --void-timing 2026-11-28
                                                공식 시작 시각이 바뀐 날의 시각 지표를 무효로 처리
표준 라이브러리만 씁니다(numpy 불필요). 서비스키를 쓰지 않습니다.
"""
import argparse
import csv
import datetime as dt
import hashlib
import os
import sys
from statistics import median

HERE = os.path.dirname(os.path.abspath(__file__))
PROJ = os.environ.get('PF_PROJ') or os.path.dirname(HERE)
FCDIR = os.path.join(PROJ, 'forecast')
RTDIR = os.path.join(PROJ, 'realtime')

# ---------------- 공연 전에 고정한 값 (verification_plan.md와 같음) ----------------
VERSIONS = ('v2', 'v1')                       # v2 주 예보, v1 참고
THU = '2026-11-26'                            # 금요일 대조군: 공연 없는 목요일
FRI = '2026-11-27'
# S: 조용필 공연 시작, X: 가정한 퇴장 시작, END: 퇴장 창 끝. 그날 0시부터의 분(1440 이상은 다음 날)
DAYS = {
    '2026-11-27': dict(name='11/27(금)', S=19 * 60, X=21 * 60 + 20, END=25 * 60, inst=None),
    '2026-11-28': dict(name='11/28(토)', S=18 * 60, X=20 * 60 + 20, END=23 * 60 + 30, inst=(17 * 60, 21 * 60)),
    '2026-11-29': dict(name='11/29(일)', S=17 * 60, X=19 * 60 + 20, END=22 * 60 + 30, inst=(16 * 60, 20 * 60)),
}
CHAIN = ('2026-11-26', '2026-11-27', '2026-11-28', '2026-11-29', '2026-11-30')
# 새벽(03~05시) 기준값, 기록 기준 대수. 평일: 2025년 10~12월 공연 없는 평일 기준선의 평균.
# 토·일: 예보 바탕에 쓴 2025년 토요일 9일, 일요일 7일 값의 중앙값.
ANCHOR = {'2026-11-26': 167, '2026-11-27': 167, '2026-11-28': 145, '2026-11-29': 125, '2026-11-30': 167}
FIT_FROM = dt.datetime(2026, 11, 25, 20, 20)  # 직선식 B를 맞추는 기간(공연 없음). 끝 시각은 포함하지 않음
FIT_TO = dt.datetime(2026, 11, 27, 5, 0)
TOL_EXIT, TOL_HALF, TOL_RISE, TOL_EVENT = 20, 15, 40, 0.25
CAPACITY = 2200
GRID = range(360, 1561, 10)                   # 06:00 ~ 다음 날 02:00, 10분 간격
SCORE = (840, 1440)                           # 14:00 ~ 24:00
FIVE = dt.timedelta(minutes=5)
# 2025년 10~12월 공연 없는 평일 10일의 10분 단위 중앙값(기록 기준 주차대수, 00:00~23:50).
# analysis/model1.py가 만든 기준선을 반올림한 값. 예보 CSV의 금요일 base 열과 같습니다(실행할 때 확인).
BASE_WD = [178, 178, 179, 178, 174, 176, 176, 177, 175, 175, 173, 173, 172, 170, 169, 170, 170, 168, 168, 169, 167, 167, 167, 167,
           167, 164, 166, 167, 165, 168, 173, 179, 200, 242, 313, 409, 482, 529, 561, 599, 672, 738, 779, 751, 719, 723, 739, 762,
           793, 794, 810, 850, 960, 1116, 1240, 1303, 1354, 1415, 1475, 1542, 1570, 1574, 1589, 1572, 1604, 1624, 1624, 1592, 1559, 1515, 1452, 1421,
           1406, 1382, 1362, 1335, 1335, 1316, 1315, 1321, 1331, 1362, 1374, 1388, 1394, 1381, 1382, 1410, 1411, 1423, 1422, 1402, 1374, 1368, 1354, 1358,
           1352, 1313, 1261, 1225, 1225, 1225, 1221, 1176, 1142, 1121, 1119, 1113, 1100, 1024, 951, 914, 908, 897, 886, 861, 837, 831, 838, 848,
           840, 813, 777, 769, 783, 788, 777, 716, 637, 582, 541, 492, 443, 372, 291, 229, 207, 195, 188, 182, 178, 177, 180, 183]


# ---------------- 작은 도구 ----------------
def d0(day):
    return dt.datetime.fromisoformat(day)


def at(day, m):
    return d0(day) + dt.timedelta(minutes=m)


def kst(s):
    return dt.datetime.fromisoformat(s.strip()[:19])


def hm(m):
    if m is None:
        return '—'
    m = int(round(m))
    s = '%02d:%02d' % ((m // 60) % 24, m % 60)
    return '다음 날 ' + s if m >= 1440 else s


def mins(v):
    return '—' if v is None else '%d분' % v


def num(v):
    return '—' if v is None else '{:,.0f}'.format(v)


def avg(v):
    return sum(v) / len(v) if v else None


def sha256(p):
    with open(p, 'rb') as f:
        return hashlib.sha256(f.read()).hexdigest()


# ---------------- 자료 읽기 ----------------
def load_forecast(ver):
    p = os.path.join(FCDIR, 'forecast_2026-11-27_29_%s.csv' % ver)
    out = {}
    with open(p, encoding='utf-8') as f:
        for r in csv.DictReader(f):
            m = int((kst(r['target_kst']) - d0(r['date'])).total_seconds() // 60)
            out.setdefault(r['date'], {})[m] = {k: float(r[k]) for k in ('base', 'event', 'mid', 'lo80', 'hi80')}
    return out, p


def check_base(fcs):
    for v, fc in fcs.items():
        for m, x in fc[FRI].items():
            if int(x['base']) != BASE_WD[(m // 10) % 144]:
                sys.exit('예보 %s의 금요일 바탕 곡선(%s)이 BASE_WD와 다릅니다. 예보 파일이 바뀌었는지 확인하세요.' % (v, hm(m)))


def load_realtime():
    p = os.path.join(RTDIR, 'parking.csv')
    last = {}
    with open(p, encoding='utf-8') as f:
        for r in csv.DictReader(f):
            if r.get('ok') == '1' and (r.get('parking_sum') or '').strip():
                last[kst(r['slot_kst'])] = int(float(r['parking_sum']))  # 같은 시각이 여러 번이면 마지막 성공 값
    return sorted(last.items())


def load_inst():
    p = os.path.join(RTDIR, 'kspo_forecast.csv')
    rows = []
    if os.path.exists(p):
        with open(p, encoding='utf-8') as f:
            for r in csv.DictReader(f):
                try:
                    rows.append(dict(cap=kst(r['captured_at_kst']), day=r['requested_date'].strip(), t=kst(r['target_kst']),
                                     pct=float(r['percent']), capacity=float(r.get('capacity_shown') or CAPACITY)))
                except (KeyError, ValueError):
                    pass
    return rows


# ---------------- 실시간 값 정리와 환산 ----------------
def clean(raw, fix_steps=True):
    """한 점만 튀는 값은 버리고, 계수기가 한 번에 크게 바뀐 뒤 돌아오지 않으면 그 변동분을 뒤 값에서 뺀다."""
    notes = []
    ts = [t for t, _ in raw]
    vs = [v for _, v in raw]
    keep = [True] * len(vs)
    for i in range(1, len(vs) - 1):
        if ts[i] - ts[i - 1] == FIVE and ts[i + 1] - ts[i] == FIVE:
            mid = (vs[i - 1] + vs[i + 1]) / 2
            if abs(vs[i] - mid) > 300 and abs(vs[i - 1] - vs[i + 1]) < 150:
                keep[i] = False
                notes.append('이상값 제외: %s %d대' % (ts[i].strftime('%m-%d %H:%M'), vs[i]))
    ts = [t for t, k in zip(ts, keep) if k]
    vs = [v for v, k in zip(vs, keep) if k]
    out, shift, steps = {}, 0, []
    for i, (t, v) in enumerate(zip(ts, vs)):
        if i > 0 and t - ts[i - 1] == FIVE and abs(v - vs[i - 1]) > 400:
            after = []
            for j in range(i + 1, len(vs)):
                if ts[j] - t > dt.timedelta(minutes=30):
                    break
                after.append(vs[j])
            if after and abs(median(after) - vs[i - 1]) > 300:
                d = v - vs[i - 1]
                steps.append((t, d))
                notes.append('계수기 변동 의심: %s %+d대%s' % (t.strftime('%m-%d %H:%M'), d, ', 이후 값에서 뺌' if fix_steps else ''))
                if fix_steps:
                    shift += d
        out[t] = v - shift
    return out, notes, steps


def gval(rt, t):
    """10분 격자 값: 그 시각 값, 없으면 앞뒤 5분 값의 평균, 하나만 있으면 그 값."""
    v = rt.get(t)
    if v is not None:
        return float(v)
    a, b = rt.get(t - FIVE), rt.get(t + FIVE)
    if a is not None and b is not None:
        return (a + b) / 2
    if a is not None:
        return float(a)
    return None if b is None else float(b)


def series(rt, day):
    return {m: gval(rt, at(day, m)) for m in GRID}


def floor_of(rt, day):
    t0, t1 = at(day, 180), at(day, 300)
    v = [x for t, x in rt.items() if t0 <= t < t1]
    return (median(v) if len(v) >= 12 else None), len(v)


def fit_linear(rt):
    xs, ys = [], []
    t = FIT_FROM
    while t < FIT_TO:
        v = gval(rt, t)
        if v is not None:
            xs.append(BASE_WD[(t.hour * 60 + t.minute) // 10])
            ys.append(v)
        t += dt.timedelta(minutes=10)
    n = len(xs)
    if n < 60:
        return None
    mx, my = sum(xs) / n, sum(ys) / n
    b = sum((x - mx) * (y - my) for x, y in zip(xs, ys)) / sum((x - mx) ** 2 for x in xs)
    if b <= 0:
        return None
    a = my - b * mx
    sd = (sum((y - a - b * x) ** 2 for x, y in zip(xs, ys)) / n) ** 0.5
    return dict(a=a, b=b, sd=sd, n=n, complete=max(rt) >= FIT_TO - FIVE)


def calibrate(rt):
    cal = dict(floor={}, n={}, off={}, off_next={}, notes=[])
    for day in CHAIN:
        cal['floor'][day], cal['n'][day] = floor_of(rt, day)
    prev = None
    for day in CHAIN[:-1]:
        fl = cal['floor'][day]
        if fl is not None:
            cal['off'][day] = fl - ANCHOR[day]
        elif prev is not None and cal['off'].get(prev) is not None and rt and max(rt) >= at(day, 300):
            cal['off'][day] = cal['off'][prev]
            cal['notes'].append('%s 새벽 값이 12개보다 적어 전날 보정값을 씀' % day)
        else:
            cal['off'][day] = None
        prev = day
    for i, day in enumerate(CHAIN[:-1]):
        nx = CHAIN[i + 1]
        fl = cal['floor'][nx]
        cal['off_next'][day] = fl - ANCHOR[nx] if fl is not None else None
    cal['lin'] = fit_linear(rt)
    return cal


# ---------------- 지표 (예보 곡선과 실제 곡선에 같은 함수를 씀) ----------------
def mean_over(y, m0, m1):
    return avg([y[m] for m in range(m0, m1 + 1, 10) if y.get(m) is not None])


def max_gap(y, m0, m1):
    run = best = 0
    for m in range(m0, m1 + 1, 10):
        if y.get(m) is None:
            run += 10
            best = max(best, run)
        else:
            run = 0
    return best


def exit_start(y, S):
    """공연 시작 60분 뒤~290분 뒤 시각 가운데, 그 시각 값과 60분 뒤 값의 차이가 가장 큰 시각."""
    best = None
    for m in range(S + 60, S + 300, 10):
        a, b = y.get(m), y.get(m + 60)
        if a is None or b is None:
            continue
        if best is None or a - b > best[0]:
            best = (a - b, m)
    return None if best is None else best[1]


def half_time(y, X):
    """퇴장 시작 10분 전 값과 70분 뒤 값의 중간 아래로 처음 내려간 시각까지 걸린 분."""
    if X is None:
        return None
    a, b = y.get(X - 10), y.get(X + 70)
    if a is None or b is None:
        return None
    h = (a + b) / 2
    for k in range(0, 120, 10):
        v = y.get(X + k)
        if v is not None and v <= h:
            return k
    return None


def rise_time(y, S, Xa):
    """12:00~13:00 평균과 공연 시간창 평균의 중간을 13:00 뒤 처음 넘는 시각."""
    noon, plat = mean_over(y, 720, 780), mean_over(y, S, Xa - 10)
    if noon is None or plat is None:
        return None
    h = (noon + plat) / 2
    for m in range(780, Xa, 10):
        v = y.get(m)
        if v is not None and v >= h:
            return m
    return None


def drop(y, Xa, END):
    """퇴장 직전 30분(가정한 퇴장 시작 30분 전~10분 전) 평균 − 퇴장 창 끝 20분 평균."""
    a, b = mean_over(y, Xa - 30, Xa - 10), mean_over(y, END - 20, END)
    return None if a is None or b is None else a - b


def fc_metrics(f, cfg):
    S, Xa, END = cfg['S'], cfg['X'], cfg['END']
    col = lambda k: {m: f[m][k] for m in f}
    mid, ev, base, lo, hi = col('mid'), col('event'), col('base'), col('lo80'), col('hi80')
    X = exit_start(mid, S)
    return dict(exit=X, half=half_time(mid, X), rise=rise_time(mid, S, Xa),
                show=mean_over(mid, S, Xa - 10), show_lo=mean_over(lo, S, Xa - 10), show_hi=mean_over(hi, S, Xa - 10),
                ev_show=mean_over(ev, S, Xa - 10), ev_drop=drop(ev, Xa, END), base_drop=drop(base, Xa, END))


def inst_points(rows, day, cfg):
    """그날 12시 전 마지막으로 저장한 기관 예상 이용률(없으면 공연 시작 전 마지막)."""
    cand = []
    for cut in (at(day, 720), at(day, cfg['S'])):
        cand = [r for r in rows if r['day'] == day and r['cap'] < cut]
        if cand:
            break
    if not cand:
        return None, []
    last = max(r['cap'] for r in cand)
    pts = {}
    for r in cand:
        if r['cap'] == last:
            m = int((r['t'] - d0(day)).total_seconds() // 60)
            if cfg['inst'][0] <= m <= cfg['inst'][1]:
                pts[m] = (r['pct'] / 100 * r['capacity'], r['pct'])
    return last, sorted(pts.items())


def evaluate(fc, rt, cal, inst, void):
    out = {}
    lin = cal['lin']
    thu = series(rt, THU)
    off_t = cal['off'].get(THU)
    cover = {'A': [0, 0], 'B': [0, 0]}
    nwin = len(range(SCORE[0], SCORE[1] + 1, 10))
    for D, cfg in DAYS.items():
        S, Xa, END = cfg['S'], cfg['X'], cfg['END']
        f = fc[D]
        F = fc_metrics(f, cfg)
        act = series(rt, D)
        r = dict(fc=F, notes=[])
        have = sum(1 for m in range(SCORE[0], SCORE[1] + 1, 10) if act.get(m) is not None)
        r['have'] = (have, nwin)
        if have == 0:
            r['status'] = '아직 자료 없음'
            out[D] = r
            continue
        off = cal['off'].get(D)
        r['off'] = off
        conv = {}
        if off is not None:
            conv['A'] = {m: (None if v is None else v - off) for m, v in act.items()}
        if lin:
            conv['B'] = {m: (None if v is None else (v - lin['a']) / lin['b']) for m, v in act.items()}
        level_ok = (nwin - have) <= 0.2 * nwin
        if not level_ok:
            r['notes'].append('14~24시 10분 값 %d개 중 %d개만 있어 수준 지표(②·③·공연 중 평균·적중률) 무효' % (nwin, have))
        # ① 시각 지표: 환산과 무관하므로 실시간 값에 바로 계산
        if D in void:
            r['notes'].append('공식 시작 시각이 바뀌어 시각 지표(①, 차는 시각) 무효')
        else:
            if max_gap(act, S + 60, S + 350) > 30:
                r['notes'].append('퇴장 구간에 30분 넘는 빈 구간이 있어 ① 무효')
            else:
                r['exit'] = exit_start(act, S)
                r['half'] = half_time(act, r['exit'])
            if max_gap(act, 720, Xa - 10) <= 30:
                r['rise'] = rise_time(act, S, Xa)
            else:
                r['notes'].append('12시~퇴장 전 구간에 30분 넘는 빈 구간이 있어 차는 시각 무효')
        if level_ok:
            if max_gap(act, S, Xa - 10) <= 30:
                r['show'] = {k: mean_over(y, S, Xa - 10) for k, y in conv.items()}
            d_act = drop(act, Xa, END)
            if D == FRI:
                va, vb = [], []
                for m in range(S, Xa - 9, 10):
                    fv, tv = act.get(m), thu.get(m)
                    if fv is None or tv is None:
                        continue
                    if off is not None and off_t is not None:
                        va.append((fv - off) - (tv - off_t))
                    if lin:
                        vb.append((fv - tv) / lin['b'])
                need = 0.8 * len(range(S, Xa - 9, 10))
                r['fmt'] = {'A': avg(va) if len(va) >= need else None, 'B': avg(vb) if len(vb) >= need else None}
                d_thu = drop(thu, Xa, END)
                if d_act is not None and d_thu is not None:
                    r['cars'] = {'A': d_act - d_thu, 'B': (d_act - d_thu) / lin['b'] if lin else None}
            else:
                if d_act is not None:
                    r['cars'] = {'A': d_act - F['base_drop'], 'B': (d_act / lin['b'] - F['base_drop']) if lin else None}
                cap, pts = inst_points(inst, D, cfg)
                if pts:
                    e_i, e_a, e_b, pcts = [], [], [], set()
                    for m, (pred, pct) in pts:
                        v = act.get(m)
                        if v is None:
                            continue
                        e_i.append(abs(pred - v))
                        pcts.add(pct)
                        if off is not None:
                            e_a.append(abs(f[m]['mid'] + off - v))
                        if lin:
                            e_b.append(abs(lin['a'] + lin['b'] * f[m]['mid'] - v))
                    if len(e_i) >= 0.8 * len(pts):
                        r['inst'] = dict(cap=cap, n=len(e_i), inst=avg(e_i), A=avg(e_a), B=avg(e_b), pcts=sorted(pcts))
                    else:
                        r['notes'].append('기관 예보 시각의 실제 값이 20% 넘게 비어 ③ 무효')
            for k, y in conv.items():
                for m in range(SCORE[0], SCORE[1] + 1, 10):
                    v = y.get(m)
                    if v is None:
                        continue
                    cover[k][1] += 1
                    cover[k][0] += f[m]['lo80'] <= v <= f[m]['hi80']
            on = cal['off_next'].get(D)
            if off is not None and on is not None and abs(on - off) > 100:
                yn = {m: (None if v is None else v - on) for m, v in act.items()}
                r['notes'].append('그날 새벽 보정값과 다음 날 새벽 보정값이 %+.0f대 달라 계수기 흐름 의심. 다음 날 새벽 기준 공연 중 평균(A): %s대'
                                  % (on - off, num(mean_over(yn, S, Xa - 10))))
        # 포화 의심(해석용, 판정은 바꾸지 않음)
        vals = [act[m] for m in range(720, S + 1, 10) if act.get(m) is not None]
        if vals:
            M = max(vals)
            runs, cur = [], []
            for m in range(720, S + 1, 10):
                v = act.get(m)
                if v is not None and v >= M - 50:
                    cur.append(m)
                elif cur:
                    runs.append(cur)
                    cur = []
            if cur:
                runs.append(cur)
            for run in runs:
                a0, a1 = run[0], run[-1]
                if a1 - a0 >= 60 and a0 <= S - 60:
                    rise = max(f[m]['mid'] for m in range(a0, a1 + 1, 10)) - f[a0]['mid']
                    if rise >= 150:
                        r['notes'].append('포화 의심: %s~%s 실시간 값이 최고치 %s대에서 50대 안에 머묾(같은 시간 예보는 %s대 오름). '
                                          '만차 수준 첫 실측값: 실시간 %s대, A %s대, B %s대'
                                          % (hm(a0), hm(a1), num(M), num(rise), num(M), num(M - off) if off is not None else '—',
                                             num((M - lin['a']) / lin['b']) if lin else '—'))
        out[D] = r
    out['_cover'] = cover
    return out


def check0(rt, cal):
    thu = series(rt, THU)
    off_t, lin = cal['off'].get(THU), cal['lin']
    rows = []
    for lab, (m0, m1) in (('09~14시', (540, 830)), ('14~18시', (840, 1070)), ('18~24시', (1080, 1430))):
        da, db = [], []
        for m in range(m0, m1 + 1, 10):
            v = thu.get(m)
            if v is None:
                continue
            b = BASE_WD[(m // 10) % 144]
            if off_t is not None:
                da.append(v - off_t - b)
            if lin:
                db.append((v - lin['a']) / lin['b'] - b)
        rows.append((lab, avg(da), avg(db), max(len(da), len(db)), len(range(m0, m1 + 1, 10))))
    return rows


# ---------------- 보고서 ----------------
def judge_level(ok_a, ok_b):
    if ok_a is None and ok_b is None:
        return '자료 없음'
    if ok_a is None or ok_b is None:
        k = ok_b if ok_a is None else ok_a
        return ('맞음' if k else '틀림') + ('(B만)' if ok_a is None else '(A만)')
    if ok_a and ok_b:
        return '맞음'
    if not ok_a and not ok_b:
        return '틀림'
    return '환산에 따라 다름'


def judge_time(f, a, tol):
    if f is None or a is None:
        return '자료 없음'
    return '맞음' if abs(a - f) <= tol else '틀림'


def judge_inst(ins):
    if not ins:
        return '자료 없음'
    a = None if ins['A'] is None else ins['A'] < ins['inst']
    b = None if ins['B'] is None else ins['B'] < ins['inst']
    if a is None and b is None:
        return '자료 없음'
    if a is None or b is None:
        k = b if a is None else a
        return ('우리가 나음' if k else '기관이 나음') + ('(B만)' if a is None else '(A만)')
    if a and b:
        return '우리가 나음'
    if not a and not b:
        return '기관이 나음'
    return '환산에 따라 다름'


def within(v, lo, hi):
    return None if v is None else lo <= v <= hi


def near(v, f):
    return None if v is None or f is None else abs(v - f) <= TOL_EVENT * f


def table_day(D, cfg, r):
    F = r['fc']
    L = ['### ' + cfg['name'], '']
    if r.get('status'):
        return L + [r['status'], '']
    L += ['| 구분 | 지표 | 예보 | 실제 A | 실제 B | 기준 | 판정 |', '|---|---|---|---|---|---|---|']
    ex, hf, ri = r.get('exit'), r.get('half'), r.get('rise')
    L.append('| ① | 퇴장 시작 시각 | %s | %s | A와 같음 | ±%d분 | %s |' % (hm(F['exit']), hm(ex), TOL_EXIT, judge_time(F['exit'], ex, TOL_EXIT)))
    L.append('| ① | 절반 빠지는 시간 | %s | %s | A와 같음 | ±%d분 | %s |' % (mins(F['half']), mins(hf), TOL_HALF, judge_time(F['half'], hf, TOL_HALF)))
    if D == FRI:
        lab, fv, x = '금−목 공연분(공연 중 평균)', F['ev_show'], r.get('fmt') or {}
    else:
        lab, fv, x = '공연 차량 수', F['ev_drop'], r.get('cars') or {}
    L.append('| ② | %s | %s | %s | %s | ±25%% (%s~%s) | %s |' % (lab, num(fv), num(x.get('A')), num(x.get('B')), num(fv * 0.75), num(fv * 1.25),
                                                            judge_level(near(x.get('A'), fv), near(x.get('B'), fv))))
    sh = r.get('show') or {}
    L.append('| 참고 | 공연 중 평균 | %s | %s | %s | 80%% 범위 %s~%s | %s |' % (num(F['show']), num(sh.get('A')), num(sh.get('B')), num(F['show_lo']), num(F['show_hi']),
                                                                   judge_level(within(sh.get('A'), F['show_lo'], F['show_hi']),
                                                                               within(sh.get('B'), F['show_lo'], F['show_hi']))))
    L.append('| 참고 | 차는 시각 | %s | %s | A와 같음 | ±%d분 | %s |' % (hm(F['rise']), hm(ri), TOL_RISE, judge_time(F['rise'], ri, TOL_RISE)))
    if D == FRI:
        c = r.get('cars') or {}
        L.append('| 참고 | 공연 차량 수(금 감소분 − 목 감소분) | %s | %s | %s | ±25%% | %s |'
                 % (num(F['ev_drop']), num(c.get('A')), num(c.get('B')), judge_level(near(c.get('A'), F['ev_drop']), near(c.get('B'), F['ev_drop']))))
    L.append('')
    if cfg['inst']:
        ins = r.get('inst')
        if ins:
            L.append('- ③ 기관 예보 대비(실시간 단위 평균 절대 오차, 30분 간격 %d개 시각): 기관 %s대(예상 이용률 %s, %s 저장) / 우리 A %s대 / 우리 B %s대 → %s'
                     % (ins['n'], num(ins['inst']), ', '.join('%g%%' % p for p in ins['pcts']), ins['cap'].strftime('%m-%d %H:%M'),
                        num(ins['A']), num(ins['B']), judge_inst(ins)))
        else:
            L.append('- ③ 기관 예보 대비: 자료 없음')
    L.append('- 14~24시 10분 값 %d/%d개, 그날 보정값 A %s대' % (r['have'][0], r['have'][1], num(r.get('off'))))
    for n in r['notes']:
        L.append('- ' + n)
    L.append('')
    return L


def render_version(R, title):
    L = ['## ' + title, '']
    for D, cfg in DAYS.items():
        L += table_day(D, cfg, R[D])
    for k in ('A', 'B'):
        c = R['_cover'][k]
        if c[1]:
            L.append('- 범위 적중률(14~24시, 사흘 합산) %s: %d/%d (%.0f%%)' % (k, c[0], c[1], 100 * c[0] / c[1]))
    L.append('')
    return L


def forecast_table(fcs):
    L = []
    for v in VERSIONS:
        F = {D: fc_metrics(fcs[v][D], cfg) for D, cfg in DAYS.items()}
        L += ['#### ' + v, '', '| 지표 | 11/27(금) | 11/28(토) | 11/29(일) |', '|---|---|---|---|']
        rows = [('① 퇴장 시작 시각', lambda x, D: hm(x['exit'])),
                ('① 절반 빠지는 시간', lambda x, D: mins(x['half'])),
                ('② 금: 금−목 공연분 / 토·일: 공연 차량 수', lambda x, D: num(x['ev_show'] if D == FRI else x['ev_drop'])),
                ('참고: 공연 중 평균 (80% 범위)', lambda x, D: '%s (%s~%s)' % (num(x['show']), num(x['show_lo']), num(x['show_hi']))),
                ('참고: 차는 시각', lambda x, D: hm(x['rise'])),
                ('참고: 금요일 공연 차량 수', lambda x, D: num(x['ev_drop']) if D == FRI else '—'),
                ('(계산용) 바탕 곡선 감소분', lambda x, D: num(x['base_drop']))]
        for lab, fn in rows:
            L.append('| %s | %s |' % (lab, ' | '.join(fn(F[D], D) for D in DAYS)))
        L.append('')
    return '\n'.join(L)


def render(paths, raw, rt, notes, cal, res, alt):
    now = dt.datetime.now(dt.timezone(dt.timedelta(hours=9))).strftime('%Y-%m-%d %H:%M')
    L = ['# 공연일 주차 예보 검증 결과 (2026-11-27~29)', '', '- 실행 시각: %s KST' % now]
    if raw:
        L.append('- 실시간 자료: %s ~ %s, %d건' % (raw[0][0].strftime('%m-%d %H:%M'), raw[-1][0].strftime('%m-%d %H:%M'), len(raw)))
    else:
        L.append('- 실시간 자료: 없음')
    L += ['- 기준 문서: forecast/verification_plan.md', '- 채점 스크립트 sha256: ' + sha256(os.path.abspath(__file__))]
    L += ['- 예보 %s CSV sha256: %s' % (v, sha256(paths[v])) for v in VERSIONS]
    L += ['- 실제 A는 덧셈 환산(주 기준), 실제 B는 직선 환산(비교용). 둘 다 기준 안이면 맞음, 하나만이면 환산에 따라 다름, 둘 다 밖이면 틀림.',
          '- ①과 차는 시각은 환산과 무관해 실시간 값에 바로 계산함.', '',
          '## 보정값과 환산식', '',
          '| 날짜 | 새벽 바닥(03~05시 중앙값) | 값 수 | 기준값 | 보정값 A |', '|---|---|---|---|---|']
    for day in CHAIN:
        L.append('| %s | %s | %d | %d | %s |' % (day, num(cal['floor'][day]), cal['n'][day], ANCHOR[day],
                                                num(cal['off'].get(day)) if day in cal['off'] else '(다음 날 새벽 비교용)'))
    lin = cal['lin']
    L.append('')
    if lin:
        L.append('- 직선식 B: 실시간 = %.1f + %.4f × 기록 기준 (10분 값 %d개, 잔차 표준편차 %.0f대%s)'
                 % (lin['a'], lin['b'], lin['n'], lin['sd'], '' if lin['complete'] else ', 맞추는 기간이 아직 끝나지 않아 지금까지 자료로 계산'))
    else:
        L.append('- 직선식 B: 자료가 부족해 아직 계산하지 못함')
    for n in cal['notes'] + notes:
        L.append('- ' + n)
    L += ['', '## 0번 점검: 공연 없는 목요일(11/26) − 2025년 평일 기준', '', '| 시간대 | 덧셈 A | 직선 B | 값 수 |', '|---|---|---|---|']
    for lab, a, b, n, k in check0(rt, cal):
        L.append('| %s | %s | %s | %d/%d |' % (lab, '—' if a is None else '{:+,.0f}'.format(a), '—' if b is None else '{:+,.0f}'.format(b), n, k))
    L.append('')
    L += render_version(res['v2'], 'v2 (주 예보)')
    L += render_version(res['v1'], 'v1 (참고)')
    if alt:
        L += ['## 계수기 변동을 보정하지 않은 결과 (v2, 참고)', '']
        for D, cfg in DAYS.items():
            L += table_day(D, cfg, alt['v2'][D])
    return '\n'.join(L)


def main():
    ap = argparse.ArgumentParser(description='공연일 주차 예보 검증 (2026-11-27~29)')
    ap.add_argument('--save', help='결과를 저장할 파일 경로(.md). 같은 이름이 있으면 저장하지 않음')
    ap.add_argument('--forecast-table', action='store_true', help='예보 쪽 지표 값만 출력')
    ap.add_argument('--void-timing', nargs='*', default=[], help='공식 시작 시각이 바뀐 날(예: 2026-11-28)')
    args = ap.parse_args()
    fcs, paths = {}, {}
    for v in VERSIONS:
        fcs[v], paths[v] = load_forecast(v)
    check_base(fcs)
    if args.forecast_table:
        print(forecast_table(fcs))
        return
    if args.save and os.path.exists(args.save):
        sys.exit('같은 이름의 파일이 있어 저장하지 않았습니다: ' + args.save)
    raw = load_realtime()
    rt, notes, steps = clean(raw, True)
    cal = calibrate(rt)
    inst = load_inst()
    void = set(args.void_timing)
    res = {v: evaluate(fcs[v], rt, cal, inst, void) for v in VERSIONS}
    alt = None
    if steps:
        rt0 = clean(raw, False)[0]
        cal0 = calibrate(rt0)
        alt = {v: evaluate(fcs[v], rt0, cal0, inst, void) for v in VERSIONS}
    text = render(paths, raw, rt, notes, cal, res, alt)
    print(text)
    if args.save:
        with open(args.save, 'w', encoding='utf-8') as f:
            f.write(text + '\n')
        print('\n저장: ' + args.save)


if __name__ == '__main__':
    main()
