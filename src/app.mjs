import { CUES, DEFAULTS, DIGEST, config, unpack } from './model.mjs';
import { Brain } from './brain.mjs';
import { darkLab } from './dark.mjs';
import { dreamMode, dreamPosition } from './dream.mjs';
import { readReport, verifyPair } from './verify.mjs';
import { drawPrint, stepAt } from './print.mjs';
import { icon, cueLegend, renderSequence, paintTrace, setSeek } from './ui.mjs';

const $ = (id) => document.getElementById(id);
const all = (selector) => document.querySelectorAll(selector);
const passive = darkLab(wake);
const dream = dreamMode(
  (options) => worker.postMessage({ kind: 'dream', id, options }),
  (current, track, index) => {
    if (current.report !== report) {
      id++;
      passive.reset();
      batchRequested = false;
      fill(current.report.options);
      applyRun(current, false);
    }
    selectArm(track);
    show(6 + index / 2);
  },
  download
);
function openDream() {
  if (!report || busy || page !== 'simulator') return;
  play(false);
  stopLoop();
  show(time);
  setDrawer(false);
  const index = time < 6 ? 0 : Math.min(47, Math.floor((time - 6) * 2));
  const start = location.hash === '#dream' ? dreamPosition(location.search) : { track: arm, index };
  dream.enter(brain.g, { report, frames }, start.track, start.index);
}
$('dream-enter').onclick = openDream;
function openPassive() {
  if (!report || busy) return;
  passive.enter(brain.g, report.options, () =>
    worker.postMessage({ kind: 'coast', id, options: report.options })
  );
}
for (const node of all('[data-icon]')) node.outerHTML = icon(node.dataset.icon);
$('legend').innerHTML = cueLegend() + '<span><i>—</i>No match</span>';
const controls = { off: 'Memory off', reverse: 'Reverse order', scramble: 'Shuffled cells' };
let page,
  brain,
  report,
  frames,
  order,
  worker,
  id = 0,
  arm = 'learned',
  time = 0,
  loopStart = null,
  playing = false,
  last = null;
let batchRequested = false,
  busy = false;
