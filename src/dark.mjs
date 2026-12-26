import { CUES, VERSION, DIGEST, incomingLinks } from './model.mjs';
import { Brain } from './brain.mjs';
import { icon, setSeek } from './ui.mjs';

export function darkLab(wake) {
  const el = (id) => document.getElementById(id);
  let brain,
    data,
    order,
    interval,
    requested = false,
    gain = 1,
    index = 18;
  const buttons = document.querySelectorAll('[data-gain]');
  function stop() {
    clearInterval(interval);
    interval = null;
    wake();
    el('coast-play').innerHTML = icon('play');
    el('coast-play').setAttribute('aria-label', 'Play waves');
  }
  function reset() {
    stop();
    data = null;
    requested = false;
    index = 18;
    el('coast-loader').hidden = false;
    el('coast-play').disabled = el('coast-seek').disabled = el('coast-save').disabled = true;
  }
  function enter(graph, options, request) {
    if (!brain) {
      brain = new Brain(el('coast-brain'), graph, el('coast-pick'));
      brain.onInspect = stop;
      brain.inputsFor = (id) => {
        // A forced receptor on a pulse wave is overwritten by external input.
        if (index < 18 && index % 6 === 0 && graph.inputs[order[index / 6]].includes(id)) return [];
        return incomingLinks(graph, data[gain].snapshots[index - 1], { ids: [id] }, true);
      };
    }
    if (!requested) {
      requested = true;
      order = options.order;
      request();
    } else if (data) refresh();
  }
  function receive(runs) {
    data = runs;
    el('coast-loader').hidden = true;
    el('coast-play').disabled = el('coast-seek').disabled = el('coast-save').disabled = false;
    el('coast-legend').innerHTML =
      Array.from(
        order,
        (i) =>
          '<span><i style="color:' +
          CUES[i].color +
          '">' +
          CUES[i].symbol +
          '</i>' +
          CUES[i].name +
          '</span>'
      ).join('') + '<span>│ Rest begins at wave 19</span>';
    refresh();
  }
  function refresh() {
    if (!data || el('dark').hidden) return;
    const run = data[gain].result,
      row = run.history[index],
      stage = Math.floor(index / 6);
    const cue = stage < 3 ? CUES[order[stage]] : undefined;
    const current = cue?.color || '#93d6f2';
    brain.set(data[gain].snapshots[index], current);
    el('coast-phase').textContent = cue
      ? 'Scent pulse ' + (stage + 1) + ' / 3'
      : 'No input · step ' + (index - 17) + ' / 48';
    el('coast-title').textContent = cue ? cue.name : row.count ? 'Residual activity' : 'Silent';
    el('coast-title').style.color = current;
    el('coast-number').textContent = 'Wave ' + (index + 1) + ' / 66';
    el('coast-step').value = index;
    setSeek(el('coast-seek'), index);
    el('coast-seek').setAttribute('aria-valuetext', el('coast-number').textContent);
    el('coast-step').setAttribute(
      'aria-valuetext',
      'Wave ' + (index + 1) + ', ' + row.count + ' active cells'
    );
    el('active-count').textContent = row.count.toLocaleString('en-US');
    el('kenyon-count').textContent = row.kcCount.toLocaleString('en-US') + ' active Kenyon cells';
    el('passive-events').textContent = run.events.length;
    const firstZero = run.history.find((r) => r.t >= 0 && !r.count);
    el('passive-detail').textContent = firstZero
      ? 'Activity falls to zero at rest step ' + (firstZero.t + 1) + '.'
      : 'At the final step, ' +
        run.history.at(-1).count.toLocaleString('en-US') +
        ' cells remain active.';
    for (const b of buttons) b.setAttribute('aria-pressed', Number(b.dataset.gain) === gain);
    const canvas = el('coast-chart'),
      w = canvas.clientWidth,
      h = canvas.clientHeight;
    const d = Math.min(2, window.devicePixelRatio || 1),
      dx = w / 66;
    canvas.width = w * d;
    canvas.height = h * d;
    const c = canvas.getContext('2d');
    c.scale(d, d);
    const max = Math.max(...data.flatMap((r) => r.result.history.map((entry) => entry.count)));
    run.history.forEach((v, i) => {
      const height = ((h - 5) * v.count) / max;
      c.fillStyle = '#292a26';
      c.fillRect(i * dx, 2, dx * 0.88, h - 2);
      c.fillStyle = i < 18 ? CUES[order[Math.floor(i / 6)]].color : '#93d6f2';
      c.fillRect(i * dx, h - height, dx * 0.88, height);
    });
    c.fillStyle = '#b7b5c8';
    c.fillRect(dx * 18 - 1, 0, 1, h);
    c.fillStyle = '#fff';
    c.fillRect(dx * (index + 0.45) - 1, 0, 2, h);
  }
  for (const b of buttons)
    b.onclick = () => {
      gain = Number(b.dataset.gain);
      refresh();
    };
  el('coast-play').onclick = () => {
    if (interval) {
      stop();
      return;
    }
    if (index === 65) index = 0;
    el('coast-play').innerHTML = icon('pause');
    el('coast-play').setAttribute('aria-label', 'Pause waves');
    refresh();
    interval = setInterval(() => {
      if (document.hidden) return;
      index++;
      refresh();
      if (index === 65) stop();
    }, 260);
    wake();
  };
  el('coast-seek').oninput = el('coast-step').oninput = (e) => {
    stop();
    index = e.target.valueAsNumber;
    refresh();
  };
  el('coast-back').onclick = () => {
    stop();
    index = 0;
    refresh();
  };
  el('coast-in').onclick = () => brain?.cameraChange(1.22);
  el('coast-out').onclick = () => brain?.cameraChange(1 / 1.22);
  el('coast-home').onclick = () => {
    if (!brain) return;
    brain.camera = { yaw: 0, pitch: 0, zoom: 1, panX: 0, panY: 0 };
    brain.cameraChange();
  };
  document.addEventListener('pointerdown', (e) => {
    if (!el('coast-pick').contains(e.target)) brain?.clearPick();
  });
  el('coast-save').onclick = () => {
    if (!data) return;
    const results = { version: VERSION, dataset: DIGEST, order, coast: data.map((r) => r.result) };
    const a = document.createElement('a');
    a.href = URL.createObjectURL(
      new Blob([JSON.stringify(results, null, 2)], { type: 'application/json' })
    );
    a.download = 'afterfly-lights-out-' + order + '.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  };
  window.addEventListener('resize', refresh);
  return {
    enter,
    clearPick: () => brain?.clearPick(),
    reset,
    receive,
    stop,
    get playing() {
      return !!interval;
    },
  };
}
