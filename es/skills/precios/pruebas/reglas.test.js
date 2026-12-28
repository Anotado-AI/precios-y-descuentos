// Las pruebas mínimas de REGLAS.md, con la cuenta a mano en cada una.
import test from 'node:test';
import assert from 'node:assert/strict';
import { cascada, cuentaCorta, alzaCorta, pagoMasRapido, analiza, alternativas, simula, siSuboElPrecio, cargosDe, quienPagaMenos, cumplimiento, bandeja } from '../motor/logica.js';
import { con, pide, doceMeses, cerca, CERRADO, HOY } from './ayuda.js';

test('1. La cascada del ejemplo: $83.85 de precio neto, $25.85 de contribución y 30.8% de margen', () => {
  // 100 − 8 = 92; 3% de 92 = 2.76; 1.5% de 92 = 1.38; flete 2.40; 92 × 14% × 45 ÷ 360 = 1.61
  const c = cascada({ lista: 100, descuento_pct: 8, bonificacion_pct: 3, notas_pct: 1.5, flete: 2.4, tasa_anual_pct: 14, plazo: 45, costo: 58 });
  assert.deepEqual([c.precio, c.bonificacion, c.notas, c.flete, c.credito, c.neto, c.contribucion], [92, 2.76, 1.38, 2.4, 1.61, 83.85, 25.85]);
  assert.equal(c.margen_pct.toFixed(1), '30.8');
  assert.deepEqual(c.renglones.map((r) => r.valor), [100, -8, 92, -2.76, -1.38, -2.4, -1.61, 83.85, -58, 25.85]);
});

test('2. $4,800,000 con 28%, 10% y 25%: −$264,000, +$216,000, 55.6% y 5.6%', () => {
  const c = cuentaCorta({ venta: 4800000, margen_pct: 28, descuento_pct: 10, crecimiento_pct: 25 });
  assert.deepEqual([c.hoy, c.en_todo, c.cambio_en_todo, c.en_lo_adicional, c.cambio_en_lo_adicional], [1344000, 1080000, -264000, 1560000, 216000]);
  assert.equal(c.volumen_para_quedar_igual_pct.toFixed(1), '55.6');
  assert.equal(c.descuento_maximo_pct.toFixed(1), '5.6');
});

test('2b. La cuenta completa da lo mismo cuando no hay cargos fijos', () => {
  // 4,000 al mes × $100 × 12 = $4,800,000. Costo 72: margen de 28%. Pide 10% y promete 5,000: 25% más
  const b = con(), s = pide(), a = analiza(b, s), alt = alternativas(b, s).alternativas.find((x) => x.clave === 'descuento_menor');
  assert.equal(a.renglones[0].hoy.volumen, 4000);
  assert.equal(a.si_en_todo.cambio_vigencia, -264000);              // 12 × (5,000 × 18 − 4,000 × 28)
  assert.equal(a.si_en_lo_adicional.cambio_vigencia, 216000);       // 12 × 1,000 × 18
  assert.equal(a.para_quedar_igual.volumen, 6223);                  // 112,000 ÷ 18 = 6,222.2
  assert.equal(a.para_quedar_igual.pct.toFixed(1), '55.6');
  assert.equal(a.para_quedar_igual.alcanza, false);
  assert.equal(alt.maximo_exacto_pct, 5.6);                         // 28 × 0.25 ÷ 1.25
  assert.equal(alt.descuento_pct, 5.5);                             // en medios puntos, hacia abajo
});

test('3. Descuento igual o mayor que el margen: no hay volumen que lo compense y lo dice', () => {
  for (const d of [28, 35]) {
    const c = cuentaCorta({ venta: 4800000, margen_pct: 28, descuento_pct: d, crecimiento_pct: 25 });
    assert.equal(c.volumen_para_quedar_igual_pct, null);
    assert.match(c.texto, /No hay volumen que lo compense/);
    const a = analiza(con(), pide({}, { descuento_pedido_pct: d }));
    assert.equal(a.para_quedar_igual.pct, null);
    assert.equal(a.para_quedar_igual.hay, false);
    assert.match(a.para_quedar_igual.texto, /No hay volumen que lo compense/);
  }
});

