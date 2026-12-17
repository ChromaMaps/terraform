"""Fetch just the pilot TIFFs from Edmonton's ZIP64 archives via byte ranges.
Usage: python tools/edmonton-download.py /tmp/pilot
"""

import io
import json
from pathlib import Path
import sys
import urllib.request as http
from zipfile import ZipFile

ids = (
    "027_043",
    "031_043",
    "027_045",
    "027_046",
    "028_045",
    "028_046",
    "029_045",
    "029_046",
)
dest = Path(sys.argv[1])
dest.mkdir(parents=True, exist_ok=True)


class Archive(io.RawIOBase):
    def __init__(self, dataset):
        api = "https://data.edmonton.ca/api/views/" + dataset
        with http.urlopen(api, timeout=30) as res:
            meta = json.load(res)
        self.url = (
            api
            + "/files/"
            + meta["blobId"]
            + "?download=true&filename="
            + meta["blobFilename"]
        )
        self.offset = 0
        with self.request(0, 0) as res:
            self.size = int(res.headers["Content-Range"].split("/")[-1])

    def request(self, start, end):
        req = http.Request(self.url, headers={"Range": f"bytes={start}-{end}"})
        res = http.urlopen(req, timeout=90)
        if res.status != 206 or not res.headers.get("Content-Range", "").startswith(
            f"bytes {start}-{end}/"
        ):
            res.close()
            raise IOError("City server did not serve the requested byte range")
        return res

    def seek(self, offset, whence=0):
        self.offset = (0, self.offset, self.size)[whence] + offset
        return self.offset

    def tell(self):
        return self.offset

    def read(self, n=-1):
        end = self.size if n < 0 else min(self.offset + n, self.size)
        if end <= self.offset:
            return b""
        with self.request(self.offset, end - 1) as res:
            data = res.read()
        self.offset += len(data)
        return data


for dataset, prefix in [("sz3i-y5ze", "ff"), ("i85g-8mg6", "be")]:
    with ZipFile(Archive(dataset)) as z:
        files = {Path(path).name: path for path in z.namelist()}
        for tile in ids:
            name = f"{prefix}_{tile}.tif"
            print(name, flush=True)
            (dest / name).write_bytes(z.read(files[name]))
