// Deterministic camera path for the README. Each exposure lasts 1.5 seconds.
async () => {
  const { Brain } = await import('/src/brain.mjs');
  const { DEFAULTS, CUES, unpack } = await import('/src/model.mjs');
  const buffer = await (await fetch('/data/flywire.bin')).arrayBuffer();
  const graph = unpack(buffer.slice(0));
  const worker = new Worker('/src/worker.mjs', { type: 'module' });
  const { frames, report } = await new Promise((resolve, reject) => {
    worker.onmessage = ({ data }) => (data.error ? reject(Error(data.error)) : resolve(data));
    worker.onerror = reject;
    worker.postMessage({ kind: 'run', id: 1, options: DEFAULTS, buffer }, [buffer]);
  });
  worker.terminate();
  const { learned } = report;
  const start = learned.events[0];
  if (start !== 45 || report.options.seed !== 42) throw Error('Check the reference run');
  const canvas = document.createElement('canvas');
  canvas.style.cssText = 'width:900px;height:500px;display:block';
  document.body.replaceChildren(canvas);
  const brain = new Brain(canvas, graph, document.createElement('div'));
  brain.ro.disconnect();
  await document.fonts.load('14px IBM');
  const ctx = brain.ctx;
  const layers = [0, 1, 2].map((i) => ({
    frame: frames.learned[start + i],
    ...CUES[learned.labels[start + i]],
  }));
  window.expose = (fraction) => {
    const i = Math.floor(3 * fraction);
    const angle = fraction * Math.PI * 2;
    brain.camera.yaw = -0.55 * Math.cos(angle);
    brain.camera.pitch = 0.2 * Math.sin(angle);
    brain.camera.zoom = 1.03 + 0.055 * Math.sin(angle);
    brain.project();
    const cue = layers[i];
    brain.set(cue.frame, cue.color, layers.slice(0, i));
    brain.draw(4500 * fraction);
    ctx.font = '14px IBM';
    ctx.fillStyle = '#c4c4b9';
    ctx.fillText('AFTERFLY   /   SEED 42', 24, 31);
    ctx.textAlign = 'right';
    ctx.fillText('REST    ' + (start + i + 1) + ' / 48', 876, 31);
    ctx.textAlign = 'left';
    layers.forEach((layer, j) => {
      const x = 24 + j * 288;
      ctx.fillStyle = j <= i ? layer.color : '#797a72';
      ctx.fillText(layer.name.toUpperCase() + '  /  ' + layer.type, x, 465);
      ctx.fillStyle = '#373933';
      ctx.fillRect(x, 477, 276, 2);
      ctx.fillStyle = layer.color;
      ctx.fillRect(x, 477, 276 * Math.max(0, Math.min(1, 3 * fraction - j)), 2);
    });
    return canvas.toDataURL().split(',')[1];
  };
};
