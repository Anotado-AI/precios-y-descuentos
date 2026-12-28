// Un descuento en todo lo que compra, en una línea o en varios productos: se mide en pesos, y todo lo que se compara va al mismo precio. Con la cuenta a mano.
import test from 'node:test';
import assert from 'node:assert/strict';
import { cumplimiento, descuentoVencido, alternativas, historial, renglonesParejos, simula } from '../motor/logica.js';
import { alDecirNo, precioVigente, sugiere } from '../motor/seguimiento.js';
import { con, pide, cerca, revisaSalida, CERRADO, HOY } from './ayuda.js';

// Tres productos de dos líneas. Seis meses a precio de lista; después, tres con 10% de descuento, y los dos que siguen el descuento sigue puesto
const PRODUCTOS = [{ id: 'P', clave: 'P-1', nombre: 'Producto P', linea: 'A', lista: 100, costo: 60, minimo: 80 }, { id: 'Q', clave: 'Q-1', nombre: 'Producto Q', linea: 'A', lista: 50, costo: 30, minimo: 40 }, { id: 'R', clave: 'R-1', nombre: 'Producto R', linea: 'B', lista: 200, costo: 120, minimo: 170 }];
const EMPIEZA = CERRADO - 4, ANTES = { P: 100, Q: 200, R: 50 };                       // 30,000 al mes a precio de lista
const ventas = ({ durante = 1, despues = durante, pct = 10, solo = ['P', 'Q', 'R'], ultimo = CERRADO } = {}) => Array.from({ length: 11 }, (_, i) => EMPIEZA - 6 + i).filter((m) => m <= ultimo).flatMap((mes) => PRODUCTOS.map((p) => {
  const con_ = mes >= EMPIEZA && solo.includes(p.id), veces = mes < EMPIEZA ? 1 : mes < EMPIEZA + 3 ? durante : despues;
  return { mes, cliente: 'C', producto: p.id, cantidad: ANTES[p.id] * veces, precio: con_ ? p.lista * (1 - pct / 100) : p.lista };
}));
const dado = (x = {}, d = {}) => { const { renglones, ...s } = pide(); return { ...s, id: 7, dia: HOY - 170, meses: 3, en: 'todo', descuento_pct: 10, descuento_actual_pct: 0, promete_pesos_al_mes: 36000, ...x, decision: { dia: HOY - 168, estado: 'autorizada', vigencia_desde: EMPIEZA, meses: 3, alcance: 'todo', ...d } }; };
const arma = (v, ...s) => con({ productos: PRODUCTOS, ventas: ventas(v), solicitudes: s });
const mide = (v, s = dado()) => { const b = arma(v, s), x = cumplimiento(b, b.solicitudes[0]); revisaSalida(x); return x; };

test('Autorizar algo en todo sin pedir volumen no hace que la cuenta suponga que deja de comprar', () => {
  // Compra 100 de P a $40 de utilidad, 200 de Q a $20 y 50 de R a $80: $12,000 al mes. Con 10% de descuento deja $3,000 menos
  const { decision, ...s } = dado({ dia: HOY - 1, promete_pesos_al_mes: null }), porEmpezar = { dia: HOY, estado: 'autorizada', vigencia_desde: CERRADO + 2, meses: 3, alcance: 'todo', descuento_pct: 10 }, v = { solo: [] };
  const cambia = (x) => { const b = arma(v, x); return simula(b, b.solicitudes[0], { descuento_pct: 10 }); };
  const antes = cambia({ ...s, decision: null }); cerca(antes.cambio_mes, -3000);
  for (const promete of [null, 0]) { const x = cambia({ ...s, promete_pesos_al_mes: promete, decision: porEmpezar }); cerca(x.cambio_mes, -3000); assert.deepEqual(x.renglones.map((r) => r.volumen), [100, 200, 50]); }
  // Y sigue diciendo que se autorizó sin pedir volumen, no que le prometió algo
  assert.equal(mide({}, dado({ promete_pesos_al_mes: 0 })).estado, 'sin_promesa');
});
test('Compra las mismas piezas con descuento: factura menos, pero no dejó de comprar', () => {
  const x = mide({}); assert.equal(x.solicitud.renglones.length, 3); assert.equal(x.unidad, 'pesos');
  assert.deepEqual([x.estado, x.prometido, x.comprado, x.costo], ['no_cumplio', 108000, 81000, 9000]);                       // 27,000 al mes; el 10% de 30,000 por tres meses
  assert.deepEqual([x.regreso.ya, x.regreso.compro, x.regreso.trajo_neto, x.regreso.por_peso], [90000, 90000, 0, 0]);        // todo a precio de lista: compró lo mismo
  assert.equal(x.dejo.producto.cambio, -9000); assert.doesNotMatch(x.regreso.texto, /dejaste de ganar/);                     // la diferencia es justo lo que costó el descuento
});

