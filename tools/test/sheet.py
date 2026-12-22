"""Puts many photos on one page so they can be looked at together:  python3 sheet.py OUT.jpg COLUMNS WIDTH 'out/shots/*.jpg'   (needs Pillow)"""
import glob, os, sys
from PIL import Image, ImageDraw
out, cols, w, fs = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]), sorted(glob.glob(sys.argv[4]))
ims = [Image.open(f).convert('RGB') for f in fs]; hs = [int(w * i.height / i.width) for i in ims]; h = max(hs); rows = -(-len(ims) // cols)
S = Image.new('RGB', (cols * w, rows * h), 'white'); d = ImageDraw.Draw(S)
for k, i in enumerate(ims): x, y = (k % cols) * w, (k // cols) * h; S.paste(i.resize((w, hs[k])), (x, y)); d.text((x + 6, y + 4), os.path.basename(fs[k])[:-4], fill=(220, 0, 60))
S.save(out, quality=88); print(out, S.size)
