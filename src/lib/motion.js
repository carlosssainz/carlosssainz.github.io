// Animaciones: por defecto se respeta "reducir movimiento" del sistema, pero el
// visitante puede activarlas o desactivarlas con un botón (se recuerda).
// ?motion en la URL las fuerza (útil para probar).
const KEY = 'cv-motion';
const mq = matchMedia('(prefers-reduced-motion: reduce)');
const forced = new URLSearchParams(location.search).has('motion');
const listeners = new Set();

function saved() {
  try {
    const v = localStorage.getItem(KEY);
    return v === 'full' || v === 'reduced' ? v : null;
  } catch {
    return null;
  }
}

let choice = forced ? 'full' : saved();

export function systemPrefersReduced() {
  return mq.matches;
}

export function prefersReduced() {
  if (choice === 'full') return false;
  if (choice === 'reduced') return true;
  return mq.matches;
}

export function setReduced(reduced) {
  choice = reduced ? 'reduced' : 'full';
  try {
    localStorage.setItem(KEY, choice);
  } catch {}
  sync();
  listeners.forEach((fn) => fn(prefersReduced()));
}

export function onReducedChange(fn) {
  listeners.add(fn);
}

function sync() {
  document.documentElement.classList.toggle('force-motion', !prefersReduced());
  document.documentElement.classList.toggle('is-reduced', prefersReduced());
}

mq.addEventListener('change', () => {
  sync();
  listeners.forEach((fn) => fn(prefersReduced()));
});
sync();
