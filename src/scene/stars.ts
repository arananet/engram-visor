import { AdditiveBlending, ShaderMaterial } from "three";

// GLSL Points shader: each vertex carries its own color, size, and a
// per-vertex visibility flag (0|1) so the filter bar can hide stars
// without rebuilding the buffer.
const VERTEX = /* glsl */ `
  attribute float size;
  attribute float visibility;
  varying vec3 vColor;
  varying float vVisibility;

  void main() {
    vColor = color;
    vVisibility = visibility;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = size * (300.0 / -mv.z);
    gl_Position = projectionMatrix * mv;
  }
`;

const FRAGMENT = /* glsl */ `
  varying vec3 vColor;
  varying float vVisibility;

  void main() {
    if (vVisibility < 0.5) discard;
    vec2 uv = gl_PointCoord - vec2(0.5);
    float d = length(uv);
    if (d > 0.5) discard;
    // Soft circular falloff + core.
    float falloff = smoothstep(0.5, 0.0, d);
    float core = smoothstep(0.18, 0.0, d);
    vec3 col = vColor * (0.7 + 1.6 * core);
    float alpha = falloff * 0.95;
    gl_FragColor = vec4(col, alpha);
  }
`;

export function buildStarsMaterial(): ShaderMaterial {
  return new ShaderMaterial({
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
  });
}