test('4. Con flete fijo la cuenta completa y la corta difieren, y la app usa la completa', () => {
  // Precio 100, flete 10, costo 62: quedan 28 sobre 90 netos (31.11%). Con 10% menos: 90 − 10 − 62 = 18.
  // La corta diría 90 × (31.11% − 10%) = 19, porque supone que el flete también baja 10%.
  const b = con({ productos: [{ id: 'P', nombre: 'Producto P', linea: 'A', lista: 100, costo: 62, minimo: 80 }], ventas: doceMeses('C', 'P', 4000, 100, { flete: 40000 }) }), a = analiza(b, pide()), r = a.renglones[0];
  assert.deepEqual([r.hoy.cascada.flete, r.hoy.cascada.contribucion, r.pide.cascada.flete, r.pide.cascada.contribucion], [10, 28, 10, 18]);
  const corta = cuentaCorta({ venta: 90 * 4000, margen_pct: (28 / 90) * 100, descuento_pct: 10, crecimiento_pct: 25 });
  assert.equal(corta.cambio_en_todo, -17000);                       // 5,000 × 19 − 4,000 × 28
  assert.equal(a.si_en_todo.cambio_mes, -22000);                    // 5,000 × 18 − 4,000 × 28
});

test('5. Alza de 5% con margen de 28%: se aguanta perder hasta 15.1%', () => {
  assert.equal(alzaCorta({ margen_pct: 28, alza_pct: 5 }).toFixed(1), '15.2');
  const x = siSuboElPrecio(con(), { cliente: 'C', producto: 'P', alza_pct: 5 });      // 1 − 28 ÷ 33
  assert.equal(x.puede_perder_pct, 15.1);                           // 15.15% hacia abajo: con 15.2% ya ganarías menos
  assert.equal(x.puede_perder_volumen, 604);                        // 4,000 × 15.1%
  assert.ok((4000 - 604) * 33 >= 4000 * 28 && 4000 * (1 - 0.152) * 33 < 4000 * 28);
  assert.equal(alzaCorta({ margen_pct: 0, alza_pct: 5 }), null);
});

test('6. Bonificación al cumplir: cuesta cero si no llega; si llega, todavía ganas', () => {
  const x = alternativas(con(), pide()).alternativas.find((y) => y.clave === 'al_cumplir');
  assert.equal(x.si_no_cumple.cuesta_mes, 0);
  assert.equal(x.si_no_cumple.contribucion_mes, 112000);            // 4,000 × 28, como hoy
  // Con el 10% que pide pierdes aunque cumpla (5,000 × 18 contra 4,000 × 28). Se ofrece el más alto con el que ganas: 5.5%, 5,000 × 22.5 − 112,000 = 500
  assert.equal(x.descuento_pct, 5.5); assert.match(x.que_es, /Con más de 5\.5% en todo el pedido ganas menos que hoy, aunque cumpla\./);
  assert.equal(x.si_cumple.cuesta_mes, 27500);                      // 5,000 × 5.5
  assert.equal(x.si_cumple.cambio_mes, 500);
  // Y ya autorizada: si no llegó al volumen no cuesta nada; si llegó, 10 por cada una de las que compró
  const d = { dia: HOY - 100, estado: 'autorizada', descuento_pct: 10, alcance: 'al_cumplir', meses: 2, vigencia_desde: CERRADO - 1 };
  assert.equal(cumplimiento(con(), pide({ dia: HOY - 110, meses: 2, decision: d })).costo, 0);
  const si = cumplimiento(con(), pide({ dia: HOY - 110, meses: 2, decision: d }, { volumen_prometido: 4000 }));
  assert.deepEqual([si.estado, si.costo], ['cumplio', 80000]);      // 8,000 × 10
});

test('7. Pago más rápido: bajar 30 días $1,000,000 al 14% vale $11,667', () => {
  assert.equal(Math.round(pagoMasRapido({ monto: 1000000, tasa_anual_pct: 14, dias: 30 })), 11667);
  // En la app: 5,000 × $90 = $450,000 al mes × 14% × 45 ÷ 360 = $7,875
  const b = con({ parametros: { tasa_anual_pct: 14 }, clientes: [{ id: 'C', nombre: 'Cliente C', vendedor: 'v1', plazo: 45 }] }), x = alternativas(b, pide()).alternativas.find((y) => y.clave === 'pago_rapido');
  assert.equal(x.vale_mes, 7875);
  assert.deepEqual(x.opciones.map((o) => [o.queda_a, o.vale_mes]), [[30, 2625], [15, 5250], [0, 7875]]);
});

