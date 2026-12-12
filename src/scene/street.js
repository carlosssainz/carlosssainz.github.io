// La calle: renderer, cámara cenital que salta de revista en revista
// (se aleja y gira un poco al moverse, y se acerca al llegar), acera,
// revistas y viento.
import * as THREE from 'three';
import { createPavement } from './pavement.js';
import { Magazine, MAG_W, MAG_H } from './magazine.js';
import { Wind } from './wind.js';

export const SPACING = 7;
const FOV = 32;
const TILT = THREE.MathUtils.degToRad(9);
const SPEED = 5.6; // rapidez del salto entre revistas (más alto = más rápido)

export function webglAvailable() {
  try {
    const c = document.createElement('canvas');
    return !!(window.WebGL2RenderingContext && c.getContext('webgl2'));
  } catch {
    return false;
  }
}

export class Street {
  /**
   * @param {HTMLCanvasElement} canvas
   * @param {HTMLCanvasElement[]} covers  portadas ya dibujadas
   */
  constructor(canvas, covers, { night = false, reduced = false } = {}) {
    this.canvas = canvas;
    this.reduced = reduced;
    // avance: `progress` es el destino; p1, p2 y smoothProgress lo siguen en
    // cascada, lo que da una curva suave que arranca y frena sin tirones.
    this.progress = 0;
    this.p1 = 0;
    this.p2 = 0;
    this.smoothProgress = 0;
    this.k = SPEED;
    this.vel = 0;
    this.hop = 0; // 0 = quieto, 1 = en pleno salto
    this.still = 0; // segundos sin moverse
    this.windDir = 1;
    this.windStrength = 0;
    this.night = night ? 1 : 0;
    this.nightTarget = this.night;
    this.pointer = new THREE.Vector2(0, 0);
    this.pointerSmooth = new THREE.Vector2(0, 0);
    this.paused = false;
    this.listeners = { frame: [] };

    const coarse = matchMedia('(pointer: coarse)').matches;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, coarse ? 1.75 : 2));
    this.renderer.toneMapping = THREE.NoToneMapping;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 200);
    this.dist = 9;

    this.sunDir = new THREE.Vector3(-0.5, 0.48, -0.72).normalize();
    this.shared = {
      uTime: { value: 0 },
      uNight: { value: this.night },
      uSunDir: { value: this.sunDir },
      uSpacing: { value: SPACING },
      uReduced: { value: reduced ? 1 : 0 },
      uRes: { value: new THREE.Vector2(1, 1) },
    };

    this.ground = createPavement(this.shared);
    this.scene.add(this.ground);

    const aniso = this.renderer.capabilities.getMaxAnisotropy();
    this.textures = covers.map((c) => {
      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = aniso;
      return tex;
    });
    this.magazines = this.textures.map((tex, i) => {
      const m = new Magazine(i, tex, this.shared, SPACING);
      this.scene.add(m.shadow, m.mesh);
      return m;
    });

    this.wind = new Wind(this.scene);
    this.look = new THREE.Vector3();

    this.raycaster = new THREE.Raycaster();
    this.time = 0;
    this.last = performance.now();
    this.resize = this.resize.bind(this);
    this.loop = this.loop.bind(this);
    window.addEventListener('resize', this.resize);
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden && !this.paused) this.start();
    });
    this.resize();
    this.update(0);
    this.start();
  }

  get count() {
    return this.magazines.length;
  }

  /** true mientras la cámara va de una revista a otra. */
  get moving() {
    return Math.abs(this.progress - this.smoothProgress) > 0.003 || Math.abs(this.vel) > 0.02;
  }

  resize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    const tanH = Math.tan(THREE.MathUtils.degToRad(FOV / 2));
    // la revista ocupa ~58 % del alto y como mucho ~74 % del ancho
    const dH = MAG_H / 0.58 / (2 * tanH);
    const dW = MAG_W / 0.74 / (2 * tanH * this.camera.aspect);
    this.dist = Math.max(dH, dW);
    this.camera.updateProjectionMatrix();
    const pr = this.renderer.getPixelRatio();
    this.shared.uRes.value.set(w * pr, h * pr);
    if (this.paused) this.render();
  }

  /** Viaja hasta la revista i (con el salto de cámara). */
  travelTo(i) {
    const n = Math.abs(i - this.smoothProgress);
    // los saltos largos van algo más despacio para que se lean
    this.k = SPEED / (1 + 0.2 * Math.max(0, n - 1));
    this.progress = i;
  }

  /** Salta sin animación. */
  jumpTo(p) {
    this.progress = p;
    this.p1 = this.p2 = this.smoothProgress = p;
    this.vel = 0;
  }

  setNight(on) {
    this.nightTarget = on ? 1 : 0;
  }

  setReduced(on) {
    this.reduced = on;
    this.shared.uReduced.value = on ? 1 : 0;
    if (on) this.jumpTo(this.progress);
  }

  setPointer(x, y) {
    this.pointer.set(x, y);
  }

  refreshCover(i) {
    if (this.textures[i]) this.textures[i].needsUpdate = true;
  }

  setHidden(i, hidden) {
    if (this.magazines[i]) this.magazines[i].hidden = hidden;
  }

  setHover(i) {
    this.magazines.forEach((m) => (m.hoverTarget = m.index === i ? 1 : 0));
  }

  /** Índice de la revista bajo el puntero (solo la que está en el suelo), o -1. */
  pick(clientX, clientY) {
    const v = new THREE.Vector2((clientX / window.innerWidth) * 2 - 1, -(clientY / window.innerHeight) * 2 + 1);
    this.raycaster.setFromCamera(v, this.camera);
    const candidates = this.magazines
      .filter((m) => m.mesh.visible && Math.abs(this.smoothProgress - m.index) < 0.45 && m.uniforms.uFly.value < 0.02)
      .map((m) => m.mesh);
    const hit = this.raycaster.intersectObjects(candidates, false)[0];
    return hit ? hit.object.userData.index : -1;
  }

  /** Rectángulo en pantalla de la revista i (centro, ancho, alto y giro). */
  screenRect(i) {
    const m = this.magazines[i];
    if (!m) return null;
    m.mesh.updateMatrixWorld();
    const w = window.innerWidth;
    const h = window.innerHeight;
    const proj = (x, z) => {
      const v = new THREE.Vector3(x, 0, z).applyMatrix4(m.mesh.matrixWorld).project(this.camera);
      return { x: (v.x * 0.5 + 0.5) * w, y: (-v.y * 0.5 + 0.5) * h };
    };
    const tl = proj(-MAG_W / 2, -MAG_H / 2);
    const tr = proj(MAG_W / 2, -MAG_H / 2);
    const bl = proj(-MAG_W / 2, MAG_H / 2);
    const br = proj(MAG_W / 2, MAG_H / 2);
    return {
      cx: (tl.x + tr.x + bl.x + br.x) / 4,
      cy: (tl.y + tr.y + bl.y + br.y) / 4,
      w: Math.hypot(tr.x - tl.x, tr.y - tl.y),
      h: Math.hypot(bl.x - tl.x, bl.y - tl.y),
      angle: Math.atan2(tr.y - tl.y, tr.x - tl.x),
    };
  }

  onFrame(fn) {
    this.listeners.frame.push(fn);
  }

  update(dt) {
    // --- avance (tres filtros en cascada: sale y llega con suavidad) ---
    const prev = this.smoothProgress;
    if (this.reduced) {
      this.p1 = this.p2 = this.smoothProgress = this.progress;
    } else {
      const a = 1 - Math.exp(-dt * this.k);
      this.p1 += (this.progress - this.p1) * a;
      this.p2 += (this.p1 - this.p2) * a;
      this.smoothProgress += (this.p2 - this.smoothProgress) * a;
      if (
        Math.abs(this.progress - this.smoothProgress) < 1e-4 &&
        Math.abs(this.progress - this.p1) < 1e-4 &&
        Math.abs(this.progress - this.p2) < 1e-4
      ) {
        this.p1 = this.p2 = this.smoothProgress = this.progress;
      }
    }
    this.vel = dt ? (this.smoothProgress - prev) / dt : 0;
    const hopRaw = Math.abs(this.vel) / 1.45;
    this.hop = Math.min(1, hopRaw);
    const far = Math.max(0, Math.min(1, hopRaw - 1)); // saltos largos: un poco más alto
    this.still = this.moving ? 0 : this.still + dt;

    // dirección del viento: hacia donde sale volando la revista que dejamos atrás
    if (Math.abs(this.vel) > 0.05) {
      const from = this.magazines[Math.max(0, Math.min(this.count - 1, Math.floor(this.smoothProgress)))];
      if (from) this.windDir = this.vel > 0 ? from.side : -from.side;
      this.wind.setDirection(this.windDir);
    }
    const gustTarget = this.reduced ? 0 : this.hop;
    this.windStrength += (gustTarget - this.windStrength) * (1 - Math.exp(-dt * (gustTarget > this.windStrength ? 6 : 2.2)));

    this.night += (this.nightTarget - this.night) * (1 - Math.exp(-dt * 3));
    this.shared.uNight.value = this.night;
    this.time += dt;
    this.shared.uTime.value = this.time;

    const pk = this.reduced ? 0 : 1 - Math.exp(-dt * 2.5);
    this.pointerSmooth.lerp(this.pointer, pk);

    // --- cámara: se aleja, se inclina y gira un poco durante el salto ---
    const hop = this.reduced ? 0 : this.hop;
    const zoom = 1 + 0.34 * hop + 0.14 * far;
    const tilt = TILT + 0.13 * hop;
    const zc = -this.smoothProgress * SPACING;
    const look = this.look.set(
      this.pointerSmooth.x * 0.1 + this.windDir * 0.55 * hop,
      0,
      zc + 0.35 + this.pointerSmooth.y * 0.06 - 0.4 * hop
    );
    const d = this.dist * zoom;
    this.camera.position.set(look.x + this.pointerSmooth.x * 0.18, d * Math.cos(tilt), look.z + d * Math.sin(tilt));
    this.camera.up.set(0, 1, 0);
    this.camera.lookAt(look);
    this.camera.rotateZ(-this.windDir * 0.075 * hop);
    this.ground.position.set(0, 0, zc);

    // --- revistas ---
    const current = Math.round(this.smoothProgress);
    for (const m of this.magazines) {
      m.update(this.smoothProgress, this.time, dt, {
        sunDir: this.sunDir,
        night: this.night,
        reduced: this.reduced,
        wind: this.windStrength,
        windDir: this.windDir,
        idle: m.index === current && this.still > 1.2 && !this.paused,
      });
    }

    // --- viento ---
    const showWind = !this.reduced;
    this.wind.dustPoints.visible = showWind;
    this.wind.streakMesh.visible = showWind;
    if (showWind || dt === 0) {
      this.wind.update(dt, this.time, look.x, look.z, this.windStrength, this.night, this.renderer.getPixelRatio());
    }

    for (const fn of this.listeners.frame) fn(this.smoothProgress);
  }

  render() {
    this.renderer.render(this.scene, this.camera);
  }

  start() {
    if (this.raf) return;
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.loop);
  }

  stop() {
    if (this.raf) cancelAnimationFrame(this.raf);
    this.raf = null;
  }

  pause(on) {
    this.paused = on;
    if (on) {
      this.update(0.016);
      this.render();
      this.stop();
    } else this.start();
  }

  loop() {
    this.raf = null;
    if (this.paused || document.hidden) return;
    const now = performance.now();
    const dt = Math.min((now - this.last) / 1000, 0.05);
    this.last = now;
    this.update(dt);
    this.render();
    this.raf = requestAnimationFrame(this.loop);
  }
}
