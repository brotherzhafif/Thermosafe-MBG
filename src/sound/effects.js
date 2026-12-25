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

const EFFECTS = {
  probeIn: () => whoosh(1.1, 0.8, 300, 1700, 700, 3, 0.62),
  stab: () => {
    const r = random(17);
    const n = noise(18);
    const grains = Array.from({ length: 46 }, () => [
      0.42 * r() ** 1.3,
      1800 + r() * 4200,
      0.25 + r() * 0.75,
    ]);
    const low = filter(0.8);
    return render(0.6, 0.85, (t) => {
      let x = low(n(), 420).low * hit(t, 0.01, 0.07) * 1.5;
      for (const [at, f, g] of grains)
        if (t > at && t < at + 0.02) x += g * sin(TAU * f * (t - at)) * exp(-(t - at) * 420);
      return x;
    });
  },
  heat: () => {
    const n = noise(5);
    const f = filter(3);
    return render(2, 0.7, (t) => {
      const x = t / 2;
      const base = 196 * 2 ** (x * 1.4);
      const env = smooth(x / 0.35) * smooth((1 - x) / 0.45);
      let s = 0;
      for (const [k, w] of [
        [1, 1],
        [1.006, 0.8],
        [1.5, 0.5],
        [2.01, 0.4],
        [3, 0.16],
      ])
        s += w * sin(TAU * (196 / ((1.4 * Math.LN2) / 2)) * k * (base / 196 - 1));
      return env * (s * (0.8 + 0.2 * sin(TAU * 9 * t)) * 0.35 + f(n(), base * 7).band * 0.9);
    });
  },
  tick: () => render(0.05, 0.6, (t) => buzzer(t, 1760) * hit(t, 0.001, 0.012)),
  lock: () =>
    render(0.42, 0.7, (t) =>
      t < 0.1
        ? buzzer(t, 2093) * smooth((0.1 - t) / 0.01)
        : t > 0.15 && t < 0.34
          ? buzzer(t, 2637) * smooth((0.34 - t) / 0.03) * smooth((t - 0.15) / 0.003)
          : 0,
    ),
  probeOut: () => whoosh(1, 0.75, 500, 1900, 3200, 4, 0.5),
  lid: () => {
    const m = struck([
      [540, 0.16, 0.6],
      [1130, 0.13, 0.7],
      [1710, 0.1, 0.6],
      [2690, 0.08, 0.5],
      [3820, 0.055, 0.42],
      [5430, 0.03, 0.3],
    ]);
    const n = noise(23);
    const low = filter(0.8);
    const one = (t) => (t < 0 ? 0 : m(t) * min(1, t / 0.0008) + low(n(), 900).low * hit(t, 0.001, 0.02) * 2);
    return render(0.7, 0.85, (t) => one(t) + 0.32 * one(t - 0.085) + 0.14 * one(t - 0.14));
  },
  wipe: () => whoosh(1.7, 0.85, 160, 1100, 2600, 6, 0.6),
  ping: () =>
    render(
      0.9,
      0.6,
      (t) =>
        (sin(TAU * 1175 * t) + 0.35 * sin(TAU * 1762 * t) + 0.12 * sin(TAU * 3525 * t) * exp(-t * 30)) *
        hit(t, 0.004, 0.2),
    ),
  tray: () => {
    const m = struck([
      [410, 0.07, 0.5],
      [890, 0.055, 0.5],
      [1480, 0.04, 0.4],
      [2350, 0.025, 0.3],
    ]);
    const n = noise(31);
    const low = filter(0.8);
    return render(
      0.4,
      0.9,
      (t) =>
        m(t) * min(1, t / 0.001) * 0.7 +
        sin(TAU * 92 * t) * hit(t, 0.003, 0.06) * 1.3 +
        low(n(), 700).low * hit(t, 0.001, 0.03) * 1.8,
    );
  },
  slide: () => {
    const n = noise(37);
    const f = filter(1.4);
    return render(1.5, 0.6, (t) => {
      const x = t / 1.5;
      return (
        f(n(), lerp(700, 1900, x)).band *
        smooth(x / 0.4) *
        smooth((1 - x) / 0.12) *
        (0.75 + 0.25 * sin(TAU * 34 * t * (0.6 + x)))
      );
    });
  },
  snap: () => {
    const a = click(41, 1900, 0.018);
    const b = click(43, 2600, 0.014);
    return render(0.22, 0.85, (t, i) => (a[i] ?? 0) + (i >= 1700 ? (b[i - 1700] ?? 0) : 0));
  },
  foam: () => thud(47, 88, 0.075, 520),
  chirp: () => render(0.2, 0.6, (t) => buzzer(t, 2349) * smooth(t / 0.002) * smooth((0.13 - t) / 0.02)),
  brake: () => {
    const n = noise(53);
    const f = filter(9);
    const g = filter(0.7);
    let ph = 0;
    return render(1.2, 0.5, (t) => {
      const x = t / 1.2;
      const hz = lerp(1750, 1380, x) + 14 * sin(TAU * 7 * t);
      ph += hz / RATE;
      const w = n();
      return (
        (0.35 * sin(TAU * ph) + f(w, hz).band * 1.4) * smooth(x / 0.5) * smooth((1 - x) / 0.2) * 0.6 +
        g(w, 3800).high * hit(t - 0.98, 0.01, 0.06) * 0.7
      );
    });
  },
  doorOpen: () => {
    const a = click(59, 820, 0.03);
    const n = noise(60);
    const f = filter(7);
    return render(
      0.75,
      0.75,
      (t, i) =>
        (a[i] ?? 0) +
        (i > 2300 ? (a[i - 2300] ?? 0) * 0.7 : 0) +
        f(n(), 330 + 90 * sin(TAU * 1.6 * t)).band *
          smooth((t - 0.12) / 0.15) *
          smooth((0.7 - t) / 0.3) *
          0.22,
    );
  },
  doorShut: () => {
    const n = noise(61);
    const low = filter(0.9);
    const m = struck([
      [176, 0.09, 0.7],
      [263, 0.07, 0.5],
      [418, 0.05, 0.4],
      [905, 0.03, 0.3],
      [1720, 0.018, 0.25],
    ]);
    return render(
      0.6,
      0.95,
      (t) =>
        sin(TAU * 66 * (t + 0.01 * exp(-t * 50))) * hit(t, 0.003, 0.1) * 1.5 +
        m(t) * min(1, t / 0.001) +
        low(n(), 1200).low * hit(t, 0.001, 0.035) * 1.8,
    );
  },
  bell,
  step0: () => step(101, 2600, 0.7),
  step1: () => step(107, 2900, 0.6),
  step2: () => step(113, 2400, 0.8),
  step3: () => step(127, 3100, 0.65),
  drag: () => {
    const n = noise(67);
    const f = filter(1.3);
    const low = filter(0.8);
    return render(1.2, 0.65, (t) => {
      const x = t / 1.2;
      const w = n();
      const grain = 0.62 + 0.38 * sin(TAU * (46 * t + 0.6 * sin(TAU * 3.1 * t)));
      return (
        (f(w, 620 + 380 * sin(Math.PI * x)).band * grain + low(w, 170).low * 0.8) *
        smooth(x / 0.12) *
        smooth((1 - x) / 0.35)
      );
    });
  },
  grip: () => thud(73, 118, 0.035, 900),
  tap: () => click(79, 1350, 0.016),
  safe: () =>
    render(
      1.5,
      0.75,
      (t) => pluck(t, 1046.5, 0.3) + pluck(t - 0.11, 1318.5, 0.32) + 1.1 * pluck(t - 0.22, 1568, 0.45),
    ),
  fall: () => {
    const n = noise(83);
    const f = filter(0.8);
    let ph = 0;
    return render(1.7, 0.85, (t) => {
      const x = t / 1.7;
      ph += lerp(150, 38, smooth(x)) / RATE;
      return (
        f(n(), lerp(2400, 140, smooth(x))).band * smooth(x / 0.25) * smooth((1 - x) / 0.5) * 1.3 +
        sin(TAU * ph) * smooth(x / 0.3) * smooth((1 - x) / 0.4) * 0.5
      );
    });
  },
  finale: () =>
    render(3.2, 0.8, (t) => {
      let x = 0;
      [
        [0, 523.25],
        [0.13, 659.25],
        [0.26, 783.99],
        [0.42, 1046.5],
      ].forEach(([at, f]) => {
        x += pluck(t - at, f, 0.75);
      });
      for (const f of [130.81, 196, 261.63])
        x +=
          0.2 *
          (sin(TAU * f * t) + 0.7 * sin(TAU * f * 1.004 * t)) *
          smooth(t / 0.5) *
          exp(-max(0, t - 0.5) / 0.8);
      return x;
    }),
  pop: () => {
    let ph = 0;
    return render(0.12, 0.5, (t) => {
      ph += lerp(420, 760, smooth(t / 0.05)) / RATE;
      return sin(TAU * ph) * hit(t, 0.003, 0.022);
    });
  },
};

