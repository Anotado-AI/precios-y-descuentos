// Copia de la app «Precios y descuentos» de Anotado, igual a la que ya está probada. No se edita: si la persona quiere otra regla,
// lee «Si quiere otra regla» en REGLAS.md. Las pruebas están en ../pruebas/.
// Cargar archivo: de lo que se pega desde Excel, o de un CSV, a renglones que una app entiende.
//
//   leeArchivo(archivo)                  → { nombre, texto }            solo si es un archivo; lo pegado ya es texto
//   leeTabla(texto)                      → { filas, vacios, avisos }    separador, comillas y saltos
//   proponeColumnas(tabla, campos)       → propuesta                    encabezado y qué columna es qué, con su certeza
//   armaRenglones(tabla, propuesta, …)   → reporte                      lo leído, lo saltado y por qué, y los totales
//
// Ningún renglón se pierde sin decirlo: leídos + saltados + vacíos + los de arriba y el encabezado = todos los del archivo.

import { ErrorDeApp, sinAcentos, sumaCentavos, redondea } from './comun.js';
import { leeMonto, leeFecha, detectaDecimal, detectaOrdenDeFecha, pesos, numero, cuantos, enLista, fechaLarga } from './formato.js';

// ---------- 1. El archivo ----------

const MAXIMO = 30 * 1024 * 1024;
const empieza = (b, ...x) => x.every((v, i) => b[i] === v);

// Bytes a texto. Excel en Windows guarda el CSV en Windows-1252 y Excel en Mac, a veces, en MacRoman: ahí «Razón» no es UTF-8.
export function textoDe(bytes) {
  if (empieza(bytes, 0xff, 0xfe)) return new TextDecoder('utf-16le').decode(bytes);
  if (empieza(bytes, 0xfe, 0xff)) return new TextDecoder('utf-16be').decode(bytes);
  const inicio = bytes.subarray(0, 1000), ceros = inicio.reduce((n, b, i) => n + (b === 0 && i % 2 === 1), 0);
  if (inicio.length > 3 && ceros > inicio.length / 4) return new TextDecoder('utf-16le').decode(bytes);
  try { return new TextDecoder('utf-8', { fatal: true }).decode(bytes); } catch { /* no es UTF-8 */ }
  let windows = 0, mac = 0;                                                    // en cuál de los dos los acentos caen en su lugar
  for (const b of bytes) {
    if ([0xe1, 0xe9, 0xed, 0xf3, 0xfa, 0xf1, 0xc1, 0xc9, 0xcd, 0xd3, 0xda, 0xd1].includes(b)) windows += 1;
    if ([0x87, 0x8e, 0x92, 0x97, 0x9c, 0x96, 0xe7, 0x83, 0xea, 0xee, 0xf2, 0x84].includes(b)) mac += 1;
  }
  return new TextDecoder(mac > windows ? 'macintosh' : 'windows-1252').decode(bytes);
}

const COPIA = 'Ábrelo en Excel, selecciona la tabla, cópiala y pégala aquí; o guárdalo como CSV.';

// Recibe un File. Si no es un archivo de texto con columnas, dice qué es y qué hacer
export async function leeArchivo(archivo) {
  const no = (codigo, mensaje, causa) => { throw new ErrorDeApp(codigo, mensaje, causa); };
  if (!archivo.size) no('archivo_vacio', 'El archivo viene vacío.');
  if (archivo.size > MAXIMO) no('archivo_grande', 'El archivo pesa más de 30 MB. Sube solo el periodo que necesitas.');
  let b;
  try { b = new Uint8Array(await archivo.arrayBuffer()); } catch (e) {
    no('archivo_ilegible', 'No se pudo abrir el archivo. Si lo tienes abierto en Excel, ciérralo; si está en la nube, bájalo primero.', e);
  }
  if (empieza(b, 0x50, 0x4b, 3, 4) || empieza(b, 0xd0, 0xcf, 0x11, 0xe0)) no('es_excel', `Es un archivo de Excel y aquí todavía no se lee directo. ${COPIA}`);
  if (empieza(b, 0x25, 0x50, 0x44, 0x46)) no('es_pdf', 'Es un PDF. Pide el mismo reporte en Excel o en CSV.');
  const texto = textoDe(b);
  if ((texto.slice(0, 4000).match(/[\u0000-\u0008\u000e-\u001f\ufffd]/g) ?? []).length > 20) no('no_es_texto', `Ese archivo no trae una tabla que se pueda leer. ${COPIA}`);
  const principio = texto.replace(/^\ufeff/, '').trimStart().slice(0, 300).toLowerCase();
  if (/^(<!doctype html|<html|<table|<meta|<style)/.test(principio)) no('es_html', `Tu sistema exportó una página web con nombre de Excel. ${COPIA}`);
  if (principio.startsWith('<?xml') || principio.startsWith('<cfdi')) no('es_xml', 'Es un archivo XML. Aquí van tablas: lo pegado desde Excel o un CSV.');
  return { nombre: archivo.name ?? '', texto };
}

// ---------- 2. La tabla ----------

const SEPARADORES = ['\t', ';', '|', ','];
const cuentaFuera = (linea, sep) => {                                          // separadores que no están entre comillas
  let n = 0, dentro = false;
  for (const c of linea) { if (c === '"') dentro = !dentro; else if (c === sep && !dentro) n += 1; }
  return n;
};
function moda(numeros) {
  const v = new Map();
  numeros.forEach((n) => n > 0 && v.set(n, (v.get(n) || 0) + 1));
  return [...v].sort((a, b) => b[1] - a[1] || b[0] - a[0])[0] ?? [0, 0];
}
function detectaSeparador(texto) {
  const lineas = texto.split('\n').filter((l) => l.trim()).slice(0, 80);
  const vistos = SEPARADORES.map((sep) => { const [n, veces] = moda(lineas.map((l) => cuentaFuera(l, sep))); return { sep, n, parte: veces / lineas.length }; });
  return (vistos.find((v) => v.parte >= 0.5) ?? vistos.sort((a, b) => b.parte * b.n - a.parte * a.n)[0]);
}
const limpiaCelda = (t) => t.replace(/[\u0000\u200b-\u200d\ufeff]/g, '').replace(/[\s\u00a0]+/g, ' ').trim();

// De texto a filas. Cada fila lleva el número de renglón que tiene en el archivo, para poder señalarla
export function leeTabla(entrada, { separador } = {}) {
  let texto = String(entrada ?? '').replace(/^\ufeff/, '').replace(/\r\n?|[\u2028\u2029\u0085]/g, '\n');
  let renglon = 1;
  const indicado = /^"?sep=(.)"?\n/i.exec(texto);                              // así le dice Excel a Excel qué separador trae
  if (indicado) { texto = texto.slice(indicado[0].length); renglon = 2; }
  if (!texto.trim()) return { separador: null, columnas: 0, filas: [], vacios: [], avisos: [], total: 0 };
  const sep = separador ?? indicado?.[1] ?? detectaSeparador(texto).sep;
  const esperados = moda(texto.split('\n', 300).map((l) => l.split(sep).length - 1))[0];
  const filas = [], vacios = [], avisos = [], fin = texto.length;
  let ultimaComilla = texto.lastIndexOf('"');

  // Lee una celda que empieza con comillas en `k`. Devuelve null cuando esas comillas no envuelven la celda, sino que son parte
  // del texto: «"Norte" Empaques», o unas que nunca se cierran y se tragarían el resto del archivo.
  const entreComillas = (k) => {
    let j = k + 1;
    for (;;) {
      if (j > ultimaComilla) return null;
      const p = texto.indexOf('"', j);
      if (p < 0) return null;
      if (texto[p + 1] === '"') { j = p + 2; continue; }
      let f = p + 1;
      while (texto[f] === ' ') f += 1;
      if (f < fin && texto[f] !== sep && texto[f] !== '\n') return null;
      const dentro = texto.slice(k + 1, p), saltos = dentro.split('\n').length - 1;
      if (saltos) {
        const desde = texto.lastIndexOf('\n', k) + 1, hasta = texto.indexOf('\n', p);
        const tocadas = texto.slice(desde, hasta < 0 ? fin : hasta).split('\n');
        // Si cada renglón que abarca ya venía completo, las comillas estaban sueltas
        if (saltos > 50 || (esperados > 0 && tocadas.every((l) => l.split(sep).length - 1 === esperados))) return null;
      }
      return { valor: dentro.replaceAll('""', '"'), fin: f, saltos };
    }
  };

  let i = 0;
  while (i < fin) {
    const celdas = [], nacio = renglon;
    for (;;) {
      let k = i, q = null;
      while (texto[k] === ' ') k += 1;
      if (texto[k] === '"') {
        q = entreComillas(k);
        if (!q && !/^"[^"\n]*"/.test(texto.slice(k, k + 200))) avisos.push({ renglon, motivo: 'trae unas comillas que no se cierran; las leí como parte del texto' });
      }
      if (q) { celdas.push(limpiaCelda(q.valor)); i = q.fin; renglon += q.saltos; } else {
        let f = i;
        while (f < fin && texto[f] !== sep && texto[f] !== '\n') f += 1;
        celdas.push(limpiaCelda(texto.slice(i, f)));
        i = f;
      }
      if (texto[i] === sep) { i += 1; continue; }
      break;
    }
    i += 1; renglon += 1;                                                      // brinca el salto de renglón
    if (celdas.some((c) => c !== '')) filas.push({ renglon: nacio, celdas }); else vacios.push(nacio);
  }
  const columnas = filas.reduce((n, f) => Math.max(n, f.celdas.findLastIndex((c) => c !== '') + 1), 0);
  if (filas.length > 1 && columnas === 1) avisos.push({ renglon: null, motivo: 'solo encontré una columna; si tu tabla trae más, cópiala desde Excel y no desde un PDF' });
  return { separador: sep, columnas, filas, vacios, avisos, total: filas.length + vacios.length };
}

// ---------- 3. Qué columna es qué ----------

const MAX_COLUMNAS = 500;                                                      // más allá no hay una tabla, sino un archivo sin saltos de renglón

