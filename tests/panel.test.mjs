// Reine Funktionen des Panels:  node --test tests/*.mjs
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const { ARTEN, LEVELS, ago, artVon, bindReadout, dayText, fensterBild, headline, heroArt, joinNames, sortRooms, ticks } = await import("../custom_components/raumklima/frontend/raumklima-panel.js");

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

test("Tag im Kalender als Satz", () => {
  const t = new Date(2026, 11, 16, 12).getTime();
  assert.match(dayText("Keller", { t, h: 14.2 }), /^Keller, Mi\., 16\.12\.: 14 Stunden über 80 %$/);
  assert.match(dayText("Keller", { t, h: 0 }), /keine kritische Stunde$/);
  assert.match(dayText("Keller", { t, h: null }), /keine Werte$/);
});

test("Ablesung: Tipp zeigt und bleibt, zweiter Tipp schließt", () => {
  const shown = [];
  const host = { getBoundingClientRect: () => ({ left: 0, top: 100, height: 300 }) };
  const opts = { g: { n: 100, t0: 0, step: 10 }, at: (px) => px, x: (i) => i, show: (i) => shown.push(i), hide: () => shown.push("zu") };
  bindReadout(host, opts);
  const tap = (x) => { const ev = { pointerType: "touch", clientX: x, clientY: 200 }; host.onpointerdown(ev); host.onpointerup(ev); host.onpointerleave(ev); };
  tap(40);
  assert.deepEqual(shown, [40]);
  bindReadout(host, opts); // nach dem Neuzeichnen
  assert.deepEqual(shown, [40, 40]);
  tap(45);
  assert.equal(shown.at(-1), "zu");
});

test("Kopf: reicht unter die Statusleiste und bleibt beim Scrollen darunter", () => {
  const css = readFileSync(new URL("../custom_components/raumklima/frontend/raumklima-panel.js", import.meta.url), "utf8");
  const kopf = css.match(/^\.bar \{[^}]*\}/m)[0];
  assert.match(kopf, /--oben: var\(--safe-area-inset-top, 0px\)/);
  assert.match(kopf, /margin-top: calc\(-1 \* var\(--oben\)\); padding: var\(--oben\) /);
});
