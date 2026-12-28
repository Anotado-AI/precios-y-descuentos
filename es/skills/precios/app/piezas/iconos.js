// Copia de la app «Precios y descuentos» de Anotado. No se edita aquí: para cambiar esta pantalla, lee «Cómo se cambia algo» en PANTALLAS.md.
/* Los íconos. Dos familias:
   - icono('telefono'): símbolos rellenos de 24 × 24, del color del texto, con el detalle calado (--corte es el color del fondo).
   - imagen('descuento'): los íconos en 3D, en iconos/. */
const cal = (d, a = 2) => `<path d="${d}" fill="none" stroke="var(--corte)" stroke-width="${a}" stroke-linecap="round" stroke-linejoin="round"/>`;
const tra = (d, a = 2.3) => `<path d="${d}" fill="none" stroke="currentColor" stroke-width="${a}" stroke-linecap="round" stroke-linejoin="round"/>`;
const rel = (d) => `<path d="${d}" fill="currentColor"/>`;
const caja = (x, y, w, h, r) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="currentColor"/>`;
const punto = (x, y, r, c = 'currentColor') => `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}"/>`;
const BURBUJA = rel('M12 3C6.6 3 2.2 6.7 2.2 11.3c0 2.6 1.4 4.9 3.6 6.4-.1 1.1-.6 2.1-1.4 3-.3.4 0 .9.5.8 2-.2 3.7-.9 5-2 .7.1 1.4.2 2.1.2 5.4 0 9.8-3.7 9.8-8.4S17.4 3 12 3z');
const CIRCULO = punto(12, 12, 10);
const CALENDARIO = rel('M7.5 1.8c.6 0 1 .4 1 1v.9h7v-.9a1 1 0 0 1 2 0v1c2.2.2 3.7 1.8 3.7 4.1v9.3c0 2.5-1.7 4.2-4.2 4.2H7c-2.5 0-4.2-1.7-4.2-4.2V7.9c0-2.3 1.5-3.9 3.7-4.1v-1c0-.6.4-1 1-1z') + cal('M3.5 9h17', 1.7);
const HOJA = rel('M7 2h6.3c.7 0 1.3.3 1.8.7l4 4c.5.5.8 1.1.8 1.8V18.5A3.5 3.5 0 0 1 16.4 22H7A3.5 3.5 0 0 1 3.5 18.5V5.5A3.5 3.5 0 0 1 7 2z');

