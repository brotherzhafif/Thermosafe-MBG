import { NAMES, make } from './effects.js';

const bank = {};
for (const name of NAMES) bank[name] = make(name);
postMessage(
  bank,
  Object.values(bank).map((d) => d.buffer),
);
