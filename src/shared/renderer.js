import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';

/**
 * Full-window renderer, scene and camera, with optional bloom. Defaults are the story's (fov 48, far 900, bloom .85/.5/.38);
 * the explorer passes fov 45, far 2000, bloom .55/.45/.5.
 * The caller wires `addEventListener('resize', resize)` (the story also re-measures sections on resize).
 * No OutputPass: with ColorManagement off it washes the colours out.
 * @throws {Error} 'webgl' when no WebGL context can be created.
 */
export function createRenderer(canvas, { bloom = true, pixelRatioCap = 2, bloomStrength = 0.85, bloomRadius = 0.5, bloomThreshold = 0.38, fov = 48, far = 900 } = {}) {
  THREE.ColorManagement.enabled = false;
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }); }
  catch { throw new Error('webgl'); }
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
  renderer.setPixelRatio(Math.min(devicePixelRatio, pixelRatioCap));
  renderer.setSize(innerWidth, innerHeight);
  renderer.setClearColor(0x040A07);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(fov, innerWidth / innerHeight, 0.1, far);
  let composer = null;
  if (bloom) {
    composer = new EffectComposer(renderer);
    composer.addPass(new RenderPass(scene, camera));
    composer.addPass(new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), bloomStrength, bloomRadius, bloomThreshold));
  }
  return {
    renderer, scene, camera, composer,
    render() { composer ? composer.render() : renderer.render(scene, camera); },
    resize() {
      camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
      renderer.setSize(innerWidth, innerHeight);
      composer?.setSize(innerWidth, innerHeight);
    },
  };
}
