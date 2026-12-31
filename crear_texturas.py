"""
Crea las texturas de la galería (galeria/texturas/*.webp).

No son fotos: cada material es un relieve (cuánto sobresale cada punto) y un
color, y aquí se calcula cómo le pega la luz: sombras, rincones y brillos.

    python crear_texturas.py                  todas
    python crear_texturas.py puerta marcos    solo algunas
    python crear_texturas.py --borrador ...   a media resolución, para probar

Necesita numpy y pillow. La página usa los .webp ya hechos; este archivo solo
hace falta para cambiarlos.
"""
import json
import sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFont

AQUI = Path(__file__).parent
SALIDA = AQUI / "galeria" / "texturas"
BORRADOR = "--borrador" in sys.argv
MARCO = 46          # grosor de los marcos; igual que en galeria.js y estilos.css

SOL = (-.62, -.70, .62)          # de dónde viene la luz: arriba a la izquierda
C_SOL = np.array([1.00, .86, .66]) * 2.5
C_CIELO = np.array([.50, .60, .76]) * .62


# ---------- Herramientas ----------

def color(hexa):
    """#rrggbb a luz lineal, que es como se suman las luces."""
    v = np.array([int(hexa[i:i + 2], 16) for i in (1, 3, 5)]) / 255
    return np.where(v <= .04045, v / 12.92, ((v + .055) / 1.055) ** 2.4).astype(np.float32)


def ruido(alto, ancho, azar, beta=1.0, tope=400, ex=1, ey=1):
    """Manchas naturales de todos los tamaños hasta `tope` px. Se repite sin
    costura. ex y ey > 1 lo estiran en esa dirección (vetas)."""
    fino = 2 if BORRADOR else 1
    f = np.hypot(np.fft.fftfreq(alto)[:, None] * ey, np.fft.rfftfreq(ancho)[None] * ex) / fino
    filtro = 1 / np.maximum(f, 1 / tope) ** beta
    filtro[0, 0] = 0
    n = np.fft.irfft2(np.fft.rfft2(azar.standard_normal((alto, ancho), np.float32)) * filtro.astype(np.float32), (alto, ancho))
    return (n / n.std()).astype(np.float32)


def borroso(a, s):
    """Desenfoque gaussiano; los bordes se extienden."""
    if s < .3:
        return a
    m = int(s * 3) + 1
    g = np.pad(a, m, mode="edge")
    fy, fx = np.fft.fftfreq(g.shape[0])[:, None], np.fft.rfftfreq(g.shape[1])[None]
    g = np.fft.irfft2(np.fft.rfft2(g.astype(np.float32)) * np.exp(-2 * (np.pi * s) ** 2 * (fx ** 2 + fy ** 2)).astype(np.float32), g.shape)
    return g[m:-m, m:-m].astype(np.float32)


def rampa(d, ancho=1.0):
    return np.clip(d / ancho, 0, 1)


def suave(d, ancho=1.0):
    t = rampa(d, ancho)
    return t * t * (3 - 2 * t)


def mezcla(a, b, t):
    return a + (b - a) * (t[..., None] if np.ndim(t) == 2 else t)


def lienzo(x0, y0, x1, y1, s):
    """Coordenadas del mundo de cada pixel de un recorte, a escala s."""
    x = x0 + (np.arange(round((x1 - x0) * s)) + .5) / s
    y = y0 + (np.arange(round((y1 - y0) * s)) + .5) / s
    return np.meshgrid(x.astype(np.float32), y.astype(np.float32))


def dentro(X, Y, x0, y0, x1, y1):
    """Distancia al borde de un rectángulo; positiva adentro."""
    return np.minimum(np.minimum(X - x0, x1 - X), np.minimum(Y - y0, y1 - Y))


def normales(h):
    gy, gx = np.gradient(h)
    n = 1 / np.sqrt(1 + gx * gx + gy * gy)
    return -gx * n, -gy * n, n


def rincones(h, radios=(3, 9, 26)):
    """Lo hundido recibe menos luz."""
    ao = np.ones_like(h)
    for r in radios:
        ao *= 1 / (1 + np.clip(borroso(h, r) - h, 0, None) / (r * .55))
    return ao


def sombra(h, luz, difusa=.10, pasos=70):
    """1 donde llega el sol, 0 donde algo lo tapa; más difusa mientras más lejos."""
    lx, ly, lz = luz
    plano = np.hypot(lx, ly)
    sube, dx, dy = lz / plano, lx / plano, ly / plano
    largo = (h.max() - h.min()) / sube
    iy, ix = np.arange(h.shape[0]), np.arange(h.shape[1])
    libre = np.full(h.shape, 9, np.float32)
    for t in np.unique(np.round(np.linspace(1, max(largo, 2), min(pasos, int(largo) + 2)))):
        otra = h[np.clip(iy + round(dy * t), 0, len(iy) - 1)][:, np.clip(ix + round(dx * t), 0, len(ix) - 1)]
        libre = np.minimum(libre, (h + t * sube - otra) / (difusa * t + .8))
    return suave(libre + .5)


def iluminar(tinte, h, luz=SOL, sol=C_SOL, cielo=C_CIELO, brillo=0, filo=40, tapado=None, difusa=.10):
    """Color final (en luz lineal) de un material con su relieve."""
    l = np.array(luz) / np.linalg.norm(luz)
    nx, ny, nz = normales(h)
    directo = np.clip(nx * l[0] + ny * l[1] + nz * l[2], 0, None) * sombra(h, luz, difusa)
    if tapado is not None:
        directo = directo * tapado
    ambiente = rincones(h) * (.82 - .30 * ny)
    c = tinte * (directo[..., None] * sol + ambiente[..., None] * cielo)
    if np.any(brillo):
        m = l + [0, 0, 1]
        m = m / np.linalg.norm(m)
        reflejo = np.clip(nx * m[0] + ny * m[1] + nz * m[2], 0, None) ** filo * np.minimum(directo * 2, 1)
        c = c + (reflejo * brillo)[..., None] * sol
    return c


def metal(tinte, h, luz=.9, aspereza=0):
    """Dorados y latones: reflejan un cuarto claro arriba y oscuro abajo."""
    nx, ny, nz = normales(h)
    ry = 2 * nz * ny
    rx = 2 * nz * nx
    cuarto = .16 + .95 * suave(-ry + .10, .75) + 1.5 * np.exp(-((ry + .52) ** 2 + (rx + .28) ** 2 * .6) / .035) \
        + .35 * np.exp(-((ry - .62) / .16) ** 2) + aspereza
    return tinte * (cuarto * rincones(h, (2, 5, 12)) * luz)[..., None]


def revelar(c, exposicion=1.0):
    """De luz a pixeles, con las altas luces comprimidas como en una foto."""
    c = np.clip(c * exposicion, 0, None)
    c = c * (1 + c / 5.5) / (1 + c)
    c = np.where(c <= .0031308, c * 12.92, 1.055 * np.maximum(c, 1e-6) ** (1 / 2.4) - .055)
    grano = np.random.default_rng(1).normal(0, .006, c.shape[:2])[..., None]
    return np.clip(c + grano, 0, 1)


