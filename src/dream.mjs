import { STEPS, incomingLinks } from './model.mjs';
import { icon } from './ui.mjs';
import { Brain } from './brain.mjs';

export function dreamLink(base, settings, track, index, pointsOnly = false, hop = 0) {
  const url = new URL(base);
  url.search = new URLSearchParams({ ...settings, track, step: index + 1, hop });
  if (pointsOnly) url.searchParams.set('view', 'cells');
  url.hash = 'dream';
  return url.href;
}

export function dreamPosition(search) {
  const params = new URLSearchParams(search);
  const step = Number(params.get('step'));
  const hop = Number(params.get('hop'));
  return {
    track: params.get('track') === 'learned' ? 'learned' : 'control',
    hop: Number.isInteger(hop) && hop >= 0 && hop <= 3 ? hop : 0,
    index: Number.isInteger(step) && step > 0 && step <= STEPS ? step - 1 : 0,
  };
}

// Hold one physical scale for both tracks and every burst.
function bounds(graph, frames) {
  const min = [Infinity, Infinity, Infinity],
    max = [-Infinity, -Infinity, -Infinity];
  for (const frame of [...frames.control, ...frames.learned]) {
    for (const i of frame.ids)
      for (let d = 0; d < 3; d++) {
        const p = graph.xyz[i * 3 + d] * 0.02;
        min[d] = Math.min(min[d], p);
        max[d] = Math.max(max[d], p);
      }
  }
  return {
    center: min.map((v, d) => (v + max[d]) / 2),
    width: max[0] - min[0],
    height: max[1] - min[1],
  };
}

