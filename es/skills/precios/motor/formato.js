// Copia de la app «Precios y descuentos» de Anotado, igual a la que ya está probada. No se edita: si la persona quiere otra regla,
// lee «Si quiere otra regla» en REGLAS.md. Las pruebas están en ../pruebas/.
// Formato: cómo se escriben y cómo se leen pesos, números, fechas y días en español de México.
// Escribir recibe números y fechas, y devuelve texto. Leer recibe lo que tecleó una persona o traía un archivo y contesta
// { ok: true, valor } o { ok: false, motivo }, con el motivo escrito para enseñarse. Leer nunca adivina en silencio.

import { sinAcentos, redondea, partesDe, numeroDeDia, diaDeNumero, existeFecha, aIso } from './comun.js';

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const MESES_EN_INGLES = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const SIN_DATO = 'sin dato';
const esNumero = (x) => typeof x === 'number' && Number.isFinite(x);

// ---------- Escribir ----------

function conComas(x, decimales) {
  const r = redondea(x, decimales), [entero, resto] = Math.abs(r).toFixed(decimales).split('.');
  return { signo: r < 0 ? '−' : '', texto: entero.replace(/\B(?=(\d{3})+$)/g, ',') + (resto ? `.${resto}` : '') };
}

export function numero(x, decimales = 0) {
  if (!esNumero(x)) return SIN_DATO;
  const { signo, texto } = conComas(x, decimales);
  return signo + texto;
}
// $1,790,800. Con { centavos: true }, $1,790,800.00
export function pesos(x, { centavos = false } = {}) {
  if (!esNumero(x)) return SIN_DATO;
  const { signo, texto } = conComas(x, centavos ? 2 : 0);
  return `${signo}$${texto}`;
}
// Precio por unidad: siempre con centavos
export const precio = (x) => pesos(x, { centavos: true });
// $38.4 millones. Debajo de un millón escribe la cifra completa
export function millones(x, decimales = 1) {
  if (!esNumero(x)) return SIN_DATO;
  if (Math.abs(redondea(x)) < 1e6) return pesos(x);
  const { signo, texto } = conComas(x / 1e6, decimales), corto = texto.includes('.') ? texto.replace(/\.?0+$/, '') : texto;
  return `${signo}$${corto} ${corto === '1' ? 'millón' : 'millones'}`;
}
// Recibe una fracción: 0.286 es 28.6%. Si ya viene en porcentaje (12 es 12%), usa porCiento
export const porcentaje = (fraccion, decimales = 1) => (esNumero(fraccion) ? porCiento(fraccion * 100, decimales) : SIN_DATO);
export function porCiento(x, decimales = 1) {
  if (!esNumero(x)) return SIN_DATO;
  const { signo, texto } = conComas(x, decimales);
  return `${signo}${texto.includes('.') ? texto.replace(/\.?0+$/, '') : texto}%`;
}
// cuantos(1, 'factura') → «1 factura»; cuantos(3, 'mes', 'meses') → «3 meses»
export const cuantos = (n, uno, varios = `${uno}s`) => `${numero(n)} ${n === 1 ? uno : varios}`;
export const dias = (n) => cuantos(n, 'día');
export function enLista(cosas) {
  if (cosas.length < 2) return cosas.join('');
  const final = cosas[cosas.length - 1];
  return `${cosas.slice(0, -1).join(', ')} ${/^h?i(?![ae])/.test(sinAcentos(final)) ? 'e' : 'y'} ${final}`;
}

const semanaDe = ({ a, m, d }) => (((numeroDeDia(a, m, d) + 4) % 7) + 7) % 7;                   // 0 es domingo
// mar 22 dic. Con { anio: true }, mar 22 dic 2026
export function fechaCorta(fecha, { anio = false } = {}) {
  const p = partesDe(fecha);
  return `${DIAS[semanaDe(p)].slice(0, 3)} ${p.d} ${MESES[p.m - 1].slice(0, 3)}${anio ? ` ${p.a}` : ''}`;
}
// martes 22 de diciembre de 2026. Con { anio: false }, martes 22 de diciembre
export function fechaLarga(fecha, { anio = true } = {}) {
  const p = partesDe(fecha);
  return `${DIAS[semanaDe(p)]} ${p.d} de ${MESES[p.m - 1]}${anio ? ` de ${p.a}` : ''}`;
}
export function fechaNumerica(fecha) {
  const [a, m, d] = aIso(partesDe(fecha)).split('-');
  return `${d}/${m}/${a}`;
}
export const nombreDelMes = (m) => MESES[m - 1];
export const nombreDelDia = (fecha) => DIAS[semanaDe(partesDe(fecha))];
// Contra hoy, los dos en días contados: hoy, mañana, ayer, en 3 días, hace 12 días
export function cuando(dia, hoy) {
  const n = dia - hoy;
  if (n === 0) return 'hoy';
  if (n === 1) return 'mañana';
  if (n === -1) return 'ayer';
  return n > 0 ? `en ${dias(n)}` : `hace ${dias(-n)}`;
}

