#!/usr/bin/env python3
"""Mac 수집기 기록(realtime/parking.csv)의 빈 칸을 Worker 기록(D1)으로 채운 사본을 만들어요.

D1 기록은 /api/history로 받은 CSV예요(realtime/parking.csv와 같은 열).
규칙(2026-12-05 정함, 12/4~6 채점 전)
- 5분 칸마다 Mac 성공 값이 있으면 그 값을 그대로 써요.
- Mac 성공 값이 없는 칸만 D1 성공 값으로 채우고, 그 줄의 note에 'D1로 채움'을 적어요.
- 둘 다 없는 칸은 비워 둬요.
- realtime/의 원본은 고치지 않아요. 결과는 출력 폴더에 parking.csv로 쓰고, 기관 예상 이용률(kspo_forecast.csv)은 그대로 복사해요.

실행(프로젝트 폴더에서):
  python3 analysis/fill_realtime.py 출력폴더 realtime/parking.csv D1파일.csv [D1파일 ...]
그다음 python3 analysis/with_realtime.py 출력폴더 analysis/verify_set.py … 처럼 이 폴더를 실시간 자료로 써서 돌려요.
표준 라이브러리만 써요.
"""
import csv
import datetime as dt
import hashlib
import os
import shutil
import sys

COLS = ['slot_kst', 'fetched_at_kst', 'parking_sum', 'ok', 'http_status', 'elapsed_ms', 'attempts', 'note']
STEP = dt.timedelta(minutes=5)


def sha(path):
    with open(path, 'rb') as f:
        return hashlib.sha256(f.read()).hexdigest()


def read(path):
    with open(path, encoding='utf-8', newline='') as f:
        r = csv.DictReader(f)
        if r.fieldnames != COLS:
            sys.exit('열이 realtime/parking.csv와 달라요: %s (%s)' % (path, r.fieldnames))
        return list(r)


def ok(r):
    return r['ok'] == '1' and (r['parking_sum'] or '').strip() != ''


def runs(slots):
    """['2026-12-03T00:15:00+09:00', …] → [(시작, 끝, 칸 수)] 이어진 구간"""
    out = []
    for s in sorted(slots):
        t = dt.datetime.fromisoformat(s[:19])
        if out and t - out[-1][1] == STEP:
            out[-1] = (out[-1][0], t, out[-1][2] + 1)
        else:
            out.append((t, t, 1))
    return out


def main():
    if len(sys.argv) < 4:
        sys.exit(__doc__)
    out_dir, mac_path, d1_paths = sys.argv[1], sys.argv[2], sys.argv[3:]
    mac = read(mac_path)
    mac_ok = {r['slot_kst'] for r in mac if ok(r)}
    fill = {}
    for p in d1_paths:
        for r in read(p):
            if ok(r) and r['slot_kst'] not in mac_ok:
                fill[r['slot_kst']] = dict(r, note='D1로 채움')   # 같은 칸이 여러 번이면 뒤의 값
    rows = sorted(mac + list(fill.values()), key=lambda r: (r['slot_kst'], r['fetched_at_kst']))
    os.makedirs(out_dir, exist_ok=True)
    dst = os.path.join(out_dir, 'parking.csv')
    with open(dst, 'w', encoding='utf-8', newline='') as f:
        w = csv.DictWriter(f, fieldnames=COLS, lineterminator='\n')
        w.writeheader()
        w.writerows(rows)
    kspo = os.path.join(os.path.dirname(os.path.abspath(mac_path)), 'kspo_forecast.csv')
    if os.path.exists(kspo):
        shutil.copyfile(kspo, os.path.join(out_dir, 'kspo_forecast.csv'))

    print('입력')
    print('- Mac: %s (%d줄, sha256 %s)' % (mac_path, len(mac), sha(mac_path)))
    for p in d1_paths:
        print('- D1: %s (%d줄, sha256 %s)' % (p, len(read(p)), sha(p)))
    print('D1로 채운 칸: %d' % len(fill))
    for a, b, n in runs(fill):
        print('- %s ~ %s (%d칸)' % (a.strftime('%m-%d %H:%M'), b.strftime('%m-%d %H:%M'), n))
    all_ok = sorted(dt.datetime.fromisoformat(s[:19]) for s in (mac_ok | set(fill)))
    t, holes = all_ok[0], []
    have = set(all_ok)
    while t <= all_ok[-1]:
        if t not in have:
            holes.append(t.strftime('%Y-%m-%dT%H:%M:00+09:00'))
        t += STEP
    print('둘 다 없는 칸(처음~끝 사이): %d' % len(holes))
    for a, b, n in runs(holes):
        print('- %s ~ %s (%d칸)' % (a.strftime('%m-%d %H:%M'), b.strftime('%m-%d %H:%M'), n))
    print('출력: %s (%d줄, sha256 %s)' % (dst, len(rows), sha(dst)))


if __name__ == '__main__':
    main()
