import * as THREE from 'three';
import { HEIGHT_NORMAL, CONTOUR, CANOPY } from '../shared/glsl.js';

/** Terrain surface: satellite view early, bare earth after classification; grid, score heat and the top-patch beacon. */
export function createTerrain({ scene, U, GL, area, mobile }) {
  const { meta, SX, SZ, W, H } = area;
  const geo = new THREE.PlaneGeometry(SX, SZ, mobile ? 230 : 420, mobile ? 250 : 460).rotateX(-Math.PI / 2);
  // PlaneGeometry uv.y=1 is far (-z); flip so uv matches texture rows (row 0 = north = far)
  { const uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - uv.getY(i)); }
  const terrain = new THREE.Mesh(geo, new THREE.ShaderMaterial({
    uniforms: U,
    vertexShader: /* glsl */`
      ${GL}
      uniform sampler2D uHeight; uniform float uSatMix, uSurface;
      varying vec2 vUv; varying vec3 vWorld; varying float vDist;
      void main(){
        vUv = uv; vec3 p = position;
        p.y += texture2D(uHeight, uv).r * HS + uSatMix * (1.0 - uSurface) * 5.0; // satellite view sits at canopy height
        vec4 w = modelMatrix * vec4(p, 1.0); vWorld = w.xyz;
        vec4 mv = viewMatrix * w; vDist = -mv.z; gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */`
      ${GL}
      ${HEIGHT_NORMAL}
      ${CONTOUR}
      ${CANOPY}
      uniform sampler2D uHeight, uSat, uHeatTex, uInner; uniform vec4 uIB; uniform float uBright; uniform float uTime, uSatMix, uSurface, uGrid, uSweep, uPillars, uFind; uniform vec2 uC;
      varying vec2 vUv; varying vec3 vWorld; varying float vDist;
      void main(){
        float r = length(vUv - 0.5) * 1.42, front = uSurface * 1.15;
        float built = step(r, front), satVis = step(hash(gl_FragCoord.xy + 0.5), uSatMix * (1.0 - uSurface));
        if (built < 0.5 && satVis < 0.5) discard;
        vec3 n = heightNormal(uHeight, vUv, vec2(1.0 / ${W}.0, 1.0 / ${H}.0), vec3(SX, SZ, HS));
        float lam = clamp(dot(n, normalize(vec3(-0.55, 0.62, -0.4))), 0.0, 1.0);
        float hm = texture2D(uHeight, vUv).r * ${meta.reliefM.toFixed(2)};
        float cont = contour(hm, 2.5), major = contour(hm, 12.5);
        vec3 earth = mix(BG1 * 0.5, SCAN_DIM * 1.05, pow(lam, 1.6) * 0.85) + CONTOUR * (cont * 0.18 + major * 0.32);
        // same imagery and grade as the jungle around it (surround.js), plus the tile's own relief shading
        vec3 sat = jungle(texture2D(uInner, uvIn(uIB, vWorld.xz)).rgb, uBright) * (0.6 + 0.65 * lam) * canopy(vWorld.xz);
        vec3 col = mix(earth, sat, uSatMix * (1.0 - uSurface));

        // 32 m cells (patch stride) and 64 m patch outlines
        vec2 g = vUv * vec2(${(meta.cols / 32).toFixed(4)}, ${(meta.rows / 32).toFixed(4)});
        vec2 gd = abs(fract(g - 0.5) - 0.5) / fwidth(g); float grid = 1.0 - clamp(min(gd.x, gd.y), 0.0, 1.0);
        vec2 g2 = g * 0.5; vec2 gd2 = abs(fract(g2 - 0.5) - 0.5) / fwidth(g2); float grid2 = 1.0 - clamp(min(gd2.x, gd2.y), 0.0, 1.0);
        float sweepRow = uSweep * ${(meta.rows / 32 + 4).toFixed(2)} - 2.0;
        float lit = exp(-abs(g.y - sweepRow) * 0.9) * step(0.001, uSweep) * step(uSweep, 0.999);
        col += SCAN * (grid * 0.22 + grid2 * 0.6) * uGrid * (0.6 + lit * 1.6);
        col += SCAN * lit * 0.12 * uGrid;

        float conf = texture2D(uHeatTex, vUv).r;
        col += mix(AMBER, HOT, conf) * step(0.01, conf) * uPillars * 0.22 * (1.0 - uFind * 0.85);

        // the real top patch: 64 m square, drawn in
        vec2 q = (vUv - uC) * vec2(SX, SZ);
        float ang = (atan(q.y, q.x) + 3.14159) / 6.28318;
        float box = abs(max(abs(q.x), abs(q.y)) - 3.2);
        float ring = 1.0 - smoothstep(0.0, 0.16, box);
        float cross = (1.0 - smoothstep(0.0, 0.08, min(abs(q.x), abs(q.y)))) * step(4.0, max(abs(q.x), abs(q.y))) * step(max(abs(q.x), abs(q.y)), 9.0);
        col += AMBER * (ring * step(ang, uFind) * 1.3 + cross * uFind * 0.8);
        col += AMBER * exp(-dot(q, q) / 14.0) * uFind * 0.18 * (0.8 + 0.2 * sin(uTime * 3.0));

        col += SCAN * exp(-abs(r - front) * 30.0) * step(0.001, uSurface) * step(uSurface, 0.999) * 1.3;
        gl_FragColor = vec4(fogH(col, vDist, vWorld.y), 1.0);
      }`,
  }));
  scene.add(terrain);
}
