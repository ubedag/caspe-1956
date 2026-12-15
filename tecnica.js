/* Bass Tracking · cómo pescar cada sitio: técnica, señuelo, color, peso y recogida.
   Criterio de pesca del black bass en embalses españoles según la época, el tipo de sitio (punta, veril, casa, cola…),
   la profundidad, la luz, el viento, la presión y lo que te ha funcionado a ti (tus capturas).
   Lo usan «Dónde pescar hoy» (extras2) y las zonas por temperatura (extras4): window.btTecnica.para(sitio, opciones). */
(function(){
'use strict';
const JD = STKEY==='jd';
const D2 = () => window.btDebug2 || {};
const S = (k,d) => store.get(STKEY+k, d);
const E = s => esc(String(s));

// ---------------------------------------------------------------------------------------------------
// Técnica principal y alternativa por época y tipo de sitio.
//   t: técnica · s: señuelo concreto · r: cómo moverlo
// ---------------------------------------------------------------------------------------------------
const FONDO_LENTO = {t:'Jig de fútbol', s:'jig de fútbol con trailer de cangrejo', r:'arrástralo por el fondo muy despacio, con paradas largas; la picada es un peso'};
const DROP = {t:'Drop shot', s:'vinilo fino de 3" (gusano o pececillo)', r:'en vertical sobre el pez que marque la sonda; agita la puntera sin mover el plomo'};
const BLADE = {t:'Blade bait', s:'blade bait o cuchara de jigging', r:'tirones cortos de 30-40 cm desde el fondo y déjalo caer con el hilo tenso'};
const JERK = {t:'Jerkbait suspending', s:'jerkbait suspending de 10-11 cm', r:'dos tirones secos y paradas de 5-20 s (más largas cuanto más fría esté el agua)'};
const NED = {t:'Ned rig', s:'ned rig con vinilo de 2,5-3"', r:'arrástralo y déjalo quieto; pequeños saltos sobre el fondo'};
const JIG = {t:'Jig', s:'jig de faldilla con trailer de cangrejo', r:'pegado a la estructura: déjalo caer, sacude y arrástralo poco a poco'};
const TEXAS = {t:'Texas', s:'texas con criatura o cangrejo de vinilo', r:'déjalo caer junto a la piedra o la pared y sube la caña en saltos cortos'};
const TEXAS_LIG = {t:'Texas sin plomo', s:'texas sin plomo o con plomo de 1,8 g, vinilo de criatura', r:'lánzalo pasado el sitio y tráelo hasta él; deja que caiga despacio y no lo muevas mucho'};
const WACKY = {t:'Wacky / neko', s:'senko de 5" en wacky o neko', r:'caída lenta junto a la estructura; recoge el hilo flojo y deja que planee'};
const CRANK_M = {t:'Crankbait', s:'crankbait de paleta media', r:'que toque piedra y rebote; al chocar, una parada de un segundo'};
const CRANK_P = {t:'Crankbait profundo', s:'crankbait de paleta larga', r:'lánzalo largo y tráelo rozando el veril de lo somero a lo hondo'};
const LIPLESS = {t:'Lipless', s:'lipless (vibración sin paleta) de 14-21 g', r:'déjalo tocar fondo y arráncalo con un tirón; recoge a media agua'};
const SPINNER = {t:'Spinnerbait', s:'spinnerbait de doble cucharilla (willow)', r:'recogida constante pasando junto a la estructura; con viento, por la orilla batida'};
const CHATTER = {t:'Chatterbait', s:'chatterbait con trailer de pececillo', r:'recogida media con algún tirón; que roce el matorral o la piedra'};
const SWIM = {t:'Swimbait', s:'swimbait de 10-13 cm (cabeza plomada o articulado)', r:'recogida lenta y constante a media agua, por donde se vea pasto'};
const SUPERFICIE = {t:'Superficie', s:'stickbait (paseante) o popper', r:'al amanecer y al anochecer: walking the dog con paradas; si sale y falla, insiste'};
const RANA = {t:'Rana', s:'rana hueca', r:'sobre el matorral o la vegetación; espera a que hunda la rana antes de clavar'};
const CAROLINA = {t:'Carolina', s:'carolina con lagarto o gusano de 6"', r:'arrástralo despacio por el veril y las lomas; nota el plomo pasar de duro a blando'};
const UNDERSPIN = {t:'Underspin', s:'cabeza underspin con pececillo de vinilo', r:'cuenta hasta la profundidad del pez y recoge lento y constante'};

const T = {
  'Invierno': {veril:[FONDO_LENTO,DROP], loma:[DROP,FONDO_LENTO], punta:[FONDO_LENTO,BLADE], casa:[JIG,DROP], cola:[BLADE,JERK], vegetacion:[JIG,DROP], otro:[DROP,BLADE]},
  'Final del invierno': {veril:[JERK,JIG], loma:[DROP,NED], punta:[JERK,JIG], casa:[JIG,NED], cola:[JERK,LIPLESS], vegetacion:[JIG,JERK], otro:[NED,DROP]},
  'Pre-freza': {veril:[CRANK_M,JIG], loma:[CRANK_M,CAROLINA], punta:[JERK,CRANK_M], casa:[JIG,TEXAS], cola:[LIPLESS,CHATTER], vegetacion:[CHATTER,LIPLESS], otro:[JERK,JIG]},
  'Freza': {veril:[TEXAS,NED], loma:[NED,TEXAS], punta:[WACKY,TEXAS_LIG], casa:[TEXAS_LIG,WACKY], cola:[TEXAS_LIG,WACKY], vegetacion:[WACKY,TEXAS_LIG], otro:[WACKY,NED]},
  'Post-freza / principio de verano': {veril:[WACKY,DROP], loma:[CAROLINA,DROP], punta:[SUPERFICIE,WACKY], casa:[SUPERFICIE,TEXAS], cola:[SUPERFICIE,SWIM], vegetacion:[RANA,WACKY], otro:[WACKY,SUPERFICIE]},
  'Verano': {veril:[DROP,CRANK_P], loma:[CAROLINA,DROP], punta:[CRANK_P,DROP], casa:[TEXAS,WACKY], cola:[SUPERFICIE,SPINNER], vegetacion:[RANA,TEXAS], otro:[DROP,UNDERSPIN]},
  'Principio de otoño': {veril:[CRANK_M,UNDERSPIN], loma:[CRANK_P,CAROLINA], punta:[SUPERFICIE,CRANK_M], casa:[CHATTER,TEXAS], cola:[SPINNER,SUPERFICIE], vegetacion:[CHATTER,SPINNER], otro:[SWIM,SUPERFICIE]},
  'Otoño': {veril:[LIPLESS,CRANK_M], loma:[CRANK_P,UNDERSPIN], punta:[CRANK_M,SWIM], casa:[CHATTER,JIG], cola:[SPINNER,LIPLESS], vegetacion:[CHATTER,SPINNER], otro:[SWIM,LIPLESS]},
  'Otoño tardío': {veril:[JERK,BLADE], loma:[DROP,BLADE], punta:[LIPLESS,JERK], casa:[JIG,JERK], cola:[LIPLESS,JERK], vegetacion:[JIG,LIPLESS], otro:[BLADE,DROP]},
};

// ---------------------------------------------------------------------------------------------------
// Ajustes del momento: luz, viento, presión
// ---------------------------------------------------------------------------------------------------
const REACCION = new Set(['Spinnerbait','Chatterbait','Lipless','Crankbait','Crankbait profundo','Swimbait','Superficie','Jerkbait suspending','Underspin']);
const FINESSE = new Set(['Drop shot','Ned rig','Wacky / neko','Texas sin plomo']);
function momento(){
  const wx = S('wx2', null), d2 = D2();
  const w = (typeof d2.vientoAhora==='function') ? d2.vientoAhora(wx) : null;
  let solAlt = 30; try{ const c=map.getCenter(); solAlt = d2.solAz ? d2.solAz(new Date(), c.lat, c.lng).alt : 30; }catch(e){}
  // tendencia de la presión en 6 h
  let dp = null;
  try{ const h = (typeof lastWx!=='undefined' && lastWx && lastWx.hourly) || (wx && wx.hourly);
    if (h && h.pressure_msl){ const now=Date.now(); let bi=0, bd=Infinity; h.time.forEach((t,i)=>{ const d=Math.abs(new Date(t).getTime()-now); if (d<bd){ bd=d; bi=i; } });
      if (bd<3*3600e3 && bi>=6) dp = h.pressure_msl[bi]-h.pressure_msl[bi-6]; } }catch(e){}
  return {v: w ? w.v : null, dir: w ? w.dir : null, nub: w ? w.nub : null, solAlt, dp};
}

// peso para el plomo del texas / drop shot o la cabeza del jig, según profundidad y viento
function peso(t, d, v){
  let i = d==null ? 1 : d<3 ? 0 : d<6 ? 1 : d<10 ? 2 : 3; if (v!=null && v>=18) i=Math.min(3,i+1);
  if (/Jig/.test(t)) return ['10 g','14 g','14-18 g','21 g'][i];
  if (/Drop shot|Carolina/.test(t)) return ['5 g','7 g','10 g','14 g'][i];
  if (/Texas sin plomo/.test(t)) return 'sin plomo o 1,8 g';
  if (/Texas/.test(t)) return ['3,5-5 g','7 g','10 g','14 g'][i];
  if (/Ned/.test(t)) return ['2,5 g','3,5 g','5 g','7 g'][i];
  if (/Underspin/.test(t)) return ['5 g','7 g','10 g','14 g'][i];
  if (/Blade/.test(t)) return d!=null && d>8 ? '14-21 g' : '10-14 g';
  if (/Crankbait/.test(t)) return d!=null ? `que baje a ${Math.max(1,Math.round(Math.min(d,7)))} m` : '';
  return '';
}

// color: claridad del agua (la del satélite si la hay; si no, la típica del embalse) y luz
const FRIA = new Set(['Invierno','Final del invierno','Pre-freza','Otoño tardío']);
function color(t, m, fase){
  const tz = S('Turbidez', null), turbia = tz ? tz!=='clara' : !JD;   // la del satélite si la has mirado; si no, Caspe suele estar algo tomada y el Jándula, clara
  const poca = (m.nub!=null && m.nub>=70) || m.solAlt<12 || (m.v!=null && m.v>=15), roja = FRIA.has(fase) ? ', o rojo cangrejo (con el agua fría)' : '';
  if (/Blade/.test(t)) return poca || turbia ? 'dorado o negro' : 'plata o cromo';
  if (/Superficie|Rana/.test(t)) return poca ? 'negro o colores oscuros (más silueta)' : 'hueso o pececillo natural';
  if (REACCION.has(t)) return turbia || poca ? 'chartreuse o blanco' + roja : 'pececillo natural (ayu, shad, ghost)' + roja;
  return turbia || poca ? 'negro-azul o junebug' : 'verde calabaza o watermelon';
}

// lo que te ha funcionado a ti en esta época (mínimo 2 peces con la técnica apuntada)
function tuyo(fase){
  const C = (typeof catches!=='undefined' ? catches : []) || [], m = {};
  C.forEach(c=>{ const tec = c.tec || c.lure; if (!tec) return; const f = c.ctx && c.ctx.fase; if (f && f!==fase) return;
    const k = tec + (c.color ? ' · ' + c.color : ''); m[k] = (m[k]||0) + (c.n||1); });
  const top = Object.entries(m).sort((a,b)=>b[1]-a[1])[0];
  return top && top[1]>=2 ? {txt: top[0], n: top[1]} : null;
}

// tipo de sitio a partir de una zona por temperatura (extras4)
function tipoZona(z){
  if (z.pend!=null && z.pend>0.45) return 'veril';
  if (z.d!=null && z.d<3 && (z.abrigo||0)>0.4) return 'cola';
  if ((z.bat||0)>0.3) return 'punta';
  if (z.d!=null && z.d>7) return 'loma';
  return 'veril';
}

/** sitio: {tipo, prof} · o: {fase, hoy:true/false (aplica luz, viento y presión de ahora)} */
function para(sitio, o){
  o = o || {};
  const fase = o.fase || (D2().estacion && D2().tempAgua ? D2().estacion(D2().tempAgua(S('wx2',null)).t, D2().tempAgua(S('wx2',null)).tend).f : 'Otoño');
  const tipo = T[fase] && T[fase][sitio.tipo] ? sitio.tipo : 'otro';
  let [a, b] = (T[fase] || T['Otoño'])[tipo];
  const d = sitio.prof, m = o.hoy===false ? {v:null, nub:null, solAlt:30, dp:null} : momento(), notas = [];
  if (o.hoy!==false){
    // poca luz o viento: el pez sale a comer y caza por reacción
    const noche = m.solAlt<-6;
    const activo = !noche && (m.solAlt<12) || (m.nub!=null && m.nub>=70) || (m.v!=null && m.v>=12) || (m.dp!=null && m.dp<-1.5);
    // día de sol y calma, o tras un frente (presión subiendo fuerte): lento y fino
    const parado = (m.dp!=null && m.dp>2.5) || (m.solAlt>35 && (m.nub==null || m.nub<25) && (m.v==null || m.v<6));
    if (noche){ if (a===SUPERFICIE || REACCION.has(a.t) && !/Spinnerbait|Chatterbait/.test(a.t)) [a, b] = REACCION.has(b.t) && !/Spinnerbait|Chatterbait/.test(b.t) ? [JIG, a] : [b, a];
      notas.push(FRIA.has(fase) ? 'de noche y con el agua fría el pez apenas come: mejor en las horas centrales del día' : 'de noche: colores oscuros, recogida lenta y que haga ruido o vibre'); }
    else if (activo && !REACCION.has(a.t) && REACCION.has(b.t)) [a, b] = [b, a];
    if (parado && REACCION.has(a.t) && !REACCION.has(b.t)) [a, b] = [b, a];
    if (a===SUPERFICIE && m.solAlt>20 && !(m.nub>=70)) [a, b] = [b, a];   // superficie solo con poca luz
    if (m.dp!=null && m.dp<-1.5) notas.push('la presión baja: el pez suele estar activo');
    if (m.dp!=null && m.dp>2.5) notas.push('tras el frente (presión subiendo): más lento y más fino de lo normal');
    if (m.v!=null && m.v>=15) notas.push(`con ${Math.round(m.v)} km/h de viento, ponte a sotavento y lanza a favor; sube el peso`);
    else if (parado) notas.push('día de sol y calma: lanza largo, pegado a la sombra y a la estructura');
  }
  const p = peso(a.t, d, m.v), col = color(a.t, m, fase), mio = tuyo(fase);
  const linea = `🎣 <b>${E(a.t)}</b>${p?` (${E(p)})`:''} · color ${E(col)} · si no pica: ${E(b.t)}`;
  const det = `🎣 <b>Cómo pescarlo:</b> ${E(a.s)}${p?`, ${E(p)}`:''}: ${E(a.r)}. Color: ${E(col)}.`
    + `<br>↪️ Si no pica: ${E(b.s)}${peso(b.t,d,m.v)?`, ${E(peso(b.t,d,m.v))}`:''}: ${E(b.r)}.`
    + (notas.length ? `<br>💡 ${E(notas.join('; '))}.` : '')
    + (mio ? `<br>⭐ A ti te ha funcionado en esta época: <b>${E(mio.txt)}</b> (${mio.n} peces).` : '')
    + (fase==='Freza' ? '<br>🥚 Si ves un nido, pesca y suelta en el acto: el macho lo defiende.' : '');
  return {linea, det, principal:a.t, alternativa:b.t, color:col, peso:p, fase, tipo};
}
window.btTecnica = {para, tipoZona, T};
})();
