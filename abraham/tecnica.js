/* Bass Tracking · cómo pescar cada sitio: técnica, señuelo, tamaño, color, peso, ritmo y por qué.
   Cada técnica se puntúa en cada sitio con TODAS las variables que tiene la app:
   · época del black bass (fase), temperatura del agua (la del sitio) y si sube o baja;
   · el sitio: tipo (veril, loma, punta, casa, cola, vegetación), profundidad, pendiente, sol o sombra, abrigo,
     si el viento entra (orilla batida) o sale (afloramiento de agua fría);
   · el tiempo: viento y rachas, nubes, hora y altura del sol, niebla, lluvia ahora y de los últimos días,
     presión (frente que llega o que acaba de pasar), bajón de temperatura del aire, luna;
   · el embalse: nivel subiendo o bajando, turbidez (satélite) y el PEZ PASTO de cada embalse
     (Caspe/Mequinenza = alburno pelágico; Jándula y Torre de Abraham = cangrejo rojo y pez sol);
   · lo que te ha funcionado a ti (tus capturas).
   Parte del criterio de un panel de expertos (tabla época × sitio, afinada por escuela japonesa de finesse,
   pro de torneo americano, especialista ibérico de embalse y limnología/meteorología) y las condiciones lo ajustan.
   Lo usan «Dónde pescar hoy» (extras2) y las zonas por temperatura (extras4): window.btTecnica.para(sitio, opciones). */
