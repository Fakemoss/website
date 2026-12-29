# Le dobermann de la fin (src/scripts/room-dog.ts), sculpté ici de zéro : des muscles fondus en une seule peau, un squelette, un galop et un saut.
# À lancer dans ce dossier : python exporter.py (numpy, scikit-image, trimesh, embreex, fast_simplification). Mètres ; x devant, y en haut, z de côté.
import sys, gzip, numpy as np, trimesh
from skimage.measure import marching_cubes
v = lambda *a: np.array(a, float)
soft = lambda x, a, b: (lambda u: u * u * (3 - 2 * u))(np.clip((x - a) / (b - a), 0, 1))
# --- Le squelette : nom, parent, articulation ---
J = dict(loin=(None, (-.1, .6, 0)), pelvis=('loin', (-.21, .61, 0)), chest=('loin', (.02, .58, 0)), neck=('chest', (.21, .62, 0)), neck2=('neck', (.33, .76, 0)), head=('neck2', (.43, .885, 0)), jaw=('head', (.492, .878, 0)),
         earL=('head', (.44, .955, -.035)), earR=('head', (.44, .955, .035)), tail=('pelvis', (-.37, .635, 0)), tail2=('tail', (-.46, .59, 0)), tail3=('tail2', (-.57, .53, 0)))
for s, g in (('L', -1), ('R', 1)):
    J.update({'scap' + s: ('chest', (.165, .65, g * .045)), 'arm' + s: ('scap' + s, (.25, .5, g * .078)), 'fore' + s: ('arm' + s, (.15, .39, g * .088)), 'wrist' + s: ('fore' + s, (.178, .165, g * .076)), 'paw' + s: ('wrist' + s, (.187, .05, g * .076)),
              'thigh' + s: ('pelvis', (-.3, .575, g * .068)), 'shin' + s: ('thigh' + s, (-.222, .385, g * .09)), 'hock' + s: ('shin' + s, (-.425, .2, g * .082)), 'toe' + s: ('hock' + s, (-.4, .05, g * .082))})
