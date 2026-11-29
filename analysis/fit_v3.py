#!/usr/bin/env python3
# v3 고침의 근거: 11/27~29 예보 v2를 같은 계산(analysis/forecast_set.py build)으로 다시 만들고,
# 고침(도착 늦춤·퇴장 늦춤·공연 차량 배율·주말 바탕·범위 넓힘)을 넣었을 때 실측과 얼마나 맞는지 봐요.
#
# 실행 (저장소 맨 위에서, 2025년 입출차 중간 결과가 있는 폴더를 PF_WORK로)
#   PF_WORK=~/work python3 analysis/fit_v3.py
#
# - 정답지: web/public/data/actual-2026-11-27_29.json(환산 A, analysis/export_actual.py)과
#   meta.json의 직선식 B. 비교는 환산 A·B의 가운데 값, 범위 적중은 A·B 따로(채점과 같은 14~24시).
# - 지표는 analysis/verify.py 함수(fc_metrics)를 그대로 써요. 고정 파일은 읽기만 해요.
# - 같은 사흘로 맞춘 값이라(표본 안) 실제 성능은 이보다 낮을 수 있어요. 그래서 이틀로 맞추고 남은 하루로 확인도 해요.
import os, sys, json, csv, itertools
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import numpy as np
import forecast_set as FS
import verify as V
from core import TG, PROJ

DATES = ['2026-11-27', '2026-11-28', '2026-11-29']
SHOWS = [dict(name='조용필', start={'2026-11-27': '19:00', '2026-11-28': '18:00', '2026-11-29': '17:00'}, running_min=130,
              event_cars=dict(mid=1400, lo=1050, hi=1650)),
         dict(name='다이나믹 듀오', start={'2026-11-27': '20:00', '2026-11-28': '18:00', '2026-11-29': '17:00'}, running_min=150,
              event_cars=dict(mid=280, lo=150, hi=400))]
WEEKEND_BASE = lambda amt: [[660, 890, amt], [900, 1020, amt, 0]]   # 11:00~14:50 amt, 15:00~17:00 amt→0


def fixes(shift=0, xdelay=0, k=1.0, wbase=0, sig=0):
    sh = {s['name']: dict(arrival_shift_min=shift, exit_delay_min=xdelay, cars_scale=k) for s in SHOWS}
    ba = {'sat': WEEKEND_BASE(wbase), 'sun': WEEKEND_BASE(wbase)} if wbase else {}
    return dict(shows=sh, base_adjust=ba, sigma_add=sig)


def load_truth():
    P = lambda *a: os.path.join(PROJ, *a)
    act = json.load(open(P('web', 'public', 'data', 'actual-2026-11-27_29.json'), encoding='utf-8'))
    meta = json.load(open(P('web', 'public', 'data', 'meta.json'), encoding='utf-8'))
    cb = [s for s in meta['sets'] if s['id'] == '2026-11-27_29'][0]['conversion_b']
    ver = json.load(open(P('web', 'public', 'data', 'verification-2026-11-27_29.json'), encoding='utf-8'))
    A, B = {}, {}
    for d in act['days']:
        s = d['series']; h0, m0 = map(int, s['start'].split(':'))
        A[d['date']], B[d['date']] = {}, {}
        for j, v in enumerate(s['value']):
            if v is None:
                continue
            t = h0 * 60 + m0 + j * s['step_min']
            A[d['date']][t] = v
            B[d['date']][t] = (v + d['offset'] - cb['a']) / cb['b']
    return A, B, ver


AA, BB, VER = load_truth()
tmin = lambda s: int(s[:2]) * 60 + int(s[3:5]) if isinstance(s, str) else None


def curves(fx, ver='v3'):
    _, _, series, _, _, _ = FS.build(dict(dates=DATES, shows=SHOWS), ver, fx)
    out = {}
    for sr in series:
        D = sr['date']
        out[D] = {int(m): dict(mid=float(sr['mid'][i]), event=float(sr['event'][i]), base=float(sr['base'][i]),
                               lo80=float(sr['lo80'][i]), hi80=float(sr['hi80'][i])) for i, m in enumerate(TG)}
    return out


