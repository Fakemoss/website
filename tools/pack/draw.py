"""Le devant du paquet de cigarettes (room-pack.ts) : paquet neutre, avertissement en noir, des poumons envahis de mousse. Tout est dessiné ici.
Usage : python draw.py libre-franklin.ttf sortie.png [aperçu.png]   (Pillow, numpy)"""
import sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont, ImageChops

W, H, K = 165, 264, 6
rng = np.random.default_rng(11)
def font(size, weight):
    f = ImageFont.truetype(sys.argv[1], round(size * K)); f.set_variation_by_axes([weight]); return f
def cloud(w, h, cells, octaves=4):
    out, amp = np.zeros((h, w)), 1.
    for o in range(octaves):
        n = cells * 2 ** o; out += amp * np.array(Image.fromarray(rng.random((max(2, round(n * h / w)), n)).astype('float32')).resize((w, h), Image.BICUBIC)); amp *= .55
    out -= out.min(); return out / out.max()
def mix(a, b, k): return np.array(a) * (1 - k[..., None]) + np.array(b) * k[..., None]
def rounded(pts, blur):
    m = Image.new('L', (W * K, H * K), 0); ImageDraw.Draw(m).polygon([(x * K, y * K) for x, y in pts], fill=255)
    return m.filter(ImageFilter.GaussianBlur(blur * K)).point(lambda p: max(0, min(255, (p - 118) * 18)))

im = Image.new('RGB', (W * K, H * K), (74, 72, 54)); d = ImageDraw.Draw(im)
# --- L'avertissement, sur le couvercle ---
d.rectangle([5 * K, 5 * K, (W - 5) * K, 80 * K], fill=(12, 12, 12))
for i, line in enumerate(('SMOKING', 'CAUSES', 'LUNG CANCER')): d.text((W * K / 2, (19.5 + i * 23) * K), line, font=font(20.4, 800), fill=(248, 248, 246), anchor='mm')
# --- La photo : une radio de table d'opération, et la mousse qui gagne ---
top, low = 84, 204
photo = mix((58, 30, 30), (22, 14, 18), cloud(W * K, H * K, 5))
def lung(side):
    c, s = W / 2, side
    return [(c + s * x, y) for x, y in ((9, 122), (13, 106), (24, 96), (37, 96), (49, 108), (58, 128), (64, 152), (66, 176), (60, 191), (46, 194), (32, 186), (20, 182), (13, 172), (15, 156), (10, 140))]
pipe = Image.new('L', im.size, 0); p = ImageDraw.Draw(pipe); c = W / 2
for a, b, w in (((c, 84), (c, 116), 9), ((c, 114), (c - 17, 134), 7), ((c, 114), (c + 17, 134), 7)): p.line([(a[0] * K, a[1] * K), (b[0] * K, b[1] * K)], fill=255, width=w * K); p.ellipse([(b[0] - w / 2) * K, (b[1] - w / 2) * K, (b[0] + w / 2) * K, (b[1] + w / 2) * K], fill=255)
yy, xx = np.mgrid[0:H * K, 0:W * K] / K; k = np.array(pipe.filter(ImageFilter.GaussianBlur(K * .5))) / 255.; ring = .72 + .28 * np.sin(yy * 1.9); photo = photo * (1 - k[..., None]) + np.array((226, 176, 158)) * ring[..., None] * k[..., None]
flesh = cloud(W * K, H * K, 14, 5); vein = np.abs(cloud(W * K, H * K, 9, 4) - .5) * 2
for side in (-1, 1):
    m = rounded(lung(side), 2.4); inner = np.array(m.filter(ImageFilter.GaussianBlur(5 * K))).astype(float) / 255
    tone = mix((132, 44, 46), (232, 142, 128), np.clip(flesh * .9 + (inner - .6) * .9, 0, 1)); tone = tone * (0.62 + .38 * np.clip(vein * 6, 0, 1))[..., None]
    tone *= (.55 + .55 * np.clip(inner, 0, 1))[..., None]; k = np.array(m).astype(float) / 255; photo = photo * (1 - k[..., None]) + tone * k[..., None]
# la mousse : des coussins serrés, plus clairs au sommet, qui débordent
body = np.maximum(np.array(rounded(lung(-1), 2.4)), np.array(rounded(lung(1), 2.4))) / 255.; near = np.array(Image.fromarray((body * 255).astype('uint8')).filter(ImageFilter.GaussianBlur(3 * K))) / 255.
patch = cloud(W * K, H * K, 6, 3); grow = np.clip((patch + .16 * (yy - 140) / 50 - .47) * 9, 0, 1) * np.clip(near * 3 - .5, 0, 1)
tuft = np.zeros((H * K, W * K)); 
for _ in range(5200):
    x, y, r = rng.random() * W, top + rng.random() * (low - top), .8 + rng.random() * 2.1; j, i = int(y * K), int(x * K)
    if grow[j, i] < .5: continue
    q = int(r * K); y0, y1, x0, x1 = max(0, j - q), min(H * K, j + q), max(0, i - q), min(W * K, i + q)
    dy, dx = np.mgrid[y0 - j:y1 - j, x0 - i:x1 - i]; dome = np.clip(1 - (dx ** 2 + dy ** 2) / q ** 2, 0, 1); lit = dome * (.75 - .35 * dy / q - .25 * dx / q) + .12; spot = tuft[y0:y1, x0:x1]; spot[dome > 0] = lit[dome > 0] * (.75 + rng.random() * .4)
k = np.clip(tuft * 12, 0, 1); fuzz = np.clip(tuft * (.8 + .5 * cloud(W * K, H * K, 90, 2)), 0, 1.15)
shade = np.array(Image.fromarray((k * 255).astype('uint8')).filter(ImageFilter.GaussianBlur(2 * K))) / 255.; photo *= (1 - .5 * shade * (1 - k))[..., None]
photo = photo * (1 - k[..., None]) + mix((22, 44, 14), (164, 198, 66), np.clip(fuzz, 0, 1)) * k[..., None]
wet = np.clip((cloud(W * K, H * K, 26, 3) - .74) * 9, 0, 1) * body * (1 - k); photo += wet[..., None] * 120
im.paste(Image.fromarray(np.clip(photo, 0, 255).astype('uint8')).crop((5 * K, top * K, (W - 5) * K, low * K)), (5 * K, top * K))
# --- Le nom, tout petit, comme sur un paquet neutre ---
d.text((W * K / 2, 222 * K), 'Fake Moss', font=font(17, 500), fill=(214, 212, 196), anchor='mm'); d.text((W * K / 2, 241 * K), 'Green', font=font(11, 500), fill=(190, 188, 170), anchor='mm'); d.text(((W - 12) * K, 253 * K), '20', font=font(9, 500), fill=(190, 188, 170), anchor='mm')
# --- Le carton : bords usés, un reflet de cellophane ---
a = np.array(im).astype(float); edge = np.minimum(np.minimum(xx, W - xx), np.minimum(yy, H - yy)); a += (np.exp(-edge / .9) * (18 + 40 * cloud(W * K, H * K, 40, 2)))[..., None]
a += (13 * np.exp(-((xx + yy * .35 - 78) / 9) ** 2) + 8 * np.exp(-((xx + yy * .35 - 104) / 3) ** 2))[..., None]
out = Image.fromarray(np.clip(a, 0, 255).astype('uint8')).resize((W, H), Image.BOX); out.quantize(128, Image.MEDIANCUT, dither=Image.NONE).save(sys.argv[2], optimize=True)
if len(sys.argv) > 3: out.resize((W * 4, H * 4), Image.NEAREST).save(sys.argv[3])
