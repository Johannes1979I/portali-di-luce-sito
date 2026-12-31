// Le foto in tre dimensioni (30 dicembre 2026): «In rilievo» dentro la cornice, «Entra nella foto» tra le stelle, «Viaggia con la luce» fino a casa.
// La foto vera non si tocca mai: qui si usano copie a parte (Sito/strumenti/viaggio3d/foto_rilievo.py). La profondità è un'interpretazione artistica.
import * as THREE from 'three';

const cl = (x, a, b) => Math.min(b, Math.max(a, x)), sm = (a, b, x) => { const t = cl((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }, lerp = (a, b, k) => a + (b - a) * k;
const TM = '#include <tonemapping_fragment>\n#include <colorspace_fragment>\n';
const caso = s => () => (s = (s * 16807) % 2147483647) / 2147483647;

// ---------- i materiali di una foto ----------
export class Foto3D {
  constructor(renderer, LEGGERO, base = 'asset/rilievo/') { this.r = renderer; this.leggero = LEGGERO; this.base = base; this.memoria = new Map(); this.uH = { value: 900 }; this.uT = { value: 0 }; }
  async indice() { return this.I || (this.I = await fetch(this.base + 'indice.json?v=2').then(r => r.json())); }
  async carica(n) {
    if (this.memoria.has(n)) return this.memoria.get(n);
    const p = (async () => {
      const I = (await this.indice())[n], im = async (u, srgb) => { const b = await createImageBitmap(await (await fetch(this.base + u)).blob(), { imageOrientation: 'flipY' }), t = new THREE.Texture(b); t.flipY = false; t.wrapS = t.wrapT = THREE.MirroredRepeatWrapping; if (srgb) { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; } else { t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; } t.needsUpdate = true; this.r.initTexture(t); return t; };
      const [cielo, prof, bin] = await Promise.all([im(n + '.webp?v=2', true), im(n + '-p.webp?v=2', false), fetch(this.base + n + '.bin?v=2').then(r => r.arrayBuffer())]);
      const N = bin.byteLength / 8, d = new DataView(bin), S = []; for (let k = 0; k < N; k++) S.push([d.getUint16(k * 8, true) / 65535, d.getUint16(k * 8 + 2, true) / 65535, d.getUint8(k * 8 + 4) / 255, d.getUint8(k * 8 + 5) / 255, d.getUint8(k * 8 + 6) / 255, d.getUint8(k * 8 + 7) / 255]);
      return { n, I, cielo, prof, stelle: S, ar: cielo.image.width / cielo.image.height };
    })();
    this.memoria.set(n, p); p.catch(() => this.memoria.delete(n));
    if (this.memoria.size > (this.leggero ? 2 : 4)) { const [k, v] = this.memoria.entries().next().value; if (k !== n && k !== this.usata) { this.memoria.delete(k); v.then(m => { m.cielo.dispose(); m.prof.dispose(); }).catch(() => { }); } }
    return p;
  }
  // quanti punti dello schermo vale un metro a un metro: serve alle stelle, che nel visore si misurano sull'occhio e non sulla finestra
  misura(vr) { const s = this.r.xr.isPresenting && this.r.xr.getCamera().cameras[0]; this.uH.value = s ? s.viewport.w : this.r.domElement.height; }
}

// ---------- «In rilievo»: la cornice diventa una finestra ----------
// Ogni punto della foto ha la sua distanza dietro la cornice; il disegno cade sul piano della cornice lungo lo sguardo, occhio per occhio: così niente esce dai bordi.
export class Rilievo {
  constructor(F, e, m, foto) {
    this.F = F; this.e = e; this.m = m; this.g = new THREE.Group(); this.g.matrixAutoUpdate = false; this.g.matrix.copy(e.g.matrix); this.g.matrixWorldNeedsUpdate = true;
    const globo = m.I.tipo === 'globo', cometa = m.I.tipo === 'cometa'; this.k = 0;
    const U = this.U = { tC: { value: m.cielo }, tP: { value: m.prof }, tF: { value: foto }, uWH: { value: new THREE.Vector2(e.W, e.H) }, uK: { value: 0 }, uA: { value: 0 }, uD: { value: 3.3 }, uL: { value: 1 }, uInv: { value: e.mwInv }, uH: F.uH, uT: F.uT,
      uLon: { value: globo ? .8 : cometa ? 1.1 : .72 }, uVic: { value: globo ? .16 : -.03 } };
    const occhio = 'uniform vec2 uWH;uniform float uK,uD;uniform mat4 uInv;vec3 occhio(){return (uInv*vec4(cameraPosition,1.)).xyz;}vec3 posto(vec2 b,float z){return vec3(b*uWH*((uD-z)/uD),z);}vec3 suPiano(vec3 E,vec3 P){return E+(P-E)*(E.z/(E.z-P.z));}';
    const nx = F.leggero ? 150 : 240, ny = Math.round(nx / 1.5), q = .3, geo = new THREE.PlaneGeometry(1 + 2 * q, 1 + 2 * q, nx, ny);
    const rete = new THREE.Mesh(geo, new THREE.ShaderMaterial({ transparent: true, side: THREE.DoubleSide, fog: false, uniforms: U,
      vertexShader: `${occhio}uniform sampler2D tP;uniform float uLon,uVic;varying vec2 vU,vQ;varying float vZ;
        void main(){vU=position.xy+.5;float d=texture2D(tP,vU).r;vec2 b=abs(position.xy)*2.;float bordo=smoothstep(1.,.90,max(b.x,b.y));float z=mix(-uLon,uVic,uVic>0.?d*step(max(b.x,b.y),1.):d*mix(.35,1.,bordo))*uK;
          vec3 E=occhio(),P=posto(position.xy,z),Q=z<0.?suPiano(E,P):P;vQ=z<0.?Q.xy/uWH:vec2(0.);vZ=d;gl_Position=projectionMatrix*modelViewMatrix*vec4(Q.xy,max(Q.z,0.)+.001,1.);gl_Position.z-=gl_Position.w*1.2e-4*(.3+d);}`,
      fragmentShader: `uniform sampler2D tC;uniform float uA,uL,uK;varying vec2 vU,vQ;varying float vZ;
        void main(){vec2 q=abs(vQ);if(max(q.x,q.y)>.5)discard;vec3 c=texture2D(tC,vU).rgb;float orlo=min(.5-q.x,.5-q.y);c*=mix(1.,smoothstep(-.02,.055,orlo),.45*uK);gl_FragColor=vec4(c*uL,uA);
        ${TM}}` }));
    rete.renderOrder = 3; rete.frustumCulled = false; this.g.add(rete);
    // le stelle: ognuna alla sua distanza; qualcuna, tra le più grandi, viene avanti nella stanza
    const N = m.stelle.length, p = new Float32Array(N * 3), c = new Float32Array(N * 3), s = new Float32Array(N * 2), r = caso(7 + +m.n);
    m.stelle.forEach((t, k) => { const a = r(), b = r(); let z = cometa ? -.75 - a * .75 : -.12 - Math.pow(a, .8) * 1.25; if (!cometa && t[5] > .16 && b < .13) z = .05 + r() * .32; p.set([t[0] - .5, t[1] - .5, z], k * 3); c.set([t[2], t[3], t[4]], k * 3); s.set([t[5], b], k * 2); });
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(p, 3)); sg.setAttribute('aC', new THREE.BufferAttribute(c, 3)); sg.setAttribute('aS', new THREE.BufferAttribute(s, 2));
    const st = new THREE.Points(sg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, uniforms: U,
      vertexShader: `${occhio}uniform float uH,uA,uT;attribute vec3 aC;attribute vec2 aS;varying vec3 vC;varying vec2 vS;
        void main(){float z=position.z*uK;vec3 E=occhio(),P=posto(position.xy,z),Q=z<0.?suPiano(E,P):P;vec2 q=abs(Q.xy)/uWH;vec4 v=modelViewMatrix*vec4(Q.xy,max(Q.z,0.)+.002,1.);gl_Position=projectionMatrix*v;gl_Position.z-=gl_Position.w*3e-4;
          float r=max(uWH.x,uWH.y)*(.0011+.0092*aS.x);float px=r*2.6*projectionMatrix[1][1]*uH*.5/-v.z;gl_PointSize=max(px,1.5);vS=vec2(aS.x,z);vC=aC*min(1.,px*px/2.25)*(z<0.?step(max(q.x,q.y),.5):1.)*uA*(.92+.08*sin(uT*2.+aS.y*50.));}`,
      fragmentShader: `uniform float uL;varying vec3 vC;varying vec2 vS;void main(){float r=length(gl_PointCoord-.5)*2.;float a=exp(-r*r*7.)+.30*pow(max(0.,1.-r),2.);gl_FragColor=vec4(mix(vC,vec3(dot(vC,vec3(.33))),exp(-r*r*22.)*.6)*a*uL*(.55+.6*smoothstep(0.,.3,vS.x)),1.);
        ${TM}}` })); st.renderOrder = 4; st.frustumCulled = false; if (N) this.g.add(st);
    // la firma resta ferma sulla cornice
    const f = m.I.firma; if (f) {
      const W = (f[2] - f[0]) * e.W, H = (f[3] - f[1]) * e.H, fg = new THREE.PlaneGeometry(W, H), uv = fg.attributes.uv; for (let k = 0; k < 4; k++) uv.setXY(k, lerp(f[0], f[2], uv.getX(k)), lerp(f[1], f[3], uv.getY(k)));
      const fi = new THREE.Mesh(fg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, fog: false, uniforms: U, vertexShader: 'varying vec2 vU;void main(){vU=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_Position.z-=gl_Position.w*4e-4;}',
        fragmentShader: `uniform sampler2D tF,tC;uniform float uA,uL;varying vec2 vU;void main(){vec3 c=texture2D(tF,vU).rgb,b=texture2D(tC,vU).rgb;float m=min(c.r,min(c.g,c.b)),n=max(b.r,max(b.g,b.b));float a=smoothstep(.03,.16,m-n*.8);gl_FragColor=vec4(vec3(max(m,.55))*uL,a*uA);
          ${TM}}` })); fi.position.set((f[0] + f[2] - 1) / 2 * e.W, (f[1] + f[3] - 1) / 2 * e.H, .003); fi.renderOrder = 5; this.g.add(fi); this.firma = fi;
    }
  }
  aggiorna(dt, aperto, luce, dist) { this.k = cl(this.k + (aperto ? dt / 1.7 : -dt / .8), 0, 1); const k = this.k; this.U.uA.value = sm(0, .25, k); this.U.uK.value = sm(.1, 1, k); this.U.uL.value = luce; if (dist) this.U.uD.value += (dist - this.U.uD.value) * (1 - Math.exp(-dt * 3)); return k > 0; }
  via() { this.g.removeFromParent(); this.g.traverse(o => { o.geometry?.dispose(); o.material?.dispose(); }); }
}

