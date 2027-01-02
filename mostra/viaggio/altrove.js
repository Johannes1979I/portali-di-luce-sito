// Fuori dalla sala (30 dicembre 2026): il rilievo nella cornice, l'ingresso nella foto, il viaggio della luce, Lux sulla mano, i suoni nel loro punto.
// Il motore (viaggio.js) passa qui i suoi pezzi: questo file tiene insieme gli effetti, non la visita.
import * as THREE from 'three';
import { Foto3D, Rilievo, Dentro, Raggio, quantoFa } from './foto3d.js?v=5';
import { Suoni } from './suoni.js?v=1';
const cl = (x, a, b) => Math.min(b, Math.max(a, x)), sm = (a, b, x) => { const t = cl((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }, lerp = (a, b, k) => a + (b - a) * k;

export function creaAltrove(V) {
  const { renderer, scene, camera, rig, LEGGERO, M3, stato, canz, lux, luxPos, luxVel, controllori, occhio, Pannello, $, BASE_VIDEO, vero, scenaExtra } = V;
  const F = new Foto3D(renderer, LEGGERO); F.noise = M3.CONDIVISI.uNoise.value; F.indice().catch(e => console.warn('rilievo', e));
  const X = { F, ril: null, fuori: null, suoni: null, mouse: new THREE.Vector2(), mira: new THREE.Vector2(), ultimo: -1e9, dito: false, premuto: false, barra: false, lux, tocca: matchMedia('(pointer: coarse)').matches };
  const v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), v3 = new THREE.Vector3(), q1 = new THREE.Quaternion(), eu = new THREE.Euler(), m4 = new THREE.Matrix4();

  // ---------- il punto di vista: il mouse, il dito o l'inclinazione del telefono ----------
  const tocca = matchMedia('(pointer: coarse)').matches; let incl = null, base = null, trasc = null;
  addEventListener('pointermove', ev => {
    if (ev.pointerType === 'mouse') { X.mira.set(ev.clientX / innerWidth * 2 - 1, -(ev.clientY / innerHeight * 2 - 1)); X.ultimo = performance.now(); }
    else if (trasc && X.ril) { X.mira.set(cl(trasc.mx - (ev.clientX - trasc.x) / innerWidth * 2.4, -1, 1), cl(trasc.my + (ev.clientY - trasc.y) / innerHeight * 2.4, -1, 1)); X.ultimo = performance.now(); }
  });
  addEventListener('pointerdown', ev => { X.dito = !ev.target.closest?.('button'); trasc = { x: ev.clientX, y: ev.clientY, mx: X.mira.x, my: X.mira.y }; }, true);
  for (const t of ['pointerup', 'pointercancel']) addEventListener(t, () => { X.dito = false; trasc = null; }, true);
  function inclinazione() {   // dentro il tocco: iPhone lo chiede
    if (!tocca || incl) return; const parti = () => { incl = true; addEventListener('deviceorientation', ev => { if (ev.gamma === null || !X.ril || trasc) return; const o = (screen.orientation?.angle || 0), g = Math.abs(o) === 90 ? ev.beta * Math.sign(o) : ev.gamma, b = Math.abs(o) === 90 ? -ev.gamma * Math.sign(o) : ev.beta; if (!base) base = { g, b }; base.g += (g - base.g) * .004; base.b += (b - base.b) * .004; X.mira.set(cl((g - base.g) / 16, -1, 1), cl((b - base.b) / 16, -1, 1)); X.ultimo = performance.now(); }); };
    try { const D = window.DeviceOrientationEvent; if (D?.requestPermission) D.requestPermission().then(r => { if (r === 'granted') parti(); }).catch(() => { }); else if (D) parti(); } catch { }
  }

  // ---------- «In rilievo» ----------
  const barraRil = new Pannello(1.75, .3485, 1180); barraRil.fondo = (g, cv) => { g.textAlign = 'center'; g.font = 'italic 400 34px Crimson, Georgia'; g.fillStyle = '#e9d6ab'; g.shadowColor = '#000'; g.shadowBlur = 8; g.fillText('La profondità è un’interpretazione artistica: la foto vera è quella piatta.', cv.width / 2, 204); g.shadowBlur = 0; g.textAlign = 'left'; };
  barraRil.bott = [{ x: 10, y: 10, w: 560, h: 130, testo: '✕  Torna alla foto', forte: 1, azione: () => chiudiRilievo() }, { x: 610, y: 10, w: 560, h: 130, testo: 'Entra nella foto ▸', azione: () => entraFoto(X.ril.e) }];
  async function inRilievo(e) {
    if (X.ril) { const stessa = X.ril.e === e; chiudiRilievo(); if (stessa) return; } if (X.fuori) return; inclinazione(); base = null; X.mira.set(0, 0); X.ultimo = performance.now() + 900;
    const R = X.ril = { e, r: null, aperto: true, k: 0, pausa: stato.pausa, scheda: V.schedaAperta(e), dist: 3.3 }; stato.pausa = true; V.nascondiScheda(); F.usata = e.n;
    if (vero()) { barraRil.sopra = null; barraRil.disegna(); const m = barraRil.mesh; m.position.set(0, -e.H / 2 - .33, .22).applyMatrix4(e.g.matrix); m.rotation.set(-.25, -e.lato * .42, 0, 'YXZ'); m.visible = true; } else { $('#barra-ril').classList.add('su'); $('#comandi').classList.remove('su'); }
    try { const m = await F.carica(e.n); if (X.ril !== R) return; R.r = new Rilievo(F, e, m, e.tex || e.mat.map); scene.add(R.r.g); X.suoni?.colpo('soffio', e.g.getWorldPosition(v1), .35, { tono: 1.3 }); } catch (x) { console.warn('rilievo', x); if (X.ril === R) chiudiRilievo(); }
  }
  const chiusi = [];
  function chiudiRilievo(resta) {
    const R = X.ril; if (!R) return; X.ril = null; barraRil.mesh.visible = false; $('#barra-ril').classList.remove('su'); if (!X.fuori) $('#comandi').classList.add('su'); if (R.r) chiusi.push(R); X.torna = { k: R.k, e: R.e };
    if (resta) return; stato.pausa = R.pausa; stato.sosta = 0; if (R.scheda) V.mostraScheda(R.e);
  }
  function aggiornaRilievo(dt, vr) {
    const R = X.ril; for (let k = chiusi.length; k--;) if (!chiusi[k].r.aggiorna(dt, false, .8 + chiusi[k].e.luce * .35)) { chiusi[k].r.via(); chiusi.splice(k, 1); }
    if (R) { F.misura(vr); R.e.luce = lerp(R.e.luce, 1, 1 - Math.pow(.15, dt)); if (R.r) { camera.getWorldPosition(v1).applyMatrix4(R.e.mwInv); R.r.aggiorna(dt, true, .8 + R.e.luce * .35, Math.max(1.2, v1.z)); } if (vr && Math.abs(rig.position.z - R.e.zf) > 7) chiudiRilievo(true); }
    // al computer ci si avvicina alla cornice e il mouse sposta gli occhi
    if (vr) { X.torna = null; return; }
    const T = R || X.torna; if (!T) return; T.k = cl(T.k + (R ? dt / 1.5 : -dt / 1.1), 0, 1); if (!R && T.k <= 0) { X.torna = null; camera.position.set(0, V.OCCHI, 0); return; }
    const e = T.e, k = sm(0, 1, T.k), f = Math.tan(camera.fov * Math.PI / 360), fermo = performance.now() - X.ultimo > 2600, t = M3.TEMPO.value; X.mouse.lerp(fermo ? v2.set(Math.sin(t * .55) * .8, Math.sin(t * .37) * .4, 0) : X.mira, 1 - Math.exp(-dt * (fermo ? 1.1 : 5)));
    let d = Math.max(e.H / (2 * f * .74), e.W / (2 * f * camera.aspect * .88)); if (X.fuori?.avvicina) d = lerp(d, .25, X.fuori.avvicina);
    const M = e.g.matrix.elements; v1.setFromMatrixPosition(e.g.matrix); v3.copy(v1).addScaledVector(v2.set(M[8], M[9], M[10]), d).addScaledVector(v2.set(M[0], M[1], M[2]), X.mouse.x * d * .24).addScaledVector(v2.set(M[4], M[5], M[6]), X.mouse.y * d * .16);
    v3.sub(rig.position); camera.position.lerpVectors(v2.set(0, V.OCCHI, 0), v3, k); m4.lookAt(v3.add(rig.position), v1, camera.up); camera.quaternion.slerp(q1.setFromRotationMatrix(m4), k); camera.updateMatrixWorld();
  }

  // ---------- fuori dalla sala: una scena a parte, un velo d'oro per andare e uno per tornare ----------
  const barraF = new Pannello(1.18, .15, 1180); barraF.mesh.removeFromParent();
  function scenaBarra(o, scritte) { barraF.bott = scritte; barraF.sopra = null; barraF.disegna(); o.scena.add(barraF.mesh); }
  // o: { nome, titolo, sotto, scena, prepara() → promessa, dentro(p, giro), aggiorna(dt, vr) → falso quando è finita, via(), tasti, toni, veloDi }
  function vai(o) {
    if (X.fuori) return false; V.primaDiUscire(); X.fuori = Object.assign(o, { fase: 'apre', t: 0, pronta: false, avvicina: 0 }); o.x0 = stato.pausa; stato.pausa = true; $('#comandi').classList.remove('su'); $('#joy').style.visibility = 'hidden'; $('#aiuto').classList.remove('su');
    Promise.resolve(o.prepara?.()).then(() => { o.pronta = true; }).catch(e => { console.warn(o.nome, e); o.fallita = true; }); return true;
  }
  function posto(o) { rig.updateMatrixWorld(true); camera.getWorldPosition(v1); eu.setFromQuaternion(camera.getWorldQuaternion(q1), 'YXZ'); const g = eu.y; o.dentro?.(v1, g); const m = barraF.mesh; m.position.set(v1.x - Math.sin(g) * 1.55, v1.y - 1.05, v1.z - Math.cos(g) * 1.55); m.rotation.set(-.62, g, 0, 'YXZ'); o.p0 = v1.clone(); o.giro = g; }
  function passa(o) {
    o.fase = 'dentro'; o.t = 0; o.riposa = 2; o.toni0 = renderer.toneMapping; if (!o.toni) renderer.toneMapping = THREE.NoToneMapping; o.cam0 = camera.position.clone(); if (!vero()) camera.position.set(0, V.OCCHI, 0); o.scena.add(rig, lux); for (const c of controllori) o.scena.add(c.userData.punto); if (X.ril) chiudiRilievo(true); X.torna = null; for (const R of chiusi.splice(0)) R.r.via();
    occhio.yaw = occhio.pitch = 0; if (!vero()) camera.quaternion.identity(); document.body.classList.add('fuori'); $('#dove').innerHTML = `<b>${o.titolo || ''}</b>${o.sotto || ''}`; const B = $('#esci-fuori'); B.hidden = false; B.textContent = o.esci || 'Esci ✕'; const L = $('#luce-fuori'); L.hidden = !o.altro; if (o.altro) L.textContent = o.altro.testo; X.suoni?.colpo('soffio', null, .3);
  }
  function esci() { const o = X.fuori; if (!o || o.fase === 'esce' || o.fase === 'torna') return; if (o.fase === 'apre') { o.annulla = true; return; } o.fase = 'esce'; o.t = 0; barraF.mesh.visible = false; o.prima?.(); }
  function torna(o) {
    renderer.toneMapping = o.toni0; scene.add(rig, lux); for (const c of controllori) scene.add(c.userData.punto); barraF.mesh.removeFromParent(); if (!vero()) camera.position.set(0, V.OCCHI, 0); occhio.yaw = occhio.pitch = 0; o.via?.(); luxPos.copy(V.postoLux()); luxVel.set(0, 0, 0); o.fase = 'torna'; o.t = 0; document.body.classList.remove('fuori'); $('#esci-fuori').hidden = $('#luce-fuori').hidden = true; $('#joy').style.visibility = ''; V.aggiornaDove();
  }
  function finita(o) { X.fuori = null; canz.luce(0); stato.pausa = o.x0; stato.sosta = 0; $('#comandi').classList.add('su'); o.poi?.(); }
  // vero quando a disegnare è la scena di fuori
  function aggiornaFuori(dt, vr) {
    const o = X.fuori; if (!o) return false; o.t += dt; const t = o.t;
    if (o.fase === 'apre') {
      const D = o.apre ?? 1.5; o.avvicina = o.foto && !vr ? sm(D * .35, D, t) : 0; camera.getWorldDirection(v1); canz.luce(sm(D * .3, D, t), v1);
      if (o.annulla || o.fallita || t > 25) { o.fase = 'torna'; o.t = 0; if (X.ril) chiudiRilievo(true); $('#joy').style.visibility = ''; return false; } if (t > D && o.pronta) passa(o); else return false;
    }
    if (o.fase === 'torna') { camera.getWorldDirection(v1); canz.luce(1 - sm(.1, 1.3, t), v1); if (t > 1.35) finita(o); return false; }
    if (!vr) camera.quaternion.slerp(q1.setFromEuler(eu.set(occhio.pitch + (o.alza || 0), occhio.yaw, o.rolla || 0, 'YXZ')), 1 - Math.pow(.002, dt));
    if (o.riposa && !--o.riposa) { posto(o); if (vr && o.bott && o.fase === 'dentro') { scenaBarra(o, o.bott); barraF.mesh.visible = true; } }
    F.misura(vr); F.uT.value += dt; if (!vr) X.mouse.lerp(X.mira, 1 - Math.exp(-dt * 2)); if (vr) { rig.updateMatrixWorld(true); V.levette(dt); V.aggiornaRaggi(); }
    const va = o.p0 ? o.aggiorna(dt, vr, X.mouse) : true; if (va === false && o.fase === 'dentro') esci();
    // Lux resta accanto, un poco avanti
    if (o.p0) { const T = M3.TEMPO.value; if (o.lux) o.lux(v2, T); else { v2.set(-1.05, .22, -2.5).applyAxisAngle(camera.up, o.giro).add(o.p0); v2.y += Math.sin(T * 1.1) * .08; } const mano = V.manoLux(v3); if (mano) v2.copy(v3); lux.position.lerp(v2, 1 - Math.exp(-dt * (mano ? 7 : 2.2))); }
    camera.getWorldDirection(v1); if (!o.velo) canz.luce(Math.max(o.fase === 'dentro' ? 1 - sm(.05, 1.8, t) : sm(0, 1, t), o.lampo || 0), v1); if (o.fase === 'esce' && t > 1.05) { torna(o); }
    return true;
  }

  // ---------- «Entra nella foto» ----------
  function entraFoto(e) {
    if (X.fuori) return; if (!X.ril || X.ril.e !== e) inRilievo(e); const R = X.ril, sch = R?.scheda, pa = R?.pausa; let D = null; barraRil.mesh.visible = false; $('#barra-ril').classList.remove('su');
    const o = { nome: 'foto', foto: true, e, titolo: V.esc(e.f.nome), sotto: 'Dentro la foto', apre: 2.6, esci: 'Esci dalla foto ✕', altro: { testo: 'Torna con la sua luce ▸', fai: () => { o.conLuce = true; esci(); } },
      bott: [{ x: 10, y: 10, w: 560, h: 130, testo: 'Torna con la sua luce ▸', azione: () => o.altro.fai() }, { x: 610, y: 10, w: 560, h: 130, testo: '✕  Esci dalla foto', forte: 1, azione: () => esci() }],
      prepara: async () => { const m = await F.carica(e.n); D = new Dentro(F, m); o.scena = D.scena; }, dentro: (p, g) => D.posto(p, g), aggiorna: (dt, vr, mouse) => { D.aggiorna(dt, vr ? null : mouse); }, via: () => D.via(),
      poi: () => { stato.pausa = pa ?? o.x0; if (o.conLuce) return conLaLuce(e, sch); if (sch) V.mostraScheda(e); } };
    if (!vai(o)) return; o.x0 = pa ?? false;
  }
  // ---------- «Viaggia con la luce» ----------
  async function conLaLuce(e, sch) {
    if (X.fuori) return; if (X.ril) chiudiRilievo(true); let R = null; sch = sch ?? V.schedaAperta(e); V.nascondiScheda();
    const o = { nome: 'luce', e, titolo: 'Il viaggio della luce', sotto: V.esc(e.f.nome), apre: 1.1, esci: 'Arriva subito ✕', bott: [{ x: 310, y: 10, w: 560, h: 130, testo: 'Arriva subito ✕', forte: 1, azione: () => esci() }],
      prepara: async () => {
        const I = await F.indice(), m = await F.carica(e.n), A = m.I.anni, data = e.f.scatto?.data || '', anno = +(data.match(/\d{4}/) || [2026])[0];
        const altri = Object.entries(I).filter(([n, i]) => n !== e.n && i.evento && i.anni < A * .93 && i.anni > (A > 1 ? 1 : 0)).map(([n, i]) => ({ n, anni: i.anni, testo: i.evento })).sort((a, b) => b.anni - a.anni), ev = [{ n: e.n, anni: A, testo: m.I.evento || (e.f.sigillo ? 'Questo portale si apre leggendo il libro.' : e.f.partenza) }];
        // quattro tappe ben distanti: il tempo si divide in parti uguali come lo vede il contatore
        const passi = 4; for (let k = 1; k <= passi && altri.length; k++) { const a = A * Math.pow((A > 1 ? 8 : A * .01) / A, k / (passi + .6)); let b = null; for (const x of altri) if (x.anni < ev[ev.length - 1].anni * .97 && (!b || Math.abs(Math.log(x.anni / a)) < Math.abs(Math.log(b.anni / a)))) b = x; if (b) ev.push(b); }
        R = new Raggio(F, m, ev, data ? `La luce arriva nel telescopio: ${data}` : 'La luce arriva nel telescopio'); R.anno = anno; R.nuovo = x => { if (x) X.suoni?.campanella(v1.set(0, 1.6, 0).add(o.p0 || v2.set(0, 0, 0)).addScaledVector(camera.getWorldDirection(v3), 3), .07); V.vibra(.25, 60); }; o.scena = R.scena;
      }, dentro: (p, g) => { R.posto(p, g); X.suoni?.fonte('vento', null, .5, { filtro: 900, tono: 1.4, sfuma: 2 }).then(f => { o.vento = f; }); }, aggiorna: (dt, vr) => { const va = R.aggiorna(dt, !vr && camera.aspect < 1); o.vento?.f?.frequency.setTargetAtTime(350 + 22 * R.U.uV.value, X.suoni.x.currentTime, .1); return va; },
      lux: (v, T) => v.set(-.62 + Math.sin(T * .7) * .12, -.12 + Math.sin(T * 1.3) * .08, -2.9).applyAxisAngle(camera.up, o.giro).add(o.p0), prima: () => o.vento?.via(1), via: () => R.via(), poi: () => { if (sch) V.mostraScheda(e); } };
    const p = stato.pausa; if (vai(o)) o.x0 = p;
  }

  // ---------- gli anni che scorrono mentre si cammina da una foto all'altra ----------
  const cvA = document.createElement('canvas'); cvA.width = 640; cvA.height = 96; const txA = new THREE.CanvasTexture(cvA); txA.colorSpace = THREE.SRGBColorSpace; txA.generateMipmaps = false; txA.minFilter = THREE.LinearFilter;
  const conta = new THREE.Sprite(new THREE.SpriteMaterial({ map: txA, transparent: true, depthWrite: false, fog: false, toneMapped: false, opacity: 0 })); conta.scale.set(1.15, .1725, 1); conta.visible = false; conta.renderOrder = 8; scene.add(conta); let sA = 0;
  function aggiornaAnni(dt) {
    const T = V.tappe[stato.tappa], P = V.ultimaFoto(); let a = 0, val = 0; if (stato.modo === 'viaggio' && T && T.tipo === 'foto' && P && P !== T.e && F.I && T.e.k + T.e.i > 0) { const x = F.I[P.n]?.anni, y = F.I[T.e.n]?.anni; if (x && y && Math.max(x, y) > 1) { const k = sm(.12, .9, stato.t); val = Math.exp(lerp(Math.log(x), Math.log(y), k)); a = sm(.05, .2, stato.t) * (1 - sm(.88, 1, stato.t)); } }
    conta.visible = a > .01; if (!conta.visible) return; conta.material.opacity = a * .85; conta.position.copy(lux.position); conta.position.y -= .27;
    if ((sA += dt) > .07) { sA = 0; const g = cvA.getContext('2d'); g.clearRect(0, 0, 640, 96); g.textAlign = 'center'; g.font = '400 56px Fraunces, Georgia'; g.shadowColor = '#000'; g.shadowBlur = 10; g.fillStyle = '#ffd98c'; g.fillText(quantoFa(val), 320, 64); txA.needsUpdate = true; }
  }

  // ---------- i suoni ----------
  let sFuoco = null, sVento = null, sFoto = null, tS = 0, luxPrima = new THREE.Vector3();
  function accendiSuoni(actx, uscita) { if (X.suoni || !actx) return; try { X.suoni = new Suoni(actx, uscita); X.suoni.vento(); for (const n of ['soffio', 'tic']) X.suoni.prendi(n).catch(() => { }); } catch (e) { console.warn('suoni', e); } }
  async function aggiornaSuoni(dt, S, i) {
    const s = X.suoni; if (!s || s.x.state !== 'running') return; s.ascolta(camera); if ((tS += dt) < .25) return; tS = 0; camera.getWorldPosition(v1); const letta = i === 0 && stato.s > V.ere[0].zFine;      // durante la lettura del prologo i suoni restano bassissimi
    const g = letta ? .3 : 1, fuori = !!X.fuori || V.altraScena();
    // il fuoco più vicino, se siamo nel mondo di un'era
    let f = null, d = 1e9; if (S > .3 && !fuori) for (const l of V.fuochi(i)) if (l[3] > .45) { const q = Math.hypot(l[0] - v1.x, l[2] - v1.z); if (q < d) { d = q; f = l; } }
    if (f && d < 20) { v2.set(f[0], f[1] + .2, f[2]); if (!sFuoco) { sFuoco = s.fonte('fuoco', v2, .55 * g, { ref: 1.6, cade: 1.5 }); } else { const F = await sFuoco; F.sposta(v2); F.volume(.55 * g, 1); } } else if (sFuoco) { const x = sFuoco; sFuoco = null; (await x).via(1.2); }
    // il vento, da dove si apre il paesaggio
    if (S > .3 && !fuori) { const a = M3.TEMPO.value * .05; v2.set(v1.x + Math.sin(a) * 7, 3, v1.z - 7); if (!sVento) sVento = s.fonte('vento', v2, .16 * g, { ref: 5, filtro: 620, sfuma: 3 }); else { const w = await sVento; w.sposta(v2); w.volume(.16 * g * S, 2); } } else if (sVento) { const x = sVento; sVento = null; (await x).via(2); }
    // ogni foto sussurra il suono del suo portale
    const e = !fuori && !letta && V.fotoVicina(); if (sFoto && sFoto.n !== (e && e.n)) { const x = sFoto; sFoto = null; x.p.then(w => w.via(1.5)); s.lascia('foto' + x.n); } if (e && !sFoto) sFoto = { n: e.n, p: s.fonte('foto' + e.n, e.g.getWorldPosition(v2), .32, { url: `${BASE_VIDEO}asset/${e.n}/ambiente.m4a`, ref: 1.1, cade: 1.8, sfuma: 2.5 }) };
  }

  // ---------- Lux sulla mano ----------
  // Palmo in su davanti a sé: Lux scende e ci si posa, il manipolo batte piano come un cuore.
  const prese = [0, 1].map(k => { const g = renderer.xr.getControllerGrip(k), h = renderer.xr.getHand(k); rig.add(g, h); return { g, h, t: 0 }; }); let posata = null, tBatte = 0;
  V.vibra = (forza, ms, quale) => { const s = renderer.xr.getSession(); if (!s) return; for (const src of s.inputSources) if (!quale || src === quale) try { (src.gamepad?.hapticActuators?.[0]?.pulse?.(forza, ms) || src.gamepad?.vibrationActuator?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: forza, weakMagnitude: forza }))?.catch?.(() => { }); } catch { } };
  V.manoLux = out => {
    if (window.__manoFinta) { out.copy(window.__manoFinta); return true; } if (!renderer.xr.isPresenting) return null; let scelta = null; camera.getWorldPosition(v1);
    prese.forEach((p, k) => {
      const src = controllori[k].userData.src; if (!src) { p.t = 0; return; } const des = src.handedness === 'right', polso = src.hand && p.h.joints?.['middle-finger-metacarpal']; const o = polso || p.g; if (!o.visible && !polso) { p.t = 0; return; }
      o.updateWorldMatrix(true, false); p.p = p.p || new THREE.Vector3(); p.p.setFromMatrixPosition(o.matrixWorld); v2.set(polso ? 0 : des ? -1 : 1, polso ? -1 : 0, 0).transformDirection(o.matrixWorld); const su = v2.y > (p === posata ? .55 : .78) && p.p.y > v1.y - .85 && p.p.y < v1.y + .1; p.t = su ? p.t + 1 / 72 : 0; if (p.t > .35 && (!scelta || p === posata)) { scelta = p; p.src = src; }
    });
    if (scelta) { out.copy(scelta.p); out.y += .15; } if (scelta !== posata) { posata = scelta; if (scelta) { V.vibra(.35, 90, scelta.src); X.suoni?.campanella(out, .1); tBatte = 0; } } return scelta ? true : null;
  };
  X.batte = dt => { if (!posata) return; tBatte += dt; if (tBatte > 1.15) { tBatte = 0; V.vibra(.10, 45, posata.src); setTimeout(() => posata && V.vibra(.06, 40, posata.src), 170); } };
  // al computer: un clic su Lux e Lux si avvicina
  X.toccaLux = (o, d) => { v1.copy(lux.position).sub(o); const t = v1.dot(d); if (t < 0 || t > 12) return false; v2.copy(o).addScaledVector(d, t); if (v2.distanceTo(lux.position) > .13 + t * .02) return false; X.luxVicina = performance.now() + 5200; X.suoni?.campanella(lux.position, .12); return true; };
  // la campanella quando Lux arriva da qualche parte, ogni tanto
  let tCamp = 6; X.voceLux = dt => { tCamp -= dt; const v = luxPrima.distanceTo(lux.position) / Math.max(dt, .001); luxPrima.copy(lux.position); if (tCamp < 0 && v > 1.2 && X.suoni && !X.fuori && stato.s < V.ere[0].zFine) { tCamp = 9 + Math.random() * 9; X.suoni.campanella(lux.position, .05); } };

  $('#esci-fuori').onclick = esci; $('#luce-fuori').onclick = () => X.fuori?.altro?.fai(); $('#ril-esci').onclick = () => chiudiRilievo(); $('#ril-entra').onclick = () => X.ril && entraFoto(X.ril.e);
  // B o Y, il manico, Esc: un passo indietro
  X.indietro = () => { if (X.fuori) { (X.fuori.passo || esci)(); return true; } if (X.ril) { chiudiRilievo(); return true; } return false; };
  X.riposa = () => { if (X.fuori && X.fuori.fase === 'dentro') X.fuori.riposa = 4; if (X.ril) chiudiRilievo(true); };
  return Object.assign(X, { inRilievo, chiudiRilievo, aggiornaRilievo, vai, esci, aggiornaFuori, entraFoto, conLaLuce, aggiornaAnni, accendiSuoni, aggiornaSuoni, barraRil, barraF, inclinazione });
}
