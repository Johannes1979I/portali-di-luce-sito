// La mostra virtuale di «Portali di luce»: una biblioteca antica in legno, sei sale come le sei parti del libro.
// Computer: trascina per guardare, frecce/WASD per camminare, clic su pavimento/foto/cartellino.
// Visore (WebXR): levetta sinistra cammina, destra gira a scatti, grilletto/pizzico sceglie o salta, A/X sala dopo, B/Y sala prima.
import * as THREE from 'three';
import { VRButton } from 'three/addons/webxr/VRButton.js';

const $ = s => document.querySelector(s);
const DATI = await (await fetch('dati.json')).json();
const FOTO = Object.fromEntries(DATI.foto.map(f => [f.n, f]));

// ---------- misure della sala ----------
const LARGH = 10, ALTO = 7.2, PARETE = LARGH / 2;
const PASSO = 3.5;              // distanza fra due foto sulla stessa parete
const H_FOTO = 1.25, Y_FOTO = 1.75;
const OCCHI = 1.6;
const Y_ARCO = 4.3;          // altezza della targa sugli archi

// ---------- scena ----------
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.xr.enabled = true;
renderer.xr.setFoveation(0.6);
$('#scena').appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x140d07);
scene.fog = new THREE.Fog(0x140d07, 14, 52);
const rig = new THREE.Group(); scene.add(rig);
const camera = new THREE.PerspectiveCamera(70, innerWidth / innerHeight, 0.05, 200);
camera.position.set(0, OCCHI, 0); camera.rotation.order = 'YXZ';
rig.add(camera);
scene.add(new THREE.HemisphereLight(0xffe2b8, 0x3b2414, 1.35));
scene.add(new THREE.AmbientLight(0xffd9a8, 0.25));

// ---------- trame disegnate (niente file da scaricare) ----------
function tela(w, h, disegna) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  disegna(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  return t;
}
const rnd = (a, b) => a + Math.random() * (b - a);
function venature(g, x, y, w, h, base, n = 14) {
  g.fillStyle = base; g.fillRect(x, y, w, h);
  for (let i = 0; i < n; i++) {
    g.strokeStyle = `rgba(${Math.random() < .5 ? '30,16,6' : '255,220,170'},${rnd(.03, .09)})`;
    g.lineWidth = rnd(.6, 2.2); g.beginPath();
    const yy = y + rnd(0, h); g.moveTo(x, yy);
    for (let k = 1; k <= 6; k++) g.lineTo(x + w * k / 6, yy + rnd(-h * .05, h * .05));
    g.stroke();
  }
}
const tParquet = tela(512, 512, (g, w, h) => {
  const col = ['#5a3519', '#64391b', '#4e2d14', '#6b4120', '#573117'];
  for (let r = 0; r < 8; r++) for (let k = 0; k < 2; k++) {
    const off = (r % 2) * 128;
    venature(g, (k * 256 + off) % w, r * 64, 256, 64, col[(r * 3 + k) % col.length]);
    if (k * 256 + off + 256 > w) venature(g, k * 256 + off - w, r * 64, 256, 64, col[(r * 3 + k) % col.length]);
    g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(0, r * 64, w, 2); g.fillRect((k * 256 + off) % w, r * 64, 2, 64);
  }
});
tParquet.wrapS = tParquet.wrapT = THREE.RepeatWrapping;
const tPannelli = tela(512, 512, (g, w, h) => {
  venature(g, 0, 0, w, h, '#3a2210', 30);
  const m = 40;
  g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(m, m, w - 2 * m, h - 2 * m);
  venature(g, m + 10, m + 10, w - 2 * m - 20, h - 2 * m - 20, '#452914', 24);
  g.strokeStyle = 'rgba(255,214,160,.18)'; g.lineWidth = 3; g.strokeRect(m + 10, m + 10, w - 2 * m - 20, h - 2 * m - 20);
  g.strokeStyle = 'rgba(0,0,0,.45)'; g.lineWidth = 4; g.strokeRect(m, m, w - 2 * m, h - 2 * m);
});
tPannelli.wrapS = tPannelli.wrapT = THREE.RepeatWrapping;
const tLibri = tela(1024, 1024, (g, w, h) => {
  venature(g, 0, 0, w, h, '#24140a', 10);
  const righe = 4, hr = h / righe, pal = ['#5b1a16', '#1f3b2a', '#1c2a44', '#6a4a22', '#3c1d2e', '#7a5a2c', '#2e2a22', '#4a1410', '#263a3a', '#8a6a3a'];
  for (let r = 0; r < righe; r++) {
    const y0 = r * hr + 18, fondo = (r + 1) * hr - 22;
    let x = 6;
    while (x < w - 6) {
      const bw = rnd(14, 34), bh = rnd(hr * .55, hr * .86);
      if (Math.random() < .05) { x += rnd(10, 40); continue; }
      const c = pal[(Math.random() * pal.length) | 0];
      g.fillStyle = c; g.fillRect(x, fondo - bh, bw - 2, bh);
      g.fillStyle = 'rgba(0,0,0,.28)'; g.fillRect(x + bw - 6, fondo - bh, 4, bh);
      g.fillStyle = 'rgba(255,255,255,.07)'; g.fillRect(x + 2, fondo - bh, 3, bh);
      g.fillStyle = 'rgba(214,176,92,.75)';
      for (const f of [.14, .2, .8]) g.fillRect(x + 2, fondo - bh * f, bw - 6, 2.5);
      x += bw;
    }
    g.fillStyle = '#3d2410'; g.fillRect(0, fondo, w, 22);
    g.fillStyle = 'rgba(255,220,170,.12)'; g.fillRect(0, fondo, w, 3);
    g.fillStyle = 'rgba(0,0,0,.55)'; g.fillRect(0, y0 - 18, w, 10);
  }
  g.fillStyle = '#2d1a0b'; g.fillRect(0, 0, 14, h); g.fillRect(w - 14, 0, 14, h);
});
tLibri.wrapS = tLibri.wrapT = THREE.RepeatWrapping;
const tSoffitto = tela(512, 512, (g, w, h) => {
  venature(g, 0, 0, w, h, '#2a170a', 14);
  const m = 46;
  g.fillStyle = 'rgba(0,0,0,.5)'; g.fillRect(m, m, w - 2 * m, h - 2 * m);
  venature(g, m + 18, m + 18, w - 2 * m - 36, h - 2 * m - 36, '#3a2110', 12);
  g.strokeStyle = 'rgba(214,176,92,.35)'; g.lineWidth = 3; g.strokeRect(m + 18, m + 18, w - 2 * m - 36, h - 2 * m - 36);
});
tSoffitto.wrapS = tSoffitto.wrapT = THREE.RepeatWrapping;
const tAlone = tela(256, 256, (g, w, h) => {
  const r = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
  r.addColorStop(0, 'rgba(255,214,150,.55)'); r.addColorStop(.4, 'rgba(255,190,110,.18)'); r.addColorStop(1, 'rgba(255,170,90,0)');
  g.fillStyle = r; g.fillRect(0, 0, w, h);
});
const tLampada = tela(128, 128, (g, w, h) => {
  const r = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
  r.addColorStop(0, 'rgba(255,236,190,1)'); r.addColorStop(.25, 'rgba(255,200,120,.6)'); r.addColorStop(1, 'rgba(255,170,80,0)');
  g.fillStyle = r; g.fillRect(0, 0, w, h);
});

