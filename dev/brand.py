#!/usr/bin/env python3
"""Zeichen der Integration. Die Zeichnung in svg() für jede Integration neu gestalten.

Erzeugt docs/logo.svg, docs/logo-dark.svg und brand/icon.png, dark_icon.png (+@2x).
Aufruf: python dev/brand.py  (Playwright + Chrome/Chromium)
"""

from __future__ import annotations

from pathlib import Path
import shutil

from playwright.sync_api import sync_playwright

DOMAIN = "raumklima"
LIGHT = {"ink": "#1c1c1c", "accent": "#2a78d6"}
DARK = {"ink": "#e8e8e8", "accent": "#4a93e8"}


def svg(c: dict[str, str], size: int = 256) -> str:
    """Haus mit einem Wassertropfen darin."""
    return (
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" width="{size}" height="{size}">'
        f'<path d="M28 122 128 30l100 92M54 102v116h148V102" fill="none" stroke="{c["ink"]}" '
        f'stroke-width="20" stroke-linecap="round" stroke-linejoin="round"/>'
        f'<path d="M128 98c24 29 36 48 36 65a36 36 0 0 1-72 0c0-17 12-36 36-65Z" fill="{c["accent"]}"/></svg>'
    )


def main() -> None:
    root = Path(__file__).resolve().parents[1]
    out = root / "custom_components" / DOMAIN / "brand"
    out.mkdir(parents=True, exist_ok=True)
    (root / "docs").mkdir(exist_ok=True)
    (root / "docs" / "logo.svg").write_text(svg(LIGHT) + "\n")
    (root / "docs" / "logo-dark.svg").write_text(svg(DARK) + "\n")
    chrome = shutil.which("google-chrome") or shutil.which("chromium")
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=chrome) if chrome else pw.chromium.launch()
        for name, palette in (("icon", LIGHT), ("dark_icon", DARK)):
            for px, suffix in ((256, ""), (512, "@2x")):
                page = browser.new_page(viewport={"width": px, "height": px})
                page.set_content(f'<body style="margin:0;background:transparent">{svg(palette, px)}</body>')
                page.screenshot(
                    path=str(out / f"{name}{suffix}.png"),
                    omit_background=True,
                    clip={"x": 0, "y": 0, "width": px, "height": px},
                )
                page.close()
        browser.close()
    print("ok")


if __name__ == "__main__":
    main()
