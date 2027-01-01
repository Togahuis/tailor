import { CONFIG } from './config.js';
import { ZINNEN } from './stem.js';
import { VIEWS, ORDER, newView, toBase, autoPlace, makeEditor, measures, renderResults, buildPackage, landmarker, scaleNote, chestFrac, chestAboveHip, cropView } from './core.js';

const $ = id => document.getElementById(id);
const screens = ['s-start', 's-cam', 's-edit', 's-send'];
const show = id => { for (const s of screens) $(s).hidden = s !== id; window.scrollTo(0, 0); };

// ---------- teksten uit de configuratie ----------
$('leeftijdtxt').textContent = `Ik ben ${CONFIG.minimumLeeftijd} jaar of ouder, of een ouder of verzorger doet dit samen met mij.`;
$('akkoordtxt').append(`Ik geef ${CONFIG.bedrijf} toestemming om mijn foto's (met onherkenbaar gezicht) en maten te gebruiken om mijn maat te bepalen. Ze worden uiterlijk ${CONFIG.bewaartermijn.replace(/\bje\b/, "mijn")} verwijderd. `);
const pl = document.createElement('a'); pl.href = 'privacy.html'; pl.textContent = 'Lees de privacyverklaring'; $('akkoordtxt').append(pl, '.');
$('foot').textContent = CONFIG.bedrijf;

// ---------- toestand ----------
const S = { naam: '', merk: false, views: { front: null, back: null, side: null, diag: null }, idx: 0, known: { height: 180, obj: 29.7, marker: 16 }, chestFrac: null, refRatio: null };
try { const o = JSON.parse(localStorage.getItem('tailor-start') || '{}'); if (o.naam) $('naam').value = o.naam; if (o.lengte) $('lengte').value = o.lengte; if (o.merk) $('merk').checked = true; if (o.lijn) $('lijn').value = o.lijn; } catch {}
$('lijnbox').hidden = !$('merk').checked;
$('merk').addEventListener('change', () => { $('lijnbox').hidden = !$('merk').checked; });
const cur = () => ORDER[S.idx];

function steps() {
  $('steps').innerHTML = '';
  const sending = !$('s-send').hidden;
  ORDER.forEach((k, i) => {
    const s = document.createElement('span'); s.textContent = (i + 1) + ' ' + VIEWS[k].naam;
    s.className = !sending && i === S.idx && $('s-start').hidden ? 'on' : i < S.idx || sending ? 'done' : '';
    $('steps').append(s);
  });
  const s = document.createElement('span'); s.textContent = (ORDER.length + 1) + ' Versturen'; if (sending) s.className = 'on'; $('steps').append(s);
}

// ---------- geluid ----------
let actx = null, sound = true;
function audio() { try { actx = actx || new (window.AudioContext || window.webkitAudioContext)(); if (actx.state === 'suspended') actx.resume(); } catch {} }
function beep(freq = 880, dur = .12, vol = .25) {
  if (!sound || !actx) return;
  const o = actx.createOscillator(), g = actx.createGain();
  o.frequency.value = freq; g.gain.value = vol; o.connect(g); g.connect(actx.destination);
  const t = actx.currentTime; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + dur);
  o.start(t); o.stop(t + dur + .02);
}
// Stem: vooraf opgenomen geluidsbestanden (audio/NN.mp3, zie js/stem.js). Ontbreekt een opname,
// dan leest het toestel de zin voor met de beste Nederlandse stem die het heeft. Klanten kiezen zelf niets.
const CLIPS = new Map(); // tekst -> AudioBuffer
let clipsLoaded = false;
function loadClips() {
  if (clipsLoaded) return; clipsLoaded = true;
  audio(); if (!actx) return;
  for (const [n, t] of Object.entries(ZINNEN)) {
    fetch(`audio/${n}.mp3`).then(r => r.ok ? r.arrayBuffer() : Promise.reject())
      .then(b => new Promise((ok, no) => actx.decodeAudioData(b, ok, no)))
      .then(buf => CLIPS.set(t, buf)).catch(() => {});
  }
}
function deviceVoice() {
  const vs = ('speechSynthesis' in window ? speechSynthesis.getVoices() : []).filter(v => /^nl/i.test(v.lang));
  return vs.find(v => /nl-NL/i.test(v.lang) && /premium|enhanced|verbeterd|natural|neural|online|google/i.test(v.name)) || vs.find(v => /nl-NL/i.test(v.lang)) || vs[0] || null;
}
let clipSrc = null, clipBusy = false;
function playClips(bufs) {
  return new Promise(r => {
    let i = 0; clipBusy = true;
    const next = () => {
      if (i >= bufs.length) { clipBusy = false; clipSrc = null; say.end = Date.now(); return r(); }
      const src = actx.createBufferSource(); src.buffer = bufs[i++]; src.connect(actx.destination);
      src.onended = next; clipSrc = src; src.start();
    };
    next();
  });
}
function stopSpeech() {
  if (clipSrc) { try { clipSrc.onended = null; clipSrc.stop(); } catch {} clipSrc = null; clipBusy = false; }
  if ('speechSynthesis' in window) speechSynthesis.cancel();
}

