export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, k) => a + (b - a) * k;
export const inOut = (x) => (x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2);
export const out = (x) => 1 - (1 - x) ** 3;
export const inn = (x) => x * x * x;
export const sine = (x) => 0.5 - 0.5 * Math.cos(Math.PI * x);
export const smooth = (x) => {
  const k = clamp(x);
  return k * k * (3 - 2 * k);
};
export const drop = (x) => (x < 0.72 ? (x / 0.72) ** 2 : 1 - 0.05 * Math.sin(((x - 0.72) / 0.28) * Math.PI));

/** Kemajuan 0 sampai 1 dari t di antara a dan b. */
export const seg = (t, a, b, e = inOut) => e(clamp((t - a) / (b - a)));

const copy = (k, dst) => {
  for (let i = 1; i < k.length; i++) dst[i - 1] = k[i];
  return dst;
};

/** Interpolasi kubik monoton lewat titik [t, ...nilai]. */
export function spline(keys, t, dst = []) {
  const n = keys.length;
  if (t <= keys[0][0]) return copy(keys[0], dst);
  if (t >= keys[n - 1][0]) return copy(keys[n - 1], dst);
  let i = 0;
  while (keys[i + 1][0] < t) i++;
  const a = keys[i];
  const b = keys[i + 1];
  const h = b[0] - a[0];
  const s = (t - a[0]) / h;
  const slope = (j, k) => {
    if (j === 0 || j === n - 1) return 0;
    const p = keys[j - 1];
    const c = keys[j];
    const q = keys[j + 1];
    const d0 = (c[k] - p[k]) / (c[0] - p[0]);
    const d1 = (q[k] - c[k]) / (q[0] - c[0]);
    return d0 * d1 <= 0 ? 0 : (2 * d0 * d1) / (d0 + d1);
  };
  for (let k = 1; k < a.length; k++) {
    const s2 = s * s;
    const s3 = s2 * s;
    dst[k - 1] =
      (2 * s3 - 3 * s2 + 1) * a[k] +
      (s3 - 2 * s2 + s) * h * slope(i, k) +
      (3 * s2 - 2 * s3) * b[k] +
      (s3 - s2) * h * slope(i + 1, k);
  }
  return dst;
}

/** Pembangkit acak dengan benih tetap, jadi hasilnya sama setiap kali dimuat. */
export function random(seed) {
  let s = seed;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}
