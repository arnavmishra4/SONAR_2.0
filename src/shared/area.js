import * as THREE from 'three';

const loadImg = src => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('image ' + src)); i.src = src; });
const json = url => fetch(url).then(r => { if (!r.ok) throw new Error(url + ' ' + r.status); return r.json(); });
const bin = url => fetch(url).then(r => { if (!r.ok) throw new Error(url + ' ' + r.status); return r.arrayBuffer(); });
const pixels = img => { const c = document.createElement('canvas'); c.width = img.width; c.height = img.height; const x = c.getContext('2d'); x.drawImage(img, 0, 0); return x.getImageData(0, 0, c.width, c.height); };
const tex = (img, nearest) => { const t = new THREE.Texture(img); t.flipY = false; if (nearest) t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true; return t; };

/**
 * Load one area from `${base}${id}/`. 1 world unit = 10 m: SX = cols/10, SZ = rows/10; HS = caller's height scale (hs).
 * Texture uv: u = column fraction, v = row fraction (north = 0). heightAt(u, v) returns world height (normalised height * HS).
 */
export async function loadArea(id, { hs, base = '/data/' } = {}) {
  if (!Number.isFinite(hs)) throw new Error('loadArea: hs (height scale) must be a number');
  const dir = base + id + '/';
  const [meta, sat, la, lb, heat, buf] = await Promise.all([
    json(dir + 'meta.json'), loadImg(dir + 'satellite.png'), loadImg(dir + 'layersA.png'),
    loadImg(dir + 'layersB.png'), loadImg(dir + 'heat.png'), bin(dir + 'height_f16.bin'),
  ]);
  const W = meta.texW, H = meta.texH, SX = meta.cols / 10, SZ = meta.rows / 10, HS = hs;
  const h16 = new Uint16Array(buf), hF = Float32Array.from(h16, v => THREE.DataUtils.fromHalfFloat(v));
  const heightAt = (u, v) => hF[Math.min(H - 1, Math.floor(v * H)) * W + Math.min(W - 1, Math.floor(u * W))] * HS;
  const height = new THREE.DataTexture(h16, W, H, THREE.RedFormat, THREE.HalfFloatType);
  height.minFilter = height.magFilter = THREE.LinearFilter; height.needsUpdate = true;
  return {
    id, meta, W, H, SX, SZ, HS, hF, h16, heightAt,
    textures: { height, sat: tex(sat), la: tex(la), lb: tex(lb), heat: tex(heat, true) },
    images: { sat, la, lb, heat },
    pixels: { sat: pixels(sat), la: pixels(la), lb: pixels(lb), heat: pixels(heat) },
  };
}
