# 분석 스크립트 (공연일 주차 예보)

2025년 입출차 기록으로 본 주차장(동2·남2·북2문) 주차대수를 복원하고, 2026-11-27~29 예보를 만드는 스크립트입니다.
서비스키는 쓰지 않습니다. 폴더에 이미 받아 둔 파일만 읽습니다.

## 준비
- Python 3.10 이상, numpy (`python3 -m pip install numpy`)
- 입력: `raw/inout_p*.json`(fetch-inout.mjs로 받은 것), `link_all.json`, `realtime/parking.csv`
- 중간 결과는 `raw/_work/`에 쌓입니다(`raw/`는 .gitignore에 있음). 다른 곳에 두려면 `PF_WORK=/경로`.

## 실행
```
sh analysis/run_all.sh v2
```
`forecast/`에 이미 있는 판(v1)은 덮어쓰지 않습니다. v1과 같은 환산식을 쓰려면 `RT_UNTIL=2026-11-26T11:40`을 앞에 붙입니다.

## 순서와 역할
| 순서 | 파일 | 하는 일 |
|---|---|---|
| 1 | build.py | 원본 쪽(JSON)을 배열로 변환. 이미 바꾼 쪽은 건너뜀 |
| 2 | daily.py | 10분 단위 주차대수 복원. 1~9월은 받은 비율로 환산, 10~12월은 온전한 날만 표시 |
| 3 | events2.py | 연계 데이터의 시간별 관객 합계에서 공연별 관객 수 추정 |
| 4 | model1.py | 행사 없는 평일 기준 곡선, 주말 바닥선, 공연일별 최대·퇴장 시각 |
| 5 | shape.py | 공연 차량의 표준 도착·퇴장 곡선(나훈아 3일, 태연, god) |
| 6 | decomp.py | 평일 저녁 공연일을 기준선+공연 차량으로 재현 |
| 7 | decomp2.py | 주말에서 공연 차량을 떼어 낸 바탕 곡선, 재현 오차 |
| 8 | forecast.py | 예보 계산, 실시간 값 환산식 맞춤 |
| 9 | write_fc.py | 예보 JSON·CSV 저장 |

공통 모듈: `lib.py`(경로·날짜·공연 표), `core.py`(공연 차량 떼어 내기, 표준 곡선).
확인용: `rt.py`(실시간 값과 평일 기준선 비교), `check1.py`·`check2.py`(자료 구조 점검), `evtable.py`·`evtable2.py`·`flows.py`(공연일 표).
`explore/`: 초기 탐색 스크립트. 프로젝트 폴더에서 `python3 analysis/explore/gonogo.py`처럼 실행.

## 사람이 정한 값(자료에서 자동으로 나오지 않는 것)
- `forecast.py`의 `YP`, `DD`: 공연 차량 수(조용필 1,200대 [850~1,500], 다이나믹 듀오 300대 [150~420])와 공연 시작·퇴장 시작 시각
- `core.py`의 `GEN`, `TROT`, `OVR`: 공연 분류와 관객 수 보정(god 15,000명 등은 가정)
- `decomp.py`, `decomp2.py`의 날짜 목록: 근거로 쓴 공연일. 자료를 더 받으면 직접 추가해야 함
- 월별 전체 건수(`NT`): ID 범위로 잡은 값. 5~9월은 근사

## 한계
- 입출차 기록 135/242쪽 기준으로 만든 값입니다. 쪽을 더 받으면 숫자가 조금 달라집니다.
- 주말 바탕은 1월을 뺀 토 9일, 일 7일 평균이라 날마다 ±300대쯤 차이가 있습니다.

