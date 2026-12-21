import { CONFIG } from './config.js';
import { VIEWS, ORDER, newView, toBase, autoPlace, setMethod, makeEditor, measures, renderResults, buildPackage, landmarker } from './core.js';

const $ = id => document.getElementById(id);
const screens = ['s-start', 's-cam', 's-edit', 's-send'];
const show = id => { for (const s of screens) $(s).hidden = s !== id; window.scrollTo(0, 0); };

// ---------- teksten uit de configuratie ----------
$('leeftijdtxt').textContent = `Ik ben ${CONFIG.minimumLeeftijd} jaar of ouder, of een ouder of verzorger doet dit samen met mij.`;
$('akkoordtxt').innerHTML = '';
$('akkoordtxt').append(`Ik geef ${CONFIG.bedrijf} toestemming om mijn foto's (met onherkenbaar gezicht) en maten te gebruiken om mijn maat te bepalen. Ze worden uiterlijk na ${CONFIG.bewaartermijn} verwijderd. `);
const pl = document.createElement('a'); pl.href = 'privacy.html'; pl.textContent = 'Lees de privacyverklaring'; $('akkoordtxt').append(pl, '.');
$('foot').textContent = CONFIG.bedrijf;

// ---------- toestand ----------
const S = { naam: '', views: { front: null, back: null, side: null }, idx: 0, known: { height: 180, obj: 29.7 } };
try { const o = JSON.parse(localStorage.getItem('tailor-start') || '{}'); if (o.naam) $('naam').value = o.naam; if (o.lengte) $('lengte').value = o.lengte; } catch {}
const cur = () => ORDER[S.idx];

function steps() {
  $('steps').innerHTML = '';
  ORDER.forEach((k, i) => {
    const s = document.createElement('span'); s.textContent = (i + 1) + ' ' + VIEWS[k].naam;
    s.className = i === S.idx && $('s-send').hidden ? 'on' : i < S.idx ? 'done' : '';
    $('steps').append(s);
  });
  const s = document.createElement('span'); s.textContent = '4 Versturen'; if (!$('s-send').hidden) s.className = 'on'; $('steps').append(s);
}

// ---------- start ----------
$('startform').addEventListener('submit', async e => {
  e.preventDefault();
  S.naam = $('naam').value.trim(); S.known.height = +$('lengte').value;
  try { localStorage.setItem('tailor-start', JSON.stringify({ naam: S.naam, lengte: S.known.height })); } catch {}
  // iPhone: toestemming voor de bewegingssensor (waterpas) moet bij een tik gevraagd worden
  try { if (typeof DeviceMotionEvent !== 'undefined' && DeviceMotionEvent.requestPermission) await DeviceMotionEvent.requestPermission(); } catch {}
  S.idx = 0; openCam();
});

// ---------- camera ----------
const TIPS = {
  front: ['Recht voor de camera, voeten op heupbreedte.', 'Armen gestrekt schuin omlaag, los van je lichaam.', 'Kijk recht vooruit, schouders ontspannen.'],
  back: ['Rug naar de camera, voeten op heupbreedte.', 'Armen gestrekt schuin omlaag, los van je lichaam.', 'Haar uit je nek. A4-blad tussen de schouderbladen als je dat hebt.'],
  side: ['Een kwartslag draaien: je zij naar de camera.', 'Armen ontspannen langs je lichaam.', 'Normaal uitademen, niet je buik intrekken.']
};
let stream = null, facing = 'environment', live = null, loop = 0, armed = false, counting = false, okSince = 0, sound = true, wake = null;
const tilt = { pitch: null, roll: null };

function say(t) {
  if (!sound || !('speechSynthesis' in window)) return;
  const now = Date.now(); if (say.last === t && now - say.at < 5000) return;
  say.last = t; say.at = now;
  speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(t); u.lang = 'nl-NL'; speechSynthesis.speak(u);
}

