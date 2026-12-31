"""
Genera los datos del dibujo: las manchas del ramo y las letras del mensaje.

    nochebuenas.json                        lo usa nochebuenas.py
    galeria/obras/nochebuenas/datos.js      lo usa la página web

Solo hace falta ejecutarlo si quieres cambiar el ramo o el mensaje.
Necesita:  pip install numpy pillow

El ramo: se pinta -> se reduce a pocos colores planos -> se busca cada
mancha de color -> se guarda su contorno. Con las letras se hace lo mismo.
"""
import json
import math
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

LADO = 1000          # tamaño del ramo en píxeles
ALTO = 1315          # alto total: el mensaje arriba y el ramo abajo
BAJAR_RAMO = 332     # espacio que se le deja al mensaje
AREA_MINIMA = 4      # manchas más pequeñas que esto se descartan
SEMILLA = 24         # cámbiala para obtener otro ramo

# (x, y, radio, giro en grados) de cada flor, de atrás hacia adelante
FLORES = [
    (645, 325, 292, 8),
    (300, 455, 268, 40),
    (560, 690, 285, 22),
]

# (x, y, largo, ancho, ángulo) de las hojas; 0° = derecha, 90° = arriba
HOJAS = [
    (370, 330, 250, 66, 122),
    (440, 310, 215, 58, 92),
    (800, 400, 165, 60, -12),
    (690, 455, 250, 68, -30),
    (250, 580, 225, 66, 208),
    (350, 680, 245, 70, 226),
    (670, 780, 225, 66, -46),
    (480, 830, 140, 52, 250),
    (790, 230, 150, 54, 44),
    (170, 400, 135, 50, 160),
]

# (texto, tamaño de letra, altura del renglón, color)
MENSAJE = [
    ("Merry Christmas", 124, 144, "#fff1d6"),
    ("and Happy New Year", 88, 244, "#fff1d6"),
    ("Little Potato", 124, 362, "#fbd95f"),
]
FUENTE = "SCRIPTBL.TTF"   # Script MT Bold; aquí va cualquier .ttf instalado

# (x, y, tamaño) de los destellos que titilan alrededor del mensaje
DESTELLOS = [
    (52, 84, 17), (957, 80, 22), (46, 198, 10), (950, 208, 12),
    (150, 328, 20), (858, 340, 15), (420, 52, 9), (72, 352, 8), (936, 322, 9),
]

ROJOS = ["#4a0710", "#760a19", "#a10f20", "#c5172a", "#de2a35", "#ee4c4c", "#fa8276"]
VERDES = ["#10291a", "#1c4527", "#2f6637", "#52894a", "#8db56f"]
AMARILLOS = ["#5d6b1c", "#97a22c", "#d6bf35", "#fbe264"]
PALETAS = {1: ROJOS, 2: VERDES, 3: AMARILLOS}

rng = np.random.default_rng(SEMILLA)
YY, XX = np.mgrid[0:LADO, 0:LADO].astype(float)
material = np.zeros((LADO, LADO), np.uint8)   # 0 fondo, 1 rojo, 2 verde, 3 centro
tono = np.zeros((LADO, LADO))                 # 0 oscuro ... 1 claro


def desenfocar(matriz, radio):
    imagen = Image.fromarray((np.clip(matriz, 0, 1) * 255).astype(np.uint8))
    return np.asarray(imagen.filter(ImageFilter.GaussianBlur(radio))) / 255


def ruido(celdas):
    """Ruido suave entre -1 y 1, para que las manchas no salgan perfectas."""
    chico = Image.fromarray((rng.random((celdas, celdas)) * 255).astype(np.uint8))
    return np.asarray(chico.resize((LADO, LADO), Image.BICUBIC)) / 127.5 - 1


RUIDO_GRANDE, RUIDO_FINO = ruido(28), ruido(110)


def ventana(x, y, medio):
    """Recuadro del lienzo alrededor de (x, y): solo se calcula esa parte."""
    x, y, medio = int(x), int(y), int(medio)
    return (slice(max(y - medio, 0), max(min(y + medio, LADO), 0)),
            slice(max(x - medio, 0), max(min(x + medio, LADO), 0)))


