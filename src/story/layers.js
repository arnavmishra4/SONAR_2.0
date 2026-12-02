import * as THREE from 'three';
import { ease, clamp01, sstep } from './camera.js';

/** Fusion: 7 real data layers draped on the terrain; they peel off one at a time, then merge back down. */
export function createLayers({ scene, U, GL, area }, layerLis) {
  const geo = new THREE.PlaneGeometry(area.SX, area.SZ, 150, 165).rotateX(-Math.PI / 2);
  { const uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - uv.getY(i)); }
  const layers = [...Array(7)].map((_, i) => {
    const m = new THREE.ShaderMaterial({
      uniforms: { ...U, uCh: { value: i }, uLift: { value: 0 }, uAlpha: { value: 0 } },
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
      vertexShader: /* glsl */`
        ${GL}
        uniform sampler2D uHeight; uniform float uLift; varying vec2 vUv;
        void main(){ vUv = uv; vec3 p = position; p.y += texture2D(uHeight, uv).r * HS + uLift;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); }`,
      fragmentShader: /* glsl */`
        ${GL}
        uniform sampler2D uHeight, uLA, uLB; uniform float uCh, uAlpha; varying vec2 vUv;
        void main(){
          vec3 a = texture2D(uLA, vUv).rgb, b = texture2D(uLB, vUv).rgb; float h = texture2D(uHeight, vUv).r;
          float v; vec3 tint;
          if (uCh < 0.5)      { v = h;   tint = CONTOUR; }
          else if (uCh < 1.5) { v = a.r; tint = SCAN; }
          else if (uCh < 2.5) { v = a.g; tint = vec3(0.6,1.0,0.5); }
          else if (uCh < 3.5) { v = a.b; tint = vec3(0.45,1.0,0.3); }
          else if (uCh < 4.5) { v = b.r; tint = vec3(0.25,0.8,1.0); }
          else if (uCh < 5.5) { v = pow(b.g, 1.6); tint = AMBER; }
          else                { v = b.b; tint = CONTOUR * 0.8; }
          vec2 e = min(vUv, 1.0 - vUv); float edge = 1.0 - smoothstep(0.0, 0.005, min(e.x, e.y));
          vec3 c = mix(tint * (0.12 + 0.88 * v), SCAN * 1.3, edge);
          gl_FragColor = vec4(c, ((0.1 + 0.6 * v) * 0.85 + edge) * uAlpha);
        }`,
    });
    const mesh = new THREE.Mesh(geo, m); mesh.visible = false; scene.add(mesh); return mesh;
  });
  return {
    update(b, t) {
      const peel = 7 * clamp01((b - 6.05) / 0.7), merge = sstep(6.8, 6.97, b);
      layers.forEach((L, i) => {
        const k = ease(clamp01(peel - i));
        L.visible = k > 0.001 && merge < 0.999;
        L.material.uniforms.uLift.value = k * (5 + i * 5.2) * (1 - merge);
        L.material.uniforms.uAlpha.value = k * (1 - merge) * (0.8 + 0.2 * Math.sin(t * 1.4 + i));
        layerLis[i].classList.toggle('on', k > 0.5 && merge < 0.5);
      });
    },
  };
}
