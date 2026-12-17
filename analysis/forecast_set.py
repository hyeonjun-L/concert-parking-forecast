#!/usr/bin/env python3
# 공연 묶음 예보 만들기: forecast/sets/<묶음>/schedule.json → 같은 폴더의 forecast_<판>.csv·json, gates_<판>.json
#
# 실행 (저장소 맨 위에서, 2025년 입출차 중간 결과가 있는 폴더를 PF_WORK로)
#   PF_WORK=~/work python3 analysis/forecast_set.py forecast/sets/2026-12-04_06              v2 방법(기본)
#   PF_WORK=~/work python3 analysis/forecast_set.py forecast/sets/2026-12-04_06 --version v3 v3(같은 폴더 fixes_v3.json의 고침을 더함)
#
# - v2 방법은 11/27~29 예보 v2(analysis/forecast.py → write_fc.py)와 같은 계산이에요:
#   요일별 바탕 곡선 + 공연마다 (공연 차량 × 표준 도착·퇴장 곡선), 80% 범위 = 닮은 날 재현 오차 + 공연 차량 불확실성.
#   같은 입력이면 11/27~29 v2 CSV의 base·event·mid·lo80·hi80 열과 똑같이 나와요(고정 전에 확인).
# - v3는 같은 폴더의 fixes_v3.json(없으면 schedule.json의 "v3" 항목)에 적은 고침을 더해요. 둘 다 없으면 만들지 않아요.
#   고침: 공연별 도착 늦춤(arrival_shift_min)·퇴장 늦춤(exit_delay_min)·공연 차량 배율(cars_scale),
#   요일형별 바탕 곡선 구간 조정(base_adjust: [시작분, 끝분, 대수] 또는 [시작분, 끝분, 시작 대수, 끝 대수] 직선),
#   범위에 더할 오차(sigma_add, 대). 고정한 schedule.json은 고치지 않아요.
# - v4부터도 같아요(fixes_v4.json …). 고침 파일에 add_shows가 있으면 예보를 고정한 뒤 일정표에서 확인한 공연을
#   그 판에만 더해요(schedule.json은 그대로, 더한 공연은 events에 added_in으로 표시).
#   add_shows 항목에 replaces(공연 이름)가 있으면 schedule.json의 그 '따로 안 더함' 항목을 그 판 공연 목록에서 빼요(연말 묶음 우리금융아트홀).
# - 이미 있는 예보 파일은 덮어쓰지 않아요. 고정한 뒤에는 바꾸지 않기 위해서예요.
# - forecast/의 기존 파일, analysis/verify.py, realtime/, raw/는 읽기만 해요. 서비스키를 쓰지 않아요.
import os, re, sys, json, csv, hashlib, argparse, pickle, datetime as dt

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from core import *   # noqa: E402,F401,F403  (np, W, PROJ, BASE_, TG, T0, g, hm, tt)

HOLIDAYS = {'2026-12-25', '2027-01-01'}
WDK = '월화수목금토일'
UNIT = ('기록 기준 주차대수 = 입출차 기록으로 복원한, 그 시각에 본 주차장(동2·남2·북2문) 안에 있는 차 수. '
        '실시간 값과는 채점 기준의 환산 A·B로 비교해요.')
RANGE_NOTE = ('범위는 약 80% 구간: 닮은 날 재현 오차(시각별 RMSE)와 공연 차량 수의 불확실성을 합친 값. '
              '공연 종료 시각이 달라질 가능성은 넣지 않음')


def kst_now():
    return (dt.datetime.utcnow() + dt.timedelta(hours=9)).strftime('%Y-%m-%dT%H:%M:%S+09:00')


def sha(p):
    return hashlib.sha256(open(p, 'rb').read()).hexdigest()


def day_type(D):
    w = dt.date.fromisoformat(D).weekday()
    if D in HOLIDAYS or w == 6:
        return 'sun'
    return 'sat' if w == 5 else 'wd'


