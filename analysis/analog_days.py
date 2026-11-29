# 같은 가수의 2025년 올림픽공원 공연일을 입출차 기록에서 찾아 공연 차량과 퇴장 시각을 잰다
# 실행: PF_WORK=~/work python3 analysis/analog_days.py [--force]
# 결과: spatial/analog_days_2025.json (이미 있으면 덮어쓰지 않음)
#
# - 공연 차량과 퇴장 시작은 예보 v1·v2의 근거 날(analysis/decomp.py, decomp2.py)과 같은 방법으로 잰다.
#   평일: 퇴장 물결에서 같은 달 앞뒤(±1개월) 공연 없는 평일의 같은 시간 출차를 뺌(core.wave net_bg)
#   주말: 퇴장 물결에서 공연 없는 주말(2025-02-22·23)의 같은 시간 출차를 뺌(decomp2.bgcurve와 같음)
# - 같은 날 다른 공연장 공연도 있으면 공연 차량에 섞여 있다. 그래서 100장당 대수를 두 가지로 적는다:
#   그 가수 공연장 판매로만 나눈 값(위 끝), 그날 올림픽공원 전체 판매로 나눈 값(아래 끝).
# - 판매 수: kopis/olympicpark_daily.csv (KOPIS 공연 시설별 통계, 연계기관 발권분 기준)
import os, sys, csv, json, argparse, datetime as dt
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from core import *   # noqa: E402,F401,F403

ANALOGS = [
    dict(artist='DAY6', show='DAY6 3RD WORLD TOUR〈FOREVER YOUNG〉FINALE in SEOUL', hall='KSPO DOME',
         starts={'2025-05-09': '19:00', '2025-05-10': '18:00', '2025-05-11': '17:00',
                 '2025-05-16': '19:00', '2025-05-17': '18:00', '2025-05-18': '17:00'},
         start_source=['예매 안내(금 오후 7시, 토 오후 6시, 일 오후 5시): https://fanplus.co.kr/community/day6/103792537',
                       'JYP 공지(5/18 17:00): https://www.jypfans.com/community/day6/notice/3468'],
         note='360도 무대, 6회 모두 매진(회당 약 16,000명, 기사). 세계일보 공연 후기: 4시간에 걸쳐 33곡'),
    dict(artist='다비치', show='2025 DAVICHI CONCERT 〈A Stitch in Time〉', hall='KSPO DOME',
         starts={'2025-01-18': '18:00', '2025-01-19': '17:00'},
         start_source=['공연 정보(토 오후 6시, 일 오후 5시, 공연시간 120분): https://namu.moe/w/A%20Stitch%20in%20Time'],
         listed_running_min=120, note='한쪽 무대. 같은 날 핸드볼경기장·올림픽홀 공연도 있음'),
]
BGREF = ['2025-02-22', '2025-02-23']   # decomp2.py와 같은 공연 없는 주말


def kopis():
    K = {}
    for r in csv.DictReader(open(os.path.join(PROJ, 'kopis', 'olympicpark_daily.csv'), encoding='utf-8')):
        if int(r['prfdtcnt']) > 0:
            K.setdefault(r['date'], {})[r['hall'].split('(')[0].strip()] = int(r['totnmrs'])
    return K


def weekend_bg(X):
    ns = []
    for s in BGREF:
        a, b = stays(doy(s), X - 10, X + 130)
        ns.append(len(a) / f[int(s[5:7])])
    return float(np.mean(ns))


