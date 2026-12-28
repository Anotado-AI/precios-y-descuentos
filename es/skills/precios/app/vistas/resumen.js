// Copia de la app «Precios y descuentos» de Anotado. No se edita aquí: para cambiar esta pantalla, lee «Cómo se cambia algo» en PANTALLAS.md.
// La hoja que se imprime o se manda: lo que se contestó hoy, a dónde se fue la lista, quién costó dinero, lo que salió abajo del mínimo, quién paga menos, dónde conviene subir y los descuentos que no cumplieron.
import * as v from '../piezas/componentes.js';
import * as g from '../piezas/graficas.js';
import { paraRenegociar } from '../../motor/logica.js';
import { conSigno, corto, crea, elMes, enLetra, faltaFirma, mesesEnLetra, monto, nota, numero, pesos, porciento, precioDe } from './comun.js';
import { oracionDeSubir, rangosDeSubir } from './subir.js';

/** r es lo que da resumenDelMes(base, …). Devuelve [{ titulo, cuerpo }], o nulo si no hay un mes cerrado. */
export function secciones(base, r, c) {
  if (!r?.margen) return null;
  // en este orden cada hoja impresa sale llena, con respuestas del día o sin ellas
  return [loQueContestaste(base, r), aDondeSeFue(r, c), losQueCostaron(r), abajoDelMinimo(r, c), quienPagaMenos(r), dondeSubirle(base), losQueNoCumplieron(base, r)].filter(Boolean);
}
const abajo = (x) => crea('div.v-abajo', null, x);
const NOMBRE = { lista: 'A precio de lista', descuento: 'Descuentos', bonificacion: 'Bonificaciones', notas: 'Notas de crédito', flete: 'Fletes', credito: 'Costo del crédito' };
const enFila = (l) => l.join(', ').replace(/, ([^,]*)$/, ' y $1');

/** De lo que se contestó hoy, lo que todavía no es un acuerdo: falta que el cliente acepte o que la dirección general firme. */
export function loQueFalta(base, l) {
  const de = (f) => l.filter((x) => x.estado !== 'rechazada' && f(base.solicitudes.find((s) => s.id === x.id)?.decision)).map((x) => corto(x.cliente.nombre)), acepta = de((d) => d?.espera_respuesta), firma = de(faltaFirma);
  return [acepta.length > 0 && `Falta que ${enFila(acepta)} ${acepta.length === 1 ? 'acepte' : 'acepten'} lo que ofreciste.`, firma.length > 0 && `Falta que la dirección general firme ${firma.length === 1 ? 'el descuento' : 'los descuentos'} de ${enFila(firma)}.`].filter(Boolean).join(' ');
}
/** Lo que se contestó hoy, con lo que cambia al mes. De una negada se dice también cuánto cambiaba si se la dabas. */
function loQueContestaste(base, { contestadas_hoy: l }) {
  if (!l?.length) return null;
  const cambian = l.filter((x) => x.cambio_mes !== null), total = cambian.reduce((s, x) => s + x.cambio_mes, 0), mas = (n) => `${monto(Math.abs(n))} ${n > 0 ? 'más' : 'menos'}`;
  const pedia = (x) => (x.estado !== 'rechazada' || x.como_lo_pedia === null || Math.round(x.como_lo_pedia) === 0 ? '' : ` Como lo pedía, ganabas ${mas(x.como_lo_pedia)} al mes${x.como_lo_pedia < 0 ? ' aunque cumpliera' : ' si cumplía'}.`);
  return { titulo: 'Lo que contestaste hoy', cuerpo: [
    Math.round(total) === 0 ? `Contestaste ${l.length === 1 ? 'una solicitud' : `${enLetra(l.length)} solicitudes`} y sigues ganando lo mismo.` : `Contestaste ${l.length === 1 ? 'una solicitud' : `${enLetra(l.length)} solicitudes`}. Si ${l.length === 1 ? 'el cliente cumple' : 'los clientes cumplen'}, ganas ${mas(total)} al mes.`,
    loQueFalta(base, l),
    abajo(v.tabla({ titulo: 'Lo que contestaste hoy', columnas: [{ nombre: 'Cliente' }, { nombre: 'Qué le contestaste', corto: '' }, { nombre: 'Al mes', num: true }], filas: l.map((x) => [corto(x.cliente.nombre).replace(/ /g, '\u00a0'), `${x.estado === 'rechazada' ? 'No. ' : ''}${x.condicion}${pedia(x)}`, x.cambio_mes === null ? 'Falta su costo' : Math.round(x.cambio_mes) === 0 ? 'Igual' : conSigno(x.cambio_mes)]) }))].filter(Boolean) };
}

