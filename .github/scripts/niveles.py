"""Lee el % de llenado de Mequinenza (Caspe) y del Jándula en embalses.net y escribe niveles.json.
Lo ejecuta cada día .github/workflows/niveles.yml; la app lo usa para poner el nivel automáticamente."""
import json, re, html, sys, urllib.request, datetime
EMB = {'caspe': 'https://www.embalses.net/pantano-298-mequinenza.html',
       'jandula': 'https://www.embalses.net/pantano-362-jandula.html'}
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
json.dump(out, open('niveles.json', 'w'), ensure_ascii=False, indent=1)
sys.exit(1 if err == len(EMB) else 0)
