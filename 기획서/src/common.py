import os
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from matplotlib import font_manager as fm

FONT = "/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc"
FONT_B = "/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc"
for f in (FONT, FONT_B):
    try:
        fm.fontManager.addfont(f)
    except Exception:
        pass
plt.rcParams.update({
    "font.family": "Noto Sans CJK KR",
    "font.size": 8,
    "axes.edgecolor": "#c2c2c2",
    "axes.linewidth": 0.6,
    "axes.labelcolor": "#666666",
    "xtick.color": "#666666",
    "ytick.color": "#666666",
    "xtick.major.width": 0.6,
    "ytick.major.width": 0.6,
    "xtick.major.size": 2.5,
    "ytick.major.size": 0,
    "axes.grid": True,
    "axes.grid.axis": "y",
    "grid.color": "#e7e7e7",
    "grid.linewidth": 0.6,
    "axes.spines.top": False,
    "axes.spines.right": False,
    "axes.spines.left": False,
    "savefig.dpi": 220,
    "figure.dpi": 110,
})

INK = "#191919"
INK2 = "#666666"
BLUE = "#257de0"
BLUE_BAND = "#cce3fd"
ORANGE = "#f47230"
AQUA = "#00b894"
GRAY_WIN = "#eeeeee"
NAVY = "#1C3D62"
# 화면(web/src/styles/tokens.css)과 같은 색: 예보 선 navy, 범위 띠, 칩, 테두리
NAVY_BAND = "#d9e5f2"
CHIP = "#eef2f7"
CHIP_EDGE = "#c9d6e4"
GATE_COL = {"동2": BLUE, "남2": ORANGE, "북2": AQUA}
DATA = os.environ.get("PF_DATA", "/mnt/user-data/uploads/공공데이터공모")
OUT = os.environ.get("PF_FIG", "/home/claude/plan/fig")
