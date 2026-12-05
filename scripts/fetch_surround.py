# Jungle around the story tile: Sentinel-2 cloudless 2016 mosaics (EOX, CC BY 4.0) -> public/data/surround/.
# outer: z12, 9x9 tiles (~88 km, the river and BR-163 included); inner: z14, 7x7 tiles (~17 km, native 10 m).
import io, json, math, os, subprocess
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = f'{ROOT}/public/data/surround'
URL = 'https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless_3857/default/g/{z}/{y}/{x}.jpg'
LAT, LON = -3.358994, -55.006013  # AOI_0008 centre

def lon_of(x, n): return x / n * 360 - 180
def lat_of(y, n): return math.degrees(math.atan(math.sinh(math.pi * (1 - 2 * y / n))))

def mosaic(z, k):
    n = 2 ** z
    cx, cy = int((LON + 180) / 360 * n), int((1 - math.asinh(math.tan(math.radians(LAT))) / math.pi) / 2 * n)
    x0, y0 = cx - k // 2, cy - k // 2
    im = Image.new('RGB', (256 * k, 256 * k))
    for j in range(k):
        for i in range(k):
            jpg = subprocess.run(['curl', '-sfL', '--retry', '3', URL.format(z=z, y=y0 + j, x=x0 + i)], capture_output=True, check=True).stdout
            im.paste(Image.open(io.BytesIO(jpg)), (256 * i, 256 * j))
    return im, dict(min_lon=lon_of(x0, n), max_lon=lon_of(x0 + k, n), max_lat=lat_of(y0, n), min_lat=lat_of(y0 + k, n))

os.makedirs(OUT, exist_ok=True)
bounds = {}
for name, z, k in [('outer', 12, 9), ('inner', 14, 7)]:
    im, bounds[name] = mosaic(z, k)
    im.save(f'{OUT}/{name}.jpg', quality=82, optimize=True)
json.dump(bounds, open(f'{OUT}/bounds.json', 'w'), indent=1)
print(bounds)
