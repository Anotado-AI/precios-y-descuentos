// Las herramientas que leen, revisan, acomodan y arman. Cada defecto de los datos se hace a propósito y se espera que lo encuentren.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { deflateRawSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { runInNewContext } from 'node:vm';
import * as M from '../motor/index.js';
import { clave, dimeReporte, hojasDe, lee } from '../herramientas/lee.mjs';
import { nombrador } from '../herramientas/nombres.mjs';
import { catalogo } from '../herramientas/que_da.mjs';
import { enPalabras, nombreParejo, revisa as revisaDe } from '../herramientas/revisa.mjs';
import { claveQueSigue, compacta, conCapturas, conNombresDeMes, contestaFila, entradasDe, mesEscrito, mesQueRige, minimoDe, nombreDeMes } from '../herramientas/entradas.js';
import { empaca, pagina, politica, quedanCostos, revisaPagina, sinCostos } from '../herramientas/arma.mjs';

/** Con números propios: si se corre en la carpeta de la persona, la lista que haya en datos/ es de otra empresa. */
const revisa = (t, o = {}) => revisaDe(t, { N: nombrador(t), ...o });
const HOY = '2026-12-10', AQUI = fileURLToPath(new URL('.', import.meta.url)), dos = (n) => String(n).padStart(2, '0');
const carpeta = mkdtempSync(join(tmpdir(), 'precios-')); test.after(() => rmSync(carpeta, { recursive: true, force: true }));

/** Una ferretería de tres clientes y tres productos, con 12 meses parejos: de diciembre de 2025 a noviembre de 2026. */
function ferreteria(cambia = () => {}) {
  const ventas = []; let folio = 0;
  for (let i = 0; i < 12; i += 1) for (const [cliente, producto, cantidad, precio] of [['1', 'A', 100, 92], ['1', 'B', 10, 200], ['2', 'A', 60, 100], ['2', 'C', 40, 50], ['3', 'A', 150, 95], ['3', 'B', 20, 190]]) for (const dia of [4, 26]) { const y = i ? 2026 : 2025, m = i || 12; folio += 1; ventas.push({ fecha: `${y}-${dos(m)}-${dos(dia)}`, folio: String(folio), cliente, producto, cantidad: cantidad / 2, importe: (cantidad / 2) * precio }); }
  const t = { empresa: 'Ferretería La Tuerca Floja', datos_hasta: '2026-11-30', parametros: { tasa_anual_pct: 14 }, lineas: [{ id: 'H', nombre: 'Herramienta', margen_minimo_pct: 20 }],
    productos: [{ id: 'A', nombre: 'Martillo', linea: 'H', lista: 100, costo: 58 }, { id: 'B', nombre: 'Taladro', linea: 'H', lista: 200, costo: 140 }, { id: 'C', nombre: 'Pinzas', linea: 'H', lista: 50, costo: 30 }],
    clientes: [{ id: '1', nombre: 'Obras del Norte', vendedor: 'Eva Luna', plazo: 45 }, { id: '2', nombre: 'Casa Méndez', vendedor: 'Eva Luna', plazo: 0 }, { id: '3', nombre: 'Taller Rivas', vendedor: 'Iván Soto', plazo: 30 }],
    ventas, cambios: [{ producto: 'A', desde: '2025-12-01', costo: 58, lista: 100 }], cargos: [], solicitudes: [], control: [{ mes: '2026-11', facturado: 9200 + 2000 + 6000 + 2000 + 14250 + 3800 }] };
  cambia(t); return t;
}
const codigos = (t, donde = 'errores') => revisa(t, { hoy: HOY })[donde].map((x) => x.codigo), prepara = (t) => M.prepara(entradasDe(t, { hoy: HOY }));

// ---------- leer
/** Un .xlsx de verdad, hecho a mano: un zip con sus hojas. */
function excel(ruta, hojas) {
  const x = (t) => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;'), col = (i) => String.fromCharCode(65 + i), partes = [['xl/workbook.xml', `<workbook><sheets>${hojas.map((h, i) => `<sheet name="${x(h.nombre)}" sheetId="${i + 1}" r:id="r${i + 1}"/>`).join('')}</sheets></workbook>`], ['xl/_rels/workbook.xml.rels', `<Relationships>${hojas.map((_, i) => `<Relationship Id="r${i + 1}" Target="worksheets/s${i + 1}.xml"/>`).join('')}</Relationships>`], ['xl/styles.xml', '<styleSheet><numFmts count="1"><numFmt numFmtId="170" formatCode="dd/mm/yyyy"/></numFmts><cellXfs count="2"><xf numFmtId="0"/><xf numFmtId="170"/></cellXfs></styleSheet>']];
  hojas.forEach((h, i) => partes.push([`xl/worksheets/s${i + 1}.xml`, `<worksheet><sheetData>${h.filas.map((f, r) => `<row r="${r + 1}">${f.map((v, c) => (v === null ? '' : v instanceof Date ? `<c r="${col(c)}${r + 1}" s="1"><v>${v.getTime() / 864e5 + 25569}</v></c>` : typeof v === 'number' ? `<c r="${col(c)}${r + 1}"><v>${v}</v></c>` : `<c r="${col(c)}${r + 1}" t="inlineStr"><is><t>${x(v)}</t></is></c>`)).join('')}</row>`).join('')}</sheetData></worksheet>`]));
  const trozos = [], indice = []; let va = 0;
  for (const [n, t] of partes) { const nombre = Buffer.from(n), d = deflateRawSync(Buffer.from(t)), a = Buffer.alloc(30), b = Buffer.alloc(46); a.writeUInt32LE(0x04034b50, 0); a.writeUInt16LE(8, 8); a.writeUInt32LE(d.length, 18); a.writeUInt16LE(nombre.length, 26); b.writeUInt32LE(0x02014b50, 0); b.writeUInt16LE(8, 10); b.writeUInt32LE(d.length, 20); b.writeUInt16LE(nombre.length, 28); b.writeUInt32LE(va, 42); trozos.push(a, nombre, d); indice.push(b, nombre); va += 30 + nombre.length + d.length; }
  const i = Buffer.concat(indice), f = Buffer.alloc(22); f.writeUInt32LE(0x06054b50, 0); f.writeUInt16LE(partes.length, 8); f.writeUInt16LE(partes.length, 10); f.writeUInt32LE(i.length, 12); f.writeUInt32LE(va, 16); writeFileSync(ruta, Buffer.concat([...trozos, i, f]));
}
test('Lee un Excel con título arriba, fechas de verdad, claves con ceros y renglón de total', () => {
  const r = join(carpeta, 'ventas.xlsx');
  excel(r, [{ nombre: 'Ventas & más', filas: [['Ferretería La Tuerca Floja'], [null], ['Fecha', 'Cve. cliente', 'Artículo', 'Cant.', 'Importe'], [new Date('2026-11-04'), '00012', 'A-1', 5, 460.5], [new Date('2026-11-30'), 12, 'a-1 ', 2, 184], ['Total', null, null, 7, 644.5]] }]);
  assert.deepEqual(hojasDe(r).map((h) => h.nombre), ['Ventas & más']);
  const { renglones, reporte } = lee(r, { columnas: { fecha: 'Fecha', cliente: 'Cve. cliente', producto: 'Artículo', cantidad: 'Cant.', importe: 'Importe' } });
  assert.deepEqual(renglones.map(({ _renglon, ...x }) => ({ ...x, cliente: clave(x.cliente), producto: clave(x.producto) })), [{ fecha: '2026-11-04', cliente: '12', producto: 'A-1', cantidad: 5, importe: 460.5 }, { fecha: '2026-11-30', cliente: '12', producto: 'A-1', cantidad: 2, importe: 184 }]);
  assert.equal(reporte.control.importe.cuadra, true); const dice = dimeReporte('Ventas', reporte); assert.match(dice, /^Ventas: Leí 2 renglones que suman \$644\.50\./); assert.equal(dice.match(/Dejé fuera el renglón 6, /g)?.length, 1); assert.doesNotMatch(dice, /No me salté ninguno/);
});
test('Una venta que dice «TOTAL» en otra columna, como la marca, entra o se dice cuál quedó fuera', () => {
  const r = join(carpeta, 'aceite.csv'); writeFileSync(r, ['Fecha,Cliente,Producto,Marca,Cantidad,Importe', '2026-11-04,101,A-1,TOTAL,10,2300.50', '2026-11-05,102,A-2,Quartz,5,1150.25', '2026-11-06,103,A-3,Roja,2,400', 'Total,,,,17,3850.75'].join('\n'));
  const { renglones, reporte } = lee(r, { columnas: { fecha: 'Fecha', cliente: 'Cliente', producto: 'Producto', marca: 'Marca', cantidad: 'Cantidad', importe: 'Importe' } }), dice = dimeReporte('Ventas', reporte);
  assert.ok(renglones.some((x) => x.importe === 2300.5) || /Dejé fuera 2 renglones, .*: 2 y 5\./.test(dice), dice); assert.ok(!renglones.some((x) => x.importe === 3850.75)); assert.doesNotMatch(dice, /No me salté ninguno/);
});
test('Con varias hojas pide que se diga cuál, y si falta una columna dice cuáles hay', () => {
  const r = join(carpeta, 'libro.xlsx'), filas = [['Clave', 'Nombre'], ['1', 'Uno']]; excel(r, [{ nombre: 'Enero', filas }, { nombre: 'Febrero', filas }]);
  assert.throws(() => lee(r, { columnas: { id: 'Clave' } }), /tiene 2 hojas: 1, Enero; 2, Febrero/); assert.throws(() => lee(r, { hoja: 'Enero', columnas: { id: 'Clave', costo: 'Costo' } }), /no está la columna «Costo». Están: 1, Clave · 2, Nombre/);
  assert.equal(lee(r, { hoja: 'febrero', columnas: { id: 'Clave', nombre: 'Nombre' } }).renglones[0].nombre, 'Uno');
});
test('Unas notas a mano leídas como monto no se pierden calladas: lo avisa y dice cómo pedirlas', () => {
  const r = join(carpeta, 'cuaderno.csv'); writeFileSync(r, 'Fecha,Notas\n04/11/2026,12% por 3 meses\n05/11/2026,\n06/11/2026,Ya se le dijo\n');
  const mal = lee(r, { columnas: { fecha: 'Fecha', 'notas?': 2 } }), bien = lee(r, { columnas: { fecha: 'Fecha', 'notas?': { de: 2, tipo: 'texto' } } });
  assert.match(dimeReporte('cuaderno', mal.reporte), /«columna 2» en 2 renglones y lo dejé vacío: esperaba un monto\. .*\{ de: 2, tipo: 'texto' \}/); assert.deepEqual(bien.renglones.map((x) => x.notas), ['12% por 3 meses', null, 'Ya se le dijo']); assert.deepEqual(bien.reporte.avisos.filter((x) => /vacío/.test(x.motivo)), []);
});
test('Lee un CSV de Excel en español, con punto y coma y acentos viejos', () => {
  const r = join(carpeta, 'lista.csv'); writeFileSync(r, Buffer.from('CLAVE;DESCRIPCIÓN;PRECIO\r\n007;Cincel de ½ pulgada;"$1,250.50"\r\n008;Broca;\r\n', 'latin1'));
  const { renglones } = lee(r, { columnas: { id: 'CLAVE', nombre: 'Descripción', 'lista?': 'precio' } }); assert.equal(renglones[0].nombre, 'Cincel de ½ pulgada'); assert.equal(renglones[0].lista, 1250.5); assert.equal(renglones.length, 2); assert.equal(renglones[1].lista ?? null, null);
});

