// Que los datos de la persona no se pierdan al escribir encima, y que la empresa de ejemplo siga sirviendo para probar.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { enArchivo, hazEmpresa } from '../ejemplo/hace_ejemplo.mjs';
import { prepara, quienAutoriza, simula, valorEn } from '../motor/index.js';
import { conCapturas, deVendedor, entradasDe, loUltimo } from '../herramientas/entradas.js';
import { nodoViejo } from '../herramientas/nombres.mjs';
import { copias, escribeDatos, guarda, ponCapturas, regresa } from '../herramientas/respaldo.mjs';
import { revisa } from '../herramientas/revisa.mjs';

const casa = mkdtempSync(join(tmpdir(), 'respaldo-')); test.after(() => rmSync(casa, { recursive: true, force: true }));
const tablas = (cambia = {}) => ({ empresa: 'La Tuerca Floja', datos_hasta: '2026-11-30', productos: [{ id: 'A', nombre: 'Martillo', costo: 5, lista: 9 }], clientes: [{ id: '7', nombre: 'Obras del Norte', vendedor: 'Eva Luna' }, { id: '8', nombre: 'Casa Méndez', vendedor: 'Iván Soto' }], ventas: [{ fecha: '2026-11-03', cliente: '7', producto: 'A', cantidad: 1, importe: 9 }], solicitudes: [], ...cambia });
const nueva = (n) => { const c = join(casa, n, 'datos'); mkdirSync(c, { recursive: true }); return c; }, lee = (c, n = 'empresa.json') => readFileSync(join(c, n), 'utf8'), dice = (f) => { try { f(); return ''; } catch (e) { return e.message; } };

