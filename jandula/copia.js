/* Bass Tracking · copia de seguridad: exporta e importa TODOS tus datos (capturas, peces, marcas,
   puntos, recorridos, diario y ajustes) de Caspe y Jándula a la vez (comparten almacenamiento).
   En el iPhone, al ser una web instalada (PWA), el sistema puede borrar los datos locales si necesita
   espacio: guarda una copia de vez en cuando y así no pierdes nada. */
(function(){
'use strict';
const $ = id => document.getElementById(id);
const E = s => esc(String(s));
// cachés que NO se guardan (se vuelven a descargar solas con conexión)
const esCache = k => /(^|[a-z])wx2$|wx3$|clima$|wx_|sat_|^sat|dem_|grid_/i.test(k);

function recoge(){
  const datos = {}; let n = 0;
  for (let i=0; i<localStorage.length; i++){
    const k = localStorage.key(i); if (!k || esCache(k)) continue;
    try{ datos[k] = localStorage.getItem(k); n++; }catch(e){}
  }
  return {datos, n};
}
function cuentaArr(sufijo){ let t=0; for (let i=0;i<localStorage.length;i++){ const k=localStorage.key(i); if (k && k.endsWith(sufijo)){ try{ const a=JSON.parse(localStorage.getItem(k)); if (Array.isArray(a)) t+=a.length; }catch(e){} } } return t; }
function cuentaPre(sub){ let t=0; for (let i=0;i<localStorage.length;i++){ const k=localStorage.key(i); if (k && k.includes(sub)) t++; } return t; }

function resumen(){
  return {peces: cuentaArr('Catches'), marcas: cuentaArr('Marks'), puntos: cuentaPre('pz_'), recorridos: cuentaPre('trk_')};
}
function pinta(){
  const r = resumen();
  $('cpStats').innerHTML = `Ahora mismo tienes guardado: <b>${r.peces}</b> peces · <b>${r.marcas}</b> marcas · <b>${r.puntos}</b> puntos · <b>${r.recorridos}</b> recorridos.`;
}

function nombreArchivo(){ const d=new Date(), z=n=>String(n).padStart(2,'0'); return `bass-tracking_copia_${d.getFullYear()}-${z(d.getMonth()+1)}-${z(d.getDate())}_${z(d.getHours())}${z(d.getMinutes())}.json`; }

function copiaObj(){ const {datos, n} = recoge(); return {app:'bass-tracking', tipo:'copia', v:1, fecha:new Date().toISOString(), origen:location.host, claves:n, datos}; }
function copiaTexto(){ return JSON.stringify(copiaObj()); }
// aplica una copia (sin diálogos ni recarga); devuelve cuántos elementos restauró
function aplicar(obj){ if (!obj || obj.tipo!=='copia' || !obj.datos || typeof obj.datos!=='object') throw new Error('No es una copia válida'); let ok=0; for (const k of Object.keys(obj.datos)){ try{ localStorage.setItem(k, obj.datos[k]); ok++; }catch(e){ if (window.btSinEspacio) window.btSinEspacio(k, obj.datos[k]); } } return ok; }

async function exportar(){
  const obj = copiaObj(); const n = obj.claves;
  const txt = JSON.stringify(obj);
  const nombre = nombreArchivo();
  const blob = new Blob([txt], {type:'application/json'});
  const file = typeof File!=='undefined' ? new File([blob], nombre, {type:'application/json'}) : null;
  // en iPhone, compartir el archivo es más fiable que descargarlo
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
  r.onload = ()=>{
    let obj; try{ obj = JSON.parse(r.result); }catch(e){ alert('El archivo no es una copia válida (no se pudo leer).'); return; }
    if (!obj || obj.tipo!=='copia' || !obj.datos || typeof obj.datos!=='object'){ alert('Ese archivo no es una copia de seguridad de Bass Tracking.'); return; }
    const claves = Object.keys(obj.datos), cae = new Date(obj.fecha||Date.now());
    let peces=0, marcas=0; for (const k of claves){ try{ const a=JSON.parse(obj.datos[k]); if (Array.isArray(a)){ if (k.endsWith('Catches')) peces+=a.length; if (k.endsWith('Marks')) marcas+=a.length; } }catch(e){} }
    if (!confirm(`Copia del ${cae.toLocaleDateString()} ${cae.toLocaleTimeString().slice(0,5)}\n`
      + `Contiene ${peces} peces y ${marcas} marcas (${claves.length} elementos en total).\n\n`
      + `Se SUSTITUIRÁN los datos de este dispositivo por los de la copia. Lo que tengas ahora sin guardar se perderá.\n\n¿Restaurar?`)) return;
    let ok; try{ ok = aplicar(obj); }catch(e){ alert('No se pudo restaurar: '+e.message); return; }
    alert(`Restaurados ${ok} elementos. La aplicación se va a recargar.`);
    location.reload();
  };
  r.onerror = ()=> alert('No se pudo leer el archivo.');
  r.readAsText(file);
}

// ---------- sección ----------
const css = document.createElement('style');
css.textContent = `#copia .cpBtn{display:block;width:100%;margin:8px 0;padding:12px;font-size:15px}
#copia .cpWarn{color:var(--muted);font-size:12px;line-height:1.4;margin-top:10px}
#copia .cpImp{display:inline-block;margin-top:4px;cursor:pointer}`;
document.head.appendChild(css);

const sec = document.createElement('div'); sec.className='sec'; sec.dataset.g='copia'; sec.id='copia';
sec.innerHTML = `<h2>💾 Copia de seguridad</h2>
  <p class="hint">Guarda en un archivo todos tus datos (peces, marcas, puntos, recorridos, diario y ajustes), de Caspe y Jándula. Así, si cambias de móvil o el iPhone borra los datos de la app para liberar espacio, no pierdes nada. Guárdalo en Archivos, Fotos o iCloud/Drive.</p>
  <p class="hint" id="cpStats"></p>
  <button id="cpExp" class="primary cpBtn">⬇ Descargar / compartir copia</button>
  <label class="cpBtn" style="text-align:center;border:1px solid var(--border);border-radius:8px;box-sizing:border-box;cursor:pointer">↪ Restaurar una copia<input type="file" id="cpImp" accept="application/json,.json" style="display:none"></label>
  <p class="cpWarn">Al restaurar, los datos del archivo sustituyen a los de este dispositivo. No incluye la previsión del tiempo (se descarga sola al reconectar) ni los mapas descargados (esos se bajan desde «Descargar todo»).</p>`;
$('side').appendChild(sec);

$('cpExp').onclick = ()=>{ exportar().catch(e=>alert('No se pudo crear la copia: '+e.message)); };
$('cpImp').onchange = e=>{ const f=e.target.files[0]; if (f) restaurar(f); e.target.value=''; };
try{ pinta(); }catch(e){}
window.btCopia = {exportar, restaurar, resumen, copiaTexto, aplicar, esCache};
})();
