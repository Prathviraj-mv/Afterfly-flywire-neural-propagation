import { unpack, encode, run, sweep, config } from './model.mjs';
import { validate } from './validation.mjs';
import { coast } from './coast.mjs';

let graph, encoder, cues;
function frame(response) {
  const { activity, paths } = response;
  const ids = [],
    amplitudes = [];
  for (let i = 0; i < activity.length; i++) {
    if (activity[i] <= 0) continue;
    ids.push(i);
    amplitudes.push(activity[i]);
  }
  return { ids: new Uint32Array(ids), values: new Float32Array(amplitudes), paths };
}

function emitFrame(list) {
  return (state) => {
    const ids = [],
      amps = [];
    for (let k = 0; k < state.length; k++)
      if (state[k] > 0.002) {
        ids.push(graph.kc[k]);
        amps.push(state[k] * 4);
      }
    list.push(frame(encoder.propagate(ids, amps, 3, true)));
  };
}

self.onmessage = ({ data }) => {
  const { id, kind, buffer, options } = data;
  try {
    if (buffer) {
      graph = unpack(buffer);
      encoder = encode(graph);
      cues = encoder.signals.map(frame);
    }
    if (kind === 'coast') {
      const runs = [1, 1.52, 1.8].map((gain) => {
        const snapshots = [];
        const result = coast(graph, encoder.templates, options.order, gain, (activity) =>
          snapshots.push(frame({ activity, paths: [] }))
        );
        return { result, snapshots };
      });
      self.postMessage({ kind, id, runs });
      return;
    }
    if (kind === 'sweep') {
      const trials = sweep(encoder.templates, options, 32);
      const validation = validate(graph, options.seed);
      self.postMessage({ kind, id, trials, validation });
      return;
    }
    const frames = { cues, learned: [], control: [] };
    const report = run(
      encoder.templates,
      config(options),
      emitFrame(frames.learned),
      emitFrame(frames.control)
    );
    self.postMessage({ kind, id, report, frames });
  } catch (e) {
    self.postMessage({ kind, id, error: e.message });
  }
};