names = list(J)
# --- Les volumes : os, a, b, rayon a, rayon b, fondu, aplatissement de côté ---
C = []
def c(bone, a, b, ra, rb, k=.03, flat=1.): C.append((bone, v(*a), v(*b), ra, rb, k, flat))
c('chest', (.16, .525, 0), (-.01, .54, 0), .15, .132, .05, .7); c('chest', (.17, .44, 0), (.0, .475, 0), .092, .085, .05, .72); c('chest', (.255, .5, 0), (.2, .43, 0), .07, .068, .05, .8); c('chest', (.17, .655, 0), (-.03, .635, 0), .04, .042, .05, .85)
c('loin', (-.02, .55, 0), (-.17, .58, 0), .124, .094, .06, .86); c('loin', (-.02, .635, 0), (-.2, .637, 0), .04, .042, .05, .95); c('pelvis', (-.19, .6, 0), (-.32, .595, 0), .083, .078, .05, 1.)
c('neck', (.2, .57, 0), (.32, .74, 0), .108, .072, .05, .74); c('neck', (.17, .665, 0), (.31, .8, 0), .045, .045, .05, .8); c('neck2', (.32, .74, 0), (.425, .865, 0), .072, .056, .04, .82); c('neck2', (.31, .8, 0), (.415, .9, 0), .045, .044, .04, .85)
c('tail', (-.35, .63, 0), (-.46, .59, 0), .027, .019, .03); c('tail2', (-.46, .59, 0), (-.57, .53, 0), .018, .013, .012); c('tail3', (-.57, .53, 0), (-.69, .485, 0), .0125, .0055, .01)
for s, g in (('L', -1), ('R', 1)):
    c('neck', (.255, .56, g * .046), (.33, .72, g * .044), .03, .022, .02); c('neck2', (.33, .72, g * .044), (.43, .855, g * .036), .022, .016, .018) # le long du cou
    c('scap' + s, (.15, .665, g * .036), (.235, .53, g * .076), .04, .042, .025, .55); c('scap' + s, (.185, .655, g * .046), (.262, .52, g * .078), .02, .026, .014, .7); c('scap' + s, (.1, .62, g * .058), (.14, .48, g * .08), .04, .045, .035, .5)
    c('chest', (.27, .475, g * .032), (.225, .4, g * .048), .042, .036, .025, .9) # la poitrine, un pectoral de chaque côté
    c('arm' + s, (.255, .505, g * .076), (.165, .405, g * .088), .044, .032, .03, .75); c('arm' + s, (.13, .5, g * .078), (.135, .405, g * .089), .046, .024, .028, .55)
    c('fore' + s, (.128, .405, g * .09), (.138, .385, g * .089), .019, .021, .015); c('fore' + s, (.155, .385, g * .089), (.17, .27, g * .082), .034, .023, .02, .78); c('fore' + s, (.17, .27, g * .082), (.178, .175, g * .076), .0215, .0165, .015, .9)
    c('wrist' + s, (.178, .172, g * .076), (.181, .148, g * .076), .0185, .0175, .01); c('wrist' + s, (.165, .15, g * .076), (.166, .143, g * .076), .009, .008, .008); c('wrist' + s, (.181, .15, g * .076), (.19, .055, g * .076), .0155, .0145, .01, 1.1)
    c('paw' + s, (.187, .042, g * .076), (.2, .022, g * .076), .0165, .019, .01, 1.15)
    for t in (-.0215, -.0075, .0075, .0215):
        f = .012 if abs(t) < .01 else 0; c('paw' + s, (.2, .034, g * .076 + t * .75), (.221 + f, .027, g * .076 + t), .0105, .0108, .0035); c('paw' + s, (.221 + f, .027, g * .076 + t), (.236 + f, .0125, g * .076 + t * 1.05), .0105, .0095, .003)
    c('pelvis', (-.212, .652, g * .05), (-.235, .645, g * .055), .017, .015, .025); c('pelvis', (-.36, .6, g * .035), (-.385, .59, g * .038), .032, .022, .025)
    c('thigh' + s, (-.27, .585, g * .055), (-.225, .42, g * .085), .07, .046, .035, .55); c('thigh' + s, (-.33, .57, g * .055), (-.285, .4, g * .082), .066, .046, .022, .5); c('thigh' + s, (-.37, .56, g * .05), (-.345, .4, g * .078), .04, .03, .02, .55)
    c('shin' + s, (-.215, .388, g * .09), (-.232, .375, g * .09), .031, .03, .02, .8); c('shin' + s, (-.235, .375, g * .089), (-.33, .28, g * .086), .034, .027, .025, .68); c('shin' + s, (-.33, .28, g * .086), (-.42, .205, g * .082), .0235, .016, .018, .8)
    c('shin' + s, (-.31, .375, g * .083), (-.4, .27, g * .083), .026, .0105, .018, .7); c('shin' + s, (-.4, .27, g * .083), (-.452, .218, g * .082), .0085, .0085, .01) # le mollet, puis le tendon
    c('hock' + s, (-.45, .218, g * .082), (-.428, .178, g * .082), .0145, .0165, .012, .85); c('hock' + s, (-.425, .195, g * .082), (-.403, .055, g * .082), .017, .0135, .012, .95); c('toe' + s, (-.4, .043, g * .082), (-.386, .022, g * .082), .0155, .0185, .01, 1.1)
    for t in (-.02, -.007, .007, .02):
        f = .011 if abs(t) < .01 else 0; c('toe' + s, (-.386, .033, g * .082 + t * .75), (-.366 + f, .026, g * .082 + t), .01, .0102, .0035); c('toe' + s, (-.366 + f, .026, g * .082 + t), (-.352 + f, .012, g * .082 + t * 1.05), .01, .009, .003)
    # --- La tête ---
    c('head', (.445, .905, g * .024), (.505, .915, g * .026), .04, .035, .02); c('head', (.485, .885, g * .038), (.535, .887, g * .034), .026, .02, .018, .8); c('head', (.52, .905, g * .04), (.56, .895, g * .031), .0115, .0095, .012) # la joue, l'os sous l'œil
    c('head', (.545, .9345, g * .026), (.572, .929, g * .023), .0125, .0095, .01); c('head', (.57, .885, g * .018), (.705, .886, g * .0145), .0265, .0205, .014, .85) # l'arcade, le museau
    c('head', (.575, .876, g * .0225), (.708, .8745, g * .0185), .0125, .0115, .009, .75) # la babine, par-dessus les dents
