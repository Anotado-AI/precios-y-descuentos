// Una solicitud con muchos productos, como «24% en todo lo que compra»: las cuentas y los textos de sesenta productos se tienen que poder leer.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { analiza, historial, loQueDejaCadaUno, loQueNoDeja, losProductos, margen, paraRenegociar, quienPagaMenos } from '../motor/logica.js';
import { compruebaRegreso, pideFirma, quienAutoriza, renglonesParejos } from '../motor/seguimiento.js';
import { datosParaPlantilla, listaDePrecios, paraFacturar, paraLaDireccion, respuestaFija, textoParaCliente } from '../motor/textos.js';
import { con, pide, doceMeses, revisaSalida, cerca, CERRADO, HOY } from './ayuda.js';

const PLANTILLAS = JSON.parse(readFileSync(new URL('../motor/plantillas.json', import.meta.url), 'utf8'));
const N = 60, ids = Array.from({ length: N }, (_, i) => `P${i + 1}`);
const productos = ids.map((id, i) => ({ id, clave: id, nombre: `Artículo ${i + 1}`, linea: i < 40 ? 'A' : 'B', lista: 100, costo: 60, minimo: i < 10 ? 90 : 70 }));
const ventas = (precio) => ids.flatMap((id, i) => doceMeses('C', id, i + 1, precio));
const parejo = (d = 20) => ids.map((producto, i) => ({ producto, descuento_actual_pct: 0, descuento_pedido_pct: d, volumen_prometido: i + 1 }));
const S = (x = {}, r = parejo()) => ({ ...pide(x), renglones: r });

test('Con sesenta productos, cada texto dice cuántos son y no los enlista', () => {
  const s = S(), b = con({ productos, ventas: ventas(100), solicitudes: [s] }), a = analiza(b, s);
  assert.equal(a.semaforo.motivos.length, 10); assert.equal(a.semaforo.texto, 'En 10 de 60 productos queda abajo del mínimo.');
  assert.deepEqual(a.avisos.map((x) => x.texto), ['No promete comprar más de lo que ya compra.']);
  assert.match(a.si_se_va.texto, /esos productos/);
  for (const estado of ['autorizada', 'rechazada']) for (const t of [respuestaFija(PLANTILLAS, b, s, { estado }), textoParaCliente(PLANTILLAS, b, s, { estado }), paraFacturar(PLANTILLAS, b, s, { estado })].filter(Boolean)) {
    assert.match(t, /los 60 productos/); assert.ok(t.length < 420, `${t.length} letras`); revisaSalida(t);
  }
  assert.match(textoParaCliente(PLANTILLAS, b, s, { estado: 'autorizada' }), /20% en los 60 productos/);
});

test('Si el descuento no es parejo, el texto da el rango y la lista va aparte, sin costos ni mínimos', () => {
  const r = parejo().map((x, i) => ({ ...x, descuento_pedido_pct: i % 2 ? 24 : 18 })), s = S({}, r), b = con({ productos, ventas: ventas(100), solicitudes: [s] });
  assert.equal(datosParaPlantilla(b, s).cada_descuento, 'de 18% a 24% en los 60 productos, según la lista que va aparte');
  const l = listaDePrecios(b, s).split('\n'); assert.equal(l.length, 60); assert.deepEqual(l.slice(0, 2), ['Artículo 1: 18%, a $82 por pieza', 'Artículo 2: 24%, a $76 por pieza']);
});

test('De uno a tres productos se dicen por su nombre; de cuatro en adelante, cuántos son', () => {
  assert.deepEqual([['a'], ['a', 'b'], ['a', 'b', 'c'], ['a', 'b', 'c', 'd']].map((x) => losProductos(x)), ['a', 'a y b', 'a, b y c', '4 productos']);
});

test('Los renglones de un descuento parejo: los que ya compra, y lo que promete en pesos se reparte como compra', () => {
  const b = con({ productos, ventas: ventas(100) }), todos = renglonesParejos(b, { cliente: 'C', descuento_pct: 20 }), linea = renglonesParejos(b, { cliente: 'C', linea: 'B', descuento_pct: 18, promete_pesos_al_mes: 164000 });
  assert.equal(todos.length, 60); assert.deepEqual(todos[4], { producto: 'P5', descuento_pedido_pct: 20, volumen_hoy: 5, volumen_prometido: 5 });
  assert.equal(linea.length, 20);                                                     // de la 41 a la 60 suman 1,010 piezas: a $82 son $82,820
  cerca(linea.reduce((t, x) => t + x.volumen_prometido * 82, 0), 164000, 20); cerca(linea[0].volumen_prometido, (41 * 164000) / 82820, 0.01);
  assert.deepEqual(renglonesParejos(b, { cliente: 'NADIE', descuento_pct: 10 }), []);
});

