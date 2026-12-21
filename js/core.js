// Gedeelde logica: meetpunten, berekening, herkenning, gezicht vervagen, export.

export const VIEWS = {
  front: { naam: 'Voorkant', kort: 'voor', pts: ['k1', 'k2', 'sl', 'sr', 'el', 'wr', 'cl', 'cr'] },
  back:  { naam: 'Rugzijde', kort: 'rug',  pts: ['k1', 'k2', 'nk', 'sl', 'sr', 'el', 'wr', 'ul', 'ur'] },
  side:  { naam: 'Zijkant',  kort: 'zij',  pts: ['k1', 'k2', 'cf', 'cb'] }
};
export const ORDER = ['front', 'back', 'side'];

const C = { tape: '#f5c400', red: '#e0313b', blue: '#2f7bff', grey: '#9a9a9a' };
export const DEFS = {
  k1: { n: 'Schaal A', c: C.tape }, k2: { n: 'Schaal B', c: C.tape },
  sl: { n: 'Schouder', c: C.red }, sr: { n: 'Schouder', c: C.red },
  el: { n: 'Elleboog', c: C.red }, wr: { n: 'Pols', c: C.red },
  nk: { n: 'Nekwervel', c: C.red },
  cl: { n: 'Borst links', c: C.blue }, cr: { n: 'Borst rechts', c: C.blue },
  ul: { n: 'Rug links', c: C.blue }, ur: { n: 'Rug rechts', c: C.blue },
  cf: { n: 'Borst voor', c: C.blue }, cb: { n: 'Rug', c: C.blue },
  gz: { n: 'Gezicht', c: C.grey }
};

export const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
export const fmt = x => (isFinite(x) ? x.toFixed(1).replace('.', ',') : '–');

// Nieuwe lege weergave met standaardpunten in verhouding tot de foto.
export function newView(key, W, H) {
  const p = (x, y) => ({ x: x * W, y: y * H });
  const all = {
    k1: p(.5, .04), k2: p(.5, .96), nk: p(.5, .2), sl: p(.39, .22), sr: p(.61, .22),
    el: p(.75, .32), wr: p(.86, .4), cl: p(.4, .28), cr: p(.6, .28), ul: p(.4, .28), ur: p(.6, .28),
    cf: p(.44, .28), cb: p(.56, .28)
  };
  const P = {};
  for (const k of VIEWS[key].pts) P[k] = all[k];
  return { key, W, H, method: 'height', P, saved: {}, face: { on: key !== 'back', cx: W / 2, cy: H * .1, rx: W * .05, ry: W * .065, size: 1 }, base: null, url: null };
}

export function scaleOf(v, known) {
  const P = v.P;
  const d = v.method === 'height' ? Math.abs(P.k1.y - P.k2.y) : dist(P.k1, P.k2);
  return (v.method === 'height' ? known.height : known.obj) / d;
}

function armOf(v, known) {
  const P = v.P, s = scaleOf(v, known);
  const sh = dist(P.el, P.sl) < dist(P.el, P.sr) ? P.sl : P.sr;
  const upper = dist(sh, P.el) * s, fore = dist(P.el, P.wr) * s;
  return { s, sh, upper, fore, arm: upper + fore, shoulder: dist(P.sl, P.sr) * s };
}

