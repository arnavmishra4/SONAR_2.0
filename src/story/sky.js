import * as THREE from 'three';
import { sstep } from './camera.js';

/** Clouds + fireflies (descent), then a static night sky: stars and a moon lit from the terrain's light direction. */
export function createSky({ scene, U, area, mobile, worldX, wz }) {
  const { heightAt } = area;
  const cloudTex = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d');
    for (let i = 0; i < 26; i++) {
      const px = 60 + Math.random() * 136, py = 80 + Math.random() * 96, r = 30 + Math.random() * 60;
      const g = x.createRadialGradient(px, py, 0, px, py, r); g.addColorStop(0, 'rgba(255,255,255,.22)'); g.addColorStop(1, 'rgba(255,255,255,0)');
      x.fillStyle = g; x.fillRect(0, 0, 256, 256);
    }
    return new THREE.CanvasTexture(c);
  })();
  const clouds = [];
  for (let i = 0; i < (mobile ? 22 : 46); i++) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: cloudTex, color: 0x435a4f, transparent: true, depthWrite: false, opacity: 0 }));
    s.position.set((Math.random() - 0.5) * 220, 52 + Math.random() * 46, (Math.random() - 0.5) * 220);
    s.scale.setScalar(40 + Math.random() * 50); s.userData.o = 0.35 + Math.random() * 0.4; scene.add(s); clouds.push(s);
  }
  const FF = mobile ? 150 : 380, ffPos = new Float32Array(FF * 3), ffR = new Float32Array(FF);
  for (let i = 0; i < FF; i++) { const u = Math.random(), v = Math.random(); ffPos.set([worldX(u), heightAt(u, v) + 7 + Math.random() * 6, wz(v)], i * 3); ffR[i] = Math.random(); }
  const ffGeo = new THREE.BufferGeometry(); ffGeo.setAttribute('position', new THREE.BufferAttribute(ffPos, 3)); ffGeo.setAttribute('aR', new THREE.BufferAttribute(ffR, 1));
  const ffMat = new THREE.ShaderMaterial({
    uniforms: { uTime: U.uTime, uAlpha: { value: 0 }, uPR: U.uPR }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `uniform float uTime, uPR; attribute float aR; varying float vTw;
      void main(){ vec3 p = position + vec3(sin(uTime*.3+aR*40.), sin(uTime*.5+aR*17.)*.5, cos(uTime*.25+aR*23.))*2.;
        vec4 mv = modelViewMatrix*vec4(p,1.); gl_Position = projectionMatrix*mv; vTw = .5+.5*sin(uTime*(1.5+aR*3.)+aR*60.);
        gl_PointSize = uPR*(50./-mv.z)*1.5; }`,
    fragmentShader: `uniform float uAlpha; varying float vTw;
      void main(){ float a = smoothstep(.5,0.,length(gl_PointCoord-.5)); gl_FragColor = vec4(mix(vec3(.24,1.,.7),vec3(1.,.8,.4),vTw*.4)*a*vTw*uAlpha,1.); }`,
  });
  scene.add(new THREE.Points(ffGeo, ffMat));

  const starU = { uTime: U.uTime, uPR: U.uPR, uA: { value: 1 } };
  const NS = 2200, sp = new Float32Array(NS * 3), sr = new Float32Array(NS);
  for (let i = 0; i < NS; i++) {
    const th = Math.random() * 6.283, ph = Math.acos(Math.random() * 0.85 + 0.05);
    sp.set([Math.sin(ph) * Math.cos(th) * 600, Math.cos(ph) * 600 - 40, Math.sin(ph) * Math.sin(th) * 600], i * 3); sr[i] = Math.random();
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(sp, 3)); g.setAttribute('aR', new THREE.BufferAttribute(sr, 1));
  scene.add(new THREE.Points(g, new THREE.ShaderMaterial({
    uniforms: starU, transparent: true, depthWrite: false,
    vertexShader: `uniform float uTime, uPR; attribute float aR; varying float vB;
      void main(){ gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        vB = (0.35 + 0.65 * aR * aR) * (0.75 + 0.25 * sin(uTime * (0.8 + aR * 2.0) + aR * 50.0)); gl_PointSize = uPR * (0.8 + aR * 1.6); }`,
    fragmentShader: `uniform float uA; varying float vB; void main(){ float a = smoothstep(0.5, 0.1, length(gl_PointCoord - 0.5)); gl_FragColor = vec4(vec3(0.75, 0.9, 0.85) * vB, a * vB * uA); }`,
  })));
  const glow = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d');
    const gr = x.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.18, 'rgba(255,255,255,.9)'); gr.addColorStop(0.24, 'rgba(255,255,255,.15)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = gr; x.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c); })();
  const dir = new THREE.Vector3(-0.55, 0.62, -0.4).normalize().multiplyScalar(560);
  const moon = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color: 0xdff5e8, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  moon.position.copy(dir); moon.scale.setScalar(70); scene.add(moon);
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color: 0x3d8f6e, transparent: true, opacity: 0.25, depthWrite: false, blending: THREE.AdditiveBlending }));
  halo.position.copy(dir); halo.scale.setScalar(320); scene.add(halo);

  return {
    /** camY: above the star dome (orbit view) the stars and moon would sit between camera and ground, so hide them. */
    update(b, camY) {
      const sky = 1 - Math.min(Math.max((camY - 260) / 200, 0), 1);
      starU.uA.value = sky; moon.material.opacity = sky; halo.material.opacity = 0.25 * sky;
      ffMat.uniforms.uAlpha.value = sstep(1.3, 1.7, b) * (1 - sstep(2.0, 2.3, b));
      const cloudF = 1 - Math.min(Math.max((camY - 300) / 250, 0), 1); // clouds only once we're down near them
      clouds.forEach(c => { c.material.opacity = 0.5 * cloudF * c.userData.o * (0.4 + 0.6 * sstep(0.2, 0.9, b)) * (1 - sstep(1.55, 1.95, b)); c.position.x += 0.01; });
    },
  };
}