// Los campos que ya conoce. Los sinónimos van del más al menos probable. `palabras` pide que la columna traiga letras,
// para que un número de cliente no pase por su nombre. `suma: false` es de los montos por unidad, que no se suman.
const CONOCIDOS = {
  cliente: { nombre: 'Cliente', tipo: 'texto', palabras: true, sinonimos: ['cliente', 'nombre del cliente', 'razon social', 'nombre o razon social', 'nombre', 'receptor', 'nombre receptor', 'deudor', 'comprador', 'cuenta', 'customer'] },
  rfc: { nombre: 'RFC', tipo: 'texto', sinonimos: ['rfc', 'rfc cliente', 'rfc receptor', 'registro federal de contribuyentes'] },
  folio: { nombre: 'Folio', tipo: 'texto', sinonimos: ['folio', 'factura', 'no factura', 'numero de factura', 'folio factura', 'serie y folio', 'documento', 'no documento', 'comprobante', 'folio fiscal', 'uuid', 'referencia', 'remision', 'nota', 'ticket', 'invoice'] },
  fecha: { nombre: 'Fecha', tipo: 'fecha', sinonimos: ['fecha', 'fecha factura', 'fecha emision', 'emision', 'fecha documento', 'fecha venta', 'fecha expedicion', 'emitida', 'dia', 'date'] },
  vence: { nombre: 'Vencimiento', tipo: 'fecha', sinonimos: ['vence', 'vencimiento', 'fecha vencimiento', 'fecha vence', 'fecha limite', 'fecha limite pago', 'fecha pago', 'vence el', 'due date'] },
  importe: { nombre: 'Importe', tipo: 'monto', sinonimos: ['importe', 'total', 'monto', 'importe total', 'total factura', 'importe original', 'importe factura', 'monto original', 'cargo', 'venta', 'ventas', 'valor', 'subtotal', 'amount'] },
  saldo: { nombre: 'Saldo', tipo: 'monto', sinonimos: ['saldo', 'saldo actual', 'saldo pendiente', 'saldo factura', 'saldo total', 'saldo insoluto', 'por cobrar', 'importe pendiente', 'adeudo', 'pendiente', 'debe', 'balance'] },
  abono: { nombre: 'Abono', tipo: 'monto', sinonimos: ['abono', 'abonos', 'pago', 'pagos', 'pagado', 'importe pagado', 'cobrado'] },
  plazo: { nombre: 'Plazo en días', tipo: 'numero', sinonimos: ['plazo', 'dias credito', 'dias plazo', 'credito', 'condiciones', 'condiciones pago'] },
  limite: { nombre: 'Límite de crédito', tipo: 'monto', suma: false, sinonimos: ['limite', 'limite credito', 'linea credito'] },
  clave: { nombre: 'Clave', tipo: 'texto', sinonimos: ['clave', 'sku', 'codigo', 'clave producto', 'codigo producto', 'no parte', 'articulo clave', 'id producto'] },
  producto: { nombre: 'Producto', tipo: 'texto', palabras: true, sinonimos: ['producto', 'descripcion', 'nombre producto', 'descripcion producto', 'articulo', 'concepto', 'descripcion articulo', 'mercancia', 'product'] },
  linea: { nombre: 'Línea', tipo: 'texto', palabras: true, sinonimos: ['linea', 'linea producto', 'familia', 'categoria', 'departamento', 'grupo'] },
  cantidad: { nombre: 'Cantidad', tipo: 'numero', sinonimos: ['cantidad', 'piezas', 'unidades', 'cantidad vendida', 'volumen', 'qty', 'pzas'] },
  unidad: { nombre: 'Unidad', tipo: 'texto', palabras: true, sinonimos: ['unidad', 'unidad medida', 'um', 'medida', 'presentacion'] },
  precio: { nombre: 'Precio', tipo: 'monto', suma: false, sinonimos: ['precio', 'precio unitario', 'valor unitario', 'pu', 'precio venta', 'precio neto', 'precio facturado', 'unitario'] },
  lista: { nombre: 'Precio de lista', tipo: 'monto', suma: false, sinonimos: ['precio lista', 'lista', 'precio 1', 'precio publico', 'precio'] },
  costo: { nombre: 'Costo', tipo: 'monto', suma: false, sinonimos: ['costo', 'costo unitario', 'costo promedio', 'ultimo costo', 'cost'] },
  minimo: { nombre: 'Precio mínimo', tipo: 'monto', suma: false, sinonimos: ['precio minimo', 'minimo', 'precio piso', 'piso'] },
  sucursal: { nombre: 'Sucursal', tipo: 'texto', sinonimos: ['sucursal', 'tienda', 'almacen', 'plaza', 'sede', 'bodega'] },
  vendedor: { nombre: 'Vendedor', tipo: 'texto', sinonimos: ['vendedor', 'agente', 'ejecutivo', 'asesor', 'representante', 'nombre vendedor'] },
  mes: { nombre: 'Mes', tipo: 'texto', sinonimos: ['mes', 'periodo', 'month'] },
  contacto: { nombre: 'Contacto', tipo: 'texto', palabras: true, sinonimos: ['contacto', 'nombre contacto', 'atencion', 'encargado'] },
  telefono: { nombre: 'Teléfono', tipo: 'texto', sinonimos: ['telefono', 'celular', 'whatsapp', 'movil', 'telefono contacto'] },
  correo: { nombre: 'Correo', tipo: 'texto', sinonimos: ['correo', 'email', 'e mail', 'correo electronico', 'mail'] },
};

// Los campos que una app necesita. eligeCampos({ cliente: { obligatorio: true }, saldo: { obligatorio: true }, folio: {} })
// Un campo que no está en la lista de arriba se describe completo: { nombre, tipo, sinonimos }.
export function eligeCampos(pedidos) {
  return Object.entries(pedidos).map(([clave, p]) => {
    const c = { obligatorio: false, ...CONOCIDOS[clave], ...p, clave };
    c.sinonimos = [...(p.sinonimos ?? []), ...(CONOCIDOS[clave]?.sinonimos ?? [])];
    if (!c.nombre || !['texto', 'monto', 'numero', 'fecha'].includes(c.tipo)) throw new ErrorDeApp('dato_invalido', `Al campo «${clave}» le falta nombre o tipo.`);
    c.suma = c.tipo === 'monto' && c.suma !== false;
    return c;
  });
}

