// Lector de revistas: la revista se levanta del suelo, viene hacia ti, se abre
// (con un pequeño abanico de páginas) y se hojea. Al cerrar se cierra y vuelve
// a posarse en el suelo, en su sitio.
// Escritorio: doble página; las hojas son de papel blando (ver turner.js).
// Móvil: una página, deslizar.
import { magazines } from '../data/cv.js';
import { buildPages } from '../render/pages.js';
import { getLang, t } from '../i18n.js';
import { L } from '../lib/format.js';
import { prefersReduced } from '../lib/motion.js';
import { turnLeaf } from './turner.js';

const TURN_MS = 1050; // paso de hoja con papel blando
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
    this.turners = new Map(); // hoja -> animación en curso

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
    this.bindSwipe();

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
    // al abrir la portada, las primeras hojas se levantan un poco y vuelven a caer
    // (siempre queda una hoja quieta debajo, para que no se vea el fondo)
    if (!this.reduced) {
      const last = Math.min(3, this.leaves.length - 2);
      for (let k = 1; k <= last; k++) {
        this.animateLeaf(k, 1, k, {
          mode: 'riffle',
          amount: [0, 0.15, 0.09, 0.05][k],
          duration: 1150 + k * 90,
          settle: 260,
          delay: 130 + (k - 1) * 110,
          zStart: 2500 - k,
          zEnd: 2500 - k,
        });
      }
    }
  }

  /** La tapa se levanta un poco con el aire (revista cerrada, mientras vuela). */
  flutter(amount, duration, delay = 0) {
    if (this.mode !== 'double' || this.spread !== 0 || this.reduced || this.leaves.length < 2) return;
    this.animateLeaf(0, 1, 0, { mode: 'riffle', amount, duration, delay, settle: 220, zStart: 2500, zEnd: 2500 });
  }

  /**
   * Anima una hoja con papel blando (turner.js). Mientras dura, la hoja de
   * verdad está oculta y ya en su posición final.
   */
  animateLeaf(k, dir, n, opts = {}) {
    const leaf = this.leaves[k];
    if (!leaf) return;
    this.turners.get(leaf)?.cancel();
    leaf.classList.remove('is-riffle');
    leaf.classList.add('is-ghost', 'is-turning');
    const book = this.book;
    const handle = turnLeaf(book, leaf, {
      dir,
      pw: this.pw,
      zStart: 3000 - n,
      zEnd: 3100 + n,
      cast: { left: k > 0, right: k + 1 < this.leaves.length },
      ...opts,
      onDone: () => {
        if (this.turners.get(leaf) === handle) this.turners.delete(leaf);
        leaf.classList.remove('is-ghost', 'is-turning');
        if (book === this.book) this.applySpread(false);
      },
    });
    handle.mode = opts.mode || 'turn';
    this.turners.set(leaf, handle);
  }

  stopTurners() {
    [...this.turners.values()].forEach((h) => h.cancel());
    this.turners.clear();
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
      this.stopTurners();
      this.book.style.setProperty('--book-ms', '640ms');
      const turning = this.spread;
      this.spread = 0;
      const dur = 680;
      const gap = 60;
      for (let n = 0; n < turning; n++) {
        this.animateLeaf(turning - 1 - n, -1, n, { duration: dur, settle: 150, delay: n * gap });
      }
      this.applySpread(true);
      this.sound.flip(dur / 1000);
      if (turning > 2) this.sound.flip(dur / 1000, 0.12);
      wait = dur + gap * (turning - 1) + 90;
    } else if (this.mode === 'single') {
      this.strip.scrollLeft = 0;
      this.el.classList.add('is-flying');
    }
    clearTimeout(this.closeTimer);
    this.closeTimer = setTimeout(() => {
      this.el.classList.add('is-flying');
      this.el.classList.remove('is-open');
      this.stopTurners();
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
    this.stopTurners();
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
    this.stopTurners();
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

  step(dir, byUser = false) {
    if (byUser) this.markTurned();
    if (this.mode === 'double') this.goSpread(this.spread + dir);
    else this.goPage(this.page + dir);
  }

  markTurned() {
    this.turned = true;
    this.el.classList.add('has-turned');
  }

  goSpread(target, stagger = 0) {
    const leaves = this.leaves.length;
    target = Math.max(0, Math.min(leaves, target));
    if (target === this.spread) return;
    const dir = Math.sign(target - this.spread);
    const steps = Math.abs(target - this.spread);
    const book = this.book;
    // varias hojas seguidas (índice): algo más rápidas
    const duration = steps > 1 ? 900 : TURN_MS;
    for (let n = 0; n < steps; n++) {
      setTimeout(() => {
        if (!this.isOpen || book !== this.book) return;
        const k = dir > 0 ? this.spread : this.spread - 1;
        const leaf = this.leaves[k];
        if (!leaf) return;
        // si esa hoja todavía está en el aire pasándose, se espera (un abanico sí se interrumpe)
        if (this.turners.get(leaf)?.mode === 'turn') return;
        if (n < 3) this.sound.flip(this.reduced ? 0.35 : duration / 1000);
        this.spread += dir;
        if (this.reduced) {
          leaf.style.zIndex = 1000 + n;
          leaf.classList.add('is-turning');
          this.applySpread(true, k);
          clearTimeout(leaf._t);
          leaf._t = setTimeout(() => {
            leaf.classList.remove('is-turning');
            this.applySpread(false);
          }, 0);
        } else {
          this.animateLeaf(k, dir, n, { duration });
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
    if (this.mode !== 'double') return;
    const page = e.target.closest('.page');
    if (!page) return;
    if (page.classList.contains('page--front')) this.step(1, true);
    else this.step(-1, true);
  }

  bindSwipe() {
    let x0 = null;
    let y0 = null;
    this.stage.addEventListener('pointerdown', (e) => {
      if (this.mode !== 'double' || e.pointerType === 'mouse') return;
      x0 = e.clientX;
      y0 = e.clientY;
    });
    this.stage.addEventListener('pointerup', (e) => {
      if (x0 == null) return;
      const dx = e.clientX - x0;
      const dy = e.clientY - y0;
      x0 = null;
      if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) this.step(dx < 0 ? 1 : -1, true);
    });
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
