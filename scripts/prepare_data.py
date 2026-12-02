# Download SONAR-2.0 test rasters and build per-area web assets into public/data/.
import json, os, sys, urllib.request
import numpy as np, tifffile
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CACHE, OUT = f'{ROOT}/scripts/.cache', f'{ROOT}/public/data'
BASE = 'https://raw.githubusercontent.com/arnavmishra4/SONAR-2.0/HEAD'
LAZ = {0: 'laz_0', 1: 'laz_1', 3: 'laz_11', 4: 'laz_12', 6: 'laz_3', 7: 'laz_4', 8: 'laz_5'}


def fetch(url, dest):
    if os.path.exists(dest): return
    os.makedirs(os.path.dirname(dest), exist_ok=True)
    print('downloading', url, file=sys.stderr)
    urllib.request.urlretrieve(url, dest + '.part')
    os.replace(dest + '.part', dest)


def fetch_area(n):
    d = f'{BASE}/Test_data/Test%20Dataset/AOI_000{n}'
    c = f'{CACHE}/AOI_000{n}'
    fetch(f'{d}/meta/ANA_A01_2017_{LAZ[n]}.tif', f'{c}/dtm.tif')
    for f in ['S2_B03', 'S2_B04', 'S2_B08', 'ndvi', 'ndwi']: fetch(f'{d}/sentinel/{f}.tif', f'{c}/{f}.tif')
    for f in ['flow_acc', 'flow_dir']: fetch(f'{d}/hydro/{f}.tif', f'{c}/{f}.tif')
    return c


fetch(f'{BASE}/demo_data.json', f'{CACHE}/demo_data.json')
dd = json.load(open(f'{CACHE}/demo_data.json'))
ranked = sorted(dd['all_anomalies'], key=lambda a: -a['confidence'])
rank = {a['patch_id']: i + 1 for i, a in enumerate(ranked)}
index = []
u8 = lambda a: (np.clip(a, 0, 1) * 255).astype(np.uint8)
def norm(a, p=(1, 99)): lo, hi = np.percentile(a, p); return np.clip((a - lo) / (hi - lo + 1e-9), 0, 1)
for aoi in dd['aois']:
    aid = aoi['aoi_id']; n = int(aid[-1]); src = fetch_area(n)
    def load(f):
        a = tifffile.imread(f'{src}/{f}').astype(np.float32)
        if a.ndim == 3: a = a[..., 0]
        a[(a < -1000) | ~np.isfinite(a)] = np.nan
        return np.where(np.isnan(a), np.nanmedian(a), a)
    d = load('dtm.tif'); R, C = d.shape
    fit = lambda a: np.asarray(Image.fromarray(a.astype(np.float32), 'F').resize((C, R))) if a.shape != (R, C) else a
    W = int(round(512 * C / max(R, C))); H = int(round(512 * R / max(R, C)))
    rs = lambda a, m=Image.BILINEAR: np.asarray(Image.fromarray(fit(a).astype(np.float32), 'F').resize((W, H), m))
    dz = rs(d); hmin, hmax = float(dz.min()), float(dz.max())
    o = f'{OUT}/{aid}'; os.makedirs(o, exist_ok=True)
    ((dz - hmin) / (hmax - hmin)).astype(np.float16).tofile(f'{o}/height_f16.bin')
    gy, gx = np.gradient(d); slope = np.hypot(gx, gy)
    blur = np.asarray(Image.fromarray(d, 'F').resize((C // 8, R // 8), Image.BILINEAR).resize((C, R), Image.BILINEAR))
    rough = np.abs(d - blur)
    L = {k: load(f'{k}.tif') for k in ['ndvi', 'ndwi', 'S2_B03', 'S2_B04', 'S2_B08']}
    fa = np.log1p(np.maximum(load('flow_acc.tif'), 0)); fd = load('flow_dir.tif')
    Image.fromarray(np.dstack([u8(norm(rs(slope))), u8(norm(rs(rough))), u8(norm(rs(L['ndvi'])))])).save(f'{o}/layersA.png')
    Image.fromarray(np.dstack([u8(norm(rs(L['ndwi']))), u8(norm(rs(fa), (5, 99.7))), u8(0.5 + 0.5 * np.sin(np.radians(rs(fd, Image.NEAREST) * 45)))])).save(f'{o}/layersB.png')
    r, g, nir = [norm(rs(L[k]), (2, 98)) for k in ('S2_B04', 'S2_B03', 'S2_B08')]
    Image.fromarray(u8(np.dstack([r * .55 + .05, g * .55 + nir * .35 + .05, g * .4 + .05]) ** 1.15)).save(f'{o}/satellite.png')
    cells = np.zeros((int(np.ceil(R / 32)), int(np.ceil(C / 32))), np.float32)
    patches = []
    for a in dd['all_anomalies']:
        if a['aoi_id'] != aid: continue
        b = a['patch_bounds']
        patches.append(dict(id=a['patch_id'], r0=b['row_start'], r1=b['row_end'], c0=b['col_start'], c1=b['col_end'], score=a['confidence'], lat=a['coordinates']['lat'], lng=a['coordinates']['lng'], rank=rank[a['patch_id']]))
        for rr in range(b['row_start'] // 32, min(b['row_end'] // 32, cells.shape[0])):
            for cc in range(b['col_start'] // 32, min(b['col_end'] // 32, cells.shape[1])): cells[rr, cc] = max(cells[rr, cc], a['confidence'])
    Image.fromarray(u8(cells)).save(f'{o}/heat.png')
    assert dz.shape == (H, W) and len(patches) == aoi['anomalies_detected'], (aid, dz.shape, len(patches), aoi['anomalies_detected'])
    m = dict(id=aid, rows=R, cols=C, texW=W, texH=H, reliefM=hmax - hmin, cellsR=cells.shape[0], cellsC=cells.shape[1], bounds=aoi['bounds'], totalPatches=aoi['total_patches'], patches=sorted(patches, key=lambda p: -p['score']))
    json.dump(m, open(f'{o}/meta.json', 'w'))
    index.append(dict(id=aid, bounds=aoi['bounds'], patches=aoi['total_patches'], flagged=len(patches), top=m['patches'][0]['score'], reliefM=round(hmax - hmin, 1), size=[C, R]))
    print(aid, (R, C), '->', (H, W), 'relief %.1f m' % (hmax - hmin), 'flagged', len(patches), 'top %.4f' % m['patches'][0]['score'])
json.dump(dict(aois=index, totalAnomalies=len(ranked), totalPatches=dd['summary']['total_patches']), open(f'{OUT}/index.json', 'w'), indent=1)
