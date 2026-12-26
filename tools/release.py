"""Create versioned, local-only archives. No network calls or publication."""
from hashlib import sha256
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED
import json

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "dist"
VERSION = json.loads((ROOT / "package.json").read_text())["version"]


def archive(label, entries):
    path = OUT / f"Afterfly-{VERSION}-{label}.zip"
    with ZipFile(path, "w", ZIP_DEFLATED, compresslevel=7) as zip_file:
        for source, target in sorted(entries):
            assert source.is_file() and not source.is_symlink()
            zip_file.write(source, f"Afterfly-{VERSION}/{target}")
    with ZipFile(path) as check:
        assert check.testzip() is None
    print(path.name, path.stat().st_size, "bytes")
    return path


if __name__ == "__main__":
    sources = []
    for pattern in [
        ".github/workflows/check.yml", ".gitattributes", ".gitignore", ".prettierrc",
        "README.md", "LICENSE", "CONTRIBUTING.md", "index.html", "package.json",
        "serve.mjs", "src/*.mjs", "src/*.css", "tools/*.mjs", "tools/*.py",
        "test/*.mjs", "docs/*.md", "docs/*.png", "docs/*.gif", "docs/benchmark.csv",
        "data/NOTICE.md", "data/manifest.json",
        "data/flywire.bin", "assets/*.ttf", "assets/*-OFL.txt", "assets/mark.svg", "assets/specimen.svg",
    ]:
        matches = list(ROOT.glob(pattern))
        if not matches:
            raise FileNotFoundError(pattern)
        sources.extend((p, p.relative_to(ROOT).as_posix()) for p in matches)
    source = archive("source", sources)
    demo = OUT / "Afterfly.mp4"
    viewer = OUT / "Afterfly.html"
    extras = [f for f in (OUT / "Afterfly-42.json",OUT / "Afterfly-42.png") if f.is_file()]
    portable = archive("portable", [
        (viewer, viewer.name), (ROOT / "LICENSE", "LICENSE"),
        (ROOT / "data" / "NOTICE.md", "data/NOTICE.md"),
        (ROOT / "data" / "manifest.json", "data/manifest.json"),
        (ROOT / "docs" / "model.md", "docs/model.md"),
        (ROOT / "tools" / "build_data.py", "tools/build_data.py"),
        *[(item,item.name) for item in extras if item.suffix == ".json"],
    ])
    files = [source, portable, viewer, *extras]
    if demo.is_file():
        files.append(demo)
    checksums = "".join(f"{sha256(p.read_bytes()).hexdigest()}  {p.name}\n" for p in files)
    (OUT / "SHA256SUMS.txt").write_text(checksums, encoding="ascii")