// Rustig praten: langzaam, nooit een lopende zin afbreken (behalve met force),
// minstens 3 s stilte tussen aanwijzingen en dezelfde aanwijzing pas na 9 s herhalen.
function say(t, force) {
  if (!sound) return Promise.resolve();
  const parts = Array.isArray(t) ? t : [t]; t = parts.join(' ');
  const now = Date.now(), busy = clipBusy || ('speechSynthesis' in window && speechSynthesis.speaking);
  if (!force) {
    if (busy || now - (say.end || 0) < 3000) return Promise.resolve();
    if (say.last === t && now - say.at < 9000) return Promise.resolve();
  }
  say.last = t; say.at = now;
  stopSpeech();
  const bufs = parts.map(p => CLIPS.get(p));
  if (actx && bufs.every(Boolean)) return playClips(bufs);
  if (!('speechSynthesis' in window)) return Promise.resolve();
  const u = new SpeechSynthesisUtterance(t); u.lang = 'nl-NL'; u.rate = .85; const vc = deviceVoice(); if (vc) { try { u.voice = vc; u.lang = vc.lang; } catch {} }
  return new Promise(r => {
    const done = () => { say.end = Date.now(); r(); };
    u.onend = done; u.onerror = done; setTimeout(done, 1500 + t.length * 120);
    speechSynthesis.speak(u);
  });
}

// ---------- start ----------
$('startform').addEventListener('submit', async e => {
  e.preventDefault();
  S.naam = $('naam').value.trim(); S.known.height = +$('lengte').value; S.merk = $('merk').checked; S.known.marker = S.merk ? 16 * (+$('lijn').value || 10) / 10 : 16;
  try { localStorage.setItem('tailor-start', JSON.stringify({ naam: S.naam, lengte: S.known.height, merk: S.merk, lijn: +$('lijn').value || 10 })); } catch {}
  audio();
  // iPhone: toestemming voor de bewegingssensor (waterpas) moet bij een tik gevraagd worden
  try { if (typeof DeviceMotionEvent !== 'undefined' && DeviceMotionEvent.requestPermission) await DeviceMotionEvent.requestPermission(); } catch {}
  S.idx = 0; openCam();
});

// ---------- camera ----------
function tips(k) {
  const m = S.merk;
  return {
    front: ['Recht voor de camera, voeten op heupbreedte. Effen muur achter je, kleding die ervan afsteekt.', 'Kijk recht in de camera, kin horizontaal (niet omlaag kijken). Zo is je hals goed te zien.', 'Armen ontspannen omlaag, ongeveer een handbreedte van je lichaam.',
      m ? 'Merkteken: pak het met één hand aan de greepstrook bovenaan en laat het naast je dij hangen, bedrukte kant naar de camera. De andere arm wordt gemeten.' : 'Kijk recht vooruit, schouders ontspannen.'],
    back: ['Rug naar de camera, voeten op heupbreedte, haar uit je nek.', 'Kijk recht vooruit naar de muur, niet naar beneden. Hoofd niet buigen.', 'Armen ontspannen omlaag, ongeveer een handbreedte van je lichaam.',
      m ? 'Merkteken: met één hand naast je dij laten hangen, bedrukte kant naar de camera.' : 'Schouders ontspannen.'],
    side: ['Draai een kwartslag: je zij naar de camera.', 'Bovenarmen langs je lichaam, ellebogen tegen je zij.',
      m ? 'Merkteken: houd het met beide handen op heuphoogte vóór je, precies in het midden, op de kant zodat de bedrukte kant naar de camera wijst.' : 'Armen ontspannen naar beneden.',
      'Adem normaal uit, niet je buik intrekken.'],
    diag: ['Draai vanaf de voorkant een halve kwartslag (ongeveer 45°).', 'Strek je armen horizontaal opzij, op schouderhoogte, zodat ze de borst en rug niet bedekken. Dit is belangrijk voor een nauwkeurige borstomvang.', 'Schouders laag houden, niet optrekken. Normaal uitademen.', 'Geen merkteken nodig. Deze foto maakt de borstomvang nauwkeuriger; je mag hem overslaan.']
  }[k];
}
const SPOKEN = {
  front: 'Ga recht voor de camera staan en kijk in de camera. Armen ontspannen omlaag, een handbreedte van je lichaam.',
  back: 'Ga met je rug naar de camera staan en kijk recht vooruit. Armen ontspannen omlaag, een handbreedte van je lichaam.',
  side: 'Draai een kwartslag, ellebogen tegen je zij.',
  diag: 'Draai een halve kwartslag vanaf de voorkant en strek je armen horizontaal opzij, op schouderhoogte. Dit is belangrijk voor een goede meting. Schouders laag.'
};

const IOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
let stream = null, facing = 'environment', live = null, loop = 0, wake = null, torch = null, torchOn = false;
let phase = 'setup', counting = false, okSince = 0, armedAt = 0, levelSince = 0, lastBeep = 0, hasSensor = null;
const tilt = { pitch: null, roll: null, at: 0 };

async function openCam() {
  loadClips();
  const k = cur();
  show('s-cam'); steps();
  $('camtitle').textContent = `Foto ${S.idx + 1} van ${ORDER.length}: ${VIEWS[k].naam}` + (CONFIG.verplicht.includes(k) ? '' : ' (optioneel)');
  $('camtips').innerHTML = ''; for (const t of tips(k)) { const li = document.createElement('li'); li.textContent = t; $('camtips').append(li); }
  $('skip').hidden = CONFIG.verplicht.includes(k);
  toSetup();
  // camerabeeld met de startknop helemaal in beeld, zonder te hoeven scrollen
  requestAnimationFrame(() => $('cam').scrollIntoView({ block: 'nearest', behavior: 'smooth' }));
  await startStream();
  loadLive();
}
function toSetup(reason) {
  phase = 'setup'; levelSince = 0; okSince = 0;
  $('timer').textContent = 'Start zelfontspanner';
  $('timer').disabled = hasSensor !== false;
  $('setuptxt').textContent = reason || 'Zet de telefoon stevig neer, op navelhoogte. Wacht tot de waterpas groen is.';
  $('biglevel').hidden = hasSensor === false;
  signal(null); setTorch(false);
}
async function startStream() {
  stopStream();
  try {
    stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: facing, width: { ideal: 2560 }, height: { ideal: 2560 } }, audio: false });
    const v = $('video'); v.srcObject = stream; await v.play();
    v.classList.toggle('mirror', facing === 'user'); $('skel').classList.toggle('mirror', facing === 'user');
    document.body.classList.toggle('selfie', facing === 'user');
    const set = () => { if (v.videoWidth) { $('cam').style.aspectRatio = v.videoWidth + '/' + v.videoHeight; $('cam').style.maxWidth = `calc(72vh * ${v.videoWidth / v.videoHeight})`; $('skel').width = v.videoWidth; $('skel').height = v.videoHeight; } };
    // telefoons geven na het draaien vaak andere afmetingen door: dan opnieuw instellen
    v.onloadedmetadata = set; v.onresize = set; set();
    const tr = stream.getVideoTracks()[0];
    torch = tr.getCapabilities && tr.getCapabilities().torch ? tr : null;
    try { wake = await navigator.wakeLock?.request('screen'); } catch {}
    msg('Ga in positie staan.');
  } catch (err) {
    msg('Geen toegang tot de camera. Sta de camera toe in je browser, of kies een bestaande foto.');
  }
  // geen waterpas-gegevens binnen 2 seconden: dan zonder waterpas verder
  setTimeout(() => { if (hasSensor === null && !tilt.at) { hasSensor = false; if (phase === 'setup') toSetup('Deze telefoon heeft geen waterpas voor de browser. Zet hem zo recht mogelijk neer, bijvoorbeeld tegen een stapel boeken.'); } }, 2000);
}
function stopStream() {
  cancelAnimationFrame(loop); loop = 0;
  setTorch(false);
  if (stream) stream.getTracks().forEach(t => t.stop()); stream = null; torch = null;
  try { wake?.release(); } catch {} wake = null;
  signal(null);
}
function msg(t, good) { $('msg').textContent = t; $('msg').classList.toggle('good', !!good); }
function signal(s) { document.body.classList.toggle('sig-good', s === 'good'); document.body.classList.toggle('sig-bad', s === 'bad'); }
function setTorch(on) {
  if (!torch || torchOn === on) return; torchOn = on;
  torch.applyConstraints({ advanced: [{ torch: on }] }).catch(() => { torch = null; });
}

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
    evaluate(r && r.landmarks && r.landmarks[0], r && r.worldLandmarks && r.worldLandmarks[0]);
  };
  cancelAnimationFrame(loop); loop = requestAnimationFrame(tick);
}