// ---------- revisar
test('Unos datos sanos no traen errores ni avisos', () => { const r = revisa(ferreteria(), { hoy: HOY }); assert.deepEqual(r.errores, []); assert.deepEqual(r.avisos.map((x) => x.codigo), []); });
const DEFECTOS = [
  ['El importe trae IVA', 'venta_con_iva', (t) => t.ventas.forEach((v) => { v.importe *= 1.16; }), 'errores'],
  ['La lista trae IVA', 'lista_con_iva', (t) => { t.productos.forEach((p) => { p.lista *= 1.16; }); t.cambios = [{ producto: 'A', desde: '2025-12-01', costo: 58, lista: 116 }]; }, 'errores'],
  ['La misma clave se factura por caja y por pieza', 'unidades_revueltas', (t) => { const v = t.ventas.find((x) => x.producto === 'C'); v.cantidad = 1; }, 'errores'],
  ['Un archivo cargado dos veces', 'archivo_repetido', (t) => t.ventas.push(...t.ventas.filter((v) => v.fecha.startsWith('2026-05')).map((v) => ({ ...v }))), 'errores'],
  ['Un renglón repetido', 'renglon_repetido', (t) => t.ventas.push({ ...t.ventas[5] }), 'avisos'],
  ['Falta un mes', 'mes_sin_ventas', (t) => { t.ventas = t.ventas.filter((v) => !v.fecha.startsWith('2026-04')); }, 'errores'],
  ['El último mes está a medias', 'corte_sin_ventas', (t) => { t.ventas = t.ventas.filter((v) => v.fecha < '2026-11-10'); t.control = [{ mes: '2026-10', facturado: 37250 }]; }, 'avisos'],
  ['No cuadra con el reporte de la persona', 'no_cuadra_con_su_sistema', (t) => { t.control[0].facturado += 5000; }, 'errores'],
  ['Una devolución contada dos veces', 'devolucion_dos_veces', (t) => { t.ventas.push({ fecha: '2026-06-20', cliente: '1', producto: 'A', cantidad: -5, importe: -460 }); t.cargos.push({ fecha: '2026-06-22', cliente: '1', tipo: 'nota', monto: 460, corrige_precio: false }); }, 'errores'],
  ['Notas en negativo', 'cargo_negativo', (t) => t.cargos.push({ fecha: '2026-06-22', cliente: '1', tipo: 'nota', monto: -100, corrige_precio: true }), 'errores'],
  ['Productos sin costo', 'productos_sin_costo', (t) => { t.productos[1].costo = null; }, 'avisos'],
  ['Ningún producto trae costo', 'sin_costos', (t) => { t.productos.forEach((p) => { p.costo = null; }); t.cambios = []; }, 'errores'],
  ['Un costo en cero', 'cero_por_vacio', (t) => { t.productos[1].costo = 0; }, 'errores'],
  ['La tasa en fracción', 'porcentaje_en_fraccion', (t) => { t.parametros.tasa_anual_pct = 0.14; }, 'errores'],
  ['Un cliente con dos claves', 'cliente_con_dos_claves', (t) => t.clientes.push({ id: '9', nombre: 'OBRAS DEL NORTE, S.A. DE C.V.', vendedor: 'Eva Luna', plazo: 45 }), 'avisos'],
  ['El público en general sin marcar', 'mostrador', (t) => { t.clientes[1].nombre = 'PÚBLICO EN GENERAL'; }, 'avisos'],
  ['Un cliente que no está en la lista', 'cliente_fuera_de_lista', (t) => { t.clientes.pop(); }, 'avisos'],
  ['Una fecha con el día y el mes cambiados', 'venta_despues_del_corte', (t) => { t.ventas[3].fecha = '2027-04-01'; }, 'errores'],
  ['Números escritos como texto', 'numero_como_texto', (t) => { t.productos[0].costo = '58.00'; }, 'errores'],
  ['Pide menos de lo que ya tiene', 'solicitud_menor_que_hoy', (t) => t.solicitudes.push({ id: 1, fecha: '2026-12-03', cliente: '1', meses: 3, renglones: [{ producto: 'A', descuento_pedido_pct: 5 }] }), 'avisos'],
  ['El volumen es de todo el periodo', 'solicitud_volumen', (t) => t.solicitudes.push({ id: 1, fecha: '2026-12-03', cliente: '1', meses: 3, renglones: [{ producto: 'A', descuento_pedido_pct: 12, volumen_prometido: 1500 }] }), 'avisos'],
  ['Un producto sin lista que el cliente nunca compró', 'solicitud_sin_lista', (t) => { t.productos[2].lista = null; t.solicitudes.push({ id: 1, fecha: '2026-12-03', cliente: '1', meses: 3, renglones: [{ producto: 'C', precio_pedido: 45 }] }); }, 'errores'],
  ['Una solicitud que no dice en qué productos', 'solicitud_vacia', (t) => t.solicitudes.push({ id: 1, fecha: '2026-12-03', cliente: '1', meses: 3, descuento_pct: 12 }), 'errores'],
  ['Un descuento en una línea que no existe', 'solicitud_linea', (t) => t.solicitudes.push(trato({ en: 'linea', linea: 'Z' })), 'errores'],
  ['Una condición de una línea que no existe', 'condicion_linea', (t) => { t.condiciones = [{ cliente: '1', linea: 'Z', descuento_pct: 8 }]; }, 'errores'],
  ['Medir en toda la compra una promesa en piezas', 'solicitud_mide', (t) => t.solicitudes.push(trato({ mide: 'todo', promete_pesos_al_mes: null })), 'errores'],
  ['Contar con una clave que no existe', 'solicitud_cuenta_con', (t) => t.solicitudes.push(trato({ cuenta_con: ['47'] })), 'errores'],
  ['Una promesa medida aparte, sin sus montos', 'solicitud_medido', (t) => t.solicitudes.push(trato({ medido: { prometido: '35 mil', comprado: 30000 } })), 'errores'],
  ['Una promesa que cierra después del descuento', 'solicitud_medido_hasta', (t) => t.solicitudes.push(trato({ medido: { prometido: 36000, comprado: 30000, hasta: '2026-12' } })), 'errores'],
  ['Una promesa que cierra en un mes escrito de otra forma', 'solicitud_medido_hasta', (t) => t.solicitudes.push(trato({ medido: { prometido: 36000, comprado: 30000, hasta: 'en octubre' } })), 'errores'],
  ['Un descuento en todo a quien nunca ha comprado', 'solicitud_sin_compras', (t) => { t.clientes.push({ id: '8', nombre: 'Muebles Sol', vendedor: 'Eva Luna', plazo: 0 }); t.solicitudes.push(trato({ cliente: '8' })); }, 'avisos'],
  ['Un descuento autorizado sin el que tenía antes', 'sin_descuento_anterior', (t) => t.solicitudes.push(trato({ descuento_actual_pct: undefined })), 'avisos'],
  ['El costo a ojo, en fracción', 'porcentaje_en_fraccion', (t) => { t.lineas[0].costo_pct_de_lista = 0.6; }, 'errores'],
  ['Un costo a ojo más alto que la lista', 'costo_pct_imposible', (t) => { t.productos[1].costo_pct_de_lista = 105; }, 'errores'],
  ['El límite del vendedor, en fracción', 'limite_del_vendedor', (t) => { t.parametros.vendedor_pct = 0.1; }, 'errores'],
  ['El tope de un producto, arriba de su lista', 'limite_del_vendedor', (t) => { t.productos[0].vendedor_hasta = 120; }, 'errores'],
  ['No se sabe si el margen mínimo es antes o después de flete', 'minimo_antes_o_despues', (t) => t.cargos.push({ fecha: '2026-10-05', cliente: '1', tipo: 'flete', monto: 9000 }), 'avisos'],
  ['Un margen que ya no deja lugar para el costo', 'margen_imposible', (t) => { t.lineas[0].margen_minimo_pct = 90; t.parametros.minimo_despues_de_cargos = true; t.cargos.push({ fecha: '2026-10-05', cliente: '1', tipo: 'flete', monto: 44700 }); }, 'errores'],
];
/** «12% en todo» a Obras del Norte, de septiembre a noviembre, a cambio de $12,000 al mes. Compra $9,200 + $2,000 = $11,200 al mes, y pagaba 8% menos que la lista. */
function trato(mas = {}, d = {}) { return { id: 1, fecha: '2026-08-20', cliente: '1', meses: 3, en: 'todo', descuento_pct: 12, descuento_actual_pct: 8, promete_pesos_al_mes: 12000, decision: { fecha: '2026-08-21', estado: 'autorizada', desde: '2026-09-01', meses: 3, condicion: '', ...d }, ...mas }; }
const conTrato = (mas, d, cambia = () => {}) => ferreteria((t) => { t.solicitudes.push(trato(mas, d)); cambia(t); }), mide = (t) => { const b = prepara(t); return M.cumplimiento(b, b.solicitudes[0]); };
for (const [que, codigo, cambia, donde] of DEFECTOS) test(`Encuentra el defecto: ${que}`, () => { const c = codigos(ferreteria(cambia), donde); assert.ok(c.includes(codigo), `esperaba ${codigo} y salió ${c.join(', ') || 'nada'}`); });
test('Lo que la persona ya explicó deja de salir como pendiente', () => { const t = ferreteria((x) => { x.productos[1].costo = null; x.revisado = { productos_sin_costo: 'Es un servicio' }; }), r = revisa(t, { hoy: HOY }); assert.deepEqual(r.avisos, []); assert.equal(r.ya_revisado[0].codigo, 'productos_sin_costo'); assert.doesNotMatch(enPalabras(r), /servicio|texto reservado/); assert.equal(revisa(t, { hoy: HOY, N: nombrador(t, { ve: true }) }).ya_revisado[0].razon, 'Es un servicio'); });
test('La promesa puede cerrar en cualquier mes del descuento, y llega al motor como número de mes', () => {
  for (const hasta of ['2026-09', '2026-10', '2026-11']) assert.ok(!codigos(conTrato({ medido: { prometido: 36000, comprado: 30000, hasta } })).includes('solicitud_medido_hasta'), hasta);
  assert.equal(mesEscrito('2026-10'), 2026 * 12 + 9); assert.equal(mesEscrito('octubre'), null); assert.equal(entradasDe(conTrato({ medido: { prometido: 36000, comprado: 30000, hasta: '2026-10' } }), { hoy: HOY }).solicitudes[0].medido.hasta, 2026 * 12 + 9);
});
test('Los cargos de una clave que se dejó de usar cuentan con los de la clave que quedó', () => {
  // La 9 es la clave vieja de Obras del Norte y ya no compra: su flete va contra los $134,400 que compró la 1 en el año, no contra cero
  const con = (monto, mas) => codigos(ferreteria((t) => { t.clientes.push({ id: '9', nombre: 'Obras del Norte', ...mas }); t.cargos.push({ fecha: '2026-10-05', cliente: '9', tipo: 'flete', monto }); }), 'avisos').includes('cargo_muy_alto');
  assert.deepEqual([con(5000, { mismo_que: '1' }), con(60000, { mismo_que: '1' }), con(5000, {})], [false, true, true]);
});
test('El mismo nombre, escrito de otra forma', () => { assert.equal(nombreParejo('Ferretería El Tornillo Feliz, S.A. de C.V.'), nombreParejo('FERRETERIA EL TORNILLO FELIZ SA DE CV')); assert.equal(nombreParejo('Casa Ríos S. de R.L. de C.V.'), nombreParejo('casa rios')); assert.notEqual(nombreParejo('Casa Ríos 1'), nombreParejo('Casa Ríos 2')); });

