"""Imagen para compartir (1200x630, la que muestran WhatsApp, Instagram y Google) de cada modelo: foto a la izquierda, panel azul con marca, modelo y uso.
   python3 scripts/og.py . slug1 slug2 ...   (sin slugs: los que no tienen og)"""
import json, sys, os
from PIL import Image, ImageDraw, ImageFont

REPO = sys.argv[1]
AQUI = os.path.dirname(os.path.abspath(__file__))
BASE = Image.open(f"{REPO}/public/og/adidas-adistar-5.jpg").convert("RGB")
CREMA, AZUL, CELESTE, BLANCO = (242, 239, 234), (31, 64, 143), (169, 201, 236), (255, 255, 255)
F_NOM = f"{AQUI}/fuentes/archivo-black-cond.ttf"
F_TXT = f"{AQUI}/fuentes/archivo-500.ttf"
USO = {"Rodaje diario": "Para entrenar todos los días", "Rodaje largo": "Para fondos largos", "Ritmo": "Para ritmos rápidos",
       "Competencia": "Para el día de la carrera", "Iniciación": "Para empezar a correr"}

def plantilla():
    im = BASE.copy(); d = ImageDraw.Draw(im)
    d.rectangle([0, 0, 599, 629], fill=CREMA)
    d.rectangle([608, 30, 1199, 400], fill=AZUL)
    return im

def lineas(d, txt, fuente, ancho):
    pal, out, cur = txt.split(), [], ""
    for p in pal:
        t = (cur + " " + p).strip()
        if d.textlength(t, font=fuente) <= ancho or not cur: cur = t
        else: out.append(cur); cur = p
    out.append(cur); return out

def og(m):
    im = plantilla(); d = ImageDraw.Draw(im)
    foto = f"{REPO}/public/fotos/{m['slug']}/1.webp"
    if os.path.exists(foto):
        f = Image.open(foto).convert("RGB").resize((600, 600), Image.LANCZOS)
        im.paste(f, (0, 15))
    x, ancho = 648, 1200 - 648 - 44
    d.text((x, 68), m["m"].upper(), font=ImageFont.truetype(F_TXT, 28), fill=CELESTE)
    nombre = f"{m['mod']} {m.get('ver', '')}".strip().upper()
    for tam in (108, 96, 84, 74, 66, 58):
        fn = ImageFont.truetype(F_NOM, tam); ls = lineas(d, nombre, fn, ancho)
        if len(ls) <= (1 if tam > 84 else 2) and all(d.textlength(l, font=fn) <= ancho for l in ls): break
    y = 118
    for l in ls: d.text((x, y), l, font=fn, fill=BLANCO); y += int(tam * 0.98)
    y += 18
    uso = USO.get(m.get("uso"), "")
    if m.get("terreno") == "Trail": uso = "Para correr en montaña"
    ft = ImageFont.truetype(F_TXT, 28)
    if uso: d.text((x, y), uso, font=ft, fill=CELESTE); y += 46
    d.text((x, y), "Precios en tiendas de Argentina", font=ft, fill=BLANCO)
    im.save(f"{REPO}/public/og/{m['slug']}.jpg", quality=86, optimize=True, progressive=True)

cat = json.load(open(f"{REPO}/public/data/modelos.json"))
pedidos = sys.argv[2:]
for m in cat["modelos"]:
    if m.get("borrador"): continue
    if (pedidos and m["slug"] in pedidos) or (not pedidos and not os.path.exists(f"{REPO}/public/og/{m['slug']}.jpg")):
        og(m); print("og", m["slug"])
