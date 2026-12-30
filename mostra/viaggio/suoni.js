// I suoni nello spazio (30 dicembre 2026): ogni suono viene dal suo punto e, girando la testa, resta dov'è.
import * as THREE from 'three';
const v = new THREE.Vector3(), a = new THREE.Vector3(), u = new THREE.Vector3(), q = new THREE.Quaternion();
export class Suoni {
  constructor(actx, uscita, base = 'asset/rumore/') { this.x = actx; this.base = base; this.b = {}; this.fonti = new Set(); this.out = actx.createGain(); this.out.gain.value = .9; const c = actx.createDynamicsCompressor(); c.threshold.value = -14; this.out.connect(c); c.connect(uscita); }
  async prendi(nome, url) { return this.b[nome] || (this.b[nome] = fetch(url || `${this.base}${nome}.m4a`).then(r => { if (!r.ok) throw r.status; return r.arrayBuffer(); }).then(d => this.x.decodeAudioData(d)).catch(e => { delete this.b[nome]; throw e; })); }
  lascia(nome) { delete this.b[nome]; }
  panner(p, ref = 1.2, cade = 1.3) { const n = new PannerNode(this.x, { panningModel: 'HRTF', distanceModel: 'inverse', refDistance: ref, rolloffFactor: cade, maxDistance: 60 }); if (p) this.metti(n, p); return n; }
  metti(n, p) { const t = this.x.currentTime; for (const [k, w] of [['positionX', p.x], ['positionY', p.y], ['positionZ', p.z]]) n[k].setTargetAtTime(w, t, .04); }
  // un colpo solo
  async colpo(nome, p, vol = 1, { ref = 1.5, tono = 1, tra = 0 } = {}) { try { const s = this.x.createBufferSource(); s.buffer = await this.prendi(nome); s.playbackRate.value = tono; const g = this.x.createGain(); g.gain.value = vol; s.connect(g); if (p) { const n = this.panner(p, ref); n.positionX.value = p.x; n.positionY.value = p.y; n.positionZ.value = p.z; g.connect(n); n.connect(this.out); } else g.connect(this.out); s.start(this.x.currentTime + tra); return s; } catch { } }
  // un suono che dura: si sposta e si sfuma. `filtro`: taglio in Hz
  async fonte(nome, p, vol = 1, { ref = 1.2, cade = 1.3, url, filtro, sfuma = .8, tono = 1 } = {}) {
    const f = { nome, vol, viva: true, p: p && p.clone() }; this.fonti.add(f);
    f.volume = (k, s = .5) => { f.vol = k; if (f.g) f.g.gain.setTargetAtTime(k, this.x.currentTime, s / 3); }; f.via = (s = .6) => { if (!f.viva) return; f.viva = false; this.fonti.delete(f); if (f.g) { f.g.gain.setTargetAtTime(0, this.x.currentTime, s / 3); f.s.stop(this.x.currentTime + s + .3); } }; f.sposta = w => { if (!f.p) f.p = new THREE.Vector3(); f.p.copy(w); if (f.n) this.metti(f.n, w); };
    try {
      const b = await this.prendi(nome, url); if (!f.viva) return f; const s = f.s = this.x.createBufferSource(); s.buffer = b; s.loop = true; s.playbackRate.value = tono; const g = f.g = this.x.createGain(); g.gain.value = 0; g.gain.setTargetAtTime(f.vol, this.x.currentTime, sfuma / 3); let c = s;
      if (filtro) { const w = f.f = this.x.createBiquadFilter(); w.type = 'lowpass'; w.frequency.value = filtro; c.connect(w); c = w; } c.connect(g); if (f.p) { f.n = this.panner(f.p, ref, cade); g.connect(f.n); f.n.connect(this.out); } else g.connect(this.out); s.start(0, Math.random() * b.duration);
    } catch { f.viva = false; this.fonti.delete(f); } return f;
  }
  // la voce di Lux: tre note di vetro, mai le stesse
  campanella(p, vol = .12) { const t = this.x.currentTime, n = this.panner(p, 1.4), sc = [523.25, 587.33, 659.25, 783.99, 880, 1046.5]; n.connect(this.out); n.positionX.value = p.x; n.positionY.value = p.y; n.positionZ.value = p.z; let i = Math.floor(Math.random() * 3); for (let k = 0; k < 3; k++) { i = Math.min(5, Math.max(0, i + (Math.random() < .3 ? -1 : 1))); for (const [m, w, d] of [[1, 1, 1.6], [2.76, .28, .7], [5.4, .10, .35]]) { const o = this.x.createOscillator(), g = this.x.createGain(), a0 = t + k * .13; o.frequency.value = sc[i] * m; g.gain.setValueAtTime(0, a0); g.gain.linearRampToValueAtTime(vol * w, a0 + .012); g.gain.exponentialRampToValueAtTime(.0001, a0 + d); o.connect(g); g.connect(n); o.start(a0); o.stop(a0 + d + .05); } } }
  // il vento: rumore dolce filtrato, calcolato qui
  vento() { if (this.b.vento) return; const S = this.x.sampleRate, n = S * 9, b = this.x.createBuffer(1, n, S), d = b.getChannelData(0); let z = 0, w = 0; for (let k = 0; k < n; k++) { z += (Math.random() * 2 - 1 - z) * .045; w += (z - w) * .25; d[k] = w * 6 * (.55 + .45 * Math.sin(k / n * 6.2832 * 2) * Math.sin(k / n * 6.2832 * 3 + 1)); } const f = S >> 1; for (let k = 0; k < f; k++) d[k] = d[k] * (k / f) + d[n - f + k] * (1 - k / f); this.b.vento = Promise.resolve(b); }
  ascolta(camera) { camera.getWorldPosition(v); camera.getWorldQuaternion(q); a.set(0, 0, -1).applyQuaternion(q); u.set(0, 1, 0).applyQuaternion(q); const L = this.x.listener, t = this.x.currentTime; if (L.positionX) { for (const [k, w] of [['positionX', v.x], ['positionY', v.y], ['positionZ', v.z], ['forwardX', a.x], ['forwardY', a.y], ['forwardZ', a.z], ['upX', u.x], ['upY', u.y], ['upZ', u.z]]) L[k].setTargetAtTime(w, t, .02); } else { L.setPosition(v.x, v.y, v.z); L.setOrientation(a.x, a.y, a.z, u.x, u.y, u.z); } }
}
