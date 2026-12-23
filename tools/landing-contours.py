# Draws the landing page's loading picture: the valley's own 5 m contours, seen from where the 3D model will stand.
#   python3 tools/landing-contours.py CAMERA.json
# CAMERA.json: {m: view-projection matrix (16, column order), cw, ch: canvas size, b: [w, h, l, t, r, b] of the first
# view's fit()}. Take it from landing.js at scroll 0 in a 1,500 x 860 window. Writes index.html between the contours marks.
import sys, json, gzip, re, pathlib, numpy as np, contourpy, cv2
from PIL import Image
R = pathlib.Path(__file__).resolve().parent.parent; C = json.load(open(sys.argv[1]))
raw = gzip.decompress((R/'landing/edmonton.bin').read_bytes()); n = int(np.frombuffer(raw, '<u4', 1)[0]); H = json.loads(raw[4:4+n]); nx, ny, cell = H['nx'], H['ny'], H['cell']
o = 4+n+H['secs']['z'][0]; p = np.frombuffer(raw, 'u1', nx*ny*2, o).astype('i4'); u = p[:nx*ny] | p[nx*ny:] << 8
z = (np.where(u & 1, -((u+1)//2), u//2)).reshape(ny, nx).cumsum(0).cumsum(1)/H['q']           # height above zb
z = cv2.GaussianBlur(z.astype('f4'), (0, 0), 2.6); W, D = nx*cell, ny*cell; M = np.array(C['m']).reshape(4, 4).T
w, h, l, t, r, b = C['b']; k = 1.08; VW, VH = 1000, round(1000*h/w); s = VW/(w*k); cx, cy = (l+r)/2, (t+b)/2
def view(P):                                                                                      # x, height, z in metres to picture units
    q = np.c_[P[:, 0]-W/2, P[:, 1]*2, P[:, 2]-D/2, np.ones(len(P))] @ M.T; x, y = (q[:, 0]/q[:, 3]+1)/2*C['cw'], (1-q[:, 1]/q[:, 3])/2*C['ch']
    return np.c_[(x-cx)*s+VW/2, (y-cy)*s+VH/2]
def path(P, tol=.55, close=False):
    q = cv2.approxPolyDP(P.astype('f4').reshape(-1, 1, 2), tol, close).reshape(-1, 2); q = np.round(q).astype(int); q = q[np.r_[True, np.any(np.diff(q, axis=0), 1)]]
    if len(q) < 2: return ''
    d = np.diff(q, axis=0); return f'M{q[0][0]} {q[0][1]}l' + ''.join(f'{a if i == 0 or a < 0 else " "+str(a)}{c if c < 0 else " "+str(c)}' for i, (a, c) in enumerate(d)) + ('z' if close else '')
at = lambda c: np.c_[(c[:, 0]+.5)*cell, np.zeros(len(c)), (c[:, 1]+.5)*cell]
G = contourpy.contour_generator(z=z); layers = []
# the block: its top edge, and the corners and foot of the cut faces towards us
rim = np.r_[[(i, 0) for i in range(nx)], [(nx-1, j) for j in range(ny)], [(i, ny-1) for i in range(nx-1, -1, -1)], [(0, j) for j in range(ny-1, -1, -1)]]; P = at(rim); P[:, 1] = z[rim[:, 1], rim[:, 0]]
foot = lambda i, j: view(np.array([[(i+.5)*cell, -16, (j+.5)*cell]]))[0]; top = lambda i, j: view(np.array([[(i+.5)*cell, z[j, i], (j+.5)*cell]]))[0]
A, B_, E = (0, 0), (0, ny-1), (nx-1, ny-1); f = [path(np.array([top(*A), foot(*A), foot(*B_), foot(*E), top(*E)])), path(np.array([top(*B_), foot(*B_)]))]
base = path(view(P), .5, True) + ''.join(f)
water = np.asarray(Image.open(R/'landing/detail.webp').convert('L')); th = water.shape[0]//3; water = cv2.GaussianBlur(cv2.resize(water[2*th:], (nx, ny), interpolation=cv2.INTER_AREA).astype('f4'), (0, 0), 1.5); water = cv2.copyMakeBorder(water, 1, 1, 1, 1, cv2.BORDER_CONSTANT, value=0)
river = ''
for c in contourpy.contour_generator(z=water).lines(127):
    if len(c) > 200: Q = at(np.clip(c-1, 0, [nx-1, ny-1])); Q[:, 1] = H['zmin']-H['zb']+.6; river += path(view(Q), .5, True)
for e in range(int(np.ceil(H['zmin']/5)*5), int(H['zmax'])+1, 5):
    d = ''
    for c in G.lines(e-H['zb']):
        if np.hypot(*np.diff(c, axis=0).T).sum()*cell < 420: continue
        Q = at(c); Q[:, 1] = e-H['zb']; d += path(view(Q))
    if d: layers.append((e, d))
svg = lambda i, cls, inner: f'<svg class="{cls}" style="--i:{i}" viewBox="0 0 {VW} {VH}">{inner}</svg>'
out = svg(0, 'lb', f'<path class="rv" d="{river}"/><path d="{base}"/>') + ''.join(svg(i+1, 'lc', f'<path{" class=\"dx\"" if e % 25 == 0 else ""} d="{d}"/>') for i, (e, d) in enumerate(layers))
html = (R/'index.html').read_text(); new = re.sub(r'(<!-- contours:start -->).*?(<!-- contours:end -->)', lambda m: m[1]+out+m[2], html, flags=re.S); assert new != html or out in html
(R/'index.html').write_text(new); print(len(layers), 'layers', [e for e, _ in layers], len(out), 'bytes,', len(gzip.compress(out.encode())), 'zipped', VW, VH)
