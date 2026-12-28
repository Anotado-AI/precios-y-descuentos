// Datos que faltan o que vienen a medias: qué dice la app y qué no inventa.
import test from 'node:test';
import assert from 'node:assert/strict';
import { alternativas, analiza, bandeja, comoCumplen, cumplimiento, historial, loQueDejaCadaUno, loQueNoDeja, margen, paraRenegociar, piezas, resumenDelMes, total, renglonesDe } from '../motor/logica.js';
import { fichaDeCliente, precioVigente, renglonesParejos, sugiere } from '../motor/seguimiento.js';
import { con, pide, doceMeses, CERRADO, HOY, cerca } from './ayuda.js';

const P = { id: 'P', nombre: 'Producto P', linea: 'A', lista: 100, costo: 72, minimo: 80 }, Q = { id: 'Q', nombre: 'Producto Q', linea: 'B', lista: 50, costo: null, minimo: null };

test('Un producto sin costo no parece una pérdida: sale completo, con sus propios cargos', () => {
  // P: 100 × $100, costo $72 y $300 de flete → deja 2,800 − 300 = 2,500 al mes. Q: 200 × $50 sin costo, con $400 de flete y $100 de bonificación
  const v = [...doceMeses('C', 'P', 100, 100, { flete: 300 }), ...doceMeses('C', 'Q', 200, 50, { flete: 400, bonificacion: 100 })], b = con({ productos: [P, Q], ventas: v }), t = margen(b, { desde: CERRADO - 11, hasta: CERRADO }).total;
  assert.equal(t.contribucion, 2500 * 12); assert.deepEqual([t.facturado_sin_costo, t.neto_sin_costo, t.falta_todo_el_costo], [120000, (10000 - 500) * 12, false]);
  assert.equal(t.margen_pct, 25.77);                                             // 2,500 ÷ (10,000 − 300)
  cerca(t.neto - t.neto_sin_costo - t.costo, t.contribucion);
});

test('Si ningún producto trae costo, no se inventa que perdiste', () => {
  const b = con({ productos: [{ ...P, costo: null }], ventas: doceMeses('C', 'P', 100, 100, { flete: 900 }) }), t = total(renglonesDe(b, CERRADO - 11, CERRADO)); assert.equal(t.falta_todo_el_costo, true); assert.equal(t.contribucion, 0); assert.equal(loQueNoDeja(b).clientes.length, 0);
});

test('Un costo que se estimó se marca, aunque ya venga escrito', () => {
  const b = con({ productos: [{ ...P, costo_estimado: true }] }); assert.equal(margen(b, { desde: CERRADO, hasta: CERRADO }).total.costo_estimado, true);
});

test('Un descuento sin fecha de término sigue vigente y se mide hasta el último mes completo', () => {
  // Empezó hace cuatro meses cerrados, prometió 120 al mes y compró 100: 400 de 480
  const s = pide({ dia: HOY - 160, decision: { dia: HOY - 159, estado: 'autorizada', descuento_pct: 10, alcance: 'todo', vigencia_desde: CERRADO - 3, sin_termino: true } }, { descuento_actual_pct: 0, volumen_hoy: 100, volumen_prometido: 120 });
  const v = doceMeses('C', 'P', 100, 100).map((x) => (x.mes >= CERRADO - 3 ? { ...x, precio: 90 } : x)), b = con({ ventas: v, solicitudes: [s] }), x = cumplimiento(b, b.solicitudes[0]);
  assert.deepEqual([x.estado, x.prometido, x.comprado, x.sin_termino], ['no_cumplio', 480, 400, true]); assert.equal(x.costo, 4000); assert.equal(x.sigue.al_mes, 1000); assert.equal(x.sigue.desde_que_termino, 0);
  const p = precioVigente(b, { cliente: 'C', producto: 'P' }); assert.deepEqual([p.precio, p.origen, p.hasta, p.aviso], [90, 'autorizado', null, null]);
  assert.match(historial(b).frase, /no ha comprado lo que prometió/); assert.doesNotMatch(historial(b).frase, /terminaron/);
});

