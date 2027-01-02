// Il viaggio nella mostra di «Portali di Luce» (17 dicembre 2026).
// Lux guida il visitatore lungo un sentiero dentro una biblioteca antica; a ogni era la biblioteca si sbriciola in scintille
// e si apre sul paesaggio di quel tempo, poi si ricompone. Davanti a ogni foto il viaggio si ferma e compare il cartellino.
// Gli ambienti sono modellati e illuminati in anticipo (Sito/strumenti/viaggio3d, motore in mondo3d.js): nessuna lampada viva,
// pochi disegni per fotogramma, e tutto ciò che si carica entra in scena quando il visitatore è fermo.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import * as M3 from './mondo3d.js?v=12';
import { Canzone } from './canzone.js?v=1';
import { creaAltrove } from './altrove.js?v=3';
import { creaRumore, creaVoce } from './rumore.js?v=2';
import { creaBattaglia } from './battaglia.js?v=13';

const $ = s => document.querySelector(s);
const Q = new URLSearchParams(location.search);
const LEGGERO = Q.has('leggero') || (!Q.has('pieno') && /OculusBrowser|Quest|Pico|Android|iPhone|iPad|Mobile/i.test(navigator.userAgent));
const OCCHI = 1.6;
const lerp = THREE.MathUtils.lerp, cl = THREE.MathUtils.clamp;
const sm = (a, b, x) => { const t = cl((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

const [DATI, CIELO] = await Promise.all([fetch('../virtuale/dati.json').then(r => r.json()), fetch('asset/cielo/cielo.json').then(r => r.json())]);
const FOTO = Object.fromEntries(DATI.foto.map(f => [f.n, f]));

// ---------- motore ----------
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, LEGGERO ? 1.2 : 1.6));
renderer.setSize(innerWidth, innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.12;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.xr.enabled = true; renderer.xr.setFoveation(1);
$('#scena').appendChild(renderer.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0b0603);
const camera = new THREE.PerspectiveCamera(66, innerWidth / innerHeight, 0.05, 1500);
camera.position.y = OCCHI;
const rig = new THREE.Group(); rig.add(camera); scene.add(rig);

let composer = null, bloom = null;
if (!LEGGERO) {
  composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(innerWidth * renderer.getPixelRatio(), innerHeight * renderer.getPixelRatio(), { type: THREE.HalfFloatType, samples: 4 }));
  composer.addPass(new RenderPass(scene, camera));
  bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.38, 0.6, 0.9);
  composer.addPass(bloom);
  composer.addPass(new ShaderPass({
    uniforms: { tDiffuse: { value: null }, uT: { value: 0 } },
    vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `uniform sampler2D tDiffuse;uniform float uT;varying vec2 vUv;
      float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
      void main(){vec4 c=texture2D(tDiffuse,vUv);vec2 d=vUv-.5;float v=1.-dot(d,d)*1.15;
      c.rgb*=v; c.rgb+=(h(vUv*vec2(1920.,1080.)+uT)-.5)*.007; gl_FragColor=c;}`
  }));
  composer.addPass(new OutputPass());
}
const fovPer = () => innerWidth < innerHeight ? 84 : 66;
camera.fov = fovPer(); camera.updateProjectionMatrix();
addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight; camera.fov = fovPer(); camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight); if (composer) composer.setSize(innerWidth, innerHeight);
});

// ---------- caricamento ----------
const ANISO = LEGGERO ? 4 : 10;
const TEMPO = M3.TEMPO, SCIOGLI = M3.SCIOGLI;
let fatti = 0, daFare = 0;
function segui(p) { daFare++; return p.then(r => { fatti++; $('#stato').textContent = `Preparo gli ambienti: ${Math.round(fatti / daFare * 100)}%`; return r; }); }
// Lavori che bloccherebbero un fotogramma (immagini da passare alla scheda grafica): uno per volta, quando si è fermi.
const coda = []; let fermoDa = 0, sCoda = 0;
function lavora(dt) {
  const d = Math.abs(stato.s - sCoda); sCoda = stato.s; fermoDa = d < .004 ? fermoDa + dt : 0;
  if (!coda.length) return;
  const i = coda.findIndex(c => fermoDa > .25 || performance.now() > c.entro); if (i < 0) return;
  if ((lavora.n = (lavora.n || 0) + 1) % 3) return;
  coda.splice(i, 1)[0].fai();
}
const inCoda = (fai, attesa = 6000) => coda.push({ fai, entro: performance.now() + attesa });
async function immagine(url, gira) { const r = await M3.prendi(url); return createImageBitmap(await r.blob(), gira ? { imageOrientation: 'flipY' } : {}); }

const NOISE = `
vec3 m289(vec3 x){return x-floor(x*(1./289.))*289.;}vec4 m289(vec4 x){return x-floor(x*(1./289.))*289.;}
vec4 pmt(vec4 x){return m289(((x*34.)+1.)*x);}vec4 tis(vec4 r){return 1.79284291400159-.85373472095314*r;}
float snoise(vec3 v){const vec2 C=vec2(1./6.,1./3.);const vec4 D=vec4(0.,.5,1.,2.);
vec3 i=floor(v+dot(v,C.yyy));vec3 x0=v-i+dot(i,C.xxx);vec3 g=step(x0.yzx,x0.xyz);vec3 l=1.-g;
vec3 i1=min(g.xyz,l.zxy);vec3 i2=max(g.xyz,l.zxy);vec3 x1=x0-i1+C.xxx;vec3 x2=x0-i2+C.yyy;vec3 x3=x0-D.yyy;
i=m289(i);vec4 p=pmt(pmt(pmt(i.z+vec4(0.,i1.z,i2.z,1.))+i.y+vec4(0.,i1.y,i2.y,1.))+i.x+vec4(0.,i1.x,i2.x,1.));
float n_=.142857142857;vec3 ns=n_*D.wyz-D.xzx;vec4 j=p-49.*floor(p*ns.z*ns.z);vec4 x_=floor(j*ns.z);vec4 y_=floor(j-7.*x_);
vec4 x=x_*ns.x+ns.yyyy;vec4 y=y_*ns.x+ns.yyyy;vec4 h=1.-abs(x)-abs(y);vec4 b0=vec4(x.xy,y.xy);vec4 b1=vec4(x.zw,y.zw);
vec4 s0=floor(b0)*2.+1.;vec4 s1=floor(b1)*2.+1.;vec4 sh=-step(h,vec4(0.));vec4 a0=b0.xzyw+s0.xzyw*sh.xxyy;vec4 a1=b1.xzyw+s1.xzyw*sh.zzww;
vec3 p0=vec3(a0.xy,h.x);vec3 p1=vec3(a0.zw,h.y);vec3 p2=vec3(a1.xy,h.z);vec3 p3=vec3(a1.zw,h.w);
vec4 norm=tis(vec4(dot(p0,p0),dot(p1,p1),dot(p2,p2),dot(p3,p3)));p0*=norm.x;p1*=norm.y;p2*=norm.z;p3*=norm.w;
vec4 m=max(.6-vec4(dot(x0,x0),dot(x1,x1),dot(x2,x2),dot(x3,x3)),0.);m=m*m;
return 42.*dot(m*m,vec4(dot(p0,x0),dot(p1,x1),dot(p2,x2),dot(p3,x3)));}`;

// ---------- il percorso ----------
// Le misure vanno d'accordo con Sito/strumenti/viaggio3d/ere.py: le foto cadono al centro delle campate, gli archi sui pilastri.
const PASSO = 9, INIZIO = 13.5, CODA = 9, CORRIDOIO = 13.5, DAVANTI = 3.3;
const tappe = [], ere = [], esposti = [];
{
  let z = -8;
  DATI.parti.forEach((p, i) => {
    const zArco = z;
    if (i === 4) tappe.push({ tipo: 'rumore', i: 3, s: zArco + 7 });      // nel corridoio di libri prima dello sguardo moderno
    tappe.push({ tipo: 'era', i, s: zArco + 5.2 });
    p.portali.forEach((n, k) => {
      const zf = zArco - INIZIO - k * PASSO, lato = Math.round((-21.5 - zf) / PASSO) % 2 ? 1 : -1;   // a sinistra e a destra, come le campate della sala
      const e = { n, f: FOTO[n], i, k, zf, lato, tappa: tappe.length };
      esposti.push(e); tappe.push({ tipo: 'foto', i, e, s: zf + DAVANTI });
      if (n === '79') tappe.push({ tipo: 'battaglia', i, s: zf + DAVANTI - 4.6 });
    });
    const zUltima = zArco - INIZIO - (p.portali.length - 1) * PASSO;
    const zFine = zUltima - CODA;
    const ultima = i === DATI.parti.length - 1;
    const s0 = zArco - INIZIO + DAVANTI;        // prima sosta dell'era
    ere.push({ i, p, zArco, zFine, ultima,
      a: s0 - 1.5, b: s0 - 7.5,                   // la biblioteca si sbriciola dopo la prima foto
      c: ultima ? -1e9 : zUltima + DAVANTI - 2.5, d: ultima ? -1e9 : zFine + 1 });   // e si ricompone dopo l'ultima
    z = zFine - CORRIDOIO;
  });
  tappe.push({ tipo: 'casa', s: esposti[esposti.length - 1].zf - 19 + 6 });
}
const Z_CASA = esposti[esposti.length - 1].zf - 19;      // la casa in fondo al viale: la stessa misura è in ere.py
function eraDi(z) { let r = 0; ere.forEach((e, i) => { if (z <= e.zArco + 3) r = i; }); return r; }
function sciogliDi(z) {
  const e = ere[eraDi(z)];
  if (e.subito && z > e.c) return sm(e.zArco + 2, e.zArco - 4, z);     // scelta con «Vai a»: il suo mondo è aperto da subito
  if (z > e.a) return 0;
  if (z > e.b) return sm(e.a, e.b, z);
  if (z > e.c) return 1;
  return 1 - sm(e.c, e.d, z);
}

// ---------- la biblioteca e gli archi ----------
const biblio = new M3.Biblioteca(scene, LEGGERO), mondi = [];
const CENTRO = -26;      // centro del primo modulo: qui si fotografa la sala per i riflessi
let oggetti = null;
function fotografaSala() {
  const L = biblio.leggero, n = new THREE.WebGLCubeRenderTarget(4, { type: THREE.HalfFloatType }), tm = renderer.toneMapping;
  renderer.setRenderTarget(n, 0); renderer.clear(); renderer.setRenderTarget(null); renderer.toneMapping = THREE.NoToneMapping; biblio.leggero = false; M3.CUBO.value = n.texture;
  const visibili = scene.children.filter(o => o.visible && o !== biblio.g && o !== cieloVero); visibili.forEach(o => { o.visible = false; });
  let c = null;
  for (let k = 0; k < 2; k++) {       // due volte: così anche gli ori si specchiano negli ori
    c = new THREE.WebGLCubeRenderTarget(LEGGERO ? 128 : 256, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
    const q = new THREE.CubeCamera(.1, 80, c); q.position.set(0, 2.6, CENTRO); biblio.aggiorna(CENTRO, 0, 0); q.update(renderer, scene); M3.CUBO.value = c.texture;
  }
  visibili.forEach(o => { o.visible = true; }); renderer.toneMapping = tm; biblio.leggero = L;
}
function targa(p) {
  const cv = document.createElement('canvas'); cv.width = 1600; cv.height = 420;
  const g = cv.getContext('2d');
  const gr = g.createLinearGradient(0, 0, 0, 420); gr.addColorStop(0, '#2b1a0d'); gr.addColorStop(1, '#170d06');
  g.fillStyle = gr; g.fillRect(0, 0, 1600, 420);
  g.strokeStyle = '#d6ad5c'; g.lineWidth = 8; g.strokeRect(18, 18, 1564, 384); g.lineWidth = 2; g.strokeRect(36, 36, 1528, 348);
  g.textAlign = 'center'; g.fillStyle = '#e3bd6b';
  g.font = '700 40px Instrument, Arial'; g.letterSpacing = '12px'; g.fillText(p.num.toUpperCase(), 800, 112);
  g.letterSpacing = '0px'; g.fillStyle = '#fbf1dc'; g.font = '400 112px Fraunces, Georgia'; g.fillText(p.titolo, 800, 245);
  g.fillStyle = '#e8d3a8'; g.font = 'italic 400 56px Crimson, Georgia'; g.fillText(p.sotto, 800, 330);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = ANISO; return t;
}
function archi() {
  const m = M3.materiale({ ...(LEGGERO ? {} : { PIENO: 1 }), STRATI: 1 }, { tD: { value: biblio.trame.sd }, tN: { value: biblio.trame.sn }, uLmax: { value: oggetti.lmax ?? 6 } });
  const [W, H, y, z] = oggetti.targa;
  ere.forEach(e => {
    const a = new THREE.Group(); a.position.z = e.zArco; const c = new THREE.Mesh(oggetti.G.arco0, m[0]); c.frustumCulled = false; a.add(c);
    const t = targa(e.p); for (const s of [1, -1]) { const tg = new THREE.Mesh(new THREE.PlaneGeometry(W, H), new THREE.MeshBasicMaterial({ map: t, transparent: true, color: 0xf4e8d2, fog: false })); tg.position.set(0, y, s * z); if (s < 0) tg.rotation.y = Math.PI; a.add(tg); }
    scene.add(a); e.arco = a; e.corpo = c; e.targhe = a.children.slice(1); e.mArco = m;
  });
}
// la luna entra dalle finestre di sinistra
function raggiDiLuna() {
  const P = [], U = [], I = [], dir = new THREE.Vector3(.76, -.62, -.2).normalize();
  for (const zb of [4.5, -4.5]) for (let k = 0; k < 4; k++) {
    const y0 = 4.6 + k * .62, z0 = zb, L = 8.6, b = P.length / 3;
    for (const [s, t] of [[-1, 0], [1, 0], [1, 1], [-1, 1]]) { P.push(-4.85 + dir.x * L * t, y0 + dir.y * L * t, z0 + s * (.92 + .12 * t) + dir.z * L * t); U.push(s * .5 + .5, t); }
    I.push(b, b + 1, b + 2, b, b + 2, b + 3);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I);
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false, uniforms: { ...M3.CONDIVISI },
    vertexShader: 'attribute float aZ;varying vec2 vU;varying vec3 vP;void main(){vU=uv;vP=position+vec3(0.,0.,aZ);gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.);}',
    fragmentShader: `uniform float uT,uSciogli;uniform sampler2D uNoise;varying vec2 vU;varying vec3 vP;void main(){float b=smoothstep(0.,.22,vU.x)*smoothstep(1.,.78,vU.x);b*=.75+.25*step(.04,abs(vU.x-.5));
      float n=texture2D(uNoise,vP.xz*.06+vec2(uT*.006,0.)).r*.6+texture2D(uNoise,vP.zy*.17-uT*.004).g*.4;float d=distance(cameraPosition,vP);
      gl_FragColor=vec4(vec3(.36,.50,.86)*b*(1.-vU.y)*(.35+n)*.085*smoothstep(.4,2.4,d)*(1.-smoothstep(26.,44.,d))*(1.-uSciogli),1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }` });
  biblio.pezzo(g, [m, m], 0, 4);
}

