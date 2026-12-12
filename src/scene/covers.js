// Portadas de las revistas dibujadas en canvas 2D. Se usan como textura en la
// calle (WebGL), como imagen en la versión sencilla y como portada en el lector.
// Diseño sobrio: papel claro, tipografía limpia, un color apagado por revista.
import { profile, ui } from '../data/cv.js';
import { L, yearRange, email, pad2, itemName } from '../lib/format.js';

export const COVER_W = 1024;
export const COVER_H = 1366;

const SANS = '"Inter Tight Variable", "Inter Tight", system-ui, sans-serif';
const SERIF = '"Instrument Serif", Georgia, serif';
const MONO = '"IBM Plex Mono", ui-monospace, monospace';
const NARROW = '"Archivo Narrow", "Arial Narrow", sans-serif';

const INK = '#1f1d1a';
const INK_SOFT = 'rgba(31,29,26,0.62)';
const M = 72; // margen

export async function loadCoverFonts() {
  if (!document.fonts?.load) return;
  const specs = [
    `400 40px ${SANS}`,
    `500 40px ${SANS}`,
    `600 40px ${SANS}`,
    `700 40px ${SANS}`,
    `400 40px ${SERIF}`,
    `italic 400 40px ${SERIF}`,
    `400 40px ${MONO}`,
    `500 40px ${MONO}`,
    `700 40px ${NARROW}`,
  ];
  try {
    await Promise.race([
      Promise.all(specs.map((s) => document.fonts.load(s, 'AÁÉaáé0123'))),
      new Promise((r) => setTimeout(r, 2500)),
    ]);
  } catch {}
}

/* ---------- utilidades de dibujo ---------- */

let grain = null;
function grainPattern(ctx) {
  if (!grain) {
    const c = document.createElement('canvas');
    c.width = c.height = 192;
    const g = c.getContext('2d');
    const img = g.createImageData(192, 192);
    for (let i = 0; i < img.data.length; i += 4) {
      const v = Math.random() * 255;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
      img.data[i + 3] = 14;
    }
    g.putImageData(img, 0, 0);
    grain = c;
  }
  return ctx.createPattern(grain, 'repeat');
}

function font(ctx, weight, size, family, style = '') {
  ctx.font = `${style} ${weight} ${Math.round(size)}px ${family}`.trim();
}

function spacing(ctx, px) {
  if ('letterSpacing' in ctx) ctx.letterSpacing = `${px}px`;
}

/** Tamaño de letra para que `text` quepa en `maxW` (sin pasar de maxSize). */
function fit(ctx, text, maxW, weight, maxSize, family, style = '') {
  font(ctx, weight, maxSize, family, style);
  const w = ctx.measureText(text).width;
  const size = w > maxW ? (maxSize * maxW) / w : maxSize;
  font(ctx, weight, size, family, style);
  return size;
}

function wrap(ctx, text, maxW) {
  const words = String(text).split(/\s+/);
  const lines = [];
  let line = '';
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > maxW && line) {
      lines.push(line);
      line = w;
    } else line = test;
  }
  if (line) lines.push(line);
  return lines;
}

function drawLines(ctx, lines, x, y, lh) {
  lines.forEach((l, i) => ctx.fillText(l, x, y + i * lh));
  return y + lines.length * lh;
}

function rule(ctx, x1, y, x2, w = 2, color = INK) {
  ctx.fillStyle = color;
  ctx.fillRect(x1, y - w / 2, x2 - x1, w);
}

function paper(ctx, color) {
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, COVER_W, COVER_H);
}

