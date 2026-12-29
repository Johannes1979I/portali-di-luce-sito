// Il menù di Portali di Luce per le pagine fatte a mano (il viaggio nella mostra). Generato da strumenti/comune.py: non modificarlo qui.
(()=>{const R=new URL('..',document.currentScript.src),T=[["Il libro", [["romanzo/", "La storia del romanzo"], ["autore/", "L’autore"], ["editori/", "Editori e stampa"]]], ["Leggi", [["leggi/", "Gli estratti"], ["leggi/prologo/", "Il prologo"], ["leggi/deserto/", "Il deserto di cenere"], ["guida/", "La guida alla lettura"]]], ["Guarda e ascolta", [["#trailer", "Il trailer"], ["ascolta/#canzone", "La canzone «Time will keep us»"], ["ascolta/#musiche", "Il prologo letto e le musiche"], ["mostra/#virtuale", "Il video della mostra"]]], ["I portali", [["portali/", "Tutti gli ottanta portali"], ["cielo/", "La mappa del cielo"], ["portali/#parte-1", "Il tempo profondo"], ["portali/#parte-2", "Gli antenati ed i primi villaggi"], ["portali/#parte-3", "I primi regni, la Grecia e Roma"], ["portali/#parte-4", "Dal Medioevo a Galileo"], ["portali/#parte-5", "Lo sguardo moderno"], ["portali/#parte-6", "Il ritorno"], ["galleria/", "La galleria delle foto"]]], ["La mostra", [["mostra/", "Mostra e scuole"], ["mostra/viaggio/", "Il viaggio nella mostra"]]], ["Altro", [["", "La pagina iniziale"], ["note/", "Note e privacy"], ["@", "Scrivi all’autore"], ["en/", "English version"]]]],P='gianpaolo.zarletti@gmail.com';
const st=document.createElement('style');st.textContent=`
.apri-tutto{display:inline-flex;align-items:center;gap:8px}.apri-tutto svg{width:16px;height:12px;stroke:currentColor;stroke-width:2;fill:none}
.tutto{border:0;padding:0;margin:0;max-width:none;max-height:none;width:100vw;height:100dvh;background:#070911;color:#e1e6ee;overflow:auto;font:400 18px/1.45 Georgia,serif}
.tutto::backdrop{background:#000}.tutto[open]{animation:tutto-su .25s ease-out}@keyframes tutto-su{from{opacity:0}}
.tutto-testa{display:flex;align-items:center;justify-content:space-between;padding:14px 18px;position:sticky;top:0;background:#070911}
.tutto-testa a{font:600 21px/1 Fraunces,Georgia,serif;color:#ffd27a;text-decoration:none}
.tutto .gruppi{display:grid;grid-template-columns:repeat(auto-fit,minmax(15rem,1fr));gap:34px 48px;max-width:76rem;margin:0 auto;padding:24px 24px 60px}
.tutto h2{font:700 12px Instrument,Arial,sans-serif;letter-spacing:.14em;text-transform:uppercase;color:#ffd27a;margin:0 0 10px}
.tutto ul{list-style:none;margin:0;padding:0}.tutto li a{display:block;font:400 21px/1.25 Fraunces,Georgia,serif;color:#e1e6ee;text-decoration:none;padding:8px 0;border-bottom:1px solid rgba(225,230,238,.16)}
.tutto li a:hover,.tutto li a:focus-visible{color:#ffd27a}`;document.head.append(st);
const d=document.createElement('dialog');d.className='tutto';d.setAttribute('aria-label','Tutti i contenuti del sito');
const a=(u,t)=>u==='@'?`<li><a href="mailto:${P}">${t}</a></li>`:`<li><a href="${new URL(u,R).href}">${t}</a></li>`;
d.innerHTML=`<div class="tutto-testa"><a href="${R.href}">Portali di Luce</a><button class="bott" type="button">Chiudi</button></div><nav class="gruppi" aria-label="Tutti i contenuti">${T.map(([n,v])=>`<section><h2>${n}</h2><ul>${v.map(([u,t])=>a(u,t)).join('')}</ul></section>`).join('')}</nav>`;
document.body.append(d);
const b=document.createElement('button');b.type='button';b.className='bott apri-tutto';b.setAttribute('aria-haspopup','dialog');b.innerHTML='<svg viewBox="0 0 20 14" aria-hidden="true"><path d="M1 1h18M1 7h18M1 13h18"/></svg>Menu';
const dx=document.querySelector('.barra .dx');if(dx)dx.append(b);else{b.style.cssText='position:fixed;top:14px;right:18px;z-index:9';document.body.append(b)}
b.onclick=()=>{if(document.pointerLockElement)document.exitPointerLock();d.showModal()};d.querySelector('button').onclick=()=>d.close();d.onclose=()=>b.focus();
d.addEventListener('keydown',e=>e.stopPropagation());d.addEventListener('keyup',e=>e.stopPropagation());   // i tasti del menù non muovono il visitatore
})();
