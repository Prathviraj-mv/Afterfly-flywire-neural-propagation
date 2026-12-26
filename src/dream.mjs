import { CUES, STEPS } from './model.mjs';
import { icon } from './ui.mjs';
import { dreamRenderer } from './visions.mjs';

export function nextMatch(labels, index) {
  for (let offset = 1; offset <= labels.length; offset++) {
    const at = (index + offset) % labels.length;
    if (labels[at] >= 0) return at;
  }
  return -1;
}

export function dreamLink(base, settings, track, index) {
  const url = new URL(base);
  url.search = new URLSearchParams({ ...settings, track, step: index + 1 });
  url.hash = 'dream';
  return url.href;
}

export function dreamPosition(search) {
  const params = new URLSearchParams(search);
  const step = Number(params.get('step'));
  return {
    track: params.get('track') === 'control' ? 'control' : 'learned',
    index: Number.isInteger(step) && step > 0 && step <= STEPS ? step - 1 : 0,
  };
}

export function dreamMode(request, inspect, download) {
  const el = (id) => document.getElementById(id);
  const dialog = el('dream'),
    canvas = el('vision');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const neutral = '#b6cbf2';
  const bars = Array.from({ length: STEPS }, () =>
    el('dream-bars').appendChild(document.createElement('i'))
  );
  let render,
    run,
    pending,
    track,
    step,
    elapsed,
    clock,
    playing,
    last,
    raf,
    fade,
    previous,
    statusTimer;
  const sequence = () => run.report[track];
  const options = () => run.report.options;
  const following = () => ({ ...options(), seed: (options().seed + 1) >>> 0 });
  function reveal() {
    clearTimeout(fade);
    dialog.classList.remove('drifting');
    if (playing && !reduced.matches)
      fade = setTimeout(() => dialog.classList.add('drifting'), 3700);
  }
  function play(active) {
    playing = active;
    last = null;
    el('dream-play').innerHTML = icon(playing ? 'pause' : 'play');
    el('dream-play').setAttribute('aria-label', playing ? 'Pause dream' : 'Play dream');
    reveal();
  }
  function draw() {
    if (!dialog.open || !run) return;
    const t = reduced.matches ? 1 : Math.min(1, elapsed / 0.79);
    render.draw({
      frame: run.frames[track][step],
      label: sequence().labels[step],
      previous,
      blend: t * t * (3 - 2 * t),
      seconds: reduced.matches ? 0 : clock,
      score: Math.max(...sequence().scores[step]),
    });
  }
  function select(index, animate = false, origin = -1) {
    previous = origin;
    step = index;
    elapsed = 0;
    const label = sequence().labels[step],
      score = Math.max(...sequence().scores[step]);
    const cue = CUES[label];
    const replay = sequence().events.includes(step - 2);
    dialog.style.setProperty('--tone', cue?.color || neutral);
    el('dream-title').textContent = cue ? cue.name + (replay ? ' · replay' : ' echo') : 'No match';
    el('dream-stat').textContent =
      'Seed ' + options().seed + ' · ' + (step + 1) + ' / 48 · ' + score.toFixed(3);
    el('dream-seek').value = step + 1;
    el('dream-seek').setAttribute(
      'aria-valuetext',
      'Step ' + (step + 1) + ', ' + el('dream-title').textContent
    );
    for (const [i, bar] of bars.entries()) bar.classList.toggle('current', i === step);
    if (!animate) {
      previous = label;
      draw();
    }
  }
  function setTrack(value, index, animate = false, origin = -1) {
    track = value;
    for (const name of ['learned', 'control'])
      el('dream-' + name).setAttribute('aria-pressed', String(name === track));
    for (const [i, bar] of bars.entries()) {
      bar.style.setProperty('--color', CUES[sequence().labels[i]]?.color || '#7f8ba2');
      bar.style.height = 4 + Math.max(...sequence().scores[i]) * 32 + 'px';
    }
    el('dream-jump').disabled = nextMatch(sequence().labels, index) < 0;
    select(index, animate, origin);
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
    const origin = sequence().labels[step];
    run = pending;
    setTrack(track, 0, playing, origin);
    preload();
  }
  function tick(now) {
    if (!dialog.open) return;
    if (playing && !document.hidden && (last === null || now - last >= 1000 / 36)) {
      const delta = last === null ? 0 : Math.min(0.25, (now - last) / 1000);
      last = now;
      clock += delta;
      elapsed += delta;
      const duration = sequence().labels[step] < 0 ? 0.93 : 2.6;
      const change = elapsed >= duration;
      if (change) {
        if (step === STEPS - 1) advance();
        else select(step + 1, true, sequence().labels[step]);
      }
      if (!reduced.matches || change) draw();
    }
    raf = requestAnimationFrame(tick);
  }
  function resize() {
    if (!dialog.open) return;
    render.resize();
    draw();
  }
  function enter(graph, current, value, index) {
    if (dialog.open) return;
    run = current;
    clock = 0;
    dialog.showModal();
    canvas.tabIndex = -1;
    canvas.focus({ preventScroll: true });
    render ||= dreamRenderer(canvas, graph);
    render.resize();
    setTrack(value, index);
    play(!reduced.matches);
    preload();
    raf = requestAnimationFrame(tick);
  }
  function leave() {
    if (!dialog.open) return;
    cancelAnimationFrame(raf);
    clearTimeout(fade);
    run = pending = null;
    dialog.close();
    clearTimeout(statusTimer);
    el('dream-status').hidden = true;
    if (location.hash === '#dream') {
      const url = new URL(location.href);
      url.searchParams.delete('step');
      url.searchParams.delete('track');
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
  el('dream-jump').onclick = () => {
    const index = nextMatch(sequence().labels, step);
    if (index >= 0) select(index);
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
    const link = dreamLink(location.href, options(), track, step);
    const status = el('dream-status');
    clearTimeout(statusTimer);
    try {
      await navigator.clipboard.writeText(link);
      status.textContent = 'Link copied · Step ' + (step + 1);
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
      'Afterfly / Dream · ' + track + ' · ' + el('dream-stat').textContent,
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
    const name = '-dream-' + track + '-' + (step + 1) + '.png',
      seed = options().seed;
    target.toBlob((blob) => {
      if (blob) download(blob, name, seed);
    });
  };
  canvas.addEventListener('rotate', draw);
  window.addEventListener('resize', resize);
  for (const type of ['pointerdown', 'pointermove', 'focusin'])
    dialog.addEventListener(type, reveal);
  dialog.onkeydown = (e) => {
    e.stopPropagation();
    reveal();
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
      select((step + (key === 'arrowright' ? 1 : -1) + STEPS) % STEPS);
    }
  };
  return { enter, receive, leave };
}