// Alle maten in cm. views: {front, back, side}, elk null als er geen foto is.
export function measures(views, known) {
  const F = views.front, B = views.back, S = views.side;
  const f = F ? armOf(F, known) : null, k = B ? armOf(B, known) : null, use = k || f;
  const cwF = F ? dist(F.P.cl, F.P.cr) * f.s : NaN;
  const cwB = B ? dist(B.P.ul, B.P.ur) * k.s : NaN;
  const cw = F && B ? (cwF + cwB) / 2 : F ? cwF : cwB;
  const cd = S ? dist(S.P.cf, S.P.cb) * scaleOf(S, known) : cw * 0.72;
  const a = cw / 2, b = cd / 2, h = ((a - b) / (a + b)) ** 2;
  const chest = Math.PI * (a + b) * (1 + 3 * h / (10 + Math.sqrt(4 - 3 * h))); // ellips (Ramanujan)
  const sleeve = B ? dist(B.P.nk, k.sh) * k.s + k.arm : NaN;
  return {
    f, k, use,
    schouderbreedte: use ? use.shoulder : NaN, schouderVoor: f ? f.shoulder : NaN,
    armlengte: use ? use.arm : NaN, bovenarm: use ? use.upper : NaN, onderarm: use ? use.fore : NaN,
    mouwNek: sleeve, mouwNaad: use ? use.arm + 2 : NaN,
    borstbreedte: cw, borstVoor: cwF, borstRug: cwB, borstdiepte: cd, borstGeschat: !S,
    borstomvang: chest
  };
}

export function resultRows(m) {
  const src = m.k ? 'rugfoto' : 'voorfoto';
  return [
    ['Borstomvang', m.borstomvang, m.borstGeschat ? 'voorlopig: borstdiepte geschat, zijfoto ontbreekt' : 'uit borstbreedte en borstdiepte', true],
    ['Schouderbreedte', m.schouderbreedte, 'botpunt tot botpunt, ' + src + (m.k && m.f ? ' (voorfoto ' + fmt(m.schouderVoor) + ')' : '')],
    ['Armlengte', m.armlengte, 'schouderpunt tot pols, ' + src],
    ['Mouwlengte vanaf nek', m.mouwNek, 'nekwervel over schouder tot pols'],
    ['Mouwlengte vanaf naad', m.mouwNaad, 'schoudernaad tot manchet'],
    ['Bovenarm', m.bovenarm, 'schouder tot elleboog'],
    ['Onderarm', m.onderarm, 'elleboog tot pols'],
    ['Borstbreedte', m.borstbreedte, isFinite(m.borstVoor) && isFinite(m.borstRug) ? 'gemiddelde van voor (' + fmt(m.borstVoor) + ') en rug (' + fmt(m.borstRug) + ')' : 'onder de oksels'],
    ['Borstdiepte', m.borstdiepte, m.borstGeschat ? 'geschat (72% van de breedte)' : 'zijfoto, borst tot rug']
  ];
}

export function renderResults(el, m) {
  el.innerHTML = '';
  for (const [t, v, d, key] of resultRows(m)) {
    const div = document.createElement('div');
    if (key) div.className = 'key';
    const a = document.createElement('span'); a.textContent = t;
    const b = document.createElement('b'); b.textContent = isFinite(v) ? fmt(v) + ' cm' : '–';
    const c = document.createElement('span'); c.textContent = d;
    div.append(a, b, c); el.append(div);
  }
}

// ---------- Foto inlezen: verkleinen en metadata (GPS) verwijderen door opnieuw te tekenen ----------
export async function toBase(source, max = 2000) {
  let bmp;
  if (source instanceof Blob) bmp = await createImageBitmap(source, { imageOrientation: 'from-image' });
  else bmp = source; // video of canvas
  const w0 = bmp.videoWidth || bmp.width, h0 = bmp.videoHeight || bmp.height;
  const f = Math.min(1, max / Math.max(w0, h0));
  const c = document.createElement('canvas');
  c.width = Math.round(w0 * f); c.height = Math.round(h0 * f);
  c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
  if (bmp.close) bmp.close();
  return c;
}

// Teken de foto met (eventueel) gepixeld gezicht.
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
    for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); got += value.length; progress && progress(got / total); }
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

