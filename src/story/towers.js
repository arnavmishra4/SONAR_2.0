import * as THREE from 'three';

/** Real model scores as towers, one per 32 m cell; the top patch's cells (from its bounds) rise alone at the discovery. */
export function createTowers({ scene, U, GL, area, worldX, wz }, topPatch) {
  const { meta, heightAt } = area, heatPx = area.pixels.heat;
  const cellsList = [];
  for (let r = 0; r < meta.cellsR; r++) for (let c = 0; c < meta.cellsC; c++) {
    const conf = heatPx.data[(r * heatPx.width + c) * 4] / 255;
    if (conf > 0.01) cellsList.push({ r, c, conf });
  }
  const cellU = c => Math.min((c + 0.5) * 32 / meta.cols, 0.999), cellV = r => Math.min((r + 0.5) * 32 / meta.rows, 0.999);
  const topCells = new Set(); // the top patch spans 2x2 cells
  for (let r = topPatch.r0 / 32; r <= topPatch.r1 / 32 - 1; r++) for (let c = topPatch.c0 / 32; c <= topPatch.c1 / 32 - 1; c++) topCells.add(r * 100 + c);
  const towerGeo = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
  const towers = new THREE.InstancedMesh(towerGeo, new THREE.ShaderMaterial({
    uniforms: U,
    vertexShader: /* glsl */`
      ${GL}
      uniform float uPillars, uFind, uTime; attribute float aConf, aTop; varying float vY, vConf, vTop, vH; varying vec3 vN;
      void main(){
        float hgt = aConf * aConf * 22.0 * uPillars * mix(1.0, mix(0.0, 1.1, aTop), uFind) + 0.001;
        vH = hgt; vec3 p = position; p.y *= hgt; p.xz *= mix(2.75, 0.35, aTop * uFind);
        vY = position.y; vConf = aConf; vTop = aTop; vN = normal;
        gl_Position = projectionMatrix * viewMatrix * modelMatrix * instanceMatrix * vec4(p, 1.0);
      }`,
    fragmentShader: /* glsl */`
      ${GL}
      uniform float uPillars, uFind; varying float vY, vConf, vTop, vH; varying vec3 vN;
      void main(){
        if (uPillars < 0.01 || vH < 0.08) discard;
        vec3 c = mix(AMBER, HOT, smoothstep(0.75, 0.95, vConf));
        float side = abs(vN.y) > 0.5 ? 1.25 : 0.55 + 0.25 * abs(vN.x);
        vec3 col = c * side * (0.25 + 0.75 * vY);
        col = mix(col * (1.0 - uFind * 0.6), vec3(1.0, 0.85, 0.5) * (0.6 + 0.5 * vY), vTop * uFind);
        gl_FragColor = vec4(col, 1.0);
      }`,
  }), cellsList.length);
  const aConf = new Float32Array(cellsList.length), aTop = new Float32Array(cellsList.length), m = new THREE.Matrix4();
  cellsList.forEach((cl, i) => {
    const u = cellU(cl.c), v = cellV(cl.r);
    m.makeTranslation(worldX(u), heightAt(u, v), wz(v)); towers.setMatrixAt(i, m);
    aConf[i] = cl.conf; aTop[i] = topCells.has(cl.r * 100 + cl.c) ? 1 : 0;
  });
  towerGeo.setAttribute('aConf', new THREE.InstancedBufferAttribute(aConf, 1));
  towerGeo.setAttribute('aTop', new THREE.InstancedBufferAttribute(aTop, 1));
  towers.frustumCulled = false; scene.add(towers);
  return { cellsList, topCells };
}