const legno = new THREE.MeshLambertMaterial({ color: 0x5a3519 });
const legnoScuro = new THREE.MeshLambertMaterial({ color: 0x2c180a });
const ottone = new THREE.MeshBasicMaterial({ color: 0xc9a35a });

// ---------- pianta: sale, archi, posizioni delle foto ----------
const pianta = [];      // { parte, zArco, zFine, esposti:[...] }
let z = -7;
const esposti = [];     // ogni foto
DATI.parti.forEach((p, i) => {
  const zArco = z;
  const ultima = i === DATI.parti.length - 1;
  const lista = p.portali.slice();
  const finale = ultima ? lista.pop() : null;      // l'ultima foto sulla parete di fondo
  const perLato = Math.ceil(lista.length / 2);
  lista.forEach((n, k) => {
    const lato = k % 2 === 0 ? -1 : 1;
    const zz = zArco - 3.2 - Math.floor(k / 2) * PASSO;
    esposti.push({ n, lato, z: zz, parte: i });
  });
  let zFine = zArco - 3.2 - Math.max(0, perLato - 1) * PASSO - 3.2;
  if (finale) { zFine -= 3.5; esposti.push({ n: finale, lato: 0, z: zFine + 0.06, parte: i, grande: true }); }
  pianta.push({ parte: p, zArco, zFine, i });
  z = zFine;
});
const Z_FONDO = z;            // parete di fondo
const LUNGO = -Z_FONDO + 2;

// pavimento, pareti, soffitto
function piano(w, h, mat) { return new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat); }
const zMezzo = (Z_FONDO + 2) / 2;
tParquet.repeat.set(LARGH / 1.3, LUNGO / 1.3);
const pavimento = piano(LARGH, LUNGO, new THREE.MeshLambertMaterial({ map: tParquet }));
pavimento.rotation.x = -Math.PI / 2; pavimento.position.set(0, 0, zMezzo); pavimento.name = 'pavimento';
scene.add(pavimento);
tSoffitto.repeat.set(LARGH / 2.5, LUNGO / 2.5);
const soffitto = piano(LARGH, LUNGO, new THREE.MeshLambertMaterial({ map: tSoffitto }));
soffitto.rotation.x = Math.PI / 2; soffitto.position.set(0, ALTO, zMezzo); scene.add(soffitto);

