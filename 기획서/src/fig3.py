import json, math
from common import *
from matplotlib.patches import Polygon, FancyBboxPatch
G = json.load(open(f"{DATA}/spatial/places.geojson"))["features"]
GF = json.load(open(f"{DATA}/spatial/gate_forecast_2026-11-27_29.json"))
sat = [d for d in GF["days"] if d["date"] == "2026-11-28"][0]
LAT0 = 37.518
def xy(lon, lat):
    return ((lon - 127.125) * 111320 * math.cos(math.radians(LAT0)), (lat - LAT0) * 110574)
P = {}
for f in G:
    p = f["properties"]; lon, lat = f["geometry"]["coordinates"]
    P[p["name"]] = (p.get("kind") or p.get("type"), xy(lon, lat), p)
fig, ax = plt.subplots(figsize=(6.6, 4.1))
fig.subplots_adjust(left=0.005, right=0.995, top=0.995, bottom=0.005)
ax.set_aspect("equal"); ax.axis("off")
# park outline: convex hull of all gates (schematic)
gates = [v[1] for k, v in P.items() if v[0] == "gate"]
def hull(pts):
    pts = sorted(pts)
    def cross(o, a, b): return (a[0]-o[0])*(b[1]-o[1]) - (a[1]-o[1])*(b[0]-o[0])
    lo, up = [], []
    for p in pts:
        while len(lo) >= 2 and cross(lo[-2], lo[-1], p) <= 0: lo.pop()
        lo.append(p)
    for p in reversed(pts):
        while len(up) >= 2 and cross(up[-2], up[-1], p) <= 0: up.pop()
        up.append(p)
    return lo[:-1] + up[:-1]
H = hull(gates)
ax.add_patch(Polygon(H, closed=True, fc="#f2f6f0", ec="#c9d6c4", lw=0.8, zorder=0))
# other gates
for k, (kind, (x, y), p) in P.items():
    if kind == "gate" and k not in ("동2문", "남2문", "북2문"):
        ax.plot(x, y, "o", ms=2.6, color="#b5b5b5", zorder=2)
# parking zones
for k, (kind, (x, y), p) in P.items():
    if kind == "parking_zone":
        ax.plot(x, y, "s", ms=4.2, color="#5c5c5c", mec="white", mew=0.6, zorder=3)
        lab = k + (f" {p['spaces']}면" if p.get("spaces") else "")
        dx, dy, ha = 18, 0, "left"
        if k in ("P1A",): dx, dy, ha = -18, -12, "right"
        if k in ("P1",): dx, dy, ha = -18, 14, "right"
        if k in ("P1B",): dx, dy, ha = 18, -14, "left"
        ax.text(x + dx, y + dy, lab, fontsize=6.8, color="#4a4a4a", ha=ha, va="center", zorder=4)
# venues
show = {"KSPO DOME(올림픽체조경기장)": ("KSPO DOME\n(조용필)", True, (-25, 30), "right"),
        "올림픽홀·뮤즈라이브": ("올림픽홀\n(다이나믹 듀오)", True, (-30, -40), "right"),
        "티켓링크 라이브 아레나(핸드볼경기장)": ("핸드볼경기장", False, (-25, 22), "right"),
        "우리금융아트홀(올림픽역도경기장)": ("우리금융아트홀", False, (-20, 28), "right"),
        "K-아트홀(태권도공연장)": ("K-아트홀", False, (-25, -18), "right"),
        "올림픽수영경기장": ("수영경기장", False, (-22, 0), "right")}
for k, (lab, hot, (dx, dy), ha) in show.items():
    kind, (x, y), p = P[k]
    ax.plot(x, y, "D", ms=5.0 if hot else 3.6, color=NAVY if hot else "#9a9a9a", mec="white", mew=0.6, zorder=3)
    ax.text(x + dx, y + dy, lab, fontsize=7.4 if hot else 6.8, color=NAVY if hot else "#7a7a7a", ha=ha, va="center",
            fontweight="bold" if hot else "normal", linespacing=1.15, zorder=4)
# station
for k in ("올림픽공원역 3번 출구(5·9호선)",):
    kind, (x, y), p = P[k]
    ax.plot(x, y, marker="s", ms=6.5, color="white", mec="#6a4ce2", mew=1.2, zorder=3)
    ax.text(x + 22, y + 26, "올림픽공원역\n(5·9호선)", fontsize=6.8, color="#6a4ce2", ha="left", va="bottom", linespacing=1.1)
# main gates
off = {"북2문": (60, 45, "left"), "동2문": (55, -55, "left"), "남2문": (-50, -60, "right")}
for name in ("북2문", "동2문", "남2문"):
    kind, (x, y), p = P[name]
    gk = name[:-1]
    d = sat["gates"][gk]
    r = 7 + 9 * math.sqrt(d["cars"] / 736)
    ax.plot(x, y, "o", ms=r, color=GATE_COL[gk], mec="white", mew=1.2, zorder=6)
    dx, dy, ha = off[name]
    ax.plot([x, x + dx * 0.85], [y, y + dy * 0.85], color=INK2, lw=0.5, zorder=5)
    ax.text(x + dx, y + dy, f"{name}  {d['share']*100:.0f}% · {d['cars']:,}대\n절반 {d['half_min']}분 · 90% {d['p90_min']}분",
            fontsize=7.6, color=INK, ha=ha, va="center", linespacing=1.3, zorder=7,
            bbox=dict(fc="white", ec=GATE_COL[gk], lw=0.9, boxstyle="round,pad=0.35"))
# extent: east part of park
xs = [v[1][0] for v in P.values()]; ys = [v[1][1] for v in P.values()]
y_min, y_max = -840, 960
asp = 6.6 / 4.1
cx = -150
x_min, x_max = cx - (y_max - y_min) * asp / 2, cx + (y_max - y_min) * asp / 2
ax.set_xlim(x_min, x_max); ax.set_ylim(y_min, y_max)
# scale bar + north
sx, sy = x_min + 90, y_max - 330
ax.plot([sx, sx + 200], [sy, sy], color=INK, lw=1.2); ax.plot([sx, sx], [sy - 12, sy + 12], color=INK, lw=1.0); ax.plot([sx + 200, sx + 200], [sy - 12, sy + 12], color=INK, lw=1.0)
ax.text(sx + 100, sy + 22, "200m", fontsize=6.4, ha="center", va="bottom", color=INK)
ax.annotate("", xy=(sx + 12, sy + 230), xytext=(sx + 12, sy + 110), arrowprops=dict(arrowstyle="-|>", color=INK, lw=0.9))
ax.text(sx + 12, sy + 245, "N", fontsize=7, ha="center", va="bottom", color=INK, fontweight="bold")
# key (compact) + attribution
ax.text(x_min + 40, y_min + 30, "●  본 주차장 차량 출입문(원 크기: 퇴장 예보 대수)     ■  주차 구역(면수)     ◆  공연장     ·  다른 출입문",
        fontsize=6.9, color=INK2, ha="left", va="bottom")
ax.text(x_max - 30, y_min + 30, "© OpenStreetMap contributors", fontsize=6.6, color=INK2, ha="right", va="bottom")
fig.savefig(f"{OUT}/fig3_gates.png")
print("ok", [round(v,1) for v in (x_min,x_max,y_min,y_max)])