const ABREVIATURAS = { fec: 'fecha', fch: 'fecha', num: 'no', nro: 'no', numero: 'no', n: 'no', imp: 'importe', venc: 'vencimiento', vto: 'vencimiento', vcto: 'vencimiento', cte: 'cliente', clte: 'cliente', clientes: 'cliente', fact: 'factura', fac: 'factura', facturas: 'factura', doc: 'documento', docto: 'documento', cant: 'cantidad', suc: 'sucursal', vend: 'vendedor', prod: 'producto', art: 'articulo', tel: 'telefono', cred: 'credito', sdo: 'saldo', saldos: 'saldo', pza: 'piezas', pzs: 'piezas', unit: 'unitario', cod: 'codigo', desc: 'descripcion', f: 'fecha' };
const RELLENO = new Set(['de', 'del', 'la', 'el', 'los', 'las', 'en', 'al', 'mxn', 'mn', 'pesos', 'a', 'con', 'sin', 'iva']);
const palabras = (t) => sinAcentos(t).replace(/#/g, ' no ').replace(/[^a-z0-9]+/g, ' ').trim().split(' ').map((p) => ABREVIATURAS[p] ?? p).filter((p) => p && !RELLENO.has(p));

// De 0 a 1, cuánto se parece un encabezado a un campo
function parecido(encabezado, campo) {
  const e = palabras(encabezado);
  if (!e.length) return 0;
  let mejor = 0;
  campo.sinonimos.forEach((sinonimo, i) => {
    const s = palabras(sinonimo);
    let p = 0;
    if (s.join(' ') === e.join(' ')) p = 1;
    else if (s.every((x) => e.includes(x))) p = 0.55 + 0.3 * (s.length / e.length);
    else if (e.every((x) => s.includes(x)) && e.join('').length > 3) p = 0.4;
    mejor = Math.max(mejor, p - Math.min(i, 20) * 0.004);
  });
  return mejor;
}

// Qué tanto lo que trae la columna es del tipo del campo: 1 cuadra, 0.2 no cuadra. Una columna «Cliente» con puros números se
// propone de todos modos, con certeza baja: hay empresas que solo manejan la clave.
function cuadraTipo(valores, campo) {
  const v = valores.filter((x) => x !== '');
  if (!v.length) return 0.5;
  const si = { monto: (x) => leeMonto(x).ok, numero: (x) => leeMonto(x.replace(/ ?(d[ií]as?|pzas?|pz|piezas?)\.?$/i, '')).ok, fecha: (x) => leeFecha(x).ok, texto: (x) => !campo.palabras || /\p{L}{2}/u.test(x) }[campo.tipo];
  const parte = v.filter(si).length / v.length;
  return parte >= 0.7 ? 1 : parte >= 0.35 ? 0.6 : campo.tipo === 'texto' ? 0.35 : 0.2;
}

function buscaEncabezado(filas, campos) {
  const todos = [...campos, ...eligeCampos(Object.fromEntries(Object.keys(CONOCIDOS).map((k) => [k, {}])))];
  let mejor = null; const cerca = filas.slice(0, 80);
  // Un renglón de datos que dice «Factura» o «Crédito» no es el encabezado: sus palabras se repiten en la columna, o trae una fecha o un monto como los de abajo
  const conDia = (x) => /\d/.test(x) && (leeFecha(x).ok && !leeMonto(x).ok), deEtiqueta = (x) => /^\D?(\d{1,3}|(19|20)\d\d)\D?$/.test(x);          // 30, 60 y 90 días, o el año
  const esDato = (f, k) => {
    const otros = cerca.filter((g, j) => j !== k && g.celdas.some((x, i) => x !== (f.celdas[i] ?? '')) && g.celdas.some((x) => conDia(x) || (leeMonto(x).ok && !deEtiqueta(x)))), abajo = cerca[k + 1]?.celdas ?? [], textos = f.celdas.map((x, i) => [x, i]).filter(([x]) => x !== '' && !leeMonto(x).ok && !conDia(x));
    return f.celdas.some((x, i) => x !== '' && (abajo[i] ?? '') !== '' && ((conDia(x) && conDia(abajo[i])) || (leeMonto(x).ok && leeMonto(abajo[i]).ok && !deEtiqueta(x))))
      || textos.filter(([x, i]) => otros.some((g) => g.celdas[i] === x)).length > textos.length / 2;
  };
  for (const [k, f] of filas.slice(0, 40).entries()) {
    const llenas = f.celdas.slice(0, MAX_COLUMNAS).filter((c) => c !== '');
    const aciertos = llenas.filter((c) => c.length < 60 && !leeMonto(c).ok && todos.some((k) => parecido(c, k) >= 0.75)).length;
    if (aciertos >= Math.min(2, llenas.length) && aciertos >= llenas.length * 0.3 && (!mejor || aciertos > mejor.aciertos) && !esDato(f, k)) mejor = { f, aciertos };
  }
  if (mejor) return mejor.f;
  // Sin nombres conocidos: el primer renglón de puro texto cuyo siguiente ya trae montos o fechas
  const dato = (c) => c !== '' && (leeMonto(c).ok || leeFecha(c).ok);
  for (let i = 0; i + 1 < Math.min(filas.length, 40); i++) {
    const a = filas[i].celdas, b = filas[i + 1].celdas;
    if (a.filter((c) => c !== '').length >= 2 && !a.some(dato) && b.some((c, j) => dato(c) && a[j])) return filas[i];
  }
  return null;
}

const certezaDe = (p) => (p >= 0.9 ? 'alta' : p >= 0.6 ? 'media' : 'baja');

// La fecha que muchos reportes traen en el título: «Antigüedad de saldos al 21/12/2026»
function fechaDelTitulo(textos) {
  for (const t of textos) {
    const r = /\b\d{1,2}[/-](?:\d{1,2}|[a-z]{3})[/-](?:\d{4}|\d{2})\b|\b\d{4}-\d{2}-\d{2}\b|\b\d{1,2} de [a-z]+ (?:de |del )?\d{4}\b/.exec(sinAcentos(t)), f = r && leeFecha(r[0]);
    if (f?.ok) return f.valor;
  }
  return null;
}

// Los renglones con montos que quedaron arriba del encabezado: al menos dos seguidos con un monto en la misma columna
function otraTabla(antes) {
  const trae = (f, i) => leeMonto(f?.celdas[i] ?? '').ok && f.celdas.filter((x) => x !== '').length > 1, claro = (f, i) => !/^\d{1,2}$|^(19|20)\d\d$/.test(f.celdas[i]);          // 2026 y 12 pueden ser el año y el mes del título
  return antes.filter((f, n) => f.celdas.some((_, i) => trae(f, i) && [antes[n - 1], antes[n + 1]].some((g) => trae(g, i) && (claro(f, i) || claro(g, i))))).map((f) => f.renglon);
}

// Propone el encabezado y qué columna es cada campo. La persona lo confirma o lo cambia: cada columna propuesta trae su certeza
// ('alta', 'media' o 'baja'), por qué se propuso y tres ejemplos. Con `encabezado` se fuerza el renglón, o null si no hay.
export function proponeColumnas(tabla, campos, { encabezado } = {}) {
  const fila = encabezado === undefined ? buscaEncabezado(tabla.filas, campos) : tabla.filas.find((f) => f.renglon === encabezado) ?? null;
  const repite = (f) => f.celdas.every((x, i) => x === (fila.celdas[i] ?? ''));
  const probados = tabla.filas.filter((f) => !fila || (f.renglon > fila.renglon && !repite(f))).slice(0, 200);
  const columnas = Array.from({ length: Math.min(MAX_COLUMNAS, Math.max(tabla.columnas, fila?.celdas.length ?? 0)) }, (_, i) => {
    const valores = probados.map((f) => f.celdas[i] ?? '');
    return { columna: i, encabezado: fila?.celdas[i] || `Columna ${i + 1}`, valores, ejemplos: [...new Set(valores.filter((v) => v !== ''))].slice(0, 3) };
  }).filter((c) => c.ejemplos.length || fila?.celdas[c.columna]);

  const pares = [];
  for (const campo of campos) {
    for (const c of columnas) {
      const nombre = fila?.celdas[c.columna] ? parecido(c.encabezado, campo) : 0;
      if (nombre) pares.push({ campo, c, puntos: nombre * cuadraTipo(c.valores, campo), porque: `el encabezado dice «${c.encabezado}»` });
    }
  }
  const elegidas = {}, usadas = new Set();
  const toma = (lista) => lista.sort((a, b) => b.puntos - a.puntos || a.c.columna - b.c.columna).forEach(({ campo, c, puntos, porque }) => {
    if (puntos < 0.3 || elegidas[campo.clave] || usadas.has(c.columna)) return;
    elegidas[campo.clave] = { columna: c.columna, encabezado: c.encabezado, certeza: certezaDe(puntos), porque, ejemplos: c.ejemplos };
    usadas.add(c.columna);
  });
  toma(pares);
  // A lo obligatorio que quedó sin columna se le propone una por lo que trae, con certeza baja
  for (const campo of campos.filter((k) => k.obligatorio && !elegidas[k.clave])) {
    toma(columnas.filter((c) => !usadas.has(c.columna) && c.ejemplos.length && cuadraTipo(c.valores, { ...campo, palabras: campo.tipo === 'texto' }) === 1
      && c.valores.filter(Boolean).every((v) => /\d.*[/-]/.test(v) && leeFecha(v).ok) === (campo.tipo === 'fecha'))
      .map((c) => ({ campo, c, puntos: 0.4 + (campo.tipo === 'texto' ? Math.min(0.1, new Set(c.valores).size / 2000) : c.columna / 1000), porque: 'lo que trae la columna se parece' })));
  }
  const antes = tabla.filas.filter((f) => fila && f.renglon < fila.renglon);
  const arriba = antes.map((f) => ({ renglon: f.renglon, texto: f.celdas.filter(Boolean).join(' ') }));
  return {
    encabezado: fila ? { renglon: fila.renglon, celdas: fila.celdas } : null,
    arriba,
    otra_tabla: otraTabla(antes),                                              // los renglones de arriba que traen montos como los de una tabla: nadie los va a leer
    fecha_del_titulo: fechaDelTitulo(arriba.map((a) => a.texto)),               // para proponer la fecha de corte
    columnas: Object.fromEntries(campos.map((c) => [c.clave, elegidas[c.clave] ?? null])),
    faltan: campos.filter((c) => c.obligatorio && !elegidas[c.clave]).map((c) => c.clave),
    libres: columnas.filter((c) => !usadas.has(c.columna)).map(({ columna, encabezado: e, ejemplos }) => ({ columna, encabezado: e, ejemplos })),
  };
}

// ---------- 4. Los renglones ----------

// Perder una venta es peor que preguntar de más. Un renglón es un total si la palabra está donde iría el nombre o la fecha y, además, su
// monto es la suma de los de arriba o le falta lo que los demás sí traen. El aceite de la marca TOTAL, con su fecha y su cliente, es una
// venta. Un subtotal puede repetir la sucursal o la fecha de su grupo; lo que nunca trae es un dato propio. Con duda, el renglón se cuenta
// y se pregunta.
const DICE_TOTAL = /^((gran |grand |sub[ -]?)?total(es)?( general(es)?)?|sumas?|suman|suma total)[: ]*$/;                       // «Total» y nada más
const SIN_DUDA = /^(gran(d)? total|sub[ -]?total(es)?|totales|total(es)? general(es)?|sumas|suman|suma total)[: ]*$/;              // nadie se llama así
const EMPIEZA_TOTAL = /^((gran |grand |sub[ -]?)?total(es)?|sumas?|suman)\b/, ACABA_TOTAL = /[ :-]+total(es)?[: ]*$/;             // «Total Celaya» y «Celaya Total»
const PUEDE_SER = /^[^\p{L}\d]*((gran |grand |sub[ -]?)?total|suma|(\p{L} ){4,}\p{L}([^\p{L}]|$))|total(es)?[^\p{L}\d]*$/iu;
const IMPUESTO = /^(mas |menos )?(i\.?v\.?a\.?|ieps|isr|impuestos?|retencion(es)?|descuentos?)( (de|del|iva|isr|ieps|trasladad[oa]s?|retenid[oa]s?|al|tasa)\b)*[\s\d%.,:()]*$/;          // el de la factura; «Impuestos sobre nómina» es un gasto
// «Total de ventas», «Saldo total por cobrar» o «Total noviembre 2026»: palabras de un reporte, no de una empresa
const DE_REPORTE = new Set('de del la las los el en por al a y con sin mas antes iva neto bruto cliente clientes cte ctes factura facturas documento documentos doctos docs registros renglones partidas venta ventas cartera saldo saldos cobrar pagar vencido vencida vencidos vencidas vencer periodo mes ano dia semana reporte hoja pagina archivo facturado final acumulado pesos mxn mn usd dolares importe importes monto montos gasto gastos ingreso ingresos costo costos contado credito adeudo pendiente cobrado pagado utilidad piezas enero febrero marzo abril mayo junio julio agosto septiembre octubre noviembre diciembre'.split(' '));
const DE_UN_GRUPO = /^(clientes?|ctes?|sucursal(es)?|vendedor(es)?|agentes?|zona|ruta|tienda|almacen|bodega|plaza|linea|familia|departamento|categoria|proveedor|mes|dia|semana|caja|turno|cuenta)\b/;
const deReporte = (x) => DE_UN_GRUPO.test(x) || x.replace(/[^a-z ]+/g, ' ').split(' ').filter(Boolean).every((p) => DE_REPORTE.has(p));
const sinAdorno = (x) => sinAcentos(x ?? '').replace(/^[^a-z0-9]+/, '').replace(/[*=_\s-]+$/, '').replace(/^([a-z] ){4,}[a-z](?![a-z])/, (l) => l.replace(/ /g, ''));   // «*** TOTAL ***» y «T O T A L» también lo son
const ES_FECHA = /^\d{1,4}[/.-](\d{1,2}|[a-z]{3,10})[/.-]\d{1,4}\b|^\d{1,2} (de )?[a-z]{3,10}/i;
const ES_CLAVE = /^[a-z]{0,5}[-/]?\d[\d/-]*$/i;                                // «A-1024» o «15/11/2026»: en esa columna no va un nombre
const SON_MARCA = new Set(['linea', 'marca', 'unidad']);                       // columnas que se usan y no traen el nombre de quien compra ni de lo que se vende

/** Qué tan claro dice un renglón que es un total: 'claro', 'solo' («Total» y nada más), 'nombre' («Total Celaya», y Celaya está en la tabla), 'quiza', 'acaba' o null. `nombra` dice si un nombre está en la tabla. */
const restoDe = (t) => (EMPIEZA_TOTAL.test(t) ? t.replace(EMPIEZA_TOTAL, '') : t.replace(ACABA_TOTAL, '')).replace(/^[: -]+/, '').replace(/^(de|del|por) (la |el |los |las )?/, '');
function dichoDe(x, nombra) {
  const t = sinAdorno(x);
  if (DICE_TOTAL.test(t)) return SIN_DUDA.test(t) ? 'claro' : 'solo';
  const empieza = EMPIEZA_TOTAL.test(t);
  if (!empieza && !ACABA_TOTAL.test(t)) return null;
  const resto = restoDe(t);
  return deReporte(resto) ? 'claro' : nombra(resto) ? 'nombre' : empieza ? 'quiza' : 'acaba';
}
const cortes = (x) => { const p = x.split(' '); return p.slice(1).map((_, i) => p.slice(0, i + 1).join(' ')).filter((y) => y.length > 3 && !/\d/.test(y)); };
// «Total Celaya» o «Total Muebles Roble», y ese nombre está en la tabla, completo o con su razón social
function creaNombra(nombres) {
  const vistos = new Set(nombres.filter((y) => y.length > 1 && !DICE_TOTAL.test(y))), comienzos = new Set([...vistos].filter((y) => !ACABA_TOTAL.test(y)).flatMap(cortes));          // el cliente «Energía Total» no prueba que haya uno que se llame «Energía»
  return (x) => x.length > 1 && (vistos.has(x) || comienzos.has(x) || cortes(x).some((y) => vistos.has(y)));
}
// Qué tanto abarca un total por lo que dice: 3 todo el archivo, 2 no lo aclara, 1 un grupo, 0 un nombre
const alcanceDe = (t, dicho) => (dicho === 'nombre' || dicho === 'quiza' || dicho === 'acaba' ? 0 : /general|^gran/.test(t) ? 3 : /^sub/.test(t) || DE_UN_GRUPO.test(restoDe(t)) ? 1 : 2);

/**
 * Decide qué renglones son totales y cuáles son datos, sin leer ningún archivo. Es la regla de todas las apps:
 *   1. Un renglón con un folio suyo es una operación, se llame como se llame.
 *   2. El total más amplio es el árbitro: entre contar un renglón o dejarlo fuera, gana la lectura con la que el detalle cuadra con ese total.
 *   3. Sin árbitro, lo que no es seguro queda en duda: se cuenta y la persona decide.
 *
 *   renglones   [{ nombre, montos: [número o null, …], grupo, folio }]. `grupo` es la lista de lo que agrupa, siempre en el mismo orden y con
 *               null donde el renglón no lo trae: ['2026-01'] es un total de enero, y [null], uno de todo el archivo. `folio`, solo si el archivo trae uno
 *   conocidos   nombres que ya son de la empresa: son datos mientras el árbitro no diga lo contrario. Si uno sale dos veces en el mismo grupo, el que
 *               más se parece a la suma de los demás queda en duda
 *
 * Devuelve { renglones: [{ es: 'dato' | 'total' | 'duda', porque, montos }], cierres: [{ n, general, archivo, leido, falta, cuadra }], cuadra }.
 * `cierres` compara cada total con lo que abarca; `general` dice si ningún otro lo abarca a él. `cuadra` es null si no hay un total general.
 * Un renglón también puede traer `pista` ('dato', 'total' o 'duda'), lo que parece por su forma y el árbitro puede cambiar; `seguro` ('dato' o 'total'), lo
 * que la app sabe y nada cambia; y `cuantos`, si resume varios.
 */
export function juzgaTotales(renglones, { conocidos = [] } = {}) {
  const cent = (x) => (Number.isFinite(x) ? Math.round(x * 100) : null), nada = (x) => x === null || x === undefined || x === '', son = new Set(conocidos.map(sinAdorno));
  const R = renglones.map((r, n) => ({ n, t: sinAdorno(r.nombre), nombre: String(r.nombre ?? '').trim(), folio: nada(r.folio) ? null : String(r.folio).trim(), pista: r.pista, seguro: r.seguro, cuantos: r.cuantos ?? 1, montos: (r.montos ?? []).map(cent), grupo: (Array.isArray(r.grupo) ? r.grupo : [r.grupo]).map((x) => (nada(x) ? null : sinAcentos(String(x)).trim())) }));
  const nombra = creaNombra(R.flatMap((r) => [r.t, ...r.grupo.filter(Boolean)])), folios = new Map(); for (const r of R) if (r.folio) folios.set(r.folio, (folios.get(r.folio) ?? 0) + 1);
  const ancho = R.reduce((m, r) => Math.max(m, r.montos.length), 0), clave = (r) => JSON.stringify(r.grupo), abarca = (t, r) => t.grupo.every((x, i) => x === null || x === r.grupo[i]);
  const es = Array(R.length).fill(null), porque = Array(R.length).fill(null), pon = (r, que, por) => { es[r.n] = que; porque[r.n] = por; };
  for (const r of R) {
    r.dicho = r.t ? dichoDe(r.nombre, nombra) : null; r.alcance = alcanceDe(r.t, r.dicho); r.resto = r.dicho === 'nombre' ? restoDe(r.t) : null;
    if (r.seguro) pon(r, r.seguro, 'así lo dice la app');
    else if (!r.dicho) pon(r, 'dato', null);
    else if (r.folio && folios.get(r.folio) === 1) pon(r, 'dato', 'trae un folio suyo');
    else if (r.dicho === 'claro' && !r.pista && !son.has(r.t)) pon(r, 'total', 'dice que es un total');
  }
  const fijos = R.filter((r) => es[r.n] === 'dato'), dudosos = R.filter((r) => !es[r.n]), suyo = (t, r) => r.t === t.resto || r.t.startsWith(`${t.resto} `) || t.resto.startsWith(`${r.t} `) || r.grupo.includes(t.resto);
  const agrega = (s, r) => { r.montos.forEach((x, i) => { s.montos[i] += x ?? 0; }); s.cuantos += r.cuantos; return s; }, vacia = () => ({ montos: Array(ancho).fill(0), cuantos: 0 }), bases = new Map();
  const entra = (t, r) => r !== t && abarca(t, r) && (t.resto === null || (r.t !== '' && suyo(t, r)));
  const sumaDe = (t, S) => {                                                   // lo que abarca un total, con los dudosos que se cuentan
    const k = `${clave(t)} ${t.resto ?? ''}`; if (!bases.has(k)) bases.set(k, fijos.filter((r) => entra(t, r)).reduce(agrega, vacia()));
    const b = bases.get(k), s = { montos: [...b.montos], cuantos: b.cuantos }; for (const r of S) if (entra(t, r)) agrega(s, r); return s;
  };
  const igual = (t, s) => t.montos.some((x) => x) && s.cuantos > 0 && t.montos.every((x, i) => x === null || Math.abs(s.montos[i] - x) <= Math.min(50, s.cuantos / 2));
  const mayor = (l) => l.reduce((m, r) => (!m || r.alcance >= m.alcance ? r : m), null);
  // «Total Celaya», y su monto es el de Celaya. Si hay varios así, el archivo trae un total por nombre
  const porNombre = dudosos.filter((r) => r.resto !== null && igual(r, sumaDe(r, []))); for (const r of porNombre) if (porNombre.length > 1) pon(r, 'total', 'su monto es la suma de ese nombre'); else r.pista ??= 'total';

  // Prueba qué dudosos hay que contar para que el detalle cuadre con el total más amplio de cada grupo. Va del grupo más chico al archivo completo, que tiene la última palabra
  const quedan = dudosos.filter((r) => !es[r.n]), claves = new Map(); for (const r of R) if (r.dicho && es[r.n] !== 'dato' && !claves.has(clave(r))) claves.set(clave(r), r.grupo);
  const prueba = (g, partes) => {                                              // partes: listas de renglones que se cuentan o se dejan fuera juntos
    const enG = (r) => clave(r) === clave({ grupo: g }), libres = new Set(partes.flat()), yaSon = quedan.filter((r) => !libres.has(r) && es[r.n] === 'dato' && abarca({ grupo: g }, r)), fuera = R.filter((r) => enG(r) && !libres.has(r) && es[r.n] === 'total' && r.alcance > 0), buenas = [];
    for (let b = 0; b < 2 ** partes.length; b++) {
      const S = partes.filter((_, i) => b & (1 << i)).flat(), no = partes.filter((_, i) => !(b & (1 << i))).flat(), t = mayor([...fuera, ...no.filter((r) => enG(r) && r.dicho === 'solo')].sort((x, y) => x.n - y.n));
      if (!t || (libres.has(t) && !S.length && no.length < 2) || !igual(t, sumaDe(t, [...yaSon, ...S]))) continue;
      buenas.push({ S: new Set(S), van: S.filter((r) => r.pista === 'dato' || son.has(r.t)).length + no.filter((r) => r.pista === 'total').length });
    }
    const mejores = buenas.filter((x) => x.van === Math.max(...buenas.map((y) => y.van))); if (!mejores.length) return false;
    for (const r of libres) {
      const dentro = mejores.filter((x) => x.S.has(r)).length;
      if (dentro === mejores.length) pon(r, 'dato', 'con él, el detalle cuadra con el total que trae el archivo'); else if (!dentro) pon(r, 'total', 'sin él, el detalle cuadra con el total que trae el archivo'); else es[r.n] = porque[r.n] = null;
    }
    return true;
  };
  const juntos = (l) => { const m = new Map(); for (const r of l) if (m.has(r.nombre)) m.get(r.nombre).push(r); else m.set(r.nombre, [r]); return [...m.values()]; }, sueltos = (l) => l.map((r) => [r]);
  for (const g of [...claves.values()].sort((a, b) => b.filter(Boolean).length - a.filter(Boolean).length)) {
    const todos = quedan.filter((r) => abarca({ grupo: g }, r)), nuevos = todos.filter((r) => !es[r.n]);
    for (const [partes, tope] of [[sueltos(nuevos), 10], [juntos(nuevos), 10], [sueltos(todos), 12], [juntos(todos), 10]]) if (partes.length && partes.length <= tope && prueba(g, partes)) break;
  }
  // Un mismo nombre se decide junto: si la venta prueba que TOTAL es una familia, sus piezas y su costo también se cuentan
  for (const l of juntos(quedan)) { const que = new Set(l.map((r) => es[r.n]).filter(Boolean)); if (que.size === 1) for (const r of l) if (!es[r.n]) pon(r, [...que][0], porque[l.find((x) => es[x.n]).n]); }
  // Un nombre conocido prueba un renglón por grupo. De los repetidos, el que más se parece a la suma de los demás es el que se pregunta
  const repetidos = new Set(), porGrupo = new Map(); for (const r of quedan) if (es[r.n] !== 'total' && son.has(r.t)) { const k = `${clave(r)} ${r.t}`; porGrupo.set(k, [...(porGrupo.get(k) ?? []), r]); }
  for (const l of porGrupo.values()) if (l.length > 1) {
    const lejos = (r) => { const i = r.montos.findIndex((x) => x), s = i < 0 ? 0 : sumaDe(r, l).montos[i]; return i < 0 ? Infinity : Math.abs(r.montos[i] - s); }; repetidos.add(l.reduce((m, r) => (lejos(r) < lejos(m) ? r : m)));
  }
  for (const r of quedan.filter((x) => !es[x.n])) {
    const s = sumaDe(r, quedan.filter((x) => es[x.n] === 'dato'));
    if (r.pista === 'total') pon(r, 'total', r.resto === null ? 'dice que es un total' : 'su monto es la suma de ese nombre');
    else if (r.pista !== 'dato' && repetidos.has(r)) pon(r, 'duda', 'ese nombre sale dos veces en su grupo, y uno de los dos parece el total');
    else if (r.pista === 'dato' || son.has(r.t)) pon(r, 'dato', son.has(r.t) ? 'ese nombre ya es de la empresa' : null);
    else if (!r.pista && r.dicho === 'acaba') pon(r, 'dato', null);
    else if (!r.pista && r.dicho === 'solo' && s.cuantos > 1 && igual(r, s)) pon(r, 'total', 'su monto es la suma de los demás');
    else pon(r, 'duda', 'dice «total», y ningún otro total del archivo lo aclara');
  }

  const totales = R.filter((r) => es[r.n] === 'total'), datos = quedan.filter((r) => es[r.n] !== 'total'), cuentan = R.filter((r) => es[r.n] !== 'total');
  const cierres = totales.map((t) => {
    const suyos = totales.filter((x) => x.alcance > 0 && clave(x) === clave(t)), arriba = totales.some((x) => x.alcance > 0 && clave(x) !== clave(t) && abarca(x, t)), dentro = cuentan.filter((r) => entra(t, r)); let s = sumaDe(t, datos);
    const alFinal = dentro.every((r) => r.n < t.n) || dentro.every((r) => r.n > t.n), unSubtotal = suyos.every((x) => x.alcance === 1);
    const general = t.alcance > 0 && !arriba && mayor(suyos) === t && !unSubtotal && (alFinal || igual(t, s));
    if (!general && t.alcance > 0 && suyos.length > 1 && !igual(t, s)) {       // uno de varios del mismo grupo: suma lo que va desde el anterior
      const antes = suyos.filter((x) => x.n < t.n).at(-1)?.n ?? -1, tramo = dentro.filter((r) => r.n > antes && r.n < t.n); if (tramo.length) s = tramo.reduce(agrega, vacia());
    }
    const de = (f) => t.montos.map((x, i) => (x === null ? null : f(x, i) / 100));
    return { n: t.n, general, archivo: de((x) => x), leido: de((_, i) => s.montos[i]), falta: de((x, i) => x - s.montos[i]), cuadra: igual(t, s) || t.montos.every((x, i) => x === null || x === s.montos[i]) };
  });
  const generales = cierres.filter((c) => c.general);
  return { renglones: R.map((r) => ({ es: es[r.n], porque: porque[r.n], montos: renglones[r.n].montos ?? [] })), cierres, cuadra: generales.length ? generales.every((c) => c.cuadra) : null };
}

/**
 * Con los renglones de una tabla, devuelve una función que dice qué es cada uno: null si es un dato, 'total' o 'duda'.
 *   filas     cada renglón, como lista de celdas
 *   nombres   las columnas donde van los nombres y las fechas
 *   sumas     las columnas que se suman, cada una con la función que lee su monto: Map(columna → (texto) => número o null)
 *   esDato    (celdas) => true si la app sabe que ese renglón es un dato
 *   folios    las columnas donde va el folio de cada operación
 * La función trae además `general`, qué renglones son el total de todo el archivo en cada columna; `netos`, de qué subtotal sale el que ya lleva el IVA; `subtotales`,
 * lo que suma cada uno de los demás; y `porElTotal`, los que se cuentan porque así cuadra el total general.
 */
export function creaBuscaTotales(filas, { nombres, sumas, esDato = () => false, folios = new Set() }) {
  const loDice = filas.map((f) => f.some((x) => x.length < 80 && PUEDE_SER.test(x)) && !esDato(f));
  const sinNombre = filas.map((f, n) => !loDice[n] && f.every((x, i) => x === '' || sumas.has(i) || /^[\d.,$ ()-]+$/.test(x)) && !esDato(f));       // la suma que alguien puso abajo, sin letrero
  if (!loDice.includes(true) && !sinNombre.includes(true)) return Object.assign(() => null, { general: new Map(), netos: new Map(), subtotales: [], porElTotal: [] });             // en un archivo grande casi ninguno lo dice, y ahí termina
  const limpio = sinAdorno, llena = (f, i) => (f[i] ?? '') !== '', ancho = filas.reduce((n, f) => Math.max(n, f.length), 0);
  const normales = filas.filter((_, n) => !loDice[n]), hay = normales.length ? normales : filas, letras = [], numeros = [], claves = new Set(), fechas = new Set(), casiTodos = new Map();
  for (let i = 0; i < Math.min(ancho, MAX_COLUMNAS); i++) {                    // lo que casi todos traen, y si son letras o puros números
    if (sumas.has(i)) continue;
    const v = hay.map((f) => f[i] ?? '').filter((x) => x !== '');
    if (v.length && v.filter((x) => ES_CLAVE.test(x)).length > v.length * 0.8) claves.add(i);
    if (v.length && v.filter((x) => ES_FECHA.test(x)).length > v.length * 0.8) fechas.add(i);
    const veces = new Map(); for (const x of v) veces.set(x, (veces.get(x) ?? 0) + 1);
    const [x, c] = [...veces].reduce((m, y) => (y[1] > m[1] ? y : m), ['', 0]); if (c > 1 && c > v.length * 0.8) casiTodos.set(i, x);                    // la moneda, que se repite en todo el archivo
    if (v.length > hay.length * 0.6) (!nombres.has(i) && v.filter((x) => leeMonto(x).ok).length > v.length * 0.6 ? numeros : letras).push(i);
  }
  let esNombre = null;
  const nombra = (x) => (esNombre ??= creaNombra(filas.flatMap((f, n) => f.filter((y, i) => (nombres.has(i) || !loDice[n]) && y !== '').map(limpio))))(x), queDice = (x) => dichoDe(x, nombra);
  // Un folio suyo, distinto de los demás y parecido a ellos, prueba que es una operación. «2 doctos» o un 12 donde van los folios son la cuenta de los que trae
  const deFolio = [...folios].filter((i) => { const v = hay.map((f) => f[i] ?? '').filter((x) => x !== ''); return v.length > hay.length * 0.3 && new Set(v).size > v.length / 2; }).map((i) => {
    const veces = new Map(); for (const f of filas) if (f[i]) veces.set(f[i], (veces.get(f[i]) ?? 0) + 1);
    return { i, veces, largos: new Set(hay.map((f) => f[i] ?? '').filter((x) => /^\d+$/.test(x)).map((x) => x.length)), formas: new Set(hay.map((f) => (f[i] ?? '').replace(/\d+/g, '9'))) };
  });
  const traeFolio = (f, esCuenta) => deFolio.some(({ i, veces, largos, formas }) => {
    const x = f[i] ?? ''; if (!/\d/.test(x) || PUEDE_SER.test(x) || veces.get(x) !== 1 || esCuenta(x)) return false;
    return /^\d+$/.test(x) ? [-1, 0, 1].some((d) => largos.has(x.length + d)) : formas.has(x.replace(/\d+/g, '9')) || (/[a-z]/i.test(x) && !/\s/.test(x) && !/^\d+[/-]\D*\d/.test(x) && ![...veces.keys()].some((y) => y !== x && y.length > 2 && x.includes(y)));
  });

  // Lo que va sumado, y dónde empieza cada grupo. Así se reconoce un total de cliente, uno de vendedor y el del reporte completo
  const cent = (x) => Math.round(x * 100), lee = (f, i) => (sumas.has(i) ? sumas.get(i)(f[i]) : leeMonto(f[i]).valor ?? null), columnas = [...sumas.keys(), ...numeros];
  const montos = (f) => [...sumas.keys()].filter((i) => llena(f, i)).map((i) => [i, lee(f, i)]);
  const dichosDe = (f) => f.map((x) => (x !== '' && x.length < 80 && PUEDE_SER.test(x) ? queDice(x) : null)), dichosEn = filas.map((f, n) => (loDice[n] ? dichosDe(f) : null));
  const sumaDe = (l) => { const s = new Map(); for (const f of l) for (const [i, x] of montos(f)) s.set(i, (s.get(i) ?? 0) + cent(x ?? 0)); return s; }, todo = sumaDe(normales);
  const datosTal = filas.filter((_, n) => !dichosEn[n]?.some((d) => ['claro', 'solo', 'nombre'].includes(d))), todos = [[todo, normales.length], [sumaDe(datosTal), datosTal.length]];       // el total que viene arriba se compara con todo
  let van = 0, malo = -1, previo = [], ultimoTotal = null; const acum = new Map(columnas.map((i) => [i, 0])), donde = new Map([...sumas.keys()].map((i) => [i, new Map()])), grupos = [];
  const cierra = () => { grupos.push({ van, acum: new Map(acum) }); for (const [i, m] of donde) m.set(acum.get(i), grupos.length - 1); };
  const entra = (f) => { for (const i of columnas) if (llena(f, i)) { const x = lee(f, i); if (x === null && sumas.has(i)) malo = van; acum.set(i, acum.get(i) + cent(x ?? 0)); } van += 1; previo = f; };
  cierra();
  const desde = (g, i) => acum.get(i) - g.acum.get(i);
  const quienSuma = (trae) => {                                                // el grupo cuyo monto es la suma, con un margen de centavos por el redondeo
    if (!trae.length || trae.some(([, x]) => x === null)) return null;
    const igual = (g) => trae.every(([i, x]) => Math.abs(desde(g, i) - cent(x)) <= Math.min(50, (van - g.van) / 2)), [i, x] = trae[0], j = donde.get(i).get(acum.get(i) - cent(x));
    return [grupos[grupos.length - 1], ...(j === undefined ? [] : [grupos[j]]), grupos[0]].find((g) => van > g.van && igual(g)) ?? null;
  };
  const ultimo = loDice.lastIndexOf(false), que = Array(filas.length).fill(null), porVer = [], seguros = new Set(), tramos = Array(filas.length).fill(null), columnaDe = Array(filas.length).fill(-1), netos = new Map(), sinPrueba = new Set(), resueltos = new Set();

  const decide = (f, n) => {
    const primera = f.findIndex((x) => x !== ''), dichos = dichosEn[n] ?? [], enLugar = (i) => i === primera || nombres.has(i) || claves.has(i);
    const busca = (...k) => dichos.findIndex((d, i) => k.includes(d) && enLugar(i)), a = busca('claro', 'solo'), b = a < 0 ? busca('nombre', 'quiza', 'acaba') : a, col = b < 0 ? dichos.findIndex((d) => d === 'claro' || d === 'solo') : b;
    const vacio = col < 0; columnaDe[n] = col; if (vacio && !sinNombre[n]) return [null];
    const dice = dichos[col], claro = dice === 'claro', solo = dice === 'solo', trae = montos(f).filter(([, x]) => x !== 0), g = quienSuma(trae);
    const deTodos = !g && !vacio && trae.length ? todos.find(([s]) => trae.every(([i, x]) => x !== null && cent(x) === s.get(i))) : null, de = g ? van - g.van : deTodos ? deTodos[1] : 0, este = grupos[grupos.length - 1];
    // Qué le falta y qué trae. Muchos totales dicen cuántos documentos son, «Total Uno · 2 doctos», o repiten la sucursal de su grupo: eso no es un dato propio
    const cuantosSon = [van - este.van, van, normales.length], esCuenta = (x) => /^\d+ (doc|fac|reg|par|ren|cli|mov|not|ped|ven)[a-z]*\.?$/.test(limpio(x)) || (/^\d+$/.test(x) && cuantosSon.includes(Number(x)));
    if (traeFolio(f, esCuenta)) return [null, g];
    let vacias = 0, cuentas = 0, repite = 0, propias = 0, deFecha = 0; const otras = letras.filter((i) => i !== col), sigue = filas[n + 1] ?? [];
    for (let i = 0; i < f.length; i++) {
      if (i === col || sumas.has(i) || numeros.includes(i)) continue;
      const suya = otras.includes(i);
      if (!llena(f, i) || dichos[i] === 'solo' || dichos[i] === 'claro') vacias += suya; else if (!suya && leeMonto(f[i]).ok) continue; else if (esCuenta(f[i])) cuentas += suya; else if (f[i] === previo[i] || f[i] === casiTodos.get(i) || (de > 1 && f[i] === sigue[i])) repite += 1; else { propias += 1; deFecha += fechas.has(i); }
    }
    for (const i of otras) if (i >= f.length) vacias += 1;
    if (!vacio && enLugar(col) && !claves.has(col) && dice !== 'acaba' && propias === deFecha) sinPrueba.add(n);          // la fecha no prueba que sea una operación: los subtotales también la traen
    const cifras = numeros.filter((i) => i !== col), sinCifras = cifras.some((i) => !llena(f, i)), cifraPropia = cifras.some((i) => llena(f, i) && !esCuenta(f[i]) && ![g, este, grupos[0]].some((x) => x && desde(x, i) === cent(lee(f, i) ?? NaN)));
    if (vacio) return [de > 1 && !propias && !repite && !cifraPropia ? (otras.length ? 'total' : cifras.length && !sinCifras ? null : n === filas.length - 1 ? 'duda' : null) : null, g];
    if (claves.has(col) && (claro || solo)) return [solo && propias && !nombres.has(col) ? 'duda' : 'total', g];               // «Total» donde iría la fecha o el folio
    const faltaTodo = otras.length > 0 && !propias && !repite && (vacias > 0 || sinCifras), faltaMitad = otras.length > 0 && vacias >= otras.length / 2, nada = !otras.length;
    if (!enLugar(col)) return [!propias && (de > 1 ? vacias > 0 : faltaTodo) ? 'duda' : null, g];
    if (de > 1) return [claro || solo || dice === 'nombre' ? (propias ? 'duda' : 'total') : propias && !vacias ? null : de > 2 && !propias ? 'total' : 'duda', g];
    if (de && !propias && (claro || solo || dice === 'nombre')) {              // el grupo tiene un solo renglón
      if (!repite && (vacias + cuentas > 0 || (nada && (dice === 'nombre' || n > ultimo)))) return ['total', g];
      if (repite) { porVer.push(n); return ['duda', g]; }
    }
    if (claro) return [faltaTodo || nada ? 'total' : 'duda', g];
    if (solo) {
      if (faltaTodo) return [otras.length > 1 || !cifraPropia ? 'total' : 'duda', g];
      if (nada) return [(sinCifras && !cifraPropia) || (n > ultimo && malo >= 0 && trae.every(([i, x]) => cent(x ?? 0) >= (todo.get(i) ?? 0))) ? 'total' : 'duda', g];
      return [faltaMitad || (cuentas > 0 && cuentas === otras.length) ? 'duda' : null, g];
    }
    if (dice === 'acaba') return [faltaTodo ? 'duda' : null, g];
    return [dice === 'nombre' && faltaTodo && malo >= este.van ? 'total' : faltaTodo || faltaMitad || nada ? 'duda' : null, g];
  };
  const letrero = (f) => { const i = f.findIndex((x) => PUEDE_SER.test(x)); return `${i} ${f[i]}`; };
  for (let n = 0; n < filas.length; n++) {
    const f = filas[n]; if (que[n]) continue;
    const [es, g] = loDice[n] || sinNombre[n] ? decide(f, n) : [null]; que[n] = es; if (g) tramos[n] = [g.van, van];
    if (es === 'duda' && !g) { entra(f); cierra(); } else if (es) { cierra(); if (g && van - g.van > 1) seguros.add(letrero(f)); } else entra(f);
    if (es !== 'total') continue;
    // El IVA que va entre el subtotal y el total ya viene dentro del total
    const primero = montos(f).find(([, x]) => x); let m = n + 1, lleva = primero ? cent(primero[1]) : 0;
    while (primero && m < filas.length && !loDice[m] && !esDato(filas[m]) && IMPUESTO.test(limpio(filas[m].find((x) => x !== ''))) && llena(filas[m], primero[0])) { lleva += cent(lee(filas[m], primero[0]) ?? NaN); m += 1; }
    if (m > n + 1 && loDice[m] && Math.abs(cent(lee(filas[m], primero[0]) ?? NaN) - lleva) <= 1) { netos.set(m, n); for (let k = n + 1; k <= m; k++) que[k] = 'total'; }
  }
  for (const n of porVer) if (seguros.has(letrero(filas[n]))) que[n] = 'total';               // si los demás del mismo letrero sí suman, este también

  // El total más amplio es el árbitro. Antes de creerle a la forma de un renglón, se prueba con cuál lectura cuadra el detalle
  const dice = (n) => (columnaDe[n] < 0 ? '' : limpio(filas[n][columnaDe[n]])), esImpuesto = (n) => IMPUESTO.test(limpio(filas[n].find((x) => x !== '') ?? '')), alcance = (n) => (columnaDe[n] < 0 ? 2 : alcanceDe(dice(n), dichosEn[n]?.[columnaDe[n]]));
  const cuenta = (n) => que[n] !== 'total', valorDe = (n, i) => montos(filas[netos.get(n) ?? n]).filter(([j]) => i === undefined || i === j), hayEntre = (a, b, i) => { for (let k = a + 1; k < b; k++) if (cuenta(k) && (i === undefined || (llena(filas[k], i) && lee(filas[k], i) !== 0))) return true; return false; };
  const cuadraCon = (n, s, col) => { const v = valorDe(n, col).filter(([, x]) => x); return v.length > 0 && v.every(([i, x]) => x !== null && Math.abs((s.get(i) ?? 0) - cent(x)) <= Math.min(50, filas.length / 2)); };
  // Con una columna, el total de esa columna: en un estado de resultados, «Total ventas» va a media tabla y abajo siguen los gastos
  const buscaGeneral = (col) => {
    const T = filas.map((_, n) => n).filter((n) => que[n] === 'total' && !esImpuesto(n) && valorDe(n, col).some(([, x]) => x !== 0)); if (!T.length) return [];
    const todoAhora = sumaDe(filas.filter((_, n) => cuenta(n))), si = T.filter((n) => alcance(n) === 3), ultimoDe = (l) => l[l.length - 1], u = ultimoDe(T);
    if (si.length > 1 && !cuadraCon(ultimoDe(si), todoAhora, col) && si.every((n, k) => tramos[n] && (!k || tramos[n][0] >= tramos[si[k - 1]][1]))) return si;       // dos reportes en el mismo archivo, cada uno con el suyo
    if (si.length) return [ultimoDe(si)];
    const todo1 = T.filter((n) => alcance(n) > 1 && cuadraCon(n, todoAhora, col)); if (todo1.length) return [ultimoDe(todo1)];
    const alFinal = !hayEntre(u, filas.length, col), alPrincipio = !hayEntre(-1, T[0], col);
    if (T.length === 1) return alcance(u) > 1 && (alFinal || alPrincipio) ? [u] : [];
    // El último es el de todo el archivo si no es el de su grupo y va pegado al anterior, o si ninguno de los de arriba se llama igual y sí es el de su grupo
    const otros = T.slice(0, -1), deGrupo = otros.some((n) => tramos[n] && dice(n) === dice(u) && alcance(n) >= alcance(u));
    return alFinal && alcance(u) > 1 && !tramos[u]?.[0] && (!hayEntre(ultimoDe(otros), u, col) || !deGrupo) ? [u] : [];
  };
  const porElTotal = [], arbitra = (G, { S = [], ini = 0, fin = filas.length, col } = {}) => {               // devuelve null si no hay nada que decidir, y si cuadra o no con alguna lectura
    const varias = new Map(); for (let n = ini; n < fin; n++) if (que[n] === 'total' && tramos[n]) varias.set(letrero(filas[n]), (varias.get(letrero(filas[n])) ?? 0) + 1);
    const amb = [...filas.keys()].filter((n) => n >= ini && n < fin && !G.includes(n) && !netos.has(n) && ![...netos.values()].includes(n) && loDice[n] && columnaDe[n] >= 0 && !traeFolio(filas[n], (x) => /^\d+$/.test(x) && [van, normales.length].includes(Number(x)))
      && (que[n] !== 'total' || (alcance(n) !== 1 && alcance(n) !== 3 && dichosEn[n][columnaDe[n]] !== 'claro' && !(tramos[n] && (varias.get(letrero(filas[n])) > 1 || dichosEn[n][columnaDe[n]] === 'nombre'))))); if (!amb.length) return null;
    const cols = [...sumas.keys()].filter((i) => (col === undefined || i === col) && !filas.some((f, n) => n >= ini && n < fin && cuenta(n) && llena(f, i) && lee(f, i) === null)), en = (f) => cols.map((i) => (llena(f, i) ? lee(f, i) : null)), fijas = filas.filter((_, n) => n >= ini && n < fin && cuenta(n) && !amb.includes(n) && !G.includes(n)), base = sumaDe(fijas);
    const cierre = cols.map((i) => { const v = G.map((n) => filas[netos.get(n) ?? n]).filter((f) => llena(f, i)).map((f) => lee(f, i)); return v.length ? v.reduce((s, x) => s + x, 0) : null; }); if (!cierre.some((x) => x)) return null;
    const j = juzgaTotales([{ montos: cols.map((i) => (base.get(i) ?? 0) / 100), cuantos: Math.max(1, fijas.length) }, ...amb.map((n) => ({ nombre: filas[n][columnaDe[n]], montos: en(filas[n]), pista: que[n] ?? 'dato', seguro: !que[n] && fin < filas.length ? 'dato' : null })), { nombre: 'Total general', montos: cierre }]);
    if (S.length && (!j.cuadra || !amb.some((_, k) => j.renglones[k + 1].es === 'dato'))) return false;
    if (!j.cuadra) {                                                           // con ninguna lectura cuadra: lo que se dejó fuera se pregunta si contarlo acerca la suma al total
      const i = cierre.findIndex((x) => x), va = (base.get(cols[i]) ?? 0) / 100 + amb.filter(cuenta).reduce((s, n) => s + (en(filas[n])[i] ?? 0), 0);
      for (const n of amb) if (!cuenta(n) && Math.abs(cierre[i] - va - (en(filas[n])[i] ?? 0)) < Math.abs(cierre[i] - va)) que[n] = 'duda';
      return false;
    }
    amb.forEach((n, k) => { const es = j.renglones[k + 1].es; if (es === 'dato') resueltos.add(n); if (es === 'dato' && que[n] === 'total') porElTotal.push(n); que[n] = es === 'dato' ? null : es; }); return true;
  };
  let general = buscaGeneral(); const claroCon = general.length ? arbitra(general) : null;
  if (!claroCon && !(general.length && cuadraCon(general[0], sumaDe(filas.filter((_, n) => cuenta(n)))))) {           // sin total general, o si no cuadra: cada subtotal aclara lo suyo
    let ini = 0, hubo = false; const deUnGrupo = (n) => que[n] === 'total' && !general.includes(n) && columnaDe[n] >= 0 && alcance(n) === 1;
    for (const n of filas.keys()) if (deUnGrupo(n)) { hubo = arbitra([n], { ini, fin: n }) || hubo; ini = n + 1; } else if (que[n] === 'total' && dichosEn[n]?.[columnaDe[n]] === 'nombre') ini = n + 1;
    if (hubo) { general = buscaGeneral(); if (general.length) arbitra(general); }
  }
  const porColumna = () => new Map([...sumas.keys()].map((i) => { const g = general.filter((n) => valorDe(n, i).some(([, x]) => x !== 0)); return [i, g.length ? g : buscaGeneral(i)]; }));
  if (!general.length) for (const [i, g] of porColumna()) if (g.length) arbitra(g, { col: i });
  if (!general.length) {                                                                       // «TOTAL, 300» y al final «Total, 600»: el último puede ser el árbitro de los de arriba
    const u = filas.findLastIndex((f, n) => cuenta(n)); if (que[u] === 'duda' && loDice[u] && alcance(u) === 2 && arbitra([u], { S: [u] })) { que[u] = 'total'; general = [u]; }
  }
  // Si ningún total lo aclaró y no trae nada suyo, se cuenta y se pregunta. Un nombre que sale varias veces y nunca cierra una suma, como «Total Cintalia», sí es un nombre
  if (sinPrueba.size && ![...porColumna().values()].flat().some((n) => cuadraCon(n, sumaDe(filas.filter((_, k) => cuenta(k)))))) {
    const veces = new Map(); for (const n of sinPrueba) { const x = veces.get(dice(n)) ?? { n: 0, cierra: false }; x.n += 1; x.cierra ||= !!tramos[n]; veces.set(dice(n), x); }
    for (const n of sinPrueba) { const x = veces.get(dice(n)); if (que[n] === null && !resueltos.has(n) && (dichosEn[n][columnaDe[n]] !== 'quiza' || x.n < 3 || x.cierra)) que[n] = 'duda'; }
  }
  // Los demás totales, contra lo que va desde el anterior
  const subtotales = [], delTodo = new Set([...porColumna().values()].flat()); let ini = 0;
  for (const n of filas.keys()) if (que[n] === 'total') {
    if (!delTodo.has(n) && !esImpuesto(n) && !netos.has(n) && ![...netos.values()].includes(n) && montos(filas[n]).length) { const tramo = filas.slice(ini, n).filter((_, k) => cuenta(ini + k)); if (tramos[n] || tramo.length) subtotales.push({ n, suma: tramos[n] ? null : sumaDe(tramo), pegado: ini === n }); }
    ini = n + 1;
  }
  // Solo se sabe qué abarca un subtotal si todos son del mismo nivel: uno por grupo, nunca dos seguidos
  const unNivel = !subtotales.some((x) => x.pegado) && new Set(subtotales.map(({ n }) => alcance(n))).size === 1;
  return Object.assign((f, n) => que[n], { general: porColumna(), netos, subtotales: subtotales.map((x) => ({ ...x, unNivel })), porElTotal });
}

// Aplica las columnas confirmadas. `columnas` es la propuesta de proponeColumnas, o { cliente: 0, saldo: 4 } si la persona la cambió.
// `reloj` convierte las fechas en días contados. `heredar` son los campos cuya celda vacía repite la del renglón de arriba, como
// pasa con las celdas combinadas. `esDato` recibe las celdas de un renglón y contesta true si la app conoce ese nombre y sabe que no es
// un total: «Total Enlace internet» está en su presupuesto. `decide` es lo que contestó la persona de un renglón dudoso: { 4: 'dato' } o
// { 4: 'total' }. `ensena` recibe cada celda antes de que entre a una frase, con la clave de su campo ('titulo' si es el nombre de una columna y null si
// nadie escogió esa columna), y regresa lo que se puede enseñar: así los nombres se cambian antes de armar la frase y no después. Devuelve lo leído, lo saltado con su motivo, los renglones de totales que dejó fuera y si cuadran con lo leído.
export function armaRenglones(tabla, propuesta, campos, { reloj, heredar = [], esDato = () => false, decide = {}, ensena = (x) => x } = {}) {
  const de = Object.fromEntries(campos.map((c) => { const x = propuesta.columnas[c.clave]; return [c.clave, typeof x === 'object' ? x?.columna ?? null : x ?? null]; }));
  const faltan = campos.filter((c) => c.obligatorio && de[c.clave] === null);
  if (faltan.length) throw new ErrorDeApp('faltan_columnas', `Falta decir qué columna trae ${enLista(faltan.map((c) => c.nombre.toLowerCase()))}.`);
  if (campos.some((c) => c.tipo === 'fecha' && de[c.clave] !== null) && !reloj) throw new ErrorDeApp('dato_invalido', 'Para leer fechas hace falta el reloj.');

  const inicio = propuesta.encabezado?.renglon ?? 0, cuerpo = tabla.filas.filter((f) => f.renglon > inicio);
  const encabezado = propuesta.encabezado?.celdas ?? null, ancho = encabezado ? encabezado.findLastIndex((c) => c !== '') + 1 : tabla.columnas;
  const usados = campos.filter((c) => de[c.clave] !== null), renglones = [], saltados = [], totales = [];
  const avisos = tabla.avisos.filter((a) => a.renglon === null || a.renglon > inicio).map((a) => ({ ...a }));
  const otra = tabla.filas.filter((f) => propuesta.otra_tabla?.includes(f.renglon) && f.renglon < inicio);
  if (otra.length) avisos.push({ renglon: null, codigo: 'otra_tabla', renglones: otra.map((f) => f.renglon), motivo: `no leí ${cuantos(otra.length, 'renglón', 'renglones')} con montos que ${otra.length === 1 ? 'está' : 'están'} arriba del encabezado, que es el renglón ${inicio}. Si son de otra tabla, ponla en un archivo aparte` });
  const campoDe = new Map(usados.map((x) => [de[x.clave], x.clave])), ve = (x, i) => (x === '' ? '' : String(ensena(x, typeof i === 'string' ? i : campoDe.get(i) ?? null)));
  const comoSeLee = {}, valoresDe = (c) => cuerpo.map((f) => f.celdas[de[c.clave]] ?? '');
  // Cada columna dice cómo vienen sus fechas o sus decimales; la que no lo deja claro sigue a las demás del mismo archivo
  const segunElArchivo = (detecta, tipos) => {
    const deTodas = detecta(usados.filter((c) => tipos.includes(c.tipo)).flatMap(valoresDe));
    return (valores) => { const suya = detecta(valores); return suya.seguro || !deTodas.seguro ? suya : deTodas; };
  };
  const ordenDe = segunElArchivo(detectaOrdenDeFecha, ['fecha']), decimalDe = segunElArchivo(detectaDecimal, ['monto', 'numero']);
  for (const c of usados) {
    const valores = valoresDe(c), columna = encabezado?.[de[c.clave]] ? ve(encabezado[de[c.clave]], 'titulo') : c.nombre, tapa = (x) => ve(x, c.clave);
    if (c.tipo === 'fecha') {
      const { orden, seguro } = ordenDe(valores);
      comoSeLee[c.clave] = (t) => leeFecha(t, { orden, hoy: reloj.fecha(reloj.hoy), ensena: tapa });
      const duda = !seguro && valores.map((v) => [v, comoSeLee[c.clave](v)]).find(([v, r]) => r.ok && /^\D*(\d{1,2})\D(?!\1\D)/.test(v));
      if (duda) avisos.push({ renglon: null, campo: c.clave, motivo: `las fechas de «${columna}» se pueden leer de dos formas; las tomé como día/mes: ${tapa(duda[0])} es ${fechaLarga(duda[1].valor)}` });
    } else if (c.tipo !== 'texto') {
      const { decimal, seguro } = decimalDe(valores);
      comoSeLee[c.clave] = (t) => leeMonto(c.tipo === 'numero' ? t.replace(/ ?(d[ií]as?|pzas?|pz|piezas?)\.?$/i, '') : t, { decimal, ensena: tapa });
      if (!seguro) avisos.push({ renglon: null, campo: c.clave, motivo: `los números de «${columna}» traen tres cifras después del punto; las leí como decimales, no como miles` });
    }
  }
  const textoDeFila = (f) => { const t = f.celdas.map(ve).filter(Boolean).join(' · '); return t.length > 140 ? `${t.slice(0, 140)}…` : t; };
  const salta = (f, codigo, motivo) => saltados.push({ renglon: f.renglon, codigo, motivo, texto: textoDeFila(f) });
  const previo = {}, heredados = {};
  const sumables = usados.filter((x) => x.suma), leeSuma = (c) => (t) => { const r = comoSeLee[c.clave](t); return r.ok ? r.valor : null; };
  // Donde va el folio: la columna que escogió la persona, o la que se llama así aunque la app no la pida
  const folio = eligeCampos({ folio: {} })[0], deFolio = new Set(de.folio !== undefined && de.folio !== null ? [de.folio] : (encabezado ?? []).slice(0, MAX_COLUMNAS).flatMap((x, i) => (x && !['fecha', 'monto', 'numero'].includes(usados.find((y) => de[y.clave] === i)?.tipo) && parecido(x, folio) >= 0.9 ? [i] : [])));
  const queEs = creaBuscaTotales(cuerpo.map((f) => f.celdas), {
    nombres: new Set(usados.filter((c) => ['texto', 'fecha'].includes(c.tipo) && !SON_MARCA.has(c.clave)).map((c) => de[c.clave])), sumas: new Map(sumables.map((c) => [de[c.clave], leeSuma(c)])), esDato, folios: deFolio,
  });
  const montosDe = (f) => Object.fromEntries(sumables.map((c) => [c.clave, leeSuma(c)(f.celdas[de[c.clave]] ?? '')]).filter(([, x]) => x !== null)), dudosos = [];
  const crudos = new Map(), loQueDice = (f) => {                              // `dice` es lo que se enseña; lo que trae el archivo se queda aquí
    const i = [PUEDE_SER, { test: (x) => IMPUESTO.test(sinAdorno(x)) }].map((r) => f.celdas.findIndex((x) => r.test(x))).find((x) => x >= 0) ?? -1, x = { renglon: f.renglon, dice: i < 0 ? '' : ve(f.celdas[i], i), montos: montosDe(f) };
    crudos.set(x, i < 0 ? '' : f.celdas[i]); return x;
  };

  for (const [n, f] of cuerpo.entries()) {
    const celda = (c) => f.celdas[de[c.clave]] ?? '', llenas = f.celdas.filter((x) => x !== ''), parece = { dato: null, total: 'total' }[decide[f.renglon]] ?? (decide[f.renglon] === 'dato' ? null : queEs(f.celdas, n));
    if (encabezado && llenas.length > 1 && f.celdas.every((x, i) => x === (encabezado[i] ?? ''))) { salta(f, 'encabezado', 'repite el encabezado'); continue; }
    if (parece === 'total') {
      totales.push(loQueDice(f));
      salta(f, 'total', 'es un renglón de totales, no un dato');
      continue;
    }
    if (f.celdas.findLastIndex((x) => x !== '') + 1 > ancho) {
      salta(f, 'columnas_de_mas', `trae ${f.celdas.findLastIndex((x) => x !== '') + 1} columnas y la tabla tiene ${ancho}; puede que una coma o un tabulador haya partido un dato`);
      continue;
    }
    const datos = {}, dudas = [], problemas = [], suyos = [];
    let faltaTexto = null;
    for (const c of usados) {
      let t = celda(c);
      if (t === '' && heredar.includes(c.clave) && previo[c.clave] !== undefined) { t = previo[c.clave]; suyos.push(c.clave); }
      if (c.tipo === 'texto') {
        if (/^#+$|^#(N\/A|¡?REF!|¡?VALOR!|VALUE!|¿?NOMBRE\?|NAME\?)$/i.test(t)) { problemas.push(`en «${c.nombre}» trae un error de Excel, ${ve(t, c.clave)}`); continue; }
        datos[c.clave] = t === '' ? null : t;
        if (t === '' && c.obligatorio) { faltaTexto ??= c.clave; problemas.push(`no trae ${c.nombre.toLowerCase()}`); }
        continue;
      }
      const r = comoSeLee[c.clave](t);
      if (r.ok) {
        datos[c.clave] = c.tipo === 'fecha' ? reloj.dia(r.valor) : r.valor;
        if (r.aviso) dudas.push(r.aviso);
      } else if (c.obligatorio) problemas.push(r.vacio ? `no trae ${c.nombre.toLowerCase()}` : `en «${c.nombre}»: ${r.motivo}`);
      else { datos[c.clave] = null; if (!r.vacio) dudas.push(`en «${c.nombre}»: ${r.motivo}; lo dejé sin ese dato`); }
    }
    usados.forEach((c) => { if (celda(c) !== '') previo[c.clave] = celda(c); });
    if (problemas.length) { salta(f, faltaTexto ? `falta_${faltaTexto}` : 'no_se_entiende', problemas.join('; ')); continue; }
    suyos.forEach((k) => { heredados[k] = (heredados[k] || 0) + 1; });
    dudas.forEach((motivo) => avisos.push({ renglon: f.renglon, motivo }));
    if (parece === 'duda') dudosos.push(loQueDice(f));
    renglones.push({ renglon: f.renglon, datos });
  }

  for (const c of campos.filter((k) => heredados[k.clave])) avisos.push({ renglon: null, campo: c.clave, motivo: `en ${cuantos(heredados[c.clave], 'renglón', 'renglones')} ${c.nombre.toLowerCase()} venía vacío y repetí el de arriba` });
  const conSuma = sumables[0], dinero = (x) => pesos(x, { centavos: !Number.isInteger(x) }), suyo = (x) => (conSuma ? x.montos[conSuma.clave] ?? Object.values(x.montos)[0] : undefined), suman = (l) => sumaCentavos(l.map((x) => suyo(x) ?? 0));
  const total = Object.fromEntries(usados.filter((c) => c.suma).map((c) => [c.clave, sumaCentavos(renglones.map((r) => r.datos[c.clave] ?? 0))]));
  const porDice = new Map(); for (const x of dudosos) { const k = crudos.get(x); if (porDice.has(k)) porDice.get(k).push(x); else porDice.set(k, [x]); }
  const pregunta = (l, dicen) => {
    const uno = l.length === 1, monto = suman(l);
    const pasa = monto && conSuma ? `: la suma pasaría de ${dinero(total[conSuma.clave])} a ${dinero(redondea(total[conSuma.clave] - monto, 2))}` : '';
    return { renglon: null, codigo: 'parece_total', renglones: l.map((x) => x.renglon), motivo: `${dicen} y no sé si ${uno ? 'es un total' : 'son totales'}. ${uno ? 'Lo incluí' : 'Los incluí'}${monto && !(uno && !l[0].dice) ? `${uno ? ', con' : ' y suman'} ${dinero(monto)}` : ''}. Si ${uno ? 'es un total, bórralo' : 'son totales, bórralos'} del archivo${pasa}` };
  };
  // Va primero: si es un total, el dinero está contado dos veces
  const preguntas = porDice.size > 3 ? [pregunta(dudosos, `desde el renglón ${dudosos[0].renglon} hay ${numero(dudosos.length)} renglones con la palabra «Total»`)]
    : [...porDice.values()].map((l) => [l[0].dice, l]).map(([dice, l]) => pregunta(l, l.length === 1 ? (dice ? `el renglón ${l[0].renglon} dice «${dice}»` : `el renglón ${l[0].renglon} solo trae un monto, de ${dinero(suyo(l[0]) ?? 0)},`) : `${l.length > 6 ? `${numero(l.length)} renglones, desde el ${l[0].renglon},` : `los renglones ${enLista(l.map((x) => String(x.renglon)))}`} dicen «${dice}»`));
  // Contra el total general, que es el de todo el archivo. Un subtotal se compara con lo suyo y no prueba que el archivo esté completo
  const control = {}, esImpuesto = (x) => IMPUESTO.test(sinAdorno(crudos.get(x))), deVerdad = totales.filter((x) => !esImpuesto(x)), impuestos = totales.filter(esImpuesto);
  // Un centavo ya es diferencia; menos de uno, no: los montos de Excel traen más decimales. Se redondea porque 300.01 menos 300 da 0.00999
  const compara = (archivo, leido) => ({ archivo, leido, diferencia: redondea(leido - archivo, 2), cuadra: redondea(Math.abs(leido - archivo), 4) < 0.01 }), delArchivo = (n) => montosDe(cuerpo[queEs.netos.get(n) ?? n]);
  for (const clave of Object.keys(total)) { const v = (queEs.general.get(de[clave]) ?? []).map((n) => delArchivo(n)[clave]).filter((x) => x !== undefined); if (v.length) control[clave] = compara(sumaCentavos(v), total[clave]); }
  const subtotales = !conSuma ? [] : queEs.subtotales.flatMap(({ n, suma, unNivel }) => { const x = totales.find((y) => y.renglon === cuerpo[n].renglon), v = x && suyo(x); return v === undefined ? [] : [{ renglon: x.renglon, dice: x.dice, ...compara(v, suma && unNivel ? (suma.get(de[conSuma.clave]) ?? 0) / 100 : v), ...(suma && !unNivel && { leido: null, diferencia: null, cuadra: null }) }]; });
  const flojos = control[conSuma?.clave]?.cuadra || !renglones.length ? [] : subtotales.filter((x) => x.cuadra === false);
  const cierre = control[conSuma?.clave] ?? Object.values(control)[0], falta = cierre && redondea(cierre.archivo - cierre.leido, 2);
  const cuadre = !cierre ? '' : cierre.cuadra ? `Cuadra con el total del archivo: ${dinero(cierre.archivo)}.` : `El detalle suma ${dinero(cierre.leido)} y el total general dice ${dinero(cierre.archivo)}. ${falta > 0 ? `Faltan ${dinero(falta)}` : `Hay ${dinero(-falta)} de más`} por explicar.`;
  if (flojos.length) preguntas.push({ renglon: null, codigo: 'subtotal_no_cuadra', renglones: flojos.map((x) => x.renglon), motivo: flojos.length === 1 ? `el renglón ${flojos[0].renglon} dice «${flojos[0].dice}» por ${dinero(flojos[0].archivo)}, pero sus renglones suman ${dinero(flojos[0].leido)}`
    : `${numero(flojos.length)} subtotales no son la suma de sus renglones. El primero es el renglón ${flojos[0].renglon}: dice ${dinero(flojos[0].archivo)} y suman ${dinero(flojos[0].leido)}` });
  // Parecían totales, pero el total general prueba que son operaciones: se cuentan y se dice
  const contados = queEs.porElTotal.map((n) => cuerpo[n]).filter((f) => renglones.some((r) => r.renglon === f.renglon) && !decide[f.renglon]).map(loQueDice);
  if (contados.length) preguntas.push({ renglon: null, codigo: 'cuenta_por_el_total', renglones: contados.map((x) => x.renglon), motivo: `${contados.length === 1 ? `el renglón ${contados[0].renglon} dice «${contados[0].dice}» y lo conté como los demás` : `${contados.length > 6 ? `${numero(contados.length)} renglones, desde el ${contados[0].renglon},` : `los renglones ${enLista(contados.map((x) => String(x.renglon)))}`} parecen totales y los conté como los demás`}, porque así la suma cuadra con el total general` });
  const sinDueno = saltados.filter((s) => s.codigo.startsWith('falta_')), clave = sinDueno[0]?.codigo.slice(6);
  const reporte = {
    renglones, leidos: renglones.length, saltados, vacios: tabla.vacios.length, arriba: tabla.filas.length - cuerpo.length,
    avisos: [...preguntas, ...avisos], total, control, cuadre, subtotales, totales,
    dudosos: dudosos.map((x) => ({ ...x, contado: conSuma ? total[conSuma.clave] : null, fuera: conSuma ? redondea(total[conSuma.clave] - (suyo(x) ?? 0), 2) : null })),       // cuánto suma el archivo si se cuenta y si se deja fuera
    // Si a muchos les falta el mismo dato, quizá el reporte lo escribe solo en el primero de cada grupo
    sugiere_heredar: clave && !heredar.includes(clave) && sinDueno.length > cuerpo.length * 0.2 && renglones.length ? clave : null,
  };
  const deDatos = saltados.filter((s) => s.codigo !== 'total' && s.codigo !== 'encabezado').length;
  const deEste = (x) => `el ${x.renglon}${suyo(x) ? ` (${dinero(suyo(x))})` : ''}`, entreTodos = suman(deVerdad), mayor = deVerdad.reduce((m, x) => Math.max(m, suyo(x) ?? 0), 0);
  const deTodo = mayor === total[conSuma?.clave] || Math.abs(entreTodos - 2 * mayor) < 0.01;                 // si uno es el total de los demás, sumarlos no dice nada
  reporte.fuera = [!deVerdad.length ? '' : deVerdad.length === 1 ? `Dejé fuera el renglón ${deVerdad[0].renglon}${suyo(deVerdad[0]) ? `, de ${dinero(suyo(deVerdad[0]))}` : ''}, porque es un total.`
    : `Dejé fuera ${numero(deVerdad.length)} renglones porque son totales${deVerdad.length < 5 ? `: ${enLista(deVerdad.map(deEste))}` : !entreTodos ? '' : deTodo ? `. El mayor es de ${dinero(mayor)}` : `. Juntos suman ${dinero(entreTodos)}`}.`,
  !impuestos.length ? '' : impuestos.length === 1 ? `También dejé fuera el renglón ${impuestos[0].renglon}, que dice «${impuestos[0].dice}»${suyo(impuestos[0]) ? ` y trae ${dinero(suyo(impuestos[0]))}` : ''}, porque es un ${/desc/i.test(crudos.get(impuestos[0])) ? 'descuento' : 'impuesto'} sobre el total.`
    : `También dejé fuera ${numero(impuestos.length)} renglones de impuestos o descuentos sobre el total${suman(impuestos) ? `, que suman ${dinero(suman(impuestos))}` : ''}.`].filter(Boolean).join(' ');
  reporte.frase = [!renglones.length ? 'No pude leer ningún renglón.' : `Leí ${cuantos(renglones.length, 'renglón', 'renglones')}${conSuma ? ` que ${renglones.length === 1 ? 'suma' : 'suman'} ${dinero(total[conSuma.clave])}` : ''}.`,
    renglones.length && deDatos ? `Me salté ${numero(deDatos)}.` : '', reporte.fuera, otra.length ? `No leí ${cuantos(otra.length, 'renglón', 'renglones')} con montos que ${otra.length === 1 ? 'está' : 'están'} arriba del encabezado.` : '', renglones.length && !deDatos && !totales.length && !otra.length ? 'No me salté ninguno.' : ''].filter(Boolean).join(' ');
  return reporte;
}
