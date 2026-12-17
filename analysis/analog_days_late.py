#!/usr/bin/env python3
# 연말 묶음(12/24~27, 12/31~1/3)용: 같은 가수의 2025년 올림픽공원 공연일을 입출차 기록에서 잰다.
# 방법은 analysis/analog_days.py와 같고(그 함수를 불러 씀), 결과만 다른 파일에 적어요.
# 실행: PF_WORK=~/work python3 analysis/analog_days_late.py [--force]
# 결과: spatial/analog_days_2025_late.json (이미 있으면 덮어쓰지 않음)
#
# - 받은 2025년 입출차 기록은 2025-12-07까지라 성시경(2025-12-25~28)·박진영·크러쉬·최현우는 잴 수 없어요.
# - 더보이즈 2025-08 공연 시작 시각: 차량·공연·날씨 연계 데이터의 공연 시간대가 시작 1시간 전부터 적혀 있는 것
#   (시작 시각을 아는 DAY6 2025-05-09·10, 다비치 2025-01-19로 확인)과 8/10 '오후 4시 예정' 보도로 정함.
#   8/10은 폭발물 허위 신고로 오후 6시에 시작해 그 시각으로 잼.
import os, sys, json, argparse, datetime as dt
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import analog_days as AD   # noqa: E402  (불러 쓰기만 함)
from core import *         # noqa: E402,F401,F403

ANALOGS = [
    dict(artist='THE BOYZ', show='THE BOYZ〈THE BLAZE〉WORLD TOUR in SEOUL', hall='KSPO DOME',
         starts={'2025-08-08': '19:00', '2025-08-09': '17:00', '2025-08-10': '18:00'},
         start_source=['차량·공연·날씨 연계 데이터 공연 시간대(8/8 18시~, 8/9 16시~, 8/10 15시~)가 시작 1시간 전부터 적힘(DAY6 2025-05-09·10, 다비치 2025-01-19로 확인)',
                       '8/10 오후 4시 예정 → 폭발물 허위 신고로 오후 6시 시작: https://www.wikitree.co.kr/articles/1072196 , https://kpopjuice.com/en/article/cade483a14a3329c8e58b0addf20f2b1'],
         note='KSPO DOME 3회. 8/9·10은 핸드볼경기장(10CM)·올림픽홀(강다니엘) 공연이 같은 날 있어 공연 차량이 섞임. 8/10은 시작이 2시간 늦어진 날'),
]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--force', action='store_true')
    a = ap.parse_args()
    out = os.path.join(PROJ, 'spatial', 'analog_days_2025_late.json')
    if os.path.exists(out) and not a.force:
        sys.exit('이미 있어요: %s (--force로 덮어씀)' % os.path.relpath(out, PROJ))
    K = AD.kopis()
    res = []
    for A in ANALOGS:
        rows = []
        for s, st in sorted(A['starts'].items()):
            r = AD.measure(s, hm(st))
            if r is None:
                rows.append(dict(date=s, note='입출차 기록이 없거나 쓸 수 없는 날'))
                continue
            k = K.get(s, {})
            own = sum(v for h, v in k.items() if h.startswith(A['hall']))
            tot = sum(k.values())
            r.update(kopis_hall_tickets=own, kopis_all_tickets=tot, kopis_other_halls={h: v for h, v in k.items() if not h.startswith(A['hall'])},
                     cars_per_100_hall=round(100 * r['event_cars'] / own, 1) if own else None,
                     cars_per_100_all=round(100 * r['event_cars'] / tot, 1) if tot else None)
            rows.append(r)
        ok = [r for r in rows if 'event_cars' in r]
        med = lambda key: float(np.median([r[key] for r in ok if r.get(key) is not None])) if ok else None
        res.append(dict(artist=A['artist'], show=A['show'], hall=A['hall'], start_source=A['start_source'], note=A['note'], days=rows,
                        summary=dict(days=len(ok), gap_min_median=med('gap_min'), event_cars_median=med('event_cars'),
                                     cars_per_100_hall_median=med('cars_per_100_hall'), cars_per_100_all_median=med('cars_per_100_all'))))
    doc = dict(title='같은 가수의 2025년 올림픽공원 공연일(연말 묶음용): 공연 차량과 퇴장 시각(입출차 기록)',
               created_at_kst=(dt.datetime.utcnow() + dt.timedelta(hours=9)).strftime('%Y-%m-%dT%H:%M:%S+09:00'),
               method='analysis/analog_days.py와 같음(spatial/analog_days_2025.json의 method 참고)',
               not_measurable='2025년 입출차 기록이 2025-12-07까지라 성시경(2025-12-25~28 KSPO DOME)은 잴 수 없음. 박진영·크러쉬·최현우는 2025년 기록 기간에 올림픽공원 공연이 없음',
               artists=res)
    json.dump(doc, open(out, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    for A in res:
        print('==', A['artist'], A['hall'], A['summary'])
        for r in A['days']:
            print('  ', {k: r.get(k) for k in ('date', 'dow', 'start', 'exit_start', 'gap_min', 'peak_cars', 'peak_time', 'event_cars', 'kopis_hall_tickets', 'kopis_all_tickets', 'cars_per_100_hall', 'cars_per_100_all', 'note')})
    print('저장:', os.path.relpath(out, PROJ))


if __name__ == '__main__':
    main()
