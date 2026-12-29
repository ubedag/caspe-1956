"""Genera los datos simulados de la auditoría en auditoria/.simulado/ (no se suben a GitHub):
teselas de satélite con el agua a una cota conocida y registros .sl2 de la Lowrance de prueba."""
import glob, os, struct, math, json, sys
import numpy as np
from PIL import Image
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); O = os.path.join(R, 'auditoria', '.simulado')
os.makedirs(O, exist_ok=True)
COTA = {'caspe': 100.0, 'jandula': 330.0, 'abraham': 662.0}
for emb, base, H0, L in [('caspe', R, 50, 121.5), ('jandula', R + '/jandula', 270.6, 357), ('abraham', R + '/abraham', 641.0, 670.4)]:
    for f in glob.glob(base + '/tiles/fondo/12/*/*.png'):
        a = np.array(Image.open(f).convert('RGBA')); v = a[..., 0].astype(float); z = H0 + (v - 1) * (L - H0) / 253
        g = np.where((v > 0) & (a[..., 3] > 0) & (z < COTA[emb]), 230, 40).astype(np.uint8)
        x, y = f.split('/')[-2:]; d = f'{O}/sat/{emb}/12/{x}'; os.makedirs(d, exist_ok=True)
        Image.fromarray(np.dstack([g, g, g, np.full_like(g, 255)])).save(f'{d}/{y}')
c = np.zeros((256, 256, 4), np.uint8); c[...] = (200, 120, 60, 255); Image.fromarray(c).save(f'{O}/color.png')
def sl2(path, pts):
    R0 = 6356752.3142; b = bytearray(struct.pack('<HHH2x', 2, 0, 3200))
    for la, lo, dep, t in pts:
        fr = bytearray(160); struct.pack_into('<I', fr, 0, len(b)); struct.pack_into('<H', fr, 28, len(fr))
        struct.pack_into('<f', fr, 64, dep / 0.3048); struct.pack_into('<f', fr, 104, t)
        struct.pack_into('<ii', fr, 108, int(lo * math.pi / 180 * R0), int(R0 * math.log(math.tan(math.pi / 4 + la * math.pi / 360)))); b += fr
    open(path, 'wb').write(b)
P = {'caspe': [41.307084, 0.065060], 'jandula': [38.274980, -3.934307], 'abraham': [39.3735, -4.2560]}   # puntos con agua a cualquier nivel normal
for emb, (la, lo) in P.items(): sl2(f'{O}/{emb}.sl2', [(la + i * 3e-5, lo + i * 3e-5, 6.0 + i * 0.01, 14.2) for i in range(150)])
json.dump({'cota_satelite': COTA, 'puntos': P}, open(f'{O}/datos.json', 'w'))
print('datos simulados en', O)
