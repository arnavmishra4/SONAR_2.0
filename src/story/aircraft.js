import * as THREE from 'three';

const AIR_Y = 40, BEAMS = 1, PULSES = 70;

/** Survey aircraft, laser fan, scan beam and pulses. Flies the 3-swath lawnmower while 0 < sw < 3. */
export function createAircraft({ scene, area }) {
  const { SX, SZ, HS } = area, SW = SX / 3;
  const plane = new THREE.Group();
  {
    const body = new THREE.MeshBasicMaterial({ color: 0x1b2a23 });
    const add = (w, h, d, x, y, z) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), body); b.position.set(x, y, z); plane.add(b); };
    add(0.55, 0.5, 3.6, 0, 0, 0); add(5.6, 0.08, 0.75, 0, 0.1, -0.2); add(1.9, 0.06, 0.45, 0, 0.15, 1.55); add(0.06, 0.7, 0.5, 0, 0.45, 1.55);
    const lp = new Float32Array([-2.8, 0.1, -0.2, 2.8, 0.1, -0.2, 0, 0.35, 1.8, 0, -0.3, 0]);
    const lc = new Float32Array([1, 0.2, 0.15, 0.2, 1, 0.4, 1, 1, 1, 0.3, 1, 0.8]);
    const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.BufferAttribute(lp, 3)); lg.setAttribute('color', new THREE.BufferAttribute(lc, 3));
    plane.userData.lights = new THREE.Points(lg, new THREE.PointsMaterial({ size: 0.9, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    plane.add(plane.userData.lights);
  }
  scene.add(plane);
  const fanGeo = new THREE.BufferGeometry();
  fanGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(9), 3));
  fanGeo.setAttribute('color', new THREE.BufferAttribute(new Float32Array([0.05, 0.25, 0.18, 0.3, 1, 0.75, 0.3, 1, 0.75]), 3));
  const fan = new THREE.Mesh(fanGeo, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
  scene.add(fan);
  const beamGeo = new THREE.BufferGeometry();
  beamGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(BEAMS * 6), 3));
  const pulseGeo = new THREE.BufferGeometry();
  pulseGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(PULSES * 3), 3));
  const pulses = new THREE.Points(pulseGeo, new THREE.PointsMaterial({ color: 0xb8ffe6, size: 0.55, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  scene.add(pulses);
  const beams = new THREE.LineSegments(beamGeo, new THREE.LineBasicMaterial({ color: 0x7dffd0, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false }));
  scene.add(beams);

  return {
    update(sw, t) {
      const flying = sw > 0 && sw < 3;
      plane.visible = fan.visible = beams.visible = pulses.visible = flying;
      if (!flying) return;
      const s = Math.min(Math.floor(sw), 2), local = sw - s, dir = s % 2 === 0 ? 1 : -1;
      const zs = dir > 0 ? SZ / 2 + 15 : -SZ / 2 - 15, za = zs + (-zs - zs) * local, xa = -SX / 2 + SW * (s + 0.5);
      const gy = HS * 0.55 + 4;
      plane.position.set(xa, AIR_Y, za); plane.rotation.set(0, dir > 0 ? 0 : Math.PI, Math.sin(t * 0.8) * 0.03);
      plane.userData.lights.material.opacity = 0.6 + 0.4 * (Math.sin(t * 9) > 0.6 ? 1 : 0);
      const fp = fanGeo.attributes.position.array;
      fp.set([xa, AIR_Y - 0.4, za, xa - SW / 2, gy, za, xa + SW / 2, gy, za]); fanGeo.attributes.position.needsUpdate = true;
      // oscillating scan mirror: the beam sweeps across the swath; pulses fly down it and hit the canopy
      const tri = x => Math.abs(((x % 1) + 1) % 1 - 0.5) * 4 - 1, spotX = tt => xa + tri(tt * 1.7) * SW / 2;
      beamGeo.attributes.position.array.set([xa, AIR_Y - 0.4, za, spotX(t), gy, za]);
      beamGeo.attributes.position.needsUpdate = true;
      const pp = pulseGeo.attributes.position.array;
      for (let i = 0; i < PULSES; i++) {
        const f = ((t * 3.2 + i / PULSES) % 1), sx = spotX(t - f * 0.3);
        pp.set([xa + (sx - xa) * f, AIR_Y - 0.4 + (gy - AIR_Y + 0.4) * f, za], i * 3);
      }
      pulseGeo.attributes.position.needsUpdate = true;
    },
  };
}