test('Si no se sabe qué descuento tenía antes, sale de lo que compró antes de que empezara', () => {
  // Pidió y empezó el mismo mes. Esa compra ya trae el precio nuevo: el de antes es el de un mes atrás, 5%
  const s = pide({ dia: HOY - 100, meses: 2, decision: { dia: HOY - 100, estado: 'autorizada', descuento_pct: 15, alcance: 'todo', meses: 2, vigencia_desde: CERRADO - 2 } }), v = doceMeses('C', 'P', 100, 95).map((x) => (x.mes >= CERRADO - 2 ? { ...x, precio: 85 } : x)), x = cumplimiento(con({ ventas: v, solicitudes: [s] }), s);
  assert.equal(x.descuento_antes_pct, 5); assert.equal(x.costo, 2000);           // 200 × $10
});

test('«20% en todo» cuenta también lo que empezó a comprar con el descuento', () => {
  // Antes compraba 100 de P. Con el descuento agregó 50 de Q al mes. Prometió $10,000 al mes
  const q = { ...Q, costo: 30 }, v = [...doceMeses('C', 'P', 100, 100).filter((x) => x.mes <= CERRADO - 3), ...[2, 1, 0].flatMap((i) => [{ mes: CERRADO - i, cliente: 'C', producto: 'P', cantidad: 100, precio: 80 }, { mes: CERRADO - i, cliente: 'C', producto: 'Q', cantidad: 50, precio: 40 }])], b = con({ productos: [P, q], ventas: v }), r = renglonesParejos(b, { cliente: 'C', descuento_pct: 20, promete_pesos_al_mes: 10000, desde: CERRADO - 2, meses: 3 });
  assert.deepEqual(r.map((x) => [x.producto, x.volumen_hoy, x.volumen_prometido]), [['P', 100, 125], ['Q', 0, 0]]);
  const s = { ...pide({ dia: HOY - 100, meses: 3, decision: { dia: HOY - 99, estado: 'autorizada', descuento_pct: 20, alcance: 'todo', meses: 3, vigencia_desde: CERRADO - 2 } }), renglones: r }, x = cumplimiento(con({ productos: [P, q], ventas: v, solicitudes: [s] }), s);
  assert.deepEqual([x.prometido, x.comprado, x.estado], [30000, 30000, 'cumplio']);      // 3 × (100 × $80 + 50 × $40)
  // Un cliente nuevo no tiene compras de antes: la promesa se reparte como compró
  const n = renglonesParejos(con({ ventas: [2, 1, 0].map((i) => ({ mes: CERRADO - i, cliente: 'N', producto: 'P', cantidad: 60, precio: 80 })) }), { cliente: 'N', descuento_pct: 20, promete_pesos_al_mes: 8000, desde: CERRADO - 2, meses: 3 }); assert.deepEqual(n.map((x) => [x.volumen_hoy, x.volumen_prometido]), [[0, 100]]);
});

test('Los nombres con el acento suelto, como salen de algunos sistemas, también van en plural', () => { assert.equal(piezas(3, 'galón'.normalize('NFD')), '3 galones'); });

const PQ = [P, { ...Q, costo: 30 }], tres = [2, 1, 0], trato = (mas = {}, d = {}) => ({ id: 9, dia: HOY - 100, cliente: 'C', vendedor: 'V', tipo: 'precio', motivo: '', meses: 3, decision: { dia: HOY - 99, estado: 'autorizada', descuento_pct: 20, alcance: 'todo', meses: 3, vigencia_desde: CERRADO - 2, ...d }, ...mas });
const compras = (p = 80, q = 40) => [...doceMeses('C', 'P', 100, 100).filter((x) => x.mes < CERRADO - 2), ...tres.flatMap((i) => [{ mes: CERRADO - i, cliente: 'C', producto: 'P', cantidad: 100, precio: p }, { mes: CERRADO - i, cliente: 'C', producto: 'Q', cantidad: 50, precio: q }])];
const mide = (s, v = compras(), mas = {}) => { const b = con({ productos: PQ, ventas: v, solicitudes: [s], ...mas }); return { b, x: cumplimiento(b, b.solicitudes[0]) }; };

test('Un descuento «en todo» va sin lista de productos, y lo prometido en pesos se mide con lo facturado', () => {
  // Al mes: 100 × $80 + 50 × $40 = $10,000. Prometió $9,900
  const { x } = mide(trato({ en: 'todo', descuento_pct: 20, promete_pesos_al_mes: 9900 })); assert.deepEqual([x.unidad, x.prometido, x.comprado, x.estado], ['pesos', 29700, 30000, 'cumplio']);
  // Antes compraba $10,000 al mes de P a precio de lista: prometió $100 menos, así que quedó de seguir como iba
  assert.equal(x.adicional, null); assert.equal(x.sigue_igual, true);
});

