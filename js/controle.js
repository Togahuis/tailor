import { CONFIG } from './config.js';
import { VIEWS, ORDER, makeEditor, measures, renderResults, setMethod, readPackage, buildPackage } from './core.js';

const $ = id => document.getElementById(id);
$('foot').textContent = CONFIG.bedrijf; $('term').textContent = CONFIG.bewaartermijn;
let S = null, cur = 'front';
const editor = makeEditor($('editor'), () => update());

$('open').addEventListener('change', async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  $('openstatus').textContent = 'Openen…';
  try {
    S = await readPackage(await f.text());
    $('who').textContent = (S.data.naam || 'Klant') + ' · ' + (S.data.datum || '');
    $('lengte').value = S.known.height; $('obj').value = String(S.known.obj);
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
function sync() { document.querySelectorAll('#mseg button').forEach(b => b.setAttribute('aria-pressed', b.dataset.m === S.views[cur].method)); }
function update() { if (!S) return; editor.setKnown(S.known); const m = measures(S.views, S.known); editor.render(m); renderResults($('res'), m); }
$('vseg').addEventListener('click', e => { const b = e.target.closest('button'); if (b && !b.disabled) pick(b.dataset.v); });
$('mseg').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; setMethod(S.views[cur], b.dataset.m); sync(); update(); });
$('lengte').addEventListener('input', () => { S.known.height = +$('lengte').value; update(); });
$('obj').addEventListener('change', () => { S.known.obj = +$('obj').value; update(); });
$('other').addEventListener('click', () => { $('s-check').hidden = true; $('s-open').hidden = false; });
$('save').addEventListener('click', async () => {
  const p = await buildPackage(S.views, S.known, { naam: (S.data.naam || 'klant') + ' (gecontroleerd)', bedrijf: CONFIG.bedrijf });
  const dl = $('dl'); dl.innerHTML = '';
  for (const f of p.files) { const a = document.createElement('a'); a.className = 'btn alt'; a.href = URL.createObjectURL(f); a.download = f.name; a.textContent = 'Download ' + f.name; dl.append(a); }
});
