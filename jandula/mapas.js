/* Bass Tracking · gestor de mapas sin conexión: cuánto ocupa el mapa guardado, si está completo
   (integridad: imágenes guardadas vs esperadas), cuánto espacio queda, y botones para recomprobar
   y para borrar los mapas descargados y liberar sitio. Complementa a «Descargar todo». */
(function(){
'use strict';
const $ = id => document.getElementById(id);
const CACHE = STKEY==='jd' ? 'jandula-tiles' : 'caspe-v3';
const MB = b => b==null ? '?' : b>=1073741824 ? (b/1073741824).toFixed(2)+' GB' : Math.round(b/1048576)+' MB';
const box = $('dlBox');
if (!box || !('caches' in window) || !location.protocol.startsWith('http')) return;

const wrap = document.createElement('div'); wrap.id='mmBox'; wrap.style.marginTop='10px';
wrap.innerHTML = `<div class="hint" id="mmInfo">Comprobando el mapa guardado…</div>
  <div class="row" style="margin-top:6px"><button id="mmChk">🔄 Comprobar</button><button id="mmDel">🗑 Borrar mapas descargados</button></div>`;
box.appendChild(wrap);

async function nEsperadas(){ if (!navigator.onLine) return null; try{ const l = await (await fetch('tiles.json')).json(); return l.length; }catch(e){ return null; } }   // sin conexión no pide la red: el conteo de guardadas basta
async function nGuardadas(){ try{ const c = await caches.open(CACHE); return (await c.keys()).filter(r=>r.url.includes('/tiles/')).length; }catch(e){ return 0; } }

async function estado(){
  const info = $('mmInfo'); if (!info) return;
  try{
    const guard = await nGuardadas();
    if (!guard){ info.innerHTML = 'No hay mapa guardado en este dispositivo. Pulsa <b>«Descargar todo»</b> con wifi antes de salir.'; return; }
    const esp = await nEsperadas();
    let est = null; try{ if (navigator.storage && navigator.storage.estimate) est = await navigator.storage.estimate(); }catch(e){}
    const falta = esp!=null ? esp - guard : null;
    const integridad = esp==null ? '' : falta>0 ? ` · <b style="color:#e65100">faltan ${falta}</b> (pulsa «Descargar todo» para completar)` : ' · completo ✓';
    const espacio = est ? ` Ocupa ≈ <b>${MB(est.usage)}</b>${est.quota?` · libre ≈ ${MB(Math.max(0,est.quota-est.usage))}`:''}.` : '';
    info.innerHTML = `Mapa guardado: <b>${guard}${esp!=null?` de ${esp}`:''}</b> imágenes${integridad}.${espacio}`;
  }catch(e){ info.textContent = 'No se pudo leer el estado del mapa guardado.'; }
}

$('mmChk').onclick = ()=>{ $('mmInfo').textContent='Comprobando…'; estado(); };
$('mmDel').onclick = async ()=>{
  const guard = await nGuardadas();
  if (!guard){ toast && toast('No hay mapas guardados que borrar'); return; }
  if (!confirm(`Vas a borrar los mapas descargados de este embalse (${guard} imágenes) para liberar espacio.\n\nLa app seguirá funcionando, pero los fondos del mapa no se verán sin conexión hasta que vuelvas a pulsar «Descargar todo» con wifi.\n\n¿Borrar?`)) return;
  try{ await caches.delete(CACHE); if (window.btOffline) await btOffline.borra(); try{ localStorage.removeItem('cxDl2'); localStorage.removeItem(STKEY+'Dl2'); }catch(e){}
    const di = $('dlInfo'); if (di) di.textContent = 'Mapas borrados. Pulsa «Descargar todo» con wifi para volver a guardarlos.';
    toast && toast('Mapas borrados: espacio liberado');
  }catch(e){ toast && toast('No se pudieron borrar'); }
  estado();
};
estado();
})();
