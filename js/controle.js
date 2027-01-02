import { CONFIG } from './config.js';
import { VIEWS, ORDER, makeEditor, measures, renderResults, readPackage, buildPackage, scaleNote, manualMarker, diagAngle } from './core.js';

const $ = id => document.getElementById(id);
$('foot').textContent = CONFIG.bedrijf;
let S = null, cur = 'front';
const editor = makeEditor($('editor'), () => update(), { pc: true });

$('open').addEventListener('change', async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  $('openstatus').textContent = 'Openen…';
  try {
    S = await readPackage(await f.text());
    $('who').textContent = (S.data.naam || 'Klant') + ' · ' + (S.data.datum || '');
    $('lengte').value = S.known.height; $('merkcm').value = S.known.marker; $('obj').value = String(S.known.obj);
    const o = $('orig'); o.innerHTML = '';
    for (const [k, v] of Object.entries(S.data.maten || {})) { const p = document.createElement('div'); p.textContent = `${k}: ${v === null ? '–' : String(v).replace('.', ',') + ' cm'}`; o.append(p); }
    const vs = $('vseg'); vs.innerHTML = '';
    for (const k of ORDER) { const b = document.createElement('button'); b.type = 'button'; b.dataset.v = k; b.textContent = VIEWS[k].naam; b.disabled = !S.views[k]; vs.append(b); }
    $('s-open').hidden = true; $('s-check').hidden = false;
    pick(ORDER.find(k => S.views[k]));
    $('openstatus').textContent = '';
  } catch (err) { $('openstatus').textContent = 'Dit bestand kan niet geopend worden: ' + err.message; }
});
function pick(k) {
  cur = k; editor.setView(S.views[k], S.known);
  document.querySelectorAll('#vseg button').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === k));
  sync(); update();
}
function sync() {
  const v = S.views[cur];
  document.querySelectorAll('#mseg button').forEach(b => { b.setAttribute('aria-pressed', b.dataset.m === v.method); b.disabled = b.dataset.m === 'marker' && !v.marker; });
  $('manmark').textContent = v.marker ? 'Merkteken-punten verschuiven' : 'Merkteken zelf aanwijzen';
  $('hoekbox').hidden = cur !== 'diag';
  if (cur === 'diag') {
    const saved = v.angle; delete v.angle;
    const est = diagAngle(S.views, S.known); v.angle = saved;
    $('hoek').placeholder = Math.round(est.deg);
    $('hoek').value = isFinite(saved) ? saved : '';
    $('hoektxt').textContent = `Door de app ${est.bron === 'gemeten' ? 'gemeten' : 'aangenomen'}: ${Math.round(est.deg)}°. Laat leeg om die waarde te gebruiken, of vul zelf een hoek in.`;
  }
}
$('hoek').addEventListener('input', () => { const v = S.views.diag, n = parseFloat($('hoek').value); if (isFinite(n) && n >= 25 && n <= 65) v.angle = n; else delete v.angle; update(); });
function update() {
  if (!S) return; editor.setKnown(S.known);
  editor.render(); renderResults($('res'), measures(S.views, S.known));
  const n = scaleNote(S.views[cur], S.known); $('scalenote').textContent = n; $('scalenote').style.color = /Let op/.test(n) ? 'var(--red)' : '';
}
$('vseg').addEventListener('click', e => { const b = e.target.closest('button'); if (b && !b.disabled) pick(b.dataset.v); });
$('mseg').addEventListener('click', e => { const b = e.target.closest('button'); if (!b || b.disabled) return; S.views[cur].method = b.dataset.m; sync(); update(); });
$('manmark').addEventListener('click', () => {
  const v = S.views[cur];
  if (!v.marker) manualMarker(v); else v.method = 'marker';
  sync(); editor.setView(v, S.known); update();
});
$('lengte').addEventListener('input', () => { S.known.height = +$('lengte').value; update(); });
$('merkcm').addEventListener('input', () => { S.known.marker = +$('merkcm').value || 16; update(); });
$('obj').addEventListener('change', () => { S.known.obj = +$('obj').value; update(); });
$('other').addEventListener('click', () => { $('s-check').hidden = true; $('s-open').hidden = false; });
$('save').addEventListener('click', async () => {
  const p = await buildPackage(S.views, S.known, { naam: (S.data.naam || 'klant') + ' (gecontroleerd)', bedrijf: CONFIG.bedrijf });
  const dl = $('dl'); dl.innerHTML = '';
  for (const f of p.files) { const a = document.createElement('a'); a.className = 'btn alt'; a.href = URL.createObjectURL(f); a.download = f.name; a.textContent = 'Download ' + f.name; dl.append(a); }
});
