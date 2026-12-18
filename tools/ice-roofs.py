"""Reconstruct the Rogers Place roof and Stantec upper crown for Realistic.

Use the 2019 Edmonton building outlines and measured local lidar heights.
Do not alter the original solids or interpolate across the edges of the
mapped roofs.

For Rogers Place (edm-28755-1), the 2025 Edmonton full-feature raster has a
large photogrammetric/lidar dropout crater across the western half of the
arena roof. Cross-check against NRCan HRDEM 1 m (3_4-mosaic-1m DSM minus DTM,
AB-Edmonton-1m, Open Government Licence - Canada) so the western dome and the
19-36 m Ford Hall roof sweep remain intact, smooth perimeter elevations from
the interior, and open the 6.8 m Ford Hall bridge passage over 104 Avenue
(OSM way 465818888, tunnel=building_passage).
"""

import json
import gzip
from pathlib import Path
import numpy as np
import shapely as sh
from scipy.spatial import Delaunay, cKDTree
from scipy.ndimage import gaussian_filter, median_filter

root = Path("data/ab")
BRIDGE_Y0, BRIDGE_Y1, BRIDGE_CLEAR = 52.0, 69.5, 6.8


def load_edm25(xx, yy, x, y):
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
    return surface


def reconstruct_stantec(b):
    p = np.array(b["p"]).reshape(-1, 3) / 100
    poly = sh.MultiPoint(p[p[:, 2] > 235, :2]).convex_hull
    xx, yy = b["o"]
    x0, y0, x1, y1 = poly.bounds
    y, x = np.mgrid[int(y0) : int(y1) + 1, int(x0) : int(x1) + 1]
    surface = load_edm25(xx, yy, x, y)
    good = sh.contains_xy(poly.buffer(-1), x, y) & (surface >= 243) & (surface <= 251)
    assert good.sum() > 100
    tree = cKDTree(np.c_[x[good], y[good]])
    _, idx = tree.query(np.c_[x.ravel(), y.ravel()])
    z = median_filter(surface[good][idx].reshape(x.shape), size=3)
    border = np.array(poly.segmentize(4).exterior.coords)[:-1]
    inner = sh.contains_xy(poly.buffer(-1), x, y) & (x % 2 == 0) & (y % 2 == 0)
    xy = np.vstack([border, np.c_[x[inner], y[inner]]])
    heights = z[
        np.rint(xy[:, 1] - int(y0)).astype(int).clip(0, len(y) - 1),
        np.rint(xy[:, 0] - int(x0)).astype(int).clip(0, x.shape[1] - 1),
    ]
    points = np.vstack([np.c_[xy, heights], np.c_[border, np.full(len(border), 242.9)]])
    triangles = Delaunay(xy).simplices
    faces = triangles[sh.covers(poly.buffer(0.01), sh.polygons(xy[triangles]))].tolist()
    for i in range(len(border)):
        j = (i + 1) % len(border)
        faces.extend([[i, j, i + len(xy)], [j, j + len(xy), i + len(xy)]])
    return dict(
        p=np.rint(points * 100).astype(int).ravel().tolist(),
        f=np.ravel(faces).tolist(),
        replace=False,
    )


