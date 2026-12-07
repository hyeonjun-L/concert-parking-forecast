#!/usr/bin/env python3
# 채점 결과를 화면용 파일로 내보내기: web/public/data/actual-<묶음>.json
#
# 실행 (저장소 맨 위에서)
#   python3 analysis/export_actual.py                            첫 묶음(2026-11-27_29)을 지금까지 모인 실시간 자료로 만들기
#   python3 analysis/export_actual.py --set forecast/sets/2026-12-04_06
#                                                                12월 묶음(analysis/verify_set.py와 같은 값으로 채점)
#   python3 analysis/export_actual.py --void-timing 2026-11-29   공식 시작 시각이 바뀐 날(verify.py와 같은 뜻)
#   python3 analysis/export_actual.py --out /tmp/actual.json     다른 곳에 쓰기(시험용)
# 그다음 python3 analysis/export_web.py 를 돌리면 meta.forecasts[].actual과 verification의 실제 값·판정이 채워져요.
#
# - 채점 스크립트(analysis/verify.py)의 함수를 그대로 불러 같은 계산을 해요. verify.py와 고정 파일은 읽기만 해요.
# - 퇴장 창 끝(verify.DAYS[날짜]['END'])까지 실시간 자료가 모인 날만 판정을 채우고, 나머지 날은 pending으로 둬요.
# - 실제 값은 환산 A(그날 새벽 보정) 기준이에요. 수준 지표는 환산 B 값도 actual_b에 같이 둬요.
# - 그래프용으로 환산 B 10분 값(series_b)과 그 요약(summary_b)도 같이 둬요. 범위 적중률 B와 같은 식((실시간 − a) ÷ b)이에요.
# - 공식 채점 기록은 따로 verify.py --save로 남겨요(forecast/verification_result_20261130.md). 이 파일은 그 화면용 사본이에요.
# 표준 라이브러리만 씁니다. 서비스키를 쓰지 않습니다.
import os, sys, json, hashlib, argparse, datetime as dt

HERE = os.path.dirname(os.path.abspath(__file__)); PROJ = os.path.dirname(HERE)
sys.path.insert(0, HERE)
import verify as V                      # 불러오기만 함(실행·저장 없음)
import verify_set as VS                 # 12월 묶음 값 넣기(verify.py 함수를 그대로 씀)

SET = '2026-11-27_29'
DATA_DIR = os.path.join(PROJ, 'web', 'public', 'data')
KEYS = ['exit_start', 'half', 'event_level', 'vs_institution', 'show_avg', 'rise', 'fri_event_cars']
LEVEL_KEYS = ['event_level', 'show_avg', 'fri_event_cars']
CODE = {'맞음': 'correct', '우리가 나음': 'correct', '틀림': 'wrong', '기관이 나음': 'wrong',
        '환산에 따라 다름': 'split', '자료 없음': 'void'}
# 무효 판정에 붙일 이유: verify.py 메모에서 이 글자가 든 줄을 찾아요
NOTE_HINT = {'exit_start': ('①',), 'half': ('①',), 'rise': ('차는 시각',), 'event_level': ('②', '수준 지표'),
             'vs_institution': ('③', '수준 지표'), 'show_avg': ('공연 중 평균', '수준 지표'), 'fri_event_cars': ('수준 지표',)}


def kst_now():
    return (dt.datetime.utcnow() + dt.timedelta(hours=9)).strftime('%Y-%m-%dT%H:%M:%S+09:00')


def sha(p):
    with open(p, 'rb') as f:
        return hashlib.sha256(f.read()).hexdigest()


def code(s):
    """verify.py 판정 글자 → 화면 코드와 덧붙임 메모"""
    note = None
    if s.endswith('(A만)'):
        s, note = s[:-4], '환산 B 값이 없어 환산 A로만 판정했어요.'
    elif s.endswith('(B만)'):
        s, note = s[:-4], '환산 A 값이 없어 환산 B로만 판정했어요.'
    return CODE[s], note


def rnd(v):
    return None if v is None else int(round(v))


def clock(m):
    """퇴장 창 안의 시각. 24시를 넘으면 '다음 날 HH:MM'(verify.hm과 같음)"""
    return None if m is None else V.hm(m)


def summary(values):
    """예보 summary와 같은 기준: 12:00~23:50 10분 값에서 최대(같으면 이른 시각), 2,000대 이상 첫 시각~마지막 시각"""
    win = [(m, v) for m, v in zip(V.GRID, values) if 720 <= m <= 1430 and v is not None]
    if not win:
        return None
    pm, pv = max(win, key=lambda x: (x[1], -x[0]))
    above = [m for m, v in win if v >= 2000]
    return dict(peak=dict(time=V.hm(pm), value=pv),
                busy=dict(**{'from': V.hm(above[0]), 'to': V.hm(above[-1])}) if above else None)


