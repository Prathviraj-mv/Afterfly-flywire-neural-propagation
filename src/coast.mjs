// Separate experiment: sensory pulses, then no drive, noise, or memory matrix.
// Each step continues from the preceding wave, with no activity reset.
import { CUES, MASK, STEPS, template, THRESHOLD, detect } from './model.mjs';

export function coast(graph, templates, order, gain = 1.52, emit) {
  const { n, edges, start, meta, kc } = graph;
  const signScale = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    let outgoing = 0;
    for (let j = start[i]; j < start[i + 1]; j++) outgoing += edges[j] >>> 18;
    signScale[i] = (meta[i] & 128 ? -1 : 1) / Math.max(1, outgoing);
  }
  const drive = new Float64Array(n);
  let state = new Float32Array(n),
    next = new Float32Array(n);
  const history = [],
    labels = [];
  for (let t = -18; t < STEPS; t++) {
    if (t < 0 && t % 6 === 0) for (const i of graph.inputs[order[(t + 18) / 6]]) state[i] = 1;
    let count = 0,
      mass = 0,
      kcCount = 0;
    for (let i = 0; i < n; i++) {
      if (!state[i]) continue;
      count++;
      mass += state[i];
      const s = state[i] * signScale[i];
      for (let j = start[i]; j < start[i + 1]; j++) {
        const edge = edges[j];
        drive[edge & MASK] += s * (edge >>> 18);
      }
    }
    for (let i = 0; i < n; i++) {
      const value = gain * drive[i];
      next[i] = value > 0.0008 ? Math.min(1, value) : 0;
      drive[i] = 0;
    }
    for (const i of kc) if (state[i]) kcCount++;
    let scores = CUES.map(() => 0);
    if (kcCount) {
      const code = template(graph, state);
      scores = templates.map((v) => v.reduce((sum, x, j) => sum + x * code[j], 0));
    }
    const peak = Math.max(...scores);
    const label = peak >= THRESHOLD ? scores.indexOf(peak) : -1;
    if (t >= 0) labels.push(label);
    history.push({ t, count, kcCount, mass, scores, label });
    if (emit) emit(state, t);
    [state, next] = [next, state];
  }
  return { gain, history, events: detect(labels, order) };
}
