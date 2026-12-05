// SONAR 2.0 scroll story: one real LiDAR tile (AOI_0008), told in 11 scroll beats.
import * as THREE from 'three';
import { createRenderer } from '../shared/renderer.js';
import { loadArea } from '../shared/area.js';
import { PALETTE, HASH } from '../shared/glsl.js';
import { createQuality } from '../shared/quality.js';
import { beatFromScroll } from './scroll.js';
import { createCameraPath, clamp01, sstep } from './camera.js';
import { createPointCloud } from './pointcloud.js';
import { createTerrain } from './terrain.js';
import { createLayers } from './layers.js';
import { createTowers } from './towers.js';
import { createAircraft } from './aircraft.js';
import { createSky } from './sky.js';
import { createMapOutro } from './mapOutro.js';
import { createSurround } from './surround.js';
import { createHud } from './hud.js';
import { createStorySound } from './sound.js';
import { createTour } from './tour.js';

const mobile = matchMedia('(max-width: 700px)').matches;
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const loading = document.getElementById('loading');
const sections = [...document.querySelectorAll('section')];

function noGL() {
  loading.remove();
  document.querySelector('.hud').remove(); document.getElementById('controls').remove(); document.getElementById('gl').remove();
  sections.forEach(s => s.classList.add('in'));
  document.getElementById('nogl').hidden = false;
}