(function(){
'use strict';
const JD = STKEY!=='cx';   // Jándula y Torre de Abraham: cangrejo rojo y pez sol; Caspe: alburno
const D2 = () => window.btDebug2 || {}, D3 = () => window.btDebug3 || {};
const S = (k,d) => store.get(STKEY+k, d);
const E = s => esc(String(s));
const clamp = (v,a,b) => Math.max(a,Math.min(b,v));
const diaLocal = () => { const d=new Date(); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`; };
const n0 = v => String(Math.round(v)), n1 = v => (Math.round(v*10)/10).toFixed(1).replace('.',',');

// ---------------------------------------------------------------------------------------------------
// Catálogo de técnicas
//   vel: 1 lento · 2 medio · 3 rápido   capa: fondo / media / sup
//   p: profundidad donde mejor trabaja (m)   tq: temperatura del agua en la que rinde (°C)
//   vto: le va el viento (+) o la calma (−)   luz: le va la poca luz (+) o el sol (−)   tur: agua turbia (+) o clara (−)
//   fin: finesse (para peces apáticos)   forr: pez pasto que imita (alburno/cangrejo/mixto)   sit: sitios donde encaja
// ---------------------------------------------------------------------------------------------------
const C = {
  futbol:  {t:'Jig de fútbol', s:'jig de fútbol con trailer de cangrejo', r:'arrástralo por el fondo, con paradas; la picada es un peso', vel:1, capa:'fondo', p:[5,20], tq:[4,30], vto:0, luz:0, tur:0.2, forr:'cangrejo', sit:{veril:1, loma:1, punta:0.6}},
  drop:    {t:'Drop shot', s:'drop shot con vinilo fino de 3" (gusano o pececillo)', r:'en vertical sobre el pez que marque la sonda; agita la puntera sin mover el plomo', vel:1, capa:'fondo', p:[4,20], tq:[4,30], vto:-0.6, luz:-0.3, tur:-0.6, fin:1, forr:'mixto', sit:{veril:1, loma:1, otro:0.7, casa:0.5}},
  blade:   {t:'Blade bait', s:'blade bait o cuchara de jigging', r:'tirones cortos de 30-40 cm desde el fondo y déjalo caer con el hilo tenso', vel:2, capa:'fondo', p:[4,15], tq:[4,13], vto:0.2, luz:0, tur:0.4, forr:'mixto', sit:{veril:0.8, loma:0.8, punta:0.6, otro:0.6}},
  jerk:    {t:'Jerkbait suspending', s:'jerkbait suspending de 10-11 cm', r:'dos tirones secos y paradas', vel:2, capa:'media', p:[1,5], tq:[6,17], vto:0.5, luz:0.2, tur:-0.8, forr:'alburno', sit:{punta:1, veril:0.7, cola:0.5, casa:0.4}},
  ned:     {t:'Ned rig', s:'ned rig con vinilo de 2,5-3"', r:'arrástralo y déjalo quieto; pequeños saltos sobre el fondo', vel:1, capa:'fondo', p:[1,8], tq:[6,30], vto:-0.3, luz:-0.3, tur:-0.3, fin:1, forr:'mixto', sit:{loma:0.8, punta:0.6, casa:0.5, veril:0.4}},
  jig:     {t:'Jig', s:'jig de faldilla con trailer de cangrejo', r:'pegado a la estructura: déjalo caer, sacude y arrástralo poco a poco', vel:1, capa:'fondo', p:[1,10], tq:[6,28], vto:0, luz:-0.2, tur:0.4, forr:'cangrejo', sit:{casa:1, vegetacion:1, veril:0.6, punta:0.5}},
  texas:   {t:'Texas', s:'texas con criatura o cangrejo de vinilo', r:'déjalo caer junto a la piedra o la pared y sube la caña en saltos cortos', vel:1, capa:'fondo', p:[0.5,8], tq:[8,30], vto:0, luz:-0.2, tur:0.2, forr:'cangrejo', sit:{casa:1, vegetacion:1, punta:0.5, cola:0.5}},
  texasL:  {t:'Texas sin plomo', s:'texas sin plomo o con plomo de 1,8 g, vinilo de criatura', r:'lánzalo pasado el sitio y tráelo hasta él; deja que caiga despacio', vel:1, capa:'media', p:[0,3], tq:[14,26], vto:-0.6, luz:-0.3, tur:-0.2, fin:1, forr:'mixto', sit:{cola:1, vegetacion:0.8, casa:0.7}},
  wacky:   {t:'Wacky / neko', s:'senko de 5" en wacky o neko', r:'caída lenta junto a la estructura; recoge el hilo flojo y deja que planee', vel:1, capa:'media', p:[0.5,6], tq:[14,30], vto:-0.5, luz:-0.3, tur:-0.4, fin:1, forr:'mixto', sit:{casa:0.7, vegetacion:0.7, punta:0.5, cola:0.5}},
  crankM:  {t:'Crankbait', s:'crankbait de paleta media', r:'que toque piedra y rebote; al chocar, una parada de un segundo', vel:2, capa:'media', p:[1.5,4.5], tq:[10,26], vto:0.7, luz:0.4, tur:0.6, forr:'mixto', sit:{punta:1, veril:0.7, casa:0.4}},
  crankP:  {t:'Crankbait profundo', s:'crankbait de paleta larga', r:'lánzalo largo y tráelo rozando el veril de lo somero a lo hondo', vel:2, capa:'fondo', p:[4,8], tq:[14,28], vto:0.4, luz:0.2, tur:0.4, forr:'alburno', sit:{veril:1, loma:1, punta:0.7}},
  lipless: {t:'Lipless', s:'lipless (vibración sin paleta)', r:'déjalo tocar fondo y arráncalo con un tirón; recoge a media agua', vel:3, capa:'media', p:[0.5,6], tq:[8,24], vto:0.6, luz:0.3, tur:0.7, forr:'mixto', sit:{cola:1, vegetacion:0.8, punta:0.6}},
  spinner: {t:'Spinnerbait', s:'spinnerbait de doble cucharilla', r:'recogida constante pasando junto a la estructura', vel:2, capa:'media', p:[0,4], tq:[12,28], vto:1, luz:0.8, tur:1, forr:'alburno', sit:{cola:1, vegetacion:1, casa:0.6}},
  chatter: {t:'Chatterbait', s:'chatterbait con trailer de pececillo', r:'recogida media con algún tirón; que roce el matorral o la piedra', vel:2, capa:'media', p:[0,4], tq:[12,28], vto:0.8, luz:0.6, tur:0.9, forr:'mixto', sit:{vegetacion:1, cola:0.8, casa:0.7}},
  swim:    {t:'Swimbait', s:'swimbait de 10-13 cm (cabeza plomada o articulado)', r:'recogida lenta y constante a media agua, por donde se vea pasto', vel:2, capa:'media', p:[1,6], tq:[13,26], vto:0.3, luz:0.5, tur:-0.2, forr:'alburno', sit:{punta:0.8, otro:0.8, veril:0.5}},
  sup:     {t:'Superficie', s:'stickbait (paseante) o popper', r:'walking the dog con paradas; si sale y falla, insiste', vel:2, capa:'sup', p:[0,4], tq:[16,30], vto:-0.7, luz:1.5, tur:-0.2, forr:'alburno', sit:{punta:1, cola:0.8, casa:0.6, vegetacion:0.5}},
  rana:    {t:'Rana', s:'rana hueca', r:'sobre el matorral; espera a que hunda la rana antes de clavar', vel:1, capa:'sup', p:[0,2], tq:[20,32], vto:-0.6, luz:1, tur:0, forr:'mixto', sit:{vegetacion:1.5}},
  carolina:{t:'Carolina', s:'carolina con lagarto o gusano de 6"', r:'arrástralo despacio por el veril y las lomas; nota el plomo pasar de duro a blando', vel:1, capa:'fondo', p:[3,10], tq:[12,30], vto:0.2, luz:-0.2, tur:0.1, forr:'cangrejo', sit:{loma:1, veril:0.7}},
  under:   {t:'Underspin', s:'cabeza underspin con pececillo de vinilo', r:'cuenta hasta la profundidad del pez y recoge lento y constante', vel:2, capa:'media', p:[3,10], tq:[8,24], vto:0.2, luz:0, tur:-0.2, forr:'alburno', sit:{otro:1, veril:0.6, punta:0.5}},
  // --- añadidas por el panel de expertos ---
  fluke:   {t:'Vinilo al alburno (fluke)', s:'fluke o soft-jerk de 10-12 cm, sin plomo o cabeza de 3-5 g', r:'tirones erráticos y caídas, imitando al alburno herido; recoge el hilo flojo', vel:2, capa:'media', p:[0.5,5], tq:[9,27], vto:0.5, luz:0.2, tur:-0.2, forr:'alburno', sit:{punta:1, veril:0.8, cola:0.8, otro:0.8, casa:0.4}},
  spybait: {t:'Spybait', s:'spybait hundido de 6-9 cm (dos hélices)', r:'cuenta hasta la profundidad del pez y recoge muy lento y constante, sin tirones', vel:1, capa:'media', p:[2,9], tq:[7,22], vto:-0.7, luz:-0.5, tur:-0.9, fin:1, forr:'alburno', sit:{veril:1, punta:0.9, loma:0.8, otro:0.8}},
  vertical:{t:'Vertical al banco', s:'minnow/damiki o jig-minnow de 7-10 cm, en vertical sobre la sonda', r:'déjalo caer a la altura del pez que marque la sonda y agítalo sin apenas subirlo', vel:1, capa:'media', p:[4,25], tq:[4,14], vto:-0.3, luz:0, tur:-0.4, fin:1, forr:'alburno', sit:{veril:1, loma:1, otro:0.8, punta:0.5}},
  tubo:    {t:'Tubo', s:'tubo (tube) de 3-4" con cabeza interior', r:'déjalo caer junto a la estructura; saltos cortos que lo hagan girar al bajar', vel:1, capa:'fondo', p:[1,8], tq:[12,26], vto:-0.2, luz:-0.2, tur:-0.1, fin:1, forr:'mixto', sit:{casa:0.9, punta:0.7, cola:0.7, vegetacion:0.6, veril:0.5}},
  spoon:   {t:'Flutter spoon', s:'cuchara de aleteo (flutter spoon) de 10-18 g', r:'sobre la loma con pasto: déjala revolotear al caer; la picada casi siempre es en la caída', vel:2, capa:'fondo', p:[5,13], tq:[18,32], vto:0.3, luz:0.1, tur:0, forr:'alburno', sit:{loma:1, veril:0.9, punta:0.5}},
  glide:   {t:'Swimbait grande (glide)', s:'swimbait articulado (glide) de 15-20 cm', r:'nado en S con pausas largas; para en seco si ves que lo sigue un pez grande', vel:2, capa:'media', p:[1,6], tq:[8,24], vto:0.2, luz:0.3, tur:-0.3, forr:'alburno', sit:{punta:1, veril:0.7, otro:0.7, casa:0.4}},
  arig:    {t:'A-rig (paraguas)', s:'umbrella rig con 3-5 vinilos pequeños tipo alburno — revisa la normativa de anzuelos armados del tramo', r:'recoge lento y constante a la profundidad del banco que marque la sonda; paradas al chocar', vel:2, capa:'media', p:[3,12], tq:[5,16], vto:0.4, luz:0.1, tur:-0.2, forr:'alburno', sit:{veril:1, loma:0.9, punta:0.8, otro:0.8}},
};
for (const k in C) C[k].k = k;
// familias: la alternativa siempre es de otra familia (si el jerk no funciona, no tiene sentido otro jerk)
const FAM = {futbol:'jig', jig:'jig', texas:'texas', texasL:'texas', tubo:'texas', wacky:'senko', ned:'fin', drop:'fin', carolina:'arrastre',
  blade:'vertical', vertical:'vertical', spoon:'spoon', jerk:'jerk', crankM:'crank', crankP:'crank', lipless:'lipless',
  spinner:'alambre', chatter:'alambre', swim:'swim', under:'swim', glide:'swim', arig:'swim', fluke:'fluke', spybait:'spy', sup:'sup', rana:'sup'};
// agua típica de cada época (para las zonas de un mes sin datos del día)
const TIP = {'Invierno':9, 'Final del invierno':11, 'Pre-freza':14, 'Freza':18, 'Post-freza / principio de verano':22, 'Verano':26, 'Principio de otoño':23, 'Otoño':19, 'Otoño tardío':14};

// Criterio del experto: técnica principal y alternativa de partida por época y sitio (base común)
const BASE = {
  'Invierno': {veril:['futbol','drop'], loma:['drop','futbol'], punta:['futbol','blade'], casa:['jig','drop'], cola:['blade','jerk'], vegetacion:['jig','drop'], otro:['drop','blade']},
  'Final del invierno': {veril:['jerk','jig'], loma:['drop','ned'], punta:['jerk','jig'], casa:['jig','ned'], cola:['jerk','lipless'], vegetacion:['jig','jerk'], otro:['ned','drop']},
  'Pre-freza': {veril:['crankM','jig'], loma:['crankM','carolina'], punta:['jerk','crankM'], casa:['jig','texas'], cola:['lipless','chatter'], vegetacion:['chatter','lipless'], otro:['jerk','jig']},
  'Freza': {veril:['texas','ned'], loma:['ned','texas'], punta:['wacky','texasL'], casa:['texasL','wacky'], cola:['texasL','wacky'], vegetacion:['wacky','texasL'], otro:['wacky','ned']},
  'Post-freza / principio de verano': {veril:['wacky','drop'], loma:['carolina','drop'], punta:['sup','wacky'], casa:['sup','texas'], cola:['sup','swim'], vegetacion:['rana','wacky'], otro:['wacky','sup']},
  'Verano': {veril:['drop','crankP'], loma:['carolina','spoon'], punta:['crankP','drop'], casa:['texas','wacky'], cola:['sup','spinner'], vegetacion:['rana','texas'], otro:['drop','under']},
  'Principio de otoño': {veril:['crankM','under'], loma:['crankP','carolina'], punta:['sup','crankM'], casa:['chatter','texas'], cola:['spinner','sup'], vegetacion:['chatter','spinner'], otro:['swim','sup']},
  'Otoño': {veril:['lipless','crankM'], loma:['crankP','under'], punta:['crankM','swim'], casa:['chatter','jig'], cola:['spinner','lipless'], vegetacion:['chatter','spinner'], otro:['swim','lipless']},
  'Otoño tardío': {veril:['jerk','blade'], loma:['drop','blade'], punta:['lipless','jerk'], casa:['jig','jerk'], cola:['lipless','jerk'], vegetacion:['jig','lipless'], otro:['blade','drop']},
};
// Caspe/Mequinenza (alburno pelágico): en frío el pez suspende alto sobre el cauce → vertical/jerk/glide; Jándula mantiene la base (cangrejo de fondo).
const CX = {
  'Invierno': {veril:['vertical','jerk'], loma:['vertical','drop'], punta:['jerk','blade'], cola:['jerk','vertical'], otro:['vertical','drop']},
  'Final del invierno': {loma:['jerk','drop'], otro:['vertical','drop']},
  'Pre-freza': {loma:['crankM','swim']},   // veril queda en BASE (crankM/jig): en Caspe teñido el jerk de agua clara no es el nº1 pre-freza
  'Freza': {cola:['texasL','chatter']},
  'Post-freza / principio de verano': {punta:['sup','fluke'], otro:['fluke','wacky']},   // fluke al alburno, el señuelo de Caspe
  'Verano': {loma:['spoon','crankP']},
  'Otoño': {punta:['crankM','fluke'], otro:['fluke','swim']},
  'Otoño tardío': {veril:['jerk','vertical'], loma:['vertical','blade'], otro:['vertical','blade']},
};
const T = {}; for (const f in BASE) T[f] = Object.assign({}, BASE[f], (!JD && CX[f]) || {});
const FRIA = new Set(['Invierno','Final del invierno','Pre-freza','Otoño tardío']);
const GRANDE = new Set(['Pre-freza','Otoño','Principio de otoño','Otoño tardío']);

// ---------------------------------------------------------------------------------------------------
// Condiciones de ahora (todas las que tiene la app guardadas, también sin conexión)
// ---------------------------------------------------------------------------------------------------
function horaMasCercana(h, ms){ if (!h || !h.time) return -1; let bi=-1, bd=Infinity; h.time.forEach((t,i)=>{ const d=Math.abs(new Date(t).getTime()-ms); if (d<bd){ bd=d; bi=i; } }); return bd<3*3600e3 ? bi : -1; }
function luna(ms){ const edad=((ms-Date.UTC(2000,0,6,18,14))/864e5)%29.530588; const e=edad<0?edad+29.530588:edad; return {ilum:(1-Math.cos(2*Math.PI*e/29.530588))/2, edad:e}; }
let CACHE=null;
function ahora(){
  if (CACHE && Date.now()-CACHE.ts<60e3) return CACHE;
  const now=Date.now(), wx2=S('wx2',null), wx3=S('wx3',null), lw=(typeof lastWx!=='undefined' && lastWx) || null;
  const c={ts:now};
  const h=(lw&&lw.hourly&&horaMasCercana(lw.hourly,now)>=0) ? lw.hourly : (wx2&&wx2.hourly), i=horaMasCercana(h, now);   // la guardada para 16 días si la del día no cubre esta hora
  const val=(k,j)=> h && h[k] && j>=0 ? h[k][j] : null;
  c.v=val('wind_speed_10m',i); c.dir=val('wind_direction_10m',i); c.racha=val('wind_gusts_10m',i); c.nub=val('cloud_cover',i);
  c.lluviaAhora=val('precipitation',i);
  // presión: tendencia en 6 h y 24 h
  const hp = h && h.pressure_msl ? h : (wx2 && wx2.hourly);
  const ip=horaMasCercana(hp, now);
  if (ip>=6) c.dp6 = hp.pressure_msl[ip]-hp.pressure_msl[ip-6];
  if (ip>=24) c.dp24 = hp.pressure_msl[ip]-hp.pressure_msl[ip-24];
  if (ip>=0 && hp && hp.pressure_msl) c.pres = hp.pressure_msl[ip];
  // bajón de temperatura del aire: hoy frente a los 3 días anteriores
  try{ const d=wx2&&wx2.daily; if (d && d.temperature_2m_mean){ const hoy=diaLocal(), k=d.time.indexOf(hoy);
    if (k>=3) c.dTaire = d.temperature_2m_mean[k] - (d.temperature_2m_mean[k-1]+d.temperature_2m_mean[k-2]+d.temperature_2m_mean[k-3])/3; } }catch(e){}
  // lluvia de los últimos 3 días, humedad, niebla
  try{ const d=wx3&&wx3.daily; if (d && d.precipitation_sum){ const k=d.time.indexOf(diaLocal()); if (k>=0){ let s=0; for (let j=Math.max(0,k-3); j<=k; j++) s+=d.precipitation_sum[j]||0; c.lluvia3=s; } } }catch(e){}
  try{ const n=D3().nieblas && D3().nieblas(); if (n && n.now){ c.niebla=!!n.now.nb; c.vis=n.now.v; } }catch(e){}
  // sol y luna
  try{ const ce=map.getCenter(); c.solAlt = D2().solAz ? D2().solAz(new Date(), ce.lat, ce.lng).alt : 30; }catch(e){ c.solAlt=30; }
  c.luna=luna(now).ilum;
  // nivel del embalse: cm por día
  try{ const r=D3().ritmo && D3().ritmo(), v=r&&(r.d1||r.d7); if (v) c.cmd=v.cmd; }catch(e){}
  // turbidez: satélite si se ha mirado; si no, la lluvia de estos días y lo típico del embalse
  const tz=S('Turbidez',null);
  c.tur = tz==='turbia' ? 1 : tz==='algo' ? 0.4 : tz==='clara' ? -0.8 : porEmb(0.3,-0.5,0.1);
  const vista = window.btAgua ? btAgua.claridad() : null;   // lo que ha visto el pescador manda sobre el satélite y lo típico
  if (vista){ c.tur = vista.peso*vista.v + (1-vista.peso)*c.tur; c.muy = vista.c==='muy' && vista.peso>0.5; }
  c.turCola = (c.lluvia3!=null && c.lluvia3>=10) ? 0.6 : 0;   // la lluvia enturbia solo las colas/desembocaduras, no todo el vaso (el cuerpo sigue claro)
  // índice de luz: +1 poca luz (alba, ocaso, muy nublado, niebla, lluvia), −1 sol alto y cielo limpio
  let L = c.solAlt<-6 ? 1 : c.solAlt<12 ? 0.9 : c.solAlt<25 ? 0.3 : -0.6;
  if (c.nub!=null) L += c.nub>=80 ? 0.8 : c.nub>=50 ? 0.4 : c.nub<20 && c.solAlt>=25 ? -0.3 : 0;
  if (c.niebla || (c.lluviaAhora||0)>0.3) L += 0.6;
  c.L = clamp(L,-1,1); c.noche = c.solAlt<-6;
  return CACHE=c;
}

// ---------------------------------------------------------------------------------------------------
// Puntuación de una técnica en un sitio
// ---------------------------------------------------------------------------------------------------
function puntua(tc, x){
  const sc={}, add=(k,v)=>{ if (v) sc[k]=(sc[k]||0)+v; };
  const pr = T[x.fase] && T[x.fase][x.tipo] || ['drop','jig'];
  if (pr[0]===tc.k) add('experto', 1.6); else if (pr[1]===tc.k) add('experto', 1.2);
  add('sitio', 0.6*(tc.sit[x.tipo]||0));
  // pez pasto del embalse: Caspe = alburno (pelágico); Jándula = cangrejo (bentónico), pero con pez sol
  // → en Jándula no se castiga la finesse fina de pececillo (spybait, vertical), que es su señuelo de agua clara
  if (tc.forr){ if (JD) add('pasto', tc.forr==='cangrejo' ? 0.5 : (tc.forr==='alburno' && !tc.fin) ? -0.35 : 0);
    else        add('pasto', tc.forr==='alburno'  ? 0.5 : tc.forr==='cangrejo' ? -0.25 : 0); }
  if (x.d!=null){ const fu = x.d<tc.p[0] ? tc.p[0]-x.d : x.d>tc.p[1] ? x.d-tc.p[1] : 0; add('prof', fu ? -Math.min(1.6, 0.3*fu) : 0.6); }
  if (x.tS!=null){ const fu = x.tS<tc.tq[0] ? tc.tq[0]-x.tS : x.tS>tc.tq[1] ? x.tS-tc.tq[1] : 0; add('temp', fu ? -Math.min(1.6, 0.35*fu) : 0.3); }
  // pendiente: los señuelos de fondo y de caída rinden en caídas; los de recogida, en lo tendido
  if (x.pend!=null){ if (x.pend>0.5 && (tc.capa==='fondo' || tc.k==='jerk')) add('pend', 0.35); if (x.pend<0.2 && tc.vel>=2 && tc.capa!=='fondo') add('pend', 0.3); }
  // sombra del sitio (horas de sol): en verano la sombra junta al pez en la estructura; con frío, el sol
  if (x.sol!=null){ if (!FRIA.has(x.fase) && x.sol<0.4 && (tc.k==='texas'||tc.k==='jig'||tc.k==='wacky')) add('sombra', 0.35);
    if (FRIA.has(x.fase) && x.sol>0.6 && tc.capa!=='fondo') add('sol', 0.3); }
  if (!x.hoy) return sc;
  const c=x.c;
  // viento: en la orilla donde entra, reacción; en calma, finesse y superficie. El cierzo frío de invierno apaga la orilla batida expuesta.
  if (c.v!=null){
    if (c.v>=10){ const cierzoFrio = FRIA.has(x.fase) && c.dTaire!=null && c.dTaire<=-3;
      let kBat = x.bat>0.3 ? 0.45*Math.max(0,tc.vto) : 0;
      if (cierzoFrio) kBat *= 0.3;                                           // cierzo frío: el pez se va al abrigo soleado
      else if (!FRIA.has(x.fase) && x.bat>0.3) kBat *= 1.3;                  // en templado/otoño el viento concentra pasto a sotavento
      add('viento', (cierzoFrio?0.2:0.55)*tc.vto*clamp((c.v-8)/14,0,1.3) + kBat); }   // con cierzo frío no se penaliza tanto la finesse (pez parado al abrigo)
    else if (c.v<5) add('calma', -0.4*tc.vto);
    if ((c.racha||0)>=40 && (tc.fin || tc.capa==='sup')) add('racha', -0.5);
  }
  if (x.afl>0.3 && !FRIA.has(x.fase) && x.fase!=='Freza') add('afl', tc.capa==='fondo' ? -0.2 : 0);   // agua de fondo aflorada: fría y sin oxígeno, no premia nada
  // luz
  add('luz', 0.6*tc.luz*c.L);
  // turbidez (la del sitio: en colas puede estar tomada por la lluvia aunque el resto del vaso siga claro)
  const turEf = x.turEf!=null ? x.turEf : c.tur;
  add('turbidez', (turEf>0.6 ? 1.1 : 0.6)*tc.tur*turEf);   // con agua turbia de verdad pesa más: el pez caza por vibración y silueta
  if (c.muy) add('turbidez', tc.fin ? -0.5 : tc.tur>=0.6 ? 0.3 : 0);
  // agua MUY clara (deshielos de Caspe, Jándula): manda el finesse; lo ruidoso/rápido espanta
  if (turEf<=-0.4) add('clara', (tc.fin?0.5:0) + (tc.vel>=3?-0.5 : tc.vel>=2&&!tc.fin?-0.2 : 0));
  // presión: frente que llega (baja) → activo; tras el frente (sube fuerte, anticiclón) → apático
  const tras = (c.dp24!=null && c.dp24>=4) || (c.dp6!=null && c.dp6>=2.5);
  const llega = c.dp6!=null && c.dp6<=-2.5;
  if (tras){ let f = tc.fin ? 0.9 : tc.vel>=3 ? -0.8 : tc.capa==='sup' ? -0.8 : tc.vel>=2 ? -0.3 : 0;
    if (tc.capa==='media' && tc.vel===1) f += 0.4;                          // post-frente: media agua lenta (spybait, vertical) también funciona
    if (c.pres!=null && c.pres>=1025) f += tc.fin ? 0.2 : 0;                 // día azul de anticiclón: aún más finesse
    add('frente', f); }
  if (llega){ add('presion', tc.vel>=2 ? 0.45 : 0); }
  // bajón de temperatura del aire
  if (c.dTaire!=null && c.dTaire<=-4){ add('frio', tc.vel===1 ? 0.8 : tc.capa==='sup' ? -1 : tc.vel>=3 ? -0.8 : -0.5); }
  // lluvia ahora: superficie y reacción
  if ((c.lluviaAhora||0)>0.3) add('lluvia', tc.capa==='sup' ? 0.35 : tc.vel>=2 ? 0.25 : 0);
  // termoclina de verano: no mandar al pez bajo el oxígeno (el epilimnion ronda 8 m en Caspe, algo más en Jándula claro)
  if (!FRIA.has(x.fase) && x.tS!=null && x.tS>=24){ const zT = porEmb(7,10,7) + clamp(x.tS-24,0,4); if (x.d!=null && x.d>zT && tc.capa==='fondo') add('termo', -0.6); }   // la termoclina se ahonda con el calor del verano
  // nivel: subiendo → lo recién mojado (cobertura somera); bajando → afuera, a la primera caída; vaciado fuerte → al cauce
  if (c.cmd!=null){ if (c.cmd>5 && tc.p[0]<=1 && (tc.sit.vegetacion||tc.sit.cola)) add('nivel', 0.35);
    if (c.cmd<-15){ add('nivel', tc.p[1]>=8 ? 0.6 : -0.8); }
    else if (c.cmd<-5){ add('nivel', tc.p[1]>=8 ? 0.6 : tc.p[1]<=4.5 ? -0.6 : tc.p[1]<=6 ? -0.3 : 0); } }
  // noche
  if (c.noche){ add('noche', tc.k==='spinner'||tc.k==='jig'||tc.k==='texas'||tc.k==='chatter' ? 0.9 : tc.capa==='sup' && x.tS>=20 ? 0.6 : tc.capa==='sup' ? -0.8 : tc.vel>=3 || tc.fin || tc.k==='jerk' || tc.k==='swim' ? -0.8 : -0.2); }
  // luna llena (o nueva) en freza: el pez entra a frezar a lo somero
  if (x.fase==='Freza' && (c.luna>0.85 || c.luna<0.15) && tc.p[0]<=1) add('luna', 0.3);
  // bache de post-freza: peces guardando el alevín, comen poco → finesse lento junto a la estructura, nada de reacción
  if (x.postFreza && x.fase==='Post-freza / principio de verano') add('bache', (tc.fin || tc.k==='wacky' || tc.k==='texasL' || tc.k==='tubo') ? 0.7 : (tc.capa==='sup' || tc.vel>=2) ? -1.4 : 0);
  // lo que te ha funcionado a ti en esta época
  if (x.mio && x.mio[tc.t]) add('tuyo', Math.min(1, 0.25*x.mio[tc.t]));
  return sc;
}
const suma = sc => Object.values(sc).reduce((a,b)=>a+b,0);

// por qué: las razones que más pesan a favor
function razones(sc, x){
  const c=x.c||{}, R={
    experto:'criterio del experto para la época y el sitio', sitio:'encaja en este tipo de sitio',
    pasto: JD ? 'imita al cangrejo/pez sol' : 'imita al alburno',
    prof: x.d!=null ? `${n1(x.d)} m de fondo` : '', temp: x.tS!=null ? `agua a ${n1(x.tS)} °C` : '',
    pend:'caída marcada', sombra:'orilla con sombra', sol:'orilla al sol',
    viento: c.v!=null ? `viento de ${n0(c.v)} km/h${x.bat>0.3?' entrando en esta orilla':''}` : '', calma:'calma', racha:'',
    afl:'', luz: c.L>0.3 ? (c.noche?'de noche':'poca luz') : c.L<-0.3 ? 'sol alto y cielo limpio' : '',
    turbidez: (x.turEf>0.3) ? ((x.c&&x.c.turCola&&(x.tipo==='cola'||x.tipo==='vegetacion'))?'cola tomada por la lluvia':'agua turbia') : (x.turEf<-0.3) ? 'agua clara' : '',
    clara:'agua muy clara, pez fino', termo:'',
    frente:'tras el frente (presión subiendo)', presion:'presión bajando', frio:'bajón de temperatura del aire',
    lluvia:'lloviendo', nivel: c.cmd>5 ? 'nivel subiendo' : c.cmd<-15 ? 'desembalse fuerte' : 'nivel bajando', noche:'de noche', luna:'freza con luna', bache:'recién pasada la freza', tuyo:'te ha dado peces'};
  const o=Object.entries(sc).filter(([k,v])=>v>0.15 && R[k]).sort((a,b)=>b[1]-a[1]).map(([k])=>k), l=o.slice(0,3);
  if ((x.turEf||0)>0.6 && o.includes('turbidez') && !l.includes('turbidez')) l.push('turbidez');   // el agua turbia siempre se explica
  return l.map(k=>R[k]);
}

// ritmo, tamaño, peso y color
function ritmo(tc, x){
  const t=x.tS;
  if (tc.k==='spybait') return 'recogida lentísima y constante, sin tirones';
  if (tc.k==='vertical') return 'a la altura del banco, agítalo sin subirlo';
  if (tc.k==='fluke') return 'tirones y caídas; deja que planee como un pez herido';
  if (tc.k==='spoon') return 'déjala revolotear en la caída';
  if (tc.k==='glide') return 'nado en S con pausas largas';
  if (t==null) return '';
  if (tc.k==='jerk') return t<9 ? 'paradas de 15-20 s' : t<13 ? 'paradas de 5-10 s' : 'paradas cortas, de 1-3 s';
  if (tc.vel===1) return t<10 ? 'muy despacio' : t<16 ? 'despacio' : '';
  if (tc.vel>=2 && t<12) return 'más despacio de lo normal';
  if (tc.vel>=2 && t>=18 && t<26) return 'rápido, que el pez reaccione';
  return '';
}
function tamano(tc, x){
  const c=x.c||{}, tras=(c.dp24!=null&&c.dp24>=4)||(c.dp6!=null&&c.dp6>=2.5);
  if (tras || (c.tur!=null && c.tur<(JD?-0.3:-0.5) && !GRANDE.has(x.fase)) || (x.tS!=null && x.tS<9)) return c.tur>0.6 ? '' : 'pequeño';   // en agua turbia lo pequeño no se encuentra
  if (GRANDE.has(x.fase) || (c.tur!=null && c.tur>0.5) || (c.v!=null && c.v>=15)) return 'grande';
  return '';
}
function peso(tc, d, v){
  let i = d==null ? 1 : d<3 ? 0 : d<6 ? 1 : d<10 ? 2 : 3; if (v!=null && v>=18) i=Math.min(3,i+1);
  const k=tc.k;
  if (k==='futbol'||k==='jig') return ['10 g','14 g','14-18 g','21 g'][i];
  if (k==='drop'||k==='carolina') return ['5 g','7 g','10 g','14 g'][i];
  if (k==='texasL') return 'sin plomo o 1,8 g';
  if (k==='texas'||k==='tubo') return ['3,5-5 g','7 g','10 g','14 g'][i];
  if (k==='ned') return ['2,5 g','3,5 g','5 g','7 g'][i];
  if (k==='under'||k==='vertical') return ['7 g','10 g','14 g','21 g'][i];
  if (k==='fluke') return 'sin plomo o 3-5 g';
  if (k==='spybait') return 'hundido, 7-15 g';
  if (k==='spoon') return d!=null && d>8 ? '18 g' : '10-14 g';
  if (k==='arig') return '3,5 g por cabeza';
  if (k==='blade') return d!=null && d>8 ? '14-21 g' : '10-14 g';
  if (k==='lipless') return d!=null && d>3 ? '21 g' : '14 g';
  if (k==='crankM'||k==='crankP') return d!=null ? `que baje a ${Math.max(1,Math.round(Math.min(d,7)))} m` : '';
  return '';
}
function color(tc, x){
  const c=x.c||{}, tur=x.turEf!=null?x.turEf:(c.tur!=null?c.tur:porEmb(0.3,-0.5,0.1)), L=c.L!=null?c.L:0, frio=FRIA.has(x.fase);
  const pasto = JD ? 'cangrejo o pez sol (verde y naranja)' : 'alburno (plata y blanco)';
  const rojoFrio = frio ? (JD ? '; con el agua fría, rojo cangrejo' : '; o espalda azul si el agua está clara') : '';
  if (c.noche) return tc.capa==='sup' ? 'negro (silueta)' : 'negro o negro-azul';
  if (tc.k==='blade'||tc.k==='spoon') return L>0.3 || tur>0.3 ? 'dorado o negro' : 'plata o cromo';
  // imitadores de pececillo en media agua (spybait, vertical): color de pez pasto, no de cangrejo
  if (tc.forr==='alburno' && tc.capa==='media' && tc.vel<2) return tur>0.3 ? 'blanco o chartreuse' : 'plata, ghost o shad (imita al ' + (JD ? 'pececillo' : pasto) + ')';
  if (tc.capa==='sup') return L>0.3 ? 'negro o colores oscuros' : 'hueso o '+pasto;
  const reac = tc.vel>=2;
  if (reac){ if (tur>0.3) return 'chartreuse o blanco' + (frio && JD ? ', o rojo cangrejo' : '');
    if (L>0.3) return 'con contraste (blanco, chartreuse o firetiger)';
    return 'natural, imitando al ' + pasto + rojoFrio; }
  if (tur>0.3 || L>0.3) return 'negro-azul o junebug';
  return x.fase==='Freza' ? 'blanco o claro (para ver la picada en el nido)' : 'verde calabaza o watermelon';
}

// lo que te ha funcionado a ti en esta época: {técnica: peces}
function misTecnicas(fase){
  const Cs=(typeof catches!=='undefined'?catches:[])||[], m={};
  const nombre = s => { const q=String(s||'').toLowerCase(); for (const k in C){ const t=C[k].t.toLowerCase(); if (q && (q===t || q.includes(t.split(' ')[0]) && t.split(' ')[0].length>3)) return C[k].t; } return null; };
  Cs.forEach(c=>{ const f=c.ctx&&c.ctx.fase; if (f && f!==fase) return; const t=nombre(c.tec||c.lure); if (t) m[t]=(m[t]||0)+(c.n||1); });
  return m;
}

// tipo de sitio a partir de una zona por temperatura (extras4)
function tipoZona(z){
  if (z.pend!=null && z.pend>0.45) return 'veril';
  if (z.d!=null && z.d<3 && (z.abrigo||0)>0.4) return 'cola';
  if ((z.bat||0)>0.3) return 'punta';
  if (z.d!=null && z.d>7) return 'loma';
  if ((z.pend==null || z.pend<0.25) && z.d!=null && z.d>=2 && z.d<=8 && (z.abrigo||0)<0.3) return 'otro';   // agua abierta sobre el pasto: media agua
  return 'veril';
}

/** sitio: {tipo, prof, ll?, celda?: {sol, abrigo, bat, afl, pend, dT}}
    o: {fase, hoy (true: con el tiempo de ahora), t (agua del sitio, °C)} */
function para(sitio, o){
  o = o || {};
  const ta = D2().tempAgua ? D2().tempAgua(S('wx2',null)) : {t:15, tend:0};
  const fase = o.fase || (D2().estacion ? D2().estacion(ta.t, ta.tend).f : 'Otoño');
  const hoy = o.hoy!==false;
  let cel = sitio.celda || null;
  if (!cel && sitio.ll && window.btTermo && btTermo.celda) cel = btTermo.celda(sitio.ll);
  const x = {fase, tipo: T[fase] && T[fase][sitio.tipo] ? sitio.tipo : 'otro', d: sitio.prof!=null ? sitio.prof : cel && cel.d, hoy,
    tS: o.t!=null ? o.t : (hoy ? ta.t + (cel && cel.dT || 0) : null),
    pend: cel && cel.pend, sol: cel && cel.sol, bat: cel && cel.bat || 0, afl: cel && cel.afl || 0,
    postFreza: hoy && (o.postFreza!=null ? !!o.postFreza : !!ta.postFreza),
    c: hoy ? Object.assign({}, ahora(), o.c||{}) : {}, mio: misTecnicas(fase)};
  if (x.tS==null) x.tS = TIP[fase];
  // turbidez efectiva del sitio: la lluvia solo enturbia las colas/desembocaduras
  x.turEf = clamp((x.c.tur||0) + (((x.tipo==='cola'||x.tipo==='vegetacion') && x.c.turCola) ? x.c.turCola : 0), -1, 1);
  const lista = Object.values(C).map(tc=>{ const sc=puntua(tc,x); return {tc, sc, p:suma(sc)}; }).sort((a,b)=>b.p-a.p);
  const a = lista[0], b = lista.find(e=>FAM[e.tc.k]!==FAM[a.tc.k]) || lista[1];
  const pA = peso(a.tc, x.d, x.c.v), pB = peso(b.tc, x.d, x.c.v), col = color(a.tc, x), rit = ritmo(a.tc, x), tam = tamano(a.tc, x);
  const por = razones(a.sc, x);
  // avisos del momento
  const c = x.c, notas = [];
  if (hoy){
    if (c.dp24!=null && c.dp24>=4 || c.dp6!=null && c.dp6>=2.5) notas.push('tras el frente: lanza más preciso y deja el señuelo más tiempo en la estructura');
    else if (c.dp6!=null && c.dp6<=-2.5) notas.push('presión bajando antes del cambio de tiempo: suele ser el mejor momento');
    if (c.v!=null && c.v>=15) notas.push(`con ${n0(c.v)} km/h ponte a sotavento, lanza a favor y sube el peso`);
    if (c.racha!=null && c.racha>=45) notas.push(`rachas de ${n0(c.racha)} km/h: ojo a la navegación`);
    if (c.niebla) notas.push('niebla: navega despacio; el pez suele estar arriba');
    if (c.cmd!=null && c.cmd<-15) notas.push(`desembalse fuerte (${n0(-c.cmd)} cm/día): el pez deja colas y vegetación; vete al cauce viejo y a las primeras caídas`);
    else if (c.cmd!=null && c.cmd<-5) notas.push(`el nivel baja ${n0(-c.cmd)} cm al día: el pez sale de lo somero`);
    if (c.cmd!=null && c.cmd>5) notas.push(`el nivel sube ${n0(c.cmd)} cm al día: pesca lo recién inundado`);
    if (c.noche && FRIA.has(fase)) notas.push('de noche y con el agua fría el pez apenas come: mejor en las horas centrales del día');
    if (c.dTaire!=null && c.dTaire<=-4) notas.push(`el aire ha bajado ${n0(-c.dTaire)} °C: pez más parado`);
    if (c.turCola && !(c.tur>0.6) && (x.tipo==='cola'||x.tipo==='vegetacion')) notas.push('la lluvia ha enturbiado las colas: tira a contraste y vibración (chatter, spinner, lipless o craw rojo)');
    if (c.tur>0.6) notas.push(`agua ${c.muy?'muy ':''}turbia: lanza pegado a la piedra o la madera, más despacio, y repite varias veces el mismo sitio; mejor con sonajero, pala o faldilla voluminosa que el pez note`);
    if (x.postFreza) notas.push('recién pasada la freza: el pez guarda el alevín y come poco unos días; finesse lento y preciso junto al nido y la estructura somera');
  }
  if (a.tc.k==='arig' || b.tc.k==='arig') notas.push('⚠️ A-rig (paraguas): prohibido en muchos tramos por llevar varios anzuelos armados; comprueba la normativa de tu confederación antes de montarlo');
  const fmtT = (tc,p) => `${E(tc.s)}${p?`, ${E(p)}`:''}`;
  const linea = `🎣 <b>${E(a.tc.t)}</b>${pA?` (${E(pA)})`:''}${tam?` ${tam}`:''} · ${E(col)}${rit?` · ${E(rit)}`:''} · si no pica: ${E(b.tc.t)}`;
  const det = `🎣 <b>Cómo pescarlo:</b> ${fmtT(a.tc,pA)}${tam?`, tamaño ${tam}`:''}: ${E(a.tc.r)}${rit?` (${E(rit)})`:''}. Color: ${E(col)}.`
    + (por.length ? `<br><span class="hint">Por qué: ${E(por.join(', '))}.</span>` : '')
    + `<br>↪️ Si no pica: ${fmtT(b.tc,pB)}: ${E(b.tc.r)}.`
    + (notas.length ? `<br>💡 ${E(notas.join('; '))}.` : '')
    + (Object.keys(x.mio).length ? (t=>t?`<br>⭐ A ti te ha funcionado en esta época: <b>${E(t[0])}</b> (${t[1]} peces).`:'')(Object.entries(x.mio).sort((p,q)=>q[1]-p[1]).find(e=>e[1]>=2)) : '')
    + (fase==='Freza' ? '<br>🥚 Si ves un nido, pesca y suelta en el acto: el macho lo defiende.' : '');
  return {linea, det, principal:a.tc.t, alternativa:b.tc.t, color:col, peso:pA, tam, ritmo:rit, por, fase, tipo:x.tipo, puntos:lista.map(e=>[e.tc.t, Math.round(e.p*100)/100])};
}
window.btTecnica = {para, tipoZona, T, C, ahora, _reset(){ CACHE=null; }};
})();
