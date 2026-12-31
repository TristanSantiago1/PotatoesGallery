/*
 * Nochebuenas: versión para navegador de nochebuenas.py.
 * Dibuja con <canvas> lo mismo que el original con turtle; los contornos y
 * colores vienen de datos.js, que genera crear_nochebuenas.py.
 */
(function () {
  // Tiempos en segundos (los mismos que en nochebuenas.py)
  const RAMO = 10;
  const MENSAJE = 10;
  const ENTRE_LETRAS = 0.09;
  const TRAZO = 0.55;
  const RELLENO = 0.4;

  const rgb = (color, opacidad = 1) => `rgba(${color.join(",")},${opacidad})`;

  function silueta(puntos) {
    const linea = new Path2D();
    puntos.forEach(([x, y], i) => (i ? linea.lineTo(x, y) : linea.moveTo(x, y)));
    linea.closePath();
    return linea;
  }

  function largo(puntos) {
    return puntos.reduce((suma, [x, y], i) => {
      const [x2, y2] = puntos[(i + 1) % puntos.length];
      return suma + Math.hypot(x2 - x, y2 - y);
    }, 0);
  }

  window.GALERIA_OBRAS = window.GALERIA_OBRAS || {};
  window.GALERIA_OBRAS.nochebuenas = function crear(ctx) {
    const datos = window.DATOS_NOCHEBUENAS;
    const manchas = datos.regiones;
    const letras = datos.letras.map((letra) => {
      const relleno = new Path2D();
      const trazos = letra.contornos.map((c) => {
        const linea = silueta(c);
        relleno.addPath(linea);
        return { linea, largo: largo(c) };
      });
      return { color: letra.color, relleno, trazos };
    });
    const finMensaje = MENSAJE + letras.length * ENTRE_LETRAS + TRAZO + RELLENO;
    // Franja de arriba donde solo hay letras: se puede borrar en cada cuadro
    const franja = Math.min(...manchas.flatMap((m) => m.contour.map((p) => p[1]))) - 4;
    let dibujadas = 0;

    function limpiar() {
      ctx.setLineDash([]);
      ctx.globalAlpha = 1;
      ctx.fillStyle = "#000";
      ctx.fillRect(0, 0, datos.ancho, datos.alto);
      dibujadas = 0;
    }

    function dibujarMancha({ color, contour }) {
      const linea = silueta(contour);
      ctx.fillStyle = ctx.strokeStyle = rgb(color);
      ctx.lineWidth = 1.2; // tapa las rendijas entre manchas vecinas
      ctx.fill(linea);
      ctx.stroke(linea);
    }

    function dibujarLetra({ color, relleno, trazos }, edad) {
      const lleno = Math.min(Math.max((edad - TRAZO) / RELLENO, 0), 1);
      if (lleno) {
        ctx.fillStyle = rgb(color, lleno);
        ctx.fill(relleno);
      }
      if (lleno < 1) {
        const avance = Math.min(edad / TRAZO, 1);
        ctx.strokeStyle = rgb([232, 178, 74], 1 - lleno);
        ctx.lineWidth = 2.4;
        for (const t of trazos) {
          ctx.setLineDash([t.largo * avance, t.largo]);
          ctx.stroke(t.linea);
        }
        ctx.setLineDash([]);
      }
    }

    function dibujarDestello([x, y, tamano], brillo) {
      const r = tamano * (0.55 + 0.45 * brillo);
      ctx.fillStyle = rgb([255, 240, 200], brillo);
      ctx.beginPath();
      for (let k = 0; k < 8; k++) {
        const radio = k % 2 ? r * 0.2 : r;
        const giro = (Math.PI / 4) * k;
        ctx.lineTo(x + radio * Math.sin(giro), y - radio * Math.cos(giro));
      }
      ctx.fill();
    }

    return {
      duracion: finMensaje,

      /** Lo que se ve colgado antes de reproducir: un boceto apenas marcado. */
      portada() {
        limpiar();
        ctx.lineWidth = 1.6;
        for (const { color, contour } of manchas.slice(0, 260)) {
          ctx.strokeStyle = rgb(color, 0.5);
          ctx.stroke(silueta(contour));
        }
      },

      limpiar,

      /** Pinta lo que toca a los `s` segundos de haber empezado. */
      cuadro(s) {
        // Al cuadrado: las manchas grandes salen despacio y el detalle, rápido
        const meta = Math.max(1, Math.round(manchas.length * Math.min(s / RAMO, 1) ** 2));
        while (dibujadas < meta) dibujarMancha(manchas[dibujadas++]);
        if (s < MENSAJE) return;

        ctx.fillStyle = "#000";
        ctx.fillRect(0, 0, datos.ancho, franja);
        letras.forEach((letra, i) => {
          const edad = s - MENSAJE - i * ENTRE_LETRAS;
          if (edad > 0) dibujarLetra(letra, edad);
        });

        const edad = s - finMensaje;
        if (edad > 0) {
          datos.destellos.forEach((destello, i) => {
            const brillo =
              Math.max(0, Math.sin(edad * 1.7 - i * 2.1)) ** 2 * Math.min(edad, 1);
            if (brillo > 0.03) dibujarDestello(destello, brillo);
          });
        }
      },
    };
  };
})();
