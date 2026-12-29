/* Auditoría automática de Bass Tracking (Caspe, Jándula y Torre de Abraham).
   Uso:  python3 auditoria/simulado.py   (una vez)   y luego   node auditoria/auditar.js
   Arranca un servidor local, abre las dos apps en tamaño móvil y de ordenador con datos simulados
   (tiempo, clima, satélite, sonda) y comprueba cada función. Al final, «Descargar todo» y la app SIN CONEXIÓN
   (servidor apagado): mapas, zonas, 3D, navegación, capturas… (SIN_OFFLINE=1 la salta; SOLO_OFFLINE=1 hace solo esa; EMB=caspe|jandula|abraham hace solo ese embalse; REAL=1 usa los servidores de verdad del IGN y del satélite en la prueba sin conexión). Escribe auditoria/informe.txt y capturas en auditoria/capturas/. */
const {chromium} = require('playwright'); const fs = require('fs'), path = require('path'), {spawn} = require('child_process');
const RAIZ = path.resolve(__dirname, '..'), SIM = path.join(__dirname, '.simulado'), CAP = path.join(__dirname, 'capturas'), PORT = +(process.env.PUERTO || 8790);
if (!fs.existsSync(SIM + '/datos.json')) { console.error('Primero: python3 auditoria/simulado.py'); process.exit(2); }
const DATOS = JSON.parse(fs.readFileSync(SIM + '/datos.json')); fs.mkdirSync(CAP, {recursive: true});
const informe = []; let fallos = 0, oks = 0;
const ok = (emb, que, cond, det) => { const l = `${cond ? 'OK   ' : 'FALLO'} [${emb}] ${que}${det ? ' · ' + String(det).replace(/\s+/g, ' ').slice(0, 260) : ''}`; informe.push(l); console.log(l); cond ? oks++ : fallos++; };

function meteo(url) {
  const u = new URL(url), past = +(u.searchParams.get('past_days') || 0), fut = +(u.searchParams.get('forecast_days') || 7);
  const hv = (u.searchParams.get('hourly') || '').split(',').filter(Boolean), dv = (u.searchParams.get('daily') || '').split(',').filter(Boolean);
  const d0 = new Date(); d0.setHours(0, 0, 0, 0); d0.setDate(d0.getDate() - past); const nd = past + fut;
  const iso = t => new Date(t - new Date().getTimezoneOffset() * 60e3).toISOString().slice(0, 16);
  const daily = {time: []}, hourly = {time: []}; dv.forEach(k => daily[k] = []); hv.forEach(k => hourly[k] = []);
  for (let i = 0; i < nd; i++) { const t = d0.getTime() + i * 864e5; daily.time.push(iso(t).slice(0, 10));
    dv.forEach(k => daily[k].push(k.includes('precip') ? (i % 6 === 0 ? 4 : 0) : k.includes('direction') ? 315 : k.includes('sunrise') || k.includes('sunset') ? iso(t + 8 * 3600e3) : 10)); }
  for (let i = 0; i < nd * 24; i++) { const t = d0.getTime() + i * 3600e3, manana = (i >= (past + 1) * 24 + 6 && i < (past + 1) * 24 + 10); hourly.time.push(iso(t));
    hv.forEach(k => hourly[k].push(k === 'visibility' ? (manana ? 300 : 20000) : k === 'relative_humidity_2m' ? (manana ? 99 : 70) : k === 'dew_point_2m' ? (manana ? 7 : 3) : k === 'temperature_2m' ? 8
      : k.includes('direction') ? 315 : k.includes('cloud') ? 20 : k.includes('pressure') ? 1018 : k.includes('precip') || k.includes('cape') ? 0 : k.includes('code') ? 1 : 12)); }
  // comparación de modelos: Open-Meteo añade el nombre del modelo a cada variable
  const ms = (u.searchParams.get('models') || '').split(',').filter(Boolean);
  if (ms.length) { for (const k of dv) { ms.forEach((m, n) => { daily[k + '_' + m] = daily[k].map((v, i) => k === 'wind_speed_10m_max' ? v + (i === 2 ? n * 15 : n) : v); }); delete daily[k]; } }
  return {daily, hourly, latitude: 41, longitude: 0};
}
function archivo(url) { const u = new URL(url), a = new Date(u.searchParams.get('start_date')), b = new Date(u.searchParams.get('end_date'));
  const daily = {time: [], wind_speed_10m_max: [], wind_gusts_10m_max: [], wind_direction_10m_dominant: []};
  for (let t = a.getTime(), i = 0; t <= b.getTime(); t += 864e5, i++) { const m = new Date(t).getMonth(); daily.time.push(new Date(t).toISOString().slice(0, 10));
    daily.wind_speed_10m_max.push(i % 3 ? 12 : 28); daily.wind_gusts_10m_max.push(i % 3 ? 25 : 55); daily.wind_direction_10m_dominant.push(m === 11 ? (i % 4 ? 315 : 135) : (i % 2 ? 90 : 270)); }
  return {daily}; }