const levelGood = lim => tilt.pitch === null || (Math.abs(tilt.pitch) < lim && Math.abs(tilt.roll) < lim);

// Beoordeel houding en camerastand; geef aanwijzingen.
function poseProblem(a, c, world) {
  const k = cur();
  if (!a) return 'Ik zie je nog niet. Ga verder van de camera af staan en zorg voor goed licht.';
  const X = i => a[i].x * c.width, Y = i => a[i].y * c.height, vis = i => a[i].visibility ?? 1;
  const inF = i => a[i].x > .01 && a[i].x < .99 && a[i].y > .01 && a[i].y < .99;
  const sw = Math.abs(X(11) - X(12)), torso = Math.abs((Y(23) + Y(24)) / 2 - (Y(11) + Y(12)) / 2) || 1;
  const headTop = Y(0) - torso * .55;
  if (!(inF(27) && inF(28) && vis(27) > .5 && vis(28) > .5) || headTop < c.height * .01) return 'Je staat niet helemaal in beeld. Ga verder van de camera af staan.';
  if (c.width > c.height * 1.1 && matchMedia('(pointer: coarse)').matches) return 'Zet de telefoon rechtop, niet dwars.';
  if ((Y(27) - headTop) < c.height * .62) return 'Kom iets dichter naar de camera toe, je bent klein in beeld.';
  // camerahoogte: de horizon ligt bij een waterpas-telefoon op het midden van het beeld
  if (phase === 'armed') {
    const floor = Math.max(Y(27), Y(28)) + (Y(27) - headTop) * .04, fr = (floor - c.height / 2) / (floor - headTop);
    if (fr < .3) return 'De telefoon staat te laag. Zet hem hoger, ongeveer op navelhoogte.';
    if (fr > .85) return 'De telefoon staat te hoog. Zet hem lager, ongeveer op navelhoogte.';
  }
  if (Math.abs((X(11) + X(12)) / 2 - c.width / 2) > c.width * .18) return 'Ga meer in het midden van het beeld staan.';
  const ratio = sw / torso;
  // hoofd recht vooruit (voorfoto): neus midden tussen de oren, ogen horizontaal, kin niet omlaag of omhoog
  const headProblem = () => {
    const ed = Math.abs(X(7) - X(8)); if (ed < sw * .15 || vis(7) < .5 || vis(8) < .5) return null;
    const emx = (X(7) + X(8)) / 2, emy = (Y(7) + Y(8)) / 2;
    if (Math.abs(X(0) - emx) / ed > .18) return 'Kijk recht in de camera, draai je hoofd niet.';
    const roll = Math.abs(Math.atan2(Y(2) - Y(5), X(2) - X(5)) * 180 / Math.PI);
    if (Math.min(roll, 180 - roll) > 10) return 'Houd je hoofd recht, niet scheef.';
    const pitch = (Y(0) - emy) / ed;
    if (pitch > .55) return 'Kin iets omhoog, kijk recht vooruit.';
    if (pitch < -.1) return 'Kin iets omlaag, kijk recht vooruit.';
    return null;
  };
  const armsAway = () => {
    // pols t.o.v. heupgewricht: handbreedte opening ≈ 0,3–0,9 × schouderbreedte
    const near = i => Math.min(Math.abs(X(i) - X(23)), Math.abs(X(i) - X(24)));
    if (near(15) < sw * .3 || near(16) < sw * .3) return 'Houd je armen een handbreedte van je lichaam.';
    if (near(15) > sw * .9 || near(16) > sw * .9 || Y(15) < Y(23) - torso * .25 || Y(16) < Y(24) - torso * .25) return 'Laat je armen meer hangen, een handbreedte van je lichaam is genoeg.';
    return null;
  };
  if (k === 'front' || k === 'back') {
    if (ratio < .45) return k === 'front' ? 'Draai je recht naar de camera.' : 'Draai je rug recht naar de camera.';
    if (k === 'front') { const h = headProblem(); if (h) return h; }
    // rugfoto: gezicht niet te zien, maar zakken de oren ten opzichte van de schouders (vergeleken met de voorfoto), dan kijkt de klant omlaag
    if (k === 'back' && S.earRef > 0 && vis(7) > .3 && vis(8) > .3) {
      const ear = ((Y(11) + Y(12)) / 2 - (Y(7) + Y(8)) / 2) / (sw || 1);
      if (ear < S.earRef * .82) return 'Hoofd omhoog, kijk recht vooruit.';
    }
    return armsAway();
  }
  if (k === 'side') {
    if (ratio > .3) return 'Draai een kwartslag, met je zij naar de camera.';
    const s = vis(11) >= vis(12) ? 11 : 12, e = s + 2, h = s + 12;
    const ang = Math.abs(Math.atan2(X(e) - X(s), Y(e) - Y(s))) * 180 / Math.PI;
    if (ang > 25) return 'Houd je ellebogen tegen je zij, bovenarmen recht naar beneden.';
    if (Math.abs(X(s) - X(h)) > torso * .2) return 'Sta rechtop, laat je schouders ontspannen zakken.';
    return null;
  }
  // schuin: verhouding schouderbreedte/romp vergeleken met de voorfoto, doel ongeveer 0,7
  // doel 45°, toegestaan ongeveer 40–50° (de app rekent daarna met de gemeten hoek)
  if (world && isFinite(S.frontYaw)) {
    let d = ((Math.atan2(world[12].z - world[11].z, world[12].x - world[11].x) * 180 / Math.PI - S.frontYaw) % 180 + 180) % 180; if (d > 90) d = 180 - d;
    if (d < 38) return 'Draai nog iets verder, van de camera af. Ongeveer een halve kwartslag.';
    if (d > 52) return 'Draai iets terug, naar de camera toe.';
  } else {
    const ref = S.refRatio || .75, q = ratio / ref;
    if (q > .78) return 'Draai nog iets verder, van de camera af. Ongeveer een halve kwartslag.';
    if (q < .62) return 'Draai iets terug, naar de camera toe.';
  }
  // armen horizontaal: polsen en ellebogen ongeveer op schouderhoogte
  // armen echt horizontaal: polsen en ellebogen op schouderhoogte (marge ongeveer 10°)
  const lim = torso * .22;
  for (const [sh, el, wr] of [[11, 13, 15], [12, 14, 16]]) {
    if (Y(wr) > Y(sh) + lim || Y(el) > Y(sh) + lim) return 'Strek je armen horizontaal opzij, op schouderhoogte.';
    if (Y(wr) < Y(sh) - lim) return 'Laat je armen iets zakken, tot schouderhoogte.';
  }
  return null;
}

