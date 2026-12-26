"""Exercise the real browser, downloads and CLI, including the offline distribution."""
import csv
import json
import math
import struct
import subprocess
import sys
from pathlib import Path

from browser_tools import ROOT, local_browser

OUT = ROOT / ".cache" / "checks"
OUT.mkdir(parents=True, exist_ok=True)


def compare(left, right):
    if isinstance(left, dict):
        assert left.keys() == right.keys(), (left.keys(), right.keys())
        for key in left:
            compare(left[key], right[key])
    elif isinstance(left, list):
        assert len(left) == len(right)
        for a, b in zip(left, right):
            compare(a, b)
    elif isinstance(left, float):
        assert math.isclose(left, right, abs_tol=1e-10)
    else:
        assert left == right, (left, right)


def download(page, button, name):
    with page.expect_download() as pending:
        page.click(button)
    destination = OUT / name
    pending.value.save_as(destination)
    assert destination.stat().st_size > 500
    return destination


def change(page, element, value):
    page.locator(element).evaluate(
        "(n,v)=>{n.value=v;n.dispatchEvent(new Event('input',{bubbles:true}))}", value
    )


def check_stage(page, selector):
    assert page.locator(selector).bounding_box() == dict(x=0, y=0, **page.viewport_size)
    assert page.evaluate("document.documentElement.scrollHeight === innerHeight")


def drawer(page, opened=True):
    page.click("#toggle-controls" if opened else "#collapse")
    page.wait_for_selector("#controls", state="visible" if opened else "hidden")
    assert page.get_attribute("#toggle-controls", "aria-expanded") == str(opened).lower()
    if opened:
        assert page.locator("#controls").evaluate("n=>n.scrollWidth <= n.clientWidth")


def inspect_active(page, canvas, pick):
    point = page.locator(canvas).evaluate("""c => {
        const {width:w,height:h}=c;
        const p=c.getContext('2d').getImageData(0,0,w,h).data;
        for(let y=100;y<h-230;y++) for(let x=60;x<w-60;x++){
            const i=4*(y*w+x);
            if(c.id==='vision' ? p[i]>=235 && p[i+2]>240 :
              p[i+2]>170 && p[i+2]-p[i]>50 && p[i+1]-p[i]>30) return [x,y];
        }
    }""")
    assert point, canvas
    page.mouse.click(*point)
    page.wait_for_selector(pick + ":visible", timeout=4000)
    assert "inputs · net" in page.inner_text(pick)
    assert "data_version=783" in page.get_attribute(pick+" a", "href")


def test_dream(browser, uri, portable):
    page = browser.new_page(viewport={"width": 1280, "height": 800}, reduced_motion="reduce")
    if portable:
        page.context.set_offline(True)
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.goto(uri + "#dream")
    page.wait_for_selector('#dream[open]')
    page.wait_for_selector('#dream-play[aria-label="Play dream"]')
    assert page.is_hidden("#dream-share") == portable
    check_stage(page, "#vision")
    assert page.inner_text("#dream-title") == "96 active cells"
    assert page.get_attribute("#dream-control", "aria-pressed") == "true"
    page.keyboard.press("ArrowRight")
    assert page.inner_text("#dream-title") == "134 active cells"
    def pixels():
        return page.locator("#vision").evaluate("c=>c.toDataURL()")
    first = pixels()
    page.click("#dream-cells")
    assert pixels() != first
    page.click("#dream-cells")
    assert pixels() == first
    inspect_active(page, "#vision", "#dream-pick")
    assert pixels() != first
    page.mouse.click(10, 150)
    assert pixels() == first
    change(page, "#dream-seek", 46)
    for i, count in enumerate(("144", "1,267", "1,139"), 1):
        page.click(f'[data-hop="{i}"]')
        assert page.inner_text("#dream-title") == count + " active cells"
        assert pixels() != first
        page.mouse.move(25, 105)
        page.screenshot(path=OUT / f"hop-{i}.png")
    image = download(page, "#dream-photo", "dream.png")
    assert struct.unpack(">II", image.read_bytes()[16:24]) == (1280, 800)
    data = json.loads(download(page, "#dream-data", "hop.json").read_text())
    assert (data["burst"], data["hop"], data["track"]) == (46, 3, "control")
    assert len(data["links"]) == 14281
    sums = {c["id"]: 0 for c in data["current"]}
    for link in data["links"]:
        sums[link["target"]] += link["signal"]
    for c in data["current"]:
        assert min(1, 1.52 * sums[c["id"]]) == c["activation"]
    frozen = pixels()
    page.wait_for_timeout(1050)
    assert pixels() == frozen
    page.keyboard.press("ArrowRight")
    assert page.input_value("#dream-seek") == "47"
    assert page.inner_text("#dream-title") == "94 active cells"
    change(page, "#dream-seek", 48)
    page.click('[data-hop="2"]')
    page.click("#dream-learned")
    learned = pixels()
    page.click("#dream-control")
    assert page.input_value("#dream-seek") == "48"
    assert pixels() != learned
    page.click("#dream-learned")
    assert pixels() == learned
    page.wait_for_selector("#dream-next:enabled")
    page.click("#dream-play")
    page.wait_for_selector('#dream-stat:has-text("Seed 43")')
    change(page, "#dream-seek", 17)
    page.click("#dream-inspect")
    assert page.input_value("#seed") == "43" and page.input_value("#seek") == "14"
    assert page.is_hidden("#dream")
    page.keyboard.press("d")
    assert page.input_value("#dream-seek") == "17"
    page.click("#dream-next")
    assert "44" in page.inner_text("#dream-stat")
    for width, height in [(320, 630), (844, 390)]:
        page.set_viewport_size({"width": width, "height": height})
        check_stage(page, "#vision")
        for btn in ("dream-close", "dream-cells", "dream-next", "dream-inspect"):
            rect = page.locator("#" + btn).bounding_box()
            assert 0 <= rect["x"] <= width - rect["width"] + 1
            assert 0 <= rect["y"] <= height - rect["height"] + 1
    page.keyboard.press("Escape")
    page.wait_for_selector('#dream', state="hidden")
    assert page.input_value("#seed") == "43"
    page.emulate_media(reduced_motion="no-preference")
    page.click("#dream-enter")
    page.wait_for_selector('#dream-play[aria-label="Pause dream"]')
    page.wait_for_selector('#dream-stat:has-text("18 / 48")')
    page.click("#dream-close")
    if not portable:
        page.emulate_media(reduced_motion="reduce")
        page.goto(uri + "?seed=42&step=46&track=learned&hop=1#dream")
        page.wait_for_selector('#dream-title:has-text("254 active cells")')
        assert page.input_value("#dream-seek") == "46"
        page.click("#dream-full")
        page.wait_for_function("!!document.fullscreenElement")
        page.keyboard.press("f")
        page.wait_for_function("!document.fullscreenElement")
        page.click("#dream-inspect")
        assert page.inner_text("#signal") == "Vinegar echo"
        assert "step=" not in page.url and "hop=" not in page.url
    assert not errors, errors
    page.close()
    print("PASS dream", "offline" if portable else "HTTP", flush=True)


