"""Genera la social card (1200x630) e l'immagine per lo slider di PalermoHub (1900x400).

Uso: python3 scripts/immagini_social.py
Disegna la Sicilia dai confini dei comuni (data/comuni.geojson), colorata per ettari
percorsi dal fuoco con le classi della legenda del sito. Rende con Chrome (Playwright).
"""
import asyncio, base64, json, math, pathlib
from playwright.async_api import async_playwright

R = pathlib.Path(__file__).resolve().parent.parent
FONT = "'Montserrat','Noto Sans','DejaVu Sans',system-ui,sans-serif"
ARANCIO = "#f5a623"


def colore(ha, n):
    if n == 0 or ha <= 0: return "#3b414d"
    if ha < 100: return "#fbe3bd"
    if ha < 500: return "#f2a766"
    if ha < 2000: return "#d2642f"
    return "#9c2b14"


def sicilia(larg, alt, margine=0):
    """SVG della Sicilia adattato a larg x alt (isole minori escluse: solo l'isola principale)."""
    feats = json.load(open(R / "data/comuni.geojson"))["features"]
    k = math.cos(math.radians(37.6))
    pezzi = []
    for f in feats:
        g = f["geometry"]
        polis = g["coordinates"] if g["type"] == "MultiPolygon" else [g["coordinates"]]
        pezzi.append((f["properties"], polis))
    # riquadro dell'isola principale
    x0, x1, y0, y1 = 12.35, 15.70, 36.60, 38.35
    s = min((larg - 2 * margine) / ((x1 - x0) * k), (alt - 2 * margine) / (y1 - y0))
    ox = (larg - (x1 - x0) * k * s) / 2
    oy = (alt - (y1 - y0) * s) / 2
    def pt(x, y): return f"{ox + (x - x0) * k * s:.1f},{oy + (y1 - y) * s:.1f}"
    out = []
    for p, polis in pezzi:
        d = ""
        for poli in polis:
            for anello in poli:
                if not any(x0 <= x <= x1 and y0 <= y <= y1 for x, y in anello[:1]): continue
                d += "M" + "L".join(pt(x, y) for x, y in anello[::2] + [anello[-1]]) + "Z"
        if d:
            out.append(f'<path d="{d}" fill="{colore(p["ettari"], p["bruciate"])}"/>')
    return f'<svg width="{larg}" height="{alt}" viewBox="0 0 {larg} {alt}" stroke="#141a26" stroke-width=".6" stroke-linejoin="round">{"".join(out)}</svg>'


def logo():
    b = base64.b64encode((R / "img/opendatasicilia.png").read_bytes()).decode()
    return f'<img src="data:image/png;base64,{b}" style="height:{{h}}px;filter:invert(1)">'


BASE = f"""*{{margin:0;box-sizing:border-box}}body{{font-family:{FONT};color:#fff;
background:radial-gradient(120% 140% at 85% 50%,#2a3345 0%,#171d2b 60%,#121722 100%);overflow:hidden;position:relative}}
.o{{color:{ARANCIO}}} .legenda{{display:flex;gap:14px;align-items:center;font-size:{{fs}}px;color:#c9ced8}}
.legenda i{{display:inline-block;width:{{sq}}px;height:{{sq}}px;border-radius:3px;margin-right:6px;vertical-align:-2px}}"""

LEG = ('<div class="legenda"><span><i style="background:#fbe3bd"></i>&lt;100 ha</span>'
       '<span><i style="background:#f2a766"></i>100–500</span><span><i style="background:#d2642f"></i>500–2.000</span>'
       '<span><i style="background:#9c2b14"></i>&gt;2.000 ha</span></div>')


def card():
    css = BASE.replace("{h}", "64").replace("{fs}", "17").replace("{sq}", "14")
    return f"""<html><style>{css}
.t{{position:absolute;left:64px;top:70px;width:560px}}
h1{{font-size:68px;line-height:1.02;font-weight:800;letter-spacing:-1px}}
.r{{width:70px;height:6px;background:{ARANCIO};margin:30px 0 26px}}
p{{font-size:27px;line-height:1.35;color:#e6e9ef}}
.m{{position:absolute;right:20px;top:40px}}
.p{{position:absolute;left:64px;bottom:50px;display:flex;align-items:center;gap:18px;font-size:27px;font-weight:700}}
.l{{position:absolute;right:50px;bottom:34px}}
</style><body>
<div class="t"><h1>CATASTO DELLE <span class="o">TERRE BRUCIATE</span></h1><div class="r"></div>
<p>Questo terreno in Sicilia è stato percorso dal fuoco? Particelle catastali e vincoli, 2010–2025.</p></div>
<div class="m">{sicilia(600, 550)}</div>
<div class="p">{logo().replace("{h}", "64")}<span class="o">OPEN DATA SICILIA</span></div>
<div class="l">{LEG}</div></body></html>"""


def slider():
    css = BASE.replace("{h}", "64").replace("{fs}", "15").replace("{sq}", "12")
    return f"""<html><style>{css}
.t{{position:absolute;left:90px;top:0;height:400px;display:flex;flex-direction:column;justify-content:center;width:1000px}}
h1{{font-size:56px;line-height:1.02;font-weight:800;letter-spacing:-1px;white-space:nowrap}}
.r{{width:70px;height:6px;background:{ARANCIO};margin:20px 0 18px}}
p{{font-size:24px;color:#e6e9ef;max-width:900px}}
.m{{position:absolute;right:90px;top:12px}}
.p{{position:absolute;left:90px;bottom:26px;display:flex;align-items:center;gap:12px;font-size:17px;font-weight:700}}
.l{{position:absolute;left:480px;bottom:30px}}
</style><body>
<div class="t"><h1>CATASTO DELLE <span class="o">TERRE BRUCIATE</span></h1><div class="r"></div>
<p>Questo terreno in Sicilia è stato percorso dal fuoco? Mappa delle particelle e dei vincoli, 2010–2025.</p></div>
<div class="m">{sicilia(600, 376)}</div>
<div class="p">{logo().replace("{h}", "44")}<span class="o">OPEN DATA SICILIA</span></div>
<div class="l">{LEG}</div></body></html>"""


async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path="/usr/bin/google-chrome")
        for html, w, h, nome in [(card(), 1200, 630, "img/social-card.png"), (slider(), 1900, 400, "img/slider-palermohub-1900x400.png")]:
            pg = await b.new_page(viewport={"width": w, "height": h})
            await pg.set_content(html)
            await pg.screenshot(path=str(R / nome))
            print(nome)
        await b.close()

asyncio.run(main())