test('Después de un alza, lo prometido en pesos se compara con lo que de veras se facturó', () => {
  // La lista de P sube de $100 a $110 en el último mes: factura 100 × $80, 100 × $80 y 100 × $88 = $24,800. Prometió $8,200 al mes, $24,600
  const p = { ...P, lista: [{ desde: CERRADO - 30, valor: 100 }, { desde: CERRADO, valor: 110 }] }, v = [...doceMeses('C', 'P', 100, 100).filter((x) => x.mes < CERRADO - 2), ...tres.map((i) => ({ mes: CERRADO - i, cliente: 'C', producto: 'P', cantidad: 100, precio: i ? 80 : 88 }))], s = trato({ en: 'todo', descuento_pct: 20, promete_pesos_al_mes: 8200 }), b = con({ productos: [p], ventas: v, solicitudes: [s] }), x = cumplimiento(b, b.solicitudes[0]);
  assert.deepEqual([x.comprado, x.estado, x.aviso], [24800, 'cumplio', null]);
});

test('Lo que compra otra clave del mismo dueño también cuenta para lo que prometió', () => {
  const s = trato({ en: 'todo', descuento_pct: 20, promete_pesos_al_mes: 12000 }), v = [...compras(), ...tres.map((i) => ({ mes: CERRADO - i, cliente: 'C2', producto: 'P', cantidad: 25, precio: 91 }))];
  assert.equal(mide(s, v).x.estado, 'no_cumplio');                                // $30,000 de $36,000
  const x = mide({ ...s, cuenta_con: ['C2'] }, v).x; assert.deepEqual([x.comprado, x.estado], [36825, 'cumplio']);      // más 3 × 25 × $91
  assert.equal(x.costo, 7500);                                                    // el descuento solo se le dio a la primera: 3 × (100 × $20 + 50 × $10)
});

test('Descuento en un producto a cambio de toda su compra', () => {
  const s = trato({ mide: 'todo', promete_pesos_al_mes: 9000, renglones: [{ producto: 'P', descuento_pedido_pct: 20, descuento_actual_pct: 0 }] }), x = mide(s, compras(80, 50)).x;
  assert.deepEqual([x.comprado, x.prometido, x.estado], [31500, 27000, 'cumplio']);      // 3 × (100 × $80 + 50 × $50), aunque el descuento solo es en P
  assert.equal(mide({ ...s, mide: undefined }, compras(80, 50)).x.comprado, 24000);
});

test('Una promesa que no va mes por mes entra ya medida, y una duda no se vuelve un incumplimiento', () => {
  const s = trato({ en: 'todo', descuento_pct: 20, medido: { prometido: 25000, comprado: 21000, nota: 'Es su pedido más grande, el del día 12.' } }), x = mide(s).x;
  assert.deepEqual([x.estado, x.pct, x.texto], ['no_cumplio', 84, 'Prometió comprar $25,000 y compró $21,000: 84%. Es su pedido más grande, el del día 12.']); assert.equal(x.adicional, null);
  const d = mide(trato({ en: 'todo', descuento_pct: 20, promete_pesos_al_mes: 50000, duda: 'Falta saber si la otra sucursal también cuenta.' })); assert.deepEqual([d.x.estado, d.x.texto], ['en_duda', 'Falta saber si la otra sucursal también cuenta.']); assert.deepEqual([historial(d.b).revisados, historial(d.b).en_duda], [0, 1]);
});

test('La bonificación pactada en el mismo trato también cuesta', () => {
  const x = mide(trato({ en: 'todo', descuento_pct: 20, promete_pesos_al_mes: 9000 }, { bonificacion_pct: 5 })).x; assert.equal(x.costo, 9000);      // $7,500 de descuento y 5% de $30,000
  assert.equal(x.cuenta_costo.renglones.at(-1).valor, 1500); cerca(x.cuenta_costo.renglones.reduce((a, r) => a + r.valor, 0), 9000);
});

