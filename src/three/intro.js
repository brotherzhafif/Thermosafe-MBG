import * as THREE from 'three';
import { boxStatus, probeStatus } from '../status.js';
import { clamp, drop, inn, inOut, lerp, out, seg, sine, spline } from '../math.js';
import { heat } from './materials.js';
import { makeSteam, makeTray } from './food.js';
import { GROUND, makeJourney } from './journey.js';
import { MM } from './models.js';
import { CUE, HAND, makeHandover } from './handover.js';
import { COLOR } from './stage.js';

export const DURATION = 37.9;
const H = -9.5; // posisi X ompreng pertama
const TIP = new THREE.Vector3(-62, 30, -46).multiplyScalar(MM);

// [mulai, selesai, teks]
export const CAPTIONS = [
  [0.5, 3.7, 'Subuh. Makan siang ini baru matang.'],
  [4.1, 8.9, 'Tusuk dulu. Minimal 75\u00a0°C, baru dikemas.'],
  [10.6, 16.2, 'Enam ompreng masuk. Empat sensor di lantai box.'],
  [18.2, 22.6, 'Di jalan, suhunya dicatat tiap menit.'],
  [23.6, 27.2, 'Sampai sekolah, sopir turun mengambil box.'],
  [28, 31.5, 'Box berpindah ke tangan guru.'],
  [32, 35.2, 'Guru cukup lihat lampunya. Hijau, bagikan.'],
];

// [t, posisi xyz, titik pandang xyz]
const CAM = [
  [0, H + 1.5, 1.05, -2.7, H - 0.55, 0.3, -0.35],
  [3.4, H + 0.3, 1.7, -3.7, H - 0.3, 0.45, -0.25],
  [5.1, H - 2.1, 2.8, -6.4, H + 0.05, 1.3, -0.1],
  [8.4, H + 1.5, 3.2, -6.1, H + 0.05, 1.1, -0.1],
  [9.6, H + 1.9, 3.9, -7.4, H + 0.2, 0.5, -0.1],
  [10.9, -4.4, 8.4, -12.6, -4.2, 0.6, 0],
  [12, 0.3, 10.4, -7.4, 0, 0.7, -0.1],
  [14, -5.4, 7, -11, 0, 1.5, -1],
  [16.2, -5.2, 3.4, -11, 0, 1.3, -0.8],
  [18.4, -4, 4.8, -52, -10, 5.2, 0],
  [20.6, -13, 2.4, -46, -10, 4.8, 0],
  [22.4, -19, 4.2, -50, -15.5, 4.2, 0],
  [24.2, -20, 3.4, -41, -15.5, 2.8, -5],
  [26, -8, 3.8, -45, -5, 2.8, -5],
  [27.8, 4, 4.2, -44, 6, 3.2, -2],
  [30.9, 10.5, 4.2, -44, 12.6, 3.2, -4],
  [32.8, 10.6, 3.4, -18, 12.4, 2, -8.9],
  [34.6, 11, 3.1, -17.3, 12.5, 1.9, -8.9],
];

const REHEARSAL = [0, 6, 7.2, 9.3, 10.5, 12.6, 15.9, 17.2, 20, 24, 28, 32.9, 36];
