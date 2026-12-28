#!/usr/bin/env node
// Lee los archivos que salen de un sistema: Excel (.xlsx) y texto separado (.csv, .tsv, .txt). No instala nada ni toca los archivos.
//
//   node precios/herramientas/lee.mjs                                          la lista de los archivos de entrada/, con su número. No abre ninguno
//   node precios/herramientas/lee.mjs entrada/ventas.xlsx 3                    qué trae cada uno: hojas, columnas y ejemplos. Se piden por su nombre o por su número
//   node precios/herramientas/lee.mjs entrada/ventas.xlsx --hoja Enero         una hoja, por su nombre o por su número
//   node precios/herramientas/lee.mjs entrada/cuaderno.xlsx --renglones 5-60   los renglones, para leer un cuaderno de descuentos
//
// Mientras la persona no deje ver los nombres, de cada columna enseña solo lo que está en la lista de ensena.mjs: fechas, cifras, claves con número, estados, monedas y
// unidades. Lo demás sale como «texto reservado»: nombres, descripciones, líneas, marcas y comentarios. Un título que no dice qué trae la columna sale como «columna 5»,
// y esa columna se pide por su número. Con --renglones, de un comentario se ven las cifras, las fechas y las palabras de un trato, y un cliente que ya está en
// datos/empresa.json sale como «Cliente 14».
//
// Desde tu programa:
//   import { lee, clave } from './precios/herramientas/lee.mjs';
//   const { renglones, reporte } = lee('entrada/ventas.xlsx', { columnas: { fecha: 'Fecha', cliente: 'Cve. cliente', 'vendedor?': 'Agente', cantidad: 'Cant.', importe: 'Importe' } });
//
//   columnas      { como la quieres llamar: 'como se llama en el archivo' }, o su número: { importe: 7 }. Con «?» al final, puede venir vacía.
//                 También acepta { de: 'Cant.', tipo: 'numero' }. Los tipos son texto, numero, monto y fecha; si no lo dices, sale del nombre
//   hoja          el nombre de la hoja o su número, si el libro trae varias
//   encabezado    el número de renglón donde están los nombres de las columnas, si no lo encuentra solo
//   hereda        ['cliente']  las columnas que el reporte escribe solo en el primer renglón de cada grupo
//   decide        { 4: 'total' } o { 4: 'dato' }, con el número del renglón, cuando el reporte pregunta si es un total y la persona ya contestó
//
// `renglones` trae las fechas como '2026-11-30', los montos como número y las claves como texto. `reporte` dice cuántos leyó, cuáles se
// saltó y por qué, y si la suma cuadra con el total que trae el propio archivo. Léelo siempre: un renglón saltado es una venta que falta.
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { basename, extname, join } from 'node:path';
import { inflateRawSync } from 'node:zlib';
import { armaRenglones, eligeCampos, leeTabla, proponeColumnas, textoDe } from '../motor/cargar.js';
import { leeFecha, leeMonto, numero } from '../motor/formato.js';
import { sinAcentos } from '../motor/comun.js';
import { RESERVADO, conTitulo, delReporte, esClave, esDato, esEstado, esTotal, nombreDeArchivo, nombreDeHoja, plano, sale, sonSerie, titulo, trato } from './ensena.mjs';
import { corre, dilo, falla, masParecido, nombresDeAhora, seCorrio, veNombres } from './nombres.mjs';
import { TRATO } from './palabras.js';

/** Una clave como la escribe cada archivo, dejada igual en todos: «00123», 123 y «123.0» son la misma; « ab-12 » es «AB-12». */
export const clave = (x) => { const t = String(x ?? '').trim().replace(/\s+/g, ' ').toUpperCase(); return /^\d+(\.0+)?$/.test(t) ? t.replace(/\.0+$/, '').replace(/^0+(?=\d)/, '') : t; };

