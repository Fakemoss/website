# Le bras maigre et mouillé de la fin (src/scripts/room-hands.ts) : un seul bras de MakeHuman (CC0), en trois poses de doigts.
# À lancer dans ce dossier : ARA3D_ASSETS=… python exporter.py (numpy, trimesh, embreex, pillow).
import sys, os, gzip; sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'kiss'))
from corps import *
from PIL import Image
import trimesh
un = lambda v: np.asarray(v, float) / np.linalg.norm(v)
fs = BA['faceVerts'].reshape(-1, 4).astype(int); fu = BA['faceUVs'].reshape(-1, 4).astype(int); okf = (BA['regions'][fs] != 255).all(1); fs, fu = fs[okf], fu[okf]
V = shape(MALE('minmuscle', 'minweight')); s = 'R'; J = {b['name']: V[BM['joints'][b['head']]].mean(0) for b in BM['bones']}
S0, E, Wr = J['upperarm01.' + s], J['lowerarm01.' + s], J['wrist.' + s]
F = J['finger3-1.' + s] - Wr; pn = np.cross(J['finger2-1.' + s] - Wr, J['finger5-1.' + s] - Wr); pn = un(pn if np.dot(pn, [1, -1, 0]) > 0 else -pn) # vers la paume
def fingers(spread, a, b, c, thumb, bend=0):
    R = {'wrist.' + s: rot(np.cross(F, pn), bend)}
    for k in range(2, 6):
        for j, deg in ((1, a), (2, b), (3, c)):
            deg = deg * (1 + (k - 3.5) * .07); n = f'finger{k}-{j}.{s}'; d = un(J[f'finger{k}-{min(j+1,3)}.{s}'] - J[f'finger{k}-{min(j,2)}.{s}']); r = rot(np.cross(d, pn), deg)
            R[n] = r @ rot(pn, spread * (k - 3.4) * SIDE) if j == 1 else r
    for j, deg in ((1, thumb * .5), (2, thumb), (3, thumb)):
        d = un(J[f'finger1-{min(j+1,3)}.{s}'] - J[f'finger1-{min(j,2)}.{s}']); R[f'finger1-{j}.{s}'] = rot(np.cross(d, pn), deg)
    return R
across = J['finger5-1.' + s] - J['finger2-1.' + s]; SIDE = np.sign(np.dot(np.cross(pn, F), across))
POSES = [fingers(6, -12, 48, 38, 18, -14), fingers(11, -14, 7, 4, -12, -22), fingers(1, 62, 78, 52, 42, 16)] # griffes, grande ouverte, serrée
x = un(Wr - E); up = -un(pn - np.dot(pn, x) * x); B = np.c_[x, up, np.cross(x, up)] # x : vers la main ; y : le dos de la main
arm = [i for b, i in BI.items() if b.endswith('.' + s) and b.startswith(('upperarm', 'lowerarm', 'wrist', 'metacarpal', 'finger'))]; w = W[:, arm].sum(1)
along = (V - S0) @ un(E - S0); keep = (w > .9) & (along > .45 * np.linalg.norm(E - S0)); q = keep[fs].all(1); fs, fu = fs[q], fu[q]
T = np.r_[fs[:, [0, 1, 2]], fs[:, [0, 2, 3]]]; U = np.r_[fu[:, [0, 1, 2]], fu[:, [0, 2, 3]]]; ids, t = np.unique(T, return_inverse=True); t = t.reshape(-1, 3)
uv = np.zeros((len(ids), 2)); uv[t.ravel()] = BA['uvs'].reshape(-1, 2)[U.ravel()]
hand = W[:, [i for b, i in BI.items() if b.endswith('.' + s) and b.startswith(('wrist', 'metacarpal', 'finger'))]].sum(1)[ids]; tip = W[:, [BI[f'finger{k}-3.{s}'] for k in range(1, 6)]].sum(1)[ids]
def posed(R):
    G, _ = pose(V, R); P = (skin(V[ids], W[ids], G) - E) @ B; P *= .1085
    L = np.linalg.norm(Wr - E) * .1085; far = np.clip(P[:, 0] - L, 0, None); P[:, 0] += .12 * np.clip(P[:, 0], None, L) + .2 * far; P[:, 1:] *= (1 - .12 * (1 - hand))[:, None]; return P # plus long et plus maigre qu'un vrai bras