async function main() {
  let gl;
  try { gl = createRenderer(document.getElementById('gl'), { bloom: !location.search.includes('bloom=0'), pixelRatioCap: mobile ? 1.5 : 1.75, bloomStrength: mobile ? 0.55 : 0.85, far: 14000 }); }
  catch { return noGL(); }
  const { renderer, scene, camera } = gl;

  // ---------- data ----------
  const [area, index] = await Promise.all([loadArea('AOI_0008', { hs: 14 }), fetch('/data/index.json').then(r => { if (!r.ok) throw new Error(`index.json: HTTP ${r.status}`); return r.json(); })]);
  const { meta, SX, SZ, HS, heightAt } = area, SW = SX / 3;
  // texture uv: u = column fraction, v = row fraction (north = 0). World: x across, north toward +z.
  const worldX = u => (u - 0.5) * SX;
  const wz = v => (v - 0.5) * SZ; // v=0 (north) -> far (-z), v=1 -> near (+z)
  const top = meta.patches[0]; // patches are sorted by score: the survey's top candidate
  const C_UV = new THREE.Vector2((top.c0 + top.c1) / 2 / meta.cols, (top.r0 + top.r1) / 2 / meta.rows);
  const C = new THREE.Vector3(worldX(C_UV.x), heightAt(C_UV.x, C_UV.y), wz(C_UV.y));

  const T = area.textures;
  const U = {
    uTime: { value: 0 }, uHeight: { value: T.height }, uSat: { value: T.sat }, uLA: { value: T.la }, uLB: { value: T.lb },
    uHeatTex: { value: T.heat }, uSwath: { value: 0 }, uClassify: { value: 0 }, uSurface: { value: 0 }, uSatMix: { value: 1 },
    uGrid: { value: 0 }, uSweep: { value: 0 }, uPillars: { value: 0 }, uFind: { value: 0 }, uPR: { value: renderer.getPixelRatio() },
    uC: { value: C_UV }, uFog: { value: 0.0055 }, uPts: { value: 1 },
    uInner: { value: null }, uIB: { value: new THREE.Vector4() }, uBright: { value: 1.15 }, // set by surround.js
  };
  const GL = /* glsl */`
    #define SX ${SX.toFixed(2)}
    #define SZ ${SZ.toFixed(2)}
    #define SW ${SW.toFixed(4)}
    #define HS ${HS.toFixed(2)}
    uniform float uFog;
    ${PALETTE}
    ${HASH}
    vec3 fog(vec3 c, float d){ return mix(BG0, c, exp(-d * uFog)); }
    // distance fog + low-lying mist that pools in the valleys
    vec3 fogH(vec3 c, float d, float y){
      c = mix(BG0, c, exp(-d * uFog));
      float mist = (1.0 - smoothstep(HS * 0.3, HS + 9.0, y)) * (1.0 - exp(-d * 0.011)) * 0.5;
      return mix(c, vec3(0.06, 0.13, 0.10), mist);
    }
    // oscillating-mirror scanner: footprint zig-zags across the swath, fixed on the ground once laid
    float zigX(float s, float z){ return -SX*0.5 + SW*(s + 0.5) + (abs(fract(z * 0.22) - 0.5) * 4.0 - 1.0) * SW * 0.5; }
    vec2 worldToUv(vec3 p){ return vec2(p.x / SX + 0.5, p.z / SZ + 0.5); }
    // lawnmower survey: swath s flies +z->-z when even, -z->+z when odd
    float swathZ(float s, float local){ float zs = mod(s, 2.0) < 0.5 ? SZ*0.5 + 15.0 : -SZ*0.5 - 15.0; return mix(zs, -zs, local); }
    float scanned(vec3 p, float sw, out float nearBeam, out float trail){
      float s = clamp(floor((p.x + SX*0.5) / SW), 0.0, 2.0);
      float local = clamp(sw - s, 0.0, 1.0);
      float za = swathZ(s, local);
      float onAir = step(0.0001, local) * step(local, 0.9999);
      nearBeam = exp(-abs(p.z - za) * 0.9) * onAir;
      float behind = mod(s, 2.0) < 0.5 ? p.z - za : za - p.z;
      trail = onAir * step(0.0, behind) * exp(-behind * 0.1) * (1.0 - smoothstep(0.0, 0.8, abs(p.x - zigX(s, p.z))));
      return mod(s, 2.0) < 0.5 ? step(za, p.z) : step(p.z, za);
    }
  `;

  // ---------- scene (add order matters for transparent tie-breaks; same as the demo) ----------
  const ctx = { scene, U, GL, area, mobile, worldX, wz };
  const cloud = createPointCloud(ctx);
  createTerrain(ctx);
  const layers = createLayers(ctx, [...document.querySelectorAll('#layer-list li')]);
  const { cellsList } = createTowers(ctx, top);
  const aircraft = createAircraft(ctx);
  const sky = createSky(ctx);
  const [outro, surround] = await Promise.all([createMapOutro(ctx, index), createSurround(ctx, index)]);
  const cam = createCameraPath(C, outro.mapCenter, outro.mapSpan);
  const hud = createHud(ctx, sections, cellsList, C_UV);
  const sound = createStorySound(document.getElementById('controls'));
  createTour(sections, document.getElementById('tour'), sound.enable);

  const quality = createQuality({
    onDowngrade(level) {
      console.info('quality level', level);
      if (level === 1) { renderer.setPixelRatio(1); gl.composer?.setPixelRatio(1); U.uPR.value = 1; gl.resize(); }
      else cloud.geometry.setDrawRange(0, Math.floor(cloud.count / 2));
    },
  });

  // ---------- scroll -> beat ----------
  let tops = [], target = 0, beat = 0, forced = false;
  const measure = () => { tops = sections.map(s => [s.offsetTop, s.offsetHeight]); };
  const onScroll = () => { if (!forced) target = beatFromScroll(scrollY, tops); };
  measure();
  addEventListener('scroll', onScroll, { passive: true }); onScroll();
  window.__beat = v => { forced = true; target = beat = v; }; // test hook
  addEventListener('resize', () => { gl.resize(); measure(); onScroll(); });

  // ---------- frame ----------
  const clock = new THREE.Clock();
  loading.style.opacity = 0;
  setTimeout(() => loading.remove(), 900);
  let last = performance.now();

  function frame(now) {
    quality.tick(now - last); last = now;
    const t = reduce ? 0 : clock.getElapsedTime();
    beat += (target - beat) * (reduce || forced ? 1 : 0.07);
    const b = beat;

    cam.at(b);
    const { camPos, camTgt } = cam;
    camPos.x += Math.sin(t * 0.13) * 1.0; camPos.y += Math.sin(t * 0.19) * 0.5;
    camera.position.copy(camPos); camera.lookAt(camTgt);
    camera.near = Math.min(Math.max(camPos.y * 0.004, 0.1), 8); camera.updateProjectionMatrix(); // depth precision from orbit height

    // story uniforms
    const sw = 3 * clamp01((b - 2.05) / 0.85);
    U.uTime.value = t;
    U.uSwath.value = sw;
    U.uSatMix.value = 1 - sstep(1.35, 1.85, b);
    U.uClassify.value = sstep(4.05, 4.55, b);
    U.uSurface.value = sstep(4.5, 4.95, b);
    U.uGrid.value = sstep(7.0, 7.3, b) * (1 - 0.6 * sstep(8.9, 9.3, b));
    U.uSweep.value = clamp01((b - 7.2) / 0.7);
    U.uPillars.value = sstep(8.05, 8.65, b);
    U.uFind.value = sstep(9.1, 9.45, b);
    outro.update(b);
    surround.update(b, camPos.y);
    sky.update(b, camPos.y);
    aircraft.update(sw, t);
    layers.update(b, t);
    hud.update(b, sw, camera, camTgt);
    sound(b);

    gl.render();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

main().catch(err => { console.error(err); loading.textContent = 'Could not load the LiDAR tile.'; });