def guardar(nombre, rgb, alfa=None, calidad=82):
    a = (rgb * 255 + .5).astype(np.uint8)
    if alfa is not None:
        a = np.dstack([a, (np.clip(alfa, 0, 1) * 255 + .5).astype(np.uint8)])
    SALIDA.mkdir(exist_ok=True)
    ruta = SALIDA / f"{nombre}.webp"
    Image.fromarray(a).save(ruta, quality=calidad, method=5)
    print(f"{ruta.name:20} {a.shape[1]}x{a.shape[0]}  {ruta.stat().st_size // 1024} KB", flush=True)


def mascara_texto(forma, texto, fuente, tam, cx, cy, s, espacio=0):
    """Texto centrado en (cx, cy) px de la imagen, de 0 a 1."""
    img = Image.new("L", forma[::-1])
    d = ImageDraw.Draw(img)
    letra = ImageFont.truetype(f"C:/Windows/Fonts/{fuente}", round(tam * s))
    anchos = [d.textlength(c, font=letra) + espacio * s for c in texto]
    x = cx - (sum(anchos) - espacio * s) / 2
    for c, a in zip(texto, anchos):
        d.text((x, cy), c, font=letra, fill=255, anchor="lm")
        x += a
    return np.asarray(img, np.float32) / 255


# ---------- Materiales ----------

def veta(alto, ancho, azar, anillo=13, largo=26):
    """Madera con la fibra a lo ancho. Devuelve tono (0 claro, 1 oscuro) y poros."""
    onda = ruido(alto, ancho, azar, 1.6, 260, ex=largo * .45)
    y = np.arange(alto)[:, None] / anillo
    anillos = .5 + .5 * np.sin(2 * np.pi * (y + onda * 1.5))
    fibra = ruido(alto, ancho, azar, .55, 60, ex=largo * 1.6)
    poros = rampa(ruido(alto, ancho, azar, .25, 30, ex=largo) - 1.35, 1.2)
    tono = .48 * anillos ** 1.7 + .30 * rampa(fibra * .22 + .5) + .22 * rampa(onda * .25 + .5)
    return tono.astype(np.float32), poros.astype(np.float32)


def madera(tono, poros, claro, oscuro):
    return mezcla(color(claro), color(oscuro), tono) * (1 - .55 * poros[..., None])


def piedra(X, alto, ancho, azar):
    """Cantera clara: color y rugosidad."""
    m = ruido(alto, ancho, azar, 1.1, 180)
    g = ruido(alto, ancho, azar, .2, 12)
    c = mezcla(color("#bfa585"), color("#e2d0b2"), rampa(m * .22 + .5)) * (1 + .045 * g[..., None])
    hoyos = borroso(rampa(ruido(alto, ancho, azar, .55, 14) - 2.3, .8), .6)
    return c * (1 - .38 * hoyos[..., None]), .07 * g + .16 * m - 1.3 * hoyos


def follaje(X, Y, azar, ramas, s):
    """Sombra de un árbol que no se ve: 0 al sol, 1 tapado."""
    alto, ancho = X.shape
    img = Image.new("L", (ancho, alto))
    d = ImageDraw.Draw(img)
    x0, y0 = X[0, 0], Y[0, 0]
    for bx, by, ang, largo, n in ramas:
        a = np.radians(ang)
        d.line([((bx - x0) * s, (by - y0) * s), ((bx + np.cos(a) * largo - x0) * s, (by + np.sin(a) * largo - y0) * s)], fill=255, width=round(7 * s))
        for _ in range(n):
            t = azar.random() ** .8
            lado = azar.normal(0, 34 + 46 * t)
            px = bx + np.cos(a) * largo * t - np.sin(a) * lado
            py = by + np.sin(a) * largo * t + np.cos(a) * lado
            g, l = a + azar.normal(0, .8), azar.uniform(24, 46)
            u, v = np.cos(g) * l, np.sin(g) * l
            k = l * .2
            hoja = [(px, py), (px + u * .45 - v / l * k, py + v * .45 + u / l * k), (px + u, py + v), (px + u * .45 + v / l * k, py + v * .45 - u / l * k)]
            d.polygon([((x - x0) * s, (y - y0) * s) for x, y in hoja], fill=255)
    m = np.asarray(img, np.float32) / 255
    return np.clip(borroso(m, 3.5 * s) * .80 + borroso(m, 16 * s) * .28, 0, 1)


# ---------- La calle ----------

