// Sonido ambiente muy bajo, sintetizado con Web Audio (sin archivos):
// viento que sube con las ráfagas, papel al despegarse y al pasar páginas.
// Solo empieza después de que el visitante toque, haga clic o pulse una tecla,
// entra poco a poco y pasa por un techo fijo: nada puede pasar de -14 dBFS.
// Niveles medidos: viento en calma ≈ -54 dB RMS (ráfaga ≈ -42); papel y páginas ≈ -30 a -37 dB de pico.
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

    // ruido de papel: blanco con una textura de granos (el roce rápido y
    // desigual de una hoja satinada), para el paso de página
    const plen = ctx.sampleRate * 2;
    const pbuf = ctx.createBuffer(1, plen, ctx.sampleRate);
    const pd = pbuf.getChannelData(0);
    let env = 0;
    let target = 0.5;
    for (let i = 0; i < plen; i++) {
      if (Math.random() < 0.0016) target = 0.25 + Math.random() * 0.75; // cambia el roce
      env += (target - env) * 0.0025;
      const grain = Math.random() < 0.0035 ? (Math.random() * 2 - 1) * 2.2 : 0; // chasquidos sueltos
      pd[i] = ((Math.random() * 2 - 1) * env + grain) * 0.5;
    }
    this.paper = pbuf;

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
    this.windGain.gain.setTargetAtTime(0.0065 + strength * 0.039, t, 0.35);
    this.windFilter.frequency.setTargetAtTime(280 + strength * 900, t, 0.35);
  }

  /** Un golpe de ruido filtrado con envolvente. */
  burst({ at = 0, dur = 0.3, gain = 0.05, type = 'bandpass', from = 1500, to = 1500, q = 1, attack = 0.01, buffer }) {
    if (!this.ready) return;
    const ctx = this.ctx;
    const t = ctx.currentTime + at;
    const src = ctx.createBufferSource();
    src.buffer = buffer || this.noise;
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
    src.start(t, Math.random() * Math.max(0, src.buffer.duration - dur - 0.1), dur + 0.05);
  }

  /** Ruido de papel con una envolvente libre: [[tiempo, ganancia], ...]. */
  swish({ at = 0, points, freq = [2600, 1500], q = 0.6, hp = 600 }) {
    if (!this.ready) return;
    const ctx = this.ctx;
    const t = ctx.currentTime + at;
    const dur = points[points.length - 1][0];
    const src = ctx.createBufferSource();
    src.buffer = this.paper;
    const high = ctx.createBiquadFilter();
    high.type = 'highpass';
    high.frequency.value = hp;
    high.Q.value = 0.5;
    const band = ctx.createBiquadFilter();
    band.type = 'bandpass';
    band.Q.value = q;
    band.frequency.setValueAtTime(freq[0], t);
    band.frequency.exponentialRampToValueAtTime(freq[1], t + dur);
    const g = ctx.createGain();
    g.gain.value = 0;
    g.gain.setValueAtTime(0, t);
    for (const [pt, v] of points) g.gain.linearRampToValueAtTime(v, t + pt);
    src.connect(high).connect(band).connect(g).connect(this.master);
    src.start(t, Math.random() * Math.max(0, this.paper.duration - dur - 0.1), dur + 0.05);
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

  /**
   * Paso de página de revista, sincronizado con la hoja (dura `dur` segundos):
   * crujido corto al despegarla, roce del papel al pasar por el aire y un
   * "flop" blando cuando cae sobre la otra página.
   */
  flip(dur = 1.05, at = 0) {
    if (!this.ready) return;
    const r = () => Math.random();
    // 1. se despega: dos o tres chasquidos finos
    const ticks = 2 + (r() < 0.5 ? 1 : 0);
    for (let k = 0; k < ticks; k++) {
      this.burst({
        at: at + 0.01 + k * (0.025 + r() * 0.03),
        dur: 0.018 + r() * 0.02,
        gain: 0.009 + r() * 0.007,
        type: 'bandpass',
        from: 3800 + r() * 2200,
        to: 3000,
        q: 1.4,
        attack: 0.002,
        buffer: this.paper,
      });
    }
    // 2. el roce: sube mientras la hoja se levanta, y se apaga al bajar
    const v = 0.036 + r() * 0.008;
    this.swish({
      at: at + 0.05,
      freq: [3000 + r() * 500, 1500],
      q: 0.55,
      hp: 700,
      points: [
        [0.12 * dur, v * 0.35],
        [0.32 * dur, v],
        [0.5 * dur, v * 0.7],
        [0.7 * dur, v * 0.32],
        [0.82 * dur, 0],
      ],
    });
    // aire que mueve la hoja (grave y suave)
    this.burst({ at: at + 0.15 * dur, dur: 0.55 * dur, gain: 0.013, type: 'lowpass', from: 500, to: 900, q: 0.5, attack: 0.2 * dur });
    // 3. cae: un flop blando y el borde que roza la página
    const land = at + 0.84 * dur;
    this.burst({ at: land, dur: 0.11, gain: 0.028, type: 'lowpass', from: 900, to: 260, q: 0.8, attack: 0.004 });
    this.burst({ at: land + 0.005, dur: 0.05, gain: 0.01, type: 'bandpass', from: 4200, to: 2800, q: 1, attack: 0.002, buffer: this.paper });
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
