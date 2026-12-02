# 화면 개발 인수인계 (공연일 주차 예보)

## 목표와 마감
- 한 화면짜리 반응형 웹이에요. 11/30(월)에 공개하고, 기획서에 주소를 적어 12/1(화) 18:00 전에 제출해요.
- 수상하면 원천 소스를 제공하고 2028년까지 운영해야 해요. 그래서 구조는 단순하고 운영비가 거의 들지 않게 만들어요.
- 스택: React + TypeScript + Vite + OpenLayers, 배포는 Cloudflare예요.

## 먼저 읽을 것
1. 저장소 맨 위 `CLAUDE.md`: 고정 파일, 수집기, 키 규칙
2. `web/design/implementation-memo-D.md`: 토큰, 배치, 컴포넌트, 그래프, 지도, 상태, 접근성, 문구
3. `web/design/canvas/*.dc.html`: D안 아트보드 원본이에요. 정확한 크기, 색, 간격, 문구가 inline style로 들어 있어요(설명은 `web/design/README.md`).
4. `web/public/data/*.json`: 화면용 데이터(아래 "데이터")

## 지킬 것
- **고정 파일은 읽기만:** `forecast/`, `analysis/verify.py`, `realtime/`는 고치지 않아요. 화면 작업은 `web/` 안에서만 해요.
- **수집기 보호:** `pkill node`, `killall node`는 쓰지 않아요.
- **숫자는 데이터에서만:** 화면 코드에 숫자를 적지 않아요. 숫자가 더 필요하면 `analysis/export_web.py`를 고쳐 다시 만들어요(실행: `python3 analysis/export_web.py`). 문구는 구현 메모 8·10절과 `other-lots.json`의 `copy`를 그대로 써요.
- **키는 파일에 쓰지 않기:** 실시간 apiKey는 `wrangler secret put KEY_REALTIME`으로 넣고, 로컬에서는 `.dev.vars`(git에서 빠져 있음)에 둬요.
- **출처와 안내:** 지도에 "© OpenStreetMap contributors", KOPIS 안내(연계기관 발권분), 출품작 안내(기관 공식 서비스가 아님)를 보여요. 문구는 `meta.json`의 `notices`(자료와 한계 목록)와 `entry_notice`(맨 아래 출품작 안내)예요.
- **기관처럼 보이지 않게:** 기관 로고나 누리집 모양을 쓰지 않아요.
- **배경 지도:** OSM 타일은 쓰지 않아요. `basemap.geojson`을 벡터 레이어로 그려요(구현 메모 5절·5-1). 이 파일은 `analysis/build_basemap.py`로 만들었으니 직접 고치지 않아요. 바꿀 게 있으면 사용자에게 알려 주세요.

