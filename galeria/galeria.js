/*
 * Galería: arma la escena 3D (puerta y sala), mueve la cámara y reproduce
 * las obras. Los cuadros se definen en obras.js; aquí no hay que tocar nada
 * para agregar uno.
 *
 * Coordenadas del mundo, en px: x a la derecha, y hacia abajo, z hacia el
 * visitante. La pared de los cuadros está en z = 0 y la puerta en z = PUERTA.
 */
(function () {
  const PISO = 400, TECHO = -480, PUERTA = 1500;
  const PASO = 900;          // distancia entre cuadros
  const ORILLA = 180;        // pared extra en los dos extremos de la sala
  const ALTURA = -72;        // centro de los cuadros
  const MARCO = 30;

  const obras = window.OBRAS;
  const quieto = matchMedia("(prefers-reduced-motion: reduce)");
  const $ = (id) => document.getElementById(id);
  const mundo = $("mundo"), escena = $("escena");

  let estado = "afuera", indice = 0;

  function cambiarEstado(nuevo) {
    estado = nuevo;
    document.body.dataset.estado = nuevo;
  }

  /* ---------- Construcción ---------- */

  /** Crea una pieza plana centrada en (x, y, z). */
  function pieza(padre, clase, { x = 0, y = 0, z = 0, w, h, giro = "" }, html = "", etiqueta = "div") {
    const el = document.createElement(etiqueta);
    el.className = `pieza ${clase}`;
    const lugar = `translate3d(${x}px,${y}px,${z}px) ${giro}`;
    el.style.cssText =
      `width:${w}px;height:${h}px;left:${-w / 2}px;top:${-h / 2}px;--lugar:${lugar}`;
    el.innerHTML = html;
    padre.append(el);
    return el;
  }

  function grupo(padre) {
    const el = document.createElement("div");
    el.className = "grupo";
    padre.append(el);
    return el;
  }

  const comoFondo = (svg) => `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
  mundo.style.setProperty("--tapiz", comoFondo(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 90 120" fill="none" stroke="#2d5c4f" stroke-width="1.6">
      <path d="M45 0C45 32 0 28 0 60s45 28 45 60M45 0c0 32 45 28 45 60s-45 28-45 60"/>
      <path fill="#2a564a" stroke="none" d="M45 34c9 10 12 18 0 34-12-16-9-24 0-34zM45 74c-3-8-12-12-20-10 3 9 11 13 20 10zm0 0c3-8 12-12 20-10-3 9-11 13-20 10zM0-26c9 10 12 18 0 34-12-16-9-24 0-34zM90-26c9 10 12 18 0 34-12-16-9-24 0-34zM0 94c9 10 12 18 0 34-12-16-9-24 0-34zM90 94c9 10 12 18 0 34-12-16-9-24 0-34z"/>
    </svg>`));
  mundo.style.setProperty("--zocalo", comoFondo(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 180 52">
      <path fill="#0f2621" d="M12 8h156v36H12z"/><path fill="#2b594d" d="M12 44h156V8l-4 4v28H16z"/>
      <path fill="#1a3a32" d="M16 12h148v28H16z"/></svg>`));

  function tablero(x, y, w, h) {   // un entrepaño de la puerta
    const a = x + w, b = y + h, i = 13;
    return `<path fill="#5a0c17" d="M${x} ${y}H${a}V${b}H${x}z"/>
      <path fill="#cf4552" d="M${a} ${y}V${b}H${x}l${i}-${i}H${a - i}V${y + i}z"/>
      <path fill="url(#realce)" d="M${x + i} ${y + i}H${a - i}V${b - i}H${x + i}z"/>`;
  }

  function hoja(espejo) {
    return `<svg viewBox="0 0 220 660" aria-hidden="true">
      <defs>
        <linearGradient id="realce" x2="1" y2="1"><stop stop-color="#bd2b3c"/><stop offset="1" stop-color="#8b1524"/></linearGradient>
        <linearGradient id="hoja" y2="1" x2=".25"><stop stop-color="#b42637"/><stop offset="1" stop-color="#8a1625"/></linearGradient>
        <linearGradient id="metal"><stop stop-color="#8c6323"/><stop offset=".45" stop-color="#ffe3a0"/><stop offset="1" stop-color="#a87830"/></linearGradient>
      </defs>
      <g ${espejo ? 'transform="matrix(-1 0 0 1 220 0)"' : ""}>
        <path fill="url(#hoja)" d="M0 0h220v660H0z"/>
        ${tablero(30, 32, 150, 170)}${tablero(30, 234, 150, 190)}${tablero(30, 456, 150, 104)}
        <path fill="url(#metal)" d="M14 588h192v58H14z"/>
        <path fill="#3f060e" d="M216 0h4v660h-4z"/>
        <rect x="192" y="292" width="17" height="92" rx="3" fill="url(#metal)"/>
        <circle cx="200" cy="322" r="15" fill="#5e4015"/><circle cx="200" cy="320" r="14" fill="url(#metal)"/>
        <path d="M198.500 354h4v12h-4z" fill="#3a2508"/>
      </g></svg>`;
  }

  function farol(x) {
    return `<g transform="translate(${x} -96)">
      <circle r="300" fill="url(#halo)"/>
      <path fill="none" stroke="#0a0d17" stroke-width="7" d="M0-78v-26M-22-104h44"/>
      <path fill="#0a0d17" d="M-34-46 0-82l34 36zM-24 52h48l-8 16h-32z"/>
      <path fill="url(#vidrio)" d="M-28-46h56L20 52h-40z"/>
      <path fill="none" stroke="#0a0d17" stroke-width="5" d="M-28-46h56L20 52h-40zM0-46v98"/>
    </g>`;
  }

  const fachada = `<svg viewBox="-1000 -900 2000 1300" aria-hidden="true">
    <defs>
      <pattern id="ladrillo" width="84" height="56" patternUnits="userSpaceOnUse">
        <path fill="#141a2e" d="M0 0h84v56H0z"/>
        <path fill="#232c4a" d="M2 2h80v24H2z"/><path fill="#1f2743" d="M0 30h40v24H0zM44 30h40v24H44z"/>
      </pattern>
      <radialGradient id="halo"><stop stop-color="#ffc56b" stop-opacity=".62"/><stop offset=".4" stop-color="#ffb152" stop-opacity=".2"/><stop offset="1" stop-color="#ffb152" stop-opacity="0"/></radialGradient>
      <radialGradient id="noche" gradientUnits="userSpaceOnUse" cx="0" cy="-60" r="1000"><stop offset=".4" stop-color="#0b1020" stop-opacity="0"/><stop offset=".97" stop-color="#0b1020"/></radialGradient>
      <linearGradient id="vidrio" y2="1" x2="0"><stop stop-color="#ffedb8"/><stop offset="1" stop-color="#f3a33f"/></linearGradient>
      <radialGradient id="abanico" cx=".5" cy="1" r="1"><stop stop-color="#fff0c4"/><stop offset="1" stop-color="#eda347"/></radialGradient>
      <linearGradient id="piedra"><stop stop-color="#8f897f"/><stop offset=".35" stop-color="#d8d0c0"/><stop offset="1" stop-color="#a39c90"/></linearGradient>
    </defs>
    <path fill="url(#ladrillo)" fill-rule="evenodd" d="M-1000-900h2000V400H-1000zM-220 400h440v-660h-440z"/>
    <path fill="#c9c1b1" d="M-300-262a300 300 0 0 1 600 0h-80a220 220 0 0 0-440 0z"/>
    <path fill="none" stroke="#8b857a" stroke-width="3" d="M-300-262a300 300 0 0 1 600 0M-262-262a262 262 0 0 1 524 0"/>
    <path fill="#e3dbca" stroke="#8b857a" stroke-width="3" d="M-36-574h72l-14 104h-44z"/>
    <path fill="url(#abanico)" d="M-220-262a220 220 0 0 1 440 0z"/>
    <path fill="none" stroke="#efe7d6" stroke-width="9" d="M-90-262a90 90 0 0 1 180 0M-64-326-156-418M64-326 156-418M0-352v-130M-83-296-203-346M83-296 203-346"/>
    <path fill="none" stroke="#efe7d6" stroke-width="14" d="M-213-262a213 213 0 0 1 426 0"/>
    <path fill="#efe7d6" d="M-222-276h444v24h-444z"/><path fill="#9b9488" d="M-222-256h444v5h-444z"/>
    <path fill="url(#piedra)" d="M-296-236h76v600h-76zM220-236h76v600h-76z"/>
    <path fill="none" stroke="#8b857a" stroke-width="4" d="M-276-214v556M-258-214v556M-240-214v556M240-214v556M258-214v556M276-214v556"/>
    <path fill="#d8d0c0" d="M-306-264h86v30h-86zM220-264h86v30h-86zM-306 356h86v44h-86zM220 356h86v44h-86z"/>
    ${farol(-424)}${farol(424)}
    <text x="0" y="-622" text-anchor="middle" font-size="84" letter-spacing="26" fill="#e8bd68" dx="13">GALERÍA</text>
    <path fill="url(#noche)" fill-rule="evenodd" d="M-1000-900h2000V400H-1000zM-300 400h600v-662a300 300 0 0 0-600 0z"/>
  </svg>`;

  const afuera = grupo(mundo);
  pieza(afuera, "calle", { y: PISO, z: PUERTA + 450, w: 2000, h: 900, giro: "rotateX(90deg)" });
  pieza(afuera, "luz-calle", { y: PISO - 1, z: PUERTA + 300, w: 900, h: 600, giro: "rotateX(90deg)" });
  pieza(afuera, "escalon", { y: PISO - 2, z: PUERTA + 45, w: 640, h: 90, giro: "rotateX(90deg)" });
  pieza(afuera, "fachada", { y: -250, z: PUERTA, w: 2000, h: 1300 }, fachada);
  for (const lado of [-1, 1]) {      // en pantallas anchas, más noche a los lados
    pieza(afuera, "noche", { x: lado * 1995, y: -250, z: PUERTA + 1, w: 2000, h: 1300 });
  }
  pieza(afuera, "hoja izquierda", { x: -110, y: 70, z: PUERTA - 6, w: 220, h: 660 }, hoja(false));
  pieza(afuera, "hoja derecha", { x: 110, y: 70, z: PUERTA - 6, w: 220, h: 660 }, hoja(true));
  const puerta = pieza(afuera, "tocar-puerta", { y: 70, z: PUERTA + 4, w: 440, h: 660 }, "", "button");
  puerta.setAttribute("aria-label", "Abrir la puerta y entrar a la galería");

  const banca = `<svg viewBox="0 0 280 70" aria-hidden="true">
    <path fill="#4a2c18" d="M10 11h260v14H10z"/><path fill="#2f1a0d" d="M24 25h16l-4 45h-8zM240 25h16l-4 45h-8z"/>
    <path fill="#6d1b28" d="M0 0h280v12H0z"/></svg>`;

  const salones = obras.map((obra, i) => {
    const x = i * PASO;
    const izq = i === 0 ? ORILLA : 0, der = i === obras.length - 1 ? ORILLA : 0;
    const w = PASO + izq + der, cx = x + (der - izq) / 2;
    const sala = grupo(mundo);
    sala.style.setProperty("--centro", `${PASO / 2 + izq}px`);

    // Los tramos se enciman 2 px para que no se note la unión
    pieza(sala, "muro", { x: cx, y: (PISO + TECHO) / 2, w: w + 4, h: PISO - TECHO });
    pieza(sala, "piso", { x: cx, y: PISO, z: PUERTA / 2, w: w + 4, h: PUERTA, giro: "rotateX(90deg)" });
    pieza(sala, "techo", { x: cx, y: TECHO, z: PUERTA / 2, w: w + 4, h: PUERTA, giro: "rotateX(90deg)" });
    if (izq) pieza(sala, "muro lateral", { x: x - PASO / 2 - ORILLA, y: (PISO + TECHO) / 2, z: 450, w: 900, h: PISO - TECHO, giro: "rotateY(90deg)" });
    if (der) pieza(sala, "muro lateral", { x: x + PASO / 2 + ORILLA, y: (PISO + TECHO) / 2, z: 450, w: 900, h: PISO - TECHO, giro: "rotateY(-90deg)" });
    const luz = pieza(sala, "luz", { x, y: ALTURA + 20, z: 2, w: PASO, h: 800 });
    pieza(sala, "apagon", { x: cx, y: (PISO + TECHO) / 2, z: 5, w: w + 1, h: PISO - TECHO });

    // Todos los cuadros caben en el mismo recuadro, cada uno con su proporción
    const escala = Math.min(440 / obra.ancho, 516 / obra.alto);
    const ancho = Math.round(obra.ancho * escala) + MARCO * 2;
    const alto = Math.round(obra.alto * escala) + MARCO * 2;
    const cuadro = pieza(sala, `cuadro marco-${obra.marco}`, { x, y: ALTURA, z: 12, w: ancho, h: alto },
      obra.id
        ? `<canvas width="${obra.ancho}" height="${obra.alto}"></canvas>
           <span class="tocar"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 3l16 9-16 9z"/></svg></span>`
        : `<div class="lienzo-vacio"></div>`,
      obra.id ? "button" : "div");
    if (obra.id) cuadro.setAttribute("aria-label", `Reproducir ${obra.titulo}`);

    pieza(sala, "lampara", { x, y: ALTURA - alto / 2 - 20, z: 46, w: 150, h: 13 });

    pieza(sala, `placa ${obra.id ? "" : "vacia"}`,
      { x, y: 268, z: 8, w: obra.id ? 230 : 170, h: obra.id ? 56 : 36 },
      obra.id ? `<strong>${obra.titulo}</strong><span>${obra.ficha}</span>` : `<span>Próximamente</span>`);

    if (i % 2 === 1 && i < obras.length - 1) {   // una banca cada dos cuadros
      const bx = x + PASO / 2;
      pieza(sala, "banca asiento", { x: bx, y: PISO - 70, z: 75, w: 280, h: 90, giro: "rotateX(90deg)" });
      pieza(sala, "banca", { x: bx, y: PISO - 35, z: 120, w: 280, h: 70 }, banca);
    }
    return { x, sala, luz, cuadro, ancho, alto, obra, pintor: null, inicio: 0 };
  });

  const puntos = salones.map(({ obra }, i) => {
    const li = document.createElement("li");
    const b = document.createElement("button");
    b.className = obra.id ? "con-obra" : "";
    b.setAttribute("aria-label", obra.id ? `Ir a ${obra.titulo}` : `Ir al lienzo vacío ${i + 1}`);
    b.addEventListener("click", () => caminarA(i));
    li.append(b);
    $("plano").append(li);
    return b;
  });

  /* ---------- Cámara ---------- */

  const camara = { x: 0, y: 0, z: 0, giro: 0 };
  let P = 800, W = 0, H = 0;       // perspectiva y tamaño de la ventana
  let viaje = null;                // movimiento en curso
  let rapidez = 0, xPrevia = 0;

  const vistas = {
    afuera() {
      const d = P * Math.max(1270 / H, (W < 700 ? 690 : 1000) / W);
      return { x: 0, y: -85, z: PUERTA + d };
    },
    paseo(i = indice) {
      const d = Math.min(P * Math.max(576 / (H * .56), 500 / (W * .82)), PUERTA - 200);
      return { x: salones[i].x, y: ALTURA + 34 * d / P, z: d };
    },
    cerca(i = indice) {
      const { x, ancho, alto } = salones[i], barra = 92;
      const d = P * Math.max(alto / (H - barra - 36), ancho / (W * .94));
      return { x, y: ALTURA + (barra / 2 - 4) * d / P, z: d + 12 };
    },
  };

  const suave = (t) => (t < .5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2);

  function viajar(destino, duracion) {
    return new Promise((llegar) => {
      viaje?.llegar(false);
      viaje = {
        desde: { ...camara }, destino, llegar,
        inicio: performance.now(), duracion: quieto.matches ? 1 : duracion,
      };
      despertar();
    });
  }

  function colocar() {
    mundo.style.transform =
      `translateZ(${P}px) rotateY(${camara.giro}deg) translate3d(${-camara.x}px,${-camara.y}px,${-camara.z}px)`;
    // Lo que queda atrás o lejos no se dibuja
    afuera.classList.toggle("oculto", camara.z < PUERTA - 20);
    const alcance = (W / 2) * (camara.z / P) + PASO * .75;
    for (const s of salones) {
      const lejos = Math.abs(s.x - camara.x);
      s.sala.classList.toggle("oculto", lejos > alcance);
      s.luz.style.opacity = Math.max(.3, 1 - lejos / PASO * .7).toFixed(3);
    }
  }

  function medir() {
    W = innerWidth; H = innerHeight;
    P = H * .9;
    escena.style.perspective = `${P}px`;
    if (!viaje && estado !== "entrando") Object.assign(camara, vistas[estado]());
    colocar();
  }

  /* ---------- Reloj: solo corre mientras algo se mueve ---------- */

  let despierto = false, ultimo = 0;

  function despertar() {
    if (despierto) return;
    despierto = true;
    ultimo = performance.now();
    requestAnimationFrame(latir);
  }

  function latir(ahora) {
    const dt = Math.min(ahora - ultimo, 60) || 16;
    ultimo = ahora;

    if (viaje) {
      const { desde, destino, inicio, duracion, llegar } = viaje;
      const t = Math.min(Math.max((ahora - inicio) / duracion, 0), 1), k = suave(t);
      for (const eje of ["x", "y", "z"]) camara[eje] = desde[eje] + (destino[eje] - desde[eje]) * k;
      if (t === 1) { viaje = null; llegar(true); }
    }

    // La mirada se adelanta un poco hacia donde se camina
    rapidez += ((camara.x - xPrevia) / dt - rapidez) * .15;
    xPrevia = camara.x;
    camara.giro = quieto.matches ? 0 : Math.max(-7, Math.min(7, rapidez * 4));
    const girando = Math.abs(camara.giro) > .01;
    if (!girando) camara.giro = 0;
    colocar();

    const s = salones[indice];
    const enFuncion = estado === "cerca" && s.pintor && s.inicio;
    if (enFuncion) s.pintor.cuadro((ahora - s.inicio) / 1000);

    if (viaje || arrastre || girando || enFuncion) requestAnimationFrame(latir);
    else despierto = false;
  }

  /* ---------- Recorrido ---------- */

  function anunciarLugar() {
    puntos.forEach((b, i) => b.setAttribute("aria-current", i === indice));
    $("anterior").disabled = indice === 0;
    $("siguiente").disabled = indice === salones.length - 1;
    const { obra } = salones[indice];
    $("aviso").textContent = `Cuadro ${indice + 1} de ${salones.length}: ${obra.titulo || "lienzo vacío, próximamente"}`;
  }

  function caminarA(i) {
    indice = Math.max(0, Math.min(salones.length - 1, i));
    cambiarEstado("paseo");
    anunciarLugar();
    const destino = vistas.paseo();
    const tramo = Math.abs(destino.x - camara.x) / PASO;
    return viajar(destino, 700 + 450 * Math.sqrt(tramo));
  }

  function alejarse() {
    caminarA(indice);
    salones[indice].cuadro.focus({ preventScroll: true });
  }

  async function entrar() {
    if (estado !== "afuera") return;
    cambiarEstado("entrando");
    afuera.classList.add("abierta");
    if (!quieto.matches) await new Promise((r) => setTimeout(r, 1000));
    await viajar(vistas.paseo(0), 3200);
    cambiarEstado("paseo");
    anunciarLugar();
    salones[0].cuadro.focus?.({ preventScroll: true });
  }

  async function reproducir(i) {
    const s = salones[i];
    await s.lista;
    if (!s.pintor) return;
    indice = i;
    s.inicio = 0;
    s.pintor.limpiar();
    s.cuadro.classList.add("vista");
    cambiarEstado("cerca");
    $("aviso").textContent = `Reproduciendo ${s.obra.titulo}`;
    const llego = await viajar(vistas.cerca(), 1500);
    if (!llego || estado !== "cerca") return;
    $("repetir").focus({ preventScroll: true });
    s.inicio = performance.now();
    despertar();
  }

  /** Carga los archivos de una obra y cuelga su portada. */
  async function colgar(s) {
    for (const src of s.obra.archivos) {
      await new Promise((bien, mal) => {
        const script = document.createElement("script");
        Object.assign(script, { src, onload: bien, onerror: mal });
        document.head.append(script);
      });
    }
    s.pintor = window.GALERIA_OBRAS[s.obra.id](s.cuadro.querySelector("canvas").getContext("2d"));
    s.pintor.portada();
  }

  salones.forEach((s, i) => {
    if (!s.obra.id) {
      s.cuadro.addEventListener("click", () => estado === "paseo" && caminarA(i));
      return;
    }
    s.lista = colgar(s).catch(() => {
      s.cuadro.setAttribute("aria-label", `No se pudo cargar ${s.obra.titulo}`);
      $("aviso").textContent = `No se pudo cargar ${s.obra.titulo}. Recarga la página para intentarlo de nuevo.`;
    });
    s.cuadro.addEventListener("click", () => estado === "paseo" && reproducir(i));
  });

  puerta.addEventListener("click", entrar);
  $("anterior").addEventListener("click", () => caminarA(indice - 1));
  $("siguiente").addEventListener("click", () => caminarA(indice + 1));
  $("repetir").addEventListener("click", () => reproducir(indice));
  $("alejarse").addEventListener("click", alejarse);

  addEventListener("keydown", (e) => {
    if (estado !== "paseo" && estado !== "cerca") return;
    if (e.key === "ArrowRight") caminarA(indice + 1);
    else if (e.key === "ArrowLeft") caminarA(indice - 1);
    else if (e.key === "Escape" && estado === "cerca") alejarse();
  });

  /* Arrastrar con el dedo o el ratón, y rueda o trackpad */

  let arrastre = null, reposo = 0;
  const topeX = (salones.length - 1) * PASO;

  function deslizar(dx) {
    viaje?.llegar(false);
    viaje = null;
    camara.x = Math.max(-120, Math.min(topeX + 120, camara.x + dx * camara.z / P));
    despertar();
  }

  function detenerse(impulso = 0) {
    const cerca = Math.round((camara.x + impulso) / PASO);
    caminarA(Math.max(indice - 1, Math.min(indice + 1, cerca)) === cerca
      ? cerca : Math.round(camara.x / PASO));
  }

  escena.addEventListener("pointerdown", (e) => {
    if (estado === "paseo" && e.isPrimary && e.button === 0) {
      arrastre = { x: e.clientX, ultima: e.clientX, velocidad: 0, hora: e.timeStamp, movido: false };
    }
  });
  addEventListener("pointermove", (e) => {
    if (!arrastre || !e.isPrimary) return;
    if (!arrastre.movido && Math.abs(e.clientX - arrastre.x) < 8) return;
    arrastre.movido = true;
    const dx = arrastre.ultima - e.clientX;
    arrastre.velocidad = dx / Math.max(e.timeStamp - arrastre.hora, 1);
    arrastre.ultima = e.clientX;
    arrastre.hora = e.timeStamp;
    deslizar(dx);
  });
  function soltar() {
    if (!arrastre) return;
    const { movido, velocidad } = arrastre;
    arrastre = null;
    if (!movido) return;
    detenerse(velocidad * 450);
    // El clic que llega al soltar no debe abrir el cuadro
    const frenar = (e) => { e.stopPropagation(); e.preventDefault(); };
    addEventListener("click", frenar, { capture: true, once: true });
    setTimeout(() => removeEventListener("click", frenar, { capture: true }), 0);
  }
  addEventListener("pointerup", soltar);
  addEventListener("pointercancel", soltar);

  addEventListener("wheel", (e) => {
    if (estado !== "paseo") return;
    deslizar(Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY);
    clearTimeout(reposo);
    reposo = setTimeout(() => estado === "paseo" && detenerse(), 170);
  }, { passive: true });

  addEventListener("resize", medir);
  medir();
})();
