#!/usr/bin/env node
import { parseArgs } from 'node:util';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { unpack, config, encode, run, sweep, DIGEST } from '../src/model.mjs';
import { validate } from '../src/validation.mjs';
import { coast } from '../src/coast.mjs';

const { values } = parseArgs({
  options: {
    seed: { type: 'string' },
    gain: { type: 'string' },
    order: { type: 'string' },
    control: { type: 'string' },
    trials: { type: 'string' },
    help: { type: 'boolean' },
    coast: { type: 'boolean' },
  },
});
if (values.help) {
  console.log(
    'node tools/experiment.mjs [--seed 42] [--gain 70] [--order 012] [--control off|reverse|scramble] [--trials 32] [--coast]'
  );
  process.exit(0);
}
const { trials, ...opts } = values;
for (const k of ['seed', 'gain']) if (k in opts) opts[k] = Number(opts[k]);
const c = config(opts);
const data = readFileSync(new URL('../data/flywire.bin', import.meta.url));
if (createHash('sha256').update(data).digest('hex') !== DIGEST)
  throw Error('Unexpected dataset digest');
const graph = unpack(data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength));
const { templates } = encode(graph);
const result = run(templates, c);
if (values.coast)
  result.coast = [1, 1.52, 1.8].map((gain) => coast(graph, templates, c.order, gain));
if (trials !== undefined) {
  const count = Number(trials);
  if (!Number.isInteger(count) || count < 1 || count > 10000)
    throw Error('Trials must be between 1 and 10000');
  result.trials = sweep(templates, c, count);
  result.validation = validate(graph, c.seed);
}
console.log(JSON.stringify(result, null, 2));