## 데이터 (`web/public/data/`. `basemap.geojson`은 `analysis/build_basemap.py`, 나머지는 `analysis/export_web.py`가 만듦)
| 파일 | 내용 |
|---|---|
| `meta.json` | 서비스 이름·설명, `sets`(모든 예보 묶음, 날짜순)와 `default_set`(아래 '여러 묶음'), `forecasts`(옛 칸: 첫 묶음 하나만. `sets`로 바꾸면 없애요), `venues`(기관 주차 안내 7곳, `featured` 4곳. 화면용 `display_name`·`zone_label`·`gate_order_label`), `realtime`(환산 설명·새벽 기준값, 환산 B 직선식 `conversion_b`, 어긋남 안내 `deviation`), `notices`, `entry_notice`, `sources`, `repo` |
| `forecast-<묶음>.json` | 묶음마다 하나(예: `forecast-2026-11-27_29.json`, `forecast-2026-12-04_06.json`). `label`(묶음 이름), `days[]`: `date`, `label`, `day_type`(평일/토/일·휴일), `performances[]`, `series`(06:00부터 10분 간격 121개 `mid`·`lo`·`hi`), `summary`(`peak`, `busy`, `show_start`, `exit_start`, `second_exit`, `other_exits`[주 공연 말고 예보에 더한 공연들의 퇴장 시작], `drain`[퇴장 시작·30·60·90분 뒤]), `gates`(90% 빠지는 시간이 짧은 순), `institution_forecast`(금요일은 null), `exit_window_end`. `chart`에는 y축 최대 3,500, 붐비는 기준 2,000, 모바일·데스크톱 시간 범위가 있어요. |
| `verification-<묶음>.json` | `lock`(고정 시각, 파일별 SHA-256, 짧은 해시, 12월 묶음은 `versions`도), `calibration`(보정값 A, 직선식 B), `metrics`(핵심 4개), `reference`(참고 3개). 예보 쪽 값은 채점 스크립트와 같은 함수로 계산했어요. `scoring_date`는 채점일('2026-11-30')이에요. `verdicts[지표][날짜]`는 지금 모두 `pending`이고, 판정이 없는 칸(금요일 ③ 등)은 null이에요. `actual`은 월요일 채점 뒤에 채워요(형식은 아래 '월요일에 추가될 데이터'). |
| `map.geojson` | 문 3곳(`gate`), 공연장 4곳(`venue`), 본 주차장 구역 6곳(`parking_zone`, `spaces`), 역 출구(`station_exit`), 남3문 주차장(`other_lot`). WGS84, 위치는 개략(약 100m)이에요. |
| `basemap.geojson` | 배경 도형(OpenStreetMap, 2026-11-27 기준). `kind`: park·green·sport·water·waterway·plaza·parking·path·road_minor·road_major·building·road_label. 공연장 건물에 `venue_key`, 다른 주차장 면에 `lot`이 붙어 있어요. `meta.views`에 D안 지도 범위(모바일·데스크톱)가 있어요. 그리는 법은 구현 메모 5-1이에요. |
| `other-lots.json` | 다른 주차장 4곳(S3가 `featured`): 공연장별 걷는 시간, 공연 중 대수, 붐비는 날 대수, 끝날 때 나간 차, 주의 문구. `main`(본 주차장 비교), `copy`(문구) |

- **키 이름:**
  - 공연장: `kspo`, `olympic_hall`, `handball`, `woori`
  - 문: `south2`, `north2`, `east2`(구현 메모의 gate-south·north·east 색)
- **이번 주말 공연:**
  - 예보에 더한 공연(`in_forecast: true`)은 조용필(KSPO DOME)과 다이나믹 듀오(올림픽홀)예요.
  - 최현우(우리금융아트홀)는 목록에만 보이고 예보 곡선에는 따로 더하지 않았어요.

## 여러 묶음 (12월 예보가 추가됨)
- **묶음:** 2026-11-27_29(첫 묶음), 2026-12-04_06(이승철·비), 2026-12-12_13(다비치·박지현), 2026-12-18_20(DAY6·자우림·XIA). 12월 묶음 예보는 11/28에 고정했어요(`forecast/sets/<묶음>/`).
- **`meta.sets[]`** (날짜순): `{ id, label, dates, first_show, version, versions, fixed_at, short_hash, forecast, verification, actual, status, graded_days, conversion_b }`
  - `status`: `upcoming`·`live`·`ended`. 내보낸 시각의 서비스 날짜(02:00 전은 전날) 기준이라, 화면은 `dates`와 '지금'으로 다시 계산해도 돼요.
  - `actual`: 실제 값 파일 이름. 그 묶음 채점을 시작하기 전에는 null이에요.
  - `conversion_b`: 그 묶음의 환산 B 직선식 `{ a, b, formula }`. 묶음 주 월요일 20:20~수요일 05:00 자료로 정해지고, 그 전에는 null이에요.