// ---------- le ere ----------
const ERE = [
  { pano: 1, nebbia: [0.3, 0.13, 0.07], denso: 0.012, lim: 5.0, part: { col: [1, .45, .12], vel: [0, .55, 0], giro: .35, size: 5, lampi: 1 }, musica: 'prologo/prologo.m4a' },
  { pano: 2, nebbia: [0.2, 0.12, 0.16], denso: 0.008, lim: 5.0, part: { col: [.85, 1, .35], vel: [0, .05, 0], giro: 1.2, size: 4, lampi: 1 }, musica: '../asset/musica/luminous_deep_space.m4a' },
  { pano: 3, nebbia: [0.34, 0.19, 0.15], denso: 0.007, lim: 4.0, part: { col: [1, .85, .5], vel: [0, .08, 0], giro: .5, size: 3.5, lampi: 0 }, musica: 'memori/memori.mp3' },
  { pano: 4, nebbia: [0.035, 0.05, 0.08], denso: 0.012, lim: 4.8, part: { col: [1, .8, .45], vel: [0, .1, 0], giro: .8, size: 3.5, lampi: 1 }, musica: 'lux/lux.mp3' },
  { pano: 5, nebbia: [0.05, 0.08, 0.15], denso: 0.009, lim: 4.2, part: { col: [.8, .9, 1], vel: [0, -.35, 0], giro: .25, size: 3, lampi: 0 }, musica: 'luna/luna.mp3' },
  { pano: 6, nebbia: [0.04, 0.07, 0.14], denso: 0.011, lim: 3.8, part: { col: [1, 1, 1], vel: [0, -.55, 0], giro: .3, size: 4, lampi: 0 }, musica: 'rivelazione/rivelazione.mp3' },
];
const BIBLIO = { part: { col: [1, .78, .45], vel: [0, .02, 0], giro: .2, size: 2.6, lampi: 0 } };
const R = 420;
const mondo = new THREE.Group(); scene.add(mondo);
const panoMat = new THREE.MeshBasicMaterial({ side: THREE.BackSide, fog: false, transparent: true, depthWrite: false });
const pano = new THREE.Mesh(new THREE.CylinderGeometry(R, R, 2 * Math.PI * R / 4, 160, 1, true), panoMat);
pano.renderOrder = -2; mondo.add(pano);
// la volta: da 22 gradi allo zenit il cielo dello stesso panorama (strumenti/viaggio3d/zenit.py), che in basso è identico al cilindro
const ZB = 20, ZG = 22, voltaMat = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, fog: false, transparent: true, depthWrite: false });
const voltaGeo = (() => {
  const A = 28, G = 96, p = [], uv = [], ix = [];
  for (let i = 0; i <= A; i++) for (let j = 0; j <= G; j++) {
    const z = i / A * (90 - ZG), el = (90 - z) * Math.PI / 180, a = j / G * 2 * Math.PI, r = z / (90 - ZB), q = R * .985 / Math.max(Math.cos(el), Math.cos(ZG * Math.PI / 180) * .75);
    p.push(Math.cos(el) * Math.sin(a) * q, Math.sin(el) * q, Math.cos(el) * Math.cos(a) * q); uv.push(.5 + r * Math.sin(a) / 2, .5 - r * Math.cos(a) / 2);
    if (i < A && j < G) { const k = i * (G + 1) + j; ix.push(k, k + G + 1, k + 1, k + 1, k + G + 1, k + G + 2); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix); return g;
})();
const volta = new THREE.Mesh(voltaGeo, voltaMat); volta.renderOrder = -1.5; volta.frustumCulled = false; mondo.add(volta);
const cieloMat = new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false, fog: false, transparent: true,
  uniforms: { uAlto: { value: new THREE.Color() }, uBasso: { value: new THREE.Color() }, uA: { value: 1 }, uT: TEMPO },
  vertexShader: 'varying vec3 vD;void main(){vD=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader: `uniform vec3 uAlto,uBasso;uniform float uA,uT;varying vec3 vD;
    float h(vec3 p){return fract(sin(dot(p,vec3(12.9898,78.233,37.719)))*43758.5453);}
    void main(){float y=vD.y;vec3 c=mix(uBasso,uAlto,smoothstep(.55,.95,y));
      vec3 q=floor(vD*420.);float s=h(q);float st=step(.9965,s)*(.4+.6*h(q+3.))*(0.75+.25*sin(uT*2.+s*80.));
      c+=vec3(st)*smoothstep(.45,.7,y)*1.4; gl_FragColor=vec4(c,uA);}`
});
const cielo = new THREE.Mesh(new THREE.SphereGeometry(R * .99, 48, 24), cieloMat); cielo.renderOrder = -3; mondo.add(cielo);
function coloreBordo(img, alto) {
  const c = document.createElement('canvas'); c.width = 64; c.height = 16; const g = c.getContext('2d');
  g.drawImage(img, 0, alto ? 0 : img.height * .47, img.width, img.height * .06, 0, 0, 64, 16);
  const d = g.getImageData(0, 0, 64, 16).data; let r = 0, gg = 0, b = 0; for (let i = 0; i < d.length; i += 4) { r += d[i]; gg += d[i + 1]; b += d[i + 2]; }
  const n = d.length / 4; return new THREE.Color(r / n / 255, gg / n / 255, b / n / 255).convertSRGBToLinear();
}
const panoTex = [], voltaTex = [];
async function caricaPano(i) {
  const v = new THREE.Texture(await immagine(`asset/pano/zenit${ERE[i].pano}.jpg`, true)); v.flipY = false; v.colorSpace = THREE.SRGBColorSpace; v.anisotropy = ANISO; v.needsUpdate = true; voltaTex[i] = v;
  const b = await immagine(`asset/pano/era${ERE[i].pano}.jpg`, true); ERE[i].alto = coloreBordo2(b, true);
  const t = new THREE.Texture(b); t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.repeat.x = -1; t.anisotropy = ANISO; t.needsUpdate = true; panoTex[i] = t; return t;
}
// l'immagine arriva già capovolta per la scheda grafica: l'alto del cielo è in fondo
const coloreBordo2 = (b, alto) => { const c = document.createElement('canvas'); c.width = 64; c.height = 64; const g = c.getContext('2d'); g.translate(0, 64); g.scale(1, -1); g.drawImage(b, 0, 0, 64, 64); return coloreBordo(c, alto); };
async function caricaEra(i, subito) {
  const t = await caricaPano(i), e = new M3.Era(scene, i, LEGGERO); await e.carica(t, null);
  const su = [t, voltaTex[i], ...e.trame].map(x => () => renderer.initTexture(x));
  if (subito) su.forEach(f => f()); else await new Promise(r => { su.forEach(f => inCoda(f)); inCoda(r); });
  e.U.uNebS.value.copy(e.U.uSolC.value).multiplyScalar(.22);
  if (!subito) await scalda(e, i); mondi[i] = e;
}
// I materiali di un mondo si preparano prima che appaia: senza bloccare il disegno, poi con una prova fuori dallo schermo.
const tPROVA = new THREE.WebGLRenderTarget(64, 64, { type: THREE.HalfFloatType });
async function scalda(e, i) {
  const z = (ere[i].a + ere[i].b) / 2, d = new THREE.Vector3(0, 0, -1); e.aggiorna(z, d, 1, true);
  const c = new THREE.PerspectiveCamera(80, 1, .1, 400); c.position.set(0, 1.7, z); c.updateMatrixWorld();
  if (composer) renderer.setRenderTarget(tPROVA); const p = renderer.compileAsync(e.g, c, scene); renderer.setRenderTarget(null); e.aggiorna(z, d, 0);
  await Promise.race([p, new Promise(r => setTimeout(r, 4000))]);
  await new Promise(r => inCoda(() => { e.aggiorna(z, d, 1, true); const altri = scene.children.filter(o => o.visible && o !== e.g); altri.forEach(o => { o.visible = false; }); renderer.setRenderTarget(tPROVA); renderer.render(scene, c); renderer.setRenderTarget(null); altri.forEach(o => { o.visible = true; }); e.aggiorna(z, d, 0); e.ult = 1e9; r(); }));
}
// le altre ere arrivano una alla volta mentre si cammina
async function caricaTutte() { for (let n = 0; n < ERE.length * 3; n++) { const q = salto ? Math.min(salto.i, ERE.length - 1) : eraDi(stato.s), j = ERE.map((_, d) => (q + d) % ERE.length).find(j => !mondi[j]); if (j === undefined) return; try { await caricaEra(j); } catch (e) { console.warn('era', j + 1, e); await new Promise(r => setTimeout(r, 4000)); } } }
let eraMostrata = -1;
function mostraEra(i) {
  if (i === eraMostrata || !panoTex[i]) return; eraMostrata = i;
  const prima = !!panoMat.map; panoMat.map = panoTex[i]; voltaMat.map = voltaTex[i]; if (!prima) panoMat.needsUpdate = voltaMat.needsUpdate = true;
  const e = ERE[i]; if (e.alto) { cieloMat.uniforms.uAlto.value.copy(e.alto).multiplyScalar(.8); cieloMat.uniforms.uBasso.value.copy(e.alto); }
}

// ---------- il cielo vero sopra la volta: stelle fino alla sesta grandezza, Via Lattea, costellazioni ----------
// È il cielo di questo momento sopra l'Italia (42° N, 12,5° E): ruota con il tempo siderale.
const LAT = 42 * Math.PI / 180, LON = 12.5, RC = 380;
const cieloVero = new THREE.Group(); cieloVero.matrixAutoUpdate = false; scene.add(cieloVero);
const eqV = (ra, de, r = 1) => { const a = ra * Math.PI / 180, d = de * Math.PI / 180; return new THREE.Vector3(Math.cos(d) * Math.cos(a) * r, Math.cos(d) * Math.sin(a) * r, Math.sin(d) * r); };
const vlTex = new THREE.TextureLoader().load('asset/cielo/via_lattea.jpg'); vlTex.colorSpace = THREE.SRGBColorSpace; vlTex.generateMipmaps = false; vlTex.minFilter = THREE.LinearFilter;
const viaLatteaMat = new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false, fog: false, transparent: true,
  uniforms: { uMap: { value: vlTex }, uA: { value: 1 }, uL: { value: .8 } },
  vertexShader: 'varying vec3 vL,vW;void main(){vL=position;vW=mat3(modelMatrix)*position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader: `uniform sampler2D uMap;uniform float uA,uL;varying vec3 vL,vW;
    void main(){vec3 d=normalize(vL);float ra=atan(d.y,d.x);float de=asin(clamp(d.z,-1.,1.));
      vec3 c=texture2D(uMap,vec2(fract(.5-ra/6.2831853),.5+de/3.1415927)).rgb;gl_FragColor=vec4(c*uL,uA*smoothstep(.05,.32,normalize(vW).y));
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`
});
const viaLattea = new THREE.Mesh(new THREE.SphereGeometry(RC, 64, 32), viaLatteaMat); viaLattea.renderOrder = -2.8; cieloVero.add(viaLattea);
function coloreBV(bv) {
  const T = 4600 * (1 / (.92 * bv + 1.7) + 1 / (.92 * bv + .62)) / 100;
  const r = T <= 66 ? 255 : 329.7 * Math.pow(T - 60, -.1332), g = T <= 66 ? 99.47 * Math.log(T) - 161.12 : 288.12 * Math.pow(T - 60, -.0755), b = T >= 66 ? 255 : T <= 19 ? 0 : 138.52 * Math.log(T - 10) - 305.04;
  return new THREE.Color(cl(r, 0, 255) / 255, cl(g, 0, 255) / 255, cl(b, 0, 255) / 255).lerp(new THREE.Color(1, 1, 1), .35);
}
{
  const n = CIELO.stelle.length, pos = new Float32Array(n * 3), col = new Float32Array(n * 3), mag = new Float32Array(n);
  CIELO.stelle.forEach(([ra, de, m, bv], k) => { eqV(ra, de, RC * .97).toArray(pos, k * 3); coloreBV(bv).toArray(col, k * 3); mag[k] = m; });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aCol', new THREE.BufferAttribute(col, 3)); g.setAttribute('aMag', new THREE.BufferAttribute(mag, 1));
  const stelle = new THREE.Points(g, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
    uniforms: { uA: { value: 1 }, uPR: { value: renderer.getPixelRatio() }, uT: TEMPO },
    vertexShader: `attribute vec3 aCol;attribute float aMag;uniform float uPR,uT;varying vec3 vC;varying float vB;
      void main(){vC=aCol;float s=clamp(6.6-aMag,.6,8.);vB=clamp(1.25-aMag*.16,.18,1.25)*(.88+.12*sin(uT*3.+aMag*41.+position.x));
        vB*=smoothstep(.05,.32,normalize(mat3(modelMatrix)*position).y);
        gl_PointSize=(1.2+s*.75)*uPR;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `uniform float uA;varying vec3 vC;varying float vB;
      void main(){vec2 d=gl_PointCoord-.5;float r=length(d);float a=smoothstep(.5,.0,r);a=a*a*(1.+2.*smoothstep(.18,0.,r));
        gl_FragColor=vec4(vC*vB*1.7*a*uA,1.);}`
  }));
  stelle.renderOrder = -2.7; stelle.frustumCulled = false; cieloVero.add(stelle); cieloVero.userData.stelle = stelle;
  // le linee delle costellazioni, in oro tenue: ogni tratto segue il cielo (è spezzato in 4)
  const L = [];
  CIELO.linee.forEach(l => { for (let i = 1; i < l.length; i++) { const A = eqV(...l[i - 1]), B = eqV(...l[i]); for (let j = 0; j < 4; j++) { L.push(A.clone().lerp(B, j / 4).normalize().multiplyScalar(RC * .96), A.clone().lerp(B, (j + 1) / 4).normalize().multiplyScalar(RC * .96)); } } });
  const linee = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(L), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending, uniforms: { uA: { value: .4 } },
    vertexShader: 'varying float vY;void main(){vY=normalize(mat3(modelMatrix)*position).y;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: 'uniform float uA;varying float vY;void main(){gl_FragColor=vec4(vec3(.88,.72,.4)*uA*smoothstep(.05,.32,vY),1.);}' }));
  linee.renderOrder = -2.6; linee.frustumCulled = false; cieloVero.add(linee); cieloVero.userData.linee = linee;
  // i nomi in italiano: un solo foglio di testi, ogni nome ne usa un pezzo
  const nomi = CIELO.nomi.map(([t, ra, de, rk]) => [t.replace(/ /g, ' '), ra, de, rk]);
  const cv = document.createElement('canvas'); cv.width = 2048; cv.height = 2048; const g2 = cv.getContext('2d');
  g2.font = 'italic 400 44px Crimson, Georgia'; g2.fillStyle = '#fff'; g2.textBaseline = 'middle';
  const righe = []; let x = 0, y = 0; const H = 60;
  nomi.forEach(([t]) => { const w = Math.ceil(g2.measureText(t).width) + 16; if (x + w > 2048) { x = 0; y += H; } righe.push([x, y, w]); x += w; });
  cieloVero.userData.nomi = { cv, nomi, righe, H };
}
function scriviNomi() {
  const { cv, nomi, righe, H } = cieloVero.userData.nomi, g = cv.getContext('2d');
  g.clearRect(0, 0, 2048, 2048); g.font = 'italic 400 44px Crimson, Georgia'; g.fillStyle = '#fff'; g.textBaseline = 'middle';
  nomi.forEach(([t], k) => g.fillText(t, righe[k][0] + 8, righe[k][1] + H / 2));
  const base = new THREE.CanvasTexture(cv), n = nomi.length; base.colorSpace = THREE.SRGBColorSpace;
  // un solo disegno per tutti i nomi: ogni cartiglio guarda il visitatore da sé
  const g3 = new THREE.InstancedBufferGeometry(), c = new Float32Array(n * 3), u = new Float32Array(n * 4), s = new Float32Array(n * 3);
  g3.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-.5, -.5, 0, .5, -.5, 0, .5, .5, 0, -.5, .5, 0]), 3)); g3.setIndex([0, 1, 2, 0, 2, 3]);
  nomi.forEach(([t, ra, de, rk], k) => { const [x, y, w] = righe[k], a = rk < 3 ? 7.2 : 5.6; eqV(ra, de, RC * .94).toArray(c, k * 3); u.set([x / 2048, 1 - (y + H) / 2048, w / 2048, H / 2048], k * 4); s.set([a * w / H, a, rk < 3 ? .62 : .4], k * 3); });
  g3.setAttribute('aC', new THREE.InstancedBufferAttribute(c, 3)); g3.setAttribute('aU', new THREE.InstancedBufferAttribute(u, 4)); g3.setAttribute('aS', new THREE.InstancedBufferAttribute(s, 3)); g3.instanceCount = n;
  const m = new THREE.Mesh(g3, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending, uniforms: { tT: { value: base }, uA: { value: 1 } },
    vertexShader: `attribute vec3 aC,aS;attribute vec4 aU;varying vec2 vU;varying float vA;
      void main(){vec3 d=mat3(modelMatrix)*aC;vec3 f=normalize(d),r=normalize(cross(f,vec3(0.,1.,0.001))),u=cross(r,f);vU=aU.xy+(position.xy+.5)*aU.zw;vA=aS.z*smoothstep(.05,.32,f.y);
        gl_Position=projectionMatrix*viewMatrix*vec4((modelMatrix*vec4(aC,1.)).xyz+r*position.x*aS.x+u*position.y*aS.y,1.);}`,
    fragmentShader: `uniform sampler2D tT;uniform float uA;varying vec2 vU;varying float vA;void main(){gl_FragColor=vec4(vec3(.95,.81,.53)*texture2D(tT,vU).a*vA*uA,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }` }));
  m.frustumCulled = false; m.renderOrder = -2.5; cieloVero.add(m); cieloVero.userData.scritte = m;
}
const vC = new THREE.Vector3(), cA = new THREE.Vector3(), cB = new THREE.Vector3();
const cP = new THREE.Vector3(0, Math.sin(LAT), -Math.cos(LAT)), cM = new THREE.Vector3(0, Math.cos(LAT), Math.sin(LAT)), cE = new THREE.Vector3(1, 0, 0);
function aggiornaCielo(S) {
  cieloVero.visible = S < .999;
  if (!cieloVero.visible) return;
  const jd = Date.now() / 864e5 + 2440587.5, lst = ((280.46061837 + 360.98564736629 * (jd - 2451545) + LON) % 360) * Math.PI / 180;
  cA.copy(cM).multiplyScalar(Math.cos(lst)).addScaledVector(cE, -Math.sin(lst));
  cB.copy(cM).multiplyScalar(Math.sin(lst)).addScaledVector(cE, Math.cos(lst));
  cieloVero.matrix.makeBasis(cA, cB, cP); camera.getWorldPosition(vC); cieloVero.matrix.setPosition(vC); cieloVero.matrixWorldNeedsUpdate = true;
  const a = 1 - S;
  viaLatteaMat.uniforms.uA.value = a; cieloVero.userData.stelle.material.uniforms.uA.value = a;
  cieloVero.userData.linee.material.uniforms.uA.value = .4 * a;
  cieloVero.userData.scritte.material.uniforms.uA.value = a;
}