let reference;
const clock = (t) => '0:' + String(Math.floor(t)).padStart(2, '0');
const parameters = () => {
  const q = new URLSearchParams(location.search);
  const data = { ...DEFAULTS };
  for (const key in data)
    if (q.has(key)) data[key] = typeof data[key] === 'number' ? Number(q.get(key)) : q.get(key);
  try {
    return config(data);
  } catch {
    return config();
  }
};
function draft() {
  return {
    seed: $('seed').valueAsNumber,
    gain: $('gain').valueAsNumber,
    order,
    control: $('control').value,
  };
}
function fill(options) {
  order = options.order;
  for (const key of ['seed', 'gain', 'control']) $(key).value = options[key];
  renderSequence($('sequence'), order);
  feedback();
}
function feedback() {
  $('level').value = $('gain').value + '%';
  $('gain').style.setProperty('--pct', $('level').value);
  if (!busy && report)
    $('run').firstElementChild.textContent = Object.keys(report.options).some(
      (k) => draft()[k] !== report.options[k]
    )
      ? 'Apply & run'
      : 'Run experiment';
}
function stateUrl(options) {
  const url = new URL(location.href);
  url.search = new URLSearchParams(options);
  url.hash = 'simulator';
  return url;
}
function showPage() {
  if (location.hash !== '#dream') dream.leave();
  page = location.hash.slice(1);
  if (!['simulator', 'evidence', 'methods', 'print', 'dark'].includes(page)) page = 'simulator';
  for (const a of all('nav a')) {
    const selected = a.dataset.page === page;
    if (selected) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
    $(a.dataset.page).hidden = !selected;
  }
  const stage = page === 'simulator' || page === 'dark';
  setDrawer(false);
  document.body.classList.toggle('stage', stage);
  document
    .querySelector(stage ? '.drawer-head' : '.top')
    .append(document.querySelector('.actions'));
  $('simulator-controls').hidden = page !== 'simulator';
  $('dark-controls').hidden = page !== 'dark';
  $('controls').scrollTop = 0;
  if (!stage && document.fullscreenElement) document.exitFullscreen().catch(() => {});
  if (page !== 'simulator') {
    play(false);
    if (loopStart !== null) stopLoop();
  }
  if (page === 'evidence') evidence();
  if (page === 'dark') openPassive();
  else passive.stop();
  if (page === 'print') artwork();
  if (report && page === 'simulator') {
    show(time);
    brain.resize();
    paintTrace($('trace'), report);
    if (location.hash === '#dream') openDream();
  }
  window.scrollTo(0, 0);
}
let fade;
function wake() {
  clearTimeout(fade);
  document.body.classList.remove('quiet');
  if (!(playing || passive.playing) || !$('controls').inert) return;
  fade = setTimeout(() => document.body.classList.add('quiet'), 2800);
}
function setDrawer(open) {
  const drawer = $('controls');
  const toggle = $('toggle-controls');
  const returnFocus = drawer.contains(document.activeElement);
  // Move the live player with the drawer so both layouts share one set of inputs.
  if (open && drawer.inert) {
    const panel = $(page + '-controls');
    panel.querySelector('.timeline').prepend($(page).querySelector('.player'));
  } else if (!open && !drawer.inert) {
    const player = drawer.querySelector('.player');
    const section = player.closest('#dark-controls') ? $('dark') : $('simulator');
    section.querySelector('.view-bottom').append(player);
  }
  drawer.inert = !open;
  document.querySelector('header').inert = $('simulator').inert = $('dark').inert = open;
  toggle.setAttribute('aria-expanded', String(open));
  if (open) $('collapse').focus({ preventScroll: true });
  else if (returnFocus) toggle.focus({ preventScroll: true });
  wake();
}
$('toggle-controls').onclick = () => setDrawer(true);
$('collapse').onclick = () => setDrawer(false);
$('backdrop').onclick = () => setDrawer(false);
$('expand').hidden = !document.fullscreenEnabled;
$('expand').onclick = async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  } catch {
    notify('Full screen is unavailable in this browser window.');
  }
};
document.addEventListener('fullscreenchange', () => {
  const active = !!document.fullscreenElement;
  $('expand').innerHTML = icon(active ? 'shrink' : 'expand');
  const label = active ? 'Exit full screen' : 'Full screen';
  $('expand').title = label + ' (F)';
  $('expand').setAttribute('aria-label', label);
  wake();
});
for (const event of ['pointermove', 'pointerdown', 'focusin', 'wheel'])
  document.addEventListener(event, wake, { passive: true });
