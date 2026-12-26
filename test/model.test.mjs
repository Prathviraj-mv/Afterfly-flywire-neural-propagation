import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import {
  config,
  unpack,
  encode,
  sweep,
  run,
  projector,
  detect,
  MASK,
  DIGEST,
  STEPS,
} from '../src/model.mjs';
import { validate, shuffledInputs } from '../src/validation.mjs';
import { stepAt } from '../src/print.mjs';
import { readReport, verifyPair } from '../src/verify.mjs';
import { coast } from '../src/coast.mjs';
import { nextMatch, dreamLink, dreamPosition } from '../src/dream.mjs';
import { sculpture } from '../src/visions.mjs';

test('dream navigation skips silence, wraps, and never invents a control match', () => {
  const { learned, control } = run(templates, {});
  assert.equal(nextMatch(learned.labels, 0), 5);
  assert.equal(nextMatch(learned.labels, 44), 45);
  assert.equal(nextMatch(learned.labels, 47), 5);
  assert.equal(nextMatch(control.labels, 0), -1);
});

test('dream links preserve the project subpath, seed, control, and one-based step', () => {
  const url = new URL(
    dreamLink(
      'https://example.org/afterfly/#simulator',
      config({ seed: 43, control: 'reverse' }),
      'control',
      47
    )
  );
  assert.equal(url.pathname, '/afterfly/');
  assert.equal(url.hash, '#dream');
  assert.equal(url.searchParams.get('seed'), '43');
  assert.equal(url.searchParams.get('control'), 'reverse');
  assert.equal(url.searchParams.get('step'), '48');
  assert.deepEqual(dreamPosition(url.search), { track: 'control', index: 47 });
  for (const step of [0, 49, 1.5, 'bad'])
    assert.deepEqual(dreamPosition('?track=x&step=' + step), { track: 'learned', index: 0 });
});

test('dream sculptures are deterministic and have finite, distinct 3D coordinates', () => {
  const shapes = [0, 1, 2].map((i) => sculpture(i, 1000, 5));
  for (const [label, shape] of shapes.entries()) {
    assert.equal(shape.length, 6000);
    assert.deepEqual(shape, sculpture(label, 1000, 5));
    assert.ok(shape.every((n, i) => Number.isFinite(n) && (i % 6 < 3 ? Math.abs(n) < 2 : n >= 0)));
    assert.notDeepEqual(shape, shapes[(label + 1) % 3]);
  }
});

test('unforced activity can persist without an ordered replay', () => {
  const base = coast(graph, templates, '012');
  assert.equal(base.history.length, 66);
  assert.equal(base.history[0].count, 68);
  assert.equal(base.history.find((row) => row.count === 0).t, 23);
  assert.ok(
    base.history.slice(41).every((row) => row.count === 0 && row.scores.every((x) => x === 0))
  );
  const strong = coast(graph, templates, '012', 1.8);
  assert.equal(strong.history.at(-1).count, 6211);
  assert.deepEqual(strong.events, []);
  assert.deepEqual(base.events, []);
});

test('decoding templates cannot feed back into passive propagation', () => {
  const a = coast(graph, templates, '201', 1);
  const b = coast(
    graph,
    templates.map((v) => v.map(() => 0)),
    '201',
    1
  );
  assert.deepEqual(
    a.history.map((h) => h.mass),
    b.history.map((h) => h.mass)
  );
  assert.ok(b.history.every((h) => h.label === -1));
});

test('reproduction checks reject malformed files, different datasets and altered scores', () => {
  const pair = run(templates, { seed: 50 });
  const { saved, opts } = readReport(JSON.stringify(pair));
  assert.ok(verifyPair(saved, run(templates, opts)));
  assert.throws(() => readReport('{}'));
  assert.throws(() => readReport(JSON.stringify({ ...saved, dataset: 'another graph' })));
  saved.control.scores[3][1] += 0.01;
  assert.ok(!verifyPair(saved, pair));
});

const bytes = readFileSync(new URL('../data/flywire.bin', import.meta.url));
const graph = unpack(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength));
const { templates, signals } = encode(graph);

test('published graph hash, neuron classes and input counts', () => {
  assert.equal(createHash('sha256').update(bytes).digest('hex'), DIGEST);
  assert.deepEqual(
    graph.inputs.map((group) => group.length),
    [68, 39, 126]
  );
  assert.equal(graph.kc.length, 5177);
  assert.equal(graph.ids.length, 139255);
  assert.equal(graph.start[0], 0);
  assert.equal(graph.start.at(-1), graph.m);
  assert.throws(() => unpack(new ArrayBuffer(40)), /truncated/);
});

test('all packed edges are sorted, unique per row, in range and weighted', () => {
  let sum = 0;
  for (let i = 0; i < graph.n; i++) {
    if (i) assert.ok(graph.ids[i] > graph.ids[i - 1]);
    assert.ok(graph.start[i] <= graph.start[i + 1]);
    let last = -1;
    for (let j = graph.start[i]; j < graph.start[i + 1]; j++) {
      const dst = graph.edges[j] & MASK,
        count = graph.edges[j] >>> 18;
      if (dst <= last || dst >= graph.n || count === 0) assert.fail('Invalid entry ' + j);
      last = dst;
      sum += count;
    }
  }
  assert.equal(sum, 34153566);
  assert.equal(sum, graph.synapses);
});

