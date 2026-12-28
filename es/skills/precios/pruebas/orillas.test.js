// Los casos de orilla: sin datos, un solo registro, empates, ceros y lo que falta en el archivo de cualquier empresa.
import test from 'node:test';
import assert from 'node:assert/strict';
import { prepara, bandeja, analiza, alternativas, simula, siSuboElPrecio, historial, paraRenegociar, margen, margenDelMes, quienPagaMenos, loQueNoDeja, debajoDelMinimo, resumenDelMes, queCambio, cumplimiento, decide, volumenDeHoy, pesos, monto, numero, porciento, piezas, enPlural, diaDeFecha, mesDeFecha, mesesNaturales, cascada } from '../motor/logica.js';
import { precioVigente } from '../motor/seguimiento.js';
import { con, empresa, pide, doceMeses, revisaSalida, CERRADO, HOY } from './ayuda.js';

const todo = (b) => [bandeja(b), historial(b), paraRenegociar(b), margenDelMes(b), quienPagaMenos(b), loQueNoDeja(b), debajoDelMinimo(b), resumenDelMes(b), queCambio(b, b)];

test('Sin ningún dato: ninguna pantalla truena', () => {
  const b = prepara({ hoy: HOY, meses: mesesNaturales('2026-01-01', '2026-12-31') });
  todo(b).forEach((x) => revisaSalida(x));
  assert.equal(bandeja(b).frase, 'No hay solicitudes por contestar.');
  assert.equal(historial(b).frase, 'Todavía no termina ningún descuento con volumen prometido.');
  assert.equal(resumenDelMes(b).texto, 'Todavía no hay un mes cerrado con ventas.');
  assert.equal(margenDelMes(b), null);
});

test('El día de hoy fuera del calendario avisa', () => assert.throws(() => prepara({ hoy: 1, meses: mesesNaturales('2026-01-01', '2026-01-31') }), /no cae en ninguno/));

test('Una sola venta y una sola solicitud', () => {
  const b = con({ ventas: [{ mes: CERRADO, cliente: 'C', producto: 'P', cantidad: 10, precio: 95 }], solicitudes: [pide()] });
  todo(b).forEach((x) => revisaSalida(x));
  const a = analiza(b, pide());
  assert.deepEqual([a.renglones[0].hoy.volumen, a.renglones[0].hoy.precio, a.renglones[0].hoy.descuento_pct], [10, 95, 5]);       // sin condiciones: sale de su última compra
  assert.equal(quienPagaMenos(b).casos, 0);
});

test('El mes en curso no cuenta como cerrado', () => {
  const b = con({ ventas: [{ mes: CERRADO + 1, cliente: 'C', producto: 'P', cantidad: 10, precio: 95 }] });
  assert.equal(margenDelMes(b), null);
  todo(b).forEach((x) => revisaSalida(x));
});

test('Cliente nuevo que nunca ha comprado: todo es adicional', () => {
  const b = con({ clientes: [{ id: 'C', nombre: 'Cliente C', plazo: 0 }, { id: 'N', nombre: 'Nuevo', plazo: 0 }] }), a = analiza(b, pide({ cliente: 'N' }, { volumen_prometido: 100 }));
  assert.equal(a.semaforo.color, 'verde');                          // 100 × 18 contra nada
  assert.equal(a.para_quedar_igual.texto, 'Hoy no compra este producto, así que no hay nada que igualar.');
  assert.ok(a.avisos.some((x) => x.clave === 'nunca_lo_compra'));
  revisaSalida(a); revisaSalida(alternativas(b, pide({ cliente: 'N' }, { volumen_prometido: 100 })));
});

test('No promete más volumen: no hay adicionales ni descuento menor', () => {
  const x = alternativas(con(), pide({}, { volumen_prometido: 4000 })).alternativas, no = (k) => x.find((y) => y.clave === k);
  assert.deepEqual(['adicional', 'al_cumplir', 'descuento_menor'].map((k) => no(k).aplica), [false, false, false]);
  assert.match(no('descuento_menor').por_que_no, /cualquier descuento te deja menos/);
});