test('8. Semáforo: rojo por mínimo, rojo por contribución, amarillo y verde', () => {
  const b = con(), luz = (r, base = b) => analiza(base, pide({}, r)).semaforo;
  assert.equal(luz({ descuento_pedido_pct: 21 }).motivos[0].clave, 'abajo_del_minimo');      // $79 contra $80
  assert.equal(luz({ descuento_pedido_pct: 21 }).color, 'rojo');
  const sinMinimo = con({ productos: [{ id: 'P', nombre: 'Producto P', linea: 'A', lista: 100, costo: 72, minimo: 60 }] }), porContribucion = luz({ descuento_pedido_pct: 28, volumen_prometido: 90000 }, sinMinimo);
  assert.deepEqual([porContribucion.color, porContribucion.motivos[0].clave], ['rojo', 'sin_contribucion']);     // $72 menos $72 de costo
  assert.equal(luz({ descuento_pedido_pct: 10, volumen_prometido: 5000 }).color, 'amarillo');      // 90,000 contra 112,000
  // Sin historia de cuánto cumplen, el verde pide ganar también con la mitad de lo que promete de más
  assert.deepEqual([luz({ descuento_pedido_pct: 10, volumen_prometido: 7000 }).color, luz({ descuento_pedido_pct: 10, volumen_prometido: 7000 }).motivos[0].clave], ['amarillo', 'solo_si_cumple']);      // 126,000 contra 112,000 si cumple; 5,500 × 18 = 99,000 con la mitad
  assert.equal(luz({ descuento_pedido_pct: 10, volumen_prometido: 9000 }).color, 'verde');         // 6,500 × 18 = 117,000 con la mitad
  assert.equal(luz({ descuento_pedido_pct: 20, volumen_prometido: 99999 }).color, 'verde');        // justo en el mínimo sí se vale
});

test('8b. La bandeja pone primero rojas y amarillas, y dentro de ellas la que más cuesta', () => {
  const s = [pide({ id: 'verde' }, { volumen_prometido: 90000 }), pide({ id: 'amarilla' }), pide({ id: 'roja' }, { descuento_pedido_pct: 21, volumen_prometido: 4000 }), pide({ id: 'amarilla chica' }, { descuento_pedido_pct: 2, volumen_prometido: 4000 })];
  // Cuestan al año: verde 90,000 × 10 × 12; amarilla 5,000 × 10 × 12 = 600,000; roja 4,000 × 21 × 12 = 1,008,000; chica 4,000 × 2 × 12
  assert.deepEqual(bandeja(con({ solicitudes: s })).lista.map((x) => [x.id, x.en_juego]), [['roja', 1008000], ['amarilla', 600000], ['amarilla chica', 96000], ['verde', 10800000]]);
});

test('9. Cliente sin historia: usa los cargos promedio de su línea y lo dice', () => {
  // En la línea A, C paga 4% de flete y D 2%: con la misma venta, el promedio es 3%. La línea B, con 9%, no cuenta
  const b = con({
    productos: [{ id: 'P', nombre: 'Producto P', linea: 'A', lista: 100, costo: 72, minimo: 80 }, { id: 'Q', nombre: 'Producto Q', linea: 'B', lista: 100, costo: 50, minimo: 60 }], clientes: ['C', 'D', 'E', 'N'].map((id) => ({ id, nombre: `Cliente ${id}`, plazo: 0 })),
    ventas: [...doceMeses('C', 'P', 100, 100, { flete: 400 }), ...doceMeses('D', 'P', 100, 100, { flete: 200, bonificacion: 100 }), ...doceMeses('E', 'Q', 100, 100, { flete: 900 })],
  }), g = cargosDe(b, 'N', { linea: 'A' }), a = analiza(b, pide({ cliente: 'N' }));
  assert.equal(g.origen, 'linea');
  cerca(g.flete_pct, 3); cerca(g.bonificacion_pct, 0.5);
  assert.match(g.texto, /No tiene compras todavía.*Línea A/);
  assert.equal(a.renglones[0].pide.cascada.flete, 3);
  assert.ok(a.avisos.some((x) => x.clave === 'sin_historia'));
  assert.equal(cargosDe(b, 'C', { linea: 'A' }).origen, 'cliente');
});

test('10. Quién paga menos por lo mismo, con tres clientes', () => {
  // En seis meses: grande compra 600 a $90; mediano, 300 a $80; chico, 60 a $95. Lista de $100.
  //   Mediano se compara solo con grande: le faltan $10 × 300 = $3,000.
  //   Chico se compara con la mediana de $90 y $80, que es $85: paga más, no sale. A grande nadie le compra igual o más.
  const medio = (c, q, p) => doceMeses(c, 'P', q, p).slice(0, 6), clientes = ['grande', 'mediano', 'chico'].map((id) => ({ id, nombre: id, plazo: 0 })), x = quienPagaMenos(con({ clientes, ventas: [...medio('grande', 100, 90), ...medio('mediano', 50, 80), ...medio('chico', 10, 95)] }));
  assert.equal(x.casos, 1);
  assert.deepEqual([x.lista[0].cliente.id, x.lista[0].precio, x.lista[0].precio_de_los_otros, x.lista[0].comparados, x.lista[0].en_juego], ['mediano', 80, 90, 1, 3000]);
  // Con chico a $70: la mediana sigue en $85 y le faltan $15 × 60 = $900
  const y = quienPagaMenos(con({ clientes, ventas: [...medio('grande', 100, 90), ...medio('mediano', 50, 80), ...medio('chico', 10, 70)] }));
  assert.deepEqual(y.lista.map((z) => [z.cliente.id, z.precio_de_los_otros, z.en_juego]), [['mediano', 90, 3000], ['chico', 85, 900]]);
  assert.equal(y.en_juego, 3900);
});