function parete(lato) {   // lato -1 sinistra, +1 destra
  const g = new THREE.Group();
  const tp = tPannelli.clone(); tp.needsUpdate = true; tp.repeat.set(LUNGO / 1.6, 1.6);
  const pan = piano(LUNGO, 3.2, new THREE.MeshLambertMaterial({ map: tp })); pan.position.set(0, 1.6, 0);
  const tl = tLibri.clone(); tl.needsUpdate = true; tl.repeat.set(LUNGO / 3.2, 1);
  const lib = piano(LUNGO, ALTO - 3.55, new THREE.MeshLambertMaterial({ map: tl })); lib.position.set(0, 3.55 + (ALTO - 3.55) / 2, 0);
  const cornice = new THREE.Mesh(new THREE.BoxGeometry(LUNGO, .16, .32), legnoScuro); cornice.position.set(0, 3.32, .12);
  const ringhiera = new THREE.Mesh(new THREE.BoxGeometry(LUNGO, .06, .06), ottone); ringhiera.position.set(0, 4.45, .55);
  const ballatoio = new THREE.Mesh(new THREE.BoxGeometry(LUNGO, .12, .6), legnoScuro); ballatoio.position.set(0, 3.5, .3);
  const zoccolo = new THREE.Mesh(new THREE.BoxGeometry(LUNGO, .9, .08), legno); zoccolo.position.set(0, .45, .04);
  g.add(pan, lib, cornice, ringhiera, ballatoio, zoccolo);
  // colonnine della ringhiera
  const col = new THREE.InstancedMesh(new THREE.CylinderGeometry(.018, .018, .9, 6), ottone, Math.floor(LUNGO / .5));
  const m = new THREE.Matrix4();
  for (let i = 0; i < col.count; i++) { m.makeTranslation(-LUNGO / 2 + i * .5, 4.0, .55); col.setMatrixAt(i, m); }
  g.add(col);
  g.rotation.y = lato < 0 ? Math.PI / 2 : -Math.PI / 2;
  g.position.set(lato * PARETE, 0, zMezzo);
  scene.add(g);
}
parete(-1); parete(1);
function testata(zz, verso) {   // pareti di inizio e fondo: scaffali
  const tl = tLibri.clone(); tl.needsUpdate = true; tl.repeat.set(LARGH / 3.2, 2);
  const m = piano(LARGH, ALTO, new THREE.MeshLambertMaterial({ map: tl }));
  m.position.set(0, ALTO / 2, zz); m.rotation.y = verso; scene.add(m);
}
testata(1.9, Math.PI);
// parete di fondo: pannelli in basso, libri in alto
{
  const tp = tPannelli.clone(); tp.needsUpdate = true; tp.repeat.set(LARGH / 1.6, 2.4);
  const pan = piano(LARGH, 4.4, new THREE.MeshLambertMaterial({ map: tp })); pan.position.set(0, 2.2, Z_FONDO); scene.add(pan);
  const tl = tLibri.clone(); tl.needsUpdate = true; tl.repeat.set(LARGH / 3.2, .85);
  const lib = piano(LARGH, ALTO - 4.4, new THREE.MeshLambertMaterial({ map: tl })); lib.position.set(0, 4.4 + (ALTO - 4.4) / 2, Z_FONDO); scene.add(lib);
}

// lampadari al centro e lampade verdi sui tavoli
const alone = new THREE.SpriteMaterial({ map: tLampada, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false });
for (let zz = -3; zz > Z_FONDO + 2; zz -= 7) {
  const filo = new THREE.Mesh(new THREE.CylinderGeometry(.01, .01, 1.4, 4), ottone); filo.position.set(0, ALTO - .7, zz); scene.add(filo);
  const corona = new THREE.Mesh(new THREE.TorusGeometry(.55, .025, 6, 24), ottone); corona.rotation.x = Math.PI / 2; corona.position.set(0, ALTO - 1.45, zz); scene.add(corona);
  for (let k = 0; k < 6; k++) {
    const a = k / 6 * Math.PI * 2, s = new THREE.Sprite(alone);
    s.position.set(Math.cos(a) * .55, ALTO - 1.35, zz + Math.sin(a) * .55); s.scale.setScalar(.45); scene.add(s);
  }
  const grande = new THREE.Sprite(alone); grande.position.set(0, ALTO - 1.4, zz); grande.scale.setScalar(2.4); grande.material = alone.clone(); grande.material.opacity = .35; scene.add(grande);
}
const verde = new THREE.MeshBasicMaterial({ color: 0x1f6b44 });
pianta.forEach(s => {
  if (s.zArco - s.zFine < 9 || s.i === pianta.length - 1) return;
  const zz = (s.zArco + s.zFine) / 2;
  const piano_ = new THREE.Mesh(new THREE.BoxGeometry(1.3, .07, 3.2), legno); piano_.position.set(0, .78, zz);
  const gamba = new THREE.BoxGeometry(.08, .75, .08);
  for (const [x, dz] of [[-.55, -1.45], [.55, -1.45], [-.55, 1.45], [.55, 1.45]]) {
    const gm = new THREE.Mesh(gamba, legnoScuro); gm.position.set(x, .38, zz + dz); scene.add(gm);
  }
  scene.add(piano_);
  for (const dz of [-.9, .9]) {
    const asta = new THREE.Mesh(new THREE.CylinderGeometry(.015, .05, .35, 8), ottone); asta.position.set(0, .98, zz + dz);
    const par = new THREE.Mesh(new THREE.CylinderGeometry(.06, .16, .14, 16, 1, true), verde); par.position.set(0, 1.16, zz + dz);
    const luce = new THREE.Sprite(alone.clone()); luce.material.color = new THREE.Color(0xfff0c0); luce.position.set(0, 1.04, zz + dz); luce.scale.setScalar(.9);
    scene.add(asta, par, luce);
  }
  // libri aperti sul tavolo
  const pag = new THREE.Mesh(new THREE.BoxGeometry(.42, .02, .3), new THREE.MeshLambertMaterial({ color: 0xefe3c8 }));
  pag.position.set(.15, .83, zz); pag.rotation.y = .3; scene.add(pag);
});