const LOOPS = {
  steam: () => {
    const n = noise(201);
    const f = filter(0.6);
    return loop(
      3,
      0.5,
      (t) => f(n(), 4200 + 900 * sin((TAU * t) / 3)).band * (0.8 + 0.2 * sin((TAU * t * 2) / 3)),
    );
  },
  night: () => {
    const n = noise(203);
    const f = filter(0.6);
    const chirr = (t, hz, every, count) => {
      const u = t % every;
      const k = floor(u * 26);
      return k < count ? sin(TAU * hz * t) * sin(Math.PI * ((u * 26) % 1)) ** 2 : 0;
    };
    return loop(
      4,
      0.5,
      (t) => chirr(t, 4250, 1, 9) * 0.6 + chirr(t + 0.45, 3720, 4 / 3, 7) * 0.32 + f(n(), 260).low * 0.35,
      0.35,
      true,
    );
  },
  engine: () => {
    const n = noise(207);
    const r = random(209);
    const F = 34; // putaran bulat dalam dua detik supaya sambungannya pas
    const parts = Array.from({ length: 22 }, (_, i) => [
      ((i + 1) * F) / 2,
      (0.35 + r()) * ((i % 2 ? 1 : 0.4) / (1 + i * 0.22)),
      r() * TAU,
    ]);
    const f = filter(0.8);
    return loop(
      2,
      0.7,
      (t) => {
        let x = 0;
        for (const [hz, g, p] of parts) x += g * sin(TAU * hz * t + p);
        return Math.tanh(x * 0.7) + f(n(), 900).band * (0.3 + 0.35 * max(0, sin(TAU * F * t)) ** 3);
      },
      0.05,
      true,
    );
  },
  road: () => {
    const n = noise(211);
    const f = filter(0.6);
    const g = filter(0.8);
    return loop(3, 0.6, (t) => {
      const w = n();
      return f(w, 380).low + g(w, 1500).band * (0.18 + 0.06 * sin(TAU * t));
    });
  },
  morning: () => {
    const n = noise(213);
    const f = filter(0.6);
    const r = random(217);
    const notes = [];
    for (let at = 0.3; at < 7.2; at += 0.7 + r() * 0.9) {
      const base = 2500 + r() * 1500;
      const count = 2 + floor(r() * 4);
      for (let k = 0; k < count; k++)
        notes.push({
          at: at + k * 0.115,
          f: base * (1 + r() * 0.12),
          up: r() > 0.4 ? 1 : -1,
          g: 0.3 + 0.5 * r(),
        });
    }
    return loop(8, 0.5, (t) => {
      let x = f(n(), 330).low * (0.2 + 0.06 * sin((TAU * t) / 4));
      for (const o of notes) {
        const u = t - o.at;
        if (u > 0 && u < 0.085)
          x += o.g * sin(TAU * (o.f * u + o.up * 5200 * u * u)) * sin((Math.PI * u) / 0.085) ** 2;
      }
      return x;
    });
  },
};

export const NAMES = [...Object.keys(EFFECTS), ...Object.keys(LOOPS)];
export const make = (name) => (EFFECTS[name] ?? LOOPS[name])();
