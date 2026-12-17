// Il viaggio nella mostra di «Portali di luce» (17 dicembre 2026).
// Lux guida il visitatore lungo un sentiero dentro una biblioteca antica; a ogni era la biblioteca si sbriciola in scintille
// e si apre sul paesaggio di quel tempo, poi si ricompone. Davanti a ogni foto il viaggio si ferma e compare il cartellino.
// Grafica piena su computer (bagliori, riflessi, polvere nell'aria); leggera e fluida su visore e telefoni.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { VRButton } from 'three/addons/webxr/VRButton.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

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
renderer.toneMappingExposure = LEGGERO ? 1.3 : 1.05;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.xr.enabled = true;
$('#scena').appendChild(renderer.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0b0603);
const camera = new THREE.PerspectiveCamera(66, innerWidth / innerHeight, 0.05, 1500);
camera.position.y = OCCHI;
const rig = new THREE.Group(); rig.add(camera); scene.add(rig);
const pmrem = new THREE.PMREMGenerator(renderer);

let composer = null, bloom = null;
if (!LEGGERO) {
  composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.55, 0.55, 0.82);
  composer.addPass(bloom);
  composer.addPass(new ShaderPass({
    uniforms: { tDiffuse: { value: null }, uT: { value: 0 } },
    vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `uniform sampler2D tDiffuse;uniform float uT;varying vec2 vUv;
      float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
      void main(){vec4 c=texture2D(tDiffuse,vUv);vec2 d=vUv-.5;float v=1.-dot(d,d)*1.15;
      c.rgb*=v; c.rgb+=(h(vUv*vec2(1920.,1080.)+uT)-.5)*.018; gl_FragColor=c;}`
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
const manager = new THREE.LoadingManager();
let caricati = 0, daCaricare = 0;
manager.onProgress = (u, a, b) => { caricati = a; daCaricare = b; $('#stato').textContent = `Carico la biblioteca: ${Math.round(a / b * 100)}%`; };
const tl = new THREE.TextureLoader(manager);
const gl = new GLTFLoader(manager);
const ANISO = Math.min(8, renderer.capabilities.getMaxAnisotropy());
function tex(url, srgb) {
  const t = tl.load(url); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = ANISO;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t;
}
const PBR = {};
function pbr(nome, o = {}) {
  if (!PBR[nome]) { const b = `asset/tex/${nome}/`; PBR[nome] = { map: tex(b + 'diff.jpg', true), normalMap: tex(b + 'nor.jpg'), arm: tex(b + 'arm.jpg') }; }
  const t = PBR[nome];
  return new THREE.MeshStandardMaterial({ map: t.map, normalMap: t.normalMap, roughnessMap: t.arm, aoMap: t.arm, aoMapIntensity: .6, roughness: 1, metalness: 0, ...o });
}

// UV in metri, dalla direzione della faccia: le texture non si stirano
function uvMetri(geo, m = 1) {
  geo = geo.index ? geo.toNonIndexed() : geo;
  const p = geo.attributes.position, n = geo.attributes.normal, uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i));
    let u, v;
    if (ay >= ax && ay >= az) { u = p.getX(i); v = p.getZ(i); } else if (ax >= az) { u = p.getZ(i); v = p.getY(i); } else { u = p.getX(i); v = p.getY(i); }
    uv[i * 2] = u / m; uv[i * 2 + 1] = v / m;
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return geo;
}

// ---------- la biblioteca che si sbriciola ----------
const SCIOGLI = { value: 0 }, SPOST = { value: 0 }, TEMPO = { value: 0 };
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
function sciogli(mat) {
  mat.onBeforeCompile = sh => {
    sh.uniforms.uSciogli = SCIOGLI; sh.uniforms.uSpost = SPOST;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uSpost;\nvarying vec3 vLoc;')
      .replace('#include <fog_vertex>', `#include <fog_vertex>
        vec4 wpL = vec4(transformed,1.);
        #ifdef USE_INSTANCING
          wpL = instanceMatrix * wpL;
        #endif
        wpL = modelMatrix * wpL; vLoc = wpL.xyz - vec3(0.,0.,uSpost);`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uSciogli;\nvarying vec3 vLoc;\n' + NOISE)
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
        float nz = (snoise(vLoc*.33)*.5+.5)*.72 + (snoise(vLoc*1.7)*.5+.5)*.28; nz = nz*.75 + (1.-clamp(vLoc.y/11.,0.,1.))*.25;
        float soglia = uSciogli*1.12 - .06;
        if (nz < soglia) discard;
        float bordo = (1.-smoothstep(0.,.011,nz-soglia)) * step(.001,uSciogli) * step(uSciogli,.999);`)
      .replace('#include <dithering_fragment>', '#include <dithering_fragment>\n gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(1.,.6,.25)*1.35, bordo);');
  };
  mat.customProgramCacheKey = () => 'sciogli';
  return mat;
}

// ---------- il percorso ----------
const PASSO = 9, INIZIO = 13, CODA = 9, CORRIDOIO = 7, DAVANTI = 3.3;
const tappe = [], ere = [], esposti = [];
{
  let z = -8;
  DATI.parti.forEach((p, i) => {
    const zArco = z;
    tappe.push({ tipo: 'era', i, s: zArco + 5.2 });
    p.portali.forEach((n, k) => {
      const zf = zArco - INIZIO - k * PASSO, lato = k % 2 ? 1 : -1;
      const e = { n, f: FOTO[n], i, k, zf, lato, tappa: tappe.length };
      esposti.push(e); tappe.push({ tipo: 'foto', i, e, s: zf + DAVANTI });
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
  tappe.push({ tipo: 'fine', s: tappe[tappe.length - 1].s - 3 });
}
function eraDi(z) { let r = 0; ere.forEach((e, i) => { if (z <= e.zArco + 3) r = i; }); return r; }
function sciogliDi(z) {
  const e = ere[eraDi(z)];
  if (z > e.a) return 0;
  if (z > e.b) return sm(e.a, e.b, z);
  if (z > e.c) return 1;
  return 1 - sm(e.c, e.d, z);
}

// ---------- la biblioteca (un modulo che si ripete intorno al visitatore) ----------
const BAIA = 8, NB = LEGGERO ? 4 : 7, MEZZA = 5;    // larghezza 10 m
const biblio = new THREE.Group(); scene.add(biblio);
const legnoScuro = sciogli(pbr('dark_wood', { color: 0x8a5a36 }));
const legnoFine = sciogli(pbr('fine_grained_wood', { color: 0xa06a3c }));
const pavMarmo = sciogli(pbr('floor_tiles_06', { roughness: .5, envMapIntensity: 1.3 }));
const marmoBianco = sciogli(new THREE.MeshStandardMaterial({ map: marmoVenato('#ebe3d5', 'rgba(96,88,80,', 5), roughness: .24, envMapIntensity: 1.2 }));
const marmoRosso = sciogli(new THREE.MeshStandardMaterial({ map: marmoVenato('#5b2620', 'rgba(232,200,180,', 9), roughness: .28, envMapIntensity: 1.2 }));
const vetroVolta = sciogli(new THREE.MeshStandardMaterial({ color: 0x0b1633, metalness: .7, roughness: .06, transparent: true, opacity: .14, depthWrite: false, envMapIntensity: 1.6, side: THREE.DoubleSide }));
const carta = sciogli(new THREE.MeshStandardMaterial({ color: 0xeadfc4, roughness: .9 }));
const lampadaVetro = sciogli(new THREE.MeshStandardMaterial({ color: 0xffe2b0, emissive: 0xffb35c, emissiveIntensity: LEGGERO ? 1.2 : 3, roughness: .3 }));
const terraGlobo = sciogli(new THREE.MeshStandardMaterial({ color: 0x3a5f7a, roughness: .5, metalness: .2 }));
const oro = sciogli(new THREE.MeshStandardMaterial({ color: 0xd7a650, metalness: 1, roughness: .32, envMapIntensity: 1.4 }));
const cuoio = sciogli(pbr('brown_leather', { roughness: .85 }));
const fondoScaff = sciogli(new THREE.MeshStandardMaterial({ color: 0x1a0f07, roughness: 1 }));

// marmo venato disegnato: fondo, nuvole di colore e venature
function marmoVenato(fondo, vena, seme) {
  const c = document.createElement('canvas'); c.width = c.height = 512; const g = c.getContext('2d');
  let s = seme; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  g.fillStyle = fondo; g.fillRect(0, 0, 512, 512);
  for (let k = 0; k < 60; k++) { const x = r() * 512, y = r() * 512, R = 40 + r() * 120, gr = g.createRadialGradient(x, y, 0, x, y, R);
    gr.addColorStop(0, vena + (.03 + r() * .05) + ')'); gr.addColorStop(1, vena + '0)'); g.fillStyle = gr; g.fillRect(0, 0, 512, 512); }
  for (let k = 0; k < 22; k++) {
    let x = r() * 512, y = r() * 512, a = r() * Math.PI * 2; g.beginPath(); g.moveTo(x, y);
    for (let i = 0; i < 40; i++) { a += (r() - .5) * .7; x += Math.cos(a) * 14; y += Math.sin(a) * 14; g.lineTo(x, y); }
    g.strokeStyle = vena + (.12 + r() * .3) + ')'; g.lineWidth = .6 + r() * 2.2; g.stroke();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = ANISO; return t;
}
function box(w, h, d, mat, x, y, z, m = 1) {
  const g = uvMetri(new THREE.BoxGeometry(w, h, d), m);
  const mesh = new THREE.Mesh(g, mat); mesh.position.set(x, y, z); return mesh;
}
// pezzi messi in posizione: {g: geometria già trasformata, m: materiale}
const mT = new THREE.Matrix4(), mQ = new THREE.Quaternion(), mS = new THREE.Vector3(), mP = new THREE.Vector3();
function pezzo(geo, mat, x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) {
  const g = geo.clone(); mT.compose(mP.set(x, y, z), mQ.setFromEuler(new THREE.Euler(rx, ry, rz)), mS.set(sx, sy, sz)); g.applyMatrix4(mT);
  return { g, m: mat };
}
function pezzoQ(geo, mat, p, q, s = 1) { const g = geo.clone(); g.applyMatrix4(mT.compose(p, q, mS.setScalar(s))); return { g, m: mat }; }
// un materiale = una sola istanza ripetuta in ogni campata: pochi disegni anche sul visore
function istanzia(parti, posZ) {
  const perMat = new Map();
  parti.forEach(({ g, m }) => {
    let gg = g.index ? g.toNonIndexed() : g;
    for (const k of Object.keys(gg.attributes)) if (!['position', 'normal', 'uv'].includes(k)) gg.deleteAttribute(k);
    if (!gg.attributes.uv) gg.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(gg.attributes.position.count * 2), 2));
    if (!perMat.has(m)) perMat.set(m, []); perMat.get(m).push(gg);
  });
  perMat.forEach((gs, m) => {
    const im = new THREE.InstancedMesh(mergeGeometries(gs), m, posZ.length);
    posZ.forEach((z, k) => im.setMatrixAt(k, new THREE.Matrix4().makeTranslation(0, 0, z)));
    im.frustumCulled = false; biblio.add(im);
  });
}
// la finestra ad arco: larga 2 m, alta 3 m
const FIN = { y: 4.12, mezza: 1.0 };
function formaArco(m, alto) { const s = new THREE.Shape(); s.moveTo(-m, 0); s.lineTo(m, 0); s.lineTo(m, alto - m); s.absarc(0, alto - m, m, 0, Math.PI, false); s.lineTo(-m, 0); return s; }
function vetrata(luna) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 768; const g = c.getContext('2d');
  const gr = g.createLinearGradient(0, 0, 0, 768); gr.addColorStop(0, luna ? '#22325e' : '#0e1733'); gr.addColorStop(1, luna ? '#3a4d80' : '#18264a');
  g.fillStyle = gr; g.fillRect(0, 0, 512, 768);
  let s = luna ? 21 : 33; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let k = 0; k < 120; k++) { g.globalAlpha = .3 + r() * .6; g.fillStyle = '#fff'; g.fillRect(r() * 512, r() * 420, 1.6, 1.6); }
  g.globalAlpha = 1;
  if (luna) { const L = g.createRadialGradient(300, 230, 0, 300, 230, 260); L.addColorStop(0, 'rgba(240,246,255,1)'); L.addColorStop(.12, 'rgba(220,232,255,.85)'); L.addColorStop(.4, 'rgba(150,175,230,.35)'); L.addColorStop(1, 'rgba(120,150,220,0)'); g.fillStyle = L; g.fillRect(0, 0, 512, 768); }
  // la rete di piombo a losanghe, il montante e il traverso
  g.strokeStyle = 'rgba(12,10,8,.85)'; g.lineWidth = 4;
  for (let k = -12; k < 24; k++) { g.beginPath(); g.moveTo(k * 48, 0); g.lineTo(k * 48 + 768 * .6, 768); g.stroke(); g.beginPath(); g.moveTo(k * 48, 0); g.lineTo(k * 48 - 768 * .6, 768); g.stroke(); }
  g.fillStyle = '#1a120a'; g.fillRect(246, 0, 20, 768); g.fillRect(0, 440, 512, 18);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = ANISO; return t;
}
function costruisciBiblioteca() {
  const L = BAIA * NB, z0 = L / 2;
  const centri = [], confini = [];
  for (let b = 0; b < NB; b++) centri.push(z0 - (b + .5) * BAIA);
  for (let b = 0; b <= NB; b++) confini.push(z0 - b * BAIA);
  // pavimento di marmo a scacchi, con il tappeto e due fili d'oro
  const pav = new THREE.Mesh(uvMetri(new THREE.PlaneGeometry(MEZZA * 2, L).rotateX(-Math.PI / 2), 2.4), pavMarmo);
  biblio.add(pav);
  const tap = box(1.9, .012, L, sciogli(new THREE.MeshStandardMaterial({ color: 0x5e1410, roughness: .95 })), 0, .006, 0, .5);
  biblio.add(tap);
  for (const lato of [-1, 1]) biblio.add(box(.05, .006, L, oro, lato * 1.12, .003, 0, .5));
  for (const lato of [-1, 1]) {
    const x = lato * MEZZA;
    biblio.add(box(.06, 7.2, L, fondoScaff, x + lato * .02, 3.6, 0));
    // piano terra: ripiani lunghi; galleria: ripiani interrotti dalle finestre
    for (const [y0, y1, nr] of [[0, 3.55, 6], [3.95, 7.15, 5]]) {
      if (LEGGERO && y0 > 0) continue;
      for (let r = 0; r <= nr; r++) {
        const y = y0 + .08 + r * (y1 - y0 - .1) / nr;
        if (y0 === 0) biblio.add(box(.5, .045, L, legnoFine, x - lato * .24, y, 0, 1.2));
        else for (const zc of centri) for (const d of [-1, 1]) biblio.add(box(.5, .045, 2.75, legnoFine, x - lato * .24, y, zc + d * (BAIA / 2 - 1.375), 1.2));
      }
      for (let b = 0; b <= NB; b++) {
        const z = z0 - b * BAIA;
        biblio.add(box(.56, y1 - y0, .5, legnoScuro, x - lato * .26, (y0 + y1) / 2, z, 1));
        biblio.add(box(.62, .22, .62, oro, x - lato * .26, y1 - .05, z, .5));
      }
    }
    biblio.add(box(.9, .3, L, legnoScuro, x - lato * .45, 3.78, 0));
    biblio.add(box(1.1, .08, L, oro, x - lato * .55, 3.95, 0, .5));
    biblio.add(box(.06, .06, L, oro, x - lato * 1.0, 4.85, 0, .5));
    const bal = new THREE.InstancedMesh(new THREE.CylinderGeometry(.025, .035, .85, 8), oro, Math.floor(L / .22));
    const m4 = new THREE.Matrix4();
    for (let k = 0; k < bal.count; k++) { m4.makeTranslation(x - lato * 1.0, 4.42, z0 - k * .22); bal.setMatrixAt(k, m4); }
    biblio.add(bal);
    biblio.add(box(.4, .5, L, legnoScuro, x - lato * .2, 7.35, 0));
  }
  // le finestre della galleria: a ovest (sinistra) entra la luna
  const fGeo = new THREE.ShapeGeometry(formaArco(FIN.mezza, 3), 24);
  { const p = fGeo.attributes.position, uv = fGeo.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, (p.getX(i) + FIN.mezza) / (2 * FIN.mezza), p.getY(i) / 3); }
  const corn = formaArco(FIN.mezza + .14, 3.14); corn.holes.push(formaArco(FIN.mezza, 3));
  const cGeo = new THREE.ExtrudeGeometry(corn, { depth: .1, bevelEnabled: false, curveSegments: 24 });
  const vetroLuna = sciogli(new THREE.MeshBasicMaterial({ map: vetrata(true) })), vetroBuio = sciogli(new THREE.MeshBasicMaterial({ map: vetrata(false) }));
  const fin = [];
  for (const lato of [-1, 1]) {
    const xf = lato * (MEZZA - .07), ry = -lato * Math.PI / 2;
    fin.push(pezzo(fGeo, lato < 0 ? vetroLuna : vetroBuio, xf, FIN.y, 0, 0, ry));
    fin.push(pezzo(cGeo, oro, xf + lato * .04, FIN.y - .02, 0, 0, ry));
    fin.push(pezzo(new THREE.BoxGeometry(.5, .1, 2.5), legnoScuro, xf - lato * .2, FIN.y - .05, 0));      // davanzale
    for (const d of [-1, 1]) fin.push(pezzo(uvMetri(new THREE.BoxGeometry(.5, 3.2, .22)), legnoScuro, x0(lato) - lato * .26, 5.55, d * 1.25));
  }
  function x0(l) { return l * MEZZA; }
  istanzia(fin, centri);
  // la volta di vetro: costoloni d'oro, travetti e vetri; sopra c'è il cielo vero
  const volta = new THREE.Mesh(new THREE.CylinderGeometry(MEZZA, MEZZA, L, 48, 1, true, Math.PI / 2, Math.PI), vetroVolta);
  volta.rotation.x = Math.PI / 2; volta.position.y = 7.6; volta.scale.set(1, 1, .62); volta.renderOrder = 2;
  biblio.add(volta);
  const telaio = [];
  for (let k = 1; k < 10; k++) {
    const a = k * Math.PI / 10;
    telaio.push(pezzo(new THREE.BoxGeometry(.06, .06, L), oro, Math.cos(a) * (MEZZA - .02), 7.6 + Math.sin(a) * (MEZZA - .02) * .62, 0, 0, 0, Math.atan2(Math.cos(a) * .62, -Math.sin(a)) ));
  }
  for (let j = 0; j < L / 2; j++) if (j % 4) telaio.push(pezzo(new THREE.TorusGeometry(MEZZA - .03, .03, 6, 48, Math.PI), oro, 0, 7.6, z0 - j * 2, 0, 0, 0, 1, .62, 1));
  for (let b = 0; b <= NB; b++) telaio.push(pezzo(new THREE.TorusGeometry(MEZZA - .05, .12, 8, 48, Math.PI), oro, 0, 7.6, z0 - b * BAIA, 0, 0, 0, 1, .62, 1));
  telaio.push(pezzo(new THREE.BoxGeometry(.14, .14, L), oro, 0, 7.6 + MEZZA * .62 - .04, 0));
  const tg = mergeGeometries(telaio.map(t => { const g = t.g.toNonIndexed(); for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k); return g; }));
  biblio.add(new THREE.Mesh(tg, sciogli(new THREE.MeshStandardMaterial({ color: 0x9a7438, metalness: 1, roughness: .55, envMapIntensity: .8 }))));
  // colonne di marmo sotto la galleria
  const col = [];
  for (const lato of [-1, 1]) {
    const x = lato * 4.15;
    col.push(pezzo(uvMetri(new THREE.BoxGeometry(.62, .26, .62), .6), marmoRosso, x, .13, 0));
    col.push(pezzo(new THREE.TorusGeometry(.23, .05, 8, 24), oro, x, .3, 0, Math.PI / 2));
    col.push(pezzo(new THREE.CylinderGeometry(.19, .22, 3.2, 28), marmoBianco, x, 1.88, 0));
    col.push(pezzo(new THREE.TorusGeometry(.21, .045, 8, 24), oro, x, 3.45, 0, Math.PI / 2));
    col.push(pezzo(new THREE.CylinderGeometry(.34, .22, .22, 28), oro, x, 3.56, 0));
  }
  istanzia(col, confini);
  // libri
  const LIBRI = [];
  const pal = [0x6b1d16, 0x2b3d27, 0x1f2c45, 0x7a5228, 0x4a1f2e, 0x8b6a3a, 0x3a2a1a, 0x5a1712, 0x284040, 0x9a7a46, 0x2a1d12, 0x6a3a1a];
  const rnd = (() => { let s = 7; return () => (s = (s * 16807) % 2147483647) / 2147483647; })();
  for (const lato of [-1, 1]) {
    const x = lato * MEZZA;
    for (const [y0, y1, nr] of [[0, 3.55, 6], [3.95, 7.15, 5]]) {
      if (LEGGERO && y0 > 0) continue;
      for (let r = 0; r < nr; r++) {
        const yb = y0 + .08 + r * (y1 - y0 - .1) / nr + .025, hmax = (y1 - y0 - .1) / nr - .07;
        for (let b = 0; b < NB; b++) {
          let z = z0 - b * BAIA - .32;
          const zFine = z0 - (b + 1) * BAIA + .32, zc = z0 - (b + .5) * BAIA;
          while (z > zFine) {
            const sp = .025 + rnd() * .05, h = hmax * (.62 + rnd() * .36), d = .2 + rnd() * .12;
            if (y0 > 0 && Math.abs(z - zc) < 1.42) { z -= .05; continue; }
            if (rnd() < .035) { z -= .09; continue; }
            LIBRI.push({ x: x - lato * (.12 + d / 2 - .02), y: yb + h / 2, z: z - sp / 2, sp, h, d, c: pal[Math.floor(rnd() * pal.length)], t: rnd() < .04 ? lato * .12 : 0 });
            z -= sp + .002;
          }
        }
      }
    }
  }
  const lib = new THREE.InstancedMesh(uvMetri(new THREE.BoxGeometry(1, 1, 1), .25), cuoio, LIBRI.length);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), c = new THREE.Color();
  LIBRI.forEach((l, k) => {
    q.setFromEuler(new THREE.Euler(l.t, 0, 0)); s.set(l.d, l.h, l.sp); p.set(l.x, l.y, l.z);
    m.compose(p, q, s); lib.setMatrixAt(k, m); lib.setColorAt(k, c.setHex(l.c).multiplyScalar(.75 + rnd() * .5));
  });
  biblio.add(lib);
  costruisciRaggi(centri);
  return LIBRI.length;
}

// i raggi della luna: entrano dalle finestre di sinistra e scendono sul pavimento
const raggiMat = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false,
  uniforms: { uA: { value: 1 }, uT: TEMPO },
  vertexShader: `varying vec2 vUv;varying vec3 vN,vV,vW;void main(){vUv=uv;vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;vN=normalize(mat3(modelMatrix)*normal);vV=normalize(cameraPosition-w.xyz);gl_Position=projectionMatrix*viewMatrix*w;}`,
  fragmentShader: `uniform float uA,uT;varying vec2 vUv;varying vec3 vN,vV,vW;
    float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
    float n2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y);}
    void main(){float f=pow(abs(dot(vN,vV)),1.8);float l=smoothstep(0.,.25,vUv.y)*smoothstep(1.,.82,vUv.y);
      float pv=.75+.5*n2(vec2(vUv.x*14.,vW.y*1.3+uT*.12));
      float vic=smoothstep(.8,4.5,distance(cameraPosition,vW));
      gl_FragColor=vec4(vec3(.55,.68,1.)*f*l*pv*.045*vic*uA,1.);}`
});
const chiazzaTex = (() => {
  const c = document.createElement('canvas'); c.width = 256; c.height = 384; const g = c.getContext('2d');
  g.filter = 'blur(10px)'; g.fillStyle = '#fff'; g.beginPath(); g.moveTo(40, 380); g.lineTo(216, 380); g.lineTo(216, 128); g.arc(128, 128, 88, 0, Math.PI, true); g.closePath(); g.fill();
  g.filter = 'blur(2px)'; g.strokeStyle = 'rgba(0,0,0,.55)'; g.lineWidth = 5;
  for (let k = -8; k < 16; k++) { g.beginPath(); g.moveTo(k * 26, 0); g.lineTo(k * 26 + 230, 384); g.stroke(); g.beginPath(); g.moveTo(k * 26, 0); g.lineTo(k * 26 - 230, 384); g.stroke(); }
  const t = new THREE.CanvasTexture(c); return t;
})();
const chiazzaMat = new THREE.MeshBasicMaterial({ map: chiazzaTex, color: 0x6f86c8, transparent: true, opacity: .55, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
function costruisciRaggi(centri) {
  const d = new THREE.Vector3(.76, -.62, -.2).normalize();
  const W = new THREE.Vector3(-(MEZZA - .1), FIN.y + 1.45, 0), t = W.y / -d.y;
  const geo = new THREE.CylinderGeometry(1.0, 1.15, t, 24, 1, true);
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().negate());
  const chiazza = new THREE.PlaneGeometry(2.0 / -d.y, 2.0).rotateX(-Math.PI / 2);
  const parti = [];
  parti.push(pezzoQ(geo, raggiMat, W.clone().addScaledVector(d, t / 2), q));
  const P = W.clone().addScaledVector(d, t);
  parti.push(pezzo(chiazza, chiazzaMat, P.x, .014, P.z, 0, Math.atan2(-d.z, d.x)));
  istanzia(parti, centri);
}

// arredi di ogni campata: tavoli di lettura con la lampada, globo celeste, sfera armillare, telescopio, busto
function globoTex() {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 512; const g = c.getContext('2d');
  const gr = g.createLinearGradient(0, 0, 0, 512); gr.addColorStop(0, '#c9ad78'); gr.addColorStop(.5, '#e2cc9c'); gr.addColorStop(1, '#c9ad78');
  g.fillStyle = gr; g.fillRect(0, 0, 1024, 512);
  const X = ra => ((.5 - ra / 360) % 1 + 1) % 1 * 1024, Y = de => (.5 - de / 180) * 512;
  g.strokeStyle = 'rgba(110,70,30,.25)'; g.lineWidth = 1;
  for (let ra = -180; ra < 180; ra += 30) { g.beginPath(); g.moveTo(X(ra), 0); g.lineTo(X(ra), 512); g.stroke(); }
  for (let de = -60; de <= 60; de += 30) { g.beginPath(); g.moveTo(0, Y(de)); g.lineTo(1024, Y(de)); g.stroke(); }
  g.strokeStyle = 'rgba(150,40,20,.45)'; g.lineWidth = 2; g.beginPath();
  for (let k = 0; k <= 360; k += 2) { const l = k * Math.PI / 180, ra = Math.atan2(Math.sin(l) * Math.cos(.409), Math.cos(l)) * 180 / Math.PI, de = Math.asin(Math.sin(l) * Math.sin(.409)) * 180 / Math.PI; k ? g.lineTo(X(ra), Y(de)) : g.moveTo(X(ra), Y(de)); }
  g.stroke();
  g.strokeStyle = 'rgba(90,55,20,.8)'; g.lineWidth = 1.6;
  CIELO.linee.forEach(l => { g.beginPath(); let px = null; l.forEach(([ra, de], i) => { const x = X(ra), y = Y(de); if (!i || Math.abs(x - px) > 400) g.moveTo(x, y); else g.lineTo(x, y); px = x; }); g.stroke(); });
  g.fillStyle = '#4a2c10';
  CIELO.stelle.forEach(([ra, de, mag]) => { if (mag < 4.5) { g.beginPath(); g.arc(X(ra), Y(de), Math.max(.6, (4.8 - mag) * .9), 0, 7); g.fill(); } });
  g.font = 'italic 15px Crimson, Georgia'; g.fillStyle = 'rgba(80,45,15,.85)'; g.textAlign = 'center';
  CIELO.nomi.forEach(([n, ra, de, rk]) => { if (rk < 3) g.fillText(n.replace(/ /g, ' '), X(ra), Y(de)); });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = ANISO; t.wrapS = THREE.RepeatWrapping; return t;
}
let globoMappa = null;
function piedistallo(mat, alto) {
  const pts = [[0, 0], [.2, 0], [.2, .05], [.15, .09], [.09, .14], [.06, alto * .5], [.09, alto - .12], [.13, alto - .06], [.13, alto], [0, alto]].map(([a, b]) => new THREE.Vector2(a, b));
  return new THREE.Mesh(new THREE.LatheGeometry(pts, 24), mat).geometry;
}
function arrediCampata(centri) {
  const P = [];
  globoMappa = globoTex();
  const globoMat = sciogli(new THREE.MeshStandardMaterial({ map: globoMappa, roughness: .55, metalness: .05 }));
  const alone = new THREE.MeshBasicMaterial({ map: tAlone, color: 0xffc070, transparent: true, opacity: .55, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
  const cil = (a, b, h, n = 16) => new THREE.CylinderGeometry(a, b, h, n);
  for (const lato of [-1, 1]) {
    const x = lato * 3.15;
    // tavolo lungo
    P.push(pezzo(uvMetri(new THREE.BoxGeometry(1.0, .07, 3.2)), legnoScuro, x, .82, 0));
    P.push(pezzo(new THREE.BoxGeometry(1.04, .025, 3.24), oro, x, .78, 0));
    P.push(pezzo(uvMetri(new THREE.BoxGeometry(.88, .12, 3.0)), legnoScuro, x, .71, 0));
    for (const a of [-1, 1]) for (const b of [-1, 1]) {
      P.push(pezzo(cil(.05, .035, .66, 12), legnoScuro, x + a * .38, .33, b * 1.4));
      P.push(pezzo(new THREE.SphereGeometry(.055, 12, 8), oro, x + a * .38, .66, b * 1.4));
    }
    P.push(pezzo(uvMetri(new THREE.BoxGeometry(.06, .06, 2.8)), legnoScuro, x, .16, 0));
    // libri aperti e una pila chiusa
    for (const zb of [-.35, .75]) {
      P.push(pezzo(new THREE.BoxGeometry(.54, .025, .38), cuoio, x, .868, zb, 0, lato * .3));
      for (const s of [-1, 1]) P.push(pezzo(new THREE.BoxGeometry(.25, .03, .34), carta, x + s * .125 * Math.cos(lato * .3), .89, zb - s * .125 * Math.sin(lato * .3), 0, lato * .3, s * .07));
    }
    [[.34, .06, .26], [.3, .05, .23], [.36, .07, .27]].forEach(([w, h, d], k) => P.push(pezzo(uvMetri(new THREE.BoxGeometry(w, h, d), .25), cuoio, x - lato * .2, .855 + h / 2 + k * .062, 1.35, 0, k * .25)));
    // lampada a olio con la sua pozza di luce
    P.push(pezzo(cil(.07, .1, .05), oro, x + lato * .25, .88, -1.15));
    P.push(pezzo(cil(.018, .025, .2), oro, x + lato * .25, 1.0, -1.15));
    P.push(pezzo(new THREE.SphereGeometry(.07, 16, 10), oro, x + lato * .25, 1.1, -1.15));
    P.push(pezzo(cil(.04, .055, .2), lampadaVetro, x + lato * .25, 1.26, -1.15));
    P.push(pezzo(new THREE.PlaneGeometry(1.3, 1.3).rotateX(-Math.PI / 2), alone, x, .858, -.95));
  }
  // a sinistra: globo celeste (avanti) e telescopio (indietro)
  {
    const x = -3.2, z = 2.75;
    P.push(pezzo(piedistallo(legnoScuro, .92), legnoScuro, x, 0, z));
    P.push(pezzo(new THREE.TorusGeometry(.4, .03, 8, 48), legnoScuro, x, 1.22, z, Math.PI / 2));
    for (const a of [0, 1, 2, 3]) P.push(pezzo(cil(.02, .02, .32, 8), legnoScuro, x + Math.cos(a * 1.571 + .785) * .38, 1.07, z + Math.sin(a * 1.571 + .785) * .38));
    P.push(pezzo(new THREE.TorusGeometry(.37, .014, 6, 48), oro, x, 1.22, z, 0, Math.PI / 2, 0));
    P.push(pezzo(new THREE.SphereGeometry(.35, 48, 28), globoMat, x, 1.22, z, 0, 0, .41));
  }
  {
    const x = -3.2, z = -2.75, testa = new THREE.Vector3(x, 1.25, z);
    for (let k = 0; k < 3; k++) {
      const a = k * 2.094 + .3, piede = new THREE.Vector3(x + Math.cos(a) * .45, 0, z + Math.sin(a) * .45), dir = testa.clone().sub(piede), len = dir.length();
      P.push(pezzoQ(cil(.018, .028, len, 8), legnoScuro, piede.clone().addScaledVector(dir, .5), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize())));
    }
    P.push(pezzo(new THREE.BoxGeometry(.12, .1, .12), oro, x, 1.28, z));
    const asse = new THREE.Vector3(.55, .72, -.25).normalize(), qa = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), asse);
    const c0 = new THREE.Vector3(x, 1.4, z);
    P.push(pezzoQ(cil(.06, .045, 1.5, 24), oro, c0, qa));
    for (const t of [-.72, -.2, .45, .74]) P.push(pezzoQ(new THREE.TorusGeometry(t > .7 ? .065 : .055, .012, 6, 24).rotateX(Math.PI / 2), legnoScuro, c0.clone().addScaledVector(asse, t), qa));
    P.push(pezzoQ(cil(.02, .02, .14, 10), oro, c0.clone().addScaledVector(asse, -.81), qa));
    P.push(pezzoQ(cil(.016, .016, .42, 8), oro, c0.clone().addScaledVector(asse, .25).add(new THREE.Vector3(0, .09, 0)), qa));
  }
  // a destra: sfera armillare (avanti)
  {
    const x = 3.2, z = 2.75, c0 = new THREE.Vector3(x, 1.38, z);
    P.push(pezzo(piedistallo(marmoBianco, 1.0), marmoBianco, x, 0, z));
    P.push(pezzo(new THREE.TorusGeometry(.36, .018, 8, 56), oro, x, 1.38, z, Math.PI / 2));
    const inc = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, -(Math.PI / 2 - .733)));
    const anello = (r, sp, rot, off = 0) => { const q = inc.clone().multiply(rot); const p = c0.clone().add(new THREE.Vector3(0, off, 0).applyQuaternion(inc)); P.push(pezzoQ(new THREE.TorusGeometry(r, sp, 6, 56), oro, p, q)); };
    anello(.33, .012, new THREE.Quaternion());                                                   // meridiano
    anello(.3, .01, new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2, 0, 0)));     // equatore
    anello(.3, .022, new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2 + .409, 0, 0)));   // eclittica
    anello(.3, .01, new THREE.Quaternion().setFromEuler(new THREE.Euler(0, Math.PI / 2, 0)));     // coluro
    for (const s of [-1, 1]) anello(.3 * Math.cos(.409), .008, new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2, 0, 0)), s * .3 * Math.sin(.409));
    P.push(pezzoQ(cil(.008, .008, .8, 6), oro, c0, inc));
    P.push(pezzo(new THREE.SphereGeometry(.07, 24, 16), terraGlobo, x, 1.38, z));
  }
  istanzia(P, centri);
}
const luciLampadari = [];
async function arreda() {
  const [lamp, busto] = await Promise.all([
    gl.loadAsync('asset/mod/lantern_chandelier_01/lantern_chandelier_01.gltf'),
    LEGGERO ? null : gl.loadAsync('asset/mod/marble_bust_01/marble_bust_01.gltf')]);
  const z0 = BAIA * NB / 2, centri = [];
  for (let b = 0; b < NB; b++) centri.push(z0 - (b + .5) * BAIA);
  lamp.scene.traverse(o => { if (o.isMesh) { o.material = sciogli(o.material.clone()); if (/glass|lamp/i.test(o.material.name)) { o.material.emissive = new THREE.Color(0xffb35c); o.material.emissiveIntensity = LEGGERO ? 1.1 : 3.5; } } });
  for (const zc of centri) {
    const l = lamp.scene.clone(); l.scale.setScalar(1.6); l.position.set(0, 7.2, zc); biblio.add(l);
    biblio.add(box(.03, 2.9, .03, oro, 0, 9.25, zc, .3));   // catena fino alla chiave della volta
  }
  const nLuci = LEGGERO ? 2 : 3;
  for (let k = 0; k < nLuci; k++) {
    const L = new THREE.PointLight(0xffb873, LEGGERO ? 22 : 28, 18, 1.8); scene.add(L); luciLampadari.push(L);
  }
  arrediCampata(centri);
  const parti = [];
  if (busto) {
    let geo = null;
    busto.scene.traverse(o => { if (o.isMesh) { geo = o.geometry; arreda.matBusto = arreda.matBusto || sciogli(o.material.clone()); } });
    parti.push(pezzo(geo, arreda.matBusto, 3.2, 1.22, -2.75, 0, -Math.PI / 2, 0, 1.5));
  }
  parti.push(pezzo(uvMetri(new THREE.BoxGeometry(.5, 1.2, .5), .5), marmoBianco, 3.2, .6, -2.75));
  parti.push(pezzo(new THREE.BoxGeometry(.62, .08, .62), oro, 3.2, 1.2, -2.75));
  parti.push(pezzo(new THREE.BoxGeometry(.62, .1, .62), marmoRosso, 3.2, .05, -2.75));
  istanzia(parti, centri);
}

// ---------- gli archi delle ere, con la targa ----------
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
  ere.forEach(e => {
    const a = new THREE.Group(); a.position.z = e.zArco;
    for (const lato of [-1, 1]) {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(.32, .36, 4.1, 32), sciogli(pbr('dark_wood', { color: 0x6e4428 })));
      col.position.set(lato * 3.3, 2.05, 0); a.add(col);
      a.add(box(.95, .32, .95, oro, lato * 3.3, .16, 0, .5)); a.add(box(.95, .3, .95, oro, lato * 3.3, 4.2, 0, .5));
    }
    a.add(box(7.8, 1.5, .8, legnoScuro, 0, 5.05, 0));
    a.add(box(8.1, .12, .95, oro, 0, 4.3, 0, .5)); a.add(box(8.1, .12, .95, oro, 0, 5.82, 0, .5));
    const tg = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 1.47), sciogli(new THREE.MeshStandardMaterial({ map: targa(e.p), roughness: .6, emissive: 0xffffff, emissiveIntensity: .35 })));
    tg.material.emissiveMap = tg.material.map; tg.position.set(0, 5.05, .41); a.add(tg);
    scene.add(a); e.arco = a;
  });
}

// ---------- le ere ----------
const ERE = [
  { pano: 1, terra: 'cracked_red_ground', nebbia: 0x3a2a24, cielo: 0x0f1530, sole: 0xff9a5a, part: { col: [1, .45, .12], vel: [0, .55, 0], giro: .35, size: 5, lampi: 1 }, musica: 'prologo/prologo.m4a' },
  { pano: 2, terra: 'dry_ground_rocks', nebbia: 0x2c2a3a, cielo: 0x12122e, sole: 0xffb47a, part: { col: [.85, 1, .35], vel: [0, .05, 0], giro: 1.2, size: 4, lampi: 1 }, musica: '../asset/musica/luminous_deep_space.m4a' },
  { pano: 3, terra: 'marble_tiles', nebbia: 0x3c3440, cielo: 0x18203e, sole: 0xffb57d, part: { col: [1, .85, .5], vel: [0, .08, 0], giro: .5, size: 3.5, lampi: 0 }, musica: 'memori/memori.mp3' },
  { pano: 4, terra: 'cobblestone_floor_04', nebbia: 0x1c2230, cielo: 0x0a0f22, sole: 0x9fb4ff, part: { col: [1, .8, .45], vel: [0, .1, 0], giro: .8, size: 3.5, lampi: 1 }, musica: 'lux/lux.mp3' },
  { pano: 5, terra: 'snow_02', nebbia: 0x1b2435, cielo: 0x070b1d, sole: 0xb6c8ff, part: { col: [.8, .9, 1], vel: [0, -.35, 0], giro: .25, size: 3, lampi: 0 }, musica: 'luna/luna.mp3' },
  { pano: 6, terra: 'snow_02', nebbia: 0x1e2638, cielo: 0x081022, sole: 0xcfdcff, part: { col: [1, 1, 1], vel: [0, -.55, 0], giro: .3, size: 4, lampi: 0 }, musica: 'time-will-keep-us/time-will-keep-us.m4a' },
];
const BIBLIO = { nebbia: 0x140a04, part: { col: [1, .78, .45], vel: [0, .02, 0], giro: .2, size: 2.6, lampi: 0 } };
const mondo = new THREE.Group(); scene.add(mondo);
const R = 420;
const panoMat = new THREE.MeshBasicMaterial({ side: THREE.BackSide, fog: false, transparent: true, depthWrite: false });
const pano = new THREE.Mesh(new THREE.CylinderGeometry(R, R, 2 * Math.PI * R / 4, 160, 1, true), panoMat);
pano.renderOrder = -2; mondo.add(pano);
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
const terraMat = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0, transparent: true });
terraMat.onBeforeCompile = sh => {
  sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vW;').replace('#include <fog_vertex>', '#include <fog_vertex>\nvW=(modelMatrix*vec4(transformed,1.)).xz;');
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vW;uniform vec3 uC;')
    .replace('#include <dithering_fragment>', '#include <dithering_fragment>\n float dd=length(vW-cameraPosition.xz); gl_FragColor.a*=1.-smoothstep(60.,170.,dd);');
};
const terra = new THREE.Mesh(new THREE.PlaneGeometry(400, 400).rotateX(-Math.PI / 2), terraMat);
terra.position.y = -.02; terra.renderOrder = -1; mondo.add(terra);
const emi = new THREE.HemisphereLight(0x8899cc, 0x2a1d14, 0); scene.add(emi);
const sole = new THREE.DirectionalLight(0xffffff, 0); sole.position.set(-30, 40, -60); scene.add(sole); scene.add(sole.target);
const AMB = LEGGERO ? .5 : .32, ambBiblio = new THREE.HemisphereLight(0xffc896, 0x2b1606, AMB); scene.add(ambBiblio);
scene.fog = new THREE.Fog(BIBLIO.nebbia, 14, 70);
const panoTex = [];
function coloreBordo(img, alto) {
  const c = document.createElement('canvas'); c.width = 64; c.height = 16; const g = c.getContext('2d');
  g.drawImage(img, 0, alto ? 0 : img.height * .47, img.width, img.height * .06, 0, 0, 64, 16);
  const d = g.getImageData(0, 0, 64, 16).data; let r = 0, gg = 0, b = 0; for (let i = 0; i < d.length; i += 4) { r += d[i]; gg += d[i + 1]; b += d[i + 2]; }
  const n = d.length / 4; return new THREE.Color(r / n / 255, gg / n / 255, b / n / 255).convertSRGBToLinear();
}
const terre = {};
function preparaEre() {
  ERE.forEach((e, i) => {
    const t = tl.load(`asset/pano/era${e.pano}.jpg`, tt => { e.alto = coloreBordo(tt.image, true); e.orizzonte = coloreBordo(tt.image, false); });
    t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.repeat.x = -1; t.anisotropy = ANISO;
    panoTex[i] = t;
    if (!terre[e.terra]) { const b = `asset/tex/${e.terra}/`; terre[e.terra] = { map: tex(b + 'diff.jpg', true), normalMap: tex(b + 'nor.jpg'), roughnessMap: tex(b + 'arm.jpg') }; }
  });
}
let eraMostrata = -1;
function mostraEra(i) {
  if (i === eraMostrata) return; eraMostrata = i;
  const e = ERE[i];
  panoMat.map = panoTex[i]; panoMat.needsUpdate = true;
  const t = terre[e.terra];
  for (const k of ['map', 'normalMap', 'roughnessMap']) { terraMat[k] = t[k]; t[k].repeat.set(400 / 3.2, 400 / 3.2); }
  terraMat.needsUpdate = true;
  if (e.alto) { cieloMat.uniforms.uAlto.value.copy(e.alto).multiplyScalar(.8); cieloMat.uniforms.uBasso.value.copy(e.alto); }
  emi.color.set(e.cielo).lerp(new THREE.Color(e.sole), .25); emi.groundColor.set(e.nebbia);
  sole.color.set(e.sole);
  envEra = envEre[i] || null;
}

// ---------- il cielo vero sopra la volta: stelle fino alla sesta grandezza, Via Lattea, costellazioni ----------
// È il cielo di questo momento sopra l'Italia (42° N, 12,5° E): ruota con il tempo siderale.
const LAT = 42 * Math.PI / 180, LON = 12.5, RC = 380;
const cieloVero = new THREE.Group(); cieloVero.matrixAutoUpdate = false; scene.add(cieloVero);
const eqV = (ra, de, r = 1) => { const a = ra * Math.PI / 180, d = de * Math.PI / 180; return new THREE.Vector3(Math.cos(d) * Math.cos(a) * r, Math.cos(d) * Math.sin(a) * r, Math.sin(d) * r); };
const vlTex = tl.load('asset/cielo/via_lattea.jpg'); vlTex.colorSpace = THREE.SRGBColorSpace; vlTex.generateMipmaps = false; vlTex.minFilter = THREE.LinearFilter;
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
  const base = new THREE.CanvasTexture(cv); base.colorSpace = THREE.SRGBColorSpace;
  nomi.forEach(([t, ra, de, rk], k) => {
    const [x, y, w] = righe[k], tx = base.clone();
    tx.repeat.set(w / 2048, H / 2048); tx.offset.set(x / 2048, 1 - (y + H) / 2048);
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tx, color: 0xf2cf86, transparent: true, opacity: rk < 3 ? .62 : .4, depthWrite: false, fog: false, blending: THREE.AdditiveBlending }));
    const k2 = rk < 3 ? 7.2 : 5.6; sp.scale.set(k2 * w / H, k2, 1); sp.position.copy(eqV(ra, de, RC * .94)); sp.renderOrder = -2.5; cieloVero.add(sp);
  });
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
  cieloVero.children.forEach(o => { if (o.isSprite) { const y = vT.copy(o.position).applyMatrix4(cieloVero.matrix).sub(vC).y / RC; o.material.opacity = (o.userData.o ??= o.material.opacity) * a * sm(.05, .32, y); } });
}

// ---------- particelle: polvere d'oro, braci, lucciole, neve ----------
const NP = LEGGERO ? 700 : 2600, LATO = 26;
const pg = new THREE.BufferGeometry(), pp = new Float32Array(NP * 3), pr = new Float32Array(NP);
for (let k = 0; k < NP; k++) { pp[k * 3] = (Math.random() - .5) * LATO; pp[k * 3 + 1] = Math.random() * LATO * .5; pp[k * 3 + 2] = (Math.random() - .5) * LATO; pr[k] = Math.random(); }
pg.setAttribute('position', new THREE.BufferAttribute(pp, 3)); pg.setAttribute('aR', new THREE.BufferAttribute(pr, 1));
const partMat = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
  uniforms: { uT: TEMPO, uCam: { value: new THREE.Vector3() }, uCol: { value: new THREE.Vector3(1, .8, .5) }, uVel: { value: new THREE.Vector3() },
    uGiro: { value: .2 }, uSize: { value: 3 }, uLampi: { value: 0 }, uA: { value: 1 }, uPR: { value: renderer.getPixelRatio() } },
  vertexShader: `uniform float uT,uGiro,uSize,uPR;uniform vec3 uCam,uVel;attribute float aR;varying float vR;
    void main(){vR=aR;vec3 p=position+uVel*uT*(.6+aR*.8);
      p.x+=sin(uT*.3*uGiro+aR*40.)*uGiro*.8;p.z+=cos(uT*.27*uGiro+aR*31.)*uGiro*.8;
      vec3 b=vec3(${LATO.toFixed(1)},${(LATO * .5).toFixed(1)},${LATO.toFixed(1)});
      vec3 o=uCam-vec3(b.x*.5,0.,b.z*.5);p=mod(p-o,b)+o;
      vec4 mv=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*mv;
      gl_PointSize=uSize*uPR*(0.5+aR)*(10./-mv.z);}`,
  fragmentShader: `uniform vec3 uCol;uniform float uT,uLampi,uA;varying float vR;
    void main(){vec2 d=gl_PointCoord-.5;float a=smoothstep(.5,0.,length(d));a*=a;
      float f=mix(1.,.5+.5*sin(uT*(1.5+vR*3.)+vR*60.),uLampi);gl_FragColor=vec4(uCol*1.6,a*f*uA*.9);}`
});
const particelle = new THREE.Points(pg, partMat); particelle.frustumCulled = false; scene.add(particelle);

// ---------- le foto, nelle cornici intagliate ----------
let cornice = null, telaio = null;
const fotoLoader = new THREE.TextureLoader();
function caricaFoto(e, size) {
  if (e.size >= size || e.carica) return;
  e.carica = true;
  fotoLoader.load(`../../foto/${e.n}-${size}.webp`, t => {
    t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = ANISO;
    if (e.tex) e.tex.dispose(); e.tex = t; e.size = size; e.carica = false;
    e.mat.map = t; e.mat.needsUpdate = true;
  }, undefined, () => { e.carica = false; });
}
const tAlone = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d');
  const r = g.createRadialGradient(128, 128, 0, 128, 128, 128); r.addColorStop(0, 'rgba(255,215,150,.9)'); r.addColorStop(.25, 'rgba(255,190,110,.35)'); r.addColorStop(1, 'rgba(255,170,90,0)');
  g.fillStyle = r; g.fillRect(0, 0, 256, 256); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
})();
function preparaFoto() {
  esposti.forEach(e => {
    const ar = e.f.ar || 1.5, W = ar >= 1 ? 1.55 : 1.55 * ar, H = ar >= 1 ? 1.55 / ar : 1.55;
    const g = new THREE.Group();
    g.position.set(e.lato * 1.75, 1.72, e.zf); g.rotation.y = -e.lato * .42;
    const fr = cornice.clone(true);
    const [tw, th] = cornice.userData.tela; fr.scale.set(W / tw, H / th, 2.2);
    e.mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(.8, .8, .8) });
    fr.traverse(o => { if (o.isMesh && /canvas/i.test(o.name + o.material.name)) o.material = e.mat; });
    g.add(fr);
    const alone = new THREE.Mesh(new THREE.PlaneGeometry(W * 2.4, H * 2.4), new THREE.MeshBasicMaterial({ map: tAlone, color: 0xffc77a, transparent: true, opacity: .25, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
    alone.position.z = -.09; alone.renderOrder = -1; g.add(alone); e.alone = alone;
    // pozza di luce sul pavimento
    const pozza = new THREE.Mesh(new THREE.CircleGeometry(1.4, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: tAlone, transparent: true, opacity: .32, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
    pozza.position.set(0, -1.7, .3); g.add(pozza); e.pozza = pozza;
    alone.raycast = pozza.raycast = () => { };
    e.g = g; e.base = 1.72; scene.add(g); e.size = 0;
  });
}

// ---------- Lux ----------
const lux = new THREE.Group(); scene.add(lux);
const luxMat = new THREE.ShaderMaterial({
  transparent: true, uniforms: { uT: TEMPO, uK: { value: 1 } },
  vertexShader: 'varying vec3 vN,vP;void main(){vN=normalize(normalMatrix*normal);vP=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader: `uniform float uT,uK;varying vec3 vN,vP;${NOISE}
    void main(){float fr=pow(1.-abs(vN.z),2.2);
      vec3 q=normalize(vP);float a=uT*.35;mat2 r=mat2(cos(a),-sin(a),sin(a),cos(a));q.xz=r*q.xz;
      float g=snoise(q*7.+uT*.2);float grani=smoothstep(.55,.85,g);
      vec3 c=vec3(1.,.82,.45)*(.55+fr*1.6)+vec3(1.,.95,.8)*grani*2.4;
      gl_FragColor=vec4(c*uK*1.6,.45+fr*.55);}`
});
const luxSfera = new THREE.Mesh(new THREE.SphereGeometry(.1, 40, 40), luxMat); lux.add(luxSfera);
const luxNucleo = new THREE.Mesh(new THREE.SphereGeometry(.035, 16, 16), new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 2.6, 1.9) })); lux.add(luxNucleo);
const luxAlone = new THREE.Sprite(new THREE.SpriteMaterial({ map: tAlone, color: 0xffd08a, transparent: true, opacity: .9, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
luxAlone.scale.setScalar(.55); lux.add(luxAlone);
const luxLuce = new THREE.PointLight(0xffd49a, LEGGERO ? 4 : 6, 7, 1.8); lux.add(luxLuce);
// la scia
const NS = 90, sg = new THREE.BufferGeometry(), sp = new Float32Array(NS * 3), sa = new Float32Array(NS);
for (let k = 0; k < NS; k++) sa[k] = k / NS;
sg.setAttribute('position', new THREE.BufferAttribute(sp, 3)); sg.setAttribute('aE', new THREE.BufferAttribute(sa, 1));
const scia = new THREE.Points(sg, new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, uniforms: { uPR: { value: renderer.getPixelRatio() } },
  vertexShader: 'attribute float aE;uniform float uPR;varying float vE;void main(){vE=aE;vec4 mv=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*mv;gl_PointSize=uPR*(1.-aE)*14.*(1./-mv.z);}',
  fragmentShader: 'varying float vE;void main(){vec2 d=gl_PointCoord-.5;float a=smoothstep(.5,0.,length(d));gl_FragColor=vec4(vec3(1.,.82,.5)*1.8,a*(1.-vE)*.7);}'
}));
scia.frustumCulled = false; scene.add(scia);
let sciaTesta = 0, sciaTimer = 0;
const luxVel = new THREE.Vector3();

// ---------- la musica ----------
// Due «piatti» che si passano il brano con una dissolvenza incrociata (Web Audio: le sfumature funzionano anche su iPhone).
// Si sbloccano tutti e due al tocco di «Inizia il viaggio».
const BASE_MUSICA = 'https://johannes1979i.github.io/portali-di-luce-video/musiche/';
let musicaSi = true, branoOra = -1, actx = null, master = null;
const piatti = [];
function sbloccaMusica() {
  try {
    actx = new (window.AudioContext || window.webkitAudioContext)();
    master = actx.createGain(); master.gain.value = musicaSi ? 1 : 0; master.connect(actx.destination);
    for (let k = 0; k < 2; k++) {
      const a = new Audio(); a.crossOrigin = 'anonymous'; a.loop = true; a.preload = 'auto';
      const g = actx.createGain(); g.gain.value = 0;
      actx.createMediaElementSource(a).connect(g); g.connect(master);
      piatti.push({ a, g, brano: -1 });
    }
    actx.resume();
    piatti.forEach((p, k) => { p.a.src = BASE_MUSICA + ERE[k].musica; p.brano = k; p.a.play().then(() => { if (k) p.a.pause(); }).catch(() => { }); });
  } catch (e) { actx = null; }
}
function suonaBrano(i) {
  if (!actx || i === branoOra) return;
  branoOra = i;
  const t = actx.currentTime, vol = i === 5 ? .9 : .6;
  let p = piatti.find(p => p.brano === i);
  if (!p) { p = piatti.find(q => q.g.gain.value < .01) || piatti[0]; p.a.src = BASE_MUSICA + ERE[i].musica; p.brano = i; }
  p.a.currentTime = 0; p.a.play().catch(() => { });
  p.g.gain.cancelScheduledValues(t); p.g.gain.setValueAtTime(p.g.gain.value, t); p.g.gain.linearRampToValueAtTime(vol, t + 4);
  piatti.filter(q => q !== p).forEach(q => {
    q.g.gain.cancelScheduledValues(t); q.g.gain.setValueAtTime(q.g.gain.value, t); q.g.gain.linearRampToValueAtTime(0, t + 4);
    setTimeout(() => { if (q.brano !== branoOra) q.a.pause(); }, 4300);
  });
}
$('#suono').onclick = () => { musicaSi = !musicaSi; $('#suono').textContent = musicaSi ? 'Musica: sì' : 'Musica: no';
  if (master) abbassaMusica(!!(videoAperto || vVR)); };

// ---------- il viaggio ----------
const stato = { s: 2, x: 0, tappa: -1, da: 2, a: 2, t: 0, durata: 1, modo: 'fermo', sosta: 0, pausa: false, partito: false, libero: false };
const SOSTA_FOTO = 6.5, SOSTA_ERA = 4.5;
function vaiTappa(k) {
  k = cl(k, 0, tappe.length - 1);
  const T = tappe[k];
  stato.tappa = k; stato.da = stato.s; stato.a = T.s; stato.t = 0;
  stato.durata = Math.max(2.2, Math.abs(stato.a - stato.da) / 1.95);
  stato.modo = 'viaggio'; nascondiScheda();
  if (T.tipo === 'fine') { stato.durata = 3; }
}
function arrivato() {
  const T = tappe[stato.tappa];
  stato.modo = 'sosta'; stato.sosta = 0;
  if (T.tipo === 'foto') mostraScheda(T.e);
  if (T.tipo === 'fine') { stato.modo = 'fine'; $('#fine').classList.add('su'); $('#comandi').classList.remove('su'); }
  aggiornaDove();
}
function avanti() { if (stato.libero) return riprendiGuida(0); if (stato.modo === 'fine') return; vaiTappa(stato.tappa + 1); }
function indietro() { if (stato.libero) return riprendiGuida(-1); vaiTappa(Math.max(0, stato.tappa - 1)); }
$('#avanti').onclick = avanti; $('#indietro').onclick = indietro;
$('#pausa').onclick = () => { stato.pausa = !stato.pausa; $('#pausa').textContent = stato.pausa ? '▶ Riprendi' : '❚❚ Pausa'; };
$('#guida').onclick = () => riprendiGuida(0);
const tasti = new Set();
addEventListener('keydown', ev => {
  if (ev.key === 'Escape' && videoAperto) { chiudiVideo(); return; }
  if (!stato.partito || videoAperto || ev.metaKey || ev.ctrlKey || ev.altKey) return;
  tasti.add(ev.code);
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(ev.key) && ev.target === document.body) ev.preventDefault();
  if (ev.key === ' ' && !stato.libero && ev.target === document.body) $('#pausa').click();
  if (ev.key === 'PageDown' || (!stato.libero && ev.key === 'ArrowRight')) avanti();
  if (ev.key === 'PageUp' || (!stato.libero && ev.key === 'ArrowLeft')) indietro();
  if (ev.key === 'g' || ev.key === 'G') riprendiGuida(0);
});
addEventListener('keyup', ev => tasti.delete(ev.code));
addEventListener('blur', () => tasti.clear());

// ---------- camminare da soli ----------
// Appena ci si muove la guida si ferma; «Riprendi la visita guidata» riporta Lux alla prossima foto davanti.
let ondegUltimo = 0;
function entraLibero() {
  stato.libero = true; stato.modo = 'libero'; nascondiScheda();
  stato.x = rig.position.x;
  if (!renderer.xr.isPresenting) { const e = new THREE.Euler().setFromQuaternion(camera.quaternion, 'YXZ'); occhio.yaw = e.y; occhio.pitch = e.x; }
  stato.pausa = false; $('#pausa').textContent = '❚❚ Pausa'; $('#pausa').hidden = true; $('#guida').hidden = false;
  $('#fine').classList.remove('su'); $('#comandi').classList.add('su');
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
  z = cl(z, tappe[tappe.length - 1].s, 4);
  const lim = sciogliDi(z) > .5 ? 6 : 2.45;
  x = cl(x, -lim, lim);
  for (const e of esposti) {
    if (Math.abs(e.zf - z) > 1.5) continue;
    const dx = x - e.lato * 1.75, dz = z - e.zf, d = Math.hypot(dx, dz) || 1;
    if (d < .75) { x = e.lato * 1.75 + dx / d * .75; z = e.zf + dz / d * .75; }
  }
  stato.x = x; stato.s = z;
}
const joy = { x: 0, y: 0 }, fwd = new THREE.Vector3();
function muovi(dt, vr) {
  let f = 0, l = 0, giro = 0;
  if (tasti.has('KeyW') || tasti.has('ArrowUp')) f += 1;
  if (tasti.has('KeyS') || tasti.has('ArrowDown')) f -= 1;
  if (tasti.has('KeyD')) l += 1;
  if (tasti.has('KeyA')) l -= 1;
  if (stato.libero) { if (tasti.has('ArrowLeft') || tasti.has('KeyQ')) giro += 1; if (tasti.has('ArrowRight') || tasti.has('KeyE')) giro -= 1; }
  f -= joy.y; l += joy.x;
  if (vr) { const v = levette(); f += v.f; l += v.l; }
  if (!stato.partito || videoAperto) return;
  if (giro && !vr) { occhio.yaw += giro * 1.7 * dt; occhio.ultimo = performance.now(); }
  const m = Math.hypot(f, l);
  if (m < .12) return;
  if (!stato.libero) entraLibero();
  const v = Math.min(1, m) / m * (tasti.has('ShiftLeft') || tasti.has('ShiftRight') ? 4.4 : 2.2) * dt;
  camera.getWorldDirection(fwd); fwd.y = 0; fwd.normalize();
  posiziona(stato.x + (fwd.x * f - fwd.z * l) * v, stato.s + (fwd.z * f + fwd.x * l) * v);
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
function abbassaMusica(giu) { if (master) master.gain.setTargetAtTime(giu || !musicaSi ? 0 : 1, actx.currentTime, .4); }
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
// nel visore la scena del portale scorre dentro la cornice
let vVR = null;
function videoVR(e) {
  if (vVR) { const stessa = vVR.e === e; fermaVideoVR(); if (stessa) return; }
  if (e.f.sigillo) return;
  const v = document.createElement('video'); v.crossOrigin = 'anonymous'; v.playsInline = true; v.src = `${BASE_VIDEO}asset/${e.n}/scena.mp4`;
  const t = new THREE.VideoTexture(v); t.colorSpace = THREE.SRGBColorSpace;
  const ar = e.f.ar || 1.5, va = 16 / 9;
  if (ar < va) { t.repeat.set(ar / va, 1); t.offset.set((1 - ar / va) / 2, 0); } else { t.repeat.set(1, va / ar); t.offset.set(0, (1 - va / ar) / 2); }
  e.mat.map = t; e.mat.needsUpdate = true; vVR = { e, v, t };
  stato.pausa = true; abbassaMusica(true);
  v.onended = () => fermaVideoVR(true);
  v.play().catch(() => fermaVideoVR());
}
function fermaVideoVR(riparti) {
  if (!vVR) return;
  const { e, v, t } = vVR; vVR = null;
  v.pause(); v.removeAttribute('src'); v.load(); t.dispose();
  e.mat.map = e.tex || null; e.mat.needsUpdate = true; abbassaMusica(false);
  if (riparti !== false) { stato.pausa = false; if (!stato.libero && stato.modo === 'sosta') vaiTappa(stato.tappa + 1); }
}
$('#ancora').onclick = () => { $('#fine').classList.remove('su'); $('#comandi').classList.add('su'); stato.s = 2; stato.x = 0; vaiTappa(0); };

function aggiornaDove() {
  const T = tappe[Math.max(0, stato.tappa)], i = T.i ?? ere.length - 1, p = ere[i].p;
  const n = T.tipo === 'foto' ? ` · foto ${parseInt(T.e.n, 10)} di 80` : '';
  $('#dove').innerHTML = `<b>${p.titolo}</b>${p.num}${n}`;
}
let titoloTimer = 0;
function mostraTitolo(p) {
  const t = $('#titolo'); t.querySelector('small').textContent = p.num; t.querySelector('b').textContent = p.titolo; t.querySelector('i').textContent = p.sotto;
  t.classList.add('su'); clearTimeout(titoloTimer); titoloTimer = setTimeout(() => t.classList.remove('su'), 3800);
}
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
function mostraScheda(e) {
  const f = e.f, s = f.scatto || {};
  const sc = [s.data, s.telescopio, s.camera, s.filtri, s.integrazione && 'integrazione ' + s.integrazione].filter(Boolean).join(' · ');
  $('#scheda').innerHTML = `<div class="num">Portale ${parseInt(f.n, 10)} · ${esc(ere[e.i].p.num)}</div><h2>${esc(f.nome)}</h2>
    <p class="meta">${esc(f.costellazione)} · ${esc(f.distanza)}</p><p class="part">La luce è partita ${esc(f.partenza)}</p>
    <h3>NEL CIELO</h3><p>${esc(f.scienza)}</p><h3>SULLA TERRA</h3><p>${f.sigillo ? 'Questo portale si apre leggendo il libro.' : esc(f.storia)}</p>
    ${sc ? `<div class="scatto">${esc(sc)}</div>` : ''}
    <div class="azioni">${f.sigillo ? '' : '<button class="bott" id="video" type="button">Guarda il video del portale ▸</button>'}<button class="bott" id="resta" type="button">Resta qui</button></div>`;
  $('#scheda').classList.add('su');
  const v = $('#video'); if (v) v.onclick = () => apriVideo(e);
  $('#resta').onclick = () => { stato.pausa = true; $('#pausa').textContent = '▶ Riprendi'; };
  if (renderer.xr.isPresenting) schedaVR(e);
}
function nascondiScheda() { $('#scheda').classList.remove('su'); if (cartaVR) cartaVR.visible = false; }

// cartellino nel visore
let cartaVR = null;
function schedaVR(e) {
  const f = e.f, cv = document.createElement('canvas'); cv.width = 900; cv.height = 1200; const g = cv.getContext('2d');
  g.fillStyle = '#1e140b'; g.fillRect(0, 0, 900, 1200); g.strokeStyle = '#d6ad5c'; g.lineWidth = 6; g.strokeRect(14, 14, 872, 1172);
  let y = 90; const riga = (t, font, col, lh, max = 800) => { g.font = font; g.fillStyle = col; let r = ''; for (const w of String(t).split(' ')) { if (g.measureText(r + w).width > max) { g.fillText(r, 50, y); y += lh; r = ''; } r += w + ' '; } g.fillText(r, 50, y); y += lh; };
  riga(`PORTALE ${parseInt(f.n, 10)}`, '700 26px Instrument, Arial', '#e3bd6b', 40);
  riga(f.nome, '400 54px Fraunces, Georgia', '#fbf1dc', 62); y += 6;
  riga(`${f.costellazione} · ${f.distanza}`, '400 24px Instrument, Arial', '#cdbb98', 32); y += 10;
  riga(`La luce è partita ${f.partenza}`, 'italic 400 32px Crimson, Georgia', '#ffd27a', 38); y += 16;
  riga('NEL CIELO', '700 24px Instrument, Arial', '#e3bd6b', 34); riga(f.scienza, '400 30px Crimson, Georgia', '#eee3cc', 36); y += 12;
  riga('SULLA TERRA', '700 24px Instrument, Arial', '#e3bd6b', 34); riga(f.sigillo ? 'Questo portale si apre leggendo il libro.' : f.storia, '400 30px Crimson, Georgia', '#eee3cc', 36);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace;
  if (!cartaVR) { cartaVR = new THREE.Mesh(new THREE.PlaneGeometry(.75, 1), new THREE.MeshBasicMaterial({ transparent: true })); scene.add(cartaVR); }
  cartaVR.material.map?.dispose(); cartaVR.material.map = t; cartaVR.material.needsUpdate = true; cartaVR.visible = true;
  cartaVR.position.set(e.lato * .35, 1.45, e.zf + 1.9); cartaVR.rotation.y = -e.lato * .5; cartaVR.userData.e = e;
}

// ---------- guardarsi intorno, e scegliere una foto con un clic ----------
const occhio = { yaw: 0, pitch: 0, ultimo: -10 };
let giu = null;
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
function fotoColpita(hit, vis) { if (!hit) return null; return vis.find(e => { for (let o = hit.object; o; o = o.parent) if (o === e.g) return true; return false; }) || null; }
function fotoSotto(x, y) {
  ndc.set(x / innerWidth * 2 - 1, -(y / innerHeight) * 2 + 1); ray.setFromCamera(ndc, camera); ray.far = 30;
  const vis = esposti.filter(e => e.g.visible && Math.abs(e.zf - stato.s) < 30);
  return fotoColpita(ray.intersectObjects(vis.map(e => e.g), true)[0], vis);
}
renderer.domElement.addEventListener('pointerdown', ev => { giu = { x: ev.clientX, y: ev.clientY, yaw: occhio.yaw, pitch: occhio.pitch, t: performance.now(), mosso: false }; renderer.domElement.setPointerCapture(ev.pointerId); });
renderer.domElement.addEventListener('pointermove', ev => {
  if (!giu) return;
  if (Math.hypot(ev.clientX - giu.x, ev.clientY - giu.y) > 6) giu.mosso = true;
  occhio.yaw = giu.yaw + (ev.clientX - giu.x) * .0045; occhio.pitch = cl(giu.pitch + (ev.clientY - giu.y) * .0035, -1.2, 1.45); occhio.ultimo = performance.now();
});
addEventListener('pointerup', ev => {
  const g = giu; giu = null;
  if (!g || g.mosso || performance.now() - g.t > 450 || !stato.partito || ev.target !== renderer.domElement) return;
  const e = fotoSotto(ev.clientX, ev.clientY);
  if (!e) return;
  if (stato.libero) mostraScheda(e);
  else if (stato.tappa === e.tappa && stato.modo === 'sosta') mostraScheda(e);
  else vaiTappa(e.tappa);
});
renderer.domElement.addEventListener('pointermove', ev => { if (!giu && stato.partito) renderer.domElement.style.cursor = fotoSotto(ev.clientX, ev.clientY) ? 'pointer' : ''; });

// ---------- il visore: levetta sinistra per camminare, destra per girarsi, grilletto verso il pavimento per saltare lì ----------
const VRB = VRButton.createButton(renderer, { optionalFeatures: ['local-floor', 'hand-tracking'] }); VRB.id = 'vr';
$('#vrqui').appendChild(VRB);
new MutationObserver(() => { const t = VRB.textContent; if (/ENTER VR/i.test(t)) VRB.textContent = 'Entra nel visore'; else if (/EXIT VR/i.test(t)) VRB.textContent = 'Esci dal visore'; else if (/NOT/i.test(t)) VRB.style.display = 'none'; }).observe(VRB, { childList: true, characterData: true, subtree: true });
const controllori = [], vO = new THREE.Vector3(), vD = new THREE.Vector3(), qW = new THREE.Quaternion(), vCam = new THREE.Vector3();
const anelloTP = new THREE.Mesh(new THREE.RingGeometry(.2, .28, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffd27a, transparent: true, opacity: .85, depthWrite: false, fog: false }));
anelloTP.visible = false; scene.add(anelloTP);
function mira(c) {
  c.getWorldPosition(vO); vD.set(0, 0, -1).applyQuaternion(c.getWorldQuaternion(qW));
  ray.set(vO, vD); ray.far = 20;
  const vis = esposti.filter(e => e.g.visible && Math.abs(e.zf - stato.s) < 20);
  const hit = ray.intersectObjects(vis.map(e => e.g), true)[0], e = fotoColpita(hit, vis);
  if (e) return { tipo: 'foto', e, d: hit.distance };
  if (vD.y < -.08) { const t = -vO.y / vD.y; if (t < 14) return { tipo: 'terra', p: vO.clone().addScaledVector(vD, t), d: t }; }
  return null;
}
function grilletto(c) {
  if (!stato.partito) return parti();
  const m = mira(c);
  if (m && m.tipo === 'foto') { if (cartaVR && cartaVR.visible && cartaVR.userData.e === m.e) videoVR(m.e); else schedaVR(m.e); return; }
  if (m && m.tipo === 'terra') { if (!stato.libero) entraLibero(); camera.getWorldPosition(vCam); posiziona(stato.x + m.p.x - vCam.x, stato.s + m.p.z - vCam.z); return; }
  avanti();
}
for (let k = 0; k < 2; k++) {
  const c = renderer.xr.getController(k); rig.add(c);
  const linea = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(0, 0, -1)]), new THREE.LineBasicMaterial({ color: 0xffd27a, transparent: true, opacity: .55, fog: false }));
  linea.scale.z = 3; c.add(linea); c.userData.linea = linea;
  c.addEventListener('connected', ev => { c.userData.src = ev.data; });
  c.addEventListener('disconnected', () => { c.userData.src = null; });
  c.addEventListener('selectstart', () => grilletto(c));
  c.addEventListener('squeezestart', () => { if (vVR) fermaVideoVR(); else if (!stato.libero) $('#pausa').click(); });
  controllori.push(c);
}
const premuti = {}, giroPronto = { v: true };
function levette() {
  const out = { f: 0, l: 0 }, ses = renderer.xr.getSession(); if (!ses) return out;
  for (const src of ses.inputSources) {
    const gp = src.gamepad; if (!gp) continue;
    const ax = gp.axes.length >= 4 ? [gp.axes[2], gp.axes[3]] : [gp.axes[0] || 0, gp.axes[1] || 0];
    if (src.handedness === 'left') { if (Math.abs(ax[0]) > .15) out.l += ax[0]; if (Math.abs(ax[1]) > .15) out.f -= ax[1]; }
    if (src.handedness === 'right') {
      if (giroPronto.v && Math.abs(ax[0]) > .65) { rig.rotation.y -= Math.sign(ax[0]) * Math.PI / 6; giroPronto.v = false; }
      if (Math.abs(ax[0]) < .3) giroPronto.v = true;
    }
    // A o X: riprende la visita guidata; B o Y: ferma il video
    const a = !!(gp.buttons[4] && gp.buttons[4].pressed), b = !!(gp.buttons[5] && gp.buttons[5].pressed), id = src.handedness;
    if (a && !premuti[id + 'a']) riprendiGuida(0);
    if (b && !premuti[id + 'b']) fermaVideoVR(true);
    premuti[id + 'a'] = a; premuti[id + 'b'] = b;
  }
  return out;
}
function aggiornaRaggi() {
  anelloTP.visible = false;
  controllori.forEach(c => {
    if (!c.userData.src) { c.userData.linea.visible = false; return; }
    const m = mira(c); c.userData.linea.visible = true; c.userData.linea.scale.z = m ? m.d : 3;
    if (m && m.tipo === 'terra' && !anelloTP.visible) { anelloTP.visible = true; anelloTP.position.set(m.p.x, .02, m.p.z); }
  });
}
renderer.xr.addEventListener('sessionstart', () => { camera.position.set(0, 0, 0); if (stato.modo === 'sosta' && tappe[stato.tappa].tipo === 'foto') schedaVR(tappe[stato.tappa].e); });
renderer.xr.addEventListener('sessionend', () => { camera.position.set(0, OCCHI, 0); rig.rotation.set(0, 0, 0); anelloTP.visible = false; fermaVideoVR(false); });

// ---------- ciclo ----------
const orologio = new THREE.Clock();
const PFOTO = () => camera.aspect < 1 ? -.34 : .03;   // in verticale la foto sale sopra il cartellino
let envBiblio = null, envEra = null; const envEre = [];
const vT = new THREE.Vector3(), vQ = new THREE.Vector3(), avantiV = new THREE.Vector3(), lookM = new THREE.Matrix4(), qT = new THREE.Quaternion();
const cBib = new THREE.Color(BIBLIO.nebbia), cTmp = new THREE.Color();
let luxPos = new THREE.Vector3(0, 1.7, -2);
function ciclo() {
  const dt = window.__dtFisso || Math.min(orologio.getDelta(), .1);
  TEMPO.value += dt;
  const vr = renderer.xr.isPresenting;
  // movimento lungo il sentiero
  if (stato.partito && !stato.pausa) {
    if (stato.modo === 'viaggio') {
      stato.t += dt / stato.durata;
      const k = THREE.MathUtils.smootherstep(Math.min(stato.t, 1), 0, 1);
      stato.s = lerp(stato.da, stato.a, k);
      if (stato.t >= 1) arrivato();
    } else if (stato.modo === 'sosta') {
      stato.sosta += dt;
      const T = tappe[stato.tappa];
      if (stato.sosta > (T.tipo === 'era' ? SOSTA_ERA : SOSTA_FOTO)) vaiTappa(stato.tappa + 1);
    }
  }
  muovi(dt, vr);
  if (vr) aggiornaRaggi();
  const z = stato.s;
  const T = tappe[Math.max(0, stato.tappa)];
  const prossima = T && T.tipo === 'foto' ? T.e : (tappe[stato.tappa + 1]?.e);
  const ondeg = prossima ? prossima.lato * .35 * Math.sin(Math.PI * cl((prossima.zf + DAVANTI + 9 - z) / 9, 0, 1)) : 0;
  if (!stato.libero) stato.x *= Math.pow(.3, dt);
  ondegUltimo = vr ? 0 : ondeg;
  rig.position.set(stato.libero ? stato.x : ondegUltimo + stato.x, 0, z);
  // dove guarda
  if (!vr) {
    let yawB = 0, pitchB = -.02;
    if (stato.libero) pitchB = 0;
    else if (stato.modo !== 'viaggio' && T) {
      if (T.tipo === 'foto') { const e = T.e; yawB = Math.atan2(-(e.lato * 1.75 - rig.position.x), -(e.zf - z)) ; pitchB = PFOTO(); }
      if (T.tipo === 'era') { pitchB = .36; }
    } else if (stato.modo === 'viaggio' && T && T.tipo === 'foto') {
      const w = sm(.55, 1, stato.t), e = T.e; yawB = w * Math.atan2(-(e.lato * 1.75 - rig.position.x), -(e.zf - z)); pitchB = lerp(-.02, PFOTO(), w);
    } else if (stato.modo === 'viaggio' && T && T.tipo === 'era') { pitchB = lerp(-.02, .36, sm(.5, 1, stato.t)); }
    if (!stato.libero && !giu && performance.now() - occhio.ultimo > 2500) { occhio.yaw *= Math.pow(.25, dt); occhio.pitch *= Math.pow(.25, dt); }
    const yaw = yawB + occhio.yaw, pitch = pitchB + occhio.pitch;
    camera.quaternion.slerp(qT.setFromEuler(new THREE.Euler(pitch, yaw, 0, 'YXZ')), 1 - Math.pow(.02, dt));
  }
  // la biblioteca intorno al visitatore, e quanto è sciolta
  const S = sciogliDi(z); SCIOGLI.value = S;
  const zMod = Math.round(z / BAIA) * BAIA; biblio.position.z = zMod; SPOST.value = zMod;
  biblio.visible = S < .999;
  ere.forEach(e => { e.arco.visible = S < .999 && Math.abs(e.zArco - z) < 90; });
  const iEra = eraDi(z);
  mostraEra(iEra);
  mondo.visible = S > .001;
  aggiornaCielo(S); raggiMat.uniforms.uA.value = 1 - S;
  if (globoMappa) globoMappa.offset.x = TEMPO.value * .004;
  mondo.position.set(rig.position.x, 0, z);
  const E = ERE[eraMostrata];
  if (terraMat.map) terraMat.map.offset.set(rig.position.x / 3.2, -z / 3.2);
  for (const k of ['normalMap', 'roughnessMap']) if (terraMat[k]) terraMat[k].offset.copy(terraMat.map.offset);
  // nebbia, luci e ambiente
  cTmp.set(E.nebbia); if (E.orizzonte) cTmp.lerp(E.orizzonte, .6);
  scene.fog.color.copy(cBib).lerp(cTmp, S);
  scene.fog.near = lerp(14, 40, S); scene.fog.far = lerp(70, 320, S);
  scene.background.copy(scene.fog.color);
  ambBiblio.intensity = AMB * (1 - S);
  emi.intensity = .9 * S; sole.intensity = 1.6 * S; sole.position.set(rig.position.x - 30, 40, z - 60); sole.target.position.set(rig.position.x, 0, z);
  scene.environment = S > .5 && envEra ? envEra : envBiblio;
  scene.environmentIntensity = lerp(1, .6, S);
  // luci dei lampadari: le più vicine
  luciLampadari.forEach((L, k) => { const zb = zMod + BAIA * NB / 2 - (Math.floor(NB / 2) - 1 + k + .5) * BAIA; L.position.set(0, 6.3, zb); L.intensity = (LEGGERO ? 22 : 28) * (1 - S); });
  // particelle: la polvere della biblioteca diventa braci, lucciole, neve
  const pB = BIBLIO.part, pE = E.part;
  partMat.uniforms.uCol.value.set(lerp(pB.col[0], pE.col[0], S), lerp(pB.col[1], pE.col[1], S), lerp(pB.col[2], pE.col[2], S));
  partMat.uniforms.uVel.value.set(0, lerp(pB.vel[1], pE.vel[1], S), 0);
  partMat.uniforms.uGiro.value = lerp(pB.giro, pE.giro, S); partMat.uniforms.uSize.value = lerp(pB.size, pE.size, S);
  partMat.uniforms.uLampi.value = lerp(pB.lampi, pE.lampi, S);
  camera.getWorldPosition(vT); partMat.uniforms.uCam.value.copy(vT);
  // foto: carica vicine, si illuminano in sosta, ondeggiano piano
  esposti.forEach(e => {
    const d = Math.abs(e.zf - z);
    e.g.visible = d < 120;
    if (!e.g.visible) return;
    if (d < 70) caricaFoto(e, 1000);
    const qui = stato.modo === 'sosta' && T && T.tipo === 'foto' && T.e === e;
    if (qui && !LEGGERO) caricaFoto(e, 2000);
    e.luce = lerp(e.luce ?? 0, qui ? 1 : 0, 1 - Math.pow(.15, dt));
    const k = e.mat.map ? .78 + e.luce * .5 : .04; e.mat.color.setRGB(k, k, k);
    e.alone.material.opacity = .18 + e.luce * .45;
    e.pozza.material.opacity = (.2 + e.luce * .4) * (S * .8 + .2);
    e.g.position.y = e.base + Math.sin(TEMPO.value * .6 + e.zf) * .025 * S;
  });
  // Lux: davanti al visitatore, poi accanto alla foto
  camera.getWorldDirection(avantiV);
  if (stato.libero) {
    camera.getWorldPosition(vCam); fwd.copy(avantiV); fwd.y = 0; fwd.normalize();
    vQ.copy(vCam).addScaledVector(fwd, 2.6).add(vT.set(-fwd.z * .6, 0, fwd.x * .6)); vQ.y = 1.95 + Math.sin(TEMPO.value * 1.1) * .12;
  } else if (stato.modo !== 'viaggio' && T && T.tipo === 'foto') {
    const e = T.e; vQ.set(e.lato * 1.75 - e.lato * .95, 2.55, e.zf + .55);
  } else if (stato.modo !== 'viaggio' && T && T.tipo === 'era') {
    vQ.set(.9, 3.6, ere[T.i].zArco + 1.2);
  } else {
    vQ.set(rig.position.x + .55 + Math.sin(TEMPO.value * .7) * .25, 1.95 + Math.sin(TEMPO.value * 1.1) * .12, z - 3.4);
  }
  // molla critica
  const kM = 3.6;
  luxVel.addScaledVector(vQ.sub(luxPos), kM * kM * dt).multiplyScalar(Math.exp(-2 * kM * dt));
  luxPos.addScaledVector(luxVel, dt);
  if (!stato.libero && luxPos.z > z - 2.4) { luxPos.z = z - 2.4; luxVel.z = Math.min(luxVel.z, 0); }   // mai addosso al visitatore
  if (stato.libero) { camera.getWorldPosition(vCam); const dx = luxPos.x - vCam.x, dz = luxPos.z - vCam.z, d = Math.hypot(dx, dz); if (d < 1.4) { luxPos.x = vCam.x + dx / (d || 1) * 1.4; luxPos.z = vCam.z + dz / (d || 1) * 1.4; } }
  lux.position.copy(luxPos).add(vT.set(Math.sin(TEMPO.value * 1.7) * .04, Math.sin(TEMPO.value * 2.3) * .05, 0));
  luxAlone.material.opacity = .6 + Math.sin(TEMPO.value * 2) * .1;
  sciaTimer += dt;
  if (sciaTimer > .025) {
    sciaTimer = 0; for (let k = NS - 1; k > 0; k--) { sp[k * 3] = sp[(k - 1) * 3]; sp[k * 3 + 1] = sp[(k - 1) * 3 + 1]; sp[k * 3 + 2] = sp[(k - 1) * 3 + 2]; }
    sp[0] = lux.position.x + (Math.random() - .5) * .04; sp[1] = lux.position.y + (Math.random() - .5) * .04; sp[2] = lux.position.z; sg.attributes.position.needsUpdate = true;
  }
  if (composer && !vr) { composer.passes[2].uniforms.uT.value = TEMPO.value; composer.render(); } else renderer.render(scene, camera);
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
  vaiTappa(0);
}
$('#parti').onclick = parti;
// musica: si passa al brano dell'era quando si attraversa l'arco
setInterval(() => { if (stato.partito) suonaBrano(eraDi(stato.s)); }, 500);

async function avvia() {
  await document.fonts.ready.catch(() => { });
  await Promise.all(['400 40px Fraunces', 'italic 400 40px Crimson', '700 20px Instrument'].map(f => document.fonts.load(f).catch(() => { })));
  const nLibri = costruisciBiblioteca(); scriviNomi();
  archi(); preparaEre();
  const fr = await gl.loadAsync('asset/mod/fancy_picture_frame_01/fancy_picture_frame_01.gltf');
  cornice = fr.scene; cornice.traverse(o => { if (o.isMesh && !/canvas/i.test(o.name + o.material.name)) { o.material = o.material.clone(); o.material.metalness = .9; o.material.roughness = .38; o.material.color.multiplyScalar(1.15); } });
  // il riquadro della cornice usava solo una parte dell'immagine, capovolta: lo rifaccio sulla foto intera, dritta
  cornice.traverse(o => {
    if (!o.isMesh || !/canvas/i.test(o.name + o.material.name)) return;
    const g = o.geometry; g.computeBoundingBox(); const b = g.boundingBox, p = g.attributes.position, uv = g.attributes.uv;
    for (let i = 0; i < p.count; i++) uv.setXY(i, (p.getX(i) - b.min.x) / (b.max.x - b.min.x), (p.getY(i) - b.min.y) / (b.max.y - b.min.y));
    uv.needsUpdate = true; cornice.userData.tela = [b.max.x - b.min.x, b.max.y - b.min.y];
  });
  preparaFoto();
  await arreda();
  await new Promise(r => { if (caricati >= daCaricare) r(); else manager.onLoad = r; setTimeout(r, 20000); });
  // riflessi: la biblioteca fotografata da dentro, e i panorami delle ere
  rig.position.set(0, 0, 2); mostraEra(0); SCIOGLI.value = 0; biblio.visible = true; mondo.visible = false;
  envBiblio = pmrem.fromScene(scene, .02, .1, 60).texture;
  ERE.forEach((e, i) => { const t = panoTex[i].clone(); t.mapping = THREE.EquirectangularReflectionMapping; t.repeat.x = 1; t.needsUpdate = true; envEre[i] = pmrem.fromEquirectangular(t).texture; });
  mostraEra(0); eraMostrata = -1; mostraEra(0);
  $('#stato').textContent = `${esposti.length} foto, ${nLibri.toLocaleString('it-IT')} libri.`;
  $('#parti').disabled = false; $('#parti').textContent = 'Inizia il viaggio';
  aggiornaDove();
  renderer.setAnimationLoop(ciclo);
}
avvia();
window.__viaggio = { stato, tappe, ere, esposti, vaiTappa, renderer, scene, camera, rig, ciclo, SCIOGLI, parti, LEGGERO, composer, bloom, piatti, suonaBrano, occhio, tasti, joy, posiziona, entraLibero, riprendiGuida, apriVideo, chiudiVideo, cieloVero, biblio, mira, grilletto, videoVR, fermaVideoVR };