// ---------- particelle: polvere d'oro, braci, lucciole, neve ----------
const NP = LEGGERO ? 420 : 2400, LATO = 26;
const pg = new THREE.BufferGeometry(), pp = new Float32Array(NP * 3), pr = new Float32Array(NP);
for (let k = 0; k < NP; k++) { pp[k * 3] = (Math.random() - .5) * LATO; pp[k * 3 + 1] = Math.random() * LATO * .5; pp[k * 3 + 2] = (Math.random() - .5) * LATO; pr[k] = Math.random(); }
pg.setAttribute('position', new THREE.BufferAttribute(pp, 3)); pg.setAttribute('aR', new THREE.BufferAttribute(pr, 1));
const partMat = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
  uniforms: { uT: TEMPO, uCam: { value: new THREE.Vector3() }, uCol: { value: new THREE.Vector3(1, .8, .5) }, uVel: { value: new THREE.Vector3() },
    uGiro: { value: .2 }, uSize: { value: 3 }, uLampi: { value: 0 }, uA: { value: 1 }, uPR: { value: renderer.getPixelRatio() } },
  vertexShader: `uniform float uT,uGiro,uSize,uPR;uniform vec3 uCam,uVel;attribute float aR;varying float vR,vV;
    void main(){vR=aR;vec3 p=position+uVel*uT*(.6+aR*.8);
      p.x+=sin(uT*.3*uGiro+aR*40.)*uGiro*.8;p.z+=cos(uT*.27*uGiro+aR*31.)*uGiro*.8;
      vec3 b=vec3(${LATO.toFixed(1)},${(LATO * .5).toFixed(1)},${LATO.toFixed(1)});
      vec3 o=uCam-vec3(b.x*.5,0.,b.z*.5);p=mod(p-o,b)+o;
      vec4 mv=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*mv;
      gl_PointSize=min(uSize*uPR*(0.5+aR)*(10./max(-mv.z,.2)),40.);vR=aR;vV=smoothstep(.5,1.6,-mv.z);}`,
  fragmentShader: `uniform vec3 uCol;uniform float uT,uLampi,uA;varying float vR,vV;
    void main(){vec2 d=gl_PointCoord-.5;float a=1.-smoothstep(0.,.5,length(d));a*=a*vV;
      float f=mix(1.,.5+.5*sin(uT*(1.5+vR*3.)+vR*60.),uLampi);gl_FragColor=vec4(uCol*1.6,a*f*uA*.9);}`
});
const particelle = new THREE.Points(pg, partMat); particelle.frustumCulled = false; scene.add(particelle);

// ---------- le foto, sui cavalletti intagliati ----------
const NERA = (() => { const t = new THREE.DataTexture(new Uint8Array([26, 18, 12, 255]), 1, 1); t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t; })();
const tAlone = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d');
  const r = g.createRadialGradient(128, 128, 0, 128, 128, 128); r.addColorStop(0, 'rgba(255,215,150,.9)'); r.addColorStop(.25, 'rgba(255,190,110,.35)'); r.addColorStop(1, 'rgba(255,170,90,0)');
  g.fillStyle = r; g.fillRect(0, 0, 256, 256); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
})();
let fotoInArrivo = 0;
async function caricaFoto(e, size) {
  if (e.size >= size || e.carica || fotoInArrivo > 1) return;
  e.carica = true; fotoInArrivo++;
  try {
    const b = await immagine(`../../foto/${e.n}-${size}.webp`, true), t = new THREE.Texture(b); t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = ANISO; t.needsUpdate = true;
    await new Promise(r => inCoda(r, 1200)); renderer.initTexture(t); b.close?.();
    if (e.tex) e.tex.dispose(); e.tex = t; e.size = size; if (!(vVR && vVR.e === e)) e.mat.map = t;
  } catch { }
  e.carica = false; fotoInArrivo--;
}
function lasciaFoto(e) { if (!e.tex || (vVR && vVR.e === e)) return; e.mat.map = NERA; e.tex.dispose(); e.tex = null; e.size = 0; }
const ist = {};
async function preparaFoto() {
  const D = 'asset/mondi/', [cd, cn] = await Promise.all([M3.trama(D + 'cornice_d.jpg', { srgb: 1, aniso: ANISO }), M3.trama(D + 'cornice_n.jpg', { aniso: ANISO })]);
  const P = LEGGERO ? {} : { PIENO: 1 }, mS = M3.materiale({ ...P, STRATI: 1, MOBILE: 1 }, { tD: { value: biblio.trame.sd }, tN: { value: biblio.trame.sn } })[0], mC = M3.materiale({ ...P, MOBILE: 1 }, { tD: { value: cd }, tN: { value: cn } })[0];
  const G = { cornice: oggetti.G.cornice0, cavalletto: oggetti.G.cavalletto0, mensola: oggetti.G.mensola0 };
  // la cornice è d'oro vero: si specchia nella sala
  { const a = G.cornice.attributes.aA.array; for (let k = 0; k < a.length; k += 4) a[k + 2] = 120; }
  for (const k in G) { const m = new THREE.InstancedMesh(G[k], k === 'cornice' ? mC : mS, 24); m.frustumCulled = false; m.count = 0; scene.add(m); ist[k] = m; }
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), qi = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), X = new THREE.Vector3(1, 0, 0), v = new THREE.Vector3(), s = new THREE.Vector3();
  esposti.forEach(e => {
    const ar = e.f.ar || 1.5, W = ar >= 1 ? 1.55 : 1.55 * ar, H = ar >= 1 ? 1.55 / ar : 1.55, y = 1.72; e.W = W; e.H = H;
    q.setFromAxisAngle(Y, -e.lato * .42); qi.setFromAxisAngle(X, -.068); const base = new THREE.Matrix4().compose(v.set(e.lato * 1.75, 0, e.zf), q, s.set(1, 1, 1));
    const piano = new THREE.Matrix4().compose(v.set(0, y, .035), qi, s.set(1, 1, 1)).premultiply(base);
    e.mCav = base; e.mMen = base.clone().multiply(m4.makeTranslation(0, y - H * .58 - .02, .012)); e.mCor = piano.clone().multiply(m4.makeScale(W / .54, H / .4, 2.2));
    e.mat = new THREE.MeshBasicMaterial({ map: NERA, fog: false });
    const t = new THREE.Mesh(new THREE.PlaneGeometry(W, H), e.mat); t.matrixAutoUpdate = false; t.matrix.copy(piano).multiply(m4.makeTranslation(0, 0, .0155)); t.matrixWorldNeedsUpdate = true; t.visible = false; scene.add(t); e.g = t;
    e.mwInv = t.matrix.clone().invert(); e.size = 0; e.luce = 0;
    if (!LEGGERO) { const al = new THREE.Mesh(new THREE.PlaneGeometry(W * 2.3, H * 2.3), new THREE.MeshBasicMaterial({ map: tAlone, color: 0xffc77a, transparent: true, opacity: .2, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })); al.matrixAutoUpdate = false; al.matrix.copy(piano).multiply(m4.makeTranslation(0, 0, -.12)); al.matrixWorldNeedsUpdate = true; al.visible = false; scene.add(al); e.alone = al; }
  });
}
let zFoto = 1e9;
function aggiornaFoto(z, T, dt, S) {
  const lon = LEGGERO ? 40 : 62;
  if (Math.abs(z - zFoto) > 1) {
    zFoto = z; let n = 0;
    for (const e of esposti) {
      const d = Math.abs(e.zf - z), v = d < lon; e.g.visible = v; if (e.alone) e.alone.visible = v;
      if (v && n < 24) { ist.cornice.setMatrixAt(n, e.mCor); ist.cavalletto.setMatrixAt(n, e.mCav); ist.mensola.setMatrixAt(n++, e.mMen); }
      if (d > lon + 30) lasciaFoto(e);
    }
    for (const k in ist) { ist[k].count = n; ist[k].instanceMatrix.needsUpdate = true; }
  }
  let vicina = null;
  for (const e of esposti) {
    if (!e.g.visible) continue;
    const d = Math.abs(e.zf - z), qui = stato.modo === 'sosta' && T && T.e === e; if (e.size < 1000 && (!vicina || d < vicina.d)) vicina = { e, d };
    if (qui && !LEGGERO) caricaFoto(e, 2000);
    e.luce = lerp(e.luce, qui || (vVR && vVR.e === e) ? 1 : 0, 1 - Math.pow(.15, dt)); const k = .8 + e.luce * .35; e.mat.color.setRGB(k, k, k);
    if (e.alone) e.alone.material.opacity = .12 + e.luce * .4;
  }
  if (vicina) caricaFoto(vicina.e, 1000);
}