def fachada():
    azar = np.random.default_rng(7)
    s = .5 if BORRADOR else 1
    X, Y = lienzo(-1800, -860, 1800, 400, s)
    alto, ancho = X.shape

    # Aplanado de cal, gastado abajo y con escurrimientos
    nubes = ruido(alto, ancho, azar, 1.3, 520)
    llana = ruido(alto, ancho, azar, 1.75, 90, ex=1.8)
    grano = ruido(alto, ancho, azar, .3, 8)
    escurre = ruido(alto, ancho, azar, .9, 320, ey=14)
    c = mezcla(color("#c98f4e"), color("#e3b579"), rampa(nubes * .20 + llana * .07 + .5))
    c = c * (1 - .10 * rampa(escurre * .4)[..., None])
    c = mezcla(c, color("#dccbb0"), .55 * rampa(nubes * .5 + llana * .5 - 1.15 + rampa(Y - 20, 260) * .75, .5))
    c = c * (1 + .03 * grano[..., None])
    h = .42 * llana + .05 * grano + .5 * nubes
    calle_reflejada = ruido(alto, ancho, azar, 1.5, 140)

    cp, hp = piedra(X, alto, ancho, azar)

    def poner(d, altura, bisel=3, tinte=None, rug=1.0):
        nonlocal c, h
        m = rampa(d, 1.2)
        h = np.where(d > 0, np.maximum(h * (1 - m), 0) + altura * suave(d, bisel) + hp * rug * m, h)
        c = mezcla(c, cp if tinte is None else tinte, m)

    def junta(d, hondo=2.6):
        nonlocal h, c
        k = np.exp(-(d / 1.5) ** 2)
        h = h - hondo * k
        c = c * (1 - .42 * k[..., None])

    # Rodapié de piedra
    d = Y - 262
    poner(d, 13, 7)
    fila = np.where(Y < 330, 0, 1)
    bloque = (X + fila * 130) % 260
    en_pie = rampa(d - 6, 2)
    junta(np.where(en_pie > 0, np.minimum(bloque, 260 - bloque), 99))
    junta(np.where(en_pie > 0, np.abs(Y - 330), 99))

    # Portada: jambas, dintel con clave y cornisa
    poner(dentro(X, Y, -302, -352, 302, 460), 24, 4)
    canal = np.abs(np.abs(dentro(X, Y, -302, -352, 302, 460) - 17) - 0)
    h -= 4 * np.exp(-(canal / 3.2) ** 2)
    jamba = (np.abs(X) > 220) & (np.abs(X) < 302)
    junta(np.where(jamba & (Y > -260), np.abs((Y + 260) % 132 - 66 + 66 * ((np.abs(X) > 9999))), 99))
    dintel = (Y > -352) & (Y < -260) & (np.abs(X) < 302)
    for k in (62, 142, 222):
        junta(np.where(dintel, np.abs(np.abs(X) - k - (-260 - Y) * .16 * (k / 142)), 99))
    clave = np.minimum(48 + (-260 - Y) * .16 - np.abs(X), np.minimum(Y + 358, -254 - Y))
    poner(clave, 33, 4)
    for y0, y1, vuelo, alt in ((-366, -350, 312, 32), (-380, -364, 326, 42), (-396, -378, 340, 52)):
        poner(dentro(X, Y, -vuelo, y0, vuelo, y1), alt, 5, rug=.7)

    # Ventanas
    for cx in (-770, 770):
        x = X - cx
        poner(dentro(x, Y, -190, -232, 190, 214), 17, 4)
        poner(dentro(x, Y, -214, -262, 214, -230), 34, 6, rug=.7)
        poner(dentro(x, Y, -212, 196, 212, 226), 36, 6, rug=.7)
        hueco = dentro(x, Y, -146, -192, 146, 196)
        tono, poros = veta(alto, ancho, azar, 11)
        verde = color("#23443a") * (1 + .16 * (tono[..., None] - .5))
        m = rampa(hueco, 1.2)
        h = np.where(hueco > 0, 17 - 46 * suave(hueco, 2), h)
        c = mezcla(c, verde, m)
        for i in range(2):
            for j in range(3):
                vx, vy = -126 + i * 133, -172 + j * 119
                vidrio = dentro(x, Y, vx, vy, vx + 119, vy + 105)
                g = suave(vidrio, 5)
                h = np.where(vidrio > 0, h - 9 * g, h)
                # Adentro hay una lámpara encendida; afuera se refleja la calle
                tibio = np.exp(-(((x + 30) / 150) ** 2 + ((Y - 40) / 130) ** 2))
                cielo = rampa(-(Y + 40) + x * .5 + 22 * calle_reflejada, 190)
                v = color("#0c0d0c") + tibio[..., None] * np.array([.15, .078, .024]) + cielo[..., None] * np.array([.10, .125, .145])
                c = mezcla(c, v.astype(np.float32), rampa(vidrio - 3, 1.5))

    # Letras de bronce sobre la pared
    letras = mascara_texto(X.shape, "Potatoes Gallery", "PERTIBD.TTF", 48, 1800 * s, (860 - 490) * s, s, 4)
    h = h + 9 * borroso(letras, .8)

    arbol = follaje(X, Y, np.random.default_rng(21), [
        (1500, -880, 158, 1000, 300), (1500, -640, 170, 900, 260), (1350, -900, 124, 760, 190),
        (1500, -330, 172, 640, 150), (1500, -40, 178, 520, 110), (1800, -500, 170, 500, 160),
        (-1500, -900, 28, 760, 210), (-1400, -900, 58, 640, 160), (-1800, -500, 8, 520, 130)], s)
    luz = iluminar(c, h * s, tapado=1 - .80 * arbol)
    bronce = metal(color("#6b4d2e"), h * .6 + 1.5 * borroso(letras, 2.5 * s), .62) + .10 * color("#6b4d2e")
    luz = mezcla(luz, bronce, letras)
    luz = luz * (1 - .30 * rampa(Y - 372, 28)[..., None])          # mugre y sombra junto al piso
    hueco = rampa(-dentro(X, Y, -220, -260, 220, 460) + .5)
    guardar("fachada", revelar(luz), hueco)


def calle():
    """Banqueta de adoquín, vista desde arriba; el borde de arriba toca la pared."""
    azar = np.random.default_rng(11)
    s = .375 if BORRADOR else .75
    X, Y = lienzo(-1800, 0, 1800, 700, s)
    alto, ancho = X.shape
    X = X + 3 * ruido(alto, ancho, azar, 2.1, 110)
    Yb = Y + 3 * ruido(alto, ancho, azar, 2.1, 110)
    fila = np.floor(Yb / 62)
    corrido = (np.sin(fila * 12.9898) * 43758.5453) % 1 * 60 + (fila % 2) * 52
    col = np.floor((X + corrido) / 104)
    dx = np.abs((X + corrido) / 104 - col - .5) * 104
    dy = np.abs(Yb / 62 - fila - .5) * 62
    d = np.minimum(52 - dx, 31 - dy) - 2.5
    esquina = np.hypot(np.clip(dx - 40, 0, None), np.clip(dy - 19, 0, None))
    d = np.minimum(d, 11 - esquina)
    cual = (np.sin(fila * 78.233 + col * 37.719) * 43758.5453) % 1
    cual2 = (np.sin(fila * 39.425 + col * 93.989) * 24634.6345) % 1
    m = ruido(alto, ancho, azar, 1.0, 90)
    g = ruido(alto, ancho, azar, .25, 8)
    c = mezcla(color("#7d7468"), color("#b3a48f"), rampa(cual * .75 + m * .1 + .1))
    c = mezcla(c, color("#a4836a"), (cual2 > .84) * .55) * (1 + .09 * g[..., None])
    c = mezcla(color("#5b5143") * (1 + .2 * g[..., None]), c, suave(d + 1, 3))
    h = (6 * suave(d, 9) + cual2 * 1.5 + .3 * m + .10 * g) * s

    # Escalón de piedra frente a la puerta
    cp, hp = piedra(X, alto, ancho, azar)
    esc = dentro(X, Y, -290, -40, 290, 92)
    h = np.where(esc > 0, 13 * suave(esc, 5) * s + hp * .8, h)
    c = mezcla(c, cp, rampa(esc, 1.5))
    # Tapete de fibra de coco
    tap = dentro(X, Y, -170, 14, 170, 80)
    fibra = ruido(alto, ancho, azar, .1, 5)
    h = np.where(tap > 0, 13 * s + 5 * suave(tap, 3) * s + fibra * .5, h)
    coco = color("#8d6a3e") * (1 + .28 * fibra[..., None])
    raya = np.exp(-((tap - 9) / 2) ** 2)
    c = mezcla(c, mezcla(coco, color("#2d3a30"), raya * .85), rampa(tap, 1.5))

    arbol = follaje(X, Y, np.random.default_rng(5), [(1500, 60, 170, 1100, 280), (1500, 330, 184, 900, 230), (-1500, 200, -6, 800, 190), (1800, 560, 178, 1400, 260)], s)
    luz = iluminar(c, h, tapado=1 - .84 * arbol)
    luz = luz * (.55 + .45 * suave(Y + 8, 70))[..., None]
    guardar("calle", revelar(luz, .92), calidad=78)


