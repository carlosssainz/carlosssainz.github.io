// Paso de página de revista digital: la esquina se dobla y la hoja se pliega
// por una línea que avanza en diagonal hasta el lomo.
//
// Todo en 2D, con una copia de cada cara de la hoja:
//  - la cara de arriba, recortada (clip-path) hasta la línea del pliegue;
//  - la cara de abajo, girada sobre el pliegue (reflejo) y recortada igual;
//  - degradados de sombra en la solapa y en la página que queda al descubierto.
// La esquina (c) es lo que se mueve; el pliegue es la mediatriz entre la
// esquina en reposo (c0) y c. Coordenadas con origen en el lomo, arriba:
// x hacia la derecha, y hacia abajo.

function bezier(x1, y1, x2, y2) {
  const cx = 3 * x1, bx = 3 * (x2 - x1) - cx, ax = 1 - cx - bx;
  const cy = 3 * y1, by = 3 * (y2 - y1) - cy, ay = 1 - cy - by;
  const sx = (t) => ((ax * t + bx) * t + cx) * t;
  const sy = (t) => ((ay * t + by) * t + cy) * t;
  const dsx = (t) => (3 * ax * t + 2 * bx) * t + cx;
  return (x) => {
    if (x <= 0) return 0;
    if (x >= 1) return 1;
    let t = x;
    for (let i = 0; i < 7; i++) {
      const d = dsx(t);
      if (Math.abs(d) < 1e-6) break;
      t -= (sx(t) - x) / d;
    }
    return sy(Math.min(1, Math.max(0, t)));
  };
}
export const ease = bezier(0.38, 0.04, 0.28, 1);
const clamp01 = (x) => Math.min(1, Math.max(0, x));
const smooth = (a, b, x) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

/** Recorta el rectángulo w×h al semiplano a·x + b·y + c ≥ 0. */
function clipRect(w, h, a, b, c) {
  const pts = [
    [0, 0],
    [w, 0],
    [w, h],
    [0, h],
  ];
  const out = [];
  for (let i = 0; i < 4; i++) {
    const p = pts[i];
    const q = pts[(i + 1) % 4];
    const fp = a * p[0] + b * p[1] + c;
    const fq = a * q[0] + b * q[1] + c;
    if (fp >= 0) out.push(p);
    if (fp >= 0 !== fq >= 0) {
      const t = fp / (fp - fq);
      out.push([p[0] + t * (q[0] - p[0]), p[1] + t * (q[1] - p[1])]);
    }
  }
  return out;
}
const polygon = (pts) =>
  pts.length > 2 ? `polygon(${pts.map(([x, y]) => `${x.toFixed(2)}px ${y.toFixed(2)}px`).join(',')})` : 'polygon(0 0, 0 0, 0 0)';

/** Coloca una banda de sombra que nace en la recta a·x + b·y + c = 0 y avanza hacia donde (a, b) apunta. */
function band(el, a, b, c, width, length) {
  el.style.width = `${width.toFixed(1)}px`;
  el.style.height = `${length}px`;
  el.style.transform = `translate(${(-c * a).toFixed(2)}px, ${(-c * b).toFixed(2)}px) rotate(${Math.atan2(b, a).toFixed(4)}rad) translateY(${-length / 2}px)`;
}

const div = (cls) => {
  const d = document.createElement('div');
  d.className = cls;
  return d;
};
const copy = (page) => {
  const c = page.cloneNode(true);
  c.classList.add('fold__page');
  c.removeAttribute('inert');
  return c;
};

export class Fold {
  /**
   * @param {HTMLElement} book
   * @param {HTMLElement} leaf hoja (.leaf) con sus dos caras
   * @param {object} o
   * @param {1|-1} o.dir 1: se pasa de derecha a izquierda; -1: al revés
   * @param {'bottom'|'top'} [o.corner] esquina por la que se coge
   * @param {{left:boolean,right:boolean}} [o.cast] lados con página debajo (para la sombra)
   */
  constructor(book, leaf, { dir, pw, ph, corner = 'bottom', cast = { left: true, right: true }, zStart = 3000, zEnd = 3100 }) {
    this.dir = dir;
    this.s = dir > 0 ? 1 : -1;
    this.pw = pw;
    this.ph = ph;
    this.diag = Math.hypot(pw, ph);
    this.corner = corner;
    this.zStart = zStart;
    this.zEnd = zEnd;
    const s = this.s;
    this.c0 = { x: s * pw, y: corner === 'top' ? 0 : ph };
    this.cEnd = { x: -s * pw, y: this.c0.y };
    this.oA = s > 0 ? 0 : -pw; // dónde está la cara de arriba
    this.oB = s > 0 ? -pw : 0; // dónde quedará la de abajo al terminar
    const [front, back] = leaf.children;

    const root = div('fold');
    root.setAttribute('aria-hidden', 'true');
    root.inert = true;
    if (s > 0 ? cast.right : cast.left) {
      this.under = div('fold__under');
      this.under.style.left = `${this.oA}px`;
      this.underShade = div('fold__shade fold__shade--under');
      this.under.append(this.underShade);
      root.append(this.under);
    }
    this.a = copy(s > 0 ? front : back);
    this.a.style.left = `${this.oA}px`;
    this.flap = div('fold__flap');
    this.b = copy(s > 0 ? back : front);
    this.flapShade = div('fold__shade fold__shade--flap');
    this.b.append(this.flapShade);
    this.flap.append(this.b);
    root.append(this.a, this.flap);
    book.append(root);
    this.root = root;

    this.c = { ...this.c0 };
    this.z = -1;
    this.raf = 0;
    this.fraf = 0;
    this.render();
  }

