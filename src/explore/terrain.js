import * as THREE from 'three';
import { PALETTE, RAMP, HEIGHT_NORMAL, CONTOUR } from '../shared/glsl.js';

const flipUv = g => { const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - uv.getY(i)); return g; };

/** Explorer terrain: one material for every area; setArea() swaps textures and rebuilds the meshes, picker and towers. */
export function createTerrain(scene, mobile, state) {
  const U = {
    uHeight: { value: null }, uSat: { value: null }, uLA: { value: null }, uLB: { value: null }, uHeatTex: { value: null },
    uS: { value: new THREE.Vector3(1, 1, 1) }, uTx: { value: new THREE.Vector2() }, uPx: { value: new THREE.Vector2() }, uRelief: { value: 1 },
    uMode: { value: state.mode }, uHeatOn: { value: +state.heat }, uGridOn: { value: +state.grid }, uTime: { value: 0 },
    uSel: { value: new THREE.Vector4(-1, -1, -1, -1) }, uHover: { value: new THREE.Vector4(-1, -1, -1, -1) },
  };
  const material = new THREE.ShaderMaterial({
    uniforms: U,
    vertexShader: /* glsl */`
      uniform sampler2D uHeight; uniform vec3 uS; varying vec2 vUv; varying float vDist;
      void main(){ vUv = uv; vec3 p = position; p.y += texture2D(uHeight, uv).r * uS.z;
        vec4 mv = modelViewMatrix * vec4(p, 1.0); vDist = -mv.z; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: /* glsl */`
      ${PALETTE}
      ${RAMP}
      ${HEIGHT_NORMAL}
      ${CONTOUR}
      uniform sampler2D uHeight, uSat, uLA, uLB, uHeatTex; uniform vec3 uS; uniform vec2 uTx, uPx; uniform float uRelief, uMode, uHeatOn, uGridOn, uTime;
      uniform vec4 uSel, uHover; varying vec2 vUv; varying float vDist;
      float rectLine(vec2 q, vec4 r, float w){ // r = c0,r0,c1,r1 in source pixels
        float e = min(min(q.x - r.x, r.z - q.x), min(q.y - r.y, r.w - q.y));
        return step(0.0, e) * (1.0 - smoothstep(0.0, w, e));
      }
      void main(){
        float h = texture2D(uHeight, vUv).r;
        vec3 n = heightNormal(uHeight, vUv, uTx, uS);
        float lam = clamp(dot(n, normalize(vec3(-0.55, 0.62, -0.4))), 0.0, 1.0), shade = 0.35 + 0.8 * lam;
        float cont = contour(h * uRelief, 2.5);
        vec3 A = texture2D(uLA, vUv).rgb, B = texture2D(uLB, vUv).rgb, col;
        int m = int(uMode + 0.5);
        if (m == 0) col = texture2D(uSat, vUv).rgb * shade * 0.8;
        else if (m == 1) col = mix(BG1 * 0.5, SCAN_DIM * 1.05, pow(lam, 1.6) * 0.85) + CONTOUR * cont * 0.2;
        else {
          float v; vec3 t;
          if (m == 2) { v = h; t = vec3(0.0); }
          else if (m == 3) { v = A.r; t = SCAN; } else if (m == 4) { v = A.g; t = vec3(0.6,1.0,0.5); } else if (m == 5) { v = A.b; t = vec3(0.45,1.0,0.3); }
          else if (m == 6) { v = B.r; t = vec3(0.25,0.8,1.0); } else if (m == 7) { v = pow(B.g, 1.6); t = AMBER; } else { v = B.b; t = CONTOUR * 0.8; }
          col = (m == 2 ? ramp(v) : t * (0.1 + 0.9 * v)) * (0.45 + 0.6 * lam) + CONTOUR * cont * 0.06;
        }
        float conf = texture2D(uHeatTex, vUv).r;
        vec3 hc = mix(AMBER, HOT, smoothstep(0.75, 0.95, conf));
        col = mix(col, hc * (0.55 + 0.5 * lam), step(0.01, conf) * uHeatOn * (0.15 + 0.45 * smoothstep(0.55, 0.95, conf)));
        vec2 q = vUv * uPx;
        vec2 g = q / 64.0, gd = abs(fract(g - 0.5) - 0.5) / fwidth(g);
        col += SCAN * (1.0 - clamp(min(gd.x, gd.y), 0.0, 1.0)) * uGridOn * 0.45;
        float w = 2.2 * length(fwidth(q));
        col += SCAN * rectLine(q, uHover, w) * 1.3;
        float sel = rectLine(q, uSel, w * 1.3);
        float inSel = step(uSel.x, q.x) * step(q.x, uSel.z) * step(uSel.y, q.y) * step(q.y, uSel.w);
        col += AMBER * (sel * 2.0 + inSel * 0.12 * (0.7 + 0.3 * sin(uTime * 3.0)));
        gl_FragColor = vec4(mix(BG0, col, exp(-vDist * 0.0022)), 1.0);
      }`,
  });
  // score towers: one per 32 m cell, height = real score
  const towerMat = new THREE.ShaderMaterial({
    vertexShader: /* glsl */`attribute float aS; varying float vS, vY; varying vec3 vN;
      void main(){ vec3 p = position; p.y *= aS * aS * 20.0; p.xz *= 2.6; vS = aS; vY = position.y; vN = normal;
        gl_Position = projectionMatrix * viewMatrix * modelMatrix * instanceMatrix * vec4(p, 1.0); }`,
    fragmentShader: /* glsl */`${PALETTE} varying float vS, vY; varying vec3 vN;
      void main(){ vec3 c = mix(AMBER, HOT, smoothstep(0.75, 0.95, vS)); float s = abs(vN.y) > 0.5 ? 1.25 : 0.55 + 0.25 * abs(vN.x);
        gl_FragColor = vec4(c * s * (0.25 + 0.75 * vY), 1.0); }`,
  });

  let terrain = null, picker = null, towers = null;

  function setArea(area) {
    const { meta, SX, SZ, HS, W, H, heightAt, textures: T } = area;
    [U.uHeight, U.uSat, U.uLA, U.uLB, U.uHeatTex].forEach(u => u.value && u.value.dispose());
    U.uHeight.value = T.height; U.uSat.value = T.sat; U.uLA.value = T.la; U.uLB.value = T.lb; U.uHeatTex.value = T.heat;
    U.uS.value.set(SX, SZ, HS); U.uTx.value.set(1 / W, 1 / H); U.uPx.value.set(meta.cols, meta.rows); U.uRelief.value = meta.reliefM;

    if (terrain) { scene.remove(terrain, picker, towers); terrain.geometry.dispose(); picker.geometry.dispose(); towers.geometry.dispose(); }
    terrain = new THREE.Mesh(flipUv(new THREE.PlaneGeometry(SX, SZ, mobile ? 220 : 400, mobile ? 220 : 400).rotateX(-Math.PI / 2)), material);
    // CPU-displaced low-res copy for click picking (the visible mesh is displaced on the GPU)
    const pg = flipUv(new THREE.PlaneGeometry(SX, SZ, 160, 160).rotateX(-Math.PI / 2));
    { const p = pg.attributes.position, uv = pg.attributes.uv; for (let i = 0; i < p.count; i++) p.setY(i, heightAt(uv.getX(i), uv.getY(i))); pg.computeBoundingSphere(); }
    picker = new THREE.Mesh(pg, new THREE.MeshBasicMaterial({ visible: false }));

    const hp = area.pixels.heat, cells = [];
    for (let r = 0; r < meta.cellsR; r++) for (let c = 0; c < meta.cellsC; c++) { const s = hp.data[(r * hp.width + c) * 4] / 255; if (s > 0.01) cells.push([r, c, s]); }
    const tg = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
    towers = new THREE.InstancedMesh(tg, towerMat, cells.length);
    const aS = new Float32Array(cells.length), mtx = new THREE.Matrix4();
    cells.forEach(([r, c, s], i) => { const u = Math.min((c + 0.5) * 32 / meta.cols, 0.999), v = Math.min((r + 0.5) * 32 / meta.rows, 0.999);
      mtx.makeTranslation((u - 0.5) * SX, heightAt(u, v), (v - 0.5) * SZ); towers.setMatrixAt(i, mtx); aS[i] = s; });
    tg.setAttribute('aS', new THREE.InstancedBufferAttribute(aS, 1));
    towers.visible = state.towers;
    scene.add(terrain, picker, towers);
  }

  return { U, setArea, get picker() { return picker; }, get towers() { return towers; } };
}
