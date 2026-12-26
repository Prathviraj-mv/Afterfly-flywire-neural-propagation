# Model and limits

## The question

Can an added associative memory bring back a taught order of patterns
when the corresponding sensory drive is absent? Afterfly separates the
contribution of the graph to **encoding** from the contribution of an
artificial rule to **replay**.

The word *dream* is an artistic metaphor. The experiment contains no
model of sleep stages or consciousness. Even the strongest positive result
only describes these equations.

## 1. Graph and inputs

The builder indexes 139,255 root IDs in ascending order and sums connection
counts over neuropils for each ordered pair in the FlyWire FAFB v783 Codex
connections file. There are 2,700,513 directed pairs and 34,153,566
represented synapses. This is the filtered connectivity table. The raw
anatomical study reports more synapses. No extra edges are added to this file.

Predicted GABA and glutamate are modeled as inhibitory, all other transmitters
as excitatory. Olfactory sensory and Kenyon cells override predictions and
are treated as excitatory. These simplifications ignore receptors,
cotransmission and neuromodulation. Brain-wide anatomical positions and
connection counts are measured data. Dynamics and signs are modeling choices.

| ID | Stimulated cell type | Count | Display shorthand |
| --- | --- | ---: | --- |
| 0 | ORN_DM1 | 68 | Vinegar |
| 1 | ORN_DA2 | 39 | Geosmin |
| 2 | ORN_DA1 | 126 | Pheromone (cVA) |