// ------------------------------------------------------------------ Excel: un .xlsx es un zip con hojas en XML
function abreZip(b, nombre) {
  let fin = b.length - 22;
  while (fin >= 0 && b.readUInt32LE(fin) !== 0x06054b50) fin -= 1;
  if (fin < 0) falla(`«${nombre}» está dañado o incompleto. Ábrelo en Excel y guárdalo de nuevo.`);
  const partes = new Map(); let p = b.readUInt32LE(fin + 16);
  for (let i = b.readUInt16LE(fin + 10); i > 0; i -= 1) {
    const metodo = b.readUInt16LE(p + 10), mide = b.readUInt32LE(p + 20), n = b.readUInt16LE(p + 28), extra = b.readUInt16LE(p + 30), nota = b.readUInt16LE(p + 32), donde = b.readUInt32LE(p + 42);
    partes.set(b.toString('utf8', p + 46, p + 46 + n), { metodo, mide, donde }); p += 46 + n + extra + nota;
  }
  return { tiene: (x) => partes.has(x), texto(x) {
    const e = partes.get(x); if (!e) return '';
    const inicio = e.donde + 30 + b.readUInt16LE(e.donde + 26) + b.readUInt16LE(e.donde + 28), crudo = b.subarray(inicio, inicio + e.mide);
    return (e.metodo === 0 ? crudo : inflateRawSync(crudo)).toString('utf8');
  } };
}
const ENTIDADES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const deXml = (t) => t.replace(/&(#x?[\da-f]+|\w+);/gi, (todo, e) => (e[0] === '#' ? String.fromCodePoint(/^#x/i.test(e) ? parseInt(e.slice(2), 16) : +e.slice(1)) : ENTIDADES[e] ?? todo)).replace(/_x000D_/g, '');
const atributo = (t, k) => { const r = new RegExp(`(?:^|\\s)${k}="([^"]*)"`).exec(t); return r ? deXml(r[1]) : null; };
const textoRico = (t) => [...t.replace(/<rPh\b[\s\S]*?<\/rPh>/g, '').matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map((x) => deXml(x[1])).join('');
/** ¿El formato de la celda es de fecha? Los números 14 a 22 y 45 a 47 lo son siempre; los propios se reconocen por sus letras. */
const esFecha = (id, codigo) => (id >= 14 && id <= 22) || (id >= 45 && id <= 47) || (codigo !== undefined && /[dy]|m{3}/i.test(codigo.replace(/"[^"]*"|\\.|\[[^\]]*\]|_.|\*./g, '')));

function abreExcel(b, nombre) {
  const z = abreZip(b, nombre), libro = z.texto('xl/workbook.xml');
  if (!libro) falla(`«${nombre}» no es un libro de Excel .xlsx. Ábrelo y guárdalo como «Libro de Excel (.xlsx)».`);
  const rutas = new Map([...z.texto('xl/_rels/workbook.xml.rels').matchAll(/<Relationship\b([^>]*)>/g)].map(([, a]) => [atributo(a, 'Id'), atributo(a, 'Target').replace(/^\/?(xl\/)?/, 'xl/')]));
  const comunes = [...z.texto('xl/sharedStrings.xml').matchAll(/<si>([\s\S]*?)<\/si>|<si\/>/g)].map((x) => textoRico(x[1] ?? ''));
  const estilos = z.texto('xl/styles.xml'), codigos = new Map([...estilos.matchAll(/<numFmt\b([^>]*)>/g)].map(([, a]) => [+atributo(a, 'numFmtId'), atributo(a, 'formatCode')]));
  const fechas = [...(/<cellXfs\b[\s\S]*?<\/cellXfs>/.exec(estilos)?.[0] ?? '').matchAll(/<xf\b([^>]*)>/g)].map(([, a]) => { const id = +(atributo(a, 'numFmtId') ?? 0); return esFecha(id, codigos.get(id)); });
  const desde1904 = /<workbookPr\b[^>]*date1904="(1|true)"/.test(libro);
  return [...libro.matchAll(/<sheet\b([^>]*)>/g)].map(([, a]) => ({ nombre: atributo(a, 'name'), oculta: /hidden/i.test(atributo(a, 'state') ?? ''), ruta: rutas.get(atributo(a, 'r:id')) })).filter((h) => z.tiene(h.ruta)).map((h) => ({ ...h, tabla: () => hojaDe(z.texto(h.ruta), comunes, fechas, desde1904) }));
}
const columnaDe = (ref) => [...ref.replace(/\d+/g, '')].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1;
function hojaDe(xml, comunes, fechas, desde1904) {
  const filas = [], vacios = []; let va = 0;
  for (const [, atr, dentro = ''] of xml.matchAll(/<row\b([^>]*?)(?:\/>|>([\s\S]*?)<\/row>)/g)) {
    const renglon = +(atributo(atr, 'r') ?? va + 1), celdas = []; va = renglon; let k = -1;
    for (const [, a, c = ''] of dentro.matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const ref = atributo(a, 'r'), tipo = atributo(a, 't'), v = /<v(?:\s[^>]*)?>([\s\S]*?)<\/v>/.exec(c)?.[1]; k = ref ? columnaDe(ref) : k + 1;
      let t = tipo === 's' ? comunes[+v] ?? '' : tipo === 'inlineStr' ? textoRico(c) : v === undefined ? '' : deXml(v);
      if (t !== '' && (tipo === null || tipo === 'n')) {
        const x = Number(t);
        if (fechas[+(atributo(a, 's') ?? 0)] && x >= 1 && x < 2958466) t = new Date(Date.UTC(1899, 11, 30) + (Math.floor(x) + (desde1904 ? 1462 : 0)) * 864e5).toISOString().slice(0, 10);
        else t = String(Number(x.toPrecision(15)));                            // 123.45000000000002 es 123.45
      }
      while (celdas.length < k) celdas.push('');
      celdas[k] = t.replace(/[\s\u00a0]+/g, ' ').trim();
    }
    if (celdas.some((c) => c !== '')) filas.push({ renglon, celdas }); else vacios.push(renglon);
  }
  return { separador: null, columnas: filas.reduce((n, f) => Math.max(n, f.celdas.length), 0), filas, vacios, avisos: [], total: filas.length + vacios.length };
}

// ------------------------------------------------------------------ abrir y leer
/** Las hojas de un archivo: [{ nombre, oculta, tabla() }]. Un archivo de texto tiene una sola. nombre: cómo se le dice al archivo si algo falla. */
export function hojasDe(ruta, nombre = basename(ruta)) {
  const b = readFileSync(ruta), firma = b.subarray(0, 4).toString('hex');
  if (!b.length) falla(`«${nombre}» viene vacío.`);
  if (firma === 'd0cf11e0') falla(`«${nombre}» es un Excel antiguo (.xls) o tiene contraseña. Ábrelo y guárdalo como «Libro de Excel (.xlsx)», sin contraseña.`);
  if (firma === '25504446') falla(`«${nombre}» es un PDF. Pide el mismo reporte en Excel o en CSV: de un PDF se pierden columnas sin que se note.`);
  if (firma === '504b0304') return abreExcel(b, nombre);
  const texto = textoDe(b);
  if (/^\s*(<!doctype html|<html|<table|<meta|<style)/i.test(texto.slice(0, 300))) falla(`«${nombre}» es una página web con nombre de Excel. Ábrelo en Excel y guárdalo como «Libro de Excel (.xlsx)».`);
  return [{ nombre, unica: true, oculta: false, tabla: () => leeTabla(texto) }];
}
function hojaPedida(ruta, hoja) {
  const hojas = hojasDe(ruta), igual = (a, b) => sinAcentos(a).trim() === sinAcentos(b).trim(), ve = veNombres(), cuales = (v) => v.map((h) => { const i = hojas.indexOf(h), n = ve || h.unica ? h.nombre : nombreDeHoja(h.nombre, i); return n === `hoja ${i + 1}` ? `la ${i + 1}` : `${i + 1}, ${n}`; }).join('; ');
  if (hoja !== undefined) return hojas.find((h) => igual(h.nombre, String(hoja))) ?? hojas[Number(hoja) - 1] ?? falla(`«${basename(ruta)}» no tiene la hoja «${hoja}». Tiene: ${cuales(hojas)}.`);
  const con = hojas.filter((h) => !h.oculta);
  if (con.length > 1) falla(`«${basename(ruta)}» tiene ${con.length} hojas: ${cuales(con)}. Di cuál con { hoja: 1 }, por su número o su nombre, o léelas todas y junta sus renglones.`);
  return con[0] ?? hojas[0];
}

const TIPO = { fecha: 'fecha', vence: 'fecha', desde: 'fecha', hasta: 'fecha', cantidad: 'numero', plazo: 'numero', meses: 'numero', volumen: 'numero', volumen_prometido: 'numero', importe: 'monto', precio: 'monto', lista: 'monto', costo: 'monto', minimo: 'monto', monto: 'monto', flete: 'monto', bonificacion: 'monto', notas: 'monto', vencido: 'monto', saldo: 'monto', total: 'monto' };
const reloj = { get hoy() { return new Date().toISOString().slice(0, 10); }, fecha: (x) => x, dia: (x) => x };

export function lee(ruta, { columnas, hoja, encabezado, hereda = [], decide = {} } = {}) {
  if (!columnas) falla('Di qué columnas quieres: lee(ruta, { columnas: { fecha: "Fecha", … } }).');
  const tabla = hojaPedida(ruta, hoja).tabla(), pedidas = Object.entries(columnas).map(([k, x]) => { const c = typeof x === 'object' ? x : { de: x }, nombre = k.replace(/\?$/, ''), numero_ = Number.isInteger(c.de) ? c.de - 1 : null; return { nombre, numero: numero_, de: numero_ === null ? c.de : `columna ${c.de}`, tipo: c.tipo ?? TIPO[nombre] ?? 'texto', obligatorio: !k.endsWith('?') }; });
  const campos = eligeCampos(Object.fromEntries(pedidas.map((c) => [c.nombre, { nombre: c.de, tipo: c.tipo, obligatorio: c.obligatorio, sinonimos: [c.de], suma: ['importe', 'monto', 'cantidad', 'total', 'saldo', 'vencido'].includes(c.nombre) }])));
  const igual = (a, b) => sinAcentos(a).replace(/\s+/g, ' ').trim() === sinAcentos(b).replace(/\s+/g, ' ').trim(), cuantas = (f) => pedidas.filter((c) => c.numero === null && f.celdas.some((x) => igual(x, c.de))).length, ve = veNombres(), E = ve ? (x) => x : titulo, suyas = new Set(pedidas.map((c) => c.de));
  // Lo que el lector copia de una celda en un aviso, un motivo o un total pasa por la misma lista
  const ensena = ve ? undefined : (texto, campo) => (esTotal(texto) ? texto : campo === 'titulo' ? (suyas.has(texto) || conTitulo(texto) ? texto : RESERVADO) : !campo ? RESERVADO : sale(texto, { de_nombres: DE_ALGUIEN.test(campo) }));
  // El encabezado es el renglón donde están los nombres que pediste
  const arriba = tabla.filas.slice(0, 60), propuesto = () => { const e = proponeColumnas(tabla, eligeCampos({})).encabezado; return e && tabla.filas.find((f) => f.renglon === e.renglon); }, fila = encabezado !== undefined ? tabla.filas.find((f) => f.renglon === encabezado) : arriba.reduce((m, f) => (cuantas(f) > (m ? cuantas(m) : 0) ? f : m), null) ?? (pedidas.some((c) => c.numero !== null) ? propuesto() : null);
  if (!fila) falla(`No encuentro los nombres de las columnas en «${basename(ruta)}». Corre lee.mjs con ese archivo para ver cómo se llaman.`);
  const indice = {}, repetidas = [];
  for (const c of pedidas) { if (c.numero !== null) { indice[c.nombre] = c.numero >= 0 && c.numero < Math.max(tabla.columnas, fila.celdas.length) ? c.numero : null; continue; } const donde = fila.celdas.flatMap((x, i) => (igual(x, c.de) ? [i] : [])); if (donde.length > 1) repetidas.push(c.de); indice[c.nombre] = donde[0] ?? null; }
  const faltan = pedidas.filter((c) => indice[c.nombre] === null);
  if (faltan.length) falla(`En «${basename(ruta)}», renglón ${fila.renglon}, no está la columna ${faltan.map((c) => `«${c.de}»`).join(', ')}. Están: ${fila.celdas.map((x, i) => (x ? `${i + 1}, ${E(x, i)}` : null)).filter(Boolean).join(' · ')}.`);
  const reporte = armaRenglones(tabla, { columnas: indice, encabezado: fila }, campos, { reloj, heredar: hereda, decide, ...(ensena && { ensena }) });
  if (repetidas.length) reporte.avisos.push({ renglon: fila.renglon, motivo: `hay más de una columna que se llama ${repetidas.map((x) => `«${x}»`).join(', ')}; tomé la primera` });
  // Una columna opcional que no se entiende queda vacía. Sin este aviso, unas notas leídas como monto se perderían calladas
  const trae = new Map(tabla.filas.map((f) => [f.renglon, f.celdas]));
  for (const c of pedidas.filter((x) => !x.obligatorio && x.tipo !== 'texto')) { const n = reporte.renglones.filter((r) => r.datos[c.nombre] === null && String(trae.get(r.renglon)?.[indice[c.nombre]] ?? '').trim()).length; if (n) reporte.avisos.unshift({ motivo: `no entendí lo que dice «${c.de}» en ${n === 1 ? 'un renglón' : `${n} renglones`} y lo dejé vacío: esperaba ${{ fecha: 'una fecha', numero: 'un número', monto: 'un monto' }[c.tipo]}. Si es texto, pídelo así: ${c.nombre}: { de: ${c.numero === null ? `'${c.de}'` : c.numero + 1}, tipo: 'texto' }` }); }
  return { renglones: reporte.renglones.map((r) => ({ ...r.datos, _renglon: r.renglon })), reporte };
}
/** El reporte en pocos renglones, para enseñarlo o revisarlo. */
export function dimeReporte(nombre, r) {
  // Si el lector ya dice qué dejó fuera, aquí no se repite
  const de_total = r.fuera === undefined ? r.saltados.filter((x) => x.codigo === 'total').map((x) => numero(x.renglon)) : [], otros = de_total.length - 5, mal = r.saltados.filter((x) => x.codigo !== 'total' && x.codigo !== 'encabezado'), t = [`${nombre}: ${de_total.length ? r.frase.replace(' No me salté ninguno.', '') : r.frase}`];
  // Contra el total general del archivo. La primera columna que se suma la dice el lector; de las demás se dice solo si no cuadran
  if (r.cuadre) t.push(`  ${r.cuadre}`);
  for (const [k, c] of Object.entries(r.control).slice(r.cuadre ? 1 : 0)) if (!c.cuadra) t.push(`  La suma de ${k} da ${numero(c.leido, 2)} y el total general dice ${numero(c.archivo, 2)}: ${c.archivo > c.leido ? 'faltan' : 'hay de más'} ${numero(Math.abs(c.diferencia), 2)} por explicar.`);
  if (de_total.length) t.push(`  Dejé fuera ${de_total.length === 1 ? `el renglón ${de_total[0]}, porque lo tomé como un total. Si es una venta, revísalo.` : `${numero(de_total.length)} renglones, porque los tomé como totales: ${otros > 0 ? `${de_total.slice(0, 5).join(', ')} y otros ${numero(otros)}` : `${de_total.slice(0, -1).join(', ')} y ${de_total.at(-1)}`}. Si alguno es una venta, revísalo.`}`);
  for (const x of mal.slice(0, 5)) t.push(`  Me salté el renglón ${x.renglon}: ${x.motivo}.${x.texto ? ` ${x.texto}` : ''}`);
  if (mal.length > 5) t.push(`  Y otros ${mal.length - 5}.`);
  for (const x of r.avisos.slice(0, 5)) t.push(`  ${x.renglon ? `Renglón ${x.renglon}: ` : ''}${x.motivo}`);
  const [d] = r.dudosos ?? []; if (d) t.push(`  Cuando la persona te diga qué es, no hace falta borrarlo: agrega decide: { ${d.renglon}: 'total' } o decide: { ${d.renglon}: 'dato' }.`);
  if (r.sugiere_heredar) t.push(`  A muchos renglones les falta ${r.sugiere_heredar}: si el reporte lo escribe solo en el primero de cada grupo, agrega hereda: ['${r.sugiere_heredar}'].`);
  return t.join('\n');
}

// ------------------------------------------------------------------ desde la terminal: qué trae cada archivo
const LEE = ['.xlsx', '.xlsm', '.xls', '.csv', '.tsv', '.txt'];
const parece = (v) => { const x = v.filter((t) => t !== ''); if (!x.length) return 'vacía'; const parte = (f) => x.filter(f).length / x.length; return parte((t) => /[/-]|\d{4,5}$/.test(t) && !/^\d+(\.\d+)?$/.test(t) && leeFecha(t).ok) > 0.8 ? 'fecha' : parte((t) => leeMonto(t).ok) > 0.8 ? 'número' : 'texto'; };
/** De qué es una columna, por su título. En una de contacto no se ve nada; en una de nombres, solo números; en una de claves de alguien, sus claves; en una escrita a mano, lo que trato() deja. */
const DE_CONTACTO = /\b(tel|telefono|celular|cel|movil|rfc|curp|clabe|tarjeta|correo|email|mail|direccion|domicilio|calle|colonia)\b/, DE_ALGUIEN = /\b(clientes?|ctes?|razon|social|nombres?|nom|contacto|vendedor(?:es)?|vend|agentes?|ejecutivo|asesor|comprador|usuario|capturo|elaboro|autorizo?a?|solicito|encargado|responsable|gerente|destinatario|receptor|proveedor(?:es)?|quien|empresa|negocio|comercio|tienda|titular|consignatario)\b/, DE_CLAVE = /\b(clave|cve|codigo|cod|id|numero|num|no|nro|cuenta|cta)\b/, CON_NOMBRE = /\b(razon|social|nombres?|nom)\b/;
const A_MANO = /\b(observacion|observaciones|obs|comentarios?|notas?|acuerdo|trato|condicion|condiciones|motivo|detalle|referencia|ref|concepto|promete|prometio|ofrece|ofrecio|pide|pidio|respuestas?|contestacion|contestamos|contesto|dije|dijo|dijimos|resultado|resolucion|decision|quedo|quedamos|traia|tenia|se dio|le dimos|(?:se|le) autoriz[oa]|hasta|cuanto|cuando)\b/;
const deQueEs = (encabezado, es, llenos) => { const h = plano(encabezado).replace(/[^\p{L}\d]+/gu, ' ').trim(); return DE_CONTACTO.test(h) || llenos.filter((x) => /^(?:521?)?\d{10}$/.test(x.replace(/[\s()+./_-]/g, ''))).length > llenos.length / 2 ? 'contacto' : A_MANO.test(h) && es === 'texto' ? 'a_mano' : !DE_ALGUIEN.test(h) ? null : (DE_CLAVE.test(h) && !CON_NOMBRE.test(h)) || sonSerie(llenos) ? 'claves' : 'nombres'; };
const POR_QUE = { contacto: 'Trae nombres o datos de contacto: no enseño ejemplos.', nombres: 'Trae nombres o datos de contacto: no enseño ejemplos.', a_mano: 'Es texto escrito a mano: míralo con --renglones, que deja ver sus cifras y sus fechas.' }, SIN_VER = 'Texto reservado: pregúntale a la persona qué trae.';
const CASI_TELEFONO = (x) => /^\d[\d\s()./_-]{6,}$/.test(x) && !esDato(x);                  // en un comentario, «5555-0101» también es un teléfono
const seVe = (N, c, x) => (N.ve ? x : c.que === 'contacto' || N.esNombre(x) || (c.que === 'a_mano' && CASI_TELEFONO(x)) ? RESERVADO : sale(x, { de_nombres: c.que === 'nombres' }));
/** Una hoja, con lo que es cada columna. */
function mira(h, N) {
  const tabla = h.tabla(), p = proponeColumnas(tabla, eligeCampos({})), cuerpo = tabla.filas.filter((f) => !p.encabezado || f.renglon > p.encabezado.renglon), nombres = p.encabezado?.celdas ?? [];
  const columnas = Array.from({ length: Math.min(60, Math.max(nombres.length, tabla.columnas)) }, (_, i) => { const v = cuerpo.map((f) => f.celdas[i] ?? ''), llenos = v.filter((x) => x !== ''), nombre = nombres[i] ?? '', es = parece(v.slice(0, 3000)); return { i, nombre, titulo: N.ve ? nombre || `columna ${i + 1}` : titulo(nombre, i), llenos, vacias: v.length - llenos.length, es, que: deQueEs(nombre, es, llenos.slice(0, 3000)) }; }).filter((c) => c.llenos.length || c.nombre);
  return { cuerpo, p, columnas };
}
const hojasPedidas = (ruta, hoja, dice) => { const v = hojasDe(ruta, dice).map((h, i) => ({ ...h, i })); return hoja === undefined ? v : v.filter((h) => h.nombre === hoja || String(h.i + 1) === String(hoja)); };
const cualHoja = (h, N, dice) => { const n = N.ve ? h.nombre : nombreDeHoja(h.nombre, h.i); return `${dice}${h.unica ? '' : `, ${n === `hoja ${h.i + 1}` ? n : `hoja «${n}»`}${h.oculta ? ' (oculta)' : ''}`}`; };
export function describe(ruta, { hoja, solo_la_primera = false, N = nombresDeAhora(), dice = basename(ruta) } = {}) {
  const t = []; let reservo = false;
  for (const h of hojasPedidas(ruta, hoja, dice)) {
    const { cuerpo, p, columnas } = mira(h, N);
    t.push(`\n${cualHoja(h, N, dice)}: ${numero(cuerpo.length)} renglones${p.encabezado ? `, con los nombres de las columnas en el renglón ${p.encabezado.renglon}` : '; no encontré los nombres de las columnas'}`);
    for (const a of p.arriba.slice(0, 6)) t.push(`  arriba, renglón ${a.renglon}: ${N.ve ? a.texto : delReporte(a.texto)}`);
    for (const c of columnas) {
      const distintos = [...new Set(c.llenos)], ven = [...new Set(distintos.map((x) => seVe(N, c, x)))].filter((x) => x !== RESERVADO), no = distintos.filter((x) => seVe(N, c, x) === RESERVADO).length; if (no) reservo = true;
      t.push(`  ${c.i + 1}. ${c.nombre ? c.titulo : '(sin nombre)'}: ${c.es}${c.vacias ? `, ${numero(c.vacias)} vacías` : ''}, ${numero(distintos.length)} distintas. ${!distintos.length ? '' : !ven.length || (c.que === 'a_mano' && no) ? POR_QUE[c.que] ?? SIN_VER : `${ven.slice(0, 3).join(' | ')}${no ? ` | y ${no === 1 ? 'una' : numero(no)} con texto reservado` : ''}`}`.trimEnd());
    }
    const u = cuerpo.at(-1); if (u) { const v = u.celdas.map((x, i) => [x, columnas.find((c) => c.i === i)]).filter(([x, c]) => x && c).map(([x, c]) => (esTotal(x) ? x : seVe(N, c, x))), ven = v.filter((x) => x !== RESERVADO); t.push(`  último renglón (${u.renglon}): ${[...ven, ...(ven.length < v.length ? [RESERVADO] : [])].join(' · ').slice(0, 160)}`); }
    if (solo_la_primera) break;
  }
  if (reservo) t.push('\n«Texto reservado» es lo que no enseño mientras la persona no deje ver los nombres.');
  return t.join('\n');
}
/** Los renglones de una hoja, sin nombres. Sirve para leer el cuaderno de descuentos. van: '5-60', los renglones del archivo; si no, los primeros 40. */
export function renglones(ruta, { hoja, van = '', N = nombresDeAhora(), dice = basename(ruta) } = {}) {
  const t = [], [a, b] = /^(\d+)(?:-(\d+))?$/.exec(van)?.slice(1).map((x) => (x ? Number(x) : undefined)) ?? [], gente = (que) => N.lista[que].map((x) => ({ id: x.n, nombre: x.nombre, clave: x.id }));
  // Quién es: por su clave o porque se parece a uno solo de los que ya están en los datos. Si no, su clave o nada
  const quien = (que, c, x) => { const v = gente(que), porClave = v.find((y) => clave(y.clave) === clave(x)); if (porClave && seVe(N, c, x) !== RESERVADO) return x; const m = porClave ? { id: porClave.id } : masParecido(x, v); return m.id ? `${que} ${m.id}` : seVe(N, c, x); };
  for (const h of hojasPedidas(ruta, hoja, dice)) {
    const { cuerpo, columnas } = mira(h, N), salen = a === undefined ? cuerpo.slice(0, 40) : cuerpo.filter((f) => f.renglon >= a && f.renglon <= (b ?? a)), que = (c) => { const x = plano(c.nombre); return !['nombres', 'claves'].includes(c.que) ? null : /vend|agent|asesor|ejecutiv/.test(x) ? 'Vendedor' : /client|cte|razon|nombre|quien/.test(x) ? 'Cliente' : null; };
    // Un nombre hecho de palabras de trato, como «La Compra», o con números, como «3K», se reconoce porque está en su lista o en la columna de clientes de esta misma hoja
    const conocidos = N.ve ? [] : [...N.conocidos(), ...[...new Set(columnas.filter((c) => c.que === 'nombres').flatMap((c) => c.llenos.slice(0, 3000)))].filter((x) => /\p{L}/u.test(x) && (x.length > 2 || /\d/.test(x)) && !esEstado(x)).map((x) => plano(x).match(/[\p{L}\d]+/gu) ?? []).filter((w) => w.length && w.every((y) => TRATO.has(y) || /\d/.test(y))).map((w) => [w, '[…]'])];
    const dice_ = (c, x) => (N.ve ? x : que(c) ? quien(que(c), c, x) : c.que === 'a_mano' && seVe(N, c, x) === RESERVADO ? trato(x, conocidos) : seVe(N, c, x));
    t.push(`\n${cualHoja(h, N, dice)}: ${numero(salen.length)} de ${numero(cuerpo.length)} renglones`);
    for (const f of salen) t.push(`  ${f.renglon}. ${columnas.filter((c) => f.celdas[c.i]).map((c) => `${c.titulo}: ${dice_(c, f.celdas[c.i])}`).join(' | ')}`);
  }
  return t.join('\n');
}

if (seCorrio(import.meta.url)) await corre(() => {
  const a = process.argv.slice(2), saca = (k) => { const i = a.indexOf(k); return i >= 0 ? a.splice(i, 2)[1] ?? '' : undefined; }, hoja = saca('--hoja'), i = a.indexOf('--renglones'), van = i < 0 ? undefined : /^\d+(-\d+)?$/.test(a[i + 1] ?? '') ? a.splice(i, 2)[1] : (a.splice(i, 1), '');
  const N = nombresDeAhora(), hay = existsSync('entrada') ? readdirSync('entrada', { withFileTypes: true }).filter((x) => x.isFile() && !/^[.~]/.test(x.name)).map((x) => x.name).sort() : [];
  // El nombre de un archivo también puede ser el de un cliente: «Precios Hotel Tal.xlsx». Si dice algo más que de qué reporte es, sale como «archivo 1.xlsx» y se pide por su número
  const comoSale = (x) => (N.ve ? x : nombreDeArchivo(x, hay.indexOf(x)));
  if (!a.length) {
    if (!hay.length) { console.log('No hay archivos en entrada/. Pídele a la persona que ponga ahí los suyos, o di cuál: node precios/herramientas/lee.mjs archivo.xlsx'); process.exitCode = 1; return; }
    console.log([`En entrada/ hay ${hay.length === 1 ? 'un archivo' : `${hay.length} archivos`}. Todavía no abro ninguno:`, ...hay.map((x, i) => `  ${i + 1}. ${comoSale(x)}, ${numero(Math.max(1, Math.round(statSync(join('entrada', x)).size / 1024)))} KB${LEE.includes(extname(x).toLowerCase()) ? '' : '. No sé leer este tipo: pide el mismo reporte en Excel o en CSV'}`), ...(hay.some((x) => comoSale(x) !== x) ? ['Al que sale como «archivo 1» no le digo su nombre, porque puede traer el de alguien. Pídele a la persona que le ponga otro, como «ventas 2026.xlsx»: así lo puedes escribir en prepara_datos.mjs.'] : []), 'Di cuáles, por su nombre o por su número, y deja fuera los que la persona no quiera abrir: node precios/herramientas/lee.mjs 1 3'].join('\n')); return;
  }
  for (const x of a) {
    const suyo = existsSync(x) ? undefined : hay.includes(x) ? x : /^\d+$/.test(x) ? hay[Number(x) - 1] : undefined, r = suyo ? join('entrada', suyo) : x, dice = suyo && suyo !== x ? comoSale(suyo) : basename(x);
    try { if (!existsSync(r)) falla(`No encuentro ${/^\d+$/.test(x) ? `el archivo ${x} en entrada/` : r}.`); console.log(van === undefined ? describe(r, { hoja, N, dice }) : renglones(r, { hoja, van, N, dice })); } catch (e) { console.log(`\n${dice}: ${dilo(e)}`); process.exitCode = 1; }
  }
});
