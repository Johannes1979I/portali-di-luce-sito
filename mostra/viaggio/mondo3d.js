// I mondi del viaggio: geometrie con la luce già calcolata (Sito/strumenti/viaggio3d) e un solo materiale per tutto.
// Nessuna lampada viva, nessuna ombra da rifare a ogni fotogramma: per questo il visore tiene il passo.
import * as THREE from 'three';

export const SCIOGLI = { value: 0 }, TEMPO = { value: 0 }, LUX = { value: new THREE.Vector3(0, 1.7, -3) }, LUXC = { value: new THREE.Vector3(1, .72, .42) };
export const NEBBIA = { value: new THREE.Vector4(.03, .014, .006, 0) }, NEBD = { value: new THREE.Vector3(.02, 0, 0) };   // colore; densità, quota
export const AMBM = { value: new THREE.Vector3(.5, .33, .2) }, AMBB = { value: new THREE.Vector3(.12, .08, .05) };
const CUBO = { value: null }, NOISET = { value: null }, SPEC = { value: 1 }, BUIO = { value: 1 }, GRIGIO = { value: 0 };
export const CONDIVISI = { uSciogli: SCIOGLI, uT: TEMPO, uLux: LUX, uLuxC: LUXC, uNeb: NEBBIA, uNebD: NEBD, uCubo: CUBO, uNoise: NOISET, uSpec: SPEC, uBuio: BUIO, uGrigio: GRIGIO, uAmbA: AMBM, uAmbB: AMBB };
export { BUIO, CUBO, SPEC, GRIGIO };
export const QUALITA = { value: 1 };   // scende se il visore fatica: si accorciano le distanze

// un rumore piccolo e ripetibile: costa una lettura, non cento operazioni
{
  const n = 256, d = new Uint8Array(n * n * 4); let s = 12345; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const ott = k => { const g = new Float32Array(k * k).map(r), o = new Float32Array(n * n); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const fx = x / n * k, fy = y / n * k, i = fx | 0, j = fy | 0; let u = fx - i, v = fy - j; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); const G = (a, b) => g[(b % k) * k + a % k]; o[y * n + x] = (G(i, j) * (1 - u) + G(i + 1, j) * u) * (1 - v) + (G(i, j + 1) * (1 - u) + G(i + 1, j + 1) * u) * v; } return o; };
  for (let c = 0; c < 4; c++) { const a = ott(4), b = ott(9), e = ott(21), f = ott(47); for (let i = 0; i < n * n; i++) d[i * 4 + c] = Math.max(0, Math.min(255, ((a[i] * .5 + b[i] * .27 + e[i] * .15 + f[i] * .08) - .5) * 1.7 * 255 + 128)); }
  const t = new THREE.DataTexture(d, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; NOISET.value = t;
}
export const GLSL_SCIOGLI = `
#ifdef SCIOLTO
  float nz(vec3 p){ vec3 a=texture2D(uNoise,p.zy*.045).rgb, b=texture2D(uNoise,p.xy*.11+.37).rgb; float n=a.r*.45+b.g*.3+texture2D(uNoise,p.xz*.05+p.y*.04).b*.25; return n*.78+(1.-clamp(p.y/12.,0.,1.))*.22; }
#endif`;
const VERT = `
attribute vec4 aA,aL,aD;
#ifdef MODULO
attribute float aZ;
#endif
varying vec2 vUv;varying vec3 vP,vN;varying vec4 vA,vL;varying vec3 vD;
#ifdef LUCE_IMMAGINE
attribute vec2 aUv1;varying vec2 vUv1;
#endif
void main(){vUv=uv;vA=aA;vL=aL;vD=aD.xyz;vec4 w=vec4(position,1.);vec3 n=normal;
#ifdef USE_INSTANCING
  w=instanceMatrix*w; mat3 im=mat3(instanceMatrix); n=im*(n/vec3(dot(im[0],im[0]),dot(im[1],im[1]),dot(im[2],im[2])));
#endif
  w=modelMatrix*w; n=mat3(modelMatrix)*n;
#ifdef MODULO
  w.z+=aZ;
#endif
#ifdef LUCE_IMMAGINE
  vUv1=aUv1;
#endif
  vP=w.xyz;vN=n;gl_Position=projectionMatrix*viewMatrix*w;}`;