async function openCam() {
  const k = cur();
  show('s-cam'); steps();
  $('camtitle').textContent = `Foto ${S.idx + 1} van 3: ${VIEWS[k].naam}`;
  $('camtips').innerHTML = TIPS[k].map(t => `<li>${t}</li>`).join('');
  $('skip').hidden = k === 'front';
  armed = false; $('timer').textContent = 'Zelfontspanner';
  await startStream();
  loadLive();
}
async function startStream() {
  stopStream();
  try {
    stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: facing, width: { ideal: 1920 }, height: { ideal: 1920 } }, audio: false });
    const v = $('video'); v.srcObject = stream; await v.play();
    v.classList.toggle('mirror', facing === 'user'); $('skel').classList.toggle('mirror', facing === 'user');
    const set = () => { if (v.videoWidth) { $('cam').style.aspectRatio = v.videoWidth + '/' + v.videoHeight; $('cam').style.maxWidth = `calc(72vh * ${v.videoWidth / v.videoHeight})`; $('skel').width = v.videoWidth; $('skel').height = v.videoHeight; } };
    v.onloadedmetadata = set; set();
    try { wake = await navigator.wakeLock?.request('screen'); } catch {}
    msg('Ga in positie staan.');
  } catch (err) {
    msg('Geen toegang tot de camera. Sta de camera toe in je browser, of kies een bestaande foto.');
  }
}
function stopStream() {
  cancelAnimationFrame(loop); loop = 0;
  if (stream) stream.getTracks().forEach(t => t.stop()); stream = null;
  try { wake?.release(); } catch {} wake = null;
}
function msg(t, good) { $('msg').textContent = t; $('msg').classList.toggle('good', !!good); }

async function loadLive() {
  if (!live) {
    $('loadbox').hidden = false;
    try {
      live = await landmarker('live', f => { $('loadbar').style.width = Math.round(f * 100) + '%'; $('loadtxt').textContent = `Herkenning laden… ${Math.round(f * 100)}%`; });
    } catch (e) { console.error(e); $('loadtxt').textContent = 'Live houdingshulp werkt niet op dit toestel. Je kunt wel foto\'s maken.'; return; }
    $('loadbox').hidden = true;
  }
  let last = 0;
  const tick = t => {
    loop = requestAnimationFrame(tick);
    const v = $('video');
    if (!stream || v.readyState < 2 || t - last < 140) return;
    last = t;
    let r; try { r = live.detectForVideo(v, performance.now()); } catch { return; }
    evaluate(r && r.landmarks && r.landmarks[0]);
  };
  cancelAnimationFrame(loop); loop = requestAnimationFrame(tick);
}

// Beoordeel houding en camerastand; geef aanwijzingen.
function evaluate(a) {
  const c = $('skel'), x = c.getContext('2d'); x.clearRect(0, 0, c.width, c.height);
  const k = cur(); let problem = null;
  if (!a) problem = 'Ik zie je nog niet. Ga verder naar achteren en zorg voor goed licht.';
  else {
    const vis = i => a[i].visibility ?? 1, inF = i => a[i].x > .01 && a[i].x < .99 && a[i].y > .01 && a[i].y < .99;
    // skelet
    const pairs = [[11, 12], [11, 13], [13, 15], [12, 14], [14, 16], [11, 23], [12, 24], [23, 24], [23, 25], [25, 27], [24, 26], [26, 28]];
    x.lineWidth = Math.max(3, c.width / 200); x.strokeStyle = 'rgba(245,196,0,.9)';
    for (const [i, j] of pairs) { x.beginPath(); x.moveTo(a[i].x * c.width, a[i].y * c.height); x.lineTo(a[j].x * c.width, a[j].y * c.height); x.stroke(); }
    const sw = Math.abs(a[11].x - a[12].x), torso = Math.abs((a[23].y + a[24].y) / 2 - (a[11].y + a[12].y) / 2);
    const headTop = a[0].y - torso * .55;
    if (!(inF(27) && inF(28) && vis(27) > .5 && vis(28) > .5) || headTop < .01) problem = 'Je staat niet helemaal in beeld. Ga verder naar achteren.';
    else if ((a[27].y - headTop) < .55) problem = 'Kom iets dichterbij, je bent erg klein in beeld.';
    else if (Math.abs((a[11].x + a[12].x) / 2 - .5) > .18) problem = 'Ga meer in het midden van het beeld staan.';
    else if (k !== 'side') {
      if (sw / torso < .45) problem = k === 'front' ? 'Draai je recht naar de camera.' : 'Draai je rug recht naar de camera.';
      else {
        const gap = sw * .25;
        const away = Math.min(Math.abs(a[15].x - a[23].x), Math.abs(a[15].x - a[24].x)) > gap && Math.min(Math.abs(a[16].x - a[23].x), Math.abs(a[16].x - a[24].x)) > gap;
        if (!away) problem = 'Houd je armen iets verder van je lichaam.';
        else if (a[15].y < a[11].y || a[16].y < a[12].y) problem = 'Laat je armen iets zakken, schuin omlaag.';
      }
    } else if (sw / torso > .3) problem = 'Draai een kwartslag, met je zij naar de camera.';
  }
  // waterpas
  let levelOk = true;
  if (tilt.pitch !== null) {
    levelOk = Math.abs(tilt.pitch) < 3 && Math.abs(tilt.roll) < 3;
    if (!problem && !levelOk) problem = Math.abs(tilt.pitch) >= 3 ? (tilt.pitch > 0 ? 'Kantel de telefoon iets naar achteren, hij moet recht staan.' : 'Kantel de telefoon iets naar voren, hij moet recht staan.') : 'Houd de telefoon recht, hij staat scheef.';
  }
  const ok = !problem;
  if (ok) msg(armed ? 'Goed zo, blijf zo staan.' : 'Goed! Je kunt de foto maken.', true); else msg(problem);
  if (armed && !counting) {
    if (ok) { if (!okSince) okSince = Date.now(); if (Date.now() - okSince > 800) countdown(); }
    else { okSince = 0; say(problem); }
  }
  evaluate.ok = ok;
}

