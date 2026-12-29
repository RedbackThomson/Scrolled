import type { BeeswarmRow } from '../../src/components/data/Beeswarm';

// Deterministic pseudo-random values so stories render the same every time.
function seeded(seed: number) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
}

/** Log-normal-ish values around `centre`, with a few equal values to show stacking. */
export function sampleDots(count: number, centre: number, seed: number, startId = 0) {
  const rand = seeded(seed);
  return Array.from({ length: count }, (_, i) => {
    const spread = (rand() + rand() + rand() - 1.5) * 0.5;
    const value = i % 7 === 0 ? centre : +(centre * 10 ** spread).toPrecision(2);
    return { id: startId + i, value };
  });
}

export const FOCUS_ID = 1000;

export function sampleRows(extra = 0): BeeswarmRow[] {
  const main: BeeswarmRow = {
    key: 'main',
    label: 'Lvl 17–27',
    highlight: true,
    dots: [
      ...sampleDots(42, 0.07, 7),
      { id: FOCUS_ID, value: 0.11 },
      { id: 999, value: 0.9, hollow: true },
    ],
  };
  const lower = Array.from({ length: extra }, (_, k) => ({
    key: `lower-${k}`,
    label: `Lvl ${6 - k * 11}–${16 - k * 11}`,
    dots: sampleDots(30, 0.1 + k * 0.03, 11 + k, 2000 + k * 100),
  })).reverse();
  const higher = Array.from({ length: extra }, (_, k) => ({
    key: `higher-${k}`,
    label: `Lvl ${28 + k * 11}–${38 + k * 11}`,
    dots: sampleDots(36, 0.05 - k * 0.01, 23 + k, 3000 + k * 100),
  }));
  return [...lower, main, ...higher];
}
