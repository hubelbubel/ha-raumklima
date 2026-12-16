/**
 * Raumklima: Panel in der Seitenleiste. ES-Modul ohne Build-Schritt und ohne Abhängigkeiten.
 *
 * Das Panel rechnet nicht selbst, es zeigt nur. Home Assistant liefert über WebSocket
 *   raumklima/subscribe                 Lage aller Räume, draußen, Meldungen, Grenzwerte
 *   raumklima/history {room, hours}     Verlauf eines Raums
 * Die Vorschau (dev/preview.html) setzt statt `hass` ein `source` mit snapshot() und history().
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

/** „A, B und C“ */
export function joinNames(names) {
  return names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} und ${names.at(-1)}`;
}

/** Räume, die jetzt gelüftet werden sollen, dringendste zuerst. */
export function sortRooms(rooms) {
  return [...rooms].sort((a, b) => LEVELS[b.level].rank - LEVELS[a.level].rank || b.wall - a.wall);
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
  --ink: var(--primary-text-color, #1c1c1c); --ink-2: var(--secondary-text-color, #6b6b6b);
  --plane: var(--primary-background-color, #fafafa); --surface: var(--card-background-color, #fff);
  --rule: var(--divider-color, rgba(0,0,0,.12)); --radius: var(--ha-card-border-radius, 12px);
  --room: #2a78d6; --corner: #eb6834;
  --good: #0a8f1d; --warning: #fbb315; --serious: #f18a59; --critical: #dc3c3d;
  --h0: #eef3f9; --h1: #b6d5f8; --h2: #6aabf1; --h3: #2370cd; --h4: #0e3d7e;
  display: block; min-height: 100vh; background: var(--plane); color: var(--ink);
  font: 15px/1.45 var(--ha-font-family-body, Roboto, system-ui, sans-serif); -webkit-font-smoothing: antialiased;
}
:host([dark]) { --room: #3987e5; --corner: #d95926; --good: #2fbf45; --critical: #ee6a6b;
  --h0: #24282d; --h1: #0f3a70; --h2: #1b64be; --h3: #519ced; --h4: #b6d5f8; }
* { box-sizing: border-box; }
button { font: inherit; color: inherit; }
:focus-visible { outline: 2px solid var(--room); outline-offset: 2px; }
.bar { position: sticky; top: 0; z-index: 5; display: flex; align-items: center; min-height: var(--header-height, 56px);
  padding: 0 12px; background: var(--app-header-background-color, var(--surface)); color: var(--app-header-text-color, var(--ink)); border-bottom: 1px solid var(--rule); }
.bar .menu { font-size: 20px; line-height: 1; }
.bar h1 { flex: 1; margin: 0 8px; font-size: 20px; font-weight: 400; }
.bar button, .bar a { padding: 10px; border: 0; border-radius: 6px; background: none; color: inherit; font-size: 14px; text-decoration: none; cursor: pointer; }
main { max-width: 1140px; margin: 0 auto; padding: 24px 24px 64px; }
section { margin-top: 36px; }
h2 { margin: 0 0 14px; font-size: 16px; font-weight: 500; }
.headline { margin: 4px 0 10px; max-width: 20em; font-size: 32px; line-height: 1.18; font-weight: 400; letter-spacing: -.012em; text-wrap: balance; }
.reason { margin: 0; max-width: 38em; color: var(--ink-2); font-size: 16px; }
.facts { display: flex; flex-wrap: wrap; gap: 16px 44px; margin: 24px 0 0; padding: 16px 0; border: solid var(--rule); border-width: 1px 0; }
.facts dt { color: var(--ink-2); font-size: 13px; }
.facts dd { margin: 2px 0 0; font-size: 24px; font-weight: 500; letter-spacing: -.01em; white-space: nowrap; }
small { color: var(--ink-2); font-size: 13px; font-weight: 400; letter-spacing: 0; }

.rooms { display: grid; grid-template-columns: repeat(auto-fill, minmax(320px, 1fr)); gap: 14px; }
.room { display: flex; flex-direction: column; gap: 12px; padding: 16px 18px; border: 1px solid var(--rule); border-radius: var(--radius); background: var(--surface); text-align: left; cursor: pointer; }
.room:hover { border-color: var(--ink-2); }
.room .top { display: flex; align-items: center; justify-content: space-between; gap: 10px; font-size: 17px; font-weight: 500; }
.room .vals { display: flex; gap: 22px; align-items: baseline; }
.room .vals b { font-size: 22px; font-weight: 500; letter-spacing: -.01em; }
.room .vals span { white-space: nowrap; }
.room p { margin: 0; color: var(--ink-2); font-size: 14px; }
.room p:empty { display: none; }
.age, .room .age { margin: 8px 0 0; color: var(--ink-2); font-size: 13px; }
.room .age { margin: 0; }
.pill { display: inline-flex; align-items: center; gap: 6px; padding: 4px 10px 4px 8px; border-radius: 99px; font-size: 13px; font-weight: 500; white-space: nowrap;
  background: color-mix(in srgb, var(--tone) 16%, transparent); color: var(--ink); }
.pill .ico { color: color-mix(in srgb, var(--tone) 80%, var(--ink)); }
.ico { width: 16px; height: 16px; flex: none; fill: none; stroke: currentColor; stroke-width: 1.6; stroke-linecap: round; stroke-linejoin: round; }
.good { --tone: var(--good); } .warning { --tone: var(--warning); } .serious { --tone: var(--serious); } .critical { --tone: var(--critical); } .neutral { --tone: var(--ink-2); }

.meter { font-size: 13px; color: var(--ink-2); }
.meter .cap { display: flex; justify-content: space-between; margin-bottom: 6px; }
.meter .cap b { color: var(--ink); font-weight: 500; }
.track { position: relative; height: 8px; border-radius: 4px; background: color-mix(in srgb, var(--ink) 10%, transparent); }
.track i { position: absolute; inset: 0 auto 0 0; border-radius: 4px; background: var(--tone); }
.track u { position: absolute; top: -3px; bottom: -3px; width: 2px; background: var(--ink); box-shadow: 0 0 0 1.5px var(--surface); }

.sheet { padding: 16px 18px; border: 1px solid var(--rule); border-radius: var(--radius); background: var(--surface); }
.heat { display: grid; gap: 3px; align-items: center; font-size: 12px; }
.heat .n { overflow: hidden; padding-right: 6px; font-size: 14px; text-overflow: ellipsis; white-space: nowrap; }
.heat .d { color: var(--ink-2); text-align: center; font-size: 11px; }
.heat button { height: 28px; padding: 0; border: 0; border-radius: 4px; font-size: 12px; font-variant-numeric: tabular-nums; cursor: pointer; }
.scale { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 14px; margin: 14px 0 0; color: var(--ink-2); font-size: 13px; }
.scale span { display: inline-flex; align-items: center; gap: 6px; }
.scale i { width: 14px; height: 14px; border-radius: 3px; }
.heat button.cnone { border: 1px dashed var(--rule); background: none; }
.c0 { background: var(--h0); color: var(--ink-2); } .c1 { background: var(--h1); color: #12304f; } .c2 { background: var(--h2); color: #0b2138; }
.c3 { background: var(--h3); color: #fff; } .c4 { background: var(--h4); color: #fff; }
:host([dark]) .c1, :host([dark]) .c2 { color: #fff; } :host([dark]) .c3, :host([dark]) .c4 { color: #0b2138; }

.log { margin: 0; padding: 0; list-style: none; }
.log li { display: grid; grid-template-columns: 92px 1fr; gap: 12px; padding: 12px 0; border-top: 1px solid var(--rule); }
.log time { color: var(--ink-2); font-size: 14px; }
.log b { font-weight: 500; } .log p { white-space: pre-line; margin: 2px 0 0; color: var(--ink-2); font-size: 14px; }
.how { max-width: 44em; color: var(--ink-2); font-size: 14px; } .how p { margin: 0 0 10px; }

.head { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px; margin-bottom: 6px; }
.head h2 { margin: 0; }
.seg { display: inline-flex; overflow: hidden; border: 1px solid var(--rule); border-radius: 8px; }
.seg button { padding: 8px 13px; border: 0; background: none; font-size: 14px; cursor: pointer; }
.seg button + button { border-left: 1px solid var(--rule); }
.seg [aria-pressed=true] { background: var(--ink); color: var(--plane); }
.plain { padding: 8px 13px; border: 1px solid var(--rule); border-radius: 8px; background: none; font-size: 14px; cursor: pointer; }
.title { display: flex; flex-wrap: wrap; gap: 3px 16px; align-items: baseline; margin: 18px 0 4px; color: var(--ink-2); font-size: 13px; }
.title b { color: var(--ink); font-size: 14px; font-weight: 500; }
.key { display: inline-flex; align-items: center; gap: 6px; }
.key i { width: 14px; border-top: 2px solid var(--k); } .key i.box { height: 12px; border: 0; background: color-mix(in srgb, var(--ink) 13%, transparent); }
.key i.dash { border-top: 2px dashed var(--critical); }
.plots { position: relative; touch-action: pan-y; }
.plots svg { display: block; width: 100%; overflow: visible; }
.grid { stroke: var(--rule); } .tick { fill: var(--ink-2); font-size: 11px; font-variant-numeric: tabular-nums; }
.line { fill: none; stroke-width: 2; stroke-linejoin: round; stroke-linecap: round; }
.ref { stroke: var(--ink-2); stroke-dasharray: 4 4; } .ref.hard { stroke: var(--critical); }
.band { fill: var(--ink); opacity: .13; }
.cross { position: absolute; top: 0; bottom: 20px; width: 1px; background: var(--ink); opacity: .5; pointer-events: none; }
.tip { position: absolute; top: 2px; z-index: 2; width: 196px; padding: 10px 12px; border: 1px solid var(--rule); border-radius: 8px; background: var(--surface); box-shadow: 0 6px 18px rgba(0,0,0,.14); font-size: 13px; pointer-events: none; }
.tip div { display: flex; justify-content: space-between; gap: 10px; } .tip b { font-weight: 500; font-variant-numeric: tabular-nums; }
[hidden] { display: none !important; }
.scroll { max-height: 420px; overflow: auto; margin-top: 12px; }
table { width: 100%; border-collapse: collapse; font-size: 13px; font-variant-numeric: tabular-nums; }
th, td { padding: 6px 8px; border-bottom: 1px solid var(--rule); text-align: right; } th { position: sticky; top: 0; background: var(--surface); color: var(--ink-2); font-weight: 400; } th:first-child, td:first-child { text-align: left; }
.days { display: grid; grid-template-columns: repeat(5, 1fr); gap: 4px; max-width: 420px; margin: 4px 0 10px; }
.days i { height: 10px; border-radius: 3px; background: color-mix(in srgb, var(--ink) 10%, transparent); }
.days i.on { background: var(--critical); } .days i.now { background: repeating-linear-gradient(135deg, var(--critical) 0 4px, transparent 4px 8px), color-mix(in srgb, var(--critical) 20%, transparent); }
@media (max-width: 600px) {
  main { padding: 18px 16px 48px; } .headline { font-size: 27px; } .rooms { grid-template-columns: minmax(0, 1fr); }
  .facts { gap: 14px 28px; } .facts dd { font-size: 21px; } .sheet { padding: 14px 12px; }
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
    const dark = Boolean(hass.themes?.darkMode);
    if (dark !== this.hasAttribute("dark")) this.toggleAttribute("dark", dark);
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

  /** Neue Werte: nicht unter dem Finger wegzeichnen. */
  _update() {
    const tip = this.shadowRoot.querySelector(".tip");
    if (tip && !tip.hidden) return;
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
    if (what === "back") { this._room = null; this.scrollIntoView(); }
    if (what === "menu") return void this.dispatchEvent(new Event("hass-toggle-menu", { bubbles: true, composed: true }));
    if (what === "range") this._hours = Number(arg);
    if (what === "table") this._table = !this._table;
    this._render();
  }

  _render() {
    if (!this._source) return;
    const room = this._snap?.rooms.find((r) => r.id === this._room);
    const back = '<button data-do="back" aria-label="Zurück zur Übersicht">‹ Räume</button>';
    const menu = this._narrow ? '<button class="menu" data-do="menu" aria-label="Menü">☰</button>' : "";
    const settings = this._hass && !this._hass.user?.is_admin ? "" : '<a href="/config/integrations/integration/raumklima">Einstellungen</a>';
    this.shadowRoot.innerHTML = `<style>${STYLE}</style>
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
      return `<h2 class="headline">Füge deinen ersten Raum hinzu.</h2>
        <p class="reason">Öffne oben „Einstellungen“ und wähle dort „Raum hinzufügen“. Du brauchst je Raum einen Sensor für Temperatur und Luftfeuchtigkeit.</p>`;
    }
    return this._overview();
  }

  _overview() {
    const { rooms, outdoor, log, limits, receivers } = this._snap;
    const list = sortRooms(rooms);
    const due = list.filter((r) => LEVELS[r.level].rank >= 3 && r.minutes);
    const top = [...due].sort((a, b) => b.ah - a.ah)[0];
    return `
      <h2 class="headline">${esc(headline(rooms))}</h2>
      <p class="reason">${top ? `Fenster ganz auf, etwa ${Math.max(...due.map((r) => r.minutes))} Minuten genügen. Draußen enthält die Luft ${num(outdoor.ah)} g Wasser pro m³, drinnen (${esc(top.name)}) ${num(top.ah)} g.` : list.some((r) => LEVELS[r.level].rank >= 3) ? "Draußen ist es gerade zu feucht zum Lüften." : "Im Moment muss kein Raum gelüftet werden."}</p>
      <dl class="facts">
        <div><dt>Draußen</dt><dd>${num(outdoor.t)} °C</dd></div>
        <div><dt>Feuchte draußen</dt><dd>${num(outdoor.rh, n0)} %</dd></div>
        <div><dt>Wasser in der Luft</dt><dd>${num(outdoor.ah)} <small>g/m³</small></dd></div>
      </dl>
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
      <span class="top">${esc(r.name)}${pill(r.level)}</span>
      <span class="vals"><span><b>${num(r.t)}</b> °C</span><span><b>${num(r.rh, n0)}</b> %</span><span><b>${num(r.ah)}</b> g/m³</span></span>
      ${this._meter(r)}${r.level === "gut" ? "" : `<p>${esc(r.advice)}</p>`}${this._age(r)}</button>`;
  }

  _heat(rooms) {
    const days = rooms[0].days;
    const cls = (h) => (h === null ? "none" : h < 0.5 ? 0 : h < 6 ? 1 : h < 12 ? 2 : h < 18 ? 3 : 4);
    const old = (i) => (i < days.length - 7 ? "old" : "");
    const narrow = (this._width || innerWidth) <= 600;
    const cols = narrow ? 7 : days.length;
    return `<div class="sheet"><div class="heat" style="grid-template-columns:${narrow ? "94px" : "140px"} repeat(${cols},minmax(0,1fr))">
      <span></span>${days.map((d, i) => `<span class="d ${old(i)}">${i === days.length - 1 ? "heute" : tDate.format(d.t)}</span>`).join("")}
      ${rooms.map((r) => `<span class="n">${esc(r.name)}</span>${r.days.map((d, i) => `<button class="c${cls(d.h)} ${old(i)}" data-do="room" data-arg="${esc(r.id)}" title="${esc(r.name)}, ${tDay.format(d.t)}: ${d.h === null ? "keine Werte" : `${num(d.h, n0)} Stunden über 80 %`}" aria-label="${esc(r.name)}, ${tDay.format(d.t)}: ${d.h === null ? "keine Werte" : `${num(d.h, n0)} Stunden`}">${d.h === null || d.h < 0.5 ? "" : num(d.h, n0)}</button>`).join("")}`).join("")}
      </div><p class="scale"><span><i class="c0"></i>keine</span><span><i class="c1"></i>unter 6 h</span><span><i class="c2"></i>6–12 h</span><span><i class="c3"></i>12–18 h</span><span><i class="c4"></i>ab 18 h</span><span>über 80 % in der Ecke. Ab 12 h zählt der Tag.</span></p></div>`;
  }

  _roomPage(r) {
    const full = r.streak, today = r.days.at(-1).h ?? 0, mold = r.level.startsWith("schimmel");
    const bars = [0, 1, 2, 3, 4].map((i) => `<i class="${i < full ? "on" : i === full && today >= 0.5 && today < 12 ? "now" : ""}"></i>`).join("");
    const strip = full || mold ? `<section><h2>Schimmel: ${full >= 5 ? "Bedingungen erreicht" : `${full} von 5 kritischen Tagen in Folge`}</h2><div class="days" aria-hidden="true">${bars}</div><p class="reason" style="font-size:14px">Ein Tag zählt, wenn die Ecke 12 Stunden über 80 % liegt. ${today >= 0.5 && today < 12 ? "Schraffiert ist heute. " : ""}Ein Tag darunter setzt die Zählung zurück.</p></section>` : "";
    const seg = RANGES.map(([h, t]) => `<button data-do="range" data-arg="${h}" aria-pressed="${h === this._hours}">${t}</button>`).join("");
    return `${pill(r.level)}
      <h2 class="headline" style="margin-top:12px">${esc(r.headline)}</h2><p class="reason">${esc(r.why)}</p>${this._age(r)}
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
      <div class="title"><b>Wasser in der Luft, g/m³</b>${key("--room", "Raum")}${key("--ink-2", "draußen")}${bands ? '<span class="key"><i class="box"></i>gelüftet (geschätzt)</span>' : ""}</div>
      ${plot(150, [["ahOut", "--ink-2"], ["ah", "--room"]], { bands, lo: 0 })}
      <div class="title"><b>Feuchte in der kältesten Ecke, %</b><span class="key"><i class="dash"></i>Schimmelgrenze ${this._snap.limits.wallMold} %</span></div>
      ${plot(150, [["wall", "--corner"]], { refs: [[this._snap.limits.wallMold, "hard"]], lo: Math.min(50, ...p.map((q) => q.wall)), hi: 99 })}
      <div class="title"><b>Temperatur, °C</b>${key("--room", "Raum")}${key("--corner", "kälteste Ecke")}${key("--ink-2", "draußen")}</div>
      ${plot(130, [["tOut", "--ink-2"], ["tWall", "--corner"], ["t_in", "--room"]], { axis: true })}
      <div class="cross" hidden></div><div class="tip" hidden></div></div>`;
    const wrap = box.firstElementChild, cross = wrap.querySelector(".cross"), tip = wrap.querySelector(".tip");
    const move = (e) => {
      const px = e.clientX - wrap.getBoundingClientRect().left;
      const want = t0 + ((px - L) / (W - L - R)) * (t1 - t0);
      const q = p.reduce((a, b) => (Math.abs(b.t - want) < Math.abs(a.t - want) ? b : a)), at = x(q.t);
      cross.hidden = tip.hidden = false;
      cross.style.left = `${at}px`;
      tip.style.left = `${at > W / 2 ? Math.max(0, at - 208) : Math.min(W - 196, at + 12)}px`;
      const row = (a, b) => `<div><span>${a}</span><b>${b}</b></div>`;
      tip.innerHTML = `<small>${tDay.format(q.t)}, ${tTime.format(q.t)}</small>${row("Wasser im Raum", num(q.ah))}${row("Wasser draußen", num(q.ahOut))}${row("Feuchte Ecke", `${num(q.wall, n0)} %`)}${row("Raum", `${num(q.t_in)} °C`)}${row("Ecke", `${num(q.tWall)} °C`)}${row("Draußen", `${num(q.tOut)} °C`)}`;
    };
    wrap.addEventListener("pointermove", move);
    wrap.addEventListener("pointerdown", move);
    wrap.addEventListener("pointerleave", () => { cross.hidden = tip.hidden = true; });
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
