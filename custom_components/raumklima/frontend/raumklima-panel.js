/**
 * Raumklima: Panel in der Seitenleiste. ES-Modul ohne Build-Schritt und ohne Abhängigkeiten.
 *
 * Das Panel rechnet nicht selbst, es zeigt nur. Home Assistant liefert über WebSocket
 *   raumklima/subscribe                 Lage aller Räume, draußen, Meldungen, Grenzwerte
 *   raumklima/history {room, hours}     Verlauf eines Raums
 * Die Vorschau (dev/preview.html) setzt statt `hass` ein `source` mit snapshot() und history().
 * Aussehen: Design-System „Anthrazit & Gold“ (Tokens und Bilder weiter unten). Alles in einer Datei,
 * weil Home Assistant die Dateien lange zwischenspeichert und nur diese mit der Version geladen wird.
 */
export const LEVELS = {
  schimmelgefahr: { rank: 6, tone: "critical", icon: "alert", label: "Schimmelgefahr" },
  schimmel_droht: { rank: 5, tone: "critical", icon: "alert", label: "Schimmel droht" },
  feucht: { rank: 4, tone: "serious", icon: "alert", label: "Zu feucht" },
  lueften: { rank: 3, tone: "warning", icon: "window", label: "Lüften" },
  zulassen: { rank: 2, tone: "neutral", icon: "closed", label: "Fenster zulassen" },
  keine_daten: { rank: 1.5, tone: "neutral", icon: "drop", label: "Keine Daten" },
  trocken: { rank: 1, tone: "neutral", icon: "drop", label: "Zu trocken" },
  gut: { rank: 0, tone: "good", icon: "check", label: "Alles gut" },
};
const ICONS = {
  alert: '<path d="M8 2.2 14.6 13.6H1.4Z"/><path d="M8 6.4v3.4M8 11.6v.2"/>',
  window: '<path d="M2.5 2.5h11v11h-11zM8 2.5v11"/><path d="M4.4 8h1.6"/>',
  closed: '<path d="M2.5 2.5h11v11h-11zM8 2.5v11M2.5 8h11"/>',
  drop: '<path d="M8 2c2.6 3.2 4 5.2 4 7.2a4 4 0 0 1-8 0C4 7.2 5.4 5.2 8 2Z"/>',
  check: '<path d="m3 8.6 3.3 3.3L13 4.8"/>',
};
const RANGES = [[24, "24 Stunden"], [168, "7 Tage"], [720, "30 Tage"]];

/**
 * Design-System „Anthrazit & Gold“, gemeinsam mit den anderen Integrationen des Nutzers
 * (Quelle: MOVA Cockpit, `frontend/src/design.ts`). Hier als CSS-Text, weil das Panel ohne
 * Build-Schritt auskommt.
 *
 * Dunkel ist der Normalfall, hell folgt dem Design von Home Assistant (Attribut `hell` am Panel,
 * gesetzt aus `hass.themes.darkMode`). Gold nur als Signal (aktiv, gewählt, wichtige Zahl),
 * Zustände in gedämpftem Grün, Bernstein und Rot. Text auf Flächen mindestens 4,5:1.
 */

/** Tokens für dunkel (Normalfall) und hell. */
export const TOKENS = `
:host {
  --ds-bg: #151412; --ds-surface: #1f1e1b; --ds-surface-2: #2a2925; --ds-surface-3: #353430;
  --ds-line: rgba(255, 248, 235, 0.08); --ds-glass: rgba(42, 41, 37, 0.72);
  --ds-text: #f5f2eb; --ds-text-2: #bdb7ab; --ds-text-3: #8d887e;
  --ds-gold: #edc96e; --ds-gold-soft: rgba(237, 201, 110, 0.16); --ds-gold-text: #edc96e; --ds-on-gold: #1d1b16;
  --ds-ok: #7cc59a; --ds-warn: #e9a95a; --ds-error: #e8735f; --ds-info: #8bb8dc;
  --ds-radius-l: 24px; --ds-radius-m: 16px; --ds-radius-s: 12px; --ds-pill: 999px; --ds-gap: 12px;
  --ds-shadow: 0 8px 24px rgba(0, 0, 0, 0.35); --ds-blur: blur(18px) saturate(140%);
  --ds-ease: cubic-bezier(0.2, 0.8, 0.2, 1);
  --ds-img-shadow: rgba(0, 0, 0, 0.55); --ds-img-floor: rgba(237, 201, 110, 0.1);
}
:host([hell]) {
  --ds-bg: #f3efe6; --ds-surface: #fffdf8; --ds-surface-2: #ece6da; --ds-surface-3: #e0d9cb;
  --ds-line: rgba(40, 34, 20, 0.1); --ds-glass: rgba(255, 253, 248, 0.78);
  --ds-text: #1f1d19; --ds-text-2: #5c574d; --ds-text-3: #7a7468;
  --ds-gold: #e2b54d; --ds-gold-soft: rgba(201, 150, 40, 0.16); --ds-gold-text: #8a6410; --ds-on-gold: #1f1d19;
  --ds-ok: #2f8a57; --ds-warn: #b86a12; --ds-error: #c2412d; --ds-info: #2f6f9f;
  --ds-shadow: 0 6px 20px rgba(60, 45, 15, 0.12);
  --ds-img-shadow: rgba(60, 45, 15, 0.28); --ds-img-floor: rgba(201, 150, 40, 0.12);
}
`;

/** Legt die Variablen von Home Assistant auf die Tokens, damit eingebettete Bausteine mitziehen. */
export const HA_BRIDGE = `
:host {
  --primary-color: var(--ds-gold); --text-primary-color: var(--ds-on-gold);
  --primary-background-color: var(--ds-bg); --secondary-background-color: var(--ds-surface-2);
  --card-background-color: var(--ds-surface); --ha-card-background: var(--ds-surface);
  --ha-card-border-radius: var(--ds-radius-l); --primary-text-color: var(--ds-text);
  --secondary-text-color: var(--ds-text-2); --disabled-text-color: var(--ds-text-3);
  --divider-color: var(--ds-line); --error-color: var(--ds-error); --warning-color: var(--ds-warn);
  --success-color: var(--ds-ok); --info-color: var(--ds-info); --mdc-theme-primary: var(--ds-gold);
  color: var(--ds-text); -webkit-font-smoothing: antialiased;
}
`;

/**
 * Plastische Bilder für das Panel: ein Stück Hauswand mit Fenster, wie ein kleines Modell.
 *
 * Gezeichnet, nicht fotografiert: weiche Verläufe, Licht von oben links, ein Schatten am Boden
 * (Stil wie die Gerätebilder in MOVA Cockpit, `frontend/src/bilder.ts`). Das Fenster zeigt, was
 * zu tun ist: offen zum Lüften, zu, beschlagen bei zu viel Feuchte, mit Flecken bei Schimmel.
 */

/** Bildarten. */
export const ARTEN = ["offen", "zu", "beschlagen", "schimmel", "blass"];

