// Animaciones: activadas por defecto para todo el mundo. El visitante puede
// quitarlas con el botón de abajo a la derecha (se recuerda). Si su sistema pide
// reducir movimiento, ese botón lleva texto para que se encuentre fácilmente.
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

/** ¿Ha elegido ya el visitante con el botón? */
export function hasChoice() {
  return choice !== null;
}

export function prefersReduced() {
  return choice === 'reduced';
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

// el ajuste del sistema solo cambia cómo se muestra el botón
mq.addEventListener('change', () => listeners.forEach((fn) => fn(prefersReduced())));
sync();
