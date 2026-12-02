import sys, json, numpy as np, tifffile
from PIL import Image
src, out, demo = sys.argv[1], sys.argv[2], sys.argv[3]
def load(n):
    a = tifffile.imread(f'{src}/{n}').astype(np.float32)
    if a.ndim == 3: a = a[..., 0]
    a[(a < -1000) | ~np.isfinite(a)] = np.nan
    return np.where(np.isnan(a), np.nanmedian(a), a)
d = load('dtm.tif'); R, C = d.shape; print('dtm', d.shape, d.min(), d.max())
W, H = 464, 512
def rs(a, mode=Image.BILINEAR): return np.asarray(Image.fromarray(a.astype(np.float32), 'F').resize((W, H), mode))
def norm(a, p=(1, 99)): lo, hi = np.percentile(a, p); return np.clip((a - lo) / (hi - lo + 1e-9), 0, 1)
dz = rs(d); hmin, hmax = float(dz.min()), float(dz.max())
hn = (dz - hmin) / (hmax - hmin)
hn.astype(np.float16).tofile(f'{out}/height_f16.bin')
gy, gx = np.gradient(d); slope = np.hypot(gx, gy)
from PIL import ImageFilter
blur = np.asarray(Image.fromarray(d, 'F').resize((C // 8, R // 8), Image.BILINEAR).resize((C, R), Image.BILINEAR))
rough = np.abs(d - blur)
lay = {}
for n in ['ndvi', 'ndwi', 'S2_B03', 'S2_B04', 'S2_B08']: lay[n] = load(f'{n}.tif'); print(n, lay[n].shape)
fa = np.log1p(np.maximum(load('flow_acc.tif'), 0)); fd = load('flow_dir.tif'); print('flow', fa.shape, fd.shape)
fit = lambda a: np.asarray(Image.fromarray(a.astype(np.float32), 'F').resize((C, R))) if a.shape != (R, C) else a
fa, fd = fit(fa), fit(fd)
u8 = lambda a: (np.clip(a, 0, 1) * 255).astype(np.uint8)
A = np.dstack([u8(norm(rs(slope))), u8(norm(rs(rough))), u8(norm(rs(fit(lay['ndvi']))))])
B = np.dstack([u8(norm(rs(fit(lay['ndwi'])))), u8(norm(rs(fa), (5, 99.7))), u8(0.5 + 0.5 * np.sin(np.radians(rs(fd, Image.NEAREST) * 45)))])
Image.fromarray(A).save(f'{out}/layersA.png'); Image.fromarray(B).save(f'{out}/layersB.png')
r, g, nir = [norm(rs(fit(lay[k])), (2, 98)) for k in ('S2_B04', 'S2_B03', 'S2_B08')]
sat = np.dstack([r * 0.55 + 0.05, g * 0.55 + nir * 0.35 + 0.05, g * 0.4 + 0.05]) ** 1.15
Image.fromarray(u8(sat)).save(f'{out}/satellite.png')
# real model scores: patches 64px, stride 32 -> 32px cells, keep max confidence
dd = json.load(open(demo)); cells = np.zeros((int(np.ceil(R / 32)), int(np.ceil(C / 32))), np.float32)
for a in dd['all_anomalies']:
    if a['aoi_id'] != 'AOI_0008': continue
    b = a['patch_bounds']
    for rr in range(b['row_start'] // 32, b['row_end'] // 32):
        for cc in range(b['col_start'] // 32, b['col_end'] // 32):
            if rr < cells.shape[0] and cc < cells.shape[1]: cells[rr, cc] = max(cells[rr, cc], a['confidence'])
print('cells', cells.shape, (cells > 0).sum(), cells.max())
Image.fromarray(u8(cells)).save(f'{out}/heat.png')
top = [t for t in dd['top_candidates'] if t['aoi_id'] == 'AOI_0008']
meta = dict(rows=R, cols=C, texW=W, texH=H, hmin=hmin, hmax=hmax, reliefM=hmax - hmin,
  cellsR=cells.shape[0], cellsC=cells.shape[1],
  candidates=[dict(u=t['pixel_location']['col'] / C, v=1 - t['pixel_location']['row'] / R, conf=t['confidence'], lat=t['coordinates']['lat'], lng=t['coordinates']['lng']) for t in top])
json.dump(meta, open(f'{out}/meta.json', 'w'), indent=1); print(json.dumps(meta)[:600])