// ---------- Leer montos ----------

const limpiaTexto = (t) => String(t ?? '').replace(/[\u200b-\u200d\ufeff]/g, '').replace(/[\u00a0\u2000-\u200a\u202f\u3000]/g, ' ')
  .replace(/[\u2010-\u2015\u2212]/g, '-').replace(/\s+/g, ' ').trim();
const muestra = (t, ensena) => { const x = limpiaTexto(ensena ? ensena(t) : t); return `«${x.length > 40 ? `${x.slice(0, 40)}…` : x}»`; };
const no = (motivo, mas) => ({ ok: false, motivo, ...mas });

const CON_PUNTO = /^(?:\d{1,3}(?:([, '’])\d{3})(?:\1\d{3})*|\d+)?(?:\.\d*)?$/;
const CON_COMA = /^(?:\d{1,3}(?:([. '’])\d{3})(?:\1\d{3})*|\d+)?(?:,\d*)?$/;
// Lo que solo se puede leer con coma decimal: 1.234,50 · 1234,5 · 1.234.567
const SOLO_COMA = /^(?:\d{1,3}(?:[. ]\d{3})+,\d+|\d+,(?:\d{1,2}|\d{4,})|\d{1,3}(?:\.\d{3}){2,})$/;
// Y lo que solo se puede leer con punto decimal: 1,234.50 · 1234.5 · 1,234,567
const SOLO_PUNTO = /^(?:\d{1,3}(?:[, ]\d{3})+\.\d+|\d+\.(?:\d{1,2}|\d{4,})|\d{1,3}(?:,\d{3}){2,})$/;

// Quita signo, moneda y palabras. Devuelve { cuerpo, factor } o el motivo por el que no se entiende
function desarma(texto, ensena) {
  let t = limpiaTexto(texto);
  if (!t) return no('viene vacío', { vacio: true });
  if (/^#+$/.test(t)) return no('viene como «####»: la columna estaba angosta en Excel. Ensánchala y vuelve a copiar');
  if (/^#/.test(t) && /^#[¡¿]?[\p{L}/0]+[!?/\p{L}0]*$/u.test(t)) return no(`trae un error de Excel, ${ensena ? ensena(t) : t}`);
  if (/^\$? ?-+$/.test(t)) return { cuerpo: '0', factor: 1 };                    // así escribe Excel el cero en contabilidad
  if (/%/.test(t)) return no(`${muestra(texto, ensena)} es un porcentaje, no un monto`);
  if (/\b(usd|us ?\$|dlls?|dls|d[oó]lar(es)?|eur|euros?)\b|us\$|[€£¥]/i.test(t)) return no(`${muestra(texto, ensena)} viene en otra moneda`);
  let factor = 1;
  const parentesis = /^\((.*)\)$/.exec(t);
  if (parentesis) { factor = -1; t = parentesis[1].trim(); }
  t = t.replace(/\bm\.? ?x\.? ?n\.?(?=\W|\d|$)/i, ' ').replace(/(^|[\s\d])m\. ?n\.?$/i, '$1 ').replace(/(\d) ?mn$/i, '$1').replace(/ ?pesos?$/i, '').replace(/mx(?=\$)/i, '').trim();
  const menos = (t.match(/-/g) || []).length;
  if (menos > 1 || (menos && factor < 0)) return no(`no entendí ${muestra(texto, ensena)}`);
  if (menos) {
    if (!/^\$? ?-|-$/.test(t)) return no(`no entendí ${muestra(texto, ensena)}`);
    factor = -1; t = t.replace('-', '');
  }
  t = t.replace(/^ ?\+/, '').replace(/^ ?\$/, '').trim();
  const palabra = / ?(millones|mill[oó]n|mdp|mil|k)$/i.exec(t);
  if (palabra) { factor *= /^mi?l$|^k$/i.test(palabra[1]) ? 1e3 : 1e6; t = t.slice(0, palabra.index); }
  return { cuerpo: t.replace(/ de$/i, '').trim(), factor };
}

// Lee un monto como lo escribe la gente: $1,234.50 · (1,234.50) · 1,234.50- · 412 mil · 1.8 millones · 1.234,50
// `decimal` ('punto' o 'coma') se fija al leer una columna completa. Sin él, el punto es decimal, como se usa en México,
// y la coma solo cuando no hay otra lectura posible. `ensena` recibe lo que venía escrito y regresa lo que se puede poner en el motivo.
export function leeMonto(entrada, { decimal, ensena } = {}) {
  if (typeof entrada === 'number') return Number.isFinite(entrada) ? { ok: true, valor: entrada } : no('no es un número');
  const r = desarma(entrada, ensena);
  if (r.ok === false) return r;
  const { cuerpo, factor } = r, mal = no(`no entendí ${muestra(entrada, ensena)}`);
  if (/^\d(?:[.,]\d+)?e[+-]?\d{1,2}$/i.test(cuerpo)) {
    return { ok: true, valor: Number(cuerpo.replace(',', '.')) * factor, aviso: `${muestra(entrada, ensena)} viene abreviado por Excel y pudo perder cifras` };
  }
  if (!/\d/.test(cuerpo)) return mal;
  const coma = decimal ? decimal === 'coma' : SOLO_COMA.test(cuerpo);
  if (!(coma ? CON_COMA : CON_PUNTO).test(cuerpo)) return mal;
  const limpio = coma ? cuerpo.replace(/[. '’]/g, '').replace(',', '.') : cuerpo.replace(/[, '’]/g, '');
  const valor = Number(limpio);
  return Number.isFinite(valor) ? { ok: true, valor: factor === 1 ? valor : redondea(valor * factor, 6) } : mal;
}

// Dice si una columna usa punto o coma para los decimales, por lo que traen todos sus renglones. No queda seguro cuando todo
// viene como «1.234», que en México es uno y fracción pero en otros países es mil doscientos treinta y cuatro.
export function detectaDecimal(textos) {
  let coma = 0, punto = 0, dudosos = 0;
  for (const t of textos) {
    const { cuerpo } = desarma(t);
    if (!cuerpo) continue;
    if (SOLO_COMA.test(cuerpo)) coma += 1; else if (SOLO_PUNTO.test(cuerpo)) punto += 1; else if (/^\d{1,3}\.\d{3}$/.test(cuerpo)) dudosos += 1;
  }
  return { decimal: coma > punto ? 'coma' : 'punto', seguro: coma > 0 || punto > 0 || dudosos === 0 };
}

// ---------- Leer fechas ----------

function mesPorNombre(t) {
  if (t.length < 3) return 0;
  if (t === 'set' || t === 'sept') return 9;
  return MESES.findIndex((m) => m.startsWith(t)) + 1 || MESES_EN_INGLES.findIndex((m) => m.startsWith(t)) + 1;
}
const diaPorNombre = (t) => (t.length < 3 ? -1 : DIAS.findIndex((d) => sinAcentos(d).startsWith(t)));
const aniosCompletos = (t) => (t.length > 2 ? +t : +t + (+t < 70 ? 2000 : 1900));

// Lee una fecha como la escribe la gente o como la exporta un sistema: 22/12/2026 · 22-dic-26 · 22 de diciembre · 2026-12-22 ·
// 20261222 · 12/22/2026 · 46378 (Excel) · mañana · el viernes. El valor es un texto «2026-12-22».
// `orden` ('dma' o 'mda') se fija al leer una columna completa. Sin él se lee día/mes/año, y mes/día solo si no hay otra lectura.
export function leeFecha(entrada, { orden, hoy = new Date(), ensena } = {}) {
  if (entrada instanceof Date) return Number.isNaN(entrada.getTime()) ? no('no es una fecha') : { ok: true, valor: aIso(partesDe(entrada)) };
  const visto = limpiaTexto(entrada);
  if (!visto) return no('viene vacía', { vacio: true });
  if (/^#+$/.test(visto)) return no('viene como «####»: la columna estaba angosta en Excel. Ensánchala y vuelve a copiar');
  const mal = no(`no entendí la fecha ${muestra(entrada, ensena)}`);
  const h = partesDe(hoy), nHoy = numeroDeDia(h.a, h.m, h.d);
  const arma = (a, m, d, aviso) => {
    if (m < 1 || m > 12 || !existeFecha(a, m, d)) return no(`la fecha ${muestra(entrada, ensena)} no existe`);
    if (a < 1980 || a > 2100) return no(`el año de ${muestra(entrada, ensena)} no parece correcto`);
    return { ok: true, valor: aIso({ a, m, d }), ...(aviso && { aviso }) };
  };
  const sinAnio = (m, d) => {                                                                   // el año que la deja más cerca de hoy
    const va = [h.a, h.a - 1, h.a + 1].filter((a) => m >= 1 && m <= 12 && existeFecha(a, m, d))
      .sort((x, y) => Math.abs(numeroDeDia(x, m, d) - nHoy) - Math.abs(numeroDeDia(y, m, d) - nHoy))[0];
    return va ? { ...arma(va, m, d), sin_anio: true } : no(`la fecha ${muestra(entrada, ensena)} no existe`);
  };

  let t = sinAcentos(visto).replace(/[t ]+\d{1,2}:\d{2}(:\d{2})?([.,]\d+)?( ?[ap]\.? ?m\.?)?(z| ?[+-]\d{2}:?\d{2})?$/, '').trim();
  const cerca = { hoy: 0, ayer: -1, manana: 1, 'pasado manana': 2, antier: -2, anteayer: -2 }[t];
  if (cerca !== undefined) return { ok: true, valor: aIso(diaDeNumero(nHoy + cerca)) };
  const soloDia = /^(?:el |este |para el )?([a-z]+)$/.exec(t);
  if (soloDia && diaPorNombre(soloDia[1]) >= 0) {                                               // «el viernes» es el que viene, o hoy
    return { ok: true, valor: aIso(diaDeNumero(nHoy + ((diaPorNombre(soloDia[1]) - semanaDe(h) + 7) % 7))) };
  }
  const conDia = /^(?:el )?([a-z]+)\.?,? (.+)$/.exec(t);
  if (conDia && diaPorNombre(conDia[1]) >= 0 && /\d/.test(conDia[2]) && /[a-z/-]/.test(conDia[2])) t = conDia[2];

  let r;
  if ((r = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/.exec(t))) return arma(+r[1], +r[2], +r[3]);
  if ((r = /^((?:19|20)\d{2})(\d{2})(\d{2})$/.exec(t))) return arma(+r[1], +r[2], +r[3]);
  if (/^[2-7]\d{4}([.,]\d+)?$/.test(t)) {
    const f = diaDeNumero(numeroDeDia(1899, 12, 30) + parseInt(t, 10));
    return arma(f.a, f.m, f.d, `${muestra(entrada, ensena)} es una fecha de Excel que venía como número`);
  }
  if ((r = /^(\d{1,2})([-/. ])(\d{1,2})(?:\2(\d{4}|\d{2}))?$/.exec(t))) {
    const x = +r[1], y = +r[3];
    if (!r[4] && r[2] !== '/' && r[2] !== '-') return mal;                                      // «12.5» no es una fecha
    const mesPrimero = orden ? orden === 'mda' : y > 12 && x <= 12;
    const [d, m] = mesPrimero ? [y, x] : [x, y];
    return r[4] ? arma(aniosCompletos(r[4]), m, d) : sinAnio(m, d);
  }
  if ((r = /^(\d{1,2})[o°º]?[-/. ]*(?:de )?([a-z]+)\.?[-/., ]*(?:del? )?(\d{4}|\d{2})?$/.exec(t)) && mesPorNombre(r[2])) {
    return r[3] ? arma(aniosCompletos(r[3]), mesPorNombre(r[2]), +r[1]) : sinAnio(mesPorNombre(r[2]), +r[1]);
  }
  if ((r = /^([a-z]+)\.? (\d{1,2})(?:st|nd|rd|th)?(?:,? (\d{4}))?$/.exec(t)) && mesPorNombre(r[1])) {
    return r[3] ? arma(+r[3], mesPorNombre(r[1]), +r[2]) : sinAnio(mesPorNombre(r[1]), +r[2]);
  }
  return mal;
}

// Dice si una columna trae día/mes o mes/día, y si algún renglón lo deja seguro
export function detectaOrdenDeFecha(textos) {
  let dma = 0, mda = 0, ambiguas = 0;
  for (const t of textos) {
    const r = /^(\d{1,2})[-/.](\d{1,2})[-/.](?:\d{4}|\d{2})(?!\d)/.exec(limpiaTexto(t));
    if (!r) continue;
    if (+r[1] > 12 && +r[2] <= 12) dma += 1; else if (+r[2] > 12 && +r[1] <= 12) mda += 1; else if (r[1] !== r[2]) ambiguas += 1;
  }
  return { orden: mda > dma ? 'mda' : 'dma', seguro: dma > 0 || mda > 0 || ambiguas === 0 };
}
