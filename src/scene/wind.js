// Viento visible: motas de polvo, algunas hojas secas y rachas finas en el aire.
// Las posiciones son del mundo (no van pegadas a la cámara) y se reciclan
// alrededor del punto que mira la cámara.
import * as THREE from 'three';

const RANGE_X = 11;
const RANGE_Z = 9;

function rand(a, b) {
  return a + Math.random() * (b - a);
}

function wrap(v, center, half) {
  const span = half * 2;
  let x = v - (center - half);
  x = ((x % span) + span) % span;
  return center - half + x;
}

function leafTexture() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 64;
  const g = c.getContext('2d');
  g.translate(64, 32);
  g.beginPath();
  g.moveTo(-56, 0);
  g.bezierCurveTo(-30, -30, 30, -28, 58, 0);
  g.bezierCurveTo(30, 28, -30, 30, -56, 0);
  g.fillStyle = '#fff';
  g.fill();
  g.strokeStyle = 'rgba(0,0,0,0.35)';
  g.lineWidth = 2;
  g.beginPath();
  g.moveTo(-56, 0);
  g.lineTo(56, 0);
  g.stroke();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function streakTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 8;
  const g = c.getContext('2d');
  const grad = g.createLinearGradient(0, 0, 256, 0);
  grad.addColorStop(0, 'rgba(255,255,255,0)');
  grad.addColorStop(0.55, 'rgba(255,255,255,0.9)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 2, 256, 4);
  return new THREE.CanvasTexture(c);
}