// ---------- le stelle tutt'intorno: servono dentro la foto e nel viaggio della luce ----------
function polvereDiStelle(N, dentro, fuori, U, seme = 5) {
  const p = new Float32Array(N * 3), c = new Float32Array(N * 3), s = new Float32Array(N * 2), r = caso(seme); for (let k = 0; k < N; k++) { const a = r() * 6.2832, y = r() * 2 - 1, q = Math.sqrt(1 - y * y), l = dentro + (fuori - dentro) * Math.cbrt(r()); p.set([Math.cos(a) * q * l, y * l, Math.sin(a) * q * l], k * 3); const t = r(); c.set(t < .25 ? [1, .78, .55] : t < .6 ? [1, .95, .86] : [.72, .84, 1], k * 3); s.set([Math.pow(r(), 5) * .5 + .03, r()], k * 2); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('aC', new THREE.BufferAttribute(c, 3)); g.setAttribute('aS', new THREE.BufferAttribute(s, 2)); return new THREE.Points(g, stelleMat(U));
}
const stelleMat = U => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, toneMapped: false, uniforms: U,
  vertexShader: `uniform float uH,uT,uVolo,uK;attribute vec3 aC;attribute vec2 aS;varying vec3 vC;varying float vG;
    void main(){vec3 p=position;p.z+=uVolo*(.55+.9*aS.y);vec4 v=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*v;float d=length(v.xyz);float r=(.010+.075*aS.x)*mix(1.,sqrt(d/8.),.5);float px=r*projectionMatrix[1][1]*uH/max(-v.z,.05);gl_PointSize=clamp(px,1.6,uH*.09);
      vC=aC*uK*smoothstep(.35,1.4,d)*min(1.,px/1.6)*(.9+.1*sin(uT*1.7+aS.y*60.));vG=aS.x;}`,
  fragmentShader: 'varying vec3 vC;varying float vG;void main(){float r=length(gl_PointCoord-.5)*2.;float a=exp(-r*r*8.)+.22*pow(max(0.,1.-r),2.2);vec3 c=mix(vC,vec3(max(vC.r,max(vC.g,vC.b))),exp(-r*r*24.)*.7);gl_FragColor=vec4(c*a*(.62+.7*smoothstep(0.,.35,vG)),1.);\n#include <colorspace_fragment>\n}' });

