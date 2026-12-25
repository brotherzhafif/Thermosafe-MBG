import { random } from '../math.js';
import { RATE } from './effects.js';
import { beds } from './cues.js';

const KEY = 'thermosafe-suara';
const LOUD = 1.5;
const AHEAD = 0.05; // detik

export function desk(ctx, bank) {
  const master = ctx.createGain();
  master.gain.value = LOUD;
  const limit = ctx.createDynamicsCompressor();
  limit.threshold.value = -12;
  limit.ratio.value = 6;
  limit.attack.value = 0.003;
  limit.release.value = 0.18;
  master.connect(limit).connect(ctx.destination);
  const room = ctx.createConvolver();
  const n = Math.floor(ctx.sampleRate * 1.3);
  const ir = ctx.createBuffer(2, n, ctx.sampleRate);
  const rnd = random(77);
  for (let c = 0; c < 2; c++) {
    const d = ir.getChannelData(c);
    for (let i = 0; i < n; i++) {
      d[i] = (rnd() * 2 - 1) * (1 - i / n) ** 3;
    }
  }
  room.buffer = ir;
  room.connect(master);

  const source = (name) => {
    const b = ctx.createBufferSource();
    b.buffer = bank[name];
    return b;
  };
  return {
    master,
    play({ name, gain, pan, rate, echo }, when) {
      const b = source(name);
      const g = ctx.createGain();
      const p = ctx.createStereoPanner();
      b.playbackRate.value = rate;
      g.gain.value = gain;
      p.pan.value = pan;
      b.connect(g).connect(p).connect(master);
      if (echo) {
        const e = ctx.createGain();
        e.gain.value = echo;
        p.connect(e).connect(room);
      }
      b.start(when);
    },
    bed(name) {
      const b = source(name);
      const g = ctx.createGain();
      b.loop = true;
      g.gain.value = 0;
      b.connect(g).connect(master);
      b.start();
      return { gain: g.gain, rate: b.playbackRate, g: 0, r: 1 };
    },
  };
}

export function makeBank() {
  return new Promise((done, fail) => {
    const w = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
    w.onerror = () => {
      w.terminate();
      fail(new Error('worker suara gagal dimuat'));
    };
    w.onmessage = ({ data }) => {
      w.terminate();
      try {
        done(
          Object.fromEntries(
            Object.entries(data).map(([name, d]) => {
              const b = new AudioBuffer({ length: d.length, sampleRate: RATE, numberOfChannels: 1 });
              b.copyToChannel(d, 0);
              return [name, b];
            }),
          ),
        );
      } catch (err) {
        fail(err);
      }
    };
  });
}

export function createSound(bank, cues, onChange) {
  let wanted = true;
  try {
    wanted = localStorage.getItem(KEY) !== 'mati';
  } catch {
    /* penyimpanan diblokir */
  }
  // Membuka AudioContext bisa menahan gambar, jadi dilakukan selama layar muat.
  const ctx = new (window.AudioContext ?? window.webkitAudioContext)();
  const out = desk(ctx, bank);
  const loops = Object.fromEntries(Object.keys(beds(0)).map((k) => [k, out.bed(k)]));
  ctx.suspend().catch(() => {});
  let playing = false;
  let next = 0;
  let last = 0;
  let timer = 0;

  const live = () => wanted && ctx.state === 'running';
  const tell = () => onChange({ on: live(), wanted });
  const open = () => {
    ctx.resume().catch(() => {});
  };
  ctx.onstatechange = tell;
  const level = (v, time) => {
    out.master.gain.cancelScheduledValues(ctx.currentTime);
    out.master.gain.setTargetAtTime(v, ctx.currentTime, time);
  };
  const hush = () => {
    for (const l of Object.values(loops)) l.gain.setTargetAtTime((l.g = 0), ctx.currentTime, 0.08);
  };
  const rest = (ms) => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      if (!playing) ctx.suspend();
    }, ms);
  };

  return {
    start() {
      playing = true;
      next = 0;
      last = 0;
      clearTimeout(timer);
      if (wanted) {
        open();
        level(LOUD, 0.02);
      }
      tell();
    },
    update(clock) {
      if (clock < last) next = 0;
      last = clock;
      const ok = live();
      while (next < cues.length && cues[next].t <= clock + AHEAD) {
        const c = cues[next++];
        if (ok && clock - c.t < 0.15) out.play(c, ctx.currentTime + Math.max(0, c.t - clock));
      }
      if (!ok) return;
      for (const [k, b] of Object.entries(beds(clock))) {
        const l = loops[k];
        if (Math.abs(b.gain - l.g) + Math.abs(b.rate - l.r) < 0.002) continue;
        l.gain.setTargetAtTime((l.g = b.gain), ctx.currentTime, 0.05);
        l.rate.setTargetAtTime((l.r = b.rate), ctx.currentTime, 0.05);
      }
    },
    /** natural: animasi selesai sendiri, nada penutup dibiarkan habis. */
    stop(natural) {
      playing = false;
      hush();
      if (!natural) level(0, 0.07);
      rest(natural ? 3500 : 500);
    },
    /** Browser baru mengizinkan suara setelah halaman disentuh. */
    unlock() {
      if (playing && wanted && !live()) {
        open();
        level(LOUD, 0.05);
      }
    },
    toggle() {
      wanted = !live();
      try {
        localStorage.setItem(KEY, wanted ? 'nyala' : 'mati');
      } catch {
        /* penyimpanan diblokir */
      }
      if (wanted) {
        open();
        level(LOUD, 0.05);
      } else {
        level(0, 0.04);
        clearTimeout(timer);
        timer = setTimeout(() => ctx.suspend(), 250);
      }
      tell();
    },
    pause(hidden) {
      if (!playing || !wanted) return;
      if (hidden) ctx.suspend();
      else ctx.resume().catch(() => {});
    },
  };
}
