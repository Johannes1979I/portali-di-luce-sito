// La canzone in fondo al viaggio (18 dicembre 2026).
// Il portone della casa si apre, la luce d'oro avvolge il visitatore e il visitatore si ritrova dentro il video: ogni immagine porta con sé
// la sua profondità (Sito/strumenti/viaggio3d/rilievo.swift) e diventa un rilievo in cui ci si può affacciare. Finita la canzone la luce si richiude sulla neve.
import * as THREE from 'three';

const cl = (x, a, b) => Math.min(b, Math.max(a, x)), sm = (a, b, x) => { const t = cl((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const VICINO = 1.75, LONTANO = 10;

export class Canzone {
  constructor(camera, LEGGERO, url) {
    this.url = url; this.leggero = LEGGERO; this.camera = camera; this.fase = null; this.t = 0; this.scena = new THREE.Scene(); this.scena.background = new THREE.Color(0x060302);
    this.nero = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); this.nero.needsUpdate = true;
    // lo sfondo sfocato: i colori del video continuano tutt'intorno
    this.rt = new THREE.WebGLRenderTarget(64, 36, { type: THREE.HalfFloatType, depthBuffer: false }); this.rt.texture.generateMipmaps = false;
    this.uV = { value: this.nero }; this.uA = { value: new THREE.Vector2(1.1, .62) }; this.uK = { value: 0 }; this.uT = { value: 0 };
    const orto = this.orto = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); this.sfoca = new THREE.Scene();
    this.sfoca.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, toneMapped: false, uniforms: { tV: this.uV },
      vertexShader: 'varying vec2 vU;void main(){vU=uv;gl_Position=vec4(position.xy,0.,1.);}',
      fragmentShader: 'uniform sampler2D tV;varying vec2 vU;void main(){vec3 c=vec3(0.);for(int i=0;i<6;i++)for(int j=0;j<4;j++){vec2 o=(vec2(float(i),float(j))-vec2(2.5,1.5))*vec2(.026,.05);vec2 u=clamp(vU+o,.005,.995);c+=texture2D(tV,vec2(u.x,1./3.+u.y*2./3.)).rgb;}gl_FragColor=vec4(c/24.,.12);}' }))); this.sfoca.children[0].frustumCulled = false;
    const G = this.g = new THREE.Group(); this.scena.add(G);
    const cupola = new THREE.Mesh(new THREE.SphereGeometry(14, 48, 32), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, toneMapped: false, uniforms: { tB: { value: this.rt.texture }, uA: this.uA, uK: this.uK, uT: this.uT },
      vertexShader: 'varying vec3 vD;void main(){vD=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: `uniform sampler2D tB;uniform vec2 uA;uniform float uK,uT;varying vec3 vD;
        float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
        void main(){vec3 d=normalize(vD);vec2 a=vec2(atan(d.x,-d.z),asin(clamp(d.y,-1.,1.))),l=atan(uA);vec2 q=a/l,c=clamp(q,-1.,1.),f=abs(a)-l;float e=length(max(f,0.));
          c=mix(c,c*.6,clamp(e*.8,0.,1.));vec2 u=c*.5+.5;vec3 b=vec3(0.);for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++)b+=texture2D(tB,clamp(u+vec2(float(i),float(j))*(.03+e*.10),.02,.98)).rgb;b/=9.;
          b*=mix(1.,.10,smoothstep(0.,1.5,e));b+=vec3(.020,.011,.004)*(1.+.3*sin(uT*.4+d.x*3.));b+=(h(gl_FragCoord.xy)-.5)*.006;
          gl_FragColor=vec4(b*uK,1.);
        }` })); cupola.renderOrder = -2; cupola.frustumCulled = false; G.add(cupola);
    // il rilievo: una rete di punti, ciascuno alla sua distanza
    const nx = LEGGERO ? 192 : 288, ny = LEGGERO ? 108 : 162, rete = new THREE.PlaneGeometry(2, 2, nx, ny);
    this.ril = new THREE.Mesh(rete, new THREE.ShaderMaterial({ transparent: true, side: THREE.DoubleSide, fog: false, toneMapped: false, uniforms: { tV: this.uV, uA: this.uA, uK: this.uK, uE: { value: 0 } },
      vertexShader: `uniform sampler2D tV;uniform vec2 uA;uniform float uE;varying vec2 vU;varying float vS;
        float pr(vec2 u){u=clamp(u,vec2(.003),vec2(.997));return texture2D(tV,vec2(u.x*.5,u.y/3.)).r;}
        void main(){vU=uv;vec2 e=vec2(${(1 / nx).toFixed(6)},${(1 / ny).toFixed(6)});float d=pr(uv),l=pr(uv-vec2(e.x,0.)),r=pr(uv+vec2(e.x,0.)),a=pr(uv+vec2(0.,e.y)),b=pr(uv-vec2(0.,e.y));
          d=mix(d,max(d,max(max(l,r),max(a,b))),.7);vS=max(abs(l-r),abs(a-b));
          vec2 m=abs(uv*2.-1.);float bordo=smoothstep(1.,.86,max(m.x,m.y));d=mix(.22,d,.25+.75*bordo);
          float z=1./mix(1./${LONTANO.toFixed(2)},1./${VICINO.toFixed(2)},d);z=mix(${LONTANO.toFixed(2)}*1.2,z,uE);
          gl_Position=projectionMatrix*modelViewMatrix*vec4(vec3(position.xy*uA,-1.)*z,1.);}`,
      fragmentShader: `uniform sampler2D tV;uniform float uK;varying vec2 vU;varying float vS;
        void main(){vec3 c=texture2D(tV,vec2(vU.x,1./3.+clamp(vU.y,.002,.998)*2./3.)).rgb;vec2 m=abs(vU*2.-1.);float a=smoothstep(1.,.86,m.x)*smoothstep(1.,vU.y>.5?.80:.955,m.y);gl_FragColor=vec4(c*uK,a);
        }` })); this.ril.frustumCulled = false; this.ril.renderOrder = 1; G.add(this.ril);
    // polvere d'oro sospesa: appena entrati si allarga dal centro, poi resta a galleggiare
    const N = LEGGERO ? 260 : 900, pg = new THREE.BufferGeometry(), p = new Float32Array(N * 3), r = new Float32Array(N); for (let k = 0; k < N; k++) { const a = Math.random() * 6.283, y = Math.random() * 2 - 1, q = Math.sqrt(1 - y * y), l = 1.5 + Math.random() * 7; p.set([Math.cos(a) * q * l, y * l * .7, Math.sin(a) * q * l], k * 3); r[k] = Math.random(); }
    pg.setAttribute('position', new THREE.BufferAttribute(p, 3)); pg.setAttribute('aR', new THREE.BufferAttribute(r, 1)); this.uS = { value: 0 }; this.uPR = { value: 1 };
    this.oro = new THREE.Points(pg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, toneMapped: false, uniforms: { uT: this.uT, uS: this.uS, uPR: this.uPR },
      vertexShader: 'attribute float aR;uniform float uT,uS,uPR;varying float vA;void main(){vec3 p=position;float o=1.-exp(-uS*(.5+aR));p*=.12+.88*o;p+=vec3(sin(uT*.21+aR*40.),sin(uT*.17+aR*71.)+.0,cos(uT*.19+aR*53.))*.35;vec4 m=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*m;gl_PointSize=min(uPR*(2.+3.5*aR)*(5./max(-m.z,.3)),22.);vA=smoothstep(.5,1.2,-m.z)*(.35+.65*exp(-uS*.5))*(.45+.55*sin(uT*(1.+aR*2.)+aR*60.));}',
      fragmentShader: 'varying float vA;void main(){float a=1.-smoothstep(0.,.5,length(gl_PointCoord-.5));gl_FragColor=vec4(vec3(1.,.74,.36),a*a*vA*.75);}' })); this.oro.frustumCulled = false; this.oro.renderOrder = 3; G.add(this.oro);
    // il velo di luce: sta addosso agli occhi, nasce dal portone e riempie tutto
    this.velo = new THREE.Mesh(new THREE.SphereGeometry(.4, 24, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, transparent: true, depthTest: false, depthWrite: false, fog: false, toneMapped: false, uniforms: { uV: { value: 0 }, uD: { value: new THREE.Vector3(0, 0, -1) }, uT: this.uT },
      vertexShader: 'varying vec3 vD;void main(){vD=mat3(modelMatrix)*position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: `uniform float uV,uT;uniform vec3 uD;varying vec3 vD;void main(){vec3 d=normalize(vD);float c=dot(d,uD)*.5+.5,r=.5+.5*sin(atan(d.y-uD.y,d.x-uD.x)*9.+uT*.6);float k=uV*2.6-(1.-c*c*c)*1.6;k+=r*.18*uV*(1.-uV);float a=smoothstep(0.,1.,k);
        vec3 o=mix(vec3(1.,.60,.20),vec3(1.,.90,.66),smoothstep(.35,1.5,k));gl_FragColor=vec4(o,a);}` })); this.velo.renderOrder = 60; this.velo.frustumCulled = false; this.velo.visible = false; camera.add(this.velo); this.veloScena = new THREE.Scene(); this.veloScena.matrixWorldAutoUpdate = false;
    // le scintille che escono dal portone e passano accanto al visitatore
    const M = LEGGERO ? 260 : 800, fg = new THREE.BufferGeometry(), f = new Float32Array(M * 3), fr = new Float32Array(M); for (let k = 0; k < M; k++) { f.set([Math.random(), Math.random(), Math.random()], k * 3); fr[k] = Math.random(); }
    fg.setAttribute('position', new THREE.BufferAttribute(f, 3)); fg.setAttribute('aR', new THREE.BufferAttribute(fr, 1)); this.uF = { value: 0 }; this.uZ = { value: new THREE.Vector2(0, 6) };
    this.fiume = new THREE.Points(fg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, toneMapped: false, uniforms: { uT: this.uT, uF: this.uF, uZ: this.uZ, uPR: this.uPR },
      vertexShader: 'attribute float aR;uniform float uT,uF,uPR;uniform vec2 uZ;varying float vA;void main(){float t=fract(aR+uT*(.10+.16*uF)*(.6+.8*position.z));float s=.55+t*2.6;float an=position.x*6.283+t*3.5;vec3 p=vec3(cos(an)*s*(.35+.65*position.y),1.35+sin(an)*s*.62*(.3+.7*position.y)+t*.3,mix(uZ.x,uZ.x+uZ.y+3.,t));p.y=max(p.y,.06);vec4 m=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*m;gl_PointSize=min(uPR*(2.+4.*position.y)*(6./max(-m.z,.3)),30.);vA=smoothstep(0.,.1,t)*smoothstep(1.,.8,t)*smoothstep(.3,1.,-m.z)*uF;}',
      fragmentShader: 'varying float vA;void main(){float a=1.-smoothstep(0.,.5,length(gl_PointCoord-.5));gl_FragColor=vec4(vec3(1.5,.95,.42),a*a*vA);}' })); this.fiume.frustumCulled = false; this.fiume.visible = false;
    this.sguardo = new THREE.Vector2(); this.mouse = new THREE.Vector2();
  }
  // dentro il tocco di «Inizia»: il browser permette di suonare più tardi solo a ciò che ha già suonato qui
  sblocca(actx) {
    if (this.v) return; const v = this.v = document.createElement('video'); v.crossOrigin = 'anonymous'; v.playsInline = true; v.preload = 'metadata'; v.src = this.url;
    this.gain = actx.createGain(); this.gain.gain.value = 0; this.actx = actx; actx.createMediaElementSource(v).connect(this.gain); this.gain.connect(actx.destination);
    v.play().then(() => { if (!this.fase) { v.pause(); v.currentTime = 0; } }).catch(() => { });
    v.addEventListener('ended', () => { if (this.fase === 'canta') this.finita?.(); });
    this.tex = new THREE.VideoTexture(v); this.tex.colorSpace = THREE.NoColorSpace; this.tex.generateMipmaps = false; this.tex.minFilter = THREE.LinearFilter;
  }
  scalda() { if (this.v && this.v.preload !== 'auto') this.v.preload = 'auto'; }
  pronta() { return !!this.v && !this.v.error && this.v.readyState >= 3; }
  volume(k, s = .6) { if (this.gain) { const t = this.actx.currentTime, g = this.gain.gain; g.cancelScheduledValues(t); g.setValueAtTime(g.value, t); g.linearRampToValueAtTime(k, t + s); } }
  // quanto è largo il video intorno a chi guarda
  misura(vr) { const c = this.camera; if (vr) { this.uA.value.set(1.3, .73125); return; } const v = Math.tan(c.fov * Math.PI / 360), o = v * c.aspect, w = Math.min(.95 * v * 16 / 9, o * 1.3); this.uA.value.set(w, w * 9 / 16); }
  entra(suono) { this.v.currentTime = 0; this.uV.value = this.tex; this.uS.value = 0; this.volume(suono ? 1 : 0, .4); return this.v.play(); }
  esci() { if (this.v) this.v.pause(); this.uV.value = this.nero; }
  luce(k, dir) { this.velo.visible = k > .002; this.velo.material.uniforms.uV.value = k; if (dir) this.velo.material.uniforms.uD.value.copy(dir); }
  // al computer il velo si stende dopo gli effetti dell'immagine: così l'oro è lo stesso prima e dopo il passaggio
  sopra(renderer) { const a = renderer.autoClear, v = this.velo; this.camera.updateMatrixWorld(); renderer.autoClear = false; this.veloScena.children[0] = v; v.visible = true; renderer.setRenderTarget(null); renderer.render(this.veloScena, this.camera); this.veloScena.children.length = 0; renderer.autoClear = a; }
  aggiorna(dt, renderer, vr) {
    this.uT.value += dt; this.uPR.value = renderer.getPixelRatio() * (vr ? 1.6 : 1);
    if (this.fase !== 'canta' && this.fase !== 'esce') return; this.uS.value += dt;
    const k = this.ril.material.uniforms.uE; k.value = sm(0, 2.6, this.uS.value); this.uK.value = 1;
    this.misura(vr);
    if (!vr) { const t = this.uT.value, a = this.leggero ? .10 : .15; this.sguardo.lerp(this.mouse, 1 - Math.exp(-dt * 2)); this.g.position.x = this.gx + Math.sin(t * .23) * a - this.sguardo.x * .22; this.g.position.y = this.gy + Math.sin(t * .31) * a * .4 + this.sguardo.y * .10; this.g.position.z = this.gz + Math.sin(t * .17) * .12; }
    const x = renderer.xr.enabled, rt = renderer.getRenderTarget(), ac = renderer.autoClear; renderer.xr.enabled = false; renderer.autoClear = false; renderer.setRenderTarget(this.rt); if (this.uS.value < .1) renderer.clear(); renderer.render(this.sfoca, this.orto); renderer.setRenderTarget(rt); renderer.xr.enabled = x; renderer.autoClear = ac;
  }
  posto(p, giro) { this.gx = p.x; this.gy = p.y; this.gz = p.z; this.g.position.copy(p); this.g.rotation.y = giro; }
}
