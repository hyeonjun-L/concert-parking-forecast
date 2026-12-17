#!/usr/bin/env python3
"""공연 묶음 검증 기준 만들기: forecast/sets/<묶음>/schedule.json과 예보 파일로 plan.json·plan.md를 만들어요.

규칙은 forecast/verification_plan.md(11/27~29)와 같고, 날짜·시각 값만 아래 규칙으로 정해요.
  S(공연 시작)·X(가정한 퇴장 시작): 그날 공연 차량이 가장 많은 공연(예보의 주 공연)의 값
  END(퇴장 창 끝): max(X + 190분, 그날 가장 늦은 공연의 퇴장 시작 + 140분), 다음 날 02:00을 넘지 않게
                   (11/27~29의 25:00, 23:30, 22:30이 이 규칙으로 그대로 나와요)
  기관 예보 비교 창: 토·일만 S − 60분 ~ S + 180분(11/28 17~21시, 11/29 16~20시와 같은 규칙). 금요일은 기관 예보가 없어 해당 없음
  대조 평일(THU): 묶음 첫날 앞의 목요일. 금요일이 있으면 금−목 비교에 쓰고, 없으면 0번 점검에만 써요
  새벽 기준값: 평일 167, 토 145, 일 125(11/27~29와 같음)
  직선식 B 맞추는 기간: 묶음 주 월요일 20:20 ~ 수요일 05:00(11/27~29와 같은 32시간 40분).
                   수·목·금 19:30 우리금융아트홀 공연이 있어 공연이 없는 월·화로 옮겼어요

실행(저장소 맨 위에서, 예보를 고정한 뒤):
  python3 analysis/plan_set.py forecast/sets/2026-12-04_06              plan.json·plan.md 만들기(있으면 만들지 않음)
  python3 analysis/plan_set.py forecast/sets/2026-12-04_06 --add v3     첫 공연 전에 새 판을 고정했을 때 plan.md 변경 기록에 덧붙이기
표준 라이브러리만 씁니다.
"""
import argparse
import datetime as dt
import hashlib
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import verify as V  # noqa: E402
import verify_set as VS  # noqa: E402

PROJ = V.PROJ
WDK = '월화수목금토일'
HOLIDAYS = {'2026-12-25', '2027-01-01'}


def sha(p):
    return hashlib.sha256(open(p, 'rb').read()).hexdigest()


def rel(p):
    return os.path.relpath(p, PROJ)


def hm(s):
    return int(s[:2]) * 60 + int(s[3:5])


def clock(m):
    return V.hm(m)


def kind(D):
    w = dt.date.fromisoformat(D).weekday()
    return 'sun' if (D in HOLIDAYS or w == 6) else ('sat' if w == 5 else 'wd')


def name(D):
    d = dt.date.fromisoformat(D)
    return '%d/%d(%s)' % (d.month, d.day, WDK[d.weekday()])


def cars(s):
    if s.get('event_cars'):
        return s['event_cars']['mid']
    return s['audience_assumed'] * s['cars_per_100']['mid'] / 100