function evaluate(a, world) {
  const c = $('skel'), vid = $('video');
  // skelet-vlak altijd even groot als het camerabeeld, anders staat het skelet naast de persoon
  if (vid.videoWidth && (c.width !== vid.videoWidth || c.height !== vid.videoHeight)) {
    c.width = vid.videoWidth; c.height = vid.videoHeight;
    $('cam').style.aspectRatio = vid.videoWidth + '/' + vid.videoHeight; $('cam').style.maxWidth = `calc(72vh * ${vid.videoWidth / vid.videoHeight})`;
  }
  const x = c.getContext('2d'); x.clearRect(0, 0, c.width, c.height);
  if (a) {
    const pairs = [[11, 12], [11, 13], [13, 15], [12, 14], [14, 16], [11, 23], [12, 24], [23, 24], [23, 25], [25, 27], [24, 26], [26, 28]];
    x.lineWidth = Math.max(3, c.width / 200); x.strokeStyle = 'rgba(245,196,0,.9)';
    for (const [i, j] of pairs) { x.beginPath(); x.moveTo(a[i].x * c.width, a[i].y * c.height); x.lineTo(a[j].x * c.width, a[j].y * c.height); x.stroke(); }
  }
  if (phase === 'setup') {
    // alleen de telefoon recht zetten
    if (hasSensor !== false && tilt.pitch !== null) {
      const ok = levelGood(2.5);
      if (ok) { if (!levelSince) levelSince = Date.now(); } else levelSince = 0;
      const ready = ok && Date.now() - levelSince > 1500;
      if (ready && $('timer').disabled) { $('timer').disabled = false; beep(1320, .25); $('bigleveltxt').textContent = 'Recht! Tik op Start zelfontspanner'; $('setuptxt').textContent = 'De telefoon staat recht. Tik op Start zelfontspanner en loop naar je plek.'; }
      if (!ok && !$('timer').disabled) { $('timer').disabled = true; $('bigleveltxt').textContent = 'Zet de telefoon recht'; }
      if (!ok) $('bigleveltxt').textContent = Math.abs(tilt.pitch) >= 2.5 ? (tilt.pitch > 0 ? 'Kantel de bovenkant van de telefoon naar je toe' : 'Kantel de bovenkant van de telefoon van je af') : 'Draai de telefoon recht';
    }
    msg(poseProblem(a, c) || 'Houding is goed.', false);
    return;
  }
  // phase armed: telefoon bewaken, houding beoordelen, signalen geven
  if (tilt.pitch !== null && !levelGood(4.5)) {
    say('De telefoon staat niet meer recht. Zet hem opnieuw neer.', true);
    counting = false; $('count').hidden = true;
    toSetup('De telefoon is verschoven. Zet hem opnieuw recht.');
    return;
  }
  const problem = poseProblem(a, c, world), ok = !problem;
  evaluate.ok = ok;
  if (ok) msg('Goed zo, blijf zo staan.', true); else msg(problem);
  // een aanwijzing pas uitspreken als hij 1,5 s blijft staan (niet tijdens het lopen),
  // en niet in de eerste seconden na de start (dan loopt de klant nog naar zijn plek)
  if (problem !== evaluate.prob) { evaluate.prob = problem; evaluate.probSince = Date.now(); }
  const settled = Date.now() - evaluate.probSince > 1500 && Date.now() - armedAt > 6000;
  signal(ok ? 'good' : 'bad');
  if (torch) setTorch(ok ? (Math.floor(Date.now() / 400) % 2 === 0) : false);
  if (counting) return;
  if (ok) { if (!okSince) okSince = Date.now(); if (Date.now() - okSince > 1000) countdown(); }
  else {
    okSince = 0; if (settled) say(problem);
    if (Date.now() - lastBeep > 1500) { lastBeep = Date.now(); beep(440, .08, .15); }
  }
}