c('head', (.44, .925, 0), (.53, .933, 0), .042, .033, .025, .9); c('head', (.42, .925, 0), (.45, .935, 0), .032, .03, .02, .7); c('head', (.55, .918, 0), (.7, .903, 0), .0245, .0205, .016, .9); c('head', (.7, .901, 0), (.7225, .901, 0), .021, .0185, .006, 1.05); c('head', (.718, .884, 0), (.722, .876, 0), .012, .009, .006, 1.2)
HINGE, REST = v(.492, .878, 0), 13 # la gueule est sculptée entrouverte
def turn(p, deg): q = np.radians(-deg); d = p - HINGE; return HINGE + v(d[0] * np.cos(q) - d[1] * np.sin(q), d[0] * np.sin(q) + d[1] * np.cos(q), d[2])
for g in (-1, 1):
    for a, b, ra, rb, k in (((.485, .868, .036), (.56, .857, .026), .022, .0175, .016), ((.56, .854, .026), (.692, .8555, .0125), .0165, .0135, .01)): c('jaw', turn(v(a[0], a[1], g * a[2]), REST), turn(v(b[0], b[1], g * b[2]), REST), ra, rb, k, .85)
c('jaw', turn(v(.56, .851, 0), REST), turn(v(.685, .8555, 0), REST), .018, .0145, .012, 1.3); c('jaw', turn(v(.69, .857, 0), REST), turn(v(.706, .859, 0), REST), .0125, .0105, .008, 1.3); c('neck2', (.43, .84, 0), (.5, .845, 0), .04, .024, .03, .9)
def one_d(P, x):
    _, a, b, ra, rb, _, flat = x; f = np.array([1, 1, 1 / flat]); q = (P - a) * f; d = (b - a) * f; t = np.clip(q @ d / max(d @ d, 1e-9), 0, 1); return (np.linalg.norm(q - t[..., None] * d, axis=-1) - (ra + (rb - ra) * t)) * min(1, (1 + flat) / 2)
def join(s, d, k): u = np.clip(.5 + .5 * (s - d) / k, 0, 1); return s * (1 - u) + d * u - k * u * (1 - u)
carve = lambda s, d, k: -join(-s, d, k) # creuser un volume `d`
def ear(P, g): # une feuille mince, creuse vers l'avant et le côté
    base, tip = v(.442, .945, g * .036), v(.425, 1.075, g * .05); up = (tip - base) / np.linalg.norm(tip - base); face = v(.72, .0, g * .69); face -= up * (face @ up); face /= np.linalg.norm(face); side = np.cross(up, face); L = np.linalg.norm(tip - base)
    q = P - base; h = q @ up / L; u = q @ side; w = q @ face; hw = .031 * np.clip(1.02 - h, 0, 1) ** .62 * (1 - .18 * np.clip(.25 - h, 0, 1) * 4) + .0005; bowl = w - 11 * u * u + .006; return np.maximum(np.maximum(np.abs(u) - hw, np.abs(bowl) - (.0048 - .0022 * np.clip(h, 0, 1))), np.maximum(-.1 - h, h - 1.02) * L) * .8