// archi con il titolo della parte
function scritta(w, h, disegna) {
  const t = tela(w, h, disegna); t.generateMipmaps = true; return t;
}
await document.fonts.load('40px Fraunces'); await document.fonts.load('30px Crimson'); await document.fonts.load('italic 30px Crimson'); await document.fonts.load('700 30px Instrument');
pianta.forEach(s => {
  const zz = s.zArco;
  for (const x of [-PARETE + .45, PARETE - .45]) {
    const pil = new THREE.Mesh(new THREE.BoxGeometry(.9, ALTO, .9), legnoScuro); pil.position.set(x, ALTO / 2, zz); scene.add(pil);
    const base = new THREE.Mesh(new THREE.BoxGeometry(1.05, .5, 1.05), legno); base.position.set(x, .25, zz); scene.add(base);
  }
  const trave = new THREE.Mesh(new THREE.BoxGeometry(LARGH, 1.5, .8), legnoScuro); trave.position.set(0, Y_ARCO, zz); scene.add(trave);
  const sopra = new THREE.Mesh(new THREE.BoxGeometry(LARGH, ALTO - Y_ARCO - .75, .5), legnoScuro); sopra.position.set(0, (ALTO + Y_ARCO + .75) / 2, zz); scene.add(sopra);
  const t = scritta(2048, 440, (g, w, h) => {
    venature(g, 0, 0, w, h, '#2a170a', 20);
    g.strokeStyle = 'rgba(214,176,92,.8)'; g.lineWidth = 6; g.strokeRect(16, 16, w - 32, h - 32);
    g.textAlign = 'center'; g.fillStyle = '#d8b46a'; g.font = '700 46px Instrument, Arial'; g.fillText(s.parte.num.toUpperCase(), w / 2, 108);
    g.fillStyle = '#f4ead6'; g.font = '112px Fraunces, Georgia'; g.fillText(s.parte.titolo, w / 2, 250);
    g.fillStyle = '#d9c6a0'; g.font = 'italic 64px Crimson, Georgia'; g.fillText(s.parte.sotto, w / 2, 360);
  });
  const targa = piano(LARGH - .4, (LARGH - .4) * 440 / 2048, new THREE.MeshBasicMaterial({ map: t }));
  targa.position.set(0, Y_ARCO, zz + .41); scene.add(targa);
  const luceT = new THREE.Mesh(new THREE.PlaneGeometry(LARGH, 3), new THREE.MeshBasicMaterial({ map: tAlone, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: .5 }));
  luceT.position.set(0, Y_ARCO - .3, zz + .43); scene.add(luceT);
});

// ---------- le foto ----------
const loader = new THREE.TextureLoader();
const cornice = new THREE.MeshLambertMaterial({ color: 0x2a1708 });
const filetto = new THREE.MeshBasicMaterial({ color: 0xb8924a });
const cliccabili = [pavimento];
esposti.forEach(e => {
  const f = FOTO[e.n];
  const g = new THREE.Group();
  const hF = e.grande ? 2.5 : H_FOTO;
  let wF = hF * f.ar; if (wF > (e.grande ? 4.2 : 2.1)) { wF = e.grande ? 4.2 : 2.1; }
  const hh = wF / f.ar;
  const yF = e.grande ? 2.35 : Y_FOTO;
  const fondo = new THREE.Mesh(new THREE.BoxGeometry(wF + .2, hh + .2, .06), cornice); fondo.position.set(0, yF, .03);
  const fil = new THREE.Mesh(new THREE.PlaneGeometry(wF + .05, hh + .05), filetto); fil.position.set(0, yF, .062);
  const mat = new THREE.MeshBasicMaterial({ color: 0x222222 });
  const foto = new THREE.Mesh(new THREE.PlaneGeometry(wF, hh), mat); foto.position.set(0, yF, .065);
  foto.userData = { tipo: 'foto', e };
  const luce = new THREE.Mesh(new THREE.PlaneGeometry(wF * 1.9, 1.6), new THREE.MeshBasicMaterial({ map: tAlone, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: .55 }));
  luce.position.set(0, yF + hh / 2 + .25, .01);
  const barra = new THREE.Mesh(new THREE.CylinderGeometry(.025, .025, wF * .6, 8), ottone); barra.rotation.z = Math.PI / 2; barra.position.set(0, yF + hh / 2 + .2, .18);
  g.add(fondo, fil, foto, luce, barra);
  // cartellino
  const cw = .6, ch = cw * 1.5;
  const card = new THREE.Mesh(new THREE.PlaneGeometry(cw, ch), new THREE.MeshBasicMaterial({ color: 0xe9dfc9 }));
  const xc = wF / 2 + .2 + cw / 2;
  card.position.set(xc, e.grande ? 1.55 : 1.45, .03);
  card.userData = { tipo: 'card', e };
  const cardF = new THREE.Mesh(new THREE.BoxGeometry(cw + .04, ch + .04, .02), cornice); cardF.position.set(xc, card.position.y, .01);
  g.add(cardF, card);
  if (e.lato === 0) { g.position.set(-(xc) / 2 + .1, 0, e.z); }
  else { g.rotation.y = e.lato < 0 ? Math.PI / 2 : -Math.PI / 2; g.position.set(e.lato * (PARETE - .02), 0, e.z); }
  scene.add(g);
  Object.assign(e, { g, foto, mat, card, livello: -1, carico: null, cardTex: null, f });
  cliccabili.push(foto, card);
});

function caricaFoto(e, liv) {
  const misura = [480, 1000, 2000][liv];
  e.carico = liv;
  loader.load(`../../foto/${e.n}-${misura}.webp`, t => {
    if (e.carico !== liv) { t.dispose(); return; }
    t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    const vecchia = e.mat.map; e.mat.map = t; e.mat.color.set(0xffffff); e.mat.needsUpdate = true; e.livello = liv;
    if (vecchia) vecchia.dispose();
  });
}

