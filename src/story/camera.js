import * as THREE from 'three';

export const ease = t => t * t * (3 - 2 * t);
export const clamp01 = x => Math.min(Math.max(x, 0), 1);
export const sstep = (a, b, x) => ease(clamp01((x - a) / (b - a)));

/** Camera keyframes (b = section index + progress through it). C = top patch on the terrain; mapCenter/mapSpan frame the outro. */
export function createCameraPath(C, mapCenter, mapSpan) {
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const keys = [
    [0.0, V(0, 3000, 1500), V(0, 0, -150)], // orbit: the jungle as a map, the survey areas outlined
    [0.7, V(0, 175, 120), V(0, 0, 0)],
    [0.9, V(0, 135, 95), V(0, 0, 0)],
    [1.9, V(-8, 24, 56), V(0, 9, 0)],
    [2.15, V(-72, 48, 78), V(0, 9, 0)],
    [2.9, V(72, 52, 62), V(0, 9, -5)],
    [3.15, V(46, 58, 92), V(0, 6, 0)],
    [3.9, V(-84, 40, 34), V(0, 8, 0)],
    [4.1, V(-92, 18, 38), V(0, 12, 0)],
    [4.9, V(42, 36, 66), V(0, 6, 0)],
    [5.1, V(-36, 15, 46), V(-6, 7, 6)],
    [5.9, V(26, 13, -12), V(34, 7, -44)],
    [6.1, V(82, 72, 82), V(0, 16, 0)],
    [6.9, V(76, 92, 60), V(0, 28, 0)],
    [7.1, V(0, 125, 26), V(0, 0, 0)],
    [7.9, V(0, 112, 44), V(0, 0, 0)],
    [8.1, V(-78, 58, 78), V(0, 8, 0)],
    [8.9, V(-52, 52, 90), V(6, 8, 4)],
    [9.1, C.clone().add(V(26, 34, 50)), C.clone()],
    [9.55, C.clone().add(V(14, 20, 30)), C.clone().add(V(0, 2, 0))],
    [10.0, mapCenter.clone().add(V(mapSpan * 0.15, mapSpan * 1.05, mapSpan * 0.8)), mapCenter.clone()],
  ];
  const camPos = new THREE.Vector3(), camTgt = new THREE.Vector3();
  return {
    camPos, camTgt,
    at(b) {
      let i = 0; while (i < keys.length - 2 && b > keys[i + 1][0]) i++;
      const [b0, p0, t0] = keys[i], [b1, p1, t1] = keys[i + 1];
      const f = ease(clamp01((b - b0) / (b1 - b0)));
      camPos.lerpVectors(p0, p1, f); camTgt.lerpVectors(t0, t1, f);
    },
  };
}
