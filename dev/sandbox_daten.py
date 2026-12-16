#!/usr/bin/env python3
"""Füllt den Sandkasten mit vier Wochen erfundener Stundenstatistik. Ruft dev/ha_sandbox.py auf."""

from __future__ import annotations

import asyncio
from datetime import UTC, datetime, timedelta
import json
import math
from pathlib import Path
import sys

import aiohttp

SENSOREN = {"aussen": (4.6, 86), "schlafzimmer": (17.6, 73), "bad": (22.4, 63), "wohnzimmer": (21.3, 46), "buero": (20.9, 44)}
TAGE = 28


def wert(name: str, art: str, i: int, n: int, ziel: float) -> float:
    """Tagesgang, der auf den heutigen Wert zuläuft; das Schlafzimmer wird erst zuletzt feucht."""
    tag, rest = math.sin(i / 24 * 2 * math.pi), (n - i) / 24
    if name == "aussen":
        return ziel + (2.5 * tag + 2 * math.sin(i / 70) if art == "t" else -5 * tag)
    if art == "t":
        return ziel + 0.3 * tag
    trocken = 14 * min(1.0, max(0.0, (rest - 2) / 2)) if name == "schlafzimmer" else 0
    return ziel - trocken + 2.5 * tag


async def main(base: str, token: str) -> None:
    """Schickt die Statistik über die WebSocket-Schnittstelle."""
    jetzt = datetime.now(UTC).replace(minute=0, second=0, microsecond=0)
    n = TAGE * 24
    async with aiohttp.ClientSession() as session, session.ws_connect(f"{base}/api/websocket") as ws:
        await ws.receive_json()
        await ws.send_json({"type": "auth", "access_token": token})
        await ws.receive_json()
        nummer = 0
        for name, (t, rf) in SENSOREN.items():
            for art, ziel, einheit, klasse in (("t", t, "°C", "temperature"), ("rf", rf, "%", None)):
                nummer += 1
                stats = [
                    {"start": (jetzt - timedelta(hours=n - i)).isoformat(), **dict.fromkeys(("mean", "min", "max"), wert(name, art, i, n, ziel))}
                    for i in range(n)
                ]
                meta = {"source": "recorder", "statistic_id": f"sensor.{name}_{art}", "name": None, "unit_of_measurement": einheit, "unit_class": klasse, "has_sum": False, "mean_type": 1}
                await ws.send_json({"id": nummer, "type": "recorder/import_statistics", "metadata": meta, "stats": stats})
                antwort = await ws.receive_json()
                if not antwort["success"]:
                    raise SystemExit(json.dumps(antwort))
        # Der Recorder schreibt im Hintergrund: warten, bis die letzte Reihe da ist
        letzte = f"sensor.{list(SENSOREN)[-1]}_rf"
        for _ in range(60):
            nummer += 1
            await ws.send_json({"id": nummer, "type": "recorder/statistics_during_period", "start_time": (jetzt - timedelta(days=2)).isoformat(), "statistic_ids": [letzte], "period": "hour"})
            if (await ws.receive_json())["result"].get(letzte):
                break
            await asyncio.sleep(1)
    print(f"{Path(__file__).name}: {2 * len(SENSOREN)} Reihen")


if __name__ == "__main__":
    asyncio.run(main(sys.argv[1], sys.argv[2]))
