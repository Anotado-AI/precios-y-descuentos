// El precio que rige, lo que prometió de más, quién va atrasado y los textos. Casos chicos, con la cuenta a mano.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { bandeja, cumplimiento } from '../motor/logica.js';
import { precioVigente, porVer } from '../motor/seguimiento.js';
import { condicionEnCorto, cuadra, fuentesDe, paraFacturar, respuestaFija, textoParaCliente } from '../motor/textos.js';
import { con, pide, doceMeses, CERRADO, HOY } from './ayuda.js';

const P = JSON.parse(readFileSync(new URL('../motor/plantillas.json', import.meta.url), 'utf8'));
const MES = CERRADO + 1, da = (x = {}, s = {}) => pide({ meses: 3, decision: { dia: HOY - 1, estado: 'autorizada', descuento_pct: 10, alcance: 'todo', meses: 3, vigencia_desde: MES, ...x }, ...s }, { descuento_actual_pct: 5 });
const precio = (solicitudes, q = {}, mas = {}) => precioVigente(con({ condiciones: [{ cliente: 'C', producto: 'P', desde: MES - 20, descuento_pct: 5 }], solicitudes: [solicitudes].flat().filter(Boolean), ...mas }), { cliente: 'C', producto: 'P', cantidad: 10, ...q });

test('El precio que rige: lista, el de siempre o el autorizado', () => {
  // Lista $100, siempre ha tenido 5%: $95
  assert.deepEqual([precio(null).precio, precio(null).origen], [95, 'habitual']);
  assert.deepEqual((({ precio: p, origen }) => [p, origen])(precioVigente(con({ condiciones: [{ cliente: 'X', producto: 'P', desde: 1, descuento_pct: 5 }] }), { cliente: 'C', producto: 'P' })), [100, 'lista']);
  const a = precio(da()); assert.deepEqual([a.precio, a.origen, a.solicitud, a.hasta, a.importe, a.aviso], [90, 'autorizado', 1, MES + 2, 900, null]);
  // Un mes después de terminar, aunque el precio bajo siga puesto en sus condiciones
  const v = precio(da(), { mes: MES + 3 }); assert.deepEqual([v.precio, v.origen, v.aviso.clave], [95, 'habitual', 'vencido']);
  // Antes de empezar, y esperando a que pague
  assert.equal(precio(da({ vigencia_desde: MES + 1 })).precio, 95);
  const f = precio(da({ vigencia_desde: null, falta: 'que pague lo vencido' })); assert.deepEqual([f.precio, f.aviso.clave], [95, 'por_empezar']); assert.match(f.aviso.texto, /falta que pague lo vencido/);
  // Más días para pagar no cambia el precio
  assert.equal(precio(da({ plazo: 60 }, { tipo: 'plazo' })).precio, 95);
  // Dos autorizados: gana el que empezó después
  assert.equal(precio([da({ vigencia_desde: MES - 1 }), { ...da({ descuento_pct: 12 }), id: 2 }]).precio, 88);
  // Si se decidió dejarlo, sigue; si se pidió regresarlo antes de tiempo, regresa
  assert.equal(precio({ ...da(), renegociada: { accion: 'se_queda' } }, { mes: MES + 3 }).precio, 90);
  assert.equal(precio({ ...da(), renegociada: { accion: 'regresa' } }).precio, 95);
});

test('Solo en lo adicional parte la venta en dos precios, con lo que ya lleva en toda la vigencia', () => {
  // Desde 100 al mes por un mes: lleva 95 y compra 10. Cinco a $95 y cinco a $90 = $925
  const s = da({ alcance: 'adicional', desde_volumen: 100, meses: 1 }), x = precio(s, { comprado_en_el_mes: 95 });
  assert.deepEqual(x.tramos.map((t) => [t.cantidad, t.precio, t.importe]), [[5, 95, 475], [5, 90, 450]]); assert.equal(x.importe, 925); assert.equal(x.aviso.clave, 'adicional');
  assert.deepEqual([precio(s, { comprado_en_el_mes: 20 }).importe, precio(s, { comprado_en_el_mes: 20 }).origen], [950, 'habitual']); assert.equal(precio(s, { comprado_en_el_mes: 120 }).importe, 900);
  // Por tres meses son 300 en total. Si en el primero compró 180 y en el segundo 90, lleva 270: le faltan 30, y de 50 van 30 a $95 y 20 a $90 = $4,650
  const t = da({ alcance: 'adicional', desde_volumen: 100, vigencia_desde: MES - 2 }), v = [...doceMeses('C', 'P', 100, 95).filter((y) => y.mes < MES - 2), { mes: MES - 2, cliente: 'C', producto: 'P', cantidad: 180, precio: 95 }, { mes: MES - 1, cliente: 'C', producto: 'P', cantidad: 90, precio: 95 }], z = precio(t, { cantidad: 50, comprado_en_el_mes: 0 }, { ventas: v });
  assert.deepEqual(z.tramos.map((y) => [y.cantidad, y.precio]), [[30, 95], [20, 90]]); assert.equal(z.importe, 4650); assert.match(z.aviso.texto, /Hasta 300 .* en los tres meses va a \$95\. Lleva 270\./);
});