// cartellino disegnato (come nella mostra vera)
function aCapo(g, testo, x, y, larg, riga) {
  const parole = testo.split(/\s+/); let r = '';
  for (const p of parole) {
    const prova = r ? r + ' ' + p : p;
    if (g.measureText(prova).width > larg && r) { g.fillText(r, x, y); y += riga; r = p; } else r = prova;
  }
  if (r) { g.fillText(r, x, y); y += riga; }
  return y;
}
function disegnaCard(e) {
  const f = e.f, W = 800, H = 1200, m = 56;
  const s = f.scatto, righe = [['Scatto', s.data], ['Strumenti', [s.telescopio, s.camera].filter(Boolean).join(' · ')], ['Filtri', s.filtri], ['Integrazione', s.integrazione]].filter(r => r[1]);
  const limite = H - (f.sigillo ? 70 : 150) - righe.length * 32 - righe.reduce((a, r) => a + (r[1].length > 44 ? 26 : 0), 0) - 50;
  function testo(g, k) {     // disegna il testo con scala k e dice dove finisce
    g.textAlign = 'left';
    g.fillStyle = '#9a7b3c'; g.font = '700 22px Instrument, Arial'; g.fillText(`PORTALE ${+f.n}`, m, 88);
    g.textAlign = 'right'; g.font = 'italic 24px Crimson, Georgia'; g.fillStyle = '#6d5c45'; g.fillText('Portali di luce', W - m, 88); g.textAlign = 'left';
    g.fillStyle = '#1d1d22'; g.font = `${Math.round(44 * k)}px Fraunces, Georgia`;
    let y = aCapo(g, f.nome, m, 140 + 8 * k, W - 2 * m, 50 * k);
    g.fillStyle = '#6d5c45'; g.font = `${Math.round(23 * k)}px Instrument, Arial`;
    y = aCapo(g, [f.costellazione, f.distanza].filter(Boolean).join(' · '), m, y + 4, W - 2 * m, 29 * k);
    g.font = `700 ${Math.round(27 * k)}px Crimson, Georgia`; g.fillStyle = '#9a7b3c'; g.fillText('La luce è partita', m, y + 24 * k);
    const lp = g.measureText('La luce è partita ').width;
    g.font = `${Math.round(27 * k)}px Crimson, Georgia`; g.fillStyle = '#272019';
    y = aCapo(g, f.partenza, m + lp, y + 24 * k, W - 2 * m - lp, 33 * k) + 14 * k;
    for (const [tit, t] of [['NEL CIELO', f.scienza], ['SULLA TERRA', f.sigillo ? 'Questo portale si apre leggendo il libro.' : f.storia]]) {
      g.font = `700 ${Math.round(20 * k)}px Instrument, Arial`; g.fillStyle = '#9a7b3c'; g.fillText(tit, m, y); y += 34 * k;
      g.font = `${Math.round(28 * k)}px Crimson, Georgia`; g.fillStyle = '#272019'; y = aCapo(g, t, m, y, W - 2 * m, 35 * k) + 16 * k;
    }
    return y;
  }
  const prova = document.createElement('canvas').getContext('2d'); prova.canvas.width = W; prova.canvas.height = H * 2;
  let k = 1.3; while (k > .8 && testo(prova, k) > limite) k -= .04;
  return tela(W, H, (g) => {
    g.fillStyle = '#f3ebdb'; g.fillRect(0, 0, W, H);
    g.strokeStyle = '#b8924a'; g.lineWidth = 3; g.strokeRect(22, 22, W - 44, H - 44);
    testo(g, k);
    g.font = '21px Instrument, Arial';
    const nr = righe.map(([, v]) => { let r = 1, l = ''; for (const p of v.split(/\s+/)) { const t = l ? l + ' ' + p : p; if (g.measureText(t).width > W - 2 * m - 160 && l) { r++; l = p; } else l = t; } return r; });
    let ys = H - (f.sigillo ? 70 : 150) - (nr.reduce((a, b) => a + b, 0) - 1) * 26 - (righe.length - 1) * 6;
    g.strokeStyle = 'rgba(154,123,60,.6)'; g.lineWidth = 2; g.beginPath(); g.moveTo(m, ys - 30); g.lineTo(W - m, ys - 30); g.stroke();
    righe.forEach(([kk, v], i) => {
      g.font = '700 17px Instrument, Arial'; g.fillStyle = '#9a7b3c'; g.fillText(kk.toUpperCase(), m, ys);
      g.font = '21px Instrument, Arial'; g.fillStyle = '#3a3128'; aCapo(g, v, m + 160, ys, W - 2 * m - 160, 26); ys += nr[i] * 26 + 6;
    });
    if (!f.sigillo) {
      g.fillStyle = '#1f150c'; g.beginPath(); g.roundRect(m, H - 120, W - 2 * m, 64, 32); g.fill();
      g.fillStyle = '#ffd27a'; g.font = '700 26px Instrument, Arial'; g.textAlign = 'center';
      g.fillText('Guarda il video del portale  ▸', W / 2, H - 78); g.textAlign = 'left';
    }
  });
}