def sombrear(v, mascara, dx, dy, radio, fuerza):
    """Oscurece lo que ya está pintado debajo de una pieza nueva."""
    sombra = np.zeros(mascara.shape)
    sombra[dy:, dx:] = mascara[:mascara.shape[0] - dy, :mascara.shape[1] - dx]
    tono[v] -= fuerza * desenfocar(sombra, radio)


def petalo(x0, y0, largo, ancho, grados, mat, base, dientes=0.0):
    """Pinta una bráctea (roja) o una hoja (verde) con nervaduras y sombra."""
    a = math.radians(grados)
    v = ventana(x0 + largo / 2 * math.cos(a), y0 - largo / 2 * math.sin(a),
                largo * .6 + ancho + 50)
    dx, dy = XX[v] - x0, YY[v] - y0
    grueso, fino = RUIDO_GRANDE[v], RUIDO_FINO[v]
    along = dx * math.cos(a) - dy * math.sin(a)      # a lo largo de la nervadura
    across = dx * math.sin(a) + dy * math.cos(a)     # hacia los lados
    s = along / largo
    curva = rng.uniform(-0.10, 0.10) * largo
    across = across - curva * np.clip(s, 0, 1) ** 2

    # Silueta: base angosta, panza a la mitad y punta afilada
    perfil = np.interp(
        s,
        [0, .08, .18, .30, .42, .52, .64, .76, .87, .95, 1],
        [.16, .30, .58, .86, 1, .97, .78, .50, .24, .09, 0],
    )
    if dientes:   # picos laterales típicos de la nochebuena
        for centro in (.40, .60):
            perfil = perfil + dientes * np.clip(1 - np.abs(s - centro) / .055, 0, 1)
    fase = rng.uniform(0, 6)
    borde = 1 + .035 * np.sin(s * 34 + fase) + .05 * fino
    medio_ancho = np.maximum(perfil * ancho * borde, 1e-6)
    u = across / medio_ancho
    mascara = (s >= 0) & (s <= 1) & (np.abs(u) <= 1)
    if not mascara.any():
        return
    sombrear(v, mascara, 7, 11, 11, .34)

    # Luz desde arriba a la izquierda: cada mitad del pétalo recibe distinta
    luz = math.sin(a) * -.7 + math.cos(a) * -.7
    lado = np.tanh(u * 5)
    t = base + .12 * lado * luz
    t = t - .42 * np.clip(1 - s / .34, 0, 1)             # base hundida
    t = t + .13 * np.clip((s - .45) / .4, 0, 1)          # punta iluminada
    t = t - .13 * np.clip((np.abs(u) - .72) / .28, 0, 1)  # bordes
    nervio = (s - .20 * np.abs(u)) * 8.5
    dist = np.abs(nervio - np.round(nervio))
    t = t + .10 * (dist * 2) - .05                       # tejido abombado
    t = t - .13 * (dist < .085) * (np.abs(u) < .85)      # nervaduras laterales
    t = t + .24 * (np.abs(across) < np.clip(3.4 * (1 - s), 1.1, 3.4)) * (s > .07)
    t = t + .09 * grueso + .035 * fino

    material[v][mascara] = mat
    tono[v][mascara] = t[mascara]


def boton(x, y, r, mat, base):
    v = ventana(x, y, r + 20)
    dx, dy = XX[v] - x, YY[v] - y
    mascara = np.hypot(dx, dy) <= r
    sombrear(v, mascara, 2, 4, 3, .30)
    brillo = np.hypot(dx + r * .35, dy + r * .4) / r
    material[v][mascara] = mat
    tono[v][mascara] = (base + .35 - .42 * brillo)[mascara]


