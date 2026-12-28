// Copia de la app «Precios y descuentos» de Anotado, igual a la que ya está probada. No se edita: si la persona quiere otra regla,
// lee «Si quiere otra regla» en REGLAS.md. Las pruebas están en ../pruebas/.
// Lo que usan por dentro varias piezas. Las pantallas no necesitan importar nada de aquí, salvo ErrorDeApp si quieren
// distinguir un error por su código.

// Todos los errores que una pantalla puede enseñar. `message` está escrito para la persona; `codigo`, para el programa.
export class ErrorDeApp extends Error {
  constructor(codigo, mensaje, causa) {
    super(mensaje, causa === undefined ? undefined : { cause: causa });
    this.name = 'ErrorDeApp';
    this.codigo = codigo;
  }
}

// Copia un valor y lo congela, aceptando solo lo que un archivo JSON devuelve idéntico. Lo que JSON cambiaría sin avisar
// (NaN, fechas, mapas, funciones) se rechaza aquí, antes de guardar, y dice en qué dato está.
export function limpia(valor, ruta = 'datos', hondura = 0) {
  if (hondura > 60) throw new ErrorDeApp('dato_invalido', `«${ruta}» trae demasiados niveles, uno dentro de otro.`);
  if (valor === null || typeof valor === 'string' || typeof valor === 'boolean') return valor;
  if (typeof valor === 'number') {
    if (!Number.isFinite(valor)) throw new ErrorDeApp('dato_invalido', `«${ruta}» no es un número válido.`);
    return valor === 0 ? 0 : valor;                                    // el cero negativo no sobrevive a JSON
  }
  if (Array.isArray(valor)) {
    return Object.freeze(Array.from(valor, (v, i) => limpia(v, `${ruta}[${i}]`, hondura + 1)));
  }
  if (typeof valor === 'object') {
    const p = Object.getPrototypeOf(valor);
    if (p === null || Object.getPrototypeOf(p) === null) {
      const copia = {};
      for (const [k, v] of Object.entries(valor)) {
        if (v === undefined) continue;                                 // un dato sin valor es lo mismo que no traerlo
        if (k === '__proto__') throw new ErrorDeApp('dato_invalido', `«${ruta}» trae un nombre de dato que no se puede usar.`);
        copia[k] = limpia(v, `${ruta}.${k}`, hondura + 1);
      }
      return Object.freeze(copia);
    }
  }
  const que = valor === undefined ? 'viene vacío' : `es de un tipo que no se puede guardar (${valor?.constructor?.name || typeof valor})`;
  throw new ErrorDeApp('dato_invalido', `«${ruta}» ${que}.`);
}

export function iguales(a, b) {
  if (a === b) return true;
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  const ka = Object.keys(a), kb = Object.keys(b);
  return ka.length === kb.length && ka.every((k) => Object.hasOwn(b, k) && iguales(a[k], b[k]));
}

// Identificador propio: 48 bits de tiempo, un contador y 62 bits al azar (UUID versión 7). Ordenarlos es ponerlos como se
// crearon, aunque nazcan mil en el mismo instante. No usa crypto.randomUUID porque no existe al probar por http en el teléfono.
let ultimo = 0, contador = 0;
export function nuevoId(ms = Date.now()) {
  if (ms > ultimo) { ultimo = ms; contador = 0; } else if (++contador > 0xfff) { ultimo += 1; contador = 0; }
  const azar = crypto.getRandomValues(new Uint8Array(8));
  azar[0] = (azar[0] & 0x3f) | 0x80;
  const t = ultimo.toString(16).padStart(12, '0'), z = Array.from(azar, (x) => x.toString(16).padStart(2, '0')).join('');
  return `${t.slice(0, 8)}-${t.slice(8)}-7${contador.toString(16).padStart(3, '0')}-${z.slice(0, 4)}-${z.slice(4)}`;
}

const TABLA_CRC = Array.from({ length: 256 }, (_, n) => {
  for (let k = 0; k < 8; k++) n = n & 1 ? (n >>> 1) ^ 0xedb88320 : n >>> 1;
  return n >>> 0;
});
// Huella de un texto (CRC-32), para saber si un archivo llegó como salió. Detecta daños, no protege contra nadie.
export function huella(texto) {
  let c = 0xffffffff;
  for (const b of new TextEncoder().encode(texto)) c = TABLA_CRC[(c ^ b) & 0xff] ^ (c >>> 8);
  return ((c ^ 0xffffffff) >>> 0).toString(16).padStart(8, '0');
}

export const sinAcentos = (t) => String(t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

// Redondea como se redondea a mano: 1.005 a dos decimales es 1.01
export function redondea(x, decimales = 0) {
  const f = 10 ** decimales, r = Math.round(Number((Math.abs(x) * f).toPrecision(15))) / f;
  return r === 0 ? 0 : Math.sign(x) * r;
}

// Suma sin arrastrar el error de los decimales (Neumaier) y redondea a centavos
export function sumaCentavos(numeros) {
  let s = 0, c = 0;
  for (const x of numeros) {
    const t = s + x;
    c += Math.abs(s) >= Math.abs(x) ? (s - t) + x : (x - t) + s;
    s = t;
  }
  return redondea(s + c, 2);
}

// Días de calendario como número entero, sin horas ni husos
export const numeroDeDia = (a, m, d) => Math.round(Date.UTC(a, m - 1, d) / 864e5);
export const diaDeNumero = (n) => {
  const f = new Date(n * 864e5);
  return { a: f.getUTCFullYear(), m: f.getUTCMonth() + 1, d: f.getUTCDate() };
};
export const existeFecha = (a, m, d) => {
  const f = new Date(Date.UTC(a, m - 1, d));
  return f.getUTCFullYear() === a && f.getUTCMonth() === m - 1 && f.getUTCDate() === d;
};
const dos = (n) => String(n).padStart(2, '0');
export const aIso = ({ a, m, d }) => `${String(a).padStart(4, '0')}-${dos(m)}-${dos(d)}`;

// Año, mes y día de un Date (en la hora del aparato) o de un texto «2026-12-22»
export function partesDe(fecha) {
  if (fecha instanceof Date && !Number.isNaN(fecha.getTime())) return { a: fecha.getFullYear(), m: fecha.getMonth() + 1, d: fecha.getDate() };
  const r = typeof fecha === 'string' && /^(\d{4})-(\d{2})-(\d{2})$/.exec(fecha);
  if (r && existeFecha(+r[1], +r[2], +r[3])) return { a: +r[1], m: +r[2], d: +r[3] };
  throw new ErrorDeApp('dato_invalido', `«${String(fecha)}» no es una fecha.`);
}