test('Si en seis meses devolvió más de lo que compró, hoy compra cero, no menos que cero', () => {
  const b = con({ ventas: [{ mes: CERRADO - 1, cliente: 'C', producto: 'P', cantidad: 10, precio: 100 }, { mes: CERRADO, cliente: 'C', producto: 'P', cantidad: -16, precio: 100 }] });
  assert.equal(volumenDeHoy(b, 'C', 'P').promedio, 0);
  for (const v of [0, 50]) { const s = pide({}, { volumen_prometido: v }); assert.equal(analiza(b, s).si_en_todo.contribucion_hoy_mes, 0); revisaSalida(analiza(b, s)); revisaSalida(alternativas(b, s)); }
});

test('Prometer cero o menos que hoy no rompe la cuenta', () => {
  for (const v of [0, 100]) { const s = pide({}, { volumen_prometido: v }), a = analiza(con(), s); assert.equal(a.semaforo.color, 'amarillo'); revisaSalida(a); revisaSalida(alternativas(con(), s)); }
});

test('Falta el costo: usa el margen de la línea y lo dice; si tampoco hay margen, no inventa', () => {
  const productos = [{ id: 'P', nombre: 'Producto P', linea: 'A', lista: 100, costo: null, minimo: null }], conMargen = con({ productos, parametros: { tasa_anual_pct: 0, margen_linea_pct: { A: 28 } } }), a = analiza(conMargen, pide());
  assert.deepEqual([a.renglones[0].costo, a.renglones[0].costo_estimado, a.semaforo.color], [72, true, 'amarillo']);
  assert.ok(a.avisos.some((x) => x.clave === 'costo_estimado') && a.avisos.some((x) => x.clave === 'sin_minimo'));
  assert.equal(margen(conMargen).total.costo_estimado, true);
  const sin = con({ productos, solicitudes: [pide()] }), z = analiza(sin, pide());
  assert.deepEqual([z.semaforo.color, z.si_en_todo.contribucion_mes, z.en_juego], ['sin_datos', null, null]);
  assert.equal(margen(sin).total.contribucion, 0);                  // esa venta se aparta y se enseña como venta sin costo
  assert.equal(margen(sin).total.facturado_sin_costo, 400000);
  assert.equal(loQueNoDeja(sin).clientes.length, 0);
  assert.equal(siSuboElPrecio(sin, { cliente: 'C', producto: 'P', alza_pct: 5 }).puede_perder_pct, null);
});

test('Margen por línea: el costo sale de lo que se factura en promedio, no de la lista', () => {
  const b = con({ productos: [{ id: 'P', nombre: 'Producto P', linea: 'A', lista: 100, costo: null, minimo: null }], parametros: { margen_linea_pct: { A: 25 } }, ventas: doceMeses('C', 'P', 100, 80) });
  assert.equal(analiza(b, pide()).renglones[0].costo, 60);          // $80 × 75%
});

test('Margen por línea: si lo devuelto pesa más que lo vendido, el costo sale de la lista y no queda negativo', () => {
  const b = con({ productos: [{ id: 'P', nombre: 'Producto P', linea: 'A', lista: 100, costo: null, minimo: null }], parametros: { margen_linea_pct: { A: 25 } }, ventas: [{ mes: CERRADO, cliente: 'C', producto: 'P', cantidad: 10, precio: 50 }, { mes: CERRADO, cliente: 'C', producto: 'P', cantidad: -8, precio: 100 }] });
  assert.equal(analiza(b, pide()).renglones[0].costo, 75);          // vendió $500 y le devolvieron $800: no hay promedio que sirva
});

test('Sin lista de precios: usa el último precio que pagó', () => {
  const b = con({ productos: [{ id: 'P', nombre: 'Producto P', linea: 'A', lista: null, costo: 72, minimo: null }], ventas: doceMeses('C', 'P', 100, 90) }), a = analiza(b, pide());
  assert.deepEqual([a.renglones[0].hoy.precio, a.renglones[0].pide.precio], [90, 81]);
  assert.ok(a.avisos.some((x) => x.clave === 'sin_lista'));
  todo(b).forEach((x) => revisaSalida(x));
});

