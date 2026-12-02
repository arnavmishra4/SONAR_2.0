import * as THREE from 'three';
import { sstep } from './camera.js';

const loadImg = src => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('image ' + src)); i.src = src; });

/** Outro: every surveyed area at its real position (index.json), scaled so the story area matches its 3D terrain. */
export async function createMapOutro({ scene, U, area }, index) {
  const { SX, SZ, HS } = area;
  const mapGroup = new THREE.Group(); scene.add(mapGroup);
  const mapMats = [];
  const B = index.aois.find(a => a.id === area.id).bounds;
  const kx = SX / (B.max_lon - B.min_lon), kz = SZ / (B.max_lat - B.min_lat);
  const c0 = [(B.min_lon + B.max_lon) / 2, (B.min_lat + B.max_lat) / 2];
  const mapBox = new THREE.Box3(), V0 = new THREE.Vector3();
  const label = (text, color) => {
    const c = document.createElement('canvas'); c.width = 512; c.height = 64; const x = c.getContext('2d');
    x.font = '500 30px JetBrains Mono, monospace'; x.fillStyle = color; x.textAlign = 'center'; x.fillText(text, 256, 42);
    const m = new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, opacity: 0 });
    const s = new THREE.Sprite(m); s.scale.set(64, 8, 1); mapMats.push(m); return s;
  };
  await Promise.all(index.aois.map(async a => {
    const b = a.bounds;
    const w = (b.max_lon - b.min_lon) * kx, d = (b.max_lat - b.min_lat) * kz;
    const x = ((b.min_lon + b.max_lon) / 2 - c0[0]) * kx, z = -((b.min_lat + b.max_lat) / 2 - c0[1]) * kz;
    mapBox.expandByPoint(V0.set(x - w / 2, 0, z - d / 2)); mapBox.expandByPoint(V0.set(x + w / 2, 0, z + d / 2));
    const isTop = a.id === area.id;
    const lab = label(`${a.id} · ${a.flagged} FLAGGED`, isTop ? '#FFB547' : '#3DFFB4'); lab.position.set(x, HS + 16, z - d / 2 - 4); mapGroup.add(lab);
    if (isTop) return; // the real 3D terrain is already there
    const t = new THREE.Texture(await loadImg(`/data/${a.id}/satellite.png`)); t.needsUpdate = true; // default flipY puts north at the far edge
    const m = new THREE.ShaderMaterial({
      uniforms: { uMap: { value: t }, uA: { value: 0 } }, transparent: true, depthWrite: false,
      vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      // satellite luminance through the demo hillshade tile's emerald tint
      fragmentShader: `uniform sampler2D uMap; uniform float uA; varying vec2 vUv;
        void main(){ float h = min(dot(texture2D(uMap, vUv).rgb, vec3(0.299, 0.587, 0.114)) * 1.2, 1.0); vec2 e = min(vUv, 1.0 - vUv); float edge = 1.0 - smoothstep(0.0, 0.006, min(e.x, e.y));
          vec3 c = mix(vec3(0.03, 0.12, 0.08), vec3(0.18, 0.75, 0.52), h * h) + vec3(0.24, 1.0, 0.7) * edge;
          gl_FragColor = vec4(c, uA * (0.85 + edge)); }`,
    });
    mapMats.push(m);
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), m); mesh.position.set(x, HS * 0.45, z); mapGroup.add(mesh);
  }));
  const mapCenter = mapBox.getCenter(new THREE.Vector3()), mapSpan = Math.max(mapBox.max.x - mapBox.min.x, mapBox.max.z - mapBox.min.z);
  return {
    mapCenter, mapSpan,
    update(b) {
      const mapA = sstep(9.6, 9.95, b);
      mapGroup.visible = mapA > 0.001;
      U.uFog.value = 0.0055 * (1 - 0.75 * mapA);
      mapMats.forEach(m => { if (m.uniforms) m.uniforms.uA.value = mapA; else m.opacity = mapA; });
    },
  };
}