def test_browser(browser, uri, portable):
    page = browser.new_page(viewport={"width": 1440, "height": 960}, device_scale_factor=1)
    if portable:
        page.context.set_offline(True)
    page.set_default_timeout(30000)
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.on("request", lambda r: errors.append(r.url[:90])
            if r.url.startswith(("https:", "http:")) and not r.url.startswith(uri) else None)
    page.goto(uri)
    page.wait_for_selector("#play:enabled")
    page.evaluate("document.fonts.ready")
    check_stage(page, "#brain")
    assert page.is_hidden("#controls")
    assert page.inner_text("#signal").startswith("Vinegar")
    page.screenshot(path=OUT / "opening.png", full_page=True)
    drawer(page)
    check_stage(page, "#brain")
    page.wait_for_timeout(300)
    page.mouse.move(10, 10)
    page.screenshot(path=OUT / "controls.png", full_page=True)
    page.keyboard.press("Escape")
    page.wait_for_selector("#controls", state="hidden")
    assert page.evaluate("document.activeElement.id") == "toggle-controls"
    change(page, "#seek", 2.75)
    assert page.input_value("#scrub") == "2.75"
    assert page.inner_text("#signal").startswith("Geosmin")
    page.screenshot(path=OUT / "simulator.png", full_page=True)
    page.keyboard.press("c")
    page.wait_for_selector("#controls:not([inert])")
    change(page, "#scrub", 30)
    assert page.input_value("#seek") == "30"
    assert page.inner_text("#matches") == "1 complete replay"
    page.click('#simulator-controls [data-arm="control"]')
    assert page.inner_text("#matches") == "0 complete replays"
    page.click('#simulator-controls [data-arm="learned"]')
    page.click("#out")
    page.click("#in")
    page.click("#home")
    drawer(page, False)
    page.click("#expand")
    page.wait_for_function("!!document.fullscreenElement")
    page.keyboard.press("f")
    page.wait_for_function("!document.fullscreenElement")
    start = page.locator("#viewer .measure").bounding_box()["width"]
    page.mouse.move(600, 500)
    page.mouse.wheel(0, -120)
    page.wait_for_function("w=>document.querySelector('#viewer .measure').offsetWidth>w+5", arg=start)
    page.locator("#brain").press("ArrowLeft")
    drawer(page)
    page.click("#home")
    page.mouse.click(50, 500)
    page.wait_for_selector("#controls", state="hidden")
    page.click("#play")
    page.wait_for_selector("body.quiet", state="attached")
    page.mouse.move(120, 300)
    page.wait_for_selector("body:not(.quiet)", state="attached")
    page.click("#play")
    page.click('[data-page="evidence"]')
    page.wait_for_selector("#batch button")
    assert page.locator("#batch button").count() == 32
    assert "0.924" in page.inner_text("#validation")
    assert "0.090" in page.inner_text("#validation")
    page.screenshot(path=OUT / "evidence.png", full_page=True)
    page.click("#export")
    result = download(page, '[data-file="json"]', "browser.json")
    cli = subprocess.check_output(["node", "tools/experiment.mjs", "--trials", "32"], cwd=ROOT)
    compare(json.loads(result.read_text()), json.loads(cli))
    page.click("#export")
    table = download(page, '[data-file="csv"]', "scores.csv")
    with table.open() as f:
        rows = list(csv.DictReader(f))
    assert len(rows) == 96 and rows[45]["replay_start"] == "1"
    page.click("[data-jump]")
    assert "46 / 48" in page.inner_text("#phase")
    page.keyboard.press("r")
    page.wait_for_selector('#loop[aria-pressed="true"]', state="attached")
    page.wait_for_selector('#signal:has-text("Pheromone echo")')
    page.screenshot(path=OUT / "replay-loop.png")
    page.wait_for_selector('#signal:has-text("Vinegar echo")')
    page.mouse.move(100, 300)
    page.click("#play")
    position = page.input_value("#seek")
    drawer(page)
    page.click('#simulator-controls [data-arm="control"]')
    assert page.input_value("#seek") == position and page.inner_text("#signal") == "No match"
    page.click("#loop")
    assert page.get_attribute("#loop", "aria-pressed") == "false"
    page.click('#simulator-controls [data-arm="learned"]')
    drawer(page, False)
    page.click('[data-page="print"]')
    page.wait_for_selector('#art[width="1100"]')
    change(page, "#step", 46)
    assert "complete replay" in page.inner_text("#print-result")
    page.screenshot(path=OUT / "print.png", full_page=True)
    print_file = download(page, "#save-print", "print-42.png")
    assert struct.unpack(">II", print_file.read_bytes()[16:24]) == (2400, 2400)
    page.click('#print [data-arm="control"]')
    assert page.inner_text("#step-label") == "46 / 48"
    page.click("#inspect-step")
    assert page.inner_text("#signal") == "No match"
    drawer(page)
    page.click('[aria-label="Move Vinegar down"]')
    page.select_option("#control", "reverse")
    page.fill("#seed", "56")
    change(page, "#gain", 0)
    page.click("#run")
    page.wait_for_selector('#play[aria-label="Pause"]')
    page.wait_for_selector("#controls", state="hidden")
    page.click("#play")
    drawer(page)
    page.click("#export")
    replay = download(page, '[data-file="json"]', "changed.json")
    changed = json.loads(replay.read_text())
    assert changed["options"] == dict(order="102", control="reverse", seed=56, gain=0)
    assert changed["learned"] == changed["control"]
    assert page.is_disabled("#loop")
    page.set_input_files("#import-file", result)
    page.wait_for_selector("#notice:visible")
    assert "Reproduced" in page.inner_text("#notice")
    assert page.input_value("#seed") == "42"
    page.set_input_files("#import-file", replay)
    page.wait_for_selector('#notice:visible')
    page.wait_for_selector('#play:enabled')
    assert "Reproduced" in page.inner_text("#notice")
    page.click("#dismiss")
    page.click('[data-page="dark"]')
    page.wait_for_selector("#coast-play:enabled")
    check_stage(page, "#coast-brain")
    inspect_active(page, "#coast-brain", "#coast-pick")
    page.keyboard.press("Escape")
    assert page.is_hidden("#coast-pick")
    change(page, "#coast-seek", 10)
    assert page.input_value("#coast-step") == "10"
    drawer(page)
    page.wait_for_selector("#coast-save:enabled")
    data = download(page, "#coast-save", "passive.json")
    coast = json.loads(data.read_text())
    other = subprocess.check_output(["node", "tools/experiment.mjs", "--order", "102", "--coast"], cwd=ROOT)
    compare(coast["coast"], json.loads(other)["coast"])
    change(page, "#coast-step", 65)
    assert page.inner_text("#active-count") == "0"
    page.click('[data-gain="2"]')
    assert page.inner_text("#active-count") != "0"
    page.screenshot(path=OUT / "dark.png", full_page=True)
    drawer(page, False)
    page.click('[data-page="simulator"]')
    if not portable:
        page.reload()
        page.wait_for_selector("#play:enabled")
        assert page.input_value("#seed") == "56"
        assert page.input_value("#gain") == "0"
    for width in (320, 390, 768, 1024):
        page.set_viewport_size({"width": width, "height": 850})
        for tab in ("methods", "print", "dark", "evidence", "simulator"):
            page.click(f'[data-page="{tab}"]')
            page.wait_for_selector(f"#{tab}:visible")
            assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"), (width, tab)
        check_stage(page, "#brain")
        if width == 390:
            page.screenshot(path=OUT / "mobile.png", full_page=True)
        drawer(page)
        check_stage(page, "#brain")
        drawer(page, False)
    assert not errors, errors
    page.close()
    print("PASS", "offline file" if portable else "HTTP server", flush=True)


if __name__ == "__main__":
    with local_browser() as (browser, url):
        if "--offline-only" not in sys.argv:
            test_browser(browser, url, False)
            test_dream(browser, url, False)
        if "--server-only" not in sys.argv:
            test_browser(browser, (ROOT / "dist" / "Afterfly.html").as_uri(), True)
            test_dream(browser, (ROOT / "dist" / "Afterfly.html").as_uri(), True)
