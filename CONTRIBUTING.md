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
to encode the input and three hops of seed 42, burst 46 with memory off.
It also saves each hop to `docs/hop-{1,2,3}.png`. No data is uploaded.

Dream mode uses the same simulated frames as the simulator.
`src/dream.mjs` handles playback and handoff between seeds. The projector
in `src/model.mjs` records full wavefronts before they are summed.
`incomingLinks` reads the FlyWire rows for those sources. Keep the
renderer in `src/brain.mjs` independent of the scent classifier.
Test silence, signed cancellation and exact reconstruction of each target
from its inputs. The browser tests check the exported JSON too.

The optional 27-second silent demo uses the same fixed camera and renderer.
It accelerates rest and slows down the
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
