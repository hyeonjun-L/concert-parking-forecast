import json
from common import *
g = json.load(open(f"{DATA}/spatial/gate_flows_2025.json"))
pd_ = g["per_day"]
x = [d["wave_cars"] for d in pd_]
y = [d["exit_share"]["남2"] * 100 for d in pd_]
fit = g["exit_share_vs_wave"]["남2"]
fig, (a1, a2) = plt.subplots(1, 2, figsize=(6.6, 2.55), gridspec_kw=dict(width_ratios=[1.15, 1]))
fig.subplots_adjust(left=0.075, right=0.985, top=0.86, bottom=0.27, wspace=0.42)
# (a) scatter
a1.scatter(x, y, s=11, color=ORANGE, edgecolor="white", linewidth=0.5, zorder=3)
xs = [200, 2300]
a1.plot(xs, [(fit["a"] + fit["b_per_1000"] * v / 1000) * 100 for v in xs], color=INK, lw=1.0, zorder=4)
a1.set_xlim(0, 2400); a1.set_ylim(0, 50)
a1.set_xlabel("공연 뒤 퇴장 물결(대)", fontsize=7.2)
a1.set_ylabel("남2문으로 나간 비중(%)", fontsize=7.2)
a1.xaxis.set_major_formatter(plt.FuncFormatter(lambda v, p: f"{int(v):,}"))
a1.text(2300, (fit["a"] + fit["b_per_1000"] * 2.3) * 100 + 2.0, f"직선 맞춤, 상관 {fit['corr']:.2f}", fontsize=6.6, color=INK, ha="right", va="bottom")
a1.set_title("(가) 주차장이 찰수록 남2문으로 더 나간다", fontsize=7.8, loc="left", color=INK, fontweight="bold", pad=6)
a1.text(0, -0.31, f"2025년 공연일 {len(pd_)}일, 점 하나가 하루", transform=a1.transAxes, va="top", fontsize=6.4, color=INK2)
# (b) cars per 100 tickets
rows = [
    ("나훈아 (2025.1 금, 기록)", 15.2, None, True),
    ("god (2025.12 금, 기록)", 13.4, None, True),
    ("조용필 (2026.11, 가정)", 14.0, (10.5, 16.5), False),
    ("다이나믹 듀오 (2026.11, 가정)", 11.5, (6.0, 16.0), False),
]
for i, (lab, v, rng, solid) in enumerate(rows):
    yy = len(rows) - 1 - i
    if rng:
        a2.plot(rng, [yy, yy], color=NAVY, lw=1.6, solid_capstyle="round", alpha=0.35, zorder=2)
        a2.text(rng[1] + 0.4, yy, f"{v:g}대 ({rng[0]:g}~{rng[1]:g})", fontsize=6.6, va="center", color=INK)
    else:
        a2.text(v + 0.6, yy, f"{v:g}대", fontsize=6.6, va="center", color=INK)
    a2.plot([v], [yy], "o", ms=5.2, color=NAVY if solid else "white", mec=NAVY, mew=1.3, zorder=3)
a2.set_yticks(range(len(rows)))
a2.set_yticklabels([r[0] for r in rows][::-1], fontsize=6.8, color=INK)
a2.set_xlim(0, 24); a2.set_ylim(-0.6, len(rows) - 0.4)
a2.set_xticks([0, 5, 10, 15, 20])
a2.grid(axis="y", visible=False); a2.grid(axis="x", visible=True, color="#e7e7e7", lw=0.6)
a2.set_xlabel("판매 100장당 공연 차량(대)", fontsize=7.2)
a2.set_title("(나) 판매 수를 차량 수로 바꾸는 비율", fontsize=7.8, loc="left", color=INK, fontweight="bold", pad=6)
a2.text(0, -0.31, "판매 수: KOPIS 공연시설별 통계(연계기관 발권분)", transform=a2.transAxes, va="top", fontsize=6.4, color=INK2)
fig.savefig(f"{OUT}/fig4_evidence.png")
print("ok", len(pd_))
