// Ambang batas mengikuti firmware kedua alat.
export const LIMIT_MIN = 240; // batas BGN, 4 jam sejak matang
export const WARN_MIN = 210; // 30 menit sebelum batas
export const SAFE_C = 60;
export const HOLD_C = 55;
export const COOK_C = 75;

const id1 = new Intl.NumberFormat('id-ID', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
export const celsius = (t) => id1.format(t);

export function duration(min) {
  const h = Math.floor(min / 60);
  const m = Math.round(min % 60);
  return [h && `${h} jam`, (m || !h) && `${m} menit`].filter(Boolean).join(' ');
}

export function boxStatus(temp, minutes) {
  if (minutes >= LIMIT_MIN)
    return {
      code: 'DITAHAN',
      lamp: 'R',
      title: 'Jangan dibagikan',
      why: 'Sudah lewat 4\u00a0jam sejak matang.',
    };
  if (temp < HOLD_C)
    return {
      code: 'DITAHAN',
      lamp: 'R',
      title: 'Jangan dibagikan',
      why: `Suhunya di bawah ${HOLD_C}\u00a0°C.`,
    };
  if (temp < SAFE_C)
    return {
      code: 'WASPADA',
      lamp: 'Y',
      title: 'Bagikan duluan',
      why: `Suhunya sudah di bawah ${SAFE_C}\u00a0°C.`,
    };
  if (minutes >= WARN_MIN)
    return {
      code: 'WASPADA',
      lamp: 'Y',
      title: 'Bagikan duluan',
      why: `Waktunya tinggal ${duration(LIMIT_MIN - minutes)}.`,
    };
  return { code: 'LAYAK', lamp: 'G', title: 'Bagikan', why: `Sisa waktu ${duration(LIMIT_MIN - minutes)}.` };
}

export function probeStatus(temp) {
  if (temp >= COOK_C)
    return {
      code: 'AMAN >=75C',
      lamp: 'G',
      title: 'Boleh dikemas',
      why: 'Suhu intinya sudah 75\u00a0°C ke atas.',
    };
  if (temp >= SAFE_C)
    return {
      code: 'BELUM 75C',
      lamp: 'Y',
      title: 'Masak lagi sebentar',
      why: 'Suhu intinya belum sampai 75\u00a0°C.',
    };
  return {
    code: 'BAHAYA <60C',
    lamp: 'R',
    title: 'Belum matang',
    why: 'Suhu intinya masih di bawah 60\u00a0°C.',
  };
}