def reconstruct_arena(b, nrcan_height):
    """Build Rogers Place smooth roof & Ford Hall bridge shell from NRCan 1 m + EDM 2025."""
    poly = sh.orient(sh.Polygon(np.array(b["r"]) / 100), sign=1.0)
    xx, yy = b["o"]
    x0, y0, x1, y1 = poly.bounds
    y, x = np.mgrid[int(y0) : int(y1) + 2, int(x0) : int(x1) + 2]
    edm25 = load_edm25(xx, yy, x, y)
    nrcan = nrcan_height(xx + x, yy + y)
    min_valid = np.where(y < 80, 17.5, 33.0)
    interior = sh.contains_xy(poly.buffer(-2.2), x, y)
    good = interior & np.isfinite(nrcan) & (nrcan >= min_valid) & (nrcan <= 46.5)
    assert good.sum() > 5000
    agree = np.isfinite(edm25) & (np.abs(edm25 - nrcan) <= 2.2) & (edm25 >= min_valid)
    raw = np.where(good, np.where(agree, 0.7 * nrcan + 0.3 * edm25, nrcan), np.nan)
    tree = cKDTree(np.c_[x[good], y[good]])
    _, idx = tree.query(np.c_[x.ravel(), y.ravel()])
    filled = raw[good][idx].reshape(x.shape)
    z = gaussian_filter(median_filter(filled, size=5), sigma=2.8)

    # Subdivide CCW boundary with exact y cuts for the 104 Ave Ford Hall bridge span.
    coords = list(poly.exterior.coords)[:-1]
    for yc in (BRIDGE_Y0, BRIDGE_Y1):
        nxt = []
        for i, a in enumerate(coords):
            c = coords[(i + 1) % len(coords)]
            nxt.append(a)
            if a[0] > 105 and c[0] > 105 and ((a[1] < yc < c[1]) or (c[1] < yc < a[1])):
                t = (yc - a[1]) / (c[1] - a[1])
                if 0.01 < t < 0.99:
                    nxt.append((a[0] + t * (c[0] - a[0]), yc))
        coords = nxt
    border = []
    for i, a in enumerate(coords):
        c = coords[(i + 1) % len(coords)]
        steps = max(1, int(np.ceil(np.hypot(c[0] - a[0], c[1] - a[1]) / 7.0)))
        for s in range(steps):
            t = s / steps
            border.append([a[0] + t * (c[0] - a[0]), a[1] + t * (c[1] - a[1])])
    border = np.array(border)
    nb = len(border)
    inner_mask = sh.contains_xy(poly.buffer(-4.5), x, y) & (x % 8 == 6) & (y % 8 == 6)
    inner = np.c_[x[inner_mask], y[inner_mask]]
    xy = np.vstack([border, inner])
    heights = z[
        np.rint(xy[:, 1] - int(y0)).astype(int).clip(0, z.shape[0] - 1),
        np.rint(xy[:, 0] - int(x0)).astype(int).clip(0, z.shape[1] - 1),
    ]
    for _ in range(3):
        b_h = heights[:nb].copy()
        heights[:nb] = 0.25 * np.roll(b_h, 1) + 0.5 * b_h + 0.25 * np.roll(b_h, -1)

    triangles = Delaunay(xy).simplices
    tris = triangles[sh.covers(poly.buffer(0.05), sh.polygons(xy[triangles]))]
    # Ensure CCW (upward normal in Three.js)
    pts = [list(pt) for pt in np.c_[xy, heights]]
    faces = []
    for a, b2, c in tris:
        cross = (xy[b2, 0] - xy[a, 0]) * (xy[c, 1] - xy[a, 1]) - (xy[b2, 1] - xy[a, 1]) * (xy[c, 0] - xy[a, 0])
        faces.append([int(a), int(b2), int(c)] if cross >= 0 else [int(a), int(c), int(b2)])

    def is_bridge(i, j):
        mx = 0.5 * (border[i, 0] + border[j, 0])
        my = 0.5 * (border[i, 1] + border[j, 1])
        return mx > 105 and BRIDGE_Y0 + 0.05 < my < BRIDGE_Y1 - 0.05

    bot = []
    for i in range(nb):
        bot.append(len(pts))
        pts.append([float(border[i, 0]), float(border[i, 1]), 0.0])
    deck = [-1] * nb
    for i in range(nb):
        j = (i + 1) % nb
        if is_bridge(i, j):
            for k in (i, j):
                if deck[k] < 0:
                    deck[k] = len(pts)
                    pts.append([float(border[k, 0]), float(border[k, 1]), BRIDGE_CLEAR])
    for i in range(nb):
        j = (i + 1) % nb
        bi = deck[i] if is_bridge(i, j) else bot[i]
        bj = deck[j] if is_bridge(i, j) else bot[j]
        faces.extend([[i, bi, bj], [i, bj, j]])

    corners = {}
    for i in range(nb):
        bx, by = border[i]
        if bx > 105 and abs(by - BRIDGE_Y0) < 0.1:
            corners["w0" if bx < 135 else "e0"] = i
        if bx > 105 and abs(by - BRIDGE_Y1) < 0.1:
            corners["w1" if bx < 135 else "e1"] = i
    if len(corners) == 4:
        w0, e0, w1, e1 = corners["w0"], corners["e0"], corners["w1"], corners["e1"]
        faces.extend([[deck[w0], bot[e0], bot[w0]], [deck[w0], deck[e0], bot[e0]]])
        faces.extend([[deck[w1], bot[w1], bot[e1]], [deck[w1], bot[e1], deck[e1]]])
        loop = []
        i = w1
        while True:
            loop.append(deck[i])
            if i == w0:
                break
            i = (i + 1) % nb
        i = e0
        while True:
            loop.append(deck[i])
            if i == e1:
                break
            i = (i + 1) % nb
        center = len(pts)
        pts.append([float(np.mean([pts[k][0] for k in loop])), float(np.mean([pts[k][1] for k in loop])), BRIDGE_CLEAR])
        for k in range(len(loop)):
            faces.append([center, loop[(k + 1) % len(loop)], loop[k]])

    return dict(
        p=np.rint(np.array(pts) * 100).astype(int).ravel().tolist(),
        f=np.ravel(faces).tolist(),
        replace=True,
        smooth=True,
    )