addEventListener('devicemotion', e => {
  const g0 = e.accelerationIncludingGravity; if (!g0 || g0.x === null) return;
  // iPhone/iPad geven de versnelling met omgekeerd teken t.o.v. Android; gelijktrekken
  const sgn = IOS ? -1 : 1, g = { x: g0.x * sgn, y: g0.y * sgn, z: g0.z * sgn };
  hasSensor = true; tilt.at = Date.now();
  const n = Math.hypot(g.x, g.y, g.z) || 1;
  tilt.pitch = Math.asin(Math.max(-1, Math.min(1, g.z / n))) * 180 / Math.PI;
  const r = Math.atan2(g.x, g.y) * 180 / Math.PI;
  tilt.roll = r - Math.round(r / 90) * 90;
  const good = Math.abs(tilt.pitch) < 2.5 && Math.abs(tilt.roll) < 2.5;
  const L = $('level');
  L.querySelector('i').style.transform = `translate(${Math.max(-24, Math.min(24, tilt.roll * 3))}px,${Math.max(-24, Math.min(24, -tilt.pitch * 3))}px)`;
  L.classList.toggle('good', good);
  $('leveltxt').textContent = `${Math.round(Math.abs(tilt.pitch))}° · ${Math.round(Math.abs(tilt.roll))}°`;
  const B = $('biglevel'), bi = B.querySelector('i'), lim = 90, cl = x => Math.max(-lim, Math.min(lim, x));
  bi.style.transform = `translate(${cl(tilt.roll * 6)}px,${cl(-tilt.pitch * 6)}px)`;
  B.classList.toggle('good', good);
});

