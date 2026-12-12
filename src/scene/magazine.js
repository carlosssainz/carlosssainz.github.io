// Una revista en el suelo: hoja subdividida que se despega por una esquina,
// se curva y sale volando con el viento. Todo depende del avance por la calle,
// así que al volver hacia atrás la revista vuelve a su sitio.
// Además: al llegar el viento los bordes ondulan, y cuando estás quieto una
// brisa le levanta la esquina de vez en cuando (invita a abrirla).
import * as THREE from 'three';
import { NOISE, LIGHT } from './glsl.js';

export const MAG_W = 2.2;
export const MAG_H = (MAG_W * 1366) / 1024;

const vertexShader = /* glsl */ `
uniform float uTime;
uniform float uPeel;
uniform float uFly;
uniform float uSeed;
uniform float uSide;
uniform float uHover;
uniform float uLift;
uniform float uRipple;
uniform float uW;
uniform float uH;
varying vec2 vUv;
varying vec3 vWorld;
varying vec3 vNormalW;

vec3 deform(vec3 p) {
  float side = uSide;
  // esquina superior del lado por donde entra el viento y dirección hacia el centro
  vec2 C = vec2(-side * uW * 0.5, -uH * 0.5);
  vec2 D = normalize(vec2(side, 0.62));
  float L = uPeel * 0.95 + uFly * 0.9 + uLift;
  float R = mix(0.42, 0.85, uFly);
  vec2 q = p.xz - C;
  float s = dot(q, D);
  vec2 perp = q - s * D;
  float u = L - s;
  vec3 r = p;
  if (u > 0.0) {
    float maxT = mix(1.15, 2.0, uFly);
    float th = u / R;
    float s2;
    float h;
    if (th < maxT) {
      s2 = L - R * sin(th);
      h = R * (1.0 - cos(th));
    } else {
      float ex = (th - maxT) * R;
      s2 = L - R * sin(maxT) - cos(maxT) * ex;
      h = R * (1.0 - cos(maxT)) + sin(maxT) * ex;
    }
    vec2 xz = C + perp + D * s2;
    r = vec3(xz.x, h, xz.y);
  }
  float wave = sin(dot(p.xz, vec2(1.1, 0.8)) * 2.4 - uTime * 7.0 + uSeed * 6.283);
  r.y += wave * 0.08 * uFly;
  r.y += p.x * p.x * 0.16 * uFly;
  r.y += uHover * 0.035;
  // ráfaga: los bordes ondulan, más cuanto más lejos del centro
  vec2 e = abs(p.xz) / vec2(uW * 0.5, uH * 0.5);
  float edge = smoothstep(0.35, 1.0, max(e.x, e.y));
  float rip = sin(dot(p.xz, vec2(2.3, 1.4)) * 2.6 - uTime * 10.0 + uSeed * 6.283);
  r.y += max(0.0, rip * 0.6 + 0.4) * edge * uRipple * 0.07;
  return r;
}

void main() {
  vUv = uv;
  vec3 p = deform(position);
  vec3 px = deform(position + vec3(0.01, 0.0, 0.0));
  vec3 pz = deform(position + vec3(0.0, 0.0, 0.01));
  vec3 n = normalize(cross(pz - p, px - p));
  vec4 w = modelMatrix * vec4(p, 1.0);
  vWorld = w.xyz;
  vNormalW = normalize(mat3(modelMatrix) * n);
  gl_Position = projectionMatrix * viewMatrix * w;
}
`;

