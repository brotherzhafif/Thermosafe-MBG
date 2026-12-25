import test from 'node:test';
import assert from 'node:assert/strict';
import { NAMES, RATE, make } from '../src/sound/effects.js';
import { beds, makeCues } from '../src/sound/cues.js';

const cues = makeCues({ driver: [{ t: 25, pan: 0, near: 1 }], teacher: [{ t: 26, pan: 0, near: 0.5 }] }, [
  [0.5, 3.7, ''],
]);

test('suara: tiap bunyi sah dan tidak pecah', () => {
  for (const name of NAMES) {
    const d = make(name);
    let top = 0;
    for (const x of d) {
      assert.ok(Number.isFinite(x), name);
      top = Math.max(top, Math.abs(x));
    }
    assert.ok(top > 0.3 && top <= 1, `${name}: puncak ${top}`);
  }
});

test('suara: bunyi berulang tersambung tanpa letupan', () => {
  for (const name of Object.keys(beds(0))) {
    const d = make(name);
    let jump = 0;
    for (let i = 1; i < RATE; i++) jump = Math.max(jump, Math.abs(d[i] - d[i - 1]));
    assert.ok(Math.abs(d[0] - d[d.length - 1]) <= jump * 1.2, name);
  }
});

test('suara: jadwal urut dan semua namanya ada', () => {
  cues.forEach((c, i) => {
    assert.ok(NAMES.includes(c.name), c.name);
    assert.ok(i === 0 || c.t >= cues[i - 1].t);
    assert.ok(c.gain > 0 && c.gain <= 1 && Math.abs(c.pan) <= 1);
  });
});

test('suara: latar tidak pernah negatif, dan mesin mati setelah parkir', () => {
  for (let t = 0; t < 38; t += 0.1)
    for (const b of Object.values(beds(t))) assert.ok(b.gain >= 0 && b.rate > 0);
  assert.ok(beds(20).engine.gain > 0.2);
  assert.equal(beds(24).engine.gain, 0);
});
