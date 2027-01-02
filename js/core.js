// Gedeelde logica: meetpunten, schaal, berekening, herkenning, gezicht vervagen, export.
import { detectMarker, MARKER_CM } from './marker.js';

export const VIEWS = {
  front: { naam: 'Voorkant', pts: ['bb', 'h2', 'sl', 'sr', 'el', 'wr', 'cl', 'cr'] },
  back:  { naam: 'Rugzijde', pts: ['nk', 'sl', 'sr', 'el', 'wr', 'ul', 'ur'] },
  side:  { naam: 'Zijkant', pts: ['cf', 'cb'] },
  diag:  { naam: 'Schuin voor', pts: ['dl', 'dr'], optioneel: true }
};
export const ORDER = ['front', 'back', 'side', 'diag'];
export const SCALE_PTS = { height: ['h1', 'h2'], obj: ['o1', 'o2'], marker: [] };

const C = { tape: '#f5c400', red: '#e0313b', blue: '#2f7bff', grey: '#9a9a9a', green: '#1faa59', violet: '#9b4dff' };
export const DEFS = {
  h1: { n: 'Kruin', c: C.tape }, h2: { n: 'Voetzool / grond', c: C.tape }, bb: { n: 'Borstbeen', c: C.violet },
  o1: { n: 'A4 hoek', c: C.tape }, o2: { n: 'A4 hoek', c: C.tape },
  sl: { n: 'Schouder', c: C.red }, sr: { n: 'Schouder', c: C.red },
  el: { n: 'Elleboog', c: C.red }, wr: { n: 'Polsknobbel', c: C.red }, nk: { n: 'Nekwervel', c: C.red },
  cl: { n: 'Borst links', c: C.blue }, cr: { n: 'Borst rechts', c: C.blue },
  ul: { n: 'Rug links', c: C.blue }, ur: { n: 'Rug rechts', c: C.blue },
  cf: { n: 'Borst voor', c: C.blue }, cb: { n: 'Rug', c: C.blue },
  dl: { n: 'Borst links', c: C.blue }, dr: { n: 'Borst rechts', c: C.blue },
  gz: { n: 'Gezicht', c: C.grey },
  m_a1: { n: 'Merk as 1', c: C.tape }, m_b1: { n: 'Merk as 1', c: C.tape },
  m_a2: { n: 'Merk as 2', c: C.tape }, m_b2: { n: 'Merk as 2', c: C.tape }, m_x: { n: 'Merk midden', c: C.tape }
};

export const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
export const fmt = (x, d = 1) => (isFinite(x) ? x.toFixed(d).replace('.', ',') : '–');

export function newView(key, W, H) {
  const p = (x, y) => ({ x: x * W, y: y * H });
  const all = {
    bb: p(.5, .22), nk: p(.5, .2), sl: p(.39, .22), sr: p(.61, .22), el: p(.75, .32), wr: p(.86, .4),
    cl: p(.4, .3), cr: p(.6, .3), ul: p(.4, .3), ur: p(.6, .3), cf: p(.44, .3), cb: p(.56, .3), dl: p(.42, .3), dr: p(.58, .3)
  };
  const P = { h1: p(.5, .04), h2: p(.5, .96), o1: p(.42, .45), o2: p(.58, .45) };
  for (const k of VIEWS[key].pts) if (all[k]) P[k] = all[k];
  return { key, W, H, method: 'height', P, marker: null, lm: null, face: { on: key !== 'back', cx: W / 2, cy: H * .1, rx: W * .05, ry: W * .065, size: 1 }, base: null };
}

// cm per pixel volgens een bepaalde methode (of NaN als die niet kan)
export function scaleBy(v, method, known) {
  const P = v.P;
  if (method === 'height') return known.height / Math.abs(P.h1.y - P.h2.y);
  if (method === 'obj') return known.obj / dist(P.o1, P.o2);
  if (method === 'marker') return v.marker ? (known.marker || MARKER_CM) / Math.max(...v.marker.axes) : NaN;
  return NaN;
}
export const scaleOf = (v, known) => scaleBy(v, v.method, known);

// Na het verschuiven van merktekenpunten: assen en verhouding opnieuw berekenen.
export function updateMarker(v) {
  const M = v.marker.pts;
  const L1 = dist(M.a1, M.b1), L2 = dist(M.a2, M.b2);
  v.marker.axes = [L1, L2]; v.marker.ratio = Math.min(L1, L2) / Math.max(L1, L2);
  // buitenhoeken volgen het midden en de assen (alleen voor de tekening)
  M.oa = { x: M.a1.x + M.a2.x - M.x.x, y: M.a1.y + M.a2.y - M.x.y };
  M.ob = { x: M.b1.x + M.b2.x - M.x.x, y: M.b1.y + M.b2.y - M.x.y };
}
// Merkteken met de hand aanwijzen: begint midden op de foto.
export function manualMarker(v) {
  const c = { x: v.W / 2, y: v.H / 2 }, d = v.W * .06;
  v.marker = { pts: { x: c, a1: { x: c.x - d, y: c.y }, b1: { x: c.x + d, y: c.y }, a2: { x: c.x, y: c.y - d }, b2: { x: c.x, y: c.y + d } }, manual: true };
  updateMarker(v); v.markerTried = true; v.method = 'marker';
}

// Controle: verschil tussen schaal uit lichaamslengte en uit het merkteken (in %), of null.
export function scaleCheck(v, known) {
  if (!v.marker || !v.heightOk) return null;
  const a = scaleBy(v, 'height', known), b = scaleBy(v, 'marker', known);
  return (b / a - 1) * 100;
}

function armOf(v, known) {
  const P = v.P, s = scaleOf(v, known);
  const sh = dist(P.el, P.sl) < dist(P.el, P.sr) ? P.sl : P.sr;
  const upper = dist(sh, P.el) * s, fore = dist(P.el, P.wr) * s;
  return { s, sh, upper, fore, arm: upper + fore, shoulder: dist(P.sl, P.sr) * s };
}

