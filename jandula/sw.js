// Teselas: primero desde la caché (se guardan con "Descargar todo").
// Página y datos: primero desde internet si hay, para recibir actualizaciones; si no, desde la caché.
const TILES='jandula-tiles';            // misma caché que usa el botón "Descargar todo": no se borra al actualizar
const CORE='jandula-core-v16';
const FILES=['./','index.html','lib/leaflet.js','lib/leaflet.css','detecciones.js','manifest.json','nativo.js','extras.js','extras2.js','extras3.js','vista3d.html','lib/three.module.min.js','lib/OrbitControls.js','icon.png','icon-192.png','icon-512.png','apple-touch-icon.png','favicon.png','tiles.json','../inicio.html','../niveles.json','icon-maskable-512.png'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(CORE).then(c=>c.addAll(FILES))); self.skipWaiting();});
self.addEventListener('activate',e=>e.waitUntil(
  caches.keys().then(ks=>Promise.all(ks.filter(k=>k.startsWith('jandula-')&&k!==TILES&&k!==CORE).map(k=>caches.delete(k))))
  .then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{
  const req=e.request; if(req.method!=='GET') return;
  const url=new URL(req.url);
  // mapa antiguo del IGN (WMS): se guarda lo que se ve para poder usarlo sin conexión
  if(url.hostname==='www.ign.es' && url.pathname.includes('primera-edicion-mtn')){
    e.respondWith(caches.open(TILES).then(c=>c.match(req).then(r=>r||fetch(req).then(res=>{ if(res.ok||res.type==='opaque') c.put(req,res.clone()); return res; }))));
    return;
  }
  if(url.origin!==location.origin){
    // otros servidores: los datos (tiempo, satélite…) van siempre a internet; las imágenes, si están guardadas tal cual, desde la caché
    if(req.destination==='image') e.respondWith(caches.match(req).then(r=>r||fetch(req)));
    return;
  }
  if(url.pathname.includes('/tiles/')){
    e.respondWith(caches.match(req,{ignoreSearch:true}).then(r=>r||fetch(req).then(res=>{ if(res.ok){const cp=res.clone(); caches.open(TILES).then(c=>c.put(req,cp));} return res; })));
    return;
  }
  // página y datos propios: primero internet (para recibir versiones nuevas), pero sin esperar más de 3 s con mala cobertura
  const red=fetch(req.url,{cache:'no-cache',credentials:'same-origin'}).then(res=>{ if(res.ok){const cp=res.clone(); caches.open(CORE).then(c=>c.put(req,cp));} return res; });
  const cache=()=>caches.open(CORE).then(c=>c.match(req,{ignoreSearch:true}).then(r=>r||(req.mode==='navigate'?c.match('index.html'):null))).then(r=>r||caches.match(req,{ignoreSearch:true}));
  red.catch(()=>{});
  e.respondWith((async()=>{
    try{ const r=await Promise.race([red, new Promise(ok=>setTimeout(()=>ok(null),3000))]); if(r) return r; }catch(err){}
    const c=await cache(); if(c) return c;            // sin red o red lenta: lo guardado
    try{ return await red; }catch(err){ return Response.error(); }
  })());
});