test('Con varios productos sí se ve si el precio regresó, y en cuántos no', () => {
  // Tuvo 20% de marzo a mayo. Se pidió regresarlo el 10 de junio: en julio regresaron 58 y dos siguen igual
  const JUN = CERRADO - 5, bajo = (m) => m >= JUN - 3 && m <= JUN, v = ids.flatMap((producto, i) => Array.from({ length: 12 }, (_, k) => ({ mes: CERRADO - k, cliente: 'C', producto, cantidad: i + 1, precio: bajo(CERRADO - k) || (i > 57 && CERRADO - k > JUN) ? 80 : 100 })));
  const s = S({ id: 7, dia: HOY - 300, meses: 3, decision: { dia: HOY - 298, estado: 'autorizada', descuento_pct: null, alcance: 'todo', vigencia_desde: JUN - 3, meses: 3 } }, parejo().map((r) => ({ ...r, descuento_autorizado_pct: 20, volumen_prometido: r.volumen_prometido * 2 })));
  const b = con({ productos, ventas: v, solicitudes: [s] }), junio = b.meses.find((m) => m.mes === JUN), x = compruebaRegreso(b, s, junio.inicio + 9);
  assert.equal(x.regreso, false); assert.match(x.texto, /en 2 de 60 productos se le sigue facturando con el descuento/);
  cerca(x.ha_costado, (59 + 60) * 20 * 5);                                            // julio a noviembre: cinco meses de $20 en 119 piezas
  const ya = con({ productos, ventas: v.map((y) => (y.mes > JUN ? { ...y, precio: 100 } : y)), solicitudes: [s] }); assert.deepEqual([compruebaRegreso(ya, s, junio.inicio + 9).regreso, compruebaRegreso(ya, s, junio.inicio + 9).texto], [true, 'Los precios ya regresaron en los 60 productos que ha comprado desde entonces.']);
  const r = paraRenegociar(b); assert.equal(r.cuenta.renglones[0].detalle, '60 productos'); revisaSalida([x, r, historial(b)]);
});

test('Lo que deja cada cliente suma lo que quedó en total, y los que cuestan son los mismos de «Lo que no deja»', () => {
  const b = con({ clientes: [{ id: 'C', nombre: 'Cliente C', plazo: 0 }, { id: 'D', nombre: 'Cliente D', plazo: 0 }, { id: 'M', nombre: 'Mostrador', plazo: 0, mostrador: true }], ventas: [...doceMeses('C', 'P', 100, 100), ...doceMeses('D', 'P', 50, 70), ...doceMeses('M', 'P', 10, 100)] }), x = loQueDejaCadaUno(b);
  assert.deepEqual(x.clientes.map((y) => [y.cliente.id, y.queda, y.de_cada_100, y.mostrador]), [['C', 33600, 28, false], ['M', 3360, 28, true], ['D', -1200, -2.86, false]]);
  assert.equal(x.total.queda, margen(b, { desde: CERRADO - 11, hasta: CERRADO }).total.contribucion); assert.equal(x.hacen_la_mitad, 1);
  assert.equal(x.texto, 'Tus clientes te dejaron $32,400 en doce meses, y uno solo dejó la mitad. El mostrador dejó otros $3,360.'); assert.deepEqual([x.con_nombre.queda, x.mostrador.queda], [32400, 3360]);
  assert.deepEqual(x.clientes.filter((y) => y.queda <= 0).map((y) => y.cliente.id), loQueNoDeja(b).clientes.map((y) => y.cliente.id)); revisaSalida(x);
});

