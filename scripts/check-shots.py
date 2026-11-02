"""对端到端截图做客观检查：尺寸、是否空白、是否有彩色图表、内容密度。"""
from pathlib import Path
from PIL import Image
import sys

d = Path('.tmp/e2e')
files = sorted(d.glob('*.png'))
if not files:
    print('no screenshots')
    sys.exit(1)

for f in files:
    im = Image.open(f).convert('RGB')
    w, h = im.size
    small = im.resize((max(1, w // 2), max(1, h // 2)))
    px = list(small.getdata())
    n = len(px)
    white = sum(1 for p in px if p[0] > 248 and p[1] > 248 and p[2] > 248)
    dark = sum(1 for p in px if p[0] < 110 and p[1] < 120 and p[2] < 140)
    # 彩色像素：通道差异明显（图表/徽章）
    colored = sum(1 for p in px if max(p) - min(p) > 40 and not (p[0] > 245 and p[1] > 245))
    blues = sum(1 for p in px if p[2] > p[0] + 25 and p[2] > 120)
    print(
        f'{f.name:34s} {w:5d}x{h:5d}  white={white/n:5.1%}  dark={dark/n:5.1%}  '
        f'colored={colored/n:5.1%}  blue={blues/n:5.1%}'
    )