async function app(browser, emb, ruta, movil) {
  const E = emb + (movil ? '·móvil' : '·pc');
  const ctx = await browser.newContext(movil ? {viewport: {width: 390, height: 844}, deviceScaleFactor: 1, isMobile: true, hasTouch: true, timezoneId: 'Europe/Madrid', acceptDownloads: true}
                                            : {viewport: {width: 1300, height: 900}, timezoneId: 'Europe/Madrid', acceptDownloads: true});
  const p = await ctx.newPage(), errs = [];
  await p.addInitScript(() => { try { localStorage.setItem('cxHomeOff', 'true'); localStorage.setItem('jdHomeOff', 'true'); } catch (e) {} });   // que la Home no se auto-abra y tape los clics de la auditoría
  p.on('dialog', d => d.accept(d.type() === 'prompt' ? d.defaultValue() : undefined));   // preguntas de la app (fecha del registro, confirmaciones): se aceptan
  p.on('pageerror', e => errs.push(e.message + ' @ ' + ((e.stack || '').split('\n')[1] || '').trim()));
  p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|net::ERR|Blocked call to navigator.vibrate/.test(m.text())) errs.push('consola: ' + m.text()); });
  await ctx.route(/api\.open-meteo\.com/, r => r.fulfill({json: meteo(r.request().url())}));
  await ctx.route(/archive-api\.open-meteo\.com/, r => r.fulfill({json: archivo(r.request().url())}));
  await ctx.route(/planetarycomputer.*stac.*search/, r => r.fulfill({json: {features: [{id: 'S2_PRUEBA', properties: {datetime: '2026-12-08T11:00:00Z', 'eo:cloud_cover': 5}}]}}));
  await ctx.route(/planetarycomputer.*tiles/, r => { const u = r.request().url(), m = u.match(/\/(\d+)\/(\d+)\/(\d+)@1x/), f = `${SIM}/sat/${emb}/${m[1]}/${m[2]}/${m[3]}.png`;
    if (u.includes('B03-B08')) return fs.existsSync(f) ? r.fulfill({path: f, contentType: 'image/png', headers: {'access-control-allow-origin': '*'}}) : r.fulfill({status: 404});
    r.fulfill({path: SIM + '/color.png', contentType: 'image/png', headers: {'access-control-allow-origin': '*'}}); });
  await ctx.route(/(overpass|ign\.es|idee\.es|bathyria)/, r => r.fulfill({status: 503}));   // servicios externos fuera de la prueba
  await p.goto(`http://localhost:${PORT}/${ruta}`); await p.waitForTimeout(8000);
  const T = s => p.$eval(s, e => e.innerText.replace(/\n/g, ' / ')).catch(() => '');
  const esp = (f, ms) => p.waitForFunction(f, null, {timeout: ms || 60000}).then(() => true).catch(() => false);

  ok(E, 'arranca y pone el nivel automático', +(await p.$eval('#pct', e => e.value).catch(() => 0)) > 0);
  // paneles: cada grupo se abre y se captura
  const grupos = await p.evaluate(() => GRUPOS.map(g => g[0]).filter(g => g !== 'menu'));
  for (const g of grupos) { await p.evaluate(g => openSheet(g), g); await p.waitForTimeout(400);
    const n = await p.evaluate(g => [...document.querySelectorAll('#side .sec')].filter(s => s.dataset.g === g && s.offsetParent).length, g);
    ok(E, `panel «${g}» se abre`, n > 0, `${n} secciones`); if (movil) await p.screenshot({path: `${CAP}/${emb}_movil_${g}.png`}); }
  await p.evaluate(() => closeSheet());
  // 1-2 extras2: agua, dónde pescar
  ok(E, 'temperatura del agua', /°C/.test(await T('#agua2')), await T('#agua2'));
  ok(E, 'dónde pescar hoy lista sitios', await p.$$eval('#hoyList .site', a => a.length) > 0);
  // extras3
  ok(E, 'ritmo del nivel', /cm\/día/.test(await T('#rit3')), await T('#rit3'));
  ok(E, 'humedad y niebla', /humedad/.test(await T('#nb3')) && /Niebla probable/.test(await T('#nb3')), await T('#nb3'));
  ok(E, 'viento típico del mes', /Lo normal/.test(await T('#vt3')), await T('#vt3'));
  ok(E, 'AEMET dentro de la app', await esp(() => document.querySelectorAll('#ofAemet tr').length > 2, 15000), await T('#ofAemet'));
  ok(E, 'comparación de modelos dentro de la app', await esp(() => document.querySelectorAll('#ofMod tr').length > 2 && /no coinciden/.test(document.getElementById('ofMod').textContent), 15000), await T('#ofMod'));
  ok(E, 'apagar el mapa térmico no apaga la alarma de tormenta', await p.evaluate(() => { const a = document.getElementById('tmOn'), t = document.getElementById('torOn'), v = a.checked; a.checked = false; a.dispatchEvent(new Event('change'));
    const r = t.checked && store.get(STKEY + 'TormOn', true) === true && document.querySelectorAll('#tmOn').length === 1 && document.querySelectorAll('#tmInfo').length === 1; a.checked = v; a.dispatchEvent(new Event('change')); return r; }));
  // enlaces a las fuentes de meteo del usuario (AEMET/Windy/Meteoblue/Weather.com), centrados en el embalse
  const met = await p.evaluate(() => { const hrefs = [...document.querySelectorAll('.sec[data-g="tiempo"] a[href^="http"]')].map(a => a.href);
    const has = s => hrefs.some(h => h.includes(s));
    return { aemet: has('aemet.es/es/eltiempo/prediccion/municipios/' + porEmb('caspe-id50074', 'andujar-id23005', 'retuerta-del-bullaque-id13072')), windy: has('windy.com'), meteoblue: has('meteoblue.com'), weather: has('weather.com'), n: hrefs.length }; });
  ok(E, 'enlaces de meteo (AEMET municipio, Windy, Meteoblue, Weather.com)', met.aemet && met.windy && met.meteoblue && met.weather, JSON.stringify(met));
  await p.evaluate(() => { const e = document.getElementById('riOn'); e.checked = true; e.dispatchEvent(new Event('change')); }); await p.waitForTimeout(1000);
  ok(E, 'recién inundadas', (await T('#riInfo')).length > 10, await T('#riInfo'));
  await p.evaluate(() => { document.getElementById('smHora').value = 48; const o = document.getElementById('smOn'); o.checked = true; o.dispatchEvent(new Event('change')); });
  ok(E, 'sombra de las montañas', await esp(() => /% del agua en sombra|bajo el horizonte/.test(document.getElementById('smInfo').innerText)), await T('#smInfo'));
  await p.evaluate(() => { const o = document.getElementById('smOn'); o.checked = false; o.dispatchEvent(new Event('change')); });
  // extras4: agua caliente y fría, zonas recomendadas según la época
  ok(E, 'mapa térmico de hoy calculado', await esp(() => window.btTermo && btTermo.HOY && btTermo.HOY.zonas.length > 0), await T('#tmInfo'));
  const termo = await p.evaluate(async () => { const o = {}; for (const m of ['0', '3', '6', '9']) { const R = await btTermo.calcula(m);
    const z = R.zonas[0]; o[m] = {f: R.EST.f, mn: R.mn, mx: R.mx, n: R.zonas.length, d: z && z.d, dT: z && z.dT, rango: R.EST.d, pref: R.F.pref}; } return o; });
  const fasesOk = Object.values(termo).every(r => r.n > 0 && r.mx <= 5 && r.mn >= -5 && isFinite(r.d));
  ok(E, 'zonas para enero, abril, julio y octubre', fasesOk, JSON.stringify(Object.fromEntries(Object.entries(termo).map(([m, r]) => [m, `${r.f} ${r.d && r.d.toFixed(1)}m ${r.dT && r.dT.toFixed(1)}°C`]))));
  ok(E, 'en primavera lo somero está más caliente', termo['3'].mx > 1, `máx ${termo['3'].mx.toFixed(1)} °C`);
  ok(E, 'en verano las zonas no están en el agua recalentada', termo['6'].dT < 1 && termo['6'].d >= termo['6'].rango[0] - 1, `${termo['6'].d.toFixed(1)} m, ${termo['6'].dT.toFixed(1)} °C`);
  ok(E, 'la zona 1 cae en la profundidad de la época', Object.values(termo).every(r => r.d >= r.rango[0] - 1.5 && r.d <= r.rango[1] + 2.5));
  // ⭐ y 🎯 nunca fuera del agua: profundidad en el mapa del fondo fino (z16→z12) con el nivel puesto
  const seco = await p.evaluate(async () => {
    await btTermo.actualiza(); btDebug2.pintaSitios(); await new Promise(r => setTimeout(r, 800)); btDebug2.pintaSitios();
    const h = H !== null ? H : CV.L, img = u => new Promise(r => { const i = new Image(); i.onload = () => r(i); i.onerror = () => r(null); i.src = u; });
    async function prof(la, lo){ for (const z of [16, 15, 14, 13, 12]){ const n = 2 ** z, fx = (lo + 180) / 360 * n, fy = (1 - Math.asinh(Math.tan(la * Math.PI / 180)) / Math.PI) / 2 * n, x = Math.floor(fx), y = Math.floor(fy);
      const im = await img(`tiles/fondo/${z}/${x}/${y}.png`); if (!im) continue; const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'); g.drawImage(im, 0, 0);
      const d = g.getImageData(Math.floor((fx - x) * 256), Math.floor((fy - y) * 256), 1, 1).data; return d[0] && d[3] ? h - (FONDO.H0 + (d[0] - 1) * (FONDO.L - FONDO.H0) / 253) : -99; } return -99; }
    const mal = []; for (const s of btDebug2.SITIOS()) { const d = await prof(s.ll[0], s.ll[1]); if (!(d > 0)) mal.push('⭐' + s.tipo + ' ' + d.toFixed(1)); }
    for (const z of (btTermo.HOY && btTermo.HOY.zonas) || []) { const d = await prof(z.ll[0], z.ll[1]); if (!(d > 0)) mal.push('🎯 ' + d.toFixed(1)); }
    return {n: btDebug2.SITIOS().length + ((btTermo.HOY && btTermo.HOY.zonas) || []).length, mal}; });
  ok(E, 'sitios ⭐ y zonas 🎯 siempre dentro del agua', seco.n > 0 && !seco.mal.length, seco.mal.join(', ') || `${seco.n} comprobados`);
  // cómo pescar cada sitio: técnica, señuelo, color y peso en ⭐ y 🎯, para todas las épocas y tipos de sitio
  const tec = await p.evaluate(() => {
    const sit = btDebug2.SITIOS(), zon = (btTermo.HOY && btTermo.HOY.zonas) || [];
    const lista = [...document.querySelectorAll('#hoyList .tec2')].length, listaZ = [...document.querySelectorAll('#tmList .tec2')].length;
    const pop = zon[0] ? btTecnica.para({tipo: btTecnica.tipoZona(zon[0]), prof: zon[0].d}, {fase: btTermo.HOY.EST.f}).det : '';
    let mal = []; for (const f of Object.keys(btTecnica.T)) for (const t of ['veril', 'loma', 'punta', 'casa', 'cola', 'vegetacion', 'otro']) for (const d of [1, 5, 12]) {
      const x = btTecnica.para({tipo: t, prof: d}, {fase: f, hoy: false}); if (!x.principal || !x.alternativa || x.principal === x.alternativa || !/Color/.test(x.det)) mal.push(f + '/' + t); }
    const fr = btTecnica.para({tipo: 'cola', prof: 1.5}, {fase: 'Freza', hoy: false}), inv = btTecnica.para({tipo: 'veril', prof: 10}, {fase: 'Invierno', hoy: false});
    return {sit: sit.length, conTec: sit.filter(x => x.tec && /🎣/.test(x.tec.linea)).length, lista, listaZ, zon: zon.length, pop, mal, fr: fr.principal, inv: inv.principal + ' ' + inv.peso};
  });
  ok(E, 'cada sitio ⭐ dice cómo pescarlo (técnica, color, peso)', tec.sit > 0 && tec.conTec === tec.sit && tec.lista === tec.sit, `${tec.conTec}/${tec.sit} · en la lista ${tec.lista}`);
  ok(E, 'cada zona 🎯 dice cómo pescarla', tec.zon > 0 && tec.listaZ === tec.zon && /Cómo pescarlo/.test(tec.pop) && /Si no pica/.test(tec.pop), tec.pop.replace(/<[^>]+>/g, ''));
  ok(E, 'técnica para todas las épocas y sitios', !tec.mal.length, tec.mal.slice(0, 5).join(', ') || '9 épocas × 7 sitios × 3 profundidades');
  // en freza, finesse lento en lo somero (ambos embalses). En invierno a 10 m: Jándula al fondo (jig de fútbol/drop); Caspe al alburno suspendido (vertical/jerk/A-rig)
  const invOk = emb !== 'caspe' ? /Jig de fútbol|Drop shot/.test(tec.inv) : /Vertical al banco|Jerkbait|A-rig/.test(tec.inv);
  ok(E, 'criterio por embalse: freza finesse somero; invierno 10 m según el pasto (Caspe alburno / Jándula cangrejo)', /Texas sin plomo|Wacky|Chatterbait/.test(tec.fr) && invOk, `freza: ${tec.fr} · invierno 10 m: ${tec.inv}`);
  // la recomendación cambia con el tiempo, la época y el sitio (no es la misma para todos)
  const var_ = await p.evaluate(() => {
    const s = {tipo: 'veril', prof: 5, celda: {pend: 0.5, sol: 0.5, bat: 0.5}}, P = c => btTecnica.para(s, {fase: 'Otoño', t: 16, c});
    const r = {
      tras: P({v: 2, nub: 5, solAlt: 40, L: -0.9, tur: -0.8, dp6: 3, dp24: 5, noche: false}),
      viento: P({v: 22, racha: 30, nub: 90, solAlt: 20, L: 0.9, tur: 0.8, dp6: -2, dp24: -4, noche: false}),
      noche: P({v: 3, nub: 10, solAlt: -20, L: 1, noche: true, tur: 0.3}),
      frio: P({v: 6, nub: 50, solAlt: 30, L: 0, dTaire: -6, tur: 0.3, noche: false})};
    const fases = new Set(Object.keys(btTecnica.T).map(f => btTecnica.para({tipo: 'punta', prof: 3}, {fase: f, hoy: false}).principal));
    const c0 = {v: 8, nub: 40, solAlt: 30, L: 0, tur: 0, noche: false};
    const sitios = new Set([['veril', 10], ['cola', 1.5], ['casa', 4], ['loma', 8], ['vegetacion', 1]].map(([t, d]) => btTecnica.para({tipo: t, prof: d}, {fase: 'Otoño', t: 16, c: c0}).principal));
    const o = {}; for (const k in r) o[k] = {p: r[k].principal, col: r[k].color, por: r[k].por.join(', '), det: /Por qué/.test(r[k].det)};
    return {o, nCond: new Set(Object.values(r).map(x => x.principal)).size, nFases: fases.size, nSitios: sitios.size};
  });
  const vo = var_.o;
  ok(E, 'técnica distinta según el tiempo (mismo sitio y época)', var_.nCond >= 3, Object.entries(vo).map(([k, x]) => k + ': ' + x.p).join(' · '));
  ok(E, 'tras el frente: finesse; con viento, nubes y agua tomada: reacción', /Drop shot|Ned|Wacky|Texas sin plomo|Spybait|Vertical al banco/.test(vo.tras.p) && /Lipless|Crankbait|Spinnerbait|Chatterbait/.test(vo.viento.p) && /chartreuse|blanco/.test(vo.viento.col) && !/chartreuse/.test(vo.tras.col), `${vo.tras.p} (${vo.tras.col}) · ${vo.viento.p} (${vo.viento.col})`);
  ok(E, 'de noche y con bajón de frío: lento, nada de superficie', !/Superficie|Lipless|Jerkbait/.test(vo.noche.p) && /negro/.test(vo.noche.col) && !/Superficie|Lipless|Spinner/.test(vo.frio.p), `noche: ${vo.noche.p} · frío: ${vo.frio.p}`);
  ok(E, 'explica por qué recomienda cada técnica', Object.values(vo).every(x => x.det && x.por), vo.viento.por);
  ok(E, 'técnica distinta según la época y el tipo de sitio', var_.nFases >= 5 && var_.nSitios >= 4, `${var_.nFases} técnicas en 9 épocas · ${var_.nSitios} en 5 sitios`);
  // bache de post-freza: con peces guardando, finesse junto al nido en vez de reacción/superficie
  const pf = await p.evaluate(() => { const o = {c: {v: 6, solAlt: 25, L: 0, tur: 0, dp6: 0, dp24: 0, pres: 1015, cmd: 0, dTaire: 0, lluvia3: 0, noche: false, luna: 0.5}};
    const a = btTecnica.para({tipo: 'cola', prof: 2}, Object.assign({fase: 'Post-freza / principio de verano', t: 21, postFreza: true}, o));
    const b = btTecnica.para({tipo: 'cola', prof: 2}, Object.assign({fase: 'Post-freza / principio de verano', t: 21, postFreza: false}, o));
    return {pf: a.principal, por: /recién pasada la freza/.test(a.det), normal: b.principal}; });
  ok(E, 'bache de post-freza: finesse junto al nido, no superficie', /Texas sin plomo|Wacky|Drop|Ned|Tubo|neko/.test(pf.pf) && !/Superficie/.test(pf.pf) && pf.por && /Superficie/.test(pf.normal), JSON.stringify(pf));
  await p.evaluate(() => { const s = document.getElementById('tmMes'); s.value = '3'; s.dispatchEvent(new Event('change')); const o = document.getElementById('tmOn'); o.checked = true; o.dispatchEvent(new Event('change')); });
  ok(E, 'capa de zonas en el mapa', await esp(() => /mediados de abril/.test(document.getElementById('tmInfo').innerText) && document.querySelectorAll('#tmList .site').length > 0), await T('#tmInfo'));
  await p.evaluate(() => { const s = document.getElementById('tmVer'); s.value = 't'; s.dispatchEvent(new Event('change')); }); await p.waitForTimeout(500);
  ok(E, 'capa de agua caliente/fría con leyenda', /más caliente/.test(await T('#tmLeg')), await T('#tmLeg'));
  if (movil) await p.screenshot({path: `${CAP}/${emb}_movil_termico.png`});
  await p.evaluate(() => { const s = document.getElementById('tmMes'); s.value = 'hoy'; s.dispatchEvent(new Event('change')); const o = document.getElementById('tmOn'); o.checked = false; o.dispatchEvent(new Event('change')); });
  const ll = DATOS.puntos[emb];
  await p.evaluate(ll => { map.setView(ll, 15); showSel(ll); }, ll);
  await esp(() => { const e = document.getElementById('ctx3'); return e && !/Calculando/.test(e.innerText); });
  const ctx3 = await T('#ctx3');
  ok(E, 'contexto del punto (profundidad, orilla, tramo, sol)', /Profundidad/.test(ctx3) && /orilla/.test(ctx3) && /desde la presa/.test(ctx3) && /Sol directo|sol directo/.test(ctx3), ctx3);
  const largo = await p.evaluate(() => btDebug3.GR.largo / 1000); ok(E, 'longitud del embalse por el agua razonable', largo > (emb === 'caspe' ? 40 : emb === 'jandula' ? 8 : 4), `${largo.toFixed(1)} km`);
  if (movil) await p.screenshot({path: `${CAP}/${emb}_movil_punto.png`});
  // «cómo atacarla»: punto de la barca + técnica al llegar, y que NUNCA se solapen el popup y el panel
  const atq = await p.evaluate(async ll => {
    await btAtaque(ll[0], ll[1], 'punta'); await new Promise(r => setTimeout(r, 300));
    const a = window._atq, boat = a && a.boat && a.boat.length === 2 && a.boat.join() !== ll.join(), tec = !!(a && a.tec && /Cómo pescarlo/.test(a.tec.det));
    btVerTecnica(); await new Promise(r => setTimeout(r, 300));          // abre el panel de técnica (y cierra el popup)
    const panel = document.getElementById('atqPanel');
    const panelAntes = !!(panel && panel.style.display === 'block');
    await btAtaque(ll[0], ll[1], 'punta'); await new Promise(r => setTimeout(r, 300));   // pedir «cómo atacarla» otra vez
    const panelOculto = !panel || panel.style.display !== 'block';       // debe haberse ocultado el panel anterior
    const popupAtaque = !!document.querySelector('.leaflet-popup');      // y el popup está abierto
    btVerTecnica(); await new Promise(r => setTimeout(r, 300));
    const vis = panel && panel.style.display === 'block' && /lanza al/.test(panel.innerText) && /Cómo pescarlo/.test(panel.innerText);
    const popupCerrado = !document.querySelector('.leaflet-popup');      // al mostrar la técnica, el popup se cierra
    // legibilidad: el texto del panel debe contrastar con su fondo (no invisible como con el bug de var(--fg))
    const lum = c => { const m = (c.match(/\d+/g) || [0, 0, 0]).map(Number), f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(m[0]) + 0.7152 * f(m[1]) + 0.0722 * f(m[2]); };
    let contraste = 0; try { const cs = getComputedStyle(panel), Lt = lum(cs.color), Lb = lum(cs.backgroundColor); contraste = (Math.max(Lt, Lb) + 0.05) / (Math.min(Lt, Lb) + 0.05); } catch (e) {}
    if (panel) panel.style.display = 'none'; return { boat, tec, vis, panelAntes, panelOculto, popupAtaque, popupCerrado, contraste: Math.round(contraste * 10) / 10 }; }, ll);
  ok(E, 'cómo atacarla: posición de la barca + técnica al llegar', atq && atq.boat && atq.tec && atq.vis, JSON.stringify(atq));
  ok(E, 'cómo atacarla: el popup y el panel nunca se solapan (uno a la vez)', atq && atq.panelAntes && atq.panelOculto && atq.popupAtaque && atq.popupCerrado, JSON.stringify(atq));
  ok(E, 'cómo pescarla: el texto del panel se lee (buen contraste)', atq && atq.contraste >= 4.5, `contraste ${atq && atq.contraste}`);
  await p.evaluate(() => hideSel());
  // captura completa
  await p.evaluate(ll => { openCatch(ll); document.getElementById('cCol').value = 'Verde calabaza'; document.getElementById('cTec').value = 'Texas'; document.getElementById('cSave').click(); }, ll);
  await p.waitForTimeout(5000);
  const c = await p.evaluate(() => { const c = catches[catches.length - 1]; return c && {color: c.color, tec: c.tec, est: c.est, ctx: c.ctx}; });
  ok(E, 'captura guarda color, técnica y condiciones', c && c.color && c.tec && c.ctx && c.ctx.agua != null && c.ctx.tramo, JSON.stringify(c));
  // copia de seguridad: serializar → borrar → restaurar, sin tocar los datos reales al acabar
  const bk = await p.evaluate(async () => {
    const B = window.btCopia; if (!B) return { err: 'no existe btCopia' };
    const idbPut = (db, st, key, val) => new Promise((ok, ko) => { const r = indexedDB.open(db, 1); r.onupgradeneeded = e => { const d = e.target.result; if (!d.objectStoreNames.contains(st)) d.createObjectStore(st); }; r.onsuccess = () => { const d = r.result, t = d.transaction(st, 'readwrite'); t.objectStore(st).put(val, key); t.oncomplete = () => { d.close(); ok(); }; t.onerror = () => ko(t.error); }; r.onerror = () => ko(r.error); });
    const idbGet = (db, st, key) => new Promise(ok => { const r = indexedDB.open(db, 1); r.onupgradeneeded = e => { const d = e.target.result; if (!d.objectStoreNames.contains(st)) d.createObjectStore(st); }; r.onsuccess = () => { const d = r.result, q = d.transaction(st).objectStore(st).get(key); q.onsuccess = () => { d.close(); ok(q.result); }; q.onerror = () => { d.close(); ok(null); }; }; r.onerror = () => ok(null); });
    const idbDel = (db, st, key) => new Promise(ok => { const r = indexedDB.open(db, 1); r.onsuccess = () => { const d = r.result, t = d.transaction(st, 'readwrite'); t.objectStore(st).delete(key); t.oncomplete = () => { d.close(); ok(); }; t.onerror = () => { d.close(); ok(); }; }; r.onerror = () => ok(); });
    // 1) una caché de tiempo NO debe entrar en la copia
    const prevWx = localStorage.getItem('cxwx2'); localStorage.setItem('cxwx2', JSON.stringify({ x: 1 }));
    const excluyeCache = !('cxwx2' in (await B.copiaObj()).datos);
    if (prevWx === null) localStorage.removeItem('cxwx2'); else localStorage.setItem('cxwx2', prevWx);
    // 2) incluye tus datos (si hay capturas guardadas, su clave está)
    const hayCatches = Object.keys((await B.copiaObj()).datos).some(k => k.endsWith('Catches'));
    // 3) round-trip de texto con una clave centinela propia
    const K = '__bt_test_copia__', prev = localStorage.getItem(K); localStorage.setItem(K, 'hola');
    // 4) round-trip de foto (bt-fotos) y sonda (bt-sondas) en IndexedDB
    const FK = '__bt_test_foto__', SK = '__bt_test_sonda__';
    await idbPut('bt-fotos', 'f', FK, new Blob([new Uint8Array([1, 2, 3, 4, 5])], { type: 'image/jpeg' }));
    await idbPut('bt-sondas', 's', SK, { prueba: 123 });
    const snap = JSON.parse(await B.copiaTexto());
    const enCopia = snap.datos[K] === 'hola';
    const fotoEnCopia = !!(snap.idb && snap.idb['bt-fotos'] && snap.idb['bt-fotos'][FK] && snap.idb['bt-fotos'][FK].b);
    const sondaEnCopia = !!(snap.idb && snap.idb['bt-sondas'] && snap.idb['bt-sondas'][SK]);
    localStorage.removeItem(K); await idbDel('bt-fotos', 'f', FK); await idbDel('bt-sondas', 's', SK);  // simula pérdida
    const restaurados = await B.aplicar(snap);
    const recuperado = localStorage.getItem(K) === 'hola';
    const f2 = await idbGet('bt-fotos', 'f', FK), s2 = await idbGet('bt-sondas', 's', SK);
    const fotoRecuperada = f2 instanceof Blob && f2.size === 5, sondaRecuperada = !!(s2 && s2.prueba === 123);
    if (prev === null) localStorage.removeItem(K); else localStorage.setItem(K, prev);  // limpia
    await idbDel('bt-fotos', 'f', FK); await idbDel('bt-sondas', 's', SK);
    return { excluyeCache, hayCatches, enCopia, recuperado, restaurados, fotoEnCopia, sondaEnCopia, fotoRecuperada, sondaRecuperada };
  });
  ok(E, 'copia de seguridad: excluye las cachés de tiempo (wx)', bk && bk.excluyeCache, JSON.stringify(bk));
  ok(E, 'copia de seguridad: guarda tus capturas', bk && bk.hayCatches);
  ok(E, 'copia de seguridad: restaurar recupera los datos borrados', bk && bk.enCopia && bk.recuperado && bk.restaurados > 0, `restaurados ${bk && bk.restaurados}`);
  ok(E, 'copia de seguridad: incluye y restaura las fotos y las sondas (IndexedDB)', bk && bk.fotoEnCopia && bk.sondaEnCopia && bk.fotoRecuperada && bk.sondaRecuperada, JSON.stringify(bk));
  // Home «¿dónde pescar hoy?»: abre, muestra condiciones, y el interruptor para volver a la versión anterior
  const home = await p.evaluate(async () => {
    const H = window.btHome; if (!H) return { err: 'no existe btHome' };
    H.abrir(); await new Promise(r => setTimeout(r, 2500));
    const ov = document.getElementById('btHome');
    const o = { abierta: ov.classList.contains('on'), chips: document.querySelectorAll('#btHome .hChip').length, reabrir: !!document.getElementById('btHomeBtn') };
    H.auto(false); o.off = localStorage.getItem(STKEY + 'HomeOff') === 'true';   // «no abrir al empezar» = como la versión anterior
    H.auto(true);  o.on = localStorage.getItem(STKEY + 'HomeOff') !== 'true';
    H.cerrar();    o.cerrada = !ov.classList.contains('on');
    localStorage.setItem(STKEY + 'HomeOff', 'true');   // dejar desactivada para el resto de la auditoría
    return o;
  });
  ok(E, 'Home «hoy» abre con condiciones y botón para reabrir', home && home.abierta && home.chips >= 2 && home.reabrir, JSON.stringify(home));
  ok(E, 'Home reversible: interruptor «no abrir al empezar» y cerrar', home && home.off && home.on && home.cerrada, JSON.stringify(home));
  // gestor de mapas offline: cuenta lo guardado y lo borra para liberar espacio
  const mm = await p.evaluate(async () => {
    if (!document.getElementById('mmBox')) return { err: 'no mmBox' };
    const C = porEmb('caspe-v3', 'jandula-tiles', 'abraham-tiles'), base = location.href.replace(/[^/]*$/, '');
    let c = await caches.open(C); for (let i = 0; i < 3; i++) await c.put(new Request(base + 'tiles/_t' + i + '.png'), new Response(new Blob([new Uint8Array(1500)])));
    openSheet('mas'); document.getElementById('mmChk').click(); await new Promise(r => setTimeout(r, 500));
    const conMapa = /im[áa]genes/.test(document.getElementById('mmInfo').innerText);
    document.getElementById('mmDel').click(); await new Promise(r => setTimeout(r, 600));
    const keys = (await (await caches.open(C)).keys()).length;
    return { conMapa, borrado: keys < 3 };
  });
  ok(E, 'gestor de mapas offline: cuenta lo guardado y lo borra', mm && mm.conMapa && mm.borrado, JSON.stringify(mm));
  await p.evaluate(() => btDebug.renderStats()); await p.waitForTimeout(300);
  ok(E, 'estadísticas nuevas', /Técnica/.test(await T('.st3')));
  // + Pez rápido
  const n0 = await p.evaluate(() => catches.length);
  await p.evaluate(ll => quickFish(ll), ll); await p.waitForTimeout(4000);
  ok(E, '«+ Pez» guarda y se completa solo', await p.evaluate(n => catches.length === n + 1 && !!catches[catches.length - 1].ctx, n0));
  await p.evaluate(() => { const x = document.getElementById('fishSheet'); if (x) x.style.display = 'none'; });
  // sonda Lowrance
  await p.setInputFiles('#sdFile', `${SIM}/${emb}.sl2`); await p.waitForTimeout(3000);
  ok(E, 'importa registro .sl2', /puntos de/.test(await T('#sdInfo')), await T('#sdInfo'));
  // satélite
  await p.evaluate(() => document.getElementById('satTur').click()); await p.waitForTimeout(4000);
  ok(E, 'satélite: claridad del agua', /Sentinel-2/.test(await T('#satInfo')), await T('#satInfo'));
  await p.evaluate(() => document.getElementById('satNiv').click());
  await esp(() => !/Midiendo/.test(document.getElementById('satNivInfo').innerText), 120000);
  const sn = await T('#satNivInfo'), m = sn.match(/cota ≈ ([\d,]+) m/), cs = m ? parseFloat(m[1].replace(',', '.')) : NaN;
  ok(E, 'satélite: nivel (error < 0,5 m con la imagen simulada)', Math.abs(cs - DATOS.cota_satelite[emb]) < 0.5, sn);
  await p.evaluate(() => document.getElementById('satOff').click());
  // GPX para la sonda
  if (!movil) { const dl = p.waitForEvent('download', {timeout: 15000}).catch(() => null); await p.evaluate(() => document.getElementById('lwGo') && document.getElementById('lwGo').click()); const d = await dl;
    if (d) { const f = await d.path(), s = fs.readFileSync(f, 'utf8'); ok(E, 'GPX para la Lowrance', /<gpx/.test(s) && (s.match(/<wpt/g) || []).length > 10, `${d.suggestedFilename()} · ${(s.match(/<wpt/g) || []).length} waypoints`); }
    else ok(E, 'GPX para la Lowrance', false, 'no se descargó'); }
  // avisos de poca agua simulando la barca
  const av = await p.evaluate(async () => { const D = btDebug; if (!D.PEL || !D.PEL.length || H === null) return 'sin peligros'; const q = D.PEL.find(x => H - x.z > 0 && H - x.z < 1.5); if (!q) return 'sin peligro somero a este nivel';
    lastFix = [q.ll[0] - 0.0003, q.ll[1]]; heading = 0; navSpd = 15; await D.vigilaAgua(); return document.body.innerText.includes('⚠️') ? 'aviso mostrado' : 'SIN aviso'; });
  ok(E, 'aviso de bajos al navegar', av !== 'SIN aviso', av);
  // modo pesca: despacio no pita el aviso de fondo
  const lento = await p.evaluate(async () => { const D = btDebug; const q = D.PEL.find(x => H - x.z > 0 && H - x.z < 1.5); if (!q) return 'sin peligro';
    document.getElementById('alerta') && (document.getElementById('alerta').style.display = 'none'); lastFix = [q.ll[0], q.ll[1]]; navSpd = 0.5; await D.vigilaAgua();
    const a = document.getElementById('alerta'); return a && a.style.display === 'block' && /⚠️/.test(a.innerText) ? 'PITA' : 'callado'; });
  ok(E, 'modo pesca: a 2 km/h no pita el aviso de fondo', lento !== 'PITA', lento);
  // ruta sin nivel: aviso claro
  const sinNivel = await p.evaluate(async () => { const pc = document.getElementById('pct'), v = pc.value; pc.value = ''; pc.dispatchEvent(new Event('input')); lastFix = map.getCenter() && [map.getCenter().lat, map.getCenter().lng];
    goTo(lastFix[0] + 0.002, lastFix[1], 'prueba'); await new Promise(r => setTimeout(r, 800)); const t = document.getElementById('toast').innerText; document.getElementById('navStop').click(); pc.value = v; pc.dispatchEvent(new Event('input')); return t; });
  ok(E, 'ruta sin nivel avisa', /No hay nivel/.test(sinNivel), sinNivel);
  // hombre al agua: sobrevive a una recarga
  await p.evaluate(ll => { lastFix = ll; document.getElementById('mobBtn').click(); }, ll); await p.waitForTimeout(800);
  await p.reload(); await p.waitForTimeout(7000);
  const mob = await p.evaluate(() => ({marca: !!document.querySelector('.leaflet-marker-pane') && document.querySelector('.leaflet-marker-pane').innerHTML.includes('🆘'), aviso: (document.getElementById('alerta') || {}).innerText || ''}));
  ok(E, 'hombre al agua sigue marcado tras recargar', mob.marca && /HOMBRE AL AGUA/.test(mob.aviso), JSON.stringify(mob));
  ok(E, 'sin errores de JavaScript', errs.length === 0, errs.slice(0, 6).join(' | '));
  await ctx.close();
}

