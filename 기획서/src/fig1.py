from common import *
from matplotlib.patches import FancyBboxPatch, FancyArrowPatch
fig = plt.figure(figsize=(6.6, 3.05))
ax = fig.add_axes([0, 0, 1, 1]); ax.set_xlim(0, 660); ax.set_ylim(0, 305); ax.axis("off")
def box(x, y, w, h, title, sub=None, fc="#f4f6f9", ec="#d5dbe4", tc=INK, bold=False, fs=7.0):
    ax.add_patch(FancyBboxPatch((x, y), w, h, boxstyle="round,pad=0,rounding_size=4", fc=fc, ec=ec, lw=0.8))
    if sub:
        ax.text(x + 7, y + h - 6, title, fontsize=fs, color=tc, va="top", ha="left", fontweight="bold" if bold else "normal")
        ax.text(x + 7, y + 6, sub, fontsize=5.9, color=INK2, va="bottom", ha="left", linespacing=1.2)
    else:
        ax.text(x + 7, y + h / 2, title, fontsize=fs, color=tc, va="center", ha="left", fontweight="bold" if bold else "normal", linespacing=1.2)
def head(x, w, t):
    ax.add_patch(FancyBboxPatch((x, 280), w, 20, boxstyle="round,pad=0,rounding_size=3", fc=NAVY, ec=NAVY))
    ax.text(x + w / 2, 290, t, fontsize=7.4, color="white", ha="center", va="center", fontweight="bold")
# columns
c1, w1 = 6, 190; c2, w2 = 236, 222; c3, w3 = 498, 156
head(c1, w1, "공공데이터"); head(c2, w2, "가공·예보"); head(c3, w3, "결과")
src = [
    ("입출차정보(전체구역)", "한국체육산업개발 · 2025년 2,411,225건"),
    ("차량·공연·날씨 연계 데이터", "한국체육산업개발 · 공연명, 관람객 수"),
    ("실시간 주차현황", "한국체육산업개발 · 5분 간격 수집"),
    ("주차장 예상 이용률(기존 예보)", "한국체육산업개발 누리집 · 매시 저장"),
    ("KOPIS 공연시설별 통계·공연상세", "예술경영지원센터 · 판매 수, 공연 시간"),
    ("안내도·주차 안내, OpenStreetMap", "출입문 11곳, 주차 구역, 공연장 위치"),
]
y = 272; h = 40; g = 5.2
for t, s in src:
    y -= h
    box(c1, y, w1, h - 2, t, s, bold=True)
    y -= g - 2
steps = [
    ("① 10분 단위 주차대수 복원", "입출차 기록의 입차~출차 구간을 겹쳐 셈"),
    ("② 공연 차량 분리, 표준 도착·퇴장 곡선", "공연일 퇴장 물결 · 연계 데이터로 공연일 표시"),
    ("③ 공연별 차량 수", "KOPIS 판매 수 × 판매 100장당 차량"),
    ("④ 예보 = 요일별 바탕 + 공연 차량 × 곡선", "닮은 날 재현 오차로 80% 범위"),
    ("⑤ 문별 출구 비중·빠지는 시간", "입구·출구 문 기록, 공연일 107일"),
    ("⑥ 검증: 공연 전 예보 고정 → 실측 채점", "실시간 값 환산, 기존 예보와 같은 단위로 비교"),
]
y = 272
for t, s in steps:
    y -= h
    hot = t.startswith("⑥")
    box(c2, y, w2, h - 2, t, s, fc=CHIP if not hot else "#ffffff", ec=CHIP_EDGE if not hot else NAVY, bold=True)
    y -= g - 2
outs = [
    ("시간대별 예상 주차대수", "10분 단위, 80% 범위, 실시간 값 비교"),
    ("나가기 좋은 시각", "퇴장 시작, 30·60·90분 뒤"),
    ("문별 퇴장 안내 지도", "동2·남2·북2문 비중, 빠지는 시간"),
    ("검증 결과 공개", "공연마다 맞음·환산에 따라 다름·틀림"),
]
hh = (272 - 8 - 3 * 8) / 4
y = 272
for i, (t, s) in enumerate(outs):
    y -= hh
    ax.add_patch(FancyBboxPatch((c3, y), w3, hh - 2, boxstyle="round,pad=0,rounding_size=4", fc="#ffffff", ec=CHIP_EDGE, lw=0.8))
    ax.text(c3 + 8, y + (hh - 2) / 2 + 3, t, fontsize=7.0, color=INK, va="bottom", ha="left", fontweight="bold")
    ax.text(c3 + 8, y + (hh - 2) / 2 - 3, s, fontsize=5.9, color=INK2, va="top", ha="left")
    y -= 8 - 2
for xa, xb in ((c1 + w1 + 4, c2 - 4), (c2 + w2 + 4, c3 - 4)):
    ax.add_patch(FancyArrowPatch((xa, 150), (xb, 150), arrowstyle="-|>,head_length=5,head_width=3.5", mutation_scale=1, color=INK2, lw=1.4))
fig.savefig(f"{OUT}/fig1_flow.png")
print("ok")
