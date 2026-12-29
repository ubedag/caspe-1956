/* Bass Tracking · todo sin conexión: previsión de AEMET y comparación de modelos guardadas en el móvil, mapas antiguos del
   IGN, fotos de otros años y satélite descargables, y una lista que dice qué está listo antes de salir sin cobertura. */
(function(){
'use strict';
const $ = id => document.getElementById(id);
const S = (k,d)=>store.get(STKEY+k,d), SS = (k,v)=>store.set(STKEY+k,v);
const EXTRA = porEmb('caspe-extra','jandula-extra','abraham-extra'), TILES = porEmb('caspe-v3','jandula-tiles','abraham-tiles');
const WEB = location.protocol.startsWith('http') && 'caches' in window;
const D2 = ()=>window.btDebug2||{}, D3 = ()=>window.btDebug3||{};
const dia = (f,o)=>new Date(f+'T12:00').toLocaleDateString('es-ES', o||{weekday:'short', day:'numeric'});
const cuando = t => new Date(t).toLocaleString('es-ES',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'});
const css = document.createElement('style'); css.textContent = `body.sinRed .soloRed{display:none!important}
.of4{width:100%;border-collapse:collapse;font-size:13px}.of4 td,.of4 th{padding:4px 3px;text-align:center;border-bottom:1px solid var(--border)}.of4 td:first-child,.of4 th:first-child{text-align:left}
.of4w{overflow-x:auto}.ofL{margin:4px 0;font-size:14px}.ofAv{border-left:5px solid;border-radius:6px;padding:6px 8px;margin:6px 0;background:var(--bg)}`;
document.head.appendChild(css);
const red = ()=>document.body.classList.toggle('sinRed', !navigator.onLine);
addEventListener('online', red); addEventListener('offline', red); red();

// ================= 1. AEMET Y MODELOS =================
const side = $('side'), sec = document.createElement('div'); sec.className='sec'; sec.dataset.g='tiempo'; sec.id='ofTiempo';
sec.innerHTML = `<h2>🟠 AEMET: avisos y 7 días</h2><div id="ofAemet" class="hint">Cargando…</div>
  <h2 style="margin-top:14px">🌬 ¿Coinciden los modelos?</h2><div id="ofMod" class="hint">Cargando…</div>`;
{ const f=[...side.querySelectorAll('.sec')].find(e=>e.dataset.g==='tiempo'); f ? side.insertBefore(sec,f) : side.appendChild(sec); }

async function aemet(){
  try{ const r=await fetch(porEmb('','../','../')+'niveles.json',{cache:'no-cache'}); if (r.ok){ const a=((await r.json()).aemet||{})[porEmb('caspe','jandula','abraham')]; if (a && a.dias) SS('Aemet',a); } }catch(e){}
  return S('Aemet',null);
}
// Reserva: si no hay previsión de Open-Meteo que cubra esta hora (su servidor corta por exceso de uso), se usa la de AEMET hora a hora
const NUB={'despejado':5,'poco nuboso':25,'nubes altas':40,'intervalos nubosos':50,'nuboso':75,'muy nuboso':90,'cubierto':100}, GR={N:0,NE:45,E:90,SE:135,S:180,SO:225,O:270,NO:315};
const cubre = (j,k)=>{ const h=j&&j.hourly; return !!(h && h.time && h.time.some((t,i)=>Math.abs(new Date(t).getTime()-Date.now())<=2*3600e3 && h[k][i]!=null)); };
function respaldo(a){
  const X=a&&a.horas; if (!X || !X.some(x=>Math.abs(new Date(x.t).getTime()-Date.now())<=2*3600e3)) return false;
  const w=S('wx2',null), tm=S('tm',null), nub=c=>{ c=(c||'').toLowerCase(); const k=Object.keys(NUB).sort((p,q)=>q.length-p.length).find(n=>c.startsWith(n)); return k?NUB[k]:c?95:null; }, fuente=`AEMET para ${a.nombre||'el municipio'}, hora a hora`; let puesto=false;
  const col=f=>X.map(f), dir=col(x=>GR[x.dir]??0), lluvia=col(x=>x.mm||0), racha=col(x=>x.racha??x.v), v=col(x=>x.v), t=col(x=>x.t);
  if (!cubre(w,'wind_speed_10m') || w._fuente){ SS('wx2',{...(w&&w.daily?{daily:w.daily}:{}), hourly:{time:t, wind_speed_10m:v, wind_direction_10m:dir, wind_gusts_10m:racha, cloud_cover:col(x=>nub(x.cielo)), pressure_msl:col(()=>null), temperature_2m:col(x=>x.temp??null), precipitation:lluvia}, _t:0, _hecha:a.elaborado, _fuente:fuente}); puesto=true; }
  if (!cubre(tm,'wind_gusts_10m') || tm._fuente) SS('tm',{hourly:{time:t, weather_code:col(x=>/tormenta/i.test(x.cielo||'')?95:0), wind_gusts_10m:racha, wind_speed_10m:v, precipitation:lluvia}, _t:new Date(a.elaborado).getTime()||0, _fuente:fuente});
  return puesto;
}
function repinta(){ try{ drawWx(); }catch(e){} try{ D2().pintaViento(); }catch(e){} try{ window.btTermo&&btTermo.actualiza(); }catch(e){} try{ window.btDebug&&btDebug.revisaTormenta(false); }catch(e){} }
function pintaAemet(a){
  const el=$('ofAemet'); if (!a || !a.dias){ el.textContent='Todavía no hay predicción de AEMET guardada: abre la app una vez con conexión.'; return; }
  const hoy=diaLocal(), D=a.dias.filter(d=>d.f>=hoy), col={amarillo:'#f9a825',naranja:'#ef6c00',rojo:'#c62828'}, v=x=>x==null?'–':x;
  const av=(a.avisos||[]).filter(x=>new Date(x.fin).getTime()>Date.now()), leido=a.avisosLeido?new Date(a.avisosLeido).getTime():0, h=(Date.now()-leido)/3600e3;
  el.innerHTML = (av.length ? av.map(x=>`<div class="ofAv" style="border-color:${col[x.nivel]||'#888'}"><b>⚠️ ${esc(x.que)}</b><br>${esc(x.zona)} · del ${cuando(x.ini)} al ${cuando(x.fin)}<br><span class="hint">${esc(x.txt||'')}</span></div>`).join('')
      : leido && h<48 ? `<div class="ofL">Sin avisos para esta zona a ${cuando(leido)}.</div>` : '')
    + (leido && h>=24 ? `<div class="ofL"><b style="color:#e65100">⚠️ Avisos consultados hace ${h>=48?Math.round(h/24)+' días':Math.round(h)+' h'}</b>: puede haber otros nuevos.</div>` : '')
    + (D.length ? `<div class="of4w"><table class="of4"><tr><th>Día</th><th>Cielo</th><th>°C</th><th>Viento (racha)</th><th>Lluvia</th></tr>${D.map(d=>`<tr><td>${dia(d.f)}</td><td>${esc(d.cielo||'–')}</td><td>${v(d.min)}/${v(d.max)}</td><td>${d.v===0?'calma':`${esc(d.dir||'')} ${v(d.v)}`}${d.racha?` (${d.racha})`:''}</td><td>${d.pp==null?'–':d.pp+' %'}</td></tr>`).join('')}</table></div>`
      : '<div class="ofL"><b style="color:#e65100">La predicción guardada ya ha caducado.</b> Abre la app con conexión para renovarla.</div>')
    + `<div class="hint">© AEMET. Predicción de ${esc(a.nombre||'')}, elaborada el ${a.elaborado?cuando(a.elaborado):'–'}. Viento en km/h. Se renueva una vez al día y queda guardada en el móvil.</div>`;
}
const MODS = [['ecmwf_ifs025','ECMWF'],['gfs_seamless','GFS'],['icon_seamless','ICON']];
async function modelos(forzar){
  let j=S('Mod',null);
  if (navigator.onLine && (forzar || !j || Date.now()-j._t>3*3600e3)){
    try{ const r=await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${CEN.lat.toFixed(3)}&longitude=${CEN.lng.toFixed(3)}&daily=wind_speed_10m_max,wind_direction_10m_dominant,precipitation_sum&models=${MODS.map(m=>m[0]).join(',')}&forecast_days=10&wind_speed_unit=kmh&timezone=auto`);
      if (r.ok){ const n=await r.json(); if (n.daily && MODS.some(m=>n.daily['wind_speed_10m_max_'+m[0]])){ j=n; j._t=Date.now(); SS('Mod',j); } } }catch(e){}
  }
  return j;
}
// acuerdo entre modelos: diferencia de viento máximo y si coinciden en que llueva
function acuerdo(j){
  const d=j&&j.daily, hoy=diaLocal(); if (!d) return [];
  return d.time.map((t,i)=>{ const m=MODS.map(([k,n])=>({n, v:(d['wind_speed_10m_max_'+k]||[])[i], dir:(d['wind_direction_10m_dominant_'+k]||[])[i], p:(d['precipitation_sum_'+k]||[])[i]})), c=m.filter(x=>x.v!=null);
    if (t<hoy || c.length<2) return null;
    const vs=c.map(x=>x.v), dif=Math.max(...vs)-Math.min(...vs), ps=c.filter(x=>x.p!=null).map(x=>x.p>=1), ll=ps.some(Boolean)&&!ps.every(Boolean);
    return {t, m, dif, nota: dif<=8&&!ll ? 'bien' : dif<=15 ? 'regular' : 'mal'}; }).filter(Boolean);
}
function pintaMod(j){
  const el=$('ofMod'), A=acuerdo(j); if (!A.length){ el.textContent = j ? 'La comparación guardada ya ha caducado: abre la app con conexión para renovarla.' : 'Todavía no hay comparación guardada: abre la app una vez con conexión.'; return; }
  const T={bien:'✅ coinciden', regular:'🟡 a medias', mal:'🔴 no coinciden'};
  el.innerHTML = `<div class="of4w"><table class="of4"><tr><th>Día</th>${MODS.map(m=>`<th>${m[1]}</th>`).join('')}<th></th></tr>${A.map(a=>`<tr><td>${dia(a.t)}</td>${a.m.map(x=>`<td>${x.v==null?'–':`${x.dir==null?'':dirTxt(x.dir)+' '}<b>${Math.round(x.v)}</b>${x.p>=1?`<br>🌧 ${Math.round(x.p)} mm`:''}`}</td>`).join('')}<td>${T[a.nota]}</td></tr>`).join('')}</table></div>`
    + `<div class="hint">Viento máximo del día en km/h. Si no coinciden, no te fíes de ese día hasta que se acerque. Guardado el ${cuando(j._t)} (Open-Meteo).</div>`;
}

// ================= 2. CAPAS DEL IGN Y SATÉLITE =================
let LT=null; const lista = ()=> LT || (LT=fetch('tiles.json').then(r=>r.json()).catch(()=>{ LT=null; return []; }));
// las mismas direcciones que pedirá Leaflet, para que luego las encuentre guardadas
async function urlsIgn(tipo, capa){
  const l=capaIgn(tipo, capa, {}); l._map=map; l._crs=map.options.crs; l._wmsVersion=parseFloat(l.wmsParams.version); l._globalTileRange={max:{y:0}};
  l.wmsParams[l._wmsVersion>=1.3?'crs':'srs']=l._crs.code;
  return (await lista()).map(p=>p.match(/^tiles\/fondo\/(\d+)\/(\d+)\/(\d+)/)).filter(m=>m && +m[1]>=12 && +m[1]<=l.zg).map(m=>{ const c=L.point(+m[2],+m[3]); c.z=+m[1]; return l.getTileUrl(c); });
}
async function guardaIgn(tipo, capa, prog){
  const c=await caches.open(EXTRA), U=await urlsIgn(tipo, capa); if (!U.length) throw new Error('no se pudo leer la lista de mapas');
  let i=0, mal=0, bytes=0;
  await Promise.all(Array.from({length:6}, async()=>{ while (i<U.length){ const u=U[i++]; let ok=false;
    const ya=await c.match(u,{ignoreVary:true}); if (ya && ya.type!=='opaque') ok=true;
    for (let k=0; k<2 && !ok; k++){ try{ const r=await fetch(u); if (r.ok && /^image\//.test(r.headers.get('content-type')||'')){ const b=await r.blob(); bytes+=b.size; await c.put(u, new Response(b,{headers:{'content-type':b.type}})); ok=true; } }catch(e){ if (e && e.name==='QuotaExceededError') throw new Error('no queda espacio en el móvil'); } }
    if (!ok) mal++; if (prog) prog(i, U.length); } }));
  if (mal) throw new Error(`faltan ${mal} de ${U.length} imágenes`);
  const g=S('IgnG',{}); g[tipo+'/'+capa]=Date.now(); SS('IgnG',g); return {n:U.length, bytes};
}

// ================= 3. FOTOS DE OTROS AÑOS =================
const ys=$('yearSel');
if (ys && WEB){
  const d=document.createElement('div'); d.innerHTML=`<div class="row soloRed"><button id="ofFoto">💾 Guardar esta foto</button><button id="ofFotos">💾 Guardar todas (≈${porEmb(400,40,25)} MB)</button></div><div class="hint" id="ofFotoI"></div>`;
  ys.closest('.row').after(d);
  $('ofFoto').onclick=async()=>{ if (!ys.value) return toast('La foto antigua de siempre ya está incluida en «Descargar todo». Elige otro año para guardarlo.'); await fotos([ys.value]); };
  $('ofFotos').onclick=async()=>{ if (confirm(`Se guardarán las ${YEARS.length} fotos de otros años (≈${porEmb(400,40,25)} MB). Hazlo con wifi y el móvil enchufado, sin cerrar la app. ¿Seguir?`)) await fotos(YEARS); };
}
async function fotos(L_){
  const b=[$('ofFoto'),$('ofFotos')], I=$('ofFotoI'); b.forEach(x=>x.disabled=true); const mal=[]; let n=0;
  for (const y of L_){ n++; try{ await guardaIgn('foto', y, (i,t)=>{ if (i%10===0||i===t) I.textContent=`Guardando ${y.replace('_',' ')} (${n} de ${L_.length}): ${i} de ${t}…`; }); }catch(e){ mal.push(`${y.replace('_',' ')}: ${e.message}`); } anios(); }
  I.textContent = mal.length ? `Quedan por guardar: ${mal.join(' · ')}. Pulsa otra vez para reintentarlo.` : '✓ Guardado: ya se ve sin conexión.'; b.forEach(x=>x.disabled=false); estado();
}
// sin conexión solo se pueden elegir las guardadas
function anios(){ if (!ys) return; for (const o of ys.options){ if (!o.value) continue; const g=ignGuardada('foto',o.value); o.textContent=o.textContent.replace(/ ✓$/,'')+(g?' ✓':''); o.disabled=!g && !navigator.onLine; } }
function mtns(){ const m=$('mtnLay'); if (m) for (const o of m.options) o.disabled=!navigator.onLine && !ignGuardada('mtn',o.value); }
addEventListener('online',()=>{ anios(); mtns(); }); addEventListener('offline',()=>{ anios(); mtns(); });

// ================= 4. LISTO PARA SALIR SIN COBERTURA =================
const box=$('dlBox');
if (box && WEB){ const d=document.createElement('div'); d.style.marginTop='10px'; d.innerHTML='<b>📴 ¿Listo para salir sin cobertura?</b><div id="ofLista"></div><div class="hint" id="ofInfo"></div>'; box.appendChild(d); }
let bajando=false;
async function estado(){
  const el=$('ofLista'), R=[]; if (!el) return R;
  const L_=await lista(), esp=L_.filter(u=>u.startsWith('tiles/')).length; let n=0;
  try{ n=(await (await caches.open(TILES)).keys()).filter(r=>r.url.includes('/tiles/')).length; }catch(e){}
  const mas=(id,ok,t)=>R.push({id,ok,t});
  mas('mapas', esp>0 && n>=esp, esp>0&&n>=esp ? 'Mapas, fondo, relieve y foto antigua' : `Mapas: ${n} de ${esp||'?'} imágenes`);
  const g=S('IgnG',{}), mt=[...($('mtnLay')||{options:[]}).options].map(o=>o.value); mas('mtn', mt.every(m=>g['mtn/'+m]), 'Mapa antiguo del IGN');
  const sg=S('SatG',{}); mas('sat', !!(sg.tur&&sg.tmp), sg.tur&&sg.tmp ? `Satélite: claridad del ${dia(sg.tur.r.dia,{day:'numeric',month:'short'})} y temperatura del ${dia(sg.tmp.r.dia,{day:'numeric',month:'short'})}` : 'Satélite (claridad y temperatura del agua)');
  // previsión: hasta qué día llega de verdad lo guardado
  const w=S('wx2',null), h=w&&w.hourly; let fin=null; if (h&&h.temperature_2m) h.time.forEach((t,i)=>{ if (h.wind_speed_10m[i]!=null) fin=t; });
  const quedan=fin?(new Date(fin)-Date.now())/864e5:0; mas('prev', quedan>1, quedan>0 ? `Previsión${w._fuente?' de reserva (AEMET)':''} hasta el ${dia(fin.slice(0,10),{weekday:'short',day:'numeric',month:'short'})} (${w._fuente?'elaborada':'descargada'} el ${cuando(w._t||w._hecha)})` : 'Previsión del tiempo');
  const a=S('Aemet',null), ua=a&&a.dias&&a.dias.length?a.dias[a.dias.length-1].f:null; mas('aemet', !!ua && ua>diaLocal(), ua ? `AEMET hasta el ${dia(ua)}` : 'AEMET');
  const M=acuerdo(S('Mod',null)); mas('mod', M.length>1, M.length ? `Comparación de modelos hasta el ${dia(M[M.length-1].t)}` : 'Comparación de modelos');
  const nf=YEARS.filter(y=>g['foto/'+y]).length;
  // en el iPhone, el icono de la pantalla de inicio y Safari guardan cada uno lo suyo
  const safari=/iPhone|iPad/.test(navigator.userAgent) && !navigator.standalone;
  el.innerHTML=(safari?'<div class="ofAv" style="border-color:#ef6c00"><b>Estás en Safari, no en el icono de la app.</b> Lo que descargues aquí no pasa al icono. Pulsa Compartir → «Añadir a pantalla de inicio», abre la app desde el icono y descárgalo todo allí.</div>':'')+R.map(x=>`<div class="ofL">${x.ok?'✅':'⬜'} ${esc(x.t)}</div>`).join('')+`<div class="ofL">${nf?'✅':'➖'} Fotos de otros años: ${nf} de ${YEARS.length} (opcional, en 🗺 Capas)</div>`
    + (bajando ? '<div class="ofL"><b>⏳ Todavía descargando: no cierres la app ni apagues la pantalla.</b></div>' : R.every(x=>x.ok) ? '<div class="ofL"><b>✅ Todo listo para salir sin cobertura.</b></div>' : '<div class="ofL"><b>Pulsa «Descargar todo» con wifi</b> para completar lo que falta.</div>');
  return R;
}
async function previsiones(forzar){
  const T=[aemet().then(pintaAemet), modelos(forzar).then(pintaMod)];
  if (forzar) T.push(D2().wxData&&D2().wxData(true), D3().cargaWx3&&D3().cargaWx3(true).then(()=>D3().pintaNiebla&&D3().pintaNiebla()), window.btDebug&&btDebug.revisaTormenta&&btDebug.revisaTormenta(true), D3().clima&&D3().clima());
  await Promise.all(T);
  if (respaldo(S('Aemet',null))) repinta();
}
// lo que «Descargar todo» añade a los mapas
async function prepara(){
  const I=$('ofInfo'), mal=[]; const mm=$('mmChk'); if (mm&&mm.onclick) mm.onclick(); await estado(); const paso=async(n,f)=>{ I.textContent=`Guardando ${n}…`; try{ await f((i,t)=>{ if (i%10===0||i===t) I.textContent=`Guardando ${n}: ${i} de ${t}…`; }); }catch(e){ mal.push(`${n} (${e.message||e})`); } await estado(); };
  await paso('la previsión', ()=>previsiones(true));
  for (const o of $('mtnLay').options) await paso('el mapa antiguo «'+o.textContent+'»', p=>guardaIgn('mtn',o.value,p));
  const c=await caches.open(EXTRA);
  await paso('la claridad del agua', p=>D3().guardaSat('tur',c,p));
  await paso('la temperatura del agua', p=>D3().guardaSat('tmp',c,p));
  await paso('el nivel por satélite', async()=>SS('SatNivG', await D3().nivelSatelite()));
  I.textContent = mal.length ? `No se pudo guardar: ${mal.join(' · ')}. Pulsa otra vez «Descargar todo» más tarde.` : '';
  bajando=false; mtns(); await estado(); return mal;
}
const dl=$('dlAll');
if (dl && dl.onclick && WEB){ const base=dl.onclick; dl.onclick=async()=>{ bajando=true; estado(); try{ await base(); if (!/Todo descargado/.test($('dlInfo').textContent)) return; const fin=$('dlInfo').textContent; $('dlInfo').textContent='✓ Mapas guardados. Ahora faltan la previsión, el mapa antiguo y el satélite: mira la lista de abajo.'; dl.disabled=true; await prepara(); $('dlInfo').textContent=fin; }finally{ bajando=false; dl.disabled=false; estado(); } }; }
async function borra(){ await caches.delete(EXTRA); ['IgnG','SatG','SatNivG'].forEach(k=>localStorage.removeItem(STKEY+k)); anios(); mtns(); estado(); }

pintaAemet(S('Aemet',null)); pintaMod(S('Mod',null)); anios(); mtns();
setTimeout(async()=>{ await previsiones(false); await estado(); }, 2500);
addEventListener('online', ()=>setTimeout(async()=>{ await previsiones(true); await estado(); }, 1500));
window.btOffline = {respaldo, estado, prepara, guardaIgn, urlsIgn, acuerdo, borra, pintaAemet, pintaMod, fotos, EXTRA};
})();
