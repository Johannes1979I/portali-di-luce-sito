// Lux al posto della freccia del mouse: la sfera dei primi portali (stessa ricetta di video_storici/motore/sfera.swift) con la sua scia.
// La sfera è un vero puntatore del sistema, quindi non resta mai indietro; alone, granelli e scia stanno in un velo che non blocca i clic.
// Solo con mouse o trackpad. Con «riduci movimento» resta la sfera, ferma e senza scia.
(()=>{
if(!matchMedia('(hover:hover) and (pointer:fine)').matches)return;
const calmo=matchMedia('(prefers-reduced-motion:reduce)').matches,R=document.documentElement,TAU=6.2832;
const sm=(a,b,x)=>{const u=Math.min(1,Math.max(0,(x-a)/(b-a)));return u*u*(3-2*u)};

// 1. la sfera, disegnata punto per punto: 32×32, il massimo che i browser accettano ovunque
function sfera(r,forza,k){const n=32*k,c=document.createElement('canvas');c.width=c.height=n;const g=c.getContext('2d'),im=g.createImageData(n,n);
 for(let y=0;y<n;y++)for(let x=0;x<n;x++){const d=Math.hypot((x+.5)/k-16,(y+.5)/k-16)/r,dentro=1-sm(.93,1.06,d),bordo=1-sm(13/r,16/r,d);
  let C=[0,0,0],A=0;const su=(R,G,B,a)=>{const o=a+A*(1-a);if(o>0)C=[R,G,B].map((v,i)=>(v*a+C[i]*A*(1-a))/o);A=o};
  su(1,.66,.24,Math.exp(-d*1.35)*.95*forza*bordo);                      // alone
  su(.55,.31,.06,Math.exp(-(((d-1.06)/.1)**2))*.32);                     // filo scuro: la sfera si vede anche sulla carta
  su(.96,.68,.30,dentro*(.50+.30*Math.exp(-d*d*2.2)));                  // vetro di luce
  su(1,.82,.46,Math.exp(-((d/.72)**2))*.85);
  su(1,.84,.46,Math.exp(-(((d-.93)/.09)**2))*.55);                       // orlo
  su(1,.975,.88,Math.min(1,Math.exp(-((d/(.46*forza))**2))*1.6));       // nucleo
  const i=(y*n+x)*4;for(let j=0;j<3;j++)im.data[i+j]=C[j]*255;im.data[i+3]=A*255}
 g.putImageData(im,0,0);return c.toDataURL()}
const cur=(r,f)=>{const a=sfera(r,f,1),b=sfera(r,f,2);return[`url(${a}) 16 16,auto`,`image-set(url(${a}) 1x,url(${b}) 2x) 16 16,auto`]};
const [n1,n2]=cur(8,1),[v1,v2]=cur(10,1.18),st=document.createElement('style');
const viva='a,a *,button,button *,summary,summary *,label,select,input:not([type]),input[type=range],input[type=button],input[type=submit],[role=button],[role=button] *',testo='input[type=search],input[type=text],input[type=email],textarea,[contenteditable]';
st.textContent=`*,*::before,*::after{cursor:${n1}!important;cursor:${n2}!important}:is(${viva}){cursor:${v1}!important;cursor:${v2}!important}:is(${testo}){cursor:text!important}
video:fullscreen{cursor:auto!important}.velo-lux{position:fixed!important;inset:0!important;width:100vw!important;height:100vh!important;max-width:none!important;margin:0!important;border:0!important;background:none!important;z-index:2147483647!important;pointer-events:none!important}@media print{.velo-lux{display:none!important}}`;
document.head.append(st);
if(calmo)return;

// 2. il velo: alone che respira, granelli che girano, scia
const V=document.createElement('canvas'),g=V.getContext('2d');V.className='velo-lux';V.setAttribute('aria-hidden','true');
let W=0,H=0,k=1;const misura=()=>{k=Math.min(2,devicePixelRatio||1);W=innerWidth;H=innerHeight;V.width=W*k;V.height=H*k;g.setTransform(k,0,0,k,0,0);sporco=null};
const macchia=f=>{const c=document.createElement('canvas');c.width=c.height=64;const x=c.getContext('2d'),q=x.createRadialGradient(32,32,0,32,32,32);f.forEach(([p,v])=>q.addColorStop(p,v));x.fillStyle=q;x.fillRect(0,0,64,64);return c};
const LUCE=[macchia([[0,'rgba(255,249,226,1)'],[.16,'rgba(255,220,140,.82)'],[.42,'rgba(255,178,74,.27)'],[1,'rgba(255,150,44,0)']]),   // sulla notte
            macchia([[0,'rgba(244,166,40,.9)'],[.2,'rgba(240,158,36,.62)'],[.5,'rgba(236,150,40,.2)'],[1,'rgba(232,144,40,0)']])];    // sulla carta
const cas=(a,b)=>a+Math.random()*(b-a);
const GR=Array.from({length:16},()=>({la:Math.asin(cas(-.9,.9)),lo:cas(0,TAU),r:cas(1.15,1.9),v:cas(.9,1.7)*(Math.random()<.2?-1:1),d:cas(2.2,4.4),f:cas(0,TAU)}));
let sporco=null,P=[],S=[],mx=0,my=0,qui=false,carta=0,grande=1,meta=1,acceso=0,ultimo=0,gira=0,t0=0,resto=0;
const VITA=950;
const bollo=(x,y,d,a,c)=>{if(a<=.004)return;g.globalAlpha=Math.min(1,a);g.drawImage(LUCE[c],x-d,y-d,d*2,d*2);
 if(!sporco)sporco=[x-d,y-d,x+d,y+d];else{sporco[0]=Math.min(sporco[0],x-d);sporco[1]=Math.min(sporco[1],y-d);sporco[2]=Math.max(sporco[2],x+d);sporco[3]=Math.max(sporco[3],y+d)}};
const casa=()=>{const f=document.fullscreenElement,h=f&&f.tagName!=='VIDEO'&&f.tagName!=='IFRAME'?f:[...document.querySelectorAll('dialog[open]')].pop()||document.body;if(V.parentNode!==h)h.append(V)};   // le finestre a tutta pagina stanno sopra a tutto: il velo ci entra dentro
// i punti della scia stanno nelle coordinate della pagina: se la pagina scorre sotto la sfera, la scia scorre con lei
function passo(x,y,t){const X=x+scrollX,Y=y+scrollY,u=P[P.length-1];
 if(u&&t-u.t<120){const l=Math.hypot(X-u.x,Y-u.y);if(l<1.5)return;const n=Math.min(60,Math.ceil(l/2.6));for(let i=1;i<=n;i++)P.push({x:u.x+(X-u.x)*i/n,y:u.y+(Y-u.y)*i/n,t:u.t+(t-u.t)*i/n,c:carta});
  for(resto+=Math.min(l,240);resto>15;resto-=15){const i=Math.random();S.push({x:u.x+(X-u.x)*i+cas(-4,4),y:u.y+(Y-u.y)*i+cas(-4,4),vx:(X-u.x)/l*cas(0,26)+cas(-16,16),vy:(Y-u.y)/l*cas(0,26)+cas(-16,16),t,v:cas(650,1700),d:cas(2.6,6),f:cas(0,TAU),c:carta})}}
 else P.push({x:X,y:Y,t,c:carta});
 if(P.length>800)P.splice(0,P.length-800);if(S.length>160)S.splice(0,S.length-160)}
function quadro(t){const dt=Math.min(.05,(t-t0)/1000);t0=t;const s=t/1000;
 if(sporco){const m=3;g.clearRect(sporco[0]-m,sporco[1]-m,sporco[2]-sporco[0]+2*m,sporco[3]-sporco[1]+2*m);sporco=null}
 const fermo=t-ultimo;acceso+=((qui?1-sm(5000,7000,fermo):0)-acceso)*Math.min(1,dt*9);grande+=(meta-grande)*Math.min(1,dt*12);
 g.globalCompositeOperation='source-over';
 P=P.filter(p=>t-p.t<VITA);for(const p of P){const u=1-Math.max(0,t-p.t)/VITA;bollo(p.x-scrollX,p.y-scrollY,4+17*u*u,.19*Math.pow(u,1.6),p.c)}
 for(const p of P){const u=1-Math.max(0,t-p.t)/VITA;bollo(p.x-scrollX,p.y-scrollY,1.2+6*u,.36*u*u,p.c)}
 S=S.filter(p=>t-p.t<p.v);for(const p of S){const u=1-Math.max(0,t-p.t)/p.v;p.x+=p.vx*dt;p.y+=p.vy*dt;p.vy+=16*dt;p.vx*=1-dt*1.2;bollo(p.x-scrollX,p.y-scrollY,p.d*(.6+.6*u),u*(.55+.45*Math.sin(s*13+p.f)),p.c)}
 if(acceso>.01){const r=9*grande;bollo(mx,my,r*(4.1+.35*Math.sin(s*2.3)),.62*acceso,carta);
  for(const q of GR){const a=q.lo+s*q.v,x=Math.cos(q.la)*Math.cos(a)*q.r,z=Math.cos(q.la)*Math.sin(a)*q.r,y=Math.sin(q.la)*q.r;bollo(mx+x*r,my+(y*.91-z*.41)*r,q.d*(.75+.25*z),acceso*(.72+.28*z)*(.62+.38*Math.sin(s*3.1+q.f)),carta)}}
 g.globalAlpha=1;
 if(P.length||S.length||acceso>.01||(qui&&fermo<5000))gira=requestAnimationFrame(quadro);else gira=0}
const via=()=>{if(!gira){t0=performance.now();gira=requestAnimationFrame(quadro)}};
const esce=()=>{qui=false;P.length&&(ultimo=0)};
function muove(e){if(e.pointerType==='touch')return;const b=e.target;if(b.tagName==='IFRAME')return esce();
 const t=performance.now();if(!qui){qui=true;P=[];casa()}
 carta=b.closest&&b.closest('.foglio')?1:0;meta=b.closest&&b.closest('a,button,summary,label,input,[role=button]')?1.35:1;
 const l=e.getCoalescedEvents?e.getCoalescedEvents():[];(l.length?l:[e]).forEach((x,i,a)=>passo(x.clientX,x.clientY,t-(a.length-1-i)*(16/a.length)));
 mx=e.clientX;my=e.clientY;ultimo=t;casa();via()}
misura();document.body.append(V);addEventListener('resize',misura);
addEventListener('pointermove',muove,{passive:true});addEventListener('pointerover',e=>{if(e.target.tagName==='IFRAME')esce()},{passive:true});
R.addEventListener('mouseleave',esce);addEventListener('blur',esce);
addEventListener('scroll',()=>{if(!qui)return;ultimo=performance.now();passo(mx,my,ultimo);via()},{passive:true});
addEventListener('pointerdown',e=>{if(e.pointerType==='touch'||!qui)return;const t=ultimo=performance.now();for(let i=0;i<14;i++){const a=i/14*TAU+cas(-.2,.2),v=cas(45,105);S.push({x:e.clientX+scrollX,y:e.clientY+scrollY,vx:Math.cos(a)*v,vy:Math.sin(a)*v,t,v:cas(420,820),d:cas(2,4.2),f:cas(0,TAU),c:carta})}via()},{passive:true});
})();