/** Bildart zu einer Stufe der Integration. */
export function artVon(level) {
  return {
    lueften: "offen",
    feucht: "beschlagen",
    schimmel_droht: "schimmel",
    schimmelgefahr: "schimmel",
    keine_daten: "blass",
  }[level] ?? "zu";
}

const GLAS = {
  klar: ["#8fb9da", "#d7e7f2"],
  trueb: ["#b9c4cc", "#e3e8eb"],
  blass: ["#b8b6b1", "#dcdad5"],
};

function defs(p, glas) {
  const stop = (o, c, a = 1) => `<stop offset="${o}" stop-color="${c}" stop-opacity="${a}"/>`;
  const lin = (id, x2, y2, stops) => `<linearGradient id="${p}-${id}" x1="0" y1="0" x2="${x2}" y2="${y2}">${stops}</linearGradient>`;
  const rad = (id, varName, fallback) => `<radialGradient id="${p}-${id}" cx=".5" cy=".5" r=".5">
    <stop offset="0" style="stop-color:var(${varName},${fallback})"/><stop offset="1" style="stop-color:var(${varName},${fallback})" stop-opacity="0"/></radialGradient>`;
  return `<defs>
    ${lin("wand", 1, 1, stop(0, "#f4f1ea") + stop(0.6, "#e4dfd5") + stop(1, "#d2ccc0"))}
    ${lin("seite", 1, 0, stop(0, "#c4beb2") + stop(1, "#a29c90"))}
    ${lin("oben", 0, 1, stop(0, "#fbfaf6") + stop(1, "#ece8df"))}
    ${lin("laibung", 1, 1, stop(0, "#a7a196") + stop(1, "#d8d3c9"))}
    ${lin("rahmen", 1, 1, stop(0, "#ffffff") + stop(1, "#dedad2"))}
    ${lin("glas", 0.3, 1, stop(0, glas[0]) + stop(1, glas[1]))}
    ${lin("draussen", 0, 1, stop(0, "#7eaed3") + stop(0.7, "#cfe2ef") + stop(1, "#b9cf9f"))}
    ${lin("glanz", 1, 1, stop(0, "#ffffff", 0.6) + stop(0.45, "#ffffff", 0))}
    ${lin("bank", 0, 1, stop(0, "#ffffff") + stop(1, "#d4cfc5"))}
    ${rad("schatten", "--ds-img-shadow", "rgba(0,0,0,.5)")}
    ${rad("boden", "--ds-img-floor", "rgba(237,201,110,.1)")}
  </defs>`;
}

