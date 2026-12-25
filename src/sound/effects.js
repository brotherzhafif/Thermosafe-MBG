import { lerp, random, smooth } from '../math.js';

// Bunyi disintesis langsung. Tiap fungsi mengembalikan satu kanal Float32Array.
export const RATE = 32000;

const TAU = Math.PI * 2;
const { sin, exp, max, min, abs, floor } = Math;

/** Naik selama a detik, lalu meluruh dengan tetapan d. */
const hit = (t, a, d) => (t < 0 ? 0 : min(1, t / a) * exp(-max(0, t - a) / d));

const noise = (seed) => {
  const r = random(seed);
  return () => r() * 2 - 1;
};

/** State variable filter, frekuensinya boleh berubah tiap sampel. */
function filter(q = 0.7) {
  let a = 0;
  let b = 0;
  const out = { low: 0, band: 0, high: 0 };
  return (x, f) => {
    const g = Math.tan((Math.PI * min(f, RATE * 0.45)) / RATE);
    const k = 1 / q;
    const h = (x - (g + k) * a - b) / (1 + g * (g + k));
    const bp = g * h + a;
    const lp = g * bp + b;
    a = g * h + bp;
    b = g * bp + lp;
    out.low = lp;
    out.band = bp * k;
    out.high = h;
    return out;
  };
}

function render(seconds, peak, fn) {
  const n = floor(seconds * RATE);
  const d = new Float32Array(n);
  let top = 1e-9;
  let dcX = 0;
  let dcY = 0;
  for (let i = 0; i < n; i++) {
    const x = fn(i / RATE, i);
    dcY = x - dcX + 0.997 * dcY; // high-pass untuk membuang DC
    dcX = x;
    const edge = min(1, i / 32, (n - 1 - i) / (0.02 * RATE));
    d[i] = dcY * edge;
    top = max(top, abs(d[i]));
  }
  for (let i = 0; i < n; i++) d[i] *= peak / top;
  return d;
}

/** Bunyi berulang dengan crossfade dari ekor ke awal. tonal: crossfade linear untuk nada yang periodenya pas. */
function loop(seconds, peak, fn, fade = 0.35, tonal = false) {
  const n = floor(seconds * RATE);
  const m = floor(fade * RATE);
  const raw = new Float32Array(n + m);
  for (let i = 0; i < n + m; i++) raw[i] = fn(i / RATE, i);
  const d = raw.slice(0, n);
  for (let i = 0; i < m; i++) {
    const k = i / m;
    const [a, b] = tonal ? [k, 1 - k] : [Math.sqrt(k), Math.sqrt(1 - k)];
    d[i] = raw[i] * a + raw[n + i] * b;
  }
  let top = 1e-9;
  for (const x of d) top = max(top, abs(x));
  for (let i = 0; i < n; i++) d[i] *= peak / top;
  return d;
}

/** modes: [Hz, waktu luruh, kuat] */
const struck = (modes) => (t) => {
  let x = 0;
  for (const [f, d, g] of modes) x += g * sin(TAU * f * t) * exp(-t / d);
  return x;
};

function whoosh(seconds, peak, from, mid, to, seed, at = 0.55) {
  const n = noise(seed);
  const f = filter(1.1);
  const g = filter(0.6);
  return render(seconds, peak, (t) => {
    const x = t / seconds;
    const env = x < at ? smooth(x / at) ** 2 : smooth((1 - x) / (1 - at)) ** 1.4;
    const hz = x < at ? lerp(from, mid, smooth(x / at)) : lerp(mid, to, smooth((x - at) / (1 - at)));
    const w = n();
    return (f(w, hz).band + 0.35 * g(w, hz * 0.4).low) * env;
  });
}

const buzzer = (t, f) => {
  let x = 0;
  for (let k = 1; k < 6; k += 2) x += sin(TAU * f * k * t) / k ** 1.6;
  return x;
};
const pluck = (t, f, d) =>
  t < 0
    ? 0
    : (sin(TAU * f * t) +
        0.32 * sin(TAU * f * 3.01 * t) * exp(-t * 16) +
        0.12 * sin(TAU * f * 6.2 * t) * exp(-t * 40)) *
      hit(t, 0.003, d);

function step(seed, bright, weight) {
  const n = noise(seed);
  const low = filter(0.9);
  const high = filter(0.8);
  const r = random(seed + 9);
  const [f, gap] = [150 + r() * 50, 0.055 + r() * 0.02];
  return render(0.24, 0.8, (t) => {
    const w = n();
    const heel =
      low(w, f * 2.4).low * hit(t, 0.002, 0.026) * 2.2 +
      weight * sin(TAU * f * 0.55 * t) * hit(t, 0.004, 0.03);
    const toe = high(w, bright).band * (hit(t, 0.002, 0.012) * 0.35 + hit(t - gap, 0.012, 0.03) * 0.5);
    return heel + toe;
  });
}

function thud(seed, f, body, air) {
  const n = noise(seed);
  const low = filter(0.8);
  return render(
    0.5,
    0.9,
    (t) =>
      sin(TAU * f * (t + 0.012 * exp(-t * 40))) * hit(t, 0.003, body) +
      low(n(), air).low * hit(t, 0.002, body * 0.6) * 1.6,
  );
}

function click(seed, f, d = 0.012) {
  const n = noise(seed);
  const h = filter(1.2);
  const m = struck([
    [f, d, 1],
    [f * 1.71, d * 0.7, 0.6],
    [f * 2.63, d * 0.5, 0.4],
  ]);
  return render(0.12, 0.8, (t) => m(t) + h(n(), f * 1.6).band * hit(t, 0.0005, 0.004) * 1.4);
}

function bell() {
  const m = struck([
    [498, 1.5, 0.5],
    [502, 1.5, 0.45],
    [1003, 1.1, 0.8],
    [1196, 0.9, 0.55],
    [1507, 0.7, 0.5],
    [2011, 0.5, 0.42],
    [2740, 0.32, 0.36],
    [3660, 0.2, 0.3],
    [5120, 0.1, 0.22],
  ]);
  const n = noise(71);
  return render(2.4, 0.8, (t) => m(t) * min(1, t / 0.001) + n() * hit(t, 0.0005, 0.004) * 0.7);
}
