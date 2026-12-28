// Qué puede salir en una orden mientras la persona no deje ver los nombres. Todas las órdenes del paquete preguntan aquí antes de escribir algo que venga de un archivo.
//
// No se buscan nombres para taparlos, porque siempre hay uno que no se reconoce. Es al revés: aquí está la lista de lo que sí sale.
//   Cifras y fechas · claves con número, como «101» o «SB03» · estados, monedas y unidades · los títulos de columna que dicen qué trae la columna
// Todo lo demás sale como «texto reservado», o como «columna 5» si es un título: descripciones, comentarios, líneas, marcas y lo que traiga una celda que dio error.
import { extname } from 'node:path';
import { COLUMNAS, ESTADOS, FLOJAS, LIGAS, REPORTE, TRATO } from './palabras.js';

export const RESERVADO = 'texto reservado';
export const plano = (s) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
const MES = '(?:ene(?:ro)?|feb(?:rero)?|mar(?:zo)?|mzo|abr(?:il)?|may(?:o)?|jun(?:io)?|jul(?:io)?|ago(?:sto)?|sept?(?:iembre)?|oct(?:ubre)?|nov(?:iembre)?|dic(?:iembre)?)\\.?', MONEDA = '(?:mxn|mxp|m\\.?\\s?n\\.?|usd|dlls?\\.?|pesos|d[oó]lares|eur)';
const FECHA = new RegExp(`^(?:\\d{1,4}[/.-]\\d{1,2}[/.-]\\d{1,4}|(?:\\d{1,2}[\\s/.-]*(?:de\\s+)?)?${MES}[\\s/.,-]*(?:del?\\s+)?(?:\\d{4}|\\d{2})|\\d{1,2}[\\s/.-]*(?:de\\s+)?${MES}|\\d{4}-\\d{1,2}|\\d{1,2}[/-]\\d{4})(?:[T ,]+\\d{1,2}:\\d{2}(?::\\d{2}(?:\\.\\d+)?)?\\s*(?:[ap]\\.?\\s?m\\.?|Z|[+-]\\d{2}:?\\d{2})?)?$`, 'i');
// Hasta nueve dígitos seguidos: con diez ya puede ser un teléfono. Uno más grande trae sus comas
const NUMERO = new RegExp(`^[-+(]*\\s*(?:${MONEDA}\\s*)?[-+]?\\$?\\s*[-+]?(?:\\d{1,3}(?:,\\d{3})+(?:\\.\\d+)?|\\d{1,3}(?:\\.\\d{3})+,\\d+|\\d{1,9}(?:[.,]\\d+)?|\\.\\d+)\\s*%?\\)?-?\\s*${MONEDA}?$`, 'i'), DE_EXCEL = /^#¡?(?:N\/[AD]|REF|VALOR|VALUE|DIV\/0|NOMBRE|NAME|NULO|NULL|N[UÚ]M)[!?]?$/i;
/** Una fecha, un número o un importe, y nada más. */
export const esDato = (x) => { const t = String(x ?? '').trim(); return FECHA.test(t) || NUMERO.test(t) || DE_EXCEL.test(t); };
const DE_PERSONA = /(?<!\p{L})(?:ana|eva|leo|luz|paz|sol|mar|gil|noe|rut|lia|ada|isa|teo|max|bea|fer|lis)(?!\p{L})/iu;
/** Un teléfono, aunque traiga guiones, puntos o espacios: 55-1234-5678. Lo que empieza con una fecha, como 2026-08-20-121, no lo es. */
export const esTelefono = (x) => { const t = String(x ?? '').trim(); return !/^(?:19|20)\d\d-[01]\d-[0-3]\d(?!\d)/.test(t) && !/^(?!52)\d{13,14}$/.test(t) && !esDato(t) && /\d{10}/.test(t.replace(/[\s()+./_-]/g, '')); };
/** «101», «C-047» o un código de barras es una clave y se puede enseñar. «HOTEL1», «Oro24», un RFC o un teléfono dicen quién es. */
export const esClave = (x) => { const t = String(x ?? '').trim(); return /^(?=.*\d)[\p{L}\d._/-]{1,14}$/u.test(t) && !/\p{L}{4}|\p{Lu}\p{Ll}/u.test(t) && !DE_PERSONA.test(t) && !/^[A-ZÑ&]{3,4}[ -]?\d{6}/i.test(t) && !esTelefono(t); };
export const esEstado = (x) => { const t = plano(x); return ESTADOS.has(t) || ESTADOS.has(t.replace(/\.$/, '')); };
/** «Total», «Subtotal», «Gran total general»: lo que dice el renglón de un total. */
export const esTotal = (x) => /^(?:gran |sub ?|sub-)?total(?:es)?(?: general)?:?$/.test(plano(x));
/** Lo que se enseña de una celda: ella misma, o que es reservada. de_nombres: la columna dice quién es alguien, y ahí solo se ve lo que no lleva letras. «3K» y «5 de Mayo» también son nombres de empresas. */
export const sale = (x, { de_nombres = false } = {}) => ((de_nombres ? esDato(x) && (DE_EXCEL.test(String(x).trim()) || !/\p{L}/u.test(x)) : esDato(x) || esClave(x) || esEstado(x)) ? String(x).trim() : RESERVADO);
/** ¿Estos valores son una misma serie de claves? «C001, C002, C003» sí; «3K, Oro24» no. */
export const sonSerie = (v) => { const x = [...new Set(v)].map((t) => /^(\p{Lu}{1,3}[-_./ ]?)\d{2,}$/u.exec(t)?.[1]); return x.length > 2 && x.every((y) => y !== undefined && y === x[0]); };

