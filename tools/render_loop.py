"""Render a silent, looping preview from the same 3D scene as the viewer."""
import subprocess

from imageio_ffmpeg import get_ffmpeg_exe
from browser_tools import ROOT, local_browser


def render():
    movie = ROOT / "docs" / "afterfly.gif"
    palette = ("scale=900:562:flags=lanczos,split[a][b];[a]palettegen=max_colors=128[p];"
               "[b][p]paletteuse=dither=none")
    args = [get_ffmpeg_exe(), "-loglevel", "error", "-y", "-f", "image2pipe",
            "-vcodec", "png", "-framerate", "1", "-i", "-", "-filter_complex",
            palette, "-loop", "0", str(movie)]
    with local_browser() as (browser, url):
        page = browser.new_page(viewport={"width": 1280, "height": 800},
                                device_scale_factor=1, reduced_motion="reduce")
        page.goto(url + "?seed=42&step=46&track=control&hop=0#dream")
        page.wait_for_selector('#dream-next:enabled')
        page.evaluate("document.fonts.ready")
        with subprocess.Popen(args, stdin=subprocess.PIPE) as process:
            try:
                for hop in range(4):
                    page.click(f'[data-hop="{hop}"]')
                    page.mouse.move(5, 5)
                    frame = page.screenshot()
                    if hop:
                        (ROOT / "docs" / f"hop-{hop}.png").write_bytes(frame)
                    process.stdin.write(frame)
            finally:
                process.stdin.close()
            if process.wait():
                raise RuntimeError("GIF encoding failed")
    print(movie.name, movie.stat().st_size, "bytes")


if __name__ == "__main__":
    render()