test('opposite sources cancel and the propagation buffer resets', () => {
  const graph = {
    n: 3,
    meta: [0, 128, 0],
    edges: [(5 << 18) | 2, (8 << 18) | 2],
    start: [0, 1, 2, 2],
  };
  const wave = projector(graph);
  assert.equal(wave([0, 1], null, 1).activity[2], 0);
  assert.equal(wave([0], null, 1).activity[2], 1);
  assert.equal(wave([1], null, 1).activity[2], 0);
});

test('templates are unit vectors driven by input propagation', () => {
  for (let i = 0; i < 3; i++) {
    const vector = templates[i];
    assert.ok(Math.abs(1 - vector.reduce((s, x) => s + x * x, 0)) < 1e-10);
    assert.ok(vector.filter((v) => v > 0).length >= 160);
    assert.ok(signals[i].paths.length > 0);
    for (let j = 0; j < vector.length; j++)
      if (vector[j] > 0) assert.ok(signals[i].activity[graph.kc[j]] > 0);
  }
});

test('parameter bounds and permutation checks', () => {
  for (const settings of [
    { order: '001' },
    { order: 12 },
    { order: '0213' },
    { seed: -1 },
    { seed: 2 ** 32 },
    { seed: NaN },
    { gain: 101 },
    { gain: 3.5 },
    { control: 'bogus' },
  ])
    assert.throws(() => config(settings));
  assert.equal(config({ order: '210', seed: 0 }).seed, 0);
});

test('detection requires adjacent labels and no wraparound', () => {
  assert.deepEqual(detect([0, 1, -1, 2, 0, 1, 2, 0, 1, 2, 0, 1], '012'), [4, 7]);
  assert.deepEqual(detect([2, 1, 0], '012'), []);
  assert.deepEqual(detect([2, 1, 0], '210'), [0]);
});

test('fixed seed gives a reproducible paired result, including a negative case', () => {
  const a = run(templates, {});
  assert.deepEqual(a, run(templates, { seed: 42 }));
  assert.deepEqual(a.learned.events, [45]);
  assert.deepEqual(a.control.events, []);
  assert.deepEqual(run(templates, { seed: 45 }).learned.events, []);
  assert.equal(a.control.scores.length, STEPS);
  assert.ok(a.learned.scores.flat().every((x) => x >= 0 && x <= 1 + 1e-10));
});

test('gain zero produces identical activity in both arms under every control', () => {
  for (const control of ['off', 'reverse', 'scramble']) {
    const r = run(templates, { gain: 0, control });
    assert.deepEqual(r.learned, r.control);
  }
});

test('reverse feedback is exactly the run with the opposite taught order', () => {
  const a = run(templates, { control: 'reverse', order: '210' });
  const b = run(templates, { order: '012' });
  assert.deepEqual(a.control.scores, b.learned.scores);
  assert.deepEqual(a.control.reverse, b.learned.events);
  assert.deepEqual(a.learned.scores[0], b.learned.scores[0]);
});

test('sweep seeds wrap at 32 bits and match independent trials', () => {
  const trials = sweep(templates, { seed: 4294967295 }, 2);
  assert.deepEqual(
    trials.map((t) => t.seed),
    [4294967295, 0]
  );
  assert.equal(trials[1].learned, run(templates, { seed: 0 }).learned.events.length);
});

test('shuffled input control preserves target multiplicity, target class and edge weights', () => {
  const altered = shuffledInputs(graph, 42);
  const counts = new Int32Array(graph.n);
  let changed = 0;
  for (const cells of graph.inputs)
    for (const i of cells) {
      for (let j = graph.start[i]; j < graph.start[i + 1]; j++) {
        const a = graph.edges[j],
          b = altered.edges[j];
        assert.equal(a >>> 18, b >>> 18);
        assert.equal(graph.meta[a & MASK] & 31, graph.meta[b & MASK] & 31);
        counts[a & MASK]++;
        counts[b & MASK]--;
        changed += Number(a !== b);
      }
    }
  assert.ok(changed > 1000);
  assert.ok(counts.every((x) => x === 0));
});

test('split-half encoding check reproduces the reference margins', () => {
  const [v] = validate(graph, 42, 1);
  assert.ok(Math.abs(v.original.margin - 0.941477) < 0.00001);
  assert.ok(Math.abs(v.shuffled.margin - 0.026138) < 0.00001);
});

test('all angular sectors point to the corresponding rest steps', () => {
  for (let i = 0; i < 48; i++) {
    const angle = ((i + 0.5) * Math.PI) / 24 - Math.PI / 2;
    assert.equal(stepAt(Math.cos(angle), Math.sin(angle)), i);
  }
});
