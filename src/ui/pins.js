const MIN_GAP = 34;

/** Geser nomor yang berdekatan supaya tidak saling menutupi. */
function spread(spots) {
  const visible = spots.filter((s) => s.show);
  for (let pass = 0; pass < 12; pass++) {
    visible.forEach((a, i) => {
      for (const b of visible.slice(i + 1)) {
        const dx = b.x - a.x || 0.01;
        const dy = b.y - a.y;
        const d = Math.hypot(dx, dy);
        if (d >= MIN_GAP) continue;
        const push = (MIN_GAP - d) / d / 2;
        a.x -= dx * push;
        a.y -= dy * push;
        b.x += dx * push;
        b.y += dy * push;
      }
    });
  }
}

/** Tombol nomor yang menempel di bagian alat pada layar. */
export function createPins(layer) {
  const pins = new Map();

  return {
    clear() {
      pins.clear();
      layer.replaceChildren();
    },
    add(id, el) {
      pins.set(id, el);
      layer.append(el);
    },
    place(spots) {
      spread(spots);
      for (const s of spots) {
        const el = pins.get(s.id);
        if (!el) continue;
        el.hidden = !s.show;
        if (s.show) {
          el.style.transform = `translate(${s.x.toFixed(1)}px, ${s.y.toFixed(1)}px) translate(-50%, -50%)`;
        }
      }
    },
  };
}
