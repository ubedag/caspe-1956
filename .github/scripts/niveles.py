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
    return {'pct': round(pct, 1), 'hm3': round(hm3), 'capacidad': cap,
            'fecha': f'{fecha[2]}-{fecha[1]}-{fecha[0]}', 'fuente': 'embalses.net', 'leido': datetime.datetime.now(datetime.timezone.utc).strftime('%Y-%m-%dT%H:%MZ')}
try: old = json.load(open('niveles.json'))
except Exception: old = {}
out = dict(old); err = 0
for k, u in EMB.items():
    try: out[k] = lee(u); print(k, out[k])
    except Exception as e: err += 1; print('ERROR', k, e, file=sys.stderr)
json.dump(out, open('niveles.json', 'w'), ensure_ascii=False, indent=1)
sys.exit(1 if err == len(EMB) else 0)
