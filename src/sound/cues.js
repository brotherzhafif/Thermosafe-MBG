import { clamp, seg, sine } from '../math.js';
import { CUE } from '../three/handover.js';

// [detik, nama, volume, pan, laju putar, gema]. Waktunya mengikuti intro.js dan handover.js.

export function makeCues(steps, captions) {
  const list = [
    [3.35, 'probeIn', 0.5, 0.2],
    [5.0, 'stab', 0.75, 0],
    [5.2, 'heat', 0.4, 0, 1, 0.3],
    ...[0, 1, 2, 3, 4].map((i) => [6.62 + i * 0.18, 'tick', 0.12, 0.1, 1 + i * 0.03]),
    [7.52, 'lock', 0.22, 0.1, 1, 0.15],
    [8.55, 'probeOut', 0.4, 0.2],
    [9.38, 'lid', 0.6, 0, 1, 0.2],
    [9.5, 'wipe', 0.5, 0],
    ...[-0.4, 0.4, -0.15, 0.15].map((pan, i) => [
      11 + i * 0.16,
      'ping',
      0.26,
      pan,
      [1, 1.122, 1.26, 1.498][i],
      0.4,
    ]),
    ...[0, 1, 2, 3, 4].map((i) => [
      11.9 + i * 0.24 + 0.446,
      'tray',
      0.55,
      i % 2 ? 0.2 : -0.2,
      0.94 + i * 0.03,
    ]),
    [12.0, 'probeIn', 0.28, -0.3, 0.8],
    [13.72, 'tray', 0.6, 0.1, 0.9],
    [14.15, 'slide', 0.65, 0],
    [15.62, 'snap', 0.6, 0],
    [15.9, 'foam', 0.6, -0.1, 1.05],
    [16.18, 'foam', 0.75, 0.1, 0.92],
    [16.02, 'chirp', 0.16, 0],
    [16.45, 'wipe', 0.35, -0.3, 0.9],
    [CUE.stop - 1.05, 'brake', 0.75, 0.2, 1, 0.1],
    [CUE.open, 'doorOpen', 0.5, 0.25],
    ...[0, 0.62, 1.24].map((d, i) => [23.55 + d, 'bell', 0.2 - i * 0.02, -0.45, 1, 0.5]),
    [CUE.down - 0.36, 'step2', 0.7, 0.1, 0.9],
    [CUE.down - 0.05, 'step0', 0.75, 0.1, 0.86],
    [CUE.down + 0.7, 'doorShut', 0.7, 0.25, 1, 0.12],
    [CUE.pull - 0.12, 'grip', 0.45, 0],
    [CUE.pull + 0.02, 'drag', 0.5, 0.1],
    [31.32, 'grip', 0.5, 0.15, 0.95],
    [CUE.point + 0.5, 'tap', 0.3, 0.2],
    [CUE.lamp, 'chirp', 0.2, 0.05],
    [CUE.lamp + 0.14, 'safe', 0.5, 0, 1, 0.45],
    [CUE.fall - 0.1, 'fall', 0.6, 0],
    [36.55, 'finale', 0.55, 0, 1, 0.5],
    ...captions.map(([at]) => [at, 'pop', 0.16, -0.35]),
    ...steps.driver.map((s, i) => [s.t, `step${i % 4}`, 0.42, s.pan, 0.94 + (i % 3) * 0.05]),
    ...steps.teacher.map((s, i) => [
      s.t,
      `step${(i + 2) % 4}`,
      0.1 + 0.16 * s.near,
      s.pan,
      1.18 + (i % 3) * 0.05,
    ]),
  ];
  return list
    .map(([t, name, gain, pan = 0, rate = 1, echo = 0]) => ({ t, name, gain, pan, rate, echo }))
    .sort((a, b) => a.t - b.t);
}

export function beds(t) {
  const k = clamp((t - 17.7) / (CUE.stop - 17.7));
  const speed = Math.sin(Math.PI * k);
  const gear = 0.12 * seg(k, 0.16, 0.2, sine) + 0.1 * seg(k, 0.32, 0.36, sine);
  const on = seg(t, 16.2, 17.2, sine) * (1 - seg(t, CUE.stop + 0.05, CUE.stop + 0.45, sine));
  return {
    steam: { gain: 0.1 * seg(t, 0, 1.2, sine) * (1 - seg(t, 8.8, 9.5, sine)), rate: 1 },
    night: { gain: 0.11 * seg(t, 0, 1, sine) * (1 - seg(t, 9.4, 10.6, sine)), rate: 1 },
    engine: { gain: on * (0.1 + 0.12 * speed), rate: 0.82 + speed * 0.95 - gear * (k < 0.6 ? 1 : 0.5) },
    road: { gain: 0.19 * speed * on, rate: 0.75 + 0.45 * speed },
    morning: { gain: 0.17 * seg(t, 17.5, 20, sine) * (1 - seg(t, CUE.fall, CUE.fall + 1.3, sine)), rate: 1 },
  };
}
