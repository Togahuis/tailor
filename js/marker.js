// Herkenning van het geprinte merkteken: 2 x 2 vakken van 8 cm, linksboven en rechtsonder zwart.
// Werkt op het toestel zelf, zonder bibliotheek.

export const MARKER_CM = 16; // afstand over elke as van het merkteken

// Zoek het merkteken in een canvas. Geeft null of {pts, axes:[L1,L2], ratio, cmPerPx}.
export function detectMarker(canvas) {
  const W = canvas.width, H = canvas.height;
  const d = canvas.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, W, H).data;
  const g = new Float32Array(W * H);
  for (let i = 0, j = 0; i < g.length; i++, j += 4) g[i] = .299 * d[j] + .587 * d[j + 1] + .114 * d[j + 2];

  // integraalbeeld voor een lokaal gemiddelde
  const IW = W + 1, I = new Float64Array(IW * (H + 1));
  for (let y = 0; y < H; y++) { let row = 0; for (let x = 0; x < W; x++) { row += g[y * W + x]; I[(y + 1) * IW + x + 1] = I[y * IW + x + 1] + row; } }
  const h = Math.max(20, Math.round(Math.min(W, H) / 8));
  const dark = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) {
    const y0 = Math.max(0, y - h), y1 = Math.min(H, y + h + 1);
    for (let x = 0; x < W; x++) {
      const x0 = Math.max(0, x - h), x1 = Math.min(W, x + h + 1);
      const s = I[y1 * IW + x1] - I[y0 * IW + x1] - I[y1 * IW + x0] + I[y0 * IW + x0];
      const m = s / ((x1 - x0) * (y1 - y0)), v = g[y * W + x];
      dark[y * W + x] = (v < m - 18 && v < 140) || v < 45 ? 1 : 0;
    }
  }
  const tryOnce = bin => findPair(bin, W, H);
  let res = tryOnce(dark);
  if (!res) res = tryOnce(erode(dark, W, H));
  if (!res) return null;

  // subpixel-verfijning op de grijswaarden
  const r = Math.max(4, Math.min(18, Math.round(res.side * .12)));
  const P = {}; for (const k in res.pts) P[k] = refine(g, W, H, res.pts[k], r);
  const L1 = Math.hypot(P.a1.x - P.b1.x, P.a1.y - P.b1.y), L2 = Math.hypot(P.a2.x - P.b2.x, P.a2.y - P.b2.y);
  const L = Math.max(L1, L2);
  return { pts: P, axes: [L1, L2], ratio: Math.min(L1, L2) / L, cmPerPx: MARKER_CM / L };
}

function erode(b, W, H) {
  const o = new Uint8Array(W * H);
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) { const i = y * W + x; o[i] = b[i] & b[i - 1] & b[i + 1] & b[i - W] & b[i + W]; }
  return o;
}

