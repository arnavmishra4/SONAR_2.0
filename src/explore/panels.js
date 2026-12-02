// DOM side panels: areas list, overview map, top candidates, layer toggles and the patch panel.
import { MODES } from '../shared/urlState.js';
import { latLngAt } from '../shared/geo.js';
import { drawThumbs } from './thumbs.js';

const $ = id => document.getElementById(id);
export const fmt = n => n.toLocaleString('en-US');

export function renderAreas(index, state) {
  $('areas').innerHTML = index.aois.map(a => `<button data-id="${a.id}" class="${a.id === state.aoi ? 'on' : ''}">
    <b>${a.id}</b><span class="sc">${a.top.toFixed(2)}</span>
    <small>${a.reliefM} m relief · ${fmt(a.flagged)} of ${fmt(a.patches)} flagged</small></button>`).join('');
}

export function renderCands(area, state) {
  if (!area) return;
  $('cands').innerHTML = area.meta.patches.slice(0, 8).map((p, i) => `<button data-id="${p.id}" class="${p.id === state.patch ? 'on' : ''}"><span>${i + 1}. ${p.id.split('_').pop()}</span><span>${p.score.toFixed(3)}</span></button>`).join('');
}

/** Overview: every area at its real position (north up). Returns draw(state); onPick(id) on a click inside an area. */
export function createOverview(index, onPick) {
  const ov = $('overview'), ox = ov.getContext('2d');
  let rects = [];
  ov.addEventListener('click', e => {
    const r = ov.getBoundingClientRect(), x = (e.clientX - r.left) * ov.width / r.width, y = (e.clientY - r.top) * ov.height / r.height;
    const hit = rects.find(q => x >= q.x && x <= q.x + q.w && y >= q.y && y <= q.y + q.h); if (hit) onPick(hit.id);
  });
  return function draw(state) {
    const B = index.aois.map(a => a.bounds);
    const lo0 = Math.min(...B.map(b => b.min_lon)), lo1 = Math.max(...B.map(b => b.max_lon)), la0 = Math.min(...B.map(b => b.min_lat)), la1 = Math.max(...B.map(b => b.max_lat));
    const pad = 14, k = Math.min((ov.width - 2 * pad) / (lo1 - lo0), (ov.height - 2 * pad) / (la1 - la0));
    const offX = (ov.width - (lo1 - lo0) * k) / 2, offY = (ov.height - (la1 - la0) * k) / 2;
    ox.clearRect(0, 0, ov.width, ov.height); ox.font = '9px JetBrains Mono, monospace';
    const best = index.aois.reduce((a, b) => (b.top > a.top ? b : a));
    rects = index.aois.map(a => {
      const x = offX + (a.bounds.min_lon - lo0) * k, y = offY + (la1 - a.bounds.max_lat) * k, w = (a.bounds.max_lon - a.bounds.min_lon) * k, h = (a.bounds.max_lat - a.bounds.min_lat) * k;
      const on = a.id === state.aoi;
      ox.fillStyle = on ? 'rgba(61,255,180,.28)' : `rgba(255,181,71,${0.05 + 0.25 * a.flagged / a.patches})`; ox.fillRect(x, y, w, h);
      ox.strokeStyle = on ? '#3DFFB4' : 'rgba(61,255,180,.35)'; ox.lineWidth = on ? 1.5 : 1; ox.strokeRect(x + .5, y + .5, w - 1, h - 1);
      ox.fillStyle = on ? '#E8F5EE' : '#7FA595'; ox.fillText(a.id.slice(-2), x + 4, y + 12);
      if (a.id === best.id) { ox.fillStyle = '#FFB547'; ox.beginPath(); ox.arc(x + w - 6, y + 6, 3, 0, 7); ox.fill(); }
      return { id: a.id, x, y, w, h };
    });
  };
}

/** Surface radios + model toggles. onChange(key) after state[key] changed ('mode' | 'heat' | 'towers' | 'grid'). */
export function initLayers(state, onChange) {
  $('modes').innerHTML = MODES.map(([, n], i) => `<label><input type="radio" name="mode" value="${i}" ${i === state.mode ? 'checked' : ''}><span>${n}</span></label>`).join('');
  $('modes').addEventListener('change', e => { state.mode = +e.target.value; onChange('mode'); });
  for (const key of ['heat', 'towers', 'grid']) {
    const el = $('t-' + key); el.checked = state[key];
    el.onchange = () => { state[key] = el.checked; onChange(key); };
  }
}

/** Patch panel for a flagged patch p, or an unflagged 64 px cell box; both null hides it. */
export function showPatch(index, area, p, cell) {
  const panel = $('patch');
  if (!p && !cell) { panel.classList.remove('show'); return; }
  panel.classList.add('show');
  const box = p || cell, { meta } = area;
  const [lat, lng] = p ? [p.lat, p.lng] : latLngAt(meta.bounds, meta.rows, meta.cols, (box.r0 + box.r1) / 2, (box.c0 + box.c1) / 2);
  $('p-id').textContent = p ? p.id : `${area.id} · unflagged patch`;
  $('p-score').textContent = p ? p.score.toFixed(3) : 'Not flagged';
  $('p-score').classList.toggle('none', !p);
  $('p-label').textContent = p ? 'model score' : 'scored below 0.5 — no score kept';
  $('p-rank').textContent = p ? `#${fmt(p.rank)} of ${fmt(index.totalAnomalies)} flagged` : '—';
  $('p-ll').textContent = `${lat.toFixed(5)}°, ${lng.toFixed(5)}°`;
  $('p-px').textContent = `rows ${box.r0}–${box.r1} · cols ${box.c0}–${box.c1}`;
  drawThumbs($('thumbs'), area, box);
}
