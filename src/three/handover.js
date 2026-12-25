import * as THREE from 'three';
import { lerp, seg, sine } from '../math.js';
import { GROUND, VAN, WHEEL } from './journey.js';
import { makePerson } from './people.js';
import { cruise, makeWalk, stand } from './walk.js';

// Waktu dalam detik animasi, posisi dalam satuan dunia.
export const HAND = new THREE.Vector3(13, 0.1, -6.5); // tempat box berpindah tangan
export const CUE = {
  stop: 23,
  open: 22.9,
  out: 23.35,
  down: 24.3,
  reach: 27.5,
  pull: 27.95,
  given: 30.3,
  point: 32,
  lamp: 32.6,
  fall: 34.8,
};

const PI = Math.PI;
const cruiseOut = (x) => cruise(x, 0.45);
const HOLD = { dir: [0, 0.1, 1] };
const SEAT = { x: -17.4, z: -3.5 }; // jok sopir saat mobil berhenti
const FAR = 7; // jarak sopir dari box sebelum ditarik
const ARM = 4.9; // jarak badan dari box saat dipegang
const DOOR = [14, 34.5]; // tempat guru menunggu, relatif terhadap sekolah
