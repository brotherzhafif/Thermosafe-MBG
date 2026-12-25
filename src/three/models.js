import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { dress } from './materials.js';
import { boxScreen, probeScreen } from './screens.js';

// Model CAD memakai mm, satu satuan dunia = 100 mm.
export const MM = 0.01;

// [nama, awalan nama part, geseran saat dibongkar dalam mm]
const PROBE_GROUPS = [
  ['top', ['TSP1_Shell_Top'], [0, 150, 0]],
  ['screen', ['TSP1_Screen', 'VIS_TFT18', 'X_TftScrew'], [0, 104, 0]],
  ['buttons', ['X_Btn'], [0, 108, 0]],
  ['buzzer', ['VND_Buzzer'], [0, 104, 0]],
  ['switch', ['DUMMY_Switch'], [0, 84, 0]],
  ['boost', ['VND_MT3608'], [0, 66, 0]],
  ['clock', ['VND_DS3231'], [0, 58, 0]],
  ['brain', ['VND_ESP32'], [0, 42, 0]],
  ['board', ['VIS_Perfboard'], [0, 24, 0]],
  ['battery', ['VND_18650'], [0, 12, 0]],
  ['charger', ['VND_TP4056'], [0, 18, 0]],
  ['probe', ['TSP1_Probe'], [-40, 0, 0]],
  ['case', ['X_Case'], [0, -78, 0]],
  ['bottom', ['TSP1_Shell_Bottom'], [0, -42, 0]],
];
const BOX_GROUPS = [
  ['lidFront', ['TSB_Lid_front'], [0, 660, 0]],
  ['lidBack', ['TSB_Lid_back'], [0, 660, 0]],
  ...['0a', '0b', '1a', '1b', '2a', '2b'].map((k) => [
    `tray${k}`,
    [`TSB_Ompreng_${k}`],
    [0, 330 + 75 * +k[0], 0],
  ]),
  ['pods', ['TSB_Floor_Pods', 'TSB_Pod_Plates', 'VND_DS18B20'], [0, 250, 0]],
  ['foam', ['TSB_End_', 'TSB_Spacers'], [0, 0, 0]],
  ['front', ['TSB_Module_Lid', 'TSB_Fasteners_lid'], [0, 0, -430]],
  [
    'ui',
    ['TSB_TFT28', 'TSB_Panel', 'TSB_Lamp', 'VND_Btn12', 'VND_Buzzer', 'TSB_Clamps_ui', 'TSB_Fasteners_ui'],
    [0, 0, -320],
  ],
  ['ports', ['TSB_TP4056', 'TSB_Switch'], [0, 0, -190]],
  [
    'core',
    [
      'TSB_Mainboard',
      'TSB_Sockets',
      'TSB_Connectors',
      'TSB_Passives',
      'TSB_Batt',
      'VND_',
      'TSB_Clamps_tray',
      'TSB_Fasteners_tray',
    ],
    [0, 0, -190],
  ],
  ['case', ['TSB_Module_Tray', 'TSB_USB_Cap', 'TSB_Fasteners_thumb'], [0, 0, -95]],
  ['dock', ['TSB_Wall_', 'TSB_Fasteners_dock', 'TSB_Sensor_Cables'], [0, 0, -20]],
  ['shell', ['TSB_Box'], [0, 0, 0]],
];

const tuned = (m) => {
  const mat = m.material.clone();
  if (m.name.startsWith('TSB_Ompreng')) {
    mat.roughness = 0.36;
    mat.color.setHex(0xc2c3c1);
  }
  return mat;
};
const WARM = [
  ['TSB_Ompreng', 0.62],
  ['TSB_Pod', 0.55],
  ['VND_DS18B20', 0.6],
  ['TSP1_Probe', 0.72],
  ['TSB_Lid', 0.2],
  ['TSB_Box', 0.16],
];

function floatGeometry(mesh) {
  const g = new THREE.BufferGeometry();
  for (const [name, src] of Object.entries(mesh.geometry.attributes)) {
    if (!['position', 'normal', 'uv', 'skinIndex', 'skinWeight'].includes(name)) continue;
    const a = new Float32Array(src.count * src.itemSize);
    for (let i = 0; i < src.count; i++)
      for (let k = 0; k < src.itemSize; k++) a[i * src.itemSize + k] = src.getComponent(i, k);
    g.setAttribute(name, new THREE.BufferAttribute(a, src.itemSize));
  }
  g.setIndex(mesh.geometry.index);
  g.applyMatrix4(mesh.matrixWorld);
  return g;
}

/** Gabungkan part menjadi satu mesh per kelompok gerak dan material. */
function assemble(gltf, groups, special) {
  gltf.scene.updateMatrixWorld(true);
  const root = new THREE.Group();
  root.scale.setScalar(MM);
  const parts = {};
  const bins = new Map();
  for (const [name, , off] of groups) {
    parts[name] = new THREE.Group();
    parts[name].userData.off = new THREE.Vector3(...off);
    root.add(parts[name]);
  }
  const mats = new Map();
  gltf.scene.traverse((m) => {
    if (!m.isMesh) return;
    const hit = groups.find(([, pre]) => pre.some((p) => m.name.startsWith(p)));
    if (!hit) return;
    const own = special(m.name);
    const warm = WARM.find(([p]) => m.name.startsWith(p))?.[1] ?? 0.1;
    const key = own ? own.uuid : `${m.material.uuid}/${warm}`;
    if (!mats.has(key))
      mats.set(key, own ?? dress(tuned(m), { warm, epp: m.material.name.startsWith('epp') ? 60 : 0 }));
    const bin = `${hit[0]}|${key}`;
    if (!bins.has(bin)) bins.set(bin, { group: hit[0], mat: mats.get(key), geos: [] });
    const g = floatGeometry(m);
    if (!own?.map) g.deleteAttribute('uv');
    bins.get(bin).geos.push(g);
  });
  for (const { group, mat, geos } of bins.values()) {
    const mesh = new THREE.Mesh(geos.length > 1 ? mergeGeometries(geos) : geos[0], mat);
    mesh.castShadow = mesh.receiveShadow = true;
    parts[group].add(mesh);
  }
  return { root, parts };
}

