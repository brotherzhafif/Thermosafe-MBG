import '@fontsource-variable/open-sans/wdth.css';
import './style.css';
import { createCaption } from './ui/caption.js';
import { createPanel } from './ui/panel.js';
import { createPins } from './ui/pins.js';
import { createSoundButton } from './ui/sound-button.js';

const $ = (selector) => document.querySelector(selector);
const root = document.documentElement;
const stageEl = $('#alat');
const canvas = $('#scene');
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const wide = matchMedia('(min-width: 1100px)');
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function setMode(mode) {
  root.dataset.mode = mode;
}

function showFallback(err) {
  console.warn('Adegan 3D tidak bisa dimuat:', err);
  setMode('flat');
  $('#flat-note').textContent =
    'Model 3D tidak bisa dibuka di perangkat ini. Penjelasan alatnya tetap ada di bawah.';
}

/** Ruang kosong untuk alat di antara panel, dalam piksel panggung. */
function freeArea({ w, h }) {
  const top = 76;
  if (!wide.matches) return { x: 0, y: top, w, h: Math.max(200, $('#panel').offsetTop - top) };
  const stage = stageEl.getBoundingClientRect();
  const left = $('.panel-main').getBoundingClientRect().right;
  const right = $('.panel-try').getBoundingClientRect().left;
  return { x: left - stage.left, y: top, w: right - left, h: h - top - 72 };
}

async function start() {
  const [
    { createStage },
    { loadModels },
    { createIntro, CAPTIONS, DURATION },
    { createViewer },
    { createSound, makeBank },
    { makeCues },
  ] = await Promise.all([
    import('./three/stage.js'),
    import('./three/models.js'),
    import('./three/intro.js'),
    import('./three/viewer.js'),
    import('./sound/player.js'),
    import('./sound/cues.js'),
  ]);
  const bank = makeBank().catch((err) => {
    console.warn('Suara tidak tersedia:', err);
    return null;
  });
  await document.fonts.load('800 40px "Open Sans Variable"').catch(() => {});

  const stage = createStage(canvas);
  const loadBar = $('#load-bar');
  const models = await loadModels((p) => {
    loadBar.style.transform = `scaleX(${p})`;
  });
  stage.scene.add(models.probe.root, models.box.root);

  const pins = createPins($('#spots'));
  const viewer = createViewer(stage, models, {
    canvas,
    calm,
    freeArea: () => freeArea(stage.size()),
    onSpots: pins.place,
  });
  const intro = createIntro(stage, models, viewer.home);
  const panel = createPanel(viewer, pins);
  const caption = createCaption($('#caption'), CAPTIONS);

  let sound = null;
  const renderSoundButton = createSoundButton($('#sound'), () => sound?.toggle());
  let playing = false;
  let clock = 0;

  function finish() {
    if (!playing && root.dataset.mode === 'explore') return;
    const natural = clock >= DURATION;
    playing = false;
    sound?.stop(natural);
    caption(-1);
    intro.leave();
    setMode('explore');
    viewer.enter(natural);
    panel.paint();
  }

  function play() {
    clock = 0;
    viewer.leave();
    panel.choose('box');
    viewer.set({ apart: 0, lid: 0, focus: null });
    models.box.root.rotation.set(0, 0, 0);
    models.box.root.scale.setScalar(0.01);
    models.probe.root.scale.setScalar(0.01);
    window.scrollTo(0, 0);
    setMode('intro');
    playing = true;
    intro.enter();
    sound?.start();
  }

  $('#skip').addEventListener('click', () => {
    finish();
    $('#tab-box').focus({ preventScroll: true });
  });
  $('#replay').addEventListener('click', play);
  addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && playing) finish();
  });
  for (const type of ['pointerup', 'touchend', 'click', 'keydown']) {
    addEventListener(type, (e) => {
      if (e.key !== 'Escape' && !e.target.closest?.('#sound, #skip')) sound?.unlock();
    });
  }
  document.addEventListener('visibilitychange', () => sound?.pause(document.hidden));
  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    showFallback('konteks WebGL hilang');
  });

  let onScreen = true;
  new IntersectionObserver(([entry]) => {
    onScreen = entry.isIntersecting;
  }).observe(stageEl);
  new ResizeObserver(() => {
    stage.resize();
    viewer.resize();
  }).observe(canvas.parentElement);

  await intro.warm();

  const readyBank = await Promise.race([bank, wait(2000)]); // tanpa suara bila belum siap dalam dua detik
  if (readyBank) {
    try {
      sound = createSound(readyBank, makeCues(intro.steps(), CAPTIONS), renderSoundButton);
      renderSoundButton();
      $('#sound').hidden = false;
    } catch (err) {
      console.warn('Suara tidak tersedia:', err);
    }
    await new Promise(requestAnimationFrame);
    await wait(0);
  }

  const introBar = $('#intro-bar');
  let last = performance.now();
  let previous = last;
  let frame = 0;
  let every = 1; // di layar 120 atau 144 Hz gambar tiap dua frame supaya jedanya rata
  const gaps = [];

  function tick(now) {
    requestAnimationFrame(tick);
    gaps.push(now - previous);
    previous = now;
    if (gaps.length === 45) {
      const refresh = gaps.sort((a, b) => a - b)[12];
      every = Math.max(1, Math.floor(16.7 / refresh + 0.15));
      gaps.length = 0;
    }
    if (++frame % every) return;

    const elapsed = (now - last) / 1000;
    const dt = Math.min(0.05, elapsed);
    last = now;
    if ((!onScreen && !playing) || document.hidden) return;
    if (elapsed < 0.25) stage.pace(elapsed);
    if (playing) {
      clock += dt;
      intro.seek(Math.min(clock, DURATION));
      caption(clock);
      sound?.update(clock);
      introBar.style.transform = `scaleX(${Math.min(1, clock / DURATION)})`;
      if (clock >= DURATION) finish();
    } else {
      viewer.update(dt);
    }
    stage.render();
  }

  const linked = /^#(masalah|alur|lampu)$/.test(location.hash);
  const skipIntro = calm || linked || new URLSearchParams(location.search).has('langsung');
  if (skipIntro) finish();
  else play();
  if (linked) $(location.hash).scrollIntoView();
  requestAnimationFrame(tick);
}

start().catch(showFallback);
