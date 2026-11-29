# 그림 5: 서비스 화면 캡처(PC·모바일)를 한 장으로. 입력: 화면 캡처 PNG 두 장(PF_SHOT_DESK, PF_SHOT_MOB), 출력: PF_FIG/fig5_screen.png
import os
from PIL import Image, ImageDraw, ImageFont
FIG = os.environ.get("PF_FIG", "/home/claude/plan/fig/")
DESK = os.environ["PF_SHOT_DESK"]; MOB = os.environ["PF_SHOT_MOB"]
FONT = "/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc"
BOLD = "/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc"
W = 1452; GAP = 36; PAD = 8; LABEL_H = 46; H = 680
d = Image.open(DESK).convert("RGB"); m = Image.open(MOB).convert("RGB")
d = d.crop((0, 0, d.width, int(d.width * 0.656)))          # 머리말·공연 카드·그래프·지도 윗부분
dh = H; dw = round(d.width * dh / d.height)
mh = H; mw = round(m.width * mh / m.height)
scale = (W - GAP - 4 * PAD) / (dw + mw)
dw, dh, mw, mh = round(dw * scale), round(dh * scale), round(mw * scale), round(mh * scale)
d = d.resize((dw, dh), Image.LANCZOS); m = m.resize((mw, mh), Image.LANCZOS)
canvas = Image.new("RGB", (W, LABEL_H + max(dh, mh) + 2 * PAD), "white")
dr = ImageDraw.Draw(canvas)
try:
    f = ImageFont.truetype(BOLD, 24, index=1)
except Exception:
    f = ImageFont.truetype(FONT, 24, index=1)
x0 = PAD; y0 = LABEL_H
dr.text((x0, 8), "(가) PC 화면", font=f, fill="#191919")
canvas.paste(d, (x0, y0)); dr.rectangle([x0 - 1, y0 - 1, x0 + dw, y0 + dh], outline="#c9d6e4", width=2)
x1 = x0 + dw + GAP
dr.text((x1, 8), "(나) 모바일 화면", font=f, fill="#191919")
canvas.paste(m, (x1, y0)); dr.rectangle([x1 - 1, y0 - 1, x1 + mw, y0 + mh], outline="#c9d6e4", width=2)
canvas = canvas.crop((0, 0, max(x1 + mw + PAD, W), y0 + max(dh, mh) + PAD))
out = os.path.join(FIG, "fig5_screen.png"); canvas.save(out, optimize=True)
print("ok", canvas.size, round(canvas.height / canvas.width, 4))
