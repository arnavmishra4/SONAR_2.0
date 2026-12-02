// The 8 small layer previews of a patch (satellite + the 7 model inputs), sampled at 40x40 from the area's pixels.
const THUMBS = [['Satellite', 'sat'], ['Elevation', 'h'], ['Slope', 'A0'], ['Roughness', 'A1'], ['NDVI', 'A2'], ['NDWI', 'B0'], ['Flow acc.', 'B1'], ['Flow dir.', 'B2']];
const TINT = { h: [0.49, 1, 0.84], A0: [0.24, 1, 0.7], A1: [0.6, 1, 0.5], A2: [0.45, 1, 0.3], B0: [0.25, 0.8, 1], B1: [1, 0.71, 0.28], B2: [0.4, 0.8, 0.67] };

export function drawThumbs(host, area, box) {
  host.innerHTML = '';
  const { meta, W, H, pixels: px, hF } = area, N = 40;
  const x0 = box.c0 / meta.cols * W, x1 = box.c1 / meta.cols * W, y0 = box.r0 / meta.rows * H, y1 = box.r1 / meta.rows * H;
  let hmin = 1, hmax = 0;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const v = hF[Math.min(H - 1, Math.floor(y0 + (j + .5) / N * (y1 - y0))) * W + Math.min(W - 1, Math.floor(x0 + (i + .5) / N * (x1 - x0)))]; hmin = Math.min(hmin, v); hmax = Math.max(hmax, v); }
  for (const [name, key] of THUMBS) {
    const cv = document.createElement('canvas'); cv.width = cv.height = N; const cx = cv.getContext('2d'), out = cx.createImageData(N, N);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const X = Math.min(W - 1, Math.floor(x0 + (i + .5) / N * (x1 - x0))), Y = Math.min(H - 1, Math.floor(y0 + (j + .5) / N * (y1 - y0))), o = (j * N + i) * 4;
      let rgb;
      if (key === 'sat') { const k = (Y * px.sat.width + X) * 4; rgb = [px.sat.data[k], px.sat.data[k + 1], px.sat.data[k + 2]]; }
      else {
        const v = key === 'h' ? (hF[Y * W + X] - hmin) / (hmax - hmin + 1e-6)   // elevation stretched within the patch
          : (key[0] === 'A' ? px.la : px.lb).data[(Y * px.la.width + X) * 4 + +key[1]] / 255;
        rgb = TINT[key].map(t => (0.06 + 0.94 * v) * t * 255);
      }
      out.data.set([rgb[0], rgb[1], rgb[2], 255], o);
    }
    cx.putImageData(out, 0, 0);
    const fig = document.createElement('figure'); fig.append(cv); const cap = document.createElement('figcaption'); cap.textContent = name; fig.append(cap); host.append(fig);
  }
}