function stopCount() {
  $('count').hidden = true; $('count').classList.remove('txt'); counting = false; okSince = 0;
  if (phase === 'armed') say(['Je bewoog.', evaluate.prob || 'Ga weer goed staan.'], true);
}
async function countdown() {
  counting = true; const c = $('count');
  c.hidden = false; c.textContent = 'Blijf zo staan'; c.classList.add('txt');
  beep(1320, .2);
  const told = say(cur() === 'side' || cur() === 'diag' ? 'Goed zo. Blijf zo staan, en adem normaal uit.' : 'Goed zo. Blijf zo staan.', true);
  await Promise.all([told, new Promise(r => setTimeout(r, 2000))]);
  await new Promise(r => setTimeout(r, 600));
  for (const n of [3, 2, 1]) {
    if (!counting || !evaluate.ok) return stopCount();
    c.hidden = false; c.classList.remove('txt'); c.textContent = n; beep(880, .12); say(String(n), true);
    await new Promise(r => setTimeout(r, 1000));
  }
  if (!counting || !evaluate.ok) return stopCount();
  c.hidden = true; counting = false;
  beep(1320, .5, .3); say('Klik. Foto gemaakt. Je kunt naar de telefoon lopen.', true);
  capture();
}

$('timer').addEventListener('click', () => {
  if (phase === 'armed') { counting = false; $('count').hidden = true; toSetup('Zelfontspanner gestopt. Tik opnieuw op Start als je klaar bent.'); if (hasSensor === false) $('timer').disabled = false; return; }
  audio(); loadClips();
  $('timer').textContent = 'Stop zelfontspanner';
  phase = 'armed'; okSince = 0; armedAt = Date.now(); $('biglevel').hidden = true;
  $('setuptxt').textContent = 'Zelfontspanner staat aan. Loop naar je plek.';
  say(SPOKEN[cur()], true);
});
$('shoot').addEventListener('click', () => capture());
$('flip').addEventListener('click', () => { facing = facing === 'user' ? 'environment' : 'user'; startStream(); });
$('sound').addEventListener('click', e => { sound = !sound; e.target.textContent = sound ? 'Geluid aan' : 'Geluid uit'; e.target.setAttribute('aria-pressed', sound); if (sound) audio(); });
$('skip').addEventListener('click', () => { stopStream(); S.views[cur()] = null; nextView(); });
$('pick').addEventListener('change', async e => { const f = e.target.files[0]; e.target.value = ''; if (f) { stopStream(); await useBase(await toBase(f, 4000)); } });

async function capture() {
  const v = $('video'); if (!stream || !v.videoWidth) return;
  const base = await toBase(v, 4000);
  stopStream(); phase = 'setup';
  await useBase(base, true);
}

// ---------- controleren ----------
const editor = makeEditor($('editor'), () => update());
const MHELP = {
  height: 'Geel punt boven op je hoofd (op de schedel, niet op het haar) en onder je voetzool. Alleen de hoogte telt.',
  marker: 'Het merkteken is automatisch gevonden. De app meet de afstand tussen de zwart-witte hoeken.',
  obj: 'Zet de gele punten op twee hoeken van een A4-blad, langs de kant die je hieronder kiest.'
};
const CHECK = {
  front: 'Controleer de rode schouderpunten (uiterste botpunt van de schouder), elleboog en pols, en de blauwe punten op de zijkant van de borst, net onder de oksel: op het lichaam, niet op de arm.',
  back: 'Controleer de schouderpunten, de nekwervel (het uitstekende botje onderaan je nek) en de blauwe punten op de zijkanten van de rug (op dezelfde hoogte als op de voorfoto): op het lichaam, niet op de arm.',
  side: 'Controleer de blauwe punten: voorkant van de borst en de rug, op dezelfde hoogte als op de voorfoto.',
  diag: 'Controleer de blauwe punten: de twee buitenkanten van de borst, op dezelfde hoogte als op de voorfoto.'
};

