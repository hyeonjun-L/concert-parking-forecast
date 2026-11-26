#!/bin/sh
# 프로젝트 폴더 어디서든: sh analysis/run_all.sh [판 이름]
# 예보 파일은 이미 있으면 덮어쓰지 않습니다. 새로 만들 때는 판 이름을 주세요(예: v2).
set -e
cd "$(dirname "$0")"
python3 build.py      # raw/inout_p*.json -> 분석용 배열
python3 daily.py      # 10분 단위 주차대수 복원
python3 events2.py    # 공연별 관객 수 추정(연계 데이터)
python3 model1.py     # 평일·주말 기준 곡선, 공연일 표
python3 shape.py      # 표준 도착·퇴장 곡선
python3 decomp.py     # 평일 저녁 공연일 재현
python3 decomp2.py    # 주말 바탕 곡선, 주말 재현
FC_VER="${1:-v1}" python3 forecast.py   # 11/27~29 예보 계산(판별 공연 차량 수는 forecast.py의 PARAM)
python3 write_fc.py "${1:-v1}"   # forecast/ 에 JSON·CSV 저장
