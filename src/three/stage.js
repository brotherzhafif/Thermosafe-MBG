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

export function createStage(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  const scene = new THREE.Scene();
  scene.environment = studioLight(renderer);
  scene.environmentIntensity = 0.75;
  const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 900);

  const key = new THREE.DirectionalLight(0xfff1de, 2.6);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.bias = -0.0004;
  key.shadow.normalBias = 0.02;
  key.shadow.radius = 5;
  scene.add(key, key.target);

  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(400, 400).rotateX(-Math.PI / 2),
    new THREE.ShadowMaterial({ color: 0x1a0d04, opacity: 0.26 }),
  );
  floor.receiveShadow = true;
  floor.renderOrder = 1;
  scene.add(floor);

  const bg = new THREE.Color().copy(COLOR.night);
  const next = new THREE.Color().copy(COLOR.orange);
  const wipe = {
    uA: { value: bg },
    uB: { value: next },
    uR: { value: 0 },
    uC: { value: new THREE.Vector2() },
    uAspect: { value: 1 },
    uEdge: { value: COLOR.sun },
  };
  const back = new THREE.Mesh(
    new THREE.PlaneGeometry(2, 2),
    new THREE.ShaderMaterial({
      depthTest: false,
      depthWrite: false,
      uniforms: wipe,
      vertexShader:
        'varying vec2 vP; void main(){ vP = position.xy; gl_Position = vec4(position.xy, 1.0, 1.0); }',
      fragmentShader: `varying vec2 vP; uniform vec3 uA, uB, uEdge; uniform vec2 uC; uniform float uR, uAspect;
      void main(){
        float d = length((vP - uC) * vec2(uAspect, 1.0));
        float w = fwidth(d);
        vec3 c = mix(uEdge, uA, smoothstep(uR - w, uR + w, d));
        c = mix(uB, c, smoothstep(uR * 0.86 - w, uR * 0.86 + w, d));
        gl_FragColor = vec4(uR > 0.0 ? c : uA, 1.0);
        #include <colorspace_fragment>
      }`,
    }),
  );
  back.renderOrder = -1000;
  back.frustumCulled = false;
  scene.add(back);
  const LOW = window.devicePixelRatio >= 2 ? 1.2 : Math.min(window.devicePixelRatio || 1, 0.85); // rasio piksel terendah
  const view = { x: 0, y: 0 };
  let w = 1;
  let h = 1;
  let ratio = Math.min(window.devicePixelRatio || 1, 2);

  const applyView = () => {
    camera.aspect = w / h;
    if (view.x || view.y) camera.setViewOffset(w, h, -view.x, -view.y, w, h);
    else camera.clearViewOffset();
    camera.updateProjectionMatrix();
  };
  const resize = () => {
    const r = canvas.parentElement.getBoundingClientRect();
    w = Math.max(1, Math.round(r.width));
    h = Math.max(1, Math.round(r.height));
    renderer.setPixelRatio(ratio);
    renderer.setSize(w, h, false);
    applyView();
  };

  const L = new THREE.Vector3(-0.55, 1, -0.62).normalize();
  const light = (x, y, z, span, power = 2.6) => {
    key.target.position.set(x, y, z);
    key.position
      .copy(L)
      .multiplyScalar(span * 2.5)
      .add(key.target.position);
    key.intensity = power;
    const c = key.shadow.camera;
    if (Math.abs(c.right - span) > span * 0.02) {
      c.left = c.bottom = -span;
      c.right = c.top = span;
      c.near = 0.1;
      c.far = span * 6;
      c.updateProjectionMatrix();
    }
  };

  // Turunkan resolusi bila frame terlambat. Kalau tidak menolong, misalnya karena mode hemat daya
  // membatasi 30 fps, kembalikan ke semula.
  let slow = 0;
  let recent = [];
  let trial = null;
  let settled = false;
  const middle = (a) => [...a].sort((x, y) => x - y)[a.length >> 1];
  const change = (to) => {
    ratio = to;
    recent = [];
    slow = 0;
    resize();
  };
  const pace = (dt) => {
    if (settled) return;
    recent.push(dt);
    if (recent.length > 40) recent.shift();
    if (trial) {
      if (recent.length < 40) return;
      const { before, from } = trial;
      trial = null;
      if (middle(recent) > before * 0.88) {
        settled = true;
        change(from);
        return;
      }
    }
    slow = dt > 0.0215 ? slow + 1 : Math.max(0, slow - 0.5);
    if (slow > 20 && ratio > LOW) {
      trial = { before: middle(recent.slice(-20)), from: ratio };
      change(Math.max(LOW, ratio * 0.8));
    }
  };
  /** Ukur waktu gambar satu adegan, lalu turunkan resolusi bila melebihi jatah 60 fps. */
  const tune = (draw) => {
    const gl = renderer.getContext();
    const px = new Uint8Array(4);
    const flush = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
    for (let i = 0; i < 3; i++) draw();
    flush();
    const from = performance.now();
    for (let i = 0; i < 6; i++) draw();
    flush();
    const ms = (performance.now() - from) / 6;
    if (ms > 10) {
      ratio = Math.max(LOW, ratio * Math.max(0.6, Math.sqrt(9.5 / ms)));
      resize();
    }
    if (ms > 22 && key.shadow.mapSize.x > 1024) {
      key.shadow.mapSize.set(1024, 1024);
      key.shadow.map?.dispose();
      key.shadow.map = null;
    }
  };

  resize();
  return {
    renderer,
    scene,
    camera,
    floor,
    bg,
    light,
    resize,
    pace,
    tune,
    size: () => ({ w, h }),
    setView(x, y) {
      if (x !== view.x || y !== view.y) {
        view.x = x;
        view.y = y;
        applyView();
      }
    },
    /** Ganti warna latar lewat lingkaran yang membesar dari titik dunia `at`. */
    sweep(k, color, at) {
      wipe.uR.value = k * 5.2;
      if (k <= 0) return;
      next.copy(color);
      wipe.uAspect.value = w / h;
      const p = at.clone().project(camera);
      wipe.uC.value.set(p.x, p.y);
    },
    render() {
      renderer.render(scene, camera);
    },
  };
}