def make_plan(sched):
    dates = sched['dates']
    shows = [s for s in sched['shows'] if s.get('in_forecast', True)]
    days, first = {}, None
    for D in dates:
        evs = [(cars(s), s['name'], hm(s['start'][D]), hm(s['start'][D]) + s['running_min'] + 10) for s in shows if s['start'].get(D)]
        evs.sort(key=lambda e: -e[0])
        _, main, S, X = evs[0]
        last = max(e[3] for e in evs)
        END = min(max(X + 190, last + 140), 1560)
        k = kind(D)
        inst = [S - 60, S + 180] if k in ('sat', 'sun') else None
        days[D] = dict(name=name(D), main_show=main, S=S, X=X, END=END, inst=inst, kind=k,
                       other_exits=[dict(show=e[1], exit_start=clock(e[3])) for e in evs[1:]])
        st = min(e[2] for e in evs)
        t = '%sT%s:00+09:00' % (D, clock(st))
        first = t if first is None or t < first else first
    d0 = dt.date.fromisoformat(dates[0])
    ov = sched.get('plan') or {}     # 묶음별 예외(schedule.json의 plan): 대조 평일·금요일 비교·첫 공연 시각
    thu = dt.date.fromisoformat(ov['thu']) if ov.get('thu') else d0 - dt.timedelta(days=(d0.weekday() - 3) % 7 or 7)   # 첫날 앞의 목요일
    fri = ov['fri'] if 'fri' in ov else next((D for D in dates if dt.date.fromisoformat(D).weekday() == 4), None)
    if ov.get('first_show'):
        first = ov['first_show']
    last = dt.date.fromisoformat(dates[-1])
    chain = [(thu + dt.timedelta(days=i)).isoformat() for i in range((last - thu).days + 2)]
    anchor = {D: {'wd': 167, 'sat': 145, 'sun': 125}[kind(D)] for D in chain}
    mon = d0 - dt.timedelta(days=d0.weekday())
    fit_from = dt.datetime.combine(mon, dt.time(20, 20))
    fit_to = dt.datetime.combine(mon + dt.timedelta(days=2), dt.time(5, 0))
    return dict(set_id=sched['set_id'], label=sched['label'], dates=dates, first_show_kst=first,
                created_at_kst=(dt.datetime.utcnow() + dt.timedelta(hours=9)).strftime('%Y-%m-%dT%H:%M:%S+09:00'),
                same_rules_as='forecast/verification_plan.md (2026-11-27~29): 지표, 판정 기준, 자료 처리 규칙이 같음',
                thu=thu.isoformat(), fri=fri, chain=chain, anchor=anchor,
                fit_from=fit_from.isoformat(timespec='minutes'), fit_to=fit_to.isoformat(timespec='minutes'),
                days=days,
                rules=dict(S_X='그날 공연 차량이 가장 많은 공연(예보의 주 공연)의 시작과 가정한 퇴장 시작',
                           END='max(X + 190분, 그날 가장 늦은 공연의 퇴장 시작 + 140분), 다음 날 02:00을 넘지 않게',
                           inst='토·일·휴일만 S − 60분 ~ S + 180분. 휴일이 아닌 금요일은 기관 예보가 없어 해당 없음',
                           thu=ov.get('why') or '묶음 첫날 앞의 목요일(공연은 우리금융아트홀 19:30 한 곳뿐)',
                           fit='묶음 주 월요일 20:20 ~ 수요일 05:00(공연 없는 기간, 11/27~29와 같은 길이)',
                           versions='같은 폴더 forecast_v*.csv 중 JSON의 created_at_kst가 first_show_kst 전인 판을 모두 채점. 가장 높은 판이 주 예보'))


def window(a, b):
    if a >= 1440 and b >= 1440:
        return '다음 날 %s~%s' % (clock(a)[5:], clock(b)[5:])
    return '%s~%s' % (clock(a), clock(b))


