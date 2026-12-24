# Writes the landing page's loading drawing: the valley's own 5 m contours, as points on the model.
#   python3 tools/landing-contours.py
# index.html projects them with the camera the 3D model will have (tfFit), so the two line up in any window.
import json, gzip, re, pathlib, numpy as np, contourpy, cv2
from PIL import Image
R = pathlib.Path(__file__).resolve().parent.parent
raw = gzip.decompress((R/'landing/edmonton.bin').read_bytes()); n = int(np.frombuffer(raw, '<u4', 1)[0]); H = json.loads(raw[4:4+n]); nx, ny, cell = H['nx'], H['ny'], H['cell']
o = 4+n+H['secs']['z'][0]; p = np.frombuffer(raw, 'u1', nx*ny*2, o).astype('i4'); u = p[:nx*ny] | p[nx*ny:] << 8
z0 = (np.where(u & 1, -((u+1)//2), u//2)).reshape(ny, nx).cumsum(0).cumsum(1)/H['q']          # height above zb
z = cv2.GaussianBlur(z0.astype('f4'), (0, 0), 2.6)
# one line: first point, then steps, in half cells (2 m), counted from the north-west corner
def line(c, tol=1.3, close=False):
    q = cv2.approxPolyDP((c*2).astype('f4').reshape(-1, 1, 2), tol, close).reshape(-1, 2); q = np.round(q).astype(int); q = q[np.r_[True, np.any(np.diff(q, axis=0), 1)]]
    return ' '.join(map(str, np.r_[q[:1], np.diff(q, axis=0)].ravel())) if len(q) > 1 else ''
water = np.asarray(Image.open(R/'landing/detail.webp').convert('L')); th = water.shape[0]//3; water = cv2.GaussianBlur(cv2.resize(water[2*th:], (nx, ny), interpolation=cv2.INTER_AREA).astype('f4'), (0, 0), 1.5); water = cv2.copyMakeBorder(water, 1, 1, 1, 1, cv2.BORDER_CONSTANT, value=0)
river = [line(np.clip(c-1, 0, [nx-1, ny-1]), 1.3, True) for c in contourpy.contour_generator(z=water).lines(127) if len(c) > 200]
G = contourpy.contour_generator(z=z); layers = []
for e in range(int(np.ceil(H['zmin']/5)*5), int(H['zmax'])+1, 5):
    d = [line(c) for c in G.lines(e-H['zb']) if np.hypot(*np.diff(c, axis=0).T).sum()*cell >= 420]
    if any(d): layers.append([round(e-H['zb'], 2), int(e % 25 == 0), [q for q in d if q]])
# top edge of the block: the same corner points as the model, with heights, simplified on height
rim = []
for (i0, j0), (i1, j1) in [((0, 0), (nx-1, 0)), ((nx-1, 0), (nx-1, ny-1)), ((nx-1, ny-1), (0, ny-1)), ((0, ny-1), (0, 0))]:
    m = max(abs(i1-i0), abs(j1-j0)); k = np.arange(m+1); I = i0+(i1-i0)*k//m; J = j0+(j1-j0)*k//m; q = cv2.approxPolyDP(np.c_[k*cell, z0[J, I]*4].astype('f4').reshape(-1, 1, 2), 4, False).reshape(-1, 2); K = np.round(q[:-1, 0]/cell).astype(int)
    rim += [[int(I[a]), int(J[a]), round(float(z0[J[a], I[a]]), 1)] for a in K]
data = json.dumps({'W': nx*cell, 'D': ny*cell, 'cell': cell, 'nx': nx, 'ny': ny, 'water': round(H['zmin']-H['zb']+.4, 2), 'river': river, 'rim': rim, 'layers': layers}, separators=(',', ':'))
html = (R/'index.html').read_text(); new = re.sub(r'(/\* contours:start \*/).*?(/\* contours:end \*/)', lambda m: m[1]+data+m[2], html, flags=re.S); (R/'index.html').write_text(new)
print(len(layers), 'layers,', len(data), 'bytes,', len(gzip.compress(data.encode())), 'zipped')