- **`meta.default_set`:** 처음 열 묶음. 오늘이 든 묶음, 없으면 가장 가까운 예정 묶음, 둘 다 없으면 마지막 묶음이에요.
- **화면 반영(11/28, 분석 세션이 구현):**
  1. `data/load.ts`: `meta.sets`의 묶음을 모두 읽어요(못 읽은 묶음은 빼고 경고). `meta.sets`가 없는 옛 데이터면 `meta.forecasts`를 써요.
  2. `App.tsx`·`lib/sets.ts`: 처음 여는 묶음은 '지금'(?now= 포함) 기준 오늘이 든 묶음 → 가장 가까운 예정 묶음 → 마지막 묶음. 묶음 안 날짜는 예전 규칙(오늘 → 가장 가까운 예정일 → 마지막 날).
  3. `components/SetTabs.tsx`: 날짜 탭 위 묶음 칩(`12/4~6 예정`처럼 날짜 범위와 상태). 고른 칩이 줄 밖이면 가로로만 밀어 보여요. 묶음이 하나면 그리지 않아요.
  4. 검증 기록은 고른 묶음 것이에요. 묶음이 여럿이면 제목 아래 '…예보'로 어느 묶음인지 적어요.
  5. 실시간 어긋남 안내: 고른 묶음의 `conversion_b`, 없으면 `meta.realtime.conversion_b`(`lib/deviation.ts`, 큰 답 카드 맨 아래).
  6. `institution_forecast.percent`의 null·배열, `performances[].cars_note`·`time_note`, `summary.other_exits`, `lock.versions`, 빈 `calibration`은 형식(`data/types.ts`)에 넣었어요. 화면에는 아직 따로 보이지 않아요.
- `meta.forecasts`는 다음 정리 때 없앨게요(Worker도 이제 `meta.sets`를 먼저 읽어요).

## 시간과 상태
- '지금'은 한국 시간(Asia/Seoul)이에요.
- 주소에 `?now=2026-11-28T14:00`처럼 시각을 넣으면 그 시각으로 화면을 볼 수 있게 해 주세요. 검수와 기획서 캡처에 써요.
- **날짜 탭:** 날짜마다 상태를 오늘·예정·끝남으로 나눠요.
  - 기본으로 고르는 날짜: 오늘 예보가 있으면 오늘, 없으면 가장 가까운 예정일이에요.
  - 둘 다 없으면 아무것도 고르지 않고 빈 상태 카드를 보여요. '지난 공연 기록 보기'를 누르면 마지막 날을 골라요.
- **고른 날의 상태:**
  - 공연 전: 지금 < `exit_start`
  - 퇴장 중: `exit_start` ≤ 지금 < 다음 날 02:00
  - 끝난 공연: 그 뒤
- **끝난 공연인데 실제 값이 아직 없을 때(그날 채점 전):** 예보 그래프와 '채점 전' 배지를 보여 주고, "실제 값은 채점을 마치는 대로 보여 드려요"를 한 줄 적어요. 실제 값 파일에 그날이 있어도 `complete`가 false(`summary` null)면 채점 전으로 봐요(`lib/actual.ts`). 시안의 '예시 데이터' 알림은 시안용이에요.
- **퇴장 중 '지금 나가면':** 지금을 10분 단위로 맞추고, 30·60분 뒤의 `series.mid` 값을 써요.

## Cloudflare 구성
- **제안:** Worker 하나로 세 가지를 맡겨요. 정적 화면(Vite 빌드 결과), `/api/now`, 5분마다 도는 cron이에요. 저장은 D1(또는 KV)에 해요.
  - 구현 전에 Cloudflare 공식 문서에서 Workers 정적 자산, Cron Triggers, D1의 현재 사용법과 무료 한도를 확인해 주세요.
  - 하루 저장 횟수는 288번이에요.
- **가장 먼저 확인할 것:**
  - Cloudflare에서 기관 API에 닿는지 확인해요. 배포 후 cron 로그나 확인용 주소로 보면 돼요.
  - 막혀 있으면 실시간 기능은 끄고(NowNote '실시간 값을 불러오지 못했어요'), 예보와 채점만으로 공개해요.
- **기관 실시간 API:**
  - 주소: `https://www.ksponco.or.kr/online/main/parkingorsApi.do?apiKey=<KEY_REALTIME>`
  - 응답: JSON(배열이면 첫 항목)의 `parking_sum`이 본 주차장(동2·남2·북2문) 합계예요. 비었거나 숫자가 아니면 실패로 봐요.
  - 요청 헤더에 User-Agent를 넣어요. 파싱은 `collect-realtime.mjs`의 `parseParkingSum`과 같게 해요.