// Plaats punten en gezichtsvlak automatisch op een stilstaande foto.
export async function autoPlace(v, progress) {
  const l = await landmarker('still', progress);
  const r = l.detect(v.base);
  const a = r.landmarks && r.landmarks[0];
  const mk = r.segmentationMasks && r.segmentationMasks[0];
  let mask = null, mw = 0, mh = 0;
  if (mk) { mask = mk.getAsFloat32Array().slice(); mw = mk.width; mh = mk.height; mk.close(); }
  if (!a) return { ok: false };
  const W = v.W, H = v.H, P = v.P, key = v.key;
  const p = i => ({ x: a[i].x * W, y: a[i].y * H }), vis = i => a[i].visibility ?? 1;
  const on = (x, y) => { const mx = Math.round(x / W * (mw - 1)), my = Math.round(y / H * (mh - 1)); return mx >= 0 && my >= 0 && mx < mw && my < mh && mask[my * mw + mx] > .5; };
  const edge = (x, y, dir) => { const st = W / Math.max(mw, 1); let xx = x; while (xx > 0 && xx < W && on(xx + dir * st, y)) xx += dir * st; return { x: xx, y }; };
  const mid = (i, j) => ({ x: (p(i).x + p(j).x) / 2, y: (p(i).y + p(j).y) / 2 });
  const shM = mid(11, 12), hipM = mid(23, 24);
  const chestY = shM.y + (hipM.y - shM.y) * .22;

  let top = 0, bot = H;
  if (mask) {
    top = H; bot = 0;
    for (let y = 0; y < mh; y++) for (let x = 0; x < mw; x++) if (mask[y * mw + x] > .5) { const Y = y / (mh - 1) * H; if (Y < top) top = Y; if (Y > bot) bot = Y; }
    v.saved.height = { k1: { x: shM.x, y: top }, k2: { x: shM.x, y: bot } };
  }
  if (key !== 'side') {
    P.sl = p(11); P.sr = p(12);
    const left = vis(13) + vis(15) >= vis(14) + vis(16);
    P.el = p(left ? 13 : 14); P.wr = p(left ? 15 : 16);
    let e1, e2;
    if (mask) {
      const oL = edge(P.sl.x, P.sl.y, Math.sign(P.sl.x - shM.x)), oR = edge(P.sr.x, P.sr.y, Math.sign(P.sr.x - shM.x));
      P.sl = { x: P.sl.x + (oL.x - P.sl.x) * .5, y: P.sl.y }; P.sr = { x: P.sr.x + (oR.x - P.sr.x) * .5, y: P.sr.y };
      e1 = edge(shM.x, chestY, Math.sign(p(11).x - shM.x)); e2 = edge(shM.x, chestY, Math.sign(p(12).x - shM.x));
    } else { const d = (P.sr.x - P.sl.x) * .45; e1 = { x: shM.x - d, y: chestY }; e2 = { x: shM.x + d, y: chestY }; }
    if (key === 'front') { P.cl = e1; P.cr = e2; } else { P.ul = e1; P.ur = e2; P.nk = { x: shM.x, y: shM.y - dist(P.sl, P.sr) * .14 }; }
  } else {
    const cx = (shM.x + hipM.x) / 2;
    if (mask) { P.cf = edge(cx, chestY, -1); P.cb = edge(cx, chestY, 1); }
    else { P.cf = { x: cx - W * .08, y: chestY }; P.cb = { x: cx + W * .08, y: chestY }; }
  }
  // A4-punten standaard op de borst/rug, om naar de hoeken van het blad te slepen
  const sw = dist(p(11), p(12)) * .4;
  if (!v.saved.obj) v.saved.obj = { k1: { x: shM.x - sw, y: chestY + sw * .3 }, k2: { x: shM.x + sw, y: chestY + sw * .3 } };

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

  const fullBody = Math.min(vis(27), vis(28)) > .5 && top > 2 && bot < H - 3;
  if (v.saved[v.method]) { P.k1 = { ...v.saved[v.method].k1 }; P.k2 = { ...v.saved[v.method].k2 }; }
  return { ok: true, fullBody };
}