// Alle maten in cm. views: {front, back, side, diag}, elk null als er geen foto is.
export function measures(views, known) {
  const F = views.front, B = views.back, S = views.side, D = views.diag;
  const f = F ? armOf(F, known) : null, k = B ? armOf(B, known) : null;
  // dezelfde arm op voor- en rugfoto: gemiddelde, zodat elke aanpassing meetelt
  const avg = key => f && k ? (f[key] + k[key]) / 2 : f ? f[key] : k ? k[key] : NaN;
  const use = f || k ? { shoulder: avg('shoulder'), arm: avg('arm'), upper: avg('upper'), fore: avg('fore') } : null;
  const cwF = F ? dist(F.P.cl, F.P.cr) * f.s : NaN;
  const cwB = B ? dist(B.P.ul, B.P.ur) * k.s : NaN;
  const cw = F && B ? (cwF + cwB) / 2 : F ? cwF : cwB;
  const cd = S ? dist(S.P.cf, S.P.cb) * scaleOf(S, known) : cw * 0.72;
  const w45 = D ? dist(D.P.dl, D.P.dr) * scaleOf(D, known) : NaN;
  const hoek = diagAngle(views, known);
  let chest, methode;
  if (S && D && isFinite(w45)) {
    // Formule van Cauchy: omtrek = integraal van de breedte over 180 graden (breedtes op 0, 45, 90 en 135 graden)
    // Breedte als functie van de kijkhoek: w(θ) = c0 + c2·cos2θ + c4·cos4θ (lichaam links-rechts gelijk).
    // Drie foto's (0°, θ, 90°) bepalen c0, c2 en c4; de omtrek is π·c0 (Cauchy). Bij θ = 45° is dit π/4·(w0 + 2·w45 + w90).
    const t = hoek.deg * Math.PI / 180, c2 = Math.cos(2 * t), c4 = Math.cos(4 * t), mm = (cw + cd) / 2, dd = (cw - cd) / 2;
    chest = Math.PI * (w45 - dd * c2 - mm * c4) / (1 - c4); methode = 'cauchy';
  } else {
    const a = cw / 2, b = cd / 2, h = ((a - b) / (a + b)) ** 2;
    chest = Math.PI * (a + b) * (1 + 3 * h / (10 + Math.sqrt(4 - 3 * h))); methode = S ? 'ellips' : 'geschat';
  }
  const sleeve = B ? dist(B.P.nk, k.sh) * k.s + use.arm : NaN;
  // borstbeen tot grond: verticaal, alleen als de voeten in beeld zijn
  const feet = F && F.heightOk && F.P.bb && F.P.h2;
  let bbGrond = feet ? Math.abs(F.P.h2.y - F.P.bb.y) * f.s : NaN;
  // Perspectief: het kuiltje in de hals ligt vóór het lichaamsvlak en lijkt verder van de camerahoogte af dan het is.
  // Alleen bij foto's uit de app (camera waterpas, dus horizon bekend).
  if (feet && F.cam && isFinite(bbGrond)) {
    const above = (F.cam.cy - F.P.bb.y) * f.s, Dcm = F.cam.f * f.s;
    if (Dcm > 80) bbGrond -= above * NOTCH_DEPTH / Dcm;
  }
  const lengteMerk = F && F.heightOk && F.marker ? Math.abs(F.P.h1.y - F.P.h2.y) * scaleBy(F, 'marker', known) : NaN;
  return {
    f, k, use, hoek, lengte: known.height, lengteMerk, borstbeenGrond: bbGrond,
    schouderbreedte: use ? use.shoulder : NaN,
    armlengte: use ? use.arm : NaN, bovenarm: use ? use.upper : NaN, onderarm: use ? use.fore : NaN,
    mouwNek: sleeve, mouwNaad: use ? use.arm + 2 : NaN,
    borstbreedte: cw, borstVoor: cwF, borstRug: cwB, borstdiepte: cd, borst45: w45, borstGeschat: !S,
    borstomvang: chest, methode
  };
}

const METHODE = {
  cauchy: 'uit breedtes van voren, schuin en opzij (zonder vormaanname)',
  ellips: 'uit breedte en diepte, ovale doorsnede aangenomen',
  geschat: 'voorlopig: borstdiepte geschat, zijfoto ontbreekt'
};
// Hoek van de schuine foto t.o.v. de voorfoto, in graden: ingesteld (controlepagina), of geschat uit
// de 3D-draaiing van de schouders en uit de verkorting van de schouderbreedte (cos θ).
export function diagAngle(views, known) {
  const F = views.front, D = views.diag;
  if (!D) return null;
  if (isFinite(D.angle)) return { deg: D.angle, bron: 'ingesteld' };
  const est = [];
  if (F && F.lm && D.lm && isFinite(F.lm.yaw) && isFinite(D.lm.yaw)) {
    let d = ((D.lm.yaw - F.lm.yaw) % 180 + 180) % 180; if (d > 90) d = 180 - d; est.push(d);
  }
  if (F && F.lm && D.lm) {
    const q = D.lm.sw * scaleOf(D, known) / (F.lm.sw * scaleOf(F, known));
    if (isFinite(q) && q > 0) est.push(Math.acos(Math.min(1, q)) * 180 / Math.PI);
  }
  if (!est.length) return { deg: 45, bron: 'aangenomen' };
  let deg = est.length === 2 && Math.abs(est[0] - est[1]) < 15 ? (est[0] + est[1]) / 2 : est[est.length - 1];
  deg = Math.max(25, Math.min(65, deg));
  return { deg, bron: 'gemeten' };
}

// Toelichting: waar de waarde vandaan komt; bij twee foto's beide waarden, en een waarschuwing als ze te ver uiteen liggen.
function both(m, key, what, limit = 2) {
  if (m.f && m.k) {
    const a = m.f[key], b = m.k[key], t = `${what}, gemiddelde van voor (${fmt(a)}) en rug (${fmt(b)})`;
    return Math.abs(a - b) > limit ? `Let op: voor (${fmt(a)}) en rug (${fmt(b)}) wijken ${fmt(Math.abs(a - b))} cm af. Controleer de punten.` : t;
  }
  return `${what}, ${m.k ? 'rugfoto' : 'voorfoto'}`;
}
export function resultRows(m) {
  const rows = [
    ['Lichaamslengte', m.lengte, 'opgegeven door de klant' + (isFinite(m.lengteMerk) ? '; volgens merkteken ' + fmt(m.lengteMerk) : ''), true],
    ['Borstbeen tot grond', m.borstbeenGrond, isFinite(m.borstbeenGrond) ? 'bovenkant borstbeen (kuiltje in de hals) tot de grond, voorfoto' : 'niet te meten: voeten niet in beeld op de voorfoto', true],
    ['Schouderbreedte', m.schouderbreedte, both(m, 'shoulder', 'botpunt tot botpunt'), true],
    ['Armlengte', m.armlengte, both(m, 'arm', 'schouderpunt tot polsknobbel'), true],
    ['Borstomvang', m.borstomvang, METHODE[m.methode], true],
    ['Mouwlengte vanaf nek', m.mouwNek, 'nekwervel over schouder tot pols'],
    ['Mouwlengte vanaf naad', m.mouwNaad, 'schoudernaad tot manchet'],
    ['Bovenarm', m.bovenarm, both(m, 'upper', 'schouder tot elleboog', 1.5)],
    ['Onderarm', m.onderarm, both(m, 'fore', 'elleboog tot pols', 1.5)],
    ['Borstbreedte', m.borstbreedte, isFinite(m.borstVoor) && isFinite(m.borstRug) ? 'gemiddelde van voor (' + fmt(m.borstVoor) + ') en rug (' + fmt(m.borstRug) + ')' : 'op het volste deel van de borst'],
    ['Borstdiepte', m.borstdiepte, m.borstGeschat ? 'geschat (72% van de breedte)' : 'zijfoto, borst tot rug']
  ];
  if (isFinite(m.borst45)) rows.push(['Borstbreedte schuin', m.borst45, `schuin van voren, gedraaid ${Math.round(m.hoek.deg)}° (${m.hoek.bron})`]);
  return rows;
}

