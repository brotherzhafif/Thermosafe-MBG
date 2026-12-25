import * as THREE from 'three';
import { boxStatus, celsius, COOK_C, duration, LIMIT_MIN, probeStatus } from '../status.js';

const LAMP = { G: '#18be5c', Y: '#f2b705', R: '#dc2626' };
const FONT = '"Open Sans Variable", "Segoe UI", sans-serif';

function canvasScreen(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d', { willReadFrequently: true }); // digambar CPU supaya pengiriman ke GPU tidak menahan frame
  const tex = new THREE.CanvasTexture(c);
  tex.flipY = false;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  let last = '';
  return {
    tex,
    set(state) {
      const key = JSON.stringify(state);
      if (key === last) return;
      last = key;
      g.textBaseline = 'middle';
      draw(g, state);
      tex.needsUpdate = true;
    },
  };
}

const text = (g, s, x, y, size, color, align = 'left', weight = 700) => {
  g.font = `${weight} ${size}px ${FONT}`;
  g.fillStyle = color;
  g.textAlign = align;
  g.fillText(s, x, y);
};

/** Layar 1,8 inci, 128 x 160 piksel, skala 4. */
export const probeScreen = () =>
  canvasScreen(512, 640, (g, { temp, settled = 1, clock = '05:12' }) => {
    const st = probeStatus(temp);
    const c = LAMP[st.lamp];
    g.fillStyle = '#05100f';
    g.fillRect(0, 0, 512, 640);
    g.fillStyle = '#12302d';
    g.fillRect(0, 0, 512, 74);
    text(g, 'M75', 18, 38, 40, '#f97316');
    text(g, clock, 256, 38, 42, '#fff', 'center');
    g.strokeStyle = '#fff';
    g.lineWidth = 4;
    g.strokeRect(424, 22, 56, 30);
    g.fillStyle = '#18be5c';
    g.fillRect(430, 28, 36, 18);
    g.fillStyle = '#fff';
    g.fillRect(482, 30, 7, 14);
    text(g, '#B004', 18, 106, 36, '#8ca0b3');
    text(g, settled >= 1 ? 'LOCK' : 'LIVE', 494, 106, 36, settled >= 1 ? '#18be5c' : '#8ca0b3', 'right');
    text(g, celsius(temp), 236, 236, 176, c, 'center', 800);
    text(g, '°C', 500, 190, 56, c, 'right');
    for (let i = 0; i < 5; i++) {
      g.fillStyle = settled * 5 > i + 0.001 ? '#18be5c' : '#1d3b38';
      g.fillRect(20 + i * 96, 350, 86, 34);
    }
    g.fillStyle = c;
    g.fillRect(0, 424, 512, 130);
    const ink = st.lamp === 'Y' ? '#10201e' : '#fff';
    text(g, st.code, 256, temp >= COOK_C ? 464 : 490, 58, ink, 'center', 800);
    if (temp >= COOK_C) text(g, 'Batas 09:12', 256, 520, 42, ink, 'center');
    text(g, '1:LULUS  2:GAGAL  3:MENU', 256, 602, 33, '#8ca0b3', 'center');
  });

/** Layar 2,8 inci, 320 x 240 piksel, skala 3. */
export const boxScreen = () =>
  canvasScreen(960, 720, (g, { temp, minutes }) => {
    const st = boxStatus(temp, minutes);
    const c = LAMP[st.lamp];
    g.fillStyle = '#05100f';
    g.fillRect(0, 0, 960, 720);
    g.fillStyle = c;
    g.fillRect(0, 0, 960, 160);
    const ink = st.lamp === 'Y' ? '#10201e' : '#fff';
    text(g, st.code, 46, 82, 112, ink, 'left', 800);
    text(g, 'Batch 12', 914, 82, 60, ink, 'right');
    text(g, `${celsius(temp)}°C`, 480, 348, 270, '#fff', 'center', 800);
    g.fillStyle = '#1d3b38';
    g.fillRect(46, 536, 868, 28);
    g.fillStyle = c;
    g.fillRect(46, 536, 868 * Math.min(1, minutes / LIMIT_MIN), 28);
    text(
      g,
      minutes >= LIMIT_MIN ? 'Lewat 4 jam' : `Sisa ${duration(LIMIT_MIN - minutes)}`,
      46,
      640,
      76,
      '#fff',
    );
  });