def field(P):
    s = np.ones(P.shape[:-1], np.float32); lo, hi = P[0, 0, 0], P[-1, -1, -1]; ax = [P[:, 0, 0, 0], P[0, :, 0, 1], P[0, 0, :, 2]]
    def box(a, b, r): return tuple(slice(max(0, np.searchsorted(ax[i], min(a[i], b[i]) - r)), np.searchsorted(ax[i], max(a[i], b[i]) + r) + 1) for i in range(3))
    for x in C: i = box(x[1], x[2], max(x[3], x[4]) * max(1, x[6]) + .055); s[i] = join(s[i], one_d(P[i], x), x[5])
    for g in (-1, 1): i = box(v(.38, .92, g * .0), v(.5, 1.09, g * .1), .01); s[i] = join(s[i], ear(P[i], g), .011)
    x, y, z = P[..., 0], P[..., 1], P[..., 2]; az = np.abs(z)
    # Les côtes, le creux derrière l'épaule, le sillon du dos, les plis du museau
    rib = soft(x, -.13, -.05) * soft(-x, -.13, -.06) * soft(y, .4, .46) * soft(-y, -.62, -.56) * soft(az, .03, .06); s -= .0011 * rib * np.cos((x + .28 * (y - .5) + .006 * np.sin(y * 31)) * 2 * np.pi / .036)
    s += .004 * np.exp(-(az / .009) ** 2) * soft(y, .62, .65) * soft(-x, -.1, -.02) * soft(x, -.33, -.25)
    m = soft(x, .585, .6) * soft(-x, -.655, -.635) * soft(y, .884, .895); s -= .0007 * m * soft(az, .006, .014) * np.cos((x - .5 * (y - .9) + .003 * np.sin(z * 200)) * 2 * np.pi / .015)
    # La gueule : l'entaille d'un côté à l'autre jusqu'à la commissure, et le fond
    i = box(v(.49, .8, -.08), v(.76, .9, .08), 0); Q = P[i]; X, Y = Q[..., 0], Q[..., 1]; top = Y - .8655; low = Y - (.862 - (X - .492) * np.tan(np.radians(REST - .5))); s[i] = carve(s[i], np.maximum(np.maximum(top, -low), .562 + 6 * Q[..., 2] ** 2 - X), .0035)
    s[i] = carve(s[i], one_d(Q, (0, v(.525, .858, 0), v(.68, .848, 0), .02, .0145, 0, 1.0)), .004)
    for g in (-1, 1):
        i = box(v(.53, .89, g * .02), v(.6, .94, g * .06), .01); q = (P[i] - EYE(g)) @ LOOK(g).T; s[i] = carve(s[i], np.sqrt((q[..., 0] / 1.) ** 2 + (q[..., 1] / .52) ** 2 + (q[..., 2] / 1.1) ** 2) * .62 * 1.2 - .0125 * .62 * 1.2, .0025)
        i = box(v(.72, .88, g * .0), v(.75, .91, g * .02), .005); q = P[i]; s[i] = carve(s[i], np.minimum(np.linalg.norm(q - v(.7395, .8985, g * .0078), axis=-1) - .0046, np.linalg.norm((q - v(.735, .8955, g * .0145)) * [1, 1.6, 1], axis=-1) - .0045), .002)
    return s
EYE = lambda g: v(.5665, .9135, g * .0385) # le milieu de la fente
def LOOK(g): f = v(.66, .1, g * .74); f /= np.linalg.norm(f); a = v(-.72, .2, g * .66); a -= f * (a @ f); a /= np.linalg.norm(a); return np.array([a, np.cross(f, a) * g, f])
# --- La peau : une grille plus serrée sur la tête et les pattes ---
def axis(*p): return np.concatenate([np.arange(a, b - 1e-9, h) for a, b, h in p])
ax = [axis((-.72, .4, .0062), (.4, .76, .0029)), axis((-.012, .06, .0036), (.06, .8, .0062), (.8, 1.1, .0029)), axis((-.165, -.066, .0045), (-.066, .066, .0029), (.066, .168, .0045))]
F = field(np.stack(np.meshgrid(*ax, indexing='ij'), -1).astype(np.float32)); p, t, _, _ = marching_cubes(F, 0); p = np.stack([np.interp(p[:, i], np.arange(len(ax[i])), ax[i]) for i in range(3)], 1)
m = trimesh.Trimesh(p, t[:, ::-1], process=True); parts = m.split(only_watertight=False); m = max(parts, key=lambda q: len(q.vertices)); trimesh.smoothing.filter_taubin(m, iterations=4)
if m.volume < 0: m.invert()
def less(q, n): return q.simplify_quadric_decimation(face_count=n, aggression=3)
COUNT = int(sys.argv[2]) if len(sys.argv) > 2 else 21000
m = less(m, COUNT)
P, T, W, K, G_ = [], [], [], [], []; n = 0
def add(p, t, w, col, kind=0.):
    global n; P.append(p); T.append(np.asarray(t) + n); W.append(w); K.append(col); n += len(p); G_.append(np.full(len(p), kind))
