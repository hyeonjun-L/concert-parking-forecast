# 공연일 주차 예보

올림픽공원 공연 날, 본 주차장(동2·남2·북2문)이 언제 차고 언제 빠지는지 10분 단위로 예보하는 서비스예요.
예보는 공연 전에 고정하고(파일 SHA-256 공개), 공연이 끝나면 기관 실시간 주차대수로 채점해서 맞은 것과 틀린 것을 그대로 보여 줘요.

- 서비스: https://concert-parking-forecast.isohex.workers.dev/
- 한국체육산업개발(주) 2026 공공데이터 활용 경진대회 출품작이며, 기관의 공식 서비스가 아니에요.

## 무엇을 알려 주나
- 언제부터 붐비는지(2,000대 이상)와 최대 몇 대인지(80% 범위 포함)
- 공연이 끝나면 언제부터 빠지고, 30·60·90분 뒤 몇 대가 남는지
- 문별(동2·남2·북2문) 퇴장 비중과 빠지는 시간(2025년 공연일 기록)
- 지금 실시간 값(입출차 기록 기준으로 환산)과, 예보 범위를 벗어났을 때의 안내
- 다른 주차장(남3·남4·서2·서1문)의 작년 공연일 기록
- 검증 기록: 고정 시각과 해시, 지표별 예보·실제·판정

## 첫 검증: 2026-11-27(금)~29(일)
- 기준 문서: `forecast/verification_plan.md` (첫 공연 전에 고정)
- 고정한 예보: `forecast/forecast_2026-11-27_29_v2.csv` (주 예보), v1은 참고
- 채점 스크립트: `analysis/verify.py`. 결과는 `forecast/verification_result_20261130.md`로 저장해요.
- 고정 파일은 고치지 않아요. 해시는 `forecast/verification_plan.md`와 화면의 검증 기록에 있어요.

## 12월 예보 (공연 전에 고정)
- 묶음: 12/4~6(이승철·비), 12/12~13(다비치·박지현), 12/18~20(DAY6·자우림·XIA)
- 폴더 `forecast/sets/<묶음>/`: `schedule.json`(공연·가정과 근거), `forecast_v2.csv`·`.json`(11/27~29 v2와 같은 방법), `gates_v2.json`(문별 퇴장), `plan.md`·`plan.json`(검증 기준)
- 고친 판(v3, 2026-11-29 23:32 고정): 11/27~29 실측으로 고친 값을 `fixes_v3.json`에 적고 `forecast_v3.csv`·`.json`, `gates_v3.json`을 더했어요. `plan.md` 변경 기록에 해시가 있어요. 주 예보는 v3, v2는 참고로 함께 채점해요.
  - 같은 가수의 2025년 기록이 없는 공연: 도착 곡선 50분·퇴장 10분 늦춤, 공연 차량 ×0.9
  - 모든 공연일: 토·일 낮 바탕 −100대(11:00~14:50, 17:00까지 서서히 0), 범위에 60대 더함
  - 근거: `python3 analysis/fit_v3.py`(11/27~29 v2를 똑같이 다시 만든 뒤 고친 값을 넣어 실측과 비교, 이틀로 고르고 하루로 확인)
- 채점: `python3 analysis/verify_set.py forecast/sets/<묶음>` (`analysis/verify.py` 함수를 그대로 써요)

## 폴더
| 폴더 | 내용 |
|---|---|
| `analysis/` | 분석·예보·채점·화면 데이터 스크립트 (`analysis/README.md`) |
| `forecast/` | 고정한 예보와 검증 기준, 보정값 기록 |
| `realtime/` | 수집한 실시간 주차대수(5분 간격)와 기관 예상 이용률(1시간 간격) |
| `spatial/` | 출입문·공연장·주차 구역 위치, 문별 흐름, 다른 주차장 기록, 배경 지도 원본 (`spatial/README.md`) |
| `kopis/` | 공연예술통합전산망 정리본 |
| `web/` | 화면(React·TypeScript·Vite·OpenLayers)과 Cloudflare Worker (`web/HANDOFF.md`) |
| `기획서/` | 기획서 초안과 그림 만드는 코드 |

## 다시 만들기
- 서비스키는 저장소에 없어요. 필요한 스크립트는 환경 변수로 받아요: `KEY_INOUT`, `KEY_LINK`, `KEY_PERF`, `KEY_RENT`, `KEY_KOPIS`, `KEY_REALTIME`
- 원본 받기: `node fetch-inout.mjs`, `node fetch-kopis.mjs` (받은 원본 `raw/`는 용량이 커서 올리지 않아요)
- 실시간 수집: `KEY_REALTIME=... node collect-realtime.mjs`
- 화면 데이터: `python3 analysis/export_web.py` (표준 라이브러리만 써요)
- 배경 지도: `python3 analysis/build_basemap.py build`
- 채점: `python3 analysis/verify.py`, 화면용 결과: `python3 analysis/export_actual.py`(12월 묶음은 `--set forecast/sets/<묶음>`) 다음 `python3 analysis/export_web.py`
- 12월 예보: `PF_WORK=... python3 analysis/forecast_set.py forecast/sets/<묶음>` 다음 `python3 analysis/plan_set.py forecast/sets/<묶음>`
- 화면: `cd web && npm ci && npm run dev`, 배포는 `npm run deploy` (Cloudflare 계정 필요. 실시간 키는 `wrangler secret put KEY_REALTIME`)

## 자료와 출처
- 한국체육산업개발(주): 올림픽공원 주차장 입출차정보(전체구역), 차량·공연·날씨 연계 데이터, 실시간 주차현황, 주차장 예상 이용률 서비스, 안내도·주차 안내
- 예술경영지원센터: 공연예술통합전산망(KOPIS)
- © OpenStreetMap contributors (ODbL)
- 각 자료의 이용 조건은 제공처 안내를 따라요.

## 라이선스
- 코드: MIT (`LICENSE`)
- OpenStreetMap에서 만든 자료(`spatial/basemap_osm_raw.json`, `web/public/data/basemap.geojson`, 위치 자료 가운데 OSM에서 가져온 값)는 ODbL 1.0을 따라요.
