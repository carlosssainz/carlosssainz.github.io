// Acera procedimental: hormigón con grano, juntas de losas y manchas.
// Sin imágenes: todo sale del shader, en coordenadas del mundo.
import * as THREE from 'three';
import { NOISE, LIGHT } from './glsl.js';

const vertexShader = /* glsl */ `
varying vec3 vWorld;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vWorld = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}
`;

const fragmentShader = /* glsl */ `
varying vec3 vWorld;
${NOISE}
${LIGHT}

vec3 pavement(vec2 p) {
  float n1 = fbm(p * 0.28);
  float n2 = fbm(p * 1.9 + 7.3);
  float n3 = vnoise(p * 34.0);
  float n4 = vnoise(p * 88.0 + 3.1);
  float n5 = vnoise(p * 61.0 + 9.7);
  vec3 c = vec3(0.585, 0.552, 0.515);
  c *= 0.86 + 0.20 * n1;
  c *= 0.92 + 0.12 * n2;
  c *= 0.95 + 0.08 * n3;
  c += vec3(0.05) * smoothstep(0.80, 0.93, n4);
  c -= vec3(0.07) * smoothstep(0.82, 0.96, n5);

  // juntas de las losas
  vec2 slab = vec2(3.4, 4.2);
  vec2 q = (p + vec2(1.7, 0.9)) / slab;
  vec2 dEdge = (0.5 - abs(fract(q) - 0.5)) * slab;
  float m = min(dEdge.x, dEdge.y);
  float aa = fwidth(m);
  float joint = 1.0 - smoothstep(0.010, 0.022 + aa, m);
  float bevel = smoothstep(0.022, 0.05, m) * (1.0 - smoothstep(0.05, 0.09, m));
  c *= 1.0 - 0.42 * joint;
  c += 0.02 * bevel;

  // manchas
  c *= 1.0 - 0.08 * smoothstep(0.55, 0.85, fbm(p * 0.5 + 21.0));
  return toLin(c);
}

void main() {
  vec3 alb = pavement(vWorld.xz);
  vec3 col = shade(alb, vec3(0.0, 1.0, 0.0), vWorld, 0.0);
  col *= vignette();
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

export function createPavement(shared) {
  const geo = new THREE.PlaneGeometry(90, 90, 1, 1);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.ShaderMaterial({
    uniforms: { ...shared },
    vertexShader,
    fragmentShader,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  return mesh;
}