test('Que a un cliente le falte su condición en un producto es normal: no es un pendiente', () => { assert.deepEqual(codigos(ferreteria((t) => { t.condiciones = [{ cliente: '1', producto: 'A', desde: '2025-12-01', descuento_pct: 8 }]; }), 'avisos'), []); });
test('Si otra clave del mismo dueño cambia el resultado, lo pregunta. Con la respuesta, o con la duda apuntada, deja de preguntar', () => {
  // La 1 compró $33,600 de $36,000. La 9, con el mismo RFC, compró 50 × $90 = $4,500 en octubre: juntas, $38,100
  const con = (mas, piezas = 50) => { const t = conTrato(mas, {}, (x) => { x.clientes[0].rfc = 'ONO010101AB1'; x.clientes.push({ id: '9', nombre: 'Bodega Centro', rfc: 'ONO-010101-AB1', vendedor: 'Eva Luna', plazo: 0 }); x.ventas.push({ fecha: '2026-10-15', cliente: '9', producto: 'A', cantidad: piezas, importe: piezas * 90 }); }), r = revisa(t, { hoy: HOY }); return [mide(t).estado, r.avisos.find((x) => x.codigo === 'promesa_entre_dos_claves')?.ejemplos[0] ?? null]; };
  assert.deepEqual(con({}), ['no_cumplio', 'Solicitud 1: Cliente 1, clave 1, prometió $36,000. Sola compró $33,600; con Cliente 4, clave 9, $38,100']);
  assert.deepEqual(con({ cuenta_con: ['9'] }), ['cumplio', null]); assert.deepEqual(con({ duda: '¿También cuenta lo que compra Bodega Centro?' }), ['en_duda', null]);
  const pregunta = (mas) => codigos(conTrato(mas, {}, (x) => { x.clientes[0].rfc = 'ONO010101AB1'; x.clientes.push({ id: '9', nombre: 'Bodega Centro', rfc: 'ONO010101AB1', vendedor: 'Eva Luna', plazo: 0 }); }), 'avisos').includes('cliente_con_dos_claves'); assert.deepEqual([pregunta({}), pregunta({ cuenta_con: ['9'] })], [true, false]);
  assert.deepEqual(con({}, 10), ['no_cumplio', null]);                              // con $900 más tampoco llega: no cambia nada, así que no se pregunta
});
test('Dos nombres que se parecen también se preguntan, aunque falte el RFC', () => { const t = conTrato({}, {}, (x) => { x.clientes.push({ id: '9', nombre: 'Obras Norte, sucursal Centro', vendedor: 'Eva Luna', plazo: 0 }); x.ventas.push({ fecha: '2026-10-15', cliente: '9', producto: 'A', cantidad: 50, importe: 4500 }); }); assert.ok(codigos(t, 'avisos').includes('promesa_entre_dos_claves')); });
test('Si el cuaderno dice que ya cumplió y las ventas dicen que no, pide buscar la causa', () => { assert.ok(codigos(conTrato({}, { condicion: '12 mil al mes. Eva dice que ya cumplió' }), 'avisos').includes('dice_que_cumplio')); assert.ok(!codigos(conTrato({ promete_pesos_al_mes: 11000 }, { condicion: 'Eva dice que ya cumplió' }), 'avisos').includes('dice_que_cumplio')); });
test('Cuando falta el descuento de antes, dice cuál va a tomar y cuál se repite más', () => {
  // Compraba el martillo dos veces al mes con 8% y el taladro una vez al mes, a la lista
  const t = conTrato({ descuento_actual_pct: undefined }, {}, (x) => { x.ventas = x.ventas.filter((v) => !(v.producto === 'B' && v.fecha.endsWith('-26'))); x.control = []; }); assert.equal(revisa(t, { hoy: HOY }).avisos.find((x) => x.codigo === 'sin_descuento_anterior').ejemplos[0], 'Solicitud 1, Cliente 1, clave 1: la app toma de 0% a 8%, según el producto. Lo que más se repite en sus compras de antes es 8%');
  assert.ok(!codigos(conTrato({ descuento_actual_pct: undefined }, {}, (x) => { x.condiciones = [{ cliente: '1', desde: '2026-01-01', descuento_pct: 8 }]; }), 'avisos').includes('sin_descuento_anterior'));      // ya lo dice una condición de antes
});

