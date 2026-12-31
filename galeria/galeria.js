/*
 * Galería: arma la escena 3D (calle y sala), mueve la cámara y a las papitas, y
 * reproduce las obras. Los cuadros se definen en obras.js, las papitas y las
 * notas se dibujan en dibujo.js, y los materiales están en texturas/. Aquí no
 * hay que tocar nada para agregar un cuadro.
 *
 * Coordenadas del mundo, en px: x a la derecha, y hacia abajo, z hacia el
 * visitante. La pared de los cuadros está en z = 0 y la puerta en z = PUERTA.
 */
(function () {
  const PISO = 400, TECHO = -480, PUERTA = 1500;
  const PASO = 900;          // distancia entre cuadros
  const ORILLA = 180;        // pared extra en los dos extremos de la sala
  const ALTURA = -72;        // centro de los cuadros
  const MARCO = 46;          // igual que en estilos.css (.cuadro) y crear_texturas.py
  const RECADO = ["A compilation of", "all feelings I've got", "for my little potato"];

  const obras = window.OBRAS, Dibujo = window.Dibujo;
  const quieto = matchMedia("(prefers-reduced-motion: reduce)");
  const $ = (id) => document.getElementById(id);
  const mundo = $("mundo"), escena = $("escena");

  let estado = "afuera", indice = 0;

  function cambiarEstado(nuevo) {
    estado = nuevo;
    document.body.dataset.estado = nuevo;
    // Desde la calle no se puede tocar nada de adentro
    for (const s of salones) s.sala.inert = nuevo === "entrando";
  }

  /* ---------- Construcción ---------- */

  /** Crea una pieza plana centrada en (x, y, z). */
  function pieza(padre, clase, { x = 0, y = 0, z = 0, w, h, giro = "" }, html = "", etiqueta = "div") {
    const el = document.createElement(etiqueta);
    el.className = `pieza ${clase}`;
    el.style.cssText = `width:${w}px;height:${h}px;left:${-w / 2}px;top:${-h / 2}px;` +
      `--lugar:translate3d(${x}px,${y}px,${z}px) ${giro}`;
    el.innerHTML = html;
    padre.append(el);
    return el;
  }

  /** Una pieza hecha de una textura (ver crear_texturas.py). */
  function foto(padre, nombre, lugar, clase = "") {
    const el = pieza(padre, `foto ${clase}`, lugar, "", "img");
    el.alt = "";
    el.draggable = false;
    el.src = `texturas/${nombre}.webp`;
    return el;
  }

  function grupo(padre, clase = "") {
    const el = document.createElement("div");
    el.className = `grupo ${clase}`;
    padre.append(el);
    return el;
  }

  const ACOSTADA = "rotateX(90deg)", FONDO = 40;       // la puerta está metida FONDO px en el muro

  const afuera = grupo(mundo, "afuera");
  const fachada = grupo(afuera);
  foto(fachada, "calle", { y: PISO, z: PUERTA + 350, w: 3600, h: 700, giro: ACOSTADA });
  foto(fachada, "fachada", { y: -230, z: PUERTA, w: 3600, h: 1260 });
  pieza(fachada, "canto sombreado", { x: -220, y: 70, z: PUERTA - FONDO / 2, w: FONDO, h: 660, giro: "rotateY(90deg)" });
  pieza(fachada, "canto", { x: 220, y: 70, z: PUERTA - FONDO / 2, w: FONDO, h: 660, giro: "rotateY(90deg)" });
  pieza(fachada, "canto sombreado", { y: -260, z: PUERTA - FONDO / 2, w: 440, h: FONDO, giro: ACOSTADA });
  pieza(fachada, "canto", { y: PISO - 1, z: PUERTA - FONDO / 2, w: 440, h: FONDO, giro: ACOSTADA });
  for (const [x, z, espejo] of [[-372, 74, ""], [600, 84, "scaleX(-1)"]]) {
    pieza(fachada, "sombra", { x: x + 34, y: PISO - 1, z: PUERTA + z + 6, w: 250, h: 110, giro: ACOSTADA });
    foto(fachada, "maceta", { x, y: PISO - 210, z: PUERTA + z, w: 380, h: 460, giro: espejo });
  }
  const hojaPuerta = pieza(afuera, "puerta", { y: 70, z: PUERTA - FONDO, w: 440, h: 660 },
    `<img src="texturas/puerta.webp" alt="" draggable="false">${Dibujo.recado(RECADO)}`);
  const puerta = pieza(fachada, "tocar-puerta", { y: 70, z: PUERTA + 4, w: 440, h: 660 }, "", "button");
  puerta.setAttribute("aria-label", "Open the door and walk into the gallery");

  const salones = obras.map((obra, i) => {
    const x = i * PASO, centroY = (PISO + TECHO) / 2, alturaSala = PISO - TECHO;
    const sala = grupo(mundo);
    sala.inert = true;

    // Los tramos se enciman 1 px para que no se note la unión
    foto(sala, "muro", { x, y: centroY, w: PASO + 2, h: alturaSala }, "muro");
    foto(sala, "duela", { x, y: PISO, z: PUERTA / 2, w: PASO + 2, h: PUERTA, giro: ACOSTADA }, "piso");
    foto(sala, "techo", { x, y: TECHO, z: PUERTA / 2, w: PASO + 2, h: PUERTA, giro: ACOSTADA }, "techo");
    for (const lado of [i === 0 && -1, i === obras.length - 1 && 1]) {
      if (!lado) continue;
      const orilla = x + lado * (PASO + ORILLA) / 2, clase = lado < 0 ? "izq" : "der";
      pieza(sala, `muro ${clase}`, { x: orilla, y: centroY, w: ORILLA + 2, h: alturaSala });
      pieza(sala, `piso duela ${clase}`, { x: orilla, y: PISO, z: PUERTA / 2, w: ORILLA + 2, h: PUERTA, giro: ACOSTADA });
      pieza(sala, `techo vigas ${clase}`, { x: orilla, y: TECHO, z: PUERTA / 2, w: ORILLA + 2, h: PUERTA, giro: ACOSTADA });
      pieza(sala, `costado ${clase}`, { x: x + lado * (PASO / 2 + ORILLA), y: centroY, z: 450, w: 900, h: alturaSala, giro: `rotateY(${-90 * lado}deg)` });
    }

    // Todos los cuadros caben en el mismo recuadro, cada uno con su proporción
    const escala = Math.min(440 / obra.ancho, 516 / obra.alto);
    const ancho = Math.round(obra.ancho * escala) + MARCO * 2;
    const alto = Math.round(obra.alto * escala) + MARCO * 2;
    const y = ALTURA + 14, arriba = y - alto / 2;
    const cuadro = pieza(sala, "cuadro", { x, y, z: 12, w: ancho, h: alto },
      obra.id
        ? `<canvas class="lienzo" width="${obra.ancho}" height="${obra.alto}"></canvas><span class="ver">${Dibujo.botonVer()}</span>`
        : `<div class="lienzo crudo"></div>`,
      obra.id ? "button" : "div");
    cuadro.style.borderImageSource = `url("texturas/marco-${obra.marco}.webp")`;
    if (obra.id) cuadro.setAttribute("aria-label", `Play ${obra.titulo}`);
    foto(sala, "lampara", { x, y: arriba - 16, z: 30, w: 200, h: 60 });

    const [ew, eh] = obra.id ? [226, 70] : [142, 40];
    const etiqueta = pieza(sala, "etiqueta papel", { w: ew, h: eh },
      obra.id ? `<strong>${obra.titulo}</strong><span>${obra.ficha}</span>` : "<span>coming soon</span>");
    const etiquetaY = y + alto / 2 + 22 + eh / 2;

    if (i === 0) {
      pieza(sala, "nota", { x: x + PASO / 2, y: -90, z: 4, w: 176, h: 128, giro: "rotate(-4deg)" },
        `<div>more<br>this way<div class="flecha-pared">${Dibujo.flecha()}</div></div>`);
    }
    if (i === obras.length - 1) pieza(sala, "nota", { x: x + 450, y: -90, z: 4, w: 196, h: 108, giro: "rotate(-3deg)" }, "<div>that's all<br>for now</div>");

    return { x, sala, cuadro, etiqueta, etiquetaY, ancho, alto, obra, pintor: null, inicio: 0 };
  });

  /* ---------- La tornamesa ---------- */

  // Se arma parada en el piso, con el frente hacia el visitante; medir() la acomoda
  const tocadiscos = grupo(salones[0].sala, "tocadiscos");
  pieza(tocadiscos, "sombra", { y: -1, z: 96, w: 390, h: 270, giro: ACOSTADA });
  foto(tocadiscos, "nogal", { x: 150, y: -60, z: 90, w: 180, h: 80, giro: "rotateY(90deg)" }, "lado");
  foto(tocadiscos, "nogal", { y: -100, z: 90, w: 300, h: 180, giro: ACOSTADA });
  foto(tocadiscos, "mueble", { y: -50, z: 180, w: 300, h: 100 });
  pieza(tocadiscos, "sombra", { x: 4, y: -101, z: 92, w: 292, h: 196, giro: ACOSTADA });
  foto(tocadiscos, "tornamesa-frente", { x: 118, y: -113, z: 88, w: 160, h: 26, giro: "rotateY(90deg)" }, "lado");
  foto(tocadiscos, "tornamesa", { y: -126, z: 88, w: 236, h: 160, giro: ACOSTADA });
  foto(tocadiscos, "tornamesa-frente", { y: -113, z: 168, w: 236, h: 26 });
  pieza(tocadiscos, "disco", { x: -30, y: -129, z: 88, w: 140, h: 140, giro: ACOSTADA }, `<img src="texturas/disco.webp" alt=""><i></i>`);
  pieza(tocadiscos, "brazo", { x: 82, y: -137, z: 94, w: 40, h: 140, giro: ACOSTADA }, `<img src="texturas/brazo.webp" alt="">`);
  pieza(tocadiscos, "ponme", { x: 82, y: -84, z: 181, w: 96, h: 34, giro: "rotate(-3deg)" }, "play me");
  const botonMusica = pieza(tocadiscos, "tocar-musica", { y: -84, z: 184, w: 300, h: 176 }, "", "button");
  botonMusica.setAttribute("aria-label", "Play music on the record player");
  const invitaMusica = pieza(salones[0].sala, "nota", { x: -408, y: 14, z: 4, w: 172, h: 152, giro: "rotate(3deg)" },
    `<div>put some<br>music on<div class="flecha-pared abajo">${Dibujo.flecha()}</div></div>`);

  const musica = Musica((como) => {
    const suena = como === "suena";
    document.body.classList.toggle("suena", suena);
    tocadiscos.classList.toggle("puesta", como !== "callada");
    botonMusica.setAttribute("aria-label", suena ? "Pause the record player" : "Play music on the record player");
    $("aviso").textContent = { poniendo: "Loading the music", suena: "Music playing", callada: "Music paused" }[como];
  });
  botonMusica.addEventListener("click", () => musica.tocar());

  const puntos = salones.map(({ obra }, i) => {
    const li = document.createElement("li");
    const b = document.createElement("button");
    b.className = obra.id ? "con-obra" : "";
    b.setAttribute("aria-label", obra.id ? `Go to ${obra.titulo}` : `Go to empty frame ${i + 1}`);
    b.addEventListener("click", () => caminarA(i));
    li.append(b);
    $("plano").append(li);
    return b;
  });
  $("aqui").innerHTML = Dibujo.cabecitas();

  /* ---------- Cámara ---------- */

  const camara = { x: 0, y: 0, z: 0, giro: 0 };
  let P = 800, W = 0, H = 0;       // perspectiva y tamaño de la ventana
  let viaje = null;                // movimiento en curso
  let rapidez = 0, xPrevia = 0;

  const vistas = {
    afuera() {
      // El muro mide 3600: en pantallas muy anchas hay que acercarse más
      const d = P * Math.min(Math.max(1390 / H, (W < 700 ? 610 : 1150) / W), 3500 / W);
      return { x: 0, y: -50, z: PUERTA + d };
    },
    paseo(i = indice) {
      // En la primera sala también debe caber la tornamesa
      const ancho = i === 0 && !vertical() ? 1190 : 607;
      let d = P * Math.max(600 / (H * .56), ancho / W), sube = 38;
      if (vertical()) {
        // Aquí va al frente: se sube la vista, y si no basta se aleja, para que la
        // barra de abajo no la tape. 208 es hasta dónde llega el mueble.
        const piso = PISO - ALTURA, libre = H / 2 - 78;
        sube = Math.min(Math.max((piso * P - libre * (d - 208)) / d, 38), 66);
        d = Math.max(d, (piso * P + 208 * libre) / (libre + sube));
      }
      d = Math.min(d, PUERTA - 200);
      return { x: salones[i].x, y: ALTURA + sube * d / P, z: d };
    },
    cerca(i = indice) {
      const { x, ancho, alto } = salones[i], barra = 106, lampara = 50;
      const d = P * Math.max((alto + lampara) / (H - barra - 22), ancho / (W * .94));
      return { x, y: ALTURA + 14 - lampara / 2 + (barra / 2 - 6) * d / P, z: d + 12 };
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
    fachada.classList.toggle("oculto", camara.z < PUERTA - 50);
    hojaPuerta.classList.toggle("oculto", camara.z < PUERTA - 470);
    // Desde afuera, por la puerta solo se alcanzan a ver los dos primeros tramos
    const alcance = camara.z > PUERTA + 400 ? PASO : (W / 2) * (camara.z / P) + PASO * .75;
    for (const s of salones) s.sala.classList.toggle("oculto", Math.abs(s.x - camara.x) > alcance);
  }

  /* ---------- Las papitas: una guía y la otra va de su mano ---------- */

  const SEPARACION = 116;          // entre las dos, de centro a centro

  function crearPapita(cual, escala) {
    const w = 128 * escala, h = 152 * escala;
    const el = pieza(mundo, `papita ${cual}`, { w, h }, `<i class="sombra"></i><div class="salto">${Dibujo.papita(cual)}</div>`);
    return { el, w, h, x: 0, z: 0, ruta: [], paso: 500 };
  }
  const gorra = crearPapita("gorra", 1.12);
  const mono = crearPapita("mono", .94);
  const manos = pieza(mundo, "manos", { w: 200, h: 100 }, Dibujo.manos());
  const trazoManos = manos.querySelector("path");
  let juntas = false;              // ¿ya van de la mano?
  let lado = -1;                   // de qué lado de la gorra va el moño
  let entre = -SEPARACION;         // distancia actual, para cambiar de lado sin saltos

  const cajas = salones.filter((s) => s.obra.id).map((s) => ({ i: salones.indexOf(s), el: foto(s.sala, "caja", { w: 270, h: 70 }) }));
  const angosta = () => W < 700;
  const vertical = () => angosta() || W < H * .85;      // celulares y tabletas paradas

  /** Centro de la pareja junto al cuadro i. */
  function lugarDePareja(i = indice) {
    // Que quepan completas tanto en la sala como de cerca
    const orilla = (W / 2) * (Math.min(vistas.paseo(i).z, vistas.cerca(i).z) - 60) / P - 124;
    return { x: salones[i].x + Math.min(388, orilla), z: 60 };
  }

  /** Manda a una papita por una ruta; la promesa se cumple cuando llega. */
  function mandar(papita, ruta, segundos) {
    if (quieto.matches) ruta = ruta.slice(-1);
    let largo = 0, antes = papita;
    for (const p of ruta) { largo += Math.hypot(p.x - antes.x, p.z - antes.z); antes = p; }
    papita.ruta = ruta;
    papita.paso = quieto.matches ? 1e9 : Math.max(420, largo / segundos);
    for (const p of [gorra, mono]) p.el.classList.remove("feliz");
    despertar();
    return new Promise((llego) => { papita.llego = llego; });
  }

  /** La de la gorra va adelante; la del moño queda atrás, de su mano. */
  function mandarPareja(i, segundos, antes = []) {
    const meta = lugarDePareja(i), rumbo = Math.sign(meta.x + lado * -SEPARACION / 2 - gorra.x);
    if (Math.abs(meta.x - gorra.x) > SEPARACION) lado = -rumbo;
    mandar(gorra, [...antes, { x: meta.x - lado * SEPARACION / 2, z: meta.z }], segundos);
  }

  function andar(p, dt) {
    let resto = p.paso * dt / 1000;
    while (p.ruta.length && resto > 0) {
      const [meta] = p.ruta, dx = meta.x - p.x, dz = meta.z - p.z, falta = Math.hypot(dx, dz);
      const k = falta <= resto ? 1 : resto / falta;
      p.x += dx * k;
      p.z += dz * k;
      if (Math.abs(dx) > 4) p.el.style.setProperty("--mira", Math.sign(dx));
      resto -= falta;
      if (k === 1) p.ruta.shift();
      if (!p.ruta.length) p.llego?.();
    }
  }

  /** Devuelve true mientras alguna se siga moviendo. */
  function andarPapitas(dt) {
    andar(gorra, dt);
    if (juntas) {
      const meta = lado * SEPARACION, falta = meta - entre;
      entre = quieto.matches || Math.abs(falta) < 1 ? meta : entre + falta * Math.min(1, dt / 130);
      const antes = mono.x;
      Object.assign(mono, { x: gorra.x + entre, z: gorra.z });
      if (Math.abs(mono.x - antes) > .5) mono.el.style.setProperty("--mira", Math.sign(mono.x - antes));
    } else andar(mono, dt);
    ponerPapitas();
    return gorra.ruta.length > 0 || mono.ruta.length > 0 || (juntas && entre !== lado * SEPARACION);
  }

  function ponerPapitas() {
    const mirando = !gorra.ruta.length && (estado === "paseo" || estado === "cerca");
    const subidas = mirando && !vertical() && !!salones[indice].obra.id;
    for (const p of [gorra, mono]) {
      const camina = p.ruta.length > 0 || (juntas && gorra.ruta.length > 0);
      p.el.style.setProperty("--lugar", `translate3d(${p.x}px,${PISO + 5 - p.h / 2}px,${p.z + (p === gorra ? 1 : 0)}px)`);
      p.el.classList.toggle("camina", camina);
      p.el.classList.toggle("arriba", subidas);
      // Cuando llegan, voltean a ver el cuadro
      if (!camina) {
        p.el.style.setProperty("--mira", mirando ? -1 : 0);
        p.el.style.setProperty("--arriba", mirando ? "-4px" : "0px");
      }
    }

    // Los brazos que se dan la mano se dibujan aparte, de hombro a hombro
    const k = Math.max(-1, Math.min(1, entre / 70)), derecha = entre > 0;
    gorra.el.classList.toggle("da-derecha", juntas && derecha);
    gorra.el.classList.toggle("da-izquierda", juntas && !derecha);
    mono.el.classList.toggle("da-derecha", juntas && !derecha);
    mono.el.classList.toggle("da-izquierda", juntas && derecha);
    manos.classList.toggle("oculto", !juntas);
    manos.classList.toggle("arriba", subidas);
    if (juntas) {
      const medio = (gorra.x + mono.x) / 2, base = PISO + 5;
      const a = [gorra.x + k * gorra.w * .325 - medio + 100, 100 - gorra.h * .395];
      const b = [mono.x - k * mono.w * .325 - medio + 100, 100 - mono.h * .395];
      const cuelga = Math.max(a[1], b[1]) + 13;
      manos.style.setProperty("--lugar", `translate3d(${medio}px,${base - 50}px,${gorra.z + 2}px)`);
      trazoManos.setAttribute("d", `M${a[0].toFixed(1)} ${a[1].toFixed(1)}Q${((a[0] * 2 + b[0]) / 3).toFixed(1)} ${cuelga} ${((a[0] + b[0]) / 2).toFixed(1)} ${cuelga}` +
        `Q${((a[0] + b[0] * 2) / 3).toFixed(1)} ${cuelga} ${b[0].toFixed(1)} ${b[1].toFixed(1)}`);
    }
  }

  function medir() {
    W = innerWidth; H = innerHeight;
    P = H * .9;
    escena.style.perspective = `${P}px`;
    if (!viaje && estado !== "entrando") {
      Object.assign(camara, vistas[estado]());
      gorra.ruta = [];
      if (estado === "afuera") Object.assign(gorra, { x: angosta() ? 205 : 340, z: PUERTA + 120 });
      else {
        const { x, z } = lugarDePareja();
        Object.assign(gorra, { x: x - lado * SEPARACION / 2, z });
        entre = lado * SEPARACION;
        Object.assign(mono, { x: gorra.x + entre, z });
      }
    }
    mono.el.classList.toggle("oculto", estado === "afuera");
    for (const { i, el } of cajas) {
      const { x, z } = lugarDePareja(i);
      el.style.setProperty("--lugar", `translate3d(${x}px,${PISO - 33}px,${z - 6}px)`);
      el.classList.toggle("oculto", vertical());
    }
    tocadiscos.style.transform = vertical() ? "translate3d(-150px, 400px, 100px) scale3d(.6, .6, .6)" : "translate3d(-408px, 400px, 4px)";
    tocadiscos.classList.toggle("al-frente", vertical());
    invitaMusica.classList.toggle("oculto", vertical());
    for (const { etiqueta, etiquetaY, x, obra } of salones) {
      // En pantallas angostas la ficha se recorre para dejarles lugar
      etiqueta.style.setProperty("--lugar", `translate3d(${x - (vertical() && obra.id ? 112 : 0)}px,${etiquetaY}px,14px)`);
    }
    colocar();
    ponerPapitas();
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
    const dt = Math.min(ahora - ultimo, 250) || 16;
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
    const andando = andarPapitas(dt);

    const s = salones[indice];
    const enFuncion = estado === "cerca" && s.pintor && s.inicio;
    if (enFuncion) {
      const segundos = (ahora - s.inicio) / 1000;
      s.pintor.cuadro(segundos);
      if (segundos > s.pintor.duracion) for (const p of [gorra, mono]) p.el.classList.add("feliz");
    }

    if (viaje || arrastre || girando || enFuncion || andando) requestAnimationFrame(latir);
    else despierto = false;
  }

  /* ---------- Recorrido ---------- */

  function anunciarLugar() {
    puntos.forEach((b, i) => b.setAttribute("aria-current", i === indice));
    $("aqui").style.transform = `translateX(${indice * puntos[0].offsetWidth}px)`;
    $("anterior").disabled = indice === 0;
    $("siguiente").disabled = indice === salones.length - 1;
    const { obra } = salones[indice];
    $("aviso").textContent = `Picture ${indice + 1} of ${salones.length}: ${obra.titulo || "empty frame, coming soon"}`;
  }

  function caminarA(i) {
    indice = Math.max(0, Math.min(salones.length - 1, i));
    cambiarEstado("paseo");
    anunciarLugar();
    const destino = vistas.paseo();
    const duracion = 700 + 450 * Math.sqrt(Math.abs(destino.x - camara.x) / PASO);
    mandarPareja(indice, duracion / 1000 * 1.05);
    return viajar(destino, duracion);
  }

  function alejarse() {
    caminarA(indice);
    salones[indice].cuadro.focus({ preventScroll: true });
  }

  const esperar = (ms) => new Promise((r) => setTimeout(r, quieto.matches ? 0 : ms));

  async function entrar() {
    if (estado !== "afuera") return;
    cambiarEstado("entrando");
    await Promise.all([salaLista, salones[0].lista]);
    afuera.classList.add("abierta");
    // La del moño llega con el visitante; la de la gorra la recibe y entran juntas
    Object.assign(mono, { x: -150, z: PUERTA + (camara.z - PUERTA) * .62 });
    mono.el.classList.remove("oculto");
    await Promise.all([
      mandar(mono, [{ x: -SEPARACION / 2, z: PUERTA + 120 }], 1.100),
      mandar(gorra, [{ x: SEPARACION / 2, z: PUERTA + 120 }], 1.100),
    ]);
    juntas = true;
    ponerPapitas();
    for (const p of [gorra, mono]) p.el.classList.add("saluda");
    await esperar(750);
    for (const p of [gorra, mono]) p.el.classList.remove("saluda");
    mandarPareja(0, 2.900, [{ x: 58, z: PUERTA - 260 }]);
    await esperar(350);
    await viajar(vistas.paseo(0), 3300);
    cambiarEstado("paseo");
    anunciarLugar();
    salones[0].cuadro.focus?.({ preventScroll: true });
  }

  async function reproducir(i) {
    const s = salones[i];
    await s.lista;
    if (!s.pintor) return;
    indice = i;
    anunciarLugar();
    s.inicio = 0;
    s.pintor.limpiar();
    s.cuadro.classList.add("vista");
    for (const p of [gorra, mono]) p.el.classList.remove("feliz");
    cambiarEstado("cerca");
    $("aviso").textContent = `Playing ${s.obra.titulo}`;
    mandarPareja(i, 1.300);            // por si estaban frente a otro cuadro
    const llego = await viajar(vistas.cerca(), 1500);
    if (!llego || estado !== "cerca") return;
    setTimeout(() => $("repetir").focus({ preventScroll: true }), 60);   // ya visible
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
    s.pintor = window.GALERIA_OBRAS[s.obra.id](s.cuadro.querySelector(".lienzo").getContext("2d"));
    s.pintor.portada();
  }

  // Primero se ve la calle; la sala se termina de cargar mientras leen el recado
  const cargadas = (padre) => Promise.all([...padre.querySelectorAll("img")].map((img) => img.decode().catch(() => {})));
  const salaLista = cargadas(afuera).then(() => {
    document.body.classList.add("lista");
    const marcos = salones.map(({ obra }) => Object.assign(new Image(), { src: `texturas/marco-${obra.marco}.webp` }).decode().catch(() => {}));
    return Promise.all([...marcos, ...salones.slice(0, 2).map((s) => cargadas(s.sala))]);
  });

  salones.forEach((s, i) => {
    if (!s.obra.id) {
      s.cuadro.addEventListener("click", () => estado === "paseo" && caminarA(i));
      return;
    }
    s.lista = salaLista.then(() => colgar(s)).catch(() => {
      s.cuadro.setAttribute("aria-label", `${s.obra.titulo} could not be loaded`);
      $("aviso").textContent = `${s.obra.titulo} could not be loaded. Reload the page to try again.`;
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
