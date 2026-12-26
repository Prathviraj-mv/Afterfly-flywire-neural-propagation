# Afterfly

A fruit fly brain, three smells, and 48 steps in the dark.

**[Try the live demo](https://prathviraj-mv.github.io/afterfly-flywire-neural-propagation/)** · **[Follow one burst](https://prathviraj-mv.github.io/afterfly-flywire-neural-propagation/?seed=42&step=46&track=control#dream)** · **[Lights out](https://prathviraj-mv.github.io/afterfly-flywire-neural-propagation/#dark)**

<picture>
  <source media="(prefers-reduced-motion: reduce)" srcset="docs/hop-1.png">
  <img src="docs/afterfly.gif" width="900" alt="Seed 42 with memory off. Burst 46 starts in 95 cells and spreads through three hops.">
</picture>

Afterfly is a browser experiment in memory replay. It uses the wiring of 139,255 neurons from a single fruit fly. The activity is simulated. I added a memory rule so you can switch it off and see how much of the result depends on it.

## Follow one burst

Press **D**. With the default settings, you get the same random bursts as the main experiment with memory switched off. Pick [burst 46](https://prathviraj-mv.github.io/afterfly-flywire-neural-propagation/?seed=42&step=46&track=control&hop=0#dream) and use the right arrow. The 95 filled dots you started with become sources for the next 144 cells. By the second hop, 1,267 cells are active.

| [Hop 1 · 144 cells](https://prathviraj-mv.github.io/afterfly-flywire-neural-propagation/?seed=42&step=46&track=control&hop=1#dream) | [Hop 2 · 1,267 cells](https://prathviraj-mv.github.io/afterfly-flywire-neural-propagation/?seed=42&step=46&track=control&hop=2#dream) | [Hop 3 · 1,139 cells](https://prathviraj-mv.github.io/afterfly-flywire-neural-propagation/?seed=42&step=46&track=control&hop=3#dream) |
| --- | --- | --- |
| ![748 incoming connections](docs/hop-1.png) | ![4,275 incoming connections](docs/hop-2.png) | ![14,281 incoming connections](docs/hop-3.png) |

Click a filled dot. Playback stops and you can see which cells sent it input. Rings are sources, blue lines add activity and orange lines subtract it. Every line stands for a directed pair in FlyWire. We have one position per neuron, so we draw a straight line between the two points. The bends of the actual axon are unknown here.

**Cells only** hides all the lines and rings. **Learned** adds the memory rule. The download button saves the current hop as JSON, including FlyWire IDs, coordinates, activations, synapse counts and signed inputs. [How to check a cell by hand](docs/model.md#checking-a-hop)

Each burst gets three hops. The next burst starts a fresh projection. For a continuous chain, open **[Lights out](https://prathviraj-mv.github.io/afterfly-flywire-neural-propagation/#dark)** and click an active cell to see its inputs from the previous wave.

## Run it

From the project directory, with Node.js 20 or newer, run

```sh
node serve.mjs --open
```

The graph and fonts are in the repo. There's nothing to install. To make a single file you can take offline, run `node tools/standalone.mjs` and open `dist/Afterfly.html`. The source `index.html` needs the local server.

## Look at the last three steps

In the main simulator, press **R**. The viewer loops steps 46–48 at a third of normal speed. Each step shows the activity summed over the input and three hops. The color tells you which scent the decoder matched.

Press **C** to open the drawer and switch from **Learned** to **Control**. The loop stays on the same three steps. Both runs use seed 42 and get exactly the same random input.

| | 46 · Vinegar | 47 · Geosmin | 48 · Pheromone |
| --- | --- | --- | --- |
| **70% feedback** | ![Vinegar match at step 46](docs/learned-46.png) | ![Geosmin match at step 47](docs/learned-47.png) | ![Pheromone match at step 48](docs/learned-48.png) |
| **Memory off** | ![No match at step 46](docs/control-46.png) | ![No match at step 47](docs/control-47.png) | ![No match at step 48](docs/control-48.png) |

The bottom row still has activity. None of it scores high enough to count as a smell. In the top row the winning scores are 0.559, 0.575 and 0.618. The cutoff is 0.35.

![The full 48-step run. The white line at the far right marks the only complete replay.](docs/replay.png)

Try **seed 45** with the same settings. Neither run finishes the sequence, so there's nothing to loop. Across seeds 42–73, 27 of the 32 runs produced at least one replay with feedback. There were 52 replays in total and zero with memory off.

## Where does the first spark come from?

In the main experiment, it comes from a random number generator.

The model starts by sending three separate pulses through the wiring map. Each pulse starts in a different group of smell receptors. The names are shorthand for those inputs. Real vinegar, for instance, activates more than the one channel used here.

Afterfly saves each response as a pattern across 5,177 Kenyon cells. Then it clears the activity. At each rest step the program picks 96 cells at random, allowing repeats, and adds a random amount of activity to each.

![The first vinegar pulse, shown in orange on the FlyWire wiring map](docs/simulator.png)

If a burst overlaps enough with a stored pattern, feedback amplifies it. A strong match also gives the next pattern in the taught order a head start. The same patterns are used to score the result. That makes the order we put in fairly easy to get back out.

The word *dream* is a metaphor. This experiment can't tell us what a sleeping fly experiences.

## What happens if you leave the wiring alone?

**Lights out** keeps the activity from one wave to the next. After the third pulse there are no new inputs, random bursts or memory feedback.

At 1.52× gain the last active cell falls silent at rest step 24. At 1.80× there are still 6,211 active cells at step 48. Neither run replays the sequence.

![Lights out at the last wave with 6,211 active cells and zero complete replays](docs/lights-out.png)

## Reading a dream print

Start at twelve o'clock and go clockwise. Each slice is one rest step. The threads show how closely the activity matches each smell. A white arc marks a complete sequence. Click a slice and choose **See this step in the brain**, or save the drawing as a 2400 × 2400 PNG.

![The final three steps of seed 42 selected in Dream print](docs/print.png)

<details>
<summary>Camera, playback and exports</summary>

![The controls drawer with scent order, seed and playback tracks](docs/controls.png)

Drag to rotate, Shift-drag to pan, and scroll or pinch to zoom. Click a neuron for its FlyWire ID. **Space** pauses playback, **F** toggles fullscreen, and **Esc** closes the drawer. The clock measures playback time.

For runs with several replays, open **Evidence**, click the steps you want, then press **R**. Press **R** again or scrub the timeline to leave the loop. The camera button saves the current view.

**Export** saves a PNG, a CSV with one row for each of the 96 steps across both runs, or a JSON file. Open **Evidence** first if you want the 32-seed comparison and wiring checks in the JSON. **Import** reruns the pair locally and compares each step to the saved scores. It skips the optional batch results.

</details>

## Reproduce the numbers

```sh
node --test test/model.test.mjs
node tools/experiment.mjs --seed 42 --gain 70 --order 012 --control off --trials 32 > run.json
node tools/experiment.mjs --order 012 --coast > lights-out.json
node tools/benchmark.mjs
```

The order `012` means DM1 → DA2 → DA1. Change the control to `reverse` to teach the transitions backwards, or `scramble` to shuffle which cells receive feedback. The [reference results](docs/benchmark.csv) cover all six orders.

The [model notes](docs/model.md) give the equations and assumptions. The [simulator](src/model.mjs), [passive experiment](src/coast.mjs) and [wiring checks](src/validation.mjs) run in both the browser and the CLI. See [Contributing](CONTRIBUTING.md) for the data build and browser tests.

## Sources and reuse

The question came from [Dag et al. on memory reactivation during sleep](https://doi.org/10.7554/eLife.42786). That study followed courtship learning in live flies. The scent experiment here is a separate model.

Thanks to the FlyWire Consortium and its proofreaders for the [adult fly wiring diagram](https://doi.org/10.1038/s41586-024-07558-y) and [cell annotations](https://doi.org/10.1038/s41586-024-07686-5).

The original code and documentation use the [MIT license](LICENSE). The FlyWire graph, derived images and experimental outputs have [separate CC BY-NC 4.0 terms and attribution](data/NOTICE.md). The [manifest](data/manifest.json) records the source files and hashes. The bundled fonts use the SIL Open Font License.
