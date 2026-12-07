# 공연일 주차 예보

올림픽공원 공연 날, 본 주차장(동2·남2·북2문)이 언제 차고 언제 빠지는지 10분 단위로 예보하는 서비스예요.
예보는 공연 전에 고정해 파일 해시(SHA-256)를 공개하고, 공연이 끝나면 실시간 주차대수로 채점해 맞은 것과 틀린 것을 그대로 보여 줘요.

- 서비스: https://concert-parking-forecast.isohex.workers.dev/

## 무엇을 알려 주나
- 언제부터 붐비는지(2,000대 이상)와 최대 몇 대인지(80% 범위 포함)
- 공연이 끝나면 언제부터 빠지고, 30·60·90분 뒤 몇 대가 남는지
- 문별(동2·남2·북2문) 퇴장 비중과 빠지는 시간(2025년 공연일 기록 기준)
- 지금 실시간 값(입출차 기록 기준으로 환산)과, 예보 범위를 벗어났을 때의 안내
- 다른 주차장(남3·남4·서2·서1문)의 2025년 공연일 기록(실시간 값은 없음)
- 검증 기록: 고정 시각과 해시, 지표별 예보·실제·판정

## 첫 검증: 2026-11-27(금)~29(일)
- 기준 문서: `forecast/verification_plan.md` (첫 공연 전에 고정)
- 고정한 예보: `forecast/forecast_2026-11-27_29_v2.csv` (주 예보), v1은 참고
- 채점 스크립트: `analysis/verify.py`, 결과 파일: `forecast/verification_result_20261130.md`
- 결과(11/30 채점): 핵심 지표 11칸 중 맞음 9, 환산에 따라 다름 2, 틀림 0. 80% 범위 적중률(14~24시)은 A 52%·B 63%로 80%에 못 미쳤고, 사흘 모두 오후 예보가 실제보다 높았어요.
- 고정한 파일은 고치지 않고 그대로 둬요. 해시는 `forecast/verification_plan.md`와 화면의 검증 기록에 있어요.

## 12월 예보 (공연 전에 고정)
- 묶음
  - 12/4~6: 이승철·비
  - 12/12~13: 다비치·박지현
  - 12/18~20: DAY6·자우림·XIA
- 폴더 `forecast/sets/<묶음>/`: `schedule.json`(공연·가정과 근거), `forecast_v2.csv`·`.json`(11/27~29 v2와 같은 방법), `gates_v2.json`(문별 퇴장), `plan.md`·`plan.json`(검증 기준)
- 고친 판(v3, 2026-11-29 23:32 고정): 11/27~29 실측으로 고친 값을 `fixes_v3.json`에 적고 `forecast_v3.csv`·`.json`, `gates_v3.json`을 더했어요. 해시는 `plan.md` 변경 기록에 있어요. v3를 주 예보로, v2를 참고로 함께 채점해요.
  - 같은 가수의 2025년 기록이 없는 공연(이승철·비·박지현·자우림·XIA): 도착 곡선 50분·퇴장 10분 늦춤, 공연 차량 ×0.9
  - 토·일: 낮 바탕 −100대(11:00~14:50, 17:00까지 서서히 0)
  - 모든 날: 80% 범위 넓힘(재현 오차에 60대를 제곱해 더함)
  - 근거: `python3 analysis/fit_v3.py`(11/27~29 v2를 똑같이 다시 만든 뒤 고친 값을 넣어 실측과 비교, 이틀로 고르고 하루로 확인). 같은 사흘로 고른 값이라 다른 공연에서는 효과가 더 작을 수 있어요.
- 채점: `python3 analysis/verify_set.py forecast/sets/<묶음>` (`analysis/verify.py` 함수를 그대로 써요)

## 한계
- 예보는 2025년 입출차 기록으로 만든 추정이에요. 기록은 API 시간 초과로 242쪽 중 135쪽만 받은 상태에서 계산했어요.
- 실시간 주차대수는 거의 빈 새벽에도 입출차 기록보다 높게 나와요(장기 주차 차량의 출차 미기록으로 추정). 11월에는 약 900대 높았고, 12/1 11:20에 기관 값이 한 번에 601대 낮아진 뒤로는 약 330대 높아요. 그래서 두 방식(새벽 보정 A, 직선 보정 B)으로 환산해 채점하고, 두 결과가 다르면 ‘환산에 따라 다름’으로 판정해요.
  - 이렇게 한 번에 크게 바뀐 값은 채점에서 고정 규칙(계수기 변동 보정)으로 되돌려 계산해요.