function aDondeSeFue({ margen: m }, c) {
  if (!m.total.lista) return null;                                                 // un mes sin ventas: no hay lista de donde se fuera algo
  const de = (k) => m.escalones.find((x) => x.clave === k)?.valor ?? 0, mes = elMes(c, m.mes);
  return { titulo: `A dónde se fue la lista en ${mes}`, cuerpo: [
    `De cada $100 de lista se te fueron ${pesos(m.se_va_pct)} en ${enFila(['descuento', 'bonificacion', 'notas', 'flete', 'credito'].filter((k) => de(k)).map((k) => (k === 'credito' ? 'el costo del crédito' : NOMBRE[k].toLowerCase())))}.`,
    abajo(g.cascada({ titulo: `De la lista a lo que recibes en ${mes}, sin IVA`, ...(m.total.falta_todo_el_costo || m.total.neto_sin_costo ? { sub: 'Falta el costo de algunos productos, así que aquí no sale lo que ganas.' } : { sub: 'Las barras empiezan en tu costo, no en cero.', base: { nombre: 'Tu costo', valor: -de('costo'), nota: 'Lo que queda arriba es lo que ganas.' } }), renglones: [{ nombre: NOMBRE.lista, valor: de('lista'), tipo: 'total' }, ...['descuento', 'bonificacion', 'notas', 'flete', 'credito'].filter((k) => de(k)).map((k) => ({ nombre: NOMBRE[k], valor: de(k) })), { nombre: 'Recibes', valor: de('neto'), tipo: 'total', tono: 'verde' }] }))] };
}

/** Los clientes que en el año costaron más de lo que dejaron, con su nombre y cuánto. */
function losQueCostaron({ no_deja: n }) {
  const l = (n?.clientes ?? []).filter((x) => x.queda < 0), todos = n?.total_clientes ?? 0; if (!l.length) return null;
  return { titulo: 'Clientes que te costaron dinero', cuerpo: [
    `En ${mesesEnLetra(n.meses)}, ${todos === 1 ? 'un cliente te costó' : `${enLetra(todos)} clientes te costaron`} ${monto(-n.pierden_clientes)}. ${todos === 1 ? 'Te compró, pero el producto, el flete y el crédito costaron más de lo que pagó.' : 'Te compraron, pero el producto, el flete y el crédito costaron más de lo que pagaron.'}`,
    abajo(v.tabla({ titulo: 'Clientes que te costaron dinero', columnas: [{ nombre: 'Cliente' }, { nombre: 'Te compró', num: true }, { nombre: 'Te costó', num: true }], filas: l.map((x) => [corto(x.cliente.nombre), monto(x.facturado), monto(-x.queda)]), total: todos > l.length ? [`Los ${numero(todos)}`, '', monto(-n.pierden_clientes)] : null }))] };
}

/** Las ventas del mes abajo del mínimo: cuántas, cuánto faltó, cuántas no cubrieron ni el costo y de quién son. */
function abajoDelMinimo({ abajo_del_minimo: k }, c) {
  if (!k?.ventas) return null;
  const una = k.ventas === 1, costo = k.abajo_del_costo, l = k.por_cliente.map((x) => `${corto(x.cliente.nombre)}, ${monto(x.falta)}`);
  return { titulo: 'Ventas abajo de tu precio mínimo', cuerpo: [
    `En ${elMes(c, k.mes)} ${una ? 'hubo una' : `hubo ${numero(k.ventas)}, con ${k.clientes === 1 ? 'un solo cliente' : `${numero(k.clientes)} clientes`}`}. Para llegar al mínimo ${una ? 'le faltaron' : 'faltaron'} ${monto(k.falta)}. ${costo ? `${una ? 'Cobraste' : costo === k.ventas ? 'En todas cobraste' : `En ${enLetra(costo)} cobraste`} menos de lo que te cuesta el producto.` : ''}`.trim(),
    k.clientes > 1 && `Donde más faltó: ${l.join('; ')}.`].filter(Boolean) };
}