// ---------- suono: silenzio di biblioteca, poi la canzone nell'ultima sala ----------
let ac = null, ambienteGain = null, suonoSi = true;
const canzone = new Audio(DATI.canzone); canzone.loop = true; canzone.volume = 0; canzone.preload = 'none';
function avviaSuono() {
  if (ac) return;
  ac = new (window.AudioContext || window.webkitAudioContext)();
  ambienteGain = ac.createGain(); ambienteGain.gain.value = 0; ambienteGain.connect(ac.destination);
  // tono della stanza: rumore marrone molto basso
  const len = ac.sampleRate * 4, buf = ac.createBuffer(1, len, ac.sampleRate), d = buf.getChannelData(0);
  let ult = 0; for (let i = 0; i < len; i++) { ult = (ult + .02 * (Math.random() * 2 - 1)) / 1.02; d[i] = ult * 3.2; }
  const src = ac.createBufferSource(); src.buffer = buf; src.loop = true;
  const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 380;
  const gTono = ac.createGain(); gTono.gain.value = .5;
  src.connect(lp).connect(gTono).connect(ambienteGain); src.start();
  // il legno che scricchiola e una pagina che si gira, ogni tanto
  const rumore = ac.createBuffer(1, ac.sampleRate, ac.sampleRate), r = rumore.getChannelData(0);
  for (let i = 0; i < r.length; i++) r[i] = Math.random() * 2 - 1;
  function evento() {
    const t = ac.currentTime + .05, s = ac.createBufferSource(); s.buffer = rumore;
    const f = ac.createBiquadFilter(), g = ac.createGain();
    if (Math.random() < .55) { f.type = 'bandpass'; f.frequency.value = rnd(180, 520); f.Q.value = rnd(8, 20);
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(rnd(.25, .5), t + .04); g.gain.exponentialRampToValueAtTime(.001, t + rnd(.25, .6)); }
    else { f.type = 'highpass'; f.frequency.value = 2400;
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.05, t + .12); g.gain.exponentialRampToValueAtTime(.001, t + .45); }
    s.connect(f).connect(g).connect(ambienteGain); s.start(t); s.stop(t + 1);
    setTimeout(evento, rnd(5000, 14000));
  }
  setTimeout(evento, 3000);
  // orologio lontano
  setInterval(() => {
    if (!ac) return; const t = ac.currentTime, o = ac.createOscillator(), g = ac.createGain();
    o.frequency.value = 2900; g.gain.setValueAtTime(.012, t); g.gain.exponentialRampToValueAtTime(.0001, t + .03);
    o.connect(g).connect(ambienteGain); o.start(t); o.stop(t + .05);
  }, 1000);
}
$('#suono').onclick = () => {
  suonoSi = !suonoSi; $('#suono').textContent = suonoSi ? 'Suono: sì' : 'Suono: no';
  if (suonoSi) avviaSuono();
};

// ---------- movimento ----------
const sguardo = { yaw: 0, pitch: 0 };
const tasti = new Set();
let viaggio = null;                       // { da, a, yawA, t, durata }
const LIMITI = { x: PARETE - 1.05, zMax: 1.2, zMin: Z_FONDO + 1.1 };
function limita(v) { v.x = THREE.MathUtils.clamp(v.x, -LIMITI.x, LIMITI.x); v.z = THREE.MathUtils.clamp(v.z, LIMITI.zMin, LIMITI.zMax); return v; }
function vaiA(pos, yaw = null, durata = .9) {
  if (renderer.xr.isPresenting) { rig.position.copy(limita(pos.clone())); if (yaw !== null) giraVerso(yaw); return; }
  viaggio = { da: rig.position.clone(), a: limita(pos.clone()), yawDa: sguardo.yaw, yawA: yaw, t: 0, durata };
}
function giraVerso(yaw) {   // nel visore: gira il rig attorno alla testa
  const testa = new THREE.Vector3(); camera.getWorldPosition(testa);
  const yawTesta = new THREE.Euler().setFromQuaternion(camera.getWorldQuaternion(new THREE.Quaternion()), 'YXZ').y;
  const d = yaw - yawTesta;
  rig.position.sub(testa).applyAxisAngle(new THREE.Vector3(0, 1, 0), d).add(testa); rig.rotation.y += d;
}
function davantiA(e) {      // dove stare per guardare una foto
  const p = new THREE.Vector3(); e.foto.getWorldPosition(p);
  const n = new THREE.Vector3(0, 0, 1).applyQuaternion(e.g.quaternion);
  const dist = e.grande ? 4 : 2.2;
  const pos = p.clone().add(n.multiplyScalar(dist)); pos.y = 0;
  // un po' spostati verso il cartellino
  const destra = new THREE.Vector3(1, 0, 0).applyQuaternion(e.g.quaternion).multiplyScalar(.35);
  pos.add(destra);
  return { pos, yaw: Math.atan2(-(p.x - pos.x), -(p.z - pos.z)) };
}
function vaiSala(i) {
  i = THREE.MathUtils.clamp(i, 0, pianta.length - 1);
  vaiA(new THREE.Vector3(0, 0, pianta[i].zArco + 2.2), 0, 1.4);
}
function salaDi(zz) { let s = 0; pianta.forEach((p, i) => { if (zz <= p.zArco + .5) s = i; }); return s; }

// menù delle sale
pianta.forEach((s, i) => {
  const b = document.createElement('button'); b.type = 'button'; b.textContent = s.parte.titolo; b.title = `${s.parte.num}: ${s.parte.sotto}`;
  b.onclick = () => vaiSala(i); $('#sale').appendChild(b);
});

