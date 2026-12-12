// Lector de revistas: la revista se levanta del suelo, viene hacia ti, se abre
// (con un pequeño abanico de páginas) y se hojea. Al cerrar se cierra y vuelve
// a posarse en el suelo, en su sitio.
// Escritorio: doble página; las hojas se pliegan por la esquina (ver fold.js):
// clic, arrastrar, o acercar el ratón a una esquina para levantarla.
// Móvil: una página, deslizar.
import { magazines } from '../data/cv.js';
import { buildPages } from '../render/pages.js';
import { getLang, t } from '../i18n.js';
import { L } from '../lib/format.js';
import { prefersReduced } from '../lib/motion.js';
import { Fold } from './fold.js';

const TURN_MS = 900; // paso de hoja
const LIFT_MS = 1200;
const LAND_MS = 860;
const noop = () => {};

function singleMode() {
  return window.innerWidth < 760 || window.innerHeight < 520;
}

export class Reader {
  constructor({ getCover, getRect, onClose, onNext, sound }) {
    this.getCover = getCover;
    this.getRect = getRect;
    this.onClose = onClose;
    this.onNext = onNext;
    this.sound = sound || { flip: noop, lift: noop, drop: noop };
    this.turned = false; // ¿ha pasado ya alguna página? (para ocultar la pista)
    this.isOpen = false;
    this.i = 0;
    this.spread = 0;
    this.page = 0;
    this.folds = new Map(); // hoja -> pliegue en curso { fold, dir, mode, finish }
    this.peel = null; // esquina levantada por el ratón
    this.drag = null; // hoja que se está arrastrando

    const el = document.createElement('div');
    el.className = 'reader';
    el.hidden = true;
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-modal', 'true');
    el.setAttribute('aria-labelledby', 'reader-title');
    el.innerHTML = `
      <div class="reader__backdrop" data-close></div>
      <h2 class="visually-hidden" id="reader-title"></h2>
      <div class="reader__stage"><div class="reader__fly"></div></div>
      <p class="reader__hint" aria-hidden="true"></p>
      <div class="reader__bar">
        <button type="button" class="reader__btn" data-prev><span aria-hidden="true">←</span></button>
        <span class="reader__count" aria-live="polite"></span>
        <button type="button" class="reader__btn" data-next-page><span aria-hidden="true">→</span></button>
      </div>
      <button type="button" class="pill reader__close" data-close-btn><span class="reader__closeText"></span> <span aria-hidden="true">✕</span></button>`;
    document.body.append(el);
    this.el = el;
    this.fly = el.querySelector('.reader__fly');
    this.stage = el.querySelector('.reader__stage');
    this.count = el.querySelector('.reader__count');
    this.titleEl = el.querySelector('#reader-title');

    el.querySelector('[data-prev]').addEventListener('click', () => this.step(-1, true));
    el.querySelector('[data-next-page]').addEventListener('click', () => this.step(1, true));
    el.querySelector('[data-close-btn]').addEventListener('click', () => this.close());
    el.querySelector('[data-close]').addEventListener('click', () => this.close());
    this.fly.addEventListener('click', (e) => this.onPageClick(e));
    this.bindPointer();

    document.addEventListener('keydown', (e) => {
      if (!this.isOpen) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        this.close();
      } else if (e.key === 'ArrowRight' || e.key === 'PageDown') {
        e.preventDefault();
        this.step(1, true);
      } else if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
        e.preventDefault();
        this.step(-1, true);
      } else if (e.key === 'Tab') this.trapFocus(e);
    });
    window.addEventListener('resize', () => this.isOpen && this.relayout());
    this.updateLabels();
  }

  get reduced() {
    return prefersReduced();
  }

  /* ---------- abrir / cerrar ---------- */

  open(i, { fromRect } = {}) {
    if (this.isOpen) this.finishClose(true);
    this.prevFocus = document.activeElement;
    this.i = i;
    this.spread = 0;
    this.page = 0;
    this.isOpen = true;
    this.build();
    this.el.hidden = false;
    this.el.classList.toggle('has-turned', this.turned);
    document.documentElement.classList.add('reader-open');
    document.getElementById('app')?.setAttribute('inert', '');
    this.anim?.cancel();
    clearTimeout(this.flyTimer);

    if (fromRect && !this.reduced) {
      // vuelo: se levanta del suelo (inclinándose), viene al centro y se asienta
      this.el.classList.add('is-flying');
      const { from, lift, near } = this.flightFrames(fromRect);
      requestAnimationFrame(() => this.el.classList.add('is-open'));
      this.sound.lift();
      // sube despacio, viene hacia ti flotando, se pasa un pelín y se asienta
      this.anim = this.fly.animate(
        [
          { transform: from, offset: 0, easing: 'cubic-bezier(.42,0,.5,1)' },
          { transform: lift, offset: 0.32, easing: 'cubic-bezier(.3,.6,.35,1)' },
          { transform: near, offset: 0.8, easing: 'cubic-bezier(.45,0,.3,1)' },
          { transform: this.restFrame(), offset: 1 },
        ],
        { duration: LIFT_MS, fill: 'both' }
      );
      // el aire levanta un poco la tapa mientras sube
      this.flutter(0.075, LIFT_MS - 260, 90);
      this.anim.onfinish = () => {
        this.anim?.cancel();
        this.anim = null;
        this.el.classList.remove('is-flying');
        this.autoOpen();
      };
    } else {
      requestAnimationFrame(() => this.el.classList.add('is-open'));
      this.flyTimer = setTimeout(() => this.autoOpen(), this.reduced ? 0 : 380);
    }
    this.el.querySelector('[data-close-btn]').focus({ preventScroll: true });
  }

  /** Transformaciones del vuelo: desde la revista en el suelo y un punto intermedio "levantada". */
  flightFrames(rect) {
    this.fly.style.transformOrigin = '';
    const cover = this.mode === 'double' ? this.fly.querySelector('.leaf .page--front') : this.fly.querySelector('.page');
    const r = cover.getBoundingClientRect();
    const f = this.fly.getBoundingClientRect();
    const ccx = r.left + r.width / 2;
    const ccy = r.top + r.height / 2;
    // si el libro está desplazado (cerrado), la posición final ya lo incluye
    this.fly.style.transformOrigin = `${ccx - f.left}px ${ccy - f.top}px`;
    const s = rect.w / r.width;
    const dx = rect.cx - ccx;
    const dy = rect.cy - ccy;
    const a = rect.angle;
    const side = a > 0 ? 1 : -1;
    return {
      from: `perspective(1800px) translate(${dx}px, ${dy}px) rotate(${a}rad) scale(${s}) rotateX(0deg) rotateY(0deg)`,
      lift: `perspective(1800px) translate(${dx * 0.82}px, ${dy * 0.82 - 26}px) rotate(${a * 0.55}rad) scale(${s * 1.1}) rotateX(22deg) rotateY(${-6 * side}deg)`,
      near: `perspective(1800px) translate(0px, -10px) rotate(${-a * 0.04}rad) scale(1.016) rotateX(-4deg) rotateY(${1.6 * side}deg)`,
      hover: `perspective(1800px) translate(${dx * 0.97}px, ${dy * 0.97 - 12}px) rotate(${a * 0.94}rad) scale(${s * 1.04}) rotateX(9deg) rotateY(${-2 * side}deg)`,
    };
  }

  restFrame() {
    return 'perspective(1800px) translate(0px, 0px) rotate(0rad) scale(1) rotateX(0deg) rotateY(0deg)';
  }

  autoOpen() {
    if (!this.isOpen || this.mode !== 'double' || this.spread !== 0) return;
    this.goSpread(1);
    // al abrir, las esquinas de las primeras hojas se levantan un poco y vuelven a caer
    // (siempre queda una hoja quieta debajo, para que no se vea el fondo)
    if (!this.reduced) {
      const last = Math.min(3, this.leaves.length - 2);
      for (let k = 1; k <= last; k++) {
        this.riffle(k, [0, 0.16, 0.1, 0.06][k], { duration: 1000 + k * 90, delay: 180 + (k - 1) * 120, z: 2500 - k });
      }
    }
  }

  /** La esquina de la hoja k (a la derecha) se levanta un poco y vuelve a caer. */
  riffle(k, amount, { duration, delay = 0, z = 2500 } = {}) {
    const h = this.startFold(k, 1, 0, { zStart: z, zEnd: z });
    if (!h || h.mode !== 'idle') return;
    h.mode = 'riffle';
    const { c0 } = h.fold;
    const to = { x: c0.x - amount * this.pw * 1.5, y: c0.y - amount * this.ph * 0.9 };
    h.fold.play({ to, duration, delay, hump: true }, () => h.finish());
  }

  /** La tapa se levanta un poco con el aire (revista cerrada, mientras vuela). */
  flutter(amount, duration, delay = 0) {
    if (this.mode !== 'double' || this.spread !== 0 || this.reduced || this.leaves.length < 2) return;
    this.riffle(0, amount, { duration, delay });
  }

  /**
   * Prepara el pliegue de la hoja k. Mientras dura, la hoja de verdad está
   * oculta (y ya en su posición final). Si ya hay uno en el mismo sentido, lo reutiliza.
   */
  startFold(k, dir, n, { corner = 'bottom', zStart = 3000 - n, zEnd = 3100 + n } = {}) {
    const leaf = this.leaves?.[k];
    if (!leaf || !this.book) return null;
    const cur = this.folds.get(leaf);
    if (cur) {
      if (cur.dir === dir) {
        cur.fold.zStart = zStart;
        cur.fold.zEnd = zEnd;
        cur.fold.z = -1;
        return cur;
      }
      cur.finish();
    }
    leaf.classList.add('is-ghost', 'is-turning');
    const book = this.book;
    const fold = new Fold(book, leaf, {
      dir,
      pw: this.pw,
      ph: this.ph,
      corner,
      zStart,
      zEnd,
      cast: { left: k > 0, right: k + 1 < this.leaves.length },
    });
    const h = { fold, dir, leaf, mode: 'idle', done: false };
    h.finish = () => {
      if (h.done) return;
      h.done = true;
      fold.destroy();
      if (this.folds.get(leaf) === h) this.folds.delete(leaf);
      if (this.peel === h) this.peel = null;
      if (!this.folds.has(leaf)) leaf.classList.remove('is-ghost', 'is-turning');
      if (book === this.book) this.applySpread(false);
    };
    this.folds.set(leaf, h);
    return h;
  }

  /** Pasa la hoja k entera (desde donde esté su esquina). Devuelve la duración. */
  turnLeaf(k, dir, n, { duration = TURN_MS, delay = 0, corner = 'bottom' } = {}) {
    const h = this.startFold(k, dir, n, { corner });
    if (!h) return 0;
    h.mode = 'turn';
    const f = h.fold;
    const left = Math.abs(f.c.x - f.cEnd.x) / (2 * this.pw); // lo que le queda por recorrer
    const dur = duration * (0.3 + 0.7 * left);
    f.play({ to: f.cEnd, duration: dur, delay, lift: this.ph * 0.2 * left }, () => h.finish());
    return dur;
  }

  stopFolds() {
    [...this.folds.values()].forEach((h) => h.finish());
    this.folds.clear();
    this.peel = null;
    this.drag = null;
    this.el.classList.remove('is-dragging');
  }

  /**
   * Cierra el lector. Por defecto la revista se cierra y vuelve volando a su
   * sitio en el suelo; con { land: false } solo se desvanece.
   */
  close({ land = true } = {}) {
    if (!this.isOpen) return;
    this.isOpen = false;
    clearTimeout(this.flyTimer);
    this.anim?.cancel();
    this.anim = null;
    const rect = land && !this.reduced ? this.getRect?.(this.i) : null;
    if (!rect) {
      this.el.classList.remove('is-open', 'is-flying');
      this.el.classList.add('is-closing');
      clearTimeout(this.closeTimer);
      this.closeTimer = setTimeout(() => this.finishClose(), this.reduced ? 0 : 320);
      return;
    }

    this.el.classList.add('is-landing');
    let wait = 0;
    if (this.mode === 'double' && this.spread > 0) {
      // cierra la revista antes de volar: las hojas vuelven una tras otra, casi a la vez
      this.updatePeel(null);
      this.drag = null;
      this.book.style.setProperty('--book-ms', '640ms');
      const turning = this.spread;
      this.spread = 0;
      const dur = 700;
      const gap = 70;
      for (let n = 0; n < turning; n++) {
        this.turnLeaf(turning - 1 - n, -1, n, { duration: dur, delay: n * gap });
      }
      this.applySpread(true);
      this.sound.flip(dur / 1000);
      if (turning > 2) this.sound.flip(dur / 1000, 0.12);
      wait = dur + gap * (turning - 1) + 60;
    } else if (this.mode === 'single') {
      this.strip.scrollLeft = 0;
      this.el.classList.add('is-flying');
    }
    clearTimeout(this.closeTimer);
    this.closeTimer = setTimeout(() => {
      this.el.classList.add('is-flying');
      this.el.classList.remove('is-open');
      this.stopFolds();
      const { from, lift, hover } = this.flightFrames(rect);
      // se levanta, planea de vuelta y se posa sobre un colchón de aire
      this.anim = this.fly.animate(
        [
          { transform: this.restFrame(), offset: 0, easing: 'cubic-bezier(.4,0,.6,.5)' },
          { transform: lift, offset: 0.45, easing: 'cubic-bezier(.3,.5,.4,1)' },
          { transform: hover, offset: 0.84, easing: 'cubic-bezier(.5,0,.6,1)' },
          { transform: from, offset: 1 },
        ],
        { duration: LAND_MS, fill: 'both' }
      );
      this.flutter(0.06, LAND_MS - 120, 60);
      this.anim.onfinish = () => {
        this.sound.drop();
        this.finishClose();
      };
    }, wait);
  }

  finishClose(silent = false) {
    this.stopFolds();
    clearTimeout(this.closeTimer);
    clearTimeout(this.flyTimer);
    this.anim?.cancel();
    this.anim = null;
    this.el.hidden = true;
    this.el.classList.remove('is-closing', 'is-open', 'is-flying', 'is-landing');
    this.fly.innerHTML = '';
    this.fly.style.transformOrigin = '';
    document.documentElement.classList.remove('reader-open');
    document.getElementById('app')?.removeAttribute('inert');
    this.isOpen = false;
    if (!silent) {
      this.onClose?.(this.i);
      this.prevFocus?.focus?.({ preventScroll: true });
    }
  }

  /* ---------- construcción ---------- */

  build() {
    this.stopFolds();
    const lang = getLang();
    const mag = magazines[this.i];
    const nextIndex = (this.i + 1) % magazines.length;
    this.pages = buildPages(mag, this.i, magazines.length, lang, this.getCover(this.i), {
      index: nextIndex,
      mag: magazines[nextIndex],
    });
    this.mode = singleMode() ? 'single' : 'double';
    this.titleEl.textContent = L(mag.title, lang);
    this.el.querySelector('.reader__hint').textContent = this.mode === 'double' ? t().pageHint : t().pageHintTouch;
    this.el.style.setProperty('--accent', mag.accent || '#6b6457');
    this.el.dataset.mode = this.mode;
    if (this.mode === 'double') this.buildDouble();
    else this.buildSingle();
    this.updateLabels();
  }

  sizeDouble() {
    const availH = window.innerHeight - 150;
    const availW = window.innerWidth - 96;
    const ph = Math.max(260, Math.min(availH, availW / 2 / 0.75));
    this.pw = Math.round(ph * 0.75);
    this.ph = Math.round(ph);
    this.book.style.setProperty('--pw', `${this.pw}px`);
    this.book.style.setProperty('--ph', `${this.ph}px`);
  }

  buildDouble() {
    const pages = this.pages;
    const leaves = Math.ceil(pages.length / 2);
    let html = '';
    for (let k = 0; k < leaves; k++) {
      const front = pages[2 * k];
      const back = pages[2 * k + 1];
      html += `<div class="leaf" data-k="${k}">
        <div class="page page--front kind--${front.kind}">${front.html}</div>
        <div class="page page--back kind--${back ? back.kind : 'blank'}">${back ? back.html : ''}</div>
      </div>`;
    }
    this.fly.innerHTML = `<div class="book">${html}</div>`;
    this.book = this.fly.querySelector('.book');
    this.leaves = [...this.book.querySelectorAll('.leaf')];
    this.sizeDouble();
    this.applySpread(false);
  }

  buildSingle() {
    const pages = this.pages.filter((p) => p.kind !== 'blank');
    this.singlePages = pages;
    this.fly.innerHTML = `<div class="strip">${pages
      .map((p, i) => `<div class="page page--single kind--${p.kind}" data-i="${i}">${p.html}</div>`)
      .join('')}</div>`;
    this.strip = this.fly.querySelector('.strip');
    this.strip.addEventListener(
      'scroll',
      () => {
        const first = this.strip.children[0];
        const step = first ? first.getBoundingClientRect().width + 14 : 1;
        const p = Math.round(this.strip.scrollLeft / step);
        if (p !== this.page) {
          this.page = Math.max(0, Math.min(pages.length - 1, p));
          this.updateCount();
          if (this.isOpen && !this.el.classList.contains('is-flying')) {
            this.sound.flip(0.45);
            this.markTurned();
          }
        }
      },
      { passive: true }
    );
    this.updateCount();
  }

  relayout() {
    const want = singleMode() ? 'single' : 'double';
    if (want !== this.mode) {
      // al cambiar de modo, conserva más o menos la página
      const page = this.mode === 'double' ? Math.max(0, this.spread * 2 - 1) : this.page;
      this.build();
      if (this.mode === 'double') {
        this.spread = Math.ceil(page / 2);
        this.applySpread(false);
      } else this.goPage(Math.min(page, this.singlePages.length - 1), false);
    } else if (this.mode === 'double') {
      this.sizeDouble();
      this.applySpread(false);
    }
  }

  /** Al cambiar de idioma: redibuja manteniendo la página. */
  refresh() {
    this.updateLabels();
    if (!this.isOpen) return;
    const spread = this.spread;
    const page = this.page;
    this.build();
    if (this.mode === 'double') {
      this.spread = spread;
      this.applySpread(false);
    } else this.goPage(page, false);
  }

  updateLabels() {
    const T = t();
    this.el.querySelector('.reader__closeText').textContent = T.close;
    this.el.querySelector('[data-prev]').setAttribute('aria-label', T.prev);
    this.el.querySelector('[data-next-page]').setAttribute('aria-label', T.next);
    if (this.isOpen) this.updateCount();
  }

  /* ---------- navegación ---------- */

  step(dir, byUser = false, corner = 'bottom') {
    if (byUser) this.markTurned();
    if (this.mode === 'double') this.goSpread(this.spread + dir, 0, corner);
    else this.goPage(this.page + dir);
  }

  markTurned() {
    this.turned = true;
    this.el.classList.add('has-turned');
  }

  goSpread(target, stagger = 0, corner = 'bottom') {
    const leaves = this.leaves.length;
    target = Math.max(0, Math.min(leaves, target));
    if (target === this.spread) return;
    const dir = Math.sign(target - this.spread);
    const steps = Math.abs(target - this.spread);
    const book = this.book;
    // varias hojas seguidas (índice): algo más rápidas
    const duration = steps > 1 ? 720 : TURN_MS;
    for (let n = 0; n < steps; n++) {
      setTimeout(() => {
        if (!this.isOpen || book !== this.book) return;
        const k = dir > 0 ? this.spread : this.spread - 1;
        const leaf = this.leaves[k];
        if (!leaf) return;
        // si esa hoja todavía está en el aire o en la mano, se espera (una esquina levantada sí sigue)
        const mode = this.folds.get(leaf)?.mode;
        if (mode === 'turn' || mode === 'drag') return;
        this.spread += dir;
        if (this.reduced) {
          leaf.style.zIndex = 1000 + n;
          leaf.classList.add('is-turning');
          if (n < 3) this.sound.flip(0.35);
          this.applySpread(true, k);
          clearTimeout(leaf._t);
          leaf._t = setTimeout(() => {
            leaf.classList.remove('is-turning');
            this.applySpread(false);
          }, 0);
        } else {
          const dur = this.turnLeaf(k, dir, n, { duration, corner: n === 0 ? corner : 'bottom' });
          if (n < 3) this.sound.flip(dur / 1000);
          this.applySpread(true);
        }
      }, n * (stagger || 140));
    }
  }

  applySpread(animating, turningLeaf = -1) {
    const leaves = this.leaves.length;
    this.leaves.forEach((leaf, k) => {
      const flipped = k < this.spread;
      leaf.classList.toggle('is-flipped', flipped);
      if (k !== turningLeaf && !leaf.classList.contains('is-turning')) {
        leaf.style.zIndex = flipped ? k + 1 : leaves - k;
      }
      // solo las dos caras visibles son navegables
      const front = leaf.children[0];
      const back = leaf.children[1];
      front.inert = k !== this.spread;
      back.inert = k !== this.spread - 1;
    });
    const shift = this.spread === 0 ? -this.pw / 2 : this.spread === leaves ? this.pw / 2 : 0;
    this.book.style.transform = `translateX(${shift}px)`;
    this.book.classList.toggle('is-animating', animating);
    this.updateCount();
  }

  goPage(p, smooth = true) {
    const pages = this.singlePages;
    p = Math.max(0, Math.min(pages.length - 1, p));
    this.page = p;
    const el = this.strip.children[p];
    if (el) {
      const left = el.offsetLeft - (this.strip.clientWidth - el.clientWidth) / 2;
      this.strip.scrollTo({ left, behavior: smooth && !this.reduced ? 'smooth' : 'auto' });
    }
    this.updateCount();
  }

  /** Ir a la página `p` (índice de this.pages). */
  goTo(p) {
    if (this.mode === 'double') this.goSpread(Math.ceil(p / 2), 110);
    else this.goPage(p);
  }

  updateCount() {
    const T = t();
    if (this.mode === 'double') {
      const n = this.pages.length;
      const leaves = this.leaves.length;
      let text;
      if (this.spread === 0) text = `${T.page} 1 ${T.of} ${n}`;
      else if (this.spread === leaves) text = `${T.page} ${n} ${T.of} ${n}`;
      else text = `${T.pages} ${this.spread * 2}–${this.spread * 2 + 1} ${T.of} ${n}`;
      this.count.textContent = text;
      this.el.querySelector('[data-prev]').disabled = this.spread === 0;
      this.el.querySelector('[data-next-page]').disabled = this.spread === leaves;
    } else {
      const n = this.singlePages.length;
      this.count.textContent = `${T.page} ${this.page + 1} ${T.of} ${n}`;
      this.el.querySelector('[data-prev]').disabled = this.page === 0;
      this.el.querySelector('[data-next-page]').disabled = this.page === n - 1;
    }
  }

  onPageClick(e) {
    const goto = e.target.closest('[data-goto]');
    if (goto) {
      e.preventDefault();
      this.goTo(Number(goto.dataset.goto));
      return;
    }
    const next = e.target.closest('[data-next]');
    if (next) {
      e.preventDefault();
      this.onNext?.(Number(next.dataset.next));
      return;
    }
    if (e.target.closest('a, button')) return;
    if (this.suppressClick) return; // acaba de arrastrar una hoja
    if (this.mode !== 'double' || !e.target.closest('.page')) return;
    // por posición: la hoja que se está levantando está oculta y el clic cae en la de debajo
    const p = this.toBook(e.clientX, e.clientY);
    this.step(p.x >= 0 ? 1 : -1, true, p.y < this.ph * 0.3 ? 'top' : 'bottom');
  }

  /* ---------- pasar con la mano: esquina al pasar el ratón y arrastrar ---------- */

  bindPointer() {
    const stage = this.stage;
    stage.addEventListener('pointermove', (e) => {
      if (this.drag) this.dragMove(e);
      else if (e.pointerType === 'mouse') this.updatePeel(e.clientX, e.clientY);
    });
    stage.addEventListener('pointerleave', () => {
      if (!this.drag) this.updatePeel(null);
    });
    stage.addEventListener('pointerdown', (e) => this.dragStart(e));
    stage.addEventListener('pointerup', (e) => this.dragEnd(e));
    stage.addEventListener('pointercancel', (e) => this.dragEnd(e, true));
  }

  get handReady() {
    return (
      this.isOpen &&
      this.mode === 'double' &&
      !this.reduced &&
      !!this.book &&
      !this.el.classList.contains('is-flying') &&
      !this.el.classList.contains('is-landing')
    );
  }

  /** Punto de la pantalla en coordenadas del libro (origen en el lomo, arriba). */
  toBook(cx, cy) {
    const r = this.book.getBoundingClientRect();
    const k = r.height / this.ph || 1;
    return { x: (cx - (r.left + r.width / 2)) / k, y: (cy - r.top) / k };
  }

  /** Al acercar el ratón a una esquina, la esquina se levanta y lo sigue un poco. */
  updatePeel(cx, cy) {
    let want = null;
    if (cx != null && this.handReady && !this.drag) {
      const p = this.toBook(cx, cy);
      const R = Math.max(56, this.pw * 0.2);
      const sides = [];
      if (this.spread < this.leaves.length) sides.push({ k: this.spread, dir: 1 });
      if (this.spread > 0) sides.push({ k: this.spread - 1, dir: -1 });
      for (const side of sides) {
        for (const corner of ['top', 'bottom']) {
          const c0 = { x: side.dir * this.pw, y: corner === 'top' ? 0 : this.ph };
          if (Math.hypot(p.x - c0.x, p.y - c0.y) < R) want = { ...side, corner, c0, p };
        }
      }
    }
    const cur = this.peel;
    if (cur && (!want || cur.leaf !== this.leaves[want.k] || cur.fold.corner !== want.corner)) {
      // la esquina vuelve a su sitio
      this.peel = null;
      if (cur.mode === 'peel') cur.fold.follow(cur.fold.c0, () => cur.finish());
    }
    if (!want) return;
    let h = this.peel;
    if (!h) {
      const leaf = this.leaves[want.k];
      const existing = this.folds.get(leaf);
      if (existing && existing.mode !== 'peel') return;
      if (existing && (existing.fold.corner !== want.corner || existing.dir !== want.dir)) existing.finish();
      h = this.startFold(want.k, want.dir, 0, { corner: want.corner });
      if (!h) return;
      h.mode = 'peel';
      this.peel = h;
    }
    const { c0, p } = want;
    const inward = { x: -want.dir, y: want.corner === 'top' ? 1 : -1 };
    let vx = (p.x - c0.x) * 0.55 + inward.x * this.pw * 0.07;
    let vy = (p.y - c0.y) * 0.55 + inward.y * this.pw * 0.07;
    const len = Math.hypot(vx, vy);
    const max = this.pw * 0.24;
    if (len > max) {
      vx *= max / len;
      vy *= max / len;
    }
    h.fold.follow({ x: c0.x + vx, y: c0.y + vy });
  }

  dragStart(e) {
    if (!this.handReady || e.button !== 0 || e.target.closest('a, button')) return;
    const p = this.toBook(e.clientX, e.clientY);
    if (p.y < 0 || p.y > this.ph || Math.abs(p.x) > this.pw) return;
    const dir = p.x >= 0 ? 1 : -1;
    const k = dir > 0 ? this.spread : this.spread - 1;
    const leaf = this.leaves[k];
    if (!leaf) return;
    const mode = this.folds.get(leaf)?.mode;
    if (mode === 'turn' || mode === 'drag') return;
    this.drag = { k, dir, id: e.pointerId, x0: e.clientX, y0: e.clientY, p0: p, started: false, vx: 0, lx: e.clientX, lt: e.timeStamp };
  }

  dragMove(e) {
    const d = this.drag;
    if (!d || e.pointerId !== d.id) return;
    const p = this.toBook(e.clientX, e.clientY);
    if (!d.started) {
      if (Math.hypot(e.clientX - d.x0, e.clientY - d.y0) < 6) return;
      d.started = true;
      try {
        this.stage.setPointerCapture(e.pointerId);
      } catch {}
      const corner = d.p0.y < this.ph / 2 ? 'top' : 'bottom';
      const leaf = this.leaves[d.k];
      const existing = this.folds.get(leaf);
      if (existing && (existing.fold.corner !== corner || existing.dir !== d.dir)) existing.finish();
      const h = this.startFold(d.k, d.dir, 0, { corner });
      if (!h) {
        this.drag = null;
        return;
      }
      if (this.peel === h) this.peel = null;
      h.mode = 'drag';
      h.fold.stop();
      d.h = h;
      // la esquina se mueve con el dedo/ratón, sin saltar
      d.off = { x: h.fold.c.x - p.x, y: h.fold.c.y - p.y };
      this.el.classList.add('is-dragging');
      this.markTurned();
    }
    const dt = Math.max(1, e.timeStamp - d.lt);
    d.vx = 0.6 * d.vx + 0.4 * ((e.clientX - d.lx) / dt);
    d.lx = e.clientX;
    d.lt = e.timeStamp;
    d.h.fold.set({ x: p.x + d.off.x, y: p.y + d.off.y });
  }

  dragEnd(e, cancelled = false) {
    const d = this.drag;
    if (!d || e.pointerId !== d.id) return;
    this.drag = null;
    if (!d.started) return; // fue un clic: lo atiende onPageClick
    this.el.classList.remove('is-dragging');
    this.suppressClick = true;
    setTimeout(() => (this.suppressClick = false), 0);
    const h = d.h;
    const f = h.fold;
    if (h.done) return;
    const fling = -d.dir * d.vx; // velocidad en el sentido de pasar (px/ms)
    const complete = !cancelled && (f.progress > 0.5 || (fling > 0.3 && f.progress > 0.03));
    if (complete) {
      this.spread += d.dir;
      this.applySpread(true);
      h.mode = 'turn';
      const left = Math.abs(f.c.x - f.cEnd.x) / (2 * this.pw);
      const dur = 240 + 560 * left;
      this.sound.flip(dur / 1000);
      f.play({ to: f.cEnd, duration: dur, lift: this.ph * 0.08 * left }, () => h.finish());
    } else {
      h.mode = 'return';
      const back = Math.hypot(f.c.x - f.c0.x, f.c.y - f.c0.y) / (2 * this.pw);
      f.play({ to: f.c0, duration: 220 + 520 * back }, () => h.finish());
    }
  }

  trapFocus(e) {
    const items = [...this.el.querySelectorAll('a[href], button:not([disabled])')].filter(
      (n) => !n.closest('[inert]') && n.offsetParent !== null
    );
    if (!items.length) return;
    const first = items[0];
    const last = items[items.length - 1];
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  }
}