function crew(gltf) {
  gltf.scene.updateMatrixWorld(true);
  const { bones, joints } = gltf.scene.userData;
  const parts = {};
  gltf.scene.traverse((m) => {
    if (!m.isMesh) return;
    const [kind, part] = m.userData.part.split('.');
    (parts[kind] ??= {})[part] = floatGeometry(m);
  });
  return { bones, joints, parts };
}

const screenMaterial = (tex) => new THREE.MeshBasicMaterial({ map: tex, toneMapped: false });

function glowSprite() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  r.addColorStop(0, 'rgba(255,255,255,1)');
  r.addColorStop(0.25, 'rgba(255,255,255,.35)');
  r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r;
  g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}

export async function loadModels(onProgress) {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const base = import.meta.env.BASE_URL;
  const size = [1791644, 723280, 764308]; // ukuran file, dipakai bila server tidak mengirim content-length
  const done = size.map(() => 0);
  const sum = (a) => a.reduce((x, y) => x + y, 0);
  const get = (file, i) =>
    loader.loadAsync(`${base}models/${file}`, (e) => {
      done[i] = Math.min(1, e.loaded / (e.lengthComputable ? e.total : size[i]));
      onProgress(sum(done.map((d, k) => d * size[k])) / sum(size));
    });
  const [g1, g2, g3] = await Promise.all([get('alat1.glb', 0), get('alat2.glb', 1), get('people.glb', 2)]);

  const s1 = probeScreen();
  const m1 = screenMaterial(s1.tex);
  const probe = assemble(g1, PROBE_GROUPS, (n) => (n.startsWith('TSP1_Screen') ? m1 : null));
  probe.screen = s1;
  const INSIDE = ['boost', 'clock', 'brain', 'board', 'battery'];
  probe.explode = (e) => {
    for (const k of INSIDE) probe.parts[k].visible = e > 0.001;
    for (const g of Object.values(probe.parts)) g.position.copy(g.userData.off).multiplyScalar(e);
  };

  const s2 = boxScreen();
  const m2 = screenMaterial(s2.tex);
  const LED = { R: 0xff2a1f, Y: 0xffb400, G: 0x19e06a };
  const leds = Object.fromEntries(
    Object.entries(LED).map(([k, c]) => [
      k,
      new THREE.MeshStandardMaterial({
        color: new THREE.Color(c).multiplyScalar(0.32),
        roughness: 0.3,
        emissive: c,
        emissiveIntensity: 0,
      }),
    ]),
  );
  const box = assemble(g2, BOX_GROUPS, (n) => {
    if (n.startsWith('TSB_TFT28_AA')) return m2;
    const led = /^TSB_Lamp_LED_([RYG])/.exec(n);
    return led ? leds[led[1]] : null;
  });
  box.screen = s2;

  // pindahkan poros tutup ke engselnya
  const hinge = { lidFront: [236, -203, -1], lidBack: [236, 203, 1] };
  for (const [k, [y, z]] of Object.entries(hinge)) {
    box.parts[k].children.forEach((m) => m.geometry.translate(0, -y, -z));
    box.parts[k].userData.home = new THREE.Vector3(0, y, z);
  }
  for (const [k, g] of Object.entries(box.parts)) {
    if (!k.startsWith('tray')) continue;
    const bb = new THREE.Box3();
    g.children.forEach((m) => {
      m.geometry.computeBoundingBox();
      bb.union(m.geometry.boundingBox);
    });
    const home = new THREE.Vector3((bb.min.x + bb.max.x) / 2, bb.min.y, (bb.min.z + bb.max.z) / 2);
    g.children.forEach((m) => m.geometry.translate(-home.x, -home.y, -home.z));
    g.userData.home = home;
    g.position.copy(home);
  }
  const MODULE = ['front', 'ui', 'ports', 'core', 'case', 'dock'];
  box.explode = (body, module = body) => {
    box.parts.core.visible = module > 0.001;
    for (const [k, g] of Object.entries(box.parts)) {
      g.position.copy(g.userData.off).multiplyScalar(MODULE.includes(k) ? module : body);
      if (g.userData.home) g.position.add(g.userData.home);
    }
  };
  box.lid = (front, back = front) => {
    box.parts.lidFront.rotation.x = -front * 2.25;
    box.parts.lidBack.rotation.x = back * 1.83;
  };

  const glowTex = glowSprite();
  const glow = {};
  const LAMP_Y = { R: 153.5, Y: 142, G: 130.5 };
  for (const k of 'RYG') {
    const s = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: glowTex,
        color: LED[k],
        transparent: true,
        opacity: 0,
        depthWrite: false,
        toneMapped: false,
      }),
    );
    s.position.set(-30.5, LAMP_Y[k], -281);
    s.scale.setScalar(64);
    box.parts.ui.add(s);
    glow[k] = s;
  }
  box.lamp = (which, power = 1) => {
    for (const k of 'RYG') {
      const p = k === which ? power : 0;
      leds[k].emissiveIntensity = p * 1.1;
      glow[k].material.opacity = p * 0.6;
      glow[k].visible = p > 0.01;
    }
  };

  box.explode(0);
  box.lamp(null);
  return { probe, box, people: crew(g3) };
}