export function setMethod(v, m) {
  v.saved[v.method] = { k1: { ...v.P.k1 }, k2: { ...v.P.k2 } };
  v.method = m;
  const s = v.saved[m];
  if (s) { v.P.k1 = { ...s.k1 }; v.P.k2 = { ...s.k2 }; }
  else { v.P.k1 = { x: v.W * .42, y: v.H * .4 }; v.P.k2 = { x: v.W * .58, y: v.H * .4 }; }
}

// ---------- Editor: foto met versleepbare punten ----------
const NS = 'http://www.w3.org/2000/svg';
export function makeEditor(root, onChange) {
  root.classList.add('editor');
  root.innerHTML = '<div class="wrap"><img alt="Foto met meetpunten"><svg aria-label="Meetpunten"></svg></div><div class="chips"></div><p class="hint">Sleep een punt, of kies een punt hieronder en tik op de foto om het daar te zetten.</p>';
  const wrap = root.querySelector('.wrap'), img = root.querySelector('img'), svg = root.querySelector('svg'), chips = root.querySelector('.chips');
  let v = null, sel = 'k1', drag = null, known = null, m = null, url = null;

  function setView(view, k) {
    v = view; known = k; sel = VIEWS[v.key].pts[0];
    refreshPhoto(); render();
  }
  function refreshPhoto() {
    if (!v) return;
    const c = renderPhoto(v, 1400);
    c.toBlob(b => { if (url) URL.revokeObjectURL(url); url = URL.createObjectURL(b); img.src = url; }, 'image/jpeg', .85);
    svg.setAttribute('viewBox', `0 0 ${v.W} ${v.H}`);
  }
  function keys() { return v.face.on ? [...VIEWS[v.key].pts, 'gz'] : VIEWS[v.key].pts; }
  function pos(k) { return k === 'gz' ? { x: v.face.cx, y: v.face.cy } : v.P[k]; }
  function setPos(k, q) { if (k === 'gz') { v.face.cx = q.x; v.face.cy = q.y; } else v.P[k] = q; }

  function render(meas) {
    if (!v) return;
    if (meas) m = meas;
    const P = v.P, r = v.W / (wrap.clientWidth || v.W) * 9, sw = r * .38, fs = r * 1.6;
    const L = (a, b, c, label, dash) => {
      const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
      return `<line x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" stroke="${c}" stroke-width="${sw}" ${dash ? `stroke-dasharray="${r} ${r * .6}"` : ''}/>` +
        (label ? `<text x="${mx}" y="${my - r * 1.1}" text-anchor="middle" font-size="${fs}" font-weight="700" font-family="Inter,sans-serif" fill="#fff" stroke="#000" stroke-width="${r * .45}" paint-order="stroke">${label}</text>` : '');
    };
    const s = scaleOf(v, known), cm = (a, b) => fmt(dist(a, b) * s);
    let g = '';
    const k2v = v.method === 'height' ? { x: P.k1.x, y: P.k2.y } : P.k2;
    g += L(P.k1, k2v, C.tape, fmt(v.method === 'height' ? known.height : known.obj) + ' cm', true);
    if (v.method === 'height') g += `<line x1="${P.k2.x - r * 3}" y1="${P.k2.y}" x2="${P.k2.x + r * 3}" y2="${P.k2.y}" stroke="${C.tape}" stroke-width="${sw}"/>`;
    if (v.key !== 'side') {
      const sh = dist(P.el, P.sl) < dist(P.el, P.sr) ? P.sl : P.sr;
      g += L(P.sl, P.sr, C.red, 'schouders ' + cm(P.sl, P.sr), true);
      if (v.key === 'back') g += L(P.nk, sh, C.red, cm(P.nk, sh));
      g += L(sh, P.el, C.red, cm(sh, P.el));
      g += L(P.el, P.wr, C.red, cm(P.el, P.wr));
      g += v.key === 'front' ? L(P.cl, P.cr, C.blue, 'borst ' + cm(P.cl, P.cr)) : L(P.ul, P.ur, C.blue, 'rug ' + cm(P.ul, P.ur));
    } else g += L(P.cf, P.cb, C.blue, 'diepte ' + cm(P.cf, P.cb));
    if (v.face.on) { const F = v.face; g += `<ellipse cx="${F.cx}" cy="${F.cy}" rx="${F.rx * F.size}" ry="${F.ry * F.size}" fill="none" stroke="#fff" stroke-width="${sw * .7}" stroke-dasharray="${r * .5} ${r * .5}"/>`; }
    for (const k of keys()) {
      const p = pos(k), on = k === sel;
      g += `<g class="pt" data-k="${k}"><circle class="h" cx="${p.x}" cy="${p.y}" r="${r * 2.6}"/>` +
        `<circle cx="${p.x}" cy="${p.y}" r="${on ? r * 1.25 : r}" fill="${DEFS[k].c}" stroke="${on ? '#fff' : '#000'}" stroke-width="${on ? r * .45 : r * .25}"/>` +
        `<circle cx="${p.x}" cy="${p.y}" r="${r * .22}" fill="#000"/></g>`;
    }
    svg.innerHTML = g;
    chips.innerHTML = keys().map(k => `<button type="button" data-k="${k}" aria-pressed="${k === sel}"><i style="background:${DEFS[k].c}"></i>${DEFS[k].n}</button>`).join('');
  }
  function toImg(e) {
    const pt = svg.createSVGPoint(); pt.x = e.clientX; pt.y = e.clientY;
    const q = pt.matrixTransform(svg.getScreenCTM().inverse());
    return { x: Math.max(0, Math.min(v.W, q.x)), y: Math.max(0, Math.min(v.H, q.y)) };
  }
  svg.addEventListener('pointerdown', e => {
    if (!v) return;
    const g = e.target.closest('.pt');
    if (g) { drag = g.dataset.k; sel = drag; svg.setPointerCapture(e.pointerId); }
    else { setPos(sel, toImg(e)); if (sel === 'gz') refreshPhoto(); onChange(); }
    e.preventDefault(); render();
  });
  svg.addEventListener('pointermove', e => { if (drag) { setPos(drag, toImg(e)); onChange(); } });
  const end = () => { if (drag === 'gz') refreshPhoto(); drag = null; };
  svg.addEventListener('pointerup', end); svg.addEventListener('pointercancel', end);
  chips.addEventListener('click', e => { const b = e.target.closest('button'); if (b) { sel = b.dataset.k; render(); } });
  const ro = new ResizeObserver(() => render()); ro.observe(wrap);
  return { setView, render, refreshPhoto, setKnown: k => { known = k; } };
}