def evaluate(fx, days=DATES, ver='v3'):
    F = curves(fx, ver)
    sq, n_a, n_b, n, per = [], 0, 0, 0, {}
    for D in days:
        f, A, B = F[D], AA[D], BB[D]
        r = [f[m]['mid'] - (A[m] + B[m]) / 2 for m in range(720, 1441, 10) if m in A and m in f]
        sq += [x * x for x in r]
        for m in range(840, 1441, 10):
            if m in A and m in f:
                n += 1; n_a += f[m]['lo80'] <= A[m] <= f[m]['hi80']; n_b += f[m]['lo80'] <= B[m] <= f[m]['hi80']
        M = V.fc_metrics(f, V.DAYS[D])
        a = lambda key: VER['actual'][key].get(D)
        b = lambda key: VER['actual_b'][key].get(D)
        hf = a('half'); hf = int(hf.replace('분', '')) if isinstance(hf, str) else hf
        one = dict(rmse=round(float(np.sqrt(np.mean([x * x for x in r])))), exit=M['exit'] - tmin(a('exit_start')),
                   half=None if M['half'] is None else M['half'] - hf, rise=None if M['rise'] is None else M['rise'] - tmin(a('rise')),
                   show_in=(M['show_lo'] <= a('show_avg') <= M['show_hi'], M['show_lo'] <= b('show_avg') <= M['show_hi']))
        if D != '2026-11-27':
            fv = M['ev_drop']
            one['event_in'] = (abs(a('event_level') - fv) <= V.TOL_EVENT * fv, abs(b('event_level') - fv) <= V.TOL_EVENT * fv, round(fv))
        per[D] = one
    return dict(rmse=float(np.sqrt(np.mean(sq))), cov_a=n_a / n, cov_b=n_b / n, n=n, per=per)


def main():
    # 1) v2 재현: 고정한 CSV와 한 칸도 다르지 않아야 해요
    _, _, _, _, rows, _ = FS.build(dict(dates=DATES, shows=SHOWS), 'v2')
    ref = list(csv.DictReader(open(os.path.join(PROJ, 'forecast', 'forecast_2026-11-27_29_v2.csv'), encoding='utf-8')))
    bad = sum(1 for r, q in zip(rows, ref) if [r[2], r[3], r[4], r[5], r[6]] != [int(q[k]) for k in ('base', 'event', 'mid', 'lo80', 'hi80')])
    print('v2 재현: 고정 CSV와 다른 줄 %d / %d' % (bad, len(ref)))
    if bad:
        sys.exit('v2를 똑같이 만들지 못해 멈춰요.')
    show = lambda lab, r: print('%-34s RMSE %4.0f대 | 범위 적중 A %3.0f%% B %3.0f%% (%d개) | %s' % (
        lab, r['rmse'], 100 * r['cov_a'], 100 * r['cov_b'], r['n'], json.dumps(r['per'], ensure_ascii=False)))
    show('v2', evaluate({}, ver='v2'))
    show('v3(도착 +50, 퇴장 +10, ×0.9, 주말 −100)', evaluate(fixes(50, 10, 0.9, -100, 0)))
    show('v3 + 범위 넓힘 60대', evaluate(fixes(50, 10, 0.9, -100, 60)))
    # 2) 이틀로 맞추고 남은 하루로 확인(범위 넓힘 없이, RMSE 기준)
    grid = list(itertools.product([20, 30, 40, 50, 60, 70], [0, 10, 20], [0.8, 0.85, 0.9, 0.95, 1.0], [0, -50, -100, -150, -200]))
    for hold in DATES:
        train = [d for d in DATES if d != hold]
        best = min(grid, key=lambda p: evaluate(fixes(*p), train)['rmse'])
        r, r2 = evaluate(fixes(*best), [hold]), evaluate({}, [hold], 'v2')
        print('남긴 날 %s: 나머지 이틀로 고른 값 도착 +%d, 퇴장 +%d, ×%.2f, 주말 %d → 그날 RMSE %.0f대(v2 %.0f대), 적중 A %.0f%% B %.0f%% (v2 A %.0f%% B %.0f%%)'
              % (hold, best[0], best[1], best[2], best[3], r['rmse'], r2['rmse'], 100 * r['cov_a'], 100 * r['cov_b'], 100 * r2['cov_a'], 100 * r2['cov_b']))


if __name__ == '__main__':
    main()
