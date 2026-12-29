/* Bass Tracking · Home «¿Dónde pescar hoy?» — pantalla de inicio que resume lo esencial:
   condiciones (agua, época, nivel, viento), mejor profundidad y las mejores zonas de hoy con
   su técnica, señuelo, color y el porqué, con un botón «Ir» a cada una.
   Es una CAPA OPCIONAL y reversible: con el interruptor «no abrir al empezar» la app arranca
   directa al mapa, exactamente como antes. Se puede reabrir con el botón 🎣 de arriba. */
(function(){
'use strict';
const $ = id => document.getElementById(id);
const E = s => esc(String(s));
const n1 = v => v==null||isNaN(v) ? '—' : (Math.round(v*10)/10).toFixed(1).replace('.',',');
const n0 = v => v==null||isNaN(v) ? '—' : String(Math.round(v));
const OFF = () => store.get(STKEY+'HomeOff', false);
const DIR8 = d => ['N','NE','E','SE','S','SO','O','NO'][Math.round(((d||0)%360)/45)%8];

// ---------- estilos ----------
const css = document.createElement('style');
css.textContent = `#btHome{position:fixed;inset:0;z-index:1200;background:var(--bg,#061018);color:var(--text,#1b2430);
  overflow-y:auto;-webkit-overflow-scrolling:touch;display:none;padding:max(14px,env(safe-area-inset-top)) 16px calc(20px + env(safe-area-inset-bottom))}
#btHome.on{display:block}
#btHome .hWrap{max-width:560px;margin:0 auto}
#btHome h1{font-size:22px;margin:4px 0 2px;display:flex;align-items:center;gap:8px}
#btHome .hSub{color:var(--muted,#9fb2bd);font-size:13px;margin-bottom:12px}
#btHome .hCond{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:14px}
#btHome .hChip{background:var(--panel,#0e2030);border:1px solid var(--border,#1d3545);border-radius:12px;padding:8px 11px;font-size:13px;line-height:1.25;flex:1 1 auto;min-width:46%}
#btHome .hChip b{font-size:15px}
#btHome .hH2{font-size:14px;color:var(--muted,#9fb2bd);text-transform:uppercase;letter-spacing:.04em;margin:16px 0 8px}
#btHome .hZona{background:var(--panel,#0e2030);border:1px solid var(--border,#1d3545);border-radius:14px;padding:12px;margin-bottom:10px}
#btHome .hZtit{display:flex;align-items:center;gap:8px;font-weight:700;margin-bottom:5px}
#btHome .hBadge{background:#1b5e20;color:#fff;border:2px solid #b9f6ca;border-radius:13px;min-width:30px;height:26px;line-height:22px;text-align:center;font:bold 13px system-ui;flex:none}
#btHome .hTec{font-size:14px;line-height:1.4;margin:4px 0}
#btHome .hPor{color:var(--muted,#9fb2bd);font-size:12px;line-height:1.35}
#btHome .hGo{margin-top:8px;width:100%;padding:11px;font-size:15px;border-radius:10px;background:#1a73e8;color:#fff;border:none;font-weight:600}
#btHome .hBtns{position:sticky;bottom:0;background:linear-gradient(transparent,var(--bg,#061018) 22%);padding-top:14px;margin-top:6px}
#btHome .hMapa{width:100%;padding:14px;font-size:16px;border-radius:12px;background:#0f9d58;color:#fff;border:none;font-weight:700}
#btHome .hAlt{display:block;width:100%;background:none;border:none;color:var(--muted,#9fb2bd);font-size:13px;margin-top:10px;padding:6px;text-decoration:underline}
#btHome .hToca{text-align:left;font:inherit;color:inherit;cursor:pointer;border-color:#1a73e8;margin:0;min-height:48px}#btHome .hToca small{opacity:.8}
#btHome .hLoad{color:var(--muted,#9fb2bd);font-size:14px;padding:10px 0}
#btHomeBtn{position:fixed;top:max(10px,env(safe-area-inset-top));right:66px;z-index:620;
  background:rgba(10,20,32,.92);color:#fff;border:1px solid rgba(255,255,255,.5);border-radius:16px;height:32px;padding:0 13px;font:600 13px system-ui;box-shadow:0 1px 6px #0007}`;
document.head.appendChild(css);

// ---------- overlay ----------
const ov = document.createElement('div'); ov.id='btHome'; ov.innerHTML='<div class="hWrap"></div>'; document.body.appendChild(ov);
const wrap = ov.querySelector('.hWrap');
const btn = document.createElement('button'); btn.id='btHomeBtn'; btn.type='button'; btn.textContent='🎣 Hoy'; document.body.appendChild(btn);
btn.onclick = abrir;
try{ L.DomEvent.disableClickPropagation(btn); }catch(e){}

function cerrar(){ ov.classList.remove('on'); }
function abrir(){ try{ render(); }catch(e){ wrap.innerHTML='<p class="hLoad">No se pudo montar la pantalla de hoy. Abre el mapa.</p>'+botones(); } ov.classList.add('on'); ov.scrollTop=0; }

function condiciones(){
  const D=window.btDebug2||{}, wx=store.get(STKEY+'wx2',null);
  let TA=null, EST=null, W=null;
  try{ TA = D.tempAgua && D.tempAgua(wx); }catch(e){}
  try{ EST = TA && D.estacion && D.estacion(TA.t, TA.tend); }catch(e){}
  try{ W = D.vientoAhora && D.vientoAhora(wx); }catch(e){}
  const chips=[];
  const A=window.btAgua, cl=A&&A.claridad(), md=TA&&TA.medida, tc=window.btTecnica&&btTecnica.ahora?btTecnica.ahora().tur:null;
  if (TA) chips.push(`<button type="button" class="hChip hToca" onclick="btAgua.abrir()">💧 Agua ✏️<br><b>${n1(TA.t)} °C</b> ${TA.tend>0.3?'↗':TA.tend<-0.3?'↘':'→'} <small>${md?(md.dias<1?'medida':'según tu medida'):'estimada'}</small></button>`);
  if (A) chips.push(`<button type="button" class="hChip hToca" onclick="btAgua.abrir()">👁 Claridad ✏️<br><b>${cl?E(cl.n):tc>0.6?'Turbia':tc>=0?'Algo tomada':'Clara'}</b> <small>${cl?E(A.cuandoAgua(cl.ts)):'supuesta'}</small></button>`);
  if (EST) chips.push(`<div class="hChip">🗓 Época<br><b>${E(EST.f)}</b></div>`);
  if (typeof H!=='undefined' && H!=null) chips.push(`<div class="hChip">📏 Nivel<br><b>cota ${n1(H)} m</b></div>`);
  else { const p=store.get(STKEY+'Pct',null); chips.push(`<div class="hChip">📏 Nivel<br><b>${p!=null?n0(p)+' %':'ponlo en 💧'}</b></div>`); }
  if (W) chips.push(`<div class="hChip">💨 Viento<br><b>${n0(W.v)} km/h</b> del ${DIR8(W.dir)}${W.nub!=null?` · ${n0(W.nub)}% nubes`:''}</div>`);
  const prof = EST ? `<div class="hChip" style="flex-basis:100%">🎯 Busca hoy a <b>${A?A.fr(A.franja(EST,TA.t)):EST.d.join('-')} m</b></div>` : '';
  return {TA, EST, html:`<div class="hCond">${chips.join('')}${prof}</div>`};
}

function tecZonaHome(R,z){
  const TQ=window.btTecnica; if (!TQ) return null;
  try{ return TQ.para({tipo:TQ.tipoZona(z), prof:z.d, celda:{d:z.d,dT:z.dT,sol:z.sol,abrigo:z.abrigo,bat:z.bat,afl:z.afl,pend:z.pend}}, {fase:R.EST.f, hoy:true, t:R.t+z.dT}); }catch(e){ return null; }
}
function zonaCard(R,z,n){
  const t=tecZonaHome(R,z);
  const linea = t ? t.linea : '';
  const por = t && t.por && t.por.length ? `<div class="hPor">Por qué: ${E(t.por.join(', '))}</div>` : '';
  const agua = `${n1(R.t+z.dT)} °C`;
  return `<div class="hZona"><div class="hZtit"><span class="hBadge">🎯${n+1}</span><span>${n1(z.d)} m · agua ${agua}</span></div>`
    + `<div class="hPor hDonde" data-ll="${z.ll[0]},${z.ll[1]}"></div>`
    + (linea?`<div class="hTec">${linea}</div>`:'<div class="hTec">Abre 🎯 en el mapa para ver la técnica.</div>')
    + por
    + `<button class="hGo" onclick="btHome.ir(${z.ll[0].toFixed(6)},${z.ll[1].toFixed(6)},${n+1},'${(window.btTecnica?btTecnica.tipoZona(z):'otro')}')">🧭 Llévame al punto de la barca</button></div>`;
}

function botones(){
  const alt = OFF()
    ? `<button class="hAlt" onclick="btHome.auto(true)">Abrir esta pantalla al empezar</button>`
    : `<button class="hAlt" onclick="btHome.auto(false)">No abrir esto al empezar (ir directo al mapa, como antes)</button>`;
  return `<div class="hBtns"><button class="hMapa" onclick="btHome.cerrar()">🗺 Ver el mapa</button></div>${alt}`;
}

// Torre de Abraham: normas de navegación de la CH Guadiana (BOE-A-2020-9897)
function avisoMotor(){ if (STKEY!=='ta') return ''; const m=new Date().getMonth(), veda=m>=1&&m<=6;
  return `<div class="hPor" style="border-left:5px solid #c62828;border-radius:6px;padding:8px 10px;margin:8px 0"><b>🚫 ${veda?'Hoy no se puede navegar a motor, tampoco eléctrico (del 1 de febrero al 31 de julio). Solo remo o vela.':'Aquí está prohibido el motor de gasolina o diésel. Solo eléctrico, remo o vela.'}</b> A más de 200 m de la presa y 50 m de las islas.</div>`; }

function render(){
  const emb = porEmb('Caspe · Mequinenza','Jándula','Torre de Abraham');
  const hoy = new Date().toLocaleDateString('es-ES',{weekday:'long', day:'numeric', month:'long'});
  const c = condiciones();
  wrap.innerHTML = `<h1>🎣 ¿Dónde pescar hoy?</h1><div class="hSub">${E(emb)} · ${E(hoy)}</div>${avisoMotor()}${c.html}`
    + `<div class="hH2">🎯 Mejores zonas por el agua y la época</div><div id="hZonas"><p class="hLoad">Calculando las zonas de hoy…</p></div>`
    + `<div class="hH2">⭐ Mejores sitios del experto</div><div id="hSitios"><p class="hLoad">Buscando sitios…</p></div>`
    + botones();
  pintaZonas();
  pintaSitios();
}

async function pintaZonas(){
  const cont = $('hZonas'); if (!cont) return;
  const T=window.btTermo; if (!T){ cont.innerHTML='<p class="hLoad">Abre 🎯 «Sitios de pesca» en el mapa para ver las zonas.</p>'; return; }
  try{
    const vieja = r => !!r && H!==null && (r.sinNivel || Math.abs(r.h-H)>0.3);   // calculadas con otro nivel (p. ej. el embalse lleno, antes de llegar el de hoy): podrían estar en seco
    let R = T.HOY;
    for (let i=0; i<3 && (!R || !R.zonas || !R.zonas.length || vieja(R)); i++){ if (T.actualiza) await Promise.resolve(T.actualiza()); R = T.HOY; }
    if (vieja(R)) return;   // sigue calculando: la pantalla se repinta sola en cuanto termine
    if (!R || !R.zonas || !R.zonas.length){ cont.innerHTML='<p class="hLoad">Aún no hay zonas (falta el nivel del embalse o el mapa del fondo). Ponlo en 💧 y vuelve a abrir.</p>'; return; }
    cont.innerHTML = R.zonas.slice(0,3).map((z,i)=>zonaCard(R,z,i)).join(''); donde();
  }catch(e){ cont.innerHTML='<p class="hLoad">No se pudieron calcular las zonas ahora mismo. Prueba desde 🎯 en el mapa.</p>'; }
}

function sitioCard(s,n){
  const linea = s.tec ? s.tec.linea : '';
  const why = s.why && s.why.length ? `<div class="hPor">${E(s.why.join(' · '))}</div>` : '';
  return `<div class="hZona"><div class="hZtit"><span class="hBadge" style="background:#00897b;border-color:#fff">⭐${n+1}</span><span>${E((s.ico||'')+' '+(s.nom||'Sitio'))}</span></div>`
    + why + `<div class="hPor hDonde" data-ll="${s.ll[0]},${s.ll[1]}"></div>`
    + (linea?`<div class="hTec">${linea}</div>`:'')
    + `<button class="hGo" onclick="btHome.ir(${s.ll[0].toFixed(6)},${s.ll[1].toFixed(6)},'${E((s.nom||'Sitio')).replace(/'/g,'')}','${s.tipo||'otro'}')">🧭 Llévame al punto de la barca</button></div>`;
}
async function pintaSitios(){
  const cont = $('hSitios'); if (!cont) return;
  const D=window.btDebug2; if (!D || !D.SITIOS){ cont.innerHTML='<p class="hLoad">Abre 🎯 «Sitios de pesca» en el mapa.</p>'; return; }
  try{
    let S = D.SITIOS();
    if (!S || !S.length){ if (D.pintaSitios) try{ D.pintaSitios(); }catch(e){} await new Promise(r=>setTimeout(r,700)); S = D.SITIOS(); }
    if (!S || !S.length){ cont.innerHTML='<p class="hLoad">Aún no hay sitios (falta el nivel o el mapa del fondo). Ponlo en 💧 y vuelve a abrir.</p>'; return; }
    cont.innerHTML = S.slice(0,3).map((s,i)=>sitioCard(s,i)).join(''); donde();
  }catch(e){ cont.innerHTML='<p class="hLoad">No se pudieron calcular los sitios ahora mismo. Prueba desde 🎯 en el mapa.</p>'; }
}

// dónde cae cada sitio: tramo, km desde la presa y distancia desde el barco
const DON={};
async function donde(){
  for (const el of wrap.querySelectorAll('.hDonde')){ const k=el.dataset.ll, ll=k.split(',').map(Number);
    try{ if (DON[k]==null){ const D=window.btDebug3, c=D&&D.contextoAgua ? await D.contextoAgua(ll[0],ll[1]) : null; DON[k]= c && !c.fuera ? `${c.tramo}, a ${n1(c.km)} km de la presa por el agua${c.recula?' · dentro de una recula':''}` : ''; } }catch(e){}
    const d = (typeof lastFix!=='undefined' && lastFix) ? distM(lastFix,ll) : null;
    el.textContent = [DON[k] ? '📍 '+DON[k] : '', d!=null ? `a ${d<1000?Math.round(d/10)*10+' m':n1(d/1000)+' km'} de ti en línea recta` : ''].filter(Boolean).join(' · '); }
}
// lo que se ve depende del nivel, la previsión y los sitios, que pueden llegar con la pantalla ya abierta: se repinta sin mover la vista
const firma = ()=>{ const T=window.btTermo, D=window.btDebug2, w=store.get(STKEY+'wx2',null), S=D&&D.SITIOS?D.SITIOS():[];
  return [typeof H!=='undefined'&&H!=null?H.toFixed(1):'-', T&&T.HOY?T.HOY.key:'-', S.slice(0,3).map(s=>s.ll.join()).join('|'), w?w._t||w._hecha:'-', typeof lastFix!=='undefined'&&lastFix?1:0, JSON.stringify([store.get(STKEY+'AguaMed',0),store.get(STKEY+'AguaClar',0)])].join('#'); };
let ultima=''; setInterval(()=>{ if (!ov.classList.contains('on')) return; const f=firma(); if (f===ultima) return; ultima=f; const y=ov.scrollTop; try{ render(); }catch(e){} ov.scrollTop=y; }, 1500);

window.btHome = {
  abrir, cerrar,
  ir(lat,lon,etq,tipo){ cerrar(); const nombre = typeof etq==='number' ? 'Zona '+etq : (etq||'Destino');
    try{ if (window.btAtaqueIr) btAtaqueIr(lat,lon,tipo); else if (window.goTo) goTo(lat,lon,nombre); else map.setView([lat,lon],16); }catch(e){} },
  auto(on){ store.set(STKEY+'HomeOff', !on); try{ toast && toast(on?'La pantalla de hoy se abrirá al empezar.':'Hecho: la app abrirá directa al mapa. Toca 🎣 arriba para ver «Hoy» cuando quieras.', 6000); }catch(e){} render(); }
};

// ---------- auto-apertura ----------
// si ibas navegando y el móvil cerró la app, se vuelve directo al mapa y a la ruta
if (!OFF() && !store.get(STKEY+'Nav',null)){ setTimeout(()=>{ try{ abrir(); }catch(e){} }, 600); }
})();
