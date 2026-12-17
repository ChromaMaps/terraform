"""Pack the two downtown extracts from extract-gdb.py into UTM tiles.
Dependencies: numpy, scipy, shapely 2, mapbox-earcut.
"""

import numpy as np, json, scipy.sparse as sp, shapely as sh, mapbox_earcut as ear
from pathlib import Path
from collections import defaultdict


def parts(f):
    a = np.array(f).reshape(-1, 3)
    p, i = np.unique(a.round(2), axis=0, return_inverse=True)
    i = i.reshape(-1, 3)
    graph = sp.csr_matrix(
        (np.ones(i.size), (i.ravel(), np.roll(i, 1, axis=1).ravel())),
        shape=(len(p), len(p)),
    )
    n, l = sp.csgraph.connected_components(graph, directed=False)
    for j in range(n):
        yield p[i[l[i[:, 0]] == j]]


def faces(ring):
    a = np.array(ring)
    if len(a) < 3:
        return
    # Triangulate in the dominant plane so vertical walls retain their area.
    normal = np.cross(a - a[0], np.roll(a, -1, axis=0) - a[0]).sum(0)
    axis = np.argmax(abs(normal))
    xy = a[:, [(axis + 1) % 3, (axis + 2) % 3]]
    indices = ear.triangulate_float64(xy, np.array([len(a)], dtype=np.uint32))
    for tri in indices.reshape(-1, 3):
        yield a[tri if normal[axis] > 0 else tri[::-1]]


out = Path("data/ab")
for area, source in [("edm", "78sz-qcfr"), ("yyc", "cal")]:
    tiles = defaultdict(dict)
    for fid, rings in json.load(open("/tmp/" + source + "geo")).items():
        if not rings:
            continue
        # Separate arena and hotel solids in a shared city record.
        solids = (
            parts(rings)
            if fid == "28755" and area == "edm"
            else [np.array([t for ring in rings for t in faces(ring)])]
        )
        for i, a in enumerate(solids):
            if not a.size:
                continue
            base = a.min((0, 1))
            q = np.round((a - base) * 100).astype(int)
            # Both FileGDB exports use clockwise exterior faces. Three.js
            # needs outward normals for the shadow map's normal bias.
            q = q[:, ::-1, :]
            p, f = np.unique(q.reshape(-1, 3), axis=0, return_inverse=True)
            height = int(p[:, 2].max())
            if not 200 < height < 32000:
                continue
            polygons = sh.polygons(q[:, :, :2])
            outline = sh.union_all(polygons[sh.area(polygons) > 1], grid_size=2)
            if outline.is_empty:
                continue
            poly = max(sh.get_parts(outline), key=lambda x: x.area)
            if poly.area < 180000:
                continue
            r = np.rint(np.array(poly.simplify(15).exterior.coords)[:-1]).astype(int)
            x, y = np.floor((base[:2] + r.mean(0) / 100) / 512).astype(int)
            key = f"{area}-{fid}-{i}"
            tiles[f"{area}-{x}-{y}"][key] = dict(
                o=base[:2].round(2).tolist(),
                p=p.ravel().tolist(),
                f=f.ravel().tolist(),
                h=height,
                r=r.tolist(),
            )
    for tile, values in tiles.items():
        (out / (tile + ".json")).write_text(json.dumps(values, separators=(",", ":")))
    print(area, len(tiles), sum(map(len, tiles.values())))
blocks = []
for name in sorted(tileset.stem for tileset in out.glob("*-*-*.json")):
    prefix, x, y = name.split("-")
    blocks.append([12 if prefix == "edm" else 11, int(x), int(y)])
Path("ab-index.js").write_text(
    "export const blocks="
    + json.dumps(blocks)
    + ";\nexport const surfaces="
    + (out / "surface.json").read_text()
    + ";\n"
)
