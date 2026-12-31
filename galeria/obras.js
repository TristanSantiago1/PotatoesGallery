/* La playlist de Spotify que pone la tornamesa: lo que sigue de /playlist/ en su enlace. */
window.MUSICA = { playlist: "3n15eBUmpxROG9Agoyf762" };

/*
 * Lista de cuadros de la galería, en el orden en que cuelgan de la pared.
 *
 * Para colgar un código nuevo en uno de los marcos vacíos:
 *   1. Crea la carpeta obras/<id>/ con su obra.js (usa la de nochebuenas
 *      como ejemplo: debe registrar window.GALERIA_OBRAS.<id>).
 *   2. Aquí, agrega al marco vacío: id, titulo, ficha y archivos.
 *      titulo y ficha se leen en la página: van en inglés.
 *
 * ancho y alto son las medidas del dibujo en píxeles.
 * marco puede ser: dorado, encino, negro, nogal, plata o blanco.
 */
window.OBRAS = [
  {
    id: "nochebuenas",
    titulo: "Poinsettias",
    ficha: "Dec 2026",
    ancho: 1000,
    alto: 1315,
    marco: "dorado",
    archivos: ["obras/nochebuenas/datos.js", "obras/nochebuenas/obra.js"],
  },
  { ancho: 1000, alto: 1000, marco: "encino" },
  { ancho: 1000, alto: 1290, marco: "negro" },
  { ancho: 1200, alto: 950, marco: "blanco" },
  { ancho: 1000, alto: 1250, marco: "nogal" },
  { ancho: 1000, alto: 1000, marco: "plata" },
];