// ---------------------------------------------------------------------------------------------------
// SIN CONEXIÓN: «Descargar todo» con internet y después la app sin red (el servidor se apaga de verdad)
// ---------------------------------------------------------------------------------------------------
async function sinConexion(emb, ruta, puerto) {
  const E = emb + '·sin red', os = require('os');
  const srv = spawn('python3', ['-m', 'http.server', String(puerto)], {cwd: RAIZ, stdio: 'ignore'}); await new Promise(r => setTimeout(r, 1200));
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bt-offline-'));
  const ctx = await chromium.launchPersistentContext(dir, {viewport: {width: 390, height: 844}, isMobile: true, hasTouch: true, timezoneId: 'Europe/Madrid',
    geolocation: {latitude: DATOS.puntos[emb][0], longitude: DATOS.puntos[emb][1]}, permissions: ['geolocation']});
  const base = `http://localhost:${puerto}/`, carpeta = ruta.includes('/') ? ruta.slice(0, ruta.lastIndexOf('/') + 1) : '';
  const errs = [], fallidas = new Set();
  // servicios externos simulados (REAL=1 usa los de verdad del IGN y del satélite)
  await ctx.route(/\/\/api\.open-meteo\.com/, r => r.fulfill({json: meteo(r.request().url())}));
  await ctx.route(/archive-api\.open-meteo\.com/, r => r.fulfill({json: archivo(r.request().url())}));
  if (!process.env.REAL) {
    const png = {path: SIM + '/color.png', contentType: 'image/png', headers: {'access-control-allow-origin': '*'}};
    await ctx.route(/ign\.es/, r => r.fulfill(png));
    await ctx.route(/planetarycomputer.*stac.*search/, r => r.fulfill({headers: {'access-control-allow-origin': '*'}, json: {features: [{id: 'S2_PRUEBA', properties: {datetime: '2026-12-08T11:00:00Z', 'eo:cloud_cover': 5}}]}}));
    await ctx.route(/planetarycomputer.*tiles/, r => { const u = r.request().url(), m = u.match(/\/(\d+)\/(\d+)\/(\d+)@1x/), f = `${SIM}/sat/${emb}/${m[1]}/${m[2]}/${m[3]}.png`;
      r.fulfill(u.includes('B03-B08') && fs.existsSync(f) ? {...png, path: f} : u.includes('B03-B08') ? {status: 404, headers: png.headers} : png); });
  }
  try {
    const p = await ctx.newPage();
    p.on('dialog', d => d.accept());
    // «dentro de unos días»: la prueba sin red se repite con el reloj adelantado
    await p.addInitScript(() => { const x = +(localStorage.getItem('__dias') || 0) * 864e5; if (!x) return; const D = Date, F = function (...a) { return new.target ? (a.length ? new D(...a) : new D(D.now() + x)) : new D(D.now() + x).toString(); };
      F.prototype = D.prototype; F.now = () => D.now() + x; F.UTC = D.UTC; F.parse = D.parse; window.Date = F; });
    await p.addInitScript(() => { try { localStorage.setItem('cxHomeOff', 'true'); localStorage.setItem('jdHomeOff', 'true'); } catch (e) {} });
    p.on('pageerror', e => errs.push(e.message));
    // 1. con conexión: abrir, que se instale el service worker, y «Descargar todo»
    await p.goto(base + ruta); await p.evaluate(() => navigator.serviceWorker.ready); await p.reload(); await p.waitForTimeout(4000);
    ok(E, 'service worker instalado y controlando la página', await p.evaluate(() => !!navigator.serviceWorker.controller));
    await p.evaluate(() => { const i = document.getElementById('pct'); if (!i.value) { i.value = 50; i.dispatchEvent(new Event('input')); i.dispatchEvent(new Event('change')); } });
    const t0 = Date.now();
    await p.evaluate(() => document.getElementById('dlAll').click());
    await p.waitForFunction(() => /Todo descargado|Terminado con|Error al descargar/.test(document.getElementById('dlInfo').innerText), null, {timeout: 2400000});
    const dl = await p.$eval('#dlInfo', e => e.innerText);
    ok(E, '«Descargar todo» termina sin fallos', /Todo descargado/.test(dl), `${dl} · ${Math.round((Date.now() - t0) / 1000)} s`);
    await p.waitForFunction(() => !document.getElementById('dlAll').disabled, null, {timeout: 1800000});
    const lis = await p.evaluate(async () => ({R: await btOffline.estado(), info: document.getElementById('ofInfo').innerText}));
    ok(E, '«Descargar todo» deja lista también la previsión, AEMET, mapas antiguos y satélite', lis.R.length >= 6 && lis.R.every(x => x.ok), lis.R.map(x => (x.ok ? '✓ ' : '✗ ') + x.t).join(' | ') + ' ' + lis.info);
    // una foto de otro año guardada
    await p.evaluate(() => btOffline.fotos(['PNOA2015']));
    ok(E, 'guardar la foto de otro año', await p.evaluate(() => ignGuardada('foto', 'PNOA2015')), await p.$eval('#ofFotoI', e => e.innerText));
    // todo lo de tiles.json y los archivos de la app, de verdad en la caché
    const falta = await p.evaluate(async () => {
      const L_ = await (await fetch('tiles.json')).json(), f = [];
      for (const u of L_) if (!(await caches.match(new URL(u, location.href).href))) f.push(u);
      const nucleo = ['index.html', 'extras.js', 'extras2.js', 'extras3.js', 'extras4.js', 'leyenda.js', 'tecnica.js', 'copia.js', 'home.js', 'mapas.js', 'tiempo.js', 'offline.js', 'clima.js', 'vista3d.js', 'detecciones.js', 'lib/leaflet.js', 'lib/three.module.min.js', 'lib/OrbitControls.js', 'tiles.json', 'manifest.json'];
      for (const u of nucleo) if (!(await caches.match(new URL(u, location.href).href, {ignoreSearch: true}))) f.push(u);
      return {n: L_.length, f}; });
    ok(E, 'todas las imágenes y archivos guardados en el móvil', !falta.f.length, falta.f.length ? `faltan ${falta.f.length}: ${falta.f.slice(0, 5).join(', ')}` : `${falta.n} imágenes + la app`);
    // 2. sin conexión: se apaga el servidor y se corta la red
    srv.kill(); await new Promise(r => setTimeout(r, 500)); await ctx.setOffline(true);
    const L_ = new Set(JSON.parse(fs.readFileSync(path.join(RAIZ, carpeta, 'tiles.json'))));
    ctx.on('requestfailed', r => { const u = r.url(); if (u.startsWith(base) && !r.serviceWorker()) {   // lo que pide la página (los intentos de red del service worker no cuentan: luego sirve lo guardado)
 const rel = u.slice(base.length).split('?')[0], enApp = rel.startsWith(carpeta) ? rel.slice(carpeta.length) : null; if (enApp === null || L_.has(enApp) || !enApp.startsWith('tiles/')) fallidas.add(rel); } });
    const tc0 = Date.now(); await p.reload({waitUntil: 'load', timeout: 120000}); const tCarga = (Date.now() - tc0) / 1000; await p.waitForTimeout(5000);
    ok(E, 'abre rápido sin conexión (con todo descargado)', tCarga < 15, `${tCarga.toFixed(1)} s`);
    ok(E, 'la app abre sin conexión', await p.evaluate(() => typeof map !== 'undefined' && !!document.getElementById('bar').children.length));
    ok(E, 'conserva el nivel y pinta el embalse', await p.evaluate(() => H !== null && document.getElementById('pct').value !== ''), await p.$eval('#pct', e => e.value));
    for (const c of ['iso', 'hist', 'hoy', 'foto']) {
      const r = await p.evaluate(async c => { setCarta(c); map.setView(map.getCenter(), 15); await new Promise(r => setTimeout(r, 3500));
        // capas de imagen visibles (fotos, relieve, colores del fondo): cada tesela es un canvas; se mira que tenga dibujo
        const vis = [...document.querySelectorAll('.leaflet-pane .leaflet-layer')].filter(l => +getComputedStyle(l).opacity > 0.05 && getComputedStyle(l.parentNode).display !== 'none');
        const r0 = map.getContainer().getBoundingClientRect(); let n = 0, ok = 0;
        for (const l of vis) for (const t of l.querySelectorAll('canvas.leaflet-tile, img.leaflet-tile')) { const b = t.getBoundingClientRect();
          if (b.right < r0.left || b.left > r0.right || b.bottom < r0.top || b.top > r0.bottom) continue; n++;
          if (t.tagName === 'IMG') { if (t.complete && t.naturalWidth) ok++; continue; }
          const d = t.getContext('2d').getImageData(0, 0, t.width, t.height).data; for (let i = 3; i < d.length; i += 4 * 97) if (d[i]) { ok++; break; } }
        return {n, ok, capas: vis.length}; }, c);
      ok(E, `mapa «${c}» sin conexión: se ven las imágenes`, r.n > 0 && r.ok / r.n > 0.6, `${r.ok} de ${r.n} teselas con dibujo en ${r.capas} capas`);
    }
    await p.evaluate(() => setCarta('iso'));
    ok(E, 'estructuras y marcas de pesca', await p.evaluate(() => DET.puntos.length > 0 && document.querySelectorAll('.det-ico').length > 0));
    const term = await p.evaluate(async () => { try { await btTermo.actualiza(); } catch (e) {} const R = btTermo.HOY; return R ? {n: R.zonas.length, f: R.EST.f} : null; });
    ok(E, 'agua caliente/fría y zonas 🎯 sin conexión', term && term.n > 0, term ? `${term.n} zonas · ${term.f}` : await p.$eval('#tmInfo', e => e.innerText));
    ok(E, 'dónde pescar hoy ⭐ sin conexión', await p.evaluate(() => { btDebug2.pintaSitios(); return btDebug2.SITIOS().length > 0; }));
    ok(E, 'leyenda sin conexión', await p.evaluate(() => document.querySelectorAll('#leyenda .lgF').length > 50));
    // funciones nuevas sin conexión (solo con GPS): técnica recomendada, Home, cómo atacar y gestor de mapas
    const sn = await p.evaluate(async pt => { const r = {};
      btDebug2.pintaSitios(); const S = btDebug2.SITIOS(); r.tecnica = !!(S[0] && S[0].tec && /🎣/.test(S[0].tec.linea));
      try { window.btHome && btHome.abrir(); await new Promise(x => setTimeout(x, 2500)); } catch (e) {}
      r.home = !!(document.getElementById('btHome') && document.getElementById('btHome').classList.contains('on') && document.querySelectorAll('#btHome .hChip').length >= 2);
      try { window.btHome && btHome.cerrar(); } catch (e) {}
      try { await btAtaque(pt[0], pt[1], 'punta'); await new Promise(x => setTimeout(x, 400)); } catch (e) {}
      r.ataque = !!(window._atq && window._atq.boat && window._atq.tec && /Cómo pescarlo/.test(window._atq.tec.det));
      try { openSheet('mas'); document.getElementById('mmChk').click(); await new Promise(x => setTimeout(x, 2500)); } catch (e) {}
      r.mapas = /im[áa]genes/.test((document.getElementById('mmInfo') || {}).innerText || '');
      return r; }, DATOS.puntos[emb]);
    ok(E, 'técnica recomendada sin conexión', sn.tecnica, JSON.stringify(sn));
    ok(E, 'Home «dónde pescar hoy» sin conexión', sn.home, JSON.stringify(sn));
    ok(E, 'cómo atacar (punto de barca + técnica) sin conexión', sn.ataque, JSON.stringify(sn));
    ok(E, 'gestor de mapas lee lo guardado sin conexión', sn.mapas, JSON.stringify(sn));
    // lo que antes necesitaba conexión: capas externas guardadas, a varios zooms
    const capa = async (nombre, pon, quita, clase) => { for (const z of [13, 15, 17]) {
      const r = await p.evaluate(async ({pt, z, pon, clase}) => { map.setView(pt, z, {animate: false}); await new Function('return (async()=>{' + pon + '})()')(); await new Promise(x => setTimeout(x, 3000));
        const R0 = map.getContainer().getBoundingClientRect(), T = [...document.querySelectorAll(clase)].filter(t => { const b = t.getBoundingClientRect(); return b.right > R0.left && b.left < R0.right && b.bottom > R0.top && b.top < R0.bottom; });
        const con = t => { if (t.tagName === 'IMG') return t.complete && t.naturalWidth > 0; const d = t.getContext('2d').getImageData(0, 0, t.width, t.height).data; for (let i = 3; i < d.length; i += 4 * 31) if (d[i]) return true; return false; };
        const c = map.latLngToContainerPoint(pt), cen = T.filter(t => { const b = t.getBoundingClientRect(); return b.left <= R0.left + c.x && b.right >= R0.left + c.x && b.top <= R0.top + c.y && b.bottom >= R0.top + c.y; });
        return {n: T.length, ok: T.filter(con).length, centro: cen.some(con)}; }, {pt: DATOS.puntos[emb], z, pon, clase});
      ok(E, `${nombre} sin conexión (zoom ${z})`, r.centro && r.ok > 0, `${r.ok} de ${r.n} imágenes`); await p.evaluate(q => new Function(q)(), quita); } };
    await capa('mapa antiguo del IGN', 'showMtn.checked=true; updMtn();', 'showMtn.checked=false; updMtn();', '.leaflet-mtn-pane img.leaflet-tile');
    await capa('foto de otro año', "yearSel.value='PNOA2015'; yearSel.onchange();", "yearSel.value=''; yearSel.onchange();", '.leaflet-hist-pane img.leaflet-tile');
    await capa('claridad del agua (satélite)', "await document.getElementById('satTur').onclick();", "document.getElementById('satOff').click();", '.leaflet-bt3-pane canvas.leaflet-tile');
    await capa('agua fría y caliente (satélite)', "await document.getElementById('satTmp').onclick();", "document.getElementById('satOff').click();", '.leaflet-bt3-pane canvas.leaflet-tile');
    await p.evaluate(() => document.getElementById('satNiv').onclick());
    ok(E, 'nivel por satélite guardado', /cota ≈/.test(await p.$eval('#satNivInfo', e => e.innerText)), await p.$eval('#satNivInfo', e => e.innerText));
    ok(E, 'sin conexión no se ofrece nada que no funcione', await p.evaluate(() => { openSheet('tiempo'); const v = [...document.querySelectorAll('#side a[href^="http"]')].filter(a => { let e = a; while (e && e.id !== 'side') { if (e.classList.contains('soloRed') && getComputedStyle(e).display === 'none') return false; e = e.parentElement; } return true; });
      const y = [...yearSel.options].filter(o => o.value && !o.disabled).map(o => o.value); closeSheet(); return v.length === 0 && y.join() === 'PNOA2015'; }));
    // tres días después, todavía sin conexión: la previsión guardada sigue cubriendo el día
    await p.evaluate(() => localStorage.setItem('__dias', '3')); await p.reload({waitUntil: 'load', timeout: 120000}); await p.waitForTimeout(7000);
    const d3 = await p.evaluate(async () => { const T = q => document.querySelector(q).innerText; try { btHome.abrir(); } catch (e) {} await new Promise(r => setTimeout(r, 1500)); const home = T('#btHome'); btHome.cerrar(); btTecnica._reset && btTecnica._reset();
      const c = btTecnica.ahora(); return {wx: /hPa/.test(T('#wx')) && document.querySelectorAll('#wx tr').length > 5, viento: /km\/h/.test(home), aemet: document.querySelectorAll('#ofAemet tr').length > 2, mod: document.querySelectorAll('#ofMod tr').length > 2 && /no coinciden|coinciden/.test(T('#ofMod')),
        niebla: /humedad/.test(T('#nb3')), tipico: /Lo normal/.test(T('#vt3')), tormenta: /(Próximas 3 h|Aviso).*Es de hace 3 días/s.test(T('#torInfo')), motor: c.v != null && c.pres != null && c.nub != null, fecha: diaLocal()}; });
    for (const [k, n] of [['wx', 'previsión por horas'], ['viento', 'viento en la Home'], ['aemet', 'AEMET'], ['mod', 'comparación de modelos'], ['niebla', 'humedad y niebla'], ['tipico', 'viento típico'], ['tormenta', 'alarma de tormenta'], ['motor', 'motor de técnicas con viento, presión y nubes']]) ok(E, `3 días después sin conexión: ${n}`, d3[k], JSON.stringify(d3));
    await p.evaluate(() => { openSheet('tiempo'); }); await p.waitForTimeout(500); await p.screenshot({path: `${CAP}/${emb}_sin_red_tiempo.png`}); await p.evaluate(() => closeSheet());
    const nav = await p.evaluate(async pt => { const l = btDebug2.SITIOS().map(x => x.ll).filter(x => distM(x, pt) > 300).sort((a, b) => distM(a, pt) - distM(b, pt))[0]; goTo(l[0], l[1], 'Prueba'); for (let i = 0; i < 40 && !(navRoute && !routing); i++) await new Promise(r => setTimeout(r, 500)); await new Promise(r => setTimeout(r, 500)); return (navRoute && navRoute.pts ? 'ruta de ' + Math.round(navRoute.len) + ' m · ' : 'SIN RUTA · ') + document.getElementById('navBox').innerText; }, DATOS.puntos[emb]);
    ok(E, 'ir en barca sin conexión: calcula la ruta por el agua a otro sitio', /^ruta de [1-9]\d\d+ m/.test(nav) && /llegas a las/.test(nav), nav.replace(/\n+/g, ' '));
    const tc = await p.evaluate(async () => { const n = catches.length; document.getElementById('fishBtn').click(); await new Promise(r => setTimeout(r, 800));
      await new Promise(r => setTimeout(r, 1500)); const b = document.getElementById('cSave'); if (b && b.offsetParent) b.click(); await new Promise(r => setTimeout(r, 500)); return catches.length - n; });
    ok(E, 'apuntar una captura sin conexión', tc >= 1, `+${tc}`);
    await p.evaluate(() => document.getElementById('btn3d').click());
    const v3 = await p.waitForFunction(() => document.getElementById('v3dLoad') && document.getElementById('v3dLoad').style.display === 'none' && /Vista 3D/.test(document.getElementById('v3dInfo').innerText), null, {timeout: 90000}).then(() => true).catch(() => false);
    ok(E, 'vista 3D sin conexión', v3, await p.$eval('#v3dInfo', e => e.innerText).catch(() => 'no se abrió'));
    await p.screenshot({path: `${CAP}/${emb}_sin_red_3d.png`});
    await p.evaluate(() => { const b = document.getElementById('v3dBack'); if (b) b.click(); });
    await p.waitForTimeout(800); await p.screenshot({path: `${CAP}/${emb}_sin_red.png`});
    // la portada y el otro embalse no descargado: la portada abre; el otro avisa sin romper
    const pi = await ctx.newPage(); pi.on('pageerror', e => errs.push('inicio: ' + e.message));
    await pi.goto(base + 'inicio.html').catch(() => {}); await pi.waitForTimeout(1500);
    ok(E, 'la portada abre sin conexión', /Bass Tracking/i.test(await pi.content()));
    await pi.close();
    ok(E, 'ninguna imagen ni archivo de la app falla sin conexión', !fallidas.size, [...fallidas].slice(0, 8).join(', '));
    ok(E, 'sin errores de JavaScript sin conexión', !errs.length, errs.slice(0, 3).join(' | '));
  } finally { await ctx.close(); srv.kill(); fs.rmSync(dir, {recursive: true, force: true}); }
}

