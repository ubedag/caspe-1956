"""Lee el % de llenado de Mequinenza (Caspe), del Jándula y de Torre de Abraham en embalses.net y escribe niveles.json.
Lo ejecuta cada día .github/workflows/niveles.yml; la app lo usa para poner el nivel automáticamente."""
import io, json, re, html, sys, tarfile, urllib.request, datetime
import xml.etree.ElementTree as ET
EMB = {'caspe': 'https://www.embalses.net/pantano-298-mequinenza.html',
       'jandula': 'https://www.embalses.net/pantano-362-jandula.html',
       'abraham': 'https://www.embalses.net/pantano-592-torre-de-abraham.html'}
def num(x): return float(x.replace('.', '').replace(',', '.'))
def lee(url):
    req = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0 (Bass Tracking; nivel diario)'})
    s = urllib.request.urlopen(req, timeout=60).read().decode('utf-8', 'ignore')
    t = re.sub(r'<(script|style)[^>]*>.*?</\1>', '', s, flags=re.S); t = html.unescape(re.sub(r'<[^>]+>', '\n', t))
    L = [x.strip() for x in t.split('\n') if x.strip()]
    i = next(k for k, x in enumerate(L) if x.startswith('Agua embalsada'))
    fecha = re.search(r'\((\d{2})-(\d{2})-(\d{4})\)', L[i]).groups()
    hm3 = num(L[i+1]); pct = num(L[i+4])
    cap = None
    for k in range(i, i+30):
        if L[k].startswith('Capacidad'): cap = num(L[k+1]); break
    if not (0 <= pct <= 100): raise ValueError('porcentaje fuera de rango')
    # lecturas de las últimas horas y días (vienen del SAIH): fecha hora, hm3, %, variación
    hist = {}
    for k in range(max(0, i-80), i):
        m = re.fullmatch(r'(\d{2})-(\d{2})-(\d{4}) (\d{2}):(\d{2})', L[k])
        if m and k+2 < i and L[k+2].endswith('%'):
            try: hist[f'{m[3]}-{m[2]}-{m[1]}T{m[4]}:{m[5]}'] = [num(L[k+1]), num(L[k+2].rstrip('%'))]
            except ValueError: pass
    # semana anterior (cálculo del boletín): sirve de punto de hace 7 días
    for k in range(i, min(len(L), i+60)):
        if L[k].startswith('Semana anterior'):
            try:
                d = datetime.date(int(fecha[2]), int(fecha[1]), int(fecha[0])) - datetime.timedelta(days=7)
                hist.setdefault(d.isoformat()+'T00:00', [num(L[k+1]), num(L[k+4])])
            except Exception: pass
            break
    hist.setdefault(f'{fecha[2]}-{fecha[1]}-{fecha[0]}T00:00', [hm3, pct])
    ult = max(hist)
    return {'pct': round(hist[ult][1], 2), 'hm3': round(hist[ult][0], 1), 'capacidad': cap,
            'fecha': ult[:10], 'hora': ult[11:], 'semanal': {'fecha': f'{fecha[2]}-{fecha[1]}-{fecha[0]}', 'hm3': hm3, 'pct': pct},
            'fuente': 'embalses.net (SAIH)', 'leido': datetime.datetime.now(datetime.timezone.utc).strftime('%Y-%m-%dT%H:%MZ'), '_hist': hist}
try: old = json.load(open('niveles.json'))
except Exception: old = {}
out = dict(old); err = 0
for k, u in EMB.items():
    try:
        r = lee(u); h = dict((old.get(k) or {}).get('hist') and {a: [b, c] for a, b, c in old[k]['hist']} or {})
        h.update(r.pop('_hist')); lim = (datetime.date.today() - datetime.timedelta(days=400)).isoformat()
        r['hist'] = [[a, *h[a]] for a in sorted(h) if a >= lim]; out[k] = r; print(k, r['pct'], r['fecha'], len(r['hist']), 'lecturas')
    except Exception as e: err += 1; print('ERROR', k, e, file=sys.stderr)
# ---- AEMET: predicción del municipio (7 días) y avisos oficiales, para verlos en la app sin conexión ----
# puntos: por cada embalse, los que se comparan con el polígono de cada aviso
AEMET = {'caspe': {'id': '50074', 'area': 'AFAC62', 'puntos': [(41.302, -0.044), (41.234, -0.039), (41.37, 0.27)]},
         'jandula': {'id': '23005', 'area': 'AFAC61', 'puntos': [(38.29, -3.945), (38.23, -3.97)]},
         'abraham': {'id': '13072', 'area': 'AFAC68', 'puntos': [(39.39, -4.25), (39.37, -4.255)]}}
def baja(url):
    return urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0 (Bass Tracking; prevision diaria)'}), timeout=60).read()
def ent(x):
    try: return int(x)
    except (TypeError, ValueError): return None
def dentro(pt, pol):
    y, x = pt; r = False
    for (y1, x1), (y2, x2) in zip(pol, pol[1:] + pol[:1]):
        if (y1 > y) != (y2 > y) and x < (x2 - x1) * (y - y1) / (y2 - y1) + x1: r = not r
    return r
