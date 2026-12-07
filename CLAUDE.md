# 공연일 주차 예보 (경진대회 출품)

올림픽공원 공연 날 본 주차장(동2·남2·북2문)이 언제 차고 언제 빠지는지 10분 단위로 예보하는 웹이에요. 한국체육산업개발(주) 2026 공공데이터 활용 경진대회에 내고, 마감은 2026-12-01(화) 18:00이에요.

## 일하는 방식
- 한국어 해요체로 짧게 답해요.
- 사용자 규칙: "뭐든 일단 바로 진행하지 말고 물어보고 진행" — 계획을 먼저 말하고 확인을 받은 뒤 진행해요.
- 커밋과 푸시는 사용자가 요청할 때만 해요. 예보·채점 결과 파일은 다른 변경과 섞지 말고 단독으로 커밋해요.

## 절대 건드리지 않을 것
- `forecast/` 전체: 공연 전에 고정한 예보, 검증 기준, 보정값이에요. SHA-256을 기획서와 화면에 적었어요. 12월 묶음은 `forecast/sets/<묶음>/`에 새 파일로만 더해요(`analysis/forecast_set.py`·`plan_set.py`가 만들고, 있으면 덮어쓰지 않아요). 만든 파일은 고치지 않아요. 예외는 하나: 첫 공연 전에 새 판(v3 등)을 더하면 `plan_set.py --add`가 `plan.md` 변경 기록에 해시를 덧붙여요. 새 판의 고침 값은 같은 폴더의 새 파일 `fixes_<판>.json`에 적어요(`schedule.json`은 그대로).
- `analysis/verify.py`: 고정한 채점 스크립트예요.
- `realtime/`: 실시간 수집기가 지금도 쓰고 있어요(연말 묶음 채점이 끝나는 2027-01-04 05:00까지).
- `raw/`: 입출차 원본이에요(용량이 커서 git에서 빠져 있어요).

## 실시간 수집기
- `collect-realtime.mjs`가 이 Mac에서 돌고 있어요(번호: `realtime/collector.pid`).
- launchd(`./collector-agent.sh install`)로 돌려요. 로그인하면 저절로 켜지고, 꺼지면 1분 안에 다시 켜져요. 상태는 `./collector-agent.sh status`, 멈출 때는 `./collector-agent.sh uninstall`(2027-01-04 05:00 뒤).
- `pkill node`, `killall node`는 쓰지 마세요. 수집기까지 꺼져요. 개발 서버는 자기 번호만 골라 꺼요.
- Mac이 잠들지 않게 `caffeinate`로 돌리고 있어요. 재부팅·잠자기를 일으키는 명령은 쓰지 마세요.

## 키
- 서비스키와 apiKey는 환경 변수(`KEY_INOUT`, `KEY_LINK`, `KEY_PERF`, `KEY_RENT`, `KEY_KOPIS`, `KEY_REALTIME`)와 Cloudflare secret에만 둬요.
- 파일, 커밋, 로그, 화면 코드에 쓰지 않아요. `.env`, `.dev.vars`는 git에서 빠져 있어요.
- 예외: 수집기를 launchd로 돌리려고 `KEY_REALTIME`만 `web/.dev.vars`(권한 600)에 둬요. Worker 로컬 개발도 같은 파일을 써요. 이 파일은 읽거나 출력하지 않아요.

## 폴더
- `web/`: 화면(지금 작업). 먼저 `web/HANDOFF.md`를 읽어요. 디자인은 `web/design/`에 있어요.
- `web/public/data/`: 화면용 데이터예요. `python3 analysis/export_web.py`로 만들고(배경 지도 `basemap.geojson`은 `python3 analysis/build_basemap.py build`), 직접 고치지 않아요.
- `analysis/`: 분석 스크립트. `spatial/`: 공간 자료. `기획서/`: 제출 기획서(Word).