export function renderResults(el, m) {
  el.innerHTML = '';
  for (const [t, v, d, key] of resultRows(m)) {
    const div = document.createElement('div');
    if (key) div.className = 'key';
    const a = document.createElement('span'); a.textContent = t;
    const b = document.createElement('b'); b.textContent = isFinite(v) ? fmt(v) + ' cm' : '–';
    const c = document.createElement('span'); c.textContent = d; if (/^Let op/.test(d)) c.className = 'warn-txt';
    div.append(a, b, c); el.append(div);
  }
}

// Tekst over de schaal van één foto, voor het controlescherm en het maatblad.
export function scaleNote(v, known) {
  const parts = [];
  if (v.marker) {
    if (v.marker.manual) parts.push('Merktekenpunten zijn met de hand geplaatst of verschoven.');
    const rot = Math.acos(Math.min(1, v.marker.ratio)) * 180 / Math.PI;
    if (v.marker.ratio < .96) parts.push(`Het merkteken staat ongeveer ${Math.round(rot)}° gedraaid of is gebogen; de app gebruikt de langste as.`);
    const dv = scaleCheck(v, known);
    if (dv !== null) parts.push(Math.abs(dv) <= 2 ? `Lichaamslengte en merkteken komen overeen (${fmt(dv)}%).` : `Let op: lichaamslengte en merkteken wijken ${fmt(Math.abs(dv))}% af. Controleer de gele punten en de houding van het blad.`);
  } else if (v.markerTried) parts.push('Geen merkteken gevonden op deze foto.');
  return parts.join(' ');
}

// ---------- Foto inlezen: verkleinen en metadata (GPS) verwijderen door opnieuw te tekenen ----------
export async function toBase(source, max = 2000) {
  let bmp;
  if (source instanceof Blob) bmp = await createImageBitmap(source, { imageOrientation: 'from-image' });
  else bmp = source;
  const w0 = bmp.videoWidth || bmp.width, h0 = bmp.videoHeight || bmp.height;
  const f = Math.min(1, max / Math.max(w0, h0));
  const c = document.createElement('canvas');
  c.width = Math.round(w0 * f); c.height = Math.round(h0 * f);
  c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
  if (bmp.close) bmp.close();
  return c;
}

export function renderPhoto(v, max) {
  const src = v.base, f = max ? Math.min(1, max / Math.max(src.width, src.height)) : 1;
  const c = document.createElement('canvas');
  c.width = Math.round(src.width * f); c.height = Math.round(src.height * f);
  const x = c.getContext('2d');
  x.drawImage(src, 0, 0, c.width, c.height);
  if (v.face.on) {
    const F = v.face, rx = F.rx * F.size * f, ry = F.ry * F.size * f, cx = F.cx * f, cy = F.cy * f;
    const blk = Math.max(6, Math.round(rx / 5));
    const t = document.createElement('canvas');
    t.width = Math.max(1, Math.ceil(c.width / blk)); t.height = Math.max(1, Math.ceil(c.height / blk));
    t.getContext('2d').drawImage(c, 0, 0, t.width, t.height);
    x.save(); x.beginPath(); x.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2); x.clip();
    x.imageSmoothingEnabled = false;
    x.drawImage(t, 0, 0, c.width, c.height);
    x.restore();
  }
  return c;
}
export const canvasBlob = (c, q = .86) => new Promise(r => c.toBlob(r, 'image/jpeg', q));

// ---------- Herkenning (MediaPipe Pose, alles lokaal) ----------
const BASE = new URL('../mp/', import.meta.url).href;
let vision = null, files = null, model = null;
const instances = {};
async function prep(progress) {
  if (!vision) vision = await import(BASE + 'vision_bundle.mjs');
  if (!files) files = await vision.FilesetResolver.forVisionTasks(BASE + 'wasm');
  if (!model) {
    const r = await fetch(BASE + 'pose_landmarker_lite.task');
    const total = +r.headers.get('content-length') || 5.8e6;
    const rd = r.body.getReader(), parts = []; let got = 0;
    for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); got += value.length; progress && progress(Math.min(1, got / total)); }
    model = new Uint8Array(got); let o = 0; for (const p of parts) { model.set(p, o); o += p.length; }
  }
}
export async function landmarker(kind, progress) {
  if (instances[kind]) return instances[kind];
  await prep(progress);
  instances[kind] = await vision.PoseLandmarker.createFromOptions(files, {
    baseOptions: { modelAssetBuffer: model, delegate: 'CPU' },
    runningMode: kind === 'live' ? 'VIDEO' : 'IMAGE', numPoses: 1,
    outputSegmentationMasks: kind !== 'live'
  });
  return instances[kind];
}

