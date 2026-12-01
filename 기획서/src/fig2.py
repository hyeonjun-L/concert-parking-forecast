import csv, json, datetime as dt
from common import *
import matplotlib.dates as mdates
from matplotlib.patches import Patch
from matplotlib.lines import Line2D

rows = list(csv.DictReader(open(f"{DATA}/forecast/forecast_2026-11-27_29_v2.csv")))
# 실제 값: 채점을 마친 날(complete)만, 환산 A(web/public/data/actual-*.json, analysis/export_actual.py)
AJ = json.load(open(f"{DATA}/web/public/data/actual-2026-11-27_29.json"))
ACT = {d["date"]: d for d in AJ["days"] if d.get("complete")}
# 환산 B(공식 채점과 같은 직선식): 실시간 = a + b × 기록 기준, 실시간 = 환산 A + 그날 보정값
LB = AJ["conversion"]["linear_b"]
B_STYLE = dict(color=INK, lw=0.9, ls=(0, (3.2, 1.6)))
days = [
    ("2026-11-27", "11/27(금)", "19:00", "21:20", None),
    ("2026-11-28", "11/28(토)", "18:00", "20:20", ("17:00", "21:00")),
    ("2026-11-29", "11/29(일)", "17:00", "19:20", ("16:00", "20:00")),
]
def hm(date, s, nextday=False):
    d = dt.datetime.fromisoformat(date + "T" + s)
    return d + dt.timedelta(days=1) if nextday else d
