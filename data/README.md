# data

`pipelines.pmtiles` — AER pipelines (Alberta Energy Regulator), as built by GeoDesk. Terraform reads it from here by HTTP range requests, only the tiles a site needs. Keep it under 100 MB (GitHub's file limit); larger files go to a separate host with CORS and range requests.
