/* Bass Tracking · leyenda: qué significa cada botón, icono, línea y color del mapa.
   Las muestras se dibujan con los mismos colores y estilos que usa el mapa (index.html y extras*.js). */
(function(){
'use strict';
const $ = id => document.getElementById(id);
const JD = STKEY==='jd';
const E = s => esc(String(s));

// ---------- muestras ----------
const caja = (html, fondo) => `<span class="lgM" style="${fondo?`background:${fondo}`:''}">${html}</span>`;
const emo = (e, px) => caja(`<span style="font-size:${px||18}px;line-height:1;text-shadow:0 0 3px #000">${e}</span>`);
const det = (e, nv) => caja(`<div class="det-ico${nv?' nv':''}" style="display:inline-block">${e}${nv?'<span class="q">?</span>':''}</div>`);
const linea = (col, w, dash, casing) => caja(`<svg width="40" height="16" viewBox="0 0 40 16">${casing?`<line x1="3" y1="8" x2="37" y2="8" stroke="${casing}" stroke-width="${w+4}" stroke-linecap="round"/>`:''}<line x1="3" y1="8" x2="37" y2="8" stroke="${col}" stroke-width="${w}" stroke-linecap="round"${dash?` stroke-dasharray="${dash}"`:''}/></svg>`);
const curva = (col, w, dash) => caja(`<svg width="40" height="16" viewBox="0 0 40 16"><path d="M2 12 C10 2, 18 2, 22 8 S34 14, 38 4" fill="none" stroke="${col}" stroke-width="${w}"${dash?` stroke-dasharray="${dash}"`:''}/></svg>`);
const zona = (borde, relleno, op) => caja(`<svg width="40" height="16" viewBox="0 0 40 16"><path d="M4 12 L10 3 L26 2 L36 9 L28 14 Z" fill="${relleno}" fill-opacity="${op}" stroke="${borde}" stroke-width="1"/></svg>`);
const punto = (r, borde, relleno, wb, dash, op) => caja(`<svg width="40" height="28" viewBox="0 0 40 28"><circle cx="20" cy="14" r="${r}" fill="${relleno}" fill-opacity="${op==null?1:op}" stroke="${borde}" stroke-width="${wb}"${dash?` stroke-dasharray="${dash}"`:''}/></svg>`);
const grad = (css, txtI, txtD) => `<span class="lgG"><i style="background:${css}"></i><span><span>${txtI||''}</span><span>${txtD||''}</span></span></span>`;
const pastilla = (txt, bg, borde) => caja(`<span style="display:inline-block;background:${bg};color:#fff;border:2px solid ${borde||'#fff'};border-radius:13px;min-width:24px;height:22px;line-height:18px;padding:0 3px;text-align:center;font:bold 12px system-ui;box-shadow:0 0 4px #000">${txt}</span>`);
const boton = (txt, claro) => caja(`<span style="display:inline-flex;align-items:center;justify-content:center;width:30px;height:30px;border-radius:15px;background:${claro?'#fff':'rgba(10,20,32,.9)'};color:${claro?'#111':'#fff'};border:1px solid rgba(255,255,255,.7);font-size:16px">${txt}</span>`, 'transparent');
const fila = (m, t, d) => `<div class="lgF">${m}<div><b>${t}</b>${d?`<br><span class="hint">${d}</span>`:''}</div></div>`;
const bloque = (id, tit, filas) => `<details class="lgB" data-k="${id}"><summary>${tit}</summary>${filas.join('')}</details>`;

// ---------- contenido ----------
function construye(){
  const G = (typeof GRUPOS!=='undefined' ? GRUPOS : []).filter(g=>g[0]!=='menu');
  const AYUDA = {capas:'Fotos, relieve, isobatas y qué capas se ven', nivel:'% o cota del embalse: mueve la orilla y las profundidades',
    fondo:'Curvas y profundidades del fondo antiguo', estructuras:'Casas, corrales, caminos, cortados… que quedaron bajo el agua',
    sitios:'Dónde pescar hoy, agua caliente/fría, sol y sombra, viento', tiempo:'Previsión, presión, luna y temperatura del agua',
    capturas:'Tus peces, estadísticas y mapa de calor', marcas:'Tus puntos y rutas, importar/exportar a la sonda',
    nav:'Ir a un punto, recorrido de pesca, medir, rastro', mas:'Lowrance, sondas, descargas y ajustes', leyenda:'Esta ayuda'};
  const botones = [
    fila(boton('☰',true), 'Menú', 'Abre todas las secciones'),
    ...G.map(([g,i,t])=>fila(boton(i), t, AYUDA[g]||'')),
    fila(boton('🛰'), 'Mi posición', 'Centra el mapa en la barca y enciende el GPS'),
    fila(caja('<span style="display:inline-block;background:#fff;color:#111;border-radius:14px;padding:3px 8px;font:600 11px system-ui;box-shadow:0 1px 4px #0006">🗺 Mapa</span>','transparent'), 'Selector de mapa', 'Isobatas, foto antigua, agua de hoy, foto actual o vista 3D'),
    fila(caja('<span style="display:inline-block;background:#e8684a;color:#fff;border-radius:14px;padding:3px 8px;font:700 12px system-ui">+ Pez</span>','transparent'), '+ Pez', 'Apunta una captura donde estás (o donde tocas)'),
    fila(caja('<span style="display:inline-block;background:#081830;color:#fff;border:2px solid #fff;border-radius:14px;padding:2px 7px;font:700 11px system-ui">3D</span>','transparent'), 'Vista 3D', 'Lo mismo que el mapa, en relieve'),
  ];
  const barca = [
    fila(caja(typeof boatHtml==='function' && typeof boatCfg!=='undefined' ? `<span style="display:inline-block;transform:scale(.7);margin:-8px">${boatHtml(Object.assign({},boatCfg,{name:''}),0)}</span>` : '⛵'), 'Tu barca', 'Posición del GPS; apunta hacia donde vas'),
    fila(punto(11,'#3388ff','#3388ff',1,null,.12), 'Círculo azul claro alrededor', 'Precisión del GPS: la barca está en algún sitio dentro'),
    fila(linea('#1a73e8',5,null,'#fff'), 'Línea azul gruesa', 'Camino por el agua hasta el destino («Ir en barca»)'),
    fila(punto(8,'#fff','#ea4335',3), 'Punto rojo', 'Punto que has tocado o destino de la navegación'),
    fila(linea('#ffea00',3), 'Línea amarilla', 'Rastro de hoy (por dónde has pasado) o el de un día del diario'),
    fila(emo('🚤',20), 'Lancha + línea amarilla a trazos', 'Posición de ataque: dónde parar la barca para lanzar a un punto'),
    fila(linea('#00c853',3,'2 8'), 'Línea verde de puntos', 'Recorrido de pesca'),
    fila(pastilla('1','#00c853')+pastilla('2','#9e9e9e'), 'Paradas del recorrido', 'Verde = pendiente · gris = ya hecha'),
    fila(linea('#3d5afe',4,'8 6'), 'Línea azul a trazos', 'Medir distancias'),
    fila(emo('🏠',20), 'Casa con halo blanco', 'Tu rampa (desde dónde sales)'),
    fila(emo('🆘',20), 'Hombre al agua', 'Punto guardado al pulsar «Hombre al agua»'),
  ];
  const estr = [
    ...Object.keys(TIPOS).map(k=>fila(det(TIPOS[k][0]), TIPOS[k][1], ROCAS_TXT(k))),
    fila(det('🏠',true), 'Icono más claro con «?»', 'Sin verificar: puede ser una parcela o un bancal'),
    ...Object.keys(LINEAS).map(k=>fila(linea(LINEAS[k][0],3,'6 4'), `${LINEAS[k][1]} ${JD?'antiguo':'de 1956'}`, 'Línea a trazos de color')),
    fila(linea('#ff5a1f',4), 'Línea naranja-roja gruesa', 'Cortado: pared de roca en la orilla (≥45°)'),
    fila(linea('#ffb300',3,'4 4'), 'Línea ámbar a trazos', 'Talud empinado (35–45°)'),
    fila(zona('#2ecc40','#2ecc40',.35), 'Mancha verde', 'Vegetación inundable (matorral o árboles bajo el agua con el embalse lleno)'),
    ...Object.keys(typeof PZI!=='undefined'?PZI:{}).map(k=>fila(emo(PZI[k][0],15), PZI[k][1])),
    fila(punto(10,'#ff1744','#ff1744',3,'4 3',.18), 'Círculo rojo a trazos', 'Peligro: estructura, loma o isla a poca profundidad con el nivel de hoy'),
  ];
  const ram = 'linear-gradient(90deg,rgb(215,48,39),rgb(244,109,67) 4%,rgb(253,174,97) 8%,rgb(254,224,139) 13%,rgb(217,239,139) 21%,rgb(166,217,106) 32%,rgb(102,194,165) 45%,rgb(64,181,196) 61%,rgb(44,143,214) 80%,rgb(33,102,200))';
  const agua = [
    fila(grad(ram,'0 m','40 m'), 'Colores del fondo (mapa «Isobatas»)', 'Rojo en la orilla, amarillo y verde a media agua, azul en lo hondo. También tus sondas Lowrance'),
    fila(grad('linear-gradient(90deg,rgb(86,170,220),rgb(11,61,92))','somero','25 m o más'), 'Azul claro a oscuro («Agua de hoy»)', 'Profundidad sobre la foto'),
    fila(grad('linear-gradient(90deg,rgb(196,172,132),rgb(156,130,92))','','') , 'Color arena', 'Fondo que hoy queda en seco'),
    fila(caja('<span class="dlbl" style="transform:none;display:inline-block">8</span> <span class="dlbl deep" style="transform:none;display:inline-block">34</span>','#cfe3e8'), 'Números', 'Profundidad de la isobata en metros con el nivel de hoy'),
    fila(curva('hsl(205,90%,50%)',1,'5 4'), 'Línea azul fina a trazos', 'Isobata (curva de igual profundidad); más oscura cuanto más honda'),
    fila(curva('hsl(205,90%,45%)',1), 'Línea azul fina continua', 'Curva de nivel medida'),
    fila(curva('hsl(28,100%,58%)',2.5), 'Línea naranja', JD?'Curva del fondo dibujada por ti':'Curva del mapa antiguo (o dibujada por ti)'),
    fila(linea('#ff2d55',3,'4 4'), 'Línea rosa a trazos', 'Curva que estás dibujando'),
    fila(curva('#1e90ff',2.5), 'Línea azul', 'Orilla con el nivel de hoy (a trazos si el fondo es estimado)'),
    fila(curva('#00e5ff',1.5), 'Línea celeste', `Contorno del embalse lleno (${porEmb('121','357','670')} m)`),
    fila(zona('#00e676','#00e676',.6), 'Verde intenso', 'Recién inundado: lo que se ha mojado en los últimos días (el pez entra a comer)'),
    fila(zona('#ff9100','#ff9100',.6), 'Naranja', 'Recién en seco'),
  ];
  const pesca = [
    fila(pastilla('⭐1','#00897b'), 'Estrella con número', 'Dónde pescar hoy (por orden)'),
    fila(pastilla('🎯1','#1b5e20','#b9f6ca'), 'Diana con número', 'Las 6 mejores zonas según el agua caliente/fría y la época'),
    fila(grad('linear-gradient(90deg,rgba(0,200,120,.5),#00ff28)','bueno','mejor'), 'Franjas verdes', 'Zonas para pescar: el mejor 12 % del embalse para la fecha'),
    fila(grad('linear-gradient(90deg,#313695,#74add1,#ffffbf,#f46d43,#a50026)','más fría','más caliente'), 'Azul a rojo', 'Temperatura del agua en superficie respecto al centro del embalse'),
    fila(grad('linear-gradient(90deg,rgba(255,214,0,.6) 50%,rgba(70,0,110,.75) 50%)','sol','sombra'), 'Amarillo / morado', 'Sol y sombra de las montañas a la hora elegida'),
    fila(caja('<span style="display:inline-block;transform:rotate(90deg);font-size:20px;color:#e3f2fd;text-shadow:0 0 3px #000">⬆︎</span>','#41606e'), 'Flecha clara', 'Viento: hacia dónde sopla (más grande = más fuerte)'),
    fila(linea('#ff9100',5), 'Línea naranja gruesa en la orilla', 'Orilla batida por el viento (el pasto se acumula ahí)'),
    fila(caja('<div class="fish-ico" style="display:inline-block">🐟</div>'), 'Pez', 'Tus capturas (toca para ver la ficha)'),
    fila(caja(`<svg width="40" height="28" viewBox="0 0 40 28"><circle cx="20" cy="14" r="13" fill="#ff1744" fill-opacity=".22"/><circle cx="20" cy="14" r="9" fill="#ff9100" fill-opacity=".25"/><circle cx="20" cy="14" r="6" fill="#d50000" fill-opacity=".85" stroke="#fff"/></svg>`), 'Mancha roja con punto', 'Mapa de calor: dónde has sacado más peces (rojo = más)'),
    fila(det('📍'), 'Tus marcas', 'Mismos iconos que las estructuras; se pueden arrastrar'),
    fila(linea('#00ff88',4), 'Línea verde fosforito', 'Tus rutas guardadas o importadas'),
  ];
  const imagen = [
    fila(caja('🛰'), 'Foto actual', 'Ortofoto del IGN (PNOA)'),
    fila(caja('🕰'), JD?'Foto de 2007 (embalse seco)':'Vuelo de 1956', JD?'El fondo y el cauce antiguo al descubierto':'El valle antes del embalse'),
    fila(caja('⛰'), 'Relieve sombreado', 'Montañas y laderas en gris'),
    fila(caja('🌍'), 'Satélite de los últimos días', 'Sentinel: dónde está la orilla de verdad estos días'),
  ];
  return `<p class="hint">Qué significa cada botón, icono, línea y color. Toca un apartado para abrirlo. También puedes tocar cualquier cosa del mapa para ver su ficha.</p>`
    + bloque('bot','🔘 Botones de la pantalla', botones)
    + bloque('barca','⛵ Tu barca y la navegación', barca)
    + bloque('estr',`🏚 Estructuras ${JD?'bajo el agua':'de 1956'} y orillas`, estr)
    + bloque('agua','💧 Agua, fondo y profundidad', agua)
    + bloque('pesca','🎯 Pesca, temperatura y viento', pesca)
    + bloque('img','🗺 Fotos de fondo', imagen);
}
const ROCAS_TXT = k => ({ROCA:'Buen sitio para el black bass', AFLORAMIENTO:'Roca grande: suele tener caída al lado', MAJANO:'Piedras amontonadas de los campos'})[k] || '';

// ---------- panel ----------
const css = document.createElement('style');
css.textContent = `.lgB{border:1px solid var(--border);border-radius:10px;margin:6px 0;background:var(--panel)}
.lgB summary{cursor:pointer;padding:9px 10px;font-weight:600;list-style-position:inside}
.lgB[open] summary{border-bottom:1px solid var(--border)}
.lgF{display:flex;align-items:center;gap:10px;padding:6px 10px;border-bottom:1px solid var(--border)}
.lgF:last-child{border-bottom:none}
.lgF>div{flex:1;min-width:0;line-height:1.3}
.lgM{flex:none;display:inline-flex;align-items:center;justify-content:center;gap:3px;min-width:52px;height:34px;border-radius:7px;background:#6f8b93;padding:0 4px;box-sizing:border-box}
.lgG{flex:none;display:inline-flex;flex-direction:column;width:96px;gap:2px}
.lgG i{display:block;height:12px;border-radius:3px;border:1px solid #0003}
.lgG>span{display:flex;justify-content:space-between;font-size:10px;color:var(--muted)}`;
document.head.appendChild(css);
const sec = document.createElement('div'); sec.className='sec'; sec.dataset.g='leyenda'; sec.id='leyenda';
try{ sec.innerHTML = construye(); }catch(e){ sec.innerHTML = '<h2>📖 Leyenda</h2><p class="hint">No se pudo montar la leyenda: '+E(e.message)+'</p>'; }
$('side').appendChild(sec);
// recuerda qué apartados dejaste abiertos
const ab = store.get(STKEY+'LegAb', ['bot']);
sec.querySelectorAll('details').forEach(d=>{ d.open = ab.includes(d.dataset.k);
  d.addEventListener('toggle', ()=>store.set(STKEY+'LegAb', [...sec.querySelectorAll('details[open]')].map(x=>x.dataset.k))); });
})();