function stopLoop() {
  loopStart = null;
  $('loop').setAttribute('aria-pressed', 'false');
  $('loop').firstChild.textContent = 'Replay loop ';
}
function toggleLoop() {
  if ($('loop').disabled) return;
  if (loopStart !== null) {
    stopLoop();
    show(time);
    return;
  }
  // Keep exactly the same window when switching arms, even when one has no events.
  const other = arm === 'learned' ? 'control' : 'learned';
  const events = report[arm].events.length ? report[arm].events : report[other].events;
  loopStart = events.find((i) => 6 + (i + 3) / 2 > time) ?? events[0];
  $('loop').setAttribute('aria-pressed', 'true');
  $('loop').firstChild.textContent = 'Exit loop ';
  setDrawer(false);
  show(6 + loopStart / 2);
  play(true);
}
$('loop').onclick = toggleLoop;
function show(t) {
  time = Math.max(0, Math.min(30, t));
  const stamp = clock(time) + ' / 0:30';
  if ($('timer').textContent !== stamp) $('timer').textContent = stamp;
  $('cursor').style.left = 'calc(' + (time / 30) * 100 + '% - 1px)';
  $('scrub').value = time;
  setSeek($('seek'), time);
  if (!report) return;
  const cue = time < 6,
    index = cue ? Math.floor(time / 2) : Math.min(47, Math.floor((time - 6) * 2));
  const label = cue ? Number(report.options.order[index]) : report[arm].labels[index];
  const color = CUES[label]?.color || '#9699bd';
  const frame = cue ? frames.cues[label] : frames[arm][index];
  const looping = loopStart !== null;
  const trailCount = looping ? index - loopStart : 0;
  const phase = looping ? 'Loop · ' + (arm === 'learned' ? 'Learned' : 'Control') : 'Rest';
  const title = cue
    ? 'Encoding  ·  0' + (index + 1) + ' / 03'
    : phase + '  ·  ' + String(index + 1).padStart(2, '0') + ' / 48';
  if (brain.frame === frame && $('phase').textContent === title) return;
  $('viewer').style.setProperty('--cue', color);
  $('phase').textContent = title;
  $('signal').innerHTML = cue
    ? CUES[label].name + '<small>' + CUES[label].type + '</small>'
    : label < 0
      ? 'No match'
      : CUES[label].name + ' echo';
  $('scrub').setAttribute(
    'aria-valuetext',
    $('phase').textContent +
      ' ' +
      (cue ? CUES[label].name + ' ' + CUES[label].type : $('signal').textContent)
  );
  const matches = report[arm].events.filter((i) => !cue && i + 2 <= index).length;
  $('matches').textContent = matches + ' complete replay' + (matches === 1 ? '' : 's');
  const trails = [];
  for (let i = index - trailCount; i < index; i++) {
    trails.push({ frame: frames[arm][i], color: CUES[report[arm].labels[i]]?.color || '#9699bd' });
  }
  brain.set(frame, color, trails);
}
function play(on) {
  playing = !!(on && report && !busy && page === 'simulator');
  last = null;
  if (playing && time >= 30) show(0);
  $('play').innerHTML = icon(playing ? 'pause' : 'play');
  $('play').setAttribute('aria-label', playing ? 'Pause' : 'Play');
  wake();
}
function tick(now) {
  if (playing && !document.hidden) {
    if (last !== null) {
      const dt = (Math.min(250, now - last) / 1000) * Number($('speed').value);
      if (loopStart === null) show(time + dt);
      else {
        const start = 6 + loopStart / 2;
        show(start + ((time - start + dt / 3) % 1.5));
      }
    }
    if (time >= 30) play(false);
    last = now;
    brain.draw(now);
  }
  requestAnimationFrame(tick);
}
function selectArm(value) {
  const previousStep = $('step').valueAsNumber - 1;
  arm = value;
  for (const b of all('[data-arm]')) b.setAttribute('aria-pressed', b.dataset.arm === arm);
  show(time);
  if (page === 'print') {
    artwork();
    selectStep(previousStep);
  }
}
function selectStep(i) {
  if (!report) return;
  $('step').value = i + 1;
  $('step-label').textContent = i + 1 + ' / 48';
  $('pointer').style.transform = 'rotate(' + (i + 0.5) * 7.5 + 'deg)';
  const row = report[arm].scores[i],
    k = report[arm].labels[i];
  $('score-bars').innerHTML = row
    .map(
      (v, j) =>
        '<div class="split"><span>' +
        CUES[j].name +
        '</span><span class="meter"><span style="width:' +
        100 * v +
        '%;background:' +
        CUES[j].color +
        '"></span></span><span>' +
        v.toFixed(3) +
        '</span></div>'
    )
    .join('');
  $('print-result').textContent =
    k < 0
      ? 'No scent reached 0.35.'
      : CUES[k].name +
        ' matched.' +
        (report[arm].events.some((s) => s <= i && s + 3 > i) ? ' Part of a complete replay.' : '');
}
function artwork() {
  if (!report) return;
  $('print-seed').textContent = '#' + report.options.seed;
  drawPrint($('art'), report, arm);
  selectStep(time < 6 ? (report[arm].events[0] ?? 0) : Math.min(47, Math.floor((time - 6) * 2)));
}
$('step').oninput = () => selectStep($('step').valueAsNumber - 1);
$('art').onclick = (e) => {
  const rect = $('art').getBoundingClientRect();
  selectStep(
    stepAt(e.clientX - rect.left - rect.width / 2, e.clientY - rect.top - rect.height / 2)
  );
};
$('save-print').onclick = () => {
  if (!report) return;
  const target = document.createElement('canvas');
  drawPrint(target, report, arm, 2400);
  target.toBlob((blob) => {
    if (blob) download(blob, '-' + arm + '-print.png');
  });
};
$('inspect-step').onclick = () => {
  if (!report) return;
  location.hash = 'simulator';
  showPage();
  show(6 + ($('step').valueAsNumber - 1) * 0.5);
};
function fail(message) {
  $('loading').hidden = false;
  $('loading').textContent = message;
  $('results').textContent = message;
  $('run').firstElementChild.textContent = 'Reload to retry';
  play(false);
}
function notify(message) {
  $('notice').firstElementChild.textContent = message;
  $('notice').hidden = false;
}
$('dismiss').onclick = () => ($('notice').hidden = true);
$('import').onclick = () => $('import-file').click();
$('import-file').onchange = async (e) => {
  const file = e.target.files?.[0];
  e.target.value = '';
  if (!file || busy) return;
  try {
    if (file.size > 8 * 1024 * 1024) throw Error('Choose a run file smaller than 8 MB.');
    const { saved, opts } = readReport(await file.text());
    if (busy) return;
    fill(opts);
    if (page !== 'simulator') {
      location.hash = 'simulator';
      showPage();
    }
    execute(opts, null, saved);
  } catch (error) {
    notify(error instanceof SyntaxError ? 'That file could not be read as JSON.' : error.message);
  }
};
function execute(options, buffer, saved) {
  $('dream-enter').disabled = true;
  stopLoop();
  $('loop').disabled = true;
  setDrawer(false);
  passive.reset();
  reference = saved;
  $('notice').hidden = true;
  $('import').disabled = true;
  play(false);
  busy = true;
  $('run').disabled = $('play').disabled = $('seek').disabled = $('export').disabled = true;
  $('picture').disabled = $('save-print').disabled = $('inspect-step').disabled = true;
  $('run').firstElementChild.textContent = 'Simulating…';
  $('loading').hidden = false;
  $('loading').textContent = 'Computing paired runs…';
  batchRequested = false;
  worker.postMessage({ id: ++id, kind: 'run', options, buffer }, buffer ? [buffer] : []);
}
async function boot() {
  const initial = parameters();
  fill(initial);
  showPage();
  const response = await fetch('data/flywire.bin');
  if (!response.ok) throw Error('Missing flywire.bin. Check the data directory.');
  const buffer = await response.arrayBuffer();
  if (crypto.subtle) {
    const digest = await crypto.subtle.digest('SHA-256', buffer);
    if (
      Array.from(new Uint8Array(digest), (x) => x.toString(16).padStart(2, '0')).join('') !== DIGEST
    )
      throw Error('Dataset verification failed. Restore data/flywire.bin.');
  }
  brain = new Brain($('brain'), unpack(buffer.slice(0)), $('pick'));
  worker = new Worker(new URL('./worker.mjs', import.meta.url), { type: 'module' });
  worker.onerror = (e) =>
    fail(e.message || 'Could not start the model worker. Run the local server and refresh.');
  worker.onmessage = ({ data }) => {
    if (data.id !== id) return;
    if (data.kind === 'dream') {
      if (data.error) {
        dream.leave();
        notify('Could not prepare the next dream. ' + data.error);
      } else dream.receive(data);
      return;
    }
    if (data.error) {
      fail(data.error);
      return;
    }
    if (data.kind === 'coast') {
      passive.receive(data.runs);
      return;
    }
    if (data.kind === 'sweep') {
      report.trials = data.trials;
      report.validation = data.validation;
      if (page === 'evidence') batchView();
      return;
    }
    applyRun(data, !!report);
  };
  execute(initial, buffer);
  requestAnimationFrame(tick);
}
function applyRun(data, autoplay) {
  const updateUrl = !!report;
  report = data.report;
  if (reference) {
    notify(
      verifyPair(reference, report)
        ? 'Reproduced both runs. All 96 steps match the imported scores.'
        : 'Mismatch. The regenerated pair differs from this file. Showing the newly computed result.'
    );
    reference = null;
  }
  frames = data.frames;
  $('dream-enter').disabled = false;
  $('loop').disabled = !report.learned.events.length && !report.control.events.length;
  $('loop').title = $('loop').disabled
    ? 'No complete replay in either run'
    : 'Loop a replay in slow motion (R)';
  busy = false;
  $('import').disabled = false;
  $('run').disabled = $('play').disabled = $('seek').disabled = $('export').disabled = false;
  $('picture').disabled = $('save-print').disabled = $('inspect-step').disabled = false;
  $('loading').hidden = true;
  $('pick').hidden = true;
  if (updateUrl) history.replaceState(null, '', stateUrl(report.options).search + location.hash);
  feedback();
  time = 0;
  selectArm('learned');
  paintTrace($('trace'), report);
  play(autoplay);
  if (page === 'evidence') evidence();
  if (page === 'dark') openPassive();
  if (location.hash === '#dream') openDream();
}
function evidence() {
  if (!report || busy) {
    $('results').textContent = 'Preparing experiment…';
    return;
  }
  const { options: c, learned, control } = report;
  const names = Array.from(c.order, (i) => CUES[i].name).join(' → ');
  $('run-label').textContent =
    names +
    '   ·   ' +
    c.gain +
    '% feedback   ·   Seed ' +
    c.seed +
    '   ·   ' +
    controls[c.control];
  const diff = learned.events.length - control.events.length;
  const jump = (k, i) =>
    '<button data-jump="' +
    i +
    '" data-source="' +
    k +
    '">' +
    icon('play') +
    'Step ' +
    (i + 1) +
    '–' +
    (i + 3) +
    '</button>';
  const counts = (key) =>
    '<div><h3>' +
    (key === 'learned' ? 'Learned' : 'Control') +
    '</h3><div class="stat">' +
    report[key].events.length +
    '</div><div class="replays">' +
    report[key].events.map((i) => jump(key, i)).join('') +
    '</div></div>';
  $('results').innerHTML =
    '<section class="panel report"><h2>Complete replays during rest</h2><p>' +
    (diff === 0
      ? 'Both runs produced the same number of matches.'
      : 'The learned run produced ' +
        Math.abs(diff) +
        (diff > 0 ? ' more' : ' fewer') +
        ' than the control.') +
    ' One replay requires three consecutive matches in the taught order.</p><div class="paired">' +
    counts('learned') +
    counts('control') +
    '</div><p>Top row · Learned &nbsp; / &nbsp; Bottom row · Control</p><canvas id="compare" aria-label="48 steps per run. White marks show complete sequences."></canvas>' +
    '<div class="legend">' +
    cueLegend() +
    '<span>— No match</span><span>White line · Replay</span></div></section>' +
    '<section class="panel report"><h2>Repeat across 32 seeds</h2><p id="batch-label" aria-live="polite">Running matched pairs…</p><div id="batch"></div></section>' +
    '<section class="panel report"><h2>What did we measure?</h2><p>Each bar shows the best cosine similarity between the current activity and the three stored patterns. Below 0.35, we count no match.</p><p>The learned run has ' +
    learned.reverse.length +
    ' complete reverse sequences. The control has ' +
    control.reverse.length +
    '.</p>' +
    '<p>Feedback is an engineered memory rule. Even many successful replays cannot establish dreaming or biological learning.</p><a href="#methods" class="link">Read the methods ' +
    icon('arrow') +
    '</a></section>' +
    '<section class="panel report validation"><h2>Does the wiring distinguish scents?</h2><p>We split each receptor group in half and compare the patterns evoked by each half. Then we shuffle receptor connections and run the same test. This checks scent encoding before memory feedback.</p><div id="validation">Testing eight splits…</div></section>';
  paintTrace($('compare'), report, true);
  if (report.trials) batchView();
  else if (!batchRequested) {
    batchRequested = true;
    worker.postMessage({ kind: 'sweep', id, options: c });
  }
}
function batchView() {
  const trials = report.trials;
  const mean = (k) => (trials.reduce((s, t) => s + t[k], 0) / trials.length).toFixed(2);
  $('batch-label').textContent =
    'Mean replays per run · ' +
    mean('learned') +
    ' learned / ' +
    mean('control') +
    ' control. Select a seed to run it.';
  $('batch').innerHTML = trials
    .map(
      (t) =>
        '<button data-seed="' +
        t.seed +
        '" title="Run seed ' +
        t.seed +
        '"><small>#' +
        t.seed +
        '</small><span><b>' +
        t.learned +
        '</b> / ' +
        t.control +
        '</span></button>'
    )
    .join('');
  const rows = report.validation;
  function matrix(key, name) {
    const avg = (fn) => rows.reduce((sum, t) => sum + fn(t[key]), 0) / rows.length;
    const labels = CUES.map((c) => '<span style="color:' + c.color + '">' + c.type + '</span>');
    let html = '<div><h3>' + name + '</h3><div class="matrix"><span></span>' + labels.join('');
    for (let i = 0; i < 3; i++) {
      html += labels[i];
      for (let j = 0; j < 3; j++) {
        const x = avg((t) => t.similarity[i][j]);
        html +=
          '<span style="background:rgba(236,86,31,' +
          (0.05 + 0.56 * x) +
          ')">' +
          x.toFixed(3) +
          '</span>';
      }
    }
    return (
      html + '</div>Mean separation &nbsp; <b>' + avg((t) => t.margin).toFixed(3) + '</b></div>'
    );
  }
  $('validation').innerHTML =
    '<div class="matrices">' +
    matrix('original', 'FlyWire') +
    matrix('shuffled', 'Shuffled targets') +
    '</div><p>Each square shows mean cosine similarity over eight splits. Rows use the first half, columns the second. Separation is the diagonal mean minus the off-diagonal mean. Higher means the response is more specific to its scent.</p>';
}
function download(file, name, seed = report.options.seed) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(file);
  link.download = 'afterfly-' + seed + name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 5000);
}
function saveImage() {
  if (!brain?.still || !report) return;
  const el = document.createElement('canvas'),
    src = $('brain');
  el.width = src.width;
  el.height = src.height;
  const ctx = el.getContext('2d');
  ctx.drawImage(src, 0, 0);
  ctx.scale(brain.d, brain.d);
  ctx.fillStyle = '#eee8ff';
  ctx.font = '14px IBM, monospace';
  ctx.fillText('Afterfly / ' + $('signal').textContent.replace(/(DM1|DA2|DA1)$/, ' · $1'), 14, 25);
  ctx.font = '11px IBM, monospace';
  ctx.fillText(arm + ' · seed ' + report.options.seed + ' · ' + $('phase').textContent, 14, 44);
  ctx.fillText('FlyWire FAFB v783 · adapted · CC BY-NC 4.0', 14, brain.h - 14, brain.w - 28);
  el.toBlob((blob) => {
    if (blob) download(blob, '-' + arm + '-' + time.toFixed(2) + '.png');
  });
}
function csv() {
  const lines = ['seed,order,gain,control,arm,step,DM1,DA2,DA1,winner,replay_start'];
  const o = report.options;
  for (const key of ['learned', 'control']) {
    const { labels, scores, events } = report[key];
    scores.forEach((row, i) =>
      lines.push(
        [
          o.seed,
          Array.from(o.order, (j) => CUES[j].type).join('-'),
          o.gain,
          o.control,
          key,
          i + 1,
          ...row,
          CUES[labels[i]]?.type || 'none',
          Number(events.includes(i)),
        ].join(',')
      )
    );
  }
  return lines.join('\r\n');
}
$('export').onclick = () => {
  if (page === 'dark') {
    if (!$('coast-save').disabled) $('coast-save').click();
    return;
  }
  play(false);
  document.querySelector('[data-file="png"]').hidden = !brain?.still;
  $('export-name').textContent =
    'Seed ' +
    report.options.seed +
    ' · ' +
    controls[report.options.control] +
    (report.trials ? ' · 32 trials included in JSON' : ' · Single run');
  document.querySelector('[data-file="link"]').hidden = location.protocol === 'file:';
  $('copy-status').textContent = '';
  $('exports').showModal();
};
$('close').onclick = () => $('exports').close();
for (const b of all('[data-file]'))
  b.onclick = async () => {
    const type = b.dataset.file;
    if (type === 'link') {
      const url = stateUrl(report.options).href;
      try {
        await navigator.clipboard.writeText(url);
        $('copy-status').textContent = 'Copied. Local links need this server running.';
      } catch {
        $('copy-status').textContent = url;
      }
      return;
    }
    if (type === 'png') saveImage();
    else
      download(
        new Blob([type === 'json' ? JSON.stringify(report, null, 2) : csv()], {
          type: type === 'json' ? 'application/json' : 'text/csv',
        }),
        '.' + type
      );
    $('exports').close();
  };