def weights(P):
    w = np.zeros((len(P), len(names)))
    for x in C: i = names.index(x[0]); k = np.where((P[:, 0] > .43) & (P[:, 1] > .8), .009, np.where(P[:, 1] < .3, .012, .026)); w[:, i] = np.maximum(w[:, i], np.exp(-np.maximum(one_d(P, x), -.012) / k))
    for s, g in (('L', -1), ('R', 1)): w[:, names.index('ear' + s)] = np.exp(-np.maximum(ear(P, g), 0) / .008) * soft(P[:, 1], .955, .985) * 6
    below = P[:, 1] - (.8638 - (P[:, 0] - .492) * np.tan(np.radians(REST / 2))); f = soft(P[:, 0], .53, .575); j = names.index('jaw'); h = names.index('head') # au-dessus ou au-dessous de la bouche
    up = f * (below > 0); dn = f * (below <= 0); w[:, j] *= 1 - up; w[:, h] *= 1 - dn; return w / w.sum(1, keepdims=True)
one = lambda p, b: np.eye(len(names))[[names.index(b)] * len(p)]
BLACK, TAN, PINK, BONE = v(.02, .0175, .0165), v(.25, .092, .028), v(.27, .06, .055), v(.72, .62, .42)
rng = np.random.RandomState(2); N3 = rng.rand(48, 48, 48)
def noise(q): i = np.floor(q).astype(int); f = q - i; f = f * f * (3 - 2 * f); return sum(N3[(i[:, 0] + a) % 48, (i[:, 1] + b) % 48, (i[:, 2] + d) % 48] * np.where(a, f[:, 0], 1 - f[:, 0]) * np.where(b, f[:, 1], 1 - f[:, 1]) * np.where(d, f[:, 2], 1 - f[:, 2]) for a in (0, 1) for b in (0, 1) for d in (0, 1))
def coat(p, N):
    fur = (noise(p * [90, 260, 260] + 40) - .5) * .5 + (noise(p * 60 + 9) - .5) * .5; e = fur * .02; x, y, z = p.T; az = abs(z); head = (x > .45) & (y > .8); q = p - HINGE; m = np.zeros(len(p)); M = lambda a: np.maximum(m, a)
    m = M(head * soft(x + e, .575, .605) * soft(-(y + e * .6), -.8995 + .02 * soft(x, .62, .72), -.8885 + .02 * soft(x, .62, .72)) * soft(-x, -.722, -.712)) # les côtés du museau
    m = M(head * soft(x + e, .515, .55) * soft(-(y + e), -.893, -.878)); m = M(head * (1 - soft(np.hypot((x - .562) * .85, y - .9425) + abs(az - .029) * .5 + e * .5, .006, .0115)))
    m = M((x > .4) * (y > .74) * (y < .87) * soft(-(y - (x - .4) * .35 + e), -.835, -.80) * (az < .05) * .95) # la gorge
    m = M(soft(-(1.0 * np.hypot((y - .44) * .8, (az - .046) * 1.25) + e), -.044, -.03) * soft(x, .24, .27)) # deux taches sur la poitrine
    front = (x > .08) & (x < .32) & (y < .42) & (az > .03); m = M(front * soft(-(y + e * 2 - .05 * soft(-az, -.085, -.07)), -.285, -.235))
    hind = (x < -.17) & (y < .46) & (az > .03); m = M(hind * np.maximum(soft(-(y + e * 2), -.2, -.165), soft(-(az + e), -.078, -.068) * soft(-y, -.44, -.36)) * .97); m = M(hind * soft(-(y + e * 2 + (x + .33) * .9), -.225, -.19))
    m = M((x < -.375) * soft(-N[:, 1] + e * 8, .35, .75) * (az < .035)); o = BLACK * (1 - m[:, None]) + TAN * m[:, None]
    toes = (y < .034) & (N[:, 1] > .2) & (m > .5); o = np.where(toes[:, None], o * (1 - .45 * soft(noise(p * [40, 40, 300]), .5, .62))[:, None], o)
    o *= (1 + fur * .5)[:, None]; muzzle = np.maximum(soft(x, .7215, .7245) * (y > .8845), soft(x, .706, .717) * (y > .8638 - (x - .492) * .114)) * head; o = o * (1 - muzzle[:, None]) + v(.012, .011, .012) * muzzle[:, None]
    jaw = head * (y < .8638 - (x - .492) * np.tan(np.radians(REST / 2))); roof = (.8655 - y); lowline = .862 - (x - .492) * np.tan(np.radians(REST - .5)) - y
    lip = head * (x > .55) * np.where(jaw, (abs(lowline) < .0065) * 1., (abs(roof) < .006) * 1.); o = np.where((lip > 0)[:, None], v(.016, .012, .013), o)
    inside = head * (x > .5) * (az < .021) * np.where(jaw, (N[:, 1] > .35) & (lowline > -.004) & (lowline < .02), ((N[:, 1] < -.6) & (roof < .004) & (roof > -.02) & (x < .705) & (az < .0165))); inside = inside | (head & (x < .6) & (x > .5) & (az < .02) & (y < .8655) & (y > .835) & (N[:, 0] > .2)); o = np.where(inside[:, None], PINK * .55, o)
    for g in (-1, 1): d = np.linalg.norm((p - EYE(g)) @ LOOK(g).T * [1, 1.5, 1], axis=1); o = o * np.where(d < .0195, .3, 1)[:, None]
    back = np.maximum(*[((abs(ear(p, g)) < .004) & (y > .97) & ((N @ v(.72, 0, g * .69)) > .3)) * 1. for g in (-1, 1)]); o = o * (1 - .6 * back[:, None]) + v(.12, .06, .045) * .6 * back[:, None]; return o