def flor(cx, cy, radio, giro):
    # (cuántas brácteas, largo, ancho, tono, dientes) de afuera hacia adentro
    capas = [
        (7, 1.00, .235, .47, .13),
        (6, .80, .200, .56, .08),
        (5, .56, .145, .64, .0),
        (5, .34, .085, .70, .0),
    ]
    for i, (n, largo, ancho, base, dientes) in enumerate(capas):
        for k in rng.permutation(n):
            ang = giro + i * 27 + 360 * k / n + rng.uniform(-7, 7)
            esc = rng.uniform(.90, 1.06)
            # Ligera perspectiva: las brácteas verticales se ven más cortas
            persp = 1 - .10 * abs(math.sin(math.radians(ang)))
            a = math.radians(ang)
            x0, y0 = cx + 7 * math.cos(a), cy - 7 * math.sin(a)
            petalo(x0, y0, radio * largo * esc * persp, radio * ancho * esc,
                   ang, 1, base + rng.uniform(-.05, .05), dientes)

    # Ciatios: los botoncitos amarillos del centro
    v = ventana(cx, cy, radio * .12 + 40)
    sombrear(v, np.hypot(XX[v] - cx, YY[v] - cy) < radio * .12, 0, 3, 8, .35)
    puntos = [(0, 0)]
    puntos += [(radio * .062, 60 * k + giro) for k in range(6)]
    puntos += [(radio * .108, 40 * k + giro + 15) for k in range(9)]
    for d, ang in reversed(puntos):
        a = math.radians(ang + rng.uniform(-8, 8))
        x, y = cx + d * math.cos(a), cy - d * math.sin(a)
        r = radio * rng.uniform(.034, .042)
        boton(x, y, r, 3, rng.uniform(.50, .68))
        if rng.random() < .45:
            boton(x, y - r * .1, r * .42, 1, .55)


def aplanar():
    """Convierte material + tono en un índice de color por píxel."""
    indice = np.zeros((LADO, LADO), np.uint8)
    colores = ["#000000"]
    for mat, paleta in PALETAS.items():
        nivel = np.clip((tono * len(paleta)).astype(int), 0, len(paleta) - 1)
        m = material == mat
        indice[m] = len(colores) + nivel[m]
        colores += paleta
    imagen = Image.fromarray(indice).filter(ImageFilter.ModeFilter(5))
    return np.asarray(imagen), colores


def contorno_exterior(etiquetas, etiqueta, fila, col):
    """Recorre el borde de una mancha por las orillas de sus píxeles."""
    def dentro(f, c):
        return (0 <= f < len(etiquetas) and 0 <= c < len(etiquetas[0])
                and etiquetas[f][c] == etiqueta)

    # Se camina con la mancha siempre a la derecha, empezando hacia el este
    pasos = [(1, 0), (0, 1), (-1, 0), (0, -1)]                 # E, S, O, N
    izquierda = [(-1, 0), (0, 0), (0, -1), (-1, -1)]           # píxel delante-izq.
    derecha = [(0, 0), (0, -1), (-1, -1), (-1, 0)]             # píxel delante-der.
    x, y, d = col, fila, 0
    puntos = []
    while True:
        puntos.append((x, y))
        x, y = x + pasos[d][0], y + pasos[d][1]
        if (x, y) == (col, fila):
            break
        if not dentro(y + derecha[d][0], x + derecha[d][1]):
            d = (d + 1) % 4
        elif dentro(y + izquierda[d][0], x + izquierda[d][1]):
            d = (d + 3) % 4
    return puntos


def simplificar(puntos, tolerancia):
    """Douglas-Peucker: quita los puntos que casi no cambian la forma."""
    p = np.array(puntos, float)
    guardar = np.zeros(len(p), bool)
    lejos = int(np.argmax(np.hypot(*(p - p[0]).T)))
    guardar[[0, lejos, len(p) - 1]] = True
    pila = [(0, lejos), (lejos, len(p) - 1)]
    while pila:
        i, j = pila.pop()
        if j <= i + 1:
            continue
        ab, resto = p[j] - p[i], p[i + 1:j] - p[i]
        norma = math.hypot(*ab)
        if norma:
            dist = np.abs(ab[0] * resto[:, 1] - ab[1] * resto[:, 0]) / norma
        else:
            dist = np.hypot(*resto.T)
        k = int(np.argmax(dist))
        if dist[k] > tolerancia:
            k += i + 1
            guardar[k] = True
            pila += [(i, k), (k, j)]
    return p[guardar]


