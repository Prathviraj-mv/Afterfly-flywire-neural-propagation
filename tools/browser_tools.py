"""Isolated browser and loopback server for project QA and demo capture."""
import os
import re
import subprocess
from contextlib import contextmanager
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]


@contextmanager
def local_browser():
    proc = subprocess.Popen(
        ["node", "serve.mjs"], cwd=ROOT, stdout=subprocess.PIPE,
        env={**os.environ, "PORT": "0"}
    )
    try:
        line = proc.stdout.readline()
        match = re.search(rb"http://127\.0\.0\.1:\d+/", line)
        if match is None:
            raise RuntimeError("Afterfly server failed to start")
        with sync_playwright() as pw:
            browser = pw.chromium.launch(
                headless=True,
                channel=os.environ.get("BROWSER_CHANNEL") or None,
                args=["--disable-background-networking"],
            )
            try:
                yield browser, match[0].decode()
            finally:
                browser.close()
    finally:
        proc.terminate()
        proc.wait()