test('Escribir encima guarda una copia, y regresar la pone como estaba', () => {
  const c = nueva('uno'); assert.equal(guarda('nada', c), null); assert.doesNotMatch(escribeDatos(tablas(), { carpeta: c }), /copia/); const primero = lee(c); assert.equal(copias(c).mias.length, 1);      // no había nada que perder: solo queda la de los datos nuevos
  assert.match(escribeDatos(tablas({ empresa: 'Otra' }), { carpeta: c }), /Lo de antes está en la copia 1\./);
  const [x, y] = copias(c).mias; assert.match(x.archivo, /^precios_0001_datos_nuevos_\d{4}-\d\d-\d\d\.json$/); assert.equal(x.archivos['empresa.json'], primero); assert.equal(y.archivos['empresa.json'], lee(c)); assert.equal(JSON.parse(readFileSync(join(casa, 'uno/respaldos/precios', x.archivo), 'utf8')).app, 'precios');
  assert.match(escribeDatos(tablas({ empresa: 'Otra' }), { carpeta: c }), /quedó igual/); assert.equal(guarda('a mano', c).nueva, false); assert.equal(copias(c).mias.length, 2);
  regresa(1, c); assert.equal(lee(c), primero); assert.equal(copias(c).mias.length, 2);                                                     // lo que había ya estaba en la 2
  assert.equal(regresa(2, c).n, 2); assert.match(lee(c), /"Otra"/); assert.match(dice(() => regresa(9, c)), /No hay una copia 9/); assert.match(dice(() => regresa(2, c)), /es igual a la copia 2\. No cambié nada/);
  // Algo que se cambió a mano, sin pasar por escribeDatos, también se guarda antes de escribir encima
  writeFileSync(join(c, 'empresa.json'), primero.replace('Floja', 'Apretada')); assert.match(escribeDatos(tablas(), { carpeta: c, que: 'antes de noviembre' }), /copia 4\./); assert.match(copias(c).mias.at(-2).archivo, /^precios_0004_copia_/); assert.equal(copias(c).mias.at(-2).que, 'antes de noviembre'); assert.match(copias(c).mias.at(-2).archivos['empresa.json'], /Apretada/);
});
test('Lo que cambia al mes es lo mismo antes y después de autorizarlo, aunque no haya prometido comprar más', () => {
  const t = JSON.parse(enArchivo(hazEmpresa())), i = t.solicitudes.findIndex((s) => s.tipo === 'plazo' && !s.decision), s = t.solicitudes[i], cambia = (decision) => { const l = [...t.solicitudes]; l[i] = { ...s, decision }; const b = prepara(entradasDe({ ...t, solicitudes: l }, { hoy: t.hoy })); return simula(b, b.solicitudes.find((x) => x.id === s.id), { plazo: s.plazo_pedido }).cambio_mes; };
  const antes = cambia(null); assert.ok(antes < 0 && antes > -5000, String(antes)); assert.equal(cambia({ estado: 'autorizada', persona: 'Eva Luna', condicion: 'Los días que pide', plazo: s.plazo_pedido, alcance: 'todo', meses: 6, fecha: t.hoy, desde: '2027-01-01' }), antes);
});
test('Cada parte se regresa sola: los datos, el programa que los escribe, las pantallas, los colores y lo anotado', () => {
  const c = nueva('partes'), raiz = join(c, '..'), en = (n) => join(raiz, n), pon = (n, t) => { mkdirSync(join(en(n), '..'), { recursive: true }); writeFileSync(en(n), t); }, hay = (n) => (existsSync(en(n)) ? readFileSync(en(n), 'utf8') : null), foto = Buffer.from([0x89, 0x50, 0xff, 0x00, 0xfe]);
  pon('prepara_datos.mjs', '// mínimo 20'); escribeDatos(tablas(), { carpeta: c }); pon('app/vistas/margen.js', 'uno'); pon('app/piezas/iconos/logo.webp', foto); pon('app/.DS_Store', 'x'); pon('datos/mia.css', ':root{}'); assert.equal(guarda('con pantallas', c).n, 2);
  pon('prepara_datos.mjs', '// mínimo 22'); assert.match(escribeDatos(tablas({ empresa: 'Con 22' }), { carpeta: c }), /Lo de antes está en la copia 2\./);            // el programa cambia siempre antes de correrlo: no pide otra copia
  pon('app/vistas/margen.js', 'dos'); pon('app/vistas/nueva.js', 'mía'); pon('app/piezas/iconos/logo.webp', 'otro'); pon('app/foto del local.png', 'suya'); pon('datos/mia.css', ':root{--x:1}'); pon('datos/capturas.json', '{"solicitudes":[]}'); pon('datos/ajustes.json', '{}');
  // Cambiaron varias: sin decir cuál, no mueve nada
  assert.match(dice(() => regresa(2, c)), /cambiaron los datos, lo que se anotó en la app, prepara_datos\.mjs, las pantallas de app\/ y los colores de mia\.css\. Di qué regreso.*regresa 2 pantallas.*regresa 2 todo/); assert.equal(hay('app/vistas/margen.js'), 'dos');
  let x = regresa(null, c, 'datos'); assert.deepEqual([x.n, x.van, x.programa], [2, ['datos'], 'es_otro']); assert.doesNotMatch(hay('datos/empresa.json'), /Con 22/); assert.deepEqual(['prepara_datos.mjs', 'app/vistas/margen.js', 'app/vistas/nueva.js', 'datos/mia.css'].map(hay), ['// mínimo 22', 'dos', 'mía', ':root{--x:1}']);
  x = regresa(null, c, 'programa'); assert.equal(x.n, 2); assert.equal(hay('prepara_datos.mjs'), '// mínimo 20'); assert.equal(hay('app/vistas/margen.js'), 'dos');
  regresa(null, c, 'pantallas'); assert.deepEqual(['app/vistas/margen.js', 'app/vistas/nueva.js', 'app/.DS_Store', 'app/foto del local.png'].map(hay), ['uno', null, 'x', 'suya']); assert.deepEqual(readFileSync(en('app/piezas/iconos/logo.webp')), foto);            // la foto que ella dejó ahí no es una pantalla: ni se guarda ni se quita
  assert.equal(hay('datos/mia.css'), ':root{--x:1}'); assert.equal(hay('datos/capturas.json'), '{"solicitudes":[]}');
  regresa(2, c, 'colores'); assert.equal(hay('datos/mia.css'), ':root{}'); regresa(2, c, 'todo'); assert.equal(hay('datos/capturas.json'), null); assert.equal(hay('datos/ajustes.json'), '{}');
  assert.ok(copias(c).mias.some((y) => y.archivos['app/vistas/nueva.js'] === 'mía' && y.archivos['capturas.json'])); assert.match(dice(() => regresa(2, c, 'costos')), /Las partes son datos, capturas, programa, pantallas y colores, o todo/);
});
test('Una copia que no trae una parte no la borra', () => {
  const c = nueva('vieja'), de = join(casa, 'vieja/respaldos/precios'); mkdirSync(de, { recursive: true }); const t = JSON.stringify({ app: 'precios', cuando: '', que: '', partes: ['datos', 'capturas'], archivos: { 'empresa.json': 'viejo' } }); writeFileSync(join(de, 'precios_0001_vieja_2026-12-01.json'), t); writeFileSync(join(de, 'lista_de_copias.json'), JSON.stringify({ que_es: 'lista de copias de Precios', copias: [{ archivo: 'precios_0001_vieja_2026-12-01.json', huella: createHash('sha256').update(t).digest('hex') }] }));
  escribeDatos(tablas(), { carpeta: c }); mkdirSync(join(casa, 'vieja/app')); writeFileSync(join(casa, 'vieja/app/x.js'), 'mía'); assert.match(dice(() => regresa(1, c, 'pantallas')), /La copia 1 no trae las pantallas de app/); assert.deepEqual(regresa(1, c, 'todo').van, ['datos']); assert.equal(lee(c), 'viejo'); assert.equal(existsSync(join(casa, 'vieja/app/x.js')), true);
});
test('Una copia de otra app no se usa ni se borra, y su número no se repite', () => {
  const c = nueva('dos'), de = join(casa, 'dos/respaldos/precios'); mkdirSync(de, { recursive: true }); escribeDatos(tablas(), { carpeta: c });
  writeFileSync(join(de, 'precios_0004_cobranza_2026-12-01.json'), JSON.stringify({ app: 'cobranza', archivos: { 'empresa.json': '{}' } })); writeFileSync(join(de, 'precios_0005_mala_2026-12-01.json'), JSON.stringify({ app: 'precios', archivos: { '../fuera.json': 'x' } })); writeFileSync(join(de, 'precios_0006_mala_2026-12-01.json'), JSON.stringify({ app: 'precios', partes: ['pantallas'], archivos: { 'app/../../fuera.json': 'x' } })); writeFileSync(join(de, 'notas.json'), 'sin sentido');
  assert.equal(copias(c).ajenas.length, 4); writeFileSync(join(c, 'mia.css'), 'a{}'); assert.equal(guarda('mía', c).n, 7); assert.match(dice(() => regresa(4, c)), /No hay una copia 4/); assert.match(dice(() => regresa(5, c)), /No hay/); assert.match(dice(() => regresa(6, c)), /No hay/); assert.equal(readdirSync(de).length, 7); assert.equal(existsSync(join(casa, 'dos/fuera.json')), false);
});
test('Un archivo de la persona no se regresa, no se borra y no se escribe encima, aunque se llame como los de la app', () => {
  const c = nueva('suyos'), de = join(casa, 'suyos/respaldos/precios'), en = (n) => join(casa, 'suyos', n), hay = (n) => readFileSync(en(n), 'utf8'); mkdirSync(de, { recursive: true }); mkdirSync(c, { recursive: true });
  // Antes de empezar ya tenía una copia hecha a mano con el mismo nombre y la misma forma, otro archivo que se llama como la lista y uno a medias junto a los datos
  const suya = JSON.stringify({ app: 'precios', cuando: '2026-12-01 10:00', que: 'la mía', partes: ['datos'], archivos: { 'empresa.json': '{"ventas":[]}' } }), suyos = { 'respaldos/precios/precios_0001_datos_nuevos_2026-12-01.json': suya, 'respaldos/precios/lista_de_copias.json': '["pan","leche"]', 'datos/empresa.json.nuevo': 'mis notas' }; for (const [k, v] of Object.entries(suyos)) writeFileSync(en(k), v);
  escribeDatos(tablas(), { carpeta: c }); escribeDatos(tablas({ empresa: 'Otra' }), { carpeta: c }); assert.deepEqual(copias(c).mias.map((x) => x.n), [2, 3]); assert.equal(copias(c).ajenas.length, 2); assert.match(dice(() => regresa(1, c)), /No hay una copia 1 de Precios/); regresa(2, c, 'datos'); assert.match(lee(c), /Floja/);
  for (const [k, v] of Object.entries(suyos)) assert.equal(hay(k), v, k); assert.ok(existsSync(join(de, 'lista_de_copias_2.json')));
  // Una copia de la app que alguien cambió tampoco se usa, y ahí se queda
  const [x] = copias(c).mias, r = join('respaldos/precios', x.archivo); writeFileSync(en(r), hay(r).replace('Floja', 'Cambiada')); assert.match(dice(() => regresa(x.n, c)), /No hay una copia 2/); assert.match(hay(r), /Cambiada/);
  // Un empresa.json o un capturas.json que no es de la app: se detiene y lo dice
  const d = nueva('ajeno'); mkdirSync(d, { recursive: true }); writeFileSync(join(d, 'empresa.json'), '{"nombre":"Mi lista de proveedores"}'); assert.match(dice(() => escribeDatos(tablas(), { carpeta: d })), /no es de esta app o quedó a medias\. No lo toqué/); assert.match(lee(d), /proveedores/);
  writeFileSync(join(c, 'capturas.json'), '{"fotos":3}'); writeFileSync(join(casa, 'baja3.json'), '{"solicitudes":[]}'); assert.match(dice(() => ponCapturas(join(casa, 'baja3.json'), { carpeta: c })), /No lo toqué/); assert.equal(lee(c, 'capturas.json'), '{"fotos":3}');
});
test('Lo que la persona apunta en su lista de quién es quién se queda', () => {
  const c = nueva('apuntes'), r = join(c, 'quien_es_quien.txt'); escribeDatos(tablas(), { carpeta: c }); writeFileSync(r, `${readFileSync(r, 'utf8')}\nOjo: el Cliente 2 cambió de dueño\n`); escribeDatos(tablas({ clientes: [...tablas().clientes, { id: '77', nombre: 'Uno Nuevo' }] }), { carpeta: c }); assert.match(readFileSync(r, 'utf8'), /\t77\tUno Nuevo[^]*Ojo: el Cliente 2 cambió de dueño\n$/);
});
test('«Cliente 2» y «Vendedor 1» se escriben con su clave, y uno que no existe no se escribe', () => {
  const c = nueva('tres'); escribeDatos(tablas(), { carpeta: c }); const s = { id: 's1', cliente: 'Cliente 2', vendedor: 'Vendedor 1', cuenta_con: ['Cliente 1'], fecha: '2026-11-20', renglones: [] };
  escribeDatos(tablas({ solicitudes: [s] }), { carpeta: c }); const [q] = JSON.parse(lee(c)).solicitudes; assert.deepEqual([q.cliente, q.vendedor, q.cuenta_con], ['8', 'Eva Luna', ['7']]);
  const antes = lee(c); assert.match(dice(() => escribeDatos(tablas({ solicitudes: [{ ...s, cliente: 'Cliente 40' }] }), { carpeta: c })), /No hay Cliente 40/); assert.equal(lee(c), antes);
  assert.match(dice(() => escribeDatos({}, { carpeta: c })), /por lo menos trae ventas/);
});
test('El archivo de «Guardar una copia» se junta con lo que había: gana lo último y no se pierde nada', () => {
  const c = nueva('cuatro'), baja = join(casa, 'baja.json'), pon = (v, empresa = 'La Tuerca Floja') => { writeFileSync(baja, JSON.stringify({ empresa, solicitudes: v })); return ponCapturas(baja, { carpeta: c }); }; escribeDatos(tablas(), { carpeta: c });
  assert.match(pon([{ id: 'a', tocada: '2026-12-01', motivo: 'uno' }, { id: 'b', tocada: '2026-12-01' }]), /2 solicitudes capturadas/);
  assert.match(pon([{ id: 'a', tocada: '2026-11-01', motivo: 'viejo' }, { id: 'c', tocada: '2026-12-02' }]), /3 solicitudes.*una es nueva o cambió/); const t = JSON.parse(lee(c, 'capturas.json')).solicitudes; assert.deepEqual(t.map((x) => x.id), ['a', 'b', 'c']); assert.equal(t[0].motivo, 'uno');
  assert.match(dice(() => pon([{ id: 'z' }], 'Otra empresa')), /otra empresa/); writeFileSync(baja, '{"ventas":[]}'); assert.match(dice(() => ponCapturas(baja, { carpeta: c })), /no es una copia/); assert.match(dice(() => ponCapturas(join(casa, 'no.json'), { carpeta: c })), /Di qué archivo/); assert.equal(JSON.parse(lee(c, 'capturas.json')).solicitudes.length, 3);
});