// Plaats punten, gezichtsvlak en merkteken automatisch. opts.chestFrac: hoogte van de borstlijn (0 = schouders, 1 = heupen).
export async function autoPlace(v, opts = {}) {
  // merkteken eerst, zodat we weten welke hand het vasthoudt
  v.markerTried = true;
  try {
    // grote foto's: merkteken zoeken op een kopie van max 2000 px (sneller, minder geheugen), dan terugschalen
    const f = Math.min(1, 2000 / Math.max(v.W, v.H));
    let src = v.base;
    if (f < 1) { src = document.createElement('canvas'); src.width = Math.round(v.W * f); src.height = Math.round(v.H * f); src.getContext('2d').drawImage(v.base, 0, 0, src.width, src.height); }
    v.marker = detectMarker(src);
    if (v.marker && f < 1) {
      for (const k in v.marker.pts) v.marker.pts[k] = { x: v.marker.pts[k].x / f, y: v.marker.pts[k].y / f };
      v.marker.axes = v.marker.axes.map(a => a / f); if (v.marker.cmPerPx) v.marker.cmPerPx *= f;
    }
  } catch (e) { console.error(e); v.marker = null; }

  const l = await landmarker('still', opts.progress);
  const r = l.detect(v.base);
  const a = r.landmarks && r.landmarks[0];
  const mk = r.segmentationMasks && r.segmentationMasks[0];
  let mask = null, mw = 0, mh = 0;
  if (mk) { mask = mk.getAsFloat32Array().slice(); mw = mk.width; mh = mk.height; mk.close(); }
  if (!a) { if (v.marker) v.method = 'marker'; if (Math.max(v.W, v.H) > CROP_MAX) cropView(v, 0, 0, v.W, v.H); return { ok: false }; }
  const W = v.W, H = v.H, P = v.P, key = v.key;
  const p = i => ({ x: a[i].x * W, y: a[i].y * H }), vis = i => a[i].visibility ?? 1;
  const on = (x, y) => { const mx = Math.round(x / W * (mw - 1)), my = Math.round(y / H * (mh - 1)); return mx >= 0 && my >= 0 && mx < mw && my < mh && mask[my * mw + mx] > .5; };
  const edge = (x, y, dir) => { const st = W / Math.max(mw, 1); let xx = x; while (xx > 0 && xx < W && on(xx + dir * st, y)) xx += dir * st; return { x: xx, y }; };
  const mid = (i, j) => ({ x: (p(i).x + p(j).x) / 2, y: (p(i).y + p(j).y) / 2 });
  const shM = mid(11, 12), hipM = mid(23, 24);
  const frac = opts.chestFrac ?? .25;
  let chestY = shM.y + (hipM.y - shM.y) * frac;
  v.lm = { shY: shM.y, hipY: hipM.y, sw: dist(p(11), p(12)), torso: hipM.y - shM.y };
  // draaiing van de schouders t.o.v. de camera (graden), uit de 3D-schatting van het programma
  const wl = r.worldLandmarks && r.worldLandmarks[0];
  // hoogte van de oren boven de schouders, t.o.v. de schouderbreedte (zakt als je naar beneden kijkt)
  v.lm.ear = ((p(11).y + p(12).y) / 2 - (p(7).y + p(8).y) / 2) / (dist(p(11), p(12)) || 1);
  if (wl) v.lm.yaw = Math.atan2(wl[12].z - wl[11].z, wl[12].x - wl[11].x) * 180 / Math.PI;

  let top = 0, bot = H;
  if (mask) {
    top = H; bot = 0;
    for (let y = 0; y < mh; y++) for (let x = 0; x < mw; x++) if (mask[y * mw + x] > .5) { const Y = y / (mh - 1) * H; if (Y < top) top = Y; if (Y > bot) bot = Y; }
    P.h1 = { x: shM.x, y: top }; P.h2 = { x: shM.x, y: bot };
  }
  const fullBody = Math.min(vis(27), vis(28)) > .5 && top > 2 && bot < H - 3;
  // Voetzool: de onderkant van het silhouet zijn de tenen, die dichter bij de camera staan dan het lichaam.
  // Bij een camera boven de grond lijken ze daardoor lager (op navelhoogte ongeveer 5% van de lengte).
  // Daarom: de grond onder de enkels, in hetzelfde vlak als het lichaam. Enkelknobbel ≈ 4% van de lengte boven de grond.
  if (mask && fullBody) {
    const ank = (p(27).y + p(28).y) / 2, y = (ank - ANKLE * top) / (1 - ANKLE);
    if (y > ank && y <= bot + 2) P.h2 = { x: shM.x, y };
  }
  v.heightOk = fullBody;
  // schaal nu al kiezen: lichaamslengte als die kan, anders merkteken, anders A4 met de hand
  v.method = fullBody ? 'height' : v.marker ? 'marker' : 'obj';
  // zij- en schuine foto: borstlijn op dezelfde afstand boven de heupen als op de voorfoto
  // (de heupen bewegen niet mee als de armen omhoog gaan, de schouders wel)
  if ((key === 'side' || key === 'diag') && opts.chestAboveHipCm && opts.known) {
    const s = scaleBy(v, v.method, opts.known);
    if (isFinite(s) && s > 0) chestY = hipM.y - opts.chestAboveHipCm / s;
  }

  if (key === 'front' || key === 'back') {
    P.sl = p(11); P.sr = p(12);
    // meet de arm zonder merkteken; anders de best zichtbare
    let left = vis(13) + vis(15) >= vis(14) + vis(16);
    if (v.marker) { const m = v.marker.pts.x; left = dist(p(15), m) > dist(p(16), m); }
    P.el = p(left ? 13 : 14); P.wr = p(left ? 15 : 16);
    let e1, e2;
    if (mask) {
      const oL = edge(P.sl.x, P.sl.y, Math.sign(P.sl.x - shM.x)), oR = edge(P.sr.x, P.sr.y, Math.sign(P.sr.x - shM.x));
      P.sl = { x: P.sl.x + (oL.x - P.sl.x) * .5, y: P.sl.y }; P.sr = { x: P.sr.x + (oR.x - P.sr.x) * .5, y: P.sr.y };
      // Borstrand: naar buiten lopen tot de achtergrond. Hangt de bovenarm tegen het lichaam, dan loopt het silhouet
      // door tot de buitenkant van de arm. Daarom stoppen vóór de arm: de lijn schouder→elleboog op borsthoogte,
      // min een halve armdikte (ongeveer 14% van de afstand tussen de schoudergewrichten).
      const sj = dist(p(11), p(12)), armX = (s, e) => { const a = p(s), b = p(e), t = (chestY - a.y) / ((b.y - a.y) || 1); return a.x + (b.x - a.x) * Math.max(0, Math.min(1, t)); };
      const torsoEdge = (s, e) => {
        const dir = Math.sign(p(s).x - shM.x) || 1, lim = armX(s, e) - dir * sj * .14, r = edge(shM.x, chestY, dir);
        return (r.x - lim) * dir > 0 ? { x: lim, y: chestY, arm: true } : r;
      };
      e1 = torsoEdge(11, 13); e2 = torsoEdge(12, 14);
      v.armTouch = !!(e1.arm || e2.arm); delete e1.arm; delete e2.arm;
    } else { const d = (P.sr.x - P.sl.x) * .45; e1 = { x: shM.x - d, y: chestY }; e2 = { x: shM.x + d, y: chestY }; }
    // bovenkant borstbeen (kuiltje in de hals): midden tussen de schoudergewrichten, iets erboven
    if (key === 'front') { P.cl = e1; P.cr = e2; P.bb = { x: shM.x, y: shM.y - dist(p(11), p(12)) * .04 }; } else { P.ul = e1; P.ur = e2; P.nk = { x: shM.x, y: shM.y - dist(P.sl, P.sr) * .14 }; }
  } else {
    const cx = (shM.x + hipM.x) / 2;
    const [k1, k2] = key === 'side' ? ['cf', 'cb'] : ['dl', 'dr'];
    if (mask) { P[k1] = edge(cx, chestY, -1); P[k2] = edge(cx, chestY, 1); }
    else { P[k1] = { x: cx - W * .08, y: chestY }; P[k2] = { x: cx + W * .08, y: chestY }; }
  }
  const sw = dist(p(11), p(12)) * .4 || W * .08;
  P.o1 = { x: shM.x - sw, y: chestY + sw * .3 }; P.o2 = { x: shM.x + sw, y: chestY + sw * .3 };

  // gezicht
  const F = v.face, eyes = mid(2, 5), mouth = mid(9, 10);
  if (key === 'side') {
    const ear = vis(7) > vis(8) ? p(7) : p(8), nose = p(0);
    F.rx = dist(nose, ear) * .8; F.cx = (nose.x * .6 + ear.x * .4); F.cy = eyes.y + (mouth.y - eyes.y) * .45;
  } else {
    const ew = Math.max(dist(p(7), p(8)), dist(p(2), p(5)) * 2.6);
    F.rx = ew * .62; F.cx = (eyes.x + p(0).x) / 2; F.cy = eyes.y + (mouth.y - eyes.y) * .4;
  }
  F.ry = F.rx * 1.3;
  F.on = key !== 'back';

  // Uitsnijden rond de persoon (en het merkteken): minder omgeving in beeld, en de persoon houdt
  // de volle resolutie van de camera in plaats van verkleind te worden tot 2000 px.
  const xs = [], ys = [top, bot];
  for (let i = 0; i < 33; i++) if (vis(i) > .3) { xs.push(p(i).x); ys.push(p(i).y); }
  if (v.marker) for (const q of Object.values(v.marker.pts)) { xs.push(q.x); ys.push(q.y); }
  for (const k of VIEWS[key].pts) if (P[k]) { xs.push(P[k].x); ys.push(P[k].y); }
  const m = Math.max(v.lm.torso * .3, W * .02);
  const bx0 = Math.max(0, Math.min(...xs) - m), bx1 = Math.min(W, Math.max(...xs) + m);
  const by0 = Math.max(0, Math.min(...ys) - m * .6), by1 = Math.min(H, Math.max(...ys) + m * .6);
  if (!opts.noCrop && isFinite(bx0) && (bx1 - bx0) * (by1 - by0) < W * H * .85) cropView(v, bx0, by0, bx1, by1, CROP_MAX);
  else if (Math.max(W, H) > CROP_MAX) cropView(v, 0, 0, W, H);

  return { ok: true, fullBody };
}