const SIMBOLOS = {
  /* acciones */
  telefono: rel('M7.1 2.7 8.7 2.5c.7-.1 1.3.3 1.5.9l1.1 3c.2.6.1 1.2-.4 1.6L9.4 9.3c1 2.3 3 4.3 5.3 5.3l1.3-1.5c.4-.5 1-.6 1.6-.4l3 1.1c.6.2 1 .8.9 1.5l-.2 1.6c-.3 2.4-2.2 4.2-4.6 4.1C9.2 20.8 3.2 14.8 3 7.3 2.9 4.9 4.7 3 7.1 2.7z'),
  mensaje: BURBUJA,
  correo: caja(2, 4.5, 20, 15.5, 4) + cal('M5.5 8.5l5.3 4.2c.7.6 1.7.6 2.4 0l5.3-4.2', 2),
  ensayo: rel('M12 2.3a4.2 4.2 0 0 1 4.2 4.2v4.8a4.2 4.2 0 0 1-8.4 0V6.5A4.2 4.2 0 0 1 12 2.3z') + tra('M5 11.2a7 7 0 0 0 14 0M12 18.3v3.2M8.7 21.5h6.6', 2.2),
  pasa: rel('M3 6.7c0-1.2 1.3-1.9 2.3-1.2l6.2 4.4V6.7c0-1.2 1.3-1.9 2.3-1.2l7.3 5.2c.9.6.9 2 0 2.6l-7.3 5.2c-1 .7-2.3 0-2.3-1.2v-3.2l-6.2 4.4c-1 .7-2.3 0-2.3-1.2z'),
  reinicia: tra('M4.5 12a7.5 7.5 0 1 0 2.3-5.4M4.2 3.8v4.3h4.3', 2.4),
  copia: tra('M9 8.5h9a2 2 0 0 1 2 2V19a2 2 0 0 1-2 2H9.5a2 2 0 0 1-2-2v-9A1.5 1.5 0 0 1 9 8.5zM4.5 15.5A1.5 1.5 0 0 1 4 14.4V5a2 2 0 0 1 2-2h8.4c.5 0 .9.2 1.1.5', 2),
  comparte: tra('M12 15V3.3M7.7 7.4 12 3l4.3 4.4M7 11H6a2 2 0 0 0-2 2v6.5a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V13a2 2 0 0 0-2-2h-1', 2.2),
  imprime: rel('M7.5 2.5h9c.6 0 1 .4 1 1V7h-11V3.5c0-.6.4-1 1-1z') + rel('M5.5 8h13A3.5 3.5 0 0 1 22 11.5v4a2 2 0 0 1-2 2h-2v-2.3a1.2 1.2 0 0 0-1.2-1.2H7.2A1.2 1.2 0 0 0 6 15.2v2.3H4a2 2 0 0 1-2-2v-4A3.5 3.5 0 0 1 5.5 8z') + rel('M7.5 15.5h9v5c0 .6-.4 1-1 1h-7c-.6 0-1-.4-1-1z'),
  sube: tra('M12 15.5V4M7.3 8.5 12 3.8l4.7 4.7M4 15.5V18a2.5 2.5 0 0 0 2.5 2.5h11A2.5 2.5 0 0 0 20 18v-2.5', 2.3),
  descarga: tra('M12 3.8v11.7M7.3 10.8 12 15.5l4.7-4.7M4 15.5V18a2.5 2.5 0 0 0 2.5 2.5h11A2.5 2.5 0 0 0 20 18v-2.5', 2.3),
  edita: rel('M16.3 3.2a2.6 2.6 0 0 1 3.7 0l.8.8a2.6 2.6 0 0 1 0 3.7L8.7 19.8l-4.6 1.1c-.6.1-1.1-.4-1-1l1.1-4.6z') + cal('M14.2 6.3l3.5 3.5', 1.6),
  mas: tra('M12 4.5v15M4.5 12h15', 2.8),
  puntos: punto(5, 12, 2.1) + punto(12, 12, 2.1) + punto(19, 12, 2.1),
  lupa: tra('M10.5 17.5a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM15.7 15.7l5 5'),
  atras: tra('M14.8 4.8 7.7 12l7.1 7.2', 2.6), punta: tra('M8.5 5l7 7-7 7', 2.8), cierra: tra('M5.5 5.5l13 13M18.5 5.5l-13 13', 3.2),
  apps: [5, 12, 19].flatMap((y) => [5, 12, 19].map((x) => punto(x, y, 2.4))).join(''),
  /* motivos y estados */
  si: CIRCULO + cal('M7.5 12.3l3.1 3.1 5.9-6.3', 2.4),
  no: CIRCULO + cal('M8.5 8.5l7 7M15.5 8.5l-7 7', 2.4),
  pausa: CIRCULO + cal('M9.7 8.5v7M14.3 8.5v7', 2.6),
  reloj: CIRCULO + cal('M12 6.5V12l3.6 2.2', 2.2),
  aviso: CIRCULO + cal('M12 6.8v5.7', 2.5) + punto(12, 16.5, 1.4, 'var(--corte)'),
  promesa: BURBUJA + cal('M8.2 11.5l2.7 2.6 4.9-5.1', 2.3),
  aclaracion: BURBUJA + cal('M12 7.3v4.3', 2.4) + punto(12, 15, 1.3, 'var(--corte)'),
  calendario: CALENDARIO,
  dinero: caja(1.8, 5, 20.4, 14, 3.6) + `<circle cx="12" cy="12" r="3" fill="none" stroke="var(--corte)" stroke-width="2"/>` + punto(5.8, 12, 1.2, 'var(--corte)') + punto(18.2, 12, 1.2, 'var(--corte)'),
  baja: tra('M4 6.5l6 6 3.5-3.5L20 15.5M20 9.7v5.8h-5.8', 2.5), alza: tra('M4 17.5l6-6 3.5 3.5L20 8.5M20 14.3V8.5h-5.8', 2.5),
  detenido: rel('M8.8 2.5h6.4c.7 0 1.3.3 1.8.8L20.7 7c.5.5.8 1.1.8 1.8v6.4c0 .7-.3 1.3-.8 1.8L17 20.7c-.5.5-1.1.8-1.8.8H8.8c-.7 0-1.3-.3-1.8-.8L3.3 17c-.5-.5-.8-1.1-.8-1.8V8.8c0-.7.3-1.3.8-1.8L7 3.3c.5-.5 1.1-.8 1.8-.8z') + cal('M8 12h8', 2.6),
  /* las pestañas, y otros por si agregas una pantalla */
  clientes: rel('M5 2.5h6.5A2.5 2.5 0 0 1 14 5v16.5H2.5V5A2.5 2.5 0 0 1 5 2.5zM15.5 8.5h3.5a2.5 2.5 0 0 1 2.5 2.5v8a2.5 2.5 0 0 1-2.5 2.5h-3.5z') + cal('M6 7.3h.01M10.5 7.3h.01M6 11.6h.01M10.5 11.6h.01M18.3 13h.01M18.3 16.8h.01', 2.3) + cal('M8.250 21.5V17', 3),
  caja: caja(2.5, 12.5, 5, 9, 1.7) + caja(9.5, 7.5, 5, 14, 1.7) + caja(16.5, 2.5, 5, 19, 1.7),
  cobranza: CIRCULO + cal('M15.2 9.3c-.5-1.2-1.7-1.9-3.2-1.9-1.8 0-3.1.9-3.1 2.3 0 3.3 6.3 1.5 6.3 4.9 0 1.4-1.4 2.3-3.2 2.3-1.7 0-2.9-.7-3.4-2M12 5.6v1.7M12 17v1.5', 2),
  resumen: HOJA + cal('M7.5 11.3h8.5M7.5 14.7h8.5M7.5 18h5', 1.8),
  etiqueta: rel('M3 5.6C3 4.2 4.2 3 5.6 3h5.7c.8 0 1.5.3 2.1.9l7 7a3 3 0 0 1 0 4.2l-5.3 5.3a3 3 0 0 1-4.2 0l-7-7C3.3 12.8 3 12.1 3 11.3z') + punto(7.9, 7.9, 1.8, 'var(--corte)'),
  cuenta: caja(4.5, 2, 15, 20, 4) + cal('M8.5 7h7', 2.6) + cal('M8.7 12h.01M12 12h.01M15.3 12h.01M8.7 16.7h.01M12 16.7h.01M15.3 16.7h.01', 2.5),
  cambio: tra('M4 7.5h15.3M15.7 3.7l3.8 3.8-3.8 3.8M20 16.5H4.7M8.3 12.7l-3.8 3.8 3.8 3.8', 2.5),
  historial: tra('M4 12a8 8 0 1 0 2.6-5.9M3.9 3.6v4.6h4.6M12 7.8v4.6l3.2 1.9', 2.4),
  embudo: rel('M3.6 3.5h16.8c1.3 0 2 1.5 1.2 2.5L14.8 14v5c0 .6-.3 1.1-.8 1.3l-2.7 1.3c-1 .5-2.1-.2-2.1-1.3V14L2.4 6c-.8-1-.1-2.5 1.2-2.5z'),
  campana: rel('M12 2.2a6.7 6.7 0 0 0-6.7 6.7v3.5l-1.7 3.2c-.5 1 .2 2.2 1.3 2.2h14.2c1.1 0 1.8-1.2 1.3-2.2l-1.7-3.2V8.9A6.7 6.7 0 0 0 12 2.2zM8.9 19.3a3.2 3.2 0 0 0 6.2 0z'),
  cae: caja(2.5, 2.5, 5, 19, 1.7) + caja(9.5, 8.5, 5, 13, 1.7) + caja(16.5, 14.5, 5, 7, 1.7),
  visita: rel('M12 1.8a7.7 7.7 0 0 0-7.7 7.7c0 5.5 5.3 10.6 7 12 .4.3 1 .3 1.4 0 1.7-1.4 7-6.5 7-12A7.7 7.7 0 0 0 12 1.8z') + punto(12, 9.5, 2.8, 'var(--corte)'),
  regreso: CIRCULO + cal('M7.8 10.3h5.9a2.9 2.9 0 0 1 0 5.8h-2.7M10.4 7.5 7.6 10.3l2.8 2.8', 2.2),
  acuerdos: caja(2.5, 2.5, 19, 19, 5) + cal('M6.5 8.3l1.4 1.4 2.4-2.8M13.5 8.3h4M6.5 15.3l1.4 1.4 2.4-2.8M13.5 15.3h4', 2),
  nueva: CIRCULO + cal('M12 7.3v9.4M7.3 12h9.4', 2.5),
  personas: punto(9, 7.3, 4) + rel('M1.8 19.3c0-3.9 3.2-6.3 7.2-6.3s7.2 2.4 7.2 6.3c0 1-.7 1.7-1.7 1.7h-11c-1 0-1.7-.7-1.7-1.7z') + rel('M15.3 3.8a3.7 3.7 0 0 1 0 7.2 6 6 0 0 0 0-7.2zM17 13.2c3 .2 5.2 2.2 5.2 5.3 0 .9-.7 1.6-1.6 1.6h-2.4c.2-2.7-.4-5-2.2-6.7.3-.1.7-.2 1-.2z'),
  tablero: rel('M12 3.8A10.2 10.2 0 0 0 1.8 14c0 1.5.3 2.9.9 4.2.4.8 1.2 1.3 2.1 1.3h14.4c.9 0 1.7-.5 2.1-1.3.6-1.3.9-2.7.9-4.2A10.2 10.2 0 0 0 12 3.8z') + cal('M12 14.5l4.2-5', 2.5) + punto(12, 14.5, 2, 'var(--corte)') + cal('M6 14h.01M8 9.3h.01', 2.2),
  meses: caja(2.3, 3, 19.4, 18, 4.5) + cal('M2.5 9h19M9 9v12M15.3 9v12M2.5 15h19', 1.6),
  mesreal: CALENDARIO + cal('M8.4 14.8l2.5 2.5 4.7-4.9', 2.2),
  cascada: caja(2.2, 2.5, 4.2, 19, 1.5) + caja(7.3, 2.5, 4.2, 7, 1.5) + caja(12.4, 9.5, 4.2, 5, 1.5) + caja(17.5, 14.5, 4.2, 7, 1.5),
  bandera: rel('M5 2.3c.7 0 1.3.6 1.3 1.3v.3c3.3-1.3 5.9.9 9.2.6 1.2-.1 2.2-.4 3.1-.7.9-.4 1.8.2 1.8 1.1v8.6c0 .5-.3 1-.8 1.2-4.5 2-8.3-1.6-13.3.1v5.7a1.3 1.3 0 0 1-2.6 0V3.6c0-.7.6-1.3 1.3-1.3z'),
  proyectos: caja(2.5, 2.5, 8.6, 8.6, 2.6) + caja(12.9, 2.5, 8.6, 8.6, 2.6) + caja(2.5, 12.9, 8.6, 8.6, 2.6) + caja(12.9, 12.9, 8.6, 8.6, 2.6),
  supuestos: tra('M2.8 7h18.4M2.8 17h18.4', 2.4) + `<circle cx="14.5" cy="7" r="4" fill="currentColor" stroke="var(--corte)" stroke-width="1.8"/><circle cx="9.5" cy="17" r="4" fill="currentColor" stroke="var(--corte)" stroke-width="1.8"/>`,
  ramas: tra('M3 12h17.5M6 12c5 0 4.5-7 10-7h4.5M6 12c5 0 4.5 7 10 7h4.5', 2.4),
  riesgo: rel('M9.9 3.5a2.4 2.4 0 0 1 4.2 0l7.9 14c.9 1.6-.3 3.5-2.1 3.5H4.1c-1.8 0-3-1.9-2.1-3.5z') + cal('M12 9v4.3', 2.4) + punto(12, 17, 1.4, 'var(--corte)'),
  objetivo: CIRCULO + `<circle cx="12" cy="12" r="5.8" fill="none" stroke="var(--corte)" stroke-width="2"/>` + punto(12, 12, 2, 'var(--corte)'),
  quejas: BURBUJA + cal('M9 9.2h.01M15 9.2h.01', 2.5) + cal('M8.5 14.4c.9-1.4 2.1-2 3.5-2s2.6.6 3.5 2', 2),
  pegar: caja(3.8, 3.8, 16.4, 18, 4) + `<rect x="7.7" y="1.5" width="8.6" height="5" rx="2" fill="currentColor" stroke="var(--corte)" stroke-width="1.6"/>` + cal('M8 11.5h8M8 15h8M8 18.3h4.5', 1.8),
  causas: caja(2.5, 3.5, 19, 4.8, 1.7) + caja(2.5, 9.7, 13, 4.8, 1.7) + caja(2.5, 15.9, 7.5, 4.8, 1.7),
  volvio: tra('M4.2 10.5a8 8 0 0 1 14.3-3.3M19.8 13.5a8 8 0 0 1-14.3 3.3M19.2 2.8v4.7h-4.7M4.8 21.2v-4.7h4.7', 2.4),
};
export const nombresDeIconos = Object.keys(SIMBOLOS);

const aSvg = (dentro) => { const t = document.createElement('template'); t.innerHTML = `<svg class="v-sim" viewBox="0 0 24 24" aria-hidden="true">${dentro}</svg>`; return t.content.firstChild; };
/** Un símbolo. Acepta un nombre, 'dia:12' (la hoja de calendario con ese número) o un elemento ya hecho. */
export const icono = (n) => (n instanceof Node ? n.cloneNode(true) : typeof n === 'string' && n.startsWith('dia:') ? iconoDia(n.slice(4)) : aSvg(SIMBOLOS[n] || SIMBOLOS.aviso));
/** La hoja de calendario con el número del día. */
export const iconoDia = (n) => aSvg(`<rect x="2.5" y="3" width="19" height="18.5" rx="4.8" fill="currentColor"/><path d="M7.6 1.7v3M16.4 1.7v3" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/><text x="12" y="17.3" text-anchor="middle" font-size="11.5" font-weight="700" letter-spacing="-.4" fill="var(--corte)">${+n}</text>`);
/** La dirección de un ícono 3D, sin importar desde qué página se use. */
export const imagen = (n) => globalThis.IMAGENES?.[n] || '';

export const APPS = {};