def judge_day(D, cfg, r):
    """verify.table_day와 같은 판정. {지표: (판정 글자, 실제 A, 실제 B)}"""
    F = r['fc']
    out = {}
    ex, hf, ri = r.get('exit'), r.get('half'), r.get('rise')
    out['exit_start'] = (V.judge_time(F['exit'], ex, V.TOL_EXIT), clock(ex), None)
    out['half'] = (V.judge_time(F['half'], hf, V.TOL_HALF), None if hf is None else '%d분' % hf, None)
    if D == V.FRI:
        fv, x = F['ev_show'], r.get('fmt') or {}
    else:
        fv, x = F['ev_drop'], r.get('cars') or {}
    out['event_level'] = (V.judge_level(V.near(x.get('A'), fv), V.near(x.get('B'), fv)), rnd(x.get('A')), rnd(x.get('B')))
    sh = r.get('show') or {}
    out['show_avg'] = (V.judge_level(V.within(sh.get('A'), F['show_lo'], F['show_hi']),
                                     V.within(sh.get('B'), F['show_lo'], F['show_hi'])), rnd(sh.get('A')), rnd(sh.get('B')))
    out['rise'] = (V.judge_time(F['rise'], ri, V.TOL_RISE), clock(ri), None)
    if D == V.FRI:
        c = r.get('cars') or {}
        out['fri_event_cars'] = (V.judge_level(V.near(c.get('A'), F['ev_drop']), V.near(c.get('B'), F['ev_drop'])),
                                 rnd(c.get('A')), rnd(c.get('B')))
    if cfg['inst']:
        ins = r.get('inst')
        val = None
        if ins:
            val = dict(a=(dict(ours=rnd(ins['A']), inst=rnd(ins['inst'])) if ins['A'] is not None else None),
                       b=(dict(ours=rnd(ins['B']), inst=rnd(ins['inst'])) if ins['B'] is not None else None),
                       n=ins['n'], captured_at=ins['cap'].strftime('%Y-%m-%dT%H:%M:00+09:00'),
                       percent=ins['pcts'])
        out['vs_institution'] = (V.judge_inst(ins), val, None)
    return out


