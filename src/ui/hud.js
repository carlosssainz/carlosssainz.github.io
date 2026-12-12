// Interfaz sobre la calle: barra superior, rótulo de la revista actual,
// regla lateral, botones de sonido y animaciones, y etiqueta junto al cursor.
import { magazines, profile } from '../data/cv.js';
import { getLang, t } from '../i18n.js';
import { L, magazineSubtitle, pad2, escapeHtml as e } from '../lib/format.js';
import { prefersReduced, systemPrefersReduced, hasChoice } from '../lib/motion.js';

const SUN = `<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><circle cx="12" cy="12" r="4.2" fill="none" stroke="currentColor" stroke-width="1.6"/><g stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M5.3 18.7l1.6-1.6M17.1 6.9l1.6-1.6"/></g></svg>`;
const MOON = `<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M19.5 14.6A7.6 7.6 0 0 1 9.4 4.5a7.6 7.6 0 1 0 10.1 10.1Z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/></svg>`;
const SOUND = `<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path class="eq eq1" d="M6 9v6"/><path class="eq eq2" d="M10 6v12"/><path class="eq eq3" d="M14 8.5v7"/><path class="eq eq4" d="M18 10.5v3"/></g></svg>`;
const SOUND_OFF = `<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M6 12h0.01M10 12h0.01M14 12h0.01M18 12h0.01"/></g></svg>`;
const WIND = `<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M3 9h11a2.5 2.5 0 1 0-2.5-2.5"/><path d="M3 13h15a2.5 2.5 0 1 1-2.5 2.5"/><path d="M3 17h6"/></g></svg>`;
const WIND_OFF = `<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M3 9h11a2.5 2.5 0 1 0-2.5-2.5"/><path d="M3 13h15a2.5 2.5 0 1 1-2.5 2.5"/><path d="M3 17h6"/><path d="M4 4l16 16"/></g></svg>`;

export class Hud {
  constructor(root, { mode, onIndex, onContact, onTheme, onLang, onJump, onOpen, onSound, onMotion }) {
    this.root = root;
    this.mode = mode; // 'street' | 'fallback'
    this.current = -1;
    this.night = false;
    this.sound = true;
    this.handlers = { onIndex, onContact, onTheme, onLang, onJump, onOpen, onSound, onMotion };
    const total = magazines.length;

    root.innerHTML = `
      <header class="hud-top">
        <div class="brand">
          <span class="brand__name">${e(profile.name)}</span>
          <span class="brand__role"></span>
        </div>
        <nav class="hud-actions">
          <button type="button" class="pill pill--icon" data-theme-toggle></button>
          <button type="button" class="pill pill--lang" data-lang-toggle><span data-l="es">ES</span><span class="pill__sep">/</span><span data-l="en">EN</span></button>
          <button type="button" class="pill" data-index><span class="t-index"></span><sup>${pad2(total)}</sup></button>
          <button type="button" class="pill pill--hide-sm" data-contact><span class="t-contact"></span></button>
        </nav>
      </header>
      ${
        mode === 'street'
          ? `<div class="hud-caption">
        <p class="cap__count"><b></b> / ${pad2(total)}</p>
        <h1 class="cap__title"></h1>
        <p class="cap__sub"><i class="cap__dot"></i><span></span></p>
        <p class="cap__intro"></p>
        <div class="cap__actions">
          <button type="button" class="pill cap__open" data-open><span class="cap__openText"></span><span class="cap__arrow" aria-hidden="true">→</span></button>
          <span class="cap__hintText"></span>
        </div>
      </div>
      <nav class="rail" aria-label="Revistas">${magazines
        .map((m, i) => `<button type="button" class="rail__tick" data-jump="${i}"><span class="rail__label"></span></button>`)
        .join('')}</nav>`
          : `<div class="hud-fallback-title"><h1 class="fb__title">${e(profile.name)}</h1><p class="fb__hint"></p></div>`
      }
      <div class="hud-dock">
        <button type="button" class="pill pill--icon" data-sound-toggle></button>
        <button type="button" class="pill pill--icon" data-motion-toggle></button>
      </div>`;

    // etiqueta que acompaña al cursor sobre una revista
    this.tag = document.createElement('div');
    this.tag.className = 'cursor-tag';
    this.tag.setAttribute('aria-hidden', 'true');
    this.tag.innerHTML = '<span></span>';
    document.body.append(this.tag);

    root.querySelector('[data-theme-toggle]').addEventListener('click', () => this.handlers.onTheme());
    root.querySelector('[data-lang-toggle]').addEventListener('click', () => this.handlers.onLang());
    root.querySelector('[data-index]').addEventListener('click', () => this.handlers.onIndex());
    root.querySelector('[data-contact]').addEventListener('click', () => this.handlers.onContact());
    root.querySelector('[data-sound-toggle]').addEventListener('click', () => this.handlers.onSound?.());
    root.querySelector('[data-motion-toggle]').addEventListener('click', () => this.handlers.onMotion?.());
    root.querySelectorAll('[data-jump]').forEach((b) =>
      b.addEventListener('click', () => this.handlers.onJump(Number(b.dataset.jump)))
    );
    root.querySelector('[data-open]')?.addEventListener('click', () => this.handlers.onOpen(this.current));
    this.render();
  }