// Primera apertura con Open-Meteo cortado (429): la app tira de la reserva de AEMET, y la Home se completa sola
async function sinPrevision(browser, emb, ruta) {
  const E = emb + '·sin Open-Meteo', ctx = await browser.newContext({viewport: {width: 393, height: 852}, isMobile: true, hasTouch: true, timezoneId: 'Europe/Madrid'}), p = await ctx.newPage(), errs = [];
  try {
    p.on('pageerror', e => errs.push(e.message));
    await ctx.route(/open-meteo\.com/, r => r.fulfill({status: 429, json: {error: true}, headers: {'access-control-allow-origin': '*'}}));
    await ctx.route(/niveles\.json/, r => { const j = JSON.parse(fs.readFileSync(path.join(RAIZ, 'niveles.json')));   // horas alrededor de ahora, para que la prueba valga cualquier día
      for (const a of Object.values(j.aemet)) a.horas = Array.from({length: 47}, (_, i) => ({t: new Date(Date.now() + (i - 6) * 36e5).toLocaleString('sv-SE', {timeZone: 'Europe/Madrid'}).slice(0, 13).replace(' ', 'T') + ':00', v: 14, dir: 'E', racha: 22, temp: 12, hr: 60, mm: 0, cielo: 'Poco nuboso'}));
      r.fulfill({json: j}); });
    await p.goto(`http://localhost:${PORT}/${ruta}`, {waitUntil: 'commit'});
    const lista = await p.waitForFunction(() => { const h = document.getElementById('btHome'); return h && h.classList.contains('on') && /cota/.test(h.innerText) && /14 km\/h/.test(h.innerText) && [...h.querySelectorAll('.hDonde')].length && [...h.querySelectorAll('.hDonde')].every(e => /presa/.test(e.innerText)) && h.querySelector('#hZonas .hGo') && !window._mal && (window._mal = btTermo.HOY.sinNivel || Math.abs(btTermo.HOY.h - H) > 0.3 ? 'zonas de otro nivel' : '', !window._mal); }, null, {timeout: 40000}).then(() => true).catch(() => false);
    ok(E, 'la Home se completa sola: nivel, viento de AEMET y dónde está cada sitio', lista, (await p.$eval('#btHome', e => e.innerText)).replace(/\n+/g, ' / ').slice(0, 200));
    ok(E, 'la Home nunca enseña zonas calculadas con otro nivel', !(await p.evaluate(() => window._mal)), await p.evaluate(() => `${btTermo.HOY.h} / ${H}`));
    if (emb === 'abraham') {   // normas de la CH Guadiana: aviso en portada y normativa, y ningún sitio ni zona en la franja prohibida
      const n = await p.evaluate(async () => { btHome.abrir && btHome.abrir(); await new Promise(x => setTimeout(x, 1500)); const h = document.getElementById('btHome'); const t = h ? h.innerText : document.body.innerText;
        const zs = [...((btTermo.HOY || {}).zonas || []).map(z => z.ll), ...(btDebug2.SITIOS().map(s => s.ll))]; const isla = META.pesca.islas[0].p;
        return { motor: /motor/i.test(t) && /prohibid|no se puede/i.test(t), norma: /motor de gasolina ni di/i.test(document.body.textContent) && /metales pesados/i.test(document.body.textContent), n: zs.length, mal: zs.filter(btProhibida).length, presa: btProhibida([39.3697, -4.2530]), isla: btProhibida(isla), libre: btProhibida([39.385, -4.250]) }; });
      ok(E, 'Torre de Abraham: aviso de motor prohibido y ningún sitio a menos de 200 m de la presa ni 50 m de islas', n.motor && n.norma && n.n > 3 && !n.mal && n.presa && n.isla && !n.libre, JSON.stringify(n)); }
    const r = await p.evaluate(async () => { btHome.cerrar(); await new Promise(x => setTimeout(x, 400)); const a = document.getElementById('btHomeBtn').getBoundingClientRect(), b = document.getElementById('chip').getBoundingClientRect(), m = porEmb([41.3692, 0.2726], [38.2256, -3.9739], [39.3690, -4.2530]), c = await btDebug3.contextoAgua(m[0], m[1]);
      return {pisa: !(a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top), km: c && c.km, tor: document.getElementById('torInfo').innerText, wx: document.getElementById('wx').innerText.includes('AEMET')}; });
    ok(E, 'el botón «Hoy» no queda tapado', !r.pisa); ok(E, 'los kilómetros se cuentan desde el muro de la presa', r.km != null && r.km < 0.15, r.km + ' km');
    const n = await p.evaluate(async () => { const pa = () => { const e = document.getElementById('atqPanel'); return e && e.style.display === 'block' ? e.getBoundingClientRect() : null; }, w = ms => new Promise(x => setTimeout(x, ms));
      let q = btTermo.HOY.zonas[0].ll; await btAtaque(q[0], q[1]); await w(1500); const a = window._atq; if (!a) return {err: 'sin ataque'};
      lastFix = a.boat; await RUTA.load(); goTo(a.boat[0], a.boat[1], 'Posición de ataque'); await w(5500); lastFix = a.boat; updNav(); await w(5000);
      let al = document.getElementById('alerta'); if (!al) { al = document.createElement('div'); al.id = 'alerta'; al.textContent = '⚠️ Poca agua'; document.body.appendChild(al); } al.style.display = 'block'; const A = al.getBoundingClientRect(), P = pa(), N = document.getElementById('navBox');
      return {panel: !!P, pisa: P && A.bottom > P.top && A.top < P.bottom, nav: N.innerText.slice(0, 40), alto: N.offsetHeight}; });
    ok(E, 'al llegar: tarjeta pequeña, panel de cómo pescarlo y ningún aviso encima', n.panel && !n.pisa && /Has llegado/.test(n.nav) && n.alto < 90, JSON.stringify(n));
    // agua medida por el pescador: se apunta SIN CONEXIÓN desde la Home y cambia técnica, color, profundidad y zonas
    await ctx.setOffline(true); const ag = {};
    for (const [cl, t] of [['clara', '12,5'], ['turbia', '12,5']]) {
      await p.evaluate(() => { map.closePopup(); btHome.abrir(); }); await p.locator('#btHome .hToca').nth(1).click(); await p.click('#aqOk'); const vacio = await p.$eval('#aqMal', e => e.innerText);
      await p.fill('#aqTemp', t); await p.click(`#aguaDlg [data-c=${cl}]`); await p.click('#aqOk'); await p.waitForSelector('#aguaDlg', {state: 'detached', timeout: 60000}); await p.waitForTimeout(2500);
      ag[cl] = await p.evaluate(() => { const c = {L: -0.6, noche: false}, f = btDebug2.estacion(btDebug2.tempAgua(store.get(STKEY + 'wx2')).t, 0).f, r = btTecnica.para({tipo: 'punta', prof: 5}, {fase: f, c}), h = document.querySelector('#btHome .hCond').innerText;
        return {t: btDebug2.tempAgua(store.get(STKEY + 'wx2')).t, fr: btTermo.HOY.EST.d, tec: r.principal, col: r.color, por: r.por.join(), h, z: btTermo.HOY.zonas.map(z => z.d).reduce((a, b) => a + b, 0) / btTermo.HOY.zonas.length}; }); ag[cl].vacio = vacio; }
    await ctx.setOffline(false); const c1 = ag.clara, c2 = ag.turbia, aj = JSON.stringify(ag).slice(0, 700);
    ok(E, 'apuntar el agua sin conexión: se ve en la Home y no deja guardar vacío', /12,5 °C/.test(c2.h) && /Turbia/.test(c2.h) && /Clara/.test(c1.h) && /Pon la temperatura/.test(c1.vacio) && Math.abs(c2.t - 12.5) < 0.05, aj);
    ok(E, 'agua turbia: cambia técnica y color, y busca más somero que con agua clara', c1.tec !== c2.tec && /chartreuse|negro|dorado/.test(c2.col) && !/chartreuse|negro/.test(c1.col) && /turbia/.test(c2.por) && c2.fr[0] < c1.fr[0] && c2.fr[1] < c1.fr[1] && c2.z < c1.z, aj);
    const v = await p.evaluate(() => { const g = store.get(STKEY + 'AguaClar'), r = []; for (const d of [2, 9, 15]) { store.set(STKEY + 'AguaClar', {c: 'muy', ts: Date.now() - d * 864e5}); const c = btAgua.claridad(); r.push(c && c.c === 'muy' ? +c.peso.toFixed(2) : null); } store.set(STKEY + 'AguaClar', g); return r; });
    ok(E, 'la claridad apuntada caduca: entera 2 días, menos a los 9, nada a los 15', emb === 'jandula' ? v[2] === null : v[0] === 1 && v[1] > 0.3 && v[1] < 0.6 && v[2] === null, JSON.stringify(v));
    const zf = await p.evaluate(async () => { const o = []; for (const z of btTermo.HOY.zonas) { const c = await btDebug.cotaVaso(z.ll), d = c && !c.tierra ? H - c.z : -99, q = await btDebug2.ataque(z.ll); o.push([+z.d.toFixed(1), +d.toFixed(1), q.best ? +q.best.prof.toFixed(1) : null]); } return o; });
    ok(E, 'cada zona está en agua de verdad, con la profundidad que dice y sitio para la barca', zf.length >= 3 && zf.every(z => Math.abs(z[0] - z[1]) < 1 && z[2] >= 1.5), JSON.stringify(zf));
    ok(E, 'la previsión y la alarma de tormenta usan AEMET y lo dicen', r.wx && /22 km\/h/.test(r.tor), JSON.stringify(r)); ok(E, 'sin errores de JavaScript', !errs.length, errs.join(' | '));
  } finally { await ctx.close(); }
}

