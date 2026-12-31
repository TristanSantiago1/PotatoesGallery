/*
 * Lista de cuadros de la galería, en el orden en que cuelgan de la pared.
 *
 * Para colgar un código nuevo en uno de los lienzos vacíos:
 *   1. Crea la carpeta obras/<id>/ con su obra.js (usa la de nochebuenas
 *      como ejemplo: debe registrar window.GALERIA_OBRAS.<id>).
 *   2. Aquí, agrega al lienzo vacío: id, titulo, ficha y archivos.
 *
 * ancho y alto son las medidas del dibujo en píxeles.
 * marco puede ser: dorado, nogal, negro, bronce o claro.
 */
window.OBRAS = [
  {
    id: "nochebuenas",
    titulo: "Nochebuenas",
    ficha: "Python y turtle, 2026",
    ancho: 1000,
    alto: 1315,
    marco: "dorado",
    archivos: ["obras/nochebuenas/datos.js", "obras/nochebuenas/obra.js"],
  },
  { ancho: 1000, alto: 1000, marco: "nogal" },
  { ancho: 1000, alto: 1290, marco: "negro" },
  { ancho: 1200, alto: 950, marco: "bronce" },
  { ancho: 1000, alto: 1250, marco: "claro" },
  { ancho: 1000, alto: 1000, marco: "dorado" },
];