const CROP_MAX = 2000;
const ANKLE = .04;        // hoogte enkelknobbel als deel van de lichaamslengte
const NOTCH_DEPTH = 7;    // cm dat het kuiltje in de hals vóór het lichaamsvlak (schoudergewrichten) ligt
// Snijdt v.base bij tot het kader en verkleint tot max px; verschuift alle punten mee.
export function cropView(v, x0, y0, x1, y1, max = CROP_MAX) {
  x0 = Math.floor(x0); y0 = Math.floor(y0);
  const w = Math.ceil(x1 - x0), h = Math.ceil(y1 - y0), f = Math.min(1, max / Math.max(w, h));
  const c = document.createElement('canvas'); c.width = Math.round(w * f); c.height = Math.round(h * f);
  c.getContext('2d').drawImage(v.base, x0, y0, w, h, 0, 0, c.width, c.height);
  const t = q => ({ x: (q.x - x0) * f, y: (q.y - y0) * f });
  for (const k in v.P) v.P[k] = t(v.P[k]);
  if (v.marker) {
    for (const k in v.marker.pts) v.marker.pts[k] = t(v.marker.pts[k]);
    v.marker.axes = v.marker.axes.map(a => a * f);
    if (v.marker.cmPerPx) v.marker.cmPerPx /= f;
  }
  const F = v.face, fc = t({ x: F.cx, y: F.cy }); F.cx = fc.x; F.cy = fc.y; F.rx *= f; F.ry *= f;
  if (v.lm) { v.lm.shY = (v.lm.shY - y0) * f; v.lm.hipY = (v.lm.hipY - y0) * f; v.lm.sw *= f; v.lm.torso *= f; }
  if (v.cam) { v.cam = { cy: (v.cam.cy - y0) * f, f: v.cam.f * f }; }
  v.base = c; v.W = c.width; v.H = c.height;
}

// Hoogte van de borstlijn op een foto, als fractie tussen schouders en heupen.
// Hoogte van de borstlijn boven de heupen in cm (voorfoto).
export function chestAboveHip(v, known) {
  if (!v || !v.lm || v.key !== 'front') return null;
  const y = (v.P.cl.y + v.P.cr.y) / 2, s = scaleOf(v, known);
  const cm = (v.lm.hipY - y) * s;
  return isFinite(cm) && cm > 0 ? cm : null;
}
export function chestFrac(v) {
  if (!v || !v.lm || !v.lm.torso) return null;
  const P = v.P, y = v.key === 'front' ? (P.cl.y + P.cr.y) / 2 : v.key === 'back' ? (P.ul.y + P.ur.y) / 2 : null;
  return y === null ? null : (y - v.lm.shY) / v.lm.torso;
}