$('results').onclick = (e) => {
  const b = e.target.closest('button');
  if (!b || busy) return;
  if (b.dataset.jump !== undefined) {
    location.hash = 'simulator';
    showPage();
    selectArm(b.dataset.source);
    show(6 + Number(b.dataset.jump) * 0.5);
  } else if (b.dataset.seed !== undefined) {
    const opts = { ...report.options, seed: Number(b.dataset.seed) };
    fill(opts);
    location.hash = 'simulator';
    showPage();
    execute(opts);
  }
};
$('sequence').onclick = (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  const i = Number(b.dataset.index),
    j = i + (b.dataset.move === 'up' ? -1 : 1);
  const seq = [...order];
  [seq[i], seq[j]] = [seq[j], seq[i]];
  order = seq.join('');
  renderSequence($('sequence'), order);
  feedback();
  $('sequence')
    .querySelector('[data-index="' + j + '"]:not(:disabled)')
    ?.focus();
};
$('shuffle').onclick = () => {
  const choices = ['012', '021', '102', '120', '201', '210'].filter((k) => k !== order);
  order = choices[Math.floor(Math.random() * choices.length)];
  renderSequence($('sequence'), order);
  feedback();
};
$('dice').onclick = () => {
  $('seed').value = Math.floor(Math.random() * 1000000);
  feedback();
};
$('setup').oninput = feedback;
$('setup').onsubmit = (e) => {
  e.preventDefault();
  if (!busy && report) execute(config(draft()));
};
for (const b of all('[data-arm]')) b.onclick = () => selectArm(b.dataset.arm);
$('play').onclick = () => play(!playing);
$('restart').onclick = () => {
  play(false);
  stopLoop();
  show(0);
};
$('seek').oninput = $('scrub').oninput = (e) => {
  play(false);
  stopLoop();
  show(e.target.valueAsNumber);
};
$('picture').onclick = saveImage;
$('in').onclick = () => brain?.cameraChange(1.22);
$('out').onclick = () => brain?.cameraChange(1 / 1.22);
$('home').onclick = () => {
  if (brain) {
    brain.camera = { yaw: 0, pitch: 0, zoom: 1, panX: 0, panY: 0 };
    brain.cameraChange();
  }
};
document.addEventListener('keydown', (e) => {
  if (!document.body.classList.contains('stage') || $('exports').open) return;
  wake();
  if (e.key === 'Escape') {
    setDrawer(false);
    $('pick').hidden = $('coast-pick').hidden = true;
  }
  if (e.altKey || e.ctrlKey || e.metaKey || e.repeat || e.target.matches('input, select, textarea'))
    return;
  if (e.key.toLowerCase() === 'c') setDrawer($('controls').inert);
  if (e.key.toLowerCase() === 'r' && page === 'simulator') toggleLoop();
  if (e.key.toLowerCase() === 'd') openDream();
  if (e.key.toLowerCase() === 'f' && !$('expand').hidden && $('controls').inert)
    $('expand').click();
  if (e.code === 'Space' && !e.target.closest('button,a')) {
    e.preventDefault();
    $(page === 'simulator' ? 'play' : 'coast-play').click();
  }
});
document.addEventListener('pointerdown', (e) => {
  if (!$('pick').contains(e.target)) $('pick').hidden = true;
});
window.addEventListener('hashchange', showPage);
window.addEventListener('resize', () => {
  if (!report) return;
  if (page === 'simulator') paintTrace($('trace'), report);
  if (page === 'evidence' && $('compare')) paintTrace($('compare'), report, true);
});
boot().catch((e) => fail(e.message));