// ---------- «Entra nella foto» ----------
// La foto diventa un cielo intorno al visitatore: la nebulosa ha un davanti e un dietro, le stelle stanno alla loro distanza. La Luna e i pianeti sono globi, che girano quanto basta per non mostrare ciò che la foto non ha visto.
const SPAN = 2.62;
export class Dentro {
  constructor(F, m) {
    this.F = F; this.m = m; this.scena = new THREE.Scene(); this.scena.background = new THREE.Color(0x010103); this.g = new THREE.Group(); this.scena.add(this.g); this.t = 0;
    const I = m.I, U = this.U = { tC: { value: m.cielo }, tP: { value: m.prof }, uH: F.uH, uT: F.uT, uVolo: { value: -26 }, uK: { value: 1 }, uE: { value: 0 }, uC: { value: new THREE.Vector2(...I.centro) }, uS: { value: new THREE.Vector2() } };
    const z = m.n === '72' ? .085 / I.raggi[0] : I.tipo === 'galassia' ? Math.max(.62, (I.zoom || 1) * .8) : I.zoom || 1; U.uS.value.set(1 / (SPAN * z), m.ar / (SPAN * z)); this.globo = I.tipo === 'globo' && m.n !== '72';
    if (this.globo) this.faiGlobo(I, U); else this.faiCielo(I, U, z);
    const a = polvereDiStelle(this.globo ? (F.leggero ? 1100 : 2600) : F.leggero ? 500 : 1300, 7, 70, { ...U, uVolo: { value: 0 } }, 11 + +m.n); a.renderOrder = -1; a.frustumCulled = false; this.g.add(a);
    // un soffio di pulviscolo vicinissimo: dà il senso dello spazio appena si muove la testa
    const b = polvereDiStelle(this.globo || m.n === '72' ? 1 : F.leggero ? 90 : 220, .9, 4.5, { ...U, uK: { value: .22 } }, 3); b.frustumCulled = false; b.renderOrder = 6; this.g.add(b);
  }
  faiCielo(I, U, zoom) {
    const m77 = this.m.n === '77' ? ['.39', '.365', '.33', '.30'] : ['.5', '.5', '.5', '.5'];
    const F = this.F, com = I.tipo === 'cometa', gal = I.tipo === 'galassia', strato = (nx, ny, fr, vel, add, ordine) => {
      const A = Math.PI, B = 1.45, geo = new THREE.PlaneGeometry(2 * A, 2 * B, nx, ny);
      const me = new THREE.Mesh(geo, new THREE.ShaderMaterial({ side: THREE.DoubleSide, transparent: !!add, depthWrite: !add, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending, fog: false, toneMapped: false, uniforms: { ...U, uVel: { value: vel }, uSp: { value: new THREE.Vector2(I.span || 0, 0) } },
        vertexShader: `uniform sampler2D tP;uniform vec2 uC,uS;uniform float uE,uT,uVel,uVolo;varying vec2 vU,vA;varying float vD,vF;
          void main(){vA=position.xy;vU=uC+position.xy*uS;vec2 f=max(abs(vU-vec2(${m77[0]},${m77[1]}))-vec2(${m77[2]},${m77[3]}),0.);vF=smoothstep(${this.m.n === '77' ? '.055' : '.55'},0.,length(f*vec2(1.,.8)));float d=0.;for(int j=-2;j<3;j++)for(int i=-2;i<3;i++)d+=texture2D(tP,vU+vec2(float(i),float(j)*1.5)*.0085).r;d=smoothstep(0.,1.,d*.04)*mix(.35,1.,vF);vD=d;
            float r=mix(${com ? '17.' : '12.5'},${gal ? '7.0' : com ? '5.4' : '5.6'},d*uE);r=${add ? `mix(17.,r*${fr.toFixed(2)},uE)` : 'r'};vec2 a=position.xy+uVel*vec2(sin(uT*.05+position.y*2.),cos(uT*.043+position.x*2.))*.012;
            vec3 p=vec3(sin(a.x)*cos(a.y),sin(a.y),-cos(a.x)*cos(a.y))*r;p.z+=uVolo*.35;gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}`,
        fragmentShader: `uniform sampler2D tC;uniform float uK,uT;varying vec2 vU,vA;varying float vD,vF;
          float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
          void main(){vec3 c=texture2D(tC,vU${add ? ',1.5' : ''}).rgb;float l=max(c.r,max(c.g,c.b));${add ? `c*=smoothstep(.10,.55,l)*(1.-.9*smoothstep(.25,.8,l))*vF*${add.toFixed(2)};` : 'c=max(c-.006,0.)*1.12;'}c*=mix(${this.m.n === '77' ? '0.' : '.16'},1.,vF)*smoothstep(1.45,1.0,abs(vA.y))*uK;c*=${I.raggio ? '.42' : '.92'};c/=1.+1.1*max(0.,max(c.r,max(c.g,c.b))-.45);gl_FragColor=vec4(c,1.);
            #include <colorspace_fragment>
            gl_FragColor.rgb+=(h(gl_FragCoord.xy)-.5)/255.;
          }` })); me.frustumCulled = false; me.renderOrder = ordine; this.g.add(me); return me;
    };
    const L = F.leggero; strato(L ? 200 : 300, L ? 100 : 150, 1, .0, 0, 0); if (I.tipo === 'cielo' || com) { strato(L ? 96 : 150, L ? 48 : 76, .80, 1, .11, 1); if (!L) strato(120, 60, .62, -1.6, .07, 2); }
    // le stelle della foto, ognuna nella sua direzione; le più lontane dietro la nebulosa, molte davanti
    const S = this.m.stelle.filter(t => { const a = (t[0] - U.uC.value.x) / U.uS.value.x, b = (t[1] - U.uC.value.y) / U.uS.value.y; return Math.abs(a) < Math.PI && Math.abs(b) < 1.45; }), r = caso(31 + +this.m.n);
    if (I.raggio) for (let k = F.leggero ? 500 : 1100; k--;) { const q = Math.pow(r(), 1.25) * I.raggio * .62, a = r() * 6.2832, w = r(); S.push([U.uC.value.x + Math.cos(a) * q, U.uC.value.y + Math.sin(a) * q * this.m.ar, 1, w < .3 ? .82 : .95, w < .3 ? .6 : 1, .015 + .10 * r() * r()]); }   // le stelle del cuore, che nella foto sono fuse in un solo chiarore
    const N = S.length, p = new Float32Array(N * 3), c = new Float32Array(N * 3), s = new Float32Array(N * 2);
    S.forEach((t, k) => {
      const a = (t[0] - U.uC.value.x) / U.uS.value.x, b = (t[1] - U.uC.value.y) / U.uS.value.y; let l;
      if (I.raggio) { const R = I.raggio * .5 / U.uS.value.x * 6, q = Math.hypot(a, b) * 6; l = q < R ? 6 + Math.sqrt(Math.max(0, R * R - q * q)) * (r() * 2 - 1) * .8 : 5 + r() * 14; }   // un ammasso è una sfera di stelle
      else l = com ? 16 + r() * 26 : 2.2 + Math.pow(r(), .75) * 11.5;
      p.set([Math.sin(a) * Math.cos(b) * l, Math.sin(b) * l, -Math.cos(a) * Math.cos(b) * l], k * 3); c.set([t[2], t[3], t[4]], k * 3); s.set([Math.min(.75, t[5] * (I.raggio ? 1.5 : 1.15)), r()], k * 2);
    });
    if (N) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('aC', new THREE.BufferAttribute(c, 3)); g.setAttribute('aS', new THREE.BufferAttribute(s, 2)); const o = new THREE.Points(g, stelleMat(U)); o.frustumCulled = false; o.renderOrder = 4; this.g.add(o); }
  }
  faiGlobo(I, U) {
    const f = [0, 0, 0, 1], giove = this.m.n === '73', L = 2.05 + (giove ? .35 : 0); this.perno = new THREE.Group(); this.perno.position.set(0, 0, -5.4); this.g.add(this.perno); const sch = I.raggi[1] / I.raggi[0];
    const s = new THREE.Mesh(new THREE.SphereGeometry(L, 96, 64), new THREE.ShaderMaterial({ fog: false, toneMapped: false, uniforms: { ...U, uR: { value: new THREE.Vector2(I.raggi[0], I.raggi[1] * this.m.ar) }, uAn: { value: I.angolo * Math.PI / 180 } },
      vertexShader: 'varying vec3 vN,vV;void main(){vN=normalize(position);vec4 w=modelViewMatrix*vec4(position,1.);vV=normalize(-(transpose(mat3(modelViewMatrix))*w.xyz));gl_Position=projectionMatrix*w;}',
      fragmentShader: `uniform sampler2D tC;uniform vec2 uC,uR;uniform float uAn,uK;varying vec3 vN,vV;
        void main(){vec3 n=normalize(vN);vec2 q=n.xy*.985;float c=cos(uAn),s=sin(uAn);vec2 u=uC+vec2(q.x*c+q.y*s,-q.x*s+q.y*c)*uR;vec3 k=texture2D(tC,u).rgb;k*=smoothstep(.02,.30,n.z);k=pow(k,vec3(.94))*1.1;gl_FragColor=vec4(k*uK,1.);
          #include <colorspace_fragment>
        }` })); void f; void sch; this.perno.add(s); this.sfera = s;
  }
  posto(p, giro) { this.g.position.copy(p); this.g.rotation.y = giro; this.p0 = p.clone(); this.giro = giro; }
  aggiorna(dt, mouse) {
    this.t += dt; const t = this.t, U = this.U; U.uE.value = sm(.3, 3.6, t); U.uVolo.value = -26 * Math.pow(1 - sm(0, 4.2, t), 1.6);
    if (this.perno) { this.perno.rotation.y = Math.sin(t * .16) * .62; this.perno.rotation.x = Math.sin(t * .11) * .10; const k = sm(0, 4, t); this.perno.position.z = lerp(-16, -5.4, k); }
    else if (mouse) { this.g.position.x = this.p0.x + Math.sin(t * .19) * .22 - mouse.x * .55; this.g.position.y = this.p0.y + Math.sin(t * .23) * .10 - mouse.y * .3; }
  }
  via() { this.scena.traverse(o => { o.geometry?.dispose(); o.material?.dispose?.(); }); }
}

