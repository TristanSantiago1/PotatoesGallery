/*
 * Lo único dibujado a mano en la galería: las papitas, las flechas y lo que
 * está escrito en las notas. Todo lo demás son texturas (crear_texturas.py).
 *
 * Los trazos llevan un pulso que tiembla un poco y se repasan dos veces con
 * tinta. El temblor es siempre el mismo, así el dibujo no cambia al recargar.
 */
window.Dibujo = (function () {
  const TINTA = "#2d2438";
  const COLOR = {
    papa: "#d9a662", papaSombra: "#c08a48", hojaClara: "#8fbf6d", amarillo: "#f6c945",
    rojo: "#dc4b3e", rojoHondo: "#b23329", rosa: "#f3a3a0", mono: "#f191b4", monoHondo: "#d9668f", papel: "#fbf9f4",
  };

  /* ---------- El pulso ---------- */

  let semilla = 24;
  const azar = () => (semilla = (semilla * 16807) % 2147483647) / 2147483647;
  const temblor = (n) => (azar() - 0.5) * 2 * n;
  const n1 = (v) => Math.round(v * 10) / 10;

  /** Curva suave que pasa por todos los puntos. */
  function curva(p, cerrada = false, seguir = false) {
    const n = p.length;
    const en = (i) => (cerrada ? p[(i + n) % n] : p[Math.max(0, Math.min(n - 1, i))]);
    let d = `${seguir ? "L" : "M"}${n1(p[0][0])} ${n1(p[0][1])}`;
    for (let i = 0; i < (cerrada ? n : n - 1); i++) {
      const [a, b, c, e] = [en(i - 1), en(i), en(i + 1), en(i + 2)];
      d += `C${n1(b[0] + (c[0] - a[0]) / 6)} ${n1(b[1] + (c[1] - a[1]) / 6)} ` +
           `${n1(c[0] - (e[0] - b[0]) / 6)} ${n1(c[1] - (e[1] - b[1]) / 6)} ${n1(c[0])} ${n1(c[1])}`;
    }
    return cerrada ? d + "z" : d;
  }

  /** Recta hecha a pulso; los extremos quedan donde se piden. */
  function linea(x1, y1, x2, y2, t = 2, seguir = false) {
    const pasos = Math.max(2, Math.round(Math.hypot(x2 - x1, y2 - y1) / 70));
    const p = [];
    for (let i = 0; i <= pasos; i++) {
      const k = i / pasos, orilla = i === 0 || i === pasos ? 0 : t;
      p.push([x1 + (x2 - x1) * k + temblor(orilla), y1 + (y2 - y1) * k + temblor(orilla)]);
    }
    return curva(p, false, seguir);
  }

  function poligono(esquinas, t = 2) {
    const e = esquinas.map(([x, y]) => [x + temblor(t), y + temblor(t)]);
    return e.map(([x, y], i) => {
      const [x2, y2] = e[(i + 1) % e.length];
      return linea(x, y, x2, y2, t, i > 0);
    }).join("") + "z";
  }

  function ovalo(cx, cy, rx, ry, t = 1.5) {
    const n = 11, giro = azar() * 6, p = [];
    for (let i = 0; i < n; i++) {
      const a = giro + (i / n) * Math.PI * 2;
      p.push([cx + Math.cos(a) * (rx + temblor(t)), cy + Math.sin(a) * (ry + temblor(t))]);
    }
    return curva(p, true);
  }

  /** Pinta una figura: `trazo` se llama varias veces para que nunca calce igual. */
  function figura(trazo, relleno, grosor = 4, tinta = TINTA) {
    return `<path d="${trazo()}" fill="${relleno}" transform="translate(${n1(1 + temblor(2))} ${n1(2 + temblor(1))})"/>` +
      raya(trazo, grosor, tinta);
  }

  function raya(trazo, grosor = 4, tinta = TINTA) {
    return `<g fill="none" stroke="${tinta}" stroke-linecap="round" stroke-linejoin="round">` +
      `<path stroke-width="${grosor}" d="${trazo()}"/>` +
      `<path stroke-width="${n1(grosor * 0.4)}" opacity=".7" d="${trazo()}"/></g>`;
  }

  const svg = (x, y, w, h, dentro) =>
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${x} ${y} ${w} ${h}" aria-hidden="true">${dentro}</svg>`;

  /* ---------- La papa y su flor ---------- */

  function flor(cx, cy, r, { petalo = "#fff", borde = TINTA, w = 2.5, centro = COLOR.amarillo } = {}) {
    const giro = azar() * 6;
    const petalos = () => {
      const p = [];
      for (let i = 0; i < 10; i++) {
        const a = giro + (i * Math.PI) / 5, largo = i % 2 ? r * 0.6 : r;
        p.push([cx + Math.cos(a) * (largo + temblor(r * 0.07)), cy + Math.sin(a) * (largo + temblor(r * 0.07))]);
      }
      return curva(p, true);
    };
    return figura(petalos, petalo, w, borde) + figura(() => ovalo(cx, cy, r * 0.24, r * 0.27, r * 0.04), centro, w * 0.8, borde);
  }

  function hoja(x, y, largo, grados, color, borde = TINTA, w = 2.5) {
    const a = (grados * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a), g = largo * 0.27;
    const en = (u, v) => [x + u * c - v * s, y + u * s + v * c];
    const forma = () => curva([en(0, 0), en(largo * 0.3, -g + temblor(1.5)), en(largo * 0.7, -g * 0.8), en(largo, 0),
      en(largo * 0.7, g * 0.8), en(largo * 0.3, g + temblor(1.5))], true);
    const [x2, y2] = en(largo * 0.8, 0);
    return figura(forma, color, w, borde) + raya(() => linea(x, y, x2, y2, 1), w * 0.6, borde);
  }

  /** Una papita: "gorra" o "mono". Sus partes llevan clase para que camine, mire y brinque. */
  function papita(cual) {
    const conGorra = cual === "gorra";
    const ropa = conGorra ? COLOR.rojo : COLOR.mono, franja = COLOR.papel;
    const cuerpo = "M79 27C108 22 135 45 140 82C145 116 137 150 106 160C76 169 38 163 25 131C12 97 20 66 37 47C49 34 62 28 79 27Z";
    const manga = (d) => `<path d="${d}" fill="none" stroke="${TINTA}" stroke-width="5" stroke-linecap="round"/>`;
    const bota = (x) => `<path d="M${x} 154v19" stroke="${TINTA}" stroke-width="5" stroke-linecap="round"/>
      <path d="M${x - 8} 170c5-4 13-4 16 1 8 0 13 4 12 12h-28z" fill="${ropa}" stroke="${TINTA}" stroke-width="3.500" stroke-linejoin="round"/>`;
    const corazon = (x, y, n) => `<path class="corazon c${n}" d="M${x} ${y}c-5-9-18-6-15 5 2 7 10 11 15 16 5-5 13-9 15-16 3-11-10-14-15-5z" fill="${COLOR.rojo}" stroke="${TINTA}" stroke-width="3"/>`;
    const brote = `<g class="brote">${raya(() => curva([[82, 30], [84, 18], [80, 6]]), 4, "#4c7a3d")}${hoja(82, 14, 26, 8, COLOR.hojaClara)}${flor(78, 2, 14, { petalo: "#e3d6f5", w: 2.200 })}</g>`;

    // La gorra tapa las cejas; el brote se asoma por el botón de arriba
    const gorra = `
      <path d="M27 63C24 34 48 12 82 12C116 12 139 34 137 62C104 50 60 50 27 63Z" fill="${COLOR.rojo}"/>
      <path d="M112 19C129 27 138 43 137 62C129 59 120 57 111 56C118 44 118 31 112 19Z" fill="${COLOR.rojoHondo}" opacity=".7"/>
      <path d="M82 13C66 22 60 36 60 53M83 13C100 22 107 36 107 54" fill="none" stroke="${COLOR.rojoHondo}" stroke-width="2.500" stroke-linecap="round"/>
      <path d="M27 63C24 34 48 12 82 12C116 12 139 34 137 62" fill="none" stroke="${TINTA}" stroke-width="4.500" stroke-linecap="round"/>
      <path d="M25 63C55 45 110 44 139 61C152 65 158 73 152 76C124 62 76 60 47 72C34 76 22 74 25 63Z" fill="${COLOR.rojoHondo}" stroke="${TINTA}" stroke-width="4" stroke-linejoin="round"/>
      <path d="M40 62C68 51 104 51 132 62" fill="none" stroke="${COLOR.rosa}" stroke-width="2" stroke-linecap="round" opacity=".7"/>
      <ellipse cx="82" cy="12" rx="7" ry="4" fill="${COLOR.rojoHondo}" stroke="${TINTA}" stroke-width="3"/>`;
    const lazo = `<g transform="translate(116 37) rotate(24)"><g class="lazo">
      <path d="M-4 5C-12 14-14 22-20 29L-9 27-3 33C0 24 0 14 0 6ZM4 5C10 13 14 20 21 26L10 26 6 33C2 24 1 14 0 6Z" fill="${COLOR.monoHondo}" stroke="${TINTA}" stroke-width="3" stroke-linejoin="round"/>
      <path d="M0 0C-9-18-33-24-37-9C-41 6-20 17 0 4Z" fill="${COLOR.mono}" stroke="${TINTA}" stroke-width="3.500" stroke-linejoin="round"/>
      <path d="M0 0C9-18 33-24 37-9C41 6 20 17 0 4Z" fill="${COLOR.mono}" stroke="${TINTA}" stroke-width="3.500" stroke-linejoin="round"/>
      <path d="M-7 0C-14-5-20-7-27-6M7 0C14-5 20-7 27-6" fill="none" stroke="${COLOR.monoHondo}" stroke-width="3" stroke-linecap="round"/>
      <ellipse cx="0" cy="1" rx="8" ry="9" fill="${COLOR.mono}" stroke="${TINTA}" stroke-width="3.500"/></g></g>`;

    return svg(0, 0, 160, 190, `
      <g class="pierna uno">${bota(62)}</g><g class="pierna dos">${bota(98)}</g>
      <g class="tronco">
        ${conGorra ? `<g transform="translate(0 -17)">${brote}</g>` : brote}
        <g class="brazo atras">${manga("M28 112C16 118 12 126 12 138")}</g>
        <path d="${cuerpo}" fill="${COLOR.papa}" transform="translate(2 1)"/>
        <path d="M140 84C145 116 137 150 106 160C84 166 60 165 42 154C84 160 126 140 128 58C135 65 139 74 140 84Z" fill="${COLOR.papaSombra}" opacity=".65"/>
        <path d="${cuerpo}" fill="none" stroke="${TINTA}" stroke-width="4.500" stroke-linejoin="round"/>
        <path d="M34 98c1-3 3-5 6-6M124 100c2 2 3 5 3 8${conGorra ? "" : "M44 62c4-4 8-5 12-4"}" fill="none" stroke="${TINTA}" stroke-width="2.500" stroke-linecap="round" opacity=".55"/>
        <ellipse cx="49" cy="98" rx="9" ry="6" fill="${COLOR.rosa}"/><ellipse cx="111" cy="96" rx="9" ry="6" fill="${COLOR.rosa}"/>
        <g class="ojos"><ellipse cx="65" cy="85" rx="5" ry="7.500" fill="${TINTA}"/><ellipse cx="96" cy="84" rx="5" ry="7.500" fill="${TINTA}"/>
          <circle cx="67" cy="82" r="1.900" fill="#fff"/><circle cx="98" cy="81" r="1.900" fill="#fff"/></g>
        <path d="M72 99c4 6 13 6 17 0" fill="none" stroke="${TINTA}" stroke-width="3.500" stroke-linecap="round"/>
        <path d="M104 122l14 34 15-6-13-32z" fill="${ropa}" stroke="${TINTA}" stroke-width="3.500" stroke-linejoin="round"/>
        <path d="M110 138l13-6M114 149l14-6" stroke="${franja}" stroke-width="4"/>
        <path d="M21 112c30 18 90 18 120-4 2 7 2 12-1 18-32 20-86 20-114 3-4-5-5-11-5-17z" fill="${ropa}" stroke="${TINTA}" stroke-width="3.500" stroke-linejoin="round"/>
        <path d="M42 123l-3 13M66 128l-1 14M92 127l2 14M118 120l5 12" stroke="${franja}" stroke-width="5"/>
        ${conGorra ? gorra : lazo}
        <g class="brazo frente">${manga("M133 116C146 120 150 128 149 140")}</g>
      </g>
      ${corazon(40, -6, 1)}${corazon(120, -18, 2)}${corazon(84, -36, 3)}`);
  }

  /** Los dos brazos que se dan la mano; galeria.js acomoda el trazo a cada paso. */
  const manos = () => svg(0, 0, 200, 100, `<path fill="none" stroke="${TINTA}" stroke-width="4.500" stroke-linecap="round"/>`);

  /** Las cabezas que marcan en el mapa dónde van. */
  const cabecitas = () => {
    const cabeza = (x, k, encima) => `<g transform="translate(${x} ${(1 - k) * 160}) scale(${k})">
      <path d="M79 27C108 22 135 45 140 82C145 116 137 150 106 160C76 169 38 163 25 131C12 97 20 66 37 47C49 34 62 28 79 27Z" fill="${COLOR.papa}" stroke="${TINTA}" stroke-width="11"/>
      <ellipse cx="62" cy="98" rx="9" ry="13" fill="${TINTA}"/><ellipse cx="100" cy="97" rx="9" ry="13" fill="${TINTA}"/>${encima}</g>`;
    return svg(0, 0, 268, 176, cabeza(-8, .92, `<path d="M108 34C90 6 66 6 70 30 74 48 96 46 108 34ZM110 34C128 6 152 6 148 30 144 48 122 46 110 34Z" fill="${COLOR.mono}" stroke="${TINTA}" stroke-width="9" stroke-linejoin="round"/>`) +
      cabeza(118, 1, `<path d="M22 70C18 28 50 8 82 8 118 8 146 32 142 66L160 80C120 62 60 62 22 70Z" fill="${COLOR.rojo}" stroke="${TINTA}" stroke-width="10" stroke-linejoin="round"/>`));
  };

  /* ---------- Las notas ---------- */

  /** Lo escrito en la hoja que está pegada en la puerta (la hoja es parte de puerta.webp). */
  const recado = (renglones) => svg(0, 0, 440, 660, `<g transform="rotate(-2.500 210 290)">
    <text class="recado" y="${294 - renglones.length * 16.500}" text-anchor="middle" font-size="25" fill="${TINTA}">${
      renglones.map((r, i) => `<tspan x="207" dy="${i ? 33 : 0}">${r}</tspan>`).join("")}</text>
    <path d="M207 362c-4-8-15-5-12 4 2 6 8 9 12 13 4-4 10-7 12-13 3-9-8-12-12-4z" fill="${COLOR.rojo}"/></g>`);

  const flecha = () => svg(0, 0, 200, 60, raya(() => curva([[8, 34], [60, 18], [120, 26], [184, 32]]), 5) + raya(() => curva([[160, 12], [186, 32], [158, 52]]), 5));

  const botonVer = () => svg(0, 0, 120, 120, `<circle cx="60" cy="60" r="50" fill="${COLOR.papel}"/>` + figura(() => poligono([[47, 36], [86, 60], [47, 85]], 2), COLOR.rojo, 3.500));

  return { papita, manos, cabecitas, recado, flecha, botonVer };
})();