/** Ein Flügel im Rahmen: Rahmen, Glas, Glanz. */
function fluegel(p, x, y, w, h) {
  return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="2" fill="url(#${p}-rahmen)"/>
    <rect x="${x + 5}" y="${y + 5}" width="${w - 10}" height="${h - 10}" rx="1" fill="url(#${p}-glas)"/>
    <path d="M${x + 5} ${y + 5}h${(w - 10) * 0.7}L${x + 5} ${y + 5 + (h - 10) * 0.45}z" fill="url(#${p}-glanz)"/>
    <rect x="${x + w - 9}" y="${y + h / 2 - 7}" width="3" height="14" rx="1.5" fill="#bfbab0"/>`;
}

/** Tropfen auf beschlagenem Glas, unten dichter. */
function tropfen() {
  const pts = [[70, 118], [80, 130], [92, 124], [74, 136], [86, 112], [110, 132], [122, 120], [116, 138], [128, 130], [104, 118], [66, 104], [126, 106]];
  return pts.map(([x, y], i) => `<ellipse cx="${x}" cy="${y}" rx="${1.6 + (i % 3) * 0.5}" ry="${2 + (i % 3) * 0.6}" fill="#ffffff" opacity=".75"/>
    <ellipse cx="${x + 0.6}" cy="${y + 1}" rx="${0.9 + (i % 3) * 0.3}" ry="${1.1 + (i % 3) * 0.3}" fill="#6f7f8a" opacity=".35"/>`).join("");
}

/** Flecken in der unteren Ecke der Wand, dort ist sie am kältesten. */
function flecken() {
  const pts = [[37, 170, 3.2], [42, 166, 2.4], [36, 163, 2.2], [47, 171, 1.8], [41, 173, 2], [34, 157, 1.5], [52, 168, 1.3], [45, 160, 1.4]];
  return `<ellipse cx="42" cy="167" rx="14" ry="11" fill="#55604f" opacity=".18"/>${pts.map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#3e4a3a" opacity=".45"/>`).join("")}`;
}

/**
 * Wandstück mit Fenster als SVG-Text. `art` aus ARTEN, `titel` für Screenreader;
 * ohne Titel ist das Bild Schmuck und wird übersprungen.
 */
export function fensterBild(art, titel = "") {
  const p = `rk-${art}`;
  const glas = art === "blass" ? GLAS.blass : art === "beschlagen" || art === "schimmel" ? GLAS.trueb : GLAS.klar;
  const offen = art === "offen";
  const aria = titel ? `role="img" aria-label="${titel.replace(/"/g, "&quot;")}"` : 'aria-hidden="true"';
  // Wand vorn 30..160 × 22..178, Tiefe 16 nach rechts hinten; Öffnung 58..138 × 42..146
  return `<svg class="bild fenster-bild ${art}" viewBox="0 0 200 200" ${aria}>${defs(p, glas)}
    <ellipse cx="100" cy="186" rx="92" ry="14" fill="url(#${p}-boden)"/>
    <ellipse cx="98" cy="181" rx="74" ry="8" fill="url(#${p}-schatten)"/>
    <path d="M160 22l16-10v156l-16 10z" fill="url(#${p}-seite)"/>
    <path d="M30 22l16-10h130l-16 10z" fill="url(#${p}-oben)"/>
    <rect x="30" y="22" width="130" height="156" rx="3" fill="url(#${p}-wand)"/>
    <rect x="56" y="40" width="84" height="108" fill="url(#${p}-laibung)"/>
    <path d="M56 40h84l-6 6H62v96l-6 6z" fill="#000" opacity=".12"/>
    ${offen
      ? `<rect x="62" y="46" width="72" height="96" fill="url(#${p}-draussen)"/>
         ${fluegel(p, 62, 46, 36, 96)}
         <path d="M134 46l24-7v114l-24-11z" fill="url(#${p}-rahmen)"/>
         <path d="M138 51.5l16-4.5v98l-16-7z" fill="url(#${p}-glas)"/>
         <path d="M138 51.5l16-4.5v38l-16 6z" fill="url(#${p}-glanz)"/>
         <g fill="none" stroke-linecap="round" style="stroke:var(--ds-gold,#edc96e)" stroke-width="2.6" opacity=".9">
           <path d="M106 74c10-4 18 2 26-2"/><path d="M104 94c12-5 22 3 32-1"/><path d="M108 114c9-4 16 1 22-1"/></g>`
      : `${fluegel(p, 62, 46, 36, 96)}${fluegel(p, 98, 46, 36, 96)}${art === "beschlagen" || art === "schimmel" ? tropfen() : ""}`}
    <path d="M50 148h96l6 6H44z" fill="url(#${p}-bank)"/>
    <rect x="44" y="154" width="108" height="5" rx="1" fill="#c9c4ba"/>
    ${art === "schimmel" ? flecken() : ""}
    ${art === "blass" ? '<rect x="30" y="12" width="146" height="170" fill="var(--ds-bg,#151412)" opacity=".35"/>' : ""}
  </svg>`;
}

const nf = (d) => new Intl.NumberFormat("de-DE", { minimumFractionDigits: d, maximumFractionDigits: d });
const n0 = nf(0), n1 = nf(1);
const isNum = (v) => typeof v === "number" && Number.isFinite(v);
const num = (v, f = n1) => (isNum(v) ? f.format(v) : "–");
const tTime = new Intl.DateTimeFormat("de-DE", { hour: "2-digit", minute: "2-digit" });
const tDay = new Intl.DateTimeFormat("de-DE", { weekday: "short", day: "numeric", month: "numeric" });
const tDate = new Intl.DateTimeFormat("de-DE", { day: "numeric", month: "numeric" });
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const icon = (name) => `<svg class="ico" viewBox="0 0 16 16" aria-hidden="true">${ICONS[name]}</svg>`;
const pill = (level) => `<span class="pill ${LEVELS[level].tone}">${icon(LEVELS[level].icon)}${LEVELS[level].label}</span>`;

/** Ein Tag im Kalender als Satz: „Keller, Di. 16.12.: 14 Stunden über 80 %“. */
export function dayText(name, day) {
  const wert = day.h === null ? "keine Werte" : day.h < 0.5 ? "keine kritische Stunde" : `${num(day.h, n0)} ${num(day.h, n0) === "1" ? "Stunde" : "Stunden"} über 80 %`;
  return `${name}, ${tDay.format(day.t)}: ${wert}`;
}

/** „A, B und C“ */
export function joinNames(names) {
  return names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} und ${names.at(-1)}`;
}

/** Räume, die jetzt gelüftet werden sollen, dringendste zuerst. */
export function sortRooms(rooms) {
  return [...rooms].sort((a, b) => LEVELS[b.level].rank - LEVELS[a.level].rank || b.wall - a.wall);
}

/** Bild für den Kopf der Übersicht: wie der dringendste Raum. */
export function heroArt(rooms) {
  const top = sortRooms(rooms)[0];
  if (!top) return "zu";
  if (rooms.some((r) => LEVELS[r.level].rank >= 3 && r.minutes)) return "offen";
  return artVon(top.level);
}

/** Überschrift der Übersicht. */
export function headline(rooms) {
  const high = sortRooms(rooms).filter((r) => LEVELS[r.level].rank >= 3);
  const due = high.filter((r) => r.minutes);
  if (!due.length && high.length) return `${joinNames(high.map((r) => r.name))}: zu feucht.`;
  if (!due.length && rooms.every((r) => r.level === "keine_daten")) return "Es fehlen aktuelle Werte.";
  if (!due.length) return rooms.some((r) => r.level === "zulassen") ? "Fenster lieber zulassen." : "Überall gute Luft.";
  if (due.length > 3) return `In ${due.length} Räumen jetzt lüften.`;
  return `${joinNames(due.map((r) => r.name))} jetzt lüften.`;
}

/** „heute 07:10“, „gestern 19:00“, „vor 4 Tagen“ */
export function ago(ms, now) {
  const midnight = new Date(now).setHours(0, 0, 0, 0);
  const days = Math.max(0, Math.ceil((midnight - ms) / 864e5));
  return days > 1 ? `vor ${days} Tagen` : `${days ? "gestern" : "heute"} ${tTime.format(ms)}`;
}

/** So weit darf ein zweiter Tipp neben der Ablesung liegen, damit er sie schließt (Pixel). */
export const TAP_CLOSE_PX = 14;
/** Höhe des Kopfs, unter dem das Kästchen der Ablesung sichtbar bleiben soll (Pixel). */
const READOUT_HEAD_PX = 72;

/**
 * Ablesung in Diagrammen. Maus: Sie folgt dem Zeiger und geht beim Verlassen weg. Finger: Ein Tipp
 * zeigt sie, und sie bleibt stehen; waagrecht wischen verschiebt sie, ein Tipp auf dieselbe Stelle
 * oder neben das Diagramm schließt sie. Nach dem Neuzeichnen steht sie wieder an derselben Uhrzeit.
 * g: { n, t0, step } Raster; at(px): Raster an dieser Stelle oder null; x(i): Mitte des Rasters in px;
 * show(i) zeichnet und liefert false, wenn es dort nichts gibt; hide() blendet aus. tip: das Kästchen
 * mit den Werten; es rückt auf die Höhe des Fingers und in den sichtbaren Teil hoher Diagramme.
 */
export function bindReadout(host, { g, at, x, show, hide, tip = null }) {
  const px = (ev) => ev.clientX - host.getBoundingClientRect().left;
  const place = () => {
    if (!tip) return;
    const rect = host.getBoundingClientRect();
    const top = Math.max(4, READOUT_HEAD_PX - rect.top);
    const wish = isNum(host.readoutY) ? host.readoutY - tip.offsetHeight / 2 : top;
    tip.style.top = `${Math.max(top, Math.min(wish, rect.height - tip.offsetHeight))}px`;
  };
  const close = () => { host.readoutAt = null; host.readoutY = null; hide(); };
  const open = (i, keep) => {
    if (i === null || show(i) === false) { close(); return; }
    host.readoutAt = keep ? g.t0 + (i + 0.5) * g.step : null;
    place();
  };
  let press = null;
  host.onpointerdown = (ev) => {
    if (ev.pointerType === "mouse") { open(at(px(ev)), false); return; }
    press = { x: px(ev), y: ev.clientY - host.getBoundingClientRect().top, moved: false };
  };
  host.onpointermove = (ev) => {
    if (ev.pointerType === "mouse") { open(at(px(ev)), false); return; }
    if (!press) return;
    if (Math.abs(px(ev) - press.x) > 8) press.moved = true;
    if (!press.moved || at(px(ev)) === null) return;
    host.readoutY = press.y;
    open(at(px(ev)), true);
  };
  host.onpointerup = (ev) => {
    if (ev.pointerType === "mouse" || !press) return;
    const tapped = !press.moved;
    press = null;
    if (!tapped) return;
    const i = at(px(ev));
    const shown = isNum(host.readoutAt) ? Math.floor((host.readoutAt - g.t0) / g.step) : null;
    if (i === null || (shown !== null && (shown === i || Math.abs(x(shown) - px(ev)) <= TAP_CLOSE_PX))) close();
    else {
      host.readoutY = ev.clientY - host.getBoundingClientRect().top;
      open(i, true);
    }
  };
  host.onpointercancel = () => { press = null; };
  host.onpointerleave = (ev) => { if (ev.pointerType === "mouse") close(); };
  if (isNum(host.readoutAt)) {
    const i = Math.floor((host.readoutAt - g.t0) / g.step);
    if (i >= 0 && i < g.n) open(i, true);
    else close();
  }
}

/** Runde Achsenwerte, die min und max einschließen. */
export function ticks(min, max, count = 4) {
  const raw = (max - min || 1) / count;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 5, 10].map((m) => m * mag).find((s) => s >= raw);
  const out = [];
  for (let v = Math.floor(min / step) * step; v < max + step * 0.999; v += step) out.push(Math.round(v * 100) / 100);
  return out;
}

const STYLE = `
:host {
  /* Panel-Namen auf die Tokens von „Anthrazit & Gold“ (design.js) */
  --ink: var(--ds-text); --ink-2: var(--ds-text-2); --ink-3: var(--ds-text-3);
  --plane: var(--ds-bg); --surface: var(--ds-surface); --surface-2: var(--ds-surface-2);
  --rule: var(--ds-line); --radius: var(--ds-radius-l);
  --room: var(--ds-gold); --corner: var(--ds-info); --out: var(--ds-text-3);
  --good: var(--ds-ok); --warning: var(--ds-gold); --serious: var(--ds-warn); --critical: var(--ds-error);
  /* Kritische Stunden: von Fläche über Bernstein zu Rot */
  --h0: var(--ds-surface-2); --h1: rgba(237, 201, 110, .28); --h2: rgba(233, 169, 90, .6); --h3: #d9894f; --h4: var(--ds-error);
  display: block; min-height: 100vh; background: var(--plane); color: var(--ink);
  font: 15px/1.45 var(--ha-font-family-body, Roboto, system-ui, sans-serif);
}
:host([hell]) { --room: #b0841c; --h1: rgba(201, 150, 40, .22); --h2: rgba(201, 150, 40, .5); --h3: #b86a12; --h4: var(--ds-error); }
* { box-sizing: border-box; }
button { font: inherit; color: inherit; -webkit-tap-highlight-color: transparent; }
:focus-visible { outline: 2px solid var(--ds-gold); outline-offset: 2px; }
/* Home Assistant rückt das Panel um die Statusleiste des Handys ein (--oben). Der Kopf reicht bis unter sie,
   sonst schöbe er sich beim Scrollen hinter Uhr und Notch. */
.bar { --oben: var(--safe-area-inset-top, 0px); position: sticky; top: 0; z-index: 5; display: flex; align-items: center; gap: 4px; min-height: calc(var(--header-height, 56px) + var(--oben)); margin-top: calc(-1 * var(--oben)); padding: var(--oben) 12px 0;
  background: var(--ds-glass); -webkit-backdrop-filter: var(--ds-blur); backdrop-filter: var(--ds-blur); color: var(--ink); }
.bar .menu { width: 40px; height: 40px; font-size: 20px; line-height: 1; }
.bar h1 { flex: 1; margin: 0 8px; font-size: 20px; font-weight: 600; letter-spacing: -.01em; }
.bar button, .bar a { padding: 10px 14px; border: 0; border-radius: var(--ds-pill); background: none; color: inherit; font-size: 14px; font-weight: 600; text-decoration: none; cursor: pointer; }
.bar a { background: var(--surface); border: 1px solid var(--rule); }
main { max-width: 1140px; margin: 0 auto; padding: 16px 24px 64px; }
section { margin-top: 32px; }
h2 { margin: 0 0 14px; font-size: 17px; font-weight: 600; letter-spacing: -.005em; }
.hero { display: grid; grid-template-columns: minmax(0, 1fr) 190px; gap: 8px 24px; align-items: center; padding: 22px 24px; border-radius: var(--radius); background: var(--surface); }
.hero .bild { width: 100%; height: auto; display: block; }
.headline { margin: 4px 0 10px; max-width: 20em; font-size: 30px; line-height: 1.16; font-weight: 600; letter-spacing: -.02em; text-wrap: balance; }
.reason { margin: 0; max-width: 38em; color: var(--ink-2); font-size: 16px; }
.facts { display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: var(--ds-gap); margin: 14px 0 0; }
.facts > div { padding: 14px 16px; border-radius: var(--ds-radius-m); background: var(--surface); }
.facts dt { color: var(--ink-2); font-size: 13px; }
.facts dd { margin: 2px 0 0; font-size: 24px; font-weight: 600; letter-spacing: -.015em; white-space: nowrap; }
small { color: var(--ink-2); font-size: 13px; font-weight: 400; letter-spacing: 0; }

.rooms { display: grid; grid-template-columns: repeat(auto-fill, minmax(320px, 1fr)); gap: 14px; }
.room { display: flex; flex-direction: column; gap: 12px; padding: 16px 18px; border: 1px solid transparent; border-radius: var(--radius); background: var(--surface); text-align: left; cursor: pointer;
  transition: border-color .2s var(--ds-ease), transform .2s var(--ds-ease); }
.room:hover { border-color: var(--ds-gold-soft); }
.room:active { transform: scale(.99); }
.room .top { display: flex; align-items: center; gap: 12px; font-size: 17px; font-weight: 600; }
.room .top .name { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.room .top .bild { width: 46px; height: 46px; flex: none; margin: -4px 0; }
.room .vals { display: flex; gap: 22px; align-items: baseline; color: var(--ink-2); }
.room .vals b { color: var(--ink); font-size: 22px; font-weight: 600; letter-spacing: -.01em; }
.room .vals span { white-space: nowrap; }
.room p { margin: 0; color: var(--ink-2); font-size: 14px; }
.room p:empty { display: none; }
.age, .room .age { margin: 8px 0 0; color: var(--ink-2); font-size: 13px; }
.room .age { margin: 0; }
.pill { display: inline-flex; align-items: center; gap: 6px; padding: 5px 11px 5px 9px; border-radius: var(--ds-pill); font-size: 13px; font-weight: 600; white-space: nowrap;
  background: color-mix(in srgb, var(--tone) 18%, transparent); color: var(--ink); }
.pill .ico { color: color-mix(in srgb, var(--tone) 85%, var(--ink)); }
.ico { width: 16px; height: 16px; flex: none; fill: none; stroke: currentColor; stroke-width: 1.6; stroke-linecap: round; stroke-linejoin: round; }
.good { --tone: var(--good); } .warning { --tone: var(--warning); } .serious { --tone: var(--serious); } .critical { --tone: var(--critical); } .neutral { --tone: var(--ink-2); }

.meter { font-size: 13px; color: var(--ink-2); }
.meter .cap { display: flex; justify-content: space-between; margin-bottom: 6px; }
.meter .cap b { color: var(--ink); font-weight: 600; }
.track { position: relative; height: 8px; border-radius: var(--ds-pill); background: var(--surface-2); }
.track i { position: absolute; inset: 0 auto 0 0; border-radius: var(--ds-pill); background: var(--tone); }
.track u { position: absolute; top: -4px; bottom: -4px; width: 2px; border-radius: 1px; background: var(--ink); box-shadow: 0 0 0 2px var(--surface); }

.sheet { padding: 18px 20px; border-radius: var(--radius); background: var(--surface); }
.heat { display: grid; gap: 3px; align-items: center; font-size: 12px; }
.heat .n { overflow: hidden; padding-right: 6px; font-size: 14px; text-overflow: ellipsis; white-space: nowrap; }
.heat button.n { height: 28px; padding: 0 6px 0 0; background: none; color: inherit; font-size: 14px; font-weight: 400; text-align: left; }
.heat button[aria-pressed=true] { outline: 2px solid var(--ink); outline-offset: 1px; }
.picked { margin: 12px 0 0; font-size: 14px; font-weight: 600; }
.heat .d { color: var(--ink-2); text-align: center; font-size: 11px; }
.heat button { height: 28px; padding: 0; border: 0; border-radius: 6px; font-size: 12px; font-weight: 600; font-variant-numeric: tabular-nums; cursor: pointer; }
.scale { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 14px; margin: 14px 0 0; color: var(--ink-2); font-size: 13px; }
.scale span { display: inline-flex; align-items: center; gap: 6px; }
.scale i { width: 14px; height: 14px; border-radius: 4px; }
.heat button.cnone { border: 1px dashed var(--rule); background: none; }
.c0 { background: var(--h0); color: var(--ink-2); } .c1 { background: var(--h1); color: var(--ink); } .c2 { background: var(--h2); color: var(--ink); }
.c3 { background: var(--h3); color: #1d1b16; } .c4 { background: var(--h4); color: #1d1b16; }
:host([hell]) .c3, :host([hell]) .c4 { color: #fff; }

.log { margin: 0; padding: 4px 20px; list-style: none; border-radius: var(--radius); background: var(--surface); }
.log:empty { display: none; }
.log li { display: grid; grid-template-columns: 92px 1fr; gap: 12px; padding: 14px 0; }
.log li + li { border-top: 1px solid var(--rule); }
.log time { color: var(--ink-2); font-size: 14px; }
.log b { font-weight: 600; } .log p { white-space: pre-line; margin: 2px 0 0; color: var(--ink-2); font-size: 14px; }
.how { max-width: 44em; color: var(--ink-2); font-size: 14px; } .how p { margin: 0 0 10px; }

.head { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px; margin-bottom: 6px; }
.head h2 { margin: 0; }
.seg { display: inline-flex; gap: 2px; padding: 3px; border-radius: var(--ds-pill); background: var(--surface-2); }
.seg button { min-height: 36px; padding: 0 14px; border: 0; border-radius: var(--ds-pill); background: none; color: var(--ink-2); font-size: 14px; font-weight: 600; cursor: pointer;
  transition: background .25s var(--ds-ease), color .2s; }
.seg [aria-pressed=true] { background: var(--ds-gold); color: var(--ds-on-gold); }
.plain { min-height: 40px; padding: 0 16px; border: 1px solid var(--rule); border-radius: var(--ds-pill); background: var(--surface-2); font-size: 14px; font-weight: 600; cursor: pointer; }
.title { display: flex; flex-wrap: wrap; gap: 3px 16px; align-items: baseline; margin: 18px 0 4px; color: var(--ink-2); font-size: 13px; }
.title b { color: var(--ink); font-size: 14px; font-weight: 600; }
.key { display: inline-flex; align-items: center; gap: 6px; }
.key i { width: 14px; border-top: 2px solid var(--k); } .key i.box { height: 12px; border: 0; border-radius: 2px; background: var(--ds-gold-soft); }
.key i.dash { border-top: 2px dashed var(--critical); }
.plots { position: relative; touch-action: pan-y; }
.plots svg { display: block; width: 100%; overflow: visible; }
.grid { stroke: var(--rule); } .tick { fill: var(--ink-3); font-size: 11px; font-variant-numeric: tabular-nums; }
.line { fill: none; stroke-width: 2.2; stroke-linejoin: round; stroke-linecap: round; }
.ref { stroke: var(--ink-2); stroke-dasharray: 4 4; } .ref.hard { stroke: var(--critical); }
.band { fill: var(--ds-gold); opacity: .18; }
.cross { position: absolute; top: 0; bottom: 20px; width: 1px; background: var(--ink); opacity: .45; pointer-events: none; }
.tip { position: absolute; top: 2px; z-index: 2; width: 196px; padding: 10px 12px; border: 1px solid var(--rule); border-radius: var(--ds-radius-s); background: var(--ds-glass);
  -webkit-backdrop-filter: var(--ds-blur); backdrop-filter: var(--ds-blur); box-shadow: var(--ds-shadow); font-size: 13px; pointer-events: none; }
.tip div { display: flex; justify-content: space-between; gap: 10px; } .tip b { font-weight: 600; font-variant-numeric: tabular-nums; }
[hidden] { display: none !important; }
.scroll { max-height: 420px; overflow: auto; margin-top: 12px; }
table { width: 100%; border-collapse: collapse; font-size: 13px; font-variant-numeric: tabular-nums; }
th, td { padding: 6px 8px; border-bottom: 1px solid var(--rule); text-align: right; } th { position: sticky; top: 0; background: var(--surface); color: var(--ink-2); font-weight: 400; } th:first-child, td:first-child { text-align: left; }
.days { display: grid; grid-template-columns: repeat(5, 1fr); gap: 4px; max-width: 420px; margin: 4px 0 10px; }
.days i { height: 10px; border-radius: var(--ds-pill); background: var(--surface-2); }
.days i.on { background: var(--critical); } .days i.now { background: repeating-linear-gradient(135deg, var(--critical) 0 4px, transparent 4px 8px), color-mix(in srgb, var(--critical) 20%, transparent); }
@media (max-width: 600px) {
  main { padding: 12px 12px 48px; } .headline { font-size: 25px; } .rooms { grid-template-columns: minmax(0, 1fr); }
  .hero { grid-template-columns: minmax(0, 1fr) 104px; gap: 4px 12px; padding: 18px 16px; }
  .facts { grid-template-columns: repeat(auto-fit, minmax(104px, 1fr)); gap: 8px; } .facts > div { padding: 12px 14px; } .facts dd { font-size: 20px; }
  .sheet { padding: 14px 12px; } .log { padding: 2px 14px; }
  .heat { gap: 2px; } .heat .n { font-size: 13px; } .heat .old { display: none; }
  .log li { grid-template-columns: 78px 1fr; }
}
`;

const Base = globalThis.HTMLElement ?? class {}; // Node-Tests laden nur die Funktionen

class RaumklimaPanel extends Base {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    this._room = null;
    this._hours = 24;
    this._table = false;
    this.shadowRoot.addEventListener("click", (e) => this._click(e));
    this._resize = new ResizeObserver(([e]) => {
      const w = Math.round(e.contentRect.width);
      if (w !== this._width) { this._width = w; if (this._room) this._draw(); }
    });
  }

  connectedCallback() {
    this._resize.observe(this);
    if (this._hass) this._subscribe();
  }

  disconnectedCallback() {
    this._resize.disconnect();
    this._unsubscribe();
  }

  set source(value) {
    this._source = value;
    this._snap = value.snapshot();
    this._render();
  }

  /** Home Assistant setzt `hass` bei jeder Änderung; abonniert wird nur einmal je Verbindung. */
  set hass(hass) {
    const hell = hass.themes?.darkMode === false;
    if (hell !== this.hasAttribute("hell")) this.toggleAttribute("hell", hell);
    const fresh = this._hass?.connection !== hass.connection;
    this._hass = hass;
    if (!this._source) {
      this._source = { history: (room, hours) => this._hass.callWS({ type: "raumklima/history", room, hours }) };
      this._render();
    }
    if (fresh && this.isConnected) this._subscribe();
  }

  set narrow(value) {
    if (value === this._narrow) return;
    this._narrow = value;
    this._render();
  }

  async _subscribe() {
    this._unsubscribe();
    const run = (this._run = {});
    try {
      const stop = await this._hass.connection.subscribeMessage((snap) => {
        this._snap = snap;
        this._error = null;
        this._update();
      }, { type: "raumklima/subscribe" });
      if (this._run === run) this._stop = stop;
      else stop();
    } catch (err) {
      if (this._run !== run) return;
      this._error = err?.message || "Keine Verbindung zu Raumklima.";
      this._render();
      // Beim Neuladen der Integration ist sie kurz weg
      this._retry = setTimeout(() => this._subscribe(), 5000);
    }
  }

  _unsubscribe() {
    clearTimeout(this._retry);
    this._run = null;
    this._stop?.();
    this._stop = null;
  }

  /** Eine stehende Ablesung über das Neuzeichnen retten. */
  _keepReadout() {
    const plots = this.shadowRoot.querySelector(".plots");
    if (plots) this._read = isNum(plots.readoutAt) ? { room: this._drawn, at: plots.readoutAt, y: plots.readoutY } : null;
  }

  /** Neue Werte: nicht unter dem Finger wegzeichnen. */
  _update() {
    const tip = this.shadowRoot.querySelector(".tip");
    if (tip && !tip.hidden && !isNum(tip.parentNode.readoutAt)) return; // Maus steht im Diagramm
    const scroll = this.shadowRoot.querySelector(".scroll")?.scrollTop;
    this._render();
    const box = this.shadowRoot.querySelector(".scroll");
    if (box && scroll) box.scrollTop = scroll;
  }

  _click(e) {
    const el = e.target.closest("[data-do]");
    if (!el) return;
    const { do: what, arg } = el.dataset;
    if (what === "room") { this._room = arg; this.scrollIntoView(); }
    if (what === "day") this._day = this._day === arg ? null : arg;
    if (what === "back") { this._room = null; this.scrollIntoView(); }
    if (what === "menu") return void this.dispatchEvent(new Event("hass-toggle-menu", { bubbles: true, composed: true }));
    if (what === "range") this._hours = Number(arg);
    if (what === "table") this._table = !this._table;
    this._render();
  }

  _render() {
    if (!this._source) return;
    this._keepReadout();
    const room = this._snap?.rooms.find((r) => r.id === this._room);
    const back = '<button data-do="back" aria-label="Zurück zur Übersicht">‹ Räume</button>';
    const menu = this._narrow ? '<button class="menu" data-do="menu" aria-label="Menü">☰</button>' : "";
    const settings = this._hass && !this._hass.user?.is_admin ? "" : '<a href="/config/integrations/integration/raumklima">Einstellungen</a>';
    this.shadowRoot.innerHTML = `<style>${TOKENS}${HA_BRIDGE}${STYLE}</style>
      <div class="bar">${room ? back : menu}
        <h1>${room ? esc(room.name) : "Raumklima"}</h1>${settings}</div>
      <main>${this._page(room)}</main>`;
    if (room) this._draw();
  }

  _page(room) {
    if (this._error) return `<p class="reason">${esc(this._error)}</p>`;
    if (!this._snap) return '<p class="reason">Wird geladen …</p>';
    if (room) return this._roomPage(room);
    if (!this._snap.rooms.length) {
      return `<div class="hero"><div><h2 class="headline">Füge deinen ersten Raum hinzu.</h2>
        <p class="reason">Öffne oben „Einstellungen“ und wähle dort „Raum hinzufügen“. Du brauchst je Raum einen Sensor für Temperatur und Luftfeuchtigkeit.</p></div>${fensterBild("zu")}</div>`;
    }
    return this._overview();
  }

  _overview() {
    const { rooms, outdoor, log, limits, receivers } = this._snap;
    const list = sortRooms(rooms);
    const due = list.filter((r) => LEVELS[r.level].rank >= 3 && r.minutes);
    const top = [...due].sort((a, b) => b.ah - a.ah)[0];
    return `
      <div class="hero"><div><h2 class="headline">${esc(headline(rooms))}</h2>
      <p class="reason">${top ? `Fenster ganz auf, etwa ${Math.max(...due.map((r) => r.minutes))} Minuten genügen. Draußen enthält die Luft ${num(outdoor.ah)} g Wasser pro m³, drinnen (${esc(top.name)}) ${num(top.ah)} g.` : list.some((r) => LEVELS[r.level].rank >= 3) ? "Draußen ist es gerade zu feucht zum Lüften." : "Im Moment muss kein Raum gelüftet werden."}</p></div>${fensterBild(heroArt(rooms))}</div>
      <dl class="facts">
        <div><dt>Draußen</dt><dd>${num(outdoor.t)} °C</dd></div>
        <div><dt>Feuchte draußen</dt><dd>${num(outdoor.rh, n0)} %</dd></div>
        <div><dt>Wasser in der Luft</dt><dd>${num(outdoor.ah)} <small>g/m³</small></dd></div>
      </dl>${this._age(outdoor)}
      <section><h2>Räume</h2><div class="rooms">${list.map((r) => this._card(r)).join("")}</div></section>
      <section><h2>Kritische Stunden pro Tag</h2>${this._heat(list)}</section>
      <section><h2>Letzte Meldungen</h2>${receivers ? "" : '<p class="reason">Es ist noch niemand eingetragen, der Meldungen bekommt. Das geht unter „Einstellungen“, dort über das Zahnrad.</p>'}${receivers && !log.length ? '<p class="reason">Noch keine.</p>' : ""}<ul class="log">${log.map((l) => `<li><time>${tDay.format(l.t)}<br>${tTime.format(l.t)}</time><div><b>${esc(l.title)}</b><p>${esc(l.text)}</p>${l.failed ? "<p>Nicht überall zugestellt.</p>" : ""}</div></li>`).join("")}</ul></section>
      <section class="how"><h2>So wird gerechnet</h2>
        <p>Gelüftet werden soll, wenn es nötig ist und etwas bringt: Feuchte an der kältesten Ecke ab ${limits.wallAir} % oder Raumfeuchte ab ${limits.rhAir} %, und draußen mindestens ${num(limits.diff)} g/m³ trockener.</p>
        <p>Die Feuchte in der Ecke ist geschätzt, aus Innen- und Außentemperatur und dem Dämmstandard. Schimmel kann entstehen, wenn sie 5 Tage in Folge je mindestens 12 Stunden über ${limits.wallMold} % liegt.</p></section>`;
  }

  _meter(r) {
    const { wallMold } = this._snap.limits;
    return `<div class="meter ${LEVELS[r.level].tone === "neutral" ? "good" : LEVELS[r.level].tone}">
      <div class="cap"><span>Feuchte in der kältesten Ecke</span><b>${num(r.wall, n0)} %</b></div>
      <div class="track" role="img" aria-label="${num(r.wall, n0)} Prozent, Schimmelgrenze ${wallMold} Prozent"><i style="width:${Math.min(100, r.wall ?? 0)}%"></i><u style="left:${wallMold}%"></u></div></div>`;
  }

  /** Hinweis, wenn der Sensor länger nichts gemeldet hat. */
  _age(r) {
    return r.valueFrom ? `<p class="age">Letzter Wert: ${tDay.format(r.valueFrom)}, ${tTime.format(r.valueFrom)} Uhr</p>` : "";
  }

  _card(r) {
    return `<button class="room" data-do="room" data-arg="${esc(r.id)}">
      <span class="top">${fensterBild(artVon(r.level))}<span class="name">${esc(r.name)}</span>${pill(r.level)}</span>
      <span class="vals"><span><b>${num(r.t)}</b> °C</span><span><b>${num(r.rh, n0)}</b> %</span><span><b>${num(r.ah)}</b> g/m³</span></span>
      ${this._meter(r)}${r.level === "gut" ? "" : `<p>${esc(r.advice)}</p>`}${this._age(r)}</button>`;
  }

  _heat(rooms) {
    const days = rooms[0].days;
    const cls = (h) => (h === null ? "none" : h < 0.5 ? 0 : h < 6 ? 1 : h < 12 ? 2 : h < 18 ? 3 : 4);
    const old = (i) => (i < days.length - 7 ? "old" : "");
    const picked = rooms.flatMap((r) => r.days.map((d) => ({ r, d }))).find(({ r, d }) => this._day === `${r.id}|${d.t}`);
    const narrow = (this._width || innerWidth) <= 600;
    const cols = narrow ? 7 : days.length;
    return `<div class="sheet"><div class="heat" style="grid-template-columns:${narrow ? "94px" : "140px"} repeat(${cols},minmax(0,1fr))">
      <span></span>${days.map((d, i) => `<span class="d ${old(i)}">${i === days.length - 1 ? "heute" : tDate.format(d.t)}</span>`).join("")}
      ${rooms.map((r) => `<button class="n" data-do="room" data-arg="${esc(r.id)}">${esc(r.name)}</button>${r.days.map((d, i) => `<button class="c${cls(d.h)} ${old(i)}" data-do="day" data-arg="${esc(r.id)}|${d.t}" aria-pressed="${this._day === `${r.id}|${d.t}`}" aria-label="${esc(dayText(r.name, d))}">${d.h === null || d.h < 0.5 ? "" : num(d.h, n0)}</button>`).join("")}`).join("")}
      </div><p class="picked" role="status">${picked ? esc(dayText(picked.r.name, picked.d)) : "Tippe auf einen Tag, um die Stunden zu lesen."}</p><p class="scale"><span><i class="c0"></i>keine</span><span><i class="c1"></i>unter 6 h</span><span><i class="c2"></i>6–12 h</span><span><i class="c3"></i>12–18 h</span><span><i class="c4"></i>ab 18 h</span><span>über 80 % in der Ecke. Ab 12 h zählt der Tag.</span></p></div>`;
  }

  _roomPage(r) {
    const full = r.streak, today = r.days.at(-1).h ?? 0, mold = r.level.startsWith("schimmel");
    const bars = [0, 1, 2, 3, 4].map((i) => `<i class="${i < full ? "on" : i === full && today >= 0.5 && today < 12 ? "now" : ""}"></i>`).join("");
    const strip = full || mold ? `<section><h2>Schimmel: ${full >= 5 ? "Bedingungen erreicht" : `${full} von 5 kritischen Tagen in Folge`}</h2><div class="days" aria-hidden="true">${bars}</div><p class="reason" style="font-size:14px">Ein Tag zählt, wenn die Ecke 12 Stunden über 80 % liegt. ${today >= 0.5 && today < 12 ? "Schraffiert ist heute. " : ""}Ein Tag darunter setzt die Zählung zurück.</p></section>` : "";
    const seg = RANGES.map(([h, t]) => `<button data-do="range" data-arg="${h}" aria-pressed="${h === this._hours}">${t}</button>`).join("");
    return `<div class="hero"><div>${pill(r.level)}
      <h2 class="headline" style="margin-top:12px">${esc(r.headline)}</h2><p class="reason">${esc(r.why)}</p>${this._age(r)}</div>${fensterBild(artVon(r.level), LEVELS[r.level].label)}</div>
      <dl class="facts">
        <div><dt>Temperatur</dt><dd>${num(r.t)} °C</dd></div><div><dt>Feuchte</dt><dd>${num(r.rh, n0)} %</dd></div>
        <div><dt>Wasser in der Luft</dt><dd>${num(r.ah)} <small>g/m³</small></dd></div>
        <div><dt>Kälteste Ecke</dt><dd>${num(r.tWall)} °C</dd><small>geschätzt, ${num(r.wall, n0)} % Feuchte</small></div>
        <div><dt>Zuletzt gelüftet</dt><dd>${r.lastAiring ? ago(r.lastAiring, Date.now()) : "–"}</dd><small>geschätzt aus dem Feuchteabfall</small></div>
      </dl>${strip}
      <section class="sheet"><div class="head"><h2>Verlauf</h2><div class="seg">${seg}</div></div><div class="charts"></div>
        <button class="plain" style="margin-top:14px" data-do="table" aria-pressed="${this._table}">${this._table ? "Tabelle ausblenden" : "Werte als Tabelle"}</button><div class="table"></div></section>`;
  }

  _draw() {
    const box = this.shadowRoot.querySelector(".charts");
    if (!box) return;
    this._keepReadout();
    const data = this._history();
    if (!data || data.error || data.points.length < 2) {
      box.innerHTML = `<p class="reason">${data ? esc(data.error || "Für diesen Zeitraum gibt es noch keinen Verlauf.") : "Wird geladen …"}</p>`;
      return;
    }
    const { points: p } = data;
    // ein Balken je Lüftung; die Dauer ist nicht bekannt
    const airings = data.airings.filter((t) => t >= p[0].t);
    const W = box.clientWidth, L = 30, R = 6, t0 = p[0].t, t1 = p.at(-1).t;
    const x = (t) => L + ((t - t0) / (t1 - t0)) * (W - L - R);
    // Größere Lücken als üblich nicht überbrücken
    const gap = 4 * Math.max(36e5 / 2, (t1 - t0) / p.length);
    const marks = this._timeTicks(t0, t1, W);
    const key = (c, t) => `<span class="key"><i style="--k:var(${c})"></i>${t}</span>`;
    const plot = (H, series, { refs = [], bands = false, axis = false, lo, hi } = {}) => {
      const vals = series.flatMap(([k]) => p.map((q) => q[k])).filter(isNum);
      const ys = ticks(lo ?? Math.min(...vals), hi ?? Math.max(...vals), 3);
      const y = (v) => 8 + (1 - (v - ys[0]) / (ys.at(-1) - ys[0])) * (H - 16);
      return `<svg height="${H + (axis ? 20 : 0)}" aria-hidden="true">
        ${marks.map(([t]) => `<line class="grid" x1="${x(t)}" x2="${x(t)}" y1="8" y2="${H - 8}"/>`).join("")}
        ${ys.map((v) => `<line class="grid" x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}"/><text class="tick" x="${L - 6}" y="${y(v) + 4}" text-anchor="end">${num(v, n0)}</text>`).join("")}
        ${bands ? airings.map((t) => `<rect class="band" x="${x(t) - 2}" width="4" y="8" height="${H - 16}"/>`).join("") : ""}
        ${refs.map(([v, c]) => `<line class="ref ${c}" x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}"/>`).join("")}
        ${series.map(([k, c]) => `<path class="line" style="stroke:var(${c})" d="${p.map((q, i) => `${i && q.t - p[i - 1].t <= gap ? "L" : "M"}${x(q.t).toFixed(1)} ${y(q[k]).toFixed(1)}`).join("")}"/>`).join("")}
        ${axis ? marks.map(([t, s]) => `<text class="tick" x="${x(t)}" y="${H + 12}" text-anchor="middle">${s}</text>`).join("") : ""}</svg>`;
    };
    const bands = this._hours <= 168; // bei 30 Tagen wären es zu viele Balken
    box.innerHTML = `<div class="plots">
      <div class="title"><b>Wasser in der Luft, g/m³</b>${key("--room", "Raum")}${key("--out", "draußen")}${bands ? '<span class="key"><i class="box"></i>gelüftet (geschätzt)</span>' : ""}</div>
      ${plot(150, [["ahOut", "--out"], ["ah", "--room"]], { bands, lo: 0 })}
      <div class="title"><b>Feuchte in der kältesten Ecke, %</b><span class="key"><i class="dash"></i>Schimmelgrenze ${this._snap.limits.wallMold} %</span></div>
      ${plot(150, [["wall", "--corner"]], { refs: [[this._snap.limits.wallMold, "hard"]], lo: Math.min(50, ...p.map((q) => q.wall)), hi: 99 })}
      <div class="title"><b>Temperatur, °C</b>${key("--room", "Raum")}${key("--corner", "kälteste Ecke")}${key("--out", "draußen")}</div>
      ${plot(130, [["tOut", "--out"], ["tWall", "--corner"], ["t_in", "--room"]], { axis: true })}
      <div class="cross" hidden></div><div class="tip" hidden></div></div>`;
    this._drawn = this._room;
    const wrap = box.firstElementChild, cross = wrap.querySelector(".cross"), tip = wrap.querySelector(".tip");
    // Feines Raster über die Breite; gezeigt wird der Messpunkt, der am nächsten liegt.
    const n = Math.max(1, Math.round(W - L - R)), step = (t1 - t0) / n;
    const nearest = (i) => {
      const want = t0 + (i + 0.5) * step;
      return p.reduce((a, b) => (Math.abs(b.t - want) < Math.abs(a.t - want) ? b : a));
    };
    if (this._read?.room === this._room) Object.assign(wrap, { readoutAt: this._read.at, readoutY: this._read.y });
    bindReadout(wrap, {
      g: { n, t0, step },
      at: (px) => (px < L - 12 || px > W - R + 12 ? null : Math.max(0, Math.min(n - 1, Math.floor(px - L)))),
      x: (i) => L + i + 0.5,
      show: (i) => {
        const q = nearest(i), at = x(q.t);
        cross.hidden = tip.hidden = false;
        cross.style.left = `${at}px`;
        tip.style.left = `${at > W / 2 ? Math.max(0, at - 208) : Math.min(W - 196, at + 12)}px`;
        const row = (a, b) => `<div><span>${a}</span><b>${b}</b></div>`;
        tip.innerHTML = `<small>${tDay.format(q.t)}, ${tTime.format(q.t)}</small>${row("Wasser im Raum", num(q.ah))}${row("Wasser draußen", num(q.ahOut))}${row("Feuchte Ecke", `${num(q.wall, n0)} %`)}${row("Raum", `${num(q.t_in)} °C`)}${row("Ecke", `${num(q.tWall)} °C`)}${row("Draußen", `${num(q.tOut)} °C`)}`;
        return true;
      },
      hide: () => { cross.hidden = tip.hidden = true; },
      tip,
    });
    if (this._table) {
      const every = Math.ceil(p.length / 48);
      this.shadowRoot.querySelector(".table").innerHTML = `<div class="scroll"><table><tr><th>Zeit</th><th>Raum g/m³</th><th>draußen</th><th>Ecke %</th><th>Raum °C</th></tr>${p.filter((_, i) => i % every === 0).reverse().map((q) => `<tr><td>${tDay.format(q.t)} ${tTime.format(q.t)}</td><td>${num(q.ah)}</td><td>${num(q.ahOut)}</td><td>${num(q.wall, n0)}</td><td>${num(q.t_in)}</td></tr>`).join("")}</table></div>`;
    }
  }

  /** Verlauf aus dem Zwischenspeicher; holt ihn neu, wenn er fehlt oder älter als 5 Minuten ist. */
  _history() {
    const key = `${this._room}/${this._hours}`, cache = (this._cache ??= new Map());
    const hit = cache.get(key);
    if (hit && (hit.pending || Date.now() - hit.at < 3e5)) return hit.data;
    const entry = { pending: true, data: hit?.data, at: 0 };
    cache.set(key, entry);
    Promise.resolve(this._source.history(this._room, this._hours))
      .catch((err) => ({ error: err?.message || "Der Verlauf lässt sich gerade nicht laden." }))
      .then((data) => {
        Object.assign(entry, { pending: false, data, at: Date.now() });
        if (key === `${this._room}/${this._hours}`) this._draw();
      });
    return entry.data;
  }

  /** Senkrechte Linien: alle 3–6 Stunden bzw. Mitternacht, so viele wie Platz haben. */
  _timeTicks(t0, t1, W) {
    const out = [], d = new Date(t0), room = Math.floor(W / 62);
    const hourly = this._hours <= 24, step = hourly ? (room >= 8 ? 3 : 6) : 24;
    const every = hourly ? 1 : Math.ceil(this._hours / 24 / room);
    d.setHours(0, 0, 0, 0);
    for (let i = 0; d <= t1; d.setHours(d.getHours() + step), i++) {
      if (d < t0 || i % every) continue;
      out.push([+d, hourly ? (d.getHours() ? `${d.getHours()} Uhr` : tDate.format(d)) : tDate.format(d)]);
    }
    return out;
  }
}
if (globalThis.customElements && !customElements.get("raumklima-panel")) customElements.define("raumklima-panel", RaumklimaPanel);