// ---------- Editor: foto met versleepbare punten ----------
export function makeEditor(root, onChange, opts = {}) {
  // pc: uitleg voor muis en toetsenbord (controlepagina); anders alleen voor de telefoon (klant)
  const pc = !!opts.pc, tik = pc ? 'Klik' : 'Tik';
  root.classList.add('editor');
  root.innerHTML = '<div class="zoombar"><button type="button" data-z="out" aria-label="Uitzoomen">−</button><span class="zl">100%</span><button type="button" data-z="in" aria-label="Inzoomen">+</button><button type="button" data-z="fit">Passend</button><button type="button" data-z="full">Volledig scherm</button></div>' +
    '<div class="view"><div class="wrap" tabindex="0"><img alt="Foto met meetpunten"><svg aria-label="Meetpunten"></svg><div class="loupe" hidden></div></div></div><p class="hint2" aria-live="polite"></p><div class="chips"></div><p class="hint">' + (pc ? 'Sleep een punt (een vergrootglas helpt je precies te mikken). Of kies een punt met de knoppen hierboven en klik op de foto om het daar te zetten. Klikken naast de punten zet niets neer. Inzoomen: met + en − of Ctrl + scrollwiel; ingezoomd verschuif je de foto door naast een punt te slepen. Verschuif het gekozen punt fijn met de pijltjestoetsen (Shift = grotere stap); Esc = niets kiezen.' : 'Sleep een punt met je vinger; een vergrootglas helpt je precies te mikken. Of tik op een knop hierboven en daarna op de foto om het punt daar te zetten. Inzoomen met twee vingers of met + en −.') + '</p>';
  const hint2 = root.querySelector('.hint2'), loupe = root.querySelector('.loupe'), view = root.querySelector('.view'), zl = root.querySelector('.zl');
  const wrap = root.querySelector('.wrap'), img = root.querySelector('img'), svg = root.querySelector('svg'), chips = root.querySelector('.chips');
  let v = null, sel = null, armed = false, drag = null, known = null, url = null;

  const MK = ['m_x', 'm_a1', 'm_b1', 'm_a2', 'm_b2'];
  function keys() { return [...new Set([...(v.method === 'marker' && v.marker ? MK : SCALE_PTS[v.method]), ...VIEWS[v.key].pts, ...(v.face.on ? ['gz'] : [])])]; }
  function setView(nv, k) { v = nv; known = k; sel = null; armed = false; z = 1; root.classList.remove('zoomed'); zl.textContent = '100%'; refreshPhoto(); applySize(); render(); }
  function refreshPhoto() {
    if (!v) return;
    const c = renderPhoto(v, 1400);
    c.toBlob(b => { if (url) URL.revokeObjectURL(url); url = URL.createObjectURL(b); img.src = url; }, 'image/jpeg', .85);
    svg.setAttribute('viewBox', `0 0 ${v.W} ${v.H}`);
  }
  const pos = k => k === 'gz' ? { x: v.face.cx, y: v.face.cy } : k.startsWith('m_') ? v.marker.pts[k.slice(2)] : v.P[k];
  const setPos = (k, q) => {
    if (k === 'gz') { v.face.cx = q.x; v.face.cy = q.y; }
    else if (k.startsWith('m_')) { v.marker.pts[k.slice(2)] = q; v.marker.manual = true; updateMarker(v); }
    else v.P[k] = q;
  };
  // vergrootglas: 4x vergroot uitsnede rond het punt, met kruisje
  function showLoupe(q) {
    const dw = img.clientWidth, dh = img.clientHeight; if (!dw) return;
    const f = dw / v.W, z = 4, size = 150;
    const px = q.x * f, py = q.y * f;
    loupe.hidden = false;
    loupe.style.backgroundImage = `url("${img.src}")`;
    loupe.style.backgroundSize = `${dw * z}px ${dh * z}px`;
    loupe.style.backgroundPosition = `${size / 2 - px * z}px ${size / 2 - py * z}px`;
    let lx = px - size - 30, ly = py - size - 30;
    if (lx < 0) lx = px + 30; if (ly < 0) ly = py + 30;
    loupe.style.left = lx + 'px'; loupe.style.top = ly + 'px';
  }

  function render() {
    if (!v) return;
    if (sel && !keys().includes(sel)) { sel = null; armed = false; }
    root.classList.toggle('armed', armed);
    hint2.textContent = armed ? `${tik} op de foto om "${DEFS[sel].n}" daar te zetten. ${tik} nogmaals op de knop om te annuleren.` : sel ? (pc ? `"${DEFS[sel].n}" is gekozen: verschuif met de pijltjestoetsen, of klik naast de punten om niets te kiezen.` : `"${DEFS[sel].n}" is gekozen. Tik naast de punten om niets te kiezen.`) : '';
    const P = v.P, r = v.W / (wrap.clientWidth || v.W) * 9, sw = r * .38, fs = r * 1.6;
    const L = (a, b, c, label, dash) => {
      const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
      return `<line x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" stroke="${c}" stroke-width="${sw}" ${dash ? `stroke-dasharray="${r} ${r * .6}"` : ''}/>` +
        (label ? `<text x="${mx}" y="${my - r * 1.1}" text-anchor="middle" font-size="${fs}" font-weight="700" font-family="Inter,sans-serif" fill="#fff" stroke="#000" stroke-width="${r * .45}" paint-order="stroke">${label}</text>` : '');
    };
    const s = scaleOf(v, known), cm = (a, b) => fmt(dist(a, b) * s);
    let g = '';
    if (v.method === 'height') {
      g += L(P.h1, { x: P.h1.x, y: P.h2.y }, C.tape, fmt(known.height) + ' cm', true);
      g += `<line x1="${P.h2.x - r * 3}" y1="${P.h2.y}" x2="${P.h2.x + r * 3}" y2="${P.h2.y}" stroke="${C.tape}" stroke-width="${sw}"/>`;
    } else if (v.method === 'obj') g += L(P.o1, P.o2, C.tape, fmt(known.obj) + ' cm', true);
    if (v.marker) {
      const M = v.marker.pts, col = v.method === 'marker' ? C.tape : C.green;
      for (const sq of [[M.x, M.a1, M.oa, M.a2], [M.x, M.b1, M.ob, M.b2]]) g += `<polygon points="${sq.map(q => q.x + ',' + q.y).join(' ')}" fill="none" stroke="${col}" stroke-width="${sw * .6}"/>`;
      g += L(M.a1, M.b1, col, ''); g += L(M.a2, M.b2, col, 'merkteken ' + fmt(known.marker || MARKER_CM, 2) + ' cm');
    }
    if (v.key === 'front' && P.bb) {
      const gnd = { x: P.bb.x, y: P.h2.y };
      g += L(P.bb, gnd, C.violet, 'borstbeen–grond ' + (v.heightOk ? fmt(Math.abs(P.h2.y - P.bb.y) * s) : '–'), true);
      if (v.method !== 'height') g += `<line x1="${P.h2.x - r * 3}" y1="${P.h2.y}" x2="${P.h2.x + r * 3}" y2="${P.h2.y}" stroke="${C.tape}" stroke-width="${sw}"/>`;
    }
    if (v.key === 'front' || v.key === 'back') {
      const sh = dist(P.el, P.sl) < dist(P.el, P.sr) ? P.sl : P.sr;
      g += L(P.sl, P.sr, C.red, 'schouders ' + cm(P.sl, P.sr), true);
      if (v.key === 'back') g += L(P.nk, sh, C.red, cm(P.nk, sh));
      g += L(sh, P.el, C.red, cm(sh, P.el));
      g += L(P.el, P.wr, C.red, cm(P.el, P.wr));
      g += v.key === 'front' ? L(P.cl, P.cr, C.blue, 'borst ' + cm(P.cl, P.cr)) : L(P.ul, P.ur, C.blue, 'rug ' + cm(P.ul, P.ur));
    } else if (v.key === 'side') g += L(P.cf, P.cb, C.blue, 'diepte ' + cm(P.cf, P.cb));
    else g += L(P.dl, P.dr, C.blue, 'schuin ' + cm(P.dl, P.dr));
    if (v.face.on) { const F = v.face; g += `<ellipse cx="${F.cx}" cy="${F.cy}" rx="${F.rx * F.size}" ry="${F.ry * F.size}" fill="none" stroke="#fff" stroke-width="${sw * .7}" stroke-dasharray="${r * .5} ${r * .5}"/>`; }
    for (const k of [...keys().filter(k => k !== sel), ...(sel ? [sel] : [])]) {
      const p = pos(k), on = k === sel;
      g += `<g class="pt" data-k="${k}"><circle class="h" cx="${p.x}" cy="${p.y}" r="${r * 2.6}"/>` +
        `<circle cx="${p.x}" cy="${p.y}" r="${on ? r * 1.25 : r}" fill="${DEFS[k].c}" stroke="${on ? '#fff' : '#000'}" stroke-width="${on ? r * .45 : r * .25}"/>` +
        `<circle cx="${p.x}" cy="${p.y}" r="${r * .22}" fill="#000"/></g>`;
    }
    svg.innerHTML = g;
    chips.innerHTML = keys().map(k => `<button type="button" data-k="${k}" aria-pressed="${k === sel}"${k === sel && armed ? ' class="armed"' : ''}><i style="background:${DEFS[k].c}"></i>${DEFS[k].n}</button>`).join('');
  }
  function toImg(e) {
    const pt = svg.createSVGPoint(); pt.x = e.clientX; pt.y = e.clientY;
    const q = pt.matrixTransform(svg.getScreenCTM().inverse());
    return { x: Math.max(0, Math.min(v.W, q.x)), y: Math.max(0, Math.min(v.H, q.y)) };
  }
  // ---- zoomen ----
  let z = 1;
  // De breedte van de foto wordt hier uitgerekend en vast ingesteld, zodat het vak met de punten altijd
  // precies even groot is als de foto (ook bij liggende foto's en volledig scherm).
  function fitW() {
    let mh = parseFloat(getComputedStyle(view).maxHeight); const vw = view.clientWidth || 300;
    // volledig scherm: de foto krijgt de hoogte die overblijft naast de knoppen erboven en eronder
    if (root.classList.contains('full')) mh = Math.min(mh, innerHeight - root.querySelector('.zoombar').offsetHeight - hint2.offsetHeight - chips.offsetHeight - 50);
    return Math.max(50, Math.min(vw, isFinite(mh) ? (mh - 4) * v.W / v.H : vw));
  }
  function applySize() {
    if (!v) return;
    img.style.maxWidth = 'none'; img.style.maxHeight = 'none'; img.style.height = 'auto';
    img.style.width = fitW() * z + 'px';
  }
  function setZoom(nz, cx, cy) {
    if (!v) return;
    nz = Math.max(1, Math.min(8, nz));
    const vr = view.getBoundingClientRect(), wr = wrap.getBoundingClientRect();
    if (cx === undefined) { cx = vr.left + vr.width / 2; cy = vr.top + vr.height / 2; }
    const rx = (cx - wr.left) / wr.width, ry = (cy - wr.top) / wr.height;
    z = nz; root.classList.toggle('zoomed', z > 1);
    applySize();
    zl.textContent = Math.round(z * 100) + '%';
    if (z > 1) {
      const nw = wrap.getBoundingClientRect();
      view.scrollLeft = rx * nw.width - (cx - vr.left);
      view.scrollTop = ry * nw.height - (cy - vr.top);
    }
    render();
  }
  root.querySelector('.zoombar').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    const a = b.dataset.z;
    if (a === 'in') setZoom(z * 1.5); else if (a === 'out') setZoom(z / 1.5); else if (a === 'fit') setZoom(1);
    else if (a === 'full') setFull(!root.classList.contains('full'));
  });
  // Volledig scherm: altijd via een vlak over de hele pagina (werkt op elk toestel, ook iPhone);
  // waar het kan daarnaast het echte volledig-scherm van de browser (verbergt ook de adresbalk).
  function setFull(on) {
    root.classList.toggle('full', on); document.body.classList.toggle('editor-full', on);
    root.querySelector('[data-z=full]').textContent = on ? 'Sluiten' : 'Volledig scherm';
    const fs = document.fullscreenElement || document.webkitFullscreenElement;
    if (on && !fs) { const rq = root.requestFullscreen || root.webkitRequestFullscreen; if (rq) { try { const p = rq.call(root); if (p && p.catch) p.catch(() => {}); } catch {} } }
    if (!on && fs) { const ex = document.exitFullscreen || document.webkitExitFullscreen; try { const p = ex.call(document); if (p && p.catch) p.catch(() => {}); } catch {} }
    requestAnimationFrame(() => setZoom(1));
  }
  const fsChange = () => { if (!(document.fullscreenElement || document.webkitFullscreenElement) && root.classList.contains('full')) setFull(false); else requestAnimationFrame(() => setZoom(1)); };
  document.addEventListener('fullscreenchange', fsChange); document.addEventListener('webkitfullscreenchange', fsChange);
  addEventListener('keydown', e => { if (e.key === 'Escape' && root.classList.contains('full')) setFull(false); });
  view.addEventListener('wheel', e => { if (!e.ctrlKey) return; e.preventDefault(); setZoom(z * Math.exp(-e.deltaY * .01), e.clientX, e.clientY); }, { passive: false });

  // ---- aanwijzen: punt slepen, tikken = gekozen punt daar zetten, naast een punt slepen = foto verschuiven, twee vingers = zoomen ----
  const ptrs = new Map(); let tap = null, pinch = null;
  svg.addEventListener('pointerdown', e => {
    if (!v) return;
    e.preventDefault(); svg.setPointerCapture(e.pointerId);
    ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (ptrs.size === 2) {
      drag = null; tap = null; loupe.hidden = true;
      const [a, b] = [...ptrs.values()];
      pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), z, mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2 };
      return;
    }
    const g = e.target.closest('.pt');
    if (g) { drag = g.dataset.k; sel = drag; armed = false; render(); }
    else tap = { x: e.clientX, y: e.clientY, sl: view.scrollLeft, st: view.scrollTop, pan: false };
  });
  svg.addEventListener('pointermove', e => {
    if (!ptrs.has(e.pointerId)) return;
    ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pinch && ptrs.size === 2) {
      const [a, b] = [...ptrs.values()], mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
      setZoom(pinch.z * Math.hypot(a.x - b.x, a.y - b.y) / pinch.d, mx, my);
      view.scrollLeft -= mx - pinch.mx; view.scrollTop -= my - pinch.my; pinch.mx = mx; pinch.my = my;
      return;
    }
    if (drag) { const q = toImg(e); setPos(drag, q); if (drag !== 'gz') showLoupe(q); onChange(); return; }
    if (tap) {
      const dx = e.clientX - tap.x, dy = e.clientY - tap.y;
      if (!tap.pan && Math.hypot(dx, dy) > 8 && z > 1) tap.pan = true;
      if (tap.pan) { view.scrollLeft = tap.sl - dx; view.scrollTop = tap.st - dy; }
    }
  });
  const end = e => {
    if (e && ptrs.has(e.pointerId)) {
      ptrs.delete(e.pointerId);
      if (tap && !tap.pan && e.type === 'pointerup') {
        // alleen plaatsen als eerst een knop onder de foto is gekozen; anders: niets meer geselecteerd
        if (armed && sel) { setPos(sel, toImg(e)); if (sel === 'gz') refreshPhoto(); onChange(); armed = false; }
        else sel = null;
        render();
      }
    }
    if (ptrs.size < 2) pinch = null;
    tap = null;
    if (drag === 'gz') refreshPhoto(); drag = null; loupe.hidden = true;
  };
  wrap.addEventListener('keydown', e => {
    const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (e.key === 'Escape') { sel = null; armed = false; render(); return; }
    if (!d || !v || !sel) return;
    e.preventDefault();
    const st = e.shiftKey ? 5 : 1, p = pos(sel), q = { x: Math.max(0, Math.min(v.W, p.x + d[0] * st)), y: Math.max(0, Math.min(v.H, p.y + d[1] * st)) };
    setPos(sel, q); showLoupe(q); onChange(); render();
    clearTimeout(wrap._t); wrap._t = setTimeout(() => { loupe.hidden = true; if (sel === 'gz') refreshPhoto(); }, 900);
  });
  svg.addEventListener('pointerdown', () => wrap.focus({ preventScroll: true }), true);
  svg.addEventListener('pointerup', end); svg.addEventListener('pointercancel', end);
  chips.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; if (sel === b.dataset.k && armed) { armed = false; sel = null; } else { sel = b.dataset.k; armed = true; } render(); });
  const ro = new ResizeObserver(() => render()); ro.observe(wrap);
  let lastVW = 0; new ResizeObserver(() => { if (view.clientWidth !== lastVW) { lastVW = view.clientWidth; applySize(); } }).observe(view);
  addEventListener('resize', applySize);
  return { setView, render, refreshPhoto, setKnown: k => { known = k; } };
}