test('Producto o cliente que no está en los catálogos: la venta no se pierde', () => {
  const b = con({ ventas: [...doceMeses('C', 'P', 10, 100), { mes: CERRADO, cliente: 'X9', producto: 'Z', cantidad: 5, precio: 10 }, { mes: CERRADO, cliente: 'C', producto: 'P', cantidad: null, precio: 10 }] }), t = margen(b).total;
  assert.deepEqual([t.facturado, t.facturado_sin_costo, b.saltados.length], [1050, 50, 1]);
  todo(b).forEach((x) => revisaSalida(x));
});

test('Montos en cero: precio cero, venta cero y contribución cero', () => {
  const b = con({ ventas: [...doceMeses('C', 'P', 10, 72), { mes: CERRADO, cliente: 'C', producto: 'P', cantidad: 5, precio: 0 }, { mes: CERRADO, cliente: 'C', producto: 'P', cantidad: 0, precio: 100 }] });
  todo(b).forEach((x) => revisaSalida(x));
  const justo = loQueNoDeja(con({ ventas: doceMeses('C', 'P', 10, 72) }));          // $72 de precio y $72 de costo
  assert.deepEqual([justo.clientes.length, justo.clientes[0].queda], [1, 0]);
  assert.match(justo.clientes[0].texto, /no te dejó nada/);
});

test('Hoy ya pierde con el producto: no hay volumen que lo arregle', () => {
  const b = con({ ventas: doceMeses('C', 'P', 100, 70) }), a = analiza(b, pide({}, { descuento_pedido_pct: 32 }));
  assert.equal(a.semaforo.color, 'rojo');
  assert.match(a.para_quedar_igual.texto, /Hoy ya pierdes/);
  assert.ok(a.avisos.some((x) => x.clave === 'ya_abajo'));
  revisaSalida(alternativas(b, pide({}, { descuento_pedido_pct: 32 })));
  assert.match(siSuboElPrecio(b, { cliente: 'C', producto: 'P', alza_pct: 5 }).texto, /empieza a dejar/);         // 70 × 1.05 = 73.50
});

test('Empates: el orden no cambia y manda la más antigua', () => {
  const s = [pide({ id: 3, dia: HOY - 1 }), pide({ id: 2, dia: HOY - 5 }), pide({ id: 1, dia: HOY - 1 })];
  assert.deepEqual(bandeja(con({ solicitudes: s })).lista.map((x) => x.id), [2, 1, 3]);
  assert.deepEqual(bandeja(con({ solicitudes: [...s].reverse() })).lista.map((x) => x.id), [2, 1, 3]);
});

test('Compró justo lo prometido: cumplió. Una pieza menos: no, y no dice 100%', () => {
  const s = pide({ dia: HOY - 60, meses: 1, decision: { dia: HOY - 58, estado: 'autorizada', descuento_pct: 0, vigencia_desde: CERRADO } }), en = (v) => cumplimiento(con(), { ...s, renglones: [{ ...s.renglones[0], volumen_prometido: v }] });
  assert.equal(en(4000).estado, 'cumplio');
  assert.deepEqual([en(4001).estado, en(4001).pct], ['no_cumplio', 99.9]);
  assert.match(en(4001).texto, /: 99\.9%\./);
});

test('Autorizada sin volumen, y sin historia de antes para comparar', () => {
  const s = pide({ dia: HOY - 60, meses: 1, decision: { dia: HOY - 58, estado: 'autorizada', descuento_pct: 5, vigencia_desde: CERRADO } }, { volumen_prometido: 0 }), b = con({ ventas: [{ mes: CERRADO, cliente: 'C', producto: 'P', cantidad: 10, precio: 95 }], solicitudes: [s] });
  assert.equal(cumplimiento(b, s).estado, 'sin_promesa');
  assert.equal(cumplimiento(b, s).dejo, null);
  todo(b).forEach((x) => revisaSalida(x));
});