  setTheme(night) {
    this.night = night;
    const btn = this.root.querySelector('[data-theme-toggle]');
    btn.innerHTML = night ? MOON : SUN;
    btn.setAttribute('aria-label', night ? t().themeNight : t().themeDay);
    btn.title = btn.getAttribute('aria-label');
  }

  setSound(on) {
    this.sound = on;
    const btn = this.root.querySelector('[data-sound-toggle]');
    btn.innerHTML = on ? SOUND : SOUND_OFF;
    btn.classList.toggle('is-playing', on);
    btn.setAttribute('aria-pressed', String(on));
    btn.setAttribute('aria-label', on ? t().soundOn : t().soundOff);
    btn.title = btn.getAttribute('aria-label');
  }

  setMotion() {
    const full = !prefersReduced();
    const btn = this.root.querySelector('[data-motion-toggle]');
    // con texto si están apagadas (para volver a activarlas) o si el sistema
    // pide reducir movimiento y aún no se ha elegido (para poder quitarlas)
    const labeled = !full || (systemPrefersReduced() && !hasChoice());
    const label = full ? t().motionOn : t().motionOff;
    btn.innerHTML = `${full ? WIND : WIND_OFF}${labeled ? `<span>${e(label)}</span>` : ''}`;
    btn.classList.toggle('pill--labeled', labeled);
    btn.setAttribute('aria-pressed', String(full));
    btn.setAttribute('aria-label', full ? t().motionOn : t().motionOff);
    btn.title = btn.getAttribute('aria-label');
  }

  render() {
    const T = t();
    const lang = getLang();
    this.root.querySelector('.brand__role').textContent = `${profile.role} · ${T.location}`;
    this.root.querySelector('.t-index').textContent = T.index;
    this.root.querySelector('.t-contact').textContent = T.contact;
    const langBtn = this.root.querySelector('[data-lang-toggle]');
    langBtn.setAttribute('aria-label', T.langSwitch);
    langBtn.title = T.langSwitch;
    langBtn.querySelectorAll('[data-l]').forEach((s) => s.classList.toggle('is-on', s.dataset.l === lang));
    this.setTheme(this.night);
    this.setSound(this.sound);
    this.setMotion();
    this.tag.querySelector('span').textContent = T.open;

    if (this.mode === 'street') {
      const coarse = matchMedia('(pointer: coarse)').matches;
      this.root.querySelector('.cap__hintText').textContent = coarse ? T.hintTouch : T.hint;
      this.root.querySelector('.cap__openText').textContent = T.open;
      this.root.querySelector('.rail').setAttribute('aria-label', T.magazinesLabel);
      this.root.querySelectorAll('.rail__tick').forEach((b, i) => {
        const title = L(magazines[i].title, lang);
        b.querySelector('.rail__label').textContent = title;
        b.setAttribute('aria-label', `${pad2(i + 1)} · ${title}`);
      });
      const cur = this.current;
      this.current = -1;
      this.setCurrent(Math.max(0, cur), true);
    } else {
      this.root.querySelector('.fb__hint').textContent = T.hintFallback;
    }
  }

  setCurrent(i, instant = false) {
    if (this.mode !== 'street' || i === this.current) return;
    this.current = i;
    const mag = magazines[i];
    const lang = getLang();
    const T = t();
    const cap = this.root.querySelector('.hud-caption');
    const apply = () => {
      cap.querySelector('.cap__count b').textContent = pad2(i + 1);
      cap.querySelector('.cap__title').textContent = L(mag.title, lang);
      cap.querySelector('.cap__sub span').textContent = magazineSubtitle(mag, lang);
      cap.querySelector('.cap__intro').textContent = mag.intro ? L(mag.intro, lang) : '';
      cap.querySelector('.cap__dot').style.background = mag.accent || '#6b6457';
      cap.querySelector('[data-open]').setAttribute('aria-label', `${T.open}: ${L(mag.title, lang)}`);
    };
    this.root.querySelectorAll('.rail__tick').forEach((b, k) => {
      b.classList.toggle('is-current', k === i);
      if (k === i) b.setAttribute('aria-current', 'true');
      else b.removeAttribute('aria-current');
    });
    clearTimeout(this.swapTimer);
    if (instant || prefersReduced()) {
      apply();
      cap.classList.remove('is-swapping');
      return;
    }
    cap.classList.add('is-swapping');
    this.swapTimer = setTimeout(() => {
      apply();
      cap.classList.remove('is-swapping');
    }, 200);
  }

  /** Atenúa el rótulo mientras la cámara salta entre dos revistas. */
  setBetween(amount) {
    if (this.mode !== 'street') return;
    this.root.querySelector('.hud-caption').style.setProperty('--between', amount.toFixed(3));
  }

  /** Quieto un rato delante de una revista: el botón Abrir llama la atención. */
  setIdle(on) {
    if (this.mode !== 'street') return;
    this.root.querySelector('.hud-caption').classList.toggle('is-idle', on);
  }

  /** Mueve la etiqueta "Abrir" junto al cursor. */
  moveTag(x, y) {
    this.tag.style.transform = `translate3d(${Math.round(x)}px, ${Math.round(y)}px, 0)`;
  }
}
