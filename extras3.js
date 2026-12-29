/* Bass Tracking · extras 3: ritmo del nivel y balance de agua, zonas recién inundadas, sombra de las montañas y horas
   de sol, ficha de captura completa, contexto de cada punto (orilla, ladera, tramo, recula), satélite (claridad, agua
   fría/caliente y nivel), niebla, viento típico del mes y sondas propias de la Lowrance.
   Se apoya en index.html, extras.js (window.btDebug) y extras2.js (window.btDebug2). */
(function(){
'use strict';
const $ = id => document.getElementById(id);
const S = (k,d) => store.get(STKEY+k, d), SS = (k,v) => store.set(STKEY+k, v);
const n1 = v => (Math.round(v*10)/10).toFixed(1).replace('.',',');
const n0 = v => String(Math.round(v));
const fmtD = d => d<1000 ? Math.round(d)+' m' : (d/1000).toFixed(1).replace('.',',')+' km';
const dir8 = b => ['N','NE','E','SE','S','SO','O','NO'][Math.round(((b%360)+360)%360/45)%8];
const D1 = () => window.btDebug || {}, D2 = () => window.btDebug2 || {};
const EMB = porEmb('caspe','jandula','abraham');
const hhmm = d => d.toLocaleTimeString('es-ES',{hour:'2-digit',minute:'2-digit'});
const fecha = d => d.toLocaleDateString('es-ES',{day:'numeric',month:'short'});
const nivelAhora = () => H!==null ? H : null;
const K = FONDO ? (FONDO.L-FONDO.H0)/253 : 1, zOf = v => FONDO.H0+(v-1)*K, vOf = z => 1+(z-FONDO.H0)/K;
const t2ll = (x,y,z) => { const n=2**z; return [Math.atan(Math.sinh(Math.PI*(1-2*y/n)))*180/Math.PI, x/n*360-180]; };
const ll2t = (la,lo,z) => { const n=2**z; return [(lo+180)/360*n, (1-Math.asinh(Math.tan(la*Math.PI/180))/Math.PI)/2*n]; };
const cargaImg = (src, cors) => new Promise((ok,ko)=>{ const i=new Image(); if(cors) i.crossOrigin='anonymous'; i.onload=()=>ok(i); i.onerror=ko; i.src=src; });
function pixeles(img, w, h){ const c=document.createElement('canvas'); c.width=w||img.width; c.height=h||img.height; const x=c.getContext('2d',{willReadFrequently:true}); x.imageSmoothingEnabled=false; x.drawImage(img,0,0,c.width,c.height); return x.getImageData(0,0,c.width,c.height).data; }
const solAz = (d,la,lo) => D2().solAz ? D2().solAz(d,la,lo) : {az:180, alt:30};
const aviso = (t, ms) => { toast(t, ms||9000); if (document.hidden && window.btNotify) window.btNotify('Bass Tracking', t.replace(/<[^>]+>/g,'')); };

document.head.insertAdjacentHTML('beforeend', `<style>
.c3{background:var(--bg);border:1px solid var(--border);border-radius:12px;padding:8px 10px;margin:6px 0;font-size:13px;line-height:1.45}
.c3 b{font-size:14px} .c3 .big{font-size:16px;font-weight:700}
.leg3{display:flex;align-items:center;gap:6px;font-size:12px;margin:4px 0} .leg3 i{flex:1;height:10px;border-radius:5px}
#ctx3{margin-top:6px;border-top:1px solid var(--border);padding-top:6px;line-height:1.5}
.rosa3{display:block;margin:4px auto}
</style>`);
function seccion(g, html, primero){ const d=document.createElement('div'); d.className='sec'; d.dataset.g=g; d.innerHTML=html; const side=$('side');
  if (primero){ const f=[...side.querySelectorAll('.sec')].find(e=>e.dataset.g===g); f ? side.insertBefore(d,f) : side.appendChild(d); } else side.appendChild(d); return d; }
map.createPane('bt3'); map.getPane('bt3').style.zIndex = 300; map.getPane('bt3').style.pointerEvents = 'none';

// teselas del fondo (las mismas que usa el mapa) en memoria
const FT = {};
function fondoTesela(z,x,y){
  const k=z+'/'+x+'/'+y; if (k in FT) return FT[k];
  return FT[k] = cargaImg(`tiles/fondo/${z}/${x}/${y}.png`).then(im=>pixeles(im,256,256)).catch(()=>null);
}
let LISTA = null;   // tiles.json: qué teselas existen
const lista = () => LISTA || (LISTA = fetch('tiles.json').then(r=>r.json()).catch(()=>[]));

// ===================================================================================================
// 1. RITMO DEL NIVEL, VOLUMEN, BALANCE DE AGUA Y LLUVIA DE 30 DÍAS
// ===================================================================================================
seccion('nivel', `<h2>📈 Ritmo del nivel</h2><div id="rit3" class="c3">Cargando…</div>`, true);
let NIV = null, WX3 = null;
async function cargaNiveles(){
  try{ const r=await fetch(porEmb('','../','../')+'niveles.json',{cache:'no-cache'}); if(r.ok){ const j=await r.json(); NIV=j[EMB]||null; } }catch(e){}
  return NIV;
}
function serie(){
  if (!NIV || !NIV.hist) return [];
  return NIV.hist.map(([t,hm3,pct])=>({t:new Date(t).getTime(), hm3, pct, z:cotaFromPct(pct)})).filter(p=>!isNaN(p.t)).sort((a,b)=>a.t-b.t);
}
function cotaEn(ms){   // cota interpolada en una fecha (null si no hay datos tan antiguos)
  const s=serie(); if (!s.length || ms<s[0].t-12*3600e3) return null;
  if (ms<=s[0].t) return s[0].z; if (ms>=s[s.length-1].t) return s[s.length-1].z;
  for (let i=1;i<s.length;i++) if (s[i].t>=ms){ const a=s[i-1], b=s[i], f=(ms-a.t)/(b.t-a.t); return a.z+(b.z-a.z)*f; }
  return null;
}
function ritmo(){
  const s=serie(); if (s.length<2) return null; const u=s[s.length-1];
  const r = h => {   // recta de regresión con todas las lecturas del periodo (las horarias tienen ±15 cm de ruido)
    const v=s.filter(p=>p.t>=u.t-h*1.15*3600e3); if (v.length<2) return null; const dd=(u.t-v[0].t)/864e5; if (dd<h/24*0.45) return null;
    const n=v.length, mt=v.reduce((a,p)=>a+p.t,0)/n, mz=v.reduce((a,p)=>a+p.z,0)/n, mh=v.reduce((a,p)=>a+p.hm3,0)/n;
    let sxx=0, sxz=0, sxh=0; v.forEach(p=>{ const x=(p.t-mt)/864e5; sxx+=x*x; sxz+=x*(p.z-mz); sxh+=x*(p.hm3-mh); });
    return sxx>0 ? {cmd:sxz/sxx*100, hm3d:sxh/sxx, dias:dd, desde:v[0], n} : null; };
  return {u, d1:r(24), d7:r(24*7), d30:r(24*30)};
}
const tendencia = () => { const r=ritmo(); const v=r && (r.d1||r.d7); if(!v) return null; return v.cmd>3?'sube':v.cmd<-3?'baja':'estable'; };
async function cargaWx3(forzar){
  let j=S('wx3',null);
  if (navigator.onLine && (forzar || !j || Date.now()-j._t>2*3600e3)){
    try{ const u=`https://api.open-meteo.com/v1/forecast?latitude=${CEN.lat.toFixed(3)}&longitude=${CEN.lng.toFixed(3)}&daily=precipitation_sum&hourly=relative_humidity_2m,dew_point_2m,visibility,temperature_2m,wind_speed_10m&past_days=30&forecast_days=16&wind_speed_unit=kmh&timezone=auto`;
      const r=await fetch(u); if (r.ok){ j=await r.json(); j._t=Date.now(); SS('wx3', j); } }catch(e){}
  }
  return WX3 = j;
}
function lluvia30(){
  const d=WX3 && WX3.daily; if (!d) return null; const hoy=new Date().toISOString().slice(0,10); let s=0, n=0, ult=null;
  d.time.forEach((t,i)=>{ if (t<hoy && d.precipitation_sum[i]!=null){ s+=d.precipitation_sum[i]; n++; if (d.precipitation_sum[i]>=1) ult=t; } });
  return n ? {mm:s, ult} : null;
}
function pintaRitmo(){
  const el=$('rit3'); const r=ritmo(), ll=lluvia30();
  if (!r){ el.innerHTML='Aún no hay lecturas suficientes del nivel (se van guardando cada día).'; return; }
  const u=r.u, f=new Date(u.t);
  const lin = (t,v,nom) => v ? `<br>${t}: <b>${v.cmd>=0?'+':''}${n0(v.cmd)} cm/día</b> · ${v.hm3d>=0?'+':''}${n1(v.hm3d)} hm³/día${Math.abs(v.dias-nom)>nom*0.3?` <span class="hint">(desde el ${fecha(new Date(v.desde.t))})</span>`:''}` : '';
  const v=r.d1||r.d7, q=v ? v.hm3d*1e6/86400 : null;
  let txt;
  if (!v) txt='';
  else if (v.cmd<-20) txt='⚠️ Desembalse fuerte: el pez abandona lo somero muy deprisa y se pega a la primera caída honda. Cuidado también con bajos que ayer cubrían.';
  else if (v.cmd<-8) txt='Bajando deprisa: el pez se separa de la orilla y se coloca en la primera caída, puntas y veriles. Evita las colas muy someras.';
  else if (v.cmd<-3) txt='Bajando: el pez se retira poco a poco de lo somero; busca la primera caída junto a la estructura.';
  else if (v.cmd>8) txt='Subiendo deprisa: el pez entra a comer en lo recién inundado (matorral, hierba, tierra nueva). Activa «Recién inundadas» en Capas.';
  else if (v.cmd>3) txt='Subiendo: busca la orilla recién mojada y las colas, sobre todo con agua turbia entrando.';
  else txt='Estable: el pez se asienta en sus estructuras de siempre.';
  el.innerHTML = `<span class="big">${n1(u.pct)} %</span> · ${n0(u.hm3)} hm³ · cota ≈ ${n1(u.z)} m <span class="hint">(${fecha(f)} ${hhmm(f)})</span>`
    + lin('Últimas 24 h', r.d1, 1) + lin('Última semana', r.d7, 7) + (r.d30 && r.d30.dias>14 ? lin('Último mes', r.d30, 30) : '')
    + (q!=null ? `<br>Balance de agua: <b>${q>=0?'+':''}${n0(q)} m³/s</b> ${q<-2?'(sale más de la que entra)':q>2?'(entra más de la que sale)':'(entra lo mismo que sale)'}` : '')
    + (ll ? `<br>Lluvia de los últimos 30 días: <b>${n0(ll.mm)} mm</b>${ll.ult?` · último día con lluvia el ${fecha(new Date(ll.ult))}`:''}` : '')
    + (txt ? `<br>💡 ${txt}` : '')
    + `<br><span class="hint">Datos del SAIH vía embalses.net, guardados cada día. El caudal de cada río no se publica en abierto; el balance es lo que entra menos lo que sale.</span>`;
}

// ===================================================================================================
// 2. ZONAS RECIÉN INUNDADAS / RECIÉN EN SECO
// ===================================================================================================
seccion('capas', `<h2>🌱 Recién inundadas</h2>
  <label><input type="checkbox" id="riOn"> Pintar lo que se ha mojado o secado en los últimos
  <select id="riDias"><option value="3">3</option><option value="7">7</option><option value="14">14</option><option value="30">30</option></select> días</label>
  <div class="leg3"><i style="background:#00e676"></i>recién inundado (el pez entra a comer) <i style="background:#ff9100"></i>recién en seco</div>
  <div id="riInfo" class="hint"></div>`, true);
const riOn=$('riOn'), riDias=$('riDias'); riOn.checked=S('RiOn',false); riDias.value=S('RiDias','7');
let riH0=null, riH1=null;
const RiLayer = L.GridLayer.extend({ createTile(c, done){
  const cv=document.createElement('canvas'); cv.width=cv.height=256; const ctx=cv.getContext('2d');
  if (riH0===null || riH1===null || Math.abs(riH1-riH0)<0.05){ setTimeout(()=>done(null,cv),0); return cv; }
  const lo=Math.min(riH0,riH1), hi=Math.max(riH0,riH1), sube=riH1>riH0;
  const prueba = z => { if (z<11){ done(null,cv); return; }
    const f=2**(c.z-z), x=Math.floor(c.x/f), y=Math.floor(c.y/f);
    cargaImg(`tiles/fondo/${z}/${x}/${y}.png`).then(img=>{
      const sub=256/f; ctx.imageSmoothingEnabled=false; ctx.drawImage(img,(c.x-x*f)*sub,(c.y-y*f)*sub,sub,sub,0,0,256,256);
      const im=ctx.getImageData(0,0,256,256), p=im.data;
      for (let i=0;i<p.length;i+=4){ const v=p[i]; if(!v){ p[i+3]=0; continue; } const z=zOf(v);
        if (z>lo && z<=hi){ if (sube){ p[i]=0; p[i+1]=230; p[i+2]=118; } else { p[i]=255; p[i+1]=145; p[i+2]=0; } p[i+3]=150; } else p[i+3]=0; }
      ctx.putImageData(im,0,0); done(null,cv);
    }).catch(()=>prueba(z-1)); };
  prueba(Math.min(c.z,16)); return cv; } });
const riLayer = new RiLayer({pane:'bt3', bounds:BOUNDS, maxZoom:19});
function pintaRi(){
  SS('RiOn',riOn.checked); SS('RiDias',riDias.value);
  if (!riOn.checked){ map.removeLayer(riLayer); $('riInfo').textContent=''; return; }
  const s=serie(), d=+riDias.value;
  if (!s.length || !FONDO){ $('riInfo').textContent='Sin historial de nivel todavía.'; map.removeLayer(riLayer); return; }
  const ahora = nivelAhora()!==null ? nivelAhora() : s[s.length-1].z;
  let t0 = s[s.length-1].t - d*864e5, h0 = cotaEn(t0), desde = t0;
  if (h0===null){ h0 = s[0].z; desde = s[0].t; }
  riH0=h0; riH1=ahora; riLayer.redraw(); riLayer.addTo(map);
  const dz=ahora-h0;
  $('riInfo').innerHTML = Math.abs(dz)<0.05 ? `El nivel apenas ha cambiado desde el ${fecha(new Date(desde))}.` :
    `Desde el ${fecha(new Date(desde))} el agua ha ${dz>0?'subido':'bajado'} <b>${n1(Math.abs(dz))} m</b> (de ${n1(h0)} a ${n1(ahora)} m). ` +
    (dz>0 ? 'En verde, la tierra recién inundada: hierba, matorral y bichos nuevos, el pez sube a comer ahí.' : 'En naranja, lo que se ha quedado en seco: el pez que estaba ahí ha bajado a la primera caída de al lado.');
}
riOn.onchange=pintaRi; riDias.onchange=pintaRi;

// ===================================================================================================
// 3. RELIEVE (IGN) · SOMBRA DE LAS MONTAÑAS Y HORAS DE SOL
// ===================================================================================================
const DEM = {listo:null};
function cargaDEM(){
  if (DEM.listo) return DEM.listo;
  return DEM.listo = (async()=>{
    const L_ = await lista(); const t = L_.filter(p=>p.startsWith('tiles/altura/13/')).map(p=>p.split('/').slice(3).map(s=>parseInt(s)));
    if (!t.length) throw new Error('sin relieve');
    const xs=t.map(a=>a[0]), ys=t.map(a=>a[1]), x0=Math.min(...xs), y0=Math.min(...ys), nx=Math.max(...xs)-x0+1, ny=Math.max(...ys)-y0+1;
    const T=128, W=nx*T, Hh=ny*T, alt=new Float32Array(W*Hh).fill(NaN), fz=new Float32Array(W*Hh).fill(NaN);
    await Promise.all(t.map(async([x,y])=>{
      try{ const d=pixeles(await cargaImg(`tiles/altura/13/${x}/${y}.png`),T,T); const ox=(x-x0)*T, oy=(y-y0)*T;
        for (let v=0;v<T;v++) for (let u=0;u<T;u++){ const k=(v*T+u)*4; alt[(oy+v)*W+ox+u] = -10000+(d[k]*65536+d[k+1]*256+d[k+2])*0.1; } }catch(e){}
      const f=await fondoTesela(13,x,y); if (f){ const ox=(x-x0)*T, oy=(y-y0)*T;
        for (let v=0;v<T;v++) for (let u=0;u<T;u++){ const k=((v*2)*256+u*2)*4; if (f[k] && f[k+3]) fz[(oy+v)*W+ox+u]=zOf(f[k]); } }
    }));
    let mx=-Infinity; for (const a of alt) if (a>mx) mx=a;
    const lat0=t2ll(x0+nx/2, y0+ny/2, 13)[0], pm=40075016.686*Math.cos(lat0*Math.PI/180)/2**13/T;
    Object.assign(DEM, {x0,y0,nx,ny,T,W,Hh,alt,fz,max:mx,pm});
    return DEM;
  })();
}
// superficie real con el nivel h: en el vaso, el fondo de 1956 o el agua; fuera, el relieve del IGN
function superficie(h){
  if (DEM.sup && DEM.supH===h) return DEM.sup;
  const s=new Float32Array(DEM.W*DEM.Hh);
  for (let i=0;i<s.length;i++){ const f=DEM.fz[i]; s[i] = isNaN(f) ? DEM.alt[i] : Math.max(f, h); }
  DEM.sup=s; DEM.supH=h; return s;
}
const demXY = (la,lo) => { const [fx,fy]=ll2t(la,lo,13); return [(fx-DEM.x0)*DEM.T, (fy-DEM.y0)*DEM.T]; };
function horizonte(la,lo,h){   // ángulo del horizonte (grados) cada 5° de azimut
  const s=superficie(h), [px,py]=demXY(la,lo), out=new Float32Array(72), h0=h+1.5;
  for (let a=0;a<72;a++){ const r=a*5*Math.PI/180, dx=Math.sin(r), dy=-Math.cos(r); let m=0;
    for (let k=2;k<260;k++){ const x=Math.round(px+dx*k), y=Math.round(py+dy*k); if (x<0||y<0||x>=DEM.W||y>=DEM.Hh) break;
      const e=s[y*DEM.W+x]; if (isNaN(e)) continue; const ang=Math.atan2(e-h0, k*DEM.pm)*180/Math.PI; if (ang>m) m=ang;
      if ((DEM.max-h0)/(k*DEM.pm) < Math.tan(m*Math.PI/180)) break; }
    out[a]=m; }
  return out;
}
function horasSol(la,lo,h,dia){
  const hz=horizonte(la,lo,h), d=new Date(dia||Date.now()); d.setHours(0,0,0,0);
  let ini=null, fin=null, min=0, salida=null, puesta=null, tramos=[], dentro=false;
  for (let m=0;m<1440;m+=5){ const t=new Date(d.getTime()+m*60e3), s=solAz(t,la,lo);
    if (s.alt>0){ if(!salida) salida=t; puesta=t; }
    const a=s.az/5, i=Math.floor(a)%72, f=a-Math.floor(a), hor=hz[i]*(1-f)+hz[(i+1)%72]*f;
    const luz = s.alt>0 && s.alt>hor;
    if (luz){ min+=5; if(!ini) ini=t; fin=t; if(!dentro) tramos.push([t,t]); tramos[tramos.length-1][1]=t; }
    dentro=luz; }
  return {min, ini, fin, salida, puesta, tramos, hz};
}
seccion('capas', `<h2>⛰ Sombra de las montañas</h2>
  <label><input type="checkbox" id="smOn"> Ver el agua al sol y a la sombra</label>
  <div class="leg3"><i style="background:#ffd600"></i>al sol <i style="background:#46006e"></i>a la sombra de la montaña</div>
  <div class="row"><input type="range" id="smHora" min="0" max="95" step="1" style="flex:1"><b id="smTxt" style="min-width:4.5em;text-align:right"></b><button id="smYa">Ahora</button></div>
  <div id="smInfo" class="hint">Con el relieve del IGN y la posición del sol. Toca un punto del agua para ver sus horas de sol.</div>`, true);
const smOn=$('smOn'), smHora=$('smHora'); smOn.checked=false;
const ahoraQ = () => { const d=new Date(); return Math.round((d.getHours()*60+d.getMinutes())/15); };
smHora.value=ahoraQ();
let smOv=null, smT=null;
async function pintaSombra(){
  const q=+smHora.value, d=new Date(); d.setHours(0,q*15,0,0); $('smTxt').textContent=hhmm(d);
  if (!smOn.checked){ if(smOv){ map.removeLayer(smOv); smOv=null; } return; }
  $('smInfo').textContent='Calculando sombras…';
  try{ await cargaDEM(); }catch(e){ $('smInfo').textContent='No hay datos de relieve para este embalse.'; return; }
  const h = nivelAhora()!==null ? nivelAhora() : CV.L, s=superficie(h);
  const c=solAz(d, CEN.lat, CEN.lng);
  const cv=document.createElement('canvas'); cv.width=DEM.W; cv.height=DEM.Hh; const ctx=cv.getContext('2d'); const im=ctx.createImageData(DEM.W,DEM.Hh), p=im.data;
  let agua=0, sombra=0;
  const r=c.az*Math.PI/180, dx=Math.sin(r), dy=-Math.cos(r), tg=Math.tan(Math.max(0.01,c.alt)*Math.PI/180);
  for (let y=0;y<DEM.Hh;y++) for (let x=0;x<DEM.W;x++){ const i=y*DEM.W+x, f=DEM.fz[i]; if (isNaN(f) || f>=h) continue; agua++;
    let os = c.alt<=0;
    if (!os) for (let k=1;k<400;k++){ const xx=Math.round(x+dx*k), yy=Math.round(y+dy*k); if (xx<0||yy<0||xx>=DEM.W||yy>=DEM.Hh) break;
      const rayo=h+1+k*DEM.pm*tg; if (rayo>DEM.max) break; const e=s[yy*DEM.W+xx]; if (e>rayo){ os=true; break; } }
    const k4=i*4; if (os){ sombra++; p[k4]=70; p[k4+1]=0; p[k4+2]=110; p[k4+3]=165; } else { p[k4]=255; p[k4+1]=214; p[k4+2]=0; p[k4+3]=105; } }
  ctx.putImageData(im,0,0);
  const nw=t2ll(DEM.x0,DEM.y0,13), se=t2ll(DEM.x0+DEM.nx,DEM.y0+DEM.ny,13);
  if (smOv) map.removeLayer(smOv);
  smOv=L.imageOverlay(cv.toDataURL(), [[se[0],nw[1]],[nw[0],se[1]]], {pane:'bt3', opacity:1}).addTo(map);
  $('smInfo').innerHTML = c.alt<=0 ? `A las ${hhmm(d)} el sol está bajo el horizonte.` :
    `A las ${hhmm(d)} el sol está al ${dir8(c.az)} a ${n0(c.alt)}° de altura: <b>${n0(sombra/Math.max(1,agua)*100)} %</b> del agua en sombra (morado; en amarillo, al sol). En invierno busca el agua al sol; en verano, la sombra.`;
}
smOn.onchange=pintaSombra; smHora.oninput=()=>{ clearTimeout(smT); smT=setTimeout(pintaSombra,250); }; $('smYa').onclick=()=>{ smHora.value=ahoraQ(); pintaSombra(); };

// ===================================================================================================
// 4. MAPA DEL AGUA: DISTANCIA POR EL AGUA DESDE LA PRESA, TRAMO, RECULAS Y ORILLA
// ===================================================================================================
const GR = {listo:null};
function cargaGrid(){
  if (GR.listo) return GR.listo;
  return GR.listo = (async()=>{
    const t=(await lista()).filter(p=>p.startsWith('tiles/fondo/12/')).map(p=>p.split('/').slice(3).map(s=>parseInt(s)));
    if (!t.length) throw new Error('sin fondo');
    const xs=t.map(a=>a[0]), ys=t.map(a=>a[1]), x0=Math.min(...xs), y0=Math.min(...ys), nx=Math.max(...xs)-x0+1, ny=Math.max(...ys)-y0+1, W=nx*256, Hh=ny*256;
    const zb=new Float32Array(W*Hh).fill(NaN);
    await Promise.all(t.map(async([x,y])=>{ const f=await fondoTesela(12,x,y); if(!f) return; const ox=(x-x0)*256, oy=(y-y0)*256;
      for (let v=0;v<256;v++) for (let u=0;u<256;u++){ const k=(v*256+u)*4; if (f[k] && f[k+3]) zb[(oy+v)*W+ox+u]=zOf(f[k]); } }));
    const lat0=t2ll(x0+nx/2,y0+ny/2,12)[0];
    Object.assign(GR, {x0,y0,nx,ny,W,Hh,zb,pm:40075016.686*Math.cos(lat0*Math.PI/180)/2**12/256, h:null});
    return GR;
  })();
}
const MURO = porEmb([41.3692,0.2726], [38.2256,-3.9739], [39.3690,-4.2530]);   // agua junto al muro, medido en la foto aérea del IGN
function geodesia(h){   // Dijkstra por el agua desde la presa
  if (GR.h!==null && Math.abs(GR.h-h)<1) return GR;
  const {W,Hh,zb}=GR, N=W*Hh, dist=new Float64Array(N).fill(Infinity), par=new Int32Array(N).fill(-1);
  // la masa de agua más grande (hay pozas sueltas) y, dentro de ella, la presa
  const comp=new Int32Array(N).fill(-1), pila=[]; let mejor=-1, mejorN=0, presa=-1;
  for (let s=0;s<N;s++){ if (!(zb[s]<h) || comp[s]>=0) continue; let n=0; comp[s]=s; pila.push(s);
    while (pila.length){ const i=pila.pop(); n++; const x=i%W, y=(i/W)|0;
      for (let dy=-1;dy<=1;dy++) for (let dx=-1;dx<=1;dx++){ const xx=x+dx, yy=y+dy; if (xx<0||yy<0||xx>=W||yy>=Hh) continue; const j=yy*W+xx; if (comp[j]<0 && zb[j]<h){ comp[j]=s; pila.push(j); } } }
    if (n>mejorN){ mejorN=n; mejor=s; } }
  // el agua más próxima al muro (el punto más hondo no vale: está a cientos de metros de la presa)
  const [mx,my]=ll2t(MURO[0],MURO[1],12), px=(mx-GR.x0)*256, py=(my-GR.y0)*256; let dmin=Infinity;
  for (let i=0;i<N;i++) if (comp[i]===mejor){ const d=(i%W-px)**2+(((i/W)|0)-py)**2; if (d<dmin){ dmin=d; presa=i; } }
  if (presa<0) return null;
  // montículo binario
  const hp=[], push=(d,i)=>{ hp.push([d,i]); let k=hp.length-1; while(k){ const p=(k-1)>>1; if(hp[p][0]<=hp[k][0]) break; [hp[p],hp[k]]=[hp[k],hp[p]]; k=p; } };
  const pop=()=>{ const top=hp[0], last=hp.pop(); if (hp.length){ hp[0]=last; let k=0; for(;;){ const a=2*k+1, b=a+1; let m=k; if(a<hp.length&&hp[a][0]<hp[m][0]) m=a; if(b<hp.length&&hp[b][0]<hp[m][0]) m=b; if(m===k) break; [hp[m],hp[k]]=[hp[k],hp[m]]; k=m; } } return top; };
  dist[presa]=0; push(0,presa); const vec=[[1,0,1],[-1,0,1],[0,1,1],[0,-1,1],[1,1,1.4142],[1,-1,1.4142],[-1,1,1.4142],[-1,-1,1.4142]];
  while (hp.length){ const [d,i]=pop(); if (d>dist[i]) continue; const x=i%W, y=(i/W)|0;
    for (const [ax,ay,c] of vec){ const xx=x+ax, yy=y+ay; if (xx<0||yy<0||xx>=W||yy>=Hh) continue; const j=yy*W+xx; if (!(zb[j]<h)) continue;
      const nd=d+c*GR.pm; if (nd<dist[j]){ dist[j]=nd; par[j]=i; push(nd,j); } } }
  let cola=presa; for (let i=0;i<N;i++) if (dist[i]<Infinity && dist[i]>dist[cola]) cola=i;
  const main=new Uint8Array(N); for (let i=cola;i>=0;i=par[i]) main[i]=1;
  Object.assign(GR, {h, dist, par, presa, cola, main, largo:dist[cola]});
  return GR;
}
const gIdx = (la,lo) => { const [fx,fy]=ll2t(la,lo,12); const x=Math.floor((fx-GR.x0)*256), y=Math.floor((fy-GR.y0)*256); return (x<0||y<0||x>=GR.W||y>=GR.Hh) ? -1 : y*GR.W+x; };
function aguaCerca(i, h){ // el píxel de agua más próximo (por si el punto cae justo en la orilla)
  if (i<0) return -1; if (GR.zb[i]<h) return i; const x=i%GR.W, y=(i/GR.W)|0;
  for (let r=1;r<6;r++) for (let dy=-r;dy<=r;dy++) for (let dx=-r;dx<=r;dx++){ const xx=x+dx, yy=y+dy; if (xx<0||yy<0||xx>=GR.W||yy>=GR.Hh) continue; const j=yy*GR.W+xx; if (GR.zb[j]<h && GR.dist[j]<Infinity) return j; }
  return -1;
}
function recula(i){ // sube por el árbol de caminos hasta el cauce principal
  let k=i, n=0; while (k>=0 && !GR.main[k] && n<20000){ k=GR.par[k]; n++; }
  return {union:k, dentro: k>=0 ? GR.dist[i]-GR.dist[k] : 0};
}
function distOrilla(i, h){
  const x=i%GR.W, y=(i/GR.W)|0;
  for (let r=1;r<60;r++){ let best=Infinity;
    for (let dy=-r;dy<=r;dy++) for (let dx=-r;dx<=r;dx++){ if (Math.max(Math.abs(dx),Math.abs(dy))!==r) continue; const xx=x+dx, yy=y+dy;
      const seco = xx<0||yy<0||xx>=GR.W||yy>=GR.Hh || !(GR.zb[yy*GR.W+xx]<h); if (seco){ const d=Math.hypot(dx,dy); if (d<best) best=d; } }
    if (best<Infinity) return Math.max(0,(best-0.5))*GR.pm; }
  return null;
}
const tramoTxt = f => f<0.12?'junto a la presa':f<0.4?'tramo bajo':f<0.65?'tramo medio':f<0.88?'tramo alto':'cola del embalse';
let PUNTAS = null;
function ordenPuntas(){
  PUNTAS = {}; (PZ.puntas||[]).forEach(q=>{ const ll=q.p||q, i=aguaCerca(gIdx(ll[0],ll[1]), GR.h); if (i<0) return; const r=recula(i); if (r.dentro<400) return;
    (PUNTAS[r.union]=PUNTAS[r.union]||[]).push({ll, d:r.dentro}); });
  Object.values(PUNTAS).forEach(a=>a.sort((p,q)=>p.d-q.d));
}
async function contextoAgua(la,lo){
  const h = nivelAhora()!==null ? nivelAhora() : CV.L;
  await cargaGrid(); if (!geodesia(h)) return null; if (!PUNTAS || PUNTAS._h!==GR.h){ ordenPuntas(); PUNTAS._h=GR.h; }
  const i=aguaCerca(gIdx(la,lo), h); if (i<0) return {fuera:true};
  const f=GR.dist[i]/GR.largo, rc=recula(i), o={km:GR.dist[i]/1000, largo:GR.largo/1000, f, tramo:tramoTxt(f), orilla:distOrilla(i,h)};
  if (rc.dentro>=400){ o.recula={dentro:rc.dentro, boca:GR.dist[rc.union]/1000};
    const ps=PUNTAS[rc.union]||[]; o.recula.puntas=ps.length; const j=ps.findIndex(p=>distM(p.ll,[la,lo])<90); if (j>=0) o.recula.orden=j+1; }
  // orientación del fondo (hacia dónde mira la ladera) con el gradiente local
  const x=i%GR.W, y=(i/GR.W)|0, z=(xx,yy)=>{ const v=GR.zb[yy*GR.W+xx]; return isNaN(v)?null:v; };
  const a=z(x+2,y), b=z(x-2,y), c=z(x,y+2), d=z(x,y-2);
  if (a!=null&&b!=null&&c!=null&&d!=null){ const gx=(a-b)/(4*GR.pm), gy=(c-d)/(4*GR.pm), pend=Math.atan(Math.hypot(gx,gy))*180/Math.PI;
    o.pend=pend; if (pend>1.5) o.mira=(Math.atan2(-gx, gy)*180/Math.PI+360)%360; }   // hacia donde baja el terreno
  return o;
}

// ===================================================================================================
// 5. SONDAS PROPIAS DE LA LOWRANCE (.sl2 / .sl3)
// ===================================================================================================
const SDB = (()=>{ let p=null; return ()=> p || (p=new Promise((ok,ko)=>{ const r=indexedDB.open('bt-sondas',1); r.onupgradeneeded=()=>r.result.createObjectStore('s'); r.onsuccess=()=>ok(r.result); r.onerror=()=>ko(r.error); })); })();
async function sGet(k){ try{ const db=await SDB(); return await new Promise(ok=>{ const q=db.transaction('s').objectStore('s').get(STKEY+k); q.onsuccess=()=>ok(q.result); q.onerror=()=>ok(null); }); }catch(e){ return null; } }
async function sSet(k,v){ const db=await SDB(); return new Promise((ok,ko)=>{ const t=db.transaction('s','readwrite'); t.objectStore('s').put(v, STKEY+k); t.oncomplete=ok; t.onerror=()=>ko(t.error); }); }
function parseSL(buf){
  const dv=new DataView(buf), fmt=dv.getUint16(0,true);
  if (fmt===1) throw new Error('Es un archivo .slg antiguo: guarda el registro como .sl2 o .sl3 en la sonda.');
  if (fmt!==2 && fmt!==3) throw new Error('No parece un registro de sonda Lowrance (.sl2 / .sl3).');
  const C = fmt===2 ? {tam:28, cab:144, dep:64, tmp:104, x:108, y:112, ms:140} : {tam:8, cab:168, dep:48, tmp:88, x:92, y:96, ms:132};
  const frames=[]; let o=8;
  while (o+C.cab<=buf.byteLength && frames.length<2000000){
    const tam = dv.getUint16(o+C.tam,true);
    if (tam<C.cab || o+tam>buf.byteLength+1) break;
    frames.push(o); o+=tam;
  }
  if (frames.length<5) throw new Error('El archivo no tiene registros legibles.');
  const R=6356752.3142, b=BOUNDS.pad(1);
  const dec = (k)=>{ let ok=0; const n=Math.min(frames.length,300); for (let i=0;i<n;i++){ const f=frames[Math.floor(i*frames.length/n)];
      const lo=dv.getInt32(f+k,true)/R*180/Math.PI, la=(2*Math.atan(Math.exp(dv.getInt32(f+k+4,true)/R))-Math.PI/2)*180/Math.PI; if (b.contains([la,lo])) ok++; } return ok/n; };
  // posición: primero la conocida; si no cuadra con el embalse, se busca en la cabecera
  let kx=C.x; if (dec(kx)<0.6){ kx=-1; for (let k=16;k<C.cab-8;k+=4) if (dec(k)>0.6){ kx=k; break; } }
  if (kx<0) throw new Error('El registro no tiene posiciones dentro de este embalse.');
  const okF = (k,a,z)=>{ let ok=0; const n=Math.min(frames.length,300); for (let i=0;i<n;i++){ const v=dv.getFloat32(frames[Math.floor(i*frames.length/n)]+k,true); if (v>a && v<z) ok++; } return ok/n; };
  let kd=C.dep; if (okF(kd,0.3,600)<0.7){ kd=-1; for (let k=20;k<C.cab-4;k+=4) if (k!==kx && k!==kx+4 && okF(k,0.3,600)>0.8){ kd=k; break; } }
  if (kd<0) throw new Error('No encuentro la profundidad en el registro.');
  const kt = okF(C.tmp,0.5,40)>0.8 ? C.tmp : -1;
  const out=[]; let tsum=0, tn=0;
  for (const f of frames){ const lo=dv.getInt32(f+kx,true)/R*180/Math.PI, la=(2*Math.atan(Math.exp(dv.getInt32(f+kx+4,true)/R))-Math.PI/2)*180/Math.PI;
    const dep=dv.getFloat32(f+kd,true)*0.3048; if (!(dep>0.1 && dep<180) || !b.contains([la,lo])) continue;
    out.push([la,lo,dep]); if (kt>=0){ const t=dv.getFloat32(f+kt,true); if (t>0.5&&t<40){ tsum+=t; tn++; } } }
  return {pts:out, temp: tn ? tsum/tn : null, formato: fmt===2?'sl2':'sl3'};
}
let SONDAS = null;   // {pts:[[la,lo,zb,n]], files:[...]}
const sKey = (la,lo) => Math.round(la/0.00005)+'_'+Math.round(lo/0.00006);   // celdas de ~5 m
let SIDX = null;
function indexa(){ SIDX={}; (SONDAS&&SONDAS.pts||[]).forEach((p,i)=>{ const k=Math.floor(p[0]/0.002)+'_'+Math.floor(p[1]/0.0026); (SIDX[k]=SIDX[k]||[]).push(i); }); }
function sondaCerca(la,lo,r){
  if (!SIDX) return null; let best=null, bd=r||20;
  for (let a=-1;a<=1;a++) for (let b=-1;b<=1;b++){ const k=(Math.floor(la/0.002)+a)+'_'+(Math.floor(lo/0.0026)+b);
    (SIDX[k]||[]).forEach(i=>{ const p=SONDAS.pts[i], d=distM([la,lo],p); if (d<bd){ bd=d; best={p,d}; } }); }
  return best;
}
seccion('fondo', `<h2>📟 Tus sondas (Lowrance)</h2>
  <p class="hint">Carga los registros de la sonda (.sl2 o .sl3, de la tarjeta SD). La app guarda tus profundidades reales, las pinta en el mapa y las usa al tocar un punto. Si el registro trae la temperatura del agua, la toma como medida.</p>
  <div class="row"><label style="flex:1">Nivel del embalse ese día (m)<input id="sdH" type="number" step="0.01" inputmode="decimal" placeholder="automático"></label>
  <label style="flex:1">Transductor bajo el agua (m)<input id="sdOff" type="number" step="0.05" min="0" value="0.2" inputmode="decimal"></label></div>
  <div class="row"><button id="sdLoad" class="primary">📂 Cargar registros</button><input id="sdFile" type="file" accept=".sl2,.sl3,.SL2,.SL3" multiple style="display:none">
  <label><input type="checkbox" id="sdOn"> Ver en el mapa</label></div>
  <div id="sdInfo" class="hint"></div><div class="row"><button id="sdDel" style="color:var(--danger)">Borrar mis sondas</button></div>`);
const sdOn=$('sdOn'); sdOn.checked=S('SdOn',true);
const SdLayer = L.GridLayer.extend({ createTile(c, done){
  const cv=document.createElement('canvas'); cv.width=cv.height=256; const ctx=cv.getContext('2d');
  const nw=map.unproject([c.x*256,c.y*256],c.z), se=map.unproject([(c.x+1)*256,(c.y+1)*256],c.z), b=L.latLngBounds(se,nw).pad(0.05), h=nivelAhora()!==null?nivelAhora():null;
  if (SONDAS && c.z>=12){ const r=c.z>=16?3:c.z>=14?2:1;
    for (const p of SONDAS.pts){ if (!b.contains([p[0],p[1]])) continue; const q=map.project([p[0],p[1]],c.z), x=q.x-c.x*256, y=q.y-c.y*256;
      const dep = h!==null ? h-p[2] : p[3]; if (dep<=0) continue; const k=Math.min(320,Math.round(dep*4))*3;
      ctx.fillStyle=`rgb(${LUT[k]},${LUT[k+1]},${LUT[k+2]})`; ctx.fillRect(x-r,y-r,2*r,2*r); } }
  setTimeout(()=>done(null,cv),0); return cv; } });
const sdLayer = new SdLayer({pane:'bt3', bounds:BOUNDS, maxZoom:20});
function pintaSondas(){ SS('SdOn',sdOn.checked); const n=SONDAS?SONDAS.pts.length:0;
  $('sdInfo').innerHTML = n ? `${n.toLocaleString('es-ES')} puntos de ${SONDAS.files.length} registro(s): ${SONDAS.files.slice(-3).map(f=>esc(f.name)+' ('+fecha(new Date(f.t))+')').join(', ')}. Al tocar un punto verás tu profundidad medida.` : 'Todavía no has cargado ningún registro.';
  if (sdOn.checked && n){ sdLayer.redraw(); sdLayer.addTo(map); } else map.removeLayer(sdLayer); }
sdOn.onchange=pintaSondas;
$('sdLoad').onclick=()=>$('sdFile').click();
$('sdFile').onchange=async e=>{
  const fs=[...e.target.files]; e.target.value=''; if (!fs.length) return;
  SONDAS = SONDAS || {pts:[], files:[]}; const celdas=new Map(SONDAS.pts.map((p,i)=>[sKey(p[0],p[1]),i]));
  const off=+($('sdOff').value||0);
  for (const f of fs){
    try{ $('sdInfo').textContent=`Leyendo ${f.name}…`;
      const r=parseSL(await f.arrayBuffer());
      const fd=prompt(`¿Qué día grabaste «${f.name}»? (AAAA-MM-DD)\nLa fecha del archivo puede ser la de cuando lo copiaste.`, diaLocal(f.lastModified||Date.now()));
      if (fd===null) continue; const t=new Date(fd+'T12:00').getTime(); if (isNaN(t)){ alert('Fecha no válida: '+fd); continue; }
      let hz = $('sdH').value!=='' ? +String($('sdH').value).replace(',','.') : cotaEn(t);
      if (hz===null) hz = nivelAhora()!==null ? nivelAhora() : null;
      if (hz===null){ alert('Pon el nivel del embalse del día del registro (o el % en Nivel del agua).'); return; }
      let n=0; for (const [la,lo,dep] of r.pts){ const k=sKey(la,lo), zb=hz-dep-off; const i=celdas.get(k);
        if (i!==undefined){ const p=SONDAS.pts[i]; p[2]=(p[2]*p[4]+zb)/(p[4]+1); p[4]++; } else { celdas.set(k,SONDAS.pts.length); SONDAS.pts.push([la,lo,zb,dep+off,1]); n++; } }
      SONDAS.files.push({name:f.name, t, n, hz, temp:r.temp});   // t = día de la grabación que ha dicho el pescador
      if (r.temp!=null && Date.now()-t<3*864e5){ const tw=D2().tempAgua; SS('AguaMed',{t:Math.round(r.temp*10)/10, ts:t, est: tw ? tw(S('wx2',null)).modelo : r.temp}); toast(`💧 Agua de tu sonda: ${n1(r.temp)} °C`); }
      toast(`📟 ${f.name}: ${n.toLocaleString('es-ES')} puntos nuevos (${r.formato}, nivel ${n1(hz)} m)`, 6000);
    }catch(err){ alert(`${f.name}: ${err.message||err}`); }
  }
  await sSet('sondas', SONDAS); indexa(); sdOn.checked=true; pintaSondas();
};
$('sdDel').onclick=async()=>{ if (!SONDAS || !confirm('¿Borrar todas tus sondas de este embalse?')) return; SONDAS=null; SIDX=null; await sSet('sondas',null); pintaSondas(); };
sGet('sondas').then(v=>{ if (v && v.pts){ SONDAS=v; indexa(); } pintaSondas(); });

// ===================================================================================================
// 6. CONTEXTO DE UN PUNTO (al tocar el mapa)
// ===================================================================================================
const mira = b => `mira al <b>${dir8(b)}</b> (${b>=135&&b<225?'le da el sol del mediodía':b>=45&&b<135?'le da el sol de la mañana':b>=225&&b<315?'le da el sol de la tarde':'la más sombría en invierno'})`;
async function contextoHtml(la,lo){
  const h=nivelAhora()!==null?nivelAhora():null, out=[];
  try{ const cv=D1().cotaVaso, c=cv && await cv([la,lo]);
    if (c && c.z!=null && h!==null){ const d=h-c.z; out.push(d>0 ? `🌊 Profundidad ≈ <b>${n1(d)} m</b>${c.est?' (estimada)':''}` : `🏜 En seco con este nivel (${n1(-d)} m por encima)`); } }catch(e){}
  const sd=sondaCerca(la,lo,25); if (sd && h!==null){ const d=h-sd.p[2]; if (d>0) out.push(`📟 Tu sonda: <b>${n1(d)} m</b> a ${n0(sd.d)} m de aquí`); }
  try{ const o=await contextoAgua(la,lo);
    if (o && !o.fuera){
      if (o.orilla!=null) out.push(`↔️ A ${o.orilla<30?'menos de 30 m':'~'+fmtD(Math.round(o.orilla/10)*10)} de la orilla`);
      if (o.mira!=null) out.push(`⛰ Ladera de ${n0(o.pend)}° que ${mira(o.mira)}`); else if (o.pend!=null) out.push(`⛰ Fondo casi llano (${n1(o.pend)}°)`);
      out.push(`🧭 ${o.tramo[0].toUpperCase()+o.tramo.slice(1)}: km ${n1(o.km)} de ${n0(o.largo)} por el agua desde la presa`);
      if (o.recula) out.push(`🎯 Dentro de una recula, a ${fmtD(o.recula.dentro)} de su boca${o.recula.orden?` · <b>${o.recula.orden}.ª punta</b> de ${o.recula.puntas} desde la boca`:o.recula.puntas?` · tiene ${o.recula.puntas} puntas`:''}`);
      else out.push('〰️ En el cauce principal');
    } }catch(e){}
  try{ if (h!==null){ await cargaDEM(); const s=horasSol(la,lo,h);
    if (s.salida){ const tarde = s.ini && (s.ini-s.salida)>20*60e3, pronto = s.fin && (s.puesta-s.fin)>20*60e3;
      out.push(s.min ? `☀️ Sol directo hoy: <b>${hhmm(s.ini)}-${hhmm(new Date(s.fin.getTime()+5*60e3))}</b> (${Math.floor(s.min/60)} h ${s.min%60} min)${tarde?` · la montaña le quita el sol hasta las ${hhmm(s.ini)}`:''}${pronto?` · sombra desde las ${hhmm(new Date(s.fin.getTime()+5*60e3))}`:''}` : '🌑 Hoy no le da el sol directo (montaña)'); } } }catch(e){}
  return out.join('<br>');
}
if (typeof showSel==='function'){ const _ss=showSel; showSel=function(ll){ _ss(ll); const inf=$('selInfo'); if (!inf) return;
  const d=document.createElement('div'); d.id='ctx3'; d.className='hint'; d.textContent='Calculando profundidad, orilla y sol…'; inf.appendChild(d);
  contextoHtml(ll[0],ll[1]).then(h=>{ if (d.isConnected) d.innerHTML=h||''; }); }; }

// ===================================================================================================
// 7. FICHA DE CAPTURA COMPLETA Y CONTEXTO AUTOMÁTICO
// ===================================================================================================
const COLORES=['Verde calabaza','Watermelon / red flake','Negro-azul','Junebug','Blanco / perla','Chartreuse','Cangrejo rojo','Marrón','Natural pez (shad)','Ayu / sexy shad','Ghost / transparente','Morado','Dorado','Plata'];
const TECNICAS=['Texas','Carolina','Free rig','Drop shot','Neko','Wacky','Ned rig','Tubo','Jig','Jig de fútbol','Spinnerbait','Chatterbait','Underspin','Crankbait','Lipless','Jerkbait','Blade bait','Spybait','Popper','Stickbait / walking','Rana / frog','Swimbait','Cucharilla'];
const ESTRUCT=['Punta','Cola de recula','Veril / caída','Loma','Isla','Casa o ruina','Muro','Árbol / matorral','Línea de vegetación','Roca / cortado','Escollera','Pontón o embarcadero','Puente','Camino viejo','Cauce viejo','Pared de la presa','Orilla plana','Pez suspendido / pasto','Aguas abiertas'];
(()=>{ const box=document.querySelector('#catchDlg .box'), nota=$('cNote'); if (!box||!nota) return;
  const lbl=nota.closest('label'); const d=document.createElement('div');
  d.innerHTML = `<div class="row" style="gap:8px"><label style="flex:1">Color del señuelo<input id="cCol" list="cols3"></label><label style="flex:1">Técnica<input id="cTec" list="tecs3"></label></div>
    <label>Estructura donde picó<input id="cEst" list="ests3" placeholder="se rellena sola"></label>
    <datalist id="cols3">${COLORES.map(x=>`<option>${x}</option>`).join('')}</datalist><datalist id="tecs3">${TECNICAS.map(x=>`<option>${x}</option>`).join('')}</datalist><datalist id="ests3">${ESTRUCT.map(x=>`<option>${x}</option>`).join('')}</datalist>
    <div id="cCtx" class="hint"></div>`;
  lbl.parentNode.insertBefore(d, lbl); })();
function estCercana(la,lo){
  let best=null; const mira_=(ll,n,r)=>{ const d=distM([la,lo],ll); if (d<r && (!best||d<best.d)) best={n,d}; };
  (PZ.puntas||[]).forEach(q=>mira_(q.p||q,'Punta',70)); (PZ.colas||[]).forEach(q=>mira_(q.p||q,'Cola de recula',150));
  (PZ.lomas||[]).forEach(q=>mira_(q.p||q,'Loma',80)); (PZ.islas||[]).forEach(q=>mira_(q.p||q,'Loma',80));
  (PZ.vegetacion||[]).forEach(q=>mira_(q.p||q,'Árbol / matorral',50)); (PZ.cortados||[]).forEach(q=>mira_(q.p||q,'Roca / cortado',50));
  (DET.puntos||[]).forEach(p=>{ const t=p.tipo; const n = ROCAS.has(t)?'Roca / cortado' : t==='MURO'||t==='BANCAL'?'Muro' : t==='PTE'?'Puente' : t==='CAMINO'?'Camino viejo' : /CASA|NAVE|CORRAL|RUINA|MOLINO|IGL/.test(t)?'Casa o ruina' : (typeof nom==='function'?nom(t):t);
    mira_([p.lat,p.lon], n, 40); });
  return best && best.n;
}
async function contextoCaptura(c){
  const x={}; try{
    const tw=D2().tempAgua, es=D2().estacion; if (tw){ const t=tw(S('wx2',null)); x.agua=Math.round(t.t*10)/10; if (es) x.fase=es(t.t,t.tend).f; const cl=window.btAgua&&btAgua.claridad(); if (cl && cl.dias<=3) x.clar=cl.n.toLowerCase(); }
    const h=nivelAhora(); if (h!==null) x.cota=Math.round(h*100)/100; x.nivel=tendencia();
    const cv=D1().cotaVaso, z=cv && await cv([c.lat,c.lon]); if (z && z.z!=null && h!==null && h>z.z) x.prof=Math.round((h-z.z)*10)/10;
    const o=await contextoAgua(c.lat,c.lon).catch(()=>null); if (o && !o.fuera){ x.tramo=o.tramo; x.km=Math.round(o.km*10)/10; if (o.orilla!=null) x.orilla=Math.round(o.orilla); if (o.mira!=null) x.mira=dir8(o.mira); x.recula=!!o.recula; if (o.recula&&o.recula.orden) x.punta=o.recula.orden; }
    const s=solAz(new Date(c.t),c.lat,c.lon); x.solAlt=Math.round(s.alt);
    if (h!==null && s.alt>0){ await cargaDEM().catch(()=>null); if (DEM.alt){ const hz=horizonte(c.lat,c.lon,h), a=s.az/5; x.sol = s.alt>hz[Math.floor(a)%72] ? 'sol' : 'sombra'; } } else x.sol='noche';
    const w=WX3&&WX3.hourly; if (w){ const i=w.time.indexOf(new Date(c.t-new Date().getTimezoneOffset()*60e3).toISOString().slice(0,13)+':00'); if (i>=0){ x.hum=w.relative_humidity_2m[i]; x.vis=w.visibility[i]; } }
  }catch(e){}
  return x;
}
const ctxTxt = x => !x ? '' : [x.agua!=null&&`💧 ${n1(x.agua)} °C`, x.clar&&`agua ${x.clar}`, x.fase, x.nivel&&`nivel ${x.nivel==='sube'?'subiendo':x.nivel==='baja'?'bajando':'estable'}`, x.prof!=null&&`${n1(x.prof)} m (mapa)`, x.tramo, x.recula&&(x.punta?`${x.punta}.ª punta de recula`:'en recula'), x.mira&&`ladera al ${x.mira}`, x.sol&&(x.sol==='sol'?'☀️ al sol':x.sol==='sombra'?'⛰ en sombra':'🌙 de noche')].filter(Boolean).join(' · ');
if (typeof openCatch==='function'){ const _oc=openCatch; openCatch=function(ll,c){ _oc(ll,c);
  $('cCol').value = c ? (c.color||'') : S('LastCol','');
  $('cTec').value = c ? (c.tec||'') : S('LastTec','');
  $('cEst').value = c ? (c.est||'') : (estCercana(ll[0],ll[1])||'');
  $('cCtx').innerHTML = c && c.ctx ? 'Condiciones: '+ctxTxt(c.ctx) : '';
}; }
$('cSave').addEventListener('click', async()=>{
  const c = (typeof editing!=='undefined' && editing) || catches[catches.length-1]; if (!c) return;
  c.color=$('cCol').value.trim(); c.tec=$('cTec').value.trim(); c.est=$('cEst').value.trim();
  SS('LastCol',c.color); SS('LastTec',c.tec);
  if (!c.ctx){ c.ctx=await contextoCaptura(c); if (c.dep==null && c.ctx.prof!=null) c.depAuto=c.ctx.prof; }
  saveCatches();
});
// capturas rápidas (+ Pez): se completan solas
if (typeof saveCatches==='function'){ const _sc=saveCatches; let ocupado=false; saveCatches=function(){ _sc();
  if (ocupado) return; const pend=catches.filter(c=>!c.ctx && Date.now()-c.t<3600e3); if (!pend.length) return; ocupado=true;
  (async()=>{ for (const c of pend){ c.ctx=await contextoCaptura(c); if (!c.est) c.est=estCercana(c.lat,c.lon)||''; if (c.dep==null && c.ctx.prof!=null) c.depAuto=c.ctx.prof; } _sc(); ocupado=false; })(); }; }
// estadísticas nuevas debajo de las de siempre
function barras3(titulo, m){ const f=Object.entries(m).sort((a,b)=>b[1]-a[1]).slice(0,6); if (!f.length) return ''; const mx=f[0][1];
  return `<h3 style="font-size:14px;margin:10px 0 4px">${titulo}</h3>`+f.map(([k,v])=>`<div class="stb"><span title="${esc(k)}">${esc(k)}</span><i style="width:${Math.max(6,v/mx*110)}px"></i><span>${v}</span></div>`).join(''); }
function stats3(){
  const C=catches||[], m={col:{},tec:{},est:{},niv:{},agua:{},tramo:{},sol:{},fase:{}}, add=(o,k,c)=>{ if(k) o[k]=(o[k]||0)+(c.n||1); };
  C.forEach(c=>{ const x=c.ctx||{}; add(m.col,c.color,c); add(m.tec,c.tec,c); add(m.est,c.est,c); add(m.niv,x.nivel&&({sube:'Subiendo',baja:'Bajando',estable:'Estable'})[x.nivel],c);
    add(m.agua, x.agua!=null&&(x.agua<10?'< 10 °C':x.agua<14?'10-14 °C':x.agua<18?'14-18 °C':x.agua<22?'18-22 °C':x.agua<26?'22-26 °C':'≥ 26 °C'),c);
    add(m.tramo,x.tramo,c); add(m.sol,x.sol&&({sol:'Al sol',sombra:'En sombra',noche:'De noche'})[x.sol],c); add(m.fase,x.fase,c); });
  return barras3('Color del señuelo',m.col)+barras3('Técnica',m.tec)+barras3('Estructura',m.est)+barras3('Nivel del embalse',m.niv)+barras3('Temperatura del agua',m.agua)+barras3('Época',m.fase)+barras3('Tramo del embalse',m.tramo)+barras3('Sol o sombra',m.sol);
}
const stEl=$('stats'); if (stEl) new MutationObserver(()=>{ if (stEl.querySelector('.st3') || !(catches||[]).length) return; const d=document.createElement('div'); d.className='st3'; d.innerHTML=stats3(); stEl.appendChild(d); }).observe(stEl,{childList:true});

// ===================================================================================================
// 8. SATÉLITE: CLARIDAD DEL AGUA, AGUA FRÍA Y CALIENTE, NIVEL POR SATÉLITE (Planetary Computer, gratis)
// ===================================================================================================
const PC='https://planetarycomputer.microsoft.com/api';
seccion('capas', `<h2>🛰 Satélite</h2>
  <div class="row"><button id="satTur">🟤 Claridad del agua</button><button id="satTmp">🌡 Agua fría y caliente</button><button id="satOff">Quitar</button></div>
  <div id="satLeg"></div><div id="satInfo" class="hint">Imágenes gratuitas de Sentinel-2 (cada 2-5 días) y Landsat (cada 8 días). Con nubes no hay dato.</div>
  <h3 style="font-size:14px;margin:8px 0 2px">Nivel por satélite</h3><div class="row"><button id="satNiv">🛰 Calcular nivel con la última imagen</button></div><div id="satNivInfo" class="hint"></div>`, true);
async function buscaSat(col, q, dias){
  const b=BOUNDS, hoy=new Date(), d0=new Date(hoy-dias*864e5);
  const r=await fetch(PC+'/stac/v1/search',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({collections:[col], bbox:[b.getWest(),b.getSouth(),b.getEast(),b.getNorth()], datetime:d0.toISOString()+'/'+hoy.toISOString(), query:q, limit:50})});
  if (!r.ok) throw new Error('El servicio de satélite no responde ('+r.status+')');
  const f=((await r.json()).features||[]).sort((a,b)=>b.properties.datetime.localeCompare(a.properties.datetime)); if (!f.length) return null;
  const dia=f[0].properties.datetime.slice(0,10);   // la pasada más reciente (puede ser más de una tesela)
  return {dia, items:f.filter(x=>x.properties.datetime.slice(0,10)===dia), nubes:f[0].properties['eo:cloud_cover']};
}
const tileUrls = (col,item,qs) => [`${PC}/data/v1/item/tiles/WebMercatorQuad/{z}/{x}/{y}@1x?collection=${col}&item=${item}&${qs}`, `${PC}/data/v1/item/tiles/{z}/{x}/{y}@1x?collection=${col}&item=${item}&${qs}`];
// --- Satélite sin conexión: última imagen guardada en el móvil (zooms 12 a zg) ---
const SATQ = {
  tur:{col:'sentinel-2-l2a', q:{'eo:cloud_cover':{lt:25}}, dias:40, zg:14, qs:()=>'expression='+encodeURIComponent('(B04-B03)/(B04+B03)')+'&asset_as_band=True&rescale=-0.2,0.15&colormap_name=rdylbu_r&nodata=0'},
  tmp:{col:'landsat-c2-l2', q:{'eo:cloud_cover':{lt:30}, platform:{in:['landsat-8','landsat-9']}}, dias:50, zg:13, qs:(a,b)=>'expression='+encodeURIComponent('lwir11*0.00341802+149.0-273.15')+'&asset_as_band=True&rescale='+a+','+b+'&colormap_name=rdylbu_r&nodata=0'}};
const rangoTmp = ()=>{ const tw=D2().tempAgua, t=tw?tw(S('wx2',null)).t:15; return [Math.round(t-4), Math.round(t+4)]; };
// {r, qs, ab, guardada}: la última de internet o, sin conexión (o si el servicio falla), la guardada
async function imagenSat(k){
  const c=SATQ[k], g=S('SatG',{})[k]; let err=null;
  if (navigator.onLine){ try{ const r=await buscaSat(c.col, c.q, c.dias); if (r){ const ab=k==='tmp'?rangoTmp():[]; return {r:{dia:r.dia, nubes:r.nubes, items:r.items.map(i=>({id:i.id}))}, qs:c.qs(...ab), ab}; } }catch(e){ err=e; } }
  if (g) return {...g, guardada:true};
  if (err) throw err;
  if (!navigator.onLine) throw new Error('no hay ninguna guardada en el móvil. Con wifi, pulsa «Descargar todo»');
  return null;
}
async function guardaSat(k, cache, prog){
  const c=SATQ[k], r=await buscaSat(c.col, c.q, c.dias); if (!r) return S('SatG',{})[k]||null;
  const ab=k==='tmp'?rangoTmp():[], qs=c.qs(...ab), items=r.items.map(i=>({id:i.id}));
  const T=(await lista()).map(p=>p.match(/^tiles\/fondo\/(\d+)\/(\d+)\/(\d+)/)).filter(m=>m && +m[1]>=12 && +m[1]<=c.zg), urls=[];
  T.forEach(m=>items.forEach(it=>urls.push(tileUrls(c.col,it.id,qs).map(u=>L.Util.template(u,{z:m[1],x:m[2],y:m[3]})))));
  let i=0, bien=0, mal=0; const nuevas=new Set();
  await Promise.all(Array.from({length:6}, async()=>{ while (i<urls.length){ const [a,b]=urls[i++]; let ok=false;
    for (const u of [a,b]){ try{ const x=await fetch(u); if (x.ok){ await cache.put(a,x); nuevas.add(a); bien++; ok=true; break; } if (x.status===424 || x.status===404 || x.status===204){ ok=true; break; } }catch(e){} }   // 404/424: esa escena no cubre la tesela
    if (!ok) mal++; if (prog) prog(i, urls.length); } }));
  if (!bien || mal>urls.length*0.03) throw new Error(`faltan ${mal} de ${urls.length} imágenes de satélite`);
  const g=S('SatG',{}); g[k]={r:{dia:r.dia, nubes:r.nubes, items}, qs, ab, t:Date.now()}; SS('SatG',g);
  // fuera las de la imagen anterior
  for (const q of await cache.keys()) if (q.url.startsWith(PC) && q.url.includes('collection='+c.col+'&') && !nuevas.has(q.url)) await cache.delete(q);
  return g[k];
}
const SatLayer = L.GridLayer.extend({ createTile(c, done){
  const cv=document.createElement('canvas'); cv.width=cv.height=256; const ctx=cv.getContext('2d'), o=this.options, h=nivelAhora()!==null?nivelAhora():CV.L;
  const urls=[]; o.items.forEach(it=>{ const u=tileUrls(o.col,it,o.qs)[o.ruta||0]; urls.push(L.Util.template(u,{z:c.z,x:c.x,y:c.y})); });
  Promise.all(urls.map(u=>cargaImg(u,true).catch(()=>cargaImg(u,false)).catch(()=>null))).then(async ims=>{
    const ok=ims.filter(Boolean); if (!ok.length && !o.ruta){ o.fallos=(o.fallos||0)+1; if (o.fallos>3){ o.ruta=1; setTimeout(()=>satL&&satL.redraw(),500); } }
    ok.forEach(im=>ctx.drawImage(im,0,0,256,256));
    try{ const fz=Math.min(c.z,16), f=2**(c.z-fz), x=Math.floor(c.x/f), y=Math.floor(c.y/f), fd=await fondoTesela(fz,x,y);
      const im=ctx.getImageData(0,0,256,256), p=im.data, sub=256/f, sx=(c.x-x*f)*sub, sy=(c.y-y*f)*sub;
      for (let v=0;v<256;v++) for (let u=0;u<256;u++){ const k=(v*256+u)*4; let agua=false;
        if (fd){ const kk=((Math.floor(sy+v/f))*256+Math.floor(sx+u/f))*4; agua = fd[kk] && fd[kk+3] && zOf(fd[kk])<h; }
        if (!agua) p[k+3]=0; else if (p[k+3] && o.acum){ o.acum.n++; o.acum.s+=p[k]-p[k+2]; } }
      ctx.putImageData(im,0,0);
    }catch(e){}   // si el servidor no deja leer los píxeles, se ve sin recortar
    done(null,cv); }); return cv; } });
let satL=null;
function quitaSat(){ if (satL){ map.removeLayer(satL); satL=null; } $('satLeg').innerHTML=''; }
$('satOff').onclick=()=>{ quitaSat(); $('satInfo').textContent=''; };
const leyenda = (a,b,c) => `<div class="leg3"><span>${a}</span><i style="background:linear-gradient(90deg,#313695,#74add1,#ffffbf,#f46d43,#a50026)"></i><span>${b}</span></div>${c?`<div class="hint">${c}</div>`:''}`;
$('satTur').onclick=async()=>{
  quitaSat(); $('satInfo').textContent='Buscando la última imagen sin nubes…';
  try{ const g=await imagenSat('tur'); if (!g) return $('satInfo').textContent='No hay imágenes sin nubes en las últimas semanas.'; const r=g.r;
    const acum={n:0,s:0}; satL=new SatLayer({pane:'bt3', bounds:BOUNDS, ...(g.guardada?{minNativeZoom:12}:{}), maxNativeZoom:g.guardada?SATQ.tur.zg:15, maxZoom:20, col:'sentinel-2-l2a', items:r.items.map(i=>i.id), qs:g.qs, acum, opacity:.85}).addTo(map);
    $('satLeg').innerHTML=leyenda('clara','turbia','Agua turbia: colores vivos (chartreuse, blanco, negro-azul) y señuelos con vibración (spinnerbait, chatterbait, crankbait), más cerca de la orilla. Agua clara: colores naturales, finesse y más hondo.');
    $('satInfo').innerHTML=`Sentinel-2 del <b>${fecha(new Date(r.dia))}</b> (${n0(r.nubes)} % de nubes en la escena). En rojo, el agua con más barro o algas; en azul, la más clara.${g.guardada?' Imagen guardada en el móvil.':''}`;
    setTimeout(()=>{ if (acum.n>500){ const m=acum.s/acum.n; $('satInfo').innerHTML+= `<br>En lo que ves, el agua está <b>${m>60?'turbia':m>-40?'algo turbia':'clara'}</b>.`; SS('Turbidez', m>60?'turbia':m>-40?'algo':'clara'); } }, 6000);
  }catch(e){ $('satInfo').textContent='No se pudo cargar el satélite: '+e.message; }
};
$('satTmp').onclick=async()=>{
  quitaSat(); $('satInfo').textContent='Buscando la última imagen térmica sin nubes…';
  try{ const g=await imagenSat('tmp'); if (!g) return $('satInfo').textContent='No hay imágenes térmicas sin nubes en las últimas semanas.'; const r=g.r, [a,b]=g.ab;
    satL=new SatLayer({pane:'bt3', bounds:BOUNDS, ...(g.guardada?{minNativeZoom:12}:{}), maxNativeZoom:13, maxZoom:20, col:'landsat-c2-l2', items:r.items.map(i=>i.id), qs:g.qs, opacity:.85}).addTo(map);
    $('satLeg').innerHTML=leyenda(a+' °C', b+' °C', 'Temperatura de la superficie el día de la imagen (las nubes salen muy frías). En invierno y primavera busca las zonas más calientes; en pleno verano, las más frescas.');
    $('satInfo').innerHTML=`Landsat del <b>${fecha(new Date(r.dia))}</b>, píxeles de 30-100 m.${g.guardada?' Imagen guardada en el móvil.':''}`;
  }catch(e){ $('satInfo').textContent='No se pudo cargar el satélite: '+e.message; }
};
async function nivelSatelite(){
  const r=await buscaSat('sentinel-2-l2a', {'eo:cloud_cover':{lt:12}}, 30); if (!r) throw new Error('no hay imágenes despejadas en el último mes');
  const qs='expression='+encodeURIComponent('(B03-B08)/(B03+B08)')+'&asset_as_band=True&rescale=-1,1&nodata=0';
  const t=(await lista()).filter(p=>p.startsWith('tiles/fondo/12/')).map(p=>p.split('/').slice(3).map(s=>parseInt(s)));
  const ag=new Float64Array(256), se=new Float64Array(256);
  for (const [x,y] of t){ const fd=await fondoTesela(12,x,y); if (!fd) continue;
    const ims=[]; for (const it of r.items){ let im=null; for (const u of tileUrls('sentinel-2-l2a',it.id,qs)){ try{ im=pixeles(await cargaImg(L.Util.template(u,{z:12,x,y}),true),256,256); break; }catch(e){} } if (im) ims.push(im); }
    if (!ims.length) continue;
    for (let k=0;k<256*256*4;k+=4){ const v=fd[k]; if (!v||!fd[k+3]) continue; const im=ims.find(a=>a[k+3]>0); if (!im) continue; (im[k]>140?ag:se)[v]++; } }
  let tot=0; for (let v=1;v<255;v++) tot+=ag[v]+se[v]; if (tot<2000) throw new Error('la imagen no cubre el embalse');
  // nivel que mejor separa el agua (por debajo) de la tierra (por encima)
  let err=0; for (let v=1;v<255;v++) err+=ag[v]; let best=err, bv=1;
  for (let v=1;v<255;v++){ err += se[v]-ag[v]; if (err<best){ best=err; bv=v+1; } }
  const z=zOf(bv-0.5); return {z, pct:pctFromCota(z), dia:r.dia, acierto:1-best/tot};
}
$('satNiv').onclick=async()=>{
  $('satNivInfo').textContent='Midiendo la orilla en la imagen… (puede tardar un minuto)';
  try{ let n=null, err=null; if (navigator.onLine){ try{ n=await nivelSatelite(); SS('SatNivG',n); }catch(e){ err=e; } }
    if (!n){ n=S('SatNivG',null); if (!n) throw err||new Error('no hay ningún cálculo guardado. Con wifi, pulsa «Descargar todo»'); }
    const h=nivelAhora();
    // imagen mala (nubes finas, sombras de invierno): mejor no dar nivel que dar uno falso que estropee mapas y rutas
    if (n.pct<2 || n.pct>99.5 || n.acierto<0.85){ $('satNivInfo').textContent=`La imagen del ${fecha(new Date(n.dia))} no permite medir bien la orilla (nubes, sombras o reflejos): no se da nivel. Sigue valiendo el del día.`; return; }
    $('satNivInfo').innerHTML=`Según el satélite del <b>${fecha(new Date(n.dia))}</b>: cota ≈ <b>${n1(n.z)} m</b> (${n1(n.pct)} %), con un ${n0(n.acierto*100)} % de la orilla bien encajada.` +
      (h!==null ? ` La app usa ahora ${n1(h)} m (${n1(Math.abs(n.z-h))} m de diferencia).${Math.abs(n.z-h)>3?' <b style="color:#e65100">⚠️ No cuadra con el nivel del día</b>: no lo uses sin comprobarlo.':''}` : '') + `<br><button id="satUsa">Usar este nivel</button>`;
    $('satUsa').onclick=()=>{ const p=$('pct'); p.value=Math.round(n.pct*10)/10; p.dispatchEvent(new Event('input')); p.dispatchEvent(new Event('change')); toast('🛰 Nivel del satélite aplicado'); };
  }catch(e){ $('satNivInfo').textContent='No se pudo calcular: '+(e.message||e); }
};

// ===================================================================================================
// 9. HUMEDAD, PUNTO DE ROCÍO, VISIBILIDAD Y NIEBLA
// ===================================================================================================
seccion('tiempo', `<h2>🌫 Humedad y niebla</h2><div id="nb3" class="c3">Cargando…</div>`, true);
function nieblas(){
  const w=WX3&&WX3.hourly; if (!w) return null; const ahora=Date.now(), out=[]; let cur=null, now=null;
  w.time.forEach((t,i)=>{ const ms=new Date(t).getTime(); if (ms<ahora-3600e3 || ms>ahora+36*3600e3) return;
    const T=w.temperature_2m[i], Td=w.dew_point_2m[i], v=w.visibility[i], ws=w.wind_speed_10m[i];
    const nb = (v!=null && v<1000) || (T!=null && Td!=null && T-Td<=1 && ws<8);
    if (!now && ms>=ahora-3600e3) now={T,Td,hum:w.relative_humidity_2m[i],v,ws,nb};
    if (nb){ if (!cur){ cur={ini:ms, fin:ms, vmin:v}; out.push(cur); } cur.fin=ms; if (v!=null && v<cur.vmin) cur.vmin=v; } else cur=null; });
  return {now, nieblas:out};
}
function pintaNiebla(){
  const n=nieblas(), el=$('nb3'); if (!n||!n.now){ el.textContent='Sin previsión guardada para hoy: se guardan 16 días cada vez que abres la app con conexión.'; return; }
  const a=n.now, vis = a.v==null?'—':a.v>=10000?n0(a.v/1000)+' km':a.v>=1000?n1(a.v/1000)+' km':n0(a.v)+' m';
  el.innerHTML = `Ahora: humedad <b>${n0(a.hum)} %</b> · punto de rocío <b>${n1(a.Td)} °C</b> (aire ${n1(a.T)} °C) · visibilidad <b>${vis}</b>` +
    (n.nieblas.length ? n.nieblas.slice(0,3).map(b=>`<br>🌫 <b>Niebla probable ${fecha(new Date(b.ini))} de ${hhmm(new Date(b.ini))} a ${hhmm(new Date(b.fin+3600e3))}</b>${b.vmin!=null&&b.vmin<1000?` (visibilidad hasta ${n0(b.vmin)} m)`:''}`).join('') + '<br>💡 Con niebla: navega despacio, luces encendidas y sigue la ruta del GPS. Las mañanas de niebla suelen ir bien para superficie.'
      : '<br>Sin niebla prevista en las próximas 36 h.');
  const k='nb-'+new Date().toDateString(), b=n.nieblas[0];
  if (b && b.ini-Date.now()<18*3600e3 && !S(k,false)){ SS(k,true); setTimeout(()=>aviso(`🌫 Niebla probable ${fecha(new Date(b.ini))} de ${hhmm(new Date(b.ini))} a ${hhmm(new Date(b.fin+3600e3))}: navega despacio y con luces.`), 6000); }
}
let nbAv=0; setInterval(()=>{ const n=nieblas(); if (!n||!n.now||!n.now.nb||!lastFix||!(navSpd>3)) return; if (Date.now()-nbAv<2*3600e3) return; nbAv=Date.now(); aviso('🌫 Hay niebla ahora: reduce la velocidad, enciende las luces de navegación y sigue el GPS.'); }, 60e3);

// ===================================================================================================
// 10. VIENTO TÍPICO DEL MES (10 años de datos)
// ===================================================================================================
seccion('tiempo', `<h2>🧭 Viento típico del mes</h2><div class="row"><select id="vtMes">${['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre'].map((m,i)=>`<option value="${i}">${m}</option>`).join('')}</select></div><div id="vt3" class="c3">Cargando…</div>`);
const vtMes=$('vtMes'); vtMes.value=new Date().getMonth();
async function clima(){
  let c=S('clima',null); if (c && Date.now()-c.t<90*864e5) return c;
  if (!c && window.CLIMA_BASE && CLIMA_BASE[STKEY]){ c=CLIMA_BASE[STKEY]; SS('clima',c); }   // el de serie, hasta que haya conexión
  if (!navigator.onLine) return c;
  const y=new Date().getFullYear()-1;
  const u=`https://archive-api.open-meteo.com/v1/archive?latitude=${CEN.lat.toFixed(3)}&longitude=${CEN.lng.toFixed(3)}&start_date=${y-9}-01-01&end_date=${y}-12-31&daily=wind_speed_10m_max,wind_gusts_10m_max,wind_direction_10m_dominant&wind_speed_unit=kmh&timezone=auto`;
  try{ const r=await fetch(u); if (!r.ok) return c; const j=(await r.json()).daily;
    const M=[...Array(12)].map(()=>({n:0, vent:0, sect:[0,0,0,0,0,0,0,0], fuerte:[0,0,0,0,0,0,0,0], v:0, g:0}));
    j.time.forEach((t,i)=>{ const m=+t.slice(5,7)-1, v=j.wind_speed_10m_max[i], g=j.wind_gusts_10m_max[i], d=j.wind_direction_10m_dominant[i]; if (v==null||d==null) return;
      const o=M[m], s=Math.round(d/45)%8; o.n++; o.v+=v; o.g+=g||0; o.sect[s]++; if (v>=20){ o.vent++; o.fuerte[s]++; } });
    c={t:Date.now(), M, años:`${y-9}-${y}`}; SS('clima',c); }catch(e){}
  return c;
}
function rosa(sect){ const mx=Math.max(1,...sect), R=46, c=56; let p='';
  sect.forEach((n,i)=>{ const a=(i*45-90)*Math.PI/180, r=8+(R-8)*n/mx, a1=a-0.33, a2=a+0.33;
    p+=`<path d="M${c},${c} L${c+r*Math.cos(a1)},${c+r*Math.sin(a1)} A${r},${r} 0 0 1 ${c+r*Math.cos(a2)},${c+r*Math.sin(a2)} Z" fill="#1a73e8" fill-opacity="${0.35+0.6*n/mx}"/>`; });
  ['N','E','S','O'].forEach((l,i)=>{ const a=(i*90-90)*Math.PI/180; p+=`<text x="${c+(R+8)*Math.cos(a)}" y="${c+(R+8)*Math.sin(a)+4}" font-size="10" text-anchor="middle" fill="currentColor">${l}</text>`; });
  return `<svg class="rosa3" width="112" height="112" viewBox="0 0 112 112"><circle cx="${c}" cy="${c}" r="${R}" fill="none" stroke="currentColor" stroke-opacity=".2"/>${p}</svg>`; }
async function pintaClima(){
  const c=await clima(), el=$('vt3'); if (!c){ el.textContent='Sin datos (abre la app con conexión una vez).'; return; }
  const m=+vtMes.value, o=c.M[m]; if (!o.n){ el.textContent='Sin datos de ese mes.'; return; }
  const ord=o.sect.map((n,i)=>[n,i]).sort((a,b)=>b[0]-a[0]), fu=o.fuerte.map((n,i)=>[n,i]).sort((a,b)=>b[0]-a[0]);
  const nombre = s => ({NO: porEmb(' (cierzo)','',''), SE: porEmb(' (bochorno)','','')})[s]||'';
  const d1=['N','NE','E','SE','S','SO','O','NO'][ord[0][1]], d2=['N','NE','E','SE','S','SO','O','NO'][ord[1][1]], df=o.vent?['N','NE','E','SE','S','SO','O','NO'][fu[0][1]]:null;
  const dias=Math.round(o.vent/o.n*30);
  el.innerHTML = rosa(o.sect) + `Lo normal: viento del <b>${d1}${nombre(d1)}</b> (${n0(ord[0][0]/o.n*100)} % de los días) y del ${d2}${nombre(d2)} (${n0(ord[1][0]/o.n*100)} %).`
    + `<br>Máximas medias de <b>${n0(o.v/o.n)} km/h</b>${o.g!=null?', ':'. '}${o.g!=null?`rachas de ${n0(o.g/o.n)} km/h. `:''}Unos <b>${dias} días al mes</b> pasan de 20 km/h${df?`, casi siempre del <b>${df}</b>`:''}.`
    + (df ? `<br>💡 Las orillas que miran al ${df} son las que más se baten este mes: allí se acumula el pez pasto (y la ola). Para refugiarte, las que miran al ${dir8(['N','NE','E','SE','S','SO','O','NO'].indexOf(df)*45+180)}.` : '')
    + `<br>⚠️ Son medias de una malla de unos 30 km: ${STKEY==='ta'?'el vaso es una llanura abierta de 5 km: con viento la ola se levanta en minutos y no hay donde resguardarse, salvo en la orilla sur, junto al monte':STKEY==='jd'?'en el cañón el viento se encauza y las rachas son mayores':'en el valle el cierzo da rachas de 60-80 km/h y en los tramos largos y abiertos la ola se levanta en minutos'}. Mira siempre la previsión del día y el aviso de tormenta.`
    + `<br><span class="hint">Datos de ${c.años} (${c.fuente||'Open-Meteo, reanálisis ERA5'}).</span>`;
}
vtMes.onchange=pintaClima;

// ===================================================================================================
// 11. SEGURIDAD AL NAVEGAR: calado, modo pesca, pantalla encendida, ruta sin nivel
// ===================================================================================================
seccion('nav', `<h2>🛟 Ajustes de seguridad</h2>
  <div class="row"><label style="flex:1">Calado de la barca + margen (m)<input id="sgCal" type="number" step="0.1" min="0.4" max="5" inputmode="decimal"></label>
  <label style="flex:1">Avisos de fondo desde (km/h)<input id="sgV" type="number" step="1" min="0" max="40" inputmode="numeric"></label></div>
  <div class="hint">Las rutas solo pasan por donde hay al menos ese calado de agua (el fondo es de 1956: deja margen). Por debajo de la velocidad indicada (pescando con el eléctrico) no pita el aviso de fondo; pon 0 para que avise siempre.</div>
  <label><input type="checkbox" id="sgWake"> Mantener la pantalla encendida mientras el GPS está activo</label>`);
const sgCal=$('sgCal'), sgV=$('sgV'), sgWake=$('sgWake');
sgCal.value=store.get(STKEY+'Calado',1.2); sgV.value=S('AvMinV',6); sgWake.checked=S('Wake',true);
sgCal.onchange=()=>{ const v=+String(sgCal.value).replace(',','.'); if (v>=0.4 && v<=5){ store.set(STKEY+'Calado',v); if (typeof navTarget!=='undefined' && navTarget && typeof calcRoute==='function') calcRoute(false); } };
sgV.onchange=()=>{ const v=+sgV.value; if (v>=0 && v<=40) SS('AvMinV',v); };
sgWake.onchange=()=>SS('Wake',sgWake.checked);
let wl=null; setInterval(async()=>{ const quiere = sgWake.checked && typeof watch!=='undefined' && watch!==null && !document.hidden;
  try{ if (quiere && !wl && navigator.wakeLock){ wl=await navigator.wakeLock.request('screen'); wl.addEventListener('release',()=>{ wl=null; }); }
       else if (!quiere && wl){ await wl.release(); wl=null; } }catch(e){} }, 4000);
if (typeof calcRoute==='function'){ const _cr=calcRoute; let avisado=0; calcRoute=async function(...a){
  if (H===null && Date.now()-avisado>60e3){ avisado=Date.now(); aviso('⚠️ <b>No hay nivel del embalse puesto</b>: la ruta se calcula con el embalse LLENO y puede cruzar zonas que hoy están en seco. Pon el % en 💧 Nivel.', 12000); }
  return _cr.apply(this,a); }; }
// sin espacio en el móvil: limpiar cachés viejas y rastros antiguos, y avisar si aun así no cabe
function limpiaAlmacen(fuerte){
  const hoy=diaLocal(), lim=diaLocal(Date.now()-(fuerte?20:60)*864e5); let n=0;
  try{ for (let i=localStorage.length-1;i>=0;i--){ const k=localStorage.key(i); let m;
    if ((m=k.match(/^(cx|jd)wx_(\d{4}-\d{2}-\d{2})$/)) && m[2]<hoy){ localStorage.removeItem(k); n++; continue; }
    if ((m=k.match(/^(cx|jd)trk_(\d{4}-\d{2}-\d{2})$/)) && m[2]<lim){ const t=JSON.parse(localStorage.getItem(k)||'[]'); if (t.length>300 && !t._s){ const r=t.filter((p,j)=>j%5===0||j===t.length-1); localStorage.setItem(k, JSON.stringify(r)); n++; } } } }catch(e){}
  return n;
}
let sinEsp=0; window.btSinEspacio=(k,v)=>{ limpiaAlmacen(true); try{ localStorage.setItem(k, JSON.stringify(v)); return; }catch(e){}
  if (Date.now()-sinEsp>60e3){ sinEsp=Date.now(); aviso('⚠️ <b>La memoria de la app está llena</b> y no se ha podido guardar el último cambio. Haz una copia de seguridad (⚙️ Más) y borra rastros viejos.', 15000); } };
setTimeout(()=>limpiaAlmacen(false), 8000);

// ===================================================================================================
// 12. NORMATIVA Y BIOSEGURIDAD (recordatorio)
// ===================================================================================================
const AVISO_TA = `<div class="ofAv" style="border-color:#c62828"><b>🚫 En Torre de Abraham no se puede usar motor de gasolina ni diésel.</b> Solo remo, vela o <b>motor eléctrico</b>, y del <b>1 de febrero al 31 de julio</b> tampoco eléctrico (solo remo y vela).<br>
  Además: a más de <b>200 m de la presa</b> y de <b>50 m de las islas</b> (ni desembarcar), máximo 30 km/h, seguro si llevas motor de 5 CV o más, o motor o vela en barco de más de 4 m, y limpieza de la barca si vienes de otra cuenca.<br><span class="hint">Resolución de la CH Guadiana de 10-8-2020 (BOE-A-2020-9897), con sus cambios hasta septiembre de 2026. Confírmalo antes de ir en la web de la Confederación (chguadiana.es).</span></div>`;
seccion('mas', `<h2>📜 Antes de salir: normativa y bioseguridad</h2><div class="c3">
  🎫 <b>Licencia de pesca</b> de la comunidad autónoma (${porEmb('Aragón; en la parte baja de Mequinenza, comprueba el límite con Cataluña','Andalucía','Castilla-La Mancha')}).<br>${STKEY==='ta'?`
  ☣️ <b>No se recomienda comer</b> peces ni cangrejos de este embalse: el proyecto de orden de vedas de 2026 de la Junta avisa de su alto contenido en metales pesados.<br>
  🚫 El río Bullaque figura <b>vedado 3,1 km aguas abajo de la presa</b> en ese mismo documento.<br>`:''}
  🐟 El black bass está catalogado como <b>especie exótica invasora</b>: consulta la normativa vigente del tramo sobre si se puede devolver al agua.<br>
${STKEY==='ta'?AVISO_TA:''}
  🚤 <b>Navegación</b>: declaración responsable ante la ${porEmb('Confederación del Ebro','Confederación del Guadalquivir','Confederación del Guadiana')} y matrícula visible.${STKEY==='jd'?' El Jándula está en el Parque Natural Sierra de Andújar: comprueba las limitaciones de motor y de zonas.':''}<br>
  🦪 <b>Mejillón cebra</b>: ${STKEY!=='cx'?'si vienes de un embalse afectado (por ejemplo, Mequinenza)':'Mequinenza está afectado'}. Antes de llevar la barca a otro embalse, <b>limpia, desinfecta y seca</b> casco, motor, vivero, achique y transductor: es obligatorio y evita extender la plaga.<br>
  <span class="hint">Es un recordatorio: las normas cambian, consulta siempre la versión vigente.</span></div>`);

// ===================================================================================================
// arranque
// ===================================================================================================
(async()=>{
  await cargaNiveles(); pintaRitmo(); if (riOn.checked) pintaRi();
  await cargaWx3(); pintaRitmo(); pintaNiebla();
  pintaClima();
})();
let hPrev=H; setInterval(()=>{ if (H!==hPrev){ hPrev=H; if (riOn.checked) pintaRi(); if (smOn.checked) pintaSombra(); } }, 2500);
setInterval(async()=>{ await cargaWx3(); pintaNiebla(); }, 30*60e3);
window.btDebug3 = {cargaWx3, imagenSat, guardaSat, pintaNiebla, serie, ritmo, cotaEn, contextoAgua, contextoHtml, horasSol, cargaDEM, cargaGrid, geodesia, parseSL, nivelSatelite, nieblas, clima, contextoCaptura, estCercana, DEM, GR, get SONDAS(){ return SONDAS; }, pintaRi, pintaSombra};
})();