M = lambda m: dt.timedelta(minutes=m)
YMAX = 3600
fig, axes = plt.subplots(1, 3, figsize=(6.6, 2.6), sharey=True)
fig.subplots_adjust(left=0.08, right=0.995, top=0.9, bottom=0.17, wspace=0.07)
for ax, (date, label, start, exit_, inst) in zip(axes, days):
    rs = [r for r in rows if r["date"] == date]
    t = [dt.datetime.fromisoformat(r["target_kst"][:19]) for r in rs]
    t0 = hm(date, "12:00"); t1 = hm(date, "01:00", nextday=True)
    keep = [i for i, x in enumerate(t) if t0 <= x <= t1]
    t = [t[i] for i in keep]
    mid = [int(rs[i]["mid"]) for i in keep]; lo = [int(rs[i]["lo80"]) for i in keep]; hi = [int(rs[i]["hi80"]) for i in keep]
    if inst:
        ax.axvspan(hm(date, inst[0]), hm(date, inst[1]), color=GRAY_WIN, lw=0, zorder=0)
        ax.text(hm(date, inst[0]) + M(10), 110, "기관 예보\n모두 112%", fontsize=6.6, color=INK2, va="bottom", ha="left", linespacing=1.2)
    else:
        ax.text(hm(date, "12:10"), 110, "기관 예보 없음(평일)", fontsize=6.6, color=INK2, va="bottom", ha="left")
    ax.fill_between(t, lo, hi, color=NAVY_BAND, lw=0, zorder=1)
    ax.plot(t, mid, color=NAVY, lw=1.6, zorder=3)
    a = ACT.get(date)
    if a:
        s0 = dt.datetime.fromisoformat(date + "T" + a["series"]["start"])
        at = [s0 + M(i * a["series"]["step_min"]) for i in range(len(a["series"]["value"]))]
        av = a["series"]["value"]
        pts = [(x, v) for x, v in zip(at, av) if v is not None and t0 <= x <= t1]
        ax.plot([p[0] for p in pts], [p[1] for p in pts], color=INK, lw=1.1, zorder=4)
        bpts = [(x, (v + a["offset"] - LB["a"]) / LB["b"]) for x, v in pts]
        ax.plot([p[0] for p in bpts], [p[1] for p in bpts], zorder=4, **B_STYLE)
        hourly = [p for p in pts if p[0].minute == 0]
        ax.plot([p[0] for p in hourly], [p[1] for p in hourly], "o", ms=2.6, color="white", mec=INK, mew=0.8, zorder=5)
    else:
        ax.text(t1 - M(10), YMAX - 470, "실제 값은\n채점 뒤 표시", fontsize=6.2, color=INK2, ha="right", va="top", linespacing=1.15)
    xs = hm(date, start); xe = hm(date, exit_)
    for x in (xs, xe):
        ax.axvline(x, color="#9c9c9c", lw=0.7, zorder=2)
    ax.text(xs - M(8), YMAX - 40, f"공연 시작\n{start}", fontsize=6.4, color=INK2, ha="right", va="top", linespacing=1.15)
    ax.text(xe + M(8), YMAX - 40, f"퇴장 시작\n{exit_}", fontsize=6.4, color=INK2, ha="left", va="top", linespacing=1.15)
    k = max(range(len(mid)), key=lambda i: mid[i])
    ax.plot([t[k]], [mid[k]], "o", ms=3.8, color=NAVY, mec="white", mew=0.8, zorder=6)
    if a:
        # 채점을 마친 날: 실제 최대에 점을 찍음
        pk = a["summary"]["peak"]
        px = dt.datetime.fromisoformat(date + "T" + pk["time"])
        ax.plot([px], [pk["value"]], "o", ms=3.8, color=INK, mec="white", mew=0.8, zorder=6)
        # 최대 대수(예보·실제)는 그림 설명에 적어요(좁은 칸에서 곡선·기관 예보 글자와 겹치지 않게)
        ax.set_xlim(t0, t1); ax.set_ylim(0, YMAX)
        ax.set_yticks([0, 500, 1000, 1500, 2000, 2500, 3000])
        ax.xaxis.set_major_locator(mdates.HourLocator(byhour=[12, 15, 18, 21, 0]))
        ax.xaxis.set_major_formatter(mdates.DateFormatter("%H시"))
        ax.set_title(label, fontsize=8.2, color=INK, pad=4, loc="left", fontweight="bold")
        continue
    side = "right" if date.endswith("27") else "left"
    span = range(max(0, k - 16), k) if side == "right" else range(k + 1, min(len(t), k + 17))
    ytop = min(lo[i] for i in span) - 110
    xl = t[k] - M(6) if side == "right" else t[k] + M(6)
    ax.plot([t[k], xl], [mid[k], ytop], color=INK2, lw=0.5, zorder=4)
    ax.text(xl, ytop, f"예보 최대 {mid[k]:,}대\n{t[k]:%H:%M}", fontsize=6.8, color=INK, ha=side, va="top", linespacing=1.15, zorder=5, bbox=dict(fc="white", ec="none", pad=1.2, alpha=0.92))
    ax.set_xlim(t0, t1); ax.set_ylim(0, YMAX)
    ax.set_yticks([0, 500, 1000, 1500, 2000, 2500, 3000])
    ax.xaxis.set_major_locator(mdates.HourLocator(byhour=[12, 15, 18, 21, 0]))
    ax.xaxis.set_major_formatter(mdates.DateFormatter("%H시"))
    ax.set_title(label, fontsize=8.2, color=INK, pad=4, loc="left", fontweight="bold")
axes[0].set_ylabel("주차대수(대, 기록 기준)", fontsize=7.4)
axes[0].yaxis.set_major_formatter(plt.FuncFormatter(lambda v, p: f"{int(v):,}"))
h = [Line2D([0], [0], color=NAVY, lw=1.6), Patch(color=NAVY_BAND), Line2D([0], [0], color=INK, lw=1.1, marker="o", ms=2.6, mfc="white", mec=INK), Line2D([0], [0], **B_STYLE), Patch(color=GRAY_WIN)]
fig.legend(h, ["예보 가운데 값", "80% 범위", "실제(환산 A)", "실제(환산 B)", "기관 예보 시간대(토·일)"], loc="lower right", ncol=5, frameon=False, fontsize=6.9, bbox_to_anchor=(0.995, -0.015), handlelength=1.6)
fig.savefig(f"{OUT}/fig2_forecast.png")
print("ok")
