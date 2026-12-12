// Paso de página con papel blando. Mientras se pasa, la hoja de verdad se oculta
// y en su lugar se dibuja una copia hecha de tiras verticales encadenadas (cada
// una cuelga de la anterior). Cada tira gira un poco distinto, así que la hoja
// se curva: al levantarla, el borde va por delante; al caer, se queda atrás
// como si el aire la frenara; al tocar la otra página da un pequeño rebote.
//
// 'turn'  : pasa la hoja al otro lado.
// 'riffle': la levanta un poco y la deja caer otra vez (abanico al abrir).

const N = 16; // tiras
const LEAD = 0.15; // cuánto se adelanta el borde al levantar la hoja (en fracción de media vuelta)
const TRAIL = 0.2; // cuánto se retrasa al caer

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
// arranca despacio (se despega), cae más rápido pasada la vertical y aterriza suave
const ease = bezier(0.52, 0.04, 0.3, 1);
const clamp01 = (x) => Math.min(1, Math.max(0, x));
const smooth = (a, b, x) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

/**
 * @param {HTMLElement} book
 * @param {HTMLElement} leaf  hoja (.leaf) con sus dos caras
 * @param {object} o
 * @param {1|-1} o.dir        1: de derecha a izquierda; -1: al revés
 * @param {number} o.pw       ancho de página
 * @param {'turn'|'riffle'} [o.mode]
 * @param {number} [o.duration]
 * @param {number} [o.settle] duración del rebote final
 * @param {number} [o.delay]  espera antes de empezar (quieta en su sitio)
 * @param {number} [o.amount] (riffle) cuánto se levanta, en fracción de media vuelta
 * @param {number} [o.zStart] z-index en el lado de salida
 * @param {number} [o.zEnd]   z-index en el lado de llegada
 * @param {{left:boolean,right:boolean}} [o.cast] dónde hay páginas debajo para la sombra
 * @param {Function} [o.onDone]
 */
export function turnLeaf(book, leaf, o) {
  const {
    dir,
    pw,
    mode = 'turn',
    duration = 1050,
    settle = 300,
    delay = 0,
    amount = 0.1,
    zStart = 3000,
    zEnd = 3100,
    cast = { left: true, right: true },
    onDone,
  } = o;
  const front = leaf.children[0];
  const back = leaf.children[1];
  const w = pw / N;

  const root = document.createElement('div');
  root.className = 'turner';
  root.setAttribute('aria-hidden', 'true');
  root.inert = true;

  const face = (src, k, side) => {
    const f = document.createElement('div');
    f.className = `turner__face turner__face--${side}`;
    const inner = src.cloneNode(true);
    inner.classList.add('turner__page');
    inner.removeAttribute('inert');
    inner.style.left = `${side === 'front' ? -k * w : -(pw - (k + 1) * w)}px`;
    const shade = document.createElement('i');
    shade.className = 'turner__shade';
    f.append(inner, shade);
    return { el: f, shade };
  };

  const segs = [];
  let parent = root;
  for (let k = 0; k < N; k++) {
    const seg = document.createElement('div');
    seg.className = 'turner__seg';
    seg.style.width = `${w + 0.75}px`; // se solapan un poco: sin rendijas entre tiras
    seg.style.left = k === 0 ? '0px' : `${w}px`;
    const fr = face(front, k, 'front');
    const bk = face(back, k, 'back');
    seg.append(fr.el, bk.el);
    parent.append(seg);
    // la curvatura crece hacia el borde (el lomo es más rígido)
    segs.push({ el: seg, fs: fr.shade, bs: bk.shade, f: Math.pow((k + 1) / N, 1.4) });
    parent = seg;
  }

  // sombra que la hoja proyecta sobre las páginas de debajo
  const castR = cast.right ? document.createElement('div') : null;
  const castL = cast.left ? document.createElement('div') : null;
  if (castR) castR.className = 'turner__cast turner__cast--right';
  if (castL) castL.className = 'turner__cast turner__cast--left';
  [castR, castL].forEach((c) => c && book.append(c));
  book.append(root);

  // trayectoria: progreso del lomo P(u) y curvatura b(u) (b > 0: el borde va más avanzado)
  const path =
    mode === 'riffle'
      ? (u) => {
          const h = Math.sin(Math.PI * Math.pow(u, 0.72));
          return [amount * h * h, amount * 0.85 * Math.pow(Math.sin(Math.PI * u), 0.8)];
        }
      : (u) => [ease(u), Math.sin(Math.PI * u) * (LEAD - (LEAD + TRAIL) * smooth(0.3, 0.7, u))];
  const endP = mode === 'riffle' ? 0 : 1;
  const bounceAmp = mode === 'riffle' ? 0.02 : 0.045;
  const bounceSign = mode === 'riffle' ? 1 : -1;

  const t0 = performance.now();
  let raf = 0;
  let done = false;
  let z = -1;

  const frame = (now) => {
    const ms = Math.max(0, now - t0 - delay);
    const u = Math.min(1, ms / duration);
    let [P, b] = path(u);
    if (ms > duration) {
      // rebote: el borde se levanta un pelín y vuelve a caer
      const s = Math.min(1, (ms - duration) / settle);
      P = endP;
      b = bounceSign * bounceAmp * Math.sin(Math.PI * s) * (1 - s) * 1.7;
    }
    let prev = 0;
    for (let k = 0; k < N; k++) {
      const s = segs[k];
      const p = clamp01(P + b * s.f);
      const a = dir > 0 ? -180 * p : -180 * (1 - p);
      s.el.style.transform = `rotateY(${(a - prev).toFixed(3)}deg)`;
      prev = a;
      // más oscura cuanto más de canto se ve
      const c = Math.cos((a * Math.PI) / 180);
      const dark = ((1 - Math.abs(c)) * 0.34).toFixed(3);
      s.fs.style.opacity = dark;
      s.bs.style.opacity = dark;
    }
    const nz = P > 0.5 ? zEnd : zStart;
    if (nz !== z) {
      z = nz;
      root.style.zIndex = String(z);
    }
    // sombra en el lado del que se ha levantado
    const lift = Math.sin(Math.PI * clamp01(P + b * 0.5));
    const onRight = dir > 0 ? P < 0.5 : P > 0.5;
    if (castR) castR.style.opacity = (onRight ? lift * 0.6 : 0).toFixed(3);
    if (castL) castL.style.opacity = (!onRight ? lift * 0.6 : 0).toFixed(3);

    if (now - t0 < delay + duration + settle) raf = requestAnimationFrame(frame);
    else finish();
  };

  function finish() {
    if (done) return;
    done = true;
    cancelAnimationFrame(raf);
    root.remove();
    castR?.remove();
    castL?.remove();
    onDone?.();
  }

  frame(t0);
  return { cancel: finish };
}