// ---------- acomodar
test('La venta, el costo y el mínimo llegan al motor como son', () => {
  const b = prepara(ferreteria()), t = M.margenDelMes(b).total; assert.equal(nombreDeMes(b.ultimoCerrado), 'noviembre de 2026');
  // 100 × 92 + 10 × 200 + 60 × 100 + 40 × 50 + 150 × 95 + 20 × 190 = 37,250.  Costo: 310 × 58 + 30 × 140 + 40 × 30 = 23,380
  assert.equal(t.facturado, 37250); assert.equal(t.costo, 23380);
  // Crédito: 11,200 × 14% × 45 ÷ 360 = 196, y 18,050 × 14% × 30 ÷ 360 = 210.58
  assert.ok(Math.abs(t.credito - 406.58) < 0.03); assert.equal(M.valorEn(b.productos.get('A').minimo, b.mesHoy), 72.5);        // 58 ÷ (1 − 20%)
});
test('«Me cuesta 60 de cada $100 de lista» va por la lista de cada fecha, queda como estimado y también da su mínimo', () => {
  const t = ferreteria((x) => { x.lineas[0].costo_pct_de_lista = 60; x.productos[1].costo = null; Object.assign(x.productos[2], { costo: null, costo_pct_de_lista: 70 }); x.cambios.push({ producto: 'B', desde: '2025-12-01', lista: 180 }, { producto: 'B', desde: '2026-09-01', lista: 200 }); }), e = entradasDe(t, { hoy: HOY }), b = M.prepara(e), en = (p, campo, m) => M.valorEn(b.productos.get(p)[campo], M.mesDeFecha(m));
  assert.deepEqual(['2026-08-01', '2026-09-01'].map((m) => en('B', 'costo', m)), [108, 120]);      // 60% de $180 y de $200
  assert.deepEqual([en('B', 'minimo', '2026-08-01'), en('B', 'minimo', '2026-12-01'), en('C', 'minimo', '2026-12-01'), en('A', 'minimo', '2026-12-01')], [135, 150, 43.75, 72.5]);      // 108 ÷ 0.80, 120 ÷ 0.80, 35 ÷ 0.80, y A sigue con su costo de verdad
  assert.deepEqual(['A', 'B', 'C'].map((p) => !!b.productos.get(p).costo_estimado), [false, true, true]);
  const m = M.margenDelMes(b).total; assert.deepEqual([m.costo, m.costo_estimado], [310 * 58 + 30 * 120 + 40 * 35, true]); assert.match(e.supuestos.join(' '), /costo de 2 productos es la parte de la lista/); assert.deepEqual(codigos(t), []);
});
test('Con el margen de la línea, el mínimo sale del mismo costo que usa el motor', () => {
  // B se cobra en promedio a (10 × $200 + 20 × $190) ÷ 30 = $193.33. Con 28% de margen cuesta $139.20, y con 20% de mínimo, $174
  const b = prepara(ferreteria((x) => { x.lineas[0].margen_pct = 28; x.productos[1].costo = null; })), m = M.margenDelMes(b).total; assert.equal(M.valorEn(b.productos.get('B').minimo, b.mesHoy), 174); assert.equal(b.productos.get('B').minimo_estimado, true); assert.equal(m.costo, 310 * 58 + 30 * 139.2 + 40 * 30);
});
test('El mínimo antes y después de flete y bonificaciones', () => {
  assert.deepEqual([minimoDe(58, 20), minimoDe(58, 20, 10), minimoDe(58, 60, 45)], [72.5, 82.86, null]);      // 58 ÷ 0.80, 58 ÷ 0.70, y un margen imposible
  assert.ok(82.86 - 58 - 8.286 >= 0.2 * 82.86 && 82.85 - 58 - 8.285 < 0.2 * 82.85);                    // cobrando $82.86, después de su costo y de $8.29 de cargos quedan 20 de cada $100; con un centavo menos, no
  // Factura $37,250 al mes y se le van $2,000 de flete y $1,725 de bonificación: 10 de cada $100. La nota de crédito no cuenta
  const con = (mas) => { const t = ferreteria((x) => { x.productos[2].minimo = 40; Object.assign(x.parametros, mas); for (let i = 0; i < 12; i += 1) { const fecha = `${i ? 2026 : 2025}-${dos(i || 12)}-28`; x.cargos.push({ fecha, cliente: '1', tipo: 'flete', monto: 2000 }, { fecha, cliente: '3', tipo: 'bonificacion', monto: 1725 }, { fecha, cliente: '2', tipo: 'nota', monto: 900, corrige_precio: false }); } }), e = entradasDe(t, { hoy: HOY }); return [e, ['A', 'B', 'C'].map((p) => M.valorEn(e.productos.find((x) => x.id === p).minimo, 24323))]; };
  assert.deepEqual(con({})[1], [72.5, 175, 40]); const [e, minimos] = con({ minimo_despues_de_cargos: true }); assert.deepEqual(minimos, [82.86, 200, 40]);      // el de C lo escribió la persona: no se toca
  assert.equal(e.parametros.cargos_en_el_minimo_pct, 10); assert.match(e.supuestos.join(' '), /ya cubre los \$10 que se van en ellos/);
});
test('Un descuento en todo lo que compra: se mide con lo facturado y vale para lo que nunca ha comprado', () => {
  const x = mide(conTrato()); assert.deepEqual([x.prometido, x.comprado, x.estado], [36000, 33600, 'no_cumplio']);            // 3 × $12,000 contra 3 × $11,200
  assert.equal(mide(conTrato({ cuenta_con: ['2'] })).comprado, 57600); assert.equal(mide(conTrato({ promete_pesos_al_mes: undefined })).estado, 'sin_promesa');
  assert.deepEqual([mide(conTrato({ medido: { prometido: 5000, comprado: 6000 } })).estado, mide(conTrato({}, { bonificacion_pct: 5 })).costo - x.costo], ['cumplio', 1680]);      // 5% de $33,600
  const precio = (t) => { const p = M.precioVigente(prepara(t), { cliente: '1', producto: 'C' }); return [p.precio, p.origen]; }; assert.deepEqual([precio(conTrato()), precio(conTrato({}, { sin_termino: true })), precio(conTrato({ en: 'linea', linea: 'H' }, { sin_termino: true }))], [[46, 'habitual'], [44, 'autorizado'], [44, 'autorizado']]);      // ya venció: regresa al 8%; sin término: 12%
  assert.deepEqual(codigos(conTrato(), 'errores'), []);
});
test('El ejemplo de REGLAS.md: piezas de varios productos, al precio autorizado del primer mes', () => {
  // 10% en martillos de $100 y taladros de $200, por 100 y 50 al mes: $18,000. La lista sube 10% el segundo mes
  const con = (b) => mide(ferreteria((t) => { t.cambios.push(...[['A', 100], ['B', 200]].flatMap(([producto, l]) => [{ producto, desde: '2025-12-01', lista: l }, { producto, desde: '2026-10-01', lista: l * 1.1 }])); t.productos[0].lista = 110; t.productos[1].lista = 220;
    t.ventas = t.ventas.filter((v) => v.cliente !== '1').concat(['09', '10'].flatMap((m) => [['A', 60], ['B', b]].map(([producto, cantidad]) => ({ fecha: `2026-${m}-05`, cliente: '1', producto, cantidad, importe: cantidad * (producto === 'A' ? 90 : 180) * (m === '10' ? 1.1 : 1) }))));
    t.solicitudes.push({ id: 1, fecha: '2026-08-20', cliente: '1', meses: 2, renglones: [['A', 100], ['B', 50]].map(([producto, volumen_prometido]) => ({ producto, descuento_pedido_pct: 10, descuento_actual_pct: 8, volumen_prometido })), decision: { fecha: '2026-08-21', estado: 'autorizada', desde: '2026-09-01', meses: 2 } }); }));
  const x = con(75), y = con(69); assert.deepEqual([x.prometido, x.comprado, x.estado], [36000, 37800, 'cumplio']);            // 2 × (60 × $90 + 75 × $180), aunque en octubre pagó $99 y $198
  assert.deepEqual([y.comprado, y.estado], [35640, 'no_cumplio']);                                                       // con 69 taladros queda en 99% y no cumple. A lo facturado serían $37,422: el alza habría cumplido por él
});
test('Una condición sin producto vale para todos, y una con línea, para los de esa línea', () => { const p = (c) => { const b = prepara(ferreteria((t) => { t.lineas.push({ id: 'Z', nombre: 'Otra' }); t.productos[2].linea = 'Z'; t.condiciones = [{ cliente: '1', desde: '2026-01-01', descuento_pct: 10, ...c }]; })); return ['A', 'C'].map((producto) => M.precioVigente(b, { cliente: '1', producto }).precio); }; assert.deepEqual([p({}), p({ linea: 'Z' }), p({ producto: 'A' })], [[90, 45], [92, 45], [90, 50]]); });
test('Contestar un descuento en todo guarda el descuento, no una lista de productos', () => {
  const t = ferreteria((x) => x.solicitudes.push({ id: 1, fecha: '2026-12-03', cliente: '1', meses: 3, en: 'todo', descuento_pct: 12, promete_pesos_al_mes: 13000 })), b = prepara(t), s = b.solicitudes[0], da = (propuesta) => contestaFila(b, t.solicitudes[0], M.decide(b, s, { estado: 'autorizada', propuesta }), HOY), sigue = (fila) => { const y = prepara(conCapturas(t, [fila])); return ['A', 'B', 'C'].map((producto) => M.precioVigente(y, { cliente: '1', producto, mes: y.mesHoy + 1 }).precio); };
  const parejo = da({ descuento_pct: 10 }); assert.deepEqual([parejo.renglones, parejo.en, parejo.decision.descuento_pct], [undefined, 'todo', 10]); assert.deepEqual(sigue(parejo), [90, 180, 45]);
  // Con uno distinto en cada producto, lo que nunca ha comprado se queda a la lista: nadie se lo autorizó
  const distinto = da({ renglones: [{ producto: 'A', descuento_pct: 10 }, { producto: 'B', descuento_pct: 5 }] }); assert.equal(distinto.en, undefined); assert.equal(distinto.mide, 'todo'); assert.deepEqual(sigue(distinto), [90, 190, 50]);
  assert.equal(contestaFila(b, t.solicitudes[0], M.decide(b, s, { estado: 'rechazada' }), HOY).decision.estado, 'rechazada');
});
test('Un precio que cambia antes del día 16 rige ese mes; después, el que sigue', () => { assert.equal(nombreDeMes(mesQueRige('2026-07-15')), 'julio de 2026'); assert.equal(nombreDeMes(mesQueRige('2026-07-16')), 'agosto de 2026'); });
test('El costo viejo se queda en los meses viejos', () => { const b = prepara(ferreteria((t) => { t.productos[1].costo = 150; t.cambios.push({ producto: 'B', desde: '2025-12-01', costo: 130 }, { producto: 'B', desde: '2026-09-03', costo: 150 }); })); const c = (m) => M.valorEn(b.productos.get('B').costo, M.mesDeFecha(m)); assert.deepEqual([c('2026-08-01'), c('2026-09-01'), c('2026-12-01')], [130, 150, 150]); });
test('Dos claves del mismo cliente se juntan, con lo que debe en las dos', () => { const b = prepara(ferreteria((t) => { t.clientes[0].vencido = 100; t.clientes.push({ id: '9', nombre: 'Obras del Norte', mismo_que: '1', vencido: 50 }); t.ventas.filter((v) => v.cliente === '1' && v.fecha > '2026-06').forEach((v) => { v.cliente = '9'; }); })); assert.equal(b.clientes.has('9'), false); assert.equal(b.clientes.get('1').vencido, 150); assert.equal(M.margenDelMes(b).total.facturado, 37250); });
test('El flete en porcentaje se cobra cada mes, y se avisa que es un supuesto', () => { const t = ferreteria((x) => { x.clientes[0].flete_pct = 3; }), e = entradasDe(t, { hoy: HOY }); assert.equal(M.margenDelMes(M.prepara(e)).total.flete, 336); assert.match(e.supuestos.join(' '), /flete de un cliente es el porcentaje/); });
test('Quien solo tiene un cargo, sin ventas, no se pierde', () => { const b = prepara(ferreteria((t) => t.cargos.push({ fecha: '2026-11-10', cliente: '77', tipo: 'flete', monto: 500 }))); assert.equal(M.margenDelMes(b).total.flete, 500); });
test('Un mes a medias no cuenta como mes cerrado', () => { const t = ferreteria((x) => { x.datos_hasta = '2026-11-20'; }), e = entradasDe(t, { hoy: HOY }); assert.equal(nombreDeMes(e.ultimo_mes_completo), 'octubre de 2026'); assert.equal(e.faltan_meses, 1); });
test('Los datos viejos no hacen parecer que nadie compró', () => { const e = entradasDe(ferreteria(), { hoy: '2027-03-15' }), b = M.prepara(e); assert.equal(nombreDeMes(b.ultimoCerrado), 'noviembre de 2026'); assert.equal(e.faltan_meses, 3); });
test('Pedir un precio es lo mismo que pedir su descuento', () => { const con = (r) => M.analiza(...(() => { const b = prepara(ferreteria((t) => t.solicitudes.push({ id: 1, fecha: '2026-12-03', cliente: '1', meses: 3, renglones: [{ producto: 'A', volumen_prometido: 130, ...r }] }))); return [b, b.solicitudes[0]]; })()); assert.deepEqual(con({ precio_pedido: 88 }).casos, con({ descuento_pedido_pct: 12 }).casos); assert.equal(con({ precio_pedido: 88 }).renglones[0].hoy.precio, 92); });
test('Juntar las ventas por mes no cambia ninguna cifra', () => { const t = ferreteria((x) => { x.ventas.push({ fecha: '2026-10-09', cliente: '2', producto: 'C', cantidad: -3, importe: -150 }, { fecha: '2026-11-09', cliente: '2', producto: 'FLETE', cantidad: 0, importe: 80 }); }), da = (y) => { const b = prepara(y); return JSON.stringify([M.margenDelMes(b), M.quienPagaMenos(b), M.loQueNoDeja(b), M.resumenDelMes(b)]); }; assert.equal(da(JSON.parse(JSON.stringify(compacta(t)))), da(t)); assert.ok(compacta(t).ventas.length < t.ventas.length); assert.match(entradasDe(compacta(t), { hoy: HOY }).supuestos.join(' '), /no trae cantidad/); });
test('Contestar guarda el precio y el volumen de ese día, y empieza el mes que sigue', () => {
  const t = ferreteria((x) => x.solicitudes.push({ id: 1, fecha: '2026-12-03', cliente: '1', meses: 3, renglones: [{ producto: 'A', precio_pedido: 88, volumen_prometido: 130 }] })), b = prepara(t), s = b.solicitudes[0];
  const fila = contestaFila(b, t.solicitudes[0], M.decide(b, s, { estado: 'autorizada', propuesta: { descuento_pct: 10, alcance: 'todo' }, persona: 'Yo' }), HOY); assert.deepEqual([fila.decision.desde, fila.decision.descuento_pct, fila.renglones[0].volumen_hoy], ['2027-01-01', 10, 100]); assert.ok(Math.abs(fila.renglones[0].descuento_actual_pct - 8) < 1e-9);
  const b2 = prepara(conCapturas(t, [fila])); assert.equal(M.bandeja(b2).pendientes, 0); assert.equal(M.historial(b2).por_empezar, 1); assert.equal(M.precioVigente(b2, { cliente: '1', producto: 'A' }).precio, 92); assert.equal(M.precioVigente(b2, { cliente: '1', producto: 'A', mes: b2.mesHoy + 1 }).precio, 90);
  const tarde = contestaFila(b, t.solicitudes[0], M.decide(b, s, { estado: 'autorizada', propuesta: {} }), '2027-02-10'); assert.equal(tarde.decision.desde, '2027-03-01');
});
test('Las cuentas por mes llevan el nombre del mes', () => { const c = conNombresDeMes({ renglones: [{ concepto: 'mes 24322', mes: 24322, valor: 1 }, { concepto: 'otra', valor: 2 }] }); assert.deepEqual(c.renglones.map((r) => r.concepto), ['noviembre de 2026', 'otra']); });
test('Con lo mínimo la app funciona: ventas, productos con costo y nada más', () => { const t = ferreteria(), b = prepara({ datos_hasta: t.datos_hasta, ventas: t.ventas.map(({ fecha, cliente, producto, cantidad, importe }) => ({ fecha, cliente, producto, cantidad, importe })), productos: t.productos.map(({ id, nombre, costo }) => ({ id, nombre, costo })) }); assert.equal(M.margenDelMes(b).total.facturado, 37250); assert.match(M.bandeja(b).frase, /No hay/); assert.equal(M.elasticidades(b).medidas ?? 0, 0); assert.equal(M.historial(b).lista.length, 0); });

