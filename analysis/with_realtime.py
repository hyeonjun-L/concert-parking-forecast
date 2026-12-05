#!/usr/bin/env python3
"""analysis/의 스크립트를 다른 실시간 자료 폴더로 돌려요.

verify.py는 고치지 않아요. 불러온 뒤 실시간 자료 폴더(RTDIR)만 바꾸고, 대상 스크립트를 그대로 실행해요.
대상 스크립트가 verify를 다시 불러도 같은 모듈이라 바뀐 폴더를 써요(verify_set.py, export_actual.py, export_web.py, woori_check.py).
verify.py 자체는 대상이 될 수 없어요(새 모듈로 실행돼 폴더가 바뀌지 않아요).

실행(프로젝트 폴더에서):
  python3 analysis/with_realtime.py 실시간폴더 analysis/스크립트.py [인자 …]
예:
  python3 analysis/with_realtime.py raw/d1/filled analysis/verify_set.py forecast/sets/2026-12-04_06 --save forecast/sets/2026-12-04_06/result.md
실시간폴더에는 parking.csv가 꼭 있어야 하고, kspo_forecast.csv(기관 예상 이용률)도 두세요.
"""
import os
import runpy
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import verify as V  # noqa: E402  (불러오기만 함)


def main():
    if len(sys.argv) < 3:
        sys.exit(__doc__)
    rtdir, script, args = os.path.abspath(sys.argv[1]), sys.argv[2], sys.argv[3:]
    if os.path.basename(script) == 'verify.py':
        sys.exit('verify.py는 대상이 될 수 없어요(새 모듈로 실행돼 폴더가 바뀌지 않아요). verify_set.py 등 verify를 불러 쓰는 스크립트를 넣어 주세요.')
    if not os.path.exists(os.path.join(rtdir, 'parking.csv')):
        sys.exit('parking.csv가 없어요: ' + rtdir)
    V.RTDIR = rtdir
    print('실시간 자료 폴더: ' + os.path.relpath(rtdir), file=sys.stderr)
    sys.argv = [script] + args
    runpy.run_path(script, run_name='__main__')


if __name__ == '__main__':
    main()
