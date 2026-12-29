/* Bass Tracking · funciones extra (las usan Caspe y Jándula; se apoyan en las variables globales de index.html)
   1 Avisos de poca agua, bajos y piedras   2 Estadísticas y mapa de calor   3 Alarma de tormenta y viento
   4 Volver a la rampa (y aviso de anochecer)   5 Medir distancia y rumbo   6 Recorrido de pesca planificado
   7 Hombre al agua   8 Diario de salidas */
(function(){
'use strict';
const $ = id => document.getElementById(id);
const S = (k,d) => store.get(STKEY+k, d), SS = (k,v) => store.set(STKEY+k, v);
const fmtD = d => d<1000 ? Math.round(d)+' m' : (d/1000).toFixed(d<10000?2:1)+' km';
const hhmm = t => new Date(t).toLocaleTimeString('es-ES',{hour:'2-digit',minute:'2-digit'});
const n1 = v => v.toFixed(1).replace('.',',');
const dir8 = b => ['N','NE','E','SE','S','SO','O','NO'][Math.round(b/45)%8];
const dest = (ll,brg,d) => { const r=brg*Math.PI/180; return [ll[0]+d*Math.cos(r)/111320, ll[1]+d*Math.sin(r)/(111320*Math.cos(ll[0]*Math.PI/180))]; };

// ---------- estilos y elementos comunes ----------
document.head.insertAdjacentHTML('beforeend', `<style>
#alerta{position:fixed;left:10px;right:10px;bottom:calc(92px + env(safe-area-inset-bottom));max-width:480px;margin:0 auto;z-index:1350;background:#c62828;color:#fff;border-radius:14px;padding:10px 14px;font:600 16px/1.3 system-ui;box-shadow:0 4px 18px rgba(0,0,0,.5);display:none}
#alerta.amb{background:#e65100}body:has(#atqPanel[style*="display: block"]) #alerta{bottom:calc(46vh + 98px + env(safe-area-inset-bottom))}#alerta small{display:block;font-weight:400;font-size:13px;opacity:.9}
#alerta button{float:right;background:rgba(255,255,255,.2);color:#fff;border:0;border-radius:8px;padding:2px 8px;margin-left:8px;font-size:16px}
#mideBox{position:fixed;left:50%;transform:translateX(-50%);top:calc(10px + env(safe-area-inset-top));z-index:1360;background:#1a237e;color:#fff;border-radius:14px;padding:8px 12px;font:15px/1.3 system-ui;box-shadow:0 4px 16px rgba(0,0,0,.5);display:none;text-align:center;max-width:calc(100% - 140px)}
#mideBox button{margin:6px 4px 0;border:0;border-radius:8px;padding:5px 10px;font:inherit}
.stb{display:flex;align-items:center;gap:6px;font-size:13px;margin:2px 0}.stb i{display:block;height:10px;background:var(--accent);border-radius:5px}
.stb span:first-child{width:108px;flex:none;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.btn-mob{background:#c62828!important;color:#fff!important;border-color:#c62828!important;font-weight:bold}
</style>`);
const alerta = document.createElement('div'); alerta.id='alerta'; document.body.appendChild(alerta);
const mideBox = document.createElement('div'); mideBox.id='mideBox'; document.body.appendChild(mideBox);
[alerta, mideBox].forEach(el=>{ L.DomEvent.disableClickPropagation(el); });

// sonido (el móvil solo deja sonar tras tocar la pantalla una vez)
let actx=null; addEventListener('pointerdown',()=>{ try{ if(!actx){ actx=new (window.AudioContext||window.webkitAudioContext)(); } if(actx.state==='suspended') actx.resume(); }catch(e){} },{passive:true});
function pita(n=2, f=880){ if(!S('AvSnd',true)||!actx) return; try{ for(let i=0;i<n;i++){ const o=actx.createOscillator(), g=actx.createGain(); o.frequency.value=f; o.connect(g); g.connect(actx.destination);
  const t=actx.currentTime+i*0.28; g.gain.setValueAtTime(0.0001,t); g.gain.exponentialRampToValueAtTime(0.5,t+0.02); g.gain.exponentialRampToValueAtTime(0.0001,t+0.22); o.start(t); o.stop(t+0.24); } }catch(e){} }
function vibra(p){ try{ navigator.vibrate && navigator.vibrate(p); }catch(e){} }
let alertaKey=null, alertaT=0;
function avisa(key, html, nivel='rojo', ms=0){
  if (alertaKey==='mob' && key!=='mob' && alerta.style.display!=='none') return;   // el hombre al agua no se tapa con otros avisos
  const nuevo = key!==alertaKey;
  alerta.className = nivel==='rojo' ? '' : 'amb';
  alerta.innerHTML = `<button aria-label="Cerrar">✕</button>${html}`;
  alerta.querySelector('button').onclick = ()=>{ if (key==='mob'){ if (!confirm('¿Ya habéis recogido a la persona? Se quita la marca 🆘.')) return; quitaMob(); } alerta.style.display='none'; alertaKey=null; silencio[key]=Date.now(); };
  alerta.style.display='block'; alertaKey=key; alertaT=Date.now();
  if (nuevo){ pita(nivel==='rojo'?3:2, nivel==='rojo'?988:740); vibra(nivel==='rojo'?[300,120,300,120,300]:[200,100,200]); }
  if (nuevo && document.hidden && window.btNotify) window.btNotify('⚠️ Bass Tracking', alerta.innerText.replace('✕','').trim());   // app nativa con la pantalla apagada
  if (ms) setTimeout(()=>{ if(alertaKey===key) { alerta.style.display='none'; alertaKey=null; } }, ms);
}
const silencio = {};
function quitaAviso(prefijo){ if(alertaKey && alertaKey.startsWith(prefijo)){ alerta.style.display='none'; alertaKey=null; } }

// ---------- secciones nuevas en los paneles ----------
function seccion(g, html){ const d=document.createElement('div'); d.className='sec'; d.dataset.g=g; d.innerHTML=html; $('side').appendChild(d); return d; }
seccion('nav', `<h2>🆘 Hombre al agua</h2>
  <div class="row"><button id="mobBtn" class="btn-mob" style="flex:1;min-height:48px">🆘 HOMBRE AL AGUA</button></div>
  <div class="hint">Marca tu posición al instante, avisa y te guía de vuelta a ese punto.</div>`);
seccion('nav', `<h2>⚠️ Avisos de poca agua, bajos y piedras</h2>
  <div class="row"><label><input type="checkbox" id="avOn"> Avisar al navegar</label><label><input type="checkbox" id="avSnd"> Con sonido</label></div>
  <div class="row"><label>Avisar si cubre menos de <input id="avThr" type="number" min="0.5" max="10" step="0.5" style="width:62px"> m</label></div>
  <div class="row"><label><input type="checkbox" id="avMap"> Marcar en el mapa los bajos y estructuras a poca profundidad</label></div>
  <div class="hint" id="avInfo"></div>`);
seccion('nav', `<h2>🏠 Volver a la rampa</h2>
  <div class="row"><button id="rampGps">📍 Mi rampa es aquí (GPS)</button><button id="rampMap">🗺 Marcarla en el mapa</button></div>
  <div class="row"><button id="rampGo" class="primary" style="flex:1">🏠 Volver a la rampa</button></div>
  <div class="row"><label><input type="checkbox" id="rampDark"> Avisarme si se me hace de noche para volver</label></div>
  <div class="hint" id="rampInfo"></div>`);
seccion('nav', `<h2>📏 Medir distancia y rumbo</h2>
  <div class="row"><button id="mideGo">📏 Medir en el mapa</button></div>
  <div class="hint">Toca dos o más puntos: verás la distancia total y el rumbo de cada tramo.</div>`);
seccion('nav', `<h2>🗺 Recorrido de pesca</h2>
  <div class="row"><button id="planAdd">➕ Añadir paradas en el mapa</button><button id="planDel">Vaciar</button></div>
  <div class="row"><button id="planGo" class="primary" style="flex:1">▶ Empezar recorrido</button></div>
  <div class="hint" id="planInfo">Toca en el mapa (o en «➕ Añadir al recorrido» de cualquier punto) las puntas, casas o colas que quieras pescar. La app las ordena por cercanía y te lleva en barca de una a otra.</div>
  <div class="list" id="planList"></div>`);
seccion('capturas', `<h2>📊 Estadísticas de tus capturas</h2>
  <div class="row"><label><input type="checkbox" id="heatOn"> Mapa de calor de dónde pescas</label></div>
  <div id="stats" class="hint"></div>`);
seccion('capturas', `<h2>📒 Diario de salidas</h2>
  <div class="hint">Cada día con rastro o capturas: recorrido, horas, peces, tiempo y nivel.</div>
  <div class="list" id="diario"></div>`);
seccion('tiempo', `<h2>⛈ Alarma de tormenta y viento</h2>
  <div class="row"><label><input type="checkbox" id="torOn"> Avisarme de tormenta o viento fuerte</label></div>
  <div class="row"><label>Rachas a partir de <input id="tmGust" type="number" min="15" max="120" step="5" style="width:62px"> km/h</label></div>
  <div class="hint" id="torInfo">Revisa la previsión de las próximas 3 horas cada 20 minutos (sin cobertura usa la última descargada, que llega a 16 días).</div>`);

// ================= 1. AVISOS DE POCA AGUA, BAJOS Y PIEDRAS =================
const avOn=$('avOn'), avSnd=$('avSnd'), avThr=$('avThr'), avMap=$('avMap'), avInfo=$('avInfo');
avOn.checked=S('AvOn',true); avSnd.checked=S('AvSnd',true); avThr.value=S('AvThr',2); avMap.checked=S('AvMap',true);
avOn.onchange=()=>{ SS('AvOn',avOn.checked); if(!avOn.checked) quitaAviso('av'); };
avSnd.onchange=()=>SS('AvSnd',avSnd.checked);
avThr.oninput=()=>{ const v=parseFloat(String(avThr.value).replace(',','.')); if(v>=0.5&&v<=10){ SS('AvThr',v); pintaPeligros(); } };
avMap.onchange=()=>{ SS('AvMap',avMap.checked); pintaPeligros(); };
const thr = ()=> +S('AvThr',2) || 2;
// cota del vaso en un punto (teselas «fondo»: medida + estimada)
const tilesF = new Map();
async function tileFondo(z,x,y){
  const k=z+'/'+x+'/'+y; if (tilesF.has(k)) return tilesF.get(k);
  const p = new Promise(ok=>{ const im=new Image(); im.onload=()=>{ try{ const c=document.createElement('canvas'); c.width=c.height=256; const g=c.getContext('2d',{willReadFrequently:true}); g.drawImage(im,0,0); ok(g.getImageData(0,0,256,256).data); }catch(e){ ok(null); } }; im.onerror=()=>ok(undefined); im.src=`tiles/fondo/${z}/${x}/${y}.png`; });
  p.then(d=>{ if (!d) setTimeout(()=>{ if (tilesF.get(k)===p) tilesF.delete(k); }, 15000); });   // un fallo puntual (red, memoria) no se da por bueno toda la sesión
  tilesF.set(k,p); if (tilesF.size>60) tilesF.delete(tilesF.keys().next().value); return p;
}
async function cotaVaso(ll){
  if (!FONDO) return null;
  for (let z=16; z>=13; z--){
    const n=2**z, fx=(ll[1]+180)/360*n, fy=(1-Math.asinh(Math.tan(ll[0]*Math.PI/180))/Math.PI)/2*n;
    const d = await tileFondo(z,Math.floor(fx),Math.floor(fy)); if (d===undefined) continue; if (d===null) return null;
    const px=Math.floor((fx%1)*256), py=Math.floor((fy%1)*256), v=d[(py*256+px)*4], a=d[(py*256+px)*4+3];
    if (!a || !v) return {tierra:true};
    const zz = FONDO.H0+(v-1)*(FONDO.L-FONDO.H0)/253; return {z:zz, est: zz<FONDO.W};
  }
  return null;
}
// peligros conocidos: estructuras, rocas, lomas, islas y puntas con su cota
const PEL = [];
(DET.puntos||[]).forEach(p=>{ const z = p.z!=null ? p.z : p.ze; if (z==null) return; if (!(p.bajo_agua||p.orilla)) return; PEL.push({ll:[p.lat,p.lon], z, est:p.z==null, nom:(typeof nom==='function'?nom(p.tipo):p.tipo), ico:(typeof ico==='function'?ico(p.tipo):'⚠️')}); });
[['lomas','⛰','Loma'],['islas','🏝','Isla']].forEach(([k,i,n])=>(META.pesca&&META.pesca[k]||[]).forEach(q=>{ const ll=q.p||q, z=q.z!=null?q.z:(q.ze!=null?q.ze:q.cota); if(z!=null) PEL.push({ll, z, est:q.z==null&&q.cota==null, nom:n, ico:i}); }));
const pelLayer = L.layerGroup().addTo(map); let pelH=null, pelT=null;
function pintaPeligros(){
  pelLayer.clearLayers(); pelH=H; pelT=thr();
  if (!avMap.checked || H===null) return;
  let n=0;
  PEL.forEach(p=>{ const d=H-p.z; if (d>-0.3 && d<pelT){ n++;
    L.circleMarker(p.ll,{radius:13,color:'#ff1744',weight:3,fill:true,fillColor:'#ff1744',fillOpacity:.18,dashArray:'4 3'})
     .bindTooltip(`⚠️ ${p.nom}: ${d<=0?'asoma o roza la superficie':'solo '+n1(d)+' m de agua encima'}${p.est?' (fondo estimado)':''}`).addTo(pelLayer); } });
  avInfo.textContent = `Con el agua a ${n1(H)} m hay ${n} estructuras, lomas o islas a menos de ${n1(pelT).replace(',0','')} m de la superficie (círculos rojos).`;
}
async function vigilaAgua(){
  if (!avOn.checked) return;
  if (H===null){ avInfo.textContent='Pon el % o la cota del embalse (💧) para activar los avisos.'; return; }
  if (pelH!==H || pelT!==thr()) pintaPeligros();
  if (!lastFix || !rasterOK) return;
  const v = navSpd||0, moving = v>1.0, T=thr();
  if (v*3.6 < (+S('AvMinV',6)||0)){ if (alertaKey && alertaKey.startsWith('av') && Date.now()-alertaT>8000) quitaAviso('av'); return; }   // pescando despacio: sin pitidos
  const ahead = moving ? Math.min(400, Math.max(60, v*25)) : 25;
  // 1) fondo bajo y por delante
  let peor=null;
  const pasos = moving ? Math.ceil(ahead/15) : 0;
  for (let i=0;i<=pasos;i++){
    const d = i*15, ll = i ? dest(lastFix, heading, d) : lastFix, c = await cotaVaso(ll);
    if (!c) continue;
    const prof = c.tierra ? 0 : H - c.z;
    if (prof < T){ peor = {d, prof, est:c.est, tierra:c.tierra||prof<=0}; break; }
  }
  // 2) estructuras / rocas / lomas cerca o en la proa
  let obj=null;
  PEL.forEach(p=>{ const prof=H-p.z; if (prof<=-0.3 || prof>=T) return; const d=distM(lastFix,p.ll); if (d>ahead && d>30) return;
    const rel = Math.abs(((bearing(lastFix,p.ll)-heading+540)%360)-180);
    if (d<=30 || (moving && rel<=30)) { if(!obj || d<obj.d) obj={...p, d, prof}; } });
  // 3) la ruta de «Ir en barca» por delante
  let ruta=null;
  if (typeof navRoute!=='undefined' && navRoute && navRoute.pts && !obj && !peor){
    let acc=0; const pts=[lastFix].concat(navRoute.pts.slice(1));
    for (let i=1;i<pts.length && acc<400;i++){ const L2=distM(pts[i-1],pts[i]), n=Math.max(1,Math.ceil(L2/30));
      for (let j=1;j<=n && acc<400;j++){ const t=j/n, q=[pts[i-1][0]+(pts[i][0]-pts[i-1][0])*t, pts[i-1][1]+(pts[i][1]-pts[i-1][1])*t]; const c=await cotaVaso(q); const dd=acc+L2*t;
        if (c && !c.tierra && H-c.z<T){ ruta={d:dd, prof:H-c.z, est:c.est}; break; } }
      if (ruta) break; acc+=L2; }
  }
  if (obj){ const k='av-o-'+obj.ll.join(); if (silencio[k] && Date.now()-silencio[k]<120000) return;
    avisa(k, `⚠️ ${obj.ico} ${obj.nom} ${obj.prof<=0?'asomando':'a '+n1(obj.prof)+' m'} · ${obj.d<30?'muy cerca':fmtD(obj.d)+' al frente'}<small>${obj.prof<=0?'Puede tocar el casco o la hélice':'Cubre menos de '+n1(T)+' m'}${obj.est?' · fondo estimado':''}</small>`); return; }
  if (peor){ const k='av-f-'+Math.round(peor.prof); if (silencio[k] && Date.now()-silencio[k]<60000) return;
    avisa(k, `⚠️ ${peor.tierra?'Bajo / orilla':'Poca agua: '+n1(peor.prof)+' m'} · ${peor.d?fmtD(peor.d)+' al frente':'aquí mismo'}<small>Reduce velocidad y sube el motor${peor.est?' · fondo estimado':''}</small>`); return; }
  if (ruta){ const k='av-r'; if (silencio[k] && Date.now()-silencio[k]<180000) return;
    avisa(k, `⚠️ La ruta pasa por ${n1(ruta.prof)} m de agua dentro de ${fmtD(ruta.d)}<small>Ve despacio por ese tramo${ruta.est?' · fondo estimado':''}</small>`,'ambar'); return; }
  if (alertaKey && alertaKey.startsWith('av') && Date.now()-alertaT>8000) quitaAviso('av');
}
let vigBusy=false; setInterval(async()=>{ if(vigBusy) return; vigBusy=true; try{ await vigilaAgua(); }catch(e){} vigBusy=false; }, 2000);
setInterval(()=>{ if (H!==pelH) pintaPeligros(); }, 3000);

// ================= 2. ESTADÍSTICAS Y MAPA DE CALOR =================
const heatOn=$('heatOn'); const heat=L.layerGroup(); heatOn.checked=S('HeatOn',false);
function lunaTxt(p){ return p<15?'🌑 Nueva':p<45?'🌒 Creciente':p<70?'🌓 Media':p<90?'🌔 Casi llena':'🌕 Llena'; }
function franja(h){ return h<7?'Madrugada (0-7)':h<11?'Mañana (7-11)':h<15?'Mediodía (11-15)':h<19?'Tarde (15-19)':'Noche (19-24)'; }
function barras(titulo, mapa, total){
  const filas = Object.entries(mapa).sort((a,b)=>b[1].n-a[1].n).slice(0,6);
  if (!filas.length) return '';
  const mx = Math.max(...filas.map(f=>f[1].n));
  return `<h3 style="font-size:14px;margin:10px 0 4px">${titulo}</h3>` + filas.map(([k,v])=>`<div class="stb"><span title="${esc(k)}">${esc(k)}</span><i style="width:${Math.max(6,v.n/mx*110)}px"></i><span>${v.n}${v.kg?` · ${n1(v.kg/v.nk)} kg`:''}</span></div>`).join('');
}
function renderStats(){
  const C = (typeof catches!=='undefined'?catches:[]) || [];
  const el=$('stats');
  if (!C.length){ el.textContent='Aún no hay capturas. Usa «+ Pez» cuando saques uno.'; heat.clearLayers(); return; }
  const add=(m,k,c)=>{ if(k==null||k==='') return; const o=m[k]||(m[k]={n:0,kg:0,nk:0}); o.n+=(c.n||1); if(c.kg){ o.kg+=c.kg; o.nk++; } };
  const sp={},lu={},fr={},ln={},pr={},vi={},pf={};
  let tot=0, kg=0, nk=0, max=null;
  C.forEach(c=>{ tot+=(c.n||1); if(c.kg){ kg+=c.kg; nk++; if(!max||c.kg>max.kg) max=c; }
    add(sp,c.sp,c); add(lu,c.lure||'(sin apuntar)',c); add(fr,franja(new Date(c.t).getHours()),c);
    const w=c.wx||''; const ml=w.match(/luna (\d+)%/); if(ml) add(ln,lunaTxt(+ml[1]),c);
    const mp=w.match(/(\d{3,4}) hPa/); if(mp){ const p=+mp[1]; add(pr,p<1010?'Baja (<1010)':p<1020?'Normal (1010-1020)':'Alta (>1020)',c); }
    const mv=w.match(/(\d+) km\/h/); if(mv){ const s=+mv[1]; add(vi,s<8?'Calma (<8 km/h)':s<20?'Brisa (8-20)':'Viento (>20)',c); }
    const prof = c.dep!=null ? c.dep : null; if (prof!=null) add(pf, prof<3?'0-3 m':prof<6?'3-6 m':prof<10?'6-10 m':'+10 m', c);
  });
  el.innerHTML = `<b>${tot} peces</b> en ${C.length} capturas${nk?` · media ${n1(kg/nk)} kg`:''}${max?` · mayor ${n1(max.kg)} kg (${esc(max.sp)}, ${new Date(max.t).toLocaleDateString()})`:''}`
    + barras('Por especie',sp) + barras('Cebo o señuelo que más da',lu) + barras('Hora del día',fr) + barras('Luna',ln) + barras('Presión',pr) + barras('Viento',vi) + barras('Profundidad',pf)
    + '<div class="hint" style="margin-top:6px">La luna, la presión y el viento salen de las condiciones guardadas en cada captura.</div>';
  // mapa de calor: rejilla de ~150 m
  heat.clearLayers();
  const g={}; C.forEach(c=>{ const k=Math.round(c.lat/0.0014)+'_'+Math.round(c.lon/0.0018); (g[k]=g[k]||{n:0,la:0,lo:0}); g[k].n+=(c.n||1); g[k].la+=c.lat; g[k].lo+=c.lon; });
  const mx=Math.max(...Object.values(g).map(v=>v.n));
  Object.values(g).forEach(v=>{ const t=v.n/mx, c=[v.la/(v.n||1), v.lo/(v.n||1)];
    [3,2,1].forEach(r=>L.circle(c,{radius:40+r*45,stroke:false,fillColor:t>0.66?'#ff1744':t>0.33?'#ff9100':'#ffea00',fillOpacity:0.12+0.1*t,interactive:false}).addTo(heat));
    L.circleMarker(c,{radius:9,color:'#fff',weight:1,fillColor:'#d50000',fillOpacity:.85}).bindTooltip(`${v.n} peces aquí`).addTo(heat); });
  heatOn.checked ? heat.addTo(map) : map.removeLayer(heat);
}
heatOn.onchange=()=>{ SS('HeatOn',heatOn.checked); renderStats(); };
// recalcula cuando cambian las capturas
let ncat=-1; setInterval(()=>{ const n=(typeof catches!=='undefined'?catches.length:0)+'_'+JSON.stringify((catches||[]).slice(-1)); if(n!==ncat){ ncat=n; renderStats(); renderDiario(); } }, 3000);

// ================= 3. ALARMA DE TORMENTA Y VIENTO =================
const tmOn=$('torOn'), tmGust=$('tmGust'), tmInfo=$('torInfo');
tmOn.checked=S('TormOn',true);   // ajuste propio: antes lo compartía con el mapa térmico y apagar uno apagaba el otro
 tmGust.value=S('TmGust',40);
tmOn.onchange=()=>{ SS('TormOn',tmOn.checked); if(tmOn.checked){ try{ if(window.Notification && Notification.permission==='default') Notification.requestPermission(); }catch(e){} revisaTormenta(true); } else quitaAviso('tm'); };
tmGust.oninput=()=>{ const v=+tmGust.value; if(v>=15&&v<=120){ SS('TmGust',v); revisaTormenta(false); } };
async function revisaTormenta(forzar){
  if (!tmOn.checked) return;
  let j=S('tm',null);
  if (navigator.onLine && (forzar || !j || Date.now()-j._t>20*60000)){
    try{ const u=`https://api.open-meteo.com/v1/forecast?latitude=${CEN.lat.toFixed(3)}&longitude=${CEN.lng.toFixed(3)}&hourly=weather_code,wind_gusts_10m,wind_speed_10m,precipitation&forecast_days=16&wind_speed_unit=kmh&timezone=auto`;
      const r=await fetch(u); if(r.ok){ const n=await r.json(); if (n && n.hourly && n.hourly.weather_code && n.hourly.wind_gusts_10m){ j=n; j._t=Date.now(); SS('tm',j); } } }catch(e){}
  }
  if (!j || !j.hourly || !j.hourly.weather_code){ tmInfo.textContent='Sin previsión descargada todavía (necesita internet la primera vez).'; return; }
  const h=j.hourly, now=Date.now(), G=+S('TmGust',40); let ev=null, maxG=0;
  for (let i=0;i<h.time.length;i++){ const t=new Date(h.time[i]).getTime(); if (t<now-3600e3 || t>now+3*3600e3) continue;
    maxG=Math.max(maxG,h.wind_gusts_10m[i]||0); const wc=h.weather_code[i];
    if (!ev && (wc>=95 || (h.wind_gusts_10m[i]||0)>=G || (h.precipitation[i]||0)>=4))
      ev={t, tipo: wc>=95?'⛈ Tormenta':(h.wind_gusts_10m[i]||0)>=G?`💨 Rachas de ${Math.round(h.wind_gusts_10m[i])} km/h`:`🌧 Lluvia fuerte (${h.precipitation[i]} mm/h)`}; }
  const edad = Math.round((now-(j._t||now))/60000);
  if (!h.time.some(x=>{ const t=new Date(x).getTime(); return t>=now-3600e3 && t<=now+3*3600e3; })){ tmInfo.innerHTML=`<b style="color:#e65100">⚠️ SIN DATOS de tormenta</b>: la última previsión es de hace ${Math.round(edad/60)} h y ya no cubre las próximas horas. Busca cobertura para actualizarla.`; return; }
  const viejo = edad>720 ? ` <b style="color:#e65100">⚠️ Es de hace ${edad>2880?Math.round(edad/1440)+' días':Math.round(edad/60)+' h'}</b>: las tormentas cambian en horas, fíate del cielo.` : '';
  if (ev){
    const cuando = ev.t<=now ? 'ahora' : 'hacia las '+hhmm(ev.t);
    tmInfo.innerHTML=`<b>Aviso:</b> ${ev.tipo} ${cuando}. ${viejo||`Previsión de hace ${edad} min.`}`;
    const k='tm-'+ev.tipo+'-'+new Date(ev.t).getHours();
    if (!(silencio[k] && now-silencio[k]<3600e3)){
      avisa(k, `${ev.tipo} ${cuando}<small>Busca refugio o vuelve a la rampa${S('Ramp',null)?' (🏠 Volver a la rampa, en Navegación)':''}</small>`, ev.tipo.startsWith('⛈')?'rojo':'ambar');
      try{ if (window.Notification && Notification.permission==='granted' && document.hidden) new Notification('Bass Tracking', {body: `${ev.tipo} ${cuando}`, icon:'icon-192.png'}); }catch(e){}
    }
  } else tmInfo.innerHTML=`Próximas 3 h sin avisos (rachas máx. ${Math.round(maxG)} km/h). ${viejo||`Previsión de hace ${edad} min.`}`;
}
setInterval(()=>revisaTormenta(false), 5*60000); setTimeout(()=>revisaTormenta(false), 4000);

// ================= 4. VOLVER A LA RAMPA =================
const rampInfo=$('rampInfo'), rampDark=$('rampDark'); rampDark.checked=S('RampDark',true); rampDark.onchange=()=>SS('RampDark',rampDark.checked);
let rampMk=null, eligeRampa=false;
function pintaRampa(){ const r=S('Ramp',null); if(rampMk){ map.removeLayer(rampMk); rampMk=null; }
  if(!r){ rampInfo.textContent='Aún no has guardado tu rampa o embarcadero.'; return; }
  rampMk=L.marker(r,{icon:L.divIcon({className:'',html:'<div style="font-size:24px;text-shadow:0 0 4px #fff">🏠</div>',iconSize:[26,26],iconAnchor:[13,13]})}).bindTooltip('Mi rampa').addTo(map);
  const sun = AST.day(new Date(), CEN.lat, CEN.lng).sun.dn[0];
  rampInfo.innerHTML = `Rampa guardada${lastFix?` · a ${fmtD(distM(lastFix,r))} en línea recta`:''}${sun?` · hoy anochece a las <b>${hhmm(sun)}</b>`:''}.`; }
$('rampGps').onclick=()=>{ if(!lastFix) return toast('Activa el GPS (🛰) y espera a tener posición.'); SS('Ramp',lastFix); pintaRampa(); toast('🏠 Rampa guardada aquí'); };
$('rampMap').onclick=()=>{ eligeRampa=true; window.btTracing=true; closeSheet(); toast('Toca en el mapa dónde está tu rampa'); };
$('rampGo').onclick=()=>{ const r=S('Ramp',null); if(!r) return toast('Primero guarda tu rampa.'); goTo(r[0],r[1],'Mi rampa'); };
pintaRampa();
// aviso de anochecer: si con tu velocidad de crucero llegas a la rampa después de la puesta de sol
setInterval(()=>{
  const r=S('Ramp',null); if(!r || !lastFix || !rampDark.checked) return;
  const sun = AST.day(new Date(), CEN.lat, CEN.lng).sun.dn[0]; if(!sun) return;
  const d = (typeof navTarget!=='undefined' && navTarget && navTarget.name==='Mi rampa' && navRoute && navRoute.len) ? navRoute.len : distM(lastFix,r)*1.5;
  if (d<150) return;
  const cru = Math.max(3, +S('Cruise',30)||30), min = d/(cru/3.6)/60, llega = Date.now()+min*60000, margen=(sun.getTime()-llega)/60000;
  const k='rmp-'+new Date().toDateString();
  if (margen<20 && !(silencio[k])) avisa(k, `🌇 Anochece a las ${hhmm(sun)}: vuelve ya<small>A ${cru} km/h tardas unos ${Math.round(min)} min hasta la rampa (llegarías a las ${hhmm(llega)}). Pulsa 🏠 Volver a la rampa en Navegación.</small>`,'ambar');
  pintaRampa();
}, 60000);

// ================= 5. MEDIR =================
let mide=null; const mideLine=L.polyline([],{color:'#3d5afe',weight:4,dashArray:'8 6'}).addTo(map), mideMk=L.layerGroup().addTo(map);
function pintaMide(){
  if(!mide){ mideBox.style.display='none'; mideLine.setLatLngs([]); mideMk.clearLayers(); return; }
  mideLine.setLatLngs(mide); mideMk.clearLayers(); mide.forEach(p=>L.circleMarker(p,{radius:5,color:'#fff',weight:2,fillColor:'#3d5afe',fillOpacity:1}).addTo(mideMk));
  let tot=0; for(let i=1;i<mide.length;i++) tot+=distM(mide[i-1],mide[i]);
  const last = mide.length>1 ? `<br>Último tramo: ${fmtD(distM(mide[mide.length-2],mide[mide.length-1]))} · rumbo ${Math.round(bearing(mide[mide.length-2],mide[mide.length-1]))}° ${dir8(bearing(mide[mide.length-2],mide[mide.length-1]))}` : '';
  const cru=Math.max(3,+S('Cruise',30)||30);
  mideBox.innerHTML = mide.length<2 ? '📏 Toca en el mapa el primer y el segundo punto' : `📏 <b>${fmtD(tot)}</b> en línea recta · ${Math.max(1,Math.round(tot/(cru/3.6)/60))} min a ${cru} km/h${last}`;
  mideBox.innerHTML += `<br><button id="mideBack">↶ Deshacer</button><button id="mideEnd">✓ Terminar</button>`;
  mideBox.style.display='block';
  $('mideBack').onclick=()=>{ mide.pop(); pintaMide(); };
  $('mideEnd').onclick=()=>{ mide=null; window.btTracing=false; pintaMide(); };
}
$('mideGo').onclick=()=>{ mide=[]; window.btTracing=true; closeSheet(); pintaMide(); };

// ================= 6. RECORRIDO DE PESCA =================
let plan=S('Plan',[]), planAdd=false, planOn=S('PlanOn',false);
const planLine=L.polyline([],{color:'#00c853',weight:3,dashArray:'2 8',opacity:.9}).addTo(map), planMk=L.layerGroup().addTo(map);
function ordena(){ // vecino más cercano desde tu posición (o la primera parada)
  if (plan.length<2) return; const pend=plan.slice(), out=[]; let cur=lastFix||pend[0].ll;
  while(pend.length){ let bi=0,bd=Infinity; pend.forEach((p,i)=>{ const d=distM(cur,p.ll); if(d<bd){bd=d;bi=i;} }); const p=pend.splice(bi,1)[0]; out.push(p); cur=p.ll; }
  plan=out; }
function pintaPlan(){
  SS('Plan',plan); planMk.clearLayers(); planLine.setLatLngs(plan.map(p=>p.ll));
  plan.forEach((p,i)=>L.marker(p.ll,{icon:L.divIcon({className:'',html:`<div style="background:${p.hecho?'#9e9e9e':'#00c853'};color:#fff;border:2px solid #fff;border-radius:12px;min-width:22px;height:22px;line-height:18px;text-align:center;font:bold 12px system-ui;box-shadow:0 0 4px #000">${i+1}</div>`,iconSize:[24,24],iconAnchor:[12,12]})}).bindTooltip(p.n).addTo(planMk));
  let tot=0; for(let i=1;i<plan.length;i++) tot+=distM(plan[i-1].ll,plan[i].ll);
  $('planInfo').textContent = plan.length ? `${plan.length} paradas · unos ${fmtD(tot*1.3)} navegando${planOn?' · recorrido en marcha':''}` : 'Toca en el mapa (o en «➕ Añadir al recorrido» de cualquier punto) las puntas, casas o colas que quieras pescar. La app las ordena por cercanía y te lleva en barca de una a otra.';
  $('planList').innerHTML = plan.map((p,i)=>`<div data-i="${i}">${p.hecho?'✔':(i+1)+'.'} ${esc(p.n)}<button class="del" data-x="${i}">✕</button></div>`).join('');
  $('planGo').textContent = planOn ? '⏹ Parar recorrido' : '▶ Empezar recorrido';
}
$('planList').onclick=e=>{ const x=e.target.closest('[data-x]'); if(x){ plan.splice(+x.dataset.x,1); pintaPlan(); return; } const d=e.target.closest('[data-i]'); if(d) map.setView(plan[+d.dataset.i].ll,17); };
window.btPlanAdd=(la,lo,n)=>{ plan.push({ll:[+la,+lo], n:n||('Parada '+(plan.length+1))}); ordena(); pintaPlan(); toast(`➕ Añadida al recorrido (${plan.length} paradas)`); map.closePopup(); };
$('planAdd').onclick=()=>{ planAdd=true; window.btTracing=true; closeSheet(); toast('Toca en el mapa las paradas. Pulsa ✓ arriba cuando acabes.');
  mideBox.innerHTML='🗺 Añadiendo paradas al recorrido<br><button id="planFin">✓ Listo</button>'; mideBox.style.display='block'; $('planFin').onclick=()=>{ planAdd=false; window.btTracing=false; mideBox.style.display='none'; }; };
$('planDel').onclick=()=>{ if(plan.length && confirm('¿Vaciar el recorrido?')){ plan=[]; planOn=false; SS('PlanOn',false); pintaPlan(); } };
function siguiente(){ const p=plan.find(q=>!q.hecho); if(!p){ planOn=false; SS('PlanOn',false); pintaPlan(); toast('✅ Recorrido terminado'); return; } goTo(p.ll[0],p.ll[1],'🗺 '+p.n); }
$('planGo').onclick=()=>{ if(planOn){ planOn=false; SS('PlanOn',false); pintaPlan(); return; } if(!plan.length) return toast('Añade antes alguna parada.'); plan.forEach(p=>p.hecho=false); ordena(); planOn=true; SS('PlanOn',true); pintaPlan(); siguiente(); };
setInterval(()=>{ if(!planOn || !lastFix) return; const p=plan.find(q=>!q.hecho); if(!p) return;
  if (distM(lastFix,p.ll)<30){ p.hecho=true; pintaPlan(); const nx=plan.find(q=>!q.hecho); avisa('pl-'+p.n, `✅ Parada «${esc(p.n)}»${nx?`<small>Cuando quieras ir a la siguiente («${esc(nx.n)}») pulsa ▶</small><button id="plNext" style="float:none;margin-top:6px">▶ Siguiente parada</button>`:'<small>Era la última del recorrido</small>'}`,'ambar');
    const b=$('plNext'); if(b) b.onclick=()=>{ alerta.style.display='none'; alertaKey=null; siguiente(); }; } }, 3000);
pintaPlan();

// clics en el mapa para medir, paradas y rampa
map.on('click', e=>{
  const ll=[+e.latlng.lat.toFixed(6), +e.latlng.lng.toFixed(6)];
  if (mide){ mide.push(ll); pintaMide(); return; }
  if (planAdd){ plan.push({ll, n:'Parada '+(plan.length+1)}); ordena(); pintaPlan(); return; }
  if (eligeRampa){ eligeRampa=false; window.btTracing=false; SS('Ramp',ll); pintaRampa(); toast('🏠 Rampa guardada'); }
});
// «➕ Añadir al recorrido» en las fichas de punto y en los globos
const _showSel = showSel;
showSel = function(ll){ _showSel(ll); const a=$('selActs'); if (a && !a.querySelector('.plb')){ const b=document.createElement('button'); b.className='plb'; b.textContent='➕ Recorrido'; b.onclick=()=>{ btPlanAdd(ll[0],ll[1],'Parada '+(plan.length+1)); hideSel(); }; a.appendChild(b); } };
map.on('popupopen', e=>{ const el=e.popup.getElement().querySelector('.leaflet-popup-content'); if(!el || el.querySelector('.plb')) return; const ll=e.popup.getLatLng(), t=(el.querySelector('b')?.textContent||'Parada').slice(0,40).replace(/['"\\<>]/g,'');
  const d=document.createElement('div'); d.className='plb'; d.innerHTML=`<button onclick="btPlanAdd(${ll.lat},${ll.lng},'${t}')">➕ Añadir al recorrido</button>`; el.appendChild(d); });

// ================= 7. HOMBRE AL AGUA =================
let mobMk=null;
function pintaMob(p){ if (mobMk) map.removeLayer(mobMk);
  mobMk=L.marker(p.ll,{icon:L.divIcon({className:'',html:'<div style="font-size:30px;filter:drop-shadow(0 0 4px #fff)">🆘</div>',iconSize:[32,32],iconAnchor:[16,16]}),zIndexOffset:2000}).bindTooltip('Hombre al agua · '+hhmm(p.t)).addTo(map);
  avisa('mob', `🆘 HOMBRE AL AGUA · ${hhmm(p.t)}<small>Posición marcada. Guiándote de vuelta al punto. Cierra este aviso cuando esté a bordo.</small>`); }
function quitaMob(){ SS('Mob',null); if (mobMk){ map.removeLayer(mobMk); mobMk=null; } }
$('mobBtn').onclick=()=>{
  const go = ll=>{ const p={ll, t:Date.now()}; SS('Mob',p); alertaKey=null;
    vibra([500,200,500,200,500]); pita(4,1200); pintaMob(p);
    goTo(ll[0],ll[1],'🆘 Hombre al agua'); closeSheet(); };
  if (lastFix) go(lastFix);
  else if (navigator.geolocation) navigator.geolocation.getCurrentPosition(p=>go([p.coords.latitude,p.coords.longitude]),()=>toast('Sin GPS: no se pudo marcar la posición'),{enableHighAccuracy:true,timeout:10000});
};

{ const p=S('Mob',null); if (p && p.ll && Date.now()-p.t<24*3600e3) setTimeout(()=>{ pintaMob(p); if (!navTarget) goTo(p.ll[0],p.ll[1],'🆘 Hombre al agua'); }, 2500); }

// ================= 8. DIARIO DE SALIDAS =================
function renderDiario(){
  const dias={};
  try{ for(let i=0;i<localStorage.length;i++){ const k=localStorage.key(i); const m=k.match(new RegExp('^'+STKEY+'trk_(\\d{4}-\\d{2}-\\d{2})$')); if(m){ const t=store.get(k,[]); if(t&&t.length>1) (dias[m[1]]=dias[m[1]]||{}).trk=t; } } }catch(e){}
  ((typeof catches!=='undefined'&&catches)||[]).forEach(c=>{ const d=diaLocal(c.t); (dias[d]=dias[d]||{}); (dias[d].peces=dias[d].peces||[]).push(c); });
  const ks=Object.keys(dias).sort().reverse();
  $('diario').innerHTML = ks.length ? ks.map(d=>{ const o=dias[d], t=o.trk||[], P=o.peces||[];
    let km=0; for(let i=1;i<t.length;i++) km+=distM(t[i-1],t[i]);
    const n=P.reduce((a,c)=>a+(c.n||1),0), kg=P.reduce((a,c)=>a+(c.kg||0),0), mx=P.reduce((a,c)=>Math.max(a,c.kg||0),0);
    const hs=P.map(c=>c.t).sort(), ses = hs.length ? `${hhmm(hs[0])}–${hhmm(hs[hs.length-1])}` : '';
    const wx=(P.find(c=>c.wx)||{}).wx||'';
    return `<div data-d="${d}"><b>${new Date(d+'T12:00').toLocaleDateString('es-ES',{weekday:'short',day:'numeric',month:'short',year:'numeric'})}</b> · 🐟 ${n}${kg?` · ${n1(kg)} kg (mayor ${n1(mx)})`:''}${km?` · ${n1(km/1000)} km`:''}${ses?` · ${ses}`:''}
      ${wx?`<br><span class="hint">${esc(wx)}</span>`:''}<br><button data-sh="${d}">📤 Compartir</button> <button data-ver="${d}">🗺 Ver en el mapa</button></div>`; }).join('') : '<div class="hint">Todavía no hay salidas guardadas.</div>';
  $('diario').onclick=async e=>{
    const v=e.target.closest('[data-ver]'), s=e.target.closest('[data-sh]');
    if (v){ const d=v.dataset.ver, o=dias[d], pts=(o.trk||[]).concat((o.peces||[]).map(c=>[c.lat,c.lon])); if(pts.length){ closeSheet(); map.fitBounds(pts,{padding:[60,60],maxZoom:16}); if(o.trk){ const l=L.polyline(o.trk,{color:'#ffea00',weight:4}).addTo(map); setTimeout(()=>map.removeLayer(l),60000); } } }
    if (s){ const d=s.dataset.sh, o=dias[d], P=o.peces||[]; let km=0; const t=o.trk||[]; for(let i=1;i<t.length;i++) km+=distM(t[i-1],t[i]);
      const txt = `🎣 Salida de pesca · ${porEmb('Caspe-Mequinenza','Jándula','Torre de Abraham')} · ${new Date(d+'T12:00').toLocaleDateString('es-ES')}\n🐟 ${P.reduce((a,c)=>a+(c.n||1),0)} peces${P.length?': '+P.map(c=>cTxt(c)+(c.lure?' ('+c.lure+')':'')).join(', '):''}\n🚤 ${n1(km/1000)} km navegados${H!==null?`\n💧 Agua a ${n1(H)} m`:''}\nBass Tracking`;
      try{ if (navigator.share) await navigator.share({title:'Mi salida de pesca', text:txt}); else { await navigator.clipboard.writeText(txt); toast('Copiado: pégalo en WhatsApp'); } }catch(err){} }
  };
}
renderStats(); renderDiario();
window.btDebug = {revisaTormenta, cotaVaso, vigilaAgua, PEL, pintaPeligros, pelLayer, revisaTormenta, renderStats, renderDiario};
})();
