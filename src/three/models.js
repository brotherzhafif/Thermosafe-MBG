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
