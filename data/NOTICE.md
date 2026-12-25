# Data credit and permitted use

The original Afterfly software is MIT licensed. **The brain data is not MIT licensed.**
The included graph, derived visualizations, and experimental outputs use the
[FlyWire public release](https://home.flywire.ai/guidelines) under
[Creative Commons Attribution-NonCommercial 4.0 International](https://creativecommons.org/licenses/by-nc/4.0/).
Use these materials for noncommercial purposes with attribution, a license
link and a description of changes. Separate permission is needed for commercial
use of this dataset. Keep this notice with distributions. The standalone build
includes this notice in the document source and abridged credits in Methods.

We thank the FlyWire Consortium, its community of proofreaders and annotators,
and the teams who imaged, reconstructed, annotated and distributed FAFB.
There is no affiliation or endorsement.

## Adaptation

Afterfly uses the FAFB adult female Drosophila melanogaster brain, version 783.
The source tables from FlyWire Codex are neurons, classification, coordinates
and connections. We use ORN cell types from the FlyWire annotations at
[revision a83b277](https://github.com/flyconnectome/flywire_annotations/tree/a83b2776d60d5764cef36b927f5f9679c16c47a2).
The manifest records exact URLs and SHA-256 hashes.

We merged counts across neuropils, assigned compact indices, quantized the
first representative coordinate per neuron, grouped cell classes and assigned
simplified transmission signs. Simulation dynamics, the memory model, drawings
and rest visualizations are our own transformations. They do not represent
recordings of a living animal.

## Primary sources

- Dorkenwald et al. (2024). [Neuronal wiring diagram of an adult brain](https://doi.org/10.1038/s41586-024-07558-y). Nature.
- Schlegel et al. (2024). [Whole-brain annotation and multi-connectome cell typing of Drosophila](https://doi.org/10.1038/s41586-024-07686-5). Nature.
- Dorkenwald et al. (2022). [FlyWire, online community for whole-brain connectomics](https://doi.org/10.1038/s41592-021-01330-0). Nature Methods.
- Zheng et al. (2018). [A complete electron microscopy volume of the brain of adult Drosophila melanogaster](https://doi.org/10.1016/j.cell.2018.06.019). Cell.
- Buhmann et al. (2021). [Automatic detection of synaptic partners in a whole-brain Drosophila electron microscopy data set](https://doi.org/10.1038/s41592-021-01183-7). Nature Methods.
- Eckstein et al. (2024). [Neurotransmitter classification from electron microscopy images at synaptic sites in Drosophila melanogaster](https://doi.org/10.1016/j.cell.2024.03.016). Cell.