- **환산(A, 덧셈):** 채점의 주 기준과 같은 방법이에요.
  - 보정값 = 그날 03:00~05:00(KST) 실시간 값의 중앙값 − 새벽 기준값
  - 새벽 기준값: 평일 167, 토 145, 일·휴일 125
  - 03:00~05:00 값이 12개 미만이면 전날 보정값을 쓰고 `offset_source: 'previous'`로 표시해요.
  - 화면 값 = 지금 실시간 값 − 보정값
  - 참고로 금요일(11/27) 보정값은 898이었어요(`verification` 파일의 `calibration`).
- **`/api/now` 응답:** `{ at, raw, value, offset, offset_date, offset_source: 'today'|'previous', status: 'ok'|'stale'|'error' }`
  - `at`은 마지막으로 수집한 시각이에요.
  - 15분 넘게 새 값이 없으면 `stale`로 표시해요.
- **`/api/history`:** D1 기록을 `realtime/parking.csv`와 같은 열의 CSV로 내려줘요(읽기 전용, `worker/history.ts`). Mac 수집기 없이 채점하거나, 누구나 같은 값으로 채점을 다시 해 볼 때 써요.
  - `?from=YYYY-MM-DD&to=YYYY-MM-DD`: 한국 날짜, 둘 다 포함. `to`가 없으면 오늘, `from`이 없으면 `to` 하루예요. 한 번에 10일까지예요.
  - 크론 기록(`source='cron'`)만 칸·받은 순서대로 내보내요. 실패한 회차도 `ok=0`으로 들어가요. 채점(`load_realtime`)은 칸마다 마지막 성공 값을 써요.
  - 날짜별로 Cache API에 넣어요. 지난 날(끝나고 1시간 뒤부터)은 하루, 그 전은 1분이에요. D1 무료 한도(하루 500만 행 읽기)를 넘기면 크론 기록도 멈추기 때문이에요. 응답 머리글 `x-history-cache`(캐시에서 꺼낸 날/물은 날)로 확인해요.
- **화면:**
  - NowNote에 `value`를 보여 주고, `meta.realtime.explain` 문구로 기관 숫자와 다른 이유를 한 줄 적어요.
  - 실시간이 실패하거나 아직 준비되지 않아도 화면이 깨지지 않아야 해요.

## 구현 순서 (단계마다 화면을 확인하고 사용자에게 보여 주기)
1. Vite + React + TS 뼈대, 데이터 불러오기, 토큰(CSS 변수), 글꼴(Noto Sans KR)
2. 그래프(ForecastChart)와 요약(ChartSummary)
3. 날짜 탭, 공연 목록, 답 카드(공연 전·퇴장 중)
4. 문별 퇴장: 지도(OpenLayers, 배경은 `basemap.geojson`), 표, 공연장 목록
5. 검증 기록(채점 전), 자료와 한계
6. 다른 주차장 섹션
7. Cloudflare 배포(정적) → 실시간 Worker(cron, `/api/now`) → NowNote 연결
8. 끝난 공연 상태: 월요일에 `actual`이 들어오면 실제 선과 판정을 그려요. `actual` 형식은 아래와 같아요.

시간이 모자라면 6·7을 뒤로 미뤄요. 1~5는 꼭 해요.

