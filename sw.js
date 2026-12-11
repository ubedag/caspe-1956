// Teselas: primero desde la caché (se guardan con "Descargar todo").
// Página y datos: primero desde internet si hay, para recibir actualizaciones; si no, desde la caché.
const TILES='caspe-v3';            // misma caché que usa el botón "Descargar todo": no se borra al actualizar
const CORE='caspe-core-v21';
const FILES=['./','index.html','inicio.html','lib/leaflet.js','lib/leaflet.css','detecciones.js','manifest.json','nativo.js','extras.js','extras2.js','extras3.js','vista3d.html','lib/three.module.min.js','lib/OrbitControls.js','icon.png','icon-192.png','icon-512.png','apple-touch-icon.png','favicon.png','tiles.json'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(CORE).then(c=>c.addAll(FILES))); self.skipWaiting();});
self.addEventListener('activate',e=>e.waitUntil(
  caches.keys().then(ks=>Promise.all(ks.filter(k=>k.startsWith('caspe-')&&k!==TILES&&k!==CORE).map(k=>caches.delete(k))))
  // la foto de 1956 se ha mejorado y ahora está en tiles/hist56: borra la versión antigua guardada
  .then(()=>caches.open(TILES)).then(c=>c.keys().then(rs=>Promise.all(rs.filter(r=>r.url.includes('/tiles/hist/')).map(r=>c.delete(r)))))
  .then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{
  const req=e.request; if(req.method!=='GET') return;
  if(new URL(req.url).pathname.includes('/jandula/')) return;   // la app del Jándula tiene su propio service worker
  const url=new URL(req.url);
  // mapa antiguo del IGN (WMS): se guarda lo que se ve para poder usarlo sin conexión
  if(url.hostname==='www.ign.es' && url.pathname.includes('primera-edicion-mtn')){
    e.respondWith(caches.open(TILES).then(c=>c.match(req).then(r=>r||fetch(req).then(res=>{ if(res.ok||res.type==='opaque') c.put(req,res.clone()); return res; }))));
    return;
  }
  if(url.pathname.includes('/tiles/')){
    e.respondWith(caches.match(req,{ignoreSearch:true}).then(r=>r||fetch(req).then(res=>{ if(res.ok){const cp=res.clone(); caches.open(TILES).then(c=>c.put(req,cp));} return res; })));
  } else {
    e.respondWith(fetch(req.url,{cache:'no-cache',credentials:'same-origin'}).then(res=>{   // siempre pregunta al servidor si hay versión nueva
       if(res.ok){const cp=res.clone(); caches.open(CORE).then(c=>c.put(req,cp));} return res; })
      .catch(()=>caches.open(CORE).then(c=>c.match(req,{ignoreSearch:true}).then(r=>r||c.match('index.html'))).then(r=>r||caches.match(req,{ignoreSearch:true}))));
  }
});
