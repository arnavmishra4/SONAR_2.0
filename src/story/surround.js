import * as THREE from 'three';
import { sstep } from './camera.js';
import { CANOPY } from '../shared/glsl.js';

// The real jungle around the story tile: Sentinel-2 cloudless 2016 by EOX (s2maps.eu, CC BY 4.0), fetched by
// scripts/fetch_surround.py. Two mosaics at real scale: a sharp inner one (~17 km) inside a wide outer one (~88 km).
// Natural colour while the tile is still a satellite picture (covering it too from orbit); an emerald map under the outro.
export async function createSurround({ scene, U, GL, area }, index) {
  const { SX, SZ, hF } = area;
  const B = index.aois.find(a => a.id === area.id).bounds;
  const kx = SX / (B.max_lon - B.min_lon), kz = SZ / (B.max_lat - B.min_lat);
  const lon0 = (B.min_lon + B.max_lon) / 2, lat0 = (B.min_lat + B.max_lat) / 2;
  // lon/lat bounds -> world rect (minX, minZ, maxX, maxZ); north is -z
  const rect = b => new THREE.Vector4((b.min_lon - lon0) * kx, -(b.max_lat - lat0) * kz, (b.max_lon - lon0) * kx, -(b.min_lat - lat0) * kz);

  const bounds = await fetch('/data/surround/bounds.json').then(r => r.json());
  const load = name => new THREE.TextureLoader().loadAsync(`/data/surround/${name}.jpg`);
  const [outer, inner] = await Promise.all([load('outer'), load('inner')]);
  outer.anisotropy = inner.anisotropy = 8;
  const OB = rect(bounds.outer), IB = rect(bounds.inner);

  // mean height along the tile's border, so the flat jungle meets the tile's edge
  let sum = 0, n = 0; const { W, H } = area;
  for (let i = 0; i < W; i++) { sum += hF[i] + hF[(H - 1) * W + i]; n += 2; }
  for (let j = 0; j < H; j++) { sum += hF[j * W] + hF[j * W + W - 1]; n += 2; }

  // grid squeezed toward the tile: dense near the middle, coarse at the far edges
  const N = 220, geo = new THREE.PlaneGeometry(2, 2, N, N).rotateX(-Math.PI / 2), pos = geo.attributes.position;
  const squeeze = (t, lo, hi) => (t < 0 ? -lo : hi) * Math.abs(t) ** 2.4;
  for (let i = 0; i < pos.count; i++) pos.setXYZ(i, squeeze(pos.getX(i), -OB.x, OB.z), 0, squeeze(pos.getZ(i), -OB.y, OB.w));

  U.uInner.value = inner; U.uIB.value.copy(IB); // the tile samples the same imagery (terrain.js)
  const own = {
    uOuter: { value: outer }, uOB: { value: OB },
    uBase: { value: (sum / n) * area.HS }, uA: { value: 0 }, uMap: { value: 0 }, uCover: { value: 1 },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms: { ...U, ...own }, transparent: true, depthWrite: false,
    vertexShader: /* glsl */`
      ${GL}
      uniform sampler2D uHeight; uniform float uBase, uSatMix, uSurface, uCover;
      varying vec3 vWorld; varying float vDist;
      void main(){
        vec3 p = position;
        vec2 tuv = clamp(vec2(p.x / SX, p.z / SZ) + 0.5, 0.0, 1.0);
        float edgeH = texture2D(uHeight, tuv).r * HS + uSatMix * (1.0 - uSurface) * 5.0;
        float d = length(max(abs(p.xz) - vec2(SX, SZ) * 0.5, 0.0));
        p.y = mix(uBase + uSatMix * (1.0 - uSurface) * 5.0, edgeH, exp(-d / 18.0)) - 0.15 + uCover * 0.8;
        vec4 w = modelMatrix * vec4(p, 1.0); vWorld = w.xyz;
        vec4 mv = viewMatrix * w; vDist = -mv.z; gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */`
      ${GL}
      ${CANOPY}
      uniform sampler2D uOuter, uInner; uniform vec4 uOB, uIB; uniform float uA, uMap, uCover, uBright;
      varying vec3 vWorld; varying float vDist;
      void main(){
        vec2 p = vWorld.xz;
        // on the tile: lifted over it from orbit (one unbroken forest), then tucked just under it to seal the edge seam
        float onTile = step(abs(p.x), SX * 0.5) * step(abs(p.y), SZ * 0.5);
        vec2 ou = uvIn(uOB, p), iu = uvIn(uIB, p);
        vec3 col = texture2D(uOuter, ou).rgb;
        vec2 ie = min(iu, 1.0 - iu);
        float wi = smoothstep(0.0, 0.06, min(ie.x, ie.y));
        if (wi > 0.0) col = mix(col, texture2D(uInner, iu).rgb, wi);

        // natural colour, a touch darker and greener to sit beside the tile's false-colour image
        vec3 nat = jungle(col, uBright);
        // up close, Sentinel's 10 m pixels are just smooth green: add crowns, fading out where they'd alias
        nat *= canopy(p);
        float lum = dot(col, vec3(0.299, 0.587, 0.114)) * 2.4;
        vec3 map = mix(vec3(0.02, 0.07, 0.05), vec3(0.14, 0.55, 0.38), lum * lum) * 0.55;
        col = mix(nat, map, uMap);

        vec2 oe = min(ou, 1.0 - ou);
        float edge = smoothstep(0.0, 0.22, min(oe.x, oe.y)); // fade out before the mosaic ends
        gl_FragColor = vec4(fog(col, vDist), max(uA, uMap * 0.9) * edge * (uCover > 0.0 ? mix(1.0, uCover, onTile) : 1.0)); // no valley mist: it greys the flat jungle out
      }`,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.renderOrder = -1; // under every other transparent layer (outro map tiles, clouds, beams)
  mesh.frustumCulled = false;
  scene.add(mesh);

  return {
    /** b = beat, camY = camera height. Thins the fog while the camera is high, so the whole map is in view. */
    update(b, camY) {
      own.uA.value = U.uSatMix.value * (1 - U.uSurface.value);
      own.uMap.value = sstep(9.6, 9.95, b);
      U.uBright.value = 1.15 + 0.55 * (1 - Math.min(Math.max((camY - 200) / 800, 0), 1)); // brighter low down, to sit beside the tile
      own.uCover.value = 1 - sstep(0.25, 0.6, b);
      U.uPts.value = 1 - U.uSatMix.value; // LiDAR points only once the satellite view dissolves
      mesh.visible = own.uA.value > 0.001 || own.uMap.value > 0.001;
      // thin fog while the jungle is on show (more the higher we are); the story's own fog returns as the LiDAR takes over
      if (b < 2) U.uFog.value *= Math.min(Math.min(1, 175 / Math.max(camY, 1)) ** 2, 0.2 + 0.8 * sstep(1.35, 1.85, b));
    },
  };
}
