// Versión sencilla (sin WebGL o con ?nowebgl=1): las portadas en rejilla
// sobre una acera dibujada con CSS. Abren el mismo lector.
import { magazines } from '../data/cv.js';
import { getLang } from '../i18n.js';
import { L, pad2 } from '../lib/format.js';

export function mountFallback(root, covers, { onOpen }) {
  const grid = document.createElement('div');
  grid.className = 'fallback';
  covers.forEach((canvas, i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'fallback__mag';
    b.dataset.i = i;
    b.style.setProperty('--r', `${((i * 37) % 7) - 3}deg`);
    canvas.setAttribute('aria-hidden', 'true');
    b.append(canvas);
    const label = document.createElement('span');
    label.className = 'visually-hidden';
    b.append(label);
    b.addEventListener('click', () => {
      const r = canvas.getBoundingClientRect();
      onOpen(i, {
        fromRect: { cx: r.left + r.width / 2, cy: r.top + r.height / 2, w: r.width, h: r.height, angle: 0 },
      });
    });
    grid.append(b);
  });
  root.append(grid);

  const labels = () =>
    grid.querySelectorAll('.fallback__mag').forEach((b, i) => {
      b.querySelector('.visually-hidden').textContent = `${pad2(i + 1)} · ${L(magazines[i].title, getLang())}`;
    });
  labels();

  return {
    refresh: labels,
    focus(i) {
      const b = grid.children[i];
      b?.scrollIntoView({ block: 'center', behavior: 'smooth' });
      b?.focus({ preventScroll: true });
    },
    rect(i) {
      const r = grid.children[i]?.querySelector('canvas').getBoundingClientRect();
      return r ? { cx: r.left + r.width / 2, cy: r.top + r.height / 2, w: r.width, h: r.height, angle: 0 } : null;
    },
  };
}