def puerta():
    azar = np.random.default_rng(3)
    s = 1 if BORRADOR else 2
    X, Y = lienzo(0, 0, 440, 660, s)
    alto, ancho = X.shape
    tono, poros = veta(ancho, alto, azar, 22)
    tono, poros = tono.T, poros.T
    brocha = ruido(alto, ancho, azar, .5, 40, ey=18)
    c = mezcla(color("#1f3f35"), color("#2c5447"), rampa(tono * .5 + brocha * .10 + .2))
    h = .10 * brocha - .30 * poros + .22 * tono
    borde = dentro(X, Y, 0, 0, 440, 660)
    h += 5 * suave(borde, 3)

    for x0, x1 in ((50, 205), (235, 390)):
        for y0, y1 in ((46, 236), (268, 458), (490, 596)):
            d = dentro(X, Y, x0, y0, x1, y1)
            perfil = 6 * suave(d + 7, 5) * (d < 0) + (d >= 0) * (6 - 17 * suave(d, 6) + 13 * suave(d - 17, 24))
            h = np.where(d > -7, h + perfil, h)
            filo = np.exp(-((d + 3) / 2.2) ** 2)
            c = mezcla(c, color("#6d7a62"), .20 * filo * rampa(ruido(alto, ancho, azar, .8, 60) - .2))
    luz = iluminar(c, h * s * .5, brillo=.05, filo=22, difusa=.2)

    # Placa de latón abajo, y perilla
    placa = dentro(X, Y, 34, 612, 406, 646)
    hm = 3 * suave(placa, 3) + .03 * ruido(alto, ancho, azar, .3, 14, ex=16)
    laton = metal(color("#c79a52"), hm, .85, .22 + .10 * ruido(alto, ancho, azar, 1.2, 160))
    luz = mezcla(luz * (1 - .55 * np.exp(-(np.clip(-placa, 0, None) / 4) ** 2)[..., None] * (placa < 0)[..., None]), laton, rampa(placa, .8))

    def bola(cx, cy, r, base):
        nonlocal luz
        ds = np.hypot(X - cx - r * .55, Y - cy - r * .75)
        luz = luz * (1 - .62 * np.exp(-np.clip(ds - r * .8, 0, None) ** 2 / (r * r * .16)))[..., None]
        q = np.hypot(X - cx, Y - cy)
        hh = base * np.sqrt(np.clip(1 - (q / r) ** 2, 0, None)) * s
        luz = mezcla(luz, metal(color("#d0a052"), hh, 1.1, .05), rampa(r - q, .7))
    bola(414, 366, 17, 5)
    bola(414, 366, 12.5, 13)
    ojo = np.hypot(X - 414, Y - 408)
    bola(414, 408, 7, 2)
    luz = luz * (1 - .97 * np.maximum(rampa(2.6 - ojo, .8), rampa(dentro(X, Y, 412.8, 408, 415.2, 413.5), .6)))[..., None]

    # El recado: una hoja pegada con cinta
    a = np.radians(-2.5)
    xr = (X - 210) * np.cos(a) + (Y - 290) * np.sin(a) + 210
    yr = -(X - 210) * np.sin(a) + (Y - 290) * np.cos(a) + 290
    hoja = dentro(xr, yr, 60, 176, 354, 398)
    cae = dentro(xr - 5, yr - 9, 62, 180, 352, 396)
    luz = luz * (1 - .66 * suave(cae + 7, 14))[..., None]
    fibra = ruido(alto, ancho, azar, .8, 40)
    dobla = .5 * np.exp(-((yr - 287) / 2.4) ** 2) - .7 * np.exp(-((yr - 290.5) / 2.4) ** 2)
    papel = color("#f3ecdc") * (1.28 + .022 * fibra + .13 * dobla - .16 * rampa(yr - 300, 130) + .05 * rampa(200 - xr, 200))[..., None]
    luz = mezcla(luz, papel * np.array([1.12, 1.03, .92]), rampa(hoja, .8))
    cinta = dentro(xr + (yr - 176) * .06, yr, 168, 162, 246, 188)
    luz = mezcla(luz, luz * .35 + color("#e2cfa0") * .80, .82 * rampa(cinta, .8))

    # La sombra del dintel y la jamba cae sobre la puerta
    luz = luz * (1 - .60 * np.maximum(1 - suave(Y - 34, 12), 1 - suave(X - 26, 10)))[..., None]
    guardar("puerta", revelar(luz), calidad=86)


def maceta():
    """Una nochebuena de verdad: la misma del cuadro, en maceta de barro."""
    s = 1 if BORRADOR else 2
    X, Y = lienzo(-190, -440, 190, 20, s)
    alto, ancho = X.shape
    azar = np.random.default_rng(9)

    # Barro: un cono visto de frente
    cuerpo_r = 78 - (Y + 118) * -.0 - rampa(Y + 118, 118) * 20
    borde = (Y > -140) & (Y < -108)
    r = np.where(borde, 88, cuerpo_r)
    fondo = 9 * np.sqrt(np.clip(1 - (X / np.maximum(r, 1)) ** 2, 0, None))      # la base se ve curva
    m = rampa(r - np.abs(X), .8) * rampa(Y + 140 - 0, 1) * rampa(-9 + fondo - Y + 4, 1)
    nx = np.clip(X / r, -1, 1)
    luz_barro = np.clip(-nx * .62 + np.sqrt(1 - nx ** 2) * .66, 0, None)
    manchas = ruido(alto, ancho, azar, 1.1, 90)
    c = mezcla(color("#a85a36"), color("#cc8558"), rampa(manchas * .22 + .5))
    c = mezcla(c, color("#dbc6ad"), .45 * rampa(manchas - .7) * rampa(Y + 100, 90))
    barro = c * ((luz_barro * (1 - .55 * np.exp(-np.clip(Y + 108, 0, None) / 12) * (Y > -108)))[..., None] * C_SOL + .5 * C_CIELO)
    barro = barro * (1 + .05 * ruido(alto, ancho, azar, .3, 9))[..., None]

    # La planta sale de los mismos datos con los que se dibuja la obra
    datos = json.loads((AQUI / "nochebuenas.json").read_text(encoding="utf-8"))
    planta = dibujar_planta(datos, ancho, alto, s)
    pa = planta[..., 3]
    pc = planta[..., :3] ** 2.35
    pc = mezcla(pc, np.repeat(pc.mean(2, keepdims=True), 3, 2), .10)      # al sol los rojos pierden un poco
    follada = borroso(pa, 9 * s * .5)
    barro = barro * (1 - .62 * np.clip(np.roll(follada, (round(16 * s), round(9 * s)), (0, 1)), 0, 1))[..., None]
    volumen = 1.15 - .55 * rampa(X + Y * .3 + 150, 330)
    hojas = pc * (volumen[..., None] * C_SOL * .95 + C_CIELO * .5)
    luz = mezcla(barro, hojas, pa)
    guardar("maceta", revelar(luz), np.maximum(m, pa), 84)


