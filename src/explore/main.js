// SONAR 2.0 explorer: every surveyed area in 3D, with the model's real scores. State lives in the URL hash.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { createRenderer } from '../shared/renderer.js';
import { loadArea } from '../shared/area.js';
import { patchAt, cellBox } from '../shared/geo.js';
import { parseHash, formatHash } from '../shared/urlState.js';
import { createTerrain } from './terrain.js';
import { createPicking } from './picking.js';
import { createAudio } from '../shared/audio.js';
import { fmt, renderAreas, renderCands, createOverview, initLayers, showPatch } from './panels.js';

const mobile = matchMedia('(max-width: 760px)').matches;
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const $ = id => document.getElementById(id);
const loadFailed = err => { console.error(err); $('loading').textContent = 'Could not load the area.'; $('loading').classList.add('on'); };

function noGL() {
  ['gl', 'left', 'layers', 'patch', 'hint', 'loading'].forEach(id => $(id).remove());
  $('share').remove();
  $('nogl').hidden = false;
}

async function main() {
  let gl;
  try { gl = createRenderer($('gl'), { fov: 45, far: 2000, bloomStrength: 0.55, bloomRadius: 0.45, bloomThreshold: 0.5, bloom: !mobile, pixelRatioCap: mobile ? 1.5 : 2 }); }
  catch { return noGL(); }
  const { renderer, scene, camera } = gl;

  const ir = await fetch('/data/index.json');
  if (!ir.ok) throw new Error(`index.json: HTTP ${ir.status}`);
  const index = await ir.json();
  $('summary').textContent = `${index.aois.length} areas · ${fmt(index.totalPatches)} patches · ${fmt(index.totalAnomalies)} flagged`;

  const state = parseHash(location.hash, index.aois.map(a => a.id));
  const writeHash = () => history.replaceState(null, '', formatHash(state));

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true; controls.dampingFactor = 0.08; controls.maxPolarAngle = 1.42; controls.screenSpacePanning = false;

  // stars, so the terrain floats in the same night as the story
  {
    const n = 1800, p = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { const t = Math.random() * 6.283, f = Math.acos(Math.random() * 0.9 + 0.05); p.set([Math.sin(f) * Math.cos(t) * 900, Math.cos(f) * 900 - 80, Math.sin(f) * Math.sin(t) * 900], i * 3); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    scene.add(new THREE.Points(g, new THREE.PointsMaterial({ color: 0x9fc9b6, size: 1.4, sizeAttenuation: false, transparent: true, opacity: 0.6 })));
  }

  const terrain = createTerrain(scene, mobile, state), { U } = terrain;
  let area = null, booted = false, loadToken = 0;

  // ---------- camera fly ----------
  let fly = null;
  function flyTo(pos, tgt, instant) {
    if (instant || reduce) { camera.position.copy(pos); controls.target.copy(tgt); fly = null; return; }
    fly = { p0: camera.position.clone(), t0: controls.target.clone(), p1: pos, t1: tgt, s: performance.now() };
  }
  const patchCenter = p => { const u = (p.c0 + p.c1) / 2 / area.meta.cols, v = (p.r0 + p.r1) / 2 / area.meta.rows;
    return new THREE.Vector3((u - 0.5) * area.SX, area.heightAt(u, v), (v - 0.5) * area.SZ); };
  function focusPatch(p) { const c = patchCenter(p), s = Math.max(area.SX, area.SZ); flyTo(c.clone().add(state.towers ? new THREE.Vector3(s * 0.1, s * 0.6, s * 0.42) : new THREE.Vector3(s * 0.12, s * 0.22, s * 0.28)), c); }

  // ---------- area loading: the last request wins, a stale load is disposed unseen ----------
  async function showArea(id) {
    const token = ++loadToken;
    $('loading').textContent = 'Loading area…'; $('loading').classList.add('on');
    const reliefM = index.aois.find(a => a.id === id).reliefM; // index.json has it, so hs is known before meta.json loads
    let next;
    try { next = await loadArea(id, { hs: Math.max(reliefM * 0.22, 5) }); }
    catch (err) { if (token === loadToken) { loadFailed(err); state.aoi = area?.id ?? state.aoi; renderAreas(index, state); writeHash(); } return false; }
    if (token !== loadToken) { Object.values(next.textures).forEach(t => t.dispose()); return false; }
    area = next;
    terrain.setArea(area);
    const span = Math.max(area.SX, area.SZ);
    controls.minDistance = span * 0.12; controls.maxDistance = span * 2.6;
    flyTo(new THREE.Vector3(span * 0.3, span * 1.05, span * 1.2), new THREE.Vector3(0, area.HS * 0.4, 0), !booted);
    booted = true;
    renderAreas(index, state); renderCands(area, state); drawOverview(state);
    $('loading').classList.remove('on');
    return true;
  }
  async function switchArea(id) { audio.cue('rustleshort', 0.6); state.aoi = id; state.patch = null; selectPatch(null); if (await showArea(id)) selectPatch(null); } // drops anything picked on the old area mid-load; also writes the hash

  // ---------- patch selection ----------
  function selectPatch(p, cell) {
    showPatch(index, area, p, cell);
    const box = p || cell;
    box ? U.uSel.value.set(box.c0, box.r0, box.c1, box.r1) : U.uSel.value.set(-1, -1, -1, -1);
    if (p && p.id !== state.patch) p === area.meta.patches[0] ? audio.cue('bell', 0.5, 0.75) : audio.cue('drop', 0.6, 0.9 + Math.random() * 0.3);
    state.patch = p ? p.id : null; writeHash(); renderCands(area, state);
  }

  // ---------- panels ----------
  const audio = createAudio({ parent: $('top') });
  const drawOverview = createOverview(index, id => { if (id !== state.aoi) switchArea(id); });
  renderAreas(index, state);
  $('areas').addEventListener('click', e => { const b = e.target.closest('button'); if (b && b.dataset.id !== state.aoi) switchArea(b.dataset.id); });
  $('cands').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    const p = area.meta.patches.find(q => q.id === b.dataset.id); selectPatch(p); focusPatch(p);
  });
  initLayers(state, key => {
    if (key === 'mode') U.uMode.value = state.mode;
    else if (key === 'heat') U.uHeatOn.value = +state.heat;
    else if (key === 'grid') U.uGridOn.value = +state.grid;
    else terrain.towers.visible = state.towers;
    writeHash();
  });
  $('p-close').onclick = () => selectPatch(null);
  $('share').onclick = async () => { try { await navigator.clipboard.writeText(location.href); $('share').textContent = 'Copied ✓'; } catch { $('share').textContent = 'Copy failed'; } setTimeout(() => ($('share').textContent = 'Copy link'), 1600); };

  // ---------- picking ----------
  const toRC = uv => [uv.y * area.meta.rows, uv.x * area.meta.cols];
  const picking = createPicking(renderer.domElement, camera, () => terrain.picker, {
    onClick(uv) {
      const [r, c] = toRC(uv), p = patchAt(area.meta.patches, r, c);
      p ? selectPatch(p) : selectPatch(null, cellBox(r, c, area.meta.rows, area.meta.cols));
    },
    onHover(uv) {
      const p = uv && patchAt(area.meta.patches, ...toRC(uv));
      p ? U.uHover.value.set(p.c0, p.r0, p.c1, p.r1) : U.uHover.value.set(-1, -1, -1, -1);
    },
  });
  addEventListener('resize', gl.resize);
  addEventListener('keydown', e => { if (e.key === 'Escape') selectPatch(null); });

  // ---------- boot ----------
  if (await showArea(state.aoi)) {
    const p = state.patch && area.meta.patches.find(q => q.id === state.patch);
    if (p) { selectPatch(p); focusPatch(p); } else state.patch = null; // unknown patch id: no panel, dropped from the hash
    writeHash();
  }
  window.__explorer = { selectPatch, switchArea, focusPatch, get area() { return area; } }; // test hook

  const clock = new THREE.Clock();
  (function frame() {
    if (!reduce) U.uTime.value = clock.getElapsedTime();
    if (fly) {
      const k = Math.min((performance.now() - fly.s) / 1200, 1), e = k * k * (3 - 2 * k);
      camera.position.lerpVectors(fly.p0, fly.p1, e); controls.target.lerpVectors(fly.t0, fly.t1, e); if (k >= 1) fly = null;
    }
    picking.update();
    controls.update(); gl.render(); requestAnimationFrame(frame);
  })();
}

main().catch(loadFailed);