test('Quién lo autoriza: el vendedor hasta la mitad del camino, luego quien dirige ventas y abajo del mínimo la dirección general', () => {
  const b = con(), q = (precio, mas = {}) => quienAutoriza(b, { producto: 'P', precio, ...mas });       // lista 100, mínimo 80
  assert.deepEqual([100, 90, 89.99, 80, 79.99].map((x) => q(x).quien), ['vendedor', 'vendedor', 'ventas', 'ventas', 'direccion']);
  assert.deepEqual([q(90).vendedor_hasta, q(90).vendedor_hasta_pct, q(90).minimo_pct], [90, 10, 20]); assert.equal(q(90, { parte_del_vendedor: 0.25 }).quien, 'ventas');
  assert.deepEqual([[94, 5], [95, 5], [70, 30]].map(([x, d]) => q(x, { vendedor_pct: d }).quien), ['ventas', 'vendedor', 'direccion']);       // «hasta 5%», y un 30% que se topa con el mínimo
  const sin = con({ productos: [{ id: 'P', nombre: 'P', linea: 'A', lista: 100, costo: 72, minimo: null }] }); const de = (b_, precio, mas = {}) => { const x = quienAutoriza(b_, { producto: 'P', precio, ...mas }); return [x.quien, x.vendedor_hasta]; };
  // Sin mínimo decide siempre quien dirige ventas, aunque el vendedor tenga su porcentaje. La excepción es el producto al que la persona le puso su propio tope
  assert.deepEqual([de(sin, 50), de(sin, 92, { vendedor_pct: 10 }), de(sin, 100, { vendedor_pct: 10 })], [['ventas', null], ['ventas', null], ['ventas', null]]);
  const propio = (minimo) => con({ productos: [{ id: 'P', nombre: 'P', linea: 'A', lista: 100, costo: 72, minimo, vendedor_hasta: 93 }] }); assert.deepEqual([de(propio(null), 93, { vendedor_pct: 2 }), de(propio(null), 92.99, { vendedor_pct: 2 }), de(propio(80), 93), de(propio(80), 92.99), de(propio(80), 79.99)], [['vendedor', 93], ['ventas', 93], ['vendedor', 93], ['ventas', 93], ['direccion', 93]]);
  // Si su tope llega al mínimo o lo pasa, pregunta cualquier rebaja: 19.99% se queda arriba de $80 y 20% ya lo toca
  assert.deepEqual([de(b, 80.01, { vendedor_pct: 19.99 }), de(b, 80, { vendedor_pct: 19.99 }), de(b, 99.99, { vendedor_pct: 20 }), de(b, 100, { vendedor_pct: 20 }), de(b, 79.99, { vendedor_pct: 20 }), de(propio(93), 99)], [['vendedor', 80.01], ['ventas', 80.01], ['ventas', 100], ['vendedor', 100], ['direccion', 100], ['ventas', 100]]);
  assert.match(quienAutoriza(b, { producto: 'P', precio: 90, vendedor_pct: 20 }).texto, /tu vendedor te pregunta cualquier rebaja/);
});

test('Un precio abajo del mínimo pide la firma de la dirección general, y los textos lo dicen', () => {
  const s = pide({ motivo: 'Otro proveedor le ofrece menos.' }, { descuento_pedido_pct: 25, volumen_prometido: 150 }), b = con({ clientes: [{ id: 'C', nombre: 'Cliente C', plazo: 30, vencido: 5000 }], ventas: doceMeses('C', 'P', 100, 100), solicitudes: [s] });      // lista 100, mínimo 80
  assert.equal(pideFirma(b, s), true); assert.equal(pideFirma(b, s, { descuento_pct: 20 }), false); assert.equal(pideFirma(b, { ...s, tipo: 'plazo', plazo_pedido: 60 }), false);
  // Si ya paga abajo del mínimo y no baja más, no hay nada nuevo que firmar
  const ya = pide({}, { descuento_actual_pct: 25, descuento_pedido_pct: 25 }); assert.equal(pideFirma(con({ ventas: doceMeses('C', 'P', 100, 75), solicitudes: [ya] }), ya), false);
  const r = { estado: 'autorizada con condición', propuesta: {}, falta: 'que pague lo vencido y que firme la dirección general' }, vendedor = respuestaFija(PLANTILLAS, b, s, r), cliente = textoParaCliente(PLANTILLAS, b, s, r);
  assert.match(vendedor, /pague los \$5,000/); assert.match(vendedor, /^Ana, espera antes de ofrecérselo a Cliente C: .*falta que firme la dirección general\.\n\nSi firma, le damos 25%/); assert.doesNotMatch(vendedor, /adelante/); assert.doesNotMatch(cliente, /mínimo|\$80/);
  const pideLa = paraLaDireccion(PLANTILLAS, b, s, r); assert.match(pideLa, /a \$75 por/); assert.match(pideLa, /El mínimo es \$80/); assert.match(pideLa, /Otro proveedor le ofrece menos/); assert.doesNotMatch(pideLa, /undefined|null|NaN|\{/);
});

test('Quién paga menos, por cliente, dice en cuántos casos sí tiene un descuento autorizado', () => {
  const s = pide({ dia: HOY - 60, decision: { dia: HOY - 58, estado: 'autorizada', descuento_pct: 10, alcance: 'todo', vigencia_desde: CERRADO - 1, meses: 3 } }, { volumen_prometido: 10 });
  const b = con({ clientes: [{ id: 'C', nombre: 'Cliente C', plazo: 0 }, { id: 'D', nombre: 'Cliente D', plazo: 0 }], ventas: [...doceMeses('C', 'P', 10, 90), ...doceMeses('D', 'P', 20, 100)], solicitudes: [s] });
  assert.deepEqual(quienPagaMenos(b).por_cliente.map((x) => [x.cliente.id, x.productos, x.con_permiso]), [['C', 1, 1]]);
});

test('Sin vendedor, la respuesta no saluda a «Sin»', () => {
  const s = pide({ vendedor: null }), b = con({ clientes: [{ id: 'C', nombre: 'Cliente C', plazo: 0 }], solicitudes: [s] });
  assert.match(respuestaFija(PLANTILLAS, b, s, { estado: 'rechazada' }), /^Hola, /);
});