test('El precio de hoy en un producto que nunca había comprado: con el descuento vigente y cuando ya venció', () => {
  const en = (meses, desde, mas = {}) => con({ productos: [...PQ, { id: 'R', nombre: 'Producto R', linea: 'B', lista: 200, costo: 100, minimo: 120 }], ventas: compras(), solicitudes: [trato({ en: 'todo', descuento_pct: 20, ...mas }, { meses, vigencia_desde: desde })] });
  assert.deepEqual([precioVigente(en(12, CERRADO - 2), { cliente: 'C', producto: 'R' }).precio, precioVigente(en(12, CERRADO - 2), { cliente: 'C', producto: 'Q' }).precio], [160, 40]);
  const q = precioVigente(en(3, CERRADO - 2), { cliente: 'C', producto: 'Q' }); assert.deepEqual([q.precio, q.origen, q.aviso.clave], [50, 'lista', 'vencido']);      // Q lo compró solo con descuento: eso no es su precio de siempre
  assert.equal(precioVigente(en(12, CERRADO - 2, { en: 'linea', linea: 'A' }), { cliente: 'C', producto: 'R' }).precio, 200);
});

test('Una condición sin producto vale para todos, y la que sí lo dice le gana', () => {
  const b = con({ productos: PQ, ventas: [], condiciones: [{ cliente: 'C', producto: 'P', desde: CERRADO - 5, descuento_pct: 15 }, { cliente: 'C', desde: CERRADO - 5, descuento_pct: 12 }] }); assert.deepEqual(['P', 'Q'].map((producto) => precioVigente(b, { cliente: 'C', producto }).precio), [85, 44]);
});

test('Si falta el costo no recomienda que no: dice que no se sabe, y tampoco inventa lo que dejaban', () => {
  const sin = [{ ...P, costo: null, minimo: null }], b = con({ productos: sin, solicitudes: [pide()] }), g = sugiere(b, b.solicitudes[0]); assert.deepEqual([g.estado, g.porque], ['sin_datos', 'Falta el costo para saber si conviene.']);
  const s = pide({ dia: HOY - 100, meses: 3, decision: { dia: HOY - 99, estado: 'autorizada', descuento_pct: 10, alcance: 'todo', meses: 3, vigencia_desde: CERRADO - 2 } }), h = con({ productos: sin, ventas: doceMeses('C', 'P', 100, 100, { flete: 500 }), solicitudes: [s] }); assert.equal(cumplimiento(h, h.solicitudes[0]).dejo, null);
});

test('Un descuento en todo de alguien que nunca ha comprado no detiene la app: queda en lo que no se pudo leer', () => {
  const b = con({ productos: PQ, ventas: [], solicitudes: [trato({ en: 'todo', descuento_pct: 20 })] }); assert.equal(b.solicitudes.length, 0); assert.match(b.saltados[0].motivo, /no ha comprado/);
});

// ---------- lo que se ve en las pantallas cuando falta un dato
test('Quien pierde aunque le falte el costo de una parte sí sale en «Lo que no deja», y dice qué no cuenta', () => {
  // P a $60 con costo $72: pierde $1,200 al mes. De Q, sin costo, compra $500 al mes: aunque se quedara completo, pierde
  const v = [...doceMeses('C', 'P', 100, 60), ...doceMeses('C', 'Q', 10, 50)], b = con({ productos: [P, Q], ventas: v }), x = loQueNoDeja(b).clientes[0];
  assert.deepEqual([x.queda, x.sin_costo], [-14400, 6000]); assert.match(x.texto, /te costó \$14,400/); assert.match(x.texto, /No cuenta \$6,000 de productos que no traen costo\. Aunque esos no te costaran nada, perderías \$8,\d{3}\./);
  assert.equal(x.hoy.alza_pct, 20);                                              // $1,200 entre los $6,000 al mes que sí traen costo
  assert.match(resumenDelMes(b).texto, /Es Cliente C: compró/);
  // Si lo que falta sí lo puede sacar de pérdida, no se dice que pierde
  const dudoso = con({ productos: [P, Q], ventas: [...doceMeses('C', 'P', 100, 60), ...doceMeses('C', 'Q', 40, 50)] }); assert.equal(loQueNoDeja(dudoso).clientes.length, 0);
});