test('Al cumplir, de contado y si recoge: la caja cobra lo que toca y dice por qué', () => {
  const c = precio(da({ alcance: 'al_cumplir' })); assert.equal(c.precio, 95); assert.match(c.aviso.texto, /al terminar se le devuelve la diferencia a \$90/);
  const d = da({ plazo: 0 }); assert.deepEqual([precio(d).precio, precio(d).condiciones, precio(d).aviso.clave], [90, ['contado'], 'falta_contado']); assert.equal(precio(d, { de_contado: true }).aviso, null); assert.equal(precio(d, { de_contado: false }).precio, 95);
  assert.deepEqual([precio(da({ sin_flete: true }), { recoge: false }).precio, precio(da({ sin_flete: true }), { recoge: true }).precio], [95, 90]);
  // Abajo del mínimo ($80), con permiso porque se autorizó
  const m = precio(da({ descuento_pct: 25 })); assert.deepEqual([m.precio, m.abajo_del_minimo, m.con_permiso], [75, true, true]);
});

test('Lo que prometió de más, a mano: compraba 1,000, prometió 1,250 y compró 1,030', () => {
  const s = pide({ dia: HOY - 100, meses: 2, decision: { dia: HOY - 99, estado: 'autorizada', descuento_pct: 10, alcance: 'todo', meses: 2, vigencia_desde: CERRADO - 1 } }, { descuento_actual_pct: 0, volumen_hoy: 1000, volumen_prometido: 1250 });
  const v = [...doceMeses('C', 'P', 1000, 100).filter((x) => x.mes < CERRADO - 1), { mes: CERRADO - 1, cliente: 'C', producto: 'P', cantidad: 1030, precio: 90 }, { mes: CERRADO, cliente: 'C', producto: 'P', cantidad: 1030, precio: 90 }], x = cumplimiento(con({ ventas: v, solicitudes: [s] }), s);
  assert.equal(x.pct, 82.4); assert.equal(x.adicional.pct, 12); assert.equal(x.adicional.texto, 'Prometió 250 piezas más al mes y compró 30 más.');
  // Trajo 60 piezas que sin descuento dejan $28: $1,680. Costó 2,060 × $10 = $20,600. Regresaron 8 centavos por peso
  assert.equal(x.costo, 20600); assert.equal(x.regreso.trajo, 1680); assert.equal(x.regreso.por_peso, 0.08);
});

test('A la mitad ya se sabe quién va atrasado y cuánto le falta al mes', () => {
  // Prometió 1,200 al mes por tres meses = 3,600. En el primero compró 600: faltan 3,000 en dos meses
  const s = pide({ dia: HOY - 60, meses: 3, decision: { dia: HOY - 59, estado: 'autorizada', descuento_pct: 10, alcance: 'todo', meses: 3, vigencia_desde: CERRADO } }, { descuento_actual_pct: 0, volumen_hoy: 1000, volumen_prometido: 1200 }), v = [...doceMeses('C', 'P', 1000, 100).filter((x) => x.mes < CERRADO), { mes: CERRADO, cliente: 'C', producto: 'P', cantidad: 600, precio: 90 }], b = con({ ventas: v, solicitudes: [s] }), x = cumplimiento(b, s);
  assert.deepEqual([x.ritmo.va, x.ritmo.falta_al_mes, x.ritmo.compra_al_mes], ['atrasado', 1500, 600]); assert.equal(porVer(b).atrasados, 1);
});

