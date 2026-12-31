/*
 * La música: abre el reproductor de Spotify cuando alguien toca la tornamesa y
 * avisa cómo va ("poniendo", "suena" o "callada") para mover el brazo y el
 * disco. La playlist se elige en obras.js.
 *
 * Nada de Spotify se carga antes del primer toque. Quien no tenga su sesión de
 * Spotify abierta en el navegador escucha una muestra de cada canción.
 */
window.Musica = function (alCambiar) {
  const $ = (id) => document.getElementById(id);
  const { playlist } = window.MUSICA;
  const panel = $("musica");
  const abierto = () => panel.classList.contains("abierta");
  let control = null, conexion = null, estado = "callada", empezo = false, espera = 0, turno = 0;

  $("en-spotify").href = `https://open.spotify.com/playlist/${playlist}`;

  function cambiar(nuevo) {
    clearTimeout(espera);
    if (nuevo === estado) return;
    estado = nuevo;
    alCambiar(estado);
  }

  function alAvanzar({ data: { isPaused, isBuffering, position } }) {
    if (isPaused) return cambiar("callada");
    if (!abierto()) return control.pause();        // la quitaron mientras cargaba
    if (isBuffering && !position) return;          // todavía no se oye
    empezo = true;
    cambiar("suena");
  }

  function conectar() {
    return new Promise((listo, falla) => {
      window.onSpotifyIframeApiReady = (api) => {
        // En pantallas chicas, la versión de un renglón
        const height = innerWidth < 700 || innerHeight < 480 ? 80 : 152;
        api.createController($("spotify"), { uri: `spotify:playlist:${playlist}`, width: "100%", height }, (c) => {
          control = c;
          c.addListener("playback_update", alAvanzar);
          c.addListener("ready", listo);
        });
      };
      const script = document.createElement("script");
      Object.assign(script, { src: "https://open.spotify.com/embed/iframe-api/v1", async: true, onerror: falla });
      document.head.append(script);
    });
  }

  /** No llegó: se avisa y queda el enlace. Si carga más tarde, suena de todos modos. */
  function avisarFalla() {
    panel.classList.add("sin-spotify");
    cambiar("callada");
  }

  /** Un toque a la tornamesa: pone la música, o la pausa si ya suena. */
  async function tocar() {
    const seVeia = abierto();
    panel.classList.add("abierta");
    if (estado === "suena" && seVeia) return control.pause();
    if (estado === "poniendo") return;
    cambiar("poniendo");
    panel.classList.remove("sin-spotify");
    const mio = ++turno;
    espera = setTimeout(avisarFalla, 15000);
    try {
      await (conexion ??= conectar());
    } catch {
      conexion = null;
      if (mio === turno) avisarFalla();
      return;
    }
    if (mio !== turno) return;                     // la quitaron mientras cargaba
    panel.classList.remove("sin-spotify");
    cambiar("poniendo");
    if (empezo) control.resume(); else control.play();
    // Algunos celulares piden tocar el botón del propio reproductor
    espera = setTimeout(() => cambiar("callada"), 12000);
  }

  $("quitar-musica").addEventListener("click", () => {
    turno++;
    panel.classList.remove("abierta");
    control?.pause();
    cambiar("callada");
  });

  return { tocar };
};
