// Called by render_demo.py on the local origin. Time is a deterministic frame clock.
async () => {
  const { Brain } = await import('/src/brain.mjs');
  const { drawPrint } = await import('/src/print.mjs');
  const { CUES, DEFAULTS, unpack } = await import('/src/model.mjs');
  await document.fonts.ready;
  const buffer = await (await fetch('/data/flywire.bin')).arrayBuffer();
  const graph = unpack(buffer.slice(0));
  const worker = new Worker('/src/worker.mjs', { type: 'module' });
  const { frames, report } = await new Promise((resolve, reject) => {
    worker.onmessage = (e) => (e.data.error ? reject(new Error(e.data.error)) : resolve(e.data));
    worker.onerror = reject;
    worker.postMessage({ kind: 'run', id: 1, options: DEFAULTS, buffer }, [buffer]);
  });
  worker.terminate();
  const canvas = document.createElement('canvas'),
    paper = document.createElement('canvas');
  canvas.width = 1280;
  canvas.height = 720;
  const c = canvas.getContext('2d', { alpha: false });
  const layer = document.createElement('canvas');
  layer.style.cssText = 'width:1040px;height:522px;display:block;';
  document.body.replaceChildren(layer);
  const brain = new Brain(layer, graph, document.createElement('div'));
  brain.ro.disconnect();
  drawPrint(paper, report, 'learned', 1280);
  const violet = '#c0a1ff',
    ink = '#f5f1ff',
    muted = '#b4aec8';
  function label(t, x, y, font, color = ink, align = 'left') {
    c.fillStyle = color;
    c.font = font;
    c.textAlign = align;
    c.fillText(t, x, y);
  }
  function timeline(step) {
    const x = 198,
      w = 20.1;
    for (let j = 0; j < 2; j++) {
      const y = 594 + j * 38;
      const data = j ? report.control : report.learned;
      label(j ? 'MEMORY OFF' : 'LEARNED', 52, y - 7, '15px IBM', muted);
      for (let i = 0; i < 48; i++) {
        const v = Math.max(...data.scores[i]),
          h = Math.max(3, v * 31);
        c.fillStyle = '#1b1926';
        c.fillRect(x + i * w, y - 30, w - 3, 30);
        if (i <= step) {
          c.fillStyle = CUES[data.labels[i]]?.color || '#575268';
          c.fillRect(x + i * w, y - h, w - 3, h);
        }
      }
      label(
        String(data.events.filter((i) => i + 2 <= step).length),
        1212,
        y,
        '500 31px Space',
        j ? muted : violet,
        'center'
      );
    }
    if (step >= 0) {
      c.fillStyle = ink;
      c.fillRect(x + w * (step + 1) - 2, 558, 1.5, 80);
    }
  }
  const ease = (t) => 0.5 - 0.5 * Math.cos(Math.PI * Math.min(1, Math.max(0, t)));
  window.movie = (t) => {
    c.fillStyle = '#090911';
    c.fillRect(0, 0, 1280, 720);
    const rest = t >= 7.5;
    const step =
      t < 7.5
        ? -1
        : t < 18.75
          ? Math.floor((t - 7.5) * 4)
          : Math.min(47, 45 + Math.floor(t - 18.75));
    const idx = rest ? report.learned.labels[step] : Math.min(2, Math.floor(t / 2.5));
    const cue = CUES[idx],
      color = cue?.color || '#9992c6';
    const final = ease((t - 21.6) / 0.9);
    if (final < 1) {
      brain.camera.yaw = 0.55 * Math.sin(t * 0.24 - 0.82);
      brain.camera.pitch = 0.16 * Math.cos(t * 0.37);
      brain.camera.zoom = 1 + 0.055 * Math.sin(t * 0.62);
      brain.project();
      brain.set(rest ? frames.learned[step] : frames.cues[idx], color);
      brain.draw(t * 1000);
      c.save();
      c.globalAlpha = 1 - final;
      c.drawImage(layer, 120, 28);
      const fade = c.createLinearGradient(0, 20, 0, 553);
      fade.addColorStop(0, '#090911');
      fade.addColorStop(0.16, '#09091100');
      fade.addColorStop(0.84, '#09091100');
      fade.addColorStop(1, '#090911');
      c.fillStyle = fade;
      c.fillRect(120, 28, 1040, 530);
      label(
        rest ? 'REST   /   NO SCENT INPUT' : 'ENCODING   /   0' + (idx + 1) + ' OF 03',
        1222,
        57,
        '16px IBM',
        color,
        'right'
      );
      label(
        rest ? (idx < 0 ? 'No match' : cue.name + ' echo') : cue.name + '  ·  ' + cue.type,
        1222,
        97,
        '500 32px Space',
        ink,
        'right'
      );
      if (!rest) {
        label('Can three scents return in silence?', 640, 559, '500 39px Space', ink, 'center');
        for (let i = 0; i < 3; i++) {
          const x = 310 + i * 240;
          c.fillStyle = i === idx ? CUES[i].color : '#2e293e';
          c.fillRect(x, 593, 180, 3);
          label(
            CUES[i].name,
            x + 90,
            630,
            '600 19px Manrope',
            i === idx ? CUES[i].color : muted,
            'center'
          );
        }
      } else {
        label(
          step >= 45 ? 'The trained sequence returns' : 'Identical noise, two memory rules',
          640,
          521,
          '500 34px Space',
          ink,
          'center'
        );
        timeline(step);
      }
      c.restore();
    }
    if (final > 0) {
      c.save();
      c.globalAlpha = final;
      c.drawImage(paper, 585, 24, 650, 650);
      label('DREAM PRINT   /   SEED 42', 58, 208, '18px IBM', violet);
      label('One replay.', 54, 297, '550 66px Space');
      label('Zero in control.', 54, 370, '550 66px Space');
      label('A real fly wiring map.', 58, 452, '500 26px Manrope', muted);
      label('An artificial memory rule.', 58, 492, '500 26px Manrope', muted);
      label('No claim of conscious experience.', 58, 532, '500 23px Manrope', muted);
      c.restore();
    }
    label('Afterfly', 52, 62, '600 34px Space');
    label('ARTIFICIAL DREAMS', 54, 91, '15px IBM', violet);
    label(
      'FLYWIRE FAFB v783   /   139,255 NEURONS   /   ADAPTED  ·  CC BY-NC 4.0',
      52,
      686,
      '14px IBM',
      muted
    );
    label('MODEL   /   70% FEEDBACK', 1224, 686, '14px IBM', muted, 'right');
    return canvas.toDataURL('image/jpeg', 0.95).split(',')[1];
  };
};
