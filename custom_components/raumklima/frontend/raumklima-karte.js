/*
 * Raumklima – Karte für Dashboards von Home Assistant, ohne Build-Schritt.
 *
 * custom:raumklima-raeume-card: je Raum zwei Kacheln (Temperatur, Feuchte) im Aussehen der normalen
 * Entitäts-Karte. Räume, in denen etwas zu tun ist, stehen oben und sind farbig.
 *
 * Home Assistant lädt diese Datei auf jeder Seite (add_extra_js_url), deshalb steht sie für sich und
 * bleibt klein. Farben und Abstände kommen vom Design des Dashboards, nicht von „Anthrazit & Gold“.
 */

const CARD = "raumklima-raeume-card";
const NEU_VERSUCHEN_MS = 5000;

/** Stufen, in denen etwas zu tun ist. Rang und Name wie `LEVELS` im Panel, ein Test vergleicht sie. */
export const HINWEISE = {
  schimmelgefahr: { rank: 6, label: "Schimmelgefahr", ton: "rot", icon: "mdi:alert" },
  schimmel_droht: { rank: 5, label: "Schimmel droht", ton: "rot", icon: "mdi:alert" },
  feucht: { rank: 4, label: "Zu feucht", ton: "orange", icon: "mdi:water-alert" },
  lueften: { rank: 3, label: "Lüften", ton: "gelb", icon: "mdi:window-open-variant" },
};