test('Lo que recuperó: lo adicional que compró, a su precio de antes, por lo que deja', () => {
  const x = mide({ durante: 1.5 }); assert.equal(x.estado, 'cumplio'); assert.equal(x.comprado, 121500);
  assert.deepEqual([x.regreso.ya, x.regreso.compro, x.costo], [90000, 135000, 13500]);
  assert.equal(x.regreso.trajo, 18000); assert.equal(x.regreso.por_peso, 1.33);                                              // 45,000 más × 40 centavos por peso
  cerca(x.dejo.producto.cambio, x.regreso.trajo_neto - x.costo, 0.02);
  const y = mide({ durante: 0.5 }); assert.equal(y.regreso.trajo_neto, -18000); assert.match(y.regreso.texto, /dejaste de ganar \$18,000/);
});

test('Bajar el precio no es adelantar compras: solo se dice si de verdad compra menos piezas', () => {
  assert.equal(mide({ durante: 1.5, despues: 0.85 }).despues.se_adelanto, false);                                            // factura 23% menos, pero son 15% menos piezas
  assert.equal(mide({ durante: 1.5, despues: 0.7 }).despues.se_adelanto, true);
});

test('Lo que cuesta al mes un descuento que sigue puesto cuenta todos los productos, no el primero', () => {
  const x = mide({}); assert.equal(x.sigue.sigue_puesto, true); assert.deepEqual(x.sigue.por_producto.map((y) => y.al_mes), [1000, 1000, 1000]);
  assert.deepEqual([x.sigue.al_mes, x.sigue.cobras, x.sigue.desde_que_termino], [3000, 3000, 6000]);
  // El de antes era 25% y ya queda abajo del mínimo en los tres: lo que cuesta es contra ese precio, y lo que cobrarías es contra el mínimo
  const y = mide({ pct: 30 }, dado({ descuento_pct: 30, descuento_actual_pct: 25 }));
  assert.deepEqual([y.sigue.al_mes, y.sigue.cobras], [1500, 3500]); assert.ok(y.sigue.por_producto.every((z) => z.al_minimo));  // 30,000 × 5%; hasta el mínimo, 100 × 10 + 200 × 5 + 50 × 30
});

test('En una línea solo se mide esa línea', () => {
  const x = mide({ solo: ['P', 'Q'] }, dado({ en: 'linea', linea: 'A', promete_pesos_al_mes: 25000 })); assert.deepEqual(x.solicitud.renglones.map((r) => r.producto).sort(), ['P', 'Q']);
  assert.deepEqual([x.comprado, x.costo, x.sigue.al_mes], [54000, 6000, 2000]);
});

test('Quien no cumplió y sigue con el descuento no recibe otro: se le dice qué terminó y qué le toca', () => {
  const nueva = { ...dado({ id: 8, dia: HOY - 2, descuento_pct: 15, descuento_actual_pct: 10 }), decision: null }, b = arma({}, dado(), nueva), s = b.solicitudes.find((x) => x.id === 8), d = descuentoVencido(b, s), r = sugiere(b, s);
  assert.deepEqual([d.id, d.descuento_pct, d.le_toca_pct, d.productos], [7, 10, 0, 3]); assert.equal(r.estado, 'rechazada'); assert.match(r.porque, /10% en 3 productos ya terminó/);
  // Con un descuento distinto en cada producto no hay un solo porcentaje que decir
  const suelto = dado({ en: undefined, descuento_pct: undefined, promete_pesos_al_mes: undefined, renglones: PRODUCTOS.map((p, i) => ({ producto: p.id, descuento_pedido_pct: 10, descuento_autorizado_pct: 10, descuento_actual_pct: i, volumen_prometido: ANTES[p.id] * 2 })) });
  const c = arma({}, suelto, nueva), e = descuentoVencido(c, c.solicitudes.find((x) => x.id === 8)); assert.equal(e.le_toca_pct, null); revisaSalida({ texto: sugiere(c, c.solicitudes.find((x) => x.id === 8)).porque });
});

