// Arranque: portadas, calle (o versión sencilla), interfaz, índice, lector y sonido.
import '@fontsource-variable/inter-tight/index.css';
import '@fontsource/instrument-serif/400.css';
import '@fontsource/instrument-serif/400-italic.css';
import '@fontsource/ibm-plex-mono/400.css';
import '@fontsource/ibm-plex-mono/500.css';
import '@fontsource/archivo-narrow/700.css';
import './styles/main.css';

import { magazines, profile } from './data/cv.js';
import { apply as applyLang, getLang, setLang, onLangChange } from './i18n.js';
import { loadCoverFonts, drawCover } from './scene/covers.js';
import { webglAvailable, Street } from './scene/street.js';
import { Hud } from './ui/hud.js';
import { IndexMenu } from './ui/index-menu.js';
import { Reader } from './ui/reader.js';
import { mountFallback } from './ui/fallback.js';
import { prefersReduced, onReducedChange, setReduced } from './lib/motion.js';
import { Sound } from './lib/sound.js';

const root = document.documentElement;
const params = new URLSearchParams(location.search);
const total = magazines.length;
const clampIndex = (i) => Math.max(0, Math.min(total - 1, i));

function loadImage(src) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

/** Normaliza la rueda del ratón / trackpad a píxeles. */
function wheelDelta(e) {
  const k = e.deltaMode === 1 ? 32 : e.deltaMode === 2 ? window.innerHeight : 1;
  return (Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX) * k;
}

