# Contributing to Afterfly

Start with [the model notes](docs/model.md). Each experiment should make
it possible to tell which result depends on anatomy and which depends on
something an author added.

## Development

Use Node.js 20 or later. The browser, CLI, unit tests and standalone builder
have no third-party runtime dependencies.

```sh
node serve.mjs
node --test test/model.test.mjs
node tools/standalone.mjs
```

Use the URL printed by the server. All resources load from the project.
The server deliberately exposes only the client files. To host a static
copy, the required paths are index.html, src/, assets/ and data/.
Keep original notices and license terms with distributions. This project
does not need a backend or secrets.

The standalone builder handles this project's small module graph. When
adding a module, update the appropriate list in tools/standalone.mjs.
It handles one-line named imports and named function, class and const
exports. Check both the server and the rebuilt file after making changes.

## Data build

Python 3.10+ can regenerate the packed graph. The first build needs a network
connection and enough memory for the Python adjacency dictionaries.
Sources are downloaded to the ignored .cache/raw/ folder.

```sh
python tools/build_data.py --download
python tools/build_data.py
node --test test/model.test.mjs
```

The second command demonstrates rebuilding without the network. The builder
checks source digests before parsing. If upstream data changes, review the
change and its license before refreshing hashes. Never silently swap in a
different graph. The canonical output hash is recorded in src/model.mjs.

## Optional browser tests and video

In a disposable Python environment install Playwright. Install its Chromium
browser or point BROWSER_CHANNEL at a locally installed Chrome channel.
The demo also needs imageio-ffmpeg.

```sh
python -m pip install playwright imageio-ffmpeg
python -m playwright install chromium
node tools/standalone.mjs
python tools/check_browser.py
python tools/readme_figures.py
python tools/render_loop.py
python tools/render_demo.py --stills
python tools/render_demo.py
```

The browser checks open a temporary loopback server, use a fresh browser
profile, test the offline file with networking disabled, exercise the controls,
verify downloaded data against the CLI, and check layout at narrow widths.
Test screenshots and downloads go to .cache/checks/. The separate
`readme_figures.py` script captures seed 42 in both conditions, checks
the three labels against the text in the README, and writes the figures
directly to docs/. The optional `render_loop.py` script uses imageio-ffmpeg
to encode the three-step orbit for the README. No data is uploaded.

Dream mode uses the same simulated frames as the simulator.
`src/dream.mjs` handles the clock, playback and handoff between seeds.
`src/visions.mjs` builds streamlines from the cell positions, amplitudes and
directed signals in each frame. Keep that computation independent of the
classifier. Test both a silent frame and a frame with its label changed.
The browser tests save paused views of steps 46–48 to
`.cache/checks/dream-{46,47,48}.png`. Review them before updating the
corresponding files in `docs/`.

The optional 27-second silent demo uses the actual renderer, including the
camera moving around the 3D graph. It accelerates rest and slows down the
last replay for readability. Titles describe the reference result for seed
42. Recheck those titles if you change the model. Outputs land in dist/.
To prepare distributable archives after checking the project, run
`python tools/release.py`. It only packages local files.

## Review checklist

- Supply a fixed seed, a negative case and the full settings.
- Isolate the changed mechanism with a matched control.
- Show what happens at zero feedback and with a different scent order.
- Preserve 64-bit root IDs. Never convert them to JavaScript numbers.
- Keep sessions local and avoid telemetry or external assets.
- For any change to model semantics, update the version, tests, docs,
  example JSON, UI copy and demo. Distinguish visual changes from data changes.
- Preserve the MIT code license, font licenses, and separate FlyWire terms.
