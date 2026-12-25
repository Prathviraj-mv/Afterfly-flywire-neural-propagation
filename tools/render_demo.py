"""Render the fixed seed 42 demonstration without screen recording or audio."""
import argparse
import base64
import subprocess
from pathlib import Path

from imageio_ffmpeg import get_ffmpeg_exe
from browser_tools import ROOT, local_browser


def render(stills=False):
    folder = ROOT / "dist"
    folder.mkdir(exist_ok=True)
    fps = 24
    with local_browser() as (browser, url):
        page = browser.new_page(viewport={"width": 1280, "height": 720})
        page.goto(url)
        page.wait_for_selector("#play:enabled")
        script = Path(__file__).with_name("demo.mjs").read_text(encoding="utf8")
        page.evaluate(script.strip().removesuffix(";"))

        def frame(t):
            return base64.b64decode(page.evaluate("t => window.movie(t)", t))

        if stills:
            for t in (0, 4, 10, 20, 23):
                (folder / f"still{t}.jpg").write_bytes(frame(t))
            return
        args = [get_ffmpeg_exe(), "-loglevel", "error", "-y", "-f", "image2pipe",
                "-vcodec", "mjpeg", "-framerate", str(fps), "-i", "-",
                "-an", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "18",
                "-movflags", "+faststart", str(folder / "Afterfly.mp4")]
        with subprocess.Popen(args, stdin=subprocess.PIPE) as movie:
            try:
                for n in range(27 * fps):
                    if n % (fps * 3) == 0:
                        print(f"Frame {n} / {27*fps}", flush=True)
                    movie.stdin.write(frame(n / fps))
            finally:
                movie.stdin.close()
            if movie.wait():
                raise RuntimeError("Video encoding failed")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--stills", action="store_true")
    render(parser.parse_args().stills)
