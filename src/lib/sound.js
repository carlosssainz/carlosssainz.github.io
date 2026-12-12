// Sonido ambiente muy bajo, sintetizado con Web Audio (sin archivos):
// viento que sube con las ráfagas, papel al despegarse y al pasar páginas.
// Solo empieza después de que el visitante toque, haga clic o pulse una tecla,
// entra poco a poco y pasa por un techo fijo: nada puede pasar de -14 dBFS.
// Niveles medidos: viento en calma ≈ -50 dB RMS (ráfaga ≈ -38); papel y páginas ≈ -30 a -37 dB de pico.
const KEY = 'cv-sound';
const MASTER = 1; // volumen general (los sonidos ya son suaves por sí mismos)
const CEILING = 0.2; // techo de amplitud (≈ -14 dBFS)

export class Sound {
  constructor() {
    let saved = null;
    try {
      saved = localStorage.getItem(KEY);
    } catch {}
    this.enabled = saved !== 'off';
    this.ctx = null;
    this.listeners = new Set();
    this.unlock = this.unlock.bind(this);
    for (const ev of ['pointerdown', 'keydown', 'touchend']) {
      window.addEventListener(ev, this.unlock, { passive: true });
    }
    document.addEventListener('visibilitychange', () => {
      if (!this.ctx) return;
      if (document.hidden) this.ctx.suspend();
      else if (this.enabled) this.ctx.resume();
    });
  }

  onChange(fn) {
    this.listeners.add(fn);
  }

  unlock() {
    if (!this.enabled) return;
    if (!this.ctx) this.create();
    if (this.ctx?.state === 'suspended') this.ctx.resume();
  }

  create() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = new AC();
    this.ctx = ctx;

    // techo suave (tanh): lineal en volúmenes bajos, nunca supera CEILING.
    // (Un compresor no sirve: sube solo los sonidos flojos.)
    const ceiling = ctx.createWaveShaper();
    const curve = new Float32Array(2049);
    for (let i = 0; i < curve.length; i++) {
      const x = (i / (curve.length - 1)) * 2 - 1;
      curve[i] = CEILING * Math.tanh(x / CEILING);
    }
    ceiling.curve = curve;
    ceiling.connect(ctx.destination);
    this.out = ceiling;

    this.master = ctx.createGain();
    this.master.gain.value = 0;
    this.master.connect(ceiling);
    this.master.gain.setTargetAtTime(MASTER, ctx.currentTime + 0.1, 0.8); // entra despacio

    // ruido base (rosa aproximado, más suave que el blanco)
    const len = ctx.sampleRate * 3;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + w * 0.029;
      b1 = 0.985 * b1 + w * 0.032;
      b2 = 0.95 * b2 + w * 0.048;
      d[i] = (b0 + b1 + b2 + w * 0.02) * 0.9;
    }
    this.noise = buf;

    // cama de viento
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    this.windFilter = ctx.createBiquadFilter();
    this.windFilter.type = 'lowpass';
    this.windFilter.frequency.value = 320;
    this.windFilter.Q.value = 0.6;
    this.windGain = ctx.createGain();
    this.windGain.gain.value = 0;
    src.connect(this.windFilter).connect(this.windGain).connect(this.master);
    src.start();
  }

  toggle() {
    this.enabled = !this.enabled;
    try {
      localStorage.setItem(KEY, this.enabled ? 'on' : 'off');
    } catch {}
    if (this.enabled) {
      this.unlock();
      this.master?.gain.setTargetAtTime(MASTER, this.ctx.currentTime, 0.4);
    } else if (this.ctx) {
      this.master.gain.setTargetAtTime(0, this.ctx.currentTime, 0.15);
    }
    this.listeners.forEach((fn) => fn(this.enabled));
  }

  get ready() {
    return this.enabled && this.ctx && this.ctx.state === 'running';
  }

  /** Intensidad del viento (0 = brisa, 1 = ráfaga). Se llama en cada fotograma. */
  wind(strength) {
    if (!this.ready) return;
    const t = this.ctx.currentTime;
    this.windGain.gain.setTargetAtTime(0.01 + strength * 0.06, t, 0.35);
    this.windFilter.frequency.setTargetAtTime(280 + strength * 900, t, 0.35);
  }

  /** Un golpe de ruido filtrado con envolvente. */
  burst({ at = 0, dur = 0.3, gain = 0.05, type = 'bandpass', from = 1500, to = 1500, q = 1, attack = 0.01 }) {
    if (!this.ready) return;
    const ctx = this.ctx;
    const t = ctx.currentTime + at;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.Q.value = q;
    f.frequency.setValueAtTime(from, t);
    f.frequency.exponentialRampToValueAtTime(Math.max(40, to), t + dur);
    const g = ctx.createGain();
    g.gain.value = 0; // en silencio hasta que empiece la envolvente (si no, vale 1 una muestra)
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f).connect(g).connect(this.master);
    src.start(t, Math.random() * 2, dur + 0.05);
  }

  /** Papel que se despega y se lo lleva el viento. */
  rustle(intensity = 1) {
    for (let k = 0; k < 6; k++) {
      this.burst({
        at: k * 0.045 + Math.random() * 0.03,
        dur: 0.07 + Math.random() * 0.06,
        gain: (0.035 + Math.random() * 0.025) * intensity,
        type: 'bandpass',
        from: 2600 + Math.random() * 1600,
        to: 1800,
        q: 0.9,
        attack: 0.004,
      });
    }
    this.burst({ at: 0.05, dur: 0.6, gain: 0.03 * intensity, type: 'lowpass', from: 500, to: 1400, q: 0.5, attack: 0.15 });
  }

  /** Paso de página. */
  flip() {
    this.burst({ dur: 0.34, gain: 0.07, type: 'bandpass', from: 2400, to: 650, q: 1.1, attack: 0.03 });
    this.burst({ at: 0.27, dur: 0.06, gain: 0.03, type: 'highpass', from: 3000, to: 3000, q: 0.7, attack: 0.003 });
  }

  /** La revista se levanta del suelo. */
  lift() {
    this.burst({ dur: 0.5, gain: 0.045, type: 'lowpass', from: 260, to: 1100, q: 0.7, attack: 0.12 });
    this.burst({ at: 0.02, dur: 0.12, gain: 0.025, type: 'bandpass', from: 3200, to: 2400, q: 1, attack: 0.005 });
  }

  /** La revista vuelve al suelo. */
  drop() {
    this.burst({ dur: 0.35, gain: 0.04, type: 'lowpass', from: 900, to: 200, q: 0.7, attack: 0.05 });
    this.burst({ at: 0.3, dur: 0.12, gain: 0.03, type: 'lowpass', from: 220, to: 120, q: 0.8, attack: 0.004 });
  }
}
