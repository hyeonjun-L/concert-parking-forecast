# 12/4~6 채점 자료 메모: Mac 수집기 공백을 Worker 기록(D1)으로 채움

- 작성: 2026-12-06 02:25 KST, 채점 전(12/4~6 실측 결과를 보지 않은 상태)
- 고정한 예보·채점 기준(`plan.md`·`plan.json`)과 채점 함수(`analysis/verify.py`·`analysis/verify_set.py`)는 그대로예요. 바뀌는 것은 채점에 넣는 실시간 자료뿐이에요.
- 직선식 B(`calibration.md`, 11/30 20:20~12/2 05:00)는 Mac 자료로 정했고, 이 일과 상관없어요.

## 무슨 일이 있었나
- 2026-12-03 00:10~00:20 사이에 Mac을 재부팅했어요. 00:20에 수집기를 다시 켤 때 키가 잘못 들어가, 그 뒤 모든 요청이 HTTP 401로 실패했어요.
- 2026-12-06 00:30부터 다시 정상으로 받고 있어요.
- 그래서 `realtime/parking.csv`에는 2026-12-03 00:15 ~ 12-06 00:25(5분 칸 867개)에 성공 값이 없어요.
  - 이 기간에 12/3(목, 대조 평일·우리금융아트홀 확인일), 12/4(금)·12/5(토) 공연, 12/6 새벽이 들어 있어요.
- 같은 기간 Cloudflare Worker는 같은 기관 API를 5분마다 받아 D1에 빠짐없이 남겼어요.

## 정한 것 (2026-12-05 22:27)
- 12/4~6 채점과 우리금융아트홀 확인(`analysis/woori_check.py`)에서, Mac에 성공 값이 없는 칸만 D1 값으로 채워요.
- 칸마다 Mac 성공 값이 있으면 그대로 쓰고, 없으면 D1(크론) 성공 값을 써요. 둘 다 없으면 비워요(`analysis/fill_realtime.py`).

## 근거
- Worker는 같은 API를 칸 시작 약 49초 뒤에 받아요. Mac은 칸 시작 시각에 받아요.
- 11/27 14:50 ~ 12/2 00:55(1,274칸) 비교: 칸마다 평균 3.6대 차이, 평균 −0.3대로 치우침이 없었어요. 새벽(03~05시)은 1대 미만이에요.
- 11/27~29 채점을 11/27 14:50 뒤 값만 D1 기록으로 바꿔 다시 돌려도 판정 54칸이 모두 같았어요.

## 쓴 자료
| 자료 | 줄 | sha256 |
|---|---|---|
| D1: `/api/history?from=2026-12-02&to=2026-12-06` (12/6 02:16쯤 받음, `raw/d1/parking_d1_1202_1206.csv`) | 1,180(모두 성공) | `084c34da90422528216bd501a9d9594c889e92eeedd9c3b39fd7174b43ff015b` |

- D1로 채운 칸: 867칸(12-03 00:15 ~ 12-06 00:25), 둘 다 없는 칸 0
- D1 기록은 저장소에 넣지 않았어요. 같은 주소로 다시 받을 수 있어요. Mac 값이 있는 칸에는 쓰지 않으니, 받은 범위가 넓어도 채우는 칸은 같아요.
- `result.md`의 '실시간 자료' 건수에는 채운 칸이 들어 있어요.

## 실행(프로젝트 폴더에서)
```
python3 analysis/fill_realtime.py raw/d1/filled realtime/parking.csv raw/d1/parking_d1_1202_1206.csv
python3 analysis/with_realtime.py raw/d1/filled analysis/verify_set.py forecast/sets/2026-12-04_06 --save forecast/sets/2026-12-04_06/result.md
python3 analysis/with_realtime.py raw/d1/filled analysis/export_actual.py --set forecast/sets/2026-12-04_06
python3 analysis/with_realtime.py raw/d1/filled analysis/woori_check.py
```

## 채점에 쓴 사본
- 2026-12-07 05:21: `realtime/parking.csv` 3,308줄(sha256 `b73645943cb4dd399aecee720e54babde918c9c1165dafd9803cd01fa72b4cf1`)에 D1 867칸을 채워 `raw/d1/filled/parking.csv` 4,175줄(sha256 `36cd9e9995b94a712a694e3e2e6372f98eb25c0d4844043e459f740b0d4397ef`)을 만들어 채점했어요. 같은 파일을 `raw/d1/used_20261207/`에 따로 남겼어요(저장소 밖).