def plan_md(plan, sdir, versions, ftable, ftable_text):
    P = plan
    Ds = list(P['days'])
    H = [P['days'][D]['name'] for D in Ds]
    row = lambda lab, f: '| %s | %s |' % (lab, ' | '.join(f(D) for D in Ds))
    L = ['# 공연일 주차 예보 검증 기준 (%s)' % P['label'], '',
         '- 만든 시각: %s KST' % P['created_at_kst'][:16].replace('T', ' '),
         '- 상태: 묶음 첫 공연(%s) 전에 고정합니다. 공연이 시작된 뒤에는 바꾸지 않습니다. 그 전에 바꾸면 맨 아래 변경 기록에 이유와 함께 적습니다.'
         % P['first_show_kst'][:16].replace('T', ' '),
         '- 규칙: `forecast/verification_plan.md`(11/27~29)와 같은 지표·판정 기준·자료 처리 규칙을 씁니다. 날짜와 시각 값만 이 묶음 값으로 바꿉니다.',
         '- 채점 스크립트: `analysis/verify_set.py` (sha256 `%s`)가 `analysis/verify.py`(sha256 `%s`)의 함수를 그대로 불러 씁니다. 값은 `plan.json`(sha256 `%s`)에서 읽습니다.'
         % (sha(os.path.join(HERE, 'verify_set.py')), sha(os.path.join(HERE, 'verify.py')), sha(os.path.join(sdir, 'plan.json'))),
         '', '## 1. 채점할 예보', '', '| 판 | 역할 | 파일 | sha256 |', '|---|---|---|---|']
    for i, v in enumerate(versions):
        for j, ext in enumerate(('csv', 'json')):
            p = os.path.join(sdir, 'forecast_%s.%s' % (v, ext))
            L.append('| %s | %s | %s | `%s` |' % (v if j == 0 else '', ('주 예보(판정)' if i == len(versions) - 1 else '참고') if j == 0 else '', rel(p), sha(p)))
    p = os.path.join(sdir, 'schedule.json')
    L += ['| | 입력 | %s | `%s` |' % (rel(p), sha(p)), '',
          '- 같은 폴더에 첫 공연 전에 고정한 판(`forecast_v*.csv`, JSON의 created_at_kst 기준)을 모두 채점합니다. 가장 높은 판이 주 예보, 나머지는 참고입니다.',
          '- 새 판(예: v3)을 첫 공연 전에 고정하면 그 해시를 아래 변경 기록에 덧붙입니다.', '',
          '## 2. 정답지와 환산', '',
          '- **정답지·10분 값·환산 A·환산 B·판정 규칙:** `forecast/verification_plan.md` 2장과 같습니다.',
          '- **새벽 기준값:** ' + ', '.join('%s %d대' % (name(D), P['anchor'][D]) for D in P['chain']) + ' (평일 167, 토 145, 일 125).',
          '- **환산 B 맞추는 기간:** %s ~ %s 전(공연 없는 월요일 밤~수요일 새벽, 11/27~29와 같은 32시간 40분). 수·목·금 19:30에는 우리금융아트홀 공연이 있어 월·화로 옮겼습니다.'
          % (P['fit_from'].replace('T', ' '), P['fit_to'].replace('T', ' ')),
          '- **대조 평일:** %s %s. %s' % (P['thu'], name(P['thu'])[-3:], '금요일(%s) 금−목 비교와 0번 점검에 씁니다.' % P['fri'] if P['fri'] else '금−목 비교는 하지 않고 0번 점검에만 씁니다. ' + P['rules']['thu']),
          '', '## 3. 핵심 결과 (주 예보로 판정)', '',
          '| 핵심 결과 | 지표 | ' + ' | '.join(H) + ' | 기준 |', '|---|---|' + '---|' * len(H) + '---|',
          '| ① 언제 빠지나 | 퇴장 시작 시각 | ' + ' | '.join(clock(ftable[D]['exit']) for D in Ds) + ' | ±20분 |',
          '| | 절반 빠지는 시간 | ' + ' | '.join(V.mins(ftable[D]['half']) for D in Ds) + ' | ±15분 |',
          '| ② 공연이 얼마나 채우나 | 금: 금−목 공연분 / 토·일: 공연 차량 수 | '
          + ' | '.join('%s대' % V.num(ftable[D]['ev_show'] if D == P['fri'] else ftable[D]['ev_drop']) for D in Ds) + ' | ±25% |',
          '| ③ 기관 예보와 비교 | 기관 예보 시간대 평균 절대 오차 | '
          + ' | '.join(window(*P['days'][D]['inst']) if P['days'][D]['inst'] else '해당 없음' for D in Ds) + ' | A·B 둘 다에서 우리 오차가 작으면 나음 |',
          '', '## 4. 참고 지표', '',
          '| 지표 | ' + ' | '.join(H) + ' | 기준 |', '|---|' + '---|' * len(H) + '---|',
          '| 공연 중 평균 (80% 범위) | ' + ' | '.join('%s (%s~%s)' % (V.num(ftable[D]['show']), V.num(ftable[D]['show_lo']), V.num(ftable[D]['show_hi'])) for D in Ds)
          + ' | 실제 값이 범위 안 |',
          '| 차는 시각 | ' + ' | '.join(clock(ftable[D]['rise']) for D in Ds) + ' | ±40분 |']
    if P['fri']:
        L.append('| 금요일 공연 차량 수(금 감소분 − 목 감소분) | ' + ' | '.join('%s대' % V.num(ftable[D]['ev_drop']) if D == P['fri'] else '—' for D in Ds) + ' | ±25% |')
    L += ['| 범위 적중률 | 14~24시 10분 값, %d일 합산, A·B 각각 | ' % len(Ds) + ' | '.join([''] * (len(Ds) - 1)) + ' | 판정 없음 |', '',
          '## 5. 계산 정의 (예보 곡선과 실제 곡선에 같은 함수를 씀)', '',
          '- **정의:** `forecast/verification_plan.md` 5장과 같습니다. 이 묶음의 창은 아래와 같습니다.',
          '- **주 공연과 가정한 퇴장 시작:** ' + '; '.join('%s %s %s 시작, %s 퇴장' % (P['days'][D]['name'], P['days'][D]['main_show'], clock(P['days'][D]['S']), clock(P['days'][D]['X'])) for D in Ds) + '.',
          '- **공연 시간창:** ' + ', '.join('%s %s' % (P['days'][D]['name'], window(P['days'][D]['S'], P['days'][D]['X'] - 10)) for D in Ds) + '.',
          '- **퇴장 직전:** ' + ', '.join('%s %s' % (P['days'][D]['name'], window(P['days'][D]['X'] - 30, P['days'][D]['X'] - 10)) for D in Ds) + '.',
          '- **퇴장 창 끝:** ' + ', '.join('%s %s' % (P['days'][D]['name'], window(P['days'][D]['END'] - 20, P['days'][D]['END'])) for D in Ds)
          + '. 같은 날 다른 공연의 퇴장도 이 창 안에 들어 공연 차량 수는 그날 공연 전체 값입니다(예보 쪽도 같은 창).',
          '- **평소 감소분:** 토·일은 예보 바탕 곡선의 같은 창 감소, 금(참고 지표)은 목요일 실제의 같은 창 감소.',
          '', '## 6. 자료 처리 규칙', '', '- `forecast/verification_plan.md` 6장과 같습니다(중복·이상값·계수기 변동·빈 구간·새벽 바닥·포화 의심·공연 변경·날씨).',
          '', '## 7. 알려진 한계', '',
          '- `forecast/verification_plan.md` 7장의 한계(정답지가 실시간 값뿐, 새벽 기준값 오차 등)가 그대로 있습니다.',
          ('- 대조 평일(목)과 금요일 19:30에 우리금융아트홀 공연(최현우 LEGACY)이 있습니다. 금−목 비교에서는 서로 지워지지만 0번 점검의 18~24시 값은 조금 높게 나올 수 있습니다.'
           if P['fri'] else '- 대조 평일(%s) 19:30에 우리금융아트홀 공연(최현우 LEGACY)이 있어 0번 점검의 18~24시 값은 조금 높게 나올 수 있습니다.' % name(P['thu'])),
          '- 11/28(토) 낮에 예보가 실제보다 높았습니다(v2 방법). 이 묶음의 v2는 같은 방법이라 같은 쪽으로 틀릴 수 있고, 고친 판(v3)을 함께 채점해 비교합니다.']
    hol = [D for D in Ds if D in HOLIDAYS]
    if hol:
        L.append('- %s: 휴일이라 일요일처럼 봅니다(새벽 기준값 125대, 예보 바탕 곡선 일요일, 공연 차량 수로 판정, 기관 예보 비교 창).'
                 % ', '.join(P['days'][D]['name'] for D in hol))
    for D in Ds:
        if P['days'][D]['other_exits']:
            L.append('- %s: 같은 날 %s 공연의 퇴장도 함께 들어 있어 퇴장 시작 시각은 가장 큰 물결(주 공연) 기준입니다.'
                     % (P['days'][D]['name'], ', '.join('%s(%s)' % (o['show'][:20], o['exit_start']) for o in P['days'][D]['other_exits'])))
            break
    last = P['dates'][-1]
    L += ['', '## 8. 일정', '',
          '- **%s 05:00 뒤, 첫 공연 전:** `python3 analysis/verify_set.py %s --save %s/calibration.md`로 보정값과 직선식을 계산해 저장합니다.'
          % (P['fit_to'][:10], rel(sdir), rel(sdir)),
          '- **수집기:** %s 05:00 뒤까지 유지합니다(마지막 날 다음 날 새벽 바닥 확인).' % P['chain'][-1],
          '- **%s 05:00 뒤:** `python3 analysis/verify_set.py %s --save %s/result.md`로 결과를 저장합니다.' % (P['chain'][-1], rel(sdir), rel(sdir)),
          '', '## 부록: 예보 쪽 값 (`python3 analysis/verify_set.py %s --forecast-table` 출력)' % rel(sdir), '',
          ftable_text, '', '## 변경 기록', '', '- %s 처음 작성.' % P['created_at_kst'][:16].replace('T', ' ')]
    return '\n'.join(L) + '\n'