/** Acabado común: grano del papel, lomo grapado a la izquierda y canto de páginas. */
function finish(ctx) {
  ctx.save();
  ctx.fillStyle = grainPattern(ctx);
  ctx.fillRect(0, 0, COVER_W, COVER_H);

  // lomo
  const g = ctx.createLinearGradient(0, 0, 54, 0);
  g.addColorStop(0, 'rgba(0,0,0,0.20)');
  g.addColorStop(0.18, 'rgba(0,0,0,0.04)');
  g.addColorStop(0.3, 'rgba(255,255,255,0.10)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 54, COVER_H);

  // canto de páginas (derecha y abajo)
  ctx.globalAlpha = 0.18;
  for (let i = 0; i < 4; i++) {
    ctx.fillStyle = i % 2 ? '#ffffff' : '#000000';
    ctx.fillRect(COVER_W - 3 - i * 2, 0, 1, COVER_H);
    ctx.fillRect(0, COVER_H - 3 - i * 2, COVER_W, 1);
  }
  ctx.restore();
}

function header(ctx, d) {
  ctx.fillStyle = INK;
  font(ctx, 500, 27, SANS);
  spacing(ctx, 0);
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';
  ctx.fillText(profile.name, M, 92);
  font(ctx, 400, 23, MONO);
  ctx.textAlign = 'right';
  ctx.fillText(`${pad2(d.idx + 1)} / ${pad2(d.total)}`, COVER_W - M, 92);
  ctx.textAlign = 'left';
  rule(ctx, M, 118, COVER_W - M, 2);
}

function footer(ctx, d, text) {
  rule(ctx, M, COVER_H - 112, COVER_W - M, 1.5, INK_SOFT);
  ctx.fillStyle = INK_SOFT;
  font(ctx, 400, 22, MONO);
  ctx.textAlign = 'left';
  ctx.fillText(text ?? ui[d.lang].location, M, COVER_H - 72);
  ctx.textAlign = 'right';
  ctx.fillText(ui[d.lang].edition, COVER_W - M, COVER_H - 72);
  ctx.textAlign = 'left';
}

function entries(mag) {
  return mag.blocks.filter((b) => b.type === 'entry');
}

/** Lista de entradas al pie: empresa/centro, puesto y años. */
function entryList(ctx, d, list, top, opts = {}) {
  const x = opts.x ?? M;
  const right = COVER_W - M;
  const maxW = right - x - 200;
  let y = top;
  for (const e of list) {
    rule(ctx, x, y, right, 2);
    y += 62;
    ctx.fillStyle = INK;
    font(ctx, 600, opts.orgSize ?? 46, SANS);
    const orgLines = wrap(ctx, L(e.org, d.lang), maxW);
    y = drawLines(ctx, orgLines, x, y, (opts.orgSize ?? 46) * 1.1);
    font(ctx, 400, 23, MONO);
    ctx.textAlign = 'right';
    ctx.fillStyle = INK_SOFT;
    ctx.fillText(yearRange(e, d.lang), right, y - (opts.orgSize ?? 46) * 1.1 * orgLines.length + 2);
    ctx.textAlign = 'left';
    ctx.fillStyle = INK_SOFT;
    font(ctx, 400, 29, SANS);
    const roleLines = wrap(ctx, L(e.role, d.lang), right - x);
    y = drawLines(ctx, roleLines.slice(0, 2), x, y + 2, 37);
    y += 24;
  }
  return y;
}

/* ---------- estilos de portada ---------- */

const styles = {
  profile(ctx, mag, d) {
    paper(ctx, '#ece6dc');
    header(ctx, d);
    const photo = d.photo;
    if (photo) {
      const bx = M, by = 160, bw = COVER_W - 2 * M, bh = 820;
      const s = Math.max(bw / photo.naturalWidth, bh / photo.naturalHeight);
      const sw = bw / s, sh = bh / s;
      const sx = (photo.naturalWidth - sw) / 2;
      const sy = Math.max(0, (photo.naturalHeight - sh) * 0.3);
      ctx.drawImage(photo, sx, sy, sw, sh, bx, by, bw, bh);
      ctx.fillStyle = 'rgba(236,230,220,0.06)';
      ctx.fillRect(bx, by, bw, bh);
      ctx.fillStyle = INK;
      font(ctx, 400, 128, SERIF);
      ctx.fillText('Carlos', M - 4, 1104);
      ctx.fillText('Sainz Sueiro', M - 4, 1214);
      ctx.fillStyle = INK_SOFT;
      font(ctx, 400, 28, SANS);
      ctx.fillText(`${profile.role} · ${L(profile.location, d.lang)}`, M, 1262);
      footer(ctx, d, L(mag.title, d.lang));
      return;
    }
    // Sin foto: portada tipográfica
    ctx.fillStyle = INK;
    const names = ['Carlos', 'Sainz', 'Sueiro'];
    const size = fit(ctx, 'Sueiro', COVER_W - 2 * M, 400, 255, SERIF);
    names.forEach((n, i) => ctx.fillText(n, M - 8, 360 + i * size * 0.92));
    const y0 = 360 + 2 * size * 0.92 + 80;
    rule(ctx, M, y0, COVER_W - M, 2);
    ctx.fillStyle = d.accent;
    ctx.fillRect(M, y0 + 46, 22, 22);
    ctx.fillStyle = INK;
    font(ctx, 500, 34, SANS);
    ctx.fillText(L(mag.subtitle, d.lang), M + 40, y0 + 68);
    ctx.fillStyle = INK_SOFT;
    font(ctx, 400, 30, SANS);
    const about = mag.blocks.find((b) => b.type === 'text');
    if (about) {
      const lines = wrap(ctx, L(about.paragraphs[0], d.lang), COVER_W - 2 * M - 40);
      drawLines(ctx, lines.slice(0, 3), M + 40, y0 + 126, 42);
    }
    footer(ctx, d, L(mag.title, d.lang));
  },

  experience(ctx, mag, d) {
    paper(ctx, '#eee8de');
    header(ctx, d);
    ctx.fillStyle = INK;
    const title = L(mag.title, d.lang).toUpperCase();
    const size = fit(ctx, title, COVER_W - 2 * M, 700, 300, NARROW);
    ctx.fillText(title, M - 6, 160 + size * 0.86);
    ctx.fillStyle = d.accent;
    ctx.fillRect(M, 200 + size * 0.86, 140, 12);

    // bloque intermedio: puestos en grande y discretos
    ctx.fillStyle = INK_SOFT;
    font(ctx, 400, 30, MONO);
    const list = entries(mag);
    let y = 330 + size * 0.86;
    list.forEach((e, i) => {
      ctx.fillText(`${pad2(i + 1)}`, M, y);
      ctx.fillStyle = INK;
      font(ctx, 400, 54, SERIF, 'italic');
      const lines = wrap(ctx, L(e.role, d.lang), COVER_W - 2 * M - 90);
      y = drawLines(ctx, lines.slice(0, 2), M + 90, y, 58) + 30;
      ctx.fillStyle = INK_SOFT;
      font(ctx, 400, 30, MONO);
    });

    entryList(ctx, d, list, Math.max(y + 40, COVER_H - 150 - list.length * 190));
    footer(ctx, d);
  },

  teaching(ctx, mag, d) {
    paper(ctx, '#ebe8e1');
    // papel cuadriculado
    ctx.save();
    for (let x = 0; x <= COVER_W; x += 32) {
      ctx.fillStyle = x % 160 === 0 ? 'rgba(86,103,122,0.16)' : 'rgba(86,103,122,0.08)';
      ctx.fillRect(x, 0, 1.5, COVER_H);
    }
    for (let y = 0; y <= COVER_H; y += 32) {
      ctx.fillStyle = y % 160 === 0 ? 'rgba(86,103,122,0.16)' : 'rgba(86,103,122,0.08)';
      ctx.fillRect(0, y, COVER_W, 1.5);
    }
    ctx.restore();
    header(ctx, d);

    ctx.fillStyle = INK;
    const title = L(mag.title, d.lang);
    const size = fit(ctx, title, COVER_W - 2 * M, 400, 250, SERIF, 'italic');
    ctx.fillText(title, M - 6, 170 + size * 0.8);

    // fórmulas a lápiz
    const formulas = [
      ['F = m · a', 600, 430, -0.05],
      ['a² + b² = c²', 92, 505, 0.03],
      ['PV = nRT', 560, 585, -0.02],
      ['∫ x dx = x²/2 + C', 120, 660, 0.02],
      ['Σ 1/n² = π²/6', 540, 735, -0.04],
    ];
    ctx.fillStyle = 'rgba(70,86,104,0.55)';
    font(ctx, 400, 50, SERIF, 'italic');
    for (const [f, x, y, r] of formulas) {
      ctx.save();
      ctx.translate(x, y + size * 0.15);
      ctx.rotate(r);
      ctx.fillText(f, 0, 0);
      ctx.restore();
    }
    const list = entries(mag);
    entryList(ctx, d, list, COVER_H - 150 - list.length * 190);
    footer(ctx, d);
  },

  education(ctx, mag, d) {
    paper(ctx, '#e9e6dd');
    header(ctx, d);
    const list = entries(mag);
    const first = list[0];

    // bloque de color con las siglas del centro principal
    const bx = 420, by = 168, bw = COVER_W - M - bx, bh = 470;
    ctx.fillStyle = d.accent;
    ctx.fillRect(bx, by, bw, bh);
    if (first) {
      const label = first.short || L(first.org, d.lang).split(' ').map((w) => w[0]).join('').slice(0, 4);
      ctx.fillStyle = '#ece6dc';
      const s = fit(ctx, label, bw - 80, 700, 230, NARROW);
      ctx.fillText(label, bx + 40, by + bh - 50);
      font(ctx, 400, 22, MONO);
      ctx.fillText(yearRange(first, d.lang), bx + 42, by + 62);
      void s;
    }

    // título en vertical
    ctx.save();
    ctx.translate(M + 150, by + bh + 10);
    ctx.rotate(-Math.PI / 2);
    ctx.fillStyle = INK;
    const title = L(mag.title, d.lang).toUpperCase();
    fit(ctx, title, bh + 10, 700, 170, NARROW);
    ctx.fillText(title, 0, 0);
    ctx.restore();

    entryList(ctx, d, list, Math.max(by + bh + 80, COVER_H - 150 - list.length * 210), { orgSize: 44 });
    footer(ctx, d);
  },

  skills(ctx, mag, d) {
    paper(ctx, '#efe9dc');
    header(ctx, d);
    ctx.fillStyle = INK;
    const title = L(mag.title, d.lang);
    const size = fit(ctx, title, COVER_W - 2 * M, 700, 190, SANS);
    ctx.fillText(title, M - 4, 170 + size * 0.78);
    ctx.fillStyle = d.accent;
    ctx.fillRect(M, 210 + size * 0.78, COVER_W - 2 * M, 8);

    let y = 300 + size * 0.78;
    const lists = mag.blocks.filter((b) => b.type === 'list');
    for (const b of lists) {
      ctx.fillStyle = INK_SOFT;
      font(ctx, 500, 22, MONO);
      spacing(ctx, 2);
      ctx.fillText(L(b.heading, d.lang).toUpperCase(), M, y);
      spacing(ctx, 0);
      y += 56;
      ctx.fillStyle = INK;
      font(ctx, 500, 44, SANS);
      const text = b.items.map((i) => itemName(i, d.lang)).join('  ·  ');
      y = drawLines(ctx, wrap(ctx, text, COVER_W - 2 * M), M, y, 54) + 46;
      if (y > COVER_H - 170) break;
    }
    footer(ctx, d);
  },

  contact(ctx, mag, d) {
    paper(ctx, '#ebe5da');
    header(ctx, d);
    ctx.fillStyle = INK;
    const title = L(mag.title, d.lang);
    const size = fit(ctx, title, COVER_W - 2 * M, 400, 250, SERIF);
    ctx.fillText(title, M - 6, 170 + size * 0.8);

    const boxes = [
      [ui[d.lang].email, email()],
      ['LinkedIn', 'linkedin.com/in/carlosssainz'],
      ['GitHub', 'github.com/carlosssainz'],
      ['CV', 'PDF'],
    ];
    const gap = 28;
    const bw = (COVER_W - 2 * M - gap) / 2;
    const bh = 250;
    const top = 290 + size * 0.8;
    boxes.forEach(([label, value], i) => {
      const x = M + (i % 2) * (bw + gap);
      const y = top + Math.floor(i / 2) * (bh + gap);
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2;
      ctx.strokeRect(x, y, bw, bh);
      ctx.fillStyle = d.accent;
      ctx.fillRect(x + 28, y + 34, 16, 16);
      ctx.fillStyle = INK_SOFT;
      font(ctx, 500, 22, MONO);
      spacing(ctx, 2);
      ctx.fillText(label.toUpperCase(), x + 56, y + 50);
      spacing(ctx, 0);
      ctx.fillStyle = INK;
      const parts = value.includes('@') ? value.replace('@', ' @').split(' ') : [value];
      const longest = parts.reduce((a, b) => (a.length > b.length ? a : b));
      const sz = fit(ctx, longest, bw - 56, 500, 34, SANS);
      drawLines(ctx, parts, x + 28, y + 128, sz * 1.3);
    });
    footer(ctx, d);
  },

  /** Estilo por defecto para revistas nuevas. */
  generic(ctx, mag, d) {
    paper(ctx, '#ede7dd');
    header(ctx, d);
    ctx.fillStyle = INK;
    const title = L(mag.title, d.lang).toUpperCase();
    const size = fit(ctx, title, COVER_W - 2 * M, 700, 260, NARROW);
    ctx.fillText(title, M - 6, 160 + size * 0.86);
    ctx.fillStyle = d.accent;
    ctx.fillRect(M, 200 + size * 0.86, 140, 12);
    const list = entries(mag);
    if (list.length) entryList(ctx, d, list, COVER_H - 150 - list.length * 190);
    footer(ctx, d);
  },
};

/** Dibuja la portada de `mag` en `canvas` (se reutiliza al cambiar idioma o foto). */
export function drawCover(canvas, mag, { idx, total, lang, photo }) {
  canvas.width = COVER_W;
  canvas.height = COVER_H;
  const ctx = canvas.getContext('2d');
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';
  const d = { idx, total, lang, photo, accent: mag.accent || '#6b6457' };
  (styles[mag.cover] || styles.generic)(ctx, mag, d);
  finish(ctx);
  return canvas;
}
