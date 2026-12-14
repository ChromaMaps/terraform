# Data sources

All terrain comes from Natural Resources Canada's CanElevation Series. Files are Cloud Optimized GeoTIFFs (COGs), so the browser reads only the part it needs.

## Elevation

| Source | Use | Resolution | Endpoint | Licence |
| --- | --- | --- | --- | --- |
| HRDEM Mosaic (DTM, DSM) | Main terrain | 1 m, 2 m | STAC: `https://datacube.services.geo.ca/stac/api/search?collections=hrdem-mosaic-1m,hrdem-mosaic-2m`; bucket `s3://canelevation-dem/hrdem-mosaic-1m/` and `hrdem-mosaic-2m/` (ca-central-1) | Open Government Licence – Canada |
| MRDEM-30 (DTM) | Fallback, gap fill, context | 30 m, all Canada | `https://datacube-prod-data-public.s3.ca-central-1.amazonaws.com/store/elevation/mrdem/mrdem-30/mrdem-30-dtm.tif` | Open Government Licence – Canada; part Copernicus DEM |
| HRDEM by project | Change detection (Phase 7) | 1–2 m | Same bucket, per acquisition project | Open Government Licence – Canada |
| User GeoTIFF | Client lidar | Any | Local file, never uploaded | User's own |

Notes:

- HRDEM Mosaic uses the newest survey for each area.
- Heights are in CGVD2013. Horizontal projection is expected to be EPSG:3979 (Canada Atlas Lambert); Phase 0 confirms it.
- NRCan plans to phase out the WCS service. Terraform reads COGs directly.

References:

- HRDEM Mosaic: https://open.canada.ca/data/dataset/0fe65119-e96e-4a57-8bfe-9d9245fba06b
- MRDEM: https://open.canada.ca/data/en/dataset/18752265-bda3-498c-a4ba-9dfe68cb98da
- STAC usage examples: https://nrcan.github.io/CanElevation/stac-dem-mosaics
- AWS registry: https://registry.opendata.aws/canelevation-dem/

## Overlays (Phase 5)

| Source | Use | Licence |
| --- | --- | --- |
| Esri World Imagery | Imagery drape | Esri terms, attribution required |
| OpenStreetMap (Overpass API) | Roads, rivers, lakes | ODbL 1.0 |
| AER pipelines | Pipeline overlay (from GeoDesk) | AER open data terms |
| AGS landslide susceptibility v2 (DIG 2022-0006) | Hazard context | AER/AGS terms — https://ags.aer.ca/node/19998 |
| Canadian Landslide Database | Known landslides | Check licence — https://zenodo.org/records/15291248/latest |

## Credit text for figures and the app

> Elevation: Natural Resources Canada, CanElevation Series (HRDEM Mosaic, MRDEM-30), Open Government Licence – Canada. MRDEM-30 produced in part using Copernicus WorldDEM-30 © DLR e.V. 2010–2014 and © Airbus Defence and Space GmbH 2014–2018, provided under COPERNICUS by the European Union and ESA.
