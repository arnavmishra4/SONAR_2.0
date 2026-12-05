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

// Satellite colour seen up close: procedural tree crowns (story terrain + surrounding jungle).
export const CANOPY = /* glsl */`
  // tree crowns: jittered cells, bright in the middle, dark gaps between (p in world units, 1 = 10 m)
  float crowns(vec2 p){
    vec2 i = floor(p), f = fract(p); float d = 8.0;
    for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++){
      vec2 o = vec2(x, y), c = i + o;
      vec2 r = o + vec2(hash(c), hash(c + 31.7)) * 0.8 + 0.1 - f;
      d = min(d, dot(r, r) * (0.5 + 1.0 * hash(c + 7.3)));
    }
    return 1.0 - smoothstep(0.0, 0.55, d);
  }
  // natural-colour Sentinel graded to read as lush canopy (shared by the tile and the jungle around it)
  vec3 jungle(vec3 c, float bright){
    float l = dot(c, vec3(0.299, 0.587, 0.114));
    return max(mix(vec3(l), c, 1.45) * vec3(1.0, 1.0, 0.76) * bright, 0.0);
  }
  // world rect (minX, minZ, maxX, maxZ) -> image uv, north up (texture flipY)
  vec2 uvIn(vec4 r, vec2 p){ return vec2((p.x - r.x) / (r.z - r.x), 1.0 - (p.y - r.y) / (r.w - r.y)); }
  // brightness multiplier for satellite colour seen up close; 1.0 once the crowns would alias (fragment shaders only: fwidth). Needs HASH.
  float canopy(vec2 p){
    float near = 1.0 - smoothstep(0.2, 0.8, length(fwidth(p)));
    if (near <= 0.0) return 1.0;
    float cr = crowns(p / 1.4) * 0.5 + crowns(p / 2.3 + 5.0) * 0.25 + crowns(p / 4.1 + 17.0) * 0.25;
    return mix(1.0, mix(0.5, 1.25, cr), near);
  }
`;
