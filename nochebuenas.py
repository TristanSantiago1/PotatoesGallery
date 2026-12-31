"""
Dibuja un ramo de nochebuenas con turtle, mancha por mancha, y después
escribe el mensaje: "Merry Christmas and Happy New Year Little Potato".

Uso:  python nochebuenas.py
Necesita nochebuenas.json en la misma carpeta. No hay que instalar nada:
turtle y json ya vienen con Python.
"""
import json
import math
import time
import turtle
from pathlib import Path

# Tiempos en segundos
RAMO = 10          # lo que tarda en completarse el ramo
MENSAJE = 10       # momento en que empieza el mensaje
ENTRE_LETRAS = .09
TRAZO = .55        # la pluma dorada recorre el borde de la letra
RELLENO = .40      # la letra se llena de color

PLUMA = (232, 178, 74)


def hexadecimal(color, brillo=1.0):
    """Color para turtle; con brillo menor a 1 se funde con el fondo negro."""
    return "#{:02x}{:02x}{:02x}".format(*(round(c * brillo) for c in color))


class Lienzo:
    """Convierte coordenadas de la imagen a la ventana de turtle."""

    def __init__(self, ancho, alto):
        self.pantalla = turtle.Screen()
        self.pantalla.title("Poinsettias")
        self.pantalla.bgcolor("black")
        # La ventana más grande que quepa en el monitor sin deformar el dibujo
        monitor = self.pantalla.getcanvas()
        self.escala = min(monitor.winfo_screenheight() * .84 / alto,
                          monitor.winfo_screenwidth() * .90 / ancho)
        self.pantalla.setup(round(ancho * self.escala) + 20,
                            round(alto * self.escala) + 20)
        self.pantalla.tracer(0)
        self.centro = ancho / 2, alto / 2

    def pluma(self):
        t = turtle.Turtle(visible=False)
        t.speed(0)
        t.setundobuffer(None)
        t.penup()
        return t

    def punto(self, x, y):
        # En la imagen la "y" crece hacia abajo y en turtle hacia arriba
        return (x - self.centro[0]) * self.escala, (self.centro[1] - y) * self.escala


def dibujar_mancha(t, lienzo, mancha):
    """Rellena una mancha del ramo: su contorno con su color."""
    color = hexadecimal(mancha["color"])
    puntos = [lienzo.punto(x, y) for x, y in mancha["contour"]]
    t.color(color, color)
    t.penup()
    t.goto(puntos[0])
    t.pendown()
    t.begin_fill()
    for punto in puntos[1:]:
        t.goto(punto)
    t.goto(puntos[0])
    t.end_fill()
    # Sin esto turtle repinta esta línea en cada cuadro y el mensaje va a tirones
    t.penup()


def dibujar_letra(t, lienzo, letra, edad):
    """Dibuja una letra según los segundos que lleva: primero borde, luego color."""
    t.clear()
    contornos = [[lienzo.punto(x, y) for x, y in c] for c in letra["contornos"]]

    if edad >= TRAZO:
        brillo = min((edad - TRAZO) / RELLENO, 1)
        t.penup()
        t.fillcolor(hexadecimal(letra["color"], brillo))
        origen = contornos[0][0]
        t.goto(origen)
        t.begin_fill()
        for contorno in contornos:
            for punto in contorno + [contorno[0], origen]:
                t.goto(punto)
        t.end_fill()
        if brillo == 1:
            return

    # Borde dorado: solo la parte que la pluma ya recorrió
    t.pencolor(hexadecimal(PLUMA))
    t.pensize(max(1, 2 * lienzo.escala))
    for contorno in contornos:
        cerrado = contorno + [contorno[0]]
        hasta = max(2, math.ceil(len(cerrado) * min(edad / TRAZO, 1)))
        t.penup()
        t.goto(cerrado[0])
        t.pendown()
        for punto in cerrado[1:hasta]:
            t.goto(punto)
        t.penup()


def dibujar_destellos(t, lienzo, destellos, edad):
    """Estrellitas de cuatro picos que titilan alrededor del mensaje."""
    t.clear()
    for i, (x, y, tamano) in enumerate(destellos):
        brillo = max(0, math.sin(edad * 1.7 - i * 2.1)) ** 2 * min(edad, 1)
        if brillo < .03:
            continue
        r = tamano * (.55 + .45 * brillo)
        t.fillcolor(hexadecimal((255, 240, 200), brillo))
        t.penup()
        t.goto(lienzo.punto(x, y - r))
        t.begin_fill()
        for k in range(1, 8):
            largo = r if k % 2 == 0 else r * .2
            giro = math.radians(45 * k)
            t.goto(lienzo.punto(x + largo * math.sin(giro), y - largo * math.cos(giro)))
        t.end_fill()


def animar(archivo):
    dibujo = json.loads(Path(archivo).read_text(encoding="utf-8"))
    manchas, letras = dibujo["regiones"], dibujo["letras"]
    lienzo = Lienzo(dibujo["ancho"], dibujo["alto"])

    pluma_ramo = lienzo.pluma()
    plumas_letras = [lienzo.pluma() for _ in letras]
    pluma_destellos = lienzo.pluma()

    dibujadas = 0            # manchas del ramo ya pintadas
    terminadas = set()       # letras que ya no cambian
    inicio = time.perf_counter()

    def avanzar():
        """Pinta lo que ya toca según el tiempo transcurrido."""
        nonlocal dibujadas
        ahora = time.perf_counter() - inicio

        # Al cuadrado: las manchas grandes salen despacio y el detalle, rápido
        meta = max(1, round(len(manchas) * min(ahora / RAMO, 1) ** 2))
        while dibujadas < meta:
            dibujar_mancha(pluma_ramo, lienzo, manchas[dibujadas])
            dibujadas += 1

        for i, letra in enumerate(letras):
            edad = ahora - MENSAJE - i * ENTRE_LETRAS
            if edad > 0 and i not in terminadas:
                dibujar_letra(plumas_letras[i], lienzo, letra, edad)
                if edad >= TRAZO + RELLENO:
                    terminadas.add(i)

        if len(terminadas) == len(letras):
            fin = MENSAJE + len(letras) * ENTRE_LETRAS + TRAZO + RELLENO
            dibujar_destellos(pluma_destellos, lienzo, dibujo["destellos"], ahora - fin)

        lienzo.pantalla.update()
        lienzo.pantalla.ontimer(avanzar, 5)

    avanzar()
    lienzo.pantalla.mainloop()


if __name__ == "__main__":
    animar(Path(__file__).with_name("nochebuenas.json"))