// scelta: raggio dal mouse, dal tocco o dal manipolo
const ray = new THREE.Raycaster();
function scegli(origine, direzione, inVisore) {
  ray.set(origine, direzione); ray.far = 40;
  const hit = ray.intersectObjects(cliccabili, false)[0];
  if (!hit) return;
  const u = hit.object.userData;
  if (u.tipo === 'card') {
    const e = u.e;
    if (!e.f.sigillo && hit.uv && hit.uv.y < 120 / 1200 && hit.uv.y > 56 / 1200) { apriVideo(e.f.video, inVisore); return; }
    const { pos, yaw } = davantiA(e); vaiA(pos, yaw); return;
  }
  if (u.tipo === 'foto') { const { pos, yaw } = davantiA(u.e); vaiA(pos, yaw); return; }
  if (hit.object === pavimento) { const p = hit.point.clone(); p.y = 0; vaiA(p, null, Math.min(2.2, .35 + hit.distance / 6)); }
}
function apriVideo(url, inVisore) {
  const w = window.open(url, '_blank', 'noopener');
  const sess = renderer.xr.getSession();
  if (sess) sess.end();
  if (!w && !inVisore) location.href = url;
}

// computer e telefono
const el = renderer.domElement;
let giu = null;
el.addEventListener('pointerdown', ev => { giu = { x: ev.clientX, y: ev.clientY, yaw: sguardo.yaw, pitch: sguardo.pitch, mosso: false }; el.setPointerCapture(ev.pointerId); });
el.addEventListener('pointermove', ev => {
  if (!giu) return;
  const dx = ev.clientX - giu.x, dy = ev.clientY - giu.y;
  if (Math.hypot(dx, dy) > 6) giu.mosso = true;
  if (giu.mosso) {
    sguardo.yaw = giu.yaw + dx * .0042; sguardo.pitch = THREE.MathUtils.clamp(giu.pitch + dy * .0035, -1.1, 1.1);
    viaggio && (viaggio.yawA = null);
  }
});
el.addEventListener('pointerup', ev => {
  if (giu && !giu.mosso) {
    const ndc = new THREE.Vector2(ev.clientX / innerWidth * 2 - 1, -(ev.clientY / innerHeight) * 2 + 1);
    ray.setFromCamera(ndc, camera); scegli(ray.ray.origin.clone(), ray.ray.direction.clone(), false);
  }
  giu = null;
});
addEventListener('keydown', ev => { tasti.add(ev.key.toLowerCase()); if (ev.key === 'PageDown') vaiSala(salaDi(rig.position.z) + 1); if (ev.key === 'PageUp') vaiSala(salaDi(rig.position.z) - 1); });
addEventListener('keyup', ev => tasti.delete(ev.key.toLowerCase()));
addEventListener('resize', () => { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight); });

// visore
const vrBtn = VRButton.createButton(renderer, { optionalFeatures: ['hand-tracking', 'local-floor'] });
vrBtn.id = 'vr';
function etichettaVR() {
  const t = vrBtn.textContent;
  if (/ENTER VR/i.test(t)) vrBtn.textContent = 'Entra nel visore';
  else if (/EXIT VR/i.test(t)) vrBtn.textContent = 'Esci dal visore';
  else if (/NOT|AVAILABLE/i.test(t) && !/visore/.test(t)) vrBtn.style.display = 'none';
}
const osservaVR = new MutationObserver(etichettaVR);
osservaVR.observe(vrBtn, { childList: true, characterData: true, subtree: true });
etichettaVR();
$('#comandi').prepend(vrBtn);
vrBtn.addEventListener('click', () => { avviaSuono(); });

const mani = [0, 1].map(i => {
  const c = renderer.xr.getController(i);
  const linea = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(0, 0, -1)]),
    new THREE.LineBasicMaterial({ color: 0xffd27a, transparent: true, opacity: .7 }));
  linea.scale.z = 6; c.add(linea);
  c.addEventListener('select', () => {
    const o = new THREE.Vector3(), q = new THREE.Quaternion(); c.getWorldPosition(o); c.getWorldQuaternion(q);
    scegli(o, new THREE.Vector3(0, 0, -1).applyQuaternion(q), true);
  });
  c.addEventListener('connected', ev => { c.userData.sorgente = ev.data; linea.visible = ev.data.targetRayMode === 'tracked-pointer' || !!ev.data.hand; });
  rig.add(c);
  return c;
});
const anello = new THREE.Mesh(new THREE.RingGeometry(.22, .28, 32), new THREE.MeshBasicMaterial({ color: 0xffd27a, transparent: true, opacity: .8 }));
anello.rotation.x = -Math.PI / 2; anello.visible = false; scene.add(anello);
renderer.xr.addEventListener('sessionstart', () => { camera.position.set(0, 0, 0); rig.position.y = 0; $('#mirino').style.display = 'none'; });
renderer.xr.addEventListener('sessionend', () => { camera.position.set(0, OCCHI, 0); rig.rotation.set(0, 0, 0); });
let scattoPronto = true, bottoniPrima = {};