def main():
    ap = argparse.ArgumentParser(description='채점 결과를 화면용 actual 파일로 내보내기')
    ap.add_argument('--set', help='12월 묶음 폴더(예: forecast/sets/2026-12-04_06). 없으면 첫 묶음 2026-11-27_29')
    ap.add_argument('--out', help='쓸 경로 (기본 web/public/data/actual-<묶음>.json)')
    ap.add_argument('--void-timing', nargs='*', default=[], help='공식 시작 시각이 바뀐 날(예: 2026-11-29)')
    a = ap.parse_args()
    if a.set:
        sdir, plan, _, _, _ = VS.prepare(a.set)
        sid, main = plan['set_id'], V.VERSIONS[0]
        fc_csv, record = os.path.join(sdir, 'forecast_%s.csv' % main), 'analysis/verify_set.py --save'
        note_path = os.path.join(sdir, 'data_note.md')   # 실시간 자료를 바꿔 채점했으면 그 기록
    else:
        sid, main = SET, 'v2'
        fc_csv, record = os.path.join(V.FCDIR, 'forecast_%s_v2.csv' % SET), 'verify.py --save'
        note_path = None
    a.out = a.out or os.path.join(DATA_DIR, 'actual-%s.json' % sid)

    fcs = {v: V.load_forecast(v)[0] for v in V.VERSIONS}
    if V.FRI in V.DAYS:
        V.check_base(fcs)
    fc = fcs[main]
    raw = V.load_realtime()
    if not raw:
        sys.exit('실시간 자료가 없어요: realtime/parking.csv')
    rt, notes, steps = V.clean(raw, True)
    cal = V.calibrate(rt)
    lin = cal['lin']
    R = V.evaluate(fc, rt, cal, V.load_inst(), set(a.void_timing))
    last = max(rt)

    dates = list(V.DAYS)
    actual = {k: {D: None for D in dates} for k in KEYS}
    actual_b = {k: {D: None for D in dates} for k in KEYS}
    verdicts = {k: {D: None for D in dates} for k in KEYS}
    vnotes = {}
    cover = {'A': [0, 0], 'B': [0, 0]}
    days, complete_days = [], []
    for D, cfg in V.DAYS.items():
        off = cal['off'].get(D)
        act = V.series(rt, D)
        values = [None if (act.get(m) is None or off is None) else int(round(act[m] - off)) for m in V.GRID]
        # 환산 B(직선): 아래 범위 적중률 B와 같은 식. 직선식이 아직 없으면 null
        values_b = [None if (act.get(m) is None or not lin) else int(round((act[m] - lin['a']) / lin['b'])) for m in V.GRID]
        done = last >= V.at(D, cfg['END'])
        r = R[D]
        day = dict(date=D, complete=done, offset=rnd(off),
                   series=dict(start='06:00', step_min=10, value=values),
                   summary=summary(values) if done else None,
                   series_b=dict(start='06:00', step_min=10, value=values_b) if lin else None,
                   summary_b=summary(values_b) if (done and lin) else None,
                   notes=list(r.get('notes', [])))
        days.append(day)
        applies = {k for k in KEYS if not (k == 'vs_institution' and cfg['inst'] is None)
                   and not (k == 'fri_event_cars' and D != V.FRI)}
        for k in applies:
            verdicts[k][D] = 'pending'
        if not done or r.get('status'):
            continue
        complete_days.append(D)
        J = judge_day(D, cfg, r)
        for k in applies:
            text, va, vb = J[k]
            c, extra = code(text)
            verdicts[k][D] = c
            if c != 'void':
                actual[k][D] = va
                if k in LEVEL_KEYS:
                    actual_b[k][D] = vb
            why = extra
            if c == 'void':
                why = next((n for n in r.get('notes', []) if any(h in n for h in NOTE_HINT[k])), '자료가 모자라 판정하지 못했어요.')
            if why:
                vnotes.setdefault(k, {})[D] = why
        # 범위 적중률(14~24시): verify.evaluate와 같은 셈을 끝난 날만 모아요
        if r['have'][1] - r['have'][0] <= 0.2 * r['have'][1]:
            f = fc[D]
            for m in range(V.SCORE[0], V.SCORE[1] + 1, 10):
                v = act.get(m)
                if v is None:
                    continue
                for k, y in (('A', None if off is None else v - off), ('B', None if not lin else (v - lin['a']) / lin['b'])):
                    if y is None:
                        continue
                    cover[k][1] += 1
                    cover[k][0] += f[m]['lo80'] <= y <= f[m]['hi80']

    doc = dict(
        id=sid, version=main, method='A', generated_at=kst_now(), generator='analysis/export_actual.py',
        note='실제 값은 실시간 주차대수를 그날 새벽 보정값으로 바꾼 값(환산 A)이에요. series_b·summary_b는 직선 환산(환산 B) 값이에요. 공식 채점 기록은 %s 결과예요.' % record,
        # 실제로 읽은 파일(analysis/with_realtime.py로 폴더를 바꿨으면 그 폴더)
        source=dict(realtime=os.path.relpath(os.path.join(V.RTDIR, 'parking.csv'), PROJ),
                    data_note=os.path.relpath(note_path, PROJ) if note_path and os.path.exists(note_path) else None,
                    first=raw[0][0].strftime('%Y-%m-%dT%H:%M:00+09:00'),
                    last=raw[-1][0].strftime('%Y-%m-%dT%H:%M:00+09:00'), count=len(raw), clean_notes=notes,
                    counter_steps_fixed=len(steps), verify_sha256=sha(os.path.join(HERE, 'verify.py')),
                    forecast_sha256=sha(fc_csv)),
        conversion=dict(a_offsets={d: rnd(v) for d, v in cal['off'].items()},
                        linear_b=(dict(a=round(lin['a'], 1), b=round(lin['b'], 4), n=lin['n'], resid_sd=rnd(lin['sd'])) if lin else None)),
        days=days,
        scores=dict(graded_at=kst_now() if complete_days else None, complete_days=complete_days,
                    actual=actual, actual_b=actual_b, verdicts=verdicts, verdict_notes=vnotes,
                    coverage={k: (dict(hit=c[0], n=c[1]) if c[1] else None) for k, c in cover.items()}))
    os.makedirs(os.path.dirname(os.path.abspath(a.out)), exist_ok=True)
    tmp = a.out + '.tmp'
    with open(tmp, 'w', encoding='utf-8') as f:
        json.dump(doc, f, ensure_ascii=False, indent=1)
    os.replace(tmp, a.out)

    # 확인용 출력
    print('저장: %s (실시간 %s ~ %s, %d건)' % (os.path.relpath(a.out, PROJ) if a.out.startswith(PROJ) else a.out,
                                          doc['source']['first'][5:16], doc['source']['last'][5:16], len(raw)))
    print('끝난 날: %s' % (', '.join(complete_days) or '없음'))
    names = {'exit_start': '퇴장 시작', 'half': '절반 빠짐', 'event_level': '공연분·공연 차량', 'vs_institution': '기관 예보 비교',
             'show_avg': '공연 중 평균', 'rise': '차는 시각', 'fri_event_cars': '금 공연 차량'}
    for k in KEYS:
        cells = []
        for D in dates:
            v = verdicts[k][D]
            if v is None:
                cells.append('—')
            else:
                val = actual[k][D]
                cells.append('%s%s' % (v, '' if val is None else ' ' + json.dumps(val, ensure_ascii=False)))
        print('  %-10s %s' % (names[k], ' | '.join(cells)))
    for D in complete_days:
        s = next(d for d in days if d['date'] == D)['summary']
        print('  %s 실제 요약: %s' % (D, json.dumps(s, ensure_ascii=False)))
    for k, c in doc['scores']['coverage'].items():
        if c:
            print('  범위 적중률(끝난 날, 14~24시) %s: %d/%d (%.0f%%)' % (k, c['hit'], c['n'], 100.0 * c['hit'] / c['n']))
    if steps:
        print('  계수기 변동을 보정했어요: %d번' % len(steps))


if __name__ == '__main__':
    main()
