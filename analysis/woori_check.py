#!/usr/bin/env python3
"""우리금융아트홀(최현우) 공연 차가 예보의 바탕 곡선에 이미 들어 있는지 확인해요.

지금 예보는 우리금융아트홀 공연 차를 따로 더하지 않아요(2025년 연계 데이터에 관객 수가 거의 없어 바탕 곡선에 섞여 있다고 봄).
연말 묶음(12/24~27, 12/31~1/3)을 만들기 전에 이 가정이 맞는지, 실시간 값으로 아래 방법과 기준에 따라 판단해요.
방법과 기준은 2026-12-02, 비교할 목요일(12/3) 자료가 생기기 전에 정했어요.

방법
- 공연 없는 평일(기준일)과, 최현우 공연(19:30)만 있는 목요일(확인일)의 저녁을 비교해요.
  - 기준일: 2026-11-26(목), 2026-12-01(화), 2026-12-08(화)
  - 확인일: 2026-12-03, 2026-12-10, 2026-12-17(목)
  - 낮 공연은 큰 공연 관객이 들어오는 시간과 겹쳐서 쓰지 않아요.
- 날마다 '저녁 초과' = (19:30~21:30 실측 − 2025년 평일 기준선)의 평균 − (14:00~18:00 실측 − 기준선)의 평균
  - 실측은 채점과 같은 정리(verify.clean)를 거친 10분 값이에요.
  - A는 그날 새벽(03~05시) 중앙값 − 167로 덧셈 환산, B는 12/4~6 직선식 B(932.3 + 0.8927 × 기록 기준)로 환산해요.
- 최현우 공연 차(추정) = 확인일의 저녁 초과 − 기준일 저녁 초과의 평균

판단(확인일마다)
- A·B 둘 다 60대 이상: 빠져 있음(연말 묶음에 우리금융아트홀 차를 더함)
- A·B 둘 다 30대 미만: 섞여 있음(지금 가정 유지)
- 그 밖: 판단 보류(함께 정함)
- 12/3과 12/10이 같은 판단이면 그대로 따르고, 다르면 함께 정해요.

실행(프로젝트 폴더에서): python3 analysis/woori_check.py
표준 라이브러리만 써요. analysis/verify.py 함수를 그대로 불러 써요(고치지 않음).
"""
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import verify as V  # noqa: E402  (불러오기만 함)

REF_DAYS = ('2026-11-26', '2026-12-01', '2026-12-08')
TEST_DAYS = ('2026-12-03', '2026-12-10', '2026-12-17')
ANCHOR = 167                          # 평일 새벽 기준값
LIN = dict(a=932.3, b=0.8927)         # 12/4~6 직선식 B(forecast/sets/2026-12-04_06/calibration.md)
DAY_WIN = (14 * 60, 18 * 60)          # 14:00 이상 18:00 미만
EVE_WIN = (19 * 60 + 30, 21 * 60 + 30)  # 19:30 이상 21:30 미만
MISSING, MIXED = 60, 30


def window_mean(s, off, win, kind):
    vals = []
    for m in range(win[0], win[1], 10):
        v = s.get(m)
        if v is None:
            continue
        base = V.BASE_WD[(m // 10) % 144]
        vals.append(v - off - base if kind == 'A' else (v - LIN['a']) / LIN['b'] - base)
    need = (win[1] - win[0]) // 10
    return (sum(vals) / len(vals)) if len(vals) >= need * 0.8 else None


def evening_excess(rt, day):
    """(A, B) 저녁 초과. 자료가 모자라면 None"""
    floor, _ = V.floor_of(rt, day)
    if floor is None:
        return None
    s = V.series(rt, day)
    out = []
    for kind in 'AB':
        d, e = window_mean(s, floor - ANCHOR, DAY_WIN, kind), window_mean(s, floor - ANCHOR, EVE_WIN, kind)
        if d is None or e is None:
            return None
        out.append(e - d)
    return tuple(out)


def judge(a, b):
    if a >= MISSING and b >= MISSING:
        return '빠져 있음'
    if a < MIXED and b < MIXED:
        return '섞여 있음'
    return '판단 보류'


def main():
    rt = V.clean(V.load_realtime(), True)[0]
    print('| 날짜 | 구분 | 저녁 초과 A | 저녁 초과 B |')
    print('|---|---|---|---|')
    ref = []
    for d in REF_DAYS:
        x = evening_excess(rt, d)
        print('| %s | 기준일(공연 없음) | %s | %s |' % (d, *(('%+.0f' % v) for v in x)) if x else '| %s | 기준일 | 자료 없음 | |' % d)
        if x:
            ref.append(x)
    if not ref:
        sys.exit('기준일 자료가 없어요')
    ra = sum(x[0] for x in ref) / len(ref)
    rb = sum(x[1] for x in ref) / len(ref)
    print('| 기준일 평균 | %d일 | %+.0f | %+.0f |' % (len(ref), ra, rb))
    print()
    for d in TEST_DAYS:
        x = evening_excess(rt, d)
        if not x:
            print('- %s(최현우 19:30): 아직 자료 없음' % d)
            continue
        a, b = x[0] - ra, x[1] - rb
        print('- %s(최현우 19:30): 저녁 초과 A %+.0f / B %+.0f → 공연 차(추정) A %+.0f대 / B %+.0f대 → %s' % (d, x[0], x[1], a, b, judge(a, b)))


if __name__ == '__main__':
    main()