export function dreamMode(request, inspect, download) {
  const el = (id) => document.getElementById(id);
  const dialog = el('dream'),
    canvas = el('vision');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let pointsOnly = false;
  const bars = Array.from({ length: STEPS }, () =>
    el('dream-bars').appendChild(document.createElement('i'))
  );
  let render, run, pending, track, step, elapsed, hop, links, playing, last, raf, statusTimer;
  const sequence = () => run.frames[track];
  const options = () => run.report.options;
  const following = () => ({ ...options(), seed: (options().seed + 1) >>> 0 });
  const hopButtons = [...dialog.querySelectorAll('[data-hop]')];
  function play(active) {
    playing = active;
    if (active) render.clearPick();
    last = null;
    el('dream-play').innerHTML = icon(playing ? 'pause' : 'play');
    el('dream-play').setAttribute('aria-label', playing ? 'Pause dream' : 'Play dream');
  }
  function draw() {
    const wave = sequence()[step].waves[hop];
    render.set(wave, '#f5fafb', pointsOnly ? [] : links);
    el('dream-caption').innerHTML =
      pointsOnly || hop === 0
        ? '● Simulated activity · Size shows strength'
        : '○ Source → ● Active &nbsp; <span class="positive">+ Excitatory</span> &nbsp; <span class="negative">− Inhibitory</span>';
  }
  function select(index, waveIndex = hop) {
    hop = waveIndex;
    step = index;
    elapsed = 0;
    const waves = sequence()[step].waves;
    const wave = waves[hop];
    links = incomingLinks(render.g, waves[hop - 1], wave);
    for (const button of hopButtons)
      button.setAttribute('aria-pressed', String(+button.dataset.hop === hop));
    el('dream-title').textContent = wave.ids.length.toLocaleString('en-US') + ' active cells';
    el('dream-stat').textContent =
      'Seed ' +
      options().seed +
      ' · Burst ' +
      (step + 1) +
      ' / 48 · ' +
      (hop ? links.length.toLocaleString('en-US') + ' links' : 'Input');
    el('dream-seek').value = step + 1;
    el('dream-seek').setAttribute(
      'aria-valuetext',
      'Step ' + (step + 1) + ', ' + el('dream-title').textContent
    );
    for (const [i, bar] of bars.entries()) bar.classList.toggle('current', i === step);
    draw();
  }
  function setTrack(value, index, waveIndex = hop) {
    track = value;
    for (const name of ['learned', 'control'])
      el('dream-' + name).setAttribute('aria-pressed', String(name === track));
    const totals = sequence().map((frame) => frame.values.reduce((sum, a) => sum + a, 0));
    const max = Math.max(...totals, 1);
    for (const [i, bar] of bars.entries()) {
      bar.style.height = 29 * (totals[i] / max) + 'px';
    }
    select(index, waveIndex);
  }
  function preload() {
    el('dream-next').disabled = true;
    pending = null;
    request(following());
  }
  function receive(data) {
    if (!dialog.open || !run || data.report.options.seed !== following().seed) return;
    pending = data;
    el('dream-next').disabled = false;
  }
  function advance() {
    if (!pending) return;
    run = pending;
    setTrack(track, 0, 0);
    preload();
  }
  function tick(now) {
    if (!dialog.open) return;
    if (playing && !document.hidden && (last === null || now - last >= 1000 / 36)) {
      const delta = last === null ? 0 : Math.min(0.25, (now - last) / 1000);
      last = now;
      elapsed += delta;
      if (elapsed >= 1) {
        if (hop < 3) select(step, hop + 1);
        else if (step === STEPS - 1) advance();
        else select(step + 1, 0);
      }
    }
    raf = requestAnimationFrame(tick);
  }
  function enter(graph, current, value, index, startHop = 0) {
    if (dialog.open) return;
    run = current;
    dialog.showModal();
    canvas.tabIndex = -1;
    canvas.focus({ preventScroll: true });
    render ||= new Brain(canvas, graph, el('dream-pick'), bounds(graph, run.frames));
    render.onInspect = () => play(false);
    render.resize();
    pointsOnly =
      location.hash === '#dream' && new URLSearchParams(location.search).get('view') === 'cells';
    el('dream-cells').setAttribute('aria-pressed', String(pointsOnly));
    el('dream-control').textContent = {
      off: 'Memory off',
      reverse: 'Reversed',
      scramble: 'Shuffled',
    }[options().control];
    setTrack(value, index, startHop);
    play(
      !reduced.matches &&
        !(location.hash === '#dream' && new URLSearchParams(location.search).has('hop'))
    );
    preload();
    raf = requestAnimationFrame(tick);
  }
  function leave() {
    if (!dialog.open) return;
    cancelAnimationFrame(raf);
    render.clearPick();
    run = pending = null;
    dialog.close();
    clearTimeout(statusTimer);
    el('dream-status').hidden = true;
    if (location.hash === '#dream') {
      const url = new URL(location.href);
      url.searchParams.delete('step');
      url.searchParams.delete('track');
      url.searchParams.delete('view');
      url.searchParams.delete('hop');
      url.hash = 'simulator';
      history.replaceState(null, '', url.href);
    }
  }
  dialog.oncancel = (e) => {
    e.preventDefault();
    leave();
  };
  el('dream-close').onclick = leave;
  el('dream-play').onclick = () => play(!playing);
  el('dream-next').onclick = advance;
  for (const btn of hopButtons)
    btn.onclick = () => {
      play(false);
      select(step, +btn.dataset.hop);
    };
  el('dream-data').onclick = () => {
    play(false);
    const { ids, xyz } = render.g;
    const root = (i) => ids[i].toString();
    const cells = (wave) =>
      wave
        ? Array.from(wave.ids, (i, p) => ({
            id: root(i),
            position_um: [0, 1, 2].map((d) => xyz[3 * i + d] / 50),
            activation: wave.values[p],
          }))
        : [];
    const waves = sequence()[step].waves;
    const record = {
      source: 'FlyWire FAFB v783 · adapted · CC BY-NC 4.0',
      model: 'Afterfly · simulated activity · links into active targets before gain',
      options: options(),
      track,
      burst: step + 1,
      hop,
      previous: cells(waves[hop - 1]),
      current: cells(waves[hop]),
      links: links.map(({ source, target, signal, count }) => ({
        source: root(source),
        target: root(target),
        synapses: count,
        signal,
      })),
    };
    download(
      new Blob([JSON.stringify(record)], { type: 'application/json' }),
      '-' + track + '-' + (step + 1) + '-hop-' + hop + '.json',
      options().seed
    );
  };
  el('dream-cells').onclick = () => {
    pointsOnly = !pointsOnly;
    el('dream-cells').setAttribute('aria-pressed', String(pointsOnly));
    draw();
  };
  el('dream-seek').oninput = (e) => {
    play(false);
    select(e.target.valueAsNumber - 1);
  };
  for (const name of ['learned', 'control'])
    el('dream-' + name).onclick = () => setTrack(name, step);
  el('dream-inspect').onclick = () => {
    const current = run;
    leave();
    inspect(current, track, step);
  };
  el('dream-full').hidden = !document.fullscreenEnabled;
  el('dream-full').onclick = () => el('expand').click();
  el('dream-share').hidden = location.protocol === 'file:';
  el('dream-share').onclick = async () => {
    play(false);
    const link = dreamLink(location.href, options(), track, step, pointsOnly, hop);
    const status = el('dream-status');
    clearTimeout(statusTimer);
    try {
      await navigator.clipboard.writeText(link);
      status.textContent = 'Link copied · Burst ' + (step + 1) + ' · Hop ' + hop;
    } catch {
      status.textContent = link;
    }
    if (dialog.open) {
      status.hidden = false;
      statusTimer = setTimeout(() => (status.hidden = true), 6500);
    }
  };
  el('dream-photo').onclick = () => {
    const target = document.createElement('canvas');
    target.width = canvas.width;
    target.height = canvas.height;
    const c = target.getContext('2d');
    c.drawImage(canvas, 0, 0);
    c.font = '14px IBM';
    c.fillStyle = '#e4e7ef';
    c.fillText(
      'Afterfly / Simulation · Hop ' + hop + ' · ' + track + ' · ' + el('dream-stat').textContent,
      15,
      28,
      target.width - 30
    );
    c.fillText(
      'FlyWire FAFB v783 · adapted · CC BY-NC 4.0',
      15,
      target.height - 15,
      target.width - 30
    );
    const name = '-dream-' + track + '-' + (step + 1) + '-hop-' + hop + '.png',
      seed = options().seed;
    target.toBlob((blob) => {
      if (blob) download(blob, name, seed);
    });
  };
  dialog.onkeydown = (e) => {
    e.stopPropagation();
    if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
    const key = e.key.toLowerCase();
    if (key === 'f' && document.fullscreenEnabled) el('dream-full').click();
    if (key === 'd') leave();
    if (e.code === 'Space' && !e.target.closest('button')) {
      e.preventDefault();
      play(!playing);
    }
    if (e.target !== el('dream-seek') && (key === 'arrowright' || key === 'arrowleft')) {
      e.preventDefault();
      play(false);
      const i = (step * 4 + hop + (key === 'arrowright' ? 1 : -1) + STEPS * 4) % (STEPS * 4);
      select(Math.floor(i / 4), i % 4);
    }
  };
  return { enter, receive, leave };
}
