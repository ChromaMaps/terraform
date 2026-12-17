"""Prepare matching ff_*.tif and be_*.tif tiles from Edmonton's 2025 survey.
Run with system Python, NumPy and GDAL. The source raster grid is 20 cm.
"""

from osgeo import gdal
from pathlib import Path
import numpy as np, json, gzip, sys

gdal.UseExceptions()
out = Path("data/ab")
tiles = []
for path in sorted(Path(sys.argv[1]).glob("ff_*.tif")):
    a = gdal.Open(str(path))
    b = gdal.Open(str(path.with_name("be_" + path.name[3:])))
    assert np.allclose(a.GetGeoTransform(), b.GetGeoTransform(), rtol=0, atol=0.001)
    top, base = a.ReadAsArray(), b.ReadAsArray()
    h = top - base
    h[(top < 0) | (base < 0) | (h > 320) | (h < -3)] = -999
    d = gdal.GetDriverByName("MEM").Create(
        "", a.RasterXSize, a.RasterYSize, 1, gdal.GDT_Float32
    )
    d.SetGeoTransform(a.GetGeoTransform())
    d.SetProjection(a.GetProjection())
    d.GetRasterBand(1).WriteArray(h)
    d.GetRasterBand(1).SetNoDataValue(-999)
    r = gdal.Warp(
        "",
        d,
        format="MEM",
        dstSRS="EPSG:26912",
        xRes=1,
        yRes=1,
        targetAlignedPixels=True,
        resampleAlg="med",
        dstNodata=-999,
    )
    x, _, _, y, _, _ = r.GetGeoTransform()
    v = r.ReadAsArray()
    print(path.name, x, y, v.max(), v.shape)
    cm = np.where(v < -3, 65535, np.round(np.maximum(v, 0) * 100)).astype("<u2")
    (out / (path.stem + ".gzbin")).write_bytes(gzip.compress(cm.tobytes(), mtime=0))
    tiles.append([path.stem, int(x), int(y), r.RasterXSize, r.RasterYSize])
(out / "surface.json").write_text(json.dumps(tiles))