  /** La hoja tiene que seguir cosida al lomo: limita dónde puede estar la esquina. */
  clamp(c) {
    const top = this.corner === 'top';
    let { x, y } = c;
    // la esquina no pasa del canto de arriba/abajo
    y = top ? Math.max(0, y) : Math.min(this.ph, y);
    const limit = (px, py, r) => {
      const dx = x - px;
      const dy = y - py;
      const d = Math.hypot(dx, dy);
      if (d > r) {
        x = px + (dx / d) * r;
        y = py + (dy / d) * r;
      }
    };
    limit(0, top ? 0 : this.ph, this.pw); // a una página de distancia del lomo, en su canto
    limit(0, top ? this.ph : 0, this.diag); // y a una diagonal del otro extremo del lomo
    return { x, y };
  }

  /** Avance de 0 (en reposo) a 1 (al otro lado). */
  get progress() {
    return clamp01((this.s * (this.c0.x - this.c.x)) / (2 * this.pw));
  }

  set(c) {
    this.c = this.clamp(c);
    this.render();
  }

  render() {
    const { pw, ph, c, c0 } = this;
    const prog = this.progress;
    const z = prog > 0.5 ? this.zEnd : this.zStart;
    if (z !== this.z) {
      this.z = z;
      this.root.style.zIndex = String(z);
    }
    const dx = c0.x - c.x;
    const dy = c0.y - c.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 0.5) {
      this.a.style.clipPath = '';
      this.flap.style.visibility = 'hidden';
      if (this.under) this.under.style.visibility = 'hidden';
      return;
    }
    this.flap.style.visibility = '';
    const nx = dx / dist;
    const ny = dy / dist;
    const mx = (c0.x + c.x) / 2;
    const my = (c0.y + c.y) / 2;
    const md = mx * nx + my * ny;

    // cara de arriba: lo que queda del lado del lomo
    this.a.style.clipPath = polygon(clipRect(pw, ph, -nx, -ny, (mx - this.oA) * nx + my * ny));

    // solapa: la cara de abajo reflejada sobre el pliegue (reflejo + espejo = giro)
    const cB = -(this.oB + mx) * nx - my * ny;
    this.b.style.clipPath = polygon(clipRect(pw, ph, -nx, ny, cB));
    const A = 2 * nx * nx - 1;
    const B = 2 * nx * ny;
    const e = A * this.oB + 2 * md * nx;
    const f = B * this.oB + 2 * md * ny;
    this.b.style.transform = `matrix(${A.toFixed(5)},${B.toFixed(5)},${(-B).toFixed(5)},${A.toFixed(5)},${e.toFixed(2)},${f.toFixed(2)})`;

    // sombras: más marcadas a media vuelta, se apagan al terminar
    const fade = Math.min(1, dist / (pw * 0.12)) * (1 - smooth(0.82, 1, prog));
    const len = this.diag * 2.4;
    band(this.flapShade, -nx, ny, cB, Math.min(pw * 0.6, 20 + dist * 0.4), len);
    this.flapShade.style.opacity = fade.toFixed(3);
    if (this.under) {
      this.under.style.visibility = '';
      band(this.underShade, nx, ny, (this.oA - mx) * nx - my * ny, Math.min(pw * 0.55, 24 + dist * 0.38), len);
      this.underShade.style.opacity = fade.toFixed(3);
    }
  }

  stop() {
    cancelAnimationFrame(this.raf);
    cancelAnimationFrame(this.fraf);
    this.raf = 0;
    this.fraf = 0;
    this.onRest = null;
  }

  /**
   * Lleva la esquina hasta `to`.
   * lift: cuánto se levanta la esquina por el camino (la hoja se pliega en diagonal).
   * hump: va y vuelve (la hoja se levanta un poco y cae otra vez).
   */
  play({ to, duration, delay = 0, lift = 0, hump = false }, onEnd) {
    this.stop();
    const from = { ...this.c };
    const sign = this.corner === 'top' ? 1 : -1;
    const t0 = performance.now();
    const step = (now) => {
      const u = clamp01((now - t0 - delay) / duration);
      let k;
      let ly = 0;
      if (hump) {
        const h = Math.sin(Math.PI * Math.pow(u, 0.7));
        k = h * h;
      } else {
        k = ease(u);
        ly = sign * lift * Math.sin(Math.PI * k);
      }
      this.set({ x: from.x + (to.x - from.x) * k, y: from.y + (to.y - from.y) * k + ly });
      if (u < 1) this.raf = requestAnimationFrame(step);
      else {
        this.raf = 0;
        onEnd?.();
      }
    };
    this.raf = requestAnimationFrame(step);
  }

  /** Sigue un punto con suavidad (la esquina que se levanta al pasar el ratón). */
  follow(target, onRest = null) {
    cancelAnimationFrame(this.raf);
    this.raf = 0;
    this.target = target;
    this.onRest = onRest;
    if (this.fraf) return;
    let last = performance.now();
    const step = (now) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const k = 1 - Math.exp(-dt * 11);
      const t = this.target;
      this.set({ x: this.c.x + (t.x - this.c.x) * k, y: this.c.y + (t.y - this.c.y) * k });
      if (Math.hypot(t.x - this.c.x, t.y - this.c.y) < 0.4) {
        this.set(t);
        this.fraf = 0;
        const cb = this.onRest;
        this.onRest = null;
        cb?.();
        return;
      }
      this.fraf = requestAnimationFrame(step);
    };
    this.fraf = requestAnimationFrame(step);
  }

  destroy() {
    this.stop();
    this.root.remove();
  }
}