// ---------- ciclo ----------
const orologio = new THREE.Clock();
let tCarica = 0, salaQui = -1;
const pos = new THREE.Vector3();
function ciclo() {
  const dt = Math.min(orologio.getDelta(), .1);
  const inVR = renderer.xr.isPresenting;
  if (!inVR) {
    if (viaggio) {
      viaggio.t += dt / viaggio.durata; const k = THREE.MathUtils.smootherstep(Math.min(viaggio.t, 1), 0, 1);
      rig.position.lerpVectors(viaggio.da, viaggio.a, k);
      if (viaggio.yawA !== null) {
        let d = viaggio.yawA - viaggio.yawDa; d = Math.atan2(Math.sin(d), Math.cos(d));
        sguardo.yaw = viaggio.yawDa + d * k; sguardo.pitch *= (1 - k * .2);
      }
      if (viaggio.t >= 1) viaggio = null;
    }
    const v = new THREE.Vector3((tasti.has('d') || tasti.has('arrowright') ? 1 : 0) - (tasti.has('a') || tasti.has('arrowleft') ? 1 : 0), 0,
      (tasti.has('s') || tasti.has('arrowdown') ? 1 : 0) - (tasti.has('w') || tasti.has('arrowup') ? 1 : 0));
    if (v.lengthSq()) { viaggio = null; v.normalize().multiplyScalar(2.4 * dt).applyAxisAngle(new THREE.Vector3(0, 1, 0), sguardo.yaw); rig.position.add(v); limita(rig.position); }
    camera.rotation.set(-sguardo.pitch, sguardo.yaw, 0);
  } else {
    // levette e tasti dei manipoli
    anello.visible = false;
    for (const c of mani) {
      const s = c.userData.sorgente; if (!s || !s.gamepad) continue;
      const ax = s.gamepad.axes, bt = s.gamepad.buttons;
      const x = ax[2] || 0, y = ax[3] || 0;
      if (s.handedness === 'left' && Math.hypot(x, y) > .15) {
        const yawT = new THREE.Euler().setFromQuaternion(camera.getWorldQuaternion(new THREE.Quaternion()), 'YXZ').y;
        const v = new THREE.Vector3(x, 0, y).multiplyScalar(2.2 * dt).applyAxisAngle(new THREE.Vector3(0, 1, 0), yawT);
        rig.position.add(v); limita(rig.position);
      }
      if (s.handedness === 'right') {
        if (Math.abs(x) > .7 && scattoPronto) { scattoPronto = false; giraVerso(new THREE.Euler().setFromQuaternion(camera.getWorldQuaternion(new THREE.Quaternion()), 'YXZ').y - Math.sign(x) * Math.PI / 6); }
        if (Math.abs(x) < .3) scattoPronto = true;
      }
      const a = bt[4] && bt[4].pressed, b = bt[5] && bt[5].pressed, k = s.handedness;
      if (a && !bottoniPrima[k + 'a']) vaiSala(salaDi(camera.getWorldPosition(pos).z) + 1);
      if (b && !bottoniPrima[k + 'b']) vaiSala(salaDi(camera.getWorldPosition(pos).z) - 1);
      bottoniPrima[k + 'a'] = a; bottoniPrima[k + 'b'] = b;
      // anello dove si salterebbe
      const o = new THREE.Vector3(), q = new THREE.Quaternion(); c.getWorldPosition(o); c.getWorldQuaternion(q);
      ray.set(o, new THREE.Vector3(0, 0, -1).applyQuaternion(q)); ray.far = 30;
      const h = ray.intersectObjects(cliccabili, false)[0];
      if (h && h.object === pavimento) { anello.position.copy(h.point).setY(.01); anello.visible = true; }
    }
  }
  // foto e cartellini: carica vicino, libera lontano
  tCarica -= dt;
  camera.getWorldPosition(pos);
  if (tCarica <= 0) {
    tCarica = .4;
    for (const e of esposti) {
      const d = Math.hypot(pos.x - e.g.position.x, pos.z - e.g.position.z);
      const voluto = d < (e.grande ? 9 : 6.5) ? 2 : d < 34 ? 1 : 0;
      if (e.carico !== voluto) caricaFoto(e, voluto);
      if (d < 9 && !e.cardTex) { e.cardTex = disegnaCard(e); e.card.material.map = e.cardTex; e.card.material.color.set(0xffffff); e.card.material.needsUpdate = true; }
      else if (d > 14 && e.cardTex) { e.card.material.map = null; e.card.material.color.set(0xe9dfc9); e.card.material.needsUpdate = true; e.cardTex.dispose(); e.cardTex = null; }
    }
    const s = salaDi(pos.z);
    if (s !== salaQui) { salaQui = s; document.querySelectorAll('#sale button').forEach((b, i) => b.classList.toggle('qui', i === s)); }
    // suono: nell'ultima sala la canzone, altrove il silenzio della biblioteca
    if (ac && ambienteGain) {
      const ultima = s === pianta.length - 1;
      const vol = suonoSi ? 1 : 0;
      ambienteGain.gain.setTargetAtTime(vol * (ultima ? .15 : .9), ac.currentTime, .8);
      if (ultima && suonoSi) { if (canzone.paused) canzone.play().catch(() => {}); canzone.volume = Math.min(.85, canzone.volume + .06); }
      else { canzone.volume = Math.max(0, canzone.volume - .06); if (canzone.volume === 0 && !canzone.paused) canzone.pause(); }
    }
  }
  renderer.render(scene, camera);
}

// partenza
esposti.forEach(e => caricaFoto(e, 0));
rig.position.set(0, 0, .6);
$('#carica').remove();
renderer.setAnimationLoop(ciclo);
$('#entra').onclick = () => { $('#aiuto').remove(); avviaSuono(); };
window.__mostra = { pianta, esposti, rig, vaiSala, sguardo, renderer, scene, camera, ciclo };