test('Para renegociar: si ya regresó al precio de antes, sale de la lista', () => {
  // Tres meses a $90 con 2,000 prometidas al mes; compró 1,000. Terminó hace tres meses cerrados
  const s = pide({ dia: HOY - 200, meses: 3, decision: { dia: HOY - 198, estado: 'autorizada', descuento_pct: 10, vigencia_desde: CERRADO - 5 } }, { volumen_prometido: 2000, descuento_actual_pct: 0 });
  const con90 = (...meses) => { const b = con({ solicitudes: [s], ventas: doceMeses('C', 'P', 1000, 100).map((v) => (meses.includes(v.mes - CERRADO) ? { ...v, precio: 90 } : v)) }); return { x: cumplimiento(b, s), r: paraRenegociar(b), h: historial(b) }; };
  const vigencia = [-5, -4, -3], sigue = con90(...vigencia, -2, -1, 0), regreso = con90(...vigencia), tarde = con90(...vigencia, -2);
  assert.deepEqual([sigue.x.sigue.sigue_puesto, sigue.r.total, sigue.r.siguen_costando, sigue.h.siguen_puestos], [true, 1, 30000, 1]);       // 3 × 1,000 × $10
  assert.match(sigue.r.lista[0].que_hacer, /sigue activo y ha costado \$30,000/);
  for (const y of [regreso, tarde]) assert.deepEqual([y.x.estado, y.x.sigue.sigue_puesto, y.r.total, y.r.siguen_costando, y.h.siguen_puestos, y.h.siguen_costando], ['no_cumplio', false, 0, 0, 0, 0]);
  assert.equal(tarde.x.sigue.desde_que_termino, 10000, 'lo que costó el mes de más no se borra');
  // Si dejó de comprar, el precio bajo sigue ahí para cuando vuelva
  const b = con({ solicitudes: [s], ventas: doceMeses('C', 'P', 1000, 100).filter((v) => v.mes <= CERRADO - 3) });
  assert.match(paraRenegociar(b).lista[0].que_hacer, /Ya no compra con ese precio/);
});

test('Para renegociar: el plazo y la bonificación al cumplir dicen lo suyo', () => {
  const hace = { dia: HOY - 60, meses: 1 }, no = { volumen_prometido: 5000, descuento_actual_pct: 0 }, que = (x, d) => { const s = pide({ ...hace, ...x, decision: { dia: HOY - 58, estado: 'autorizada', vigencia_desde: CERRADO, ...d } }, no); return paraRenegociar(con({ solicitudes: [s] })).lista[0].que_hacer; };
  assert.match(que({ tipo: 'plazo', plazo_actual: 30, plazo_pedido: 60 }, { plazo: 60 }), /Regrésalo a 30 días para pagar o pide/); assert.match(que({ tipo: 'plazo', plazo_actual: 0, plazo_pedido: 60 }, { plazo: 60 }), /Regrésalo a pago de contado o pide un volumen/);
  assert.match(que({}, { descuento_pct: 10, alcance: 'al_cumplir' }), /no hay bonificación que pagar/);
});

test('Si con ese precio ya no ganas nada, se dice por la unidad del producto, o por el total cuando son varios', () => {
  const dos = [{ id: 'P', nombre: 'Producto P', linea: 'A', unidad: 'rollo', lista: 100, costo: 72, minimo: 60 }, { id: 'Q', nombre: 'Producto Q', linea: 'A', unidad: 'caja', lista: 50, costo: 40, minimo: 10 }];
  const texto = (...r) => analiza(con({ productos: dos, ventas: [...doceMeses('C', 'P', 100, 100), ...doceMeses('C', 'Q', 100, 50)] }), { ...pide(), renglones: r.map(([producto, pct]) => ({ producto, descuento_pedido_pct: pct, volumen_prometido: 200 })) }).para_quedar_igual.texto;
  assert.equal(texto(['P', 30]), 'No hay volumen que lo compense: con ese precio ya no ganas nada por rollo.');
  assert.equal(texto(['P', 30], ['Q', 25]), 'No hay volumen que lo compense: con esos precios ya no ganas nada en total.');
});

test('Si no prometió volumen no se inventa una promesa', () => {
  const s = pide({ dia: HOY - 60, meses: 1, decision: { dia: HOY - 58, estado: 'autorizada', descuento_pct: 10, vigencia_desde: CERRADO } }, { volumen_prometido: undefined }), x = cumplimiento(con(), s);
  assert.deepEqual([x.estado, x.texto], ['sin_promesa', 'Se autorizó sin pedir volumen a cambio.']);
  assert.equal(historial(con({ solicitudes: [s] })).revisados, 0);
});

