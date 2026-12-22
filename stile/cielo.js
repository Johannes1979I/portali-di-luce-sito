// La mappa del cielo: toccando un portale si apre la sua foto; dalla foto, il video (il pulsante [data-portale] di sito.js)
(()=>{const D=JSON.parse(document.getElementById('dati-cielo').textContent),d=document.getElementById('scheda-cielo'),q=s=>d.querySelector(s);
let ultimo=null;
document.querySelectorAll('.punto').forEach(b=>b.onclick=()=>{const n=b.dataset.n,p=D[n];ultimo=b;
 const f=q('[data-foto]');f.src='../foto/'+n+'-1000.webp';f.srcset='../foto/'+n+'-1000.webp 1000w, ../foto/'+n+'-2000.webp 2000w';f.sizes='(max-width:700px) 100vw, 46rem';f.alt=p.nome+', fotografia di Gianpaolo Zarletti';
 q('[data-cost]').textContent='Portale '+n+' · '+p.cost;q('[data-nome]').textContent=p.nome;q('[data-quando]').textContent='La sua luce è partita: '+p.quando;
 const v=q('[data-video]');v.dataset.portale=p.cartella;v.hidden=p.sig;q('[data-sig]').hidden=!p.sig;q('[data-pagina]').href='../portali/'+p.id+'/';
 d.showModal();});
q('.chiudi').onclick=()=>d.close();
d.addEventListener('click',e=>{if(e.target===d)d.close()});
d.addEventListener('close',()=>ultimo&&ultimo.focus());
// sul telefono la mappa parte centrata su Orione, la parte più ricca
const m=document.querySelector('.mappa-cielo');if(m&&m.scrollWidth>m.clientWidth)m.scrollLeft=(m.scrollWidth-m.clientWidth)*.62;
})();