function losQueNoCumplieron(base, { historial: h }) {
  const l = paraRenegociar(base).lista.filter((x) => x.sigue?.desde_que_termino).slice(0, 5); if (!h?.revisados || !l.length) return null;
  return { titulo: 'Descuentos que terminaron y no cumplieron', cuerpo: [
    `${h.revisados === 1 ? 'En el único descuento que ya terminó, el cliente' : `De ${numero(h.revisados)} descuentos que ya terminaron, en ${numero(h.no_cumplieron)} el cliente`} no compró lo que prometió${h.para_renegociar === h.no_cumplieron ? ` y hay que ${h.no_cumplieron === 1 ? 'renegociarlo' : 'renegociarlos'}` : `. ${h.para_renegociar === 1 ? 'Falta uno' : `Faltan ${numero(h.para_renegociar)}`} por renegociar`}.${l.length === 1 ? '' : ' Estos son los que más han costado desde que terminaron.'}`,
    abajo(v.tabla({ titulo: l.length === 1 ? 'Lo que ha costado desde que terminó' : 'Los que más han costado desde que terminaron', columnas: [{ nombre: 'Cliente' }, { nombre: 'Producto', corto: '' }, { nombre: 'Compró de lo prometido', num: true }, { nombre: 'Ha costado', num: true }], filas: l.map((x) => [corto(x.cliente.nombre), x.productos[0].nombre, x.pct === null ? '' : porciento(x.pct, 0), monto(x.sigue.desde_que_termino)]), total: [h.para_renegociar === 1 ? 'El que falta por renegociar' : `Los ${numero(h.para_renegociar)} por renegociar`, '', '', monto(h.siguen_costando)] }))] };
}

function quienPagaMenos({ paga_menos: p }) {
  if (!p?.casos) return null;
  const pocos = p.primeros.some((x) => x.comparados < 3), f = p.por_grupo.firme, claros = f.casos > 0 && f.casos < p.casos, solo = p.primeros.every((x) => x.grupo === 'firme');
  return { titulo: 'Quién paga menos por lo mismo', cuerpo: [
    `${p.clientes === 1 ? 'Un cliente paga' : `${numero(p.clientes)} clientes pagan`} menos que otros que compran lo mismo o más. En ${mesesEnLetra(p.meses)} la diferencia suma ${monto(p.en_juego)}. No toda se recupera. ${!claros ? 'Estas son las más grandes.' : `Son ${numero(p.casos)} casos, uno por cada cliente y producto. `}${!claros ? '' : f.casos === 1 ? `Empieza por el más claro, de ${monto(f.en_juego)}: hay tres clientes o más para comparar y no te compra más que ellos en total.` : `Empieza por los ${enLetra(f.casos)} más claros, que suman ${monto(f.en_juego)}: hay tres clientes o más para comparar y los que pagan menos no te compran más en total.${solo ? ' Estos son los más grandes.' : ''}`}`,
    abajo(v.tabla({ titulo: 'Las diferencias más grandes', columnas: [{ nombre: 'Cliente' }, { nombre: 'Producto', corto: '' }, { nombre: 'Paga', num: true }, { nombre: 'Los demás', num: true }, { nombre: 'Diferencia', num: true }], filas: p.primeros.map((x) => [corto(x.cliente.nombre), x.producto.nombre, precioDe(x.precio), `${precioDe(x.precio_de_los_otros)}${x.comparados < 3 ? '*' : ''}`, monto(x.en_juego)]), nota: pocos ? '* Hay menos de tres clientes para comparar.' : null }))] };
}

function dondeSubirle(base) {
  const t = oracionDeSubir(base), dibujo = t && rangosDeSubir(base);
  return t && { titulo: 'Dónde conviene subir el precio', cuerpo: [t, abajo(dibujo), abajo(nota('Es una estimación con tus ventas de los últimos años y no incluye lo que hará tu competencia.'))] };
}
