(()=>{const $=(s,e=document)=>e.querySelector(s),$$=(s,e=document)=>[...e.querySelectorAll(s)];
const calmo=matchMedia('(prefers-reduced-motion:reduce)').matches;
// le pagine inglesi (in /en/) usano gli stessi file: la lingua viene da <html lang>, la radice del sito dal foglio di stile
const EN=document.documentElement.lang==='en',RAD=($('link[href*="stile/sito.css"]')||{href:'/stile/sito.css'}).href.replace(/stile\/sito\.css(\?.*)?$/,'');
const T=EN?{tr:'Portals of Light trailer',vp:'Portal video',ch:'Close',uno:'One portal',n:' portals',zero:'No portals: try another word.',sera:'the night of the photo',di:'the distance',din:'the distance, uncertain estimate',ap:'Open portal ',gu:'See portal '}:{tr:'Trailer di Portali di Luce',vp:'Video del portale',ch:'Chiudi',uno:'Un portale',n:' portali',zero:'Nessun portale: prova con un’altra parola.',sera:'la sera della foto',di:'la distanza',din:'la distanza, stima incerta',ap:'Apri il portale ',gu:'Guarda il portale '};
// indirizzo email composto qui, così i programmi che raccolgono indirizzi non lo trovano nella pagina
$$('.posta').forEach(a=>{const{u,d,o,c}=a.dataset,q=[o&&'subject='+encodeURIComponent(o),c&&'body='+encodeURIComponent(c)].filter(Boolean).join('&');a.href='mailto:'+u+'@'+d+(q?'?'+q:'');if(a.dataset.mostra!==undefined)a.textContent=u+'@'+d});
// menu
// il menù con tutti i contenuti: si chiude da solo quando si sceglie una voce (serve per i salti nella stessa pagina)
const ap=$('.apri'),tu=$('#tutto');if(ap&&tu){ap.onclick=()=>{tu.showModal();document.body.style.overflow='hidden'};$('.chiudi-tutto',tu).onclick=()=>tu.close();
 let scelto=null;tu.onclose=()=>{document.body.style.overflow='';if(scelto){const q=scelto.hash&&scelto.pathname===location.pathname&&document.querySelector(scelto.hash);scelto=null;if(q){q.scrollIntoView({behavior:calmo?'auto':'smooth'});q.querySelector('button')?.focus({preventScroll:true})}}else ap.focus({preventScroll:true})};
 tu.addEventListener('click',e=>{const a=e.target.closest('a[href]');if(!a||a.classList.contains('posta'))return;if(a.hash&&a.pathname===location.pathname){e.preventDefault();history.pushState(null,'',a.hash)}scelto=a;tu.close()})}
// trailer: il video si scarica solo al clic
$$('.trailer').forEach(t=>$('button',t).onclick=()=>{const v=document.createElement('video');v.src=t.dataset.video;v.controls=v.autoplay=true;v.playsInline=true;v.poster=$('img',t).src;v.setAttribute('aria-label',t.dataset.nome||T.tr);t.replaceChildren(v);v.play().catch(()=>{});v.focus()});
// le porte si aprono quando entrano nello schermo
if('IntersectionObserver'in window){const io=new IntersectionObserver(l=>l.forEach(e=>{if(e.isIntersecting){e.target.classList.add('vista');io.unobserve(e.target)}}),{threshold:.45});$$('.porta').forEach(p=>io.observe(p))}else $$('.porta').forEach(p=>p.classList.add('vista'));
// il video di un portale si apre a tutta pagina
$$('[data-portale]').forEach(b=>b.onclick=()=>{const d=document.createElement('dialog');d.setAttribute('aria-label',T.vp);d.innerHTML='<button class="chiudi" type="button">'+T.ch+'</button><iframe title="'+T.vp+'" allow="autoplay; fullscreen" allowfullscreen src="'+RAD+'apri/?p='+b.dataset.portale+'"></iframe>';
 document.body.append(d);$('.chiudi',d).onclick=()=>d.close();d.onclose=()=>{d.remove();document.body.style.overflow='';b.focus()};document.body.style.overflow='hidden';d.showModal()});
// ricerca tra i portali
const ce=$('#cerca');if(ce){const li=$$('.epoca li'),co=$('#conta'),pu=s=>s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');li.forEach(l=>l.c=pu(l.dataset.c));
 ce.oninput=()=>{const q=pu(ce.value.trim()).split(/\s+/).filter(Boolean);let n=0;li.forEach(l=>{l.hidden=!q.every(x=>l.c.includes(x));n+=!l.hidden});$$('.epoca').forEach(e=>e.hidden=!$$('li',e).some(l=>!l.hidden));co.textContent=!q.length?'':n===1?T.uno:n?n+T.n:T.zero}}
// galleria a schermo intero
const lu=$('.lume');if(lu){const b=$$('.muro button'),im=$('img',lu);let i=0;const va=j=>{i=(j+b.length)%b.length;const x=b[i],g=$('img',x);im.src=RAD+'foto/'+x.dataset.f+'-2000.webp';im.alt=g.alt;$('strong',lu).textContent=g.alt;$('.dati',lu).textContent=x.dataset.s;$('a',lu).href=x.dataset.u};
 b.forEach((x,j)=>x.onclick=()=>{va(j);lu.showModal()});$('.chiudi',lu).onclick=()=>lu.close();$$('[data-v]',lu).forEach(x=>x.onclick=()=>va(i+ +x.dataset.v));lu.addEventListener('keydown',e=>{if(e.key==='ArrowRight')va(i+1);if(e.key==='ArrowLeft')va(i-1)});
 let x0;im.addEventListener('touchstart',e=>x0=e.touches[0].clientX,{passive:true});im.addEventListener('touchend',e=>{const d=e.changedTouches[0].clientX-x0;if(Math.abs(d)>50)va(i+(d<0?1:-1))});lu.onclose=()=>{im.removeAttribute('src');b[i].focus()}}
// la macchina della luce
const m=$('.macchina');if(!m||!window.PORTALI)return;
const D=window.PORTALI,E=window.PARTI,inp=$('input',m),tac=$$('.tacche i',m),ep=$$('.epoche button',m),im=$$('.cielo img',m),fe=$('.ferma',m);
let k=0,giro,fermo=calmo,att=0;
const set=(s,t)=>{const e=$(s,m);e.textContent=t;const p=e.closest('.eq>span,.terra')||e;p.classList.remove('cambia');void p.offsetWidth;p.classList.add('cambia')};
function mostra(i){const p=D[i-1];inp.value=i;inp.setAttribute('aria-valuetext',(EN?'Portal ':'Portale ')+p.n+', '+p.nome+', '+p.q);
 tac.forEach((t,j)=>{const d=Math.abs(j-i+1);t.classList.toggle('ora',!d);t.classList.toggle('v1',d===1);t.classList.toggle('v2',d===2)});
 ep.forEach((b,j)=>b.classList.toggle('ora',j===p.e));
 $('#nome b',m).textContent=p.nome;set('[data-s]',p.s||T.sera);set('[data-d]',p.d);set('[data-q]',p.q);$('[data-l]',m).textContent=p.inc?T.din:T.di;
 set('[data-x]',p.x);$('[data-t]',m).textContent=p.t;const a=$('[data-a]',m);a.href=a.getAttribute('href').replace(/[^/]+\/$/,p.id+'/');a.textContent=(p.z?T.gu:T.ap)+p.n;
 const id=++att,lato=innerWidth*devicePixelRatio>1100?2000:1000,n=new Image();n.onload=()=>{if(id!==att)return;const giu=im[k],su=im[k^=1];su.removeAttribute('srcset');su.src=n.src;su.style.objectPosition=p.f[0]+'% '+p.f[1]+'%';su.classList.add('on');giu.classList.remove('on')};
 clearTimeout(mostra.t);mostra.t=setTimeout(()=>n.src=RAD+'foto/'+p.n+'-'+lato+'.webp',mostra.pronto?110:0);mostra.pronto=1}
const giri=[61,49,42,66,20,36,1,43,73];let g=0;
function ferma(){fermo=true;clearInterval(giro);fe.hidden=true}
tac[60].classList.add('ora');ep[3].classList.add('ora');im[0].style.objectPosition=D[60].f[0]+'% '+D[60].f[1]+'%';
inp.addEventListener('input',()=>{ferma();mostra(+inp.value)});ep.forEach(b=>b.onclick=()=>{ferma();mostra(+b.dataset.v)});fe.onclick=ferma;
if(!fermo){fe.hidden=false;giro=setInterval(()=>{if(document.hidden||m.getBoundingClientRect().bottom<200)return;mostra(giri[g=(g+1)%giri.length])},9000)}
})();