// ---------- Export: pakket met foto's, punten en maten ----------
export async function buildPackage(views, known, meta) {
  const m = measures(views, known);
  const data = { app: 'tailor', versie: 1, datum: new Date().toLocaleString('nl-NL'), ...meta, lengte: known.height, voorwerp: known.obj, views: {}, maten: {} };
  for (const [t, v] of resultRows(m)) data.maten[t] = isFinite(v) ? +v.toFixed(1) : null;
  const photos = {};
  for (const k of ORDER) {
    const v = views[k]; if (!v) continue;
    const c = renderPhoto(v, 1600), f = c.width / v.W;
    photos[k] = c;
    const n = q => ({ x: +(q.x / v.W).toFixed(5), y: +(q.y / v.H).toFixed(5) });
    const P = {}; for (const p in v.P) P[p] = n(v.P[p]);
    data.views[k] = { method: v.method, P, face: v.face.on, img: c.toDataURL('image/jpeg', .85), w: c.width, h: c.height };
  }
  const sheet = await drawSheet(views, photos, m, known, meta);
  const stamp = (meta.naam || 'klant').replace(/[^\w-]+/g, '-').slice(0, 40);
  return {
    data, measures: m,
    files: [
      new File([await canvasBlob(sheet, .88)], `maatblad-${stamp}.jpg`, { type: 'image/jpeg' }),
      new File([JSON.stringify(data)], `maten-${stamp}.txt`, { type: 'text/plain' })
    ]
  };
}

