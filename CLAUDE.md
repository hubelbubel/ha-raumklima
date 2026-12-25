# CLAUDE.md

Home-Assistant-Integration (Domain `raumklima`, per HACS installierbar). Entstanden aus `hubelbubel/ha-raumklima`. Beschreibung für Nutzer: `README.md`.

## Wer und wie

- Der Nutzer arbeitet vom Handy aus. Claude Code läuft in der Cloud und erreicht weder sein Home Assistant noch seine Geräte.
- Rückmeldungen von der echten Anlage kommen als Diagnose-Datei oder Screenshot im Chat. Daraus werden Testdaten.
- Neue Funktionen zum Ausprobieren erst als Beta-Version (`0.2.0b1`), stabile Version nach seiner Rückmeldung.
- Keine Pull Requests: Änderungen direkt auf `main`. Gepusht wird erst nach ausdrücklichem „pushen“.
- Zu jeder Änderung an Oberflächen (Panel, Einrichtung, Entitäten) Screenshots schicken: Handy 390×844, Tablet 820×1180, aus `dev/ha_sandbox.py` (echtes HA) und, falls es ein Panel gibt, aus der Vorschau.

## Sprache und Stil

- Alles deutsch: Texte, README, Kommentare, Docstrings, Testnamen, Commit-Messages. Bezeichner im Code und Zustandsschlüssel der Entitäten englisch oder deutsch ohne Umlaute, immer klein mit Unterstrich.
- README sachlich, Schwellen und Bereiche als Tabellen mit echten Zahlen. Ganz oben der Hinweis „Nutzung auf eigene Gefahr“.

## Regeln für Home Assistant

- Einrichtung nur über die Oberfläche (`config_flow`), mit Prüfung vor dem Anlegen und Neu-Konfigurieren (`reconfigure`). Keine YAML-Konfiguration.
- Alle Rechnungen im Rechenkern ohne HA-Importe (`klima/`), Sätze für Panel und Meldungen in `klima/texte.py`. Das Panel rechnet nicht, es zeigt nur.
- Räume sind Untereinträge (`raum`), Meldungen und Grenzwerte Optionen. Kritische Stunden und Verlauf kommen aus der Recorder-Statistik der Quellsensoren, das Gedächtnis (`Store`) deckt nur Lücken.
- Stufen stehen an drei Stellen: `klima/__init__.py` (`Stufe`), `dev/build_translations.py`, `LEVELS` im Panel. Die Karte kennt nur die Stufen mit Handlungsbedarf (`HINWEISE`). Tests vergleichen sie.
- `frontend/raumklima-karte.js`: Karte `custom:raumklima-raeume-card`, auf jeder Seite geladen und deshalb klein und ohne Import. Aussehen wie die Entitäts-Karte von HA (deren Variablen), bewusst nicht „Anthrazit & Gold“. `type` und Schlüssel der Einstellungen stehen in Dashboards und werden nicht umbenannt.
- `DataUpdateCoordinator`, `entry.runtime_data`, `has_entity_name`, Namen über `translation_key`, auch der Gerätename. Unique ID aus einer Seriennummer, wenn das Gerät eine liefert.
- Fehler als `UpdateFailed` bzw. `HomeAssistantError` mit `translation_key`. Zähler mit `TOTAL_INCREASING` behalten ihren Wert bei Ausfall (`RestoreSensor`).
- Selten Gebrauchtes `entity_registry_enabled_default=False`, Technisches `EntityCategory.DIAGNOSTIC`, Einstellungen `EntityCategory.CONFIG`, `PARALLEL_UPDATES` je Plattform.
- Diagnose mit geschwärzten Zugangsdaten. `quality_scale.yaml` ehrlich halten.
- Teilt sich das Gerät eine Verbindung mit anderen (Modbus), die gemeinsame Verbindung von HA nutzen (`homeassistant.components.modbus.async_get_unit`).

## Feste Abläufe

- **Texte** nur in `dev/build_translations.py`, dann `python dev/build_translations.py` und alle JSON committen. Ein Test prüft das.
- **Testbibliotheken:** CI und `dev/setup.sh` installieren die `.lock`-Datei. Änderungen nur in der `.txt`, dann `bash dev/sperren.sh` und beide committen; das setzt auch die Version von hassfest in der CI.
- **Gemeinsamer Test:** Die CI startet alle eigenen Integrationen zusammen (`ha-zuhause/tests_gemeinsam`), vor dem Release. Lokal: `cd ../ha-zuhause && pytest tests_gemeinsam -q -n auto`. Schlüssel, Attribute und Zustände, die andere Integrationen lesen, nicht einfach umbenennen.
- **Diagnose:** `diagnose.py` ist der gemeinsame Teil aller Integrationen (Abschrift aus `ha-integration-vorlage`, dort getestet, gemeinsam ändern), `diagnostics.py` ergänzt die eigenen Teile. Der Nutzer schickt nur diese Datei: Neue Zustände und Quellen dort aufnehmen. Teile als `lambda`, weil sie erst bei geladenem Eintrag gerechnet werden.
- **Icon:** Motiv in `dev/brand.py`, dann `python dev/brand.py` und `brand/` committen.
- **Version** in `const.py`, `manifest.json` und README „Stand“, dazu „## x.y.z – TT.MM.JJJJ“ in `CHANGELOG.md` mit Punkten für Nutzer (deutsch, ohne Interna). Die CI legt daraus das Release an.
- **Sandkasten:** `dev/sandbox.json` beschreibt Simulator (falls nötig), Eingaben im Config-Flow und die Seiten für Screenshots.

## Prüfen (vor jedem Commit)

```bash
pytest tests -q && node --test tests/*.mjs
ruff check custom_components tests dev && ruff format --check custom_components && mypy
python dev/screenshot.py /tmp/shots        # Panel mit Beispieldaten (dev/preview.html, dev/demo.js)
python dev/ha_sandbox.py /tmp/ha-shots     # echtes HA, vier Räume, vier Wochen erfundene Statistik
```

Grüne Tests heißen nicht „funktioniert an der Anlage“. Sag dem Nutzer, was er an der echten Anlage prüfen soll.
