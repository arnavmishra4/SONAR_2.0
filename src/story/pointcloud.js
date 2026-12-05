import * as THREE from 'three';
import { RAMP } from '../shared/glsl.js';

/** LiDAR point cloud (canopy + ground returns). Points are shuffled so a draw-range prefix is a uniform sample. */
export function createPointCloud({ scene, U, GL, area, mobile, worldX, wz }) {
  const { heightAt } = area, satPx = area.pixels.sat;
  const satAt = (u, v) => { const i = (Math.min(satPx.height - 1, Math.floor(v * satPx.height)) * satPx.width + Math.min(satPx.width - 1, Math.floor(u * satPx.width))) * 4; return [satPx.data[i] / 255, satPx.data[i + 1] / 255, satPx.data[i + 2] / 255]; };
  const NG = mobile ? 45000 : 130000, CROWNS = mobile ? 3500 : 10000, PER = mobile ? 12 : 16, NM = mobile ? 10000 : 30000;
  const N = NG + CROWNS * (PER + 13) + NM;
  const pos = new Float32Array(N * 3), col = new Float32Array(N * 3), cls = new Float32Array(N), rnd = new Float32Array(N * 2);
  let k = 0;
  const put = (x, y, z, c, cl) => { pos.set([x, y, z], k * 3); col.set(c, k * 3); cls[k] = cl; rnd.set([Math.random(), Math.random()], k * 2); k++; };
  for (let i = 0; i < NG; i++) { const u = Math.random(), v = Math.random(); put(worldX(u), heightAt(u, v) + Math.random() * 0.15, wz(v), [0, 0, 0], 0); }
  for (let c = 0; c < CROWNS; c++) {
    const u = Math.random(), v = Math.random(), x = worldX(u), z = wz(v);
    const topY = heightAt(u, v) + 4.2 + Math.random() * 2.6, r = 0.9 + Math.random() * 1.5;
    const s = satAt(u, v), tint = 0.75 + Math.random() * 0.5;
    for (let i = 0; i < PER; i++) {
      const a = Math.random() * Math.PI * 2, rr = Math.sqrt(Math.random()) * r;
      put(x + Math.cos(a) * rr, topY - (rr * rr) / (r * 1.4) - Math.random() * 0.5, z + Math.sin(a) * rr, s.map(q => q * tint), 1);
    }
    if (Math.random() < 0.4) { // trunk + two branches, seen once the laser gets under the canopy
      const g = heightAt(u, v), base = topY - r * 0.9, bark = [0.16, 0.12, 0.08];
      for (let i = 0; i < 7; i++) put(x + (Math.random() - .5) * 0.12, g + (base - g) * (i / 7), z + (Math.random() - .5) * 0.12, bark, 1);
      for (let bi = 0; bi < 2; bi++) { const a = Math.random() * 6.28; for (let i = 1; i <= 3; i++) put(x + Math.cos(a) * i * r * 0.22, base + i * 0.25, z + Math.sin(a) * i * r * 0.22, bark, 1); }
    }
  }
  for (let i = 0; i < NM; i++) { const u = Math.random(), v = Math.random(), g = heightAt(u, v); put(worldX(u), g + 0.6 + Math.random() * 3.6, wz(v), satAt(u, v).map(q => q * 0.5), 1); }

  // Fisher-Yates over the k written points, all four attributes with one permutation
  const swap = (arr, n, i, j) => { for (let q = 0; q < n; q++) { const t = arr[i * n + q]; arr[i * n + q] = arr[j * n + q]; arr[j * n + q] = t; } };
  for (let i = k - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); swap(pos, 3, i, j); swap(col, 3, i, j); swap(cls, 1, i, j); swap(rnd, 2, i, j); }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aCol', new THREE.BufferAttribute(col, 3));
  geo.setAttribute('aClass', new THREE.BufferAttribute(cls, 1));
  geo.setAttribute('aRand', new THREE.BufferAttribute(rnd, 2));
  geo.setDrawRange(0, k);
  const mat = new THREE.ShaderMaterial({
    uniforms: U,
    vertexShader: /* glsl */`
      ${GL}
      uniform float uTime, uSwath, uClassify, uSurface, uPR;
      attribute vec3 aCol; attribute float aClass; attribute vec2 aRand;
      varying vec3 vCol; varying float vAlpha, vDist, vY;
      ${RAMP}
      void main(){
        vec3 p = position; float nb, tr;
        float sc = scanned(p, uSwath, nb, tr);
        float veg = aClass;
        p.x += veg * (1.0 - sc) * sin(uTime*0.7 + aRand.x*6.28 + p.z*0.05) * 0.05;
        // classification: each canopy point breaks loose at its own moment and spirals up as a spark
        float k = veg * clamp(uClassify * 1.7 - aRand.y * 0.7, 0.0, 1.0), k2 = k * k;
        float ang = aRand.x * 40.0 + k * 5.0;
        p += vec3(sin(ang) * k2 * 7.0, k2 * (10.0 + aRand.x * 34.0), cos(ang) * k2 * 7.0);
        vec4 mv = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv; vDist = -mv.z; vY = p.y;
        vec3 natural = aCol * 0.42 + vec3(0.0, 0.015, 0.01);
        vec3 lidar = ramp(clamp((position.y + 1.0) / (HS + 7.0), 0.0, 1.0)) * (veg > 0.5 ? 0.85 : 0.6);
        vCol = mix(natural, lidar, sc) + vec3(0.7,1.0,0.9) * nb * 1.4 + SCAN * tr * 1.8;
        float isSpark = step(0.78, aRand.x);  // a quarter of the canopy flares up; the rest just dissolves
        vec3 spark = mix(SCAN * 0.9, vec3(1.0, 0.8, 0.42) * 1.05, smoothstep(0.25, 0.85, k)) * mix(0.35, 1.0, isSpark);
        vCol = mix(vCol, spark, smoothstep(0.02, 0.2, k));
        // surface rebuild wave expands from the centre; ground points vanish as it passes
        float r = length(worldToUv(position) - 0.5) * 1.42, front = uSurface * 1.15;
        vCol += SCAN * exp(-abs(r - front) * 22.0) * step(0.001, uSurface) * step(uSurface, 0.999) * (1.0 - veg) * 1.2;
        vAlpha = veg > 0.5 ? 1.0 - mix(smoothstep(0.1, 0.45, k), smoothstep(0.6, 1.0, k), isSpark) : sc * (1.0 - step(r, front));
        gl_PointSize = clamp(uPR * (veg > 0.5 ? 1.5 : 1.15) * (70.0 / vDist) * (0.75 + aRand.y * 0.5) * (1.0 + k * 0.9), 1.0, 14.0);
      }`,
    fragmentShader: /* glsl */`
      ${GL}
      uniform float uPts;
      varying vec3 vCol; varying float vAlpha, vDist, vY;
      void main(){
        vec2 c = gl_PointCoord - 0.5; if (dot(c, c) > 0.25) discard;
        if (hash(gl_FragCoord.xy) >= vAlpha * uPts) discard; // uPts: hidden under the orbit view's forest
        gl_FragColor = vec4(fogH(vCol * (1.15 - length(c)), vDist, vY), 1.0);
      }`,
  });
  scene.add(new THREE.Points(geo, mat));
  return { geometry: geo, count: k };
}