def prediccion(cod):
    raiz = ET.fromstring(baja(f'https://www.aemet.es/xml/municipios/localidad_{cod}.xml')); dias = []
    for d in raiz.iter('dia'):
        # viento más fuerte del día y su dirección; en los periodos vacíos AEMET no pone valor
        vs = [(ent(v.findtext('velocidad')), (v.findtext('direccion') or '').strip()) for v in d.findall('viento')]
        vs = [v for v in vs if v[0] is not None]; v = max(vs, key=lambda a: a[0]) if vs else (None, '')
        ra = [ent(r.text) for r in d.findall('racha_max')]; pp = [ent(r.text) for r in d.findall('prob_precipitacion')]
        ci = {c.get('periodo') or '00-24': c.get('descripcion') for c in d.findall('estado_cielo') if c.get('descripcion')}
        dias.append({'f': d.get('fecha')[:10], 'max': ent(d.findtext('temperatura/maxima')), 'min': ent(d.findtext('temperatura/minima')),
                     'v': v[0], 'dir': v[1], 'racha': max([r for r in ra if r is not None], default=None), 'pp': max([r for r in pp if r is not None], default=None),
                     'cielo': ci.get('00-24') or ci.get('12-24') or ci.get('12-18') or next(iter(ci.values()), '')})
    if not dias: raise ValueError('AEMET sin días')
    nombre = raiz.findtext('nombre') or ''
    try: nombre = nombre.encode('latin-1').decode('utf-8')   # AEMET manda algunos nombres con doble codificación
    except UnicodeError: pass
    return nombre, raiz.findtext('elaborado'), dias
def horas(cod):
    # hora a hora de las próximas ~48 h: reserva de la app si Open-Meteo no responde
    raiz = ET.fromstring(baja(f'https://www.aemet.es/xml/municipios_h/localidad_h_{cod}.xml')); out = {}
    dec = lambda x: 0.0 if (x or '').strip() == 'Ip' else (float(x) if re.fullmatch(r'-?\d+(\.\d+)?', (x or '').strip()) else None)
    for d in raiz.iter('dia'):
        for e in d:
            h = e.get('periodo') or ''
            if len(h) != 2: continue
            o = out.setdefault(f"{d.get('fecha')[:10]}T{h}:00", {})
            if e.tag == 'viento': o['v'] = ent(e.findtext('velocidad')); o['dir'] = (e.findtext('direccion') or '').strip()
            elif e.tag == 'racha_max': o['racha'] = ent(e.text)
            elif e.tag == 'temperatura': o['temp'] = ent(e.text)
            elif e.tag == 'humedad_relativa': o['hr'] = ent(e.text)
            elif e.tag == 'precipitacion': o['mm'] = dec(e.text)
            elif e.tag == 'estado_cielo': o['cielo'] = e.get('descripcion') or ''
    r = [{'t': t, **out[t]} for t in sorted(out) if out[t].get('v') is not None]
    if not r: raise ValueError('AEMET sin horas')
    return r
def avisos(area, puntos):
    rss = baja(f'https://www.aemet.es/documentos_d/eltiempo/prediccion/avisos/rss/CAP_{area}_RSS.xml').decode('utf-8')
    tgz = re.search(r'https://[^<\s]+\.tar\.gz', rss)
    if not tgz: raise ValueError('AEMET sin fichero de avisos')
    N = '{urn:oasis:names:tc:emergency:cap:1.2}'; out = []
    with tarfile.open(fileobj=io.BytesIO(baja(tgz[0])), mode='r:gz') as t:
        for m in t.getmembers():
            if not m.isfile() or not m.name.endswith('.xml'): continue
            for i in ET.fromstring(t.extractfile(m).read()).iter(N + 'info'):
                if i.findtext(N + 'language') != 'es-ES': continue
                nivel = next((p.findtext(N + 'value') for p in i.iter(N + 'parameter') if p.findtext(N + 'valueName') == 'AEMET-Meteoalerta nivel'), 'verde')
                if nivel == 'verde': continue
                for a in i.iter(N + 'area'):
                    pol = [[tuple(map(float, c.split(','))) for c in (q.text or '').split()] for q in a.iter(N + 'polygon')]
                    if any(dentro(pt, q) for pt in puntos for q in pol if q):
                        out.append({'nivel': nivel, 'que': i.findtext(N + 'event'), 'zona': a.findtext(N + 'areaDesc'), 'ini': i.findtext(N + 'onset'),
                                    'fin': i.findtext(N + 'expires'), 'txt': (i.findtext(N + 'description') or '')[:300]})
    return sorted(out, key=lambda a: a['ini'] or '')
ae = dict(old.get('aemet') or {})
for k, c in AEMET.items():
    r = dict(ae.get(k) or {}); ahora = datetime.datetime.now(datetime.timezone.utc).strftime('%Y-%m-%dT%H:%MZ')
    try: r['nombre'], r['elaborado'], r['dias'] = prediccion(c['id']); r['id'] = c['id']
    except Exception as e: print('ERROR AEMET predicción', k, e, file=sys.stderr)
    try: r['horas'] = horas(c['id'])
    except Exception as e: print('ERROR AEMET horas', k, e, file=sys.stderr)
    try: r['avisos'] = avisos(c['area'], c['puntos']); r['avisosLeido'] = ahora
    except Exception as e: print('ERROR AEMET avisos', k, e, file=sys.stderr)
    if r: ae[k] = r; print('AEMET', k, len(r.get('dias', [])), 'días ·', len(r.get('horas', [])), 'horas ·', len(r.get('avisos', [])), 'avisos')
if ae: out['aemet'] = ae
json.dump(out, open('niveles.json', 'w'), ensure_ascii=False, indent=1)
sys.exit(1 if err == len(EMB) else 0)