if __name__ == "__main__":
    import sys
    from osgeo import gdal, osr

    dsm_url = sys.argv[1] if len(sys.argv) > 1 else "/vsicurl/https://canelevation-dem.s3.ca-central-1.amazonaws.com/hrdem-mosaic-1m/3_4-mosaic-1m-dsm.tif"
    dtm_url = sys.argv[2] if len(sys.argv) > 2 else "/vsicurl/https://canelevation-dem.s3.ca-central-1.amazonaws.com/hrdem-mosaic-1m/3_4-mosaic-1m-dtm.tif"

    def make_nrcan_sampler():
        s_ds, g_ds = gdal.Open(dsm_url), gdal.Open(dtm_url)
        src = osr.SpatialReference(); src.ImportFromEPSG(26912); src.SetAxisMappingStrategy(osr.OAMS_TRADITIONAL_GIS_ORDER)
        dst = osr.SpatialReference(); dst.ImportFromWkt(s_ds.GetProjection()); dst.SetAxisMappingStrategy(osr.OAMS_TRADITIONAL_GIS_ORDER)
        tx = osr.CoordinateTransformation(src, dst)
        gt = s_ds.GetGeoTransform()
        def sample(easting, northing):
            pts = np.c_[easting.ravel(), northing.ravel()]
            tpts = np.array([tx.TransformPoint(float(px), float(py))[:2] for px, py in pts])
            cols = np.floor((tpts[:, 0] - gt[0]) / gt[1]).astype(int)
            rows = np.floor((tpts[:, 1] - gt[3]) / gt[5]).astype(int)
            c0, c1, r0, r1 = int(cols.min()), int(cols.max()) + 1, int(rows.min()), int(rows.max()) + 1
            s = s_ds.ReadAsArray(c0, r0, c1 - c0, r1 - r0).astype(float)
            g = g_ds.ReadAsArray(c0, r0, c1 - c0, r1 - r0).astype(float)
            return (s[rows - r0, cols - c0] - g[rows - r0, cols - c0]).reshape(easting.shape)
        return sample

    for path in sorted(root.glob("edm-*.json")):
        data = json.loads(path.read_text())
        changed = False
        if "edm-28755-1" in data:
            data["edm-28755-1"]["roof"] = reconstruct_arena(data["edm-28755-1"], make_nrcan_sampler())
            changed = True
        if "edm-40212-0" in data:
            data["edm-40212-0"]["roof"] = reconstruct_stantec(data["edm-40212-0"])
            changed = True
        if changed:
            path.write_text(json.dumps(data, separators=(",", ":")))
