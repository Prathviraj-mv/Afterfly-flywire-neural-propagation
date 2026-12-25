"""Build Afterfly's portable little-endian graph. Python 3.10+, standard library."""
from __future__ import annotations

import argparse
from array import array
import csv
import gzip
import hashlib
import json
from pathlib import Path
import shutil
import struct
import sys
import urllib.request

ROOT = Path(__file__).resolve().parents[1]
RAW = ROOT / ".cache" / "raw"
OUT = ROOT / "data"
CODEX = "https://storage.googleapis.com/flywire-data/codex/data/fafb/783/"
REV = "a83b2776d60d5764cef36b927f5f9679c16c47a2"
ANN = f"https://raw.githubusercontent.com/flyconnectome/flywire_annotations/{REV}/supplemental_files/Supplemental_file1_neuron_annotations.tsv"
HASHES = {
    "classification.csv.gz": "e946b552f4056dfc977707be0674609832c3f64332a22d69dc0d9615e7aae663",
    "connections.csv.gz": "d49dd692e59e153aa3c83f5257bfc0eff51247b86d7bb183386c6d1622c70fc9",
    "coordinates.csv.gz": "14337121f451f98c2576cee72c24409ada5aaf7948b7c7ca8de9040296840e05",
    "neurons.csv.gz": "6a6b3759e635f0f35a677d169052362131ec61d95f55919298b55c43fce4e719",
    "annotations.tsv": "b214970b55d2fbe0853bba536fdcb9e28730f4eb7ab06f600491df795da683cd",
}
CLASSES = ["Other", "olfactory", "ALPN", "Kenyon_Cell", "MBON", "DAN", "ALLN",
           "CX", "visual", "optic_lobe_intrinsic", "mechanosensory", "gustatory"]
CHANNELS = ["ORN_DM1", "ORN_DA2", "ORN_DA1"]


def prepare(download):
    RAW.mkdir(exist_ok=True, parents=True)
    for name, digest in HASHES.items():
        p = RAW / name
        if download and not p.exists():
            print("Downloading", name, flush=True)
            with urllib.request.urlopen(ANN if name == "annotations.tsv" else CODEX + name, timeout=120) as src:
                with p.with_suffix(".part").open("wb") as dest:
                    shutil.copyfileobj(src, dest)
            p.with_suffix(".part").replace(p)
        if not p.exists() or hashlib.sha256(p.read_bytes()).hexdigest() != digest:
            raise SystemExit(f"Missing or changed source {name}. Use --download or review upstream changes.")


def rows(name):
    with gzip.open(RAW / (name + ".csv.gz"), "rt", encoding="utf-8", newline="") as stream:
        reader = csv.reader(stream)
        next(reader)
        yield from reader


def build():
    ids = sorted(int(row[0]) for row in rows("neurons"))
    n = len(ids)
    index = {str(v): i for i, v in enumerate(ids)}
    assert len(index) == n == 139255
    kind, channel, negative = bytearray(n), bytearray(n), bytearray(n)
    for root, _, _, name, *_ in rows("classification"):
        kind[index[root]] = CLASSES.index(name) if name in CLASSES else 0
    for root, _, nt, *_ in rows("neurons"):
        i = index[root]
        negative[i] = int(nt in ("GABA", "GLUT") and kind[i] not in (1, 3))
    with (RAW / "annotations.tsv").open(encoding="utf-8", newline="") as f:
        for row in csv.DictReader(f, delimiter="\t"):
            if row["cell_type"] in CHANNELS:
                channel[index[row["root_id"]]] = CHANNELS.index(row["cell_type"]) + 1
    coords = [None] * n
    for root, point, _ in rows("coordinates"):
        i = index[root]
        if coords[i] is None:
            coords[i] = tuple(int(v) // 20 for v in point[1:-1].split())
    assert all(coords)
    adjacency = [{} for _ in ids]
    for pre, post, _, count, _ in rows("connections"):
        row = adjacency[index[pre]]
        j = index[post]
        row[j] = row.get(j, 0) + int(count)
    offsets = array("I", [0])
    edges = array("I")
    total = 0
    for row in adjacency:
        for j, count in sorted(row.items()):
            assert 0 < count < 16384
            total += count
            edges.append((count << 18) | j)
        offsets.append(len(edges))
    assert edges.itemsize == 4
    meta = bytes(k | (c << 5) | (s << 7) for k, c, s in zip(kind, channel, negative))
    output = bytearray(struct.pack("<4sIII", b"AF01", n, len(edges), total))
    def append(values):
        if sys.byteorder != "little":
            values.byteswap()
        output.extend(values.tobytes())
    append(array("Q", ids))
    append(array("H", (x for point in coords for x in point)))
    output.extend(meta)
    output.extend(bytes(-len(output) % 4))
    append(offsets)
    append(edges)
    info = dict(format="AF01", neurons=n, pairs=len(edges), synapses=total,
                sha256=hashlib.sha256(output).hexdigest(), sources=HASHES, annotations=ANN,
                codex=CODEX, classes={k: kind.count(i) for i, k in enumerate(CLASSES)},
                channels={k: channel.count(i+1) for i,k in enumerate(CHANNELS)})
    OUT.mkdir(exist_ok=True)
    (OUT / "flywire.bin").write_bytes(output)
    (OUT / "manifest.json").write_bytes((json.dumps(info, indent=2) + "\n").encode())
    print(json.dumps(info, indent=2))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--download", action="store_true", help="Fetch missing inputs into .cache/raw")
    prepare(parser.parse_args().download)
    build()