const palabras = (t) => plano(t).match(/[\p{L}\d]+/gu) ?? [], conNumero = (w) => w.replace(/^(\p{L}+)\d{1,4}$/u, '$1');
/** El título de una columna, si todas sus palabras son de título y alguna dice qué trae. Si no, «columna 5». */
export function titulo(x, i) {
  const t = String(x ?? '').trim(), w = palabras(t).filter((y) => !/^\d{1,4}$/.test(y)).map(conNumero), dicen = w.filter((y) => !LIGAS.has(y) && y.length > 1);
  if (t === '%' || (w.length > 1 && w.every((y) => y.length === 1) && COLUMNAS.has(w.join('')))) return t;                       // «P.U.»
  return t.length <= 60 && dicen.length && w.every((y) => y.length === 1 || LIGAS.has(y) || COLUMNAS.has(y)) && (w.length === 1 || dicen.some((y) => !FLOJAS.has(y))) ? t : `columna ${i + 1}`;
}
export const conTitulo = (x) => titulo(x, -1) !== 'columna 0';
const deReporte = (p) => /^(?:19|20)\d\d$/.test(p) || /^\d{1,2}$/.test(p) || esDato(p) || new RegExp(`^${MES}\\d{0,4}$`, 'i').test(p) || (/\p{L}/u.test(p) && p.split(/[/_-]/).filter(Boolean).every((y) => REPORTE.has(conNumero(plano(y))) || LIGAS.has(plano(y)) || /^\d{1,4}$/.test(y) || new RegExp(`^${MES}\\d{0,4}$`, 'i').test(y)));
const deReporteTodo = (t) => { const v = t.split(/[\s_,;:.()-]+/).filter(Boolean); return v.length > 0 && v.every(deReporte) && v.some((x) => /\p{L}/u.test(x) && !LIGAS.has(plano(x))); };
/** El nombre de una hoja o el de un archivo: sale completo si solo dice de qué reporte es. Si no, su número. */
export const nombreDeHoja = (x, i) => (deReporteTodo(String(x)) ? String(x) : `hoja ${i + 1}`);
export const nombreDeArchivo = (x, i) => { const e = extname(x); return deReporteTodo(x.slice(0, x.length - e.length)) ? x : `archivo ${i + 1}${e}`; };
/** De un renglón de arriba del reporte, solo lo que dice qué reporte es, de qué mes, en qué moneda y si lleva IVA: «LISTA DE PRECIOS MZO 2026 · texto reservado». */
export function delReporte(texto) {
  const v = String(texto ?? '').split(/\s+/).filter(Boolean), tramos = []; let va = [], sobra = false;
  const cierra = () => { while (va.length && LIGAS.has(plano(va.at(-1)).replace(/[^\p{L}]/gu, ''))) va.pop(); while (va.length && LIGAS.has(plano(va[0]))) va.shift(); if (va.some((x) => /\p{L}{2}/u.test(x))) tramos.push(va.join(' ').replace(/[,;:.|-]+$/, '')); else if (va.length) sobra = true; va = []; };
  for (const x of v) { const p = x.replace(/^[^\p{L}\d$]+|[^\p{L}\d%]+$/gu, ''); if (!p) continue; if (deReporte(p)) va.push(x); else { cierra(); sobra = true; } if (/[;|]$/.test(x)) cierra(); }
  cierra(); return [...tramos, ...(sobra || !tramos.length ? [RESERVADO] : [])].join(' · ');
}