test('Si pide plazo no se le ofrece nada a cambio: lo decide cobranza', () => {
  const b = con({ parametros: { tasa_anual_pct: 14 } }), x = alternativas(b, pide({ tipo: 'plazo', plazo_actual: 30, plazo_pedido: 60 }, { descuento_pedido_pct: undefined, volumen_prometido: 5000 }));
  assert.deepEqual([x.alternativas, x.texto], [[], 'Los días para pagar los decide quien lleva la cobranza.']);
});

test('Un descuento que empieza en varios meses no dice que empieza el mes que viene', () => {
  const en = (n) => cumplimiento(con(), pide({ decision: { dia: HOY - 1, estado: 'autorizada', descuento_pct: 5, vigencia_desde: CERRADO + 1 + n } })).texto;
  assert.deepEqual([en(1), en(3)], ['Empieza el mes que viene.', 'Empieza en tres meses.']);
});

test('El resumen no dice que costó más quien quedó en ceros', () => {
  const de = (precio) => resumenDelMes(con({ ventas: doceMeses('C', 'P', 10, precio) })).texto;
  assert.doesNotMatch(de(72), /costó/); assert.match(de(70), /1 cliente costó más de lo que dejó. Es Cliente C: compró \$8,400 y te costó \$240/);       // 120 × ($72 − $70)
  // Con dos hay que decir cuál dejó más pérdida
  const dos = resumenDelMes(con({ clientes: ['C', 'D'].map((id) => ({ id, nombre: `Cliente ${id}`, vendedor: 'v1', plazo: 0 })), ventas: [...doceMeses('C', 'P', 10, 70), ...doceMeses('D', 'P', 10, 60)] })).texto;
  assert.match(dos, /2 clientes costaron más de lo que dejaron\. El que más pérdida dejó es Cliente D: compró \$7,200 y te costó \$1,440\./);
});

test('Con un solo caso, las frases van en singular', () => {
  const s = (x) => pide({ dia: HOY - 60, meses: 1, decision: { dia: HOY - 58, estado: 'autorizada', descuento_pct: 0, vigencia_desde: CERRADO }, ...x }), b = (v) => con({ solicitudes: [s({ renglones: [{ producto: 'P', descuento_pedido_pct: 10, volumen_prometido: v }] })] });
  assert.equal(historial(b(5000)).frase, 'El único descuento que ya terminó no llegó al volumen que prometió el cliente.');
  assert.equal(historial(b(4000)).frase, 'El único descuento que ya terminó cumplió: el cliente compró lo que prometió.');
  assert.match(resumenDelMes(b(5000)).texto, /El único descuento que ya terminó no llegó/);
  const nov = { ...s(), dia: HOY - 25, decision: { dia: HOY - 24, estado: 'rechazada' } };
  assert.match(resumenDelMes(con({ solicitudes: [nov] })).texto, /En el mes se contestó una solicitud y quedó rechazada\./);
});

test('Avisa si se factura a un precio distinto del que se autorizó', () => {
  const s = pide({ dia: HOY - 60, meses: 1, decision: { dia: HOY - 58, estado: 'autorizada', descuento_pct: 10, vigencia_desde: CERRADO } }, { descuento_actual_pct: 0 });
  assert.match(cumplimiento(con(), s).aviso, /precio distinto/);    // autorizado a $90 y se sigue facturando a $100
});

test('No avisa si la lista cambió a media quincena, ni por lo que compró antes de que empezara', () => {
  const s = pide({ dia: HOY - 90, meses: 2, decision: { dia: HOY - 88, estado: 'autorizada', descuento_pct: 10, vigencia_desde: CERRADO - 1 } }, { descuento_actual_pct: 0 }), v = (mes, precio, lista) => ({ mes, cliente: 'C', producto: 'P', cantidad: 10, precio, lista });
  assert.equal(cumplimiento(con({ ventas: [v(CERRADO - 1, 90, 100), v(CERRADO, 90, 100), v(CERRADO, 94.5, 105)] }), s).aviso, null);        // media quincena a $100 y media a $105, siempre con 10%
  assert.equal(cumplimiento(con({ ventas: [v(CERRADO - 1, 100, 100), v(CERRADO - 1, 90, 100), v(CERRADO, 90, 100)] }), s).aviso, null);       // el primer mes trae una compra de antes
  assert.match(cumplimiento(con({ ventas: [v(CERRADO - 1, 90, 100), v(CERRADO, 83, 100)] }), s).aviso, /precio distinto/);                   // autorizaste 10% y le facturan con 17%
});