## 실시간 어긋남 안내 (공연 날 오늘 화면)
- **왜:** 예보는 공연 전에 고정해서 바꾸지 않아요. 그래서 실제가 예보 범위를 벗어나면 화면이 그 사실을 따로 알려야 해요. 11/27(금)에는 오후에 실제가 예보 범위보다 계속 낮았어요.
- **규칙(`meta.realtime.deviation.rule`):**
  - 고른 날이 오늘이고, `/api/now`가 ok이고, 그날 상태가 공연 전(`pre`)이나 퇴장 중(`exit`)일 때만 봐요.
  - 지금 시각을 10분 단위로 내린 칸의 예보 80% 범위(`series.lo`~`series.hi`)와 비교해요.
  - 환산 A는 `/api/now`의 `value`, 환산 B는 `(raw − conversion_b.a) ÷ conversion_b.b`예요. 둘 다 범위 아래면 below, 둘 다 위면 above예요. 하나만 벗어나면 안내하지 않아요(채점의 '환산에 따라 다름'과 같은 생각).
  - `?now=`로 고정한 시각에도 같은 규칙을 써요(`/api/now?at=`가 그 시각 값을 줘요).
  - `conversion_b`의 a는 화면이 받는 실시간 값(계수기 변동을 되돌리지 않은 값) 기준이에요. 채점의 직선식 B보다 앞서 생긴 계수기 변동만큼 옮겨 두고, 원래 값은 `scoring_a`, 옮긴 양은 `step_shift`에 적어요(`analysis/export_web.py`).
- **문구(`meta.realtime.deviation.copy`):** pre는 `below_pre`·`above_pre`, exit는 `above_exit`·`below_exit`. 그 아래 `detail`(값·범위·시각, 천 단위 쉼표)과 `fixed`를 작게 적어요.
- **자리:** 답 카드 큰 카드(AnswerHero) 맨 아래 한 줄이에요. 정보 아이콘과 `text-body2` 13/19, 바탕 `surface-soft`, 모서리 12. 색만으로 뜻을 전하지 않게 문장으로 적어요. 그래프에는 지금 선 위에 실제 값 점(검정, r 3.5, 흰 테 1.5)을 찍으면 더 좋아요(선택).

## 채점 결과 데이터 (형식 확정. 분석 세션이 `analysis/export_actual.py` → `analysis/export_web.py`로 만듦)
- **만드는 법:** `python3 analysis/export_actual.py`(12월 묶음은 `--set forecast/sets/<묶음>`) 다음 `python3 analysis/export_web.py`. 시험할 때는 `python3 analysis/export_actual.py --out /tmp/actual.json`으로 다른 곳에 만들어 보세요(화면 데이터 폴더에 넣으면 다음 배포 때 그대로 공개돼요).
- **날짜별로 채워져요:** 퇴장 창 끝(`exit_window_end`)까지 실시간 자료가 모인 날만 판정과 실제 값이 들어가고, 나머지 날은 `pending`이에요. 그래서 한동안 '금요일만 채점 끝, 토·일은 채점 전' 상태가 있을 수 있어요.
- **`actual-<묶음>.json`** (생기면 `meta.sets[].actual`(첫 묶음은 `meta.forecasts[].actual`도)에 이름이 들어가요)
  - 구조: `{ id, method: 'A', days: [{ date, complete, offset, series: { start: '06:00', step_min: 10, value: [121개, 없으면 null] }, summary, series_b, summary_b, notes }], scores }`
  - `complete`: 그날 채점이 끝났는지예요. false인 날은 `summary`가 null이고 `series.value`는 지금까지의 값만 있어요.
  - `scores`: 판정 원본이에요. 화면은 `verification`에 합쳐진 값을 쓰면 돼요(아래).
  - `series.value`: 실시간 값을 A로 환산한 10분 값(정수)이에요. 채점(`analysis/verify.py`)과 같은 방법으로 만들어요.
  - `summary`: `{ peak: { time: 'HH:MM', value: 정수 } | null, busy: { from: 'HH:MM', to: 'HH:MM' } | null }`
    - 예보 `summary`와 같은 기준이에요. 12:00~23:50의 10분 값에서 가장 큰 값(같으면 이른 시각)이 `peak`, 2,000대 이상인 첫 시각부터 마지막 시각까지(끝 시각 포함)가 `busy`예요.
    - 빈 값은 건너뛰어요. 그 구간에 값이 하나도 없으면 `peak`도 null이에요.
    - 실제 퇴장 시작은 여기 없어요. `verification`의 `actual.exit_start`를 써요.
  - `series_b`·`summary_b`: 같은 날을 환산 B(직선, `(실시간 − a) ÷ b`)로 바꾼 10분 값과 그 요약이에요. 형식은 `series`·`summary`와 같고, 공식 채점의 범위 적중률 B와 같은 식이에요. 직선식이 없거나 예전 파일이면 없어요(null).
    - 화면: 끝난 공연 그래프에 B를 점선으로 함께 그리고, 그래프 아래 비교표의 실제 칸(최대·붐비는 시간)에 'A …'·'B …' 두 줄로 적어요. 없으면 예전처럼 A 한 줄이에요(`components/chart/compareRows.ts`).
