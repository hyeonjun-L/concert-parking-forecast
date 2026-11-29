# 기획서 그림·Word 파일 다시 만들기

- `fig1.py`~`fig4.py`: 그림 4장(matplotlib, Noto Sans CJK KR 글꼴). 입력은 프로젝트 폴더의 `forecast/`, `spatial/`, `web/public/data/` 파일.
  - `fig2.py`(그림 1)는 채점을 마친 날의 실제 값(`web/public/data/actual-2026-11-27_29.json`, 환산 A)을 검은 선으로 함께 그립니다. 채점 전인 날은 "채점 뒤 표시"로 남습니다.
  - 색은 화면(`web/src/styles/tokens.css`)과 같은 남색 계열을 씁니다(`common.py`).
- `fig5_screen.py`(그림 5): 화면 캡처 두 장(PC·모바일)을 한 장으로 붙여요. 캡처는 `capture_screen.py`(Playwright, Chrome)로 빌드한 화면을 찍어요. 입력 경로는 `PF_SHOT_DESK`, `PF_SHOT_MOB`.
- `build.js`: Word 기획서 생성(docx-js 9.x). 【 】(노란 강조)는 채울 자리 표시예요(제출본에는 없음).
- 경로: `PF_DATA`(프로젝트 폴더), `PF_FIG`(그림 폴더). 예) `PF_DATA=. PF_FIG=/tmp/fig python3 기획서/src/fig2.py`, `PF_FIG=/tmp/fig node 기획서/src/build.js 기획서/새이름.docx`
- 그림 파일 이름(fig1~5)과 문서 속 그림 번호는 다릅니다: fig2=그림 1, fig4=그림 2, fig1=그림 3, fig3=그림 4, fig5=그림 5. `기획서/그림/`에는 문서 그림 번호로 이름을 바꿔 둡니다.
- 제출할 파일은 `기획서_공연일주차예보_제출본.docx`예요. 초안과 `최종_토일결과전`은 그 전 판으로 남겨 둡니다.
- 숫자 출처: 3-5 표·그림 1은 `web/public/data/verification-2026-11-27_29.json`, `actual-2026-11-27_29.json`(`analysis/export_actual.py`·`export_web.py` 결과)과 같은 값이에요.