def main():
    ap = argparse.ArgumentParser(description='공연 묶음 검증 기준(plan.json·plan.md) 만들기')
    ap.add_argument('set_dir')
    ap.add_argument('--add', help='첫 공연 전에 새로 고정한 판(예: v3)을 plan.md 변경 기록에 덧붙임')
    a = ap.parse_args()
    sdir = a.set_dir if os.path.isabs(a.set_dir) else os.path.join(PROJ, a.set_dir)
    pj, pm = os.path.join(sdir, 'plan.json'), os.path.join(sdir, 'plan.md')
    if a.add:
        plan = json.load(open(pj, encoding='utf-8'))
        now = (dt.datetime.utcnow() + dt.timedelta(hours=9)).strftime('%Y-%m-%d %H:%M')
        if now >= plan['first_show_kst'][:16].replace('T', ' '):
            sys.exit('첫 공연이 시작된 뒤라 덧붙이지 않아요.')
        _, plan, _, vers, late = VS.prepare(sdir)
        if a.add not in vers:
            sys.exit('%s는 첫 공연 전에 만든 판이 아니거나 없어요.' % a.add)
        fcs = {v: V.load_forecast(v)[0] for v in V.VERSIONS}
        lines = ['- %s %s 고정을 덧붙임. 주 예보는 %s, 나머지는 참고. 지표·판정 기준·창은 바꾸지 않음.' % (now, a.add, V.VERSIONS[0])]
        for ext in ('csv', 'json'):
            p = os.path.join(sdir, 'forecast_%s.%s' % (a.add, ext))
            lines.append('  - %s sha256 `%s`' % (rel(p), sha(p)))
        V.VERSIONS = (a.add,)
        lines += ['', '#### 덧붙인 판(%s)의 예보 쪽 값' % a.add, '', VS.forecast_table({a.add: fcs[a.add]}, plan)]
        with open(pm, 'a', encoding='utf-8') as f:
            f.write('\n'.join(lines) + '\n')
        print('\n'.join(lines))
        return
    for p in (pj, pm):
        if os.path.exists(p):
            sys.exit('이미 있어요(덮어쓰지 않음): ' + rel(p))
    sched = json.load(open(os.path.join(sdir, 'schedule.json'), encoding='utf-8'))
    plan = make_plan(sched)
    with open(pj, 'w', encoding='utf-8') as f:
        json.dump(plan, f, ensure_ascii=False, indent=1)
    _, plan, _, vers, late = VS.prepare(sdir)
    if late:
        print('주의: 첫 공연 뒤에 만든 판이 있어요:', late)
    fcs = {v: V.load_forecast(v)[0] for v in V.VERSIONS}
    main_v = V.VERSIONS[0]
    ft = {D: V.fc_metrics(fcs[main_v][D], cfg) for D, cfg in V.DAYS.items()}
    text = plan_md(plan, sdir, list(reversed(V.VERSIONS)), ft, VS.forecast_table(fcs, plan))
    with open(pm, 'w', encoding='utf-8') as f:
        f.write(text)
    print(text)
    for p in (pj, pm):
        print('%s sha256 %s' % (rel(p), sha(p)))


if __name__ == '__main__':
    main()
