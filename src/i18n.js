// Idioma ES/EN: se guarda la elección y se avisa a portadas, interfaz y lector.
import { ui } from './data/cv.js';
import { renderStatic } from './render/static.js';

const KEY = 'cv-lang';
const listeners = new Set();

function initial() {
  try {
    const saved = localStorage.getItem(KEY);
    if (saved === 'es' || saved === 'en') return saved;
  } catch {}
  const nav = (navigator.languages?.[0] || navigator.language || 'es').toLowerCase();
  return nav.startsWith('es') ? 'es' : 'en';
}

let lang = initial();

export function getLang() {
  return lang;
}

/** Textos de la interfaz del idioma actual. */
export function t() {
  return ui[lang];
}

export function setLang(next) {
  if (next === lang || !ui[next]) return;
  lang = next;
  try {
    localStorage.setItem(KEY, lang);
  } catch {}
  apply();
  listeners.forEach((fn) => fn(lang));
}

export function onLangChange(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/** Aplica el idioma al documento: atributo lang y contenido estático. */
export function apply() {
  document.documentElement.lang = lang;
  const main = document.getElementById('static-cv');
  if (main && main.dataset.lang !== lang) {
    main.innerHTML = renderStatic(lang);
    main.dataset.lang = lang;
  }
}
