/* Bass Tracking · enlaces a las webs del tiempo (AEMET, Windy, Meteoblue, Weather.com), centradas en el embalse.
   Son webs ajenas: solo se muestran con conexión. Lo que hace falta en el agua (AEMET, modelos, previsión) está
   guardado dentro de la app: ver offline.js. */
(function(){
'use strict';
const side = document.getElementById('side'); if (!side) return;
const JD = STKEY === 'jd';
const c = (typeof CEN !== 'undefined' && CEN) ? CEN : (typeof map !== 'undefined' ? map.getCenter() : {lat:41.26, lng:0.04});
const lat = c.lat, lon = c.lng, f3 = n => n.toFixed(3);
const aemet = porEmb('caspe-id50074','andujar-id23005','retuerta-del-bullaque-id13072');   // AEMET: municipio (avisos + predicción) · verificado
const mb = `${Math.abs(lat).toFixed(2)}${lat>=0?'N':'S'}${Math.abs(lon).toFixed(2)}${lon>=0?'E':'W'}`;
const enlaces = [
  ['🟠 AEMET — avisos y predicción del municipio', `https://www.aemet.es/es/eltiempo/prediccion/municipios/${aemet}`, 'oficial; tu primera opción del día a día'],
  ['🌬 Windy — viento y modelos (ECMWF · GFS · ICON)', `https://www.windy.com/?${f3(lat)},${f3(lon)},10`, 'lo más útil para viento y salidas; cambia de modelo en el menú'],
  ['🔵 Meteoblue — acuerdo entre modelos', `https://www.meteoblue.com/es/tiempo/semana/${mb}`, 'ver si los modelos coinciden'],
  ['⛅ Weather.com (The Weather Channel)', `https://weather.com/weather/today/l/${f3(lat)},${f3(lon)}`, ''],
];
const sec = document.createElement('div'); sec.className = 'sec'; sec.dataset.g = 'tiempo'; sec.id = 'masTiempo';
sec.innerHTML = `<div class="soloRed"><h2>🌦 Webs del tiempo (solo con conexión)</h2>`
  + `<p class="hint">Abren fuera de la app. Lo necesario para el agua ya está guardado arriba: AEMET, comparación de modelos y previsión.</p>`
  + enlaces.map(([t,u,n])=>`<a href="${u}" target="_blank" rel="noopener" style="display:block;text-decoration:none;color:var(--text);border:1px solid var(--border);border-radius:10px;padding:10px 12px;margin:6px 0"><b>${t}</b> ↗${n?`<br><span class="hint">${n}</span>`:''}</a>`).join('') + '</div>';
side.appendChild(sec);
})();