async function main() {
  if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
  applyLang();
  // El contenido estático queda para buscadores y para quien no tenga JS.
  const staticCv = document.getElementById('static-cv');
  staticCv.inert = true;
  staticCv.setAttribute('aria-hidden', 'true');

  const [photo] = await Promise.all([loadImage(profile.photo), loadCoverFonts()]);

  /* ---------- portadas ---------- */
  const covers = magazines.map(() => document.createElement('canvas'));
  const coverUrls = new Map();
  const drawAll = () => {
    covers.forEach((c, i) => drawCover(c, magazines[i], { idx: i, total, lang: getLang(), photo }));
    coverUrls.clear();
  };
  drawAll();
  const getCover = (i) => {
    if (!coverUrls.has(i)) coverUrls.set(i, covers[i].toDataURL('image/jpeg', 0.9));
    return coverUrls.get(i);
  };

  /* ---------- tema y sonido ---------- */
  let night = root.dataset.theme === 'night';
  const sound = new Sound();

  /* ---------- modo ---------- */
  const useStreet = !params.has('nowebgl') && webglAvailable();
  let street = null;
  let fallback = null;

  const app = document.getElementById('app');
  const hudRoot = document.createElement('div');
  hudRoot.className = 'hud';
  app.append(hudRoot);

  const currentIndex = () => (street ? clampIndex(Math.round(street.progress)) : 0);

  /* ---------- lector ---------- */
  const reader = new Reader({
    getCover,
    getRect: (i) => street?.screenRect(i) ?? fallback?.rect(i) ?? null,
    sound,
    onClose: (i) => {
      if (street) {
        street.setHidden(i, false);
        street.update(0);
        street.render(); // sin parpadeo entre el lector y la calle
        street.pause(false);
      }
    },
    onNext: (j) => {
      // se desvanece, la calle avanza hasta la siguiente y esta se abre
      reader.close({ land: false });
      setTimeout(() => goTo(j, { open: true }), prefersReduced() ? 0 : 360);
    },
  });

  function openMagazine(i, opts = {}) {
    if (reader.isOpen) return;
    if (street) {
      street.setHover(-1);
      root.classList.remove('is-pointing');
      const fromRect = opts.fromRect ?? street.screenRect(i);
      street.setHidden(i, true);
      street.pause(true);
      reader.open(i, { fromRect });
    } else {
      reader.open(i, { fromRect: opts.fromRect ?? fallback?.rect(i) });
    }
  }

  function setHash(i) {
    const id = magazines[i]?.id;
    if (id && location.hash !== `#${id}`) history.replaceState(null, '', `#${id}`);
  }

  let openWait = 0;
  /** Va a la revista i (y la abre si se pide). */
  function goTo(i, { open = false, instant = false } = {}) {
    i = clampIndex(i);
    cancelAnimationFrame(openWait);
    if (street) {
      const from = street.progress;
      if (instant || prefersReduced()) {
        street.jumpTo(i);
        street.update(0);
        hud.setCurrent(i, true);
        if (open) openMagazine(i);
      } else {
        street.travelTo(i);
        if (i !== from) sound.rustle(Math.min(1.3, 0.8 + Math.abs(i - from) * 0.15));
        if (open) {
          // espera a que la cámara llegue antes de levantarla
          const t0 = performance.now();
          const wait = () => {
            if (Math.abs(street.smoothProgress - i) < 0.025 || performance.now() - t0 > 3000) {
              street.jumpTo(i);
              street.update(0);
              openMagazine(i);
            } else openWait = requestAnimationFrame(wait);
          };
          openWait = requestAnimationFrame(wait);
        }
      }
      setHash(i);
    } else {
      fallback.focus(i);
      if (open) setTimeout(() => openMagazine(i), prefersReduced() ? 0 : 350);
    }
  }

  /* ---------- interfaz ---------- */
  const indexMenu = new IndexMenu({ onPick: (i) => goTo(i) });
  const contactIndex = Math.max(0, magazines.findIndex((m) => m.id === 'contact'));

  const hud = new Hud(hudRoot, {
    mode: useStreet ? 'street' : 'fallback',
    onIndex: () => indexMenu.open(currentIndex()),
    onContact: () => goTo(contactIndex, { open: true }),
    onTheme: () => {
      night = !night;
      root.dataset.theme = night ? 'night' : 'day';
      try {
        localStorage.setItem('cv-theme', root.dataset.theme);
      } catch {}
      hud.setTheme(night);
      street?.setNight(night);
      if (street?.paused) street.pause(true);
    },
    onLang: () => setLang(getLang() === 'es' ? 'en' : 'es'),
    onJump: (i) => goTo(i),
    onOpen: (i) => openMagazine(i),
    onSound: () => sound.toggle(),
    onMotion: () => setReduced(!prefersReduced()),
  });
  hud.setTheme(night);
  hud.setSound(sound.enabled);
  sound.onChange((on) => hud.setSound(on));
  onReducedChange((r) => {
    hud.setMotion();
    street?.setReduced(r);
  });

  onLangChange(() => {
    drawAll();
    covers.forEach((_, i) => street?.refreshCover(i));
    hud.render();
    indexMenu.render();
    reader.refresh();
    fallback?.refresh();
  });

  /* ---------- calle o versión sencilla ---------- */
  if (useStreet) {
    try {
      street = new Street(document.getElementById('street'), covers, { night, reduced: prefersReduced() });
    } catch (err) {
      console.warn('WebGL no disponible, uso la versión sencilla.', err);
      street = null;
    }
  }

  if (import.meta.env.DEV) window.__cv = { street, reader, hud, sound, goTo };

  if (street) {
    root.classList.add('is-street');
    document.getElementById('scroller').innerHTML = '';
    window.scrollTo(0, 0);

    // revista inicial desde el enlace (#experience, #contact…)
    const fromHash = magazines.findIndex((m) => `#${m.id}` === location.hash);
    if (fromHash > 0) street.jumpTo(fromHash);
    hud.setCurrent(currentIndex(), true);

    const blocked = () => reader.isOpen || indexMenu.isOpen;

    /* --- rueda / trackpad: un gesto = una revista --- */
    let acc = 0;
    let lastWheel = 0;
    let lastMag = 0;
    let armed = true;
    window.addEventListener(
      'wheel',
      (e) => {
        if (blocked() || e.ctrlKey) return;
        e.preventDefault();
        const now = performance.now();
        const dy = wheelDelta(e);
        const mag = Math.abs(dy);
        const gap = now - lastWheel;
        lastWheel = now;
        // un gesto nuevo: tras una pausa, o si acelera de golpe sobre la inercia
        if (gap > 220 || (mag > lastMag * 1.8 && mag > 14)) armed = true;
        lastMag = mag;
        if (!armed) return;
        if (gap > 220) acc = 0;
        acc += dy;
        if (Math.abs(acc) > 28) {
          const dir = Math.sign(acc);
          acc = 0;
          armed = false;
          const next = clampIndex(currentIndex() + dir);
          if (next !== currentIndex()) goTo(next);
        }
      },
      { passive: false }
    );

    /* --- móvil: deslizar arriba/abajo (o a los lados) --- */
    let touch = null;
    window.addEventListener(
      'touchstart',
      (e) => {
        if (blocked() || e.touches.length !== 1) return;
        touch = { x: e.touches[0].clientX, y: e.touches[0].clientY, t: performance.now() };
      },
      { passive: true }
    );
    window.addEventListener(
      'touchmove',
      (e) => {
        if (touch && !blocked() && !e.target.closest?.('.index')) e.preventDefault();
      },
      { passive: false }
    );
    window.addEventListener('touchend', (e) => {
      if (!touch || blocked()) return (touch = null);
      const p = e.changedTouches[0];
      const dx = p.clientX - touch.x;
      const dy = p.clientY - touch.y;
      touch = null;
      const ax = Math.abs(dx);
      const ay = Math.abs(dy);
      if (Math.max(ax, ay) < 38) return; // un toque, no un deslizamiento
      const dir = ay >= ax ? Math.sign(-dy) : Math.sign(-dx);
      goTo(currentIndex() + dir);
    });

    /* --- cada fotograma: rótulo, sonido del viento, invitación a abrir --- */
    let last = -1;
    let idle = false;
    street.onFrame((p) => {
      const i = clampIndex(Math.round(p));
      if (i !== last) {
        last = i;
        hud.setCurrent(i);
      }
      const d = Math.abs(p - Math.round(p));
      hud.setBetween(Math.min(1, d * 2.2));
      sound.wind(street.windStrength);
      const nowIdle = street.still > 3.2;
      if (nowIdle !== idle) {
        idle = nowIdle;
        hud.setIdle(idle);
      }
    });

    /* --- pasar el ratón y hacer clic sobre la revista --- */
    const isUi = (el) => el.closest?.('.hud-top, .hud-caption, .hud-dock, .rail, .reader, .index');
    let hovered = -1;
    window.addEventListener('pointermove', (e) => {
      street.setPointer((e.clientX / window.innerWidth) * 2 - 1, (e.clientY / window.innerHeight) * 2 - 1);
      if (blocked() || e.pointerType !== 'mouse') return;
      hud.moveTag(e.clientX, e.clientY);
      const i = isUi(e.target) || street.moving ? -1 : street.pick(e.clientX, e.clientY);
      if (i !== hovered) {
        hovered = i;
        street.setHover(i);
        root.classList.toggle('is-pointing', i >= 0);
      }
    });
    window.addEventListener('click', (e) => {
      if (blocked() || isUi(e.target)) return;
      const i = street.pick(e.clientX, e.clientY);
      if (i >= 0) {
        hovered = -1;
        openMagazine(i);
      }
    });

    /* --- teclado: flechas para cambiar de revista, Intro para abrir --- */
    window.addEventListener('keydown', (e) => {
      if (blocked() || e.altKey || e.ctrlKey || e.metaKey) return;
      const tag = document.activeElement?.tagName;
      const onButton = tag === 'BUTTON' || tag === 'A';
      const i = currentIndex();
      if (['ArrowDown', 'ArrowRight', 'PageDown'].includes(e.key) || (e.key === ' ' && !onButton && !e.shiftKey)) {
        e.preventDefault();
        goTo(i + 1);
      } else if (['ArrowUp', 'ArrowLeft', 'PageUp'].includes(e.key) || (e.key === ' ' && !onButton && e.shiftKey)) {
        e.preventDefault();
        goTo(i - 1);
      } else if (e.key === 'Home') {
        e.preventDefault();
        goTo(0);
      } else if (e.key === 'End') {
        e.preventDefault();
        goTo(total - 1);
      } else if (e.key === 'Enter' && !onButton) {
        e.preventDefault();
        openMagazine(i);
      }
    });

    window.addEventListener('hashchange', () => {
      const j = magazines.findIndex((m) => `#${m.id}` === location.hash);
      if (j >= 0 && j !== currentIndex() && !blocked()) goTo(j);
    });

    requestAnimationFrame(() => root.classList.add('is-ready'));

    // entrada: la cámara llega desde un poco más atrás, con una ráfaga de viento
    if (!prefersReduced()) {
      const start = street.progress;
      // con enlace a una revista (#experience…) sale de menos lejos para no cambiar el rótulo
      const from = start - (start === 0 ? 0.9 : 0.45);
      street.jumpTo(from);
      street.update(0);
      hud.setCurrent(start, true);
      setTimeout(() => {
        if (!blocked() && street.progress === from) street.travelTo(start);
      }, 350);
    }
  } else {
    root.classList.add('is-fallback');
    fallback = mountFallback(app, covers, { onOpen: (i, o) => openMagazine(i, o) });
    root.classList.add('is-ready');
  }
}

main();