(async () => {
  const srv = spawn('python3', ['-m', 'http.server', String(PORT)], {cwd: RAIZ, stdio: 'ignore'}); await new Promise(r => setTimeout(r, 1200));
  const b = await chromium.launch();
  try { if (!process.env.SOLO_OFFLINE) for (const [emb, ruta] of [['caspe', 'index.html'], ['jandula', 'jandula/index.html'], ['abraham', 'abraham/index.html']].filter(x => !process.env.EMB || x[0] === process.env.EMB)) for (const movil of [true, false]) {
    try { await app(b, emb, ruta, movil); } catch (e) { ok(emb, 'la prueba terminó sin romperse', false, e.message); } }
    if (!process.env.SOLO_OFFLINE) for (const [emb, ruta] of [['caspe', 'index.html'], ['jandula', 'jandula/index.html'], ['abraham', 'abraham/index.html']].filter(x => !process.env.EMB || x[0] === process.env.EMB)) try { await sinPrevision(b, emb, ruta); } catch (e) { ok(emb, 'la prueba sin Open-Meteo terminó sin romperse', false, e.message); }
    if (!process.env.SIN_OFFLINE) for (const [emb, ruta, pu] of [['caspe', 'index.html', 8793], ['jandula', 'jandula/index.html', 8794], ['abraham', 'abraham/index.html', 8795]].filter(x => !process.env.EMB || x[0] === process.env.EMB)) {
      try { await sinConexion(emb, ruta, pu); } catch (e) { ok(emb + '·sin red', 'la prueba sin conexión terminó sin romperse', false, e.message); } } }
  finally { await b.close(); srv.kill(); }
  informe.push(`\nRESUMEN: ${oks} OK · ${fallos} FALLOS`); console.log(`\nRESUMEN: ${oks} OK · ${fallos} FALLOS`);
  fs.writeFileSync(path.join(__dirname, 'informe.txt'), informe.join('\n')); process.exit(fallos ? 1 : 0);
})();
