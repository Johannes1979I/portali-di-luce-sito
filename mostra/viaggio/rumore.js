// Il Rumore nella biblioteca (30 dicembre 2026): cinque foto si spengono una dopo l'altra; chi si ferma a guardarle le riaccende.
import * as THREE from 'three';
const cl = (x, a, b) => Math.min(b, Math.max(a, x)), sm = (a, b, x) => { const t = cl((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// ---------- le poche parole di Lux: in basso sullo schermo, davanti agli occhi nel visore ----------
export function creaVoce(V) {
  const P = new V.Pannello(1.7, .34, 1700, V.rig), eu = new THREE.Euler(); let t = 0, d = 0, giro = 0; P.mesh.renderOrder = 22; P.mesh.material.opacity = 0; const D = V.$('#voce');
  P.fondo = (g, cv) => { g.textAlign = 'center'; g.shadowColor = '#000'; g.shadowBlur = 22; g.fillStyle = '#ffe9bf'; let px = 88; do g.font = `italic 400 ${px}px Crimson, Georgia`; while (g.measureText(P.testo).width > 1640 && --px > 30); for (let k = 0; k < 3; k++) g.fillText(P.testo, cv.width / 2, 200); g.shadowBlur = 0; g.textAlign = 'left'; };
  return { di(testo, sec = 5) { P.testo = testo; t = 0; d = sec; if (V.vero()) { P.disegna(); P.mesh.visible = true; giro = eu.setFromQuaternion(V.camera.quaternion, 'YXZ').y; } else { D.textContent = testo; D.classList.add('su'); } }, zitta() { t = Math.max(t, d - .6); },
    aggiorna(dt) { if (!d) return; t += dt; if (t > d) { d = 0; P.mesh.visible = false; D.classList.remove('su'); return; } const m = P.mesh; if (!m.visible) return; m.material.opacity = sm(0, .5, t) * (1 - sm(d - .7, d, t)); const y = eu.setFromQuaternion(V.camera.quaternion, 'YXZ').y; giro += Math.atan2(Math.sin(y - giro), Math.cos(y - giro)) * (1 - Math.exp(-dt * 2.2)); const c = V.camera.position; m.position.set(c.x - Math.sin(giro) * 2.1, c.y - .52, c.z - Math.cos(giro) * 2.1); m.rotation.set(-.2, giro, 0, 'YXZ'); } };
}

const FOTO = ['17', '42', '61', '45', '19'], ANG = [-1.02, -.51, 0, .51, 1.02], R = 2.55, L = 1.02;
export function creaRumore(V, X) {
  const tappa = V.tappe.findIndex(t => t.tipo === 'rumore'), s0 = V.tappe[tappa].s, g = new THREE.Group(); g.visible = false; V.scene.add(g); const q = [], uT = V.M3.TEMPO, d1 = new THREE.Vector3(), d2 = new THREE.Vector3(), ray = new THREE.Raycaster();
  const O = { attivo: false, fatto: false, tappa, s: s0 }; let t = 0, fine = 0, fermo = 0, sFr = null, caricate = null, ultimo = null, buio = 0, detto = 0;
  const oro = new THREE.MeshBasicMaterial({ color: 0x8a6426, fog: false, transparent: true });
  FOTO.forEach((n, k) => {
    const u = { tF: { value: null }, uT, uL: { value: 1 }, uA: { value: 0 }, uG: { value: 0 }, uAr: { value: 1.5 } }, a = ANG[k], w = new THREE.Group(); w.position.set(Math.sin(a) * R, 1.62 + (k % 2 ? .16 : -.02), -Math.cos(a) * R); w.rotation.y = -a;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(L, L / 1.5), new THREE.ShaderMaterial({ transparent: true, fog: false, uniforms: u, vertexShader: 'varying vec2 vU;void main(){vU=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      // la grana è a blocchi, come nel romanzo: mangia la foto un quadretto alla volta e così la rende
      fragmentShader: `uniform sampler2D tF;uniform float uT,uL,uA,uG,uAr;varying vec2 vU;float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
        void main(){vec2 b=vec2(60.,40.),q=floor(vU*b);vec2 p=(vU-.5)*vec2(min(1.,1.5/uAr),min(1.,uAr/1.5))+.5;vec3 c=texture2D(tF,p).rgb;float r=h(q),v=smoothstep(r-.04,r+.04,uL*1.08-.04);float t=floor(uT*13.);vec3 gr=vec3(h(q+t*.37))*vec3(.22,.225,.24)*(.55+.6*h(floor(vU*vec2(9.,6.))+floor(uT*5.)));
          float l=dot(c,vec3(.3,.6,.1));gr+=l*.10;float o=exp(-abs(r-uL)*26.)*step(.02,uL)*step(uL,.98)*uG;c=mix(gr,c,v)+vec3(1.,.72,.3)*o*.9;gl_FragColor=vec4(c,uA);
          #include <colorspace_fragment>
        }` })); m.renderOrder = 7;
    const co = new THREE.Mesh(new THREE.PlaneGeometry(L + .07, L / 1.5 + .07), oro.clone()); co.position.z = -.012; co.renderOrder = 6; w.add(co, m); g.add(w); q.push({ n, u, w, co, luce: 1, salva: false, k });
  });
  const barra = new V.Pannello(.62, .13, 620, g); barra.bott = [{ x: 8, y: 8, w: 604, h: 114, testo: 'Passa oltre ▸', azione: () => O.salta() }]; barra.mesh.position.set(0, .82, -1.5); barra.mesh.rotation.x = -.6;
  O.scalda = () => caricate || (caricate = Promise.all(q.map(async f => { const b = await createImageBitmap(await (await fetch(`../../foto/${f.n}-1000.webp`)).blob(), { imageOrientation: 'flipY' }), t = new THREE.Texture(b); t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; f.u.tF.value = t; f.u.uAr.value = b.width / b.height; V.renderer.initTexture(t); })).catch(e => { console.warn('rumore', e); caricate = null; }));
  O.inizia = async () => {
    if (O.attivo) return; O.attivo = true; t = fine = fermo = detto = 0; ultimo = null; for (const f of q) { f.luce = 1; f.salva = false; f.u.uA.value = 0; } await O.scalda(); if (!O.attivo) return;
    g.position.set(V.rig.position.x, 0, V.stato.s); g.visible = true; O.pronto = true; V.brano(6); X.suoni?.prendi('fruscio').catch(() => { }); if (V.vero()) { barra.disegna(); barra.mesh.visible = true; } else { V.$('#oltre').hidden = false; V.$('#oltre').onclick = O.salta; }
  };
  O.salta = () => { if (!fine) { fine = .001; O.salto = true; } };
  function chiudi() { O.attivo = O.pronto = false; O.fatto = true; g.visible = false; barra.mesh.visible = false; V.$('#oltre').hidden = true; V.brano(null); sFr?.then(f => f.via(1)); sFr = null; const p = V.stato; if (!p.libero && p.tappa === tappa) V.vaiTappa(tappa + 1); }
  O.aggiorna = (dt, vr) => {
    const p = V.stato; if (!O.attivo) { if (Math.abs(p.s - s0) < 26 && !O.fatto) O.scalda(); if (!O.fatto && !X.fuori && ((p.modo === 'sosta' && p.tappa === tappa) || (p.libero && Math.abs(p.s - s0) < 1.1 && Math.abs(p.x) < 1.6))) O.inizia(); }
    else if (O.pronto) {
      if (Math.abs(p.s - s0) > 5 && !fine) O.salta(); t += dt; V.occhio.ultimo = performance.now(); let accese = 0, guardata = null, best = vr ? .23 : .30;
      // dove si guarda: gli occhi, oppure il mouse se si muove
      if (!vr && matchMedia('(pointer: fine)').matches && performance.now() - X.ultimo < 6000) { ray.setFromCamera(X.mira, V.camera); d1.copy(ray.ray.direction); } else V.camera.getWorldDirection(d1); V.camera.getWorldPosition(d2);
      if (t > 8.2 && !fine) for (const f of q) { const w = f.w.getWorldPosition(new THREE.Vector3()).sub(d2).normalize().angleTo(d1); if (w < best) { best = w; guardata = f; } }
      fermo = guardata && !guardata.salva ? 0 : fermo + dt; const aiuto = fermo > 26 ? q.find(f => !f.salva) : null;    // chi non sa che fare: dopo un poco Lux ne riaccende una da sé
      for (const f of q) {
        const spegni = 2.2 + f.k * 1.05; if (t < spegni) f.luce = 1; else if (!f.spenta || t < spegni + .8) { if (!f.spenta || f.giro !== O.giro) { f.spenta = true; f.giro = O.giro; X.suoni?.colpo('tic', f.w.getWorldPosition(d2), .8); } f.luce = 1 - sm(0, .8, t - spegni); }
        else if (!f.salva && !fine) { f.luce = cl(f.luce + (f === guardata ? dt / 3.1 : f === aiuto ? dt / 3 : -dt / 1.6), 0, 1); if (f === guardata) V.vibra?.(.04 + f.luce * .12, 20); if (f.luce >= 1) { f.salva = true; fermo = 0; X.suoni?.campanella(f.w.getWorldPosition(d2), .16); V.vibra?.(.4, 120); } }
        if (fine) f.luce = Math.max(f.luce, sm(0, 1, fine)); accese += f.salva ? 1 : 0; const u = f.u; u.uL.value = f.luce; u.uG.value = f === guardata || fine ? 1 : .25; u.uA.value = sm(.1 + f.k * .12, 1.2 + f.k * .12, t) * (1 - sm(3.4, 4.6, fine)); f.co.material.opacity = u.uA.value; f.co.material.color.setRGB(.10 + .62 * f.luce, .08 + .42 * f.luce, .07 + .12 * f.luce); f.w.position.y = 1.62 + (f.k % 2 ? .16 : -.02) + Math.sin(uT.value * .8 + f.k) * .018 + sm(3.2, 4.6, fine) * .5;
      }
      if (t > 7.6 && detto < 1) { detto = 1; V.voce.di('È il Rumore. Vuole che tu passi oltre.', 5.5); } if (t > 13.6 && detto < 2 && !fine) { detto = 2; if (!accese) V.voce.di('Non avere fretta: scegline una e guardala.', 6); }
      if (accese === 5 && !fine) fine = .001; if (fine) { if (detto < 3) { detto = 3; if (!O.salto) V.voce.di('Vedi? Bastava restare.', 4.5); O.salto = false; X.suoni?.campanella(X.lux.position, .2); } fine += dt; if (fine > 4.8) chiudi(); }
      if (!sFr && t > 1.8 && X.suoni) sFr = X.suoni.fonte('fruscio', null, .5, { sfuma: 2 }); if (sFr && t > 1.8) sFr.then(f => f.volume(fine ? 0 : .55 * (1 - accese / 5.5), .6)); ultimo = guardata; O.guardata = ultimo; O.accese = accese;
    }
    const vb = O.pronto ? sm(2, 7.6, t) * (1 - (O.accese || 0) * .1) * (1 - sm(0, 2.6, fine)) : 0; if (vb || buio) { buio = vb; V.M3.BUIO.value = 1 - .72 * vb; V.M3.GRIGIO.value = .92 * vb; V.costellazioni(1 - vb); }
  };
  O.rifai = () => { O.fatto = false; O.giro = (O.giro || 0) + 1; }; O.giro = 1; return O;
}