def measure(s, S):
    d = doy(s)
    if not okday(d):
        return None
    P, X = findX(d)
    m = int(s[5:7])
    we = is_we(d)
    if not we and m not in BD:
        BD[m] = basedays([k for k in (m - 1, m, m + 1) if 1 <= k <= 12])
    w = wave(d, X, not we)
    bg = weekend_bg(X) if we else w['bg']
    N = w['n'] - bg
    c = series(d)
    return dict(date=s, dow=WD[wd(s)], start=tt(S), exit_start=tt(X), gap_min=int(X - S), peak_time=tt(P),
                peak_cars=int(round(float(c[(P - T0) // 10]))), wave_cars=int(round(w['n'])), background=int(round(bg)),
                event_cars=int(round(N)), sample_share=round(float(f[m]), 3), sampled_records=int(round(w['n'] * f[m])),
                background_rule='공연 없는 주말 2025-02-22·23' if we else '공연 없는 평일 %d일(같은 달 ±1개월)' % len(BD[m]))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--force', action='store_true', help='이미 있는 결과를 덮어씀')
    a = ap.parse_args()
    out = os.path.join(PROJ, 'spatial', 'analog_days_2025.json')
    if os.path.exists(out) and not a.force:
        sys.exit('이미 있어요: %s (--force로 덮어씀)' % os.path.relpath(out, PROJ))
    K = kopis()
    EVD = events()
    res = []
    for A in ANALOGS:
        rows = []
        for s, st in sorted(A['starts'].items()):
            r = measure(s, hm(st))
            if r is None:
                rows.append(dict(date=s, note='입출차 기록이 없거나 쓸 수 없는 날'))
                continue
            k = K.get(s, {})
            own = sum(v for h, v in k.items() if h.startswith(A['hall']))
            tot = sum(k.values())
            r.update(kopis_hall_tickets=own, kopis_all_tickets=tot, kopis_other_halls={h: v for h, v in k.items() if not h.startswith(A['hall'])},
                     cars_per_100_hall=round(100 * r['event_cars'] / own, 1) if own else None,
                     cars_per_100_all=round(100 * r['event_cars'] / tot, 1) if tot else None,
                     link_events=sorted({n.strip() for h, (names, _) in EVD.get(s, {}).items() for n in names.split(', ') if n.strip()}))
            rows.append(r)
        ok = [r for r in rows if 'event_cars' in r]
        med = lambda k: float(np.median([r[k] for r in ok if r.get(k) is not None])) if ok else None
        res.append(dict(artist=A['artist'], show=A['show'], hall=A['hall'], start_source=A['start_source'], note=A['note'],
                        listed_running_min=A.get('listed_running_min'), days=rows,
                        summary=dict(days=len(ok), gap_min_median=med('gap_min'), event_cars_median=med('event_cars'),
                                     cars_per_100_hall_median=med('cars_per_100_hall'), cars_per_100_all_median=med('cars_per_100_all'),
                                     cars_per_100_range=[min(r['cars_per_100_all'] for r in ok), max(r['cars_per_100_hall'] for r in ok)] if ok else None)))
    doc = dict(title='같은 가수의 2025년 올림픽공원 공연일: 공연 차량과 퇴장 시각(입출차 기록)',
               created_at_kst=(dt.datetime.utcnow() + dt.timedelta(hours=9)).strftime('%Y-%m-%dT%H:%M:%S+09:00'),
               method=['퇴장 시작: 공연일마다 퇴장이 가장 가파른 60분의 시작(core.findX, 예보 근거 날과 같음). gap_min = 퇴장 시작 − 공연 시작',
                       '공연 차량: 퇴장 시작 10분 전~130분 뒤에 나간 본 주차장 차 중 30분 이상 머문 차에서 평소 같은 시간에 나가는 차를 뺀 값',
                       '받은 입출차 자료가 그달 전체의 일부(sample_share)라 대수는 받은 비율로 나눠 환산',
                       '같은 날 다른 공연장 공연의 차도 섞여 있어 100장당 대수는 그 공연장 판매 기준(위 끝)과 전체 판매 기준(아래 끝)을 함께 적음'],
               sources=['입출차: 한국체육산업개발 올림픽공원 주차장 입출차정보 2025년(예보 v1·v2와 같은 자료)',
                        '판매: kopis/olympicpark_daily.csv', '공연명: 차량·공연·날씨 연계 데이터(link_all.json)'],
               artists=res)
    json.dump(doc, open(out, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    for A in res:
        print('==', A['artist'], A['hall'], A['summary'])
        for r in A['days']:
            if 'event_cars' in r:
                print('  %s(%s) 시작 %s 퇴장 %s(+%d분) 최대 %s대@%s 공연 차량 %d대 | 판매 %s %d / 전체 %d → 100장당 %.1f~%.1f | 표본 %d건(%.0f%%)' % (
                    r['date'], r['dow'], r['start'], r['exit_start'], r['gap_min'], format(r['peak_cars'], ','), r['peak_time'], r['event_cars'],
                    A['hall'], r['kopis_hall_tickets'], r['kopis_all_tickets'], r['cars_per_100_all'], r['cars_per_100_hall'],
                    r['sampled_records'], 100 * r['sample_share']))
            else:
                print('  ', r)
    print('저장:', os.path.relpath(out, PROJ))


if __name__ == '__main__':
    main()
