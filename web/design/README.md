# 디자인 자료 (D안)

- **원본:** claude.ai 캔버스 https://claude.ai/artifact/5QqKfPJZ33rJjspG6T22F8 의 "D안 화면" 페이지. 이 폴더는 2026-11-27 오전에 복사한 사본이에요.
- **`implementation-memo-D.md`:** 구현 메모 사본이에요(claude.ai 프로젝트 문서 `claude/implementation-memo-D.md`). 토큰, 배치, 컴포넌트, 그래프, 지도, 상태, 접근성, 문구가 들어 있어요. 원본과 다르면 원본이 우선이에요.
- **`basemap-preview.png`:** 직접 그린 배경 지도 미리보기예요(11/28 토 기준). 배경 위 표시는 D안 그대로이고, 배경 스타일은 구현 메모 5-1이에요.
- **`canvas/*.dc.html`:** 아트보드 원본 HTML이에요. 캔버스 전용 런타임(`support.js`)이 있어야 그대로 보여요. 그래서 여기서는 크기, 색, 간격, 문구를 읽는 참고용으로 써요. 화면으로 보려면 위 캔버스 링크를 여세요.

| 파일 | 아트보드 | 크기 |
|---|---|---|
| `MobileFull.dc.html` | 모바일 전체 · 공연 전 (11/28 토 14:00) | 390×5446 |
| `MobileExit.dc.html` | 모바일 위쪽 · 퇴장 중 (11/28 토 20:35) | 390×844 |
| `MobileEnded.dc.html` | 모바일 그래프 + 검증 기록 · 끝난 공연 (예시 데이터) | 390×2590 |
| `StateEmpty.dc.html` | 상태 · 예보 없는 날 | 390×427 |
| `StateLiveError.dc.html` | 상태 · 실시간 값을 못 불러올 때 | 390×488 |
| `StateBadges.dc.html` | 상태 · 판정 배지 5종 | 390×451 |
| `Desktop.dc.html` | 데스크톱 전체 · 공연 전 (폭 1280) | 1280×3061 |
| `OtherLotsCollapsed.dc.html` | 다른 주차장 · 접힘 (모바일) | 390×723 |
| `OtherLotsExpanded.dc.html` | 다른 주차장 · 펼침 (모바일) | 390×1030 |
| `canvas.json` | 아트보드 목록, 이름, 크기, 페이지 | — |

## 구현 메모 9절 "남은 결정"에 대한 답
1. **실시간 환산 방법:** A(덧셈)예요. 채점의 주 기준과 같아요. 자세한 내용은 `web/HANDOFF.md`를 보세요.
2. **퇴장 중 기준 시각(20:30/20:40):** 시안을 그릴 때의 예시 시각이라 구현에는 영향이 없어요. 화면은 실제 지금 시각을 써요.
3. **저장소 링크:** https://github.com/hyeonjun-L/concert-parking-forecast (제출 전에 공개로 바꿔요)
4. **우리금융아트홀 걷는 시간:** 시안대로 예보에 더한 공연장(이번 주말: KSPO DOME·올림픽홀) 기준으로만 적어요.