// ---------- Export ----------
const norm = (v, q) => ({ x: +(q.x / v.W).toFixed(5), y: +(q.y / v.H).toFixed(5) });
export async function buildPackage(views, known, meta) {
  const m = measures(views, known);
  const data = { app: 'tailor', versie: 2, datum: new Date().toLocaleString('nl-NL'), ...meta, lengte: known.height, voorwerp: known.obj, merkteken: known.marker || MARKER_CM, views: {}, maten: {}, controle: {} };
  for (const [t, v] of resultRows(m)) data.maten[t] = isFinite(v) ? +v.toFixed(1) : null;
  data.methodeBorst = m.methode;
  const photos = {};
  for (const k of ORDER) {
    const v = views[k]; if (!v) continue;
    const c = renderPhoto(v, 1600);
    photos[k] = c;
    const P = {}; for (const p in v.P) P[p] = norm(v, v.P[p]);
    let marker = null;
    if (v.marker) { const M = {}; for (const p in v.marker.pts) M[p] = norm(v, v.marker.pts[p]); marker = { pts: M, axes: v.marker.axes.map(a => a / v.W), ratio: v.marker.ratio, manual: !!v.marker.manual }; }
    const lm = v.lm ? { sw: v.lm.sw / v.W, torso: v.lm.torso / v.W, shY: v.lm.shY / v.H, hipY: v.lm.hipY / v.H, yaw: v.lm.yaw ?? null } : null;
    const cam = v.cam ? { cy: v.cam.cy / v.H, f: v.cam.f / v.W } : null;
    data.views[k] = { method: v.method, P, marker, heightOk: !!v.heightOk, face: v.face.on, lm, cam, angle: isFinite(v.angle) ? v.angle : null, img: c.toDataURL('image/jpeg', .85) };
    data.controle[VIEWS[k].naam] = scaleNote(v, known) || null;
  }
  const sheet = drawSheet(views, photos, m, known, meta);
  const stamp = (meta.naam || 'klant').replace(/[^\w-]+/g, '-').slice(0, 40);
  return {
    data, measures: m,
    files: [
      new File([await canvasBlob(sheet, .88)], `maatblad-${stamp}.jpg`, { type: 'image/jpeg' }),
      new File([JSON.stringify(data)], `maten-${stamp}.txt`, { type: 'text/plain' })
    ]
  };
}