addEventListener('devicemotion', e => {
  const g = e.accelerationIncludingGravity; if (!g || g.x === null) return;
  const n = Math.hypot(g.x, g.y, g.z) || 1;
  tilt.pitch = Math.asin(Math.max(-1, Math.min(1, g.z / n))) * 180 / Math.PI;
  const r = Math.atan2(g.x, g.y) * 180 / Math.PI;
  tilt.roll = r - Math.round(r / 90) * 90;
  const L = $('level'), i = L.querySelector('i');
  i.style.transform = `translate(${Math.max(-24, Math.min(24, tilt.roll * 3))}px,${Math.max(-24, Math.min(24, -tilt.pitch * 3))}px)`;
  L.classList.toggle('good', Math.abs(tilt.pitch) < 3 && Math.abs(tilt.roll) < 3);
  $('leveltxt').textContent = `${Math.round(Math.abs(tilt.pitch))}° · ${Math.round(Math.abs(tilt.roll))}°`;
});

async function countdown() {
  counting = true; const c = $('count'); c.hidden = false;
  for (const n of [3, 2, 1]) {
    c.textContent = n; say(String(n));
    await new Promise(r => setTimeout(r, 1000));
    if (!evaluate.ok) { c.hidden = true; counting = false; okSince = 0; return; }
  }
  c.hidden = true; counting = false; armed = false; $('timer').textContent = 'Zelfontspanner';
  say('Klik. Foto gemaakt.');
  capture();
}

$('timer').addEventListener('click', () => {
  armed = !armed; okSince = 0;
  $('timer').textContent = armed ? 'Zelfontspanner stoppen' : 'Zelfontspanner';
  if (armed) say('Ga in positie staan. De foto wordt gemaakt zodra alles goed is.');
});
$('shoot').addEventListener('click', () => capture());
$('flip').addEventListener('click', () => { facing = facing === 'user' ? 'environment' : 'user'; startStream(); });
$('sound').addEventListener('click', e => { sound = !sound; e.target.textContent = sound ? 'Geluid aan' : 'Geluid uit'; e.target.setAttribute('aria-pressed', sound); });
$('skip').addEventListener('click', () => { stopStream(); S.views[cur()] = null; nextView(); });
$('pick').addEventListener('change', async e => { const f = e.target.files[0]; e.target.value = ''; if (f) { stopStream(); await useBase(await toBase(f)); } });

async function capture() {
  const v = $('video'); if (!stream || !v.videoWidth) return;
  const base = await toBase(v);
  stopStream();
  await useBase(base);
}

// ---------- controleren ----------
const editor = makeEditor($('editor'), () => update());
const MHELP = {
  height: 'Geel punt boven op je hoofd (op de schedel, niet op het haar) en onder je voetzool. Alleen de hoogte telt.',
  obj: 'Zet de gele punten op twee hoeken van het A4-blad, langs de kant die je hierboven kiest.'
};

async function useBase(base) {
  const k = cur();
  const v = newView(k, base.width, base.height); v.base = base;
  S.views[k] = v;
  show('s-edit'); steps();
  $('edittitle').textContent = `${VIEWS[k].naam}: punten controleren`;
  $('editstatus').textContent = 'Punten zoeken…';
  editor.setView(v, S.known); syncControls(); update();
  try {
    const r = await autoPlace(v, f => { $('editstatus').textContent = `Herkenning laden… ${Math.round(f * 100)}%`; });
    if (!r.ok) $('editstatus').textContent = 'Ik kon je niet herkennen. Zet de punten zelf op de juiste plek.';
    else {
      if (!r.fullBody && v.method === 'height') { setMethod(v, 'obj'); }
      $('editstatus').textContent = (k === 'front'
        ? 'Controleer de rode schouderpunten (uiterste botpunt van de schouder) en de blauwe punten (zijkanten van de borst, net onder de oksels).'
        : k === 'back'
          ? 'Controleer de schouderpunten, de nekwervel (het uitstekende botje onderaan je nek) en de blauwe punten (zijkanten van de rug, onder de oksels).'
          : 'Controleer de blauwe punten: voorkant van de borst en de rug, op dezelfde hoogte als op de voorfoto.')
        + (!r.fullBody ? ' Je staat niet helemaal in beeld: gebruik het A4-blad als schaal.' : '');
    }
  } catch (e) {
    console.error(e);
    $('editstatus').textContent = 'Automatisch zoeken lukt niet op dit toestel. Zet de punten zelf op de juiste plek.';
  }
  editor.setView(v, S.known); syncControls(); update();
}

