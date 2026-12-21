// La pagina aperta dai QR (/v/NN/). Il lettore ed i filmati si caricano da data-video, ma l'indirizzo resta portalidiluce.it.
(async()=>{
 const io=document.currentScript,video=io.dataset.video,app=document.getElementById('app'),radice=new URL('../..',location.href);
 const js=s=>new Promise((ok,no)=>{const e=document.createElement('script');e.src=s;e.onload=ok;e.onerror=no;document.body.append(e)});
 await Promise.all([...document.fonts].map(f=>f.load())).catch(()=>{});
 // da qui in poi gli indirizzi relativi del lettore (../asset/06/…) partono dalla cartella dei filmati
 const b=document.createElement('base');b.href=video+io.dataset.cartella+'/';
 const l=document.createElement('link');l.rel='stylesheet';l.href=video+'motore/motore.css';
 document.head.prepend(l);document.head.append(b);
 try{await js('../motore/mondo.js');await js('../motore/kit.js');await js('portale.js');await js('../motore/motore.js')}
 catch(e){app.innerHTML='<p class="attesa">Il video non si è caricato. Controlla la connessione.<br><button type="button">Riprova</button></p>';app.querySelector('button').onclick=()=>location.reload();return}
 // i collegamenti restano nel sito: 07 → /v/07/, «Tutti i portali» → /portali/
 app.querySelectorAll('a[href]').forEach(a=>{const m=a.getAttribute('href').match(/^\.\.\/(\d\d)_/);a.href=new URL(m?'v/'+m[1]+'/':'portali/',radice)});
})();
