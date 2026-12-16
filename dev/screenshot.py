#!/usr/bin/env python3
"""Rendert dev/preview.html und meldet Konsolenfehler und seitliches Überlaufen.

Aufruf (im Hauptordner):  python3 dev/screenshot.py /tmp/shots
"""

from __future__ import annotations

import functools
import http.server
from pathlib import Path
import sys
import threading

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).parents[1]
OUT = Path(sys.argv[1] if len(sys.argv) > 1 else "/tmp/shots")
SHOTS = [
    ("uebersicht-handy", 390, 844, "theme=light"),
    ("uebersicht-handy-dunkel", 390, 844, "theme=dark"),
    ("uebersicht-tablet", 820, 1180, "theme=light"),
    ("raum-handy", 390, 844, "theme=light&raum=schlafzimmer"),
    ("raum-handy-30-tage", 390, 844, "theme=light&raum=schlafzimmer&stunden=720"),
    ("raum-tablet-dunkel", 820, 1180, "theme=dark&raum=bad&stunden=168"),
]


class Quiet(http.server.SimpleHTTPRequestHandler):
    """Server ohne Zugriffszeilen."""

    def log_message(self, *args: object) -> None:
        """Nichts ausgeben."""


def main() -> int:
    """Macht alle Bilder."""
    OUT.mkdir(parents=True, exist_ok=True)
    server = http.server.ThreadingHTTPServer(
        ("127.0.0.1", 0), functools.partial(Quiet, directory=str(ROOT))
    )
    threading.Thread(target=server.serve_forever, daemon=True).start()
    problems: list[str] = []
    with sync_playwright() as p:
        browser = p.chromium.launch(channel="chrome")
        for name, width, height, query in SHOTS:
            page = browser.new_page(viewport={"width": width, "height": height})
            page.on("pageerror", lambda e, n=name: problems.append(f"{n}: {e}"))
            page.goto(f"http://127.0.0.1:{server.server_address[1]}/dev/preview.html?{query}")
            page.wait_for_timeout(400)
            if page.evaluate("document.documentElement.scrollWidth > innerWidth"):
                problems.append(f"{name}: läuft seitlich über")
            page.screenshot(path=OUT / f"{name}.png", full_page=True)
            page.close()
        browser.close()
    print("\n".join(problems) or "Keine Fehler, kein Überlaufen")
    return bool(problems)


if __name__ == "__main__":
    sys.exit(main())
