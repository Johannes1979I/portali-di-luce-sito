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

const $ = s => document.querySelector(s);
const Q = new URLSearchParams(location.search);
const LEGGERO = Q.has('leggero') || (!Q.has('pieno') && /OculusBrowser|Quest|Pico|Android|iPhone|iPad|Mobile/i.test(navigator.userAgent));
const OCCHI = 1.6;
const lerp = THREE.MathUtils.lerp, cl = THREE.MathUtils.clamp;
const sm = (a, b, x) => { const t = cl((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

const DATI = await (await fetch('../virtuale/dati.json')).json();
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
const parquet = sciogli(pbr('herringbone_parquet', { color: 0xc89466, roughness: .55, envMapIntensity: 1.2 }));
const oro = sciogli(new THREE.MeshStandardMaterial({ color: 0xd7a650, metalness: 1, roughness: .32, envMapIntensity: 1.4 }));
const cuoio = sciogli(pbr('brown_leather', { roughness: .85 }));
const fondoScaff = sciogli(new THREE.MeshStandardMaterial({ color: 0x1a0f07, roughness: 1 }));
const intonaco = sciogli(new THREE.MeshStandardMaterial({ map: cieloDipinto(), emissiveMap: null, roughness: .75, metalness: .15, emissive: 0x000000 }));

// la volta: un cielo dipinto, blu oltremare con stelle e costellazioni d'oro
function cieloDipinto() {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 1024; const g = c.getContext('2d');
  const gr = g.createLinearGradient(0, 0, 0, 1024); gr.addColorStop(0, '#16224a'); gr.addColorStop(.5, '#1d2c5c'); gr.addColorStop(1, '#16224a');
  g.fillStyle = gr; g.fillRect(0, 0, 1024, 1024);
  let s = 11; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let k = 0; k < 900; k++) { g.globalAlpha = .15 + r() * .25; g.fillStyle = '#f5e7c0'; g.fillRect(r() * 1024, r() * 1024, 1.5, 1.5); }
  g.globalAlpha = 1;
  const stella = (x, y, R) => { g.beginPath(); for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5 - Math.PI / 2, rr = i % 2 ? R * .42 : R; g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); } g.closePath(); g.fill(); };
  g.fillStyle = '#e8c06a'; g.strokeStyle = 'rgba(232,192,106,.45)'; g.lineWidth = 2;
  for (let k = 0; k < 14; k++) {
    const cx = r() * 1024, cy = r() * 1024, pts = []; for (let i = 0; i < 4 + Math.floor(r() * 4); i++) pts.push([cx + (r() - .5) * 220, cy + (r() - .5) * 220]);
    g.beginPath(); pts.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.stroke();
    pts.forEach(([x, y]) => stella(x, y, 5 + r() * 7));
  }
  for (let k = 0; k < 160; k++) stella(r() * 1024, r() * 1024, 2 + r() * 4);
  g.strokeStyle = '#c99a4a'; g.lineWidth = 10; g.strokeRect(0, 0, 1024, 1024);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t;
}
function box(w, h, d, mat, x, y, z, m = 1) {
  const g = uvMetri(new THREE.BoxGeometry(w, h, d), m);
  const mesh = new THREE.Mesh(g, mat); mesh.position.set(x, y, z); return mesh;
}
function costruisciBiblioteca() {
  const L = BAIA * NB, z0 = L / 2;
  // pavimento
  const pav = new THREE.Mesh(uvMetri(new THREE.PlaneGeometry(MEZZA * 2, L).rotateX(-Math.PI / 2), 2.2), parquet);
  biblio.add(pav);
  // tappeto lungo il sentiero
  const tap = box(1.9, .012, L, sciogli(new THREE.MeshStandardMaterial({ color: 0x5e1410, roughness: .95 })), 0, .006, 0, .5);
  biblio.add(tap);
  for (const lato of [-1, 1]) {
    const x = lato * MEZZA;
    // scaffali: piano terra e galleria, schienale, montanti, ripiani
    biblio.add(box(.06, 7.2, L, fondoScaff, x + lato * .02, 3.6, 0));
    for (const [y0, y1, nr] of [[0, 3.55, 6], [3.95, 7.15, 5]]) {
      if (LEGGERO && y0 > 0) continue;
      for (let r = 0; r <= nr; r++) {
        const y = y0 + .08 + r * (y1 - y0 - .1) / nr;
        biblio.add(box(.5, .045, L, legnoFine, x - lato * .24, y, 0, 1.2));
      }
      for (let b = 0; b <= NB; b++) {
        const z = z0 - b * BAIA;
        biblio.add(box(.56, y1 - y0, .5, legnoScuro, x - lato * .26, (y0 + y1) / 2, z, 1));          // lesena
        biblio.add(box(.62, .22, .62, oro, x - lato * .26, y1 - .05, z, .5));                         // capitello
      }
    }
    // cornicione e ballatoio
    biblio.add(box(.9, .3, L, legnoScuro, x - lato * .45, 3.78, 0));
    biblio.add(box(1.1, .08, L, oro, x - lato * .55, 3.95, 0, .5));
    biblio.add(box(.06, .06, L, oro, x - lato * 1.0, 4.85, 0, .5));       // corrimano
    const bal = new THREE.InstancedMesh(new THREE.CylinderGeometry(.025, .035, .85, 8), oro, Math.floor(L / .22));
    const m4 = new THREE.Matrix4();
    for (let k = 0; k < bal.count; k++) { m4.makeTranslation(x - lato * 1.0, 4.42, z0 - k * .22); bal.setMatrixAt(k, m4); }
    biblio.add(bal);
    // fascia sopra la galleria
    biblio.add(box(.4, .5, L, legnoScuro, x - lato * .2, 7.35, 0));
  }
  // volta a botte con i costoloni
  const volta = new THREE.Mesh(uvMetri(new THREE.CylinderGeometry(MEZZA, MEZZA, L, 48, 1, true, Math.PI / 2, Math.PI), 1.6), intonaco);
  volta.material.side = THREE.DoubleSide; volta.rotation.x = Math.PI / 2;
  volta.position.y = 7.6; volta.scale.set(1, 1, .62);
  volta.material.emissive.set(0x1a2450); volta.material.emissiveMap = volta.material.map; volta.material.emissiveIntensity = .9;
  for (const k of ['map']) volta.material[k].repeat.set(.25, .25);
  biblio.add(volta);
  for (let b = 0; b <= NB; b++) {
    const arco = new THREE.Mesh(new THREE.TorusGeometry(MEZZA - .05, .12, 8, 48, Math.PI), oro);
    arco.position.set(0, 7.6, z0 - b * BAIA); arco.scale.set(1, .62, 1); biblio.add(arco);
  }
  // libri: un'unica istanza per tutti, colori del cuoio antico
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
          const zFine = z0 - (b + 1) * BAIA + .32;
          while (z > zFine) {
            const sp = .025 + rnd() * .05, h = hmax * (.62 + rnd() * .36), d = .2 + rnd() * .12;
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
  // dorature dei dorsi (piccole fasce lucide sui libri)
  return LIBRI.length;
}

// lampadari, busti e luci (dai modelli CC0 di Poly Haven)
const luciLampadari = [];
async function arreda() {
  const [lamp, busto] = await Promise.all([
    gl.loadAsync('asset/mod/lantern_chandelier_01/lantern_chandelier_01.gltf'),
    LEGGERO ? null : gl.loadAsync('asset/mod/marble_bust_01/marble_bust_01.gltf')]);
  const z0 = BAIA * NB / 2;
  lamp.scene.traverse(o => { if (o.isMesh) { o.material = sciogli(o.material.clone()); if (/glass|lamp/i.test(o.material.name)) { o.material.emissive = new THREE.Color(0xffb35c); o.material.emissiveIntensity = 3.5; } } });
  for (let b = 0; b < NB; b++) {
    const l = lamp.scene.clone(); l.scale.setScalar(1.6); l.position.set(0, 7.2, z0 - (b + .5) * BAIA); biblio.add(l);
    // catena
    biblio.add(box(.03, 1.6, .03, oro, 0, 8.0, z0 - (b + .5) * BAIA, .3));
  }
  const nLuci = LEGGERO ? 2 : 3;
  for (let k = 0; k < nLuci; k++) {
    const L = new THREE.PointLight(0xffb873, LEGGERO ? 22 : 28, 18, 1.8); scene.add(L); luciLampadari.push(L);
  }
  if (busto) {
    let geo = null, mat = null;
    busto.scene.traverse(o => { if (o.isMesh) { geo = o.geometry; mat = sciogli(o.material.clone()); } });
    const n = (NB + 1) * 2, im = new THREE.InstancedMesh(geo, mat, n), ped = [];
    const m = new THREE.Matrix4(), q = new THREE.Quaternion();
    let k = 0;
    for (let b = 0; b <= NB; b++) for (const lato of [-1, 1]) {
      const z = z0 - b * BAIA, x = lato * 3.95;
      q.setFromEuler(new THREE.Euler(0, -lato * Math.PI / 2, 0));
      m.compose(new THREE.Vector3(x, 1.22, z), q, new THREE.Vector3(1.5, 1.5, 1.5)); im.setMatrixAt(k++, m);
      ped.push([x, z]);
    }
    biblio.add(im);
    const marmo = sciogli(new THREE.MeshStandardMaterial({ color: 0x9b8f80, roughness: .35, metalness: 0 }));
    ped.forEach(([x, z]) => { biblio.add(box(.5, 1.2, .5, marmo, x, .6, z, .5)); biblio.add(box(.62, .08, .62, oro, x, 1.2, z, .5)); });
  }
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
    fr.scale.set(W / .54, H / .40, 2.2);
    e.mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(.8, .8, .8) });
    fr.traverse(o => { if (o.isMesh && /canvas/i.test(o.name + o.material.name)) o.material = e.mat; });
    g.add(fr);
    const alone = new THREE.Mesh(new THREE.PlaneGeometry(W * 2.4, H * 2.4), new THREE.MeshBasicMaterial({ map: tAlone, color: 0xffc77a, transparent: true, opacity: .25, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
    alone.position.z = -.09; alone.renderOrder = -1; g.add(alone); e.alone = alone;
    // pozza di luce sul pavimento
    const pozza = new THREE.Mesh(new THREE.CircleGeometry(1.4, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: tAlone, transparent: true, opacity: .32, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
    pozza.position.set(0, -1.7, .3); g.add(pozza); e.pozza = pozza;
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
  if (master) master.gain.setTargetAtTime(musicaSi ? 1 : 0, actx.currentTime, .3); };

// ---------- il viaggio ----------
const stato = { s: 2, tappa: -1, da: 2, a: 2, t: 0, durata: 1, modo: 'fermo', sosta: 0, pausa: false, partito: false };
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
function avanti() { if (stato.modo === 'fine') return; vaiTappa(stato.modo === 'viaggio' ? stato.tappa + 1 : stato.tappa + 1); }
function indietro() { vaiTappa(Math.max(0, (stato.modo === 'viaggio' ? stato.tappa : stato.tappa) - 1)); }
$('#avanti').onclick = avanti; $('#indietro').onclick = indietro;
$('#pausa').onclick = () => { stato.pausa = !stato.pausa; $('#pausa').textContent = stato.pausa ? '▶ Riprendi' : '❚❚ Pausa'; };
addEventListener('keydown', ev => {
  if (!stato.partito) return;
  if (ev.key === ' ') { ev.preventDefault(); $('#pausa').click(); }
  if (ev.key === 'ArrowRight' || ev.key === 'PageDown') avanti();
  if (ev.key === 'ArrowLeft' || ev.key === 'PageUp') indietro();
});
$('#ancora').onclick = () => { $('#fine').classList.remove('su'); $('#comandi').classList.add('su'); stato.s = 2; vaiTappa(0); };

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
  const v = $('#video'); if (v) v.onclick = () => { stato.pausa = true; $('#pausa').textContent = '▶ Riprendi'; window.open(f.video, '_blank', 'noopener'); };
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
  cartaVR.position.set(e.lato * .35, 1.45, e.zf + 1.9); cartaVR.rotation.y = -e.lato * .5;
}

// ---------- guardarsi intorno ----------
const occhio = { yaw: 0, pitch: 0, ultimo: -10 };
let giu = null;
renderer.domElement.addEventListener('pointerdown', ev => { giu = { x: ev.clientX, y: ev.clientY, yaw: occhio.yaw, pitch: occhio.pitch }; renderer.domElement.setPointerCapture(ev.pointerId); });
renderer.domElement.addEventListener('pointermove', ev => {
  if (!giu) return; occhio.yaw = giu.yaw + (ev.clientX - giu.x) * .0045; occhio.pitch = cl(giu.pitch + (ev.clientY - giu.y) * .0035, -1, 1.1); occhio.ultimo = performance.now();
});
addEventListener('pointerup', () => { giu = null; });

// visore: grilletto avanti, presa pausa
const VRB = VRButton.createButton(renderer, { optionalFeatures: ['local-floor', 'hand-tracking'] }); VRB.id = 'vr';
$('#vrqui').appendChild(VRB);
new MutationObserver(() => { const t = VRB.textContent; if (/ENTER VR/i.test(t)) VRB.textContent = 'Entra nel visore'; else if (/EXIT VR/i.test(t)) VRB.textContent = 'Esci dal visore'; else if (/NOT/i.test(t)) VRB.style.display = 'none'; }).observe(VRB, { childList: true, characterData: true, subtree: true });
for (let k = 0; k < 2; k++) {
  const c = renderer.xr.getController(k); rig.add(c);
  c.addEventListener('selectstart', () => { if (!stato.partito) parti(); else avanti(); });
  c.addEventListener('squeezestart', () => $('#pausa').click());
}
renderer.xr.addEventListener('sessionstart', () => { camera.position.set(0, 0, 0); if (stato.modo === 'sosta' && tappe[stato.tappa].tipo === 'foto') schedaVR(tappe[stato.tappa].e); });
renderer.xr.addEventListener('sessionend', () => { camera.position.set(0, OCCHI, 0); });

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
  const z = stato.s;
  const T = tappe[Math.max(0, stato.tappa)];
  const prossima = T && T.tipo === 'foto' ? T.e : (tappe[stato.tappa + 1]?.e);
  const ondeg = prossima ? prossima.lato * .35 * Math.sin(Math.PI * cl((prossima.zf + DAVANTI + 9 - z) / 9, 0, 1)) : 0;
  rig.position.set(vr ? 0 : ondeg, 0, z);
  // dove guarda
  if (!vr) {
    let yawB = 0, pitchB = -.02;
    if (stato.modo !== 'viaggio' && T) {
      if (T.tipo === 'foto') { const e = T.e; yawB = Math.atan2(-(e.lato * 1.75 - rig.position.x), -(e.zf - z)) ; pitchB = PFOTO(); }
      if (T.tipo === 'era') { pitchB = .36; }
    } else if (stato.modo === 'viaggio' && T && T.tipo === 'foto') {
      const w = sm(.55, 1, stato.t), e = T.e; yawB = w * Math.atan2(-(e.lato * 1.75 - rig.position.x), -(e.zf - z)); pitchB = lerp(-.02, PFOTO(), w);
    } else if (stato.modo === 'viaggio' && T && T.tipo === 'era') { pitchB = lerp(-.02, .36, sm(.5, 1, stato.t)); }
    if (!giu && performance.now() - occhio.ultimo > 2500) { occhio.yaw *= Math.pow(.25, dt); occhio.pitch *= Math.pow(.25, dt); }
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
  if (stato.modo !== 'viaggio' && T && T.tipo === 'foto') {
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
  if (luxPos.z > z - 2.4) { luxPos.z = z - 2.4; luxVel.z = Math.min(luxVel.z, 0); }   // mai addosso al visitatore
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
  sbloccaMusica(); suonaBrano(0);
  vaiTappa(0);
}
$('#parti').onclick = parti;
// musica: si passa al brano dell'era quando si attraversa l'arco
setInterval(() => { if (stato.partito) suonaBrano(eraDi(stato.s)); }, 500);

async function avvia() {
  await document.fonts.ready.catch(() => { });
  await Promise.all(['400 40px Fraunces', 'italic 400 40px Crimson', '700 20px Instrument'].map(f => document.fonts.load(f).catch(() => { })));
  const nLibri = costruisciBiblioteca();
  archi(); preparaEre();
  const fr = await gl.loadAsync('asset/mod/fancy_picture_frame_01/fancy_picture_frame_01.gltf');
  cornice = fr.scene; cornice.traverse(o => { if (o.isMesh && !/canvas/i.test(o.name + o.material.name)) { o.material = o.material.clone(); o.material.metalness = .9; o.material.roughness = .38; o.material.color.multiplyScalar(1.15); } });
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
window.__viaggio = { stato, tappe, ere, esposti, vaiTappa, renderer, scene, camera, rig, ciclo, SCIOGLI, parti, LEGGERO, composer, bloom, piatti, suonaBrano };