function drawSheet(views, photos, m, known, meta) {
  const ks = ORDER.filter(k => photos[k]), H = 900, pad = 24;
  const ws = ks.map(k => Math.round(photos[k].width * H / photos[k].height));
  const Wt = Math.max(1100, ws.reduce((a, b) => a + b, 0) + pad * (ks.length + 1));
  const rows = resultRows(m);
  const notes = ks.map(k => [VIEWS[k].naam, scaleNote(views[k], known)]).filter(n => n[1]);
  const c = document.createElement('canvas'); c.width = Wt; c.height = 90 + H + 3 * pad + 70 + rows.length * 46 + notes.length * 30 + 40;
  const x = c.getContext('2d');
  x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
  x.fillStyle = '#f5c400'; x.fillRect(0, 0, c.width, 90);
  x.fillStyle = '#1a1600'; x.font = '800 40px Archivo, Arial, sans-serif'; x.fillText('Maatblad' + (meta.naam ? ' – ' + meta.naam : ''), pad, 52);
  x.font = '20px Inter, Arial, sans-serif'; x.fillText(meta.bedrijf + ' · ' + new Date().toLocaleDateString('nl-NL') + ' · lengte ' + fmt(known.height) + ' cm', pad, 80);
  let ox = pad; const oy = 90 + pad;
  ks.forEach((k, i) => {
    const v = views[k], w = ws[i], f = w / v.W;
    x.drawImage(photos[k], ox, oy, w, H);
    const P = v.P, q = p => [ox + p.x * f, oy + p.y * f];
    const line = (a, b, col) => { x.strokeStyle = col; x.lineWidth = 4; x.beginPath(); x.moveTo(...q(a)); x.lineTo(...q(b)); x.stroke(); };
    if (v.method === 'height') line(P.h1, { x: P.h1.x, y: P.h2.y }, C.tape);
    if (v.method === 'obj') line(P.o1, P.o2, C.tape);
    if (v.marker) { const M = v.marker.pts; line(M.a1, M.b1, v.method === 'marker' ? C.tape : C.green); line(M.a2, M.b2, v.method === 'marker' ? C.tape : C.green); }
    if (k === 'front' || k === 'back') {
      const sh = dist(P.el, P.sl) < dist(P.el, P.sr) ? P.sl : P.sr;
      line(P.sl, P.sr, C.red); line(sh, P.el, C.red); line(P.el, P.wr, C.red);
      if (k === 'back') line(P.nk, sh, C.red);
      if (k === 'front' && P.bb && v.heightOk) line(P.bb, { x: P.bb.x, y: P.h2.y }, C.violet);
      k === 'front' ? line(P.cl, P.cr, C.blue) : line(P.ul, P.ur, C.blue);
    } else if (k === 'side') line(P.cf, P.cb, C.blue); else line(P.dl, P.dr, C.blue);
    x.fillStyle = '#000'; x.font = '600 20px Inter, Arial, sans-serif';
    x.fillText(VIEWS[k].naam + ' · schaal: ' + ({ height: 'lengte', marker: 'merkteken', obj: 'A4' })[v.method], ox, oy + H + 28);
    ox += w + pad;
  });
  let y = oy + H + 90;
  for (const [t, v, d, key] of rows) {
    x.fillStyle = key ? '#9c7c00' : '#18181b'; x.font = (key ? '800 ' : '700 ') + '28px Archivo, Arial, sans-serif';
    x.fillText(t, pad, y); x.fillText(isFinite(v) ? fmt(v) + ' cm' : '–', pad + 360, y);
    x.fillStyle = /^Let op/.test(d) ? '#b3262e' : '#5b5b63'; x.font = '20px Inter, Arial, sans-serif'; x.fillText(d, pad + 560, y);
    y += 46;
  }
  x.font = '20px Inter, Arial, sans-serif';
  for (const [n, t] of notes) { x.fillStyle = /Let op/.test(t) ? '#b3262e' : '#5b5b63'; x.fillText(n + ': ' + t, pad, y); y += 30; }
  return c;
}

// Pakket inlezen (controlemodus).
export async function readPackage(text) {
  const d = JSON.parse(text);
  if (d.app !== 'tailor') throw new Error('Dit is geen maatbestand van deze app.');
  const views = {};
  for (const k of ORDER) {
    const e = d.views[k]; if (!e) { views[k] = null; continue; }
    const im = new Image(); im.src = e.img; await im.decode();
    const base = document.createElement('canvas'); base.width = im.naturalWidth; base.height = im.naturalHeight;
    base.getContext('2d').drawImage(im, 0, 0);
    const v = newView(k, base.width, base.height), W = base.width, H = base.height, un = q => ({ x: q.x * W, y: q.y * H });
    v.base = base; v.method = e.method; v.face.on = false; v.heightOk = e.heightOk ?? e.method === 'height';
    const P = { ...e.P };
    if (d.versie === 1) { // oude bestanden: k1/k2
      if (e.method === 'height') { P.h1 = P.k1; P.h2 = P.k2; } else { P.o1 = P.k1; P.o2 = P.k2; }
      delete P.k1; delete P.k2;
    }
    for (const p in P) v.P[p] = un(P[p]);
    if (e.marker) {
      const M = {}; for (const p in e.marker.pts) M[p] = un(e.marker.pts[p]);
      const axes = e.marker.axes.map(a => a * W);
      v.marker = { pts: M, axes, ratio: e.marker.ratio, manual: !!e.marker.manual };
      v.markerTried = true;
    }
    if (e.lm) v.lm = { sw: e.lm.sw * W, torso: e.lm.torso * W, shY: e.lm.shY * H, hipY: e.lm.hipY * H, yaw: e.lm.yaw ?? undefined };
    if (e.cam) v.cam = { cy: e.cam.cy * H, f: e.cam.f * W };
    if (e.angle != null) v.angle = e.angle;
    views[k] = v;
  }
  return { data: d, views, known: { height: d.lengte, obj: d.voorwerp, marker: d.merkteken || MARKER_CM } };
}