- 실시간 값이 세 문 합계뿐이라 문별 퇴장 수치는 실측으로 검증하지 못해요.
- 공연 판매 수(KOPIS)는 연계기관 발권분 기준이라 실제 관객 수와 다를 수 있어요.
- 실시간 값은 자동으로 모으지만, 공연 일정 입력·예보 생성·채점은 아직 직접 실행해요.

## 폴더
| 폴더·파일 | 내용 |
|---|---|
| `analysis/` | 분석·예보·채점·화면 데이터 스크립트 (`analysis/README.md`) |
| `forecast/` | 고정한 예보와 검증 기준, 보정값·채점 결과 기록 |
| `realtime/` | 수집한 실시간 주차대수(5분 간격)와 기관 예상 이용률(1시간 간격) |
| `spatial/` | 출입문·공연장·주차 구역 위치, 문별 흐름, 다른 주차장 기록, 배경 지도 원본 (`spatial/README.md`) |
| `kopis/` | 공연예술통합전산망 정리본 |
| `link_all.json` | 차량·공연·날씨 연계 데이터(2025년) API 응답 원본 |
| `web/` | 화면(React·TypeScript·Vite·OpenLayers)과 Cloudflare Worker (`web/HANDOFF.md`) |
| `기획서/` | 기획서(Word)와 그림·문서를 만드는 코드 |

## 다시 만들기
- 서비스키는 저장소에 없어요. 키가 필요한 스크립트는 환경 변수로 받아요: `KEY_INOUT`(`fetch-inout.mjs`), `KEY_KOPIS`(`fetch-kopis.mjs`), `KEY_REALTIME`(`collect-realtime.mjs`, Worker)
- 원본 받기: `node fetch-inout.mjs`, `node fetch-kopis.mjs` (원본 `raw/`는 용량이 커서 올리지 않았어요. 받은 범위가 다르면 결과가 조금 달라질 수 있어요)
- 실시간 수집: `KEY_REALTIME=... node collect-realtime.mjs` (Mac에서 계속 돌릴 때는 키를 `web/.dev.vars`에 두고 `./collector-agent.sh install`)
- 실시간 기록 내려받기: Worker가 5분마다 D1에 남긴 값(2026-11-27 14:50부터)을 `realtime/parking.csv`와 같은 열의 CSV로 받아요. 한국 날짜로 한 번에 10일까지예요.
  - 예: `curl 'https://concert-parking-forecast.isohex.workers.dev/api/history?from=2026-11-27&to=2026-11-30'`
  - 로컬 수집기보다 약 50초 늦게 받아서 칸마다 평균 3.6대 달라요(치우침 없음). 11/27~12/2 1,274칸 중 3칸은 시간 초과로 비었어요.
  - 11/27~29 채점에서 11/27 14:50 뒤 값을 이 기록으로 바꿔 다시 돌려도 판정은 하나도 바뀌지 않았어요.
- Python: 예보·분석 스크립트 일부는 numpy가 필요해요(채점·화면 데이터 스크립트는 표준 라이브러리만 써요).
- 화면 데이터: `python3 analysis/export_web.py`
- 배경 지도: `python3 analysis/build_basemap.py build`
- 채점: `python3 analysis/verify.py`, 화면용 결과: `python3 analysis/export_actual.py`(12월 묶음은 `--set forecast/sets/<묶음>`) 다음 `python3 analysis/export_web.py`
- 12월 예보: `PF_WORK=... python3 analysis/forecast_set.py forecast/sets/<묶음>` 다음 `python3 analysis/plan_set.py forecast/sets/<묶음>`
- 화면: `cd web && npm ci && npm run dev`, 배포: `npm run deploy`
- 다른 Cloudflare 계정에 배포할 때: D1 데이터베이스를 만들어 `web/wrangler.jsonc`의 `database_id`를 바꾸고 `web/migrations`를 적용한 뒤, `wrangler secret put KEY_REALTIME`으로 실시간 키를 넣어요.

## 자료와 출처
- 한국체육산업개발(주): 올림픽공원 주차장 입출차정보(전체구역), 차량·공연·날씨 연계 데이터, 실시간 주차현황, 주차장 예상 이용률 서비스, 안내도·주차 안내
- 예술경영지원센터: 공연예술통합전산망(KOPIS)
- © OpenStreetMap contributors (ODbL)
- 각 자료의 이용 조건은 제공처 안내를 따라요.

## 라이선스
- 코드: MIT (`LICENSE`)
- OpenStreetMap에서 만든 자료(`spatial/basemap_osm_raw.json`, `web/public/data/basemap.geojson`, 위치 자료 가운데 OSM에서 가져온 값)는 ODbL 1.0을 따라요.
