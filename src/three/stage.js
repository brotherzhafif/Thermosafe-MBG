import * as THREE from 'three';

export const COLOR = Object.fromEntries(
  Object.entries({
    night: '#0b3b37',
    orange: '#f97316',
    sun: '#facc15',
    dawn: '#fdba74',
    cream: '#fff3e4',
  }).map(([k, v]) => [k, new THREE.Color(v)]),
);

/** Panel cahaya untuk pantulan logam. */
function studioLight(renderer) {
  const s = new THREE.Scene();
  s.add(
    new THREE.Mesh(
      new THREE.SphereGeometry(20, 32, 16),
      new THREE.MeshBasicMaterial({ color: 0x8c8a86, side: THREE.BackSide }),
    ),
  );
  const panel = (x, y, z, w, h, v) => {
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(v, v, v * 0.97), side: THREE.DoubleSide }),
    );
    m.position.set(x, y, z);
    m.lookAt(0, 0, 0);
    s.add(m);
  };
  panel(0, 13, 0, 14, 14, 5);
  panel(-13, 6, -8, 7, 11, 5.5);
  panel(13, 4, -7, 5, 10, 2.4);
  panel(0, 5, 15, 16, 5, 2);
  panel(0, -12, 0, 30, 30, 0.35);
  const p = new THREE.PMREMGenerator(renderer);
  const tex = p.fromScene(s, 0.03).texture;
  p.dispose();
  return tex;
}
