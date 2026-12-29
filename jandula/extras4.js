/* Bass Tracking · extras 4: mapa del agua más caliente y más fría, y zonas recomendadas para pescar según la época.
   Modelo físico sencillo sobre el relieve del IGN y el fondo: poca profundidad + horas de sol (con la sombra de las
   montañas) + abrigo (reculas y calas cerradas) + viento (deriva del agua de superficie hacia la orilla batida y
   afloramiento de agua fría en la orilla de la que sale el viento). La temperatura del centro del embalse es la de
   «Agua y estación» (extras2), y la preferencia térmica de cada fase es la del experto en black bass.
   Se apoya en extras2.js (window.btDebug2) y extras3.js (window.btDebug3). */
(function(){
'use strict';
const $ = id => document.getElementById(id);
const S = (k,d) => store.get(STKEY+k, d), SS = (k,v) => store.set(STKEY+k, v);
const n1 = v => (Math.round(v*10)/10).toFixed(1).replace('.',',');
const n0 = v => String(Math.round(v));
const sg = v => (v>=0?'+':'−')+n1(Math.abs(v));
const D2 = () => window.btDebug2 || {}, D3 = () => window.btDebug3 || {};
const DIRS = ['N','NE','E','SE','S','SO','O','NO'], dir8 = b => DIRS[Math.round(((b%360)+360)%360/45)%8];
const MESES = ['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre'];
const t2ll = (x,y,z) => { const n=2**z; return [Math.atan(Math.sinh(Math.PI*(1-2*y/n)))*180/Math.PI, x/n*360-180]; };
const ll2t = (la,lo,z) => { const n=2**z; return [(lo+180)/360*n, (1-Math.asinh(Math.tan(la*Math.PI/180))/Math.PI)/2*n]; };
const pausa = () => new Promise(r=>setTimeout(r,0));
const clamp = (v,a,b) => Math.max(a,Math.min(b,v));

// ---------------------------------------------------------------------------------------------------
// Preferencia térmica de cada fase (criterio de pesca del black bass):
//  +1 busca el agua más caliente · −1 busca la más fresca · 0 indiferente.
//  extra: qué más pesa en esa fase (abrigo, orilla batida, sombra, cercanía a la orilla).
// ---------------------------------------------------------------------------------------------------
const JD = STKEY!=='cx';   // Jándula y Torre de Abraham: agua más cálida en verano
const FASES = {   // pref · orilla · abrigo · batida (orilla que recibe el viento) · afl (afloramiento) · sombra · pend (caídas)
  'Invierno':                        {pref: 1.0, orilla:0.2, abrigo:0.2, batida:0,    afl:0,    sombra:0,   pend:0.8,  txt:'el pez está parado en caídas hondas: lo poco que se mueve, lo hace junto al agua que más calienta el sol a mediodía.'},
  'Final del invierno':              {pref: 1.0, orilla:0.4, abrigo:0.5, batida:-0.2, afl:0,    sombra:0,   pend:0.6,  txt:'en los días de sol el pez sube a las primeras caídas junto al agua más caliente: orillas que miran al sur, al abrigo del viento y con el sol de la tarde.'},
  'Pre-freza':                       {pref: 1.0, orilla:0.6, abrigo:0.7, batida:-0.2, afl:0,    sombra:0,   pend:0.3,  txt:'el agua que antes se calienta (reculas y calas abrigadas al sol) es donde se juntan las hembras antes de frezar.'},
  'Freza':                           {pref: 0.9, orilla:0.8, abrigo:1.0, batida:-0.8, afl:-0.3, sombra:0,   pend:-0.4, txt:'nidos en lo somero, abrigado y caliente, con fondo duro y poca pendiente; fuera del oleaje.'},
  'Post-freza / principio de verano':{pref: 0.1, orilla:0.5, abrigo:0.3, batida:0.5,  afl:0,    sombra:0.2, pend:0.4,  txt:'el pez sale a la primera caída junto a las zonas de freza y empieza a seguir al pasto a las orillas con viento.'},
  'Verano':                          {pref: JD?-0.5:-0.3, orilla:0.3, abrigo:0, batida:0.6, afl:-0.3, sombra:0.8, pend:0.5, txt:'busca sombra y agua movida y con oxígeno (puntas y orillas con viento), por encima de la termoclina; solo huye del agua de más de 27-28 °C.'},
  'Principio de otoño':              {pref: 0,   orilla:0.6, abrigo:0.5, batida:0.8,  afl:0,    sombra:0,   pend:0.2,  txt:'el pasto entra en reculas y colas y el black bass detrás; las orillas batidas por el viento son las mejores.'},
  'Otoño':                           {pref: 0,   orilla:0.6, abrigo:0.6, batida:0.7,  afl:0,    sombra:0,   pend:0.2,  txt:'el pez persigue al pasto por colas, reculas y orillas con viento.'},
  'Otoño tardío':                    {pref: 0.7, orilla:0.4, abrigo:0.3, batida:0.2,  afl:0,    sombra:0,   pend:0.6,  txt:'el agua se enfría deprisa: busca las caídas junto al agua que mejor conserva el calor (la que da el sol de la tarde, al abrigo).'},
};
const TARDE = {'Final del invierno':1, 'Otoño tardío':1};   // en estas fases cuenta más el sol de la tarde

// ---------------------------------------------------------------------------------------------------
// Panel
// ---------------------------------------------------------------------------------------------------
document.head.insertAdjacentHTML('beforeend', `<style>
.tm4 .row{gap:8px} #tmList .site{cursor:pointer} .leg4{display:flex;align-items:center;gap:6px;font-size:12px;margin:4px 0} .leg4 i{flex:1;height:10px;border-radius:5px}
</style>`);
const sec = document.createElement('div'); sec.className='sec tm4'; sec.dataset.g='sitios';
sec.innerHTML = `<h2>🌡 Agua caliente y fría · zonas para pescar</h2>
  <div class="row"><label style="flex:1"><input type="checkbox" id="tmOn"> Ver en el mapa</label>
    <select id="tmVer"><option value="z">🎯 Zonas recomendadas</option><option value="t">🌡 Agua más caliente / más fría</option></select></div>
  <div class="row"><span>Época</span><select id="tmMes" style="flex:1"><option value="hoy">Hoy (con el agua y el viento de hoy)</option>${MESES.map((m,i)=>`<option value="${i}">Mediados de ${m} (lo normal)</option>`).join('')}</select></div>
  <div id="tmLeg"></div>
  <div id="tmInfo" class="c3">Calculando…</div>
  <div id="tmList"></div>
  <div class="hint">Estimación con el relieve del IGN, el fondo del mapa, el sol de ese día con la sombra de las montañas, el abrigo de cada recula y el viento. No tiene en cuenta la entrada de los ríos, los manantiales ni los desembalses: contrástalo con el termómetro de la sonda.</div>`;
(()=>{ const ref = $('hoy2') && $('hoy2').closest('.sec'); const side=$('side');
  if (ref && ref.nextSibling) side.insertBefore(sec, ref.nextSibling); else side.appendChild(sec); })();
const tmOn=$('tmOn'), tmVer=$('tmVer'), tmMes=$('tmMes');
tmOn.checked = S('TmOn', false); tmVer.value = S('TmVer','z');

// ---------------------------------------------------------------------------------------------------
// Cálculo
// ---------------------------------------------------------------------------------------------------
const CACHE = {}, SOLC = {}; let HOY = null, ULT = null;
function vientoDe(hoy, m){
  if (hoy){ const j=S('wx2',null), hr=j&&j.hourly;
    if (hr && hr.time){ const now=Date.now(); let bi=-1, bd=Infinity; hr.time.forEach((t,i)=>{ const d=Math.abs(new Date(t).getTime()-now); if(d<bd){bd=d;bi=i;} });
      // el agua «recuerda» el viento de las últimas horas: media vectorial de las 6 h anteriores
      if (bi>=0 && bd<3*3600e3){ let sx=0, sy=0, v=0, n=0; for (let i=Math.max(0,bi-6); i<=bi; i++){ const d=hr.wind_direction_10m[i], s=hr.wind_speed_10m[i]; if (d==null||s==null) continue; sx+=s*Math.sin(d*Math.PI/180); sy+=s*Math.cos(d*Math.PI/180); v+=s; n++; }
        if (n){ return {dir:(Math.atan2(sx,sy)*180/Math.PI+360)%360, v:v/n, peso:1, fuente:'de las últimas horas'}; } } } }
  const c=S('clima',null), o=c&&c.M&&c.M[m];
  if (o && o.n){ const mx=Math.max(...o.sect), s=o.sect.indexOf(mx); return {dir:s*45, v:0.6*o.v/o.n, peso:mx/o.n, fuente:'típico del mes'}; }
  return null;
}
// comprueba un punto con el mapa del fondo de más detalle: lo mueve hasta 40 m al agua de la profundidad buscada; null si allí no hay agua de verdad
async function fino(ll, h, franja){
  const cv=(window.btDebug||{}).cotaVaso; if (!cv) return {ll};
  const kx=111320*Math.cos(ll[0]*Math.PI/180), mueve=(p,r,b)=>[p[0]+r*Math.cos(b)/111320, p[1]+r*Math.sin(b)/kx];
  const hondo=async p=>{ const c=await cv(p); return c===null ? undefined : c.tierra ? 0 : h-c.z; };
  let otro=null;
  for (const r of [0,10,20,30,40]) for (let k=0;k<(r?8:1);k++){ const p=mueve(ll,r,k*Math.PI/4), d=await hondo(p); if (d===undefined) return {ll}; if (d<1) continue;
    const enFranja = d>=franja[0]-0.5 && d<=franja[1]+0.5; if (!enFranja && otro) continue;
    let agua=true; for (let j=0;j<4&&agua;j++) if (!((await hondo(mueve(p,10,j*Math.PI/2)))>0.8)) agua=false;
    if (!agua) continue; if (enFranja) return {ll:p, d}; otro={ll:p, d}; }
  return otro && otro.d>=franja[0]*0.5 && otro.d<=franja[1]*1.5 ? otro : null;
}
async function calcula(sel){
  const hoy = sel==='hoy', ahora=new Date(), m = hoy ? ahora.getMonth() : +sel;
  const dia = hoy ? ahora : new Date(ahora.getFullYear(), m, 15, 12);
  const h = H!==null ? H : CV.L;
  // agua del centro del embalse y fase del black bass
  let t, tend;
  if (hoy && D2().tempAgua){ const ta=D2().tempAgua(S('wx2',null)); t=ta.t; tend=ta.tend; }
  else { const N=D2().NORMAL||[9,9,11,14,18,22,25,26,24,20,16,12]; t=N[m]; tend=(N[(m+1)%12]-N[(m+11)%12])/2/4.3; }
  let EST = D2().estacion ? D2().estacion(t, tend, m) : {f:'Otoño', d:[2,6]};
  if (hoy && window.btAgua) EST={...EST, d:btAgua.franja(EST,t)};   // hoy: con la claridad que se ha visto en el agua
  const turbio = !!(hoy && window.btTecnica && btTecnica.ahora().tur>0.6);
  const vt = vientoDe(hoy, m);
  const tarde = !!TARDE[EST.f];
  const key = `${h.toFixed(1)}|${diaLocal(dia)}|${n1(t)}|${EST.f}|${EST.d.join('-')}|${vt?Math.round(vt.dir/10)+'/'+Math.round(vt.v):'-'}`;
  if (hoy && HOY && HOY.key===key) return HOY;
  if (CACHE[key]) return CACHE[key];
  await D3().cargaDEM();
  const DEM=D3().DEM, {W,Hh,fz,alt,pm}=DEM, N=W*Hh;
  const idx=[]; const dep=new Float32Array(N).fill(NaN), sup=new Float32Array(N);
  for (let i=0;i<N;i++){ const f=fz[i]; if (f<h){ dep[i]=h-f; idx.push(i); } sup[i] = isNaN(f) ? alt[i] : Math.max(f,h); }
  if (!idx.length) return null;
  const agua = i => i>=0 && !isNaN(dep[i]);
  // 1. sol del día con la sombra del relieve (ponderado por la fuerza del sol; en algunas fases pesa más la tarde)
  const skey=`${h.toFixed(1)}|${diaLocal(dia)}|${tarde}`;
  let sol = SOLC[skey];
  if (!sol){
    sol=new Float32Array(N); let wsum=0;
    const d0=new Date(dia); d0.setHours(0,0,0,0);
    for (let mm=5*60; mm<=22*60; mm+=45){
      const tt=new Date(d0.getTime()+mm*60e3), c=D2().solAz(tt, CEN.lat, CEN.lng); if (c.alt<3) continue;
      const w=Math.sin(c.alt*Math.PI/180)*(tarde && mm>=13*60 && mm<=18*60 ? 1.5 : 1); wsum+=w;
      const r=c.az*Math.PI/180, dx=Math.sin(r), dy=-Math.cos(r), tg=Math.tan(c.alt*Math.PI/180);
      for (let q=0;q<idx.length;q++){ const i=idx[q], x=i%W, y=(i/W)|0; let os=false;
        for (let k=1;k<400;k++){ const xx=Math.round(x+dx*k), yy=Math.round(y+dy*k); if (xx<0||yy<0||xx>=W||yy>=Hh) break;
          const rayo=h+1+k*pm*tg; if (rayo>DEM.max) break; if (sup[yy*W+xx]>rayo){ os=true; break; } }
        if (!os) sol[i]+=w;
        if ((q&8191)===8191) await pausa(); }      // que el móvil no se quede congelado
      await pausa(); }
    for (const i of idx) sol[i] = wsum ? sol[i]/wsum : 0.5;
    for (const k in SOLC) delete SOLC[k]; SOLC[skey]=sol;
  }
  // 2. recorrido sobre el agua en 8 direcciones: sirve para el abrigo y para el viento
  const lim=Math.round(3000/pm);
  const recorre=(x,y,sx,sy)=>{ let k=1; for (;k<lim;k++){ const xx=Math.round(x+sx*k), yy=Math.round(y+sy*k); if (xx<0||yy<0||xx>=W||yy>=Hh||!agua(yy*W+xx)) break; } return k*pm; };
  // abrigo: poco recorrido medio del viento en las 8 direcciones = recula o cala cerrada (en un cañón estrecho, el cauce
  // principal sigue teniendo mucho recorrido a lo largo, así que no cuenta como recula)
  const abrigo=new Float32Array(N), D8=[...Array(8)].map((_,k)=>[Math.sin(k*Math.PI/4), -Math.cos(k*Math.PI/4)]);
  for (let q=0;q<idx.length;q++){ const i=idx[q], x=i%W, y=(i/W)|0; let s_=0; for (const [sx,sy] of D8) s_+=Math.min(1500, recorre(x,y,sx,sy));
    abrigo[i]=clamp(1-(s_/8-100)/300,0,1); if ((q&16383)===16383) await pausa(); }
  await pausa();
  // 3. distancia a la orilla (chaflán 3-4)
  const DS=new Float32Array(N); for (let i=0;i<N;i++) DS[i]=agua(i)?1e9:0;
  for (let y=0;y<Hh;y++) for (let x=0;x<W;x++){ const i=y*W+x; if (!DS[i]) continue; let v=DS[i];
    if (x>0) v=Math.min(v,DS[i-1]+3); if (y>0){ v=Math.min(v,DS[i-W]+3); if (x>0) v=Math.min(v,DS[i-W-1]+4); if (x<W-1) v=Math.min(v,DS[i-W+1]+4); } DS[i]=v; }
  for (let y=Hh-1;y>=0;y--) for (let x=W-1;x>=0;x--){ const i=y*W+x; if (!DS[i]) continue; let v=DS[i];
    if (x<W-1) v=Math.min(v,DS[i+1]+3); if (y<Hh-1){ v=Math.min(v,DS[i+W]+3); if (x<W-1) v=Math.min(v,DS[i+W+1]+4); if (x>0) v=Math.min(v,DS[i+W-1]+4); } DS[i]=v; }
  // 4. pendiente del fondo (caídas)
  const pend=new Float32Array(N);
  for (const i of idx){ const x=i%W, a=x<W-1?fz[i+1]:NaN, b=x>0?fz[i-1]:NaN, c=fz[i+W], d=fz[i-W];
    if (isNaN(a)||isNaN(b)||isNaN(c)||isNaN(d)) continue; const g=Math.hypot((a-b)/(2*pm),(c-d)/(2*pm)); pend[i]=clamp(Math.atan(g)*180/Math.PI/30,0,1); }
  await pausa();
  // 5. viento: orilla que recibe el viento (batida) y orilla de la que sale (afloramiento de agua de fondo)
  const bat=new Float32Array(N), afl=new Float32Array(N);
  if (vt && vt.v>=8){
    const r=vt.dir*Math.PI/180, ux=Math.sin(r), uy=-Math.cos(r);
    const fuerza=clamp(vt.v/25,0,1)*clamp(vt.peso,0,1);
    for (const i of idx){ const x=i%W, y=(i/W)|0, atras=recorre(x,y,ux,uy), delante=recorre(x,y,-ux,-uy);
      if (atras>700 && delante<250) bat[i]=fuerza*clamp((atras-700)/1500+0.4,0,1)*(1-delante/250);
      if (atras<250 && delante>700) afl[i]=fuerza*(1-atras/250); }
  }
  // 6. diferencia de temperatura de superficie con el centro del embalse (°C)
  //    dTb: por profundidad, sol y abrigo · dT: además, lo que mueve el viento con el agua estratificada
  const verano=t>=25, frio=t<11, calienta=tend>0.15, enfria=tend<-0.15;
  const estrat = t>=16 && ((m>=4 && m<=8) || (!enfria && t>=18) || (enfria && t>=19));
  const dT=new Float32Array(N).fill(NaN), dTb=new Float32Array(N).fill(NaN);
  for (const i of idx){ const d=dep[i], sh=Math.exp(-d/3), en=abrigo[i], sf=sol[i]; let v;
    if (frio)                 v = sh*(0.6+0.4*en)*(2.2*sf-1.2);
    else if (verano)          v = 2.5*sh*(0.3+0.7*sf)*(0.45+0.55*en);
    else if (calienta)        v = 3.5*sh*(0.3+0.7*sf)*(0.45+0.55*en);
    else if (enfria)          v = -2.5*sh*(0.5+0.5*en)*(1-0.6*sf) + 0.6*sh*sf;
    else                      v = 1.2*sh*(sf-0.4)*(0.5+0.5*en);
    dTb[i]=v; dT[i] = estrat ? v + 0.9*bat[i]*(1-0.5*sh) - 1.3*afl[i] : v; }
  // el pez se pone en la caída JUNTO al agua caliente o fresca: media de dTb en ~150 m alrededor
  const Rn=Math.max(2,Math.round(150/pm)), IS=new Float64Array((W+1)*(Hh+1)), IC=new Float64Array((W+1)*(Hh+1));
  for (let y=0;y<Hh;y++){ let s1=0, c1=0; for (let x=0;x<W;x++){ const i=y*W+x, v=dTb[i]; if (!isNaN(v)){ s1+=v; c1++; }
    const k=(y+1)*(W+1)+x+1; IS[k]=IS[k-W-1]+s1; IC[k]=IC[k-W-1]+c1; } }
  const dTn=new Float32Array(N);
  for (const i of idx){ const x=i%W, y=(i/W)|0, x0=Math.max(0,x-Rn), x1=Math.min(W,x+Rn+1), y0=Math.max(0,y-Rn), y1=Math.min(Hh,y+Rn+1);
    const a=y1*(W+1)+x1, b=y0*(W+1)+x1, c=y1*(W+1)+x0, d=y0*(W+1)+x0, n=IC[a]-IC[b]-IC[c]+IC[d];
    dTn[i] = n ? (IS[a]-IS[b]-IS[c]+IS[d])/n : dTb[i]; }
  // 7. puntuación de pesca para la fase (la preferencia térmica usa dTb; el viento va con sus propios pesos)
  const F = FASES[EST.f] || FASES['Otoño'], [d1,d2]=EST.d;
  const pref = F.pref<0 ? F.pref*clamp((t-24)/3,0.3,1) : F.pref;   // en verano solo huye de verdad del agua de más de 27 °C
  const sc=new Float32Array(N).fill(NaN);
  for (const i of idx){ const d=dep[i]; if (d<0.6) continue;
    const fuera = d<d1 ? d1-d : d>d2 ? d-d2 : 0, rel=(d-d1)/Math.max(0.1,d2-d1);
    const dm = fuera ? Math.exp(-fuera/2)*0.85 : 1-0.3*Math.abs(rel-0.5)*2;   // mejor en mitad de la franja
    const ds=DS[i]/3*pm, cerca=Math.exp(-ds/120);
    sc[i] = 1.6*dm + pref*clamp(dTn[i]/1.2,-1.2,1.2) + F.orilla*cerca + F.abrigo*abrigo[i]*cerca
          + F.batida*bat[i] + F.afl*afl[i] + F.sombra*(1-sol[i])*cerca + F.pend*pend[i]
          + (pref>0 ? 0.5*pref*(sol[i]-0.5) : 0); }   // con el agua fría, mejor la orilla a la que le da el sol
  const vals=[]; for (const i of idx) if (!isNaN(sc[i])) vals.push(sc[i]); vals.sort((a,b)=>b-a);
  const umbral = vals.length ? vals[Math.floor(vals.length*0.12)] : Infinity, top = vals.length ? vals[0] : 0;
  const orden=idx.filter(i=>sc[i]>=umbral).sort((a,b)=>sc[b]-sc[a]), zonas=[];
  let intentos=0; for (const i of orden){ if (zonas.length>=6) break; const x=i%W, y=(i/W)|0, ll=t2ll(DEM.x0+(x+0.5)/DEM.T, DEM.y0+(y+0.5)/DEM.T, 13);
    if (dep[i]<1 || (window.btProhibida && btProhibida(ll)) || x<1 || y<1 || x>=W-1 || y>=Hh-1) continue;   // nunca en la orilla ni fuera: al menos 1 m y agua alrededor
    let rodeada=true; for (let a=-1;a<=1&&rodeada;a++) for (let b=-1;b<=1;b++) if (!agua((y+a)*W+x+b)){ rodeada=false; break; }
    if (!rodeada) continue;
    if (zonas.some(z=>distM(z.ll,ll)<800)) continue;
    if (++intentos>80) break;
    const q=await fino(ll, h, EST.d); if (!q || (window.btProhibida && btProhibida(q.ll))) continue;   // el mapa grueso se equivoca junto a los cortados: se confirma con el fino
    zonas.push({i, ll:q.ll, d:q.d!=null?q.d:dep[i], dT:dT[i], dTn:dTn[i], sol:sol[i], abrigo:abrigo[i], bat:bat[i], afl:afl[i], pend:pend[i], ds:DS[i]/3*pm, s:sc[i]}); }
  let mn=0, mx=0; for (const i of idx){ if (dT[i]<mn) mn=dT[i]; if (dT[i]>mx) mx=dT[i]; }
  const R_ = {key, hoy, m, dia, h, t, tend, EST, F, pref, vt, estrat, idx, dep, dT, dTb, dTn, sc, sol, abrigo, bat, afl, pend, umbral, top, zonas, mn, mx, tur:turbio, sinNivel:H===null, ts:Date.now()};
  for (const k in CACHE) delete CACHE[k];
  CACHE[key]=R_; return R_;
}

// ---------------------------------------------------------------------------------------------------
// Pintar
// ---------------------------------------------------------------------------------------------------
const PAL=[[49,54,149],[116,173,209],[255,255,191],[244,109,67],[165,0,38]];
function color(v){ const t=clamp((v+2.5)/5,0,1)*4, i=Math.min(3,Math.floor(t)), f=t-i, a=PAL[i], b=PAL[i+1]; return [a[0]+(b[0]-a[0])*f, a[1]+(b[1]-a[1])*f, a[2]+(b[2]-a[2])*f]; }
let ov=null, ovURL=null; const zLayer=L.layerGroup();
function quita(){ if (ov){ map.removeLayer(ov); ov=null; } if (ovURL){ URL.revokeObjectURL(ovURL); ovURL=null; } map.removeLayer(zLayer); $('tmLeg').innerHTML=''; }
// cómo pescar la zona (tecnica.js): con la luz, el viento y la presión de ahora solo si es la de hoy
function tecZona(R,z){ const TQ=window.btTecnica; if (!TQ) return null; return TQ.para({tipo:TQ.tipoZona(z), prof:z.d, celda:{d:z.d, dT:z.dT, sol:z.sol, abrigo:z.abrigo, bat:z.bat, afl:z.afl, pend:z.pend}}, {fase:R.EST.f, hoy:!!R.hoy, t:R.t+z.dT}); }
function zonaTxt(R,z){
  const out=[`${n1(z.d)} m de fondo`];
  if (Math.abs(z.dT)>=0.4) out.push(`agua ${sg(z.dT)} °C ${z.dT>0?'más caliente':'más fresca'} que el centro`);
  else if (Math.abs(z.dTn)>=0.4) out.push(`junto a agua ${sg(z.dTn)} °C ${z.dTn>0?'más caliente':'más fresca'}`);
  if (z.sol>0.85) out.push('sol todo el día'); else if (z.sol<0.45) out.push('mucha sombra de la montaña');
  if (z.abrigo>0.5) out.push('recula o cala abrigada');
  if (z.pend>0.6) out.push('caída fuerte');
  if (z.bat>0.2) out.push(`orilla batida por el viento del ${dir8(R.vt.dir)}`);
  if (z.afl>0.2) out.push('agua fría que aflora con el viento');
  return out.join(' · ');
}
let pintadas=0;
function pinta(R){
  quita(); if (!R) return;
  const DEM=D3().DEM, {W,Hh}=DEM;
  const cv=document.createElement('canvas'); cv.width=W; cv.height=Hh; const ctx=cv.getContext('2d'), im=ctx.createImageData(W,Hh), p=im.data;
  if (tmVer.value==='t'){
    for (const i of R.idx){ const v=R.dT[i], [r,g,b]=color(v), k=i*4; p[k]=r; p[k+1]=g; p[k+2]=b; p[k+3]=Math.round(150+90*clamp(Math.abs(v)/1.2,0,1)); }
    $('tmLeg').innerHTML = `<div class="leg4"><span>más fría</span><i style="background:linear-gradient(90deg,#313695,#74add1,#ffffbf,#f46d43,#a50026)"></i><span>más caliente</span></div><div class="hint">De −2,5 a +2,5 °C en superficie respecto al centro del embalse (≈ ${n1(R.t)} °C).</div>`;
  } else {
    const rango=Math.max(0.01,R.top-R.umbral);
    const pon=(i,f,al)=>{ const k=i*4; if (p[k+3]>=al) return; p[k]=0; p[k+1]=Math.round(200+55*f); p[k+2]=Math.round(120-80*f); p[k+3]=al; };
    for (const i of R.idx){ const s=R.sc[i]; if (!(s>=R.umbral)) continue; const f=clamp((s-R.umbral)/rango,0,1), x=i%W;
      pon(i,f,Math.round(170+85*f));
      for (const j of [i-1,i+1,i-W,i+W]) if (j>=0 && j<W*Hh && Math.abs((j%W)-x)<=1 && !isNaN(R.dT[j])) pon(j,f,120); }   // un píxel de margen para que se vea en el móvil
    $('tmLeg').innerHTML = `<div class="leg4"><i style="background:linear-gradient(90deg,rgba(0,200,120,.5),#00ff28)"></i><span>mejor</span></div>`;
    zLayer.clearLayers();
    R.zonas.forEach((z,n)=>L.marker(z.ll,{icon:L.divIcon({className:'',html:`<div style="background:#1b5e20;color:#fff;border:2px solid #b9f6ca;border-radius:13px;width:28px;height:26px;line-height:22px;text-align:center;font:bold 13px system-ui;box-shadow:0 0 6px #000">🎯${n+1}</div>`,iconSize:[30,26],iconAnchor:[15,13]}),zIndexOffset:800})
      .bindPopup(()=>`<b>🎯 Zona ${n+1} · ${esc(R.EST.f)}</b><br>${zonaTxt(R,z)}${z.donde?`<br>${esc(z.donde)}`:''}<br>Agua en superficie ≈ ${n1(R.t+z.dT)} °C${(t=>t?'<br>'+t.det:'')(tecZona(R,z))}${z.d<2.5?'<br>⚠️ Profundidad del mapa del fondo: en colas y desembocaduras puede haber menos por el sedimento. Ojo a la hélice.':''}<br>${fmt(z.ll[0],z.ll[1])}<br><button class="atq" onclick="btAtaque&&btAtaque(${z.ll[0].toFixed(6)},${z.ll[1].toFixed(6)},'${window.btTecnica?btTecnica.tipoZona(z):'otro'}')">🎯 Cómo atacarla (dónde parar la barca)</button> <button onclick="btPlanAdd&&btPlanAdd(${z.ll[0].toFixed(6)},${z.ll[1].toFixed(6)},'Zona ${n+1}');this.textContent='✔ En el recorrido'">➕ Al recorrido</button>`).addTo(zLayer));
    zLayer.addTo(map);
  }
  ctx.putImageData(im,0,0);
  const nw=t2ll(DEM.x0,DEM.y0,13), se=t2ll(DEM.x0+DEM.nx,DEM.y0+DEM.ny,13), bb=[[se[0],nw[1]],[nw[0],se[1]]], vez=++pintadas;
  cv.toBlob(b=>{ if (vez!==pintadas || !b) return; if (ov){ map.removeLayer(ov); } if (ovURL) URL.revokeObjectURL(ovURL);
    ovURL=URL.createObjectURL(b); ov=L.imageOverlay(ovURL, bb, {pane:'bt3', opacity:1}).addTo(map); });
}
function textos(R){
  if (!R){ $('tmInfo').textContent='No hay agua con este nivel.'; $('tmList').innerHTML=''; return; }
  const cuando = R.hoy ? 'Hoy' : `A mediados de ${MESES[R.m]}`;
  const calor = R.mx>0.4 ? `lo más caliente llega a ${sg(R.mx)} °C` : '';
  const frio = R.mn<-0.4 ? `lo más frío a ${sg(R.mn)} °C` : '';
  $('tmInfo').innerHTML = `<b>${cuando}: ${esc(R.EST.f)}</b> · agua del centro ≈ ${n1(R.t)} °C${R.tend>0.3?' (subiendo)':R.tend<-0.3?' (bajando)':''}${calor||frio?` · ${[calor,frio].filter(Boolean).join(', ')}`:''}.<br>`
    + `🐟 ${R.pref>0.3?'Busca el agua <b>más caliente</b>':R.pref<-0.3?'Busca el agua <b>más fresca</b>':'La temperatura importa menos que la sombra, el viento y el pasto'}: ${R.F.txt}<br>`
    + `Profundidad que se busca: <b>${R.EST.d.map(v=>String(v).replace('.',',')).join('-')} m</b>. ${R.vt?`Viento ${R.vt.fuente}: del ${dir8(R.vt.dir)}, ≈ ${n0(R.vt.v)} km/h${R.estrat?' (con el agua estratificada, empuja el agua caliente hacia la orilla que lo recibe)':''}.`:'Sin datos de viento.'}`
    + (R.sinNivel ? '<br>⚠️ <b>Pon el % del embalse</b> en 💧 Nivel: ahora se calcula con el embalse lleno.' : '');
  $('tmList').innerHTML = R.zonas.map((z,n)=>`<div class="site" data-z="${n}"><span class="r">${n+1}</span><div>🎯 ${zonaTxt(R,z)}${(t=>t?`<br><span class="tec2">${t.linea}</span>`:'')(tecZona(R,z))}<br><span class="hint" id="tmZ${n}"></span></div></div>`).join('') || '<div class="hint">No hay zonas que encajen con esta época y este nivel.</div>';
  // dónde cae cada zona: tramo del embalse, km desde la presa y si está dentro de una recula
  (async()=>{ for (let n=0;n<R.zonas.length;n++){ const z=R.zonas[n]; try{
      if (!z.donde){ const c=D3().contextoAgua ? await D3().contextoAgua(z.ll[0],z.ll[1]) : null;
        z.donde = c && !c.fuera ? `${c.tramo}, a ${n1(c.km)} km de la presa por el agua${c.recula?` · ${n0(c.recula.dentro)} m dentro de una recula`:''}` : ''; }
      const el=$('tmZ'+n); if (el && ULT===R) el.textContent=z.donde; }catch(e){} } })();   // las ventanas del mapa lo leen al abrirse
}
$('tmList').onclick = e=>{ const d=e.target.closest('[data-z]'); if (!d||!ULT) return; const z=ULT.zonas[+d.dataset.z]; if (!z) return;
  if (!tmOn.checked){ tmOn.checked=true; SS('TmOn',true); } tmVer.value='z'; SS('TmVer','z'); pinta(ULT); closeSheet(); map.setView(z.ll,15); };
let corriendo=null;
const nivelUsado = () => H!==null ? H : CV.L;
async function actualiza(){
  if (corriendo) return corriendo;
  const sel=tmMes.value;
  corriendo=(async()=>{
    try{
      $('tmInfo').textContent = sel==='hoy' ? 'Calculando el sol, el abrigo y el viento de cada rincón…' : `Calculando mediados de ${MESES[+sel]}…`;
      const R=await calcula(sel); ULT=R;
      if (sel==='hoy') HOY=R;
      else if (!HOY || Math.abs(HOY.h-nivelUsado())>0.05 || Date.now()-HOY.ts>3*3600e3 || HOY.sinNivel!==(H===null)) HOY=await calcula('hoy');   // «Dónde pescar hoy» siempre con lo de hoy
      if (D2().pintaSitios) D2().pintaSitios();
      if (tmMes.value===sel){ textos(R); if (tmOn.checked) pinta(R); else quita(); }
    }catch(e){ $('tmInfo').textContent = /relieve|fondo/.test(e&&e.message||'') ? 'No hay datos de relieve o fondo para calcularlo.' : 'No se ha podido calcular ahora: '+((e&&e.message)||'error')+'. Vuelve a intentarlo.'; }
    corriendo=null;
    // repetir si mientras calculaba cambió la época o el nivel
    if (tmMes.value!==sel || (ULT && Math.abs(ULT.h-nivelUsado())>0.05)) actualiza();
  })();
  return corriendo;
}
tmOn.onchange=()=>{ SS('TmOn',tmOn.checked); if (tmOn.checked && ULT) pinta(ULT); else if (!tmOn.checked) quita(); if (!ULT) actualiza(); };
tmVer.onchange=()=>{ SS('TmVer',tmVer.value); if (tmOn.checked && ULT) pinta(ULT); };
tmMes.onchange=actualiza;
// al abrir, cuando cambia el nivel, y cada 3 horas (el sol y el viento de hoy cambian)
setTimeout(actualiza, 5000);
let hUlt=H; setInterval(()=>{ if ((H===null)!==(hUlt===null) || (H!==null && Math.abs(H-hUlt)>0.3)){ hUlt=H; actualiza(); } }, 4000);
setInterval(()=>{ HOY=HOY&&{...HOY, ts:0}; actualiza(); }, 3*3600e3);

// ---------------------------------------------------------------------------------------------------
// Para «Dónde pescar hoy» y para el punto tocado
// ---------------------------------------------------------------------------------------------------
function enPunto(R, la, lo){
  if (!R) return null; const DEM=D3().DEM; if (!DEM || !DEM.W) return null;
  const [fx,fy]=ll2t(la,lo,13), x=Math.floor((fx-DEM.x0)*DEM.T), y=Math.floor((fy-DEM.y0)*DEM.T);
  for (let r=0;r<3;r++) for (let dy=-r;dy<=r;dy++) for (let dx=-r;dx<=r;dx++){ const xx=x+dx, yy=y+dy; if (xx<0||yy<0||xx>=DEM.W||yy>=DEM.Hh) continue;
    const i=yy*DEM.W+xx; if (!isNaN(R.dT[i])) return {i, dT:R.dT[i], t:R.t+R.dT[i], sc:R.sc[i], zona:R.sc[i]>=R.umbral}; }
  return null;
}
window.btTermo = {
  at(ll){ const q=enPunto(HOY, ll[0], ll[1]); if (!q) return null;
    const pref=HOY.pref, dTb=HOY.dTn[q.i];
    const p = pref*clamp(dTb/1.2,-1.2,1.2) + (q.zona?0.8:0);
    const txt = (Math.abs(dTb)>=0.7 && pref*dTb>0) ? `agua ${sg(q.dT)} °C` : (q.zona?'zona buena para la época':'');
    return {p, txt, dT:q.dT}; },
  celda(ll){ const R=HOY, q=enPunto(R, ll[0], ll[1]); if (!q) return null; const i=q.i, v=a=>a&&!isNaN(a[i])?a[i]:null;   // variables del sitio para tecnica.js
    return {d:v(R.dep), dT:q.dT, sol:v(R.sol), abrigo:v(R.abrigo), bat:v(R.bat), afl:v(R.afl), pend:v(R.pend)}; },
  get HOY(){ return HOY; }, get ULT(){ return ULT; }, calcula, actualiza, FASES
};
if (typeof showSel==='function'){ const _ss=showSel; showSel=function(ll){ _ss(ll); const inf=$('selInfo'); if (!inf || !HOY) return;
  const q=enPunto(HOY, ll[0], ll[1]); if (!q) return;
  const d=document.createElement('div'); d.id='ctx4'; d.className='hint';
  d.innerHTML = `🌡 Agua en superficie aquí ≈ <b>${n1(q.t)} °C</b> (${Math.abs(q.dT)<0.3?'como el centro del embalse':sg(q.dT)+' °C respecto al centro'})${q.zona?` · 🎯 <b>zona buena hoy</b> (${esc(HOY.EST.f)})`:''}`;
  inf.appendChild(d); }; }
})();