// Overzichtsafbeelding: foto's met meetlijnen en de maten eronder.
async function drawSheet(views, photos, m, known, meta) {
  const ks = ORDER.filter(k => photos[k]), H = 900, pad = 24;
  const ws = ks.map(k => Math.round(photos[k].width * H / photos[k].height));
  const Wt = Math.max(900, ws.reduce((a, b) => a + b, 0) + pad * (ks.length + 1));
  const rows = resultRows(m);
  const c = document.createElement('canvas'); c.width = Wt; c.height = H + 2 * pad + 120 + rows.length * 44 + 60;
  const x = c.getContext('2d');
  x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
  x.fillStyle = '#f5c400'; x.fillRect(0, 0, c.width, 90);
  x.fillStyle = '#1a1600'; x.font = '800 40px Archivo, Arial, sans-serif'; x.fillText('Maatblad' + (meta.naam ? ' – ' + meta.naam : ''), pad, 58);
  x.font = '18px Inter, Arial, sans-serif'; x.fillText(meta.bedrijf + ' · ' + new Date().toLocaleDateString('nl-NL') + ' · lengte ' + fmt(known.height) + ' cm', pad, 82);
  let ox = pad; const oy = 90 + pad;
  ks.forEach((k, i) => {
    const v = views[k], w = ws[i], f = w / v.W;
    x.drawImage(photos[k], ox, oy, w, H);
    const P = v.P, q = p => [ox + p.x * f, oy + p.y * f];
    const line = (a, b, col) => { x.strokeStyle = col; x.lineWidth = 4; x.beginPath(); x.moveTo(...q(a)); x.lineTo(...q(b)); x.stroke(); };
    const k2v = v.method === 'height' ? { x: P.k1.x, y: P.k2.y } : P.k2;
    line(P.k1, k2v, C.tape);
    if (k !== 'side') {
      const sh = dist(P.el, P.sl) < dist(P.el, P.sr) ? P.sl : P.sr;
      line(P.sl, P.sr, C.red); line(sh, P.el, C.red); line(P.el, P.wr, C.red);
      if (k === 'back') line(P.nk, sh, C.red);
      k === 'front' ? line(P.cl, P.cr, C.blue) : line(P.ul, P.ur, C.blue);
    } else line(P.cf, P.cb, C.blue);
    for (const p in P) { x.fillStyle = DEFS[p].c; x.beginPath(); x.arc(...q(P[p]), 7, 0, 7); x.fill(); x.strokeStyle = '#000'; x.lineWidth = 2; x.stroke(); }
    x.fillStyle = '#000'; x.font = '600 20px Inter, Arial, sans-serif'; x.fillText(VIEWS[k].naam + (v.method === 'height' ? ' · schaal: lengte' : ' · schaal: ' + fmt(known.obj) + ' cm'), ox, oy + H + 28);
    ox += w + pad;
  });
  let y = oy + H + 80;
  for (const [t, v, d, key] of rows) {
    x.fillStyle = key ? '#b38f00' : '#18181b'; x.font = (key ? '800 ' : '700 ') + '26px Archivo, Arial, sans-serif';
    x.fillText(t, pad, y); x.fillText(isFinite(v) ? fmt(v) + ' cm' : '–', pad + 340, y);
    x.fillStyle = '#5b5b63'; x.font = '18px Inter, Arial, sans-serif'; x.fillText(d, pad + 520, y);
    y += 44;
  }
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
    const v = newView(k, base.width, base.height);
    v.base = base; v.method = e.method; v.face.on = false; // gezicht is al vervaagd
    for (const p in e.P) v.P[p] = { x: e.P[p].x * base.width, y: e.P[p].y * base.height };
    views[k] = v;
  }
  return { data: d, views, known: { height: d.lengte, obj: d.voorwerp } };
}
