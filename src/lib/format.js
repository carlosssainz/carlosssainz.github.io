// Utilidades puras (sin DOM): se usan también al generar el HTML estático en Vite.
import { profile, ui } from '../data/cv.js';

/** Devuelve el texto en el idioma pedido ({es, en} o texto normal). */
export function L(value, lang) {
  if (value == null) return '';
  if (typeof value === 'string') return value;
  return value[lang] ?? value.es ?? '';
}

function monthYear(ym, lang) {
  const [y, m] = ym.split('-').map(Number);
  return `${ui[lang].months[m - 1]} ${y}`;
}

/** "sept. 2026 – actualidad" / "Feb 2026 – Jul 2026". Vacío si no hay fechas. */
export function dateRange(entry, lang) {
  if (!entry.start) return '';
  const end = entry.end ? monthYear(entry.end, lang) : ui[lang].present;
  return `${monthYear(entry.start, lang)} – ${end}`;
}

/** Solo años: "2020 – hoy" / "2021 – 2027". */
export function yearRange(entry, lang) {
  if (!entry.start) return '';
  const a = entry.start.slice(0, 4);
  const b = entry.end ? entry.end.slice(0, 4) : (lang === 'es' ? 'hoy' : 'now');
  return a === b ? a : `${a} – ${b}`;
}

export function email() {
  return profile.emailParts.join('@');
}

export function pad2(n) {
  return String(n).padStart(2, '0');
}

/** Subtítulo de una revista: el definido en los datos o uno deducido de sus bloques. */
export function magazineSubtitle(mag, lang) {
  if (mag.subtitle) return L(mag.subtitle, lang);
  const entries = mag.blocks.filter((b) => b.type === 'entry');
  if (entries.length) return entries.map((e) => e.short || L(e.org, lang)).join(' · ');
  const items = mag.blocks.flatMap((b) => (b.type === 'list' ? b.items : []));
  if (items.length) return items.slice(0, 3).map((i) => itemName(i, lang)).join(' · ');
  return '';
}

export function escapeHtml(s) {
  return String(s)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

/** Elemento de lista: texto, { es, en } o { name, note }. */
export function itemName(item, lang) {
  return L(item && typeof item === 'object' && 'name' in item ? item.name : item, lang);
}

export function itemNote(item, lang) {
  return item && typeof item === 'object' && item.note ? L(item.note, lang) : '';
}
