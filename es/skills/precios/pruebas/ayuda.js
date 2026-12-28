// Lo que comparten las pruebas: una empresa chiquita con fechas reales y un revisor de cuentas.
import assert from 'node:assert/strict';
import { prepara, mesesNaturales, mesDeFecha, diaDeFecha } from '../motor/logica.js';

export const HOY = diaDeFecha('2026-12-22');
export const MES = (iso) => mesDeFecha(iso);
export const CERRADO = MES('2026-11-01');

/** Doce meses iguales de un cliente con un producto. */
export const doceMeses = (cliente, producto, cantidad, precio, mas = {}) => Array.from({ length: 12 }, (_, i) => ({ mes: CERRADO - i, cliente, producto, cantidad, precio, ...mas }));
export const empresa = (x = {}) => ({
  hoy: HOY, meses: mesesNaturales('2025-01-01', '2027-06-30'), parametros: { tasa_anual_pct: 0 }, lineas: [{ id: 'A', nombre: 'Línea A' }, { id: 'B', nombre: 'Línea B' }], vendedores: [{ id: 'v1', nombre: 'Ana Ruiz' }],
  productos: [{ id: 'P', clave: 'P-1', nombre: 'Producto P', linea: 'A', lista: 100, costo: 72, minimo: 80 }], clientes: [{ id: 'C', nombre: 'Cliente C', vendedor: 'v1', plazo: 0 }], ventas: doceMeses('C', 'P', 4000, 100), cargos: [], solicitudes: [], ...x,
});
export const pide = (x = {}, r = {}) => ({ id: 1, dia: HOY - 2, cliente: 'C', vendedor: 'v1', tipo: 'precio', motivo: '', meses: 12, renglones: [{ producto: 'P', descuento_pedido_pct: 10, volumen_prometido: 5000, ...r }], decision: null, ...x });
export const con = (x) => prepara(empresa(x));
export const cerca = (a, b, tolerancia = 0.005, que = '') => assert.ok(Math.abs(a - b) <= tolerancia, `${que} esperaba ${b} y salió ${a}`);

/** Recorre cualquier salida: toda cuenta que dice que suma, suma; y no hay NaN, infinitos ni «undefined» en los textos. */
export function revisaSalida(x, camino = '', vistos = new Set()) {
  let cuentas = 0;
  if (typeof x === 'number') assert.ok(Number.isFinite(x), `${camino} no es un número: ${x}`);
  if (typeof x === 'string') assert.ok(!/undefined|NaN|Infinity|null|\{\w+\}|—/.test(x), `${camino}: ${x}`);
  if (x === undefined) assert.fail(`${camino} viene vacío`);
  if (!x || typeof x !== 'object' || vistos.has(x)) return 0;
  vistos.add(x);
  if (x.suma === true && Array.isArray(x.renglones)) {
    cuentas += 1;
    cerca(x.renglones.reduce((s, r) => s + r.valor, 0), x.total.valor, 0.006, `${camino} «${x.titulo}»`);
  }
  for (const [k, v] of Object.entries(x)) if (k !== 'solicitud' && v !== undefined) cuentas += revisaSalida(v, `${camino}.${k}`, vistos);
  return cuentas;
}