- **`verification-<묶음>.json`**
  - `verdicts[지표][날짜]`: `correct`·`split`·`wrong`·`void`. 해당 없는 칸은 지금처럼 null이에요.
    - 채점 스크립트 판정과의 대응: 맞음·우리가 나음 → `correct`, 환산에 따라 다름 → `split`, 틀림·기관이 나음 → `wrong`, 자료 없음·무효 → `void`.
    - A나 B 한쪽만 계산된 날은 그쪽 결과로 정하고 `verdict_notes`에 적어요.
  - `actual[지표][날짜]`: 환산 A(주 기준) 값이고, 형식은 예보 값과 같아요. 판정이 `void`이거나 해당 없는 칸은 null이에요.

| 지표 | 형식 | 형식 예 |
|---|---|---|
| `exit_start` | "HH:MM" (24시를 넘으면 "다음 날 HH:MM") | "20:30" |
| `half` | "N분" | "30분" |
| `event_level` | 정수(대). 금: 금−목 공연분, 토·일: 공연 차량 수 | 1500 |
| `vs_institution` | `{ a: { ours, inst }, b: { ours, inst } 또는 null }`. 기관 예보 시각들의 평균 절대 오차(실시간 단위, 정수). `inst`는 a·b가 같아요 | `{"a":{"ours":200,"inst":450},"b":{"ours":500,"inst":450}}` |
| `show_avg` | 정수(대) | 2300 |
| `rise` | "HH:MM" | "15:00" |
| `fri_event_cars` | 정수(대), 금요일만 | 1600 |

  - `vs_institution`에서 a·b 각각 `ours < inst`이면 그 환산에서 우리 오차가 더 작아요. 위 예는 "환산 A에선 우리 오차가 더 작고, 환산 B에선 더 커요."가 돼요.
  - `actual_b[지표][날짜]`(선택): 수준 지표(`event_level`, `show_avg`, `fri_event_cars`)의 환산 B 값(정수)이에요. 나머지 칸은 null이고, 화면에서 쓰지 않아도 돼요.
  - `verdict_notes[지표][날짜]`(선택): 판정에 덧붙이는 짧은 문장이에요(예: "퇴장 구간에 30분 넘게 값이 비어 무효"). 없으면 키가 없어요.
  - `graded_at`(선택): 채점한 시각(ISO, KST)이에요. 채점 전에는 없어요.
  - `graded_days`(선택): 채점이 끝난 날짜 목록이에요. 모든 날이 들어가면 '채점 끝' 칩을 보여요.
  - `coverage`(선택): 끝난 날의 14~24시 10분 값이 80% 범위 안에 든 개수 `{ A: { hit, n }, B: { hit, n } }`예요. 검증 기록 아래 한 줄로 쓸 수 있어요(예: "80% 범위 안에 든 비율: 환산 A 52%, 환산 B 61%").

## 완료 기준
- 모바일 390, 데스크톱 1280에서 시안과 같은 배치와 문구예요.
- 화면의 숫자는 모두 `web/public/data/`에서 나와요.
- `?now=`로 공연 전·퇴장 중·끝난 공연·예보 없는 날을 모두 볼 수 있어요.
- 키가 저장소에 없어요. 확인은 `git grep -n "apiKey="`로 해요.
- 지도 출처, KOPIS 안내, 출품작 안내가 보여요.
- 실시간이 실패해도 화면이 깨지지 않아요.

## 질문이 생기면
숫자, 데이터, 채점에 관한 것은 분석 세션(claude.ai 대화)에서 답해요. 사용자에게 물어봐 주세요.