N0 = np.array(m.vertex_normals); V0 = np.array(m.vertices); add(V0, np.array(m.faces), weights(V0), coat(V0, N0))
def blob(at, r, bone, col, sub=2): q = trimesh.creation.icosphere(sub, 1.); u = np.array(q.vertices); add(u * r + at, np.array(q.faces), one(u, bone), col(u) if callable(col) else np.tile(col, (len(u), 1)), 1.)
for g in (-1, 1): # l'œil : ambre sombre, la pupille grande ouverte
    f = LOOK(g)[2]; blob(EYE(g) - f * .0082, .0116, 'head', lambda u: np.where(((u @ f) > .885)[:, None], v(.004, .004, .004), np.where(((u @ f) > .74)[:, None], v(.1, .036, .008), v(.018, .013, .012))), 3)
def tooth(at, r, l, bone, down, lean=0., out=0.):
    ang = np.arange(6) * np.pi / 3; rings = []; at = v(*at)
    for h, w in ((-.25, 1.), (.35, .82), (.75, .42)): rings.append(np.c_[np.cos(ang) * r * w * 1.15 + lean * h * h, np.full(6, h * l), np.sin(ang) * r * w * .8 + out * h])
    q = np.r_[np.concatenate(rings), [[lean, l, out]]]; f = [[a + i, a + (i + 1) % 6, a + 6 + i] for a in (0, 6) for i in range(6)] + [[a + (i + 1) % 6, a + 6 + (i + 1) % 6, a + 6 + i] for a in (0, 6) for i in range(6)] + [[12 + i, 12 + (i + 1) % 6, 18] for i in range(6)]; f = np.array(f)[:, ::-1]
    if down: q[:, 1] *= -1; f = f[:, ::-1]
    q = q + at
    if not down: q = np.array([turn(x, REST) for x in q])
    add(q, f, one(q, bone), BONE * np.clip(.6 + .4 * np.r_[np.repeat([0, .8, 1.], 6), 1], 0, 1)[:, None], 2.)