test('De cada $100 que facturas: solo entre lo que trae costo, y nada si no se sabe', () => {
  // P deja 28 de cada 100. Q no trae costo
  const v = [...doceMeses('C', 'P', 100, 100), ...doceMeses('C', 'Q', 100, 50)], b = con({ productos: [P, Q], ventas: v });
  assert.equal(fichaDeCliente(b, 'C').de_cada_100, 28); assert.equal(loQueDejaCadaUno(b).clientes[0].de_cada_100, 28); assert.equal(loQueDejaCadaUno(b).total.de_cada_100, 28);
  assert.deepEqual(margen(b).por_linea.map((x) => [x.id, x.de_cada_100_facturados]), [['A', 28], ['B', null]]); assert.equal(margen(b).por_vendedor[0].de_cada_100_facturados, 28);
  const nada = fichaDeCliente(con({ productos: [{ ...P, costo: null }] }), 'C'); assert.equal(nada.de_cada_100, null); assert.match(nada.texto, /Falta el costo de lo que compra/); assert.doesNotMatch(nada.texto, /te dejó/);
});

test('De un producto que nunca ha comprado no se ofrece «lo que pase de cero»', () => {
  const s = pide({}, { producto: 'Q', descuento_pedido_pct: 10, volumen_prometido: 40 }), b = con({ productos: PQ, solicitudes: [s] }), l = alternativas(b, b.solicitudes[0]).alternativas, x = l.find((y) => y.clave === 'adicional');
  assert.equal(x.aplica, false); assert.match(x.por_que_no, /Todavía no compra este producto/); assert.doesNotMatch(JSON.stringify([l, sugiere(b, b.solicitudes[0])]), /pase de 0/);
});

test('Lo que ya tenía el cliente se dice como es: en duda, sin término o sin volumen a cambio', () => {
  const otra = pide({ id: 20 }), dice = (s) => analiza(con({ productos: PQ, ventas: compras(), solicitudes: [s, otra] }), otra).antecedentes.texto;
  assert.match(dice(trato({ renglones: [{ producto: 'P', descuento_pedido_pct: 20, volumen_prometido: 150 }], duda: 'Falta saber si cuenta lo de la otra bodega.' })), /no está claro si cumplió\. Falta saber si cuenta lo de la otra bodega\./);
  assert.equal(dice(trato({ renglones: [{ producto: 'P', descuento_pedido_pct: 20 }] })), 'Ya se le había autorizado un descuento sin pedirle volumen a cambio.');
});

test('Un descuento sin término que no cumple dice lo que cuesta al mes, y va antes que los que ya vencieron', () => {
  const fijo = { ...trato({ id: 1, renglones: [{ producto: 'P', descuento_pedido_pct: 20, descuento_actual_pct: 0, volumen_prometido: 150 }] }, { sin_termino: true }) }, viejo = { ...trato({ id: 2, cliente: 'D', dia: HOY - 220, renglones: [{ producto: 'P', descuento_pedido_pct: 20, descuento_actual_pct: 0, volumen_prometido: 150 }] }, { dia: HOY - 219, vigencia_desde: CERRADO - 6 }) };
  const b = con({ productos: PQ, clientes: [{ id: 'C', nombre: 'Cliente C', vendedor: 'v1', plazo: 0 }, { id: 'D', nombre: 'Cliente D', vendedor: 'v1', plazo: 0 }], ventas: [...compras(), ...doceMeses('D', 'P', 100, 100).map((x) => (x.mes >= CERRADO - 6 ? { ...x, precio: 80 } : x))], solicitudes: [fijo, viejo] }), l = paraRenegociar(b).lista;
  assert.deepEqual(l.map((x) => x.id), [1, 2]); assert.match(l[0].que_hacer, /No tiene fecha de término y te cuesta \$2,000 al mes/); assert.doesNotMatch(l[0].que_hacer, /\$0/); assert.match(l[1].que_hacer, /ha costado \$8,000 desde que terminó/);
});

test('Con un solo descuento la oración va en singular', () => {
  const s = trato({ renglones: [{ producto: 'P', descuento_pedido_pct: 20, descuento_actual_pct: 0, volumen_prometido: 150 }] }), b = con({ productos: PQ, ventas: compras(), solicitudes: [s] }), t = con({ productos: PQ, ventas: compras(), solicitudes: [{ ...s, decision: { ...s.decision, sin_termino: true } }] });
  assert.match(comoCumplen(b).texto, /^Solo ha terminado un descuento con volumen prometido/); assert.equal(historial(t).frase, 'En el único descuento con volumen prometido, el cliente no ha comprado lo que prometió.');
  assert.equal(bandeja(con({ solicitudes: [pide()] })).titulo, 'Hay una solicitud por contestar'); assert.equal(bandeja(con({})).titulo, 'No hay solicitudes por contestar');
});