const FRAG = `
uniform float uSciogli,uT,uSpec,uBuio,uGrigio,uLmax;uniform vec3 uLux,uLuxC,uNebD,uAmbA,uAmbB;uniform vec4 uNeb;uniform samplerCube uCubo;uniform sampler2D uNoise;
#ifdef STRATI
uniform sampler2DArray tD,tN;
#else
uniform sampler2D tD,tN;
#endif
#ifdef LUCE_IMMAGINE
uniform sampler2D tL;varying vec2 vUv1;
#endif
varying vec2 vUv;varying vec3 vP,vN;varying vec4 vA,vL;varying vec3 vD;
${GLSL_SCIOGLI}
vec3 riflesso(vec3 P,vec3 R,float lod){
  // la sala è una scatola che si ripete ogni 18 m: il riflesso viene dal punto giusto della stanza
  float z=mod(P.z-uZ0+9.,18.)-9.;vec3 p=vec3(P.x,P.y,z);vec3 a=(vec3(5.,11.5,16.)-p)/R,b=(vec3(-5.,-.05,-16.)-p)/R;vec3 m=max(a,b);float t=min(min(m.x,m.y),m.z);
  vec3 q=p+R*t-vec3(0.,2.6,0.);vec3 c=textureLod(uCubo,q,lod).rgb;
#ifdef PIENO
  float k=smoothstep(6.,9.,abs(z));if(k>0.){vec3 p2=p-vec3(0.,0.,sign(z)*18.);vec3 q2=vec3(p.x,p.y,-z*.0+p2.z)+R*t-vec3(0.,2.6,0.);c=mix(c,textureLod(uCubo,q2,lod).rgb,k*.5);}
#endif
  return c;}
void main(){
#ifdef SCIOLTO
  float n0=nz(vP),so=uSciogli*1.14-.07;if(n0<so)discard;float bordo=1.-smoothstep(0.,.02,n0-so);
#endif
#ifdef STRATI
  vec3 u3=vec3(vUv,floor(vA.x+.5));vec4 d=texture(tD,u3);vec3 nr=texture(tN,u3).rgb;
#else
  vec4 d=texture2D(tD,vUv);vec3 nr=texture2D(tN,vUv).rgb;
#endif
#ifdef LIBRI
  if(vA.x>.5){d.rgb=vec3(.52,.43,.29)*(.8+.4*fract(vUv.x*173.));nr=vec3(.5,.5,.9);}
#endif
  vec3 V=cameraPosition-vP;float dist=length(V);V/=dist;vec3 Ng=normalize(vN);
#ifdef DOPPIA
  if(!gl_FrontFacing)Ng=-Ng;
#endif
  vec3 dp1=dFdx(vP),dp2=dFdy(vP);vec2 du1=dFdx(vUv),du2=dFdy(vUv);vec3 p2=cross(dp2,Ng),p1=cross(Ng,dp1);vec3 Tg=p2*du1.x+p1*du2.x,Bg=p2*du1.y+p1*du2.y;float iv=inversesqrt(max(max(dot(Tg,Tg),dot(Bg,Bg)),1e-20));
  vec2 nxy=(nr.xy*2.-1.)*FORZA;vec3 N=normalize(Tg*iv*nxy.x+Bg*iv*nxy.y+Ng*sqrt(max(.1,1.-dot(nxy,nxy))));
  float metal=vA.z/255.,ruv=clamp(nr.b*vA.w/127.,.06,1.),emis=vA.y/25.;
#ifdef MOBILE
  vec3 E=(mix(uAmbB,uAmbA,N.y*.5+.5))*(.35+.65*vL.a);vec3 D=vec3(0.,.4,0.);float ao=vL.a;
#else
  #ifdef LUCE_IMMAGINE
  vec3 E=texture2D(tL,vUv1).rgb;E*=E*uLmax;float ao=1.;
  #else
  vec3 E=vL.rgb*vL.rgb*uLmax;float ao=vL.a;
  #endif
  vec3 D=vD;
#endif
  float k=min(length(D),1.);float a0=max(dot(Ng,D),0.),a1=max(dot(N,D),0.);E*=clamp((1.-k*.8+a1)/(1.-k*.8+a0),.25,1.9);
  vec3 alb=d.rgb;vec3 F0=mix(vec3(.04),alb,metal);float nv=max(dot(N,V),0.);
  vec4 r=ruv*vec4(-1.,-.0275,-.572,.022)+vec4(1.,.0425,1.04,-.04);float a4=min(r.x*r.x,exp2(-9.28*nv))*r.x+r.y;vec2 AB=vec2(-1.04,1.04)*a4+r.zw;vec3 F=F0*AB.x+AB.y;
  float lE=dot(E,vec3(.3,.59,.11));
  vec3 env=riflesso(vP,reflect(-V,N),ruv*5.5)*uSpec*mix(.3,1.,clamp(lE*2.5,0.,1.))*mix(ao,1.,.4);
  vec3 H=normalize(V+D/max(k,.001));float pw=2./max(ruv*ruv*ruv*ruv,.0012)-1.;float sp=k*k*(pw+2.)*.125*pow(max(dot(N,H),0.),pw);
  vec3 c=alb*(1.-metal)*E+F*(env+E*min(sp,24.)*.55);
  // Lux, la sola luce che si muove
  vec3 l=uLux-vP;float q=dot(l,l);float att=max(0.,1.-q/49.);att=att*att/(q+.25);l*=inversesqrt(q+1e-4);float nl=max(dot(N,l),0.);c+=uLuxC*att*(alb*(1.-metal)*nl+F*pow(max(dot(N,normalize(V+l)),0.),mix(160.,10.,ruv))*mix(3.,.4,ruv));
  c=mix(c,vec3(dot(c,vec3(.3,.59,.11)))*vec3(.92,.97,1.06),uGrigio)*uBuio;
#ifdef STRATI
  c+=alb*emis*vec3(1.,.66,.34);
#else
  c+=alb*emis;
#endif
  float f=1.-exp(-dist*uNebD.x);c=mix(c,uNeb.rgb,f);
#ifdef SCIOLTO
  c=mix(c,vec3(2.6,1.15,.34),bordo);
#endif
  gl_FragColor=vec4(c,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
export const Z0 = { value: 0 };
export function materiale(def, uni = {}, opz = {}) {
  const fai = sciolto => new THREE.ShaderMaterial({
    defines: { FORZA: '1.', ...def, ...(sciolto ? { SCIOLTO: 1 } : {}) }, uniforms: { ...CONDIVISI, uZ0: Z0, uLmax: { value: 6 }, ...uni },
    vertexShader: VERT, fragmentShader: 'uniform float uZ0;\n' + FRAG, fog: false, ...opz });
  return [fai(false), fai(true)];
}

// ---------- caricamento ----------
// la rete può cadere a metà: si riprova prima di arrendersi
export async function prendi(url) {
  for (let k = 0; ; k++) {
    try { const r = await fetch(url); if (r.ok) { await r.clone().blob(); return r; } if (r.status === 404 || k > 2) throw new Error(url); } catch (e) { if (k > 2 || e.message === url) throw e; }
    await new Promise(f => setTimeout(f, 500 * (k + 1)));
  }
}
async function immagine(url) { const r = await prendi(url); return createImageBitmap(await r.blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }); }
export async function trama(url, o = {}) {
  const b = await immagine(url), t = new THREE.Texture(b); t.flipY = false; t.wrapS = t.wrapT = o.ripeti ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping; t.anisotropy = o.aniso || 4; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; if (o.srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t;
}
// una colonna di immagini quadrate diventa una pila di strati
export async function pila(url, o = {}) {
  const b = await immagine(url), n = b.width, k = b.height / n, m = o.lato || n, c = document.createElement('canvas'); c.width = m; c.height = m * k;
  const g = c.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high'; g.drawImage(b, 0, 0, m, m * k); const d = g.getImageData(0, 0, m, m * k).data; b.close();
  const t = new THREE.DataArrayTexture(new Uint8Array(d.buffer), m, m, k); t.format = THREE.RGBAFormat; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = o.aniso || 4; if (o.srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t;
}
export async function mondo(nome, v = '') {
  const [j, b] = await Promise.all([prendi(`asset/mondi/${nome}.json${v}`).then(r => r.json()), prendi(`asset/mondi/${nome}.bin${v}`).then(r => r.arrayBuffer())]);
  const G = {};
  for (const [k, e] of Object.entries(j.gruppi)) {
    const g = new THREE.BufferGeometry(), A = (T, o, n, norm) => new THREE.BufferAttribute(new T(b, o, e.v * n), n, norm);
    g.setAttribute('position', A(Float32Array, e.o.P, 3)); g.setAttribute('uv', A(Float32Array, e.o.UV, 2)); g.setAttribute('normal', A(Int8Array, e.o.N, 4, true)); g.setAttribute('aA', A(Uint8Array, e.o.A, 4)); g.setAttribute('aL', A(Uint8Array, e.o.L, 4, true)); g.setAttribute('aD', A(Int8Array, e.o.D, 4, true));
    g.setIndex(new THREE.BufferAttribute(e.g ? new Uint32Array(b, e.o.I, e.i) : new Uint16Array(b, e.o.I, e.i), 1)); G[k] = g;
  }
  return { ...j, G };
}

// ---------- la biblioteca ----------
export class Biblioteca {
  constructor(scena, LEGGERO) { this.g = new THREE.Group(); scena.add(this.g); this.leggero = LEGGERO; this.pezzi = []; this.PER = 18; this.max = LEGGERO ? 4 : 6; }
  async carica(z0) {
    Z0.value = z0; const L = this.leggero, D = 'asset/mondi/', an = L ? 4 : 12, X = L ? '2' : '';
    const [m, sd, sn, ad, an_, ld, ln, pd, pn, pl, td, tn] = await Promise.all([mondo('biblioteca'), pila(D + 'strati_d.jpg', { srgb: 1, lato: L ? 512 : 0, aniso: an }), pila(D + 'strati_n.jpg', { lato: L ? 512 : 0, aniso: an }),
      trama(`${D}arredi_d${X}.webp`, { srgb: 1, aniso: an }), trama(`${D}arredi_n${X}.jpg`, { aniso: an }), trama(D + 'libri_d.jpg', { srgb: 1, aniso: an }), trama(D + 'libri_n.jpg', { aniso: an }),
      trama(D + 'pavimento_d.webp', { srgb: 1, ripeti: 1, aniso: an }), trama(D + 'pavimento_n.jpg', { ripeti: 1, aniso: an }), trama(D + 'pavimento_luce.webp', { ripeti: 1 }), trama(D + 'tappeto_d.webp', { srgb: 1, ripeti: 1, aniso: an }), trama(D + 'tappeto_n.jpg', { ripeti: 1, aniso: an })]);
    const P = L ? {} : { PIENO: 1 }; pl.generateMipmaps = false; pl.minFilter = THREE.LinearFilter; pl.wrapS = THREE.ClampToEdgeWrapping;
    const M = { strati: materiale({ ...P, MODULO: 1, STRATI: 1 }, { tD: { value: sd }, tN: { value: sn } }), arredi: materiale({ ...P, MODULO: 1 }, { tD: { value: ad }, tN: { value: an_ } }), libri: materiale({ ...P, MODULO: 1, LIBRI: 1 }, { tD: { value: ld }, tN: { value: ln } }),
      pavimento: materiale({ ...P, MODULO: 1, LUCE_IMMAGINE: 1 }, { tD: { value: pd }, tN: { value: pn }, tL: { value: pl } }), tappeto: materiale({ ...P, MODULO: 1, LUCE_IMMAGINE: 1 }, { tD: { value: td }, tN: { value: tn }, tL: { value: pl } }) };
    this.trame = { sd, sn, ad, an_ }; this.mat = M; this.lampade = m.lampade;
    for (const [k, g] of Object.entries(m.G)) {
      const [, nome, l_, me_] = k.match(/^(\D+)(\d)([ab]?)$/), liv = +l_;
      if (nome === 'vetro') { this.vetro(g); continue; }
      if (nome === 'pavimento' || nome === 'tappeto') { const p = g.attributes.position, u = new Float32Array(p.count * 2); for (let i = 0; i < p.count; i++) { u[i * 2] = (p.getX(i) + 5) / 10; u[i * 2 + 1] = (p.getZ(i) + 9) / 18; } g.setAttribute('aUv1', new THREE.BufferAttribute(u, 2)); }
      this.pezzo(g, M[nome], liv, 0, me_ ? (me_ === 'a' ? 4.5 : -4.5) : 0);
    }
    return this;
  }
  // liv 0: sempre; 1: solo vicino; 2: solo lontano
  pezzo(g, mats, liv, ordine = 0, dz = 0) {
    const ig = new THREE.InstancedBufferGeometry(); ig.index = g.index; for (const a in g.attributes) ig.setAttribute(a, g.attributes[a]);
    const z = new THREE.InstancedBufferAttribute(new Float32Array(this.max + 1), 1); z.setUsage(THREE.DynamicDrawUsage); ig.setAttribute('aZ', z); ig.instanceCount = 0;
    const me = new THREE.Mesh(ig, mats[0]); me.frustumCulled = false; me.renderOrder = ordine; me.matrixAutoUpdate = false; this.g.add(me); this.pezzi.push({ me, mats, liv, z, ig, dz }); return me;
  }
  vetro(g) {
    const f = s => new THREE.ShaderMaterial({ defines: { MODULO: 1, ...(s ? { SCIOLTO: 1 } : {}) }, uniforms: { ...CONDIVISI, uZ0: Z0 }, vertexShader: VERT, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false,
      fragmentShader: `uniform float uSciogli,uBuio;uniform samplerCube uCubo;uniform sampler2D uNoise;varying vec3 vP,vN;${GLSL_SCIOGLI}
      void main(){
      #ifdef SCIOLTO
        if(nz(vP)<uSciogli*1.14-.07)discard;
      #endif
        vec3 V=normalize(cameraPosition-vP),N=normalize(vN);if(dot(N,V)<0.)N=-N;float f=.03+.5*pow(1.-dot(N,V),4.);vec3 R=reflect(-V,N);gl_FragColor=vec4((textureLod(uCubo,R,2.).rgb*f+vec3(.010,.016,.030))*uBuio,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` });
    this.pezzo(g, [f(0), f(1)], 0, 3);
  }
  // quali moduli servono, dal più vicino: dietro le spalle quasi niente
  aggiorna(z, dirZ, S) {
    this.g.visible = S < .999; if (!this.g.visible) return;
    const P = this.PER, k0 = Math.round((z - Z0.value) / P), v = [];
    for (let k = k0 - 4; k <= k0 + 4; k++) {
      const c = Z0.value + k * P, d = Math.abs(c - z); if (d > P * (this.max - .9)) continue;
      const dentro = d < 9.6; if (!dentro && Math.sign(c - z) !== Math.sign(dirZ) && Math.abs(dirZ) > .62) continue;
      v.push([c, d]);
    }
    v.sort((a, b) => a[1] - b[1]); const sc = S > .001 ? 1 : 0, vi = this.vicino ?? 1, d1 = (this.leggero ? 6.9 : 24) * vi, d2 = (this.leggero ? 15 : 60) * vi;
    for (const p of this.pezzi) {
      let n = 0; for (const [c, d] of v) {
        if (n > this.max) break;
        if (p.dz) { const q = c + p.dz, e = Math.abs(q - z), l = e < d1 ? 1 : e < d2 ? 2 : 3; if (p.liv !== l || (e > 5.2 && Math.sign(q - z) !== Math.sign(dirZ) && Math.abs(dirZ) > .62)) continue; }
        p.z.array[n++] = c;
      }
      p.z.needsUpdate = true; p.ig.instanceCount = n; p.me.visible = n > 0; if (p.me.material !== p.mats[sc]) p.me.material = p.mats[sc];
    }
  }
}

// ---------- le ere ----------
// piante, rocce e arredi ripetuti: pieni da vicino, leggeri da lontano; la luce di ogni copia è già misurata
const VERT_P = `
attribute vec4 aA,aL;attribute vec4 iP;attribute vec4 iQ;uniform float uT;varying vec2 vUv;varying vec3 vP,vN,vF;varying float vAo;varying vec2 vM;varying float vE;
void main(){vUv=uv;vAo=aL.a;vM=vec2(aA.z/255.,aA.w/127.);vE=aA.y/25.;float c=cos(iP.w),s=sin(iP.w);mat3 R=mat3(c,0.,-s,0.,1.,0.,s,0.,c);vec3 p=R*(position*iQ.x);
  if(aA.x>.5){float h=max(p.y,0.);float w=sin(uT*1.3+iP.x*.7+iP.z*.5+p.y*.35)+.5*sin(uT*2.7+iP.x*1.9+p.x);p.xz+=vec2(.6,.4)*w*.012*h*min(1.,1.2/iQ.x+.4);}
  vP=p+iP.xyz;vN=R*normal;vF=iQ.yzw;gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.);}`;
const FRAG_P = `
uniform float uT,uBuio;uniform vec3 uLux,uLuxC,uNebD,uSole,uSolC,uAlto,uBasso,uNebS;uniform vec4 uNeb;uniform sampler2D tD,tN;varying vec2 vUv;varying vec3 vP,vN,vF;varying float vAo;varying vec2 vM;varying float vE;
void main(){vec4 d=texture2D(tD,vUv);
#ifdef TAGLIO
  float a=d.a; a=(a-.42)/max(fwidth(a),.0001)+.5; if(a<.08)discard;
#else
  float a=1.;
#endif
  vec3 nr=texture2D(tN,vUv).rgb,V=cameraPosition-vP;float dist=length(V);V/=dist;vec3 Ng=normalize(vN);
  vec3 dp1=dFdx(vP),dp2=dFdy(vP);vec2 du1=dFdx(vUv),du2=dFdy(vUv);vec3 p2=cross(dp2,Ng),p1=cross(Ng,dp1);vec3 T=p2*du1.x+p1*du2.x,B=p2*du1.y+p1*du2.y;float iv=inversesqrt(max(max(dot(T,T),dot(B,B)),1e-20));vec2 n2=nr.xy*2.-1.;
  vec3 N=normalize(T*iv*n2.x+B*iv*n2.y+Ng*sqrt(max(.1,1.-dot(n2,n2))));
  float ruv=clamp(nr.b*vM.y,.08,1.);vec3 alb=d.rgb;
  vec3 E=mix(uBasso,uAlto,N.y*.5+.5)*vAo+uSolC*(
#ifdef FOGLIE
    .55+.9*clamp(dot(N,uSole)*.6+.4,0.,1.)+.55*pow(max(dot(-V,uSole),0.),3.)
#else
    max(dot(N,uSole),0.)
#endif
  )*mix(vAo,1.,.45)+vF*(.45+.55*max(0.,1.-abs(N.y-.2)))*mix(vAo,1.,.4);
  vec3 F=mix(vec3(.04),alb,vM.x);vec3 H=normalize(V+uSole);float pw=2./max(ruv*ruv*ruv*ruv,.002)-1.;vec3 R=reflect(-V,N);
  vec3 c=alb*(1.-vM.x*.8)*E+F*(uSolC*(pw+2.)*.12*pow(max(dot(N,H),0.),pw)*vAo+mix(uBasso,uAlto,R.y*.5+.5)*vAo+vF*.6);
  vec3 l=uLux-vP;float q=dot(l,l),at=max(0.,1.-q/49.);at=at*at/(q+.25);l*=inversesqrt(q+1e-4);c+=uLuxC*at*alb*max(dot(N,l),0.);
  c*=uBuio;c+=alb*vE*vec3(1.,.66,.34);
  float f=(1.-exp(-dist*uNebD.x))*exp(-max(vP.y,0.)*uNebD.y);float ve=pow(max(dot(-V,uSole),0.),6.);c=mix(c,uNeb.rgb+uNebS*ve,f);
  gl_FragColor=vec4(c,clamp(a,0.,1.));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
const FRAG_T = `
uniform float uT,uBuio,uLmax,uMx,uBordo;uniform vec2 uZ;uniform vec3 uLux,uLuxC,uNebD,uSole,uSolC,uNebS,uMedia;uniform vec4 uNeb;uniform sampler2D tA,tAn,tB,tBn,tL,uNoise;varying vec3 vP,vN;
void main(){vec3 V=cameraPosition-vP;float dist=length(V);V/=dist;vec3 Ng=normalize(vN);vec2 p=vP.xz;
  vec4 m=texture2D(uNoise,p*.021),m2=texture2D(uNoise,p*.13+.4);
  float w=smoothstep(uBordo-.35,uBordo+.35,abs(vP.x)+(m2.r-.5)*1.5+(m.g-.5)*.9);
  vec2 ua=p/2.6,ub=p/3.1+m.rg*.35;vec3 a=texture2D(tA,ua).rgb,b=texture2D(tB,ub).rgb;vec3 na=texture2D(tAn,ua).rgb,nb=texture2D(tBn,ub).rgb;
#ifdef PIENO
  vec2 uc=p.yx/7.3+.3;b=mix(b,texture2D(tB,uc).rgb,smoothstep(.35,.65,m.b)*.6);
#endif
  float h=dot(a-b,vec3(.6));w=clamp(w+h*(1.-abs(w*2.-1.)),0.,1.);vec3 alb=mix(a,b,w)*(.72+.56*m.r)*(.86+.28*m2.g),nr=mix(na,nb,w);
  vec2 n2=(nr.xy*2.-1.)*1.2;vec3 N=normalize(vec3(Ng.x+n2.x,Ng.y,Ng.z-n2.y));
#ifdef NEVE
  float ruv=clamp(nr.b,.55,1.);
#else
  float ruv=clamp(nr.b,.2,1.);
#endif

  vec2 ul=vec2(vP.x/(2.*uMx)+.5,(uZ.x-vP.z)/(uZ.x-uZ.y));vec3 E=texture2D(tL,ul).rgb;E*=E*uLmax;float fu=smoothstep(uMx*.8,uMx*.98,abs(vP.x));E=mix(E,uMedia,max(fu,.16));
  E*=clamp((max(dot(N,uSole),0.)+.5)/(max(dot(Ng,uSole),0.)+.5),.4,1.7);
  vec3 H=normalize(V+uSole);float pw=2./max(ruv*ruv*ruv*ruv,.004)-1.;vec3 c=alb*E+uSolC*.04*(pw+2.)*.12*pow(max(dot(N,H),0.),pw)*min(dot(E,vec3(.6)),1.);
#ifdef NEVE
vec2 g=floor(p*70.)+floor(V.xz*9.);float sc=step(.9965,fract(sin(dot(g,vec2(12.9898,78.233)))*43758.5453))*smoothstep(11.,2.,dist)*smoothstep(0.,1.,length(fract(p*70.)-.5)<.42?1.:0.);c+=vec3(.8,.9,1.2)*sc*E*2.2;c+=vec3(.03,.05,.09)*alb;
#endif
  vec3 l=uLux-vP;float q=dot(l,l),at=max(0.,1.-q/49.);at=at*at/(q+.25);l*=inversesqrt(q+1e-4);c+=uLuxC*at*alb*max(dot(N,l),0.);
  c*=uBuio;float f=(1.-exp(-dist*uNebD.x))*exp(-max(vP.y,0.)*uNebD.y);float ve=pow(max(dot(-V,uSole),0.),6.);c=mix(c,uNeb.rgb+uNebS*ve,f);
  gl_FragColor=vec4(c,1.-smoothstep(55.,112.,dist));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
const FRAG_A = `
uniform float uT,uBuio;uniform vec3 uNebD,uSole,uSolC,uNebS,uLux,uLuxC;uniform vec4 uNeb;uniform sampler2D uNoise,tP;varying vec3 vP,vN;
void main(){vec3 V=cameraPosition-vP;float dist=length(V);V/=dist;vec2 p=vP.xz;vec2 a=texture2D(uNoise,p*.06+uT*.006).rg+texture2D(uNoise,p*.17-uT*.011).ba-1.;vec3 N=normalize(vec3(a.x*.16,1.,a.y*.16));
  vec3 R=reflect(-V,N);R.y=abs(R.y)+.02;float u=atan(R.x,-R.z)/6.2831853+.5,v=.5+R.y/length(R.xz)/3.14159;vec3 r=textureLod(tP,vec2(u,min(v,.97)),1.5).rgb;r*=r*1.1+.1;
  float F=.03+.97*pow(1.-max(dot(N,V),0.),5.);vec3 c=mix(vec3(.010,.016,.018),r,clamp(F+.16,0.,1.));vec3 H=normalize(V+uSole);c+=uSolC*pow(max(dot(N,H),0.),220.)*3.;vec3 l=uLux-vP;float q=dot(l,l);c+=uLuxC*pow(max(dot(N,normalize(normalize(l)+V)),0.),200.)*6./(1.+q);
  c*=uBuio;float f=(1.-exp(-dist*uNebD.x))*exp(-max(vP.y,0.)*uNebD.y);c=mix(c,uNeb.rgb,f);gl_FragColor=vec4(c,.96*(1.-smoothstep(55.,110.,dist)));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
const VERT_T = 'varying vec3 vP,vN;void main(){vP=(modelMatrix*vec4(position,1.)).xyz;vN=normal;gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.);}';
let pietre = null;
export class Era {
  constructor(scena, i, LEGGERO) { this.i = i; this.leggero = LEGGERO; this.g = new THREE.Group(); this.g.visible = false; scena.add(this.g); this.prot = []; this.moduli = []; this.pronta = false; }
  async carica(pano, renderer) {
    const D = 'asset/mondi/', n = this.i + 1, L = this.leggero, X = L ? '2' : '', an = L ? 3 : 10, lu = L ? 512 : 0;
    pietre = pietre || Promise.all([pila(D + 'pietre_d.jpg', { srgb: 1, lato: lu, aniso: an }), pila(D + 'pietre_n.jpg', { lato: lu, aniso: an })]);
    const [m, ad, an_, ta, tan, tb, tbn, tl, pi] = await Promise.all([mondo('era' + n), trama(`${D}era${n}_d${X}.webp`, { srgb: 1, aniso: an }), trama(`${D}era${n}_n${X}.jpg`, { aniso: an }), trama(`${D}terra${n}a_d.webp`, { srgb: 1, ripeti: 1, aniso: an }), trama(`${D}terra${n}a_n.jpg`, { ripeti: 1, aniso: an }), trama(`${D}terra${n}b_d.webp`, { srgb: 1, ripeti: 1, aniso: an }), trama(`${D}terra${n}b_n.jpg`, { ripeti: 1, aniso: an }), trama(`${D}era${n}_luce.webp`), pietre]);
    tl.generateMipmaps = false; tl.minFilter = THREE.LinearFilter; this.m = m; const v3 = a => ({ value: new THREE.Vector3(...a) }), so = new THREE.Vector3(...m.sole).normalize();
    const U = this.U = { ...CONDIVISI, uSole: { value: so }, uSolC: v3(m.solc), uAlto: v3(m.alto), uBasso: v3(m.basso), uNebS: v3([0, 0, 0]) }; const P = L ? {} : { PIENO: 1 };
    const agg = (g, mat, o) => { const me = new THREE.Mesh(g, mat); me.frustumCulled = false; me.matrixAutoUpdate = false; me.renderOrder = o; this.g.add(me); return me; };
    this.terra = agg(m.G.terreno0, new THREE.ShaderMaterial({ defines: { ...P, ...(n > 4 ? { NEVE: 1 } : {}) }, uniforms: { ...U, uLmax: { value: m.lmax }, uMx: { value: m.mx }, uZ: { value: new THREE.Vector2(m.z0, m.z1) }, uMedia: v3(m.media), uBordo: { value: [2.6, 2.3, 4.4, 5.6, 3.3, 2.3][this.i] }, tA: { value: ta }, tAn: { value: tan }, tB: { value: tb }, tBn: { value: tbn }, tL: { value: tl } }, vertexShader: VERT_T, fragmentShader: FRAG_T, transparent: true, polygonOffset: true, polygonOffsetFactor: 2, polygonOffsetUnits: 12 }), -1);
    if (m.acqua != null) { const g = new THREE.PlaneGeometry(240, m.z0 - m.z1, 1, 1).rotateX(-Math.PI / 2); g.translate(0, m.acqua, (m.z0 + m.z1) / 2); agg(g, new THREE.ShaderMaterial({ uniforms: { ...U, tP: { value: pano } }, vertexShader: VERT_T, fragmentShader: FRAG_A, transparent: true, depthWrite: true }), -1.2); }
    const uP = { ...U, tD: { value: ad }, tN: { value: an_ } }, matP = f => new THREE.ShaderMaterial({ defines: f ? { TAGLIO: 1, FOGLIE: 1 } : {}, uniforms: uP, vertexShader: VERT_P, fragmentShader: FRAG_P, side: f ? THREE.DoubleSide : THREE.FrontSide, alphaToCoverage: !!f }), M = [matP(0), matP(1)];
    for (const [k, a] of Object.entries(m.ist)) {
      const f = /felce|arborea|conifera|acacia|arbusto|erba|cipresso|ulivo|abete/.test(k) ? 1 : 0, c = a.length; if (!c) continue;
      const tutto = new Float32Array(a.flat()), r = { k, c, tutto, l: [], f, lim: /erba|felce/.test(k) ? (L ? 20 : 38) : 130, vic: /erba/.test(k) ? 9 : /tempio|torre|cortina/.test(k) ? 34 : /abete|conifera|cipresso|ulivo|acacia/.test(k) ? (L ? 13 : 30) : (L ? 9 : 22) };
      for (const liv of [1, 2]) { const g = m.G[`p_${k}${liv}`], ig = new THREE.InstancedBufferGeometry(); ig.index = g.index; for (const q in g.attributes) ig.setAttribute(q, g.attributes[q]); const b = new THREE.InstancedInterleavedBuffer(new Float32Array(c * 8), 8); b.setUsage(THREE.DynamicDrawUsage); ig.setAttribute('iP', new THREE.InterleavedBufferAttribute(b, 4, 0)); ig.setAttribute('iQ', new THREE.InterleavedBufferAttribute(b, 4, 4)); ig.instanceCount = 0; r.l.push({ ig, b, me: agg(ig, M[f], f ? .5 : 0) }); }
      this.prot.push(r);
    }
    const MS = materiale({ ...P, MODULO: 1, STRATI: 1 }, { tD: { value: pi[0] }, tN: { value: pi[1] } });
    for (const k of ['pietre0', 'pietre1']) if (m.G[k]) { const g = m.G[k], ig = new THREE.InstancedBufferGeometry(); ig.index = g.index; for (const q in g.attributes) ig.setAttribute(q, g.attributes[q]); const z = new THREE.InstancedBufferAttribute(new Float32Array(9), 1); ig.setAttribute('aZ', z); ig.instanceCount = 0; this.moduli.push({ ig, z, me: agg(ig, MS[0], 0), liv: +k.slice(-1) }); }
    this.fuochi = []; for (let z = Math.round((m.z0 - m.centro) / 18); m.centro + z * 18 > m.z1; z--) if (!m.limite || m.centro + z * 18 > m.limite) for (const f of m.fuochi) this.fuochi.push([f[0], f[1], f[2] + m.centro + z * 18, f[3]]);
    for (const l of m.lampioni) this.fuochi.push([l[0], l[1], l[2], -.5]); if (m.ist.lanterna) for (const l of m.ist.lanterna) this.fuochi.push([l[0], l[1] + .3, l[2], -.3]);
    if (m.casa) { this.casa = new Casa(this, m, materiale({ ...P, STRATI: 1 }, { tD: { value: pi[0] }, tN: { value: pi[1] } })[0]); this.fuochi.push(...m.lucine); }
    this.trame = [ad, an_, ta, tan, tb, tbn, tl]; if (renderer) for (const t of this.trame) { renderer.initTexture(t); await new Promise(r => setTimeout(r, 30)); }
    this.ult = 1e9; this.pronta = true; return this;
  }
  // sceglie le copie intorno al visitatore; si rifà solo ogni due metri o quando ci si gira
  aggiorna(z, dir, S, fin) {
    const v = this.pronta && S > .001; this.g.visible = v; if (!v) return;
    const ang = Math.atan2(dir.x, -dir.z); if (Math.abs(z - this.ult) < 1.5 && Math.abs(Math.atan2(Math.sin(ang - this.ua), Math.cos(ang - this.ua))) < .26 && !fin) return; this.ult = z; this.ua = ang; const dx = Math.sin(ang), dz = -Math.cos(ang);
    for (const r of this.prot) {
      let n = [0, 0]; const T = r.tutto, A = r.l[0].b.array, B = r.l[1].b.array, lon = r.lim * (r.lim < 100 ? QUALITA.value : .4 + .6 * QUALITA.value), vic = r.vic * QUALITA.value;
      for (let i = 0; i < r.c; i++) { const o = i * 8, x = T[o], y = T[o + 2] - z, d = Math.hypot(x, y); if (d > lon || (d > 7 && (x * dx + y * dz) / d < .22)) continue; const q = d < vic ? 0 : 1, W = q ? B : A; W.set(T.subarray(o, o + 8), n[q]++ * 8); }
      for (const q of [0, 1]) { const l = r.l[q]; l.ig.instanceCount = n[q]; l.me.visible = n[q] > 0; if (n[q]) { l.b.clearUpdateRanges(); l.b.addUpdateRange(0, n[q] * 8); l.b.needsUpdate = true; } }
    }
    const k0 = Math.round((z - this.m.centro) / 18), mo = []; for (let k = k0 - 5; k <= k0 + 5; k++) { const c = this.m.centro + k * 18, d = c - z; if (this.m.limite && c < this.m.limite) continue; if (Math.abs(d) < 9.6 || (Math.abs(d) < (this.leggero ? 55 : 92) && (d * dz > -4 || Math.abs(dz) < .55))) mo.push(c); } mo.sort((a, b) => Math.abs(a - z) - Math.abs(b - z));
    for (const p of this.moduli) { let n = 0; for (const c of mo) if (n < 9 && (!p.liv || Math.abs(c - z) < 20)) p.z.array[n++] = c; p.z.needsUpdate = true; p.ig.instanceCount = n; p.me.visible = n > 0; }
  }
}

// ---------- la casa in fondo al viale ----------
// Muri e tetti con la luce già calcolata; si muovono solo il portone, la luce dei vetri e il fumo del comignolo.
export class Casa {
  constructor(era, m, mat) {
    const [z, pw, ph] = m.casa, g = this.g = new THREE.Group(); era.g.add(g); this.z = z; this.ph = ph; this.lume = { value: 1 }; this.porta = { value: 0 };
    const agg = (geo, mt, o = 0) => { const me = new THREE.Mesh(geo, mt); me.frustumCulled = false; me.renderOrder = o; g.add(me); return me; };
    agg(m.G.casa0, mat); this.ante = [['antaS0', -pw], ['antaD0', pw]].map(([k, x]) => { const a = agg(m.G[k], mat); a.position.set(x, 0, z - .12); return a; });
    agg(m.G.vetri0, new THREE.ShaderMaterial({ uniforms: { uT: TEMPO, uBuio: BUIO, uLume: this.lume, uPorta: this.porta }, fog: false,
      vertexShader: 'attribute vec4 aA;varying vec2 vU;varying vec3 vP;varying float vT;void main(){vU=uv;vT=aA.x;vP=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: `uniform float uT,uBuio,uLume,uPorta;varying vec2 vU;varying vec3 vP;varying float vT;
        void main(){vec3 V=normalize(vP-cameraPosition);vec2 u=vU+V.xy/max(-V.z,.3)*.22;vec3 c;
          float f=.86+.09*sin(uT*7.3+vP.x*3.)*sin(uT*3.1)+.05*sin(uT*17.);
          if(vT>1.5){ c=mix(vec3(1.5,.62,.16),vec3(2.,1.10,.42),exp(-dot(vU-vec2(.5,.55),vU-vec2(.5,.55))*5.))*(.5+uPorta*.95); }
          else { float t=step(.5,vT);vec3 a=mix(vec3(1.,.50,.15),vec3(.16,.42,1.),t),b=mix(vec3(1.35,.95,.52),vec3(.62,.95,1.5),t);
            float l=exp(-dot((u-vec2(.5,.42))*vec2(1.,1.3),(u-vec2(.5,.42))*vec2(1.,1.3))*7.);c=mix(a*.55,b,l)*mix(f,.9+.1*sin(uT*.8),t);
            c*=1.-.35*smoothstep(.22,.0,u.y);                                        // il davanzale in ombra
            float x=abs(vU.x-.5),te=smoothstep(.27+.06*vU.y,.30+.06*vU.y,x);c=mix(c,a*(.42+.2*sin(x*105.))*(.6+.5*l),te*.85);c*=uLume; }
          gl_FragColor=vec4(c*uBuio,1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }` }));
    // il fumo: pochi sbuffi larghi che salgono e si sciolgono nel vento
    const n = 22, p = new THREE.BufferGeometry(), r = new Float32Array(n); for (let k = 0; k < n; k++) r[k] = k / n; p.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(n * 3), 3)); p.setAttribute('aR', new THREE.BufferAttribute(r, 1));
    const fu = new THREE.Points(p, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, fog: false, uniforms: { uT: TEMPO, uC: { value: new THREE.Vector3(2.3, 8.9, z - 2.6) }, uH: { value: 900 }, uBuio: BUIO },
      vertexShader: 'attribute float aR;uniform float uT,uH;uniform vec3 uC;varying float vA;varying vec2 vR;void main(){float t=fract(aR+uT*.045);vec3 p=uC+vec3(t*t*3.2+sin(t*9.+aR*20.)*.25*t,t*6.5,sin(t*7.+aR*31.)*.4*t);vA=smoothstep(0.,.08,t)*(1.-t)*(1.-t);vR=vec2(cos(aR*40.+t*2.),sin(aR*40.+t*2.));vec4 m=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*m;gl_PointSize=min(uH*(.35+t*1.9)/max(-m.z,1.)*projectionMatrix[1][1],420.);}',
      fragmentShader: 'uniform float uBuio;varying float vA;varying vec2 vR;void main(){vec2 d=(gl_PointCoord-.5)*mat2(vR.x,-vR.y,vR.y,vR.x);float a=smoothstep(.5,.05,length(d*vec2(1.,1.25)));gl_FragColor=vec4(vec3(.42,.46,.56)*uBuio,a*vA*.34);}' })); fu.frustumCulled = false; fu.renderOrder = 2; g.add(fu); this.fumo = fu;
  }
  // k: quanto è aperto il portone, da 0 a 1; si apre verso l'interno
  apri(k) { const e = k * k * (3 - 2 * k); this.ante[0].rotation.y = e * 1.75; this.ante[1].rotation.y = -e * 1.75; this.porta.value = k; this.lume.value = 1 + k * 1.4; }
}

// ---------- fiamme e aloni ----------
// un solo disegno per tutti i fuochi: quadrati che guardano il visitatore
export class Fuochi {
  constructor(scena, max = 260) {
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    this.a = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4); this.a.setUsage(THREE.DynamicDrawUsage); g.setAttribute('iF', this.a); g.instanceCount = 0; this.max = max; this.uA = { value: 1 };
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, uniforms: { ...CONDIVISI, uA: this.uA },
      vertexShader: `attribute vec4 iF;uniform float uT;varying vec2 vU;varying float vK,vS;void main(){vU=position.xy;vK=iF.w;vS=fract(iF.x*7.31+iF.z*3.17+iF.y);vec3 c=iF.xyz;vec3 f=cameraPosition-c;float d=length(f);vec3 up=vec3(0.,1.,0.);vec3 r=normalize(cross(up,f));
        vec3 u=iF.w>0.?up:normalize(cross(f,r));float s=iF.w>0.?iF.w*.95:abs(iF.w)*(1.+.06*sin(uT*9.+vS*40.));vec3 p=c+r*position.x*s*(iF.w>0.?.62:1.)+u*(iF.w>0.?(position.y*.5+.42)*s*1.25:position.y*s);p+=normalize(f)*min(.12,d*.1);gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`,
      fragmentShader: `uniform float uT,uA,uBuio;uniform sampler2D uNoise;varying vec2 vU;varying float vK,vS;void main(){vec3 c;
        if(vK<0.){float r=length(vU);float a=pow(max(0.,1.-r),2.6);c=vec3(1.,.58,.24)*a*.85+vec3(1.,.8,.5)*pow(max(0.,1.-r*3.2),2.)*1.5;}
        else{vec2 q=vU;float y=q.y*.5+.5;float n=texture2D(uNoise,vec2(q.x*.16+vS,y*.22-uT*.55+vS)).r*.65+texture2D(uNoise,vec2(q.x*.4-vS,y*.5-uT*.95)).g*.35;q.x+=(n-.5)*.9*y;float w=mix(.62,.06,pow(y,.8))*(1.-.2*y);float b=1.-smoothstep(w*.35,w,abs(q.x));float t=smoothstep(0.,.10,y)*(1.-smoothstep(.45,1.,y+(n-.5)*1.1));float f=b*t*smoothstep(.18,.62,n+.42*(1.-y));
          c=mix(vec3(1.4,.22,.03),vec3(3.2,1.5,.42),smoothstep(.25,.85,f))*f*1.5;float r=length(vec2(vU.x,vU.y+.45));c+=vec3(1.,.42,.12)*pow(max(0.,1.-r*.72),3.)*.35;}
        gl_FragColor=vec4(c*uA*uBuio,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` });
    this.me = new THREE.Mesh(g, m); this.me.frustumCulled = false; this.me.renderOrder = 6; scena.add(this.me); this.g = g;
  }
  // elenco: [x,y,z,grandezza]; positiva = fiamma, negativa = alone
  aggiorna(el, z) { let n = 0; if (el.length > this.max) el = el.filter(f => Math.abs(f[2] - z) <= 70).sort((a, b) => Math.abs(a[2] - z) - Math.abs(b[2] - z)); const A = this.a.array; for (const f of el) { if (n >= this.max) break; if (Math.abs(f[2] - z) > 70) continue; A.set(f, n++ * 4); } this.a.needsUpdate = true; this.g.instanceCount = n; }
}
