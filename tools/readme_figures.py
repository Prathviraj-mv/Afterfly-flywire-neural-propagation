"""Capture seed 42 directly from the simulator, with no image postprocessing."""
from base64 import b64decode
from browser_tools import ROOT, local_browser

def capture(browser, url):
    page = browser.new_page(viewport={"width": 720, "height": 435},
                            device_scale_factor=1, reduced_motion="reduce")
    page.goto(url + "?seed=42&gain=70&order=012&control=off")
    page.wait_for_selector("#play:enabled")
    page.evaluate("document.fonts.ready")
    for arm in ("learned", "control"):
        page.click("#toggle-controls")
        page.click(f'#simulator-controls [data-arm="{arm}"]')
        page.click("#collapse")
        for index, label in enumerate(("Vinegar", "Geosmin", "Pheromone"), 46):
            page.locator("#seek").evaluate(
                "(n,t)=>{n.value=t;n.dispatchEvent(new Event('input',{bubbles:true}))}",
                6 + (index - 1) * 0.5,
            )
            signal = page.inner_text("#signal")
            assert signal == (label + " echo" if arm == "learned" else "No match")
            raw = page.locator("#brain").evaluate("canvas=>canvas.toDataURL('image/png')")
            (ROOT / "docs" / f"{arm}-{index}.png").write_bytes(b64decode(raw.split(",")[1]))
    page.set_viewport_size({"width": 1160, "height": 780})
    page.click('[data-page="evidence"]')
    page.wait_for_selector("#batch button")
    page.locator("#results .report").first.screenshot(path=ROOT / "docs" / "replay.png")
    page.click('[data-page="dark"]')
    page.wait_for_selector("#coast-play:enabled")
    page.click("#toggle-controls")
    page.click('[data-gain="2"]')
    page.locator("#coast-step").press("End")
    assert page.inner_text("#active-count") == "6,211"
    page.mouse.move(25, 50)
    page.screenshot(path=ROOT / "docs" / "lights-out.png")
    page.close()

if __name__ == "__main__":
    with local_browser() as (browser, url):
        capture(browser, url)
