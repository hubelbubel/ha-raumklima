/** Simulierte Räume für die Vorschau: Feuchtebilanz in 5-Minuten-Schritten über 31 Tage. Alle Werte erfunden. */
const es = (t) => 6.112 * Math.exp((17.62 * t) / (243.12 + t));
const sat = (t) => (216.7 * es(t)) / (273.15 + t);
const LIMITS = { wallAir: 75, rhAir: 60, wallMold: 80, diff: 1.5 };
const DAY = 864e5, STEP = 3e5, F = 0.8;
const NOW = +new Date(2026, 11, 16, 9, 40);
const ROOMS = [
  // Temperatur, Grundfeuchte, Quellen [von, bis, g/m³h], Lüftungen [Uhrzeit], ab so vielen Tagen vor heute nicht mehr gelüftet
  { id: "schlafzimmer", name: "Schlafzimmer", t: 17.6, base: 1.06, src: [[22, 24, 0.7], [0, 6.5, 0.7]], air: [6.8, 13, 17, 21], stop: 4.3 },
  { id: "bad", name: "Bad", t: 22.4, base: 0.75, src: [[6.5, 7, 9], [8.9, 9.3, 14], [19.5, 20, 9]], air: [7.1, 20.2] },
  { id: "kinderzimmer", name: "Kinderzimmer", t: 20.4, base: 0.7, src: [[19, 24, 1], [0, 6.8, 1]], air: [7, 18.5] },
  { id: "kueche", name: "Küche", t: 20.8, base: 0.6, src: [[12, 12.7, 5], [18, 18.8, 6]], air: [12.9, 19] },
  { id: "wohnzimmer", name: "Wohnzimmer", t: 21.3, base: 0.75, src: [[18, 22.5, 0.8]], air: [8, 22.5] },
  { id: "buero", name: "Büro", t: 20.9, base: 0.5, src: [[8, 16, 0.7]], air: [10, 16] },
];
const t0 = NOW - 31 * DAY, N = Math.round((NOW - t0) / STEP) + 1;
const out = [];
let slow;
for (let i = 0; i < N; i++) {
  const t = t0 + i * STEP, d = new Date(t), h = d.getHours() + d.getMinutes() / 60, x = i / N;
  const front = 7.5 - 5 * Math.min(1, Math.max(0, (x - 0.78) / 0.08)) + 2 * Math.sin(x * 21);
  const tOut = front + 1.9 * Math.cos(((h - 14.5) / 24) * 2 * Math.PI);
  slow = slow === undefined ? tOut : slow + (tOut - slow) / 144;
  const rh = 85 - 8 * Math.cos(((h - 14.5) / 24) * 2 * Math.PI) + 4 * Math.sin(x * 33);
  out.push({ t, h, tOut, slow, rhOut: rh, ahOut: (rh / 100) * sat(tOut) });
}
const data = {};
for (const r of ROOMS) {
  let w = out[0].ahOut + 3, buf = w, cool = 0;
  const points = [], airings = [];
  for (const o of out) {
    const before = (NOW - o.t) / DAY;
    const open = !(r.stop && before < r.stop) && r.air.some((a) => o.h >= a && o.h < a + 0.17 && (Math.floor(before) * 7 + Math.round(a)) % 9 !== 0);
    const prod = r.base + r.src.reduce((s, [a, b, g]) => s + (o.h >= a && o.h < b ? g : 0), 0);
    const dt = 1 / 12, n = open ? 7 : 0.22;
    w += (prod - n * (w - o.ahOut) - 1.1 * (w - buf)) * dt;
    buf += 0.16 * (w - buf) * dt;
    cool = open ? Math.min(2.2, cool + 0.9) : cool * 0.8;
    const t_in = r.t - cool + 0.3 * Math.sin((o.h / 24) * 2 * Math.PI - 2);
    w = Math.min(w, 0.92 * sat(t_in));
    const tWall = o.slow + F * (t_in + cool - o.slow);
    points.push({ t: o.t, ah: w, ahOut: o.ahOut, t_in, tOut: o.tOut, tWall, wall: Math.min(100, (100 * w) / sat(tWall)), rh: (100 * w) / sat(t_in) });
    if (open) { if (airings.at(-1)?.t1 === o.t) airings.at(-1).t1 += STEP; else airings.push({ t0: o.t, t1: o.t + STEP }); }
  }
  data[r.id] = { points, airings };
}
const f1 = (v) => v.toLocaleString("de-DE", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
function state(r) {
  const { points, airings } = data[r.id], q = points.at(-1), today = new Date(NOW).setHours(0, 0, 0, 0), days = [];
  for (let k = 13; k >= 0; k--) {
    const a = new Date(today); a.setDate(a.getDate() - k);
    const b = new Date(a); b.setDate(b.getDate() + 1);
    days.push({ t: +a, h: points.filter((p) => p.t >= a && p.t < b && p.wall > 80).length / 12 });
  }
  let streak = 0;
  for (let i = 12; i >= 0 && days[i].h >= 12; i--) streak++;
  const diff = q.ah - q.ahOut, helps = diff >= LIMITS.diff;
  const level = streak >= 5 ? "schimmelgefahr" : streak >= 2 ? "schimmel_droht" : days[13].h >= 3 ? "feucht" : helps && (q.wall >= 75 || q.rh >= 60) ? "lueften" : q.rh < 40 ? "trocken" : "gut";
  const drier = `Draußen ist es ${f1(diff)} g/m³ trockener.`;
  const text = {
    schimmelgefahr: ["Ecken und Möbelrückseiten kontrollieren.", `Seit ${streak} Tagen zu feucht.`],
    schimmel_droht: ["Hier droht bald Schimmel.", `Seit ${streak} Tagen zu feucht. Geht das so weiter, kann in ${5 - streak} Tagen Schimmel entstehen. Jetzt etwa 5 Minuten lüften.`],
    feucht: ["Heute noch lüften.", `Die Ecke ist seit Stunden zu feucht. Etwa 5 Minuten lüften. ${drier}`],
    lueften: ["Jetzt etwa 5 Minuten lüften.", `Etwa 5 Minuten lüften. ${drier}`, drier],
    trocken: ["Die Luft ist trocken.", "Im Moment nicht extra lüften."],
    gut: ["Hier ist alles gut.", "Kein Lüften nötig."],
  }[level];
  return { id: r.id, name: r.name, t: q.t_in, rh: q.rh, ah: q.ah, wall: q.wall, tWall: q.tWall, level, days, streak,
    headline: text[0], advice: text[1], why: text[2] || text[1], minutes: LEVEL_AIR.includes(level) ? 5 : 0, lastAiring: airings.at(-1)?.t0 ?? null, valueFrom: r.id === "buero" ? NOW - 20 * 36e5 : null };
}
const LEVEL_AIR = ["lueften", "feucht", "schimmel_droht", "schimmelgefahr"];
const rooms = ROOMS.map(state);
const o = out.at(-1), at = (k, h, m) => +new Date(2026, 11, 16 - k, h, m);
export const demo = {
  now: NOW,
  snapshot: () => ({
    rooms, receivers: true, limits: LIMITS, outdoor: { t: o.tOut, rh: o.rhOut, ah: o.ahOut },
    log: [
      { t: at(0, 9, 20), title: "Bad lüften, etwa 5 Minuten", text: "Draußen ist es deutlich trockener." },
      { t: at(0, 7, 30), title: "Schlafzimmer: Hier droht bald Schimmel", text: "Seit 2 Tagen zu feucht. Geht das so weiter, kann in 3 Tagen Schimmel entstehen." },
      { t: at(1, 7, 30), title: "Schlafzimmer heute noch lüften", text: "Die kälteste Ecke ist seit Stunden über 80 %." },
    ],
  }),
  history(id, hours) {
    const k = { 24: 1, 168: 6, 720: 24 }[hours], all = data[id], from = NOW - hours * 36e5;
    const pts = all.points.filter((p) => p.t >= from), mean = [];
    for (let i = 0; i < pts.length; i += k) {
      const part = pts.slice(i, i + k), m = { t: part[0].t };
      for (const key of Object.keys(part[0])) if (key !== "t") m[key] = part.reduce((s, p) => s + p[key], 0) / part.length;
      mean.push(m);
    }
    return { points: mean, airings: all.airings.map((a) => a.t0).filter((t) => t >= from) };
  },
};