// ---------- «Viaggia con la luce» ----------
// Si parte dall'oggetto insieme alla luce della foto e si arriva sulla Terra la notte dello scatto. Il contatore scorre gli anni; lungo la strada passano gli eventi degli altri portali.
const punti = x => Math.round(x).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
export function quantoFa(a) {
  if (a >= 9999.5) return `${punti(a >= 1e6 ? a : Math.round(a / 10) * 10)} anni fa`; if (a >= 2) return `${punti(a)} anni fa`; const g = a * 365.25; if (g >= 2) return `${Math.round(g)} giorni fa`;
  const h = g * 24; if (h >= 2) return `${Math.round(h)} ore fa`; const m = h * 60; if (m >= 2) return `${Math.round(m)} minuti fa`; const s = Math.max(0, m * 60); return s < .05 ? 'adesso' : `${s.toFixed(1).replace('.', ',')} second${s.toFixed(1) === '1.0' ? 'o' : 'i'} fa`;
}
export class Raggio {
  constructor(F, m, eventi, notte) {
    this.F = F; this.t = 0; this.A = m.I.anni; this.eventi = eventi; this.notte = notte; this.scena = new THREE.Scene(); this.scena.background = new THREE.Color(0x010103); this.g = new THREE.Group(); this.scena.add(this.g); this.durata = this.A > 1 ? 15 : 9;
    const N = F.leggero ? 700 : 1800, p = new Float32Array(N * 6), e = new Float32Array(N * 2), c = new Float32Array(N * 6), r = caso(17); for (let k = 0; k < N; k++) { const a = r() * 6.2832, l = 1.6 + Math.pow(r(), .7) * 22, z = r() * 120, t = r(), w = t < .3 ? [1, .74, .42] : t < .6 ? [1, .92, .78] : [.62, .8, 1]; for (const j of [0, 1]) { p.set([Math.cos(a) * l, Math.sin(a) * l, z], k * 6 + j * 3); e[k * 2 + j] = j; c.set(w, k * 6 + j * 3); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('aE', new THREE.BufferAttribute(e, 1)); g.setAttribute('aC', new THREE.BufferAttribute(c, 3)); this.U = { uZ: { value: 0 }, uV: { value: 0 }, uK: { value: 1 }, uT: F.uT };
    const o = new THREE.LineSegments(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, toneMapped: false, uniforms: this.U,
      vertexShader: 'uniform float uZ,uV;attribute float aE;attribute vec3 aC;varying vec3 vC;void main(){float z=mod(position.z+uZ,120.)-108.;float s=aE*(.06+uV*.055);vC=aC*(1.-aE*.85)*smoothstep(-108.,-60.,z)*smoothstep(6.,-3.,z);gl_Position=projectionMatrix*modelViewMatrix*vec4(position.xy,z-s,1.);}',
      fragmentShader: 'uniform float uK;varying vec3 vC;void main(){gl_FragColor=vec4(vC*uK,1.);}' })); o.frustumCulled = false; this.g.add(o);
    // dietro resta l'oggetto della foto, davanti cresce la Terra
    const q = new THREE.PlaneGeometry(1, 1), dis = (fr, u) => { const x = new THREE.Mesh(q, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, fog: false, toneMapped: false, uniforms: u, vertexShader: 'varying vec2 vU;void main(){vU=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: fr })); x.frustumCulled = false; this.g.add(x); return x; };
    this.dietro = dis('uniform sampler2D tC;uniform float uK;varying vec2 vU;void main(){float r=length(vU);vec3 c=texture2D(tC,vU*.5+.5).rgb;gl_FragColor=vec4(c*uK,smoothstep(1.,.55,r)*uK);\n#include <colorspace_fragment>\n}', { tC: { value: m.cielo }, uK: { value: 1 } }); this.dietro.rotation.y = Math.PI; this.ar = m.ar;
    this.terra = dis(`uniform float uT;uniform sampler2D tN;varying vec2 vU;void main(){float r=length(vU)*1.6;vec3 n=vec3(vU*1.6,sqrt(max(0.,1.-r*r)));vec3 S=normalize(vec3(-.62,.42,.55));float d=dot(n,S);vec2 u=vec2(n.x+uT*.008,n.y)*.20;float t=texture2D(tN,u).r*.6+texture2D(tN,u*2.7+.3).g*.4,w=texture2D(tN,u*1.6+vec2(uT*.002,.5)).b*.6+texture2D(tN,u*4.1).r*.4;
      vec3 c=mix(vec3(.012,.055,.17),mix(vec3(.05,.10,.03),vec3(.20,.15,.07),smoothstep(.55,.75,t)),smoothstep(.50,.56,t));c=mix(c,vec3(.72),smoothstep(.50,.78,w)*.85);c*=smoothstep(-.12,.7,d)*1.5+.012;float al=smoothstep(1.,.985,r);float at=pow(max(0.,1.-abs(r-1.)*5.),2.)*smoothstep(-.35,.6,dot(normalize(vec3(vU,.3)),S));gl_FragColor=vec4(c*al+vec3(.16,.42,1.)*at*.75,max(al,at));
        #include <colorspace_fragment>
      }`, { uT: F.uT, tN: { value: F.noise } });
    // il contatore
    this.cv = document.createElement('canvas'); this.cv.width = 1400; this.cv.height = 460; this.tx = new THREE.CanvasTexture(this.cv); this.tx.colorSpace = THREE.SRGBColorSpace; this.tx.generateMipmaps = false; this.tx.minFilter = THREE.LinearFilter;
    this.scritta = new THREE.Mesh(new THREE.PlaneGeometry(4.3, 4.3 * 460 / 1400), new THREE.MeshBasicMaterial({ map: this.tx, transparent: true, depthTest: false, depthWrite: false, fog: false, toneMapped: false })); this.scritta.position.set(0, -.92, -4.1); this.scritta.rotation.x = -.16; this.scritta.renderOrder = 9; this.g.add(this.scritta);
  }
  posto(p, giro) { this.g.position.copy(p); this.g.rotation.y = giro; }
  // quanti anni mancano a oggi: di corsa nel tempo profondo, piano quando ci si avvicina a noi
  anni() { const k = cl((this.t - 1.4) / (this.durata - 3.6), 0, 1); if (k >= 1) return 0; const b = this.A > 1 ? .6 : this.A * .004; return this.A * Math.pow(b / this.A, k * k * (3 - 2 * k) * .55 + k * .45); }
  aggiorna(dt, stretto) {
    this.t += dt; const t = this.t, D = this.durata, v = sm(.2, 2.4, t) * (1 - sm(D - 3, D - .6, t)); this.U.uV.value = 4 + 74 * v; this.U.uZ.value += dt * (3 + 74 * v); this.U.uK.value = 1 - .6 * sm(D - 2.5, D, t);
    const s = 9 * Math.exp(-t * .55); this.dietro.position.set(0, 0, 9 + t * t * 4); this.dietro.scale.set(s * 2.4 * Math.min(1.3, this.ar), s * 2.4, 1); this.dietro.material.uniforms.uK.value = 1 - sm(3, 6, t);
    const g = sm(D * .35, D, t), q = .03 + 7.4 * Math.pow(g, 3.4); this.terra.position.set(0, .25 + g * .5, -14 + g * 3); this.terra.scale.setScalar(q); this.scritta.scale.setScalar(stretto ? .62 : 1); this.scritta.position.y = stretto ? -.8 : -.92;
    if ((this.sc = (this.sc || 0) + dt) > .045 || !this.fatto) { this.sc = 0; this.scrivi(); } return t < D;
  }
  scrivi() {
    const g = this.cv.getContext('2d'), a = this.anni(), fine = a <= 0; g.clearRect(0, 0, 1400, 460); g.textAlign = 'center'; g.shadowColor = 'rgba(0,0,0,.8)'; g.shadowBlur = 14; g.fillStyle = '#ffe2a4'; g.font = '400 118px Fraunces, Georgia'; g.fillText(fine ? 'Questa notte' : quantoFa(a), 700, 130);
    let ev = null; for (const x of this.eventi) if (x.anni >= a * .999) ev = x; else break; const riga = fine ? this.notte : ev ? ev.testo : ''; if (riga !== this.riga) { this.riga = riga; this.da = this.t; this.nuovo?.(ev); } g.globalAlpha = sm(0, .35, this.t - (this.da ?? 0)); g.fillStyle = '#f4ead4'; let px = 62; do g.font = `italic 400 ${px}px Crimson, Georgia`; while (g.measureText(riga).width > 1330 && (px -= 3) > 34); g.fillText(riga, 700, 235);
    if (!fine && ev && ev.anni < 9000 && ev.anni >= 1) { const an = Math.round(this.anno - ev.anni); g.fillStyle = '#d6b56c'; g.font = '700 34px Instrument, Arial'; g.fillText(an <= 0 ? `${1 - an} a.C.` : an < 1000 ? `${an} d.C.` : `${an}`, 700, 300); } g.globalAlpha = 1; g.shadowBlur = 0; this.tx.needsUpdate = true; this.fatto = true;
  }
  via() { this.scena.traverse(o => { o.geometry?.dispose(); o.material?.dispose?.(); }); this.tx.dispose(); }
}