function syncControls() {
  const v = S.views[cur()]; if (!v) return;
  document.querySelectorAll('#mseg button').forEach(b => b.setAttribute('aria-pressed', b.dataset.m === v.method));
  $('objbox').hidden = v.method !== 'obj';
  $('objp').value = String(S.known.obj);
  $('mhelp').textContent = MHELP[v.method];
  $('faceon').checked = v.face.on; $('facesize').value = v.face.size;
}
function update() {
  editor.setKnown(S.known);
  const m = measures(S.views, S.known);
  editor.render(m);
  renderResults($('res'), m);
}
$('mseg').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; setMethod(S.views[cur()], b.dataset.m); syncControls(); update(); });
$('objp').addEventListener('change', () => { S.known.obj = +$('objp').value; update(); });
$('faceon').addEventListener('change', () => { const v = S.views[cur()]; v.face.on = $('faceon').checked; editor.refreshPhoto(); update(); });
$('facesize').addEventListener('input', () => { const v = S.views[cur()]; v.face.size = +$('facesize').value; update(); });
$('facesize').addEventListener('change', () => editor.refreshPhoto());
$('retake').addEventListener('click', () => { S.views[cur()] = null; openCam(); });
$('prev').addEventListener('click', () => { if (S.idx > 0) goView(S.idx - 1); else { show('s-start'); steps(); } });
$('next').addEventListener('click', () => nextView());

function goView(i) {
  S.idx = i; const v = S.views[ORDER[i]];
  if (v) { show('s-edit'); steps(); $('edittitle').textContent = `${VIEWS[v.key].naam}: punten controleren`; $('editstatus').textContent = ''; editor.setView(v, S.known); syncControls(); update(); }
  else openCam();
}
function nextView() {
  if (S.idx < ORDER.length - 1) goView(S.idx + 1);
  else toSend();
}

// ---------- versturen ----------
let pkg = null;
async function toSend() {
  show('s-send'); S.idx = ORDER.length; steps();
  $('sendstatus').textContent = 'Maatblad maken…';
  pkg = await buildPackage(S.views, S.known, { naam: S.naam, bedrijf: CONFIG.bedrijf });
  renderResults($('res2'), pkg.measures);
  $('sheet').src = URL.createObjectURL(pkg.files[0]);
  $('sendtxt').textContent = `Je stuurt twee bestanden naar ${CONFIG.bedrijf}: het maatblad (foto's met onherkenbaar gezicht en je maten) en een gegevensbestand waarmee de maten nagekeken kunnen worden.` + (CONFIG.telefoon ? ` Stuur ze via WhatsApp naar ${CONFIG.telefoon}` + (CONFIG.email ? ` of per e-mail naar ${CONFIG.email}.` : '.') : CONFIG.email ? ` Stuur ze per e-mail naar ${CONFIG.email}.` : '');
  $('sendstatus').textContent = '';
  const canShare = navigator.canShare && navigator.canShare({ files: pkg.files });
  $('send').hidden = !canShare;
  const dl = $('dl'); dl.innerHTML = ''; dl.hidden = !!canShare;
  if (!canShare) {
    for (const f of pkg.files) { const a = document.createElement('a'); a.className = 'btn alt'; a.href = URL.createObjectURL(f); a.download = f.name; a.textContent = 'Download ' + f.name; dl.append(a); }
    $('sendstatus').textContent = 'Delen gaat op dit toestel niet direct. Download beide bestanden en voeg ze toe aan een e-mail of WhatsApp-bericht.';
  }
}
$('send').addEventListener('click', async () => {
  try {
    await navigator.share({ files: pkg.files, title: `Maten ${S.naam}`, text: `Maten van ${S.naam} voor ${CONFIG.bedrijf}` });
    $('sendstatus').textContent = 'Gedeeld. Controleer in de app die je koos of het bericht echt verstuurd is.';
  } catch (e) {
    if (e.name !== 'AbortError') $('sendstatus').textContent = 'Delen lukte niet: ' + e.message;
  }
});
$('back').addEventListener('click', () => goView(0));
$('restart').addEventListener('click', () => { S.views = { front: null, back: null, side: null }; S.idx = 0; show('s-start'); steps(); });

steps();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
