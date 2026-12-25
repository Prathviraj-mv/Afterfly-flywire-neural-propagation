// A small fixed parameter grid, including negative outcomes.
import { readFileSync } from 'node:fs';
import { unpack, encode, sweep, config } from '../src/model.mjs';
import { coast } from '../src/coast.mjs';

const bytes = readFileSync(new URL('../data/flywire.bin', import.meta.url));
const graph = unpack(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength));
const { templates } = encode(graph);
const orders = ['012', '021', '102', '120', '201', '210'];
const trials = 32;
const total = (rows, key) => rows.reduce((n, row) => n + row[key], 0);
console.log(
  'order,seeds,learned,reverse_control_forward,reverse_control_reverse,off,shuffled,coast_100,coast_152,coast_180'
);
for (const order of orders) {
  const row = [order, '42-73'];
  for (const control of ['reverse', 'off', 'scramble']) {
    const batch = sweep(templates, config({ order, control }), trials);
    if (control === 'reverse') {
      row.push(total(batch, 'learned'), total(batch, 'control'), total(batch, 'controlReverse'));
    } else row.push(total(batch, 'control'));
  }
  for (const gain of [1, 1.52, 1.8]) row.push(coast(graph, templates, order, gain).events.length);
  console.log(row.join(','));
}
