/* Bass Tracking · copia de seguridad: exporta e importa TODOS tus datos (capturas, peces, marcas,
   puntos, recorridos, diario, ajustes, FOTOS de las capturas y registros de SONDA) de Caspe y
   Jándula a la vez (comparten almacenamiento).
   Los datos de texto viven en localStorage; las fotos (IndexedDB «bt-fotos») y las sondas
   (IndexedDB «bt-sondas») también se incluyen (las fotos van codificadas en base64).
   En el iPhone, al ser una web instalada (PWA), el sistema puede borrar los datos locales si
   necesita espacio: guarda una copia de vez en cuando y así no pierdes nada. */
(function(){
'use strict';
const $ = id => document.getElementById(id);
const E = s => esc(String(s));
// cachés que NO se guardan (se vuelven a descargar solas con conexión)
const esCache = k => /(^|[a-z])wx2$|wx3$|clima$|wx_|sat_|^sat|dem_|grid_/i.test(k);
// bases de IndexedDB que respaldamos: {base, almacén}
const IDBS = [{db:'bt-fotos', st:'f', foto:true}, {db:'bt-sondas', st:'s', foto:false}];

// ---------- localStorage ----------
function recoge(){
  const datos = {}; let n = 0;
  for (let i=0; i<localStorage.length; i++){
    const k = localStorage.key(i); if (!k || esCache(k)) continue;
    try{ datos[k] = localStorage.getItem(k); n++; }catch(e){}
  }
  return {datos, n};
}

// ---------- IndexedDB ----------
function abreDB(name, st){ return new Promise((ok,ko)=>{ const r=indexedDB.open(name,1);
  r.onupgradeneeded=e=>{ const db=e.target.result; if(!db.objectStoreNames.contains(st)) db.createObjectStore(st); };
  r.onsuccess=()=>ok(r.result); r.onerror=()=>ko(r.error); }); }
function leeTodo(db, st){ return new Promise(ok=>{ const out={}; try{ const c=db.transaction(st).objectStore(st).openCursor();
  c.onsuccess=e=>{ const cur=e.target.result; if(cur){ out[cur.key]=cur.value; cur.continue(); } else ok(out); }; c.onerror=()=>ok(out); }catch(e){ ok(out); } }); }
function escribe(db, st, obj){ return new Promise((ok,ko)=>{ const t=db.transaction(st,'readwrite'), s=t.objectStore(st);
  for (const k in obj) s.put(obj[k], k); t.oncomplete=ok; t.onerror=()=>ko(t.error); }); }
const aB64 = blob => new Promise(res=>{ const r=new FileReader(); r.onloadend=()=>res(String(r.result).split(',')[1]||''); r.onerror=()=>res(''); r.readAsDataURL(blob); });
const deB64 = (d,t)=>{ const bin=atob(d||''), u=new Uint8Array(bin.length); for(let i=0;i<bin.length;i++) u[i]=bin.charCodeAt(i); return new Blob([u],{type:t||'application/octet-stream'}); };

async function recogeIDB(){
  const idb = {}; if (!window.indexedDB) return idb;
  for (const {db,st,foto} of IDBS){
    try{ const base=await abreDB(db,st), ent=await leeTodo(base,st); base.close && base.close();
      const dst={};
      for (const k in ent){ const v=ent[k];
        if (foto && v instanceof Blob) dst[k] = {b:await aB64(v), t:v.type||'image/jpeg'};
        else dst[k] = v; }
      if (Object.keys(dst).length) idb[db]=dst;
    }catch(e){}
  }
  return idb;
}
async function aplicaIDB(idb){
  let n=0; if (!idb || !window.indexedDB) return n;
  for (const {db,st,foto} of IDBS){
    const dst=idb[db]; if (!dst) continue;
    try{ const base=await abreDB(db,st), obj={};
      for (const k in dst){ const v=dst[k]; obj[k] = (foto && v && v.b!=null) ? deB64(v.b, v.t) : v; n++; }
      await escribe(base, st, obj); base.close && base.close();
    }catch(e){}
  }
  return n;
}

// ---------- copia completa ----------
async function copiaObj(){
  const {datos, n} = recoge(); const idb = await recogeIDB();
  return {app:'bass-tracking', tipo:'copia', v:2, fecha:new Date().toISOString(), origen:location.host, claves:n, datos, idb};
}
async function copiaTexto(){ return JSON.stringify(await copiaObj()); }
// restaura una copia (sin diálogos ni recarga); devuelve cuántos elementos restauró
async function aplicar(obj){
  if (!obj || obj.tipo!=='copia' || !obj.datos || typeof obj.datos!=='object') throw new Error('No es una copia válida');
  let ok=0;
  for (const k of Object.keys(obj.datos)){ try{ localStorage.setItem(k, obj.datos[k]); ok++; }catch(e){ if (window.btSinEspacio) window.btSinEspacio(k, obj.datos[k]); } }
  ok += await aplicaIDB(obj.idb);
  return ok;
}

// cuántas fotos/sondas hay (para el resumen y los avisos)
async function cuentaIDB(){ const c={fotos:0, sondas:0}; if(!window.indexedDB) return c;
  try{ const a=await abreDB('bt-fotos','f'); c.fotos=Object.keys(await leeTodo(a,'f')).length; a.close&&a.close(); }catch(e){}
  try{ const b=await abreDB('bt-sondas','s'); c.sondas=Object.keys(await leeTodo(b,'s')).length; b.close&&b.close(); }catch(e){}
  return c;
}
function cuentaArr(sufijo){ let t=0; for (let i=0;i<localStorage.length;i++){ const k=localStorage.key(i); if (k&&k.endsWith(sufijo)){ try{ const a=JSON.parse(localStorage.getItem(k)); if (Array.isArray(a)) t+=a.length; }catch(e){} } } return t; }
function cuentaPre(sub){ let t=0; for (let i=0;i<localStorage.length;i++){ const k=localStorage.key(i); if (k&&k.includes(sub)) t++; } return t; }
function resumen(){ return {peces: cuentaArr('Catches'), marcas: cuentaArr('Marks'), puntos: cuentaPre('pz_'), recorridos: cuentaPre('trk_')}; }

function nombreArchivo(){ const d=new Date(), z=n=>String(n).padStart(2,'0'); return `bass-tracking_copia_${d.getFullYear()}-${z(d.getMonth()+1)}-${z(d.getDate())}_${z(d.getHours())}${z(d.getMinutes())}.json`; }

async function exportar(){
  const obj = await copiaObj(); const n = obj.claves + Object.values(obj.idb||{}).reduce((s,o)=>s+Object.keys(o).length,0);
  const txt = JSON.stringify(obj);
  const nombre = nombreArchivo();
  const blob = new Blob([txt], {type:'application/json'});
  const file = typeof File!=='undefined' ? new File([blob], nombre, {type:'application/json'}) : null;
  try{
    if (file && navigator.canShare && navigator.canShare({files:[file]})){
      await navigator.share({files:[file], title:'Copia de Bass Tracking'});
      toast && toast('Copia compartida ('+n+' elementos)'); return;
    }
  }catch(e){ if (e && e.name==='AbortError') return; }
  const a=document.createElement('a'); a.href=URL.createObjectURL(blob); a.download=nombre;
  document.body.appendChild(a); a.click(); setTimeout(()=>{ URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  toast && toast('Copia descargada ('+n+' elementos)');
}

function restaurar(file){
  const r = new FileReader();
  r.onload = async ()=>{
    let obj; try{ obj = JSON.parse(r.result); }catch(e){ alert('El archivo no es una copia válida (no se pudo leer).'); return; }
    if (!obj || obj.tipo!=='copia' || !obj.datos || typeof obj.datos!=='object'){ alert('Ese archivo no es una copia de seguridad de Bass Tracking.'); return; }
    const claves = Object.keys(obj.datos), cae = new Date(obj.fecha||Date.now());
    let peces=0, marcas=0; for (const k of claves){ try{ const a=JSON.parse(obj.datos[k]); if (Array.isArray(a)){ if (k.endsWith('Catches')) peces+=a.length; if (k.endsWith('Marks')) marcas+=a.length; } }catch(e){} }
    const fotos = obj.idb && obj.idb['bt-fotos'] ? Object.keys(obj.idb['bt-fotos']).length : 0;
    if (!confirm(`Copia del ${cae.toLocaleDateString()} ${cae.toLocaleTimeString().slice(0,5)}\n`
      + `Contiene ${peces} peces, ${marcas} marcas y ${fotos} fotos (${claves.length} elementos de texto).\n\n`
      + `Se SUSTITUIRÁN los datos de este dispositivo por los de la copia. Lo que tengas ahora sin guardar se perderá.\n\n¿Restaurar?`)) return;
    let ok; try{ ok = await aplicar(obj); }catch(e){ alert('No se pudo restaurar: '+e.message); return; }
    alert(`Restaurados ${ok} elementos. La aplicación se va a recargar.`);
    location.reload();
  };
  r.onerror = ()=> alert('No se pudo leer el archivo.');
  r.readAsText(file);
}

// ---------- sección ----------
const css = document.createElement('style');
css.textContent = `#copia .cpBtn{display:block;width:100%;margin:8px 0;padding:12px;font-size:15px}
#copia .cpWarn{color:var(--muted);font-size:12px;line-height:1.4;margin-top:10px}`;
document.head.appendChild(css);

const sec = document.createElement('div'); sec.className='sec'; sec.dataset.g='copia'; sec.id='copia';
sec.innerHTML = `<h2>💾 Copia de seguridad</h2>
  <p class="hint">Guarda en un archivo todos tus datos (peces, marcas, puntos, recorridos, diario, ajustes, <b>fotos</b> de las capturas y registros de <b>sonda</b>), de todos los embalses. Así, si cambias de móvil o el iPhone borra los datos de la app para liberar espacio, no pierdes nada. Guárdalo en Archivos, Fotos o iCloud/Drive.</p>
  <p class="hint" id="cpStats"></p>
  <button id="cpExp" class="primary cpBtn">⬇ Descargar / compartir copia</button>
  <label class="cpBtn" style="text-align:center;border:1px solid var(--border);border-radius:8px;box-sizing:border-box;cursor:pointer">↪ Restaurar una copia<input type="file" id="cpImp" accept="application/json,.json" style="display:none"></label>
  <p class="cpWarn">Al restaurar, los datos del archivo sustituyen a los de este dispositivo. Con muchas fotos el archivo puede ocupar bastante. No incluye la previsión del tiempo (se descarga sola al reconectar) ni los mapas descargados (esos se bajan desde «Descargar todo»).</p>`;
$('side').appendChild(sec);

$('cpExp').onclick = ()=>{ exportar().catch(e=>alert('No se pudo crear la copia: '+e.message)); };
$('cpImp').onchange = e=>{ const f=e.target.files[0]; if (f) restaurar(f); e.target.value=''; };
async function pinta(){ try{ const r=resumen(), c=await cuentaIDB();
  $('cpStats').innerHTML = `Ahora mismo tienes guardado: <b>${r.peces}</b> peces · <b>${r.marcas}</b> marcas · <b>${r.puntos}</b> puntos · <b>${r.recorridos}</b> recorridos · <b>${c.fotos}</b> fotos${c.sondas?` · <b>${c.sondas}</b> sondas`:''}.`;
 }catch(e){} }
pinta();
window.btCopia = {exportar, restaurar, resumen, copiaObj, copiaTexto, aplicar, esCache, cuentaIDB};
})();