## 공간 분석
- `gateflow.py`: 공연일 문별(동2·남2·북2) 퇴장 비중과 빠지는 시간 → `spatial/gate_flows_2025.json`, 이번 주말 문별 퇴장 예보
- `gate_venue.py`: 문별 흐름에 KOPIS 공연장별 판매 수를 붙인 결과 → `spatial/gate_venue_2025.json`
- `other_lots.py`: 다른 주차장(남3문·남4문·서2문·서1문)의 공연일 기록 → `spatial/other_lots_2025.json`. 이미 있으면 덮어쓰지 않음(`--force`)
- `export_actual.py`: 채점 결과를 화면용 파일로 내보냄 → `web/public/data/actual-<묶음>.json`(첫 묶음은 그대로, 12월 묶음은 `--set forecast/sets/<묶음>`). verify.py 함수를 그대로 불러 같은 계산을 하고, 퇴장 창 끝까지 자료가 모인 날만 판정을 채움. 그래프용 환산 B 10분 값·요약(`series_b`·`summary_b`)도 같이 둠. 다음에 `export_web.py`를 돌리면 meta·verification에 합쳐짐. `--out`으로 다른 곳에 시험 출력
- `export_web.py`: 화면 데이터. 첫 묶음과 `forecast/sets/`의 묶음을 모두 내보내고 `meta.sets`(날짜순)와 `meta.default_set`을 적음. 옛 칸 `meta.forecasts`는 첫 묶음만 둠
- `build_basemap.py`: 지도 배경. OpenStreetMap 도형을 Overpass API로 한 번 받아(`spatial/basemap_osm_raw.json`) 지도 범위로 자르고 단순화해 `web/public/data/basemap.geojson`을 만듭니다. 표준 라이브러리만 씁니다. `python3 analysis/build_basemap.py`(받기+정리), `build`(받아 둔 원본으로 정리만, 네트워크 없음), `fetch --force`(다시 받기)

## 12월 묶음 (forecast/sets/)
- `analog_days.py`: 같은 가수의 2025년 올림픽공원 공연일(DAY6 2025-05 6회, 다비치 2025-01 2회)을 입출차 기록에서 찾아 퇴장 시작과 공연 차량을 잼 → `spatial/analog_days_2025.json`. 예보 근거 날과 같은 방법. 이미 있으면 덮어쓰지 않음(`--force`)
- `forecast_set.py`: `forecast/sets/<묶음>/schedule.json`으로 예보(CSV·JSON)와 문별 퇴장(`gates_v2.json`)을 만듦. 계산은 `forecast.py`·`write_fc.py`(v2)와 같고, 11/27~29 v2 입력으로 돌리면 v2 CSV의 base·event·mid·lo80·hi80이 363줄 모두 같게 나옴. `--version v3`는 schedule.json의 `v3` 고침을 더함. 있으면 덮어쓰지 않음 v3는 같은 폴더의 `fixes_v3.json`(공연별 도착·퇴장 늦춤과 공연 차량 배율, 요일형별 바탕 구간 조정, 범위에 더할 오차)을 읽어 만들어요. 고정한 `schedule.json`은 고치지 않아요.
- `fit_v3.py`: v3 고침의 근거. 11/27~29 v2를 `forecast_set.py`와 같은 계산으로 똑같이 다시 만들고(고정 CSV와 한 칸도 다르지 않은지 확인), 고침을 넣었을 때 실측(환산 A·B)과의 오차·80% 범위 적중률·지표를 보고, 이틀로 고르고 남은 하루로 확인해요. `PF_WORK=~/work python3 analysis/fit_v3.py`
- `plan_set.py`: 묶음 검증 기준(`plan.json`·`plan.md`)을 만듦. 창 규칙으로 11/27~29 창(25:00·23:30·22:30, 17~21시·16~20시)이 그대로 나옴. 첫 공연 전에 새 판을 고정하면 `--add v3`로 변경 기록에 덧붙임
- `verify_set.py`: 묶음 채점. `verify.py` 함수를 그대로 불러 날짜·시각 값과 예보 경로만 바꿈. 11/27~29에 돌리면 `verify.py`와 결과가 같음

## 검증 (2026-11-27~29)
- `verify.py`: 주말 예보를 실시간 값과 맞춰 채점합니다. 기준은 `forecast/verification_plan.md`입니다.
- 표준 라이브러리만 써서 numpy 없이 `python3 analysis/verify.py`로 돌아갑니다. 결과 저장은 `--save 경로.md`(같은 이름이 있으면 저장하지 않음).
