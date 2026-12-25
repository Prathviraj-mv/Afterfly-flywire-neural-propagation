import { config, VERSION, DIGEST } from './model.mjs';

// Only the four validated settings are ever sent to the simulation.
// Files supply comparison data, never executable code or rendered HTML.
export function readReport(text) {
  const saved = JSON.parse(text);
  if (
    !saved ||
    saved.version !== VERSION ||
    saved.dataset !== DIGEST ||
    !saved.options ||
    !saved.learned ||
    !saved.control
  ) {
    throw Error('Choose an Afterfly ' + VERSION + ' JSON export with this dataset.');
  }
  const opts = config(saved.options);
  for (const key of Object.keys(opts))
    if (saved.options[key] !== opts[key]) throw Error('The run settings are incomplete.');
  return { saved, opts };
}

export function sameResult(a, b) {
  if (typeof b === 'number') return typeof a === 'number' && Math.abs(a - b) <= 1e-10;
  if (Array.isArray(b))
    return Array.isArray(a) && a.length === b.length && b.every((v, i) => sameResult(a[i], v));
  if (b && typeof b === 'object')
    return (
      !!a &&
      typeof a === 'object' &&
      Object.keys(b).length === Object.keys(a).length &&
      Object.keys(b).every((k) => sameResult(a[k], b[k]))
    );
  return a === b;
}

export function verifyPair(saved, computed) {
  return ['threshold', 'options', 'learned', 'control'].every((key) =>
    sameResult(saved[key], computed[key])
  );
}