test('Lo que se borró entra en la copia, y la de un vendedor no quita las notas de quien dirige', () => {
  const c = nueva('cinco'), baja = join(casa, 'baja2.json'), pon = (x) => { writeFileSync(baja, JSON.stringify({ empresa: 'La Tuerca Floja', ...x })); return ponCapturas(baja, { carpeta: c }); }, hay = () => JSON.parse(lee(c, 'capturas.json')); escribeDatos(tablas(), { carpeta: c });
  const una = { id: 'app-1', fecha: '2026-11-20', cliente: '8', motivo: 'Lo compara con otro', ofrece: 'Piso $77.33', nota: 'Ojo', renglones: [], tocada: '2026-12-01' }, otra = { ...una, id: 'app-2', decision: { fecha: '2026-12-01', estado: 'autorizada', persona: 'Quien firma', condicion: 'La mía', falta: 'que lo vea mi socio' } }; pon({ solicitudes: [una, otra] });
  // El vendedor contesta una y trata de borrar la otra, que ya tenía respuesta
  const { motivo, ofrece, nota, ...pelada } = una; assert.match(pon({ de_vendedor: true, solicitudes: [{ ...pelada, tocada: '2026-12-02', decision: { fecha: '2026-12-02', estado: 'autorizada', condicion: 'La suya' } }, { id: 'app-2', quitada: true, tocada: '2026-12-03' }] }), /2 solicitudes capturadas.*una es nueva o cambió/);
  const [a, b] = hay().solicitudes; assert.deepEqual([a.motivo, a.ofrece, a.nota, a.decision.condicion, b.decision.persona, 'de_vendedor' in hay()], [motivo, ofrece, nota, 'La suya', 'Quien firma', false]);
  // La misma respuesta de regreso, con otra cosa anotada encima, conserva lo que a él no le llegó
  const suya = deVendedor({ id: 'app-2', tocada: '2026-12-04', decision: { fecha: '2026-12-01', estado: 'autorizada', condicion: '12% por tres meses.', falta: 'que se cumpla lo acordado' }, renegociada: { accion: 'regresa', fecha: '2026-12-04' } }, otra); assert.deepEqual([suya.decision.condicion, suya.decision.falta, suya.decision.persona, suya.renegociada.accion], ['La mía', 'que lo vea mi socio', 'Quien firma', 'regresa']);
  // Si el vendedor quita lo que él había anotado, la respuesta de quien dirige se queda; si el cliente no aceptó, la solicitud sí vuelve a esperar
  const { decision, ...sin } = otra; assert.equal(deVendedor({ ...sin, tocada: '2026-12-04' }, otra), null); assert.equal(deVendedor({ ...sin, tocada: '2026-12-04', no_acepto: { fecha: '2026-12-04' }, anotado: [{ id: 'n1', clase: 'acepta' }] }, otra).decision, undefined);
  // Quien dirige sí la borra, y una copia más vieja no la regresa
  assert.match(pon({ solicitudes: [{ id: 'app-1', quitada: true, tocada: '2026-12-05' }] }), /Quedó 1 solicitud capturada en .*y una que se borró; una es nueva o cambió/); pon({ solicitudes: [una] }); assert.deepEqual(loUltimo(hay().solicitudes).filter((s) => !s.quitada).map((s) => s.id), ['app-2']);
  assert.deepEqual(conCapturas({ solicitudes: [una] }, hay().solicitudes).solicitudes.map((s) => s.id), ['app-2']);
});

