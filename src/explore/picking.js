import * as THREE from 'three';

/**
 * Click and hover picking against the (current) invisible picker mesh. Hits are texture uv (u = column, v = row fraction).
 * onClick(uv) fires for a click that wasn't a drag; onHover(uv | null) fires from update() (once per frame) and on leave.
 */
export function createPicking(dom, camera, getMesh, { onClick, onHover }) {
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  const pick = e => {
    const mesh = getMesh(); if (!mesh) return null; // nothing loaded yet
    const r = dom.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, camera); const hit = ray.intersectObject(mesh)[0];
    return hit ? hit.uv : null;
  };
  let down = null, hoverEvt = null;
  dom.addEventListener('pointerdown', e => (down = [e.clientX, e.clientY]));
  dom.addEventListener('pointerup', e => {
    if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 5) return; // a drag, not a click
    const uv = pick(e); if (uv) onClick(uv);
  });
  dom.addEventListener('pointermove', e => (hoverEvt = e));
  dom.addEventListener('pointerleave', () => { hoverEvt = null; onHover(null); });
  return { update() { if (hoverEvt) { onHover(pick(hoverEvt)); hoverEvt = null; } } };
}
