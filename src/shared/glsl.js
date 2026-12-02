// Shared GLSL chunks, pasted into shaders as strings. Include PALETTE before RAMP (RAMP uses SCAN and AMBER).

export const PALETTE = /* glsl */`
  const vec3 BG0 = vec3(0.016,0.039,0.027);
  const vec3 BG1 = vec3(0.039,0.102,0.071);
  const vec3 SCAN = vec3(0.24,1.0,0.706);
  const vec3 SCAN_DIM = vec3(0.12,0.56,0.41);
  const vec3 CONTOUR = vec3(0.486,1.0,0.84);
  const vec3 AMBER = vec3(1.0,0.71,0.28);
  const vec3 HOT = vec3(1.0,0.416,0.24);
`;

export const HASH = /* glsl */`
  float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
`;

// t in [0,1]: deep blue -> scan green -> amber
export const RAMP = /* glsl */`
  vec3 ramp(float t){ return t < 0.5 ? mix(vec3(0.05,0.32,0.55), SCAN, t*2.0) : mix(SCAN, AMBER, t*2.0 - 1.0); }
`;

// Smooth normal straight from the heightmap (no triangle facets). tx = 1/texture size, S = (SX, SZ, HS) world scale.
export const HEIGHT_NORMAL = /* glsl */`
  vec3 heightNormal(sampler2D h, vec2 uv, vec2 tx, vec3 S){
    float hl = texture2D(h, uv - vec2(tx.x, 0.0)).r, hr = texture2D(h, uv + vec2(tx.x, 0.0)).r;
    float hu = texture2D(h, uv - vec2(0.0, tx.y)).r, hd = texture2D(h, uv + vec2(0.0, tx.y)).r;
    return normalize(vec3(-(hr - hl) * S.z / (2.0 * S.x * tx.x), 1.0, -(hd - hu) * S.z / (2.0 * S.y * tx.y)));
  }
`;

// Anti-aliased contour line every \`interval\` metres; hm = height in metres. 1 on a line, 0 between.
export const CONTOUR = /* glsl */`
  float contour(float hm, float interval){
    float f = hm / interval;
    return 1.0 - clamp(abs(fract(f - 0.5) - 0.5) / fwidth(f), 0.0, 1.0);
  }
`;