def dibujar_planta(datos, ancho, alto, s):
    """Rellena las regiones del dibujo sobre fondo transparente."""
    k = 3
    img = Image.new("RGBA", (ancho * k // 2, alto * k // 2))
    d = ImageDraw.Draw(img)
    e = s * k / 2 * .355
    for r in datos["regiones"]:
        rgb, puntos = r["color"], r["contour"]
        if max(rgb) < 26:
            continue
        d.polygon([(ancho * k / 4 + (x - 500) * e, 5 * s + (y - 325) * e) for x, y in puntos], fill=(*rgb, 255))
    return np.asarray(img.resize((ancho, alto), Image.LANCZOS), np.float32) / 255


# ---------- La sala ----------

LAMPARA = (0, -.78, .62)                               # adentro la luz baja del techo
C_LAMPARA = np.array([1.00, .84, .64]) * 1.75
C_SALA = np.array([.86, .88, .90]) * .62


def charco(X, Y, cx=450, ancho=900):
    """Luz de los reflectores del techo, uno por cuadro: abre hacia abajo."""
    e = 0
    for k in (-1, 0, 1):
        dx = X - cx - k * ancho
        abre = Y - 24 - (dx / 17.5) ** 2
        e = e + suave(abre + 60, 240) * np.exp(-(dx / 330) ** 2 - ((Y - 330) / 520) ** 2)
    return e


def pared(nombre, reflector):
    azar = np.random.default_rng(31)
    s = .75 if BORRADOR else 1.5
    X, Y = lienzo(0, 0, 900, 880, s)
    alto, ancho = X.shape
    nubes = ruido(alto, ancho, azar, 2.3, 420 * s)
    rodillo = ruido(alto, ancho, azar, .55, 9 * s)
    llana = ruido(alto, ancho, azar, 1.9, 120 * s)
    c = color("#77866f") * (1 + .025 * nubes + .010 * rodillo)[..., None]
    h = .035 * rodillo + .35 * llana * rampa(790 - Y, 60)

    # Cornisa y zoclo, pintados de un tono más claro
    blanco = color("#dedbc8") * (1 + .012 * nubes[..., None])
    y = Y
    corn = 44 * (1 - suave(y, 34)) + 7 * (y < 40) + 5 * suave(50 - y, 3) + 4 * np.exp(-((y - 45) / 3) ** 2)
    zoc = 13 * suave(y - 792, 4) + 5 * np.exp(-((y - 798) / 3.5) ** 2) - 4 * np.exp(-((y - 808) / 2.5) ** 2) + 7 * suave(y - 862, 6)
    h = np.where(y < 50, corn, np.where(y > 790, zoc + .01 * rodillo, h))
    moldura = np.maximum(rampa(50 - y, .8), rampa(y - 791, .8))
    c = mezcla(c, blanco, moldura)

    luz_foco = charco(X, Y) if reflector else .16 + 0 * X
    general = .84 + .16 * suave(520 - y, 700)
    directo = iluminar(c, h * s, LAMPARA, C_LAMPARA, C_SALA * 0, difusa=.35)
    ambiente = c * (rincones(h * s) * general)[..., None] * C_SALA * 1.45
    luz = directo * (luz_foco * 1.15 + .13)[..., None] + ambiente
    luz = luz * (1 - .34 * np.exp(-(880 - y) / 9))[..., None]
    guardar(nombre, revelar(luz, 1.12), calidad=84)


def muro():
    pared("muro", True)


def costado():
    pared("costado", False)


def duela():
    """Piso de encino en espiga, visto desde arriba; arriba queda la pared."""
    azar = np.random.default_rng(17)
    s = .7 if BORRADOR else 1.35
    X, Y = lienzo(0, 0, 900, 1500, s)
    n, w = 5, 900 / (3 * np.sqrt(2) * 5)               # tablas de w x 5w; tres espigas por tramo
    u, v = (X + Y) / np.sqrt(2) / w, (Y - X) / np.sqrt(2) / w
    i, j = np.floor(u), np.floor(v)
    k = np.mod(i - j, 2 * n)
    acostada = k < n
    largo = np.where(acostada, u - (i - k), v - (j - (2 * n - 1 - k))) * w
    corto = np.where(acostada, v - j, u - i) * w
    ox = np.where(acostada, i - k, i)
    oy = np.where(acostada, j, j - (2 * n - 1 - k))
    # Centro de cada tabla en la sala, para que la siguiente sala empate
    px = np.mod(np.round((ox - oy) * w / np.sqrt(2), 1) + .05, 900)
    py = np.round((ox + oy) * w / np.sqrt(2), 0)
    semilla = np.mod(np.sin(np.round(px) * 12.9898 + py * 78.233 + acostada * 3.7) * 43758.5453, 1)
    otra = np.mod(semilla * 917.13, 1)

    banco_t, banco_p = veta(900, 1400, azar, 17, 24)     # tablón enorme del que se corta cada tabla
    bi = (semilla * 840 + corto * 1.2).astype(int) % 900
    bj = (otra * 1100 + largo * 1.2).astype(int) % 1400
    tono, poros = banco_t[bi, bj], banco_p[bi, bj]
    c = madera(rampa(tono * .62 + (semilla - .5) * .50 + .16), poros * .7, "#c79a66", "#7d5230")
    d = np.minimum(np.minimum(corto, w - corto), np.minimum(largo, w * n - largo))
    c = c * (1 - .72 * np.exp(-(d / .85) ** 2))[..., None]
    c = c * (1 + .03 * ruido(*X.shape, azar, 1.4, 500 * s))[..., None]

    foco = sum(np.exp(-((X - 450 - k * 900) / 330) ** 2 - ((Y - 250) / 330) ** 2) for k in (-1, 0, 1))
    pared_cerca = np.exp(-Y / 13)
    e = (.62 + .62 * foco - .10 * suave(Y - 500, 900)) * (1 - .62 * pared_cerca)
    luz = c * e[..., None] * (C_LAMPARA * .62 + C_SALA * .75)
    # Barniz satinado: refleja apenas la pared iluminada
    refleja = np.exp(-Y / 230) * (.35 + .65 * sum(np.exp(-((X - 450 - k * 900) / 250) ** 2) for k in (-1, 0, 1)))
    luz = luz + (refleja * (1 - .5 * np.exp(-(d / 1.2) ** 2)) * (1 + .10 * (otra - .5)))[..., None] * color("#9aa58c") * .15
    guardar("duela", revelar(luz, 1.12), calidad=76)


def techo():
    azar = np.random.default_rng(41)
    s = .6
    X, Y = lienzo(0, 0, 900, 1500, s)
    alto, ancho = X.shape
    tono, poros = veta(ancho, alto, azar, 12)
    x = np.abs(np.mod(X, 225) - 112.5)
    viga = 31 - x
    c = color("#cfcab8") * (1 + .03 * ruido(alto, ancho, azar, 1.3, 300))[..., None]
    sombra_viga = 1 - .55 * np.exp(-np.clip(-viga, 0, None) / 15)
    c = c * sombra_viga[..., None]
    vg = madera(rampa(tono.T * .7 + .2), poros.T, "#8a6241", "#4d3220") * (.80 + .30 * suave(viga, 5))[..., None]
    c = mezcla(c, vg, rampa(viga, 1.6))
    e = (.40 + .30 * np.exp(-Y / 420)) * (1 - .45 * np.exp(-Y / 26))
    guardar("techo", revelar(c * e[..., None] * (C_LAMPARA * .5 + C_SALA), 1.1), calidad=78)


def marcos():
    """Un marco por material. La página los estira al tamaño de cada cuadro."""
    s = 1 if BORRADOR else 2
    w, h0 = 440 + MARCO * 2, 500 + MARCO * 2
    X, Y = lienzo(0, 0, w, h0, s)
    alto, ancho = X.shape
    dx, dy = np.minimum(X, w - X), np.minimum(Y, h0 - Y)
    d = np.minimum(dx, dy)
    acostado = dy < dx
    inglete = np.exp(-((dx - dy) / .9) ** 2)
    hueco = rampa(MARCO - d, .6)

    def vetas(semilla, anillo):
        azar = np.random.default_rng(semilla)
        t1, p1 = veta(alto, ancho, azar, anillo * s)
        t2, p2 = veta(ancho, alto, azar, anillo * s)
        return np.where(acostado, t1, t2.T), np.where(acostado, p1, p2.T)

    def cerrar(nombre, luz):
        luz = luz * (1 - .55 * inglete)[..., None]
        luz = luz * (1 - .55 * np.exp(-np.clip(MARCO - d, 0, None) / 1.2))[..., None] * (1 - .35 * np.exp(-d / .8))[..., None]
        guardar(f"marco-{nombre}", revelar(luz * hueco[..., None], 1.05), hueco, 86)

    def alumbrar(c, perfil, brillo=.05, filo=30):
        return iluminar(c, perfil * s, LAMPARA, C_LAMPARA * 1.05, C_SALA * 1.25, brillo, filo, difusa=.4)

    def cuentas(centro, radio, paso):
        """Hilera de cuentas a lo largo de cada lado."""
        largo = np.where(acostado, X - w / 2, Y - h0 / 2)
        q = np.mod(largo + paso / 2, paso) - paso / 2
        return np.sqrt(np.clip(1 - (q / radio) ** 2 - ((d - centro) / radio) ** 2, 0, None)) * radio

    azar = np.random.default_rng(5)
    mancha = ruido(alto, ancho, azar, 1.1, 60 * s)
    fino = ruido(alto, ancho, azar, .4, 6 * s)

    # Hoja de oro: moldura con hojas y cuentas; en los filos asoma la base roja
    largo = np.where(acostado, X - w / 2, Y - h0 / 2)
    hojas = np.abs(np.sin(np.pi * largo / 17 + np.sign(largo) * (d - 10) * .10)) ** .7
    p = 5 * suave(d, 2) + 10 * np.sqrt(np.clip(1 - ((d - 11) / 10.5) ** 2, 0, None)) * (.72 + .28 * hojas)
    p = np.where(d > 20, 3 + 9 * (1 - suave(d - 20, 12)), p) + cuentas(35, 2.9, 7) * 1.3 + 2 * suave(d - 39.5, 2) - 3 * suave(d - 42, 4)
    oro = metal(color("#d9a441") * (1 + .10 * mancha[..., None]), borroso(p * s + .10 * fino, .6 * s), .92, .06)
    gasto = rampa(p - borroso(p, 3 * s) - .9 + .5 * mancha, 1.5) * .5
    cerrar("dorado", mezcla(oro, color("#7d2f1c") * .8, gasto))

    # Encino claro, canto redondeado
    t, po = vetas(6, 7)
    cerrar("encino", alumbrar(madera(t * .75, po, "#cfa873", "#94683b"), 12 * suave(d, 6) - 5 * suave(d - 37, 7) - .25 * po, .03))

    # Laca negra con filo dorado
    p = 13 * suave(d, 5) - 9 * suave(d - 14, 22)
    laca = alumbrar(color("#141312") * np.ones((alto, ancho, 1)), p + .02 * fino, .22, 45) + (.030 * suave(-normales(p * s)[1] + .1, .6))[..., None]
    filo_oro = metal(color("#cf9d45"), (p + 4 * np.sqrt(np.clip(1 - ((d - 41) / 4) ** 2, 0, None))) * s, .85, .08)
    cerrar("negro", mezcla(laca, filo_oro, rampa(d - 37, .7)))

    # Nogal, de media caña
    t, po = vetas(8, 6)
    p = 15 * suave(d, 4) - 13 * np.sin(np.pi * np.clip((d - 9) / 28, 0, 1)) * (d > 9) - 6 * suave(d - 38, 6)
    cerrar("nogal", alumbrar(madera(t * .9 + .05, po, "#83553a", "#3b2116"), p - .2 * po, .06, 24))

    # Plata envejecida, escalonada
    p = 6 * suave(d, 3) + 6 * suave(d - 9, 3) - 5 * suave(d - 22, 3) + 5 * np.exp(-((d - 31) / 3.4) ** 2) - 4 * suave(d - 39, 5)
    plata = metal(color("#bdb5a3") * (1 + .12 * mancha[..., None]), p * s + .12 * fino, 1.35, .10)
    cerrar("plata", mezcla(plata, color("#3f382c"), .45 * rampa(borroso(p, 3 * s) - p - .4 + .35 * mancha, 1.5)))

    # Madera pintada de blanco, despintada en los filos
    t, po = vetas(10, 7)
    p = 11 * suave(d, 4) - 4 * suave(d - 12, 3) + 5 * suave(d - 26, 5) - 8 * suave(d - 36, 9)
    pelon = rampa(p - borroso(p, 3 * s) - .75 + .55 * mancha, .5)
    pintura = mezcla(color("#dcd5c4") * (1 - .10 * po[..., None]), madera(t, po, "#a87b4f", "#6b4627"), pelon)
    cerrar("blanco", alumbrar(pintura, p - .35 * pelon - .1 * po, .02))


def lienzo_crudo():
    """Tela de lino sin pintar, para los marcos que esperan su cuadro."""
    azar = np.random.default_rng(13)
    n = 512
    Y, X = np.mgrid[0:n, 0:n].astype(np.float32)
    gx, gy = ruido(n, n, azar, .6, 60, ey=22), ruido(n, n, azar, .6, 60, ex=22)
    p = 2 * np.pi * 64 / n
    trama = np.where((np.sin(X * p / 2) > 0) ^ (np.sin(Y * p / 2) > 0), np.abs(np.sin(X * p / 2)) * (1 + .3 * gx), np.abs(np.sin(Y * p / 2)) * (1 + .3 * gy))
    c = color("#d9ccb3") * (1 + .035 * gx + .035 * gy + .02 * ruido(n, n, azar, 1.4, 300))[..., None]
    guardar("lienzo", revelar(iluminar(c, .42 * trama, LAMPARA, C_LAMPARA * 1.05, C_SALA * 1.25), 1.05), calidad=72)


def lampara():
    """Lámpara de latón de las que van sobre los cuadros."""
    s = 2
    X, Y = lienzo(-100, 0, 100, 60, s)
    tubo = 9 - np.hypot(np.clip(np.abs(X) - 78, 0, None), Y - 16)
    h_tubo = np.sqrt(np.clip(81 - np.clip(9 - tubo, 0, 9) ** 2, 0, None)) * s
    brazo = np.minimum(4.2 - np.abs(X), Y - 16)
    h_brazo = np.sqrt(np.clip(4.2 ** 2 - X ** 2, 0, None)) * s * .8
    remate = np.abs(np.abs(X) - 70) < 1.2
    c = metal(color("#b98d47"), np.where(tubo > 0, h_tubo, h_brazo), .82, .05)
    c = c * np.where((tubo > 0) & remate, .45, 1)[..., None]
    c = c * np.where(tubo > 0, 1, 1 - .6 * np.exp(-np.clip(Y - 25, 0, None) / 6))[..., None]
    c = c + (np.exp(-((Y - 24) / 1.7) ** 2) * (np.abs(X) < 74) * (tubo > 0))[..., None] * np.array([2.6, 2.0, 1.25])
    guardar("lampara", revelar(c), np.maximum(rampa(tubo, .8), rampa(brazo, .8)), 88)


def caja():
    """Caja de mercado; las papitas se suben para ver mejor."""
    azar = np.random.default_rng(23)
    s = 2
    X, Y = lienzo(0, 0, 270, 70, s)
    alto, ancho = X.shape
    t, po = veta(alto, ancho, azar, 5 * s)
    h = np.zeros_like(X)
    c = np.ones((alto, ancho, 1)) * color("#1c120a")
    for k, y0 in enumerate((1, 25, 49)):
        d = dentro(X, Y, 2, y0, 268, y0 + 20 + (k == 1))
        h = np.where(d > 0, 7 * suave(d, 2) - .4 * po + .3 * t, h)
        c = mezcla(c, madera(rampa(t * .7 + (.02, .22, .10)[k]), po, "#cda36c", "#855a31") * (1 - .1 * k), rampa(d, .7))
    tv, pv = veta(ancho, alto, azar, 5 * s)
    for x0 in (8, 238):
        d = dentro(X, Y, x0, 0, x0 + 24, 70)
        h = np.where(d > 0, 13 * suave(d, 2) - .4 * pv.T, h)
        c = mezcla(c, madera(rampa(tv.T * .7 + .12), pv.T, "#c4985f", "#7a5029"), rampa(d, .7))
        for y0 in (11, 36, 59):
            q = np.hypot(X - x0 - 12, Y - y0)
            c = c * (1 - .75 * rampa(2.2 - q, .8))[..., None]
    tinta = mascara_texto(X.shape, "POTATOES", "STENCIL.TTF", 21, 135 * s, 36 * s, s, 2)
    c = mezcla(c, color("#2a1d15"), tinta * (.93 - .30 * rampa(ruido(alto, ancho, azar, .7, 16) - .3)))
    luz = iluminar(c, h * s * .6, LAMPARA, C_LAMPARA, C_SALA * 1.2, difusa=.3)
    todo = np.maximum(rampa(dentro(X, Y, 2, 1, 268, 70), .8), rampa(np.maximum(dentro(X, Y, 8, 0, 32, 70), dentro(X, Y, 238, 0, 262, 70)), .8))
    guardar("caja", revelar(luz, 1.05), todo, 86)


def redondo(X, Y, w, h, r):
    """Distancia al borde de un rectángulo de esquinas redondas; positiva adentro."""
    qx, qy = np.abs(X - w / 2) - w / 2 + r, np.abs(Y - h / 2) - h / 2 + r
    return r - np.hypot(np.clip(qx, 0, None), np.clip(qy, 0, None)) - np.clip(np.maximum(qx, qy), None, 0)


def nogal(alto, ancho, semilla, s, anillo=9):
    t, po = veta(alto, ancho, np.random.default_rng(semilla), anillo * s)
    return madera(t * .85 + .05, po, "#8a5a3c", "#43261a"), .25 * t - .35 * po


def tornamesa():
    """La tornamesa vista desde arriba, su frente, el disco y el brazo, por separado
    para que el disco gire y el brazo baje."""
    s = 3
    X, Y = lienzo(0, 0, 236, 160, s)
    alto, ancho = X.shape
    d = redondo(X, Y, 236, 160, 7)
    c, rel = nogal(alto, ancho, 51, s)
    luz = iluminar(c, (5 * suave(d, 3) + rel * .3) * s * .5, LAMPARA, C_LAMPARA * 1.1, C_SALA * 1.3, .05, 24, difusa=.3)

    def disco_metal(cx, cy, r, altura, tinte, fuerza=1.0):
        """Pieza torneada, con su sombra sobre la madera."""
        nonlocal luz
        cae = np.hypot(X - cx, Y - cy - altura * .7)
        luz = luz * (1 - .62 * (1 - suave(cae - r + 1, altura * 1.3 + 1)))[..., None]
        q = np.hypot(X - cx, Y - cy)
        ang = np.arctan2(Y - cy, X - cx)
        torneado = .55 + .45 * np.cos(2 * (ang + .9)) ** 2 + .5 * np.exp(-((q - r + 1.4) / 1.1) ** 2)
        luz = mezcla(luz, color(tinte) * (torneado * fuerza)[..., None], rampa(r - q, .5))

    # Plato con su orilla de puntos, y el tapete donde descansa el disco
    disco_metal(88, 80, 76, 6, "#b9b6ae", .95)
    q, ang = np.hypot(X - 88, Y - 80), np.arctan2(Y - 80, X - 88)
    puntos = rampa(1.25 - np.hypot(q - 74, (np.mod(ang * 90 / np.pi, 1) - .5) * 74 * np.pi / 90), .5)
    luz = luz * (1 - .8 * puntos)[..., None]
    luz = mezcla(luz, color("#1b1a19") * 1.1, rampa(72 - q, .5))
    # Base del brazo, botón, y control de velocidad
    disco_metal(200, 40, 19, 5, "#a9a59c")
    disco_metal(200, 40, 10, 6, "#d8d4ca", 1.1)
    disco_metal(22, 142, 9, 3, "#c9c5bb")
    ranura = dentro(X, Y, 219, 84, 222, 138)
    luz = luz * (1 - .85 * rampa(ranura, .6))[..., None]
    perilla = dentro(X, Y, 213, 104, 228, 112)
    luz = mezcla(luz, color("#d5d1c6") * (.75 + .5 * rampa(112 - Y, 8))[..., None], rampa(perilla, .6))
    foco = np.hypot(X - 41, Y - 146)
    luz = luz + np.exp(-(foco / 2.2) ** 2)[..., None] * np.array([2.2, .5, .12])
    guardar("tornamesa", revelar(luz, 1.1), rampa(d, .6), 86)

    # Frente
    X, Y = lienzo(0, 0, 236, 26, s)
    c, rel = nogal(*X.shape, 52, s)
    luz = iluminar(c, (4 * suave(dentro(X, Y, 0, 0, 236, 26), 2.5) + rel * .3) * s * .5, LAMPARA, C_LAMPARA, C_SALA * 1.2, .04, 24)
    guardar("tornamesa-frente", revelar(luz * (1 - .35 * rampa(Y - 8, 20))[..., None], 1.05), calidad=84)

    # Disco: surcos finos, separaciones entre canciones y etiqueta roja
    X, Y = lienzo(-70, -70, 70, 70, s)
    q, ang = np.hypot(X, Y), np.arctan2(Y, X)
    surco = .5 + .5 * np.sin(q * 2 * np.pi / 1.15)
    pausa = sum(np.exp(-((q - r) / .55) ** 2) for r in (34, 42.5, 49, 57.5, 64))
    c = np.array([.016, .016, .018]) * (1 + .5 * surco - .5 * pausa)[..., None]
    c = c + (.012 * np.exp(-((q - 69) / .8) ** 2))[..., None]
    eti = rampa(25 - q, .5)
    franja = rampa(5.5 - np.abs(Y - 9), .5)
    ce = mezcla(color("#c23f31") * np.ones((*q.shape, 1)), color("#f0e6d0"), franja)
    ce = mezcla(ce, color("#f0e6d0"), np.exp(-((q - 22) / .7) ** 2))
    c = mezcla(c, ce * 1.1, eti)
    c = c * (1 - .97 * rampa(1.9 - q, .5))[..., None]
    guardar("disco", revelar(c, 1.1), rampa(70 - q, .6), 90)

    # Brazo en descanso, apuntando hacia el frente; gira sobre (20, 24)
    X, Y = lienzo(0, 0, 40, 140, s)
    x = X - 20
    tubo = np.minimum(2.1 - np.abs(x), np.minimum(Y - 8, 118 - Y))
    pesa = np.minimum(7 - np.abs(x), np.minimum(Y - 1, 15 - Y))
    pivote = 6.5 - np.hypot(x, Y - 24)
    capsula = np.minimum(4.6 - np.abs(x + .12 * (Y - 112)), np.minimum(Y - 110, 130 - Y))
    dedo = np.minimum(np.minimum(x - 2, 12 - x), 1.1 - np.abs(Y - 119))
    brillo = lambda r: .42 + .95 * np.exp(-((x + r * .35) / (r * .45)) ** 2)
    c = np.zeros((*X.shape, 3), np.float32)
    a = np.zeros_like(X)
    for m, tinte, r in ((tubo, "#cfccc4", 2.1), (dedo, "#b5b1a8", 9), (pesa, "#8f8b83", 7), (pivote, "#d9d6cd", 6.5), (capsula, "#2a2726", 4.6)):
        k = rampa(m, .5)
        c = mezcla(c, color(tinte) * brillo(r)[..., None] * 1.25, k)
        a = np.maximum(a, k)
    guardar("brazo", revelar(c, 1.1), a, 90)


def mueble():
    """Mueble bajo para la tornamesa, lleno de discos."""
    s = 3
    X, Y = lienzo(0, 0, 300, 100, s)
    alto, ancho = X.shape
    c, rel = nogal(alto, ancho, 61, s)
    h = 8 * suave(dentro(X, Y, 0, 0, 300, 80), 2) + rel * .3
    azar = np.random.default_rng(8)
    lomos = ["#7a2d24", "#d9cdb2", "#23392f", "#1e2430", "#b98a3e", "#40302a", "#8f9a8c", "#ddd6c6", "#59222b", "#2f4a5c", "#c7643a", "#171615"]
    for x0, x1 in ((9, 146), (154, 291)):
        nicho = dentro(X, Y, x0, 9, x1, 72)
        c = mezcla(c, color("#120b07"), rampa(nicho, .6))
        h = np.where(nicho > 0, -14, h)
        x = x0 + 2.0
        while x < x1 - 5:
            g = azar.uniform(2.0, 4.6)
            if x > x1 - 30 and azar.random() < .30:      # algún hueco, como en cualquier colección
                x += g * 1.5
                continue
            cima = 14 + azar.uniform(0, 3.5)
            lomo = dentro(X, Y, x, cima, x + g - .35, 72)
            tinte = color(lomos[azar.integers(len(lomos))]) * azar.uniform(.75, 1.1)
            titulo = np.exp(-((X - x - g / 2) / (g * .22)) ** 2) * (Y > cima + 9) * (Y < cima + azar.uniform(20, 44)) * (np.sin(Y * 5 + x * 9) > -.3)
            claro = color("#efe6d2") if tinte.mean() < .3 else color("#2b211b")
            k = rampa(lomo, .35)
            c = mezcla(c, mezcla(tinte * np.ones((*X.shape, 1)), claro, .55 * titulo), k)
            h = np.where(lomo > 0, -4 + 1.2 * suave(lomo, 1.2), h)
            x += g
    luz = iluminar(c, h * s * .5, LAMPARA, C_LAMPARA * 1.05, C_SALA * 1.25, .03, 24, difusa=.25)
    # Patas cortas
    pata = np.maximum(dentro(X, Y, 16, 78, 27, 100), dentro(X, Y, 273, 78, 284, 100))
    cuerpo = dentro(X, Y, 0, 0, 300, 80)
    luz = np.where((cuerpo > 0)[..., None], luz, c * (.30 + .5 * rampa(Y - 80, 20))[..., None] * C_LAMPARA)
    guardar("mueble", revelar(luz, 1.1), np.maximum(rampa(cuerpo, .5), rampa(pata, .5)), 86)

    # La misma madera para la cubierta y los costados
    X, Y = lienzo(0, 0, 300, 180, 2)
    c, rel = nogal(*X.shape, 62, 2)
    guardar("nogal", revelar(iluminar(c, rel * .25, LAMPARA, C_LAMPARA * 1.1, C_SALA * 1.3, .04, 24), 1.1), calidad=80)


TEXTURAS = {f.__name__: f for f in (fachada, calle, puerta, maceta, muro, costado, duela, techo, marcos, lienzo_crudo, lampara, caja, tornamesa, mueble)}

if __name__ == "__main__":
    pedidas = [a for a in sys.argv[1:] if a != "--borrador"] or list(TEXTURAS)
    with ProcessPoolExecutor(min(4, len(pedidas))) as grupo:
        for tarea in [grupo.submit(TEXTURAS[n]) for n in pedidas]:
            tarea.result()