Single glomerular channels are proxies for stimuli. Real vinegar, for example,
recruits several glomeruli. Background reading covers
[vinegar](https://doi.org/10.1038/nature07983),
[geosmin](https://pubmed.ncbi.nlm.nih.gov/23217715/) and
[cVA](https://pmc.ncbi.nlm.nih.gov/articles/PMC2838507/).

## 2. Encoding

Each cue begins independently with activity 1 on its selected cells and
0 elsewhere. For source i and target j, let n be the aggregated counts
and s the source sign. Compute

```text
W[i,j] = s[i] n[i,j] / max(1, sum_j n[i,j])
d      = 1.52 Wᵀ a
next   = min(1, d) for d > 0.0008, zero elsewhere
```

The display uses accumulated activity over the initial state and five waves.
For classification we take only the 5,177 Kenyon cells. Keep the largest 160
responses including all ties at the cutoff, take the elementwise square
root and normalize to unit Euclidean length. This gives templates v₀, v₁, v₂.
Ties can produce more than 160 retained cells. The order of presentation
is used to construct directed transitions between these vectors. It does
not change the isolated sensory responses.

This is a propagation model, not a calibrated spiking network. There is no
physiological clock or inference about which animal performed a behavior.

## 3. Rest

At the start of rest all activity is reset. A Mulberry32 generator seeded
with the run ID produces 48 background bursts. Each burst samples 96 Kenyon
indices uniformly with replacement, adding a uniform amplitude to each
drawn index. The resulting vector b is normalized. No receptor receives a
scheduled cue. Both arms start from the same seed and consume the same draws.

Let u be the three templates used by the feedback rule, g the slider value
divided by 100, and p the previous overlaps with u, initially zero. With
[x]₊ = max(x,0), compute

```text
a[j] = 30 g [u[j] · b − 0.032]₊
a[j] += 2.8 g [p[i] − 0.12]₊       for each taught transition i → j
x = normalize(b + sum_j a[j] u[j])
p[j] = u[j] · x
score[j] = v[j] · x
```

There is no transition from the last cue back to the first. The two gain
constants and thresholds are design choices for a visible toy mechanism.
Neither rule was estimated from recordings. The graph shapes the templates.
**The anatomical graph does not spontaneously generate the learned order.**
The rule and decoder share those templates, so strong replay is expected.
This is one reason to inspect the controls.

For the animated rest display only, components of x above 0.002 are
multiplied by 4 and projected three waves through the graph. The display
cannot influence the next step. Dots use a single representative coordinate
per cell. Curves are illustrative paths between connected cells. Moving
points show direction, not conduction times or measured spikes.

## 4. Controls, matching and statistics

- **Memory off** sets g to zero. It checks the effect of all added feedback.
- **Reverse order** reverses the two transitions, leaving pattern completion
  and decoding unchanged. It tests sensitivity to learned order.
- **Shuffled cells** applies a shared seeded permutation to the components
  of each u. Mutual angles are preserved. The v vectors stay fixed.
  This deliberately breaks alignment between the feedback and decoder.

A label is the largest cosine score if it is at least 0.35. Otherwise the
label is -1. A replay is an exact consecutive three-step match with the
specified order. Gaps, ties resolved to another label, or repeated labels
interrupt a match. The detector never wraps around. The reverse count checks
the opposite order. The UI numbers steps 1–48. JSON event offsets and cue
indices start at zero. CSV step numbers start at one.

The batch uses 32 consecutive seeds in the UI, beginning with the selected
seed and wrapping modulo 2³². It includes the displayed run. Means describe
these runs and do not constitute a statistical test of biological replay.
A different threshold, feedback gain, measured circuit or readout can
substantially change the results.

## 5. Wiring validation

For each of eight consecutive seeds, divide each of the three receptor
groups into two disjoint halves after a seeded shuffle. Propagate each of
the six halves independently. Compare each template from the first half
with every template from the second half using cosine similarity.

The separation score is the mean of the three diagonal entries of this
matrix minus the mean of the six off-diagonal entries. The null randomly
permutes destinations of the selected receptors’ outgoing edges within
each coarse target class. Each original source keeps its outgoing weights
and number of edges to each class. Targets retain edge multiplicities,
but their total incoming weights can change. Parallel edges are permitted.
The same receptor halves are used in both graphs.

This is a small, descriptive check of the three input groupings. It does
not test whether FlyWire wiring is necessary for artificial replay, and
does not constitute independent validation of the memory rule.

## 6. Lights out

This separate baseline keeps the activity from each previous wave and
uses no background noise, template feedback, or learned transitions.
It starts from zero. Each selected receptor group is set to 1 for a
single wave, at indices 0, 6 and 12. After the last pulse, five waves
are allowed to propagate. Indices 18–65 are the 48 scored rest waves.
All 66 states, including those between cues, use the same signed
row-normalized propagation rule as the encoder with adjustable gain.

We score the activity at each individual wave using the top-cell transform
from section 2 and the fixed isolated cue templates. There is no accumulation
over time in this readout. A silent Kenyon population scores zero for
every cue. The templates are read-only and cannot influence propagation.
The graph still has assumed signs, clipping, a cutoff and arbitrary
wave gain. A high-gain state is not a biological prediction.

For order 012, gain 1.00 reaches zero at rest step 4, and 1.52 does so
at step 24. At 1.80 there are 6,211 active cells at step 48. All three
cases give zero complete forward replays. The CLI flag `--coast` adds
these separate results under `coast`. In Lights out, Export saves the three
wave histories as a separate file. They are independent of random seed
and memory feedback. The main simulator's JSON import only accepts paired runs.

## 7. Storage and reproducibility

The AF01 file is little-endian. Header fields are magic bytes AF01 then
three unsigned 32-bit counts (neurons N, pairs M, synapses). The payload
contains N unsigned 64-bit root IDs, 3N unsigned 16-bit coordinates in
20 nm units, and N metadata bytes. The low five bits encode coarse class,
bits 5–6 encode the channel plus one (zero for none), bit 7 holds the
inhibitory flag. Pad to a four-byte boundary, then read N+1 unsigned
32-bit source offsets and M unsigned 32-bit packed edges. The low 18 bits
are the target index and the upper 14 bits are the synapse count.

The graph uses first-listed coordinates, not soma centroids. Build details
and input hashes are in [build_data.py](../tools/build_data.py) and the
[manifest](../data/manifest.json). The browser checks the graph hash when
Web Crypto is available. The CLI always checks it. Display-only rendering
can vary with browser fonts and graphics hardware.

## Drawing the flow

The renderer uses a rest frame from the worker. Its inputs are active cell
indices, amplitudes, FlyWire coordinates and a list of directed positive
signals. The list includes up to 90 signals above 0.003 per hop. It can
include multiple hops involving the same cell. The cell count includes the
three downstream hops used for display. It does not count spikes.

Each frame is centered on the amplitude-weighted mean position. Five grid
units correspond to the weighted root mean square distance from that center.
This keeps the drawing in view, so sizes across frames are relative.

The display samples a vector field on a 25 × 25 × 25 grid. For a signal
with strength `s`, let `u` be the unit vector from source to target and
`r` the offset from their midpoint to the grid point. Add the following
contribution for each signal with distinct endpoints.

```
s * (0.44 * u + cross(u, r)) / (1.5 + dot(r, r))²
```

The first term moves along the connection. The cross product curls around
it. The denominator limits its reach. These are visual choices. The field
has no physical units and does not feed back into the simulation.

Starting at each active cell, follow the sum forward and backward by up
to 32 steps of 0.22 grid units, using trilinear interpolation. Line color
depends on the absolute components of the local direction. Starting
brightness scales as amplitude to the power 0.38 and fades with distance.
Cells outside the grid contribute points only. With no active cells the
canvas is dark. **Cells only** hides every sample except the starting points.

During playback the camera moves and adjacent drawings crossfade. Pause to
isolate a frame. Timeline bars use the squared ratio of each frame's summed
activity to the highest sum on its track. Neither the bars nor the drawing
use the scent decoder. The learned track still includes the feedback from
section 3. Choose **Memory off** with the default control to remove it.
