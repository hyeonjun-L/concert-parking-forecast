#!/usr/bin/env python3
"""공연 묶음별 채점: forecast/sets/<묶음>/plan.json의 고정 값으로 analysis/verify.py의 함수를 그대로 써서 채점해요.

verify.py는 고치지 않고 불러 쓰기만 해요. 지표 정의, 판정 기준, 자료 처리 규칙(이상값·계수기 변동·빈 구간·포화 의심)은
11/27~29 채점과 같고, 바꾸는 것은 날짜와 시각 값(DAYS, THU, FRI, CHAIN, ANCHOR, FIT_FROM, FIT_TO, VERSIONS)과
예보 파일 경로뿐이에요.

실행(저장소 맨 위에서):
  python3 analysis/verify_set.py forecast/sets/2026-12-04_06                    지금까지 모인 자료로 결과 출력
  python3 analysis/verify_set.py forecast/sets/2026-12-04_06 --save 경로.md      같은 내용을 파일로도 저장(같은 이름이 있으면 저장하지 않음)
  python3 analysis/verify_set.py forecast/sets/2026-12-04_06 --forecast-table   예보 쪽 지표 값만 출력
  python3 analysis/verify_set.py forecast/sets/2026-12-04_06 --void-timing 2026-12-05
                                                                                  공식 시작 시각이 바뀐 날의 시각 지표를 무효로 처리
채점할 판: 묶음 폴더의 forecast_v*.csv 가운데, 같은 이름 JSON의 created_at_kst가 묶음 첫 공연 시작 전인 판.
가장 높은 판이 주 예보, 나머지는 참고예요. 표준 라이브러리만 씁니다. 서비스키를 쓰지 않습니다.
"""
import argparse
import csv
import datetime as dt
import json
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import verify as V  # noqa: E402  (불러오기만 함)

PROJ = V.PROJ


def rel(p):
    return os.path.relpath(p, PROJ)


def load_plan(sdir):
    p = os.path.join(sdir, 'plan.json')
    with open(p, encoding='utf-8') as f:
        return json.load(f), p


def find_versions(sdir, plan):
    """[(판, 만든 시각, 첫 공연 전인가)] 판 번호 순"""
    out = []
    for fn in os.listdir(sdir):
        m = re.fullmatch(r'forecast_(v\d+)\.csv', fn)
        if not m:
            continue
        v = m.group(1)
        with open(os.path.join(sdir, 'forecast_%s.json' % v), encoding='utf-8') as f:
            made = json.load(f)['created_at_kst']
        out.append((v, made, made[:19] < plan['first_show_kst'][:19]))
    return sorted(out, key=lambda x: int(x[0][1:]))


