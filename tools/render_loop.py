"""Render a silent, looping preview from the same 3D scene as the viewer."""
import base64
import subprocess
from pathlib import Path

from imageio_ffmpeg import get_ffmpeg_exe
from browser_tools import ROOT, local_browser


def render():
    movie = ROOT / "docs" / "afterfly.gif"
    palette = ("scale=810:450:flags=lanczos,split[a][b];[a]palettegen=max_colors=128[p];"
               "[b][p]paletteuse=dither=none")
    args = [get_ffmpeg_exe(), "-loglevel", "error", "-y", "-f", "image2pipe",
            "-vcodec", "png", "-framerate", "12", "-i", "-", "-filter_complex",
            palette, "-loop", "0", str(movie)]
    with local_browser() as (browser, url):
        page = browser.new_page(viewport={"width": 900, "height": 500}, device_scale_factor=1)
        page.goto(url)
        page.wait_for_selector("#play:enabled")
        script = Path(__file__).with_name("loop.mjs").read_text(encoding="utf8")
        page.evaluate(script.strip().removesuffix(";"))
        with subprocess.Popen(args, stdin=subprocess.PIPE) as process:
            try:
                for n in range(54):
                    data = page.evaluate("t => window.expose(t)", n / 54)
                    process.stdin.write(base64.b64decode(data))
            finally:
                process.stdin.close()
            if process.wait():
                raise RuntimeError("GIF encoding failed")
    print(movie.name, movie.stat().st_size, "bytes")


if __name__ == "__main__":
    render()
