import test from 'node:test';
import assert from 'node:assert/strict';
import { boxStatus, celsius, duration, probeStatus } from '../src/status.js';

test('box: batas suhu', () => {
  assert.equal(boxStatus(60, 0).code, 'LAYAK');
  assert.equal(boxStatus(59.9, 0).code, 'WASPADA');
  assert.equal(boxStatus(55, 0).code, 'WASPADA');
  assert.equal(boxStatus(54.9, 0).code, 'DITAHAN');
});

test('box: batas waktu berlaku walau suhunya tinggi', () => {
  assert.equal(boxStatus(70, 209).code, 'LAYAK');
  assert.equal(boxStatus(70, 210).code, 'WASPADA');
  assert.equal(boxStatus(70, 239).code, 'WASPADA');
  assert.equal(boxStatus(70, 240).code, 'DITAHAN');
});

test('termometer tusuk: profil masak', () => {
  assert.equal(probeStatus(75).lamp, 'G');
  assert.equal(probeStatus(74.9).lamp, 'Y');
  assert.equal(probeStatus(59.9).lamp, 'R');
});

test('format angka dan durasi', () => {
  assert.equal(celsius(78.4), '78,4');
  assert.equal(duration(165), '2 jam 45 menit');
  assert.equal(duration(60), '1 jam');
  assert.equal(duration(0), '0 menit');
});