for g in (-1, 1):
    tooth((.698, .867, g * .0185), .0054, .0225, 'head', True, -.006, g * .001); tooth((.7, .8625, g * .0125), .0045, .02, 'jaw', False, -.005, g * .002)
    for i, l in enumerate((.0055, .006, .0085)): tooth((.7215 - .0015 * i * i, .8665, g * (.0026 + .0045 * i)), .0023, l * .9, 'head', True); tooth((.7085 - .001 * i * i, .863, g * (.0018 + .0034 * i)), .0019, l * .7, 'jaw', False)
    for i, (l, r) in enumerate(((.005, .004), (.0065, .005), (.008, .0062), (.0125, .0078), (.007, .006))): tooth((.673 - .0215 * i, .8665, g * (.0205 + .0014 * i)), r, l, 'head', True, -.001); tooth((.667 - .0205 * i, .8615, g * (.0135 + .0018 * i)), r * .85, l * .8, 'jaw', False)
u = trimesh.creation.icosphere(3, 1.); q = np.array(u.vertices); q = np.c_[q[:, 0] * .07, q[:, 1] * .0055 - .003 * np.exp(-(q[:, 2] / .25) ** 2) * (q[:, 1] > 0) + .004 * q[:, 0] ** 2, q[:, 2] * (.0125 + .002 * q[:, 0])] + [.628, .8625, 0]; q = np.array([turn(x, REST) for x in q]); add(q, np.array(u.faces), one(q, 'jaw'), np.tile(v(.36, .085, .075), (len(q), 1)), 2.) # la langue
for s, g in (('L', -1), ('R', 1)): # les griffes
    for t in (-.0215, -.0075, .0075, .0215):
        f = .012 if abs(t) < .01 else 0
        for bone, at in (('paw', (.2425 + f, .0135, g * .076 + t * 1.08)), ('toe', (-.3465 + f, .012, g * .082 + t))):
            a = np.arange(5) * 2 * np.pi / 5; q = np.r_[np.c_[np.zeros(5), np.cos(a) * .0036, np.sin(a) * .003], [[.0125, -.008, 0]]] + at; add(q, [[(i + 1) % 5, i, 5] for i in range(5)], one(q, bone + s), np.tile(v(.02, .016, .014), (6, 1)), 2.)
P, W, K, T, G_ = map(np.concatenate, (P, W, K, T, G_))
def normals(P): f = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]]); N = np.zeros_like(P); [np.add.at(N, T[:, i], f) for i in range(3)]; return N / np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-9)
N = normals(P)
# --- Les poses : un angle par os, dans le plan du corps (`side` : de côté) ---
def rig(A, lift=0., side={}):
    G = {}
    for b in names:
        par, at = J[b]; at = v(*at); q = np.radians(A.get(b, 0)); y = np.radians(side.get(b, 0)); R = np.array([[np.cos(q), -np.sin(q), 0], [np.sin(q), np.cos(q), 0], [0, 0, 1]]) @ np.array([[1, 0, 0], [0, np.cos(y), -np.sin(y)], [0, np.sin(y), np.cos(y)]]); m = np.eye(4); m[:3, :3] = R; m[:3, 3] = at - R @ at; G[b] = (G[par] if par else np.eye(4)) @ m
    B = np.array([G[b][:3] for b in names]); B[:, 1, 3] += lift; return B
