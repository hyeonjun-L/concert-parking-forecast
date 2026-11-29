# 기획서 그림·Word 파일 다시 만들기

- `fig1.py`~`fig4.py`: 그림 4장(matplotlib, Noto Sans CJK KR 글꼴). 입력은 프로젝트 폴더의 `forecast/`, `spatial/`, `web/public/data/` 파일.
  - `fig2.py`(그림 1)는 채점을 마친 날의 실제 값(`web/public/data/actual-2026-11-27_29.json`, 환산 A)을 검은 선으로 함께 그립니다. 채점 전인 날은 "채점 뒤 표시"로 남습니다.
  - 색은 화면(`web/src/styles/tokens.css`)과 같은 남색 계열을 씁니다(`common.py`).
- `build.js`: Word 기획서 생성(docx-js 9.x). 자리표시(【 】, 노란 강조)는 토·일 채점(11/30)과 화면 캡처 뒤 채웁니다.
- 경로: `PF_DATA`(프로젝트 폴더), `PF_FIG`(그림 폴더). 예) `PF_DATA=. PF_FIG=/tmp/fig python3 기획서/src/fig2.py`, `PF_FIG=/tmp/fig node 기획서/src/build.js 기획서/새이름.docx`
- 그림 파일 이름(fig1~4)과 문서 속 그림 번호는 다릅니다: fig2=그림 1, fig4=그림 2, fig1=그림 3, fig3=그림 4. `기획서/그림/`에는 문서 그림 번호로 이름을 바꿔 둡니다.
- 초안(`기획서_공연일주차예보_초안.docx`)은 그대로 두고, 고친 판은 새 파일 이름으로 저장합니다.
