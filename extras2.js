/* Bass Tracking · extras 2: dónde pescar hoy, temperatura del agua y estación, viento en el mapa, cómo atacar
   una estructura, velocidad por zonas, modo noche, fotos en las capturas, exportación optimizada para la Lowrance
   y nivel automático. Se apoya en index.html y en extras.js (window.btDebug). */
(function(){
'use strict';
const $ = id => document.getElementById(id);
const S = (k,d) => store.get(STKEY+k, d), SS = (k,v) => store.set(STKEY+k, v);
const n1 = v => (Math.round(v*10)/10).toFixed(1).replace('.',',');
const fmtD = d => d<1000 ? Math.round(d)+' m' : (d/1000).toFixed(1).replace('.',',')+' km';
const dir8 = b => ['N','NE','E','SE','S','SO','O','NO'][Math.round(((b%360)+360)%360/45)%8];
const dest = (ll,brg,d) => { const r=brg*Math.PI/180; return [ll[0]+d*Math.cos(r)/111320, ll[1]+d*Math.sin(r)/(111320*Math.cos(ll[0]*Math.PI/180))]; };
const DBG = () => window.btDebug || {};
const EMB = STKEY==='jd' ? 'Jándula' : 'Caspe', EMBF = STKEY==='jd' ? 'jandula' : 'caspe';

document.head.insertAdjacentHTML('beforeend', `<style>
.card2{background:var(--bg);border:1px solid var(--border);border-radius:12px;padding:8px 10px;margin:6px 0;font-size:13px}
.card2 b{font-size:14px}
.site{display:flex;gap:8px;align-items:flex-start;padding:6px 0;border-bottom:1px solid var(--border);cursor:pointer}
.site .r{flex:none;width:24px;height:24px;border-radius:12px;background:#00897b;color:#fff;font:bold 13px/24px system-ui;text-align:center}
.thumb{width:64px;height:64px;object-fit:cover;border-radius:8px;margin:2px 4px 2px 0;vertical-align:middle}
html.noche .leaflet-tile-pane,html.noche .leaflet-overlay-pane canvas{filter:brightness(.42) contrast(1.15) saturate(.7)}
html.noche{--panel:#1b0505!important;--bg:#120303!important;--text:#ff8a80!important;--muted:#c4625a!important;--border:#4a1414!important;--accent:#ff5252!important}
#rojo{position:fixed;inset:0;pointer-events:none;z-index:5000;background:#ff0000;mix-blend-mode:multiply;opacity:0;transition:opacity .3s}
html.rojo #rojo{opacity:.55}
</style>`);
const rojo=document.createElement('div'); rojo.id='rojo'; document.body.appendChild(rojo);

function seccion(g, html, primero){ const d=document.createElement('div'); d.className='sec'; d.dataset.g=g; d.innerHTML=html; const side=$('side');
  if (primero){ const f=[...side.querySelectorAll('.sec')].find(e=>e.dataset.g===g); f ? side.insertBefore(d,f) : side.appendChild(d); } else side.appendChild(d); return d; }

// ================= TIEMPO: datos comunes (previsión y días pasados) =================
async function wxData(forzar){
  let j=S('wx2',null);
  if (navigator.onLine && (forzar || !j || !j.hourly || !j.hourly.temperature_2m || Date.now()-j._t > 3*3600e3)){   // 16 días: es lo que queda guardado para usar sin conexión
    try{ const u=`https://api.open-meteo.com/v1/forecast?latitude=${CEN.lat.toFixed(3)}&longitude=${CEN.lng.toFixed(3)}&daily=temperature_2m_mean,temperature_2m_max,temperature_2m_min&hourly=wind_speed_10m,wind_direction_10m,wind_gusts_10m,cloud_cover,pressure_msl,temperature_2m,precipitation&past_days=45&forecast_days=16&wind_speed_unit=kmh&timezone=auto`;
      const r=await fetch(u); if(r.ok){ j=await r.json(); j._t=Date.now(); SS('wx2',j); } }catch(e){}
  }
  return j;
}
function vientoAhora(j){
  // la del día elegido en «Tiempo» si cubre la hora actual; si no (otro día, o la app abierta desde ayer), la previsión larga guardada
  const now=Date.now(); let h=null, bi=0;
  for (const c of [(typeof lastWx!=='undefined' && lastWx && lastWx.hourly), j&&j.hourly]){ if (!c||!c.time) continue; let bd=Infinity, k=0;
    c.time.forEach((t,i)=>{ const d=Math.abs(new Date(t).getTime()-now); if(d<bd){bd=d;k=i;} });
    if (bd<=3*3600e3 && c.wind_speed_10m[k]!=null){ h=c; bi=k; break; } }
  if (!h) return null;
  return {dir:h.wind_direction_10m[bi], v:h.wind_speed_10m[bi], nub:h.cloud_cover?h.cloud_cover[bi]:null, pres:h.pressure_msl?h.pressure_msl[bi]:null};
}

// ================= 2. TEMPERATURA DEL AGUA Y ESTACIÓN DEL BLACK BASS =================
// Agua superficial ≈ media del aire de los últimos días con inercia (constante ~10 días); sin datos, la normal del mes.
const NORMAL = STKEY==='jd' ? [9,10,13,16,20,25,28,28,24,19,13,10] : [9,9,11,14,18,22,25,26,24,20,16,12];
// Medida real de referencia (sonda): corrige la estimación, con un peso que se va perdiendo en unas semanas.
const AGUA_REF = STKEY==='jd' ? null : {t:16, fecha:'2026-12-10'};   // Caspe: 16 °C medidos por Antonio
// inercia térmica ESTACIONAL (días): capa de mezcla fina en verano (responde rápido) vs columna isoterma en invierno (lentísima).
// Así la primavera se detecta antes y la freza cae en fecha, sin perder la inercia larga real del invierno.
const TAUf = STKEY==='jd' ? (w => w<12?30 : w<20?15 : 9) : (w => w<12?45 : w<20?22 : 12);
function tempAgua(j){
  const doy = d=>Math.floor((d-new Date(d.getFullYear(),0,0))/864e5);
  const hoy=new Date();
  const clim = (d)=>{ const t=doy(d)/365*12-0.5, i=Math.floor((t+12)%12), f=t-Math.floor(t); return NORMAL[i]*(1-f)+NORMAL[(i+1)%12]*f; };
  let est=null, tend=0, fuente='normal de la época'; const porDia={};
  if (j && j.daily && j.daily.temperature_2m_mean){
    const T=j.daily.temperature_2m_mean, D=j.daily.time; let w=null, hist=[];
    for (let i=0;i<T.length;i++){ if (new Date(D[i])>hoy) break; if (T[i]==null) continue; w = w===null ? clim(new Date(D[i])) : w + (T[i]-w)/TAUf(w); hist.push(w); porDia[D[i]]=w+0.3; }
    if (w!==null){ est = w + 0.3; tend = hist.length>7 ? hist[hist.length-1]-hist[hist.length-8] : 0; fuente='temperatura del aire de las últimas semanas'; }
  }
  if (est===null){ est = clim(hoy); tend = clim(new Date(hoy.getTime()+7*864e5))-est; }
  const modelo = est;
  // Corrección con la última medida (la del usuario manda sobre la de referencia)
  const med = S('AguaMed', null), ref = med || (AGUA_REF && {t:AGUA_REF.t, ts:new Date(AGUA_REF.fecha+'T12:00').getTime()});
  let medida=null;
  if (ref){
    const dias = (Date.now()-ref.ts)/864e5;
    const base = ref.est!=null ? ref.est : (porDia[new Date(ref.ts).toISOString().slice(0,10)] ?? clim(new Date(ref.ts)));
    if (dias>=0 && dias<60){
      const peso = Math.exp(-dias/20);
      est = est + (ref.t-base)*peso;
      medida = {t:ref.t, dias, tuya:!!med};
      fuente = (dias<1 ? 'medida de hoy' : `medida de hace ${Math.round(dias)} día${Math.round(dias)===1?'':'s'}`) + (dias>=1?' corregida con el aire de estos días':'');
    }
  }
  est = Math.max(5, Math.min(31, est));
  // bache de post-freza: 0-16 días tras cruzar ~19 °C subiendo en primavera (los peces guardan/recuperan y comen poco)
  let postFreza=false;
  try{ const ds=Object.keys(porDia).sort(); let cruce=null;
    for (let i=1;i<ds.length;i++){ const m=new Date(ds[i]).getMonth(); if (m<2||m>6) continue; if (porDia[ds[i-1]]<19 && porDia[ds[i]]>=19) cruce=ds[i]; }
    if (cruce){ const dpf=(hoy-new Date(cruce))/864e5; if (dpf>=0 && dpf<=16) postFreza=true; }
  }catch(e){}
  return {t:est, tend, fuente, modelo, medida, postFreza};
}
function estacion(t, tend, mesQ){
  const mes=mesQ!=null ? mesQ : new Date().getMonth(), jd=STKEY==='jd';
  const otono = mes>=7 && mes<=11, invierno = mes<=1;          // de agosto a diciembre el agua va de bajada
  if (otono || mes===0) tend=Math.min(tend,-0.5);
  const sur = jd ? 'las orillas y reculas que miran al sur, al abrigo del viento' : 'las orillas y reculas que miran al sur (la orilla norte de cada recula), al abrigo del cierzo';
  const termo = jd ? '6-10 m' : '6-9 m (cambia con los desembalses)';
  const frezaVentana = jd ? 'En el Jándula suele ser de marzo a abril.' : 'En Caspe suele ser de abril a mayo.';
  if (t<10)  return {f:'Invierno', d:jd?[8,15]:[7,14], tipos:['veril','loma','casa','punta'], txt:'Pez parado y profundo: busca veriles y lomas hondas, cerca del cauce viejo. Pesca muy lento (jig de fútbol, drop shot, blade bait, jerkbait suspending con paradas largas) en las horas centrales, cuando más calienta el sol, y en el agua al sol.'};
  if (t<15 && otono) return {f:'Otoño tardío', d:[4,9], tipos:['veril','punta','casa','cola'], txt:'El agua se enfría: el pez baja a 4-9 m en veriles y puntas, siguiendo al pasto. Jerkbait suspending, lipless, cuchara de jigging o blade bait, jig de fútbol y drop shot.'};
  if (t<15 && (invierno || tend<0)) return {f:'Final del invierno', d:[5,10], tipos:['veril','punta','casa','loma'], txt:`Pez todavía hondo, pero en los días de sol empieza a moverse hacia las primeras caídas junto a las zonas de freza, sobre todo en ${sur}. Jerkbait suspending muy lento, jig y drop shot.`};
  if (t<15) return {f:'Pre-freza', d:[3,7], tipos:['punta','cola','casa','veril'], txt:`El black bass sube hacia ${sur}: es el agua que antes se calienta. Paradas de 3-6 m junto a piedra, grava o estructura. Jerkbait, crankbait, lipless y jig.`};
  if (t<20 && otono) return {f:'Otoño', d:[2,6], tipos:['cola','punta','casa','vegetacion'], txt:'Persigue al pez pasto hacia las colas y orillas con viento. Señuelos rápidos: spinnerbait, crankbait, lipless, swimbait y superficie al amanecer.'};
  if (t<19) return {f:'Freza', d:jd?[1.5,4]:[0.6,2.5], tipos:['cola','casa','vegetacion','punta'], txt:`Freza en colas someras y abrigadas, fondos duros a 1-3 m, junto a casas, muros y matorral inundado. ${frezaVentana} Pesca de vista y señuelos lentos (texas, tubo, wacky); los machos cuidan el nido: si sacas uno, devuélvelo en el acto si la normativa del tramo lo permite.`};
  if (t<25 && otono) return {f:'Principio de otoño', d:[2,6], tipos:['punta','cola','vegetacion','casa'], txt:'El agua empieza a enfriarse y el pez sale a comer pez pasto a puntas, colas y orillas batidas por el viento. Superficie (stickbait, popper), spinnerbait, crankbait y swimbait.'};
  if (t<25)  return {f:'Post-freza / principio de verano', d:[3,7], tipos:['punta','casa','veril','vegetacion'], txt:'Pez en la primera caída fuera de las zonas de freza: puntas, casas y muros a 3-7 m. Superficie al amanecer y al anochecer; rana en el matorral inundado.'};
  return {f:'Verano', d:jd?[6,12]:[3,8], tipos:['veril','casa','loma','punta'], txt:`Agua caliente: el pez busca la sombra y los veriles por encima de la termoclina (≈ ${termo}; mírala en la sonda: debajo apenas hay oxígeno ni pez). Superficie y rana al alba y al anochecer, de día profundo y en sombra; en julio y agosto la noche también da peces.`};
}
seccion('tiempo', `<h2>🌡 Agua y estación del black bass</h2><div id="agua2" class="card2">Calculando…</div>
  <div class="row"><span>📟 Agua medida con la sonda</span><input id="aguaMed" type="number" step="0.1" min="0" max="35" inputmode="decimal" style="width:5em" placeholder="°C"><button id="aguaMedOk">Guardar</button></div>
  <div class="hint">Si la apuntas, la app la usa en vez de la estimación y la va ajustando con el tiempo de los días siguientes.</div>`, true);
let EST=null, TA=null;
$('aguaMedOk').onclick = async ()=>{
  const v=parseFloat(String($('aguaMed').value).replace(',','.'));
  if (!(v>0 && v<36)) return toast('Escribe la temperatura en °C, por ejemplo 16');
  const j=await wxData();
  const m = tempAgua(j).modelo;   // estimación sin medidas en este momento
  SS('AguaMed', {t:v, ts:Date.now(), est:m}); $('aguaMed').value='';
  toast(`💧 Agua ${n1(v)} °C guardada`); pintaAgua(false);
};
async function pintaAgua(abrir){
  const j=await wxData(); TA=tempAgua(j); EST=estacion(TA.t, TA.tend);
  const termo = TA.t>=21 ? (STKEY==='jd' ? ' · termoclina hacia 6-10 m' : ' · termoclina hacia 6-9 m') : '';
  const esMedida = TA.medida && TA.medida.dias<1;
  $('agua2').innerHTML = `<b>💧 Agua ${esMedida?'':'≈ '}${n1(TA.t)} °C</b> ${TA.tend>0.3?'subiendo ↗':TA.tend<-0.3?'bajando ↘':'estable →'}${termo}<br><b>${EST.f}</b>: ${EST.txt}<br><span class="hint">Mejor profundidad ahora: ${EST.d[0]}-${EST.d[1]} m. ${TA.medida ? 'Según la '+TA.fuente+'.' : 'Estimación a partir de la '+TA.fuente+'; no es una medida. Apunta la de la sonda para afinarla.'}</span>`;
  const k='agua-'+new Date().toDateString();
  if (abrir && !S(k,false)){ SS(k,true); setTimeout(()=>toast(`🌡 Agua ≈ ${n1(TA.t)} °C · ${EST.f}: busca ${EST.d[0]}-${EST.d[1]} m. Mira «Dónde pescar hoy» en 🎯`, 9000), 2500); }
  pintaSitios();
}

// ================= 1. DÓNDE PESCAR HOY =================
seccion('sitios', `<h2>⭐ Dónde pescar hoy</h2>
  <div id="hoy2" class="hint">Calculando…</div>
  <div class="row"><button id="hoyPlan" class="primary">🗺 Meterlos en el recorrido</button><button id="hoyMap">👁 Verlos en el mapa</button></div>
  <div id="hoyList"></div>`, true);
const hoyLayer=L.layerGroup();
let SITIOS=[];
function clase(tipo){ if (tipo==='OTRO'||tipo==='ERA') return 'otro'; if (tipo==='ARB'||tipo==='ARBOL'||tipo==='ARBOLEDA') return 'vegetacion'; if (['CASA','NAVE','CORRAL','IGL','RUINA','MOLINO','ESTACION','POZO'].includes(tipo)) return 'casa'; if (['MURO','PRESA','PTE'].includes(tipo)) return 'casa'; if (['ROCA','AFLORAMIENTO','MAJANO'].includes(tipo)) return 'punta'; return 'casa'; }
function candidatos(){
  const C=[]; const P=META.pesca||{};
  const desc = (typeof discarded!=='undefined' && discarded) || new Set();
  (DET.puntos||[]).forEach(p=>{ if(!(p.bajo_agua||p.orilla) || p.dudosa || desc.has(p.id)) return; const z=p.z!=null?p.z:p.ze; if(z==null) return; C.push({ll:[p.lat,p.lon], z, tipo:clase(p.tipo), nom:(typeof nom==='function'?nom(p.tipo):p.tipo), ico:(typeof ico==='function'?ico(p.tipo):'🏠'), est:p.z==null}); });
  (P.puntas||[]).forEach(q=>{ const z=q.z!=null?q.z:q.ze; if(z!=null) C.push({ll:q.p, z, tipo:'punta', nom:'Punta', ico:'🔺'}); });
  (P.colas||[]).forEach(q=>{ const ll=q.p||q; C.push({ll, z:q.z!=null?q.z:(q.ze!=null?q.ze:null), tipo:'cola', nom:'Cola de recula', ico:'🎯'}); });
  (P.lomas||[]).forEach(q=>{ const z=q.z!=null?q.z:q.ze; if(z!=null) C.push({ll:q.p, z, tipo:'loma', nom:'Loma sumergida', ico:'⛰'}); });
  (P.vegetacion||[]).forEach(v=>{ if(v.p&&v.p.length){ const la=v.p.reduce((a,b)=>a+b[0],0)/v.p.length, lo=v.p.reduce((a,b)=>a+b[1],0)/v.p.length; C.push({ll:[la,lo], z:null, tipo:'vegetacion', nom:'Vegetación inundada', ico:'🌿', area:v.area}); } });
  (META.cortados||[]).forEach(l=>{ const m=l[Math.floor(l.length/2)]; C.push({ll:m, z:null, tipo:'veril', nom:'Cortado / veril', ico:'🧱', pts:l}); });
  return C;
}
const CANDS = candidatos();
function prefsUsuario(){ // lo que te ha funcionado: profundidad y tipo de sitio cercano a tus capturas
  const C=(typeof catches!=='undefined'?catches:[])||[]; if (C.length<3) return null;
  const tipos={}, profs=[];
  C.forEach(c=>{ let best=null,bd=80; CANDS.forEach(s=>{ const d=distM([c.lat,c.lon],s.ll); if(d<bd){bd=d;best=s;} }); if(best){ tipos[best.tipo]=(tipos[best.tipo]||0)+(c.n||1); }
    if (c.dep!=null) profs.push(c.dep); });
  profs.sort((a,b)=>a-b);
  return {tipos, prof: profs.length>=3 ? [profs[Math.floor(profs.length*0.25)], profs[Math.floor(profs.length*0.75)]] : null, n:C.length};
}
function cebosHoy(){
  const C=(typeof catches!=='undefined'?catches:[])||[]; if (C.length<3) return '';
  const w=vientoAhora(S('wx2',null)); const lu={};
  C.forEach(c=>{ let peso=1; const s=c.wx||''; const mp=s.match(/(\d{3,4}) hPa/), mv=s.match(/(\d+) km\/h/);
    if (w && w.pres && mp && Math.abs(+mp[1]-w.pres)<6) peso+=1; if (w && mv && Math.abs(+mv[1]-w.v)<8) peso+=1;
    if (Math.abs(new Date(c.t).getHours()-new Date().getHours())<=2) peso+=1;
    if (c.lure) lu[c.lure]=(lu[c.lure]||0)+peso*(c.n||1); });
  const top=Object.entries(lu).sort((a,b)=>b[1]-a[1]).slice(0,3).map(x=>x[0]);
  return top.length ? `Con condiciones parecidas te han funcionado: <b>${top.map(esc).join(', ')}</b>.` : '';
}
// profundidad con el nivel hh en un punto según el mapa del fondo (rejilla de extras3); null = fuera del agua; undefined = aún sin cargar
function demCel(ll){ const D=window.btDebug3&&btDebug3.DEM; if(!D||!D.W) return undefined; const n=2**13, fx=(ll[1]+180)/360*n, fy=(1-Math.asinh(Math.tan(ll[0]*Math.PI/180))/Math.PI)/2*n;
  const x=Math.floor((fx-D.x0)*D.T), y=Math.floor((fy-D.y0)*D.T); return (x<0||y<0||x>=D.W||y>=D.Hh) ? null : {D,x,y}; }
function profFondo(ll, hh){ const c=demCel(ll); if(!c) return c; const f=c.D.fz[c.y*c.D.W+c.x]; return isNaN(f)||f>=hh ? null : hh-f; }
// el punto con agua (≥ pmin m) más cercano a alguno de los puntos dados, a menos de rM metros
function aguaCerca(pts, hh, rM, pmin){
  let best=null, bd=Infinity;
  for (const p of pts){ const c=demCel(p); if(!c) { if (c===undefined) return undefined; continue; } const {D,x,y}=c, r=Math.ceil(rM/D.pm);
    for (let dy=-r;dy<=r;dy++) for (let dx=-r;dx<=r;dx++){ const xx=x+dx, yy=y+dy; if(xx<0||yy<0||xx>=D.W||yy>=D.Hh) continue;
      const f=D.fz[yy*D.W+xx], d2=dx*dx+dy*dy; if (isNaN(f) || hh-f<pmin || d2>r*r || d2>=bd) continue;
      // las 8 celdas de alrededor también con agua: que no quede en la misma orilla
      let ok=true; for (let a=-1;a<=1&&ok;a++) for (let b=-1;b<=1;b++){ const k=(yy+a)*D.W+xx+b, g=D.fz[k]; if (!(g<hh)) { ok=false; break; } }
      if (!ok) continue; bd=d2; const n=2**13, tx=D.x0+(xx+0.5)/D.T, ty=D.y0+(yy+0.5)/D.T;
      best=[Math.atan(Math.sinh(Math.PI*(1-2*ty/n)))*180/Math.PI, tx/n*360-180]; } }
  return best;
}
let demPedido=false;
function pintaSitios(){
  if (!EST) return;
  const pu=prefsUsuario(); let rango = pu&&pu.prof ? [Math.max(0.5,(pu.prof[0]+EST.d[0])/2), (pu.prof[1]+EST.d[1])/2] : EST.d.slice();
  // profundidad objetivo modulada por las condiciones (no fija por época): agua clara → algo más hondo; calor de verano → hacia la termoclina
  try{ const cc = window.btTecnica && btTecnica.ahora ? btTecnica.ahora() : null; const frias=['Invierno','Final del invierno','Pre-freza','Otoño tardío'];
    if (cc){ const turb = cc.tur!=null?cc.tur : (STKEY==='jd'?-0.5:0.3);
      if (turb < -0.3) rango=[rango[0]+1, rango[1]+1.5];                              // agua clara: el pez aguanta más hondo
      if (!frias.includes(EST.f) && TA.t>=24){ const zT=(STKEY==='jd'?10:7)+Math.max(0,Math.min(4,TA.t-24)); rango=[Math.max(rango[0],zT-4), Math.min(Math.max(rango[1],zT-1), zT)]; }   // verano: pegado a la termoclina, nunca por debajo
      rango=[Math.max(0.5,rango[0]), rango[1]]; } }catch(e){}
  const desde = lastFix || S('Ramp',null) || null;
  const w = vientoAhora(S('wx2',null));
  const hh = H!==null ? H : (typeof CV!=='undefined' && CV.L!=null ? CV.L : null);   // sin nivel puesto, el embalse lleno (como el mapa)
  if (hh!==null && demCel(CANDS[0]?CANDS[0].ll:[0,0])===undefined && !demPedido && window.btDebug3){ demPedido=true; btDebug3.cargaDEM().then(()=>pintaSitios()).catch(()=>{}); }
  const sc = CANDS.map(s0=>{
    let p=0, prof=null, why=[], s=s0;
    // nunca fuera del agua: comprobado con el nivel de hoy y el mapa del fondo
    if (hh!==null){
      if (s.z!=null){ if (hh-s.z<=0.3) return null; const pf=profFondo(s.ll,hh); if (pf===null && !aguaCerca([s.ll],hh,40,0.3)) return null; }
      else if (s.tipo==='veril'){ const q=aguaCerca(s.pts||[s.ll], hh, 120, 1.5); if (!q) return null; s={...s, ll:q}; }   // el pie del cortado, ya en el agua
      else { const q=aguaCerca([s.ll],hh,80,0.8); if (!q) return null; s={...s, ll:q}; }   // colas y vegetación: el agua de verdad más cercana, con agua alrededor
    }
    if (H!==null && s.z!=null){ prof=H-s.z; if (prof<=0.3) return null;
      if (prof>=rango[0] && prof<=rango[1]){ p+=4; why.push(`${n1(prof)} m`);} else { const dd=prof<rango[0]?rango[0]-prof:prof-rango[1]; p+=Math.max(0,3-dd); if(dd<3) why.push(`${n1(prof)} m`); } }
    else if (s.tipo==='cola' || s.tipo==='vegetacion') { if (EST.d[0]<=3) { p+=2; why.push('somero'); } }
    else if (s.tipo==='veril') { if (EST.d[1]>=7) { p+=2.5; why.push('caída fuerte'); } }
    const ti=EST.tipos.indexOf(s.tipo); if (ti>=0){ p+=3-ti*0.6; }
    if (pu && pu.tipos[s.tipo]) { p+=Math.min(2.5, pu.tipos[s.tipo]/Math.max(1,pu.n)*6); why.push('te ha dado peces'); }
    if (w && w.v>=8 && (s.tipo==='punta'||s.tipo==='cola'||s.tipo==='veril')){ p+=0.6; }
    if (s.tipo==='otro') p-=1.5;
    if (s.tipo==='vegetacion') p+=0.8;
    const tq = window.btTermo && btTermo.at(s.ll); if (tq){ p+=tq.p; if (tq.txt) why.push(tq.txt); }   // agua más caliente o más fresca según la fase (extras4)                                     // el matorral inundado casi siempre tiene pez
    const rt = window.btDebug3 && btDebug3.ritmo && btDebug3.ritmo(), cmd = rt && (rt.d1||rt.d7) ? (rt.d1||rt.d7).cmd : 0;
    if (cmd<-8 && (s.tipo==='cola' || (prof!=null && prof<2.5))){ p-=2; why.push('el nivel baja: mejor más hondo'); }
    if (cmd>8 && (s.tipo==='cola' || s.tipo==='vegetacion')){ p+=1.5; why.push('el nivel sube: entra a lo recién mojado'); }
    if (desde){ const d=distM(desde,s.ll); p -= Math.min(3, d/4000); s._d=d; }
    return {...s, p, prof, why};
  }).filter(Boolean).sort((a,b)=>b.p-a.p);
  // variedad: no más de 3 del mismo tipo y separados al menos 300 m
  const out=[]; const nT={};
  for (const s of sc){ if (out.length>=8) break; if ((nT[s.tipo]||0)>=3) continue; if (out.some(o=>distM(o.ll,s.ll)<300)) continue; out.push(s); nT[s.tipo]=(nT[s.tipo]||0)+1; }
  SITIOS=out;
  $('hoy2').innerHTML = `<b>${EST.f}</b> · agua ≈ ${n1(TA.t)} °C · buscando ${n1(rango[0])}-${n1(rango[1])} m${H===null?' · <b>pon el % del embalse</b> para afinar la profundidad':''}. ${cebosHoy()}`;
  const TQ = window.btTecnica; out.forEach(s=>{ s.tec = TQ ? TQ.para({tipo:s.tipo, ll:s.ll, prof: s.prof!=null ? s.prof : (H!==null ? profFondo(s.ll,H) : null)}, {fase:EST.f}) : null; });   // cómo pescar cada sitio (tecnica.js)
  $('hoyList').innerHTML = out.map((s,i)=>`<div class="site" data-i="${i}"><span class="r">${i+1}</span><div>${s.ico} <b>${esc(s.nom)}</b>${s.why.length?' · '+s.why.join(' · '):''}${s.tec?`<br><span class="tec2">${s.tec.linea}</span>`:''}${s._d!=null?`<br><span class="hint">a ${fmtD(s._d)}</span>`:''}</div></div>`).join('') || '<div class="hint">No hay sitios que encajen.</div>';
  hoyLayer.clearLayers();
  out.forEach((s,i)=>L.marker(s.ll,{icon:L.divIcon({className:'',html:`<div style="background:#00897b;color:#fff;border:2px solid #fff;border-radius:13px;width:26px;height:26px;line-height:22px;text-align:center;font:bold 13px system-ui;box-shadow:0 0 6px #000">⭐${i+1}</div>`,iconSize:[30,26],iconAnchor:[15,13]}),zIndexOffset:900})
    .bindPopup(`<b>⭐ ${i+1}. ${s.ico} ${esc(s.nom)}</b><br>${s.why.join(' · ')}${s.tec?`<br>${s.tec.det}`:''}<br>${fmt(s.ll[0],s.ll[1])}<br><button class="atq" onclick="btAtaque(${s.ll[0]},${s.ll[1]},'${s.tipo}')">🎯 Cómo atacarla (dónde parar la barca)</button>`,{maxWidth:300}).addTo(hoyLayer));
}
$('hoyList').onclick=e=>{ const d=e.target.closest('[data-i]'); if(!d) return; const s=SITIOS[+d.dataset.i]; closeSheet(); hoyLayer.addTo(map); map.setView(s.ll,17); };
$('hoyMap').onclick=()=>{ if(!SITIOS.length) return; hoyLayer.addTo(map); closeSheet(); map.fitBounds(SITIOS.map(s=>s.ll),{padding:[60,60],maxZoom:15}); };
$('hoyPlan').onclick=()=>{ if(!SITIOS.length || !window.btPlanAdd) return; SITIOS.forEach(s=>btPlanAdd(s.ll[0],s.ll[1],s.nom)); hoyLayer.addTo(map); toast(`🗺 ${SITIOS.length} sitios añadidos al recorrido: ve a 🧭 y pulsa ▶ Empezar`); };
setInterval(()=>{ if(EST) pintaSitios(); }, 120000);
let lastH=H; setInterval(()=>{ if(H!==lastH){ lastH=H; if(EST) pintaSitios(); if(typeof pintaViento==='function') pintaViento(); } }, 2500);

// ================= 3. VIENTO SOBRE EL MAPA =================
seccion('capas', `<h2>🌬 Viento sobre el mapa</h2>
  <div class="row"><label><input type="checkbox" id="vtOn"> Flechas de viento y orillas batidas</label></div>
  <div class="hint" id="vtInfo">Las orillas que reciben el viento (naranja) suelen acumular pez pasto y black bass activo.</div>`);
const vtOn=$('vtOn'), vtLayer=L.layerGroup(); vtOn.checked=S('VtOn',true);
function orillaActual(){ // anillos de la superficie de agua al nivel actual (o al lleno)
  const AG=META.agua||{}; const ks=Object.keys(AG).map(Number).sort((a,b)=>a-b);
  if (ks.length && H!==null){ const ok=ks.filter(x=>x<=H+0.01); const k=(ok.length?ok[ok.length-1]:ks[0]).toFixed(2); if (AG[k]) return AG[k]; }
  return (META.contorno||[]).map(r=>[r]);
}
function pintaViento(){
  vtLayer.clearLayers(); if(!vtOn.checked){ map.removeLayer(vtLayer); return; }
  const w=vientoAhora(S('wx2',null));
  if(!w){ $('vtInfo').textContent='Sin datos de viento: abre 🌤 Tiempo con conexión.'; return; }
  const hacia=(w.dir+180)%360;
  $('vtInfo').innerHTML=`Viento del <b>${dir8(w.dir)}</b> a ${Math.round(w.v)} km/h. En naranja, las orillas que lo reciben (allí empuja el pez pasto).`;
  // flechas sobre el embalse
  const b=map.getBounds(), sp=Math.max(b.getNorth()-b.getSouth(), 0.002)/5;
  const pol = orillaActual();
  for (let la=b.getSouth()+sp/2; la<b.getNorth(); la+=sp) for (let lo=b.getWest()+sp/2; lo<b.getEast(); lo+=sp*1.3){
    L.marker([la,lo],{icon:L.divIcon({className:'',html:`<div style="transform:rotate(${hacia}deg);font-size:${Math.min(30,14+w.v*0.6)}px;color:#e3f2fd;text-shadow:0 0 3px #000;opacity:.85">⬆︎</div>`,iconSize:[30,30],iconAnchor:[15,15]}),interactive:false}).addTo(vtLayer); }
  if (w.v<6){ vtLayer.addTo(map); return; }
  // orillas batidas: tramo de orilla cuya normal hacia tierra apunta hacia donde va el viento
  const kx=Math.cos(CEN.lat*Math.PI/180);
  pol.forEach(rings=>rings.forEach((ring,ri)=>{
    let A=0; for(let i=0;i<ring.length;i++){ const p=ring[i], q=ring[(i+1)%ring.length]; A+=(p[1]*kx)*q[0]-(q[1]*kx)*p[0]; }
    const ccw=A>0, haciaTierra = (ri===0) === ccw ? 1 : -1;   // exterior: tierra fuera; huecos (islas): tierra dentro
    let tramo=[];
    const flush=()=>{ if(tramo.length>=3) L.polyline(tramo,{color:'#ff9100',weight:5,opacity:.85,interactive:false}).addTo(vtLayer); tramo=[]; };
    for(let i=0;i<ring.length;i++){ const p=ring[i], q=ring[(i+1)%ring.length];
      const dx=(q[1]-p[1])*kx, dy=q[0]-p[0]; let nx=dy, ny=-dx; nx*=haciaTierra; ny*=haciaTierra;   // normal (E,N) hacia tierra
      const nb=(Math.atan2(nx,ny)*180/Math.PI+360)%360, dif=Math.abs(((nb-hacia+540)%360)-180);
      if (dif<45){ if(!tramo.length) tramo.push(p); tramo.push(q); } else flush(); }
    flush(); }));
  vtLayer.addTo(map);
}
vtOn.onchange=()=>{ SS('VtOn',vtOn.checked); pintaViento(); };
map.on('moveend', ()=>{ if(vtOn.checked) pintaViento(); });
setInterval(pintaViento, 10*60000);

// ================= 4. CÓMO ATACAR UNA ESTRUCTURA =================
function solAz(fecha, la, lo){ // azimut y altura del sol (aprox. NOAA)
  const d=fecha, rad=Math.PI/180, doy=Math.floor((d-new Date(d.getFullYear(),0,0))/864e5), hr=d.getUTCHours()+d.getUTCMinutes()/60;
  const g=2*Math.PI/365*(doy-1+(hr-12)/24), decl=0.006918-0.399912*Math.cos(g)+0.070257*Math.sin(g)-0.006758*Math.cos(2*g)+0.000907*Math.sin(2*g)-0.002697*Math.cos(3*g)+0.00148*Math.sin(3*g);
  const eq=229.18*(0.000075+0.001868*Math.cos(g)-0.032077*Math.sin(g)-0.014615*Math.cos(2*g)-0.040849*Math.sin(2*g));
  const tst=hr*60+eq+4*lo, ha=(tst/4-180)*rad, la_=la*rad;
  const cz=Math.sin(la_)*Math.sin(decl)+Math.cos(la_)*Math.cos(decl)*Math.cos(ha), zen=Math.acos(Math.max(-1,Math.min(1,cz)));
  let az=Math.acos(Math.max(-1,Math.min(1,(Math.sin(la_)*Math.cos(zen)-Math.sin(decl))/(Math.cos(la_)*Math.sin(zen)))))/rad;
  az = ha>0 ? (az+180)%360 : (540-az)%360; return {az, alt:90-zen/rad};
}
const ataqueLayer=L.layerGroup().addTo(map);
async function ataque(ll){
  const cv=DBG().cotaVaso; if(!cv) return null;
  const w=vientoAhora(S('wx2',null)), sol=solAz(new Date(), ll[0], ll[1]);
  const c0=await cv(ll); const prof0 = c0&&!c0.tierra&&H!==null ? H-c0.z : null;
  let best=null;
  for (let b=0;b<360;b+=30){ const p=dest(ll,b,25), c=await cv(p); if(!c||c.tierra||H===null) continue; const prof=H-c.z; if(prof<2) continue;
    let s=prof*0.15;                                       // un poco más hondo es mejor para la barca
    if (w && w.v>=6){ const dif=Math.abs(((b-(w.dir+180)+540)%360)-180); s+= (180-dif)/90; }   // a sotavento: el viento te aleja del sitio en vez de echarte encima
    if (sol.alt>5){ const dif=Math.abs(((b-sol.az+540)%360)-180); s+= dif<60 ? -1.2 : 0.4; }   // sin el sol a la espalda: tu sombra no cae sobre el sitio
    if (!best || s>best.s) best={b, s, p, prof}; }
  return {best, w, sol, prof0};
}
async function montaAtaque(ll, tipo){
  const a=await ataque(ll); if(!a || !a.best) return null;
  { const pe=document.getElementById('atqPanel'); if(pe) pe.style.display='none'; }   // al pedir «cómo atacarla» no debe quedar el panel de técnica anterior
  ataqueLayer.clearLayers();
  L.polyline([a.best.p, ll],{color:'#ffd600',weight:3,dashArray:'6 6'}).addTo(ataqueLayer);
  L.marker(a.best.p,{icon:L.divIcon({className:'',html:'<div style="font-size:24px;filter:drop-shadow(0 0 3px #000)">🚤</div>',iconSize:[26,26],iconAnchor:[13,13]})}).addTo(ataqueLayer);
  let tec=null; try{ tec = window.btTecnica ? btTecnica.para({tipo:tipo||'otro', ll, prof:a.prof0}, {fase:(typeof EST!=='undefined'&&EST)?EST.f:undefined}) : null; }catch(e){}
  window._atq = {ts:Date.now(), boat:a.best.p, struct:ll, bearing:a.best.b, lanza:dir8((a.best.b+180)%360), tec};
  SS('Atq',window._atq);   // guardado: si el móvil cierra la app en segundo plano, al volver sigue sabiendo a qué sitio ibas
  return a;
}
// navegar DIRECTO al punto de la barca (desde la Home): al llegar salta solo el panel de cómo pescarla
window.btAtaqueIr = async (la,lo,tipo)=>{
  const ll=[+la,+lo]; map.closePopup(); const a=await montaAtaque(ll,tipo);
  if(!a){ toast('Pon el % del embalse para calcular el punto de la barca; de momento te llevo al sitio.'); if(window.goTo) goTo(ll[0],ll[1],'Destino'); return; }
  if(window.goTo) goTo(a.best.p[0],a.best.p[1],'Posición de ataque');
  toast('Te llevo al punto de la barca 🚤; al llegar te enseño cómo pescarla', 6000);
};
window.btAtaque = async (la,lo,tipo)=>{
  const ll=[+la,+lo]; map.closePopup(); const a=await montaAtaque(ll,tipo);
  if(!a) return toast('No encuentro una posición con al menos 2 m de agua alrededor (pon el % del embalse).');
  const w=a.w, sol=a.sol, lanza=window._atq.lanza, tec=window._atq.tec;
  const txt = `<b>🎯 Cómo atacarla</b><br>Coloca la barca a ~25 m al <b>${dir8(a.best.b)}</b> de la estructura (${n1(a.best.prof)} m de agua) y lanza hacia el <b>${lanza}</b>.`
    + (w&&w.v>=6 ? `<br>🌬 Viento del ${dir8(w.dir)} (${Math.round(w.v)} km/h): ${Math.abs(((a.best.b-w.dir+540)%360)-180)<60?'quedas a sotavento: el viento te aleja del sitio en vez de echarte encima; sujeta con el eléctrico o el ancla y lanza contra el viento con un señuelo pesado.':'te sujeta de costado; corrige con el eléctrico y no te dejes caer encima del sitio.'}` : '<br>🌬 Poco viento: acércate en silencio con el eléctrico.')
    + (sol.alt>5 ? `<br>☀️ Sol al ${dir8(sol.az)}: te pongo con el sol de cara o de lado para que tu sombra y la de la barca no caigan sobre el sitio${STKEY==='jd'?' (en agua clara espanta mucho)':''}. La sombra de la estructura cae hacia el <b>${dir8((sol.az+180)%360)}</b>: lanza también a ese lado.` : '<br>🌙 Con poca luz el pez sale de la estructura: lanza por fuera y por encima.')
    + (a.prof0!=null ? `<br>La estructura está a ${n1(a.prof0)} m.` : '')
    + `<br><button onclick="goTo(${a.best.p[0]},${a.best.p[1]},'Posición de ataque')">🧭 Llévame a la posición</button>`
    + (tec ? ` <button onclick="btVerTecnica()">🎣 Cómo pescarla</button><br><span class="hint">Al llegar a la posición de la barca te enseño cómo pescarla.</span>` : '');
  L.popup({maxWidth:300}).setLatLng(ll).setContent(txt).openOn(map);
};
// panel con «cómo pescarla» que aparece al llegar a la posición de la barca
function panelAtq(){ let el=document.getElementById('atqPanel'); if(el) return el;
  el=document.createElement('div'); el.id='atqPanel';
  el.style.cssText='position:fixed;left:8px;right:8px;bottom:calc(88px + env(safe-area-inset-bottom));z-index:1150;background:var(--panel,#0e2030);color:var(--text,#1b2430);border:1px solid var(--border,#1d3545);border-radius:14px;padding:12px 14px;box-shadow:0 4px 22px #000b;display:none;max-height:46vh;overflow:auto;font-size:14px;line-height:1.45';
  document.body.appendChild(el); try{ L.DomEvent.disableClickPropagation(el); L.DomEvent.disableScrollPropagation(el); }catch(e){}
  return el; }
function mostrarTecnica(a){ if(!a||!a.tec) return; try{ map.closePopup(); document.querySelectorAll('.leaflet-popup').forEach(e=>e.remove()); }catch(e){}   // una cosa a la vez: al mostrar cómo pescarla, se cierra el popup de «cómo atacarla»
  const el=panelAtq(), llego = typeof lastFix!=='undefined' && lastFix && distM(lastFix,a.boat)<35;
  el.innerHTML = `<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:6px"><b>${llego?'📍 Ya estás en el punto · lanza':'🎣 Cuando llegues al punto 🚤, lanza'} al ${a.lanza}</b><button onclick="document.getElementById('atqPanel').style.display='none'" style="flex:none;padding:2px 9px">✕</button></div>${a.tec.det}`;
  el.style.display='block'; el.scrollTop=0; }
window.btVerTecnica = ()=>{ if(window._atq) mostrarTecnica(window._atq); };
{ const g=S('Atq',null), nt=store.get(STKEY+'Nav',null);   // viaje a medias de antes de cerrarse la app
  if (g && g.boat && nt && Math.abs(nt.lat-g.boat[0])<1e-6 && Math.abs(nt.lon-g.boat[1])<1e-6 && Date.now()-g.ts<12*3600e3) window._atq=g; }
let _atqArr=null; setInterval(()=>{ const a=window._atq; if(!a||!a.boat||typeof lastFix==='undefined'||!lastFix) return;
  if (distM(lastFix,a.boat)<20 && _atqArr!==a.boat.join(',')){ _atqArr=a.boat.join(','); mostrarTecnica(a); } }, 4000);
map.on('popupopen', e=>{ const el=e.popup.getElement().querySelector('.leaflet-popup-content'); if(!el || el.querySelector('.atq') || /Cómo atacarla/.test(el.textContent)) return; const ll=e.popup.getLatLng();
  const d=document.createElement('div'); d.className='atq'; d.innerHTML=`<button onclick="btAtaque(${ll.lat},${ll.lng})">🎯 Cómo atacarla</button>`; el.appendChild(d); });
if (typeof showSel==='function'){ const _ss=showSel; showSel=function(ll){ _ss(ll); const a=$('selActs'); if(a && !a.querySelector('.atq')){ const b=document.createElement('button'); b.className='atq'; b.textContent='🎯 Cómo atacarla'; b.onclick=()=>{ hideSel(); btAtaque(ll[0],ll[1]); }; a.appendChild(b); } }; }
// al llegar a una parada del recorrido o a un destino, ofrecerlo
let lastArr=null; setInterval(()=>{ if(typeof navTarget==='undefined'||!navTarget||!lastFix) return; const d=distM(lastFix,[navTarget.lat,navTarget.lon]);
  if (d<60 && lastArr!==navTarget.name && !/ataque|rampa|Hombre/i.test(navTarget.name)){ lastArr=navTarget.name; btAtaque(navTarget.lat,navTarget.lon); } }, 4000);

// ================= 6. VELOCIDAD MÁXIMA POR ZONAS =================
seccion('nav', `<h2>🐢 Velocidad en zonas someras</h2>
  <div class="row"><label><input type="checkbox" id="vzOn"> Avisarme si voy rápido por poca agua o cerca de estructuras</label></div>
  <div class="row"><label>Máximo <input id="vzMax" type="number" min="3" max="60" step="1" style="width:60px"> km/h con menos de <input id="vzProf" type="number" min="1" max="10" step="0.5" style="width:56px"> m</label></div>`);
const vzOn=$('vzOn'), vzMax=$('vzMax'), vzProf=$('vzProf');
vzOn.checked=S('VzOn',true); vzMax.value=S('VzMax',12); vzProf.value=S('VzProf',4);
vzOn.onchange=()=>SS('VzOn',vzOn.checked); vzMax.oninput=()=>{ const v=+vzMax.value; if(v>=3) SS('VzMax',v); }; vzProf.oninput=()=>{ const v=parseFloat(String(vzProf.value).replace(',','.')); if(v>=1) SS('VzProf',v); };
let vzLast=0;
setInterval(async()=>{
  if (!vzOn.checked || !lastFix || H===null || !navSpd) return;
  const kmh=navSpd*3.6, mx=+S('VzMax',12), pr=+S('VzProf',4); if (kmh<=mx+2) return;
  const cv=DBG().cotaVaso; if(!cv) return;
  let somero=false, motivo='';
  for (const d of [0,30,60]){ const c=await cv(d?dest(lastFix,heading,d):lastFix); if(c && !c.tierra && H-c.z<pr){ somero=true; motivo=`${n1(H-c.z)} m de agua${d?' a '+d+' m':''}`; break; } }
  if (!somero){ const pel=(DBG().PEL||[]).find(p=>H-p.z<pr && H-p.z>-0.3 && distM(lastFix,p.ll)<80); if(pel){ somero=true; motivo=`${pel.nom} a ${n1(H-pel.z)} m cerca`; } }
  if (somero && Date.now()-vzLast>45000){ vzLast=Date.now(); toast(`🐢 Vas a ${Math.round(kmh)} km/h por zona somera (${motivo}): baja a ${mx} km/h`, 6000); try{ navigator.vibrate&&navigator.vibrate([150,80,150]); }catch(e){} }
}, 3000);

// ================= 7. MODO NOCHE =================
seccion('mas', `<h2>🌙 Modo noche</h2>
  <div class="row"><button id="nocheBtn">🌙 Activar modo noche</button><button id="rojoBtn">🔴 Luz roja</button></div>
  <div class="row"><label><input type="checkbox" id="nocheAuto"> Automático al anochecer y antes del amanecer</label></div>
  <div class="hint">Oscurece el mapa y los paneles para no deslumbrarte; la luz roja conserva la vista nocturna.</div>`, true);
const nocheAuto=$('nocheAuto'); nocheAuto.checked=S('NocheAuto',true);
function aplicaNoche(){ const auto=nocheAuto.checked; let on=S('Noche',false);
  if (auto){ const r=AST.day(new Date(), CEN.lat, CEN.lng), t=Date.now(), up=r.sun.up[0], dn=r.sun.dn[0]; if (up&&dn) on = t<up.getTime()-15*60000+0 || t>dn.getTime()+20*60000; }
  document.documentElement.classList.toggle('noche', on); document.documentElement.classList.toggle('rojo', on && S('Rojo',false));
  $('nocheBtn').textContent = on ? '☀️ Quitar modo noche' : '🌙 Activar modo noche'; $('rojoBtn').textContent = S('Rojo',false) ? '⚪ Quitar luz roja' : '🔴 Luz roja'; }
$('nocheBtn').onclick=()=>{ const on=!document.documentElement.classList.contains('noche'); SS('Noche',on); nocheAuto.checked=false; SS('NocheAuto',false); aplicaNoche(); };
$('rojoBtn').onclick=()=>{ SS('Rojo',!S('Rojo',false)); if(!document.documentElement.classList.contains('noche')){ SS('Noche',true); nocheAuto.checked=false; SS('NocheAuto',false); } aplicaNoche(); };
nocheAuto.onchange=()=>{ SS('NocheAuto',nocheAuto.checked); aplicaNoche(); };
aplicaNoche(); setInterval(aplicaNoche, 60000);

// ================= 8. FOTOS EN LAS CAPTURAS (IndexedDB) =================
const DBN='bt-fotos';
const idb = ()=>new Promise((ok,ko)=>{ const r=indexedDB.open(DBN,1); r.onupgradeneeded=()=>r.result.createObjectStore('f'); r.onsuccess=()=>ok(r.result); r.onerror=()=>ko(r.error); });
async function fotoPut(id, blob){ const db=await idb(); return new Promise((ok,ko)=>{ const t=db.transaction('f','readwrite'); t.objectStore('f').put(blob, STKEY+id); t.oncomplete=ok; t.onerror=()=>ko(t.error); }); }
async function fotoGet(id){ try{ const db=await idb(); return await new Promise(ok=>{ const r=db.transaction('f').objectStore('f').get(STKEY+id); r.onsuccess=()=>ok(r.result||null); r.onerror=()=>ok(null); }); }catch(e){ return null; } }
async function reduce(file){ const im=await new Promise((ok,ko)=>{ const i=new Image(); i.onload=()=>ok(i); i.onerror=ko; i.src=URL.createObjectURL(file); });
  const m=1280, k=Math.min(1, m/Math.max(im.width,im.height)), c=document.createElement('canvas'); c.width=Math.round(im.width*k); c.height=Math.round(im.height*k);
  c.getContext('2d').drawImage(im,0,0,c.width,c.height); return await new Promise(ok=>c.toBlob(ok,'image/jpeg',0.78)); }
function botonFoto(c, cont){
  if (!c || !cont || cont.querySelector('.fotoRow')) return;
  const d=document.createElement('div'); d.className='fotoRow row'; d.style.marginTop='8px';
  d.innerHTML=`<label class="btn" style="display:inline-flex;align-items:center;gap:6px;border:1px solid var(--border);border-radius:10px;padding:8px 12px;cursor:pointer">📷 ${c.foto?'Cambiar foto':'Hacer foto'}<input type="file" accept="image/*" capture="environment" style="display:none"></label><span class="fotoPrev"></span>`;
  const okb = cont.querySelector('#fsOk'); const fila = okb ? okb.parentElement : null;
  if (fila && fila.parentElement===cont) cont.insertBefore(d, fila); else cont.appendChild(d);
  const prev=d.querySelector('.fotoPrev'); if (c.foto) fotoGet(c.id).then(b=>{ if(b) prev.innerHTML=`<img class="thumb" src="${URL.createObjectURL(b)}">`; });
  d.querySelector('input').onchange=async e=>{ const f=e.target.files[0]; if(!f) return; try{ const b=await reduce(f); await fotoPut(c.id,b); c.foto=true; saveCatches(); prev.innerHTML=`<img class="thumb" src="${URL.createObjectURL(b)}">`; toast('📷 Foto guardada con la captura'); }catch(err){ toast('No se pudo guardar la foto'); } };
}
if (typeof fishSheet==='function'){ const _fs=fishSheet; fishSheet=function(c){ _fs(c); botonFoto(c, $('fsBox')); }; }
if (typeof openCatch==='function'){ const _oc=openCatch; openCatch=function(ll,c){ _oc(ll,c); const box=document.querySelector('#catchDlg .box'); const old=box&&box.querySelector('.fotoRow'); if(old) old.remove(); if(c) botonFoto(c, box); }; }
// fotos en el diario
const diario=$('diario');
if (diario){ new MutationObserver(async()=>{ if(diario._busy) return; diario._busy=true;
  const C=(typeof catches!=='undefined'?catches:[])||[];
  for (const div of diario.querySelectorAll('[data-d]')){ if(div.querySelector('.fotosD')) continue; const d=div.dataset.d; const con=C.filter(c=>c.foto && diaLocal(c.t)===d); if(!con.length) continue;
    const s=document.createElement('div'); s.className='fotosD'; div.appendChild(s); for(const c of con){ const b=await fotoGet(c.id); if(b) s.insertAdjacentHTML('beforeend',`<img class="thumb" src="${URL.createObjectURL(b)}" title="${esc(cTxt(c))}">`); } }
  diario._busy=false; }).observe(diario,{childList:true}); }

// ================= 12. EXPORTAR PARA LA LOWRANCE (optimizado) =================
seccion('mas', `<h2>📟 Exportar para la Lowrance (optimizado)</h2>
  <div class="row"><label>Hasta <input id="lwMax" type="number" min="50" max="3000" step="50" style="width:76px"> puntos</label><label>en <input id="lwKm" type="number" min="1" max="100" step="1" style="width:56px"> km alrededor</label></div>
  <div class="row"><label><input type="checkbox" id="lwPeces" checked> Mis peces</label><label><input type="checkbox" id="lwHoy" checked> Sitios de hoy</label><label><input type="checkbox" id="lwPlan" checked> Recorrido</label></div>
  <div class="row"><button id="lwGo" class="primary">⬇ GPX para la sonda</button></div>
  <div class="hint">Junta en un solo archivo lo que tienes visible en el mapa (estructuras con su filtro, sitios de pesca activados, marcas, peces, rampa y recorrido), con nombres cortos que caben en la pantalla, ordenado por cercanía a tu posición (o a la rampa) y sin pasar del máximo. La Elite FS admite unos 3000 puntos en total.</div>`, true);
$('lwMax').value=S('LwMax',500); $('lwKm').value=S('LwKm',10);
$('lwGo').onclick=()=>{
  const MAX=Math.max(50,+$('lwMax').value||500), KM=Math.max(1,+$('lwKm').value||10); SS('LwMax',MAX); SS('LwKm',KM);
  const o = lastFix || S('Ramp',null) || [map.getCenter().lat, map.getCenter().lng];
  const W=[]; const add=(ll,pre,name,desc,sym,prio)=>W.push({ll, n:(pre+' '+name).replace(/\s+/g,' ').trim().slice(0,15), desc, sym, prio});
  // prioridad: 0 rampa/recorrido/hoy · 1 peces y marcas · 2 estructuras verificadas · 3 sitios de terreno
  const r=S('Ramp',null); if (r) add(r,'RAMPA','','Mi rampa','anchor',0);
  if ($('lwPlan').checked) (S('Plan',[])||[]).forEach((p,i)=>add(p.ll,'R'+(i+1),p.n,'Recorrido de pesca','flag',0));
  const CORTO={punta:'PUNTA',cola:'COLA',loma:'LOMA',veril:'VERIL',vegetacion:'MATAS',casa:'CASA'};
  if ($('lwHoy').checked) SITIOS.forEach((s,i)=>add(s.ll,'HOY'+(i+1),(CORTO[s.tipo]||'')+(s.prof!=null?' '+Math.round(s.prof)+'m':''),'Dónde pescar hoy: '+s.nom+(s.why.length?' · '+s.why.join(' · '):''),'star',0));
  if ($('lwPeces').checked) ((typeof catches!=='undefined'?catches:[])||[]).forEach(c=>add([c.lat,c.lon],'PEZ',(c.kg?n1(c.kg)+'k ':'')+(c.sp||''),cTxt(c)+(c.lure?' · '+c.lure:''),'fish',1));
  ((typeof data!=='undefined'&&data.wpts)||[]).forEach(w=>add([w.lat,w.lon],'',w.name,'Marca propia','flag',1));
  try{ (visibleDet().puntos||[]).forEach(p=>{ const z=p.z!=null?p.z:p.ze, pr=H!==null&&z!=null?H-z:null; add([p.lat,p.lon], p.tipo.slice(0,4), pr!=null?n1(pr)+'m':'', (typeof nom==='function'?nom(p.tipo):p.tipo)+(pr!=null?` a ${n1(pr)} m`:''), 'diamond', p.verificado&&!p.dudosa?2:3); }); }catch(e){}
  const P=META.pesca||{}, on=k=>document.querySelector(`.pz[data-k="${k}"]`)?.checked;
  [['puntas','PTA'],['colas','COLA'],['islas','ISLA'],['lomas','LOMA']].forEach(([k,pre])=>{ if(on(k)) (P[k]||[]).forEach(q=>{ const ll=q.p||q; const z=q.z!=null?q.z:q.ze; add(ll,pre,(H!==null&&z!=null)?n1(H-z)+'m':'',pre,'diamond',3); }); });
  const sel = W.map(w=>({...w, d:distM(o,w.ll)})).filter(w=>w.d<=KM*1000 || w.prio===0).sort((a,b)=>a.prio-b.prio || a.d-b.d).slice(0,MAX);
  // nombres únicos
  const seen={}; sel.forEach(w=>{ let n=w.n||'PUNTO', k=n, i=2; while(seen[k]){ k=(n.slice(0,12)+' '+i++).slice(0,15); } seen[k]=1; w.n=k; });
  const t=new Date().toISOString();
  let g=`<?xml version="1.0" encoding="UTF-8"?>\n<gpx version="1.1" creator="Bass Tracking" xmlns="http://www.topografix.com/GPX/1/1">\n<metadata><name>${EMB} ${t.slice(0,10)}</name></metadata>\n`;
  sel.forEach(w=>{ g+=`<wpt lat="${w.ll[0].toFixed(6)}" lon="${w.ll[1].toFixed(6)}"><name>${esc(w.n)}</name><desc>${esc(w.desc||'')}</desc><sym>${w.sym}</sym></wpt>\n`; });
  const plan=S('Plan',[]); if ($('lwPlan').checked && plan.length>1) g+=`<rte><name>RECORRIDO</name>\n${plan.map((p,i)=>`<rtept lat="${p.ll[0].toFixed(6)}" lon="${p.ll[1].toFixed(6)}"><name>R${i+1}</name></rtept>`).join('\n')}\n</rte>\n`;
  g+='</gpx>\n';
  const a=document.createElement('a'); a.href=URL.createObjectURL(new Blob([g],{type:'application/gpx+xml'})); a.download=`${EMBF}_sonda_${t.slice(0,10)}.gpx`; document.body.appendChild(a); a.click(); a.remove();
  toast(`📟 ${sel.length} puntos en el GPX (de ${W.length} posibles), ordenados por cercanía`);
};

// ================= 9. NIVEL AUTOMÁTICO (niveles.json, lo actualiza una tarea diaria en GitHub) =================
seccion('nivel', `<h2>🤖 Nivel automático</h2>
  <div class="row"><label><input type="checkbox" id="nvAuto"> Poner el nivel del día automáticamente</label></div>
  <div class="hint" id="nvInfo">Cada mañana se publica el % del embalse junto a la web. Si escribes tú el % o la cota, manda lo tuyo.</div>`, true);
const nvAuto=$('nvAuto'); nvAuto.checked=S('NvAuto',true); nvAuto.onchange=()=>{ SS('NvAuto',nvAuto.checked); if(nvAuto.checked) nivelAuto(true); };
async function nivelAuto(forzar){
  try{
    const r=await fetch((STKEY==='jd'?'../':'')+'niveles.json',{cache:'no-cache'}); if(!r.ok) throw 0; const j=await r.json(); const e0=j[STKEY==='jd'?'jandula':'caspe']; if(!e0||e0.pct==null) throw 0;
    const u=(e0.hist||[]).slice(-1)[0], e = u && u[2]!=null && u[0].slice(0,10)>e0.fecha ? {...e0, fecha:u[0].slice(0,10), pct:+u[2].toFixed(2), hm3:+u[1].toFixed(1)} : e0;   // la lectura más reciente
    $('nvInfo').innerHTML=`Dato del ${new Date(e.fecha).toLocaleDateString('es-ES')}: <b>${e.pct}%</b>${e.hm3?` (${e.hm3} hm³)`:''} · fuente ${esc(e.fuente||'')}.`;
    const dias=(Date.now()-new Date(e.fecha+'T12:00').getTime())/864e5;
    if (dias>10){ $('nvInfo').innerHTML+=` <b style="color:#e65100">⚠️ Dato de hace ${Math.round(dias)} días</b>: no lo pongo solo; compruébalo y escríbelo a mano.`; return; }
    if (dias>2.5) $('nvInfo').innerHTML+=` <b style="color:#e65100">⚠️ Es de hace ${Math.round(dias)} días</b> (la fuente no ha publicado otro): si sabes el nivel de hoy, escríbelo.`;
    if (!nvAuto.checked) return;
    const manual=S('PctManualT',0), pctIn=$('pct'); if(!pctIn) return;
    if (forzar || Date.now()-manual>36*3600e3 || pctIn.value===''){ if (String(pctIn.value)!==String(e.pct)){ pctIn.value=e.pct; pctIn.dispatchEvent(new Event('input')); SS('PctManualT',0); toast(`🤖 Nivel del ${new Date(e.fecha).toLocaleDateString('es-ES')}: ${e.pct}%`); } }
  }catch(err){ $('nvInfo').textContent='Todavía no hay dato automático publicado (o no hay conexión). Escribe el % a mano.'; }
}
const pctIn=$('pct'); if (pctIn) pctIn.addEventListener('change', ()=>SS('PctManualT',Date.now()));
const cotaIn_=$('cotaIn'); if (cotaIn_) ['change','input'].forEach(ev=>cotaIn_.addEventListener(ev, ()=>SS('PctManualT',Date.now())));
setTimeout(()=>nivelAuto(false), 3000);

// arranque
pintaAgua(true); setTimeout(pintaViento, 3500);
window.btDebug2 = {wxData, NORMAL, vientoAhora, profFondo, aguaCerca, ataque, pintaSitios, tempAgua, estacion, solAz, SITIOS:()=>SITIOS, pintaViento, vtLayer, nivelAuto};
})();
