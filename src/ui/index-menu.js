// Panel "Índice": lista de revistas para saltar a cualquiera.
import { magazines } from '../data/cv.js';
import { getLang, t } from '../i18n.js';
import { L, magazineSubtitle, pad2, escapeHtml as e } from '../lib/format.js';

export class IndexMenu {
  constructor({ onPick }) {
    this.onPick = onPick;
    this.isOpen = false;
    this.current = 0;
    const el = document.createElement('div');
    el.className = 'index';
    el.hidden = true;
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-modal', 'true');
    el.setAttribute('aria-labelledby', 'index-title');
    el.innerHTML = `
      <div class="index__backdrop" data-close></div>
      <div class="index__panel">
        <div class="index__head">
          <h2 id="index-title" class="index__title"></h2>
          <button type="button" class="pill" data-close-btn><span class="index__close"></span> <span aria-hidden="true">✕</span></button>
        </div>
        <ol class="index__list"></ol>
      </div>`;
    document.body.append(el);
    this.el = el;
    el.querySelector('[data-close]').addEventListener('click', () => this.close());
    el.querySelector('[data-close-btn]').addEventListener('click', () => this.close());
    el.querySelector('.index__list').addEventListener('click', (ev) => {
      const b = ev.target.closest('[data-pick]');
      if (b) {
        this.close(false);
        this.onPick(Number(b.dataset.pick));
      }
    });
    document.addEventListener('keydown', (ev) => {
      if (this.isOpen && ev.key === 'Escape') {
        ev.preventDefault();
        this.close();
      }
    });
    this.render();
  }

  render() {
    const lang = getLang();
    const T = t();
    this.el.querySelector('.index__title').textContent = T.index;
    this.el.querySelector('.index__close').textContent = T.close;
    this.el.querySelector('.index__list').innerHTML = magazines
      .map(
        (m, i) => `<li><button type="button" data-pick="${i}" class="${i === this.current ? 'is-current' : ''}">
          <span class="index__n">${pad2(i + 1)}</span>
          <span class="index__name">${e(L(m.title, lang))}</span>
          <span class="index__sub">${e(magazineSubtitle(m, lang))}</span>
          <i class="index__dot" style="background:${e(m.accent || '#6b6457')}"></i>
        </button></li>`
      )
      .join('');
  }

  open(current = 0) {
    this.current = current;
    this.render();
    this.prevFocus = document.activeElement;
    this.isOpen = true;
    clearTimeout(this.hideTimer);
    this.el.hidden = false;
    document.getElementById('app')?.setAttribute('inert', '');
    requestAnimationFrame(() => this.el.classList.add('is-open'));
    (this.el.querySelector('.is-current') || this.el.querySelector('[data-pick]'))?.focus({ preventScroll: true });
  }

  close(restoreFocus = true) {
    if (!this.isOpen) return;
    this.isOpen = false;
    this.el.classList.remove('is-open');
    document.getElementById('app')?.removeAttribute('inert');
    clearTimeout(this.hideTimer);
    this.hideTimer = setTimeout(() => (this.el.hidden = true), 260);
    if (restoreFocus) this.prevFocus?.focus?.({ preventScroll: true });
  }
}