const EJEMPLO = readFileSync(new URL('../ejemplo/empresa.json', import.meta.url), 'utf8');
test('La empresa de ejemplo siempre sale igual, pesa poco y no tiene errores', () => {
  assert.equal(enArchivo(hazEmpresa()), EJEMPLO); assert.ok(EJEMPLO.length < 400000); const t = JSON.parse(EJEMPLO), r = revisa(t, { hoy: t.hoy }); assert.deepEqual(r.errores, []); assert.deepEqual(r.avisos, []); assert.ok(t.inventada);
  assert.ok(t.productos.length === 40 && t.clientes.length === 35 && t.vendedores.length === 4); assert.ok(t.solicitudes.filter((s) => !s.decision).length === 6);
  // De las que faltan por contestar, una la puede dar el vendedor sin preguntar
  const b = prepara(entradasDe(t)), solo = b.solicitudes.filter((s) => !s.decision && s.tipo !== 'plazo' && s.renglones.every((r) => quienAutoriza(b, { producto: r.producto, precio: r.precio_pedido ?? valorEn(b.productos.get(r.producto).lista, b.mesHoy) * (1 - r.descuento_pedido_pct / 100) }).quien === 'vendedor')); assert.deepEqual(solo.map((s) => s.id), ['2026-12-08-128-SB04']);
});
test('Unos datos de verdad no pueden traer la fecha detenida', () => { const t = JSON.parse(EJEMPLO); delete t.inventada; assert.ok(revisa(t, { hoy: t.hoy }).errores.some((x) => x.codigo === 'fecha_detenida')); });
test('Avisa si Node es viejo, y dice qué hacer', () => { assert.equal(nodoViejo('22.0.0'), null); assert.equal(nodoViejo('26.1.0'), null); assert.match(nodoViejo('18.20.4'), /necesita Node 22 .*tiene el 18\.20\.4.*nodejs\.org/); });