test('Con la historia de precios encuentra la elasticidad; sin ella lo dice y lo demás funciona', () => {
  // Seis productos que suben en meses distintos. Las piezas se hacen con elasticidad de −1.5: cantidad = 1000 × (lista ÷ 100)^−1.5, con temporada
  const ids = ['P1', 'P2', 'P3', 'P4', 'P5', 'P6'], lista = (i, m) => Math.round(100 * 1.06 ** Math.floor((m + i * 2) / 12) * 100) / 100, historia = []; for (let m = 0; m < 36; m += 1) ids.forEach((producto, i) => historia.push({ producto, mes: `${2022 + Math.floor((m + 11) / 12)}-${dos(((m + 11) % 12) + 1)}`, cantidad: 1000 * (1 + 0.2 * Math.sin(m / 2)) * (lista(i, m) / 100) ** -1.5, lista: lista(i, m) }));
  const t = ferreteria((x) => { x.lineas.push({ id: 'T', nombre: 'Tornillería' }); ids.forEach((id, i) => x.productos.push({ id, nombre: `Tornillo ${id}`, linea: 'T', lista: lista(i, 36), costo: 60 })); }), sin = M.elasticidadDe(prepara(t), { producto: 'P1' }), con = M.elasticidadDe(prepara({ ...t, historia }), { producto: 'P1' });
  assert.equal(sin.valor, null); assert.ok(sin.texto.length > 20); assert.ok(Math.abs(con.valor + 1.5) < 0.05, `dio ${con.valor}`); assert.equal(con.nombre, 'Tornillería');
  assert.equal(M.margenDelMes(prepara({ ...t, historia })).total.facturado, 37250);
});

