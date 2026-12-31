// Reine Funktionen der Karte fürs Dashboard:  node --test tests/*.mjs
import assert from "node:assert/strict";
import { test } from "node:test";

const { HINWEISE, auswahl, formular, hinweis, inhalt, kartenConfig, paar } = await import("../custom_components/raumklima/frontend/raumklima-karte.js");
const { LEVELS } = await import("../custom_components/raumklima/frontend/raumklima-panel.js");

const raum = (id, level = "gut", minutes = 0) => ({ id, name: id.toUpperCase(), level, minutes, t: 20.54, rh: 61, entities: { t: `sensor.${id}_t`, rh: `sensor.${id}_rf` } });
const RAEUME = [raum("bad"), raum("flur"), raum("keller", "lueften", 5), raum("schlafen", "schimmel_droht", 10)];
const ids = (config) => auswahl(RAEUME, kartenConfig(config)).map((r) => r.id);

test("Hinweise gibt es genau für die Stufen, in denen laut Panel etwas zu tun ist", () => {
  const handeln = Object.entries(LEVELS).filter(([, l]) => l.rank >= 3).map(([k, { rank, label }]) => [k, rank, label]);
  assert.deepEqual(Object.entries(HINWEISE).map(([k, { rank, label }]) => [k, rank, label]), handeln);
});

test("Reihenfolge: dringende zuerst, sonst wie gewählt", () => {
  assert.deepEqual(ids({}), ["schlafen", "keller", "bad", "flur"]);
  assert.deepEqual(ids({ lueften_oben: false }), ["bad", "flur", "keller", "schlafen"]);
  assert.deepEqual(ids({ raeume: ["flur", "bad", "keller"] }), ["keller", "flur", "bad"]);
  assert.deepEqual(ids({ raeume: ["flur", "keller"], lueften_oben: false }), ["flur", "keller"]);
});

test("gelöschte Räume fallen weg, Namen gehen auch", () => {
  assert.deepEqual(ids({ raeume: ["weg", "FLUR"] }), ["flur"]);
  assert.equal(RAEUME[0].id, "bad"); // die Lage selbst wird nicht umsortiert
});

test("Hinweis je Lage", () => {
  assert.equal(hinweis(raum("a")), null);
  assert.equal(hinweis(raum("a", "zulassen")), null);
  assert.deepEqual(hinweis(raum("a", "lueften", 5)), { text: "5 Min. lüften", dauer: "", ton: "gelb", icon: "mdi:window-open-variant" });
  assert.equal(hinweis(raum("a", "feucht")).dauer, "");
  assert.equal(hinweis(raum("a", "schimmel_droht", 10)).text, "Schimmel droht");
  assert.equal(hinweis(raum("a", "schimmel_droht", 10)).dauer, "10 Min. lüften");
  assert.deepEqual(hinweis({ ...raum("a", "keine_daten"), t: null, rh: null }), { text: "Keine Daten", dauer: "", ton: "", icon: "" });
  assert.equal(hinweis({ ...raum("a"), valueFrom: 1 }).text, "Alter Wert");
});

test("Kacheln: deutsche Zahlen, Sensor zum Antippen, Namen maskiert, fehlende Werte", () => {
  const html = paar(raum("bad"));
  assert.match(html, />20,5</);
  assert.match(html, />61,0</);
  assert.match(html, /data-entity="sensor.bad_rf"/);
  assert.doesNotMatch(paar({ ...raum("x"), name: "<b>" }), /<b>/);
  assert.match(paar({ ...raum("x", "keine_daten"), t: null, rh: null }), />–</);
});

test("ein alter Wert bleibt stehen, auch ohne Bewertung", () => {
  const html = paar({ ...raum("x", "keine_daten"), valueFrom: 1 });
  assert.match(html, />20,5</);
  assert.match(html, />61,0</);
  assert.match(html, /Alter Wert/);
  assert.doesNotMatch(html, /–|Keine Daten/);
  // Fehlt nur der Außensensor, sind die Raumwerte aktuell
  assert.equal(hinweis(raum("x", "keine_daten")), null);
});

test("Draußen steht unten und lässt sich abschalten", () => {
  const lage = { rooms: RAEUME, outdoor: { t: 9.4, rh: 87, entities: { t: "sensor.d_t", rh: "sensor.d_rf" } } };
  assert.ok(inhalt(lage, kartenConfig({})).lastIndexOf("Draußen") > inhalt(lage, kartenConfig({})).lastIndexOf("FLUR"));
  assert.doesNotMatch(inhalt(lage, kartenConfig({ draussen: false })), /Draußen/);
  assert.match(inhalt({ ...lage, rooms: [] }, kartenConfig({ draussen: false })), /Keine Räume/);
});

test("Editor bietet die Räume an", () => {
  const form = formular([{ id: "x1", name: "Bad" }]);
  assert.deepEqual(form.schema[0].selector.select.options, [{ value: "x1", label: "Bad" }]);
  for (const feld of form.schema) assert.ok(form.computeLabel(feld));
  assert.match(formular(null).computeHelper({ name: "raeume" }), /antwortet/);
});
