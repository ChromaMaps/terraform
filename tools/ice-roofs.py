"""Reconstruct the Rogers Place roof and Stantec upper crown for Realistic.
Use the 2019 polygon boundaries and local 2025 height samples. Do not alter
the original solids or interpolate across the edges of the mapped roofs.
"""

import json, gzip
from pathlib import Path
import numpy as np
import shapely as sh
from scipy.spatial import Delaunay, cKDTree
from scipy.ndimage import median_filter

root = Path("data/ab")


def reconstruct(b, arena):
    p = np.array(b["p"]).reshape(-1, 3) / 100
    poly = (
        sh.Polygon(np.array(b["r"]) / 100)
        if arena
        else sh.MultiPoint(p[p[:, 2] > 235, :2]).convex_hull
    )
    xx, yy = b["o"]
    x0, y0, x1, y1 = poly.bounds
    y, x = np.mgrid[int(y0) : int(y1) + 1, int(x0) : int(x1) + 1]
    surface = np.full(x.shape, np.nan)
    for name, e, n, w, h in json.loads((root / "surface.json").read_text()):
        col = np.floor(xx + x - e).astype(int)
        row = np.floor(n - yy - y).astype(int)
        valid = (col >= 0) & (col < w) & (row >= 0) & (row < h)
        if not valid.any():
            continue
        raster = np.frombuffer(
            gzip.decompress((root / (name + ".gzbin")).read_bytes()), dtype="<u2"
        ).reshape(h, w)
        values = raster[row[valid], col[valid]] / 100
        surface[valid] = np.where(values > 320, surface[valid], values)
    lo, hi = (27, 49) if arena else (243, 251)
    good = sh.contains_xy(poly.buffer(-1), x, y) & (surface >= lo) & (surface <= hi)
    assert good.sum() > 100
    tree = cKDTree(np.c_[x[good], y[good]])
    _, idx = tree.query(np.c_[x.ravel(), y.ravel()])
    z = median_filter(surface[good][idx].reshape(x.shape), size=3)
    # Densify only inside. Boundary vertices are used for the exterior walls.
    border = np.array(poly.segmentize(4).exterior.coords)[:-1]
    inner = (
        sh.contains_xy(poly.buffer(-1), x, y)
        & (x % (4 if arena else 2) == 0)
        & (y % (4 if arena else 2) == 0)
    )
    xy = np.vstack([border, np.c_[x[inner], y[inner]]])
    heights = z[
        np.rint(xy[:, 1] - int(y0)).astype(int).clip(0, len(y) - 1),
        np.rint(xy[:, 0] - int(x0)).astype(int).clip(0, x.shape[1] - 1),
    ]
    points = np.vstack(
        [np.c_[xy, heights], np.c_[border, np.full(len(border), 0 if arena else 242.9)]]
    )
    triangles = Delaunay(xy).simplices
    faces = triangles[sh.covers(poly.buffer(0.01), sh.polygons(xy[triangles]))].tolist()
    for i in range(len(border)):
        j = (i + 1) % len(border)
        faces.extend([[i, j, i + len(xy)], [j, j + len(xy), i + len(xy)]])
    return dict(
        p=np.rint(points * 100).astype(int).ravel().tolist(),
        f=np.ravel(faces).tolist(),
        replace=arena,
    )


for path in sorted(root.glob("edm-*.json")):
    data = json.loads(path.read_text())
    for key in ["edm-28755-1", "edm-40212-0"]:
        if key in data:
            data[key]["roof"] = reconstruct(data[key], key == "edm-28755-1")
            path.write_text(json.dumps(data, separators=(",", ":")))