const TAPADO = '[…]', MESES_Y_NOMBRES = new Set(['abril', 'julio', 'junio', 'mayo']);
/** Lo que alguien escribió a mano sobre un trato: sus cifras, sus fechas y las palabras con que se dice un trato. Lo demás sale como […].
 *  conocidos: [[palabras, qué pone]], para los nombres completos de su lista y las líneas: «18% en Línea 2». Van primero, porque «La Compra» también son palabras de trato. */
export function trato(texto, conocidos = []) {
  const t = String(texto ?? ''), P = [...t.matchAll(/(?:\$\s?)?\d[\d,.]*\d%?(?![\p{L}])|(?:\$\s?)?\d%?(?![\p{L}\d])|[\p{L}\d]+(?:[-/.][\p{L}\d]+)*/gu)].map((m) => ({ o: m[0], p: plano(m[0]), i: m.index, f: m.index + m[0].length })), letras = t.replace(/[^\p{L}]/gu, ''), grita = letras.length > 6 && letras.replace(/[^\p{Lu}]/gu, '').length > letras.length / 2, pone = P.map(() => TAPADO), listo = new Set();
  for (let i = 0; i < P.length; i += 1) { const c = conocidos.find(([w]) => w.every((x, k) => P[i + k]?.p === x)); if (c) { pone[i] = c[1]; for (let k = 0; k < c[0].length; k += 1) { listo.add(i + k); if (k) pone[i + k] = null; } i += c[0].length - 1; } }
  const digitos = (x) => (/^\d+$/.test(x?.o ?? '') ? x.o.length : 0);
  P.forEach((x, i) => {
    if (listo.has(i)) return; const empieza = /(?:^|[.!?¿¡:;«"(\n])\s*$/u.test(t.slice(0, x.i));
    // Varios números seguidos son un teléfono
    if (/^[$\d]/.test(x.o) && !/\p{L}/u.test(x.o)) { if (digitos(x) + Math.max(digitos(P[i - 1]) + digitos(P[i - 2]) + digitos(P[i - 3]), digitos(P[i - 1]) + digitos(P[i + 1]), digitos(P[i + 1]) + digitos(P[i + 2]) + digitos(P[i + 3])) < 7 && (/[$%]/.test(x.o) || esDato(x.o))) pone[i] = x.o; }
    else if (esDato(x.o) || esClave(x.o)) pone[i] = x.o;
    else if (TRATO.has(x.p) && (grita || empieza || !/^\p{Lu}/u.test(x.o)) && !(MESES_Y_NOMBRES.has(x.p) && !/^(?:en|de|del|a|al|y|o|hasta|desde|para|por|\d.*)$/.test(P[i - 1]?.p ?? ''))) pone[i] = x.o;
  });
  let s = '', va = 0; P.forEach((x, i) => { s += pone[i] === null ? '' : t.slice(va, x.i).replace(/[^\s.,;:()¿?¡!«»"%$+=/-]/gu, '') + pone[i]; va = x.f; }); s = `${s}${t.slice(va).replace(/[^\s.,;:()¿?¡!«»"%-]/gu, '')}`.replace(/\[…\](?:[\s,./&-]*\[…\])+/g, TAPADO).replace(/\s+/g, ' ').trim();
  return P.some((x, i) => pone[i] !== null && pone[i] !== TAPADO && !LIGAS.has(x.p)) ? s : RESERVADO;
}
