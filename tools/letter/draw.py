"""Le papier à lettres glissé sous la porte (room-favour.ts) : quadrillage lavande, bords ondulés, coins citron, un dobermann et le cochon de la pièce.
Tout est dessiné ici, en grand, puis réduit en pixels. Usage : python draw.py kaushan-script.ttf sortie.png [aperçu.png]   (Pillow, numpy)"""
import math, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont, ImageChops

W, H, K = 240, 360, 8
INK = (38, 26, 44)
rng = np.random.default_rng(4)

def smooth(pts, closed=True, n=14):
    """Une courbe souple par ces points (Catmull-Rom)."""
    p, out = [np.array(q, float) for q in pts], []
    m = len(p)
    for i in range(m if closed else m - 1):
        a, b, c, d = (p[(i + k) % m] if closed else p[min(max(i + k, 0), m - 1)] for k in (-1, 0, 1, 2))
        for t in np.linspace(0, 1, n, endpoint=False):
            out.append(.5 * ((2 * b) + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    if not closed: out.append(p[-1])
    return [tuple(q) for q in out]

def oval(x, y, rx, ry, turn=0, n=60):
    c, s = math.cos(math.radians(turn)), math.sin(math.radians(turn))
    return [(x + rx * math.cos(a) * c - ry * math.sin(a) * s, y + rx * math.cos(a) * s + ry * math.sin(a) * c) for a in np.linspace(0, 2 * math.pi, n, endpoint=False)]

class Sheet:
    def __init__(self): self.im = Image.new('RGBA', (W * K, H * K), (0, 0, 0, 0))
    def big(self, pts): return [(x * K, y * K) for x, y in pts]
    def layer(self, im, mask=None):
        if mask is not None: im.putalpha(ImageChops.multiply(im.getchannel('A'), mask))
        self.im.alpha_composite(im)
    def line(self, pts, color=INK, w=1.1, closed=False, alpha=255, thin=False):
        im = Image.new('RGBA', self.im.size, (0, 0, 0, 0)); d = ImageDraw.Draw(im); p = self.big(pts); p = p + [p[0]] if closed else p
        for i, (a, b) in enumerate(zip(p, p[1:])): # le trait s'affine aux deux bouts
            r = w * K / 2 * (1 if not thin else .35 + .65 * math.sin(math.pi * min(1, (i + 1) / len(p)))); d.line([a, b], fill=(*color, alpha), width=max(1, round(2 * r))); d.ellipse([b[0] - r, b[1] - r, b[0] + r, b[1] + r], fill=(*color, alpha))
        self.layer(im)
    def shape(self, pts, fill, w=1.1, shade=None, light=None, ink=INK):
        """Une forme cernée ; `shade` : une ombre douce en bas à droite, `light` : un reflet en haut à gauche."""
        mask = Image.new('L', self.im.size, 0); ImageDraw.Draw(mask).polygon(self.big(pts), fill=255)
        im = Image.new('RGBA', self.im.size, (*fill, 255)); xs, ys = zip(*pts); size = max(max(xs) - min(xs), max(ys) - min(ys))
        for tint, way in ((shade, -1), (light, 1)):
            if not tint: continue
            off = Image.new('L', self.im.size, 0); ImageDraw.Draw(off).polygon([(x + way * size * .13 * K, y + way * size * .13 * K) for x, y in self.big(pts)], fill=255)
            edge = ImageChops.subtract(mask, off).filter(ImageFilter.GaussianBlur(float(size) * .045 * K)); im.paste(Image.new('RGBA', im.size, (*tint, 255)), (0, 0), edge)
        self.layer(im, mask)
        if w: self.line(pts, ink, w, closed=True)

s = Sheet()
# --- Le papier : lavande, plus rose vers le bas, un grain, un quadrillage tracé à la main ---
yy, xx = np.mgrid[0:H * K, 0:W * K] / K
u = np.clip((yy / H) * .75 + abs(xx / W - .5) * .5, 0, 1)[..., None]
base = np.array([238, 233, 250]) * (1 - u) + np.array([246, 218, 240]) * u
grain = np.kron(rng.normal(0, 2.2, (H * 2, W * 2)), np.ones((K // 2, K // 2)))[..., None]
s.im = Image.fromarray(np.dstack([np.clip(base + grain, 0, 255), np.full((H * K, W * K), 255)]).astype('uint8'), 'RGBA')
for i in range(1, 17):
    a = i * 14.4; s.line([(a + .5 * math.sin(y / 23 + i * 2.1) + .3 * math.sin(y / 7 + i), y) for y in range(0, H + 4, 4)], (203, 188, 228), .7, alpha=170)
for i in range(1, 25):
    a = i * 14.4; s.line([(x, a + .5 * math.sin(x / 21 + i * 1.7) + .3 * math.sin(x / 6 + i)) for x in range(0, W + 4, 4)], (203, 188, 228), .7, alpha=170)

# --- Le croquis rose, en bas à gauche : le même chien, une lettre dans les pattes ---
P = (236, 130, 184)
def sketch(pts, closed=False, w=.95):
    for k in range(2): s.line([(x + rng.normal(0, .12) + k * .7, y + rng.normal(0, .12) - k * .5) for x, y in smooth(pts, closed)], P, w, closed, alpha=125)
def wash(pts, a=60):
    im = Image.new('RGBA', s.im.size, (0, 0, 0, 0)); ImageDraw.Draw(im).polygon(s.big(pts), fill=(*P, a)); s.layer(im)
sketch([(30, 236), (24, 212), (27, 190), (39, 206), (45, 227)]); sketch([(60, 227), (68, 206), (82, 192), (83, 214), (76, 236)]); wash(smooth([(31, 228), (29, 206), (39, 216), (42, 228)])); wash(smooth([(65, 228), (72, 212), (79, 206), (77, 222), (73, 234)]))
sketch([(29, 240), (37, 227), (52, 223), (68, 227), (77, 240), (74, 256), (62, 266), (50, 268), (36, 262), (29, 250)], True)
sketch([(40, 252), (52, 246), (66, 251), (68, 261), (54, 268), (40, 263)], True); wash(oval(53, 251, 6, 4), 110); sketch(oval(53, 251, 6, 4), True)
for x in (43, 63): sketch([(x - 5, 241), (x, 238), (x + 5, 241)]); sketch([(x - 4, 243), (x, 245), (x + 4, 243)])
sketch([(47, 260), (53, 263), (60, 259)]); sketch([(36, 266), (26, 282), (25, 306), (30, 318)]); sketch([(70, 264), (80, 280), (82, 300)])
letter = [(44, 276), (84, 268), (92, 298), (52, 307)]; wash(letter, 34); sketch([*letter[:1], letter[1]]); sketch(letter[1:3]); sketch(letter[2:]); sketch([letter[3], letter[0]])
for k in range(4): sketch([(51 + k * 1.6, 283 + k * 5.4), (66 + k * 1.6, 280 + k * 5.4), (79 + k * 1.6 - (k == 3) * 14, 277.5 + k * 5.4 + (k == 3) * 3)], w=.7)
sketch(oval(43, 291, 8, 6, 20), True); sketch(oval(90, 283, 8, 6, 60), True)
for x, r in ((16, -14), (76, 12)): sketch(oval(x, 337, 27, 32, r), True, 1.1); wash(oval(x, 345, 13, 10, r), 70); [wash(oval(x + dx, 324 + dy, 4.4, 5.6, dx * 2), 70) for dx, dy in ((-14, 4), (-5, -4), (6, -4), (15, 4))]
def heart(x, y, r, turn=0):
    c, q = math.cos(turn), math.sin(turn); return [(x + r * (a * c - b * q), y + r * (a * q + b * c)) for a, b in ((math.sin(t) ** 3, -(13 * math.cos(t) - 5 * math.cos(2 * t) - 2 * math.cos(3 * t) - math.cos(4 * t)) / 16) for t in np.linspace(0, 2 * math.pi, 50, endpoint=False))]
for x, y, r, t in ((95, 252, 6, .3), (107, 264, 4, -.2), (101, 236, 4.6, -.35)): wash(heart(x, y, r, t), 110); sketch(heart(x, y, r, t), True, .8)

# --- Le cochon dans son enveloppe, en haut à gauche ---
PIG, DIM, PALE = (246, 160, 172), (222, 112, 136), (255, 208, 210)
s.shape(smooth([(44, 58), (52, 52), (57, 58), (52, 65), (45, 65)]), PIG, shade=DIM) # la patte qui dépasse
s.shape(smooth([(27, 65), (36, 63), (41, 69), (36, 75), (27, 74)]), PIG, shade=DIM)
s.shape([(14, 45), (48, 34), (57, 57), (24, 70)], (190, 232, 226), shade=(132, 196, 190))
s.shape(smooth([(18, 27), (19, 17), (28, 22)]), PIG, shade=DIM); s.shape(smooth([(40, 19), (48, 11), (50, 23)]), PIG, shade=DIM)
s.shape(oval(33.5, 31, 15, 13, -14), PIG, shade=DIM, light=PALE)
s.shape(oval(34, 35, 6.4, 4.6, -14), PALE, shade=PIG)
for x, y in ((32, 35.6), (36.2, 34.5)): s.shape(oval(x, y, .9, 1.5, -14), (150, 52, 80), 0)
for x, y in ((26.5, 28.5), (38.5, 25.3)): s.line(smooth([(x - 2.4, y + .8), (x, y - 1.5), (x + 2.4, y - .2)], False), w=1.1) # il rit
s.line(smooth([(30, 41), (35, 42.4), (39, 38.8)], False), w=.9)
s.shape([(14, 45), (34, 53), (48, 34), (57, 57), (24, 70)], (206, 240, 234), shade=(150, 208, 202)); s.line([(24, 70), (32.6, 52)], w=.9); s.line([(57, 57), (36, 51)], w=.9)
s.shape(heart(37.5, 60.5, 3.2, -.35), (232, 60, 120), .8)
s.shape(smooth([(17, 46), (9, 39), (7, 30), (12, 28), (16, 34), (22, 42)]), PIG, shade=DIM) # il fait signe
for a, b in (((4, 25), (2.4, 21.4)), ((9, 23), (9, 19)), ((14, 24.4), (16, 21))): s.line([a, b], (232, 60, 120), 1)

# --- Le sol et le dobermann aux gros pieds, qui écrit, en bas à droite ---
s.shape(smooth([(132, 366), (138, 351), (152, 347), (176, 349), (206, 346), (232, 349), (246, 356), (246, 368)]), (214, 226, 92), 0, shade=(150, 188, 66), light=(238, 240, 140))
for x, y, h in ((139, 352, 5), (144, 350, 7), (149, 351, 4), (235, 351, 7), (230, 350, 5)): s.line([(x, y), (x + rng.normal(0, 1.4), y - h)], (120, 164, 56), 1)
FUR, SHEEN, NIGHT, RUST, GOLD, PINK = (54, 48, 62), (112, 104, 130), (26, 22, 34), (206, 122, 58), (240, 176, 104), (250, 168, 200)
s.shape(smooth([(172, 312), (190, 304), (207, 312), (212, 338), (190, 348), (168, 338)]), FUR, shade=NIGHT, light=SHEEN) # le corps
s.shape(smooth([(182, 316), (190, 313), (198, 316), (196, 328), (190, 332), (184, 328)]), RUST, .6, shade=(160, 84, 40))
s.shape(smooth([(175, 283), (165, 262), (166, 238), (179, 252), (187, 276)]), FUR, shade=NIGHT, light=SHEEN); s.shape(smooth([(174, 273), (169, 257), (169.6, 246), (177, 256), (182, 272)]), PINK, .5, shade=(216, 110, 156))
s.shape(smooth([(194, 275), (203, 252), (217, 240), (217, 263), (207, 284)]), FUR, shade=NIGHT, light=SHEEN); s.shape(smooth([(199, 273), (206, 257), (213.6, 248), (212.6, 262), (205, 277)]), PINK, .5, shade=(216, 110, 156))
s.shape(smooth([(168, 293), (171, 277), (183, 269), (199, 269), (211, 278), (213, 294), (206, 307), (191, 312), (175, 307)]), FUR, shade=NIGHT, light=SHEEN)
s.shape(smooth([(170, 299), (178, 293), (190, 291), (203, 293), (211, 300), (207, 311), (191, 317), (174, 310)]), RUST, .9, shade=(166, 88, 42), light=GOLD) # le museau
for x in (173.5, 207.5): # les joues
    im = Image.new('RGBA', s.im.size, (0, 0, 0, 0)); ImageDraw.Draw(im).polygon(s.big(oval(x, 300, 5.4, 3.6)), fill=(255, 96, 130, 190)); s.layer(im.filter(ImageFilter.GaussianBlur(K * 1.1)))
for x, r in ((180, -14), (201, 14)):
    s.shape(oval(x, 275.4, 3.4, 2, r), RUST, 0); s.shape(oval(x, 285, 5.8, 6.6), (252, 250, 246), 1); s.shape(oval(x + (190.5 - x) * .16, 287.6, 2.5, 3), (34, 22, 30), 0); s.shape(oval(x + (190.5 - x) * .16 - .9, 286.4, .9, .9), (255, 255, 255), 0)
    s.shape(smooth([(x - 6, 284.6), (x - 4.4, 279.4), (x, 277.6), (x + 4.4, 279.4), (x + 6, 284.6), (x, 283.4)]), FUR, .9, light=SHEEN) # la paupière, il s'applique
s.shape(smooth([(183, 295), (190.5, 292.6), (198, 295), (195, 300.6), (190.5, 302), (186, 300.6)]), (30, 22, 30), .6); s.shape(oval(188, 295.8, 2, 1, -10), (170, 160, 180), 0)
s.line([(190.5, 302), (190.5, 306)], w=.9); s.line(smooth([(180, 305), (185, 308.6), (190.5, 306), (196, 308.6), (201, 305)], False), w=1)
s.shape(smooth([(193, 308), (198.6, 307), (199.4, 313), (196, 315.6), (193, 313)]), (244, 110, 150), .8, shade=(206, 66, 112)) # le bout de langue
s.shape(smooth([(174, 313), (190.5, 319), (207, 313), (206, 318), (190.5, 324), (175, 318)]), (232, 60, 120), .8, shade=(170, 30, 84)); s.shape(oval(190.5, 324, 3, 3), (250, 214, 90), .8)
for x, y, r in ((157, 327, -12), (223, 329, 12)): # les pieds
    s.shape(oval(x, y, 18, 25, r), FUR, 1.3, shade=NIGHT, light=SHEEN); s.shape(oval(x, y + 1, 14.4, 21, r), RUST, 0, shade=(166, 88, 42), light=GOLD)
    s.shape(smooth([(x - 9, y + 9), (x - 6, y + 1), (x, y - 2), (x + 6, y + 1), (x + 9, y + 9), (x + 5, y + 16), (x, y + 14), (x - 5, y + 16)]), PINK, .8, shade=(224, 112, 160), light=(255, 214, 228))
    for dx, dy, t in ((-10, -5, -24), (-4, -13, -8), (4.4, -13, 8), (10, -5, 24)): s.shape(oval(x + dx, y + dy, 3.1, 4.8, t), PINK, .8, shade=(224, 112, 160), light=(255, 214, 228))
s.shape([(168, 345), (207, 341), (216, 356), (173, 361)], (255, 252, 240), 1, shade=(224, 214, 206))
for k in range(3): s.line(smooth([(175 + k * 1.8 + i * 2.6, 347.6 + k * 3.6 - i * .27 + (i % 2) * .9) for i in range(10 - k * 2)], False), (92, 70, 190), .8)
s.shape(smooth([(206, 318), (212, 328), (208, 339), (201, 342), (197, 337), (201, 329), (199, 321)]), FUR, shade=NIGHT, light=SHEEN); s.shape(oval(201, 339.4, 5.4, 4.2, -10), RUST, 1, shade=(166, 88, 42), light=GOLD)
s.shape([(196.4, 347), (198.6, 343), (214.6, 322), (217.6, 324.4), (201, 345)], (240, 70, 128), .9, shade=(170, 30, 84)); s.shape([(196.4, 347), (198.6, 343), (201, 345)], (246, 206, 92), .7)
s.shape(smooth([(177, 322), (171, 331), (173, 341), (180, 344), (183, 338), (180, 330), (184, 324)]), FUR, shade=NIGHT, light=SHEEN); s.shape(oval(178.6, 341, 5.2, 4, 10), RUST, 1, shade=(166, 88, 42), light=GOLD)
s.shape([(146, 350), (158, 350), (159.6, 361), (144.4, 361)], (74, 96, 196), 1, shade=(38, 48, 128), light=(156, 178, 246)); s.shape([(148.4, 345.6), (155.6, 345.6), (156, 350), (148, 350)], (40, 34, 60), .9) # l'encrier

# --- L'en-tête, d'un coup de feutre ---
font = ImageFont.truetype(sys.argv[1], 23 * K); word = Image.new('L', s.im.size, 0); d = ImageDraw.Draw(word); d.text((139 * K, 26 * K), 'One Night Only', font=font, fill=255, anchor='mm')
word = word.rotate(4, center=(139 * K, 26 * K), resample=Image.BICUBIC); s.layer(Image.new('RGBA', s.im.size, (198, 28, 142, 255)), word)
s.line(smooth([(76, 47), (118, 40.6), (166, 36), (208, 35)], False), (198, 28, 142), 2.2, thin=True)
for a, b, c in (((146, 13), (143, 8), (137, 7)), ((148, 12), (149, 6), (154, 3)), ((151, 13), (156, 9), (162, 10))): s.line(smooth([a, b, c], False), (198, 28, 142), 1.6, thin=True)

# --- Les coins citron, déchirés, et les bords ondulés ---
LIME = (222, 228, 112)
for pts in ([(0, 0), (52, 0), (47, 5), (41, 4), (36, 9), (28, 8), (22, 13), (15, 11), (9, 17), (0, 18)], [(174, 0), (240, 0), (240, 22), (233, 20), (228, 15), (220, 16), (214, 10), (205, 11), (197, 5), (186, 6)]):
    torn = [pts[0]] + [p for p in pts[1:]]; s.shape([(x, y + 1.6) for x, y in torn], (255, 255, 255), 0); s.shape(torn, LIME, 0, shade=(196, 206, 80))
mask = Image.new('L', s.im.size, 0); left = [(2.4 + 2.2 * math.sin(y / 8.6) + .8 * math.sin(y / 3.1), y) for y in range(0, H + 1)]; right = [(W - 2.4 - 2.2 * math.sin(y / 8.9 + 1) - .8 * math.sin(y / 3.4), y) for y in range(H, -1, -1)]
edge = left + right; ImageDraw.Draw(mask).polygon(s.big(edge), fill=255); white = Image.new('RGBA', s.im.size, (0, 0, 0, 0)); d = ImageDraw.Draw(white)
for side in (left, right): d.line(s.big(side), fill=(255, 255, 255, 235), width=round(2.4 * K))
s.layer(white); s.im.putalpha(mask)

# --- Plié en quatre : deux plis, un côté dans l'ombre ---
a = np.array(s.im).astype(float); v = lambda d, w: np.exp(-(d / w) ** 2)
fold = 1 - .1 * v(yy - H / 2 + 2, 2.4) + .07 * v(yy - H / 2 - 1.4, 1.6) - .07 * v(xx - W / 2 + 2, 2.4) + .05 * v(xx - W / 2 - 1.4, 1.6) - .035 * (yy > H / 2) - .025 * (xx > W / 2)
a[..., :3] = np.clip(a[..., :3] * fold[..., None], 0, 255)
# --- En pixels : réduit, puis peu de couleurs ---
im = Image.fromarray(a.astype('uint8'), 'RGBA').resize((W, H), Image.BOX); alpha = im.getchannel('A').point(lambda p: 255 if p > 127 else 0)
# les petites touches vives (citron, menthe, encre) comptent autant que le fond, sinon elles se ternissent
rgb = np.array(im.convert('RGB')).reshape(-1, 3); bins, count = np.unique(rgb // 8, axis=0, return_counts=True)
few = np.repeat(bins * 8 + 4, np.ceil(count ** .35).astype(int), axis=0).astype('uint8'); few = np.pad(few, ((0, -len(few) % 64), (0, 0)), 'edge')
inks = Image.fromarray(few.reshape(-1, 64, 3)).quantize(96, Image.MEDIANCUT); flat = im.convert('RGB').quantize(palette=inks, dither=Image.NONE).convert('RGB'); flat.putalpha(alpha); flat.save(sys.argv[2], optimize=True)
if len(sys.argv) > 3: Image.alpha_composite(Image.new('RGBA', (W * 4, H * 4), (20, 60, 38, 255)), flat.resize((W * 4, H * 4), Image.NEAREST)).convert('RGB').save(sys.argv[3])