def setup(plan, sdir, versions):
    """verify.py의 고정 값을 이 묶음 값으로 바꿔요. versions: 주 예보가 맨 앞."""
    V.DAYS = {D: dict(name=c['name'], S=c['S'], X=c['X'], END=c['END'], inst=tuple(c['inst']) if c['inst'] else None)
              for D, c in plan['days'].items()}
    V.THU = plan['thu']
    V.FRI = plan.get('fri')
    V.CHAIN = tuple(plan['chain'])
    V.ANCHOR = dict(plan['anchor'])
    V.FIT_FROM = dt.datetime.fromisoformat(plan['fit_from'])
    V.FIT_TO = dt.datetime.fromisoformat(plan['fit_to'])
    V.VERSIONS = tuple(versions)

    def load_forecast(ver):
        p = os.path.join(sdir, 'forecast_%s.csv' % ver)
        out = {}
        with open(p, encoding='utf-8') as f:
            for r in csv.DictReader(f):
                m = int((V.kst(r['target_kst']) - V.d0(r['date'])).total_seconds() // 60)
                out.setdefault(r['date'], {})[m] = {k: float(r[k]) for k in ('base', 'event', 'mid', 'lo80', 'hi80')}
        return out, p
    V.load_forecast = load_forecast


def prepare(set_dir):
    """묶음 폴더를 읽고 verify.py 값을 맞춘 뒤 (plan, plan 경로, 판 목록, 제외한 판) 돌려줘요."""
    sdir = set_dir if os.path.isabs(set_dir) else os.path.join(PROJ, set_dir)
    plan, pp = load_plan(sdir)
    vs = find_versions(sdir, plan)
    ok = [v for v, _, good in vs if good]
    late = [(v, made) for v, made, good in vs if not good]
    if not ok:
        sys.exit('첫 공연 전에 만든 예보가 없어요: ' + rel(sdir))
    setup(plan, sdir, list(reversed(ok)))
    return sdir, plan, pp, list(reversed(ok)), late


def forecast_table(fcs, plan):
    L = []
    heads = [plan['days'][D]['name'] for D in V.DAYS]
    for v in V.VERSIONS:
        F = {D: V.fc_metrics(fcs[v][D], cfg) for D, cfg in V.DAYS.items()}
        L += ['#### ' + v, '', '| 지표 | ' + ' | '.join(heads) + ' |', '|---|' + '---|' * len(heads)]
        rows = [('① 퇴장 시작 시각', lambda x, D: V.hm(x['exit'])),
                ('① 절반 빠지는 시간', lambda x, D: V.mins(x['half'])),
                ('② 금: 금−목 공연분 / 토·일: 공연 차량 수', lambda x, D: V.num(x['ev_show'] if D == V.FRI else x['ev_drop'])),
                ('참고: 공연 중 평균 (80% 범위)', lambda x, D: '%s (%s~%s)' % (V.num(x['show']), V.num(x['show_lo']), V.num(x['show_hi']))),
                ('참고: 차는 시각', lambda x, D: V.hm(x['rise'])),
                ('참고: 금요일 공연 차량 수', lambda x, D: V.num(x['ev_drop']) if D == V.FRI else '—'),
                ('(계산용) 바탕 곡선 감소분', lambda x, D: V.num(x['base_drop']))]
        for lab, fn in rows:
            L.append('| %s | %s |' % (lab, ' | '.join(fn(F[D], D) for D in V.DAYS)))
        L.append('')
    return '\n'.join(L)


def render(plan, pp, paths, late, raw, rt, notes, cal, res, alt):
    n = len(V.DAYS)
    now = dt.datetime.now(dt.timezone(dt.timedelta(hours=9))).strftime('%Y-%m-%d %H:%M')
    L = ['# 공연일 주차 예보 검증 결과 (%s)' % plan['label'], '', '- 실행 시각: %s KST' % now]
    if raw:
        L.append('- 실시간 자료: %s ~ %s, %d건' % (raw[0][0].strftime('%m-%d %H:%M'), raw[-1][0].strftime('%m-%d %H:%M'), len(raw)))
    else:
        L.append('- 실시간 자료: 없음')
    L += ['- 기준 문서: %s, %s (sha256 %s)' % (rel(pp)[:-4] + 'md', rel(pp), V.sha256(pp)),
          '- 채점 함수: analysis/verify.py (sha256 %s), 묶음 값 넣기: analysis/verify_set.py (sha256 %s)'
          % (V.sha256(V.__file__), V.sha256(os.path.abspath(__file__)))]
    L += ['- 예보 %s CSV sha256: %s' % (v, V.sha256(paths[v])) for v in V.VERSIONS]
    for v, made in late:
        L.append('- 첫 공연 뒤에 만든 판이라 채점하지 않음: %s (%s)' % (v, made))
    L += ['- 실제 A는 덧셈 환산(주 기준), 실제 B는 직선 환산(비교용). 둘 다 기준 안이면 맞음, 하나만이면 환산에 따라 다름, 둘 다 밖이면 틀림.',
          '- ①과 차는 시각은 환산과 무관해 실시간 값에 바로 계산함.', '',
          '## 보정값과 환산식', '',
          '| 날짜 | 새벽 바닥(03~05시 중앙값) | 값 수 | 기준값 | 보정값 A |', '|---|---|---|---|---|']
    for day in V.CHAIN:
        L.append('| %s | %s | %d | %d | %s |' % (day, V.num(cal['floor'][day]), cal['n'][day], V.ANCHOR[day],
                                                V.num(cal['off'].get(day)) if day in cal['off'] else '(다음 날 새벽 비교용)'))
    lin = cal['lin']
    L.append('')
    if lin:
        L.append('- 직선식 B: 실시간 = %.1f + %.4f × 기록 기준 (10분 값 %d개, 잔차 표준편차 %.0f대%s)'
                 % (lin['a'], lin['b'], lin['n'], lin['sd'], '' if lin['complete'] else ', 맞추는 기간이 아직 끝나지 않아 지금까지 자료로 계산'))
    else:
        L.append('- 직선식 B: 자료가 부족해 아직 계산하지 못함')
    for x in cal['notes'] + notes:
        L.append('- ' + x)
    L += ['', '## 0번 점검: 대조 평일(%s) − 2025년 평일 기준' % V.THU, '', '| 시간대 | 덧셈 A | 직선 B | 값 수 |', '|---|---|---|---|']
    for lab, a, b, k, m in V.check0(rt, cal):
        L.append('| %s | %s | %s | %d/%d |' % (lab, '—' if a is None else '{:+,.0f}'.format(a), '—' if b is None else '{:+,.0f}'.format(b), k, m))
    L.append('')
    for i, v in enumerate(V.VERSIONS):
        L += V.render_version(res[v], '%s (%s)' % (v, '주 예보' if i == 0 else '참고'))
    if alt:
        L += ['## 계수기 변동을 보정하지 않은 결과 (%s, 참고)' % V.VERSIONS[0], '']
        for D, cfg in V.DAYS.items():
            L += V.table_day(D, cfg, alt[V.VERSIONS[0]][D])
    text = '\n'.join(L)
    return text.replace('사흘 합산', '%d일 합산' % n) if n != 3 else text


def main():
    ap = argparse.ArgumentParser(description='공연 묶음별 채점 (analysis/verify.py와 같은 함수)')
    ap.add_argument('set_dir', help='예: forecast/sets/2026-12-04_06')
    ap.add_argument('--save', help='결과를 저장할 파일 경로(.md). 같은 이름이 있으면 저장하지 않음')
    ap.add_argument('--forecast-table', action='store_true', help='예보 쪽 지표 값만 출력')
    ap.add_argument('--void-timing', nargs='*', default=[], help='공식 시작 시각이 바뀐 날')
    args = ap.parse_args()
    sdir, plan, pp, vers, late = prepare(args.set_dir)
    fcs, paths = {}, {}
    for v in V.VERSIONS:
        fcs[v], paths[v] = V.load_forecast(v)
    if V.FRI in V.DAYS:
        V.check_base(fcs)
    if args.forecast_table:
        print(forecast_table(fcs, plan))
        return
    if args.save and os.path.exists(args.save):
        sys.exit('같은 이름의 파일이 있어 저장하지 않았습니다: ' + args.save)
    raw = V.load_realtime()
    rt, notes, steps = V.clean(raw, True)
    cal = V.calibrate(rt)
    inst = V.load_inst()
    void = set(args.void_timing)
    res = {v: V.evaluate(fcs[v], rt, cal, inst, void) for v in V.VERSIONS}
    alt = None
    if steps:
        rt0 = V.clean(raw, False)[0]
        cal0 = V.calibrate(rt0)
        alt = {v: V.evaluate(fcs[v], rt0, cal0, inst, void) for v in V.VERSIONS}
    text = render(plan, pp, paths, late, raw, rt, notes, cal, res, alt)
    print(text)
    if args.save:
        with open(args.save, 'w', encoding='utf-8') as f:
            f.write(text + '\n')
        print('\n저장: ' + args.save)


if __name__ == '__main__':
    main()