const fragmentShader = /* glsl */ `
uniform sampler2D uMap;
uniform vec3 uBack;
varying vec2 vUv;
varying vec3 vWorld;
varying vec3 vNormalW;
${NOISE}
${LIGHT}

void main() {
  vec3 N = normalize(vNormalW);
  vec3 alb;
  float gloss;
  if (gl_FrontFacing) {
    alb = texture2D(uMap, vUv).rgb;
    gloss = 0.22;
  } else {
    N = -N;
    alb = toLin(uBack) * (0.94 + 0.06 * vnoise(vUv * 300.0));
    gloss = 0.04;
  }
  vec3 col = shade(alb, N, vWorld, gloss);
  col *= vignette();
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

let shadowTex = null;
function getShadowTexture() {
  if (shadowTex) return shadowTex;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 320;
  const g = c.getContext('2d');
  g.filter = 'blur(10px)';
  g.fillStyle = '#000';
  g.fillRect(28, 28, 200, 264);
  shadowTex = new THREE.CanvasTexture(c);
  return shadowTex;
}

const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

// Pseudoaleatorio estable por índice
function rand(i, k) {
  const x = Math.sin(i * 127.1 + k * 311.7) * 43758.5453;
  return x - Math.floor(x);
}

export class Magazine {
  constructor(index, texture, shared, spacing) {
    this.index = index;
    this.hover = 0;
    this.hoverTarget = 0;
    this.gust = 0;
    this.tease = -1; // tiempo dentro de la brisa (-1 = sin brisa)
    this.nextTease = 1.6 + rand(index, 4) * 1.5;
    this.baseX = (rand(index, 1) - 0.5) * 0.5;
    this.baseZ = -index * spacing;
    this.baseRot = (rand(index, 2) - 0.5) * 0.42;
    this.side = index % 2 === 0 ? 1 : -1;

    const geo = new THREE.PlaneGeometry(MAG_W, MAG_H, 36, 48);
    geo.rotateX(-Math.PI / 2);

    this.uniforms = {
      ...shared,
      uMap: { value: texture },
      uBack: { value: new THREE.Color('#e2dbd0') },
      uPeel: { value: 0 },
      uFly: { value: 0 },
      uSeed: { value: rand(index, 3) },
      uSide: { value: this.side },
      uHover: { value: 0 },
      uLift: { value: 0 },
      uRipple: { value: 0 },
      uW: { value: MAG_W },
      uH: { value: MAG_H },
    };
    const mat = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      vertexShader,
      fragmentShader,
      side: THREE.DoubleSide,
    });
    this.mesh = new THREE.Mesh(geo, mat);
    this.mesh.rotation.order = 'YXZ';
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 2;
    this.mesh.userData.index = index;

    const sgeo = new THREE.PlaneGeometry(MAG_W * 1.28, MAG_H * 1.24);
    sgeo.rotateX(-Math.PI / 2);
    this.shadow = new THREE.Mesh(
      sgeo,
      new THREE.MeshBasicMaterial({
        map: getShadowTexture(),
        color: 0x000000,
        transparent: true,
        depthWrite: false,
        opacity: 0.4,
      })
    );
    this.shadow.renderOrder = 1;
  }

  /**
   * progress: avance por la calle (0 = primera revista centrada).
   * env: { sunDir, night, reduced, wind (0–1), idle (es la actual y estás quieto) }
   */
  update(progress, time, dt, { sunDir, night, reduced, wind, idle }) {
    const t = progress - this.index;
    const peel = reduced ? 0 : smooth(0.0, 0.26, t);
    const fly = reduced ? 0 : smooth(0.12, 0.85, t);
    this.hover += (this.hoverTarget - this.hover) * (1 - Math.exp(-dt * 9));

    // ráfaga: llega con el viento cuando la cámara se acerca y se calma despacio
    const near = Math.max(0, 1 - Math.abs(t));
    const target = reduced ? 0 : wind * Math.sqrt(near);
    this.gust += (target - this.gust) * (1 - Math.exp(-dt * (target > this.gust ? 7 : 1.4)));

    // brisa de vez en cuando si estás quieto delante de ella
    let tease = 0;
    if (!reduced && idle && this.hoverTarget === 0) {
      if (this.tease < 0) {
        this.nextTease -= dt;
        if (this.nextTease <= 0) this.tease = 0;
      }
    }
    if (this.tease >= 0) {
      this.tease += dt;
      const u = this.tease / 1.9;
      if (u >= 1 || reduced) {
        this.tease = -1;
        this.nextTease = 4.5 + rand(this.index, time) * 3;
      } else {
        tease = Math.sin(Math.PI * u) ** 2;
      }
    }
    if (!idle && this.tease < 0) this.nextTease = Math.max(this.nextTease, 1.4);

    const flap = Math.sin(time * 6.3 + this.index) * 0.5 + 0.5;
    this.uniforms.uLift.value = reduced
      ? 0
      : this.gust * (0.26 + 0.08 * flap) + tease * (0.2 + 0.05 * flap) + this.hover * 0.13;
    this.uniforms.uRipple.value = reduced ? 0 : this.gust + tease * 0.35;

    const m = this.mesh;
    const f2 = fly * fly;
    // al volar acompaña un poco a la cámara para que se vea cómo se va
    m.position.set(
      this.baseX + this.side * (f2 * 8 + fly * 0.8),
      0.006 + fly * 2.2 + f2 * 2.5,
      this.baseZ - fly * 5.0
    );
    m.rotation.set(fly * 0.45, this.baseRot + this.side * fly * 0.8, -this.side * fly * 1.15);
    // por detrás de la cámara ya no hace falta dibujarla
    m.visible = !this.hidden && t < 1.6 && t > -2.2;

    this.uniforms.uPeel.value = peel;
    this.uniforms.uFly.value = fly;
    this.uniforms.uHover.value = this.hover;

    // sombra en el suelo: se aleja del sol y se difumina al subir
    const h = m.position.y + peel * 0.15;
    const k = (1 - night) / Math.max(sunDir.y, 0.05);
    const s = this.shadow;
    s.position.set(m.position.x - sunDir.x * h * k * 0.6 - sunDir.x * 0.05, 0.003, m.position.z - sunDir.z * h * k * 0.6 - sunDir.z * 0.05);
    s.rotation.y = m.rotation.y;
    const sc = 1 + h * 0.22;
    s.scale.set(sc, 1, sc);
    s.material.opacity = (0.42 - 0.12 * night) * (1 - smooth(0, 3.5, h)) * (1 + this.hover * 0.3);
    s.visible = m.visible;
  }
}
