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