test('Una solicitud con varios productos suma renglón por renglón', () => {
  const productos = [{ id: 'P', nombre: 'P', linea: 'A', lista: 100, costo: 72, minimo: 80 }, { id: 'Q', nombre: 'Q', linea: 'B', lista: 50, costo: 30, minimo: 35 }], ventas = [...doceMeses('C', 'P', 100, 100), ...doceMeses('C', 'Q', 200, 50)];
  const s = pide({ meses: 3, renglones: [{ producto: 'P', descuento_pedido_pct: 10, volumen_prometido: 150 }, { producto: 'Q', descuento_pedido_pct: 10, volumen_prometido: 200 }] }), b = con({ productos, ventas, solicitudes: [s] }), a = analiza(b, s);
  // Hoy 100 × 28 + 200 × 20 = 6,800. Con 10%: 150 × 18 + 200 × 15 = 5,700
  assert.deepEqual([a.si_en_todo.contribucion_hoy_mes, a.si_en_todo.contribucion_mes, a.semaforo.color], [6800, 5700, 'amarillo']);
  revisaSalida(a); revisaSalida(alternativas(b, s)); todo(b).forEach((x) => revisaSalida(x));
  const d = decide(b, s, { estado: 'autorizada', propuesta: { renglones: [{ producto: 'P', descuento_pct: 5 }, { producto: 'Q', descuento_pct: 0 }] } });
  assert.deepEqual(d.renglones.map((r) => r.descuento_autorizado_pct), [5, 0]);
  assert.equal(simula(b, s, { renglones: [{ producto: 'P', descuento_pct: 5 }, { producto: 'Q', descuento_pct: 0 }] }).contribucion_mes, 7450);        // 150 × 23 + 200 × 20
  revisaSalida(cumplimiento(con({ productos, ventas }), { ...d, decision: { ...d.decision, vigencia_desde: CERRADO - 2 } }));
});

test('Una venta abajo del mínimo lleva permiso solo mientras dura el descuento que se autorizó', () => {
  // Se autorizó 25% ($75 contra un mínimo de $80) por dos meses
  const s = (x, d) => pide({ dia: HOY - 200, meses: 2, ...x, decision: { dia: HOY - 198, estado: 'autorizada', descuento_pct: 25, vigencia_desde: CERRADO - 2, ...d } }), en = (mes, sol) => debajoDelMinimo(con({ ventas: doceMeses('C', 'P', 10, 75), solicitudes: [sol] }), { mes }).con_permiso;
  assert.deepEqual([-3, -2, -1, 0].map((m) => en(CERRADO + m, s())), [0, 1, 1, 0]);
  assert.equal(en(CERRADO - 1, s({ tipo: 'plazo', plazo_pedido: 60 })), 0, 'más plazo no es permiso para bajar el precio');
});

test('Ya está en el mínimo: no ofrece descuentos que lo rompan', () => {
  const b = con({ ventas: doceMeses('C', 'P', 4000, 80) }), a = alternativas(b, pide({}, { descuento_pedido_pct: 25 }));
  assert.equal(a.tope_pct, null);
  assert.ok(a.alternativas.filter((x) => ['adicional', 'al_cumplir', 'descuento_menor'].includes(x.clave)).every((x) => !x.aplica));
  assert.match(a.texto, /Ya paga el precio mínimo/);
});

test('decidir hoy mismo saca la solicitud de la bandeja y no toca la original', () => {
  const s = pide(), b = con({ solicitudes: [s] }), d = decide(b, s, { estado: 'rechazada', condicion: 'No promete más volumen.' }), b2 = con({ solicitudes: [d] });
  assert.equal(s.decision, null);
  assert.equal(bandeja(b2).pendientes, 0);
  assert.deepEqual([historial(b2).rechazadas, queCambio(b, b2).cambios[0].texto], [1, 'Cliente C: rechazada. No promete más volumen.']);
});