// ---------- Lux ----------
const lux = new THREE.Group(); scene.add(lux);
const luxMat = new THREE.ShaderMaterial({
  transparent: true, uniforms: { uT: TEMPO, uK: { value: LEGGERO ? 1 : 1.25 } },
  vertexShader: 'varying vec3 vN,vP;void main(){vN=normalize(normalMatrix*normal);vP=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader: `uniform float uT,uK;varying vec3 vN,vP;${NOISE}
    void main(){float fr=pow(clamp(1.-abs(vN.z),0.,1.),2.2);
      vec3 q=normalize(vP);float a=uT*.35;mat2 r=mat2(cos(a),-sin(a),sin(a),cos(a));q.xz=r*q.xz;
      float g=snoise(q*7.+uT*.2);float grani=smoothstep(.55,.85,g);
      float cu=pow(clamp(abs(vN.z),0.,1.),5.);
      vec3 c=vec3(1.,.56,.16)*(.62+fr*.75)+vec3(1.,.80,.42)*cu*.95+vec3(1.,.86,.55)*grani*.55;
      gl_FragColor=vec4(c*uK,.82+cu*.18);}`
});
const luxSfera = new THREE.Mesh(new THREE.SphereGeometry(.1, 40, 40), luxMat); lux.add(luxSfera);
const luxAlone = new THREE.Sprite(new THREE.SpriteMaterial({ map: tAlone, color: 0xffb75e, transparent: true, opacity: .9, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
luxAlone.scale.setScalar(.72); lux.add(luxAlone);
// la scia
const NS = LEGGERO ? 48 : 90, sg = new THREE.BufferGeometry(), sp = new Float32Array(NS * 3), sa = new Float32Array(NS);
for (let k = 0; k < NS; k++) sa[k] = k / NS;
sg.setAttribute('position', new THREE.BufferAttribute(sp, 3)); sg.setAttribute('aE', new THREE.BufferAttribute(sa, 1));
const scia = new THREE.Points(sg, new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, uniforms: { uPR: { value: renderer.getPixelRatio() } },
  vertexShader: 'attribute float aE;uniform float uPR;varying float vE;void main(){vE=aE;vec4 mv=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*mv;gl_PointSize=uPR*(1.-aE)*14.*(1./-mv.z);}',
  fragmentShader: 'varying float vE;void main(){vec2 d=gl_PointCoord-.5;float a=smoothstep(.5,0.,length(d));gl_FragColor=vec4(vec3(1.,.82,.5)*1.8,a*(1.-vE)*.4);}'
}));
scia.frustumCulled = false; scene.add(scia);
let sciaTesta = 0, sciaTimer = 0;
const luxVel = new THREE.Vector3();

// ---------- la musica ----------
// Due «piatti» che si passano il brano con una dissolvenza incrociata (Web Audio: le sfumature funzionano anche su iPhone).
// Si sbloccano tutti e due al tocco di «Inizia il viaggio».
const BASE_MUSICA = 'https://johannes1979i.github.io/portali-di-luce-video/musiche/';
const canz = new Canzone(camera, LEGGERO, BASE_MUSICA + 'time-will-keep-us/time-will-keep-us-3d.mp4'); scene.add(canz.fiume);
let cz = null, salto = null;       // la scena della canzone in corso; il salto di «Vai a» in corso
let musicaSi = true, branoOra = -1, actx = null, master = null;
const piatti = [];
const punto = {};                  // dove si era arrivati nella lettura del prologo
let zitta = false;                 // durante un video la musica si ferma davvero: della lettura non si perde una parola
function sbloccaMusica() {
  if (actx) return svegliaMusica();
  try {
    actx = new (window.AudioContext || window.webkitAudioContext)();
    master = actx.createGain(); master.gain.value = musicaSi ? 1 : 0; master.connect(actx.destination);
    for (let k = 0; k < 2; k++) {
      const a = new Audio(); a.crossOrigin = 'anonymous'; a.loop = true; a.preload = 'auto';
      const g = actx.createGain(); g.gain.value = 0;
      actx.createMediaElementSource(a).connect(g); g.connect(master);
      a.src = BASE_MUSICA + ERE[k].musica; piatti.push({ a, g, brano: k, libero: false });
    }
    canz.sblocca(actx); X.accendiSuoni(actx, master);
    svegliaMusica();
  } catch (e) { actx = null; }
}
// Il browser del visore fa partire l'audio solo dentro un gesto che riconosce: a ogni gesto si riprova, finché suona.
function svegliaMusica() {
  if (!actx) return; if (actx.state !== 'running') actx.resume();
  if (cz && cz.fase === 'canta' && (canz.v.paused || canz.v.muted)) { canz.v.muted = false; canz.v.play().catch(() => { }); }
  for (const p of piatti) {
    const suona = () => p.brano === branoOra && musicaSi && !zitta;
    if (!p.libero || (suona() && p.a.paused)) p.a.play().then(() => { p.libero = true; if (!suona()) p.a.pause(); }).catch(() => { });
  }
}
// vero se il browser tiene ferma la musica che dovrebbe suonare: basta un grilletto qualsiasi per sbloccarla
function bloccata() { if (!musicaSi || zitta || !stato.partito || branoOra < 0) return false; const p = piatti.find(p => p.brano === branoOra); return !actx || actx.state !== 'running' || !p || p.a.paused; }
const BRANI = [...ERE.map(e => e.musica), 'rumore/rumore.mp3', 'scontro/scontro.mp3']; let branoForzato = null;     // -1: silenzio
function suonaBrano(i) {
  if (!actx || i === branoOra) return;
  branoOra = i;
  const t = actx.currentTime, vol = .6;
  if (i < 0) { piatti.forEach(q => { q.g.gain.cancelScheduledValues(t); q.g.gain.setValueAtTime(q.g.gain.value, t); q.g.gain.linearRampToValueAtTime(0, t + .25); }); return; }
  let p = piatti.find(p => p.brano === i);
  if (!p) { p = piatti.find(q => q.g.gain.value < .01) || piatti[0]; if (p.brano === 0) punto[0] = p.a.currentTime; p.a.src = BASE_MUSICA + BRANI[i]; p.brano = i; }
  p.a.currentTime = i ? 0 : punto[0] || p.a.currentTime || 0; if (musicaSi && !zitta) p.a.play().catch(() => { });
  p.g.gain.cancelScheduledValues(t); p.g.gain.setValueAtTime(p.g.gain.value, t); p.g.gain.linearRampToValueAtTime(vol, t + 4);
  piatti.filter(q => q !== p).forEach(q => {
    q.g.gain.cancelScheduledValues(t); q.g.gain.setValueAtTime(q.g.gain.value, t); q.g.gain.linearRampToValueAtTime(0, t + 4);
    setTimeout(() => { if (q.brano !== branoOra) { if (q.brano === 0) punto[0] = q.a.currentTime; q.a.pause(); } }, 4300);
  });
}
$('#suono').onclick = () => { musicaSi = !musicaSi; $('#suono').textContent = musicaSi ? 'Musica: sì' : 'Musica: no';
  if (master) abbassaMusica(!!(videoAperto || vVR || cz)); if (cz && cz.fase === 'canta') canz.volume(musicaSi ? 1 : 0); };

// ---------- il viaggio ----------
const stato = { s: 2, x: 0, tappa: -1, da: 2, a: 2, t: 0, durata: 1, modo: 'fermo', sosta: 0, pausa: false, partito: false, libero: false };
const altrove = () => !!(cz || salto || X.fuori);      // si è in un'altra scena, o ci si sta andando
const SOSTA_FOTO = 8, SOSTA_ERA = 4.5, SOSTA_CASA = 1.6;
function vaiTappa(k) {
  if (X.ril) X.chiudiRilievo(true);
  k = cl(k, 0, tappe.length - 1);
  const T = tappe[k];
  stato.tappa = k; stato.da = stato.s; stato.a = T.s; stato.t = 0;
  stato.durata = Math.max(2.2, Math.abs(stato.a - stato.da) / 1.95);
  stato.modo = 'viaggio'; nascondiScheda(); fineVR.mesh.visible = false; if (k >= tappe.length - 4) canz.scalda();
}
function arrivato() {
  const T = tappe[stato.tappa];
  stato.modo = 'sosta'; stato.sosta = 0;
  if (T.tipo === 'foto') mostraScheda(T.e);
  aggiornaDove();
}
function avanti() { if (altrove()) return; if (stato.libero) return riprendiGuida(0); if (stato.modo === 'fine') return; if (stato.modo === 'sosta' && tappe[stato.tappa].tipo === 'casa') return entraCanzone(); vaiTappa(stato.tappa + 1); }
function indietro() { if (altrove()) return; if (stato.libero) return riprendiGuida(-1); vaiTappa(Math.max(0, stato.tappa - 1)); }
$('#avanti').onclick = avanti; $('#indietro').onclick = indietro;
$('#pausa').onclick = () => { stato.pausa = !stato.pausa; $('#pausa').textContent = stato.pausa ? '▶ Riprendi' : '❚❚ Pausa'; };
$('#guida').onclick = () => riprendiGuida(0);
const tasti = new Set();
addEventListener('keydown', ev => {
  if (ev.key === 'Escape' && videoAperto) { chiudiVideo(); return; }
  if (cz) { if (ev.key === 'Escape') esciCanzone(); return; }
  if (Bt.aperta) { if (ev.key === 'Escape') Bt.oltre(); return; }
  if (X.fuori || X.ril) { if (ev.key === 'Escape') X.indietro(); if (ev.key === ' ') { X.barra = true; ev.preventDefault(); } return; }
  if (ev.key === 'Escape' && !$('#sale').hidden) { chiudiVai(); return; }
  if (fotoAperta) { if (ev.key === 'Escape') chiudiFoto(); if (ev.key === '+') zoomFoto(1.5); if (ev.key === '-') zoomFoto(1 / 1.5); return; }
  if (!stato.partito || videoAperto || ev.metaKey || ev.ctrlKey || ev.altKey) return;
  tasti.add(ev.code);
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(ev.key) && ev.target === document.body) ev.preventDefault();
  if (ev.key === ' ' && !stato.libero && ev.target === document.body) $('#pausa').click();
  if (ev.key === 'PageDown' || (!stato.libero && ev.key === 'ArrowRight')) avanti();
  if (ev.key === 'PageUp' || (!stato.libero && ev.key === 'ArrowLeft')) indietro();
  if (ev.key === 'g' || ev.key === 'G') riprendiGuida(0);
  if (ev.key === 'v' || ev.key === 'V') apriVai();
});
addEventListener('keyup', ev => { tasti.delete(ev.code); if (ev.key === ' ') X.barra = false; });
addEventListener('blur', () => tasti.clear());
for (const t of ['pointerup', 'keydown']) addEventListener(t, () => { if (stato.partito) svegliaMusica(); }, true);

// ---------- camminare da soli ----------
// Appena ci si muove la guida si ferma; «Riprendi la visita guidata» riporta Lux alla prossima foto davanti.
let ondegUltimo = 0;
function entraLibero() {
  stato.libero = true; stato.modo = 'libero'; nascondiScheda();
  stato.x = rig.position.x;
  if (!renderer.xr.isPresenting) { const e = new THREE.Euler().setFromQuaternion(camera.quaternion, 'YXZ'); occhio.yaw = e.y; occhio.pitch = e.x; }
  stato.pausa = false; $('#pausa').textContent = '❚❚ Pausa'; $('#pausa').hidden = true; $('#guida').hidden = false;
  $('#fine').classList.remove('su'); $('#comandi').classList.add('su'); fineVR.mesh.visible = false;
}
function riprendiGuida(passo) {
  if (!stato.libero) return;
  stato.libero = false; $('#guida').hidden = true; $('#pausa').hidden = false;
  stato.x = rig.position.x - ondegUltimo;
  let k = tappe.findIndex(t => t.s <= stato.s + .3); if (k < 0) k = tappe.length - 1;
  if (passo < 0) k = Math.max(0, k - 1);
  occhio.yaw = Math.atan2(Math.sin(occhio.yaw), Math.cos(occhio.yaw)); occhio.ultimo = performance.now() - 1800;
  vaiTappa(k);
}
function posiziona(x, z) {
  z = cl(z, Z_CASA + 2.6, 4);
  const lim = sciogliDi(z) > .5 ? ERE[eraDi(z)].lim : 2.45;
  x = cl(x, -lim, lim);
  for (const e of esposti) {
    if (Math.abs(e.zf - z) > 1.5) continue;
    const dx = x - e.lato * 1.75, dz = z - e.zf, d = Math.hypot(dx, dz) || 1;
    if (d < 1) { x = e.lato * 1.75 + dx / d; z = e.zf + dz / d; }
  }
  stato.x = x; stato.s = z;
}
const passo = { f: 0, l: 0 }, joy = { x: 0, y: 0 }, fwd = new THREE.Vector3();
function muovi(dt, vr) {
  let f = 0, l = 0, giro = 0;
  if (tasti.has('KeyW') || tasti.has('ArrowUp')) f += 1;
  if (tasti.has('KeyS') || tasti.has('ArrowDown')) f -= 1;
  if (tasti.has('KeyD')) l += 1;
  if (tasti.has('KeyA')) l -= 1;
  if (stato.libero) { if (tasti.has('ArrowLeft') || tasti.has('KeyQ')) giro += 1; if (tasti.has('ArrowRight') || tasti.has('KeyE')) giro -= 1; }
  f -= joy.y; l += joy.x;
  if (vr) { const v = levette(dt); f += v.f; l += v.l; }
  if (!stato.partito || videoAperto || altrove() || (X.ril && !vr)) return;
  if (giro && !vr) { occhio.yaw += giro * 1.7 * dt; occhio.ultimo = performance.now(); }
  // si parte e ci si ferma con dolcezza, senza strappi
  const m = Math.hypot(f, l), forte = m < .12 ? 0 : Math.min(1, m) / m * (tasti.has('ShiftLeft') || tasti.has('ShiftRight') ? 4.4 : 2.2);
  if (forte && !stato.libero) { passo.f = passo.l = 0; entraLibero(); }
  const k = 1 - Math.exp(-dt / .12); passo.f += (f * forte - passo.f) * k; passo.l += (l * forte - passo.l) * k;
  if (!stato.libero || Math.hypot(passo.f, passo.l) < .02) return;
  camera.getWorldDirection(fwd); fwd.y = 0; fwd.normalize();
  posiziona(stato.x + (fwd.x * passo.f - fwd.z * passo.l) * dt, stato.s + (fwd.z * passo.f + fwd.x * passo.l) * dt);
}
// il cerchio per camminare, sul telefono
{
  const J = $('#joy'), K = J.querySelector('span');
  const sposta = ev => { const r = J.getBoundingClientRect(); let dx = (ev.clientX - r.left - r.width / 2) / (r.width / 2), dy = (ev.clientY - r.top - r.height / 2) / (r.height / 2); const m = Math.hypot(dx, dy); if (m > 1) { dx /= m; dy /= m; } joy.x = dx; joy.y = dy; K.style.transform = `translate(${dx * 34}px,${dy * 34}px)`; };
  const fine = () => { joy.x = joy.y = 0; K.style.transform = ''; };
  J.addEventListener('pointerdown', ev => { J.setPointerCapture(ev.pointerId); sposta(ev); ev.stopPropagation(); });
  J.addEventListener('pointermove', ev => { if (J.hasPointerCapture(ev.pointerId)) sposta(ev); });
  J.addEventListener('pointerup', fine); J.addEventListener('pointercancel', fine);
}

// ---------- il video del portale, dentro la sala ----------
const BASE_VIDEO = 'https://johannes1979i.github.io/portali-di-luce-video/';
const SV = $('#sala-video'), SVF = SV.querySelector('iframe'), SVS = SV.querySelector('.schermo');
let videoAperto = null;
const vP = new THREE.Vector3();
let tZitta = 0;
function abbassaMusica(giu) {
  if (!master) return; zitta = !!giu; clearTimeout(tZitta); const muta = giu || !musicaSi; master.gain.setTargetAtTime(muta ? 0 : 1, actx.currentTime, .35);
  if (muta) tZitta = setTimeout(() => piatti.forEach(p => p.a.pause()), 1200); else svegliaMusica();
}
function apriVideo(e) {
  videoAperto = e; stato.pausa = true; $('#pausa').textContent = '▶ Riprendi'; nascondiScheda(); abbassaMusica(true);
  SV.style.setProperty('--ar', e.f.ar || 1.5);
  e.g.getWorldPosition(vP).project(camera);
  const dx = vP.x * innerWidth / 2, dy = -vP.y * innerHeight / 2;
  SVS.style.transition = 'none'; SVS.style.opacity = 0; SVS.style.transform = `translate(calc(-50% + ${dx}px),calc(-50% + ${dy}px)) scale(.2)`;
  SV.classList.add('su'); SVF.src = e.f.video + '?mostra';
  requestAnimationFrame(() => requestAnimationFrame(() => { SVS.style.transition = ''; SVS.style.opacity = 1; SVS.style.transform = 'translate(-50%,-50%)'; }));
  $('#salta').focus({ preventScroll: true });
}
function chiudiVideo() {
  if (!videoAperto) return;
  videoAperto = null; SV.classList.remove('su'); SVF.src = 'about:blank'; abbassaMusica(false);
  stato.pausa = false; $('#pausa').textContent = '❚❚ Pausa';
  if (!stato.libero && stato.modo === 'sosta') vaiTappa(stato.tappa + 1);
}
$('#salta').onclick = chiudiVideo;
addEventListener('message', ev => { if (ev.origin === 'https://johannes1979i.github.io' && ev.data && ev.data.portale === 'fine') chiudiVideo(); });
// ---------- la foto ingrandita ----------
// Al computer e sul telefono: rotella, due dita o doppio clic per avvicinarsi, si trascina per spostarsi. Nel visore vedi sotto, «fotoGrandeVR».
const FG = $('#foto-grande'), FGI = FG.querySelector('img'); let fotoAperta = null; const zf = { z: 1, x: 0, y: 0, dita: new Map(), lon: 0 };
function postoFoto() {
  const W = FGI.clientWidth, H = FGI.clientHeight, mx = Math.max(0, (W * zf.z - innerWidth) / 2), my = Math.max(0, (H * zf.z - innerHeight) / 2);
  zf.x = cl(zf.x, -mx, mx); zf.y = cl(zf.y, -my, my); FGI.style.transform = `translate(calc(-50% + ${zf.x}px),calc(-50% + ${zf.y}px)) scale(${zf.z})`;
}
function zoomFoto(k, px = innerWidth / 2, py = innerHeight / 2) { const z = cl(zf.z * k, 1, 6), r = z / zf.z, dx = px - innerWidth / 2, dy = py - innerHeight / 2; zf.x = dx - (dx - zf.x) * r; zf.y = dy - (dy - zf.y) * r; zf.z = z; postoFoto(); }
function apriFoto(e) {
  if (renderer.xr.isPresenting || window.__fintoVR) return fotoGrandeVR(e);
  fotoAperta = { e, pausa: stato.pausa, scheda: $('#scheda').classList.contains('su') }; stato.pausa = true; nascondiScheda(); Object.assign(zf, { z: 1, x: 0, y: 0 }); zf.dita.clear();
  FGI.alt = e.f.nome; FG.style.setProperty('--ar', e.f.ar || 1.5); FGI.src = `../../foto/${e.n}-1000.webp`; const g = new Image(); g.src = `../../foto/${e.n}-2000.webp`; g.decode().then(() => { if (fotoAperta && fotoAperta.e === e) FGI.src = g.src; }).catch(() => { });
  FG.classList.add('su'); postoFoto(); $('#fg-chiudi').focus({ preventScroll: true });
}
function chiudiFoto() { if (!fotoAperta) return; const { e, pausa, scheda } = fotoAperta; fotoAperta = null; FG.classList.remove('su'); stato.pausa = pausa; stato.sosta = 0; if (scheda) mostraScheda(e); }
$('#fg-piu').onclick = () => zoomFoto(1.5); $('#fg-meno').onclick = () => zoomFoto(1 / 1.5); $('#fg-chiudi').onclick = chiudiFoto;
FG.addEventListener('wheel', ev => { ev.preventDefault(); zoomFoto(Math.exp(-ev.deltaY * (ev.ctrlKey ? .012 : .0022)), ev.clientX, ev.clientY); }, { passive: false });
FG.addEventListener('dblclick', ev => { if (ev.target.closest('button')) return; if (zf.z > 1.05) zoomFoto(.01); else zoomFoto(2.6, ev.clientX, ev.clientY); });
FG.addEventListener('pointerdown', ev => { if (ev.target.closest('button')) return; FG.setPointerCapture(ev.pointerId); zf.dita.set(ev.pointerId, { x: ev.clientX, y: ev.clientY }); zf.lon = 0; });
FG.addEventListener('pointermove', ev => {
  const d = zf.dita.get(ev.pointerId); if (!d) return; const n = zf.dita.size; zf.x += (ev.clientX - d.x) / n; zf.y += (ev.clientY - d.y) / n; d.x = ev.clientX; d.y = ev.clientY;
  if (n === 2) { const [a, b] = [...zf.dita.values()], l = Math.hypot(a.x - b.x, a.y - b.y); if (zf.lon) zoomFoto(l / zf.lon, (a.x + b.x) / 2, (a.y + b.y) / 2); zf.lon = l; }
  postoFoto();
});
for (const t of ['pointerup', 'pointercancel']) FG.addEventListener(t, ev => { zf.dita.delete(ev.pointerId); zf.lon = 0; });
addEventListener('resize', () => { if (fotoAperta) postoFoto(); });
// nel visore la scena del portale scorre dentro la cornice
let vVR = null;
function videoVR(e) {
  if (vVR) { const stessa = vVR.e === e; fermaVideoVR(); if (stessa) return; }
  if (e.f.sigillo) return;
  const v = document.createElement('video'); v.crossOrigin = 'anonymous'; v.playsInline = true; v.src = `${BASE_VIDEO}asset/${e.n}/scena.mp4`;
  const t = new THREE.VideoTexture(v); t.colorSpace = THREE.SRGBColorSpace;
  const ar = e.f.ar || 1.5, va = 16 / 9;
  if (ar < va) { t.repeat.set(ar / va, 1); t.offset.set((1 - ar / va) / 2, 0); } else { t.repeat.set(1, va / ar); t.offset.set(0, (1 - va / ar) / 2); }
  e.mat.map = t; vVR = { e, v, t }; nascondiScheda(); barraVideo.mostra(e);
  stato.pausa = true; abbassaMusica(true);
  v.onended = () => fermaVideoVR(true);
  v.play().catch(() => { v.muted = true; return v.play(); }).catch(() => { if (vVR && vVR.v === v) fermaVideoVR('resta'); });
}
function fermaVideoVR(riparti) {
  if (!vVR) return;
  const { e, v, t } = vVR; vVR = null;
  v.pause(); v.removeAttribute('src'); v.load(); t.dispose();
  e.mat.map = e.tex || NERA; barraVideo.mesh.visible = false; abbassaMusica(false);
  if (riparti === 'resta') { stato.pausa = false; stato.sosta = 0; return; }   // uscito dal video: si resta davanti alla foto, poi la visita riprende
  if (riparti !== false) { stato.pausa = false; if (!stato.libero && stato.modo === 'sosta') vaiTappa(stato.tappa + 1); }
}
function ricomincia() { $('#fine').classList.remove('su'); $('#comandi').classList.add('su'); fineVR.mesh.visible = false; stato.s = 2; stato.x = 0; vaiTappa(0); }
$('#ancora').onclick = ricomincia;

// ---------- in fondo al viale: la casa, la luce, la canzone ----------
// Il portone si apre, la luce d'oro avvolge il visitatore come Rigel davanti al libro; quando si dirada si è dentro il video, e la canzone parte in quel momento.
// Finita la canzone (o con «Esci») la luce si richiude e si è di nuovo nella neve, davanti a casa.
const LUXC0 = M3.LUXC.value.clone();
function entraCanzone() {
  const casa = mondi[5]?.casa; if (altrove() || !casa) return;
  cz = { fase: 'apre', t: 0, s0: stato.s, x0: stato.x, libero: stato.libero, casa }; stato.modo = 'casa'; passo.f = passo.l = 0; nascondiScheda(); canz.scalda(); fineVR.mesh.visible = false; chiudiVai();
  $('#fine').classList.remove('su'); $('#comandi').classList.remove('su'); $('#joy').style.visibility = 'hidden'; $('#aiuto').classList.remove('su');
  if (!actx) sbloccaMusica();
}
function postoCanzone() { rig.updateMatrixWorld(true); camera.getWorldPosition(vCam); eMenu.setFromQuaternion(camera.getWorldQuaternion(qW), 'YXZ'); const g = eMenu.y; canz.posto(vCam, g); const m = barraCanzone.mesh; m.position.set(vCam.x - Math.sin(g) * 1.75, vCam.y - 1.42, vCam.z - Math.cos(g) * 1.75); m.rotation.set(-.72, g, 0, 'YXZ'); }
function passaDentro() {
  cz.fase = canz.fase = 'canta'; cz.t = 0; cz.riposa = 2; cz.toni = renderer.toneMapping; renderer.toneMapping = THREE.NoToneMapping;
  canz.scena.add(rig); for (const c of controllori) canz.scena.add(c.userData.punto); canz.fiume.visible = false; cz.casa.apri(0); M3.LUXC.value.copy(LUXC0);
  occhio.yaw = occhio.pitch = 0; if (!renderer.xr.isPresenting && !window.__fintoVR) camera.quaternion.identity();
  document.body.classList.add('canta'); $('#esci-canzone').hidden = false; $('#dove').innerHTML = '<b>Time will keep us</b>La canzone di Portali di Luce'; quieta();
  canz.entra(musicaSi).catch(() => { canz.v.muted = true; return canz.v.play(); }).catch(() => esciCanzone());
  canz.finita = esciCanzone;
}
function esciCanzone() { if (!cz || cz.fase !== 'canta') return; cz.fase = canz.fase = 'esce'; cz.t = 0; canz.volume(0, 1.1); barraCanzone.mesh.visible = false; }
function tornaNellaNeve() {
  canz.esci(); canz.fase = null; renderer.toneMapping = cz.toni ?? renderer.toneMapping; scene.add(rig); for (const c of controllori) scene.add(c.userData.punto); barraCanzone.mesh.visible = false;
  cz.casa.apri(0); M3.LUXC.value.copy(LUXC0); canz.fiume.visible = false; cz.fase = 'neve'; cz.t = 0; stato.s = Z_CASA + 6; stato.x = 0; occhio.yaw = occhio.pitch = 0; luxPos.set(.6, 1.9, Z_CASA + 3); luxVel.set(0, 0, 0);
  document.body.classList.remove('canta', 'quieta'); $('#esci-canzone').hidden = true; $('#joy').style.visibility = ''; abbassaMusica(!musicaSi); if (musicaSi) zitta = false; aggiornaDove();
}
function finale(saltata) {
  const libero = cz.libero; cz = null; canz.luce(0); if (libero) { stato.modo = 'libero'; $('#comandi').classList.add('su'); return; }
  stato.modo = 'fine'; stato.tappa = tappe.length - 1; $('#fine').classList.add('su');
  if (renderer.xr.isPresenting || window.__fintoVR) { camera.getWorldPosition(vCam); camera.getWorldDirection(vD); const g = Math.atan2(-vD.x, -vD.z); fineVR.sopra = null; fineVR.disegna(); fineVR.mesh.position.set(vCam.x - Math.sin(g) * 1.9, Math.max(vCam.y, 1.2), vCam.z - Math.cos(g) * 1.9); fineVR.mesh.rotation.y = g; fineVR.mesh.visible = true; }
}
$('#esci-canzone').onclick = esciCanzone; $('#riascolta').onclick = () => entraCanzone();
let tQuieta = 0; function quieta() { document.body.classList.remove('quieta'); clearTimeout(tQuieta); tQuieta = setTimeout(() => { if (cz && cz.fase === 'canta') document.body.classList.add('quieta'); }, 3500); }
addEventListener('pointermove', ev => { if (!cz) return; quieta(); if (ev.pointerType === 'mouse') canz.mouse.set(ev.clientX / innerWidth * 2 - 1, -(ev.clientY / innerHeight * 2 - 1)); });
addEventListener('pointerdown', () => { if (cz) quieta(); });
// vero quando la scena la disegna la canzone, non il viaggio
function scenaCanzone(dt, vr) {
  cz.t += dt; const t = cz.t, k = sm(.2, 2.6, t);
  if (cz.fase === 'apre') {
    if (!cz.zitta && t > 2.2) { cz.zitta = true; abbassaMusica(true); }
    cz.casa.apri(k); const av = sm(1.4, 5.4, t); stato.s = lerp(cz.s0, Z_CASA + 1.7, av * av); stato.x = lerp(cz.x0, 0, sm(0, 2.5, t));
    canz.fiume.visible = true; canz.uF.value = sm(.4, 3, t); canz.uZ.value.set(Z_CASA - .4, stato.s - Z_CASA + .6); M3.LUXC.value.copy(LUXC0).multiplyScalar(1 + k * 2.6);
    camera.getWorldPosition(vCam); canz.luce(sm(2.4, 5.2, t), vD.set(0, 1.4, Z_CASA - .3).sub(vCam).normalize()); canz.aggiorna(dt, renderer, vr);
    if (t > 5.3) { if (canz.pronta()) passaDentro(); else if (t > 20 || !canz.v || canz.v.error) tornaNellaNeve(); }
    return false;
  }
  if (cz.fase === 'neve') { canz.luce(1 - sm(.15, 2.4, t), vD.set(0, 0, -1)); if (t > 3.2) finale(); return false; }
  // dentro il video
  if (!vr) { if (!giu && performance.now() - occhio.ultimo > 2500) { occhio.yaw *= Math.pow(.25, dt); occhio.pitch *= Math.pow(.25, dt); } camera.quaternion.slerp(qT.setFromEuler(eT.set(occhio.pitch, occhio.yaw, 0, 'YXZ')), 1 - Math.pow(.02, dt)); }
  if (cz.riposa && !--cz.riposa) { postoCanzone(); if (vr && cz.fase === 'canta') { barraCanzone.sopra = null; barraCanzone.disegna(); barraCanzone.mesh.visible = true; } }
  canz.aggiorna(dt, renderer, vr); if (vr) { rig.updateMatrixWorld(true); levette(0); aggiornaRaggi(); }
  camera.getWorldDirection(vD); canz.luce(cz.fase === 'canta' ? 1 - sm(.1, 2.4, t) : sm(0, 1.1, t), vD);
  if (cz.fase === 'esce' && t > 1.2) { tornaNellaNeve(); return true; }
  return true;
}

// ---------- «Vai a»: si sceglie la sala e ci si va subito, dentro un lampo di luce ----------
const SALE = () => [...ere.map((e, i) => ({ i, num: e.p.num, titolo: e.p.titolo, foto: `foto ${parseInt(e.p.portali[0], 10)}–${parseInt(e.p.portali[e.p.portali.length - 1], 10)}` })), { i: 'rumore', num: 'Nella biblioteca', titolo: 'Il Rumore', foto: 'le foto che si spengono' }, { i: 'battaglia', num: 'Portale 79', titolo: 'La battaglia', foto: 'con la parola del libro' }, { i: ere.length, num: 'In fondo al viale', titolo: 'La casa e la canzone', foto: 'Time will keep us' }];
const salaOra = () => stato.s < Z_CASA + 9 ? ere.length : eraDi(stato.s);
function apriVai() {
  if (altrove() || !stato.partito) return; if (renderer.xr.isPresenting || window.__fintoVR) return vaiVR();
  const D = $('#sale'); if (!D.hidden) return chiudiVai(); nascondiScheda(); const ora = salaOra();
  D.innerHTML = '<h2>Vai a</h2>' + SALE().map(x => `<button type="button" data-i="${x.i}"${x.i === ora ? ' aria-current="true"' : ''}><small>${esc(x.num)}</small><b>${esc(x.titolo)}</b><i>${esc(x.foto)}</i></button>`).join('');
  D.hidden = false; $('#vaia').setAttribute('aria-expanded', 'true'); D.querySelector('[aria-current]')?.focus({ preventScroll: true });
}
function chiudiVai() { $('#sale').hidden = true; $('#vaia').setAttribute('aria-expanded', 'false'); pannelloVai.mesh.visible = false; }
$('#vaia').onclick = apriVai; $('#sale').onclick = ev => { const b = ev.target.closest('button'); if (b) vaiScena(isNaN(b.dataset.i) ? b.dataset.i : +b.dataset.i); };
addEventListener('pointerdown', ev => { if (!$('#sale').hidden && !ev.target.closest('#sale, #vaia')) chiudiVai(); });
function vaiScena(i) {
  if (altrove()) return; if (X.ril) X.chiudiRilievo(true); chiudiVai(); if (gVR) chiudiFotoVR(); if (vVR) fermaVideoVR(false); nascondiScheda(); fineVR.mesh.visible = false; $('#fine').classList.remove('su'); $('#comandi').classList.add('su');
  stato.libero = false; $('#guida').hidden = true; $('#pausa').hidden = false; stato.pausa = false; $('#pausa').textContent = '❚❚ Pausa'; stato.modo = 'salto'; passo.f = passo.l = 0; { const meta = typeof i === 'string' ? tappe.findIndex(t => t.tipo === i) : -1; if (meta >= 0) { (i === 'rumore' ? Rm : Bt).rifai(); i = tappe[meta].i; } salto = { i, meta, t: 0, fatto: false }; } if (i >= ere.length) canz.scalda();
}
function aggiornaSalto(dt, vr) {
  salto.t += dt; const { i, t } = salto, w = Math.min(i, ere.length - 1); camera.getWorldDirection(vD); canz.luce(salto.fatto ? 1 - sm(.1, 1.5, t) : sm(0, .5, t), vD);
  if (!salto.fatto && t > .55 && (mondi[w] || t > 15)) {
    salto.fatto = true; salto.t = 0; stato.x = 0; occhio.yaw = occhio.pitch = 0; ere[w].subito = true;
    if (vr) { eMenu.setFromQuaternion(camera.quaternion, 'YXZ'); rig.rotation.y = -eMenu.y; } else camera.quaternion.identity();
    if (salto.meta >= 0) { stato.s = tappe[salto.meta].s + 3.2; vaiTappa(salto.meta); stato.durata = 3.4; }
    else if (i < ere.length) { stato.s = ere[i].zArco - 4; vaiTappa(tappe.findIndex(T => T.tipo === 'foto' && T.i === i)); stato.durata = 5.5; mostraTitolo(ere[i].p); }
    else { stato.s = Z_CASA + 15; vaiTappa(tappe.length - 1); stato.durata = 6; }
    luxPos.set(.6, 1.9, stato.s - 3.4); luxVel.set(0, 0, 0); zFuochi = 1e9; aggiornaDove();
  }
  if (salto.fatto && t > 1.5) { salto = null; canz.luce(0); }
}

let doveEra = -1;
function aggiornaDove() {
  const T = tappe[Math.max(0, stato.tappa)], i = stato.libero ? eraDi(stato.s) : T.i ?? ere.length - 1, p = ere[i].p; doveEra = i;
  if (T.tipo === 'casa' && !stato.libero) { $('#dove').innerHTML = `<b>La casa in fondo al viale</b>${p.num}`; return; }
  if ((T.tipo === 'rumore' || T.tipo === 'battaglia') && !stato.libero) { $('#dove').innerHTML = T.tipo === 'rumore' ? `<b>Il Rumore</b>Nella biblioteca` : `<b>La battaglia</b>Portale 79`; return; }
  const n = T.tipo === 'foto' && !stato.libero ? ` · foto ${parseInt(T.e.n, 10)} di 80` : '';
  $('#dove').innerHTML = `<b>${p.titolo}</b>${p.num}${n}`;
}
let titoloTimer = 0;
function mostraTitolo(p) {
  const t = $('#titolo'); t.querySelector('small').textContent = p.num; t.querySelector('b').textContent = p.titolo; t.querySelector('i').textContent = p.sotto;
  t.classList.add('su'); clearTimeout(titoloTimer); titoloTimer = setTimeout(() => t.classList.remove('su'), 3800);
}
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
let schedaDi = null;
function mostraScheda(e) {
  const f = e.f, s = f.scatto || {};
  const sc = [s.data, s.telescopio, s.camera, s.filtri, s.integrazione && 'integrazione ' + s.integrazione, s.credito].filter(Boolean).join(' · ');
  $('#scheda').innerHTML = `<div class="num">Portale ${parseInt(f.n, 10)} · ${esc(ere[e.i].p.num)}</div><h2>${esc(f.nome)}</h2>
    <p class="meta">${esc(f.costellazione)} · ${esc(f.distanza)}</p><p class="part">${esc(f.voce || 'La luce è partita')} ${esc(f.partenza)}</p>
    <h3>NEL CIELO</h3><p>${esc(f.scienza)}</p><h3>SULLA TERRA</h3><p>${f.sigillo ? 'Questo portale si apre leggendo il libro.' : esc(f.storia)}</p>
    ${sc ? `<div class="scatto">${esc(sc)}</div>` : ''}
    <div class="azioni">${f.sigillo ? '' : '<button class="bott" id="video" type="button">Guarda il video ▸</button>'}<button class="bott" id="ingrandisci" type="button">Ingrandisci</button><button class="bott" id="rilievo" type="button">In rilievo</button><button class="bott" id="entra" type="button">Entra nella foto ▸</button><button class="bott" id="luce" type="button">Viaggia con la luce</button><button class="bott" id="resta" type="button">Resta qui</button><button class="bott" id="chiudi" type="button">Chiudi ✕</button></div>`;
  $('#scheda').classList.add('su'); $('#aiuto').classList.remove('su');
  const v = $('#video'); if (v) v.onclick = () => apriVideo(e);
  $('#chiudi').onclick = nascondiScheda; $('#ingrandisci').onclick = () => apriFoto(e); $('#rilievo').onclick = () => X.inRilievo(e); $('#entra').onclick = () => X.entraFoto(e); $('#luce').onclick = () => X.conLaLuce(e);
  schedaDi = e;
  $('#resta').onclick = () => { stato.pausa = true; $('#pausa').textContent = '▶ Riprendi'; };
  if (renderer.xr.isPresenting || window.__fintoVR) schedaVR(e);
}
function nascondiScheda() { $('#scheda').classList.remove('su'); if (cartaVR) cartaVR.mesh.visible = false; }

// ---------- guardarsi intorno, e scegliere una foto con un clic ----------
const occhio = { yaw: 0, pitch: 0, ultimo: -10 };
let giu = null;
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
// il raggio contro i riquadri delle foto: quattro conti per foto, niente ricerca tra i triangoli
const vR = new THREE.Vector3();
function fotoDaRaggio(o, d, lontano) {
  let m = null;
  for (const e of esposti) {
    if (Math.abs(e.zf - stato.s) > lontano) continue;
    const r = colpoPiano(o, d, e.mwInv, e.W * 1.14, e.H * 1.16); if (r && r.d < lontano && (!m || r.d < m.d)) m = { e, d: r.d };
  }
  return m;
}
function colpoPiano(o, d, inv, w, h) {
  vR.copy(o).applyMatrix4(inv); const ox = vR.x, oy = vR.y, oz = vR.z; vR.copy(d).transformDirection(inv);
  if (oz < 0 || vR.z > -1e-4) return null; const t = -oz / vR.z, x = ox + vR.x * t, y = oy + vR.y * t;
  return Math.abs(x) <= w / 2 && Math.abs(y) <= h / 2 ? { d: t, u: x / w + .5, v: .5 - y / h } : null;
}
function fotoSotto(x, y) {
  ndc.set(x / innerWidth * 2 - 1, -(y / innerHeight) * 2 + 1); ray.setFromCamera(ndc, camera);
  return fotoDaRaggio(ray.ray.origin, ray.ray.direction, 30)?.e || null;
}
renderer.domElement.addEventListener('pointerdown', ev => { giu = { x: ev.clientX, y: ev.clientY, yaw: occhio.yaw, pitch: occhio.pitch, t: performance.now(), mosso: false }; renderer.domElement.setPointerCapture(ev.pointerId); });
renderer.domElement.addEventListener('pointermove', ev => {
  if (!giu) return;
  if (Math.hypot(ev.clientX - giu.x, ev.clientY - giu.y) > 6) giu.mosso = true;
  occhio.yaw = giu.yaw + (ev.clientX - giu.x) * .0045; occhio.pitch = cl(giu.pitch + (ev.clientY - giu.y) * .0035, -1.2, 1.45); occhio.ultimo = performance.now();
});
addEventListener('pointerup', ev => {
  const g = giu; giu = null;
  if (!g || g.mosso || performance.now() - g.t > 450 || !stato.partito || altrove() || X.ril || ev.target !== renderer.domElement) return;
  ndc.set(ev.clientX / innerWidth * 2 - 1, -(ev.clientY / innerHeight) * 2 + 1); ray.setFromCamera(ndc, camera); if (X.toccaLux(ray.ray.origin, ray.ray.direction)) return;
  const e = fotoSotto(ev.clientX, ev.clientY);
  if (!e) return;
  if (schedaDi === e && $('#scheda').classList.contains('su')) { if (e.f.sigillo) apriFoto(e); else apriVideo(e); return; }
  if (e.tappa !== undefined && stato.libero) mostraScheda(e);
  else if (stato.tappa === e.tappa && stato.modo === 'sosta') mostraScheda(e);
  else vaiTappa(e.tappa);
});
renderer.domElement.addEventListener('pointermove', ev => { if (!giu && stato.partito && !cz && !X.fuori && !X.ril) renderer.domElement.style.cursor = fotoSotto(ev.clientX, ev.clientY) ? 'pointer' : ''; });

// ---------- i pannelli nel visore: cartellino, barra del video, menù ----------
// Ogni pannello è un foglio disegnato con i suoi pulsanti; si sceglie puntando e premendo il grilletto.
const FONT = 'Instrument, Arial';
class Pannello {
  constructor(w, h, px, padre = scene) {
    this.w = w; this.h = h; this.cv = document.createElement('canvas'); this.cv.width = px; this.cv.height = Math.round(px * h / w); this.g = this.cv.getContext('2d');
    this.t = new THREE.CanvasTexture(this.cv); this.t.colorSpace = THREE.SRGBColorSpace; this.t.generateMipmaps = false; this.t.minFilter = THREE.LinearFilter;
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: this.t, transparent: true, fog: false, toneMapped: false, depthTest: false })); this.mesh.renderOrder = 20; this.mesh.visible = false; padre.add(this.mesh);
    this.bott = []; this.sopra = null; this.inv = new THREE.Matrix4(); PANNELLI.push(this);
  }
  disegna() { const { g, cv } = this; g.clearRect(0, 0, cv.width, cv.height); this.fondo?.(g, cv); for (const b of this.bott) this.pulsante(b); this.t.needsUpdate = true; }
  pulsante(b) {
    const g = this.g, su = this.sopra === b; g.beginPath(); g.roundRect(b.x, b.y, b.w, b.h, b.h / 2); g.fillStyle = su ? '#ffd27a' : b.forte ? '#8c2a1c' : 'rgba(40,26,14,.95)'; g.fill(); g.lineWidth = 4; g.strokeStyle = '#ffd27a'; g.stroke();
    g.fillStyle = su ? '#1b1508' : '#ffe9bf'; const t = typeof b.testo === 'function' ? b.testo() : b.testo; let px = Math.round(b.h * .38); do g.font = `700 ${px}px ${FONT}`; while (g.measureText(t).width > b.w - b.h * .5 && --px > 10); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, b.x + b.w / 2, b.y + b.h / 2 + 2); g.textAlign = 'left'; g.textBaseline = 'alphabetic';
  }
  colpo(o, d) {
    if (!this.mesh.visible) return null; this.mesh.updateWorldMatrix(true, false); const r = colpoPiano(o, d, this.inv.copy(this.mesh.matrixWorld).invert(), this.w, this.h); if (!r) return null;
    const x = r.u * this.cv.width, y = r.v * this.cv.height; return { tipo: 'pannello', p: this, d: r.d, b: this.bott.find(b => x > b.x - 8 && x < b.x + b.w + 8 && y > b.y - 8 && y < b.y + b.h + 8) || null };
  }
  evidenzia(b) { if (this.sopra !== b) { this.sopra = b; this.disegna(); } }
}
const PANNELLI = [];
const foglio = (g, cv, r = 34) => { g.beginPath(); g.roundRect(4, 4, cv.width - 8, cv.height - 8, r); g.fillStyle = 'rgba(26,17,9,.94)'; g.fill(); g.strokeStyle = '#d6ad5c'; g.lineWidth = 5; g.stroke(); };
function esciDalVisore() { renderer.xr.getSession()?.end().catch(() => { }); }

// il cartellino
let cartaVR = null;
function schedaVR(e) {
  const f = e.f; cartaVR = cartaVR || new Pannello(.78, 1.14, 900); const C = cartaVR; C.e = e; C.sopra = null;
  // il testo si ingrandisce quanto può: la pagina resta piena e si legge da lontano
  const scrivi = (g, k, vero) => {
    let y = 48 + 40 * k; const riga = (t, stile, px, fam, col, lh) => { g.font = `${stile} ${Math.round(px * k)}px ${fam}`; g.fillStyle = col; let r = ''; for (const w of String(t).split(' ')) { if (g.measureText(r + w).width > 800) { if (vero) g.fillText(r, 50, y); y += lh * k; r = ''; } r += w + ' '; } if (vero) g.fillText(r, 50, y); y += lh * k; };
    const SE = 'Crimson, Georgia'; riga(`PORTALE ${parseInt(f.n, 10)}`, '700', 26, FONT, '#e3bd6b', 56); riga(f.nome, '400', 54, 'Fraunces, Georgia', '#fbf1dc', 60);
    riga(`${f.costellazione} · ${f.distanza}`, '400', 24, FONT, '#cdbb98', 32); y += 8 * k; riga(`${f.voce || 'La luce è partita'} ${f.partenza}`, 'italic 400', 32, SE, '#ffd27a', 38); y += 16 * k;
    riga('NEL CIELO', '700', 24, FONT, '#e3bd6b', 36); riga(f.scienza, '400', 30, SE, '#eee3cc', 36); y += 14 * k;
    riga('SULLA TERRA', '700', 24, FONT, '#e3bd6b', 36); riga(f.sigillo ? 'Questo portale si apre leggendo il libro.' : f.storia, '400', 30, SE, '#eee3cc', 36); return y;
  };
  C.fondo = (g, cv) => { foglio(g, cv); let k = 1.5; while (k > .6 && scrivi(g, k, false) > cv.height - 222) k -= .04; scrivi(g, k, true); };
  const y = C.cv.height - 118;
  C.bott = f.sigillo ? [{ x: 50, y: y - 98, w: 500, h: 84, testo: 'Ingrandisci la foto', azione: () => fotoGrandeVR(e) }, { x: 575, y: y - 98, w: 275, h: 84, testo: 'Esci ✕', azione: nascondiScheda }]
    : [{ x: 50, y: y - 98, w: 335, h: 84, testo: 'Guarda il video ▸', azione: () => videoVR(e) }, { x: 400, y: y - 98, w: 265, h: 84, testo: 'Ingrandisci', azione: () => fotoGrandeVR(e) }, { x: 680, y: y - 98, w: 170, h: 84, testo: 'Esci ✕', azione: nascondiScheda }];
  C.bott.push({ x: 50, y, w: 225, h: 84, testo: 'In rilievo', azione: () => X.inRilievo(e) }, { x: 290, y, w: 285, h: 84, testo: 'Entra nella foto ▸', azione: () => X.entraFoto(e) }, { x: 590, y, w: 260, h: 84, testo: 'Viaggia con la luce', azione: () => X.conLaLuce(e) });
  C.disegna(); C.mesh.position.set(-e.lato * .14, 1.46, e.zf + 1.75); C.mesh.rotation.y = e.lato * .08; C.mesh.visible = true;
}
// sotto la cornice, mentre scorre il video: l'unica cosa accesa è il pulsante per uscire
const barraVideo = new Pannello(.84, .176, 620); barraVideo.bott = [{ x: 10, y: 10, w: 600, h: 110, testo: '✕  Esci dal video', forte: 1, azione: () => fermaVideoVR('resta') }];
barraVideo.mostra = e => { barraVideo.sopra = null; barraVideo.disegna(); const m = barraVideo.mesh; m.position.set(0, -e.H / 2 - .27, .16).applyMatrix4(e.g.matrix); m.rotation.set(-.25, -e.lato * .42, 0, 'YXZ'); m.visible = true; };
// la foto ingrandita: la sala si spegne e la foto si apre davanti agli occhi, larga quasi tre metri
let gVR = null;
const buioG = new THREE.Mesh(new THREE.SphereGeometry(8, 16, 12), new THREE.MeshBasicMaterial({ color: 0x020203, side: THREE.BackSide, transparent: true, opacity: .93, depthTest: false, depthWrite: false, fog: false })); buioG.renderOrder = 17; buioG.frustumCulled = false; buioG.visible = false; scene.add(buioG);
const fotoG = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: NERA, transparent: true, depthTest: false, depthWrite: false, fog: false, toneMapped: false })); fotoG.renderOrder = 18; fotoG.frustumCulled = false; fotoG.visible = false; scene.add(fotoG);
const barraFoto = new Pannello(1.15, .15, 1150); barraFoto.bott = [{ x: 10, y: 12, w: 250, h: 126, testo: '−  Lontano', azione: () => zoomVR(1 / 1.6) }, { x: 280, y: 12, w: 250, h: 126, testo: '+  Vicino', azione: () => zoomVR(1.6) }, { x: 550, y: 12, w: 590, h: 126, testo: '✕  Esci dalla foto', forte: 1, azione: () => chiudiFotoVR() }];
function ritaglio() { const G = gVR, w = .5 / G.z; G.x = cl(G.x, w, 1 - w); G.y = cl(G.y, w, 1 - w); fotoG.geometry.attributes.uv.copyArray([G.x - w, G.y + w, G.x + w, G.y + w, G.x - w, G.y - w, G.x + w, G.y - w]).needsUpdate = true; }
function zoomVR(k, x, y) { if (!gVR) return; if (x !== undefined) { gVR.x = x; gVR.y = y; } gVR.z = cl(gVR.z * k, 1, 6); ritaglio(); }
function fotoGrandeVR(e) {
  if (gVR) chiudiFotoVR(); if (vVR) fermaVideoVR('resta');
  gVR = { e, z: 1, x: .5, y: .5, pausa: stato.pausa, scheda: !!(cartaVR && cartaVR.mesh.visible && cartaVR.e === e), t: null }; stato.pausa = true; nascondiScheda();
  const ar = e.f.ar || 1.5, W = Math.min(2.8, 1.95 * ar), H = W / ar; camera.getWorldPosition(vCam); camera.getWorldDirection(vD); const g = Math.atan2(-vD.x, -vD.z), y = Math.max(vCam.y, 1.2);
  fotoG.scale.set(W, H, 1); fotoG.position.set(vCam.x - Math.sin(g) * 2.4, y, vCam.z - Math.cos(g) * 2.4); fotoG.rotation.y = g; buioG.position.copy(vCam);
  fotoG.material.map = e.tex || NERA; ritaglio(); fotoG.visible = buioG.visible = true;
  const d = 1.9; barraFoto.sopra = null; barraFoto.disegna(); barraFoto.mesh.position.set(vCam.x - Math.sin(g) * d, y - (H / 2 + .2) * d / 2.4, vCam.z - Math.cos(g) * d); barraFoto.mesh.rotation.set(-.35, g, 0, 'YXZ'); barraFoto.mesh.visible = true;
  const G = gVR; immagine(`../../foto/${e.n}-2000.webp`, true).then(b => { if (gVR !== G) return b.close(); const t = new THREE.Texture(b); t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = ANISO; t.needsUpdate = true; renderer.initTexture(t); G.t = t; fotoG.material.map = t; }).catch(() => { });
}
function chiudiFotoVR() {
  if (!gVR) return; const { e, pausa, scheda, t } = gVR; gVR = null; fotoG.visible = buioG.visible = barraFoto.mesh.visible = false; fotoG.material.map = NERA; t?.dispose();
  stato.pausa = pausa; stato.sosta = 0; if (scheda) schedaVR(e);
}
// dentro la canzone resta acceso solo il pulsante per uscire, in basso
const barraCanzone = new Pannello(.7, .147, 620, canz.scena); barraCanzone.bott = [{ x: 10, y: 10, w: 600, h: 110, testo: '✕  Esci dalla canzone', forte: 1, azione: () => esciCanzone() }];
// la fine del viaggio
const fineVR = new Pannello(1.24, .74, 1240); fineVR.fondo = (g, cv) => { foglio(g, cv); g.textAlign = 'center'; g.fillStyle = '#fbf1dc'; g.font = '400 92px Fraunces, Georgia'; g.fillText('Sei tornato a casa', 620, 170); g.fillStyle = '#eee3cc'; g.font = '400 44px Crimson, Georgia'; ['Ottanta portali, dal Permiano a questa notte.', 'La luce che hai visto è partita quando accadeva tutto questo.'].forEach((t, k) => g.fillText(t, 620, 268 + k * 56)); g.textAlign = 'left'; };
fineVR.bott = [{ x: 50, y: 420, w: 555, h: 116, testo: 'Ricomincia il viaggio', azione: () => ricomincia() }, { x: 635, y: 420, w: 555, h: 116, testo: 'Riascolta la canzone', azione: () => entraCanzone() }, { x: 50, y: 566, w: 555, h: 116, testo: 'Vai a una sala ▸', azione: () => apriVai() }, { x: 635, y: 566, w: 555, h: 116, testo: '✕ Esci dal VR', forte: 1, azione: esciDalVisore }];
// «Vai a»: l'elenco delle sale, davanti agli occhi
const pannelloVai = new Pannello(1.1, 1.06, 1100); pannelloVai.fondo = (g, cv) => { foglio(g, cv); g.fillStyle = '#fbf1dc'; g.font = '400 70px Fraunces, Georgia'; g.fillText('Vai a', 56, 104); };
function vaiVR() {
  const P = pannelloVai; if (P.mesh.visible) return chiudiVai(); nascondiScheda(); fineVR.mesh.visible = false; const ora = salaOra();
  P.bott = SALE().map((x, k) => ({ x: 50, y: 138 + k * 100, w: 1000, h: 88, testo: `${x.titolo}  ·  ${x.foto}`, forte: x.i === ora, azione: () => vaiScena(x.i) })); P.bott.push({ x: 760, y: 34, w: 290, h: 84, testo: 'Chiudi ✕', azione: chiudiVai });
  P.sopra = null; P.disegna(); camera.getWorldPosition(vCam); camera.getWorldDirection(vD); const g = Math.atan2(-vD.x, -vD.z); P.mesh.position.set(vCam.x - Math.sin(g) * 1.55, Math.max(vCam.y - .05, 1.1), vCam.z - Math.cos(g) * 1.55); P.mesh.rotation.y = g; P.mesh.visible = true; menuSu = false;
}
// il menù: basso, davanti a chi guarda; con B o Y sale davanti agli occhi
const menuVR = new Pannello(.95, .29, 1284, rig); let menuSu = false, menuGiro = 0;
menuVR.fondo = (g, cv) => foglio(g, cv, 60);
menuVR.bott = [
  { x: 36, y: 40, w: 290, h: 140, testo: '◂ Indietro', azione: () => indietro() },
  { x: 355, y: 40, w: 290, h: 140, testo: () => stato.libero ? '↺ Visita guidata' : stato.pausa ? '▶ Riprendi' : '❚❚ Pausa', azione: () => { if (stato.libero) riprendiGuida(0); else $('#pausa').click(); } },
  { x: 674, y: 40, w: 290, h: 140, testo: 'Avanti ▸', azione: () => avanti() },
  { x: 993, y: 40, w: 255, h: 140, testo: 'Vai a ▸', azione: () => apriVai() },
  { x: 36, y: 212, w: 290, h: 140, testo: () => bloccata() ? 'Attiva la musica' : musicaSi ? 'Musica: sì' : 'Musica: no', azione: () => { if (!bloccata()) $('#suono').click(); } },
  { x: 355, y: 212, w: 290, h: 140, testo: () => giroFluido ? 'Giro: fluido' : 'Giro: a scatti', azione: () => { giroFluido = !giroFluido; } },
  { x: 674, y: 212, w: 574, h: 140, testo: '✕ Esci dal VR', forte: 1, azione: esciDalVisore }];
menuVR.bott.forEach(b => { b.h = 136; });
const eMenu = new THREE.Euler();
function aggiornaMenu(dt) {
  const v = !vVR && !gVR && !altrove() && !X.ril && stato.partito; if (menuVR.mesh.visible !== v) { menuVR.mesh.visible = v; if (v) menuVR.disegna(); } if (!v) return;
  const st = (stato.libero ? 2 : 0) + (stato.pausa ? 1 : 0); if (menuVR.st !== st) { menuVR.st = st; menuVR.disegna(); }
  eMenu.setFromQuaternion(camera.quaternion, 'YXZ'); let d = Math.atan2(Math.sin(eMenu.y - menuGiro), Math.cos(eMenu.y - menuGiro)); if (Math.abs(d) > .6 || aggiornaMenu.segue) { aggiornaMenu.segue = Math.abs(d) > .05; menuGiro += d * (1 - Math.exp(-dt * 5)); }
  const r = menuSu ? .95 : .66, alto = camera.position.y + (menuSu ? -.12 : -.66), k = 1 - Math.exp(-dt * 8), m = menuVR.mesh;
  m.position.x += (camera.position.x - Math.sin(menuGiro) * r - m.position.x) * k; m.position.y += (alto - m.position.y) * k; m.position.z += (camera.position.z - Math.cos(menuGiro) * r - m.position.z) * k; m.rotation.set(menuSu ? -.1 : -.95, menuGiro, 0, 'YXZ');
}

// ---------- il visore: levetta sinistra per camminare, destra per girarsi, grilletto per scegliere ----------
// Nel visore si entra solo da questi due pulsanti (schermata iniziale e barra in alto), mai dal pulsante VR del browser (offerSession):
// quello fa entrare senza un tocco sulla pagina, ed allora il browser tiene mute le musiche e la lettura del prologo.
let sessione = null;
async function entraVR() {
  if (sessione) { sessione.end(); return; }
  sbloccaMusica();                                        // dentro il tocco, prima di tutto il resto
  try {
    const x = await navigator.xr.requestSession('immersive-vr', { optionalFeatures: ['local-floor', 'bounded-floor', 'layers', 'hand-tracking'] });
    sessione = x; x.addEventListener('end', () => { sessione = null; scriviVR(); }); await renderer.xr.setSession(x); scriviVR();
  } catch (e) { console.warn('visore', e); $('#stato').textContent = 'Il visore non ha aperto la sala: riprovi fra un momento.'; }
}
function scriviVR() { $('#vr').textContent = sessione ? 'Esci dal visore' : 'Entra nel visore'; }
$('#vr').onclick = $('#vr-porta').onclick = entraVR;
navigator.xr?.isSessionSupported('immersive-vr').then(si => { if (si) { $('#vr').hidden = $('#vr-porta').hidden = false; $('#parti').classList.add('secondo'); } }).catch(() => { });
const controllori = [], vO = new THREE.Vector3(), vD = new THREE.Vector3(), qW = new THREE.Quaternion(), vCam = new THREE.Vector3();
const anelloTP = new THREE.Mesh(new THREE.RingGeometry(.2, .25, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffd27a, transparent: true, opacity: .6, depthWrite: false, fog: false }));
anelloTP.visible = false; scene.add(anelloTP);
// Mentre scorre un video si può puntare solo il pulsante «Esci dal video»: niente raggi né cerchi davanti alla scena.
const mG = new THREE.Matrix4();
function mira(c) {
  c.getWorldPosition(vO); vD.set(0, 0, -1).applyQuaternion(c.getWorldQuaternion(qW));
  if (gVR) { const b = barraFoto.colpo(vO, vD); if (b) return b; fotoG.updateMatrixWorld(); mG.copy(fotoG.matrixWorld).invert(); const r = colpoPiano(vO, vD, mG, 1, 1); return r ? { tipo: 'grande', d: r.d, u: r.u, v: r.v } : null; }
  let m = null; for (const p of PANNELLI) { const r = p.colpo(vO, vD); if (r && (!m || r.d < m.d)) m = r; }
  if (m || vVR || altrove() || X.ril || pannelloVai.mesh.visible || fineVR.mesh.visible) return m;
  const f = fotoDaRaggio(vO, vD, 14); if (f) return { tipo: 'foto', e: f.e, d: f.d };
  if (vD.y < -.12) { const t = -vO.y / vD.y; if (t < 12) return { tipo: 'terra', p: new THREE.Vector3().copy(vO).addScaledVector(vD, t), d: t }; }
  return null;
}
function grilletto(c) {
  if (!stato.partito) return parti();
  const m = mira(c); if (!m) return;
  if (m.tipo === 'pannello') { if (m.b) { m.b.azione(); if (m.p.mesh.visible) m.p.disegna(); } return; }
  if (m.tipo === 'grande') { if (gVR.z > 5.5) zoomVR(.01); else { const w = 1 / gVR.z; zoomVR(1.8, gVR.x + (m.u - .5) * w, gVR.y + (.5 - m.v) * w); } return; }
  if (m.tipo === 'foto') { if (cartaVR && cartaVR.mesh.visible && cartaVR.e === m.e) { if (m.e.f.sigillo) fotoGrandeVR(m.e); else videoVR(m.e); } else schedaVR(m.e); return; }
  if (!stato.libero) entraLibero(); camera.getWorldPosition(vCam); posiziona(stato.x + m.p.x - vCam.x, stato.s + m.p.z - vCam.z);
}
// un passo indietro: prima il video, poi il cartellino, poi il menù
function tornaIndietro() { if (cz) esciCanzone(); else if (Bt.aperta) Bt.oltre(); else if (Rm.attivo) Rm.salta(); else if (X.indietro()) return; else if (pannelloVai.mesh.visible) chiudiVai(); else if (gVR) chiudiFotoVR(); else if (vVR) fermaVideoVR('resta'); else if (cartaVR && cartaVR.mesh.visible) nascondiScheda(); else { menuSu = !menuSu; aggiornaMenu.segue = true; } }
const puntoGeo = new THREE.CircleGeometry(.011, 20), lineaGeo = new THREE.BufferGeometry(); lineaGeo.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, -.04, 0, 0, -.34], 3)); lineaGeo.setAttribute('color', new THREE.Float32BufferAttribute([1, .82, .48, 0, 0, 0], 3));
for (let k = 0; k < 2; k++) {
  const c = renderer.xr.getController(k); rig.add(c);
  const linea = new THREE.Line(lineaGeo, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); linea.visible = false; c.add(linea); c.userData.linea = linea;
  const punto = new THREE.Mesh(puntoGeo, new THREE.MeshBasicMaterial({ color: 0xfff0c8, depthTest: false, transparent: true, fog: false })); punto.renderOrder = 21; punto.visible = false; scene.add(punto); c.userData.punto = punto;
  c.addEventListener('connected', ev => { c.userData.src = ev.data; });
  c.addEventListener('disconnected', () => { c.userData.src = null; });
  c.addEventListener('selectstart', () => { X.premuto = true; grilletto(c); }); c.addEventListener('selectend', () => { X.premuto = false; }); c.addEventListener('select', () => svegliaMusica());
  c.addEventListener('squeezestart', () => { if (cz) esciCanzone(); else if (X.indietro()) return; else if (gVR) chiudiFotoVR(); else if (vVR) fermaVideoVR('resta'); else if (!stato.libero) $('#pausa').click(); });
  controllori.push(c);
}
const premuti = {}, giroPronto = { v: true }; let giroFluido = true, giroVel = 0;
// si gira intorno alla testa, non intorno al centro della stanza
function gira(a) { camera.getWorldPosition(vCam); const x = vCam.x, z = vCam.z; rig.rotation.y += a; rig.updateMatrixWorld(true); camera.getWorldPosition(vCam); if (X.fuori && X.fuori.fase === 'dentro') { rig.position.x += x - vCam.x; rig.position.z += z - vCam.z; } else if (stato.libero) posiziona(stato.x + x - vCam.x, stato.s + z - vCam.z); }
function levette(dt) {
  const out = { f: 0, l: 0 }, ses = renderer.xr.getSession(); if (!ses || !stato.partito) return out; let g = 0, zm = 0;
  for (const src of ses.inputSources) {
    const gp = src.gamepad; if (!gp) continue;
    const n = gp.axes.length >= 4 ? 2 : 0, ax = gp.axes[n] || 0, ay = gp.axes[n + 1] || 0, id = src.handedness;
    if (id === 'left') { if (Math.abs(ax) > .15) out.l += ax; if (Math.abs(ay) > .15) out.f -= ay; }
    if (id === 'right') { zm = Math.abs(ay) > .2 ? -ay : 0; g = Math.abs(ax) > .18 ? ax : 0; if (!giroFluido && !vVR && !gVR && !cz) { if (giroPronto.v && Math.abs(ax) > .65) { gira(-Math.sign(ax) * Math.PI / 6); giroPronto.v = false; } if (Math.abs(ax) < .3) giroPronto.v = true; } }
    // A o X: riprende la visita guidata; B o Y: un passo indietro (video, cartellino, menù)
    const a = !!gp.buttons[4]?.pressed, b = !!gp.buttons[5]?.pressed;
    if (a && !premuti[id + 'a'] && !gVR && !altrove()) riprendiGuida(0);
    if (b && !premuti[id + 'b']) tornaIndietro();
    premuti[id + 'a'] = a; premuti[id + 'b'] = b;
  }
  giroVel += ((giroFluido && !vVR && !gVR && !cz ? -g * 1.45 : 0) - giroVel) * (1 - Math.exp(-dt / .09)); if (Math.abs(giroVel) > .01) gira(giroVel * dt);
  if (gVR) { if (zm || out.f || out.l) { gVR.x += out.l * dt * .6 / gVR.z; gVR.y += out.f * dt * .6 / gVR.z; zoomVR(Math.exp(zm * dt * 1.3)); } out.f = out.l = 0; }   // levetta sinistra per spostarsi sulla foto, destra per avvicinarsi
  if (vVR) out.f = out.l = 0;
  return out;
}
function aggiornaRaggi() {
  anelloTP.visible = false; let scelto = null;
  for (const c of controllori) {
    const { linea, punto, src } = c.userData; linea.visible = punto.visible = false; if (!src) continue;
    const m = mira(c); linea.visible = !vVR && !gVR && !cz && (!X.fuori || !!X.fuori.raggi); if (!m) continue;
    if (m.tipo === 'terra') { if (!anelloTP.visible) { anelloTP.visible = true; anelloTP.position.set(m.p.x, .03, m.p.z); } continue; }
    if ((vVR || cz || X.fuori) && !m.b) continue;
    punto.visible = true; punto.position.copy(vO).addScaledVector(vD, m.d - .004); punto.quaternion.copy(camera.getWorldQuaternion(qW)); punto.scale.setScalar(Math.max(.5, m.d * .6)); if (m.b) scelto = m;
  }
  for (const p of PANNELLI) if (p.mesh.visible) p.evidenzia(scelto && scelto.p === p ? scelto.b : null);
}
renderer.xr.addEventListener('sessionstart', () => {
  if (fotoAperta) chiudiFoto(); camera.position.set(0, 0, 0); qualita.n = 0; qualita.t = 0; menuSu = false; if (!stato.partito) parti();
  const s = renderer.xr.getSession(); try { const r = s.supportedFrameRates; if (r && s.updateTargetFrameRate) s.updateTargetFrameRate([...r].includes(72) ? 72 : r[0]).catch(() => { }); } catch { }
  if (stato.modo === 'sosta' && tappe[stato.tappa].tipo === 'foto') schedaVR(tappe[stato.tappa].e);
  if (cz && cz.fase === 'canta') cz.riposa = 4; X.riposa(); chiudiVai();
});
renderer.xr.addEventListener('sessionend', () => { if (cz && cz.fase === 'canta') cz.riposa = 4; X.riposa(); chiudiFotoVR(); fermaVideoVR(false); camera.position.set(0, OCCHI, 0); rig.rotation.set(0, 0, 0); occhio.yaw = occhio.pitch = 0; anelloTP.visible = false; for (const p of PANNELLI) p.mesh.visible = false; for (const c of controllori) c.userData.linea.visible = c.userData.punto.visible = false; });

// ---------- il rilievo, l'ingresso nella foto, il viaggio della luce, i suoni (altrove.js) ----------
const X_V = { renderer, scene, camera, rig, LEGGERO, M3, stato, canz, lux, get luxPos() { return luxPos; }, luxVel, controllori, occhio, Pannello, $, BASE_VIDEO, OCCHI, tappe, ere, esc, foglio, levette, aggiornaRaggi, nascondiScheda, aggiornaDove, mostraScheda,
  vaiTappa: k => vaiTappa(k), cieloVero, brano: i => { branoForzato = i; suonaBrano(i ?? eraDi(stato.s)); }, costellazioni: k => { const u = cieloVero.userData; u.linee.visible = u.scritte.visible = k > .5; },
  davanti: (m, d, alto) => { rig.updateMatrixWorld(true); camera.getWorldPosition(vCam); eMenu.setFromQuaternion(camera.getWorldQuaternion(qW), 'YXZ'); const g = eMenu.y; m.position.set(vCam.x - Math.sin(g) * d, vCam.y + alto, vCam.z - Math.cos(g) * d); m.rotation.set(0, g, 0, 'YXZ'); },
  mani: () => controllori.filter(c => c.userData.src && c.visible).map(c => c.getWorldPosition(new THREE.Vector3())),
  vero: () => renderer.xr.isPresenting || !!window.__fintoVR, schedaAperta: e => schedaDi === e && ($('#scheda').classList.contains('su') || !!(cartaVR && cartaVR.mesh.visible)), altraScena: () => !!(cz || videoAperto || vVR),
  primaDiUscire() { if (gVR) chiudiFotoVR(); if (vVR) fermaVideoVR(false); nascondiScheda(); chiudiVai(); passo.f = passo.l = 0; menuVR.mesh.visible = false; anelloTP.visible = false; if (!actx) sbloccaMusica(); },
  postoLux: () => new THREE.Vector3(rig.position.x + .5, 2.2, rig.position.z - 3), ultimaFoto: () => { for (let k = stato.tappa - 1; k >= 0; k--) if (tappe[k].tipo === 'foto') return tappe[k].e; return null; },
  fuochi: i => mondi[i]?.fuochi || [], fotoVicina: () => { let m = null; for (const e of esposti) { const d = Math.abs(e.zf - stato.s); if (d < 4.6 && (!m || d < m.d)) m = { e, d }; } return m && (stato.modo !== 'viaggio') ? m.e : null; } };
let luxPos = new THREE.Vector3(0, 1.7, -2);
const X = creaAltrove(X_V); const voce = X_V.voce = creaVoce(X_V), Rm = creaRumore(X_V, X), Bt = creaBattaglia(X_V, X);

// ---------- fluidità ----------
// Si misura il tempo vero tra un fotogramma e l'altro; se il visore o il computer non ci stanno dietro, si toglie ciò che è lontano.
const qualita = { liv: 0, n: 0, t: 0, media: 0 };
function misura(dt, vr) {
  if (!stato.partito || document.hidden || coda.length || mondi.filter(Boolean).length < ERE.length) return; qualita.n++; qualita.t += dt; if (qualita.n < (vr ? 144 : 90)) return;
  qualita.media = qualita.t / qualita.n; qualita.n = qualita.t = 0; const lento = qualita.media > (vr ? 1 / 66 : 1 / 45);
  // se togliere non serve (per esempio lo schermo va da sé a 30 immagini al secondo) si rimette tutto com'era
  if (qualita.prima && !vr) { if (qualita.media > qualita.prima * .93) { qualita.ferma = true; applicaQualita(qualita.liv - 1); } qualita.prima = 0; return; }
  if (lento && (vr || !qualita.ferma) && qualita.liv < 3) { qualita.prima = qualita.media; applicaQualita(qualita.liv + 1); }
}
function applicaQualita(l) {
  qualita.liv = l; biblio.max = Math.max((LEGGERO ? 4 : 6) - l, 2.6); biblio.vicino = 1 - l * .16; M3.QUALITA.value = 1 - l * .2; mondi.forEach(e => { if (e) e.ult = 1e9; }); pg.setDrawRange(0, Math.round(NP * (1 - l * .25)));
  if (!renderer.xr.isPresenting && !LEGGERO) { if (composer) bloom.enabled = l < 2; renderer.setPixelRatio(Math.min(devicePixelRatio, [1.6, 1.25, 1, .85][l])); composer?.setPixelRatio(renderer.getPixelRatio()); }
}

// ---------- ciclo ----------
const PFOTO = () => camera.aspect < 1 ? -.34 : .0;   // in verticale la foto sale sopra il cartellino
const vT = new THREE.Vector3(), vQ = new THREE.Vector3(), avantiV = new THREE.Vector3(), qT = new THREE.Quaternion(), eT = new THREE.Euler();
const fSala = new M3.Fuochi(scene, LEGGERO ? 150 : 330), fEra = new M3.Fuochi(scene, LEGGERO ? 140 : 260), lumi = []; let zFuochi = 1e9, eFuochi = -1;
const misc = (v, a, b, k) => v.set(lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k));
let tPrima = 0;
function ciclo(ora) {
  const vr = renderer.xr.isPresenting || !!window.__fintoVR, dt = window.__dtFisso || Math.min(Math.max((ora - tPrima) / 1000, 0), .1); tPrima = ora;
  TEMPO.value += dt;
  if (cz && scenaCanzone(dt, vr)) { lavora(dt); if (cz.fase !== 'neve') renderer.render(canz.scena, camera); return; }
  if (X.fuori && X.aggiornaFuori(dt, vr)) { lavora(dt); voce.aggiorna(dt); X.batte(dt); X.suoni?.ascolta(camera); if (X.fuori.fase !== 'torna') renderer.render(X.fuori.scena, camera); return; }
  if (salto) aggiornaSalto(dt, vr); misura(dt, vr);
  // movimento lungo il sentiero
  if (stato.partito && !stato.pausa) {
    if (stato.modo === 'viaggio') {
      stato.t += dt / stato.durata;
      stato.s = lerp(stato.da, stato.a, THREE.MathUtils.smootherstep(Math.min(stato.t, 1), 0, 1));
      if (stato.t >= 1) arrivato();
    } else if (stato.modo === 'sosta') {
      stato.sosta += dt;
      const q = tappe[stato.tappa].tipo; if (q === 'casa') { if (stato.sosta > SOSTA_CASA) entraCanzone(); }
      else if (q === 'rumore' || q === 'battaglia') { if (stato.sosta > 1.5 && (q === 'rumore' ? Rm.fatto && !Rm.attivo : Bt.fatto && !Bt.aperta)) vaiTappa(stato.tappa + 1); }
      else if (stato.sosta > (q === 'era' ? SOSTA_ERA : SOSTA_FOTO)) vaiTappa(stato.tappa + 1);
    }
  }
  muovi(dt, vr); if (stato.libero && !cz && !salto && stato.s < Z_CASA + 3.4 && Math.abs(stato.x) < 1.6) entraCanzone();      // chi cammina da solo entra dal portone
  const z = stato.s, T = tappe[Math.max(0, stato.tappa)];
  const prossima = T && T.tipo === 'foto' ? T.e : (tappe[stato.tappa + 1]?.e);
  const ondeg = prossima ? prossima.lato * .35 * Math.sin(Math.PI * cl((prossima.zf + DAVANTI + 9 - z) / 9, 0, 1)) : 0;
  if (!stato.libero) stato.x *= Math.pow(.3, dt);
  ondegUltimo = vr ? 0 : ondeg;
  rig.position.set(stato.libero ? stato.x : ondegUltimo + stato.x, 0, z);
  if (vr) { rig.updateMatrixWorld(true); aggiornaMenu(dt); aggiornaRaggi(); }
  // dove guarda
  if (!vr) {
    let yawB = 0, pitchB = -.02;
    if (stato.libero) pitchB = 0;
    else if (stato.modo !== 'viaggio' && T) {
      if (T.tipo === 'foto') { const e = T.e; yawB = Math.atan2(-(e.lato * 1.75 - rig.position.x), -(e.zf - z)); pitchB = PFOTO(); }
      if (T.tipo === 'era') pitchB = .3;
      if (T.tipo === 'casa') pitchB = cz && cz.fase === 'apre' ? lerp(.17, .0, sm(.8, 3.5, cz.t)) : .17;
    } else if (stato.modo === 'viaggio' && T && T.tipo === 'casa') pitchB = lerp(-.02, .17, sm(.2, 1, stato.t));
    else if (stato.modo === 'viaggio' && T && T.tipo === 'foto') {
      const w = sm(.55, 1, stato.t), e = T.e; yawB = w * Math.atan2(-(e.lato * 1.75 - rig.position.x), -(e.zf - z)); pitchB = lerp(-.02, PFOTO(), w);
    } else if (stato.modo === 'viaggio' && T && T.tipo === 'era') pitchB = lerp(-.02, .3, sm(.5, 1, stato.t));
    if (!stato.libero && !giu && performance.now() - occhio.ultimo > 2500) { occhio.yaw *= Math.pow(.25, dt); occhio.pitch *= Math.pow(.25, dt); }
    camera.quaternion.slerp(qT.setFromEuler(eT.set(pitchB + occhio.pitch, yawB + occhio.yaw, 0, 'YXZ')), 1 - Math.pow(.02, dt));
  }
  X.aggiornaRilievo(dt, vr); Rm.aggiorna(dt, vr); Bt.aggiorna(dt); voce.aggiorna(dt);
  camera.getWorldDirection(avantiV);
  // la sala e il mondo dell'era, e quanto la sala è sciolta
  const iEra = eraDi(z), S = mondi[iEra] ? sciogliDi(z) : 0; SCIOGLI.value = S; mostraEra(iEra); const E = ERE[iEra]; if (stato.libero && doveEra !== iEra) aggiornaDove();
  biblio.aggiorna(z, avantiV.z, S);
  for (const e of ere) { const v = S < .999 && Math.abs(e.zArco - z) < (LEGGERO ? 46 : 80); e.arco.visible = v; if (v) { const m = e.mArco[S > .001 ? 1 : 0]; if (e.corpo.material !== m) e.corpo.material = m; for (const t of e.targhe) t.material.opacity = 1 - sm(.08, .5, S); } }
  for (let i = 0; i < mondi.length; i++) if (mondi[i]) mondi[i].aggiorna(z, avantiV, i === iEra ? S : 0);
  mondo.visible = S > .001; mondo.position.set(rig.position.x, 0, z); aggiornaCielo(S);
  // aria e luci
  M3.NEBBIA.value.set(lerp(.03, E.nebbia[0], S), lerp(.014, E.nebbia[1], S), lerp(.006, E.nebbia[2], S), 0); M3.NEBD.value.set(lerp(.012, E.denso, S), .12, 0); M3.SPEC.value = lerp(1, .42, S);
  const U = mondi[iEra]?.U; if (U) { const a = U.uAlto.value, b = U.uBasso.value, c = U.uSolC.value; M3.AMBM.value.set(lerp(1.15, a.x * 2 + c.x * .5 + .2, S), lerp(.76, a.y * 2 + c.y * .5 + .15, S), lerp(.45, a.z * 2 + c.z * .5 + .08, S)); M3.AMBB.value.set(lerp(.15, b.x, S), lerp(.10, b.y, S), lerp(.06, b.z, S)); }
  if (Math.abs(z - zFuochi) > 2 || eFuochi !== iEra || (mondi[iEra] && !fEra.pronti)) {
    zFuochi = z; eFuochi = iEra; fEra.pronti = !!mondi[iEra]; lumi.length = 0; const lon = LEGGERO ? 24 : 46, k0 = Math.round((z - CENTRO) / 18);
    for (const k of [0, -1, 1, -2, 2]) for (const l of biblio.lampade) { const zz = l[2] + CENTRO + (k0 + k) * 18; if (Math.abs(zz - z) < lon) lumi.push([l[0], l[1], zz, l[1] > 6 ? -.16 : l[1] > 4.8 ? -.34 : -.2]); }
    fSala.aggiorna(lumi, z); if (mondi[iEra]) fEra.aggiorna(mondi[iEra].fuochi, z);
  }
  fSala.uA.value = .55 * (1 - S); fSala.me.visible = S < .999; fEra.uA.value = S; fEra.me.visible = S > .001;
  // particelle: la polvere della biblioteca diventa braci, lucciole, neve
  const pB = BIBLIO.part, pE = E.part, pu = partMat.uniforms;
  misc(pu.uCol.value, pB.col, pE.col, S); misc(pu.uVel.value, pB.vel, pE.vel, S); pu.uGiro.value = lerp(pB.giro, pE.giro, S); pu.uSize.value = lerp(pB.size, pE.size, S); pu.uLampi.value = lerp(pB.lampi, pE.lampi, S);
  camera.getWorldPosition(vCam); pu.uCam.value.copy(vCam);
  aggiornaFoto(z, T, dt, S);
  // Lux: davanti al visitatore, poi accanto alla foto; durante un video si fa da parte
  if (vVR) { const e = vVR.e; vQ.set(e.lato * 1.75 - e.lato * 1.5, 2.75, e.zf - .4); }
  else if (cz || (stato.modo !== 'viaggio' && T && T.tipo === 'casa' && !stato.libero)) vQ.set(.0, 1.72, Z_CASA + (cz && cz.fase === 'apre' ? lerp(1.1, -.35, sm(.6, 2.6, cz.t)) : cz || stato.modo === 'fine' ? 2.4 : 1.1));
  else if (stato.libero) {
    fwd.copy(avantiV); fwd.y = 0; fwd.normalize();
    vQ.copy(vCam).addScaledVector(fwd, 2.6).add(vT.set(-fwd.z * .6, 0, fwd.x * .6)); vQ.y = 1.95 + Math.sin(TEMPO.value * 1.1) * .12;
  } else if (stato.modo !== 'viaggio' && T && T.tipo === 'foto') { const e = T.e; vQ.set(e.lato * 1.75 - e.lato * .95, 2.62, e.zf + .55); }
  else if (stato.modo !== 'viaggio' && T && T.tipo === 'era') vQ.set(.9, 3.4, ere[T.i].zArco + 1.2);
  else vQ.set(rig.position.x + .55 + Math.sin(TEMPO.value * .7) * .25, 1.95 + Math.sin(TEMPO.value * 1.1) * .12, z - 3.4);
  const inMano = vr && !vVR && !cz && X_V.manoLux(vT); if (inMano) vQ.copy(vT); else if (X.luxVicina > performance.now() && !cz) vQ.copy(vCam).addScaledVector(avantiV, 1.25).add(vT.set(0, .02, 0)); X.batte(dt); X.voceLux(dt);
  // molla critica
  const vicina = inMano || X.luxVicina > performance.now(), kM = inMano ? 8 : 3.6; luxVel.addScaledVector(vQ.sub(luxPos), kM * kM * dt).multiplyScalar(Math.exp(-2 * kM * dt)); luxPos.addScaledVector(luxVel, dt);
  if (!vicina && !stato.libero && !vVR && !cz && luxPos.z > z - 2.4) { luxPos.z = z - 2.4; luxVel.z = Math.min(luxVel.z, 0); }   // mai addosso al visitatore
  if (stato.libero && !cz && !vicina) { const dx = luxPos.x - vCam.x, dz = luxPos.z - vCam.z, d = Math.hypot(dx, dz); if (d < 1.4) { luxPos.x = vCam.x + dx / (d || 1) * 1.4; luxPos.z = vCam.z + dz / (d || 1) * 1.4; } }
  lux.position.copy(luxPos).add(vT.set(Math.sin(TEMPO.value * 1.7) * .04, Math.sin(TEMPO.value * 2.3) * .05, 0).multiplyScalar(inMano ? .15 : 1)); X.aggiornaAnni(dt); X.aggiornaSuoni(dt, S, iEra); M3.LUX.value.copy(lux.position);
  luxAlone.material.opacity = .6 + Math.sin(TEMPO.value * 2) * .1;
  sciaTimer += dt;
  if (sciaTimer > .025) { sciaTimer = 0; sp.copyWithin(3, 0, NS * 3 - 3); sp[0] = lux.position.x + (Math.random() - .5) * .04; sp[1] = lux.position.y + (Math.random() - .5) * .04; sp[2] = lux.position.z; sg.attributes.position.needsUpdate = true; }
  lavora(dt);
  if (composer && !vr) { const v = canz.velo.visible; canz.velo.visible = false; composer.passes[2].uniforms.uT.value = TEMPO.value; composer.render(); if (v) canz.sopra(renderer); } else renderer.render(scene, camera);
}

// ---------- partenza ----------
function parti() {
  if (stato.partito) return;
  stato.partito = true; $('#porta').style.display = 'none'; $('#comandi').classList.add('su');
  const tocco = matchMedia('(pointer: coarse)').matches;
  if (tocco) $('#joy').hidden = false;
  $('#aiuto').textContent = tocco ? 'Puoi camminare da solo con il cerchio in basso; tocca una foto per il suo cartellino.' : 'Puoi camminare da solo: W A S D o le frecce ↑ ↓, trascina per guardarti intorno, clic su una foto per il cartellino.';
  $('#aiuto').classList.add('su'); setTimeout(() => $('#aiuto').classList.remove('su'), 9000);
  sbloccaMusica(); suonaBrano(0);
  vaiTappa(0); caricaTutte();
}
$('#parti').onclick = parti;
// musica: si passa al brano dell'era quando si attraversa l'arco
let erB = false;
setInterval(() => {
  if (!stato.partito) return; suonaBrano(branoForzato ?? eraDi(stato.s));
  const b = bloccata(); if (b) svegliaMusica(); if (b !== erB) { erB = b; menuVR.disegna(); }   // se qualcosa la ferma, riparte da sola; se serve un grilletto, il menù lo dice
}, 500);

// prima di partire si disegna una volta ogni cosa, fuori dallo schermo: così nessun materiale si prepara durante il viaggio
function prova() {
  const t = new THREE.WebGLRenderTarget(64, 64, { type: THREE.HalfFloatType }), s0 = stato.s; scene.traverse(o => { if (o.isMesh) o.userData.vis = o.visible; });
  const zz = []; ere.forEach((e, i) => { if (mondi[i]) zz.push((e.a + e.b) / 2, e.b - 4); }); zz.push(2);
  for (const z of zz) { stato.s = z; window.__dtFisso = .001; ciclo(0); for (const p of PANNELLI) p.mesh.visible = true; anelloTP.visible = fotoG.visible = buioG.visible = true; renderer.setRenderTarget(t); renderer.render(scene, camera); renderer.setRenderTarget(null); if (renderer.xr.enabled && !composer) renderer.render(scene, camera); for (const p of PANNELLI) p.mesh.visible = false; anelloTP.visible = fotoG.visible = buioG.visible = false; }
  if (mondi[5]?.casa) { stato.s = Z_CASA + 8; window.__dtFisso = .001; canz.fiume.visible = true; canz.luce(.5); ciclo(0); canz.fiume.visible = false; }
  { const tm = renderer.toneMapping; renderer.toneMapping = THREE.NoToneMapping; canz.scena.add(rig); canz.luce(.5); canz.uS.value = 1; canz.fase = 'canta'; canz.gx = canz.gy = canz.gz = 0; canz.aggiorna(.001, renderer, false); canz.fase = null; renderer.render(canz.scena, camera); canz.luce(0); scene.add(rig); renderer.toneMapping = tm; }
  delete window.__dtFisso; stato.s = s0; t.dispose();
}
async function avvia() {
  await document.fonts.ready.catch(() => { });
  await Promise.all(['400 40px Fraunces', 'italic 400 40px Crimson', '700 20px Instrument'].map(f => document.fonts.load(f).catch(() => { })));
  scriviNomi();
  // su visore e computer si preparano subito tutti e sei i mondi: durante il cammino non si carica più nulla. Sul telefono arrivano strada facendo.
  const visore = !matchMedia('(pointer: coarse)').matches || new URLSearchParams(location.search).has('tutto') || await (navigator.xr?.isSessionSupported('immersive-vr').catch(() => false) ?? false);
  const era0 = caricaEra(0, true), altre = visore ? ERE.map((_, i) => i).slice(1).map(i => segui(era0.then(() => caricaEra(i, true)))) : [];
  const [, o] = await Promise.all([segui(biblio.carica(CENTRO)), segui(M3.mondo('oggetti')), segui(era0), ...altre, segui(new Promise(r => { if (vlTex.image) r(); else { const k = setInterval(() => { if (vlTex.image) { clearInterval(k); r(); } }, 100); setTimeout(r, 8000); } }))]); oggetti = o;
  archi(); await segui(preparaFoto()); raggiDiLuna(); aggiornaCielo(0); fotografaSala();
  for (const b of [X.barraRil, X.barraF, barraVideo, barraFoto, menuVR, barraCanzone, fineVR]) b.disegna();
  await Promise.all(esposti.slice(0, 3).map(e => { const p = caricaFoto(e, 1000); while (coda.length) coda.shift().fai(); return Promise.race([p, new Promise(r => setTimeout(r, 1))]); }));
  prova();
  $('#stato').textContent = `${esposti.length} foto, sei mondi da attraversare.`;
  $('#vr-porta').disabled = $('#vr').disabled = false; $('#vr-porta').textContent = 'Entra nel visore'; $('#parti').disabled = false; $('#parti').textContent = 'Inizia il viaggio';
  aggiornaDove(); renderer.setAnimationLoop(ciclo);
}
avvia();
window.__viaggio = { X, X_V, Rm, Bt, voce, canz, Z_CASA, entraCanzone, esciCanzone, vaiScena, apriVai, pannelloVai, fineVR, barraCanzone, get cz() { return cz; }, get salto() { return salto; }, stato, tappe, ere, esposti, vaiTappa, renderer, scene, camera, rig, ciclo, SCIOGLI, parti, LEGGERO, composer, bloom, piatti, suonaBrano, occhio, tasti, joy, posiziona, entraLibero, riprendiGuida, apriVideo, chiudiVideo, cieloVero, biblio, mondi, caricaEra, mira, grilletto, videoVR, fermaVideoVR, schedaVR, nascondiScheda, menuVR, barraVideo, PANNELLI, tornaIndietro, aggiornaMenu, aggiornaRaggi, controllori, qualita, applicaQualita, coda, M3, THREE, esciDalVisore, gira, apriFoto, chiudiFoto, zoomFoto, fotoGrandeVR, chiudiFotoVR, zoomVR, barraFoto, fotoG, sbloccaMusica, svegliaMusica, punto, get gVR() { return gVR; }, get zitta() { return zitta; } };