def skin(B, P=P): return np.einsum('vb,bij,vj->vi', W, B, np.c_[P, np.ones(len(P))], optimize=True)
feet = P[:, 1] < .03
def gallop(f):
    A = {}; w = 2 * np.pi * f; hind = w + np.pi * .9; b = np.cos(hind); lag = np.cos(hind - .5)
    A.update(loin=-4 * b + 1, pelvis=17 * b + 2, chest=-9 * b, neck=-24 + 5 * np.sin(w) + 4 * b, neck2=-9 + 4 * b, head=31 - 5 * np.sin(w) + 1 * b, jaw=REST - 22 + 3 * np.sin(2 * w), earL=24 + 9 * np.sin(w - .8), earR=22 + 9 * np.sin(w - 1), tail=-30 + 16 * lag, tail2=14 + 12 * np.cos(hind - 1.2), tail3=16 + 14 * np.cos(hind - 1.9))
    for s, o in (('L', .1), ('R', -.75)):
        a = w + o; r = max(0, -np.sin(a)) ** .8; A.update({'scap' + s: 15 * np.cos(a) + 2, 'arm' + s: 5 + 27 * np.cos(a), 'fore' + s: -8 - 10 * np.cos(a) + 82 * r, 'wrist' + s: 5 - 78 * r, 'paw' + s: 22 * max(0, np.sin(a)) - 38 * r})
        a = hind - o * .7; r = max(0, -np.sin(a)) ** .8; A.update({'thigh' + s: 40 * np.cos(a) - 4, 'shin' + s: 14 - 20 * max(0, np.cos(a)) - 62 * r, 'hock' + s: -12 + 8 * np.cos(a) + 54 * r, 'toe' + s: -38 * r + 14 * max(0, np.sin(a))})
    B = rig(A); low = skin(B)[:, 1].min(); return rig(A, max(-low, -.03 + .055 * np.cos(2 * w + .4)))
def leap(jaw):
    A = dict(loin=2, pelvis=-10, chest=9, neck=-20, neck2=-14, head=16 + jaw * .2, jaw=REST - jaw * .84, earL=30, earR=28, tail=-20, tail2=14, tail3=16)
    for s, o in (('L', 0), ('R', -12)): A.update({'scap' + s: 20, 'arm' + s: 40 + o, 'fore' + s: 18 - o, 'wrist' + s: -26, 'paw' + s: 34, 'thigh' + s: -42 + o, 'shin' + s: 30, 'hock' + s: -34, 'toe' + s: -30})
    return rig(A, 0., {'armL': 6, 'armR': -6})
FR = 24; Q = [gallop(i / FR) for i in range(FR)] + [leap(50), leap(12)]
def ao(P, N, n=72):
    m = trimesh.Trimesh(P, T, process=False); k = np.arange(n) + .5; ph = np.arccos(1 - k / n); th = np.pi * (1 + 5 ** .5) * k; D = np.c_[np.cos(th) * np.sin(ph), np.sin(th) * np.sin(ph), np.cos(ph)]; q = np.where(abs(N[:, :1]) < .9, [[1., 0, 0]], [[0, 1., 0]]); u = np.cross(N, q); u /= np.maximum(np.linalg.norm(u, axis=1, keepdims=True), 1e-9); w = np.cross(N, u)
    return sum(~m.ray.intersects_any(P + N * .0015, u * d[0] + w * d[1] + N * d[2]) * d[2] for d in D) / D[:, 2].sum()
L = skin(Q[-2]); a = ao(L, normals(L)); a[G_ == 1] = np.maximum(a[G_ == 1], .75)
top = np.argsort(-W, 1)[:, :4]; w4 = np.take_along_axis(W, top, 1); w4 /= w4.sum(1, keepdims=True); w8 = np.round(w4 * 255); w8[:, 0] += 255 - w8.sum(1)
print('sommets', len(P), 'triangles', len(T), 'os', len(names), 'boîte', P.min(0).round(2), P.max(0).round(2))
col = lambda a, k: np.ascontiguousarray(a).astype(k).T.tobytes(); at = np.array([EYE(-1), EYE(1)])
out = np.array([len(P), len(T), len(names), len(Q), names.index('head')], '<u4').tobytes() + np.array(Q, '<f4').reshape(len(Q), len(names), 12).tobytes() + at.astype('<f4').tobytes() + col(np.round(P * 20000), '<i2') + col(T, '<u2') + col(np.round(N * 127), 'i1') + col(np.round(np.c_[np.sqrt(np.clip(K, 0, 1)), a] * 255), 'u1') + col(top, 'u1') + col(w8, 'u1') + G_.astype('u1').tobytes()
open(sys.argv[1] if len(sys.argv) > 1 else '../../src/assets/room/dog.bin', 'wb').write(gzip.compress(out, 9, mtime=0)); print(len(gzip.compress(out)), 'octets')