// Vind twee zwarte vierkanten die elkaar in één hoek raken.
function findPair(bin, W, H) {
  const lab = new Int32Array(W * H), stack = new Int32Array(W * H);
  const DIRS = 16, cs = [], sn = [];
  for (let k = 0; k < DIRS; k++) { cs.push(Math.cos(k * Math.PI * 2 / DIRS)); sn.push(Math.sin(k * Math.PI * 2 / DIRS)); }
  const comps = [], minA = Math.max(150, W * H / 40000), maxA = W * H / 6;
  let n = 0;
  for (let s = 0; s < W * H; s++) {
    if (!bin[s] || lab[s]) continue;
    n++; let sp = 0; stack[sp++] = s; lab[s] = n;
    let area = 0, sx = 0, sy = 0; const best = new Float64Array(DIRS).fill(-Infinity), bp = new Int32Array(DIRS);
    while (sp) {
      const i = stack[--sp], x = i % W, y = (i / W) | 0;
      area++; sx += x; sy += y;
      for (let k = 0; k < DIRS; k++) { const v = cs[k] * x + sn[k] * y; if (v > best[k]) { best[k] = v; bp[k] = i; } }
      if (x > 0 && bin[i - 1] && !lab[i - 1]) { lab[i - 1] = n; stack[sp++] = i - 1; }
      if (x < W - 1 && bin[i + 1] && !lab[i + 1]) { lab[i + 1] = n; stack[sp++] = i + 1; }
      if (y > 0 && bin[i - W] && !lab[i - W]) { lab[i - W] = n; stack[sp++] = i - W; }
      if (y < H - 1 && bin[i + W] && !lab[i + W]) { lab[i + W] = n; stack[sp++] = i + W; }
    }
    if (area < minA || area > maxA) continue;
    const ext = [...bp].map(i => ({ x: i % W, y: (i / W) | 0 }));
    const q = quad(ext, { x: sx / area, y: sy / area });
    if (!q) continue;
    const qa = Math.abs(shoelace(q));
    const fill = area / qa;
    if (fill < .82 || fill > 1.22) continue;
    const sides = q.map((p, i) => Math.hypot(p.x - q[(i + 1) % 4].x, p.y - q[(i + 1) % 4].y));
    if (Math.max(...sides) / Math.min(...sides) > 2.2) continue;
    comps.push({ q, area, c: { x: sx / area, y: sy / area }, side: Math.sqrt(qa) });
  }
  let best = null;
  for (let i = 0; i < comps.length; i++) for (let j = i + 1; j < comps.length; j++) {
    const A = comps[i], B = comps[j];
    const ar = A.area / B.area; if (ar < .5 || ar > 2) continue;
    let dm = Infinity, ia = 0, ib = 0;
    for (let a = 0; a < 4; a++) for (let b = 0; b < 4; b++) { const dd = Math.hypot(A.q[a].x - B.q[b].x, A.q[a].y - B.q[b].y); if (dd < dm) { dm = dd; ia = a; ib = b; } }
    const side = Math.min(A.side, B.side);
    if (dm > side * .25) continue;
    const X = { x: (A.q[ia].x + B.q[ib].x) / 2, y: (A.q[ia].y + B.q[ib].y) / 2 };
    const va = { x: A.c.x - X.x, y: A.c.y - X.y }, vb = { x: B.c.x - X.x, y: B.c.y - X.y };
    const cosv = (va.x * vb.x + va.y * vb.y) / (Math.hypot(va.x, va.y) * Math.hypot(vb.x, vb.y));
    if (cosv > -.85) continue;
    const score = dm / side + (1 + cosv);
    if (!best || score < best.score) best = { score, A, B, ia, ib, X };
  }
  if (!best) return null;
  const { A, B, ia, ib, X } = best;
  const a1 = A.q[(ia + 1) % 4], a2 = A.q[(ia + 3) % 4];
  let b1 = B.q[(ib + 1) % 4], b2 = B.q[(ib + 3) % 4];
  // b1 moet tegenover a1 liggen (door X heen)
  const opp = (p, q) => { const u = { x: p.x - X.x, y: p.y - X.y }, w = { x: q.x - X.x, y: q.y - X.y }; return (u.x * w.x + u.y * w.y) / (Math.hypot(u.x, u.y) * Math.hypot(w.x, w.y)); };
  if (opp(a1, b1) > opp(a1, b2)) [b1, b2] = [b2, b1];
  return { pts: { x: X, oa: A.q[(ia + 2) % 4], ob: B.q[(ib + 2) % 4], a1, b1, a2, b2 }, side: (A.side + B.side) / 2 };
}

function shoelace(q) { let s = 0; for (let i = 0; i < q.length; i++) { const a = q[i], b = q[(i + 1) % q.length]; s += a.x * b.y - b.x * a.y; } return s / 2; }

// Vier hoekpunten uit randpunten: verste punt, het verste daarvan, en de verste aan weerszijden van die diagonaal.
function quad(pts, c) {
  const dd = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  let p1 = pts[0]; for (const p of pts) if (dd(p, c) > dd(p1, c)) p1 = p;
  let p3 = pts[0]; for (const p of pts) if (dd(p, p1) > dd(p3, p1)) p3 = p;
  const L = dd(p1, p3); if (L < 4) return null;
  const side = p => ((p3.x - p1.x) * (p.y - p1.y) - (p3.y - p1.y) * (p.x - p1.x)) / L;
  let p2 = null, p4 = null, m2 = 0, m4 = 0;
  for (const p of pts) { const s = side(p); if (s > m2) { m2 = s; p2 = p; } if (-s > m4) { m4 = -s; p4 = p; } }
  if (!p2 || !p4 || m2 < L * .2 || m4 < L * .2) return null;
  return [p1, p2, p3, p4];
}

// Hoekpunt verfijnen tot op een fractie van een pixel (zoals cornerSubPix).
function refine(g, W, H, p, r) {
  let q = { x: p.x, y: p.y };
  for (let it = 0; it < 10; it++) {
    let a = 0, b = 0, c = 0, bx = 0, by = 0;
    const cx = Math.round(q.x), cy = Math.round(q.y);
    for (let y = cy - r; y <= cy + r; y++) {
      if (y < 1 || y >= H - 1) continue;
      for (let x = cx - r; x <= cx + r; x++) {
        if (x < 1 || x >= W - 1) continue;
        const gx = (g[y * W + x + 1] - g[y * W + x - 1]) / 2, gy = (g[(y + 1) * W + x] - g[(y - 1) * W + x]) / 2;
        a += gx * gx; b += gx * gy; c += gy * gy; bx += gx * gx * x + gx * gy * y; by += gx * gy * x + gy * gy * y;
      }
    }
    const det = a * c - b * b; if (det < 1e-6) break;
    const n = { x: (c * bx - b * by) / det, y: (a * by - b * bx) / det };
    if (Math.hypot(n.x - p.x, n.y - p.y) > r) break;
    const mv = Math.hypot(n.x - q.x, n.y - q.y); q = n;
    if (mv < .01) break;
  }
  return q;
}
