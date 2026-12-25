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

export function createIntro(stage, models, home) {
  const { probe, box } = models;
  const { scene, camera, floor, bg } = stage;
  const root = new THREE.Group();
  scene.add(root);

  const tray = makeTray();
  tray.scale.setScalar(MM);
  tray.position.x = H;
  const steam = makeSteam();
  steam.position.set(H - 0.3, 0.3, 0.1);
  const trip = makeJourney(box);
  root.add(tray, steam, trip.root);

  const crew = makeHandover(models.people, trip, box);
  root.add(crew.root);

  const pokeRot = new THREE.Quaternion().setFromRotationMatrix(
    new THREE.Matrix4()
      .makeRotationY(-52 * THREE.MathUtils.DEG2RAD)
      .multiply(new THREE.Matrix4().makeRotationZ(54 * THREE.MathUtils.DEG2RAD)),
  );
  const tipOff = new THREE.Vector3(-225, 0, 0).multiplyScalar(MM).applyQuaternion(pokeRot);
  const axis = new THREE.Vector3(-1, 0, 0).applyQuaternion(pokeRot);
  const poke = new THREE.Vector3(H, 0, 0).add(TIP).sub(tipOff);

  const rings = [
    [-150, -120],
    [150, -120],
    [-52, 120],
    [52, 120],
  ].map(([x, z], i) => {
    const m = new THREE.Mesh(
      new THREE.RingGeometry(0.86, 1, 48).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({
        color: 0xfacc15,
        transparent: true,
        depthWrite: false,
        toneMapped: false,
      }),
    );
    m.position.set(x * MM, 0.27, z * MM);
    m.renderOrder = 6;
    m.userData.at = 11 + i * 0.16;
    root.add(m);
    return m;
  });

  const order = ['tray0a', 'tray0b', 'tray1a', 'tray1b', 'tray2b'];
  const camOut = [];
  const v = new THREE.Vector3();
  const q = new THREE.Quaternion();
  const STOP = 560;
  const fog = new THREE.Fog(0xffffff, 150, 620);
  const wipeAt = new THREE.Vector3();

  function seek(t) {
    const flip = t >= 11;
    bg.copy(flip ? COLOR.orange : COLOR.night)
      .lerp(COLOR.dawn, seg(t, 17, 19.5, sine))
      .lerp(COLOR.cream, seg(t, 34.4, 36.4, sine));
    const travel = seg(t, 16.4, 17.6, sine) * (1 - seg(t, 34.9, 36, sine));
    fog.color.copy(bg);
    scene.fog = travel > 0.01 ? fog : null;

    const early = t < 13.6;
    tray.visible = t < 9.55;
    steam.visible = t < 9.6;
    steam.material.uniforms.uTime.value = t;
    steam.material.uniforms.uAmount.value = (0.55 + 0.45 * seg(t, 0, 1.5)) * (1 - seg(t, 8.8, 9.5));
    steam.quaternion.copy(camera.quaternion);

    probe.root.visible = t > 3.2 && t < 10.6;
    if (probe.root.visible) {
      const away =
        (1 - seg(t, 3.4, 4.75, out)) * 5 + (1 - seg(t, 4.75, 5.35, inOut)) * 0.55 + seg(t, 8.5, 9.6, inn) * 9;
      const spin = (1 - seg(t, 3.4, 4.7, out)) * 1.5;
      probe.root.quaternion.copy(q.setFromAxisAngle(axis, spin)).multiply(pokeRot);
      probe.root.position.copy(poke).addScaledVector(axis, -away);
      probe.explode(0);
      const tick = Math.floor(t * 10) / 10;
      const warm = 1 - Math.exp(-Math.max(0, tick - 5.15) * 1.5);
      const temp = tick < 5.15 ? 27.6 : Math.min(78.4, lerp(27.6, 78.9, warm));
      probe.screen.set({ temp: Math.round(temp * 10) / 10, settled: clamp((tick - 6.6) / 0.9) });
      root.userData.reading = probeStatus(temp).code;
    }
    heat.uHeatOrigin.value.copy(TIP).add(v.set(H, 0, 0));
    heat.uHeatRadius.value = seg(t, 5.25, 7.1, sine) * 5.4;
    heat.uHeatMix.value = seg(t, 5.2, 5.4) * (1 - seg(t, 7.5, 8.5, sine));

    box.root.visible = t > 8.6;
    if (box.root.visible) {
      const m = 1 - seg(t, 13.9, 15.7, inOut);
      box.explode(0, m);
      const shut = t > 16.35;
      box.parts.pods.visible = !shut;
      box.lid(1 - seg(t, 15.3, 16.3, inOut), 1 - seg(t, 15, 16, inOut));
      order.forEach((k, i) => {
        const g = box.parts[k];
        const a = 11.9 + i * 0.24;
        const p = clamp((t - a) / 0.62);
        g.visible = p > 0 && !shut;
        g.position.y += (1 - drop(p)) * 1100;
        g.rotation.y = 0;
      });
      const g = box.parts.tray2a;
      const lidded = seg(t, 9.0, 9.55, drop);
      const fly = seg(t, 12.0, 13.75, inOut);
      g.visible = t > 9.0 && !shut;
      const from = v.set(H / MM, -2 + (1 - lidded) * 620, 0);
      g.position.lerpVectors(from, g.userData.home, fly);
      g.position.y += Math.sin(fly * Math.PI) * 330;
      g.rotation.y = ((1 - fly) * Math.PI) / 2;

      const gone = seg(Math.floor(t * 2) / 2, 17.4, 23, sine);
      const minutes = lerp(64, 118, gone);
      const temp = lerp(73.6, 68.5, gone);
      box.screen.set({ temp: Math.round(temp * 10) / 10, minutes: Math.round(minutes) });
      const on =
        t > CUE.lamp
          ? out(clamp((t - CUE.lamp) / 0.35)) * (1 + 0.5 * Math.exp(-(t - CUE.lamp) * 3))
          : seg(t, 15.9, 16.1) * (1 - seg(t, 16.8, 17.2)) * 0.8;
      box.lamp(boxStatus(temp, minutes).lamp, on);
    }
    for (const r of rings) {
      const p = clamp((t - r.userData.at) / 1.1);
      r.visible = p > 0 && p < 1;
      r.scale.setScalar(0.2 + out(p) * 0.75);
      r.material.opacity = (1 - p) * 0.95;
    }

    const roll = seg(t, 17.9, 18.6) * (1 - seg(t, 21.6, 22.9));
    const jolt = roll * 0.07 * Math.sin(t * 21) * Math.sin(t * 5.3);
    crew.boxAt(t, box.root.position);
    box.root.position.y += jolt;
    const fall = -seg(t, CUE.fall, CUE.fall + 1.6, inn) * 90;
    trip.root.visible = t > 16.2 && t < 36.5;
    if (trip.root.visible) {
      trip.van.position.x = -(1 - seg(t, 16.5, 17.8, out)) * 90;
      trip.van.position.y = GROUND + fall;
      trip.land.position.y = -(1 - seg(t, 16.4, 17.7, out)) * 75 + fall;
      trip.update(seg(t, 17.7, CUE.stop, sine) * STOP, STOP, t, seg(t, 17, 23, sine), roll);
    }
    crew.update(t, fall);
    floor.position.y = travel > 0.5 ? GROUND + 0.01 : t > 30 ? HAND.y : 0;
    floor.material.opacity = 0.26 * Math.abs(travel - 0.5) * 2;

    if (early && t < 9.6) stage.light(H, 0.6, 0, 3.2, lerp(2.2, 2.7, seg(t, 0, 5)));
    else if (travel > 0.4) {
      const n = seg(t, 25, 27.6, sine);
      stage.light(lerp(-10, 9, n), 0, lerp(0, -3, n), lerp(44, 28, n), 2.7);
    } else if (t > 30) stage.light(HAND.x, HAND.y + 1, HAND.z, 5, 2.6);
    else if (t < 14) stage.light(-3, 1, 0, 11, 2.6);
    else stage.light(0, 1, 0, 6.5, 2.6);
    scene.environmentIntensity = lerp(0.42, 0.75, seg(t, 1, 5));

    spline(CAM, t, camOut);
    camera.position.set(camOut[0], camOut[1], camOut[2]);
    v.set(camOut[3], camOut[4], camOut[5]);
    // layar tegak butuh kamera yang lebih jauh
    const { w, h } = stage.size();
    const wide = clamp(1.45 / (w / h), 1, 3.2) ** 0.66;
    camera.position.sub(v).multiplyScalar(wide).add(v);
    const land = seg(t, 35, DURATION, inOut);
    if (land > 0) {
      const end = home();
      camera.position.lerp(end.position.add(HAND), land);
      v.lerp(end.target.add(HAND), land);
      stage.setView(end.view[0] * land, lerp(-0.07 * h, end.view[1], land));
    } else stage.setView(0, -0.07 * h);
    camera.lookAt(v);
    camera.updateMatrixWorld();
    stage.sweep(flip ? 0 : seg(t, 9.5, 11, sine), COLOR.orange, wipeAt.set(H, 0.4, 0));
  }

  /** Langkah kaki dengan arah dan jarak dari kamera. Kanan layar adalah X negatif. */
  function steps() {
    const heard = (s) => {
      const [x, , z] = spline(CAM, s.t);
      return {
        t: s.t,
        pan: clamp((x - s.x) / 40, -0.6, 0.6),
        near: clamp(1.6 - Math.hypot(s.x - x, s.z - z) / 45),
      };
    };
    const { driver, teacher } = crew.steps();
    return { driver: driver.map(heard), teacher: teacher.map(heard) };
  }

  return {
    seek,
    steps,
    enter() {
      root.visible = true;
    },
    leave() {
      stage.sweep(0);
      root.visible = false;
      scene.fog = null;
      heat.uHeatMix.value = 0;
      floor.position.y = 0;
      floor.material.opacity = 0.26;
      scene.environmentIntensity = 0.75;
      bg.copy(COLOR.cream);
      box.root.position.set(0, 0, 0);
      box.root.visible = true;
      for (const [k, g] of Object.entries(box.parts)) {
        g.visible = true;
        if (k.startsWith('tray')) g.rotation.y = 0;
      }
      probe.root.quaternion.identity();
    },
    /** Gambar tiap adegan sekali selama layar muat supaya shader dan tekstur sudah siap saat diputar. */
    async warm() {
      root.visible = true;
      for (const t of REHEARSAL) {
        seek(t);
        await stage.renderer.compileAsync(scene, camera);
        stage.render();
        await new Promise((r) => {
          setTimeout(r);
        });
      }
      stage.tune(() => {
        seek(27);
        stage.render();
      });
      stage.tune(() => {
        seek(6);
        stage.render();
      });
      seek(0);
      stage.render();
    },
  };
}
