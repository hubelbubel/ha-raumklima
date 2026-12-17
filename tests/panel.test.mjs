// Reine Funktionen des Panels:  node --test tests/*.mjs
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const { ARTEN, LEVELS, ago, artVon, fensterBild, headline, heroArt, joinNames, sortRooms, ticks } = await import("../custom_components/raumklima/frontend/raumklima-panel.js");

const room = (name, level, minutes = 0, wall = 50) => ({ name, level, minutes, wall });

test("jede Stufe der Integration kennt das Panel", () => {
  const de = JSON.parse(readFileSync(new URL("../custom_components/raumklima/translations/de.json", import.meta.url)));
  const states = de.entity.sensor.status.state;
  assert.deepEqual(Object.keys(LEVELS).sort(), Object.keys(states).sort());
  for (const [key, label] of Object.entries(states)) assert.equal(LEVELS[key].label, label);
});

test("Überschrift", () => {
  assert.equal(headline([room("Bad", "lueften", 5), room("Flur", "gut")]), "Bad jetzt lüften.");
  assert.equal(headline([room("Bad", "lueften", 5), room("Schlafzimmer", "schimmel_droht", 5)]), "Schlafzimmer und Bad jetzt lüften.");
  assert.equal(headline([room("Keller", "schimmel_droht")]), "Keller: zu feucht.");
  assert.equal(headline([room("Keller", "zulassen")]), "Fenster lieber zulassen.");
  assert.equal(headline([room("Flur", "gut")]), "Überall gute Luft.");
  assert.equal(headline([room("Flur", "keine_daten", 0, null)]), "Es fehlen aktuelle Werte.");
});

test("Sortierung, Aufzählung, Achsen, Zeitangabe", () => {
  assert.deepEqual(sortRooms([room("A", "gut", 0, 40), room("B", "gut", 0, 60), room("C", "lueften")]).map((r) => r.name), ["C", "B", "A"]);
  assert.equal(joinNames(["A", "B", "C"]), "A, B und C");
  assert.deepEqual(ticks(0, 12, 3), [0, 5, 10, 15]);
  const now = +new Date(2026, 11, 16, 9, 40);
  assert.equal(ago(+new Date(2026, 11, 16, 7, 10), now), "heute 07:10");
  assert.equal(ago(+new Date(2026, 11, 15, 19, 0), now), "gestern 19:00");
  assert.equal(ago(+new Date(2026, 11, 12, 8, 0), now), "vor 4 Tagen");
});

test("Bild je Stufe und für den Kopf der Übersicht", () => {
  for (const level of Object.keys(LEVELS)) assert.ok(ARTEN.includes(artVon(level)), level);
  assert.equal(artVon("lueften"), "offen");
  assert.equal(artVon("schimmelgefahr"), "schimmel");
  assert.equal(artVon("gut"), "zu");
  assert.equal(heroArt([room("Bad", "lueften", 5), room("Flur", "gut")]), "offen");
  assert.equal(heroArt([room("Keller", "schimmel_droht")]), "schimmel");
  assert.equal(heroArt([room("Flur", "gut")]), "zu");
  assert.equal(heroArt([]), "zu");
});

test("Bilder sind gültiges SVG mit Beschriftung", () => {
  for (const art of ARTEN) {
    const bild = fensterBild(art, 'Fenster "zu"');
    assert.match(bild, /^<svg[^>]+role="img" aria-label="Fenster &quot;zu&quot;"/);
    assert.equal((bild.match(/<svg/g) || []).length, (bild.match(/<\/svg>/g) || []).length);
    assert.doesNotMatch(bild, /undefined|NaN/);
  }
  assert.match(fensterBild("zu"), /aria-hidden="true"/);
});