export class Wind {
  constructor(scene) {
    this.dir = 1; // +x o -x
    this.dirSmooth = 1;

    // ---------- polvo ----------
    const N = 220;
    this.dust = [];
    const pos = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) {
      this.dust.push({ x: rand(-RANGE_X, RANGE_X), y: rand(0.04, 1.6), z: rand(-RANGE_Z, RANGE_Z), s: rand(0.4, 1.2), ph: rand(0, 6.28) });
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const size = new Float32Array(N).map(() => rand(0.6, 1.6));
    geo.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
    this.dustMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { uAlpha: { value: 0.5 }, uPx: { value: 1 } },
      vertexShader: /* glsl */ `
        attribute float aSize;
        uniform float uPx;
        varying float vFade;
        void main() {
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = aSize * uPx * (34.0 / -mv.z);
          vFade = clamp(position.y * 1.5, 0.3, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform float uAlpha;
        varying float vFade;
        void main() {
          float d = length(gl_PointCoord - 0.5);
          float a = smoothstep(0.5, 0.15, d) * uAlpha * vFade;
          gl_FragColor = vec4(1.0, 0.95, 0.85, a);
        }`,
    });
    this.dustPoints = new THREE.Points(geo, this.dustMat);
    this.dustPoints.frustumCulled = false;
    this.dustPoints.renderOrder = 5;
    scene.add(this.dustPoints);

    // ---------- hojas ----------
    const L = 9;
    this.leaves = [];
    const palette = ['#8b6b3d', '#a3814a', '#6f6a40', '#9a5f3a', '#7d6a4a'];
    for (let i = 0; i < L; i++) {
      this.leaves.push({
        x: rand(-RANGE_X, RANGE_X),
        y: rand(0.02, 0.3),
        z: rand(-RANGE_Z, RANGE_Z),
        rx: rand(0, 6.28),
        ry: rand(0, 6.28),
        rz: rand(0, 6.28),
        spin: rand(0.5, 1.6),
        speed: rand(0.6, 1.3),
        ph: rand(0, 6.28),
        scale: rand(0.75, 1.25),
        color: new THREE.Color(palette[i % palette.length]),
      });
    }
    this.leafMesh = new THREE.InstancedMesh(
      new THREE.PlaneGeometry(0.22, 0.11),
      new THREE.MeshBasicMaterial({ map: leafTexture(), transparent: true, alphaTest: 0.4, side: THREE.DoubleSide }),
      L
    );
    this.leaves.forEach((l, i) => this.leafMesh.setColorAt(i, l.color));
    this.leafMesh.frustumCulled = false;
    this.leafMesh.renderOrder = 4;
    scene.add(this.leafMesh);

    // ---------- rachas ----------
    const S = 18;
    this.streaks = [];
    for (let i = 0; i < S; i++) {
      this.streaks.push({ x: rand(-RANGE_X, RANGE_X), y: rand(1.2, 4.5), z: rand(-RANGE_Z, RANGE_Z), len: rand(1.2, 2.6), speed: rand(10, 16), ph: rand(0, 6.28) });
    }
    this.streakMat = new THREE.MeshBasicMaterial({
      map: streakTexture(),
      transparent: true,
      depthWrite: false,
      opacity: 0,
      color: 0xfffaf0,
    });
    this.streakMesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 0.05), this.streakMat, S);
    this.streakMesh.frustumCulled = false;
    this.streakMesh.renderOrder = 6;
    scene.add(this.streakMesh);

    this.dummy = new THREE.Object3D();
    this.tmpColor = new THREE.Color();
  }

  setDirection(dir) {
    this.dir = dir >= 0 ? 1 : -1;
  }

  /**
   * @param strength 0 = brisa, 1 = ráfaga
   */
  update(dt, time, cx, cz, strength, night, pixelRatio) {
    this.dirSmooth += (this.dir - this.dirSmooth) * (1 - Math.exp(-dt * 1.5));
    const dir = this.dirSmooth;
    const wind = 0.35 + strength * 5.5;

    // polvo
    const pos = this.dustPoints.geometry.attributes.position.array;
    this.dust.forEach((p, i) => {
      p.x += dir * wind * p.s * dt;
      p.z += (Math.sin(time * 0.7 + p.ph) * 0.15 - strength * 0.6) * dt;
      p.y += Math.sin(time * 1.3 + p.ph) * 0.05 * dt + strength * 0.25 * dt * (p.y < 2.2 ? 1 : -1);
      p.x = wrap(p.x, cx, RANGE_X);
      p.z = wrap(p.z, cz, RANGE_Z);
      pos[i * 3] = p.x;
      pos[i * 3 + 1] = p.y;
      pos[i * 3 + 2] = p.z;
    });
    this.dustPoints.geometry.attributes.position.needsUpdate = true;
    this.dustMat.uniforms.uAlpha.value = (0.5 + strength * 0.4) * (1 - night * 0.5);
    this.dustMat.uniforms.uPx.value = pixelRatio;

    // hojas: ruedan por el suelo y con las ráfagas se levantan
    const d = this.dummy;
    const dim = 1 - night * 0.7;
    this.leaves.forEach((l, i) => {
      const v = (0.25 + strength * 6.0) * l.speed;
      l.x += dir * v * dt;
      l.z += (Math.sin(time * 0.5 + l.ph) * 0.2 - strength * 0.8) * dt;
      const lift = strength * (0.8 + Math.sin(time * 3 + l.ph) * 0.5);
      l.y += (Math.max(0.02, lift) - l.y) * (1 - Math.exp(-dt * 2.5));
      const spin = l.spin * (0.6 + strength * 8);
      l.rx += spin * dt * 0.9;
      l.rz += spin * dt * 0.6 * dir;
      l.x = wrap(l.x, cx, RANGE_X);
      l.z = wrap(l.z, cz, RANGE_Z);
      d.position.set(l.x, l.y + 0.012, l.z);
      // en el suelo quedan casi planas; en el aire dan vueltas
      const air = Math.min(1, l.y * 3);
      d.rotation.set(-Math.PI / 2 + Math.sin(l.rx) * air * 1.4, l.ry + l.rz * 0.3, Math.sin(l.rz) * air);
      d.scale.setScalar(l.scale);
      d.updateMatrix();
      this.leafMesh.setMatrixAt(i, d.matrix);
      this.leafMesh.setColorAt(i, this.tmpColor.copy(l.color).multiplyScalar(dim));
    });
    this.leafMesh.instanceMatrix.needsUpdate = true;
    if (this.leafMesh.instanceColor) this.leafMesh.instanceColor.needsUpdate = true;

    // rachas: solo se ven con viento fuerte
    this.streakMat.opacity = Math.max(0, strength - 0.1) * 0.6 * (1 - night * 0.55);
    this.streaks.forEach((s, i) => {
      s.x += dir * s.speed * (0.4 + strength) * dt;
      s.x = wrap(s.x, cx, RANGE_X + 3);
      s.z = wrap(s.z, cz, RANGE_Z);
      d.position.set(s.x, s.y + Math.sin(time * 2 + s.ph) * 0.15, s.z);
      d.rotation.set(-Math.PI / 2, 0, dir < 0 ? Math.PI : 0);
      d.scale.set(s.len * (0.6 + strength), 1, 1);
      d.updateMatrix();
      this.streakMesh.setMatrixAt(i, d.matrix);
    });
    this.streakMesh.instanceMatrix.needsUpdate = true;
  }
}