def buscar_regiones(indice, colores):
    filas = indice.tolist()
    etiquetas = [[0] * LADO for _ in range(LADO)]
    regiones, actual = [], 0
    for f in range(LADO):
        for c in range(LADO):
            color = filas[f][c]
            if etiquetas[f][c] or not color:
                continue
            actual += 1
            etiquetas[f][c] = actual
            pila, area = [(f, c)], 0
            while pila:
                y, x = pila.pop()
                area += 1
                for ny, nx in ((y + 1, x), (y - 1, x), (y, x + 1), (y, x - 1)):
                    if (0 <= ny < LADO and 0 <= nx < LADO
                            and not etiquetas[ny][nx] and filas[ny][nx] == color):
                        etiquetas[ny][nx] = actual
                        pila.append((ny, nx))
            if area < AREA_MINIMA:
                continue
            pts = simplificar(contorno_exterior(etiquetas, actual, f, c), .9)
            if len(pts) < 3:
                continue
            x, y = pts[:, 0], pts[:, 1]
            encerrada = abs(np.dot(x, np.roll(y, 1)) - np.dot(y, np.roll(x, 1))) / 2
            h = colores[color]
            regiones.append((encerrada, {
                "color": [int(h[i:i + 2], 16) for i in (1, 3, 5)],
                "contour": (pts.astype(int) + [0, BAJAR_RAMO]).tolist(),
            }))
    # De mayor a menor: así una mancha nunca tapa a las que tiene adentro
    regiones.sort(key=lambda r: -r[0])
    return [r for _, r in regiones]


def contornos_de_letra(letra, fuente, escala):
    """Contornos de una letra, en píxeles, medidos desde su punto de apoyo."""
    x0, y0, x1, y1 = (int(v) for v in fuente.getbbox(letra, anchor="ls"))
    ancho, alto = x1 - x0 + 4, y1 - y0 + 4
    imagen = Image.new("L", (ancho, alto))
    ImageDraw.Draw(imagen).text((2 - x0, 2 - y0), letra, 255, fuente, anchor="ls")
    tinta = (np.asarray(imagen) > 127).tolist()
    etiquetas = [[0] * ancho for _ in range(alto)]
    contornos, actual = [], 0
    for f in range(alto):
        for c in range(ancho):
            if etiquetas[f][c]:
                continue
            actual += 1
            etiquetas[f][c] = actual
            pila, area = [(f, c)], 0
            while pila:
                y, x = pila.pop()
                area += 1
                for ny, nx in ((y + 1, x), (y - 1, x), (y, x + 1), (y, x - 1)):
                    if (0 <= ny < alto and 0 <= nx < ancho
                            and not etiquetas[ny][nx] and tinta[ny][nx] == tinta[f][c]):
                        etiquetas[ny][nx] = actual
                        pila.append((ny, nx))
            if actual == 1 or area < 12:      # la 1 es el fondo de afuera
                continue
            pts = simplificar(contorno_exterior(etiquetas, actual, f, c), .9)
            pts = (pts + [x0 - 2, y0 - 2]) / escala
            # Los huecos (a, e, o...) van al revés para que queden sin rellenar
            contornos.append(pts if tinta[f][c] else pts[::-1])
    return contornos


def crear_mensaje():
    escala, letras = 3, []      # se calcula al triple para que la curva sea fina
    for texto, tamano, altura, color in MENSAJE:
        fuente = ImageFont.truetype(FUENTE, tamano * escala)
        inicio = (LADO - fuente.getlength(texto) / escala) / 2
        hechas = {}
        for i, letra in enumerate(texto):
            if letra == " ":
                continue
            if letra not in hechas:
                hechas[letra] = contornos_de_letra(letra, fuente, escala)
            x = inicio + (fuente.getlength(texto[:i + 1])
                          - fuente.getlength(letra)) / escala
            letras.append({
                "color": [int(color[k:k + 2], 16) for k in (1, 3, 5)],
                "contornos": [np.round(c + [x, altura], 1).tolist()
                              for c in hechas[letra]],
            })
    return letras


def crear_ramo():
    for x, y, largo, ancho, ang in HOJAS:
        petalo(x, y, largo, ancho, ang, 2, .50, .06)
    for datos in FLORES:
        flor(*datos)
    return buscar_regiones(*aplanar())


if __name__ == "__main__":
    dibujo = {
        "ancho": LADO, "alto": ALTO,
        "regiones": crear_ramo(),
        "letras": crear_mensaje(),
        "destellos": DESTELLOS,
    }
    texto = json.dumps(dibujo, separators=(",", ":"))
    aqui = Path(__file__).parent
    (aqui / "nochebuenas.json").write_text(texto, encoding="utf-8")
    web = aqui / "galeria" / "obras" / "nochebuenas"
    if web.is_dir():
        (web / "datos.js").write_text(
            f"window.DATOS_NOCHEBUENAS={texto};\n", encoding="utf-8")
    print(f"Listo: {len(dibujo['regiones'])} manchas y {len(dibujo['letras'])} letras")