const rang = (raum) => HINWEISE[raum.level]?.rank ?? 0;
const zahl = new Intl.NumberFormat("de-DE", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const wert = (v) => (Number.isFinite(v) ? zahl.format(v) : "–");
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** Einstellungen der Karte mit Standardwerten. Ohne gewählte Räume zeigt sie alle. */
export function kartenConfig(config) {
  const raeume = config?.raeume;
  return {
    raeume: Array.isArray(raeume) ? raeume.map(String) : [],
    lueftenOben: config?.lueften_oben !== false,
    draussen: config?.draussen !== false,
  };
}

/** Räume in der Reihenfolge der Karte: gewählte Reihenfolge, auf Wunsch die dringendsten zuerst. */
export function auswahl(raeume, conf) {
  const gewaehlt = conf.raeume.length
    ? conf.raeume.map((id) => raeume.find((r) => r.id === id || r.name === id)).filter(Boolean)
    : [...raeume];
  // sort ist stabil: Räume ohne Hinweis behalten ihren Platz
  return conf.lueftenOben ? gewaehlt.sort((a, b) => rang(b) - rang(a)) : gewaehlt;
}

/** Hinweis eines Raums: { text, dauer, ton, icon }, null ohne Hinweis. Ohne Ton bleibt die Kachel normal. */
export function hinweis(raum) {
  const h = HINWEISE[raum.level];
  if (h) {
    const dauer = raum.minutes ? `${raum.minutes} Min. lüften` : "";
    // Beim reinen Lüften sagt die Dauer schon alles
    return raum.level === "lueften" && dauer
      ? { text: dauer, dauer: "", ton: h.ton, icon: h.icon }
      : { text: h.label, dauer, ton: h.ton, icon: h.icon };
  }
  if (!Number.isFinite(raum.t) && !Number.isFinite(raum.rh)) return { text: "Keine Daten", dauer: "", ton: "", icon: "" };
  if (raum.valueFrom) return { text: "Alter Wert", dauer: "", ton: "", icon: "" };
  return null;
}

function kachel({ name, klasse = "name", icon, zahlwert, einheit, entity, hin, dauer = "", art, titel }) {
  return `<ha-card class="${hin?.ton ?? ""}" tabindex="0" role="button" data-entity="${esc(entity ?? "")}"
      aria-label="${esc(`${titel} ${art}: ${wert(zahlwert)} ${einheit}${hin ? `, ${hin.text}` : ""}`)}">
    <div class="kopf"><span class="${klasse}">${esc(name)}</span><ha-icon icon="${icon}"></ha-icon></div>
    <div class="info"><span class="wert">${wert(zahlwert)}</span><span class="einheit">${einheit}</span>${dauer ? `<span class="dauer">${esc(dauer)}</span>` : ""}</div>
  </ha-card>`;
}

/** Die beiden Kacheln eines Raums; rechts oben ist Platz für den Hinweis. */
export function paar(raum) {
  const hin = hinweis(raum);
  return (
    kachel({ name: raum.name, titel: raum.name, art: "Temperatur", icon: "mdi:thermometer", zahlwert: raum.t, einheit: "°C", entity: raum.entities?.t, hin }) +
    kachel({ name: hin?.text ?? "", klasse: "name hinweis", titel: raum.name, art: "Feuchte", icon: hin?.icon || "mdi:water-percent", zahlwert: raum.rh, einheit: "%", entity: raum.entities?.rh, hin, dauer: hin?.dauer })
  );
}

/** Inhalt der Karte aus der Lage, wie sie die Integration schickt. */
export function inhalt(lage, conf) {
  const raeume = auswahl(lage.rooms, conf);
  const teile = raeume.map(paar);
  if (conf.draussen) teile.push(paar({ ...lage.outdoor, name: "Draußen", level: "" }));
  if (!teile.length) return '<ha-card class="text">Keine Räume gefunden. Bitte in den Einstellungen der Karte wählen.</ha-card>';
  return teile.join("");
}

/** Felder des Editors; raeume: [{ id, name }] oder null, wenn die Integration nicht antwortet. */
export function formular(raeume) {
  const labels = { raeume: "Räume", lueften_oben: "Räume zum Lüften nach oben", draussen: "Draußen anzeigen" };
  const helfer = {
    raeume: raeume ? "Leer: alle Räume. Die Reihenfolge lässt sich durch Ziehen ändern." : "Raumklima antwortet gerade nicht.",
    lueften_oben: "Aus: Die Reihenfolge bleibt fest, der farbige Hinweis erscheint trotzdem.",
  };
  const options = (raeume ?? []).map((r) => ({ value: r.id, label: r.name }));
  return {
    schema: [
      { name: "raeume", selector: { select: { multiple: true, reorder: true, mode: "dropdown", options } } },
      { name: "lueften_oben", default: true, selector: { boolean: {} } },
      { name: "draussen", default: true, selector: { boolean: {} } },
    ],
    computeLabel: (feld) => labels[feld.name],
    computeHelper: (feld) => helfer[feld.name],
  };
}

/** Holt die Räume einmal für den Editor. */
async function raeumeHolen() {
  const verbindung = document.querySelector("home-assistant")?.hass?.connection;
  if (!verbindung) return null;
  let stop;
  try {
    return await new Promise((fertig, fehler) => {
      setTimeout(() => fertig(null), 3000);
      stop = verbindung.subscribeMessage((lage) => fertig(lage.rooms), { type: "raumklima/subscribe" });
      stop.catch(fehler);
    });
  } catch {
    return null;
  } finally {
    stop?.then((ende) => ende()).catch(() => {});
  }
}

// Maße wie bei der Entitäts-Karte von Home Assistant (hui-entity-card)
const STYLE = `
:host { display: block; }
.raster { display: grid; grid-template-columns: repeat(auto-fit, minmax(max(130px, 40%), 1fr));
  gap: var(--ha-section-grid-row-gap, 8px) var(--ha-section-grid-column-gap, 8px); }
ha-card { box-sizing: border-box; min-width: 0; cursor: pointer; outline: none; }
ha-card:focus-visible { box-shadow: 0 0 0 2px var(--primary-color); }
ha-card.text { grid-column: 1 / -1; padding: 16px; cursor: default; color: var(--secondary-text-color); }
.kopf { display: flex; justify-content: space-between; gap: 8px; padding: 8px 16px 0; line-height: 40px; }
.name { overflow: hidden; color: var(--secondary-text-color); font-size: var(--ha-font-size-l, 16px);
  font-weight: var(--ha-font-weight-medium, 500); text-overflow: ellipsis; white-space: nowrap; }
ha-icon { flex: none; color: var(--state-icon-color); }
.info { display: flex; align-items: baseline; margin-top: -4px; padding: 0 16px 16px; line-height: var(--ha-line-height-condensed, 1.2); white-space: nowrap; }
.wert { margin-right: 4px; font-size: var(--ha-font-size-3xl, 28px); }
.einheit { color: var(--secondary-text-color); font-size: var(--ha-font-size-l, 16px); }
.dauer { flex: 1; min-width: 0; max-height: 2.4em; margin: -4px 0 -4px 8px; align-self: center; font-size: 13px; font-weight: 500; text-align: right; white-space: normal; }
/* Schmale Kacheln: lieber der ganze Hinweis als das Zeichen, die Farbe bleibt */
ha-card { container-type: inline-size; }
@container (max-width: 180px) { :is(.gelb, .orange, .rot) .hinweis + ha-icon { display: none; } }
.gelb { --ton: var(--warning-color, #ffa600); }
.orange { --ton: var(--deep-orange-color, #ff6f22); }
.rot { --ton: var(--error-color, #db4437); }
.gelb, .orange, .rot { border-color: var(--ton); background: color-mix(in srgb, var(--ton) 14%, var(--ha-card-background, var(--card-background-color, #fff))); }
.gelb .name, .orange .name, .rot .name { color: var(--primary-text-color); }
.gelb ha-icon, .orange ha-icon, .rot ha-icon { color: var(--ton); }
`;

function karte() {
  return class RaumklimaRaeumeCard extends HTMLElement {
    static getStubConfig() {
      return {};
    }

    static async getConfigForm() {
      return formular(await raeumeHolen());
    }

    constructor() {
      super();
      this._conf = kartenConfig(null);
      this.attachShadow({ mode: "open" }).innerHTML = `<style>${STYLE}</style><div class="raster"></div>`;
      this._raster = this.shadowRoot.querySelector(".raster");
      this._raster.addEventListener("click", (e) => this._oeffnen(e));
      this._raster.addEventListener("keydown", (e) => {
        if (e.key !== "Enter" && e.key !== " ") return;
        e.preventDefault();
        this._oeffnen(e);
      });
    }

    setConfig(config) {
      this._conf = kartenConfig(config);
      this._zeigen();
    }

    /** Home Assistant setzt `hass` bei jeder Änderung; abonniert wird nur einmal je Verbindung. */
    set hass(hass) {
      const neu = this._hass?.connection !== hass.connection;
      this._hass = hass;
      if (neu && this.isConnected) this._abonnieren();
    }

    connectedCallback() {
      if (this._hass) this._abonnieren();
    }

    disconnectedCallback() {
      this._abmelden();
    }

    async _abonnieren() {
      this._abmelden();
      const lauf = (this._lauf = {});
      try {
        const stop = await this._hass.connection.subscribeMessage((lage) => {
          this._lage = lage;
          this._fehler = null;
          this._zeigen();
        }, { type: "raumklima/subscribe" });
        if (this._lauf === lauf) this._stop = stop;
        else stop();
      } catch (err) {
        if (this._lauf !== lauf) return;
        this._fehler = err?.message || "Keine Verbindung zu Raumklima.";
        this._zeigen();
        // Beim Neuladen der Integration ist sie kurz weg
        this._neu = setTimeout(() => this._abonnieren(), NEU_VERSUCHEN_MS);
      }
    }

    _abmelden() {
      clearTimeout(this._neu);
      this._lauf = null;
      this._stop?.();
      this._stop = null;
    }

    _zeigen() {
      const html = this._fehler
        ? `<ha-card class="text">${esc(this._fehler)}</ha-card>`
        : this._lage ? inhalt(this._lage, this._conf) : "";
      // Nur bei echten Änderungen, sonst ginge der Fokus jede Minute verloren
      if (html === this._html) return;
      this._html = html;
      this._raster.innerHTML = html;
    }

    /** Tippen öffnet den Sensor mit seinem Verlauf, wie bei der normalen Karte. */
    _oeffnen(e) {
      const entityId = e.target.closest("ha-card")?.dataset.entity;
      if (entityId) this.dispatchEvent(new CustomEvent("hass-more-info", { detail: { entityId }, bubbles: true, composed: true }));
    }

    getCardSize() {
      return 2 * Math.max(1, this._lage ? auswahl(this._lage.rooms, this._conf).length + Number(this._conf.draussen) : 4);
    }

    getGridOptions() {
      return { columns: 12, min_columns: 6, rows: "auto" };
    }
  };
}

/**
 * Erst anmelden, wenn das Frontend steht: Es ersetzt beim Start window.customElements,
 * vorher angemeldete Elemente gehen verloren.
 */
function anmelden(gewartet = 0) {
  if (!customElements.get("home-assistant") && gewartet < 30000) {
    setTimeout(() => anmelden(gewartet + 100), 100);
    return;
  }
  if (!customElements.get(CARD)) customElements.define(CARD, karte());
}

if (typeof window !== "undefined") {
  window.customCards = window.customCards || [];
  if (!window.customCards.some((c) => c.type === CARD)) {
    window.customCards.push({
      type: CARD,
      name: "Raumklima: Räume",
      description: "Temperatur und Feuchte je Raum, Räume zum Lüften farbig und oben",
      preview: true,
      documentationURL: "https://github.com/hubelbubel/ha-raumklima",
    });
    anmelden();
  }
}
