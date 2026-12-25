// A separate test of sensory encoding, independent of the artificial sequence rule.
import { MASK, projector, random, template } from './model.mjs';

function shuffle(values, rng) {
  for (let i = values.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [values[i], values[j]] = [values[j], values[i]];
  }
  return values;
}

// Randomize destinations of selected receptor edges within target class.
// Per-source counts and weights and total target edge multiplicities survive.
// This is a multigraph null. Parallel edges are allowed.
export function shuffledInputs(graph, seed) {
  const edges = graph.edges.slice(),
    rng = random(seed),
    pools = new Map();
  for (const group of graph.inputs)
    for (const i of group) {
      for (let j = graph.start[i]; j < graph.start[i + 1]; j++) {
        const kind = graph.meta[edges[j] & MASK] & 31;
        if (!pools.has(kind)) pools.set(kind, []);
        pools.get(kind).push(j);
      }
    }
  for (const pool of pools.values()) {
    const targets = shuffle(
      pool.map((j) => edges[j] & MASK),
      rng
    );
    for (let i = 0; i < pool.length; i++) {
      const j = pool[i];
      edges[j] = (edges[j] & ~MASK) | targets[i];
    }
  }
  return { ...graph, edges };
}

function evaluate(graph, halves, propagate) {
  const [a, b] = halves.map((groups) =>
    groups.map((roots) => template(graph, propagate(roots, null, 5).activity))
  );
  const similarity = a.map((x) => b.map((y) => x.reduce((s, v, i) => s + v * y[i], 0)));
  let same = 0,
    different = 0;
  for (let i = 0; i < 3; i++)
    for (let j = 0; j < 3; j++) {
      if (i === j) same += similarity[i][j] / 3;
      else different += similarity[i][j] / 6;
    }
  return { similarity, same, different, margin: same - different };
}

export function validate(graph, seed, count = 8) {
  const intact = projector(graph);
  const trials = [];
  for (let k = 0; k < count; k++) {
    const key = (seed + k) >>> 0,
      rng = random(key ^ 0x394a2d11);
    const groups = graph.inputs.map((g) => shuffle(g.slice(), rng));
    const halves = [
      groups.map((g) => g.slice(0, g.length >> 1)),
      groups.map((g) => g.slice(g.length >> 1)),
    ];
    const altered = shuffledInputs(graph, key ^ 0x14590366);
    trials.push({
      seed: key,
      original: evaluate(graph, halves, intact),
      shuffled: evaluate(altered, halves, projector(altered)),
    });
  }
  return trials;
}