// ---------- armar
test('Las cuentas dan lo mismo dentro de la página', () => { const { codigo, archivos } = empaca(resolve(AQUI, '../motor/index.js'), { global: 'P' }), caja = {}; runInNewContext(codigo, caja); assert.ok(archivos.length >= 7); assert.deepEqual(Object.keys(caja.P).sort(), Object.keys(M).sort()); const e = entradasDe(ferreteria(), { hoy: HOY }); assert.equal(JSON.stringify(caja.P.resumenDelMes(caja.P.prepara(e))), JSON.stringify(M.resumenDelMes(M.prepara(e)))); });
test('Une archivos que se importan de varias formas, y dice qué no entiende', () => {
  const pon = (n, x) => { writeFileSync(join(carpeta, n), x); return join(carpeta, n); };
  pon('a.js', "export const uno = 1;\nexport function dos() { return 2; }\nconst tres = 3;\nexport { tres, tres as three };\nexport default 'yo';\n"); pon('b.js', "export * from './a.js';\nexport { uno as one } from './a.js';\n");
  const e = pon('c.js', "import yo, { uno,\n  dos as d } from './a.js';\nimport * as B from './b.js';\nimport './a.js';\nexport const todo = [yo, uno, d(), B.three, B.one, '</script>'];\n"), caja = {}; runInNewContext(empaca(e, { global: 'X' }).codigo, caja); assert.deepEqual([...caja.X.todo], ['yo', 1, 2, 3, 1, '</script>']);
  assert.throws(() => empaca(pon('d.js', "import { nada } from './a.js';\n")), /pide «nada» a \.\/a\.js, que no lo exporta/); assert.throws(() => empaca(pon('e.js', "import x from 'react';\n")), /solo puede usar archivos de esta carpeta/); pon('f.js', "import './g.js';\n"); assert.throws(() => empaca(pon('g.js', "import './f.js';\n")), /en círculo/);
});
test('El mismo valor puede llegar por dos caminos; dos valores con el mismo nombre, no', () => {
  const pon = (n, x) => { writeFileSync(join(carpeta, n), x); return join(carpeta, n); }; pon('h.js', 'export const uno = 1;\n'); pon('i.js', "import { uno } from './h.js';\nexport { uno };\nexport const dos = uno + 1;\n"); pon('j.js', 'export const uno = 7;\n');
  const caja = {}; runInNewContext(empaca(pon('k.js', "export * from './h.js';\nexport * from './i.js';\n"), { global: 'X' }).codigo, caja); assert.deepEqual([caja.X.uno, caja.X.dos], [1, 2]); assert.throws(() => empaca(pon('l.js', "export * from './h.js';\nexport * from './j.js';\n")), /exporta «uno» dos veces/);
});