def smooth(v, k=5):
    return np.convolve(np.pad(v, (k // 2, k // 2), mode='edge'), np.ones(k) / k, mode='valid')


# ---- 바탕 곡선과 재현 오차: analysis/forecast.py와 같은 계산 ----
WE = np.load(W + '/we.npz'); BT = np.load(W + '/bt.npz'); R2 = pickle.load(open(W + '/ref2.pkl', 'rb'))
_keep = lambda L: [i for i, x in enumerate(L) if not x['s'].startswith('01-')]   # 1월은 수준이 낮아 바탕에서 뺌
kS, kU = _keep(R2['sat']), _keep(R2['sun'])
BASE = {'wd': BASE_['Bwd_late'][(TG // 10) % 144], 'sat': np.mean(WE['B0S'][kS], axis=0), 'sun': np.mean(WE['B0U'][kU], axis=0)}
SIG = {'wd': smooth(np.sqrt(np.mean(BT['EW'] ** 2, axis=0))), 'sat': smooth(np.sqrt(np.mean(WE['ES'] ** 2, axis=0))),
       'sun': smooth(np.sqrt(np.mean(WE['EU'] ** 2, axis=0)))}
BASE_DAYS = {'wd': '2025년 10~12월 행사 없는 평일 중앙값(11/27~29 v2의 금요일 바탕과 같음)',
             'sat': '1월을 뺀 2025년 토요일 공연일에서 공연 차량을 떼어 낸 나머지의 평균: ' + ', '.join('2025-' + R2['sat'][i]['s'] for i in kS),
             'sun': '같은 방식, 일요일: ' + ', '.join('2025-' + R2['sun'][i]['s'] for i in kU)}


def event_cars(show):
    if show.get('event_cars'):
        return show['event_cars']
    a, r = show['audience_assumed'], show['cars_per_100']
    rnd10 = lambda v: int(round(v / 10.0)) * 10
    return dict(mid=rnd10(a * r['mid'] / 100), lo=rnd10(a * r['lo'] / 100), hi=rnd10(a * r['hi'] / 100))


def load_fixes(sdir, sched, ver):
    """새 판의 고침: 묶음 폴더의 fixes_<판>.json이 있으면 그것, 없으면 schedule.json의 같은 이름 항목. (고침, 파일 경로)"""
    p = os.path.join(sdir, 'fixes_%s.json' % ver)
    if os.path.exists(p):
        return json.load(open(p, encoding='utf-8')), p
    return sched.get(ver), None


def scaled_cars(N, k):
    """공연 차량 배율(10대 단위로 반올림, event_cars와 같은 반올림)"""
    if k == 1.0:
        return N
    rnd10 = lambda v: int(round(v / 10.0)) * 10
    return dict(mid=rnd10(N['mid'] * k), lo=rnd10(N['lo'] * k), hi=rnd10(N['hi'] * k))


def show_fix(fix, name):
    """공연 하나의 고침: (도착 늦춤 분, 퇴장 늦춤 분, 공연 차량 배율). 공연별 값이 없으면 판 전체 값"""
    one = (fix.get('shows') or {}).get(name, {})
    return (int(one.get('arrival_shift_min', fix.get('arrival_shift_min', 0))), int(one.get('exit_delay_min', 0)),
            float(one.get('cars_scale', 1.0)))


def build(sched, ver, fix=None):
    if ver == 'v2':
        fix = {}
    elif fix is None:
        fix = sched.get(ver, {})
    shift = int(fix.get('arrival_shift_min', 0))     # 도착 곡선만 늦춤(분). 퇴장 곡선은 그대로
    base_adj = fix.get('base_adjust', {})            # {요일형: [[from분, to분, 대수], ...]} 바탕 곡선 구간 조정
    sig_add = float(fix.get('sigma_add', 0))         # 범위에 더할 오차(대, 제곱해 더함)
    ix = lambda m: min((m - T0) // 10, len(TG) - 1)   # 다음 날 02:00(격자 끝)을 넘는 시각은 끝 값으로(12/31 자정 넘어 퇴장)
    r0 = lambda v: int(round(float(v)))
    GF = json.load(open(os.path.join(PROJ, 'spatial', 'gate_flows_2025.json'), encoding='utf-8'))
    co, cm = GF['exit_share_vs_wave'], GF['clear_min_median']
    days, summary, series, gates_out, rows = [], [], [], [], []
    for D in sched['dates']:
        key = day_type(D)
        evs = []
        for s in sched['shows']:
            st = s['start'].get(D)
            if not st or not s.get('in_forecast', True):
                continue
            sh, xd, ks = show_fix(fix, s['name'])
            S = hm(st); X = S + s['running_min'] + 10 + xd
            evs.append((s['name'], S, X, scaled_cars(event_cars(s), ks), sh))
        if not evs:
            sys.exit('%s에 예보에 넣을 공연이 없어요' % D)
        evs.sort(key=lambda e: -e[3]['mid'])          # 공연 차량이 가장 많은 공연이 주 공연(퇴장 시작·채점 기준)
        B = BASE[key].astype(float).copy()
        for seg in base_adj.get(key, []):
            a, b = seg[0], seg[1]
            m = (TG >= a) & (TG <= b)
            if len(seg) == 3:
                B[m] += seg[2]
            else:                                     # [시작분, 끝분, 시작 대수, 끝 대수]: 사이를 직선으로
                B[m] += seg[2] + (seg[3] - seg[2]) * (TG[m] - a) / float(b - a)
        E = np.zeros_like(B); var = SIG[key] ** 2
        if sig_add:
            var = var + sig_add ** 2
        for nm, S, X, N, sh in evs:
            gg = g(S + sh, X) if sh else g(S, X)
            E = E + N['mid'] * gg
            var = var + ((N['hi'] - N['lo']) / 2 / 1.2816 * gg) ** 2
        C = B + E; sd = np.sqrt(var); lo = C - 1.2816 * sd; hi = C + 1.2816 * sd
        a, b = ix(12 * 60), ix(23 * 60 + 50) + 1
        p = a + int(np.argmax(C[a:b]))
        above = [tt(TG[i]) for i in range(a, b) if C[i] >= 2000]
        Xm = evs[0][2]; kx = ix(Xm)
        summary.append(dict(date=D, peak_time=tt(TG[p]), peak_mid=r0(C[p]), peak_lo80=r0(lo[p]), peak_hi80=r0(hi[p]),
                            above_2000=[above[0], above[-1]] if above else None, exit_start=tt(Xm),
                            at_exit_start=r0(C[kx]), after_30min=r0(C[min(kx + 3, len(C) - 1)]), after_60min=r0(C[min(kx + 6, len(C) - 1)]),
                            after_90min=r0(C[min(kx + 9, len(C) - 1)]),
                            main_show=evs[0][0], other_exits=[dict(show=e[0], exit_start=tt(e[2])) for e in evs[1:]]))
        iso = lambda m: '%sT%s:00+09:00' % ((dt.date.fromisoformat(D) + dt.timedelta(days=int(m) // 1440)).isoformat(), tt(m)[:5])
        series.append(dict(date=D, target_kst=[iso(m) for m in TG], base=[r0(v) for v in B], event=[r0(v) for v in E],
                           mid=[r0(v) for v in C], lo80=[r0(max(v, 0)) for v in lo], hi80=[r0(v) for v in hi]))
        for i in range(len(TG)):
            rows.append([D, iso(TG[i]), r0(B[i]), r0(E[i]), r0(C[i]), r0(max(lo[i], 0)), r0(hi[i])])
        # 문별 퇴장: spatial/gate_flows_2025.json의 물결 크기별 비중(analysis/gateflow.py와 같은 방법)
        wave = float(C[ix(Xm - 10)] - C[ix(Xm + 120)])
        sh = {gn: co[gn]['a'] + co[gn]['b_per_1000'] * wave / 1000 for gn in ('동2', '남2', '북2')}
        tot = sum(sh.values()); sh = {k2: v / tot for k2, v in sh.items()}
        big = wave >= 1500
        gates_out.append(dict(date=D, exit_start=tt(Xm), wave_cars=r0(wave),
                              clear_basis='2025년 물결 1,500대 이상 공연일의 문별 중앙값' if big else '2025년 공연일 전체의 문별 중앙값',
                              gates={gn: dict(share=round(sh[gn], 3), cars=r0(sh[gn] * wave),
                                              half_min=cm[gn]['half_wave1500+' if big else 'half'],
                                              p90_min=cm[gn]['p90_wave1500+' if big else 'p90']) for gn in ('동2', '남2', '북2')}))
        days.append(dict(date=D, day_type=key, events=[dict(name=e[0], start=tt(e[1]), exit_start=tt(e[2]), event_cars=e[3]) for e in evs]))
    info = dict(arrival_shift_min=shift, base_adjust=base_adj, note=fix.get('note'))
    if fix.get('add_shows'):
        info['add_shows'] = [s['name'] for s in fix['add_shows']]
    if sig_add or fix.get('shows'):
        info.update(sigma_add=sig_add, shows=fix.get('shows') or {})
    return days, summary, series, gates_out, rows, info


def main():
    ap = argparse.ArgumentParser(description='공연 묶음 예보 만들기(v2와 같은 계산, v3부터는 fixes_<판>.json의 고침을 더함)')
    ap.add_argument('set_dir', help='예: forecast/sets/2026-12-04_06')
    ap.add_argument('--version', default='v2', help='v2(기본), v3, v4 …')
    a = ap.parse_args()
    sdir = a.set_dir if os.path.isabs(a.set_dir) else os.path.join(PROJ, a.set_dir)
    ps = os.path.join(sdir, 'schedule.json')
    sched = json.load(open(ps, encoding='utf-8'))
    sid, ver = sched['set_id'], a.version
    if not re.fullmatch(r'v([2-9]|[1-9][0-9]+)', ver):
        sys.exit('판 이름은 v2, v3, v4 …처럼 써요: ' + ver)
    fix, fix_path = (None, None) if ver == 'v2' else load_fixes(sdir, sched, ver)
    if ver != 'v2' and not fix:
        sys.exit('fixes_%s.json(또는 schedule.json의 "%s")에 고침이 없어 %s를 만들지 않았어요.' % (ver, ver, ver))
    added = (fix or {}).get('add_shows') or []
    if added:   # 고정 뒤 일정표에서 확인한 공연, 또는 따로 더하지 않던 공연을 이 판에서 더함: schedule.json은 그대로 두고 이 판에만 더함
        gone = {x['replaces'] for x in added if x.get('replaces')}   # 더한 공연이 대신하는 schedule.json의 '따로 안 더함' 항목은 이 판 공연 목록에서 뺌
        sched = dict(sched, shows=[s for s in sched['shows'] if s['name'] not in gone] + [dict(x, added_in=ver) for x in added])
    pc, pj, pg = (os.path.join(sdir, 'forecast_%s.csv' % ver), os.path.join(sdir, 'forecast_%s.json' % ver),
                  os.path.join(sdir, 'gates_%s.json' % ver))
    for p in (pc, pj, pg):
        if os.path.exists(p):
            sys.exit('이미 있는 예보 파일은 덮어쓰지 않아요: ' + p)
    days, summary, series, gates_out, rows, fixinfo = build(sched, ver, fix)
    stamp = kst_now()
    shows = []
    for s in sched['shows']:
        x = dict(s)
        if s.get('in_forecast', True):
            _, xd, ks = show_fix(fix or {}, s['name'])
            x['event_cars'] = scaled_cars(event_cars(s), ks)
            x['exit_start'] = {D: tt(hm(t) + s['running_min'] + 10 + xd) for D, t in s['start'].items() if D in sched['dates']}
        shows.append(x)
    doc = dict(
        title='올림픽공원 본 주차장(동2·남2·북2문) 공연일 주차 예보: %s' % sched['label'], set_id=sid, version=ver, created_at_kst=stamp,
        same_method_as='forecast/forecast_2026-11-27_29_v2.json (analysis/forecast.py → write_fc.py와 같은 계산)',
        fixes=fixinfo if ver != 'v2' else None,
        unit=UNIT,
        inputs=dict(schedule=sched['schedule_source'], schedule_file='schedule.json', schedule_sha256=sha(ps),
                    **(dict(fixes_file=os.path.basename(fix_path), fixes_sha256=sha(fix_path)) if fix_path else {}),
                    inout='한국체육산업개발 올림픽공원 주차장 입출차정보(전체구역) 2025년(11/27~29 v2와 같은 자료)',
                    evidence=sched.get('evidence', []), script='analysis/forecast_set.py'),
        events=shows,
        assumptions=dict(exit_start=sched['rules']['exit_start'], event_cars=sched['rules']['event_cars'],
                         baseline={k: BASE_DAYS[k] for k in sorted({d['day_type'] for d in days})},
                         shape='공연이 끝난 뒤 두 시간 안에 나간 차의 입차·출차 시각(2025-01-10·11·12 나훈아, 03-07 태연, 12-05 god)으로 만든 표준 곡선. v2와 같음',
                         range=RANGE_NOTE),
        days=days, summary=summary, series=series)
    with open(pj, 'w', encoding='utf-8') as f:
        json.dump(doc, f, ensure_ascii=False, indent=1)
    with open(pc, 'w', encoding='utf-8', newline='') as f:
        w = csv.writer(f); w.writerow(['date', 'target_kst', 'base', 'event', 'mid', 'lo80', 'hi80']); w.writerows(rows)
    with open(pg, 'w', encoding='utf-8') as f:
        json.dump(dict(title='문별 퇴장 예보 %s (예보 %s 기반)' % (sched['label'], ver), set_id=sid, version=ver, created_at_kst=stamp,
                       method=['퇴장 물결 크기 = 예보 가운데 값의 (주 공연 퇴장 시작 10분 전 − 120분 뒤)',
                               '출구 비중 = spatial/gate_flows_2025.json의 물결 크기별 직선 맞춤, 세 문 합이 1이 되게 조정',
                               '빠지는 시간 = 물결이 1,500대 이상이면 그런 2025년 공연일의 문별 중앙값, 아니면 2025년 공연일 전체 중앙값',
                               '실시간 값은 세 문 합계만 있어 문별로는 검증할 수 없음'],
                       days=gates_out), f, ensure_ascii=False, indent=1)
    for p in (pc, pj, pg):
        print('%s %d bytes sha256 %s' % (os.path.basename(p), os.path.getsize(p), sha(p)))
    print('만든 시각', stamp)
    for s, d in zip(summary, days):
        ev = ', '.join('%s %s→%s %d대(%d~%d)' % (e['name'][:12], e['start'], e['exit_start'], e['event_cars']['mid'], e['event_cars']['lo'],
                                                e['event_cars']['hi']) for e in d['events'])
        print('%s(%s) 최대 %s대@%s [%s~%s] 2,000대 이상 %s | 퇴장 %s: %s→30분 %s→60분 %s→90분 %s | %s' % (
            s['date'], WDK[dt.date.fromisoformat(s['date']).weekday()], format(s['peak_mid'], ','), s['peak_time'], s['peak_lo80'], s['peak_hi80'],
            '~'.join(s['above_2000']) if s['above_2000'] else '없음', s['exit_start'], s['at_exit_start'], s['after_30min'],
            s['after_60min'], s['after_90min'], ev))


if __name__ == '__main__':
    main()
