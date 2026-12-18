from osgeo import ogr, osr
import glob, sys, json

for key, zone, lon, lat in [
    ("78sz-qcfr", 12, -113.496, 53.5445),
    ("cal", 11, -114.063, 51.046),
]:
    d = ogr.Open(glob.glob("/tmp/" + key + "/*.gdb")[0])
    l = d.GetLayer(0)
    s = l.GetSpatialRef()
    print(key, s.GetAuthorityCode(None))

    def sr(code):
        r = osr.SpatialReference()
        r.ImportFromEPSG(code)
        r.SetAxisMappingStrategy(osr.OAMS_TRADITIONAL_GIS_ORDER)
        return r

    x, y, _ = osr.CoordinateTransformation(sr(4326), s).TransformPoint(lon, lat)
    l.SetSpatialFilterRect(x - 1300, y - 1200, x + 1300, y + 1200)
    tr = osr.CoordinateTransformation(s, sr(32600 + zone))
    out = {}

    def poly(g):
        if g.GetGeometryName() in ("POLYGON", "TRIANGLE"):
            yield g.GetGeometryRef(0).GetPoints()[:-1]
            return
        for a in g:
            yield from poly(a)

    for f in l:
        g = f.GetGeometryRef()
        if not g:
            continue
        g.Transform(tr)
        if not out:
            print(g.ExportToWkt()[:165], str(f.items())[:450])
        out[f.GetFID()] = list(poly(g))
    print(len(out))
    json.dump(out, open("/tmp/" + key + "geo", "w"))