// ---------- la app para quien no debe ver costos
const app = mkdtempSync(join(tmpdir(), 'precios-app-')); test.after(() => rmSync(app, { recursive: true, force: true }));
writeFileSync(join(app, 'app.js'), 'export const uno = 1;\n'); writeFileSync(join(app, 'estilo.css'), ''); writeFileSync(join(app, 'pagina.txt'), '<!doctype html><head><meta http-equiv="Content-Security-Policy" content="{{POLITICA}}"><style>{{ESTILO}}</style></head><body><script type="application/json" id="datos">{{DATOS}}</script><script>{{CODIGO}}</script></body>');
/** La ferretería con todo lo que un vendedor no debe ver. El taladro cuesta $150: su mínimo, $187.50, queda arriba de lista menos 10%. */
const conSecretos = (cambia = () => {}) => ferreteria((t) => { t.parametros.vendedor_pct = 10; t.parametros.minimo_despues_de_cargos = false; t.lineas[0].margen_pct = 30; t.lineas[0].costo_pct_de_lista = 60; t.productos[1].costo = 150; t.productos[0].minimo = 75; t.productos[2].ultima_compra = 29; t.cambios.push({ producto: 'A', desde: '2026-05-01', costo: 58 }); t.clientes[0].flete_pct = 4; t.cargos.push({ fecha: '2026-11-05', cliente: '2', tipo: 'flete', monto: 333 }, { fecha: '2026-11-05', cliente: '2', tipo: 'bonificacion', monto: 200 }); t.solicitudes.push(trato({}, { condicion: 'Casi al costo' }), { id: 2, fecha: '2026-12-03', cliente: '2', meses: 3, renglones: [{ producto: 'A', precio_pedido: 85 }] }); cambia(t); });
test('Para un vendedor quita costos, mínimos, márgenes y fletes, y deja hasta dónde llega', () => {
  const t = conSecretos(), r = sinCostos(t, { hoy: HOY }), html = pagina({ app, tablas: r.tablas }), d = JSON.parse(/id="datos">([\s\S]*?)<\/script>/.exec(html)[1]).tablas;
  assert.deepEqual(quedanCostos(html, t, { hoy: HOY }), []); assert.doesNotMatch(html, /"(costo|minimo|margen|flete)[a-z_]*":/); assert.deepEqual([d.parametros.sin_costos, d.lineas, d.cambios.length, d.cargos.length], [true, [{ id: 'H', nombre: 'Herramienta' }], 1, 1]);
  // Lista menos 10%: $90 y $45. En el taladro serían $180, abajo de su mínimo de $187.50: da la lista, $200, para no delatarlo
  assert.deepEqual(d.productos.map((p) => p.vendedor_hasta), [90, 200, 45]); assert.deepEqual([r.quitados, r.sin_aprobar, r.sin_tope], [['productos.ultima_compra'], ['1'], []]);
  const b = prepara(d); assert.equal(M.sugiere(b, b.solicitudes.find((s) => !s.decision)).estado, 'sin_datos'); assert.equal(M.cumplimiento(b, b.solicitudes.find((s) => s.decision)).dejo, null); assert.equal(M.margenDelMes(b).total.falta_todo_el_costo, true); assert.equal(b.productos.get('A').vendedor_hasta, 90);
  assert.doesNotMatch(entradasDe(d, { hoy: HOY }).supuestos.join(' '), /costo|margen|flete/); assert.equal(M.margenDelMes(b).total.facturado, 37250); assert.ok(t.productos[0].costo === 58, 'los datos completos no cambian');
});
/** Una solicitud con todo lo que se puede escribir en ella. Al vendedor le llegan las cifras: qué pide, qué promete, la respuesta y la condición escrita desde el trato. Lo escrito a mano no, salvo lo que la persona aprobó. */
const conNotas = (t) => t.solicitudes.push({ ...trato({ id: 7, vendedor: 'Eva Luna', motivo: 'Anda flojo el señor', ofrece: 'Un pedido al mes. Con eso sube el margen', nota: 'Cuidado con este', duda: '¿Le cuenta lo de su primo?', medido: { prometido: 36000, comprado: 30000, hasta: '2026-10', nota: 'Lo sumó Eva' } }, { persona: 'Doña Carmen', nota: 'Ya no le creo', condicion: 'Un pedido de $36,000 en octubre', cosa: 'rara' }), renegociada: { accion: 'regresa', fecha: '2026-12-01', nota: 'Se enojó' } });
test('De las solicitudes, al vendedor le llega lo que pide, lo que promete, la respuesta y su condición', () => {
  const t = conSecretos((x) => { x.usuario = 'Doña Carmen'; conNotas(x); }), r = sinCostos(t, { hoy: HOY }), s = r.tablas.solicitudes.find((x) => x.id === 7), html = pagina({ app, tablas: r.tablas });
  assert.deepEqual(s, { id: 7, fecha: '2026-08-20', cliente: '1', vendedor: 'Eva Luna', meses: 3, en: 'todo', descuento_pct: 12, descuento_actual_pct: 8, promete_pesos_al_mes: 12000, duda: 'No se sabe si cumplió.', medido: { prometido: 36000, comprado: 30000, hasta: '2026-10' }, decision: { fecha: '2026-08-21', estado: 'autorizada', desde: '2026-09-01', meses: 3, condicion: '12% en todo lo que compra por tres meses.' }, renegociada: { accion: 'regresa', fecha: '2026-12-01' } });
  assert.deepEqual(quedanCostos(html, t, { hoy: HOY }), []); assert.doesNotMatch(html, /tasa_anual|Carmen|flojo|creo|primo|enojó|Cuidado|Lo sumó|rara/); assert.doesNotMatch(html, /Un pedido/); assert.deepEqual(r.aprobados, []); assert.ok(r.sin_aprobar.includes('7'));
  // Si alguien se lo vuelve a poner, la comprobación lo encuentra, también en lo que se capturó en la app
  const con = (f) => { const x = structuredClone(r.tablas), c = []; f(x, x.solicitudes.find((y) => y.id === 7), c); return quedanCostos(pagina({ app, tablas: x, capturas: c }), t, { hoy: HOY }); };
  for (const [f, donde] of [[(x) => { x.parametros.tasa_anual_pct = 14; }, /tasa_anual_pct/], [(_, y) => { y.decision.persona = 'Doña Carmen'; }, /decision, persona/], [(_, y) => { y.decision.nota = 'x'; }, /decision, nota/], [(_, y) => { y.motivo = 'x'; }, /motivo/], [(_, y) => { y.duda = '¿Y su primo?'; }, /duda/], [(_, y) => { y.ofrece = 'Llevar 140 al mes'; }, /ofrece: un texto que nadie aprobó/], [(_, y) => { y.decision.condicion = 'Un pedido de $36,000 en octubre'; }, /decision, condicion: un texto que nadie aprobó/], [(_, y) => { y.decision.falta = 'que lo vea mi compadre'; }, /decision, falta: un texto que nadie aprobó/], [(_, y) => { y.medido.nota = 'x'; }, /medido, nota/], [(x) => { x.usuario = 'Doña Carmen'; }, /usuario/], [(x, y, c) => { c.push({ id: 'app-1', nota: 'x' }); }, /capturas 1, nota/]]) { const v = con(f); assert.ok(v.length === 1 && donde.test(v[0]), `${donde}: ${v.join(' · ')}`); }
});
test('Si algo se coló, lo encuentra: por su nombre o porque es la misma cifra', () => {
  const t = conSecretos(), limpia = sinCostos(t, { hoy: HOY }).tablas, con = (f) => { const x = JSON.parse(JSON.stringify(limpia)); f(x); return quedanCostos(pagina({ app, tablas: x }), t, { hoy: HOY }).length; };
  assert.deepEqual([con(() => {}), con((x) => { x.lineas[0].margen_pct = 30; }), con((x) => { x.productos[1].dato = 187.5; }), con((x) => { x.metas = [{ utilidad: 5 }]; }), con((x) => { x.cargos.push({ fecha: '2026-11-05', cliente: '2', tipo: 'flete', monto: 1 }); })], [0, 1, 1, 1, 1]);
});
test('Al armarla deja pasar que no haya costos, y nada más eso', () => {
  const corre = (t, ...mas) => { const ruta = join(app, 'empresa.json'), sale = join(app, 'sale.html'); rmSync(sale, { force: true }); writeFileSync(ruta, JSON.stringify(t)); const r = spawnSync(process.execPath, [resolve(AQUI, '../herramientas/arma.mjs'), '--datos', ruta, '--app', app, '--sale', sale, ...mas], { encoding: 'utf8' }); return [r.status, existsSync(sale), r.stdout]; };
  const nada = ferreteria((t) => { t.productos.forEach((p) => { p.costo = null; }); t.lineas.forEach((l) => { delete l.margen_minimo_pct; }); t.cambios = []; }); assert.deepEqual(corre(nada).slice(0, 2), [1, false]); assert.deepEqual(corre(nada, '--sin-costos').slice(0, 2), [0, true]);
  const mal = corre(conSecretos((t) => { t.control[0].facturado += 5000; }), '--sin-costos'); assert.deepEqual(mal.slice(0, 2), [1, false]); assert.match(mal[2], /No armé la app/);
  const bien = corre(conSecretos(conNotas), '--sin-costos'); assert.equal(bien[0], 0); assert.match(bien[2], /No lleva nada escrito a mano\.[^]*estas solicitudes hay algo escrito a mano que no va[^]*: 1, 7\./); assert.match(bien[2], /no quedó ninguno/); assert.match(bien[2], /productos\.ultima_compra/); assert.doesNotMatch(readFileSync(join(app, 'sale.html'), 'utf8'), /187\.5|"costo/);
});
test('Un costo escrito a mano no le llega al vendedor, y lo que la persona aprobó sí', () => {
  // «Piso $470.95» no trae ninguna palabra que lo delate. Por eso no se busca: lo escrito a mano no va, ni en los datos ni en lo que se anotó en la app
  const frase = 'Llevar 140 al mes. Piso $77.33. Nos sale en $58.00.', pide = { id: 9, fecha: '2026-12-03', cliente: '2', vendedor: 'Eva Luna', meses: 3, motivo: frase, ofrece: frase, nota: frase, duda: frase, renglones: [{ producto: 'A', descuento_pedido_pct: 15 }] }, dada = { ...trato({ id: 8, ofrece: frase }, { condicion: frase, falta: `que pague lo vencido y que ${frase}`, nota: frase, escritos: { cliente: frase } }) };
  const t = conSecretos((x) => { x.solicitudes.push(pide, dada); x.clientes[0].detenido = [{ desde: '2026-01', hasta: '2026-02', nota: frase }]; }), capturas = [{ ...pide, id: 'app-1', tocada: '2026-12-04T10:00:00.000Z' }, { ...dada, id: 'app-2', tocada: '2026-12-04T10:00:00.000Z' }], r = sinCostos(t, { hoy: HOY, capturas }), html = pagina({ tablas: r.tablas, capturas: r.capturas });
  assert.doesNotMatch(html, /77\.33|58\.00|Nos sale|Piso/); assert.deepEqual(quedanCostos(html, t, { hoy: HOY, capturas }), []); assert.deepEqual(r.sin_aprobar.sort(), ['1', '8', '9', 'app-1', 'app-2']);
  assert.deepEqual([r.tablas, { solicitudes: r.capturas }].flatMap((x) => x.solicitudes.filter((s) => s.decision && s.id !== 1).map((s) => [s.decision.condicion, s.decision.falta])), Array(2).fill(['12% en todo lo que compra por tres meses. Empieza cuando pague lo vencido y se cumpla lo acordado.', 'que pague lo vencido y que se cumpla lo acordado']));
  // Si se arma con los datos completos, o alguien mete la frase en la hoja, la comprobación lo dice
  assert.ok(quedanCostos(pagina({ tablas: r.tablas, capturas }), t, { hoy: HOY, capturas }).length > 0); assert.match(quedanCostos(html.replace('<div class="hf">', `<div class="hf"><p>${frase}</p>`), t, { hoy: HOY, capturas }).join(), /la hoja que se lee sin programas/);
  // Lo aprobado pasa tal cual, y la orden lo enseña para repasarlo
  const si = conSecretos((x) => { x.solicitudes.push({ ...pide, para_vendedor: { ofrece: 'Llevar 140 al mes.' } }, { ...dada, para_vendedor: { condicion: 'Le sostenemos el precio hasta su inventario.' } }); }), v = sinCostos(si, { hoy: HOY }), de = (id) => v.tablas.solicitudes.find((s) => s.id === id);
  assert.equal(de(9).ofrece, 'Llevar 140 al mes.'); assert.equal(de(8).decision.condicion, 'Le sostenemos el precio hasta su inventario.'); assert.ok(!('para_vendedor' in de(9))); assert.deepEqual(v.aprobados.map((x) => x.id), ['9', '8']); assert.deepEqual(quedanCostos(pagina({ tablas: v.tablas }), si, { hoy: HOY }), []);
  // Pero si la cifra del costo o del mínimo del producto viene en el texto aprobado, no se arma
  const no = conSecretos((x) => { x.solicitudes.push({ ...pide, para_vendedor: { ofrece: 'Cuida que no baje de $75.' } }); }); assert.match(quedanCostos(pagina({ tablas: sinCostos(no, { hoy: HOY }).tablas }), no, { hoy: HOY }).join(), /dice el costo o el mínimo/);
});
test('Sin un tope de la persona no se arma la versión para vendedores: con la mitad del camino se saca el mínimo', () => {
  const corre = (t) => { const ruta = join(app, 'tope.json'), sale = join(app, 'tope.html'); rmSync(sale, { force: true }); writeFileSync(ruta, JSON.stringify(t)); const r = spawnSync(process.execPath, [resolve(AQUI, '../herramientas/arma.mjs'), '--datos', ruta, '--app', app, '--sale', sale, '--sin-costos'], { encoding: 'utf8' }); return [r.status, existsSync(sale), r.stdout + r.stderr]; };
  const mitad = conSecretos((t) => { delete t.parametros.vendedor_pct; }), r = sinCostos(mitad, { hoy: HOY }); assert.deepEqual([r.sin_tope, r.tablas.productos.filter((p) => 'vendedor_hasta' in p)], [['A', 'B', 'C'], []]);
  const no = corre(mitad); assert.deepEqual(no.slice(0, 2), [1, false]); assert.match(no[2], /hasta dónde llega un vendedor[^]*vendedor_pct/);
  // Con un porcentaje, o con el precio de cada producto, sí. Sin ningún mínimo también: el vendedor pregunta en todos
  assert.deepEqual(corre(conSecretos()).slice(0, 2), [0, true]); assert.deepEqual(corre(conSecretos((t) => { delete t.parametros.vendedor_pct; t.productos.forEach((p) => { p.vendedor_hasta = p.lista * 0.97; }); })).slice(0, 2), [0, true]);
  const una = corre(conSecretos((t) => { delete t.parametros.vendedor_pct; t.productos.slice(1).forEach((p) => { p.vendedor_hasta = p.lista * 0.97; }); })); assert.equal(una[0], 1); assert.match(una[2], /en un producto/);
  const sin = conSecretos((t) => { delete t.lineas[0].margen_minimo_pct; delete t.productos[0].minimo; }); assert.deepEqual(corre(sin).slice(0, 2), [0, true]); assert.ok(sinCostos(sin, { hoy: HOY }).tablas.productos.every((p) => !('vendedor_hasta' in p)));
});
test('Una página que puede mandar datos no pasa', () => {
  const p = (codigo, mas = '') => `<head><meta http-equiv="Content-Security-Policy" content="${politica(codigo)}"></head><body>${mas}<script type="application/json" id="datos">{"nota":"https://ejemplo.com fetch("}</script><script>${codigo}</script></body>`;
  assert.deepEqual(revisaPagina(p("location.hash = '#/x';")), []); for (const c of ["fetch('/x')", 'navigator.sendBeacon(1)', "location.href = 'x.html'", "new WebSocket('ws://x')", "const u = 'https://ejemplo.com/a'"]) assert.ok(revisaPagina(p(c)).length, c);
  assert.ok(revisaPagina(p('1', '<form></form>')).length); assert.ok(revisaPagina(p('1', '<style>@import "x.css"</style>')).length); assert.ok(revisaPagina(p('1').replace("'none'", '*')).length); assert.ok(revisaPagina('<script>1</script>').length);
});

test('Una solicitud capturada en la app no tapa a la que llega después en el cuaderno', () => {
  const t = ferreteria(), una = { id: claveQueSigue(t), fecha: '2026-12-03', cliente: '1', meses: 3, renglones: [{ producto: 'A', precio_pedido: 90 }] }; assert.equal(una.id, 'app-1');
  const junto = conCapturas({ ...t, solicitudes: [...(t.solicitudes ?? []), { ...una, id: 1 }, { ...una, id: 2 }] }, [una]); assert.ok(junto.solicitudes.some((s) => s.id === 1)); assert.ok(junto.solicitudes.some((s) => s.id === 'app-1')); assert.equal(claveQueSigue(junto), 'app-2');
  assert.equal(M.bandeja(prepara(junto)).lista.filter((x) => x.solicitud.id === 'app-1').length, 1);
});
test('Si lo único que piden son días para pagar, cada función lo dice y ninguna ofrece otros días', () => {
  const t = JSON.parse(readFileSync(new URL('../ejemplo/empresa.json', import.meta.url), 'utf8')); t.solicitudes = t.solicitudes.filter((s) => s.tipo === 'plazo' && !s.decision); assert.ok(t.solicitudes.length);
  const b = M.prepara(entradasDe(t, { hoy: t.hoy })), c = catalogo(b), de = (n) => c.find((x) => x[1] === n)[2](), s = b.solicitudes[0], pide = String(s.renglones[0]?.plazo_pedido ?? s.plazo_pedido);
  for (const [, n, f] of c) assert.doesNotThrow(f, n); assert.equal(de('sugiere').estado, 'a_cobranza'); assert.deepEqual(de('alternativas').alternativas, []); assert.equal(de('quienAutoriza').quien, 'cobranza');
  for (const n of ['respuestaFija', 'textoParaCliente', 'paraCobranza', 'quienAutoriza']) { const dice = JSON.stringify(de(n)) ?? ''; assert.match(dice, n === 'paraCobranza' ? new RegExp(`${pide} días`) : /cobranza/i, n); assert.deepEqual((dice.match(/\b\d+ días/g) ?? []).filter((x) => x !== `${pide} días` && x !== `${s.plazo_actual} días`), [], `${n}: ${dice}`); }
});
test('arma.mjs no escribe encima de una página que no hizo', () => {
  const c = mkdtempSync(join(tmpdir(), 'encima-')), arma = fileURLToPath(new URL('../herramientas/arma.mjs', import.meta.url)), datos = fileURLToPath(new URL('../ejemplo', import.meta.url)), corre = () => spawnSync(process.execPath, [arma, datos, 'Precios.html'], { cwd: c, encoding: 'utf8' }), sale = join(c, 'Precios.html');
  try {
    writeFileSync(sale, '<h1>Mi lista de precios</h1>'); const no = corre(); assert.equal(no.status, 1); assert.match(no.stdout + no.stderr, /no lo hizo Precios\. No lo toqué/); assert.equal(readFileSync(sale, 'utf8'), '<h1>Mi lista de precios</h1>');
    rmSync(sale); assert.equal(corre().status, 0); const primera = readFileSync(sale, 'utf8'); assert.equal(corre().status, 0); assert.notEqual(readFileSync(sale, 'utf8').length, 0); assert.ok(primera.includes('data-app="precios"'));
  } finally { rmSync(c, { recursive: true, force: true }); }
});
test('Si no hay ventas del último mes, se pregunta si falta el archivo o si fue cero, y mientras las cuentas no lo toman', () => {
  const sin = (cambia = () => {}) => ferreteria((x) => { x.ventas = x.ventas.filter((v) => !v.fecha.startsWith('2026-11')); x.control = [{ mes: '2026-10', facturado: 37250 }]; x.cargos.push({ fecha: '2026-11-10', cliente: '1', tipo: 'flete', monto: 900 }); cambia(x); }), mes = (t) => nombreDeMes(prepara(t).ultimoCerrado), dice = (t) => M.resumenDelMes(prepara(t)).texto;
  const falta = sin(), r = revisa(falta, { hoy: HOY }), e = r.errores.find((x) => x.codigo === 'mes_sin_ventas'); assert.deepEqual(e.ejemplos, ['noviembre de 2026']); assert.match(e.texto, /si falta el archivo o si de verdad no vendió nada/); assert.match(e.texto, /\{ "mes": "2026-11", "facturado": 0 \}/); assert.match(enPalabras(r), /noviembre de 2026 +sin ventas +¿falta el archivo o fue cero\?/);
  assert.equal(mes(falta), 'octubre de 2026'); assert.match(dice(falta), /Facturaste \$37,250\./); assert.doesNotMatch(dice(falta), /\$0|−\$/); assert.match(entradasDe(falta, { hoy: HOY }).supuestos.join(' '), /No hay ninguna venta en noviembre de 2026\. ¿Falta el archivo/); assert.equal(entradasDe(falta, { hoy: HOY }).faltan_meses, 1);
  // La persona confirma el cero: el mes cuenta, con sus gastos, también dentro de la página y en la del vendedor, que no llevan el control
  const cero = sin((x) => { x.control.push({ mes: '2026-11', facturado: 0 }); x.parametros.vendedor_pct = 10; }), ya = revisa(cero, { hoy: HOY }); assert.deepEqual(ya.errores, []); assert.ok(ya.ya_revisado.some((x) => x.codigo === 'mes_en_cero')); assert.match(dice(cero), /No vendiste nada\. Aun así se fueron \$900 en fletes\./);
  for (const t of [cero, compacta(cero), compacta(sinCostos(cero, { hoy: HOY }).tablas)]) assert.equal(mes(t), 'noviembre de 2026'); assert.equal('control' in compacta(cero), false);
  // Un mes de en medio, igual. El mes que todavía corre no se pregunta
  const enMedio = (control) => ferreteria((x) => { x.ventas = x.ventas.filter((v) => !v.fecha.startsWith('2026-08')); x.control.push(...control); }); assert.ok(codigos(enMedio([])).includes('mes_sin_ventas')); assert.equal(mes(enMedio([])), 'noviembre de 2026'); assert.deepEqual(codigos(enMedio([{ mes: '2026-08', facturado: 0 }])), []);
  assert.deepEqual(codigos(ferreteria((x) => { x.datos_hasta = '2026-12-05'; })), []); assert.ok(codigos(sin((x) => { x.datos_hasta = '2026-12-05'; })).includes('mes_sin_ventas'));
});
test('arma.mjs se detiene si falta el último mes, y sigue cuando la persona confirma el cero', () => {
  const c = mkdtempSync(join(tmpdir(), 'mes-')), de = (x) => fileURLToPath(new URL(`../herramientas/${x}.mjs`, import.meta.url)), corre = (x, ...a) => spawnSync(process.execPath, [de(x), ...a], { cwd: c, encoding: 'utf8' }), t = JSON.parse(readFileSync(new URL('../ejemplo/empresa.json', import.meta.url), 'utf8'));
  t.ventas = t.ventas.filter((v) => !v.fecha.startsWith('2026-11')); t.control = t.control.filter((x) => x.mes !== '2026-11'); const pon = () => { mkdirSync(join(c, 'datos'), { recursive: true }); writeFileSync(join(c, 'datos/empresa.json'), JSON.stringify(t)); };
  try {
    pon(); const no = corre('arma'); assert.equal(no.status, 1); assert.match(no.stdout, /No armé la app[^]*mes_sin_ventas/); const da = corre('que_da', 'resumenDelMes', '--todo'); assert.match(da.stderr, /No hay ninguna venta en noviembre de 2026/); assert.match(JSON.parse(da.stdout).texto, /octubre de 2026\n\nFacturaste \$[1-9]/);
    t.control.push({ mes: '2026-11', facturado: 0 }); pon(); const si = corre('arma'); assert.equal(si.status, 0, si.stdout); assert.match(si.stdout, /con ventas a noviembre de 2026/); const ya = corre('que_da', 'resumenDelMes', '--todo'); assert.equal(ya.stderr, ''); assert.match(JSON.parse(ya.stdout).texto, /No vendiste nada/);
  } finally { rmSync(c, { recursive: true, force: true }); }
});
test('En una petición de días, lo que depende de un dato que falta sale sin cifra en todo lo que lee la IA', () => {
  const de = (cambia) => { const b = prepara(ferreteria((x) => { x.solicitudes = [{ id: '1', fecha: '2026-12-07', cliente: '1', tipo: 'plazo', plazo_pedido: 60, renglones: [{ producto: 'A', volumen_prometido: 100 }] }]; cambia(x); })); return { b, a: M.analiza(b, b.solicitudes[0]) }; }, nulos = (x) => ['credito', 'neto', 'contribucion', 'margen_pct'].filter((k) => x.cascada[k] === null).length;
  for (const [cambia, hoy, pide] of [[(x) => { delete x.clientes[0].plazo; }, 4, 0], [(x) => { delete x.parametros.tasa_anual_pct; }, 4, 4], [() => {}, 0, 0]]) {
    const { b, a } = de(cambia), r = a.renglones[0]; assert.deepEqual([nulos(r.hoy), nulos(r.pide)], [hoy, pide]); assert.equal(a.si_en_todo.cambio_mes === null, hoy > 0);
    for (const [, n, f] of catalogo(b)) assert.doesNotMatch(JSON.stringify(f()) ?? '', /\D0 días al|al 0% anual|NaN/, n);
  }
});