Q = [posed(R) for R in POSES]
def normals(P):
    f = np.cross(P[t[:, 1]] - P[t[:, 0]], P[t[:, 2]] - P[t[:, 0]]); N = np.zeros_like(P); [np.add.at(N, t[:, i], f) for i in range(3)]; return N / np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-9)
N = [normals(P) for P in Q]
def ao(P, N, n=64):
    m = trimesh.Trimesh(P, t, process=False); k = np.arange(n) + .5; ph = np.arccos(1 - k / n); th = np.pi * (1 + 5 ** .5) * k; D = np.c_[np.cos(th) * np.sin(ph), np.sin(th) * np.sin(ph), np.cos(ph)]; h = np.where(abs(N[:, :1]) < .9, [[1., 0, 0]], [[0, 1., 0]]); u = np.cross(N, h); u /= np.linalg.norm(u, axis=1, keepdims=True); v = np.cross(N, u)
    return sum(~m.ray.intersects_any(P + N * .0006, u * d[0] + v * d[1] + N * d[2]) * d[2] for d in D) / D[:, 2].sum()
im = np.asarray(Image.open(A + 'textures/skin_young_caucasian_male.jpg').convert('RGB')) / 255.; h_, w_ = im.shape[:2]; c = im[np.clip(((1 - uv[:, 1]) * h_).astype(int), 0, h_ - 1), np.clip((uv[:, 0] * w_).astype(int), 0, w_ - 1)]
g = c.mean(1, keepdims=True); c = np.clip((g + (c - g) * .8) * [1.2, 1.2, 1.14], 0, 1) # pâle
red = np.clip(hand * 1.2 - .3, 0, 1)[:, None] * (.35 + .65 * np.clip(1 - np.abs((((Q[0] - Q[0].min(0)) * [38, 0, 0]).sum(1) % 1) - .5) * 2, 0, 1))[:, None]; c *= 1 - red * [.02, .2, .2] # rougie aux articulations
r = np.random.RandomState(4); bl = r.rand(70, 3) * np.ptp(Q[0], 0) + Q[0].min(0); d = np.linalg.norm(Q[0][:, None] - bl[None], axis=2).min(1); c *= 1 - (1 - np.clip(d / .035, 0, 1))[:, None] * [.36, .3, .16] # marbrée
dirt = np.clip(tip * 1.15 - .1, 0, 1)[:, None] * .8 + (np.clip(hand - tip, 0, 1) * .1)[:, None]; c = c * (1 - dirt) + np.array([.1, .085, .07]) * dirt # le bout des doigts noirci
a = ao(Q[0], N[0])
print('sommets', len(ids), 'triangles', len(t), 'boîte', [P.min(0).round(2) for P in Q], [P.max(0).round(2) for P in Q])
col = lambda a, k: np.ascontiguousarray(a).astype(k).T.tobytes()
out = np.array([len(ids), len(t)], '<u4').tobytes() + b''.join(col(np.round(P * 20000), '<i2') for P in Q) + col(t, '<u2') + b''.join(col(np.round(n * 127), 'i1') for n in N) + col(np.round(np.c_[np.clip(c, 0, 1) ** 2.2, a] * 255), 'u1')
dest = sys.argv[1] if len(sys.argv) > 1 else '../../src/assets/room/hands.bin'; open(dest, 'wb').write(gzip.compress(out, 9, mtime=0)); print(len(gzip.compress(out)), 'octets')
