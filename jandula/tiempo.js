/* Bass Tracking · enlaces a las fuentes de meteorología preferidas del usuario, ya centradas en el embalse.
   El motor automático (técnica, zonas, viento, presión) sigue con Open-Meteo (gratis, sin clave y cacheable
   sin conexión; sirve ECMWF, GFS e ICON). Esto son accesos rápidos para planear la salida: abren fuera de
   la app y necesitan conexión. AEMET = primera opción del día a día (avisos + predicción del municipio);
   Windy = viento y comparación de modelos; Meteoblue = acuerdo entre modelos; Weather.com = The Weather Channel. */
(function(){
'use strict';
const side = document.getElementById('side'); if (!side) return;
const JD = STKEY === 'jd';
const c = (typeof CEN !== 'undefined' && CEN) ? CEN : (typeof map !== 'undefined' ? map.getCenter() : {lat:41.26, lng:0.04});
const lat = c.lat, lon = c.lng, f3 = n => n.toFixed(3);
const aemet = JD ? 'andujar-id23005' : 'caspe-id50074';   // AEMET: municipio (avisos + predicción) · verificado
const mb = `${Math.abs(lat).toFixed(2)}${lat>=0?'N':'S'}${Math.abs(lon).toFixed(2)}${lon>=0?'E':'W'}`;
const enlaces = [
  ['🟠 AEMET — avisos y predicción del municipio', `https://www.aemet.es/es/eltiempo/prediccion/municipios/${aemet}`, 'oficial; tu primera opción del día a día'],
  ['🌬 Windy — viento y modelos (ECMWF · GFS · ICON)', `https://www.windy.com/?${f3(lat)},${f3(lon)},10`, 'lo más útil para viento y salidas; cambia de modelo en el menú'],
  ['🔵 Meteoblue — acuerdo entre modelos', `https://www.meteoblue.com/es/tiempo/semana/${mb}`, 'ver si los modelos coinciden'],
  ['⛅ Weather.com (The Weather Channel)', `https://weather.com/weather/today/l/${f3(lat)},${f3(lon)}`, ''],
];
const sec = document.createElement('div'); sec.className = 'sec'; sec.dataset.g = 'tiempo'; sec.id = 'masTiempo';
sec.innerHTML = `<h2>🌦 Más tiempo (otras fuentes)</h2>`
  + `<p class="hint">Tus fuentes, ya centradas en ${JD?'el Jándula':'Caspe/Mequinenza'}. Abren fuera de la app y necesitan conexión; úsalas para planear la salida. La previsión que usa la app para las recomendaciones es de Open-Meteo (ECMWF/GFS/ICON) y funciona sin cobertura.</p>`
  + enlaces.map(([t,u,n])=>`<a href="${u}" target="_blank" rel="noopener" style="display:block;text-decoration:none;color:var(--text);border:1px solid var(--border);border-radius:10px;padding:10px 12px;margin:6px 0"><b>${t}</b> ↗${n?`<br><span class="hint">${n}</span>`:''}</a>`).join('');
side.appendChild(sec);
})();
