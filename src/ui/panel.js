import { TOOLS } from '../parts.js';
import { celsius, duration } from '../status.js';

const $ = (selector) => document.querySelector(selector);

function numberedButton(number, className) {
  const el = document.createElement('button');
  el.type = 'button';
  el.setAttribute('aria-pressed', 'false');
  const badge = document.createElement('span');
  badge.textContent = number;
  if (className) badge.className = className;
  el.append(badge);
  return el;
}

/** Panel jelajah: pilih alat, pilih bagian, ubah suhu dan waktu. */
export function createPanel(viewer, pins) {
  const apart = $('#apart');
  const lid = $('#lid');
  const temp = $('#temp');
  const minutes = $('#minutes');
  const detail = $('#detail');
  const list = $('#parts');
  const verdict = $('#verdict');
  const tabs = [...document.querySelectorAll('[role=tab]')];
  const lastTemp = { box: 68.5, probe: 78.5 };

  function describe(title, text) {
    detail.querySelector('h3').textContent = title;
    detail.querySelector('p').textContent = text;
  }

  function paint() {
    const { apart: open, lid: lidOpen } = viewer.state;
    const status = viewer.status();
    if (verdict.dataset.lamp !== status.lamp || $('#verdict-why').textContent !== status.why) {
      verdict.dataset.lamp = status.lamp;
      $('#verdict-title').textContent = status.title;
      $('#verdict-why').textContent = status.why;
    }
    $('#temp-out').textContent = `${celsius(+temp.value)}\u00a0°C`;
    $('#minutes-out').textContent = duration(+minutes.value);
    $('#apart-out').textContent =
      open < 0.02 ? 'Utuh' : open > 0.98 ? 'Terbongkar' : `${Math.round(open * 100)}%`;
    apart.value = Math.round(open * 100);
    for (const range of [apart, temp, minutes]) {
      range.style.setProperty('--fill', `${((range.value - range.min) / (range.max - range.min)) * 100}%`);
    }
    lid.setAttribute('aria-pressed', String(!!lidOpen));
    lid.textContent = lidOpen ? 'Tutup box' : 'Buka box';
  }

  function press(id) {
    for (const el of document.querySelectorAll('.pin, #parts button')) {
      el.setAttribute('aria-pressed', String(el.dataset.id === id));
    }
  }

  function clearFocus() {
    const tool = TOOLS[viewer.state.tool];
    press(null);
    describe(tool.where, tool.intro);
    if (viewer.state.focus) viewer.focus(null);
  }

  function pick(spot) {
    if (viewer.state.focus === spot.id) {
      clearFocus();
      return;
    }
    press(spot.id);
    describe(spot.name, spot.text);
    const visible = !spot.inside || viewer.state.apart >= 0.9 || (spot.lid && viewer.state.lid);
    if (!visible) viewer.set({ apart: 1, lid: 0 });
    viewer.focus(spot);
    paint();
  }

  function build(name) {
    const tool = TOOLS[name];
    const isBox = name === 'box';
    pins.clear();
    list.replaceChildren();
    tool.spots.forEach((spot, i) => {
      const pin = numberedButton(i + 1);
      pin.className = 'pin';
      pin.hidden = true;
      pin.setAttribute('aria-label', spot.name);
      const item = numberedButton(i + 1, 'num');
      item.append(spot.name);
      for (const el of [pin, item]) {
        el.dataset.id = spot.id;
        el.addEventListener('click', () => pick(spot));
      }
      pins.add(spot.id, pin);
      const li = document.createElement('li');
      li.append(item);
      list.append(li);
    });
    viewer.setSpots(tool.spots);
    describe(tool.where, tool.intro);

    $('#minutes-row').hidden = !isBox;
    lid.hidden = !isBox;
    $('#temp-label').textContent = isBox ? 'Suhu terdingin' : 'Suhu dalam makanan';
    [temp.min, temp.max] = isBox ? [45, 80] : [30, 95];
    temp.value = lastTemp[name];
    for (const tab of tabs) {
      const selected = tab.dataset.tool === name;
      tab.setAttribute('aria-selected', String(selected));
      tab.tabIndex = selected ? 0 : -1;
    }
  }

  function choose(name) {
    if (name !== viewer.state.tool) {
      viewer.set({ tool: name });
      build(name);
    }
    paint();
  }

  tabs.forEach((tab, i) => {
    tab.addEventListener('click', () => choose(tab.dataset.tool));
    tab.addEventListener('keydown', (e) => {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      const next = tabs[(i + 1) % tabs.length];
      next.focus();
      choose(next.dataset.tool);
    });
  });
  apart.addEventListener('input', () => {
    if (viewer.state.focus) clearFocus();
    const open = apart.value / 100;
    viewer.set(open > 0.05 ? { apart: open, lid: 0 } : { apart: open });
    paint();
  });
  lid.addEventListener('click', () => {
    if (viewer.state.focus) clearFocus();
    viewer.set({ lid: viewer.state.lid ? 0 : 1, apart: 0 });
    paint();
  });
  temp.addEventListener('input', () => {
    const { tool } = viewer.state;
    lastTemp[tool] = +temp.value;
    viewer.set(tool === 'box' ? { temp: +temp.value } : { probeTemp: +temp.value });
    paint();
  });
  minutes.addEventListener('input', () => {
    viewer.set({ minutes: +minutes.value });
    paint();
  });
  $('#zoom-in').addEventListener('click', () => viewer.zoom(0.8));
  $('#zoom-out').addEventListener('click', () => viewer.zoom(1.25));
  $('#reset').addEventListener('click', () => {
    clearFocus();
    viewer.reset();
    paint();
  });

  build(viewer.state.tool);
  paint();
  return { paint, choose };
}