test('Con varios productos, los textos fijos hablan de todos y dicen cuál queda abajo del mínimo', () => {
  // Caja: $100, costo 72, mínimo 80. Cinta: $50, costo 30, mínimo 35. Pide 10% en caja y 40% en cinta: $30, abajo de $35
  const productos = [{ id: 'P', nombre: 'Caja chica', linea: 'A', lista: 100, costo: 72, minimo: 80 }, { id: 'Q', nombre: 'Cinta clara', linea: 'B', lista: 50, costo: 30, minimo: 35, unidad: 'rollo' }], ventas = [...doceMeses('C', 'P', 100, 100), ...doceMeses('C', 'Q', 200, 50)];
  const s = pide({ meses: 3, renglones: [{ producto: 'P', descuento_pedido_pct: 10, volumen_prometido: 150 }, { producto: 'Q', descuento_pedido_pct: 40, volumen_prometido: 200 }] }), b = con({ productos, ventas, solicitudes: [s] }), dice = (r) => respuestaFija(P, b, s, r);
  assert.equal(bandeja(b).frase, 'Hay una solicitud por contestar. Es de Cliente C: pide descuento en dos productos. Queda $5 abajo del mínimo en cinta clara: $30 contra $35.');
  const menos = { renglones: [{ producto: 'P', descuento_pct: 10 }, { producto: 'Q', descuento_pct: 20 }] };
  assert.equal(dice({ estado: 'rechazada' }).split('\n\n')[1], 'El 40% que pide en cinta clara deja el precio en $30, abajo de nuestro mínimo.');
  assert.match(dice({ estado: 'autorizada', propuesta: menos }), /10% en caja chica, a \$90 por pieza, y 20% en cinta clara, a \$40 por rollo/);
  // 150 × 18 + 200 × 10 = 4,700 contra 100 × 28 + 200 × 20 = 6,800
  assert.match(dice({ estado: 'autorizada', propuesta: menos }), /aunque compre lo que promete, dejamos de ganar \$2,100 al mes/);
  for (const r of [{ estado: 'autorizada', propuesta: menos }, { estado: 'autorizada', propuesta: { ...menos, alcance: 'adicional' } }, { estado: 'autorizada', propuesta: { ...menos, alcance: 'al_cumplir' } }, { estado: 'rechazada' }]) { const t = dice(r); assert.doesNotMatch(t, /[{}]|undefined|null|150 piezas/); assert.ok(/caja chica/.test(t) && /cinta clara/.test(t), t); assert.deepEqual(cuadra(t, ...fuentesDe(b, s, r.propuesta)).ajenas, [], t); }
});

test('En todo lo que compra o en una línea, los textos dicen qué cubre y cuánto prometió en pesos', () => {
  const PROD = [{ id: 'P', clave: 'P', nombre: 'Producto P', linea: 'A', lista: 100, costo: 60, minimo: 80 }, { id: 'Q', clave: 'Q', nombre: 'Producto Q', linea: 'A', lista: 50, costo: 30, minimo: 40 }];
  const { renglones: _, ...s } = pide({ en: 'todo', meses: 3, descuento_pct: 10, descuento_actual_pct: 0, promete_pesos_al_mes: 36000 }), arma = (x, prods = PROD) => con({ productos: prods, ventas: prods.flatMap((p) => doceMeses('C', p.id, 100, p.lista)), solicitudes: [{ ...s, ...x }] });
  const textos = (b, o) => { const y = b.solicitudes[0], d = { propuesta: {}, ...o }; return [respuestaFija(P, b, y, d), textoParaCliente(P, b, y, d), paraFacturar(P, b, y, d), condicionEnCorto(b, y, d)]; }, si = { estado: 'autorizada' };
  const [v, c, f, corto] = textos(arma(), si);
  assert.match(v, /le damos 10% en todo lo que compra\./); assert.match(v, /orden de compra por \$36,000 al mes/); assert.match(c, /te damos 10% en todo lo que compras, más IVA/); assert.match(c, /A cambio nos compras \$36,000 al mes, más IVA/);
  assert.match(f, /10% de descuento sobre la lista en todo lo que compra\..*regrésalo a precio de lista\./); assert.equal(corto, '10% en todo lo que compra por tres meses.');
  // Aunque hoy compre un solo producto, el trato es en todo: no habla de ese producto ni convierte los pesos en piezas
  for (const t of textos(arma({}, PROD.slice(0, 1)), si).filter(Boolean)) assert.doesNotMatch(t, /producto p|pieza/i);
  assert.match(textos(arma({ en: 'linea', linea: 'A' }), si)[1], /te damos 10% en /);
  // Más días en todo: el precio no cambia, y no dice «solo en»
  const dias = textos(arma({ tipo: 'plazo', plazo_actual: 30, plazo_pedido: 60, descuento_pct: undefined, decision: { dia: 0, estado: 'autorizada', plazo: 60, meses: 3 } }), si);
  assert.match(dias[0], /60 días para pagar todo lo que compra, por tres meses\. El precio no cambia\./); assert.match(dias[1], /60 días para pagar todo lo que compras/); assert.match(dias[2], /60 días de crédito, en todo lo que compra\./); assert.equal(dias[3], '60 días en todo lo que compra.');
  // Solo en lo adicional y al final
  assert.equal(textos(arma(), { ...si, propuesta: { alcance: 'adicional' } })[3], '10% solo en lo adicional que compre.');
  assert.match(textos(arma(), { ...si, propuesta: { alcance: 'al_cumplir' } })[1], /Si en los tres meses compras \$108,000 en total, más IVA/);
  assert.doesNotMatch(textos(arma(), { estado: 'rechazada' }).filter(Boolean).join(' '), /null|undefined|NaN/);
});
