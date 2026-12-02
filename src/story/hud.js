import { clamp01 } from './camera.js';

const LEAF = '<svg viewBox="-60 -60 120 120"><path d="M0,-55 C34,-32 36,26 0,55 C-36,26 -34,-32 0,-55Z" fill="#05110b"/><path d="M0,-50 L0,50" stroke="#0d2a1b" stroke-width="2"/></svg>';

/** DOM side of the story: section copy, rail, counter, HUD panel + minimap, foreground leaves. */
export function createHud({ area, mobile }, sections, cellsList, C_UV) {
  const { meta, SX, SZ } = area, satImg = area.images.sat;
  const rail = document.getElementById('rail');
  sections.forEach(() => rail.appendChild(document.createElement('i')));
  const ticks = [...rail.children], counter = document.getElementById('counter');
  const rAlt = document.getElementById('r-alt'), rMode = document.getElementById('r-mode'), rSwath = document.getElementById('r-swath');
  const leafHost = document.getElementById('leaves');
  const NL = mobile ? 6 : 10;
  const leaves = [...Array(NL)].map((_, i) => {
    leafHost.insertAdjacentHTML('beforeend', LEAF); const el = leafHost.lastChild;
    const a = (i / NL) * Math.PI * 2 + Math.random() * 0.5;
    return { el, a, rot: Math.random() * 360, d: 0.6 + Math.random() * 0.8, blur: 2 + Math.random() * 7 };
  });
  leaves.forEach(L => L.el.style.filter = `blur(${L.blur}px)`);
  const mm = document.getElementById('minimap').getContext('2d');
  let lastIdx = -1;

  function drawMinimap(sw, b, camTgt) {
    const W = 146, H = 161;
    mm.globalAlpha = 1; mm.drawImage(satImg, 0, 0, W, H);
    mm.fillStyle = 'rgba(4,10,7,0.55)'; mm.fillRect(0, 0, W, H);
    mm.fillStyle = 'rgba(61,255,180,0.35)';
    for (let s = 0; s < 3; s++) {
      const local = clamp01(sw - s), x = (s / 3) * W, w = W / 3;
      if (local <= 0) continue;
      if (s % 2 === 0) mm.fillRect(x, H * (1 - local), w, H * local); else mm.fillRect(x, 0, w, H * local);
    }
    if (b > 7.6) { // real scores
      const cw = W * 32 / meta.cols, ch = H * 32 / meta.rows;
      cellsList.forEach(cl => { mm.fillStyle = `rgba(255,181,71,${(cl.conf - 0.4) * 1.4})`; mm.fillRect(cl.c * cw, cl.r * ch, cw, ch); });
    }
    const cx = (camTgt.x / SX + 0.5) * W, cz = (camTgt.z / SZ + 0.5) * H;
    mm.strokeStyle = '#3DFFB4'; mm.lineWidth = 1; mm.strokeRect(cx - 4, cz - 4, 8, 8);
    if (b > 8.9) { mm.fillStyle = '#FFB547'; mm.beginPath(); mm.arc(C_UV.x * W, C_UV.y * H, 3, 0, 7); mm.fill(); }
  }

  return {
    update(b, sw, camera, camTgt) {
      const idx = Math.min(Math.floor(b + 0.0001), sections.length - 1);
      if (idx !== lastIdx) {
        lastIdx = idx;
        sections.forEach((s, j) => s.classList.toggle('in', j === idx));
        ticks.forEach((k, j) => k.classList.toggle('on', j === idx));
        counter.textContent = `${String(idx + 1).padStart(2, '0')} / ${sections.length} — ${sections[idx].dataset.name}`;
        rMode.textContent = sections[idx].dataset.mode;
      }
      rAlt.textContent = `${Math.round(camera.position.y * 10)} M`;
      rSwath.textContent = sw <= 0 ? '—' : sw >= 3 ? '3/3 ✓' : `${Math.floor(sw) + 1}/3`;
      drawMinimap(sw, b, camTgt);

      // foreground leaves rush past during the descent
      const lp = clamp01((b - 1.25) / 0.7);
      leaves.forEach(L => {
        const r = (0.15 + lp * 1.4 * L.d) * Math.max(innerWidth, innerHeight);
        L.el.style.opacity = (Math.sin(lp * Math.PI) * 0.95).toFixed(3);
        L.el.style.transform = `translate(${Math.cos(L.a) * r}px, ${Math.sin(L.a) * r}px) rotate(${L.rot + lp * 40}deg) scale(${0.6 + lp * 2.6 * L.d})`;
      });
    },
  };
}
