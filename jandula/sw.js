// Teselas: primero desde la caché (se guardan con "Descargar todo").
// Página y datos: primero desde internet si hay, para recibir actualizaciones; si no, desde la caché.
const TILES='jandula-tiles';            // misma caché que usa el botón "Descargar todo": no se borra al actualizar
const CORE='jandula-core-v45';
const EXTRA='jandula-extra';           // mapas antiguos, fotos de otros años y satélite guardados: tampoco se borra al actualizar
const FONDO_REV='2026-12-12';         // cambia cuando se rehacen teselas (fondo, foto antigua): las renueva aunque estén guardadas
const FILES=['./','index.html','lib/leaflet.js','lib/leaflet.css','detecciones.js','manifest.json','nativo.js','clima.js','extras.js','extras2.js','extras3.js','extras4.js','leyenda.js','tecnica.js','copia.js','home.js','mapas.js','tiempo.js','offline.js','vista3d.html','vista3d.js','lib/three.module.min.js','lib/OrbitControls.js','icon.png','icon-192.png','icon-512.png','apple-touch-icon.png','favicon.png','tiles.json','../inicio.html','../niveles.json','icon-maskable-512.png'];
let lenta=0;   // última vez que la red no contestó a tiempo (mala cobertura)
self.addEventListener('install',e=>{e.waitUntil(caches.open(CORE).then(c=>c.addAll(FILES))); self.skipWaiting();});
self.addEventListener('activate',e=>e.waitUntil(
  caches.keys().then(ks=>Promise.all(ks.filter(k=>k.startsWith('jandula-')&&k!==TILES&&k!==CORE&&k!==EXTRA).map(k=>caches.delete(k))))
  .then(()=>self.clients.claim()).then(()=>renueva()).catch(()=>{})));
// se reintenta al abrir la app si el navegador cortó la renovación a medias
let renovando=null; const renueva=()=> renovando || (renovando=renuevaFondo().catch(()=>{}).finally(()=>{ renovando=null; }));
// El fondo se rehízo (orillas reales de varias ortofotos): sustituye las teselas viejas guardadas en el móvil
async function renuevaFondo(){
  const c=await caches.open(TILES), marca=new Request('fondo-rev'), m=await c.match(marca);
  if(m && (await m.text())===FONDO_REV) return;
  // solo las que ya estaban guardadas en el móvil: el fondo y la foto del embalse seco (ahora la de 2007, en color)
  const viejas=(await c.keys()).filter(r=>/\/tiles\/(fondo|antigua)\//.test(r.url));
  for(let i=0;i<viejas.length;i+=12) await Promise.all(viejas.slice(i,i+12).map(r=>fetch(r.url,{cache:'reload'}).then(res=>{ if(res.ok) return c.put(r,res); }).catch(()=>{})));
  await c.put(marca,new Response(FONDO_REV));
}
self.addEventListener('fetch',e=>{
  const req=e.request; if(req.method!=='GET') return;
  if(req.mode==='navigate') e.waitUntil(renueva());
  const url=new URL(req.url);
  if(url.origin!==location.origin){
    // mapas y fotos del IGN y satélite: lo guardado para usar sin conexión primero. Los datos (tiempo, búsquedas) van a internet y los guarda la app
    const ign=url.hostname==='www.ign.es', img=req.destination==='image' || ign || url.pathname.includes('/item/tiles/');
    if(img) e.respondWith((async()=>{
      const c=await caches.open(EXTRA), r=await c.match(req.url,{ignoreVary:true}); if(r && !(r.type==='opaque' && req.mode==='cors')) return r;
      const res=await fetch(req); if(ign && url.pathname.includes('primera-edicion-mtn') && (res.ok||res.type==='opaque')) c.put(req.url,res.clone()).catch(()=>{});
      return res; })());
    return;
  }
  if(url.pathname.includes('/tiles/')){   // búsqueda exacta (rápida aunque haya miles de teselas guardadas)
    e.respondWith(caches.match(req).then(r=>r||fetch(req).then(res=>{ if(res.ok && !req.headers.has('x-bt-dl')){const cp=res.clone(); caches.open(TILES).then(c=>c.put(req,cp));} return res; })));   // «Descargar todo» ya lo guarda él
    return;
  }
  // página y datos propios: primero internet (para recibir versiones nuevas), pero sin esperar más de 3 s con mala cobertura
  const red=fetch(req.url,{cache:'no-cache',credentials:'same-origin'}).then(res=>{ if(res.ok){const cp=res.clone(); caches.open(CORE).then(c=>c.put(req,cp));} return res; });
  const cache=()=>caches.open(CORE).then(c=>c.match(req,{ignoreSearch:true}).then(r=>r||(req.mode==='navigate'?c.match('index.html'):null))).then(r=>r||caches.match(req));
  red.catch(()=>{});
  e.respondWith((async()=>{
    // si la red acaba de fallar por lenta, no se vuelve a esperar 3 s con cada archivo
    const esp=Date.now()-lenta<60000?250:3000;
    try{ const r=await Promise.race([red, new Promise(ok=>setTimeout(()=>ok(null),esp))]); if(r){ if(esp===3000) lenta=0; return r; } lenta=Date.now(); }catch(err){}
    const c=await cache(); if(c) return c;            // sin red o red lenta: lo guardado
    try{ return await red; }catch(err){ return Response.error(); }
  })());
});