async function useBase(base, fromCam) {
  const k = cur();
  const v = newView(k, base.width, base.height); v.base = base;
  // foto uit de app: telefoon stond waterpas, dus de horizon ligt op het midden van het beeld; brandpunt geschat
  if (fromCam) v.cam = { cy: base.height / 2, f: (facing === 'user' ? .65 : .8) * Math.max(base.width, base.height) };
  S.views[k] = v;
  show('s-edit'); steps();
  $('edittitle').textContent = `${VIEWS[k].naam}: punten controleren`;
  $('editstatus').textContent = 'Punten zoeken…';
  editor.setView(v, S.known); syncControls(); update();
  try {
    const r = await autoPlace(v, { chestFrac: k === 'front' ? null : S.chestFrac, chestAboveHipCm: S.chestAboveHipCm, known: S.known, progress: f => { $('editstatus').textContent = `Herkenning laden… ${Math.round(f * 100)}%`; } });
    if (k === 'front' && v.lm) { S.refRatio = v.lm.sw / v.lm.torso; S.frontYaw = v.lm.yaw; S.earRef = v.lm.ear; }
    if (!r.ok) $('editstatus').textContent = 'Ik kon je niet herkennen. Zet de punten zelf op de juiste plek.';
    else $('editstatus').textContent = CHECK[k] + (v.armTouch ? ' Je arm raakt je lichaam op borsthoogte: kijk extra goed of de blauwe punten op de rand van je lichaam staan.' : '') + (!r.fullBody ? ' Je staat niet helemaal in beeld, dus lichaamslengte werkt niet als schaal' + (v.marker ? '; het merkteken wordt gebruikt.' : ': zet de gele punten op de hoeken van een A4-blad.') : '');
  } catch (e) {
    console.error(e);
    $('editstatus').textContent = 'Automatisch zoeken lukt niet op dit toestel. Zet de punten zelf op de juiste plek.';
  }
  if (Math.max(v.W, v.H) > 2000) cropView(v, 0, 0, v.W, v.H);
  editor.setView(v, S.known); syncControls(); update();
}

function syncControls() {
  const v = S.views[cur()]; if (!v) return;
  document.querySelectorAll('#mseg button').forEach(b => { b.setAttribute('aria-pressed', b.dataset.m === v.method); b.disabled = b.dataset.m === 'marker' && !v.marker; });
  $('objbox').hidden = v.method !== 'obj';
  $('objp').value = String(S.known.obj);
  $('mhelp').textContent = MHELP[v.method];
  $('faceon').checked = v.face.on; $('facesize').value = v.face.size;
}
function update() {
  editor.setKnown(S.known);
  const m = measures(S.views, S.known);
  editor.render();
  renderResults($('res'), m);
  const v = S.views[cur()];
  const n = v ? scaleNote(v, S.known) : '';
  $('scalenote').textContent = n; $('scalenote').style.color = /Let op/.test(n) ? 'var(--red)' : '';
}
$('mseg').addEventListener('click', e => { const b = e.target.closest('button'); if (!b || b.disabled) return; S.views[cur()].method = b.dataset.m; syncControls(); update(); editor.render(); });
$('objp').addEventListener('change', () => { S.known.obj = +$('objp').value; update(); });
$('faceon').addEventListener('change', () => { const v = S.views[cur()]; v.face.on = $('faceon').checked; editor.refreshPhoto(); update(); });
$('facesize').addEventListener('input', () => { const v = S.views[cur()]; v.face.size = +$('facesize').value; update(); });
$('facesize').addEventListener('change', () => editor.refreshPhoto());
$('retake').addEventListener('click', () => { S.views[cur()] = null; openCam(); });
$('prev').addEventListener('click', () => { if (S.idx > 0) goView(S.idx - 1); else { show('s-start'); steps(); } });
$('next').addEventListener('click', () => {
  if (cur() === 'front') { const f = chestFrac(S.views.front); if (f !== null && isFinite(f)) S.chestFrac = f; S.chestAboveHipCm = chestAboveHip(S.views.front, S.known); }
  nextView();
});

function goView(i) {
  S.idx = i; const v = S.views[ORDER[i]];
  if (v) { show('s-edit'); steps(); $('edittitle').textContent = `${VIEWS[v.key].naam}: punten controleren`; $('editstatus').textContent = CHECK[v.key]; editor.setView(v, S.known); syncControls(); update(); }
  else openCam();
}
function nextView() { if (S.idx < ORDER.length - 1) goView(S.idx + 1); else toSend(); }

// ---------- versturen ----------
let pkg = null;
async function toSend() {
  stopStream();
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
$('restart').addEventListener('click', () => { S.views = { front: null, back: null, side: null, diag: null }; S.idx = 0; S.chestFrac = null; show('s-start'); steps(); });

steps();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