test('preparar no cambia lo que entra', () => {
  const x = empresa({ solicitudes: [pide()] }), antes = JSON.stringify(x), b = prepara(x);
  todo(b); alternativas(b, x.solicitudes[0]);
  assert.equal(JSON.stringify(x), antes);
});

test('Fechas reales y formatos', () => {
  assert.equal(diaDeFecha('2026-03-01') - diaDeFecha('2026-02-28'), 1);
  assert.equal(mesDeFecha('2027-01-05') - mesDeFecha('2026-12-31'), 1);
  assert.deepEqual(mesesNaturales('2026-02-10', '2026-03-10').map((m) => m.fin - m.inicio + 1), [28, 31]);
  assert.deepEqual([pesos(1051.2), pesos(826), pesos(-18.5), pesos(0), pesos(-0.001), monto(1790800.4), monto(-31348.71), monto(4.5)], ['$1,051.20', '$826', '−$18.50', '$0', '$0', '$1,790,800', '−$31,349', '$4.50']);
  assert.deepEqual([porciento(12), porciento(55.555), numero(16.5), numero(1234567), piezas(1, 'rollo'), piezas(2, 'rollo'), piezas(3, 'kg'), piezas(2, 'millar')], ['12%', '55.6%', '16.5', '1,234,567', '1 rollo', '2 rollos', '3 kg', '2 millares']);
});

test('Un producto de centavos no pierde la cuenta por redondear', () => {
  const c = cascada({ lista: 0.35, descuento_pct: 0, notas_pct: 1, flete: 0.0105, costo: 0.26 });       // 0.35 − 0.0035 − 0.0105 − 0.26
  assert.deepEqual([c.decimales, c.contribucion], [4, 0.076]);
});

test('Condiciones incompletas: el precio vigente y la solicitud usan el mismo, el de su última compra', () => {
  const ventas = [{ mes: CERRADO, cliente: 'C', producto: 'P', cantidad: 10, precio: 95 }], b = con({ ventas, solicitudes: [pide()], condiciones: [{ cliente: 'C', producto: 'OTRO', desde: CERRADO - 3, descuento_pct: 8 }] });
  assert.equal(precioVigente(b, { cliente: 'C', producto: 'P' }).precio, 95);
  assert.equal(analiza(b, pide()).renglones[0].hoy.precio, 95);
});

test('Una nota de crédito de un cliente que no está en la lista sí cuenta', () => {
  const ventas = [{ mes: CERRADO, cliente: 'C', producto: 'P', cantidad: 10, precio: 95 }], cargo = { mes: CERRADO, cliente: 'NO_ESTA', tipo: 'flete', monto: 50 };
  const sin = con({ ventas }), conCargo = con({ ventas, cargos: [cargo] });
  assert.ok(conCargo.clientes.has('NO_ESTA')); assert.notDeepEqual(margenDelMes(conCargo).total, margenDelMes(sin).total);
});

test('Un renglón con dinero y cantidad cero queda en saltados, y uno en ceros no', () => {
  const b = con({ ventas: [{ mes: CERRADO, cliente: 'C', producto: 'P', cantidad: 0, precio: 95, flete: 40 }, { mes: CERRADO, cliente: 'C', producto: 'P', cantidad: 0, precio: 95 }] });
  assert.deepEqual(b.saltados.map((x) => x.motivo), ['Trae dinero, pero la cantidad es cero']);
});

test('El plural de cualquier unidad', () => {
  const van = { pieza: 'piezas', galón: 'galones', cartón: 'cartones', par: 'pares', pares: 'pares', lápiz: 'lápices', mes: 'meses', kit: 'kits', kg: 'kg', KG: 'KG', m2: 'm2', pz: 'pz', PIEZA: 'PIEZAS', 'caja de 12': 'cajas de 12', 'metro lineal': 'metros lineales', 'six pack': 'six packs', barril: 'barriles' };
  for (const [uno, varios] of Object.entries(van)) assert.equal(enPlural(uno), varios);
});