test('A quien pide más días para pagar no se le ofrece nada', () => {
  const s = pide({ tipo: 'plazo', plazo_actual: 30, plazo_pedido: 60 }, { descuento_pedido_pct: undefined, volumen_prometido: 6000 }), l = alternativas(con({ solicitudes: [s] }), s);
  assert.deepEqual(l.alternativas, []);
});

test('Si dijiste que no en todo lo que compra, se compara todo lo que compra, en pesos', () => {
  const no = dado({ dia: HOY - 130 }, { dia: HOY - 128, estado: 'rechazada', vigencia_desde: undefined }), x = alDecirNo(arma({ pct: 0, durante: 0.5 }, no)); assert.equal(x.casos, 1);
  const k = x.lista[0]; assert.equal(k.unidad, 'pesos'); assert.ok(k.antes > k.despues);
});

test('Lo prometido se cierra antes que el descuento: si no llegó, el descuento se acaba ahí', () => {
  const m = (comprado) => mide({}, dado({ medido: { prometido: 100000, comprado, hasta: EMPIEZA } }, { meses: 5 })), x = m(40000);
  assert.equal(x.vigencia.hasta, EMPIEZA); assert.match(x.texto, /Como no llegó, el descuento ya no le toca\./); assert.ok(x.sigue.al_mes > 0);
  const y = m(100000); assert.equal(y.vigencia.hasta, EMPIEZA + 4); assert.equal(y.sigue?.al_mes ?? 0, 0);
});

test('Lo que se cobró de menos se dice con su monto, aunque sea un solo producto', () => {
  const x = mide({ pct: 14 }); assert.equal(x.de_menos, 3600); assert.match(x.aviso, /\$3,600/);                              // 4 puntos de 90,000
  assert.equal(mide({}).aviso, null);
});

test('Sin volumen pero con una condición, se pide revisarla', () => {
  const x = mide({}, dado({ promete_pesos_al_mes: undefined }, { condicion: 'Que pague de contado.' })); assert.match(x.texto, /con esta condición: que pague de contado\. Revisa si la cumplió\./); assert.equal(x.pct, null);
});

test('Un total que no se reparte exacto entre los meses cierra completo', () => {
  const x = mide({}, dado({ promete_pesos_al_mes: 66666.67 })); assert.equal(x.prometido, 200000);
});

test('Sin porcentaje, lo prometido se reparte según lo que ya compra', () => {
  const b = arma({ pct: 0 }), l = renglonesParejos(b, { cliente: 'C', promete_pesos_al_mes: 60000 }); assert.equal(l.length, 3); assert.ok(l.every((r) => r.volumen_prometido > 0));
  cerca(l.reduce((s, r) => s + r.volumen_prometido * PRODUCTOS.find((p) => p.id === r.producto).lista, 0), 60000, 5);
});

test('El precio que rige sale del descuento en todo, y al terminar regresa', () => {
  const b = arma({}, dado()), en = (mes) => precioVigente(b, { cliente: 'C', producto: 'Q', mes, cantidad: 10 }).precio; assert.deepEqual([en(EMPIEZA), en(CERRADO + 1)], [45, 50]);
});

test('Una promesa anotada aparte se ve mes por mes en pesos, aunque el producto se pida por pieza', () => {
  const b0 = pide(), s = { ...b0, id: 7, dia: HOY - 170, meses: 3, renglones: [{ ...b0.renglones[0], producto: 'P', volumen_prometido: 150, descuento_pedido_pct: 10, descuento_actual_pct: 0 }], medido: { prometido: 40000, comprado: 27000 }, decision: { dia: HOY - 168, estado: 'autorizada', descuento_pct: 10, vigencia_desde: EMPIEZA } };
  const x = mide({}, s); assert.equal(x.unidad, 'pesos'); assert.deepEqual([x.meses[0].prometido, x.meses[0].comprado], [13500, 9000]); assert.equal(x.pct, 67.5);      // 150 y 100 piezas a $90
});

test('El resumen de todos los descuentos cuenta estos en pesos', () => {
  const h = historial(arma({}, dado())); revisaSalida(h); assert.equal(h.no_cumplieron, 1); assert.equal(h.lista[0].adicional.prometido_mes, 6000); assert.equal(h.lista[0].adicional.comprado_mes, -3000);
});