test('10b. Una devolución no es un precio más bajo, una corrección de precio y una bonificación sí', () => {
  const clientes = ['X', 'Y'].map((id) => ({ id, nombre: id, plazo: 0 })), ventas = [...doceMeses('X', 'P', 100, 90), ...doceMeses('Y', 'P', 100, 90)], cargo = (x) => quienPagaMenos(con({ clientes, ventas, cargos: [{ mes: CERRADO, cliente: 'Y', monto: 5400, ...x }] })).lista.map((z) => [z.cliente.id, z.en_juego]);
  assert.deepEqual(cargo({ producto: 'P', tipo: 'nota', baja_precio: false }), []);
  assert.deepEqual(cargo({ producto: 'P', tipo: 'nota', baja_precio: true }), [['Y', 5400]]);       // 600 piezas a $9 menos
  assert.deepEqual(cargo({ tipo: 'bonificacion' }), [['Y', 5400]]);
});

test('10c. Un alza de lista a medio periodo no hace que parezca que alguien paga menos', () => {
  // Los dos pagan 90% de la lista. X compró cuando costaba 100 y Y cuando ya costaba 104
  const lista = [{ desde: 0, valor: 100 }, { desde: CERRADO - 2, valor: 104 }], b = con({ productos: [{ id: 'P', nombre: 'P', linea: 'A', lista, costo: 72, minimo: 80 }], clientes: ['X', 'Y'].map((id) => ({ id, nombre: id, plazo: 0 })), ventas: [{ mes: CERRADO - 4, cliente: 'X', producto: 'P', cantidad: 100, precio: 90 }, { mes: CERRADO - 1, cliente: 'Y', producto: 'P', cantidad: 100, precio: 93.6 }] });
  assert.equal(quienPagaMenos(b).casos, 0);
});

test('¿Cumplió? Mes con mes, en curso y al terminar', () => {
  // Prometió 1,250 al mes desde noviembre, por tres meses. En noviembre compró 1,030: 82%. En diciembre lleva 400
  const ventas = [...doceMeses('C', 'P', 1000, 100).slice(1), { mes: CERRADO, cliente: 'C', producto: 'P', cantidad: 1030, precio: 90 }, { mes: CERRADO + 1, cliente: 'C', producto: 'P', cantidad: 400, precio: 90 }];
  const s = pide({ dia: HOY - 60, meses: 3, decision: { dia: HOY - 58, estado: 'autorizada', descuento_pct: 10, vigencia_desde: CERRADO } }, { volumen_prometido: 1250, descuento_actual_pct: 0 }), x = cumplimiento(con({ ventas }), s);
  assert.deepEqual([x.estado, x.meses_cerrados, x.comprado, x.prometido, x.lleva_total, x.falta_para_cumplir], ['en_curso', 1, 1030, 1250, 1430, 2320]);
  assert.equal(x.texto, 'Prometió 1,250 piezas al mes y lleva 1,030: 82%.');
  assert.equal(x.costo, 14300);                                     // $10 por 1,430 piezas
  assert.deepEqual([x.dejo.producto.antes, x.dejo.producto.durante, x.dejo.producto.cambio], [28000, 18540, -9460]);       // 1,000 × 28 contra 1,030 × 18
  assert.deepEqual(x.meses.map((m) => m.estado), ['cerrado', 'en_curso', 'por_venir']);
});

test('¿Cumplió? Solo en lo adicional: el descuento cuesta nada más en las piezas que pasan', () => {
  const ventas = [...doceMeses('C', 'P', 300, 100).slice(1), { mes: CERRADO, cliente: 'C', producto: 'P', cantidad: 420, precio: 97.71 }];
  const x = cumplimiento(con({ ventas }), pide({ dia: HOY - 60, meses: 1, decision: { dia: HOY - 58, estado: 'autorizada con condición', descuento_pct: 8, alcance: 'adicional', desde_volumen: 300, vigencia_desde: CERRADO } }, { volumen_prometido: 420, descuento_actual_pct: 0 }));
  assert.deepEqual([x.estado, x.costo, x.aviso], ['cumplio', 960, null]);         // 120 × $8
});

test('Mover el control: 8% solo en lo que pase de 4,200', () => {
  const e = simula(con(), pide(), { descuento_pct: 8, alcance: 'adicional', desde_volumen: 4200 });      // 4,200 × 28 + 800 × 20 − 4,000 × 28
  assert.equal(e.cambio_mes, 21600);
  assert.equal(e.semaforo.color, 'verde');
});
