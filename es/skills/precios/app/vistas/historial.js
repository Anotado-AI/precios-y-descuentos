// Copia de la app «Precios y descuentos» de Anotado. No se edita aquí: para cambiar esta pantalla, lee «Cómo se cambia algo» en PANTALLAS.md.
// Historial: ¿cumplió? Los descuentos que ya se dieron, cuáles siguen puestos sin que el cliente comprara lo que prometió, y qué hacer con cada uno.
import * as v from '../piezas/componentes.js';
import { esc, mide, recorta } from '../piezas/base.js';
import { autorizada, cuenta, diasQueOfrece, enPesosSeMide, facturadoAlMes, facturadoDe, historial, paraRenegociar, precioCon, redondea, renglon, suma, valorEn, volumenDeHoy } from '../../motor/logica.js';
import { alDecirNo, comoCumplen, compruebaOtroTrato, compruebaRegreso, otroTrato, porVendedor } from '../../motor/seguimiento.js';
import { conSigno, corto, crea, delMes, elMes, elTope, enCuenta, enLetra, enPlural, loQueCubre, mayuscula, mesesEnLetra, mientrasEspera, monto, nota, numero, parejo, pesos, piezas, pila, porciento, puntos, que, siglas, una, verCuenta, yaNoLlega } from './comun.js';
import { aceptoONo, esperaRespuesta } from './contestar.js';

// ================================================================== las cuentas que faltan en seguimiento.js. Puras, sin tocar la página
const mesDelDia = (base, dia) => base.meses.find((m) => m.inicio <= dia && dia <= m.fin)?.mes ?? base.mesHoy;
const esPlazo = (x) => x.solicitud.tipo === 'plazo';
/** ¿Cubre varios productos? Entonces no hay un precio que decir, sino un porcentaje, y lo que compra se dice en pesos. */
const esVarios = (x) => x.solicitud.renglones.length > 1;
/** En qué se dice lo que compra: pesos, o la unidad del producto. */
const medida = (x) => enPesosSeMide(x.solicitud) ?? x.productos[0].unidad;
/** Una cantidad con su unidad, y sola: «900 rollos» y «900», o «$130,000» las dos veces. */
const cant = (n, u) => (u === 'pesos' ? monto(n) : piezas(n, u)), sola = (n, u) => (u === 'pesos' ? monto(n) : numero(n));
/** En qué productos es el descuento, para decirlo después de «en». */
const cubre = (x, tu) => loQueCubre(x.solicitud, x.productos, { tu });
/** Lo que quedó de comprar al mes, en su medida. */
const prometidoAlMes = (x) => x.meses?.[0]?.prometido ?? x.solicitud.promete_pesos_al_mes ?? (esVarios(x) ? 0 : x.solicitud.renglones[0].volumen_prometido ?? 0);

/** Sin precio de lista, el descuento se mide contra lo que pagaba antes de pedirlo. */
const loQuePagaba = (base, s, r) => { const v = [...(base.pares.get(s.cliente)?.get(r.producto) ?? [])].filter(([m, x]) => m <= mesDelDia(base, s.dia) && x.cantidad > 0).at(-1)?.[1], antes = r.descuento_actual_pct ?? 0; return v && antes < 100 ? redondea(v.facturado / v.cantidad / (1 - antes / 100)) : null; };
/** Los precios de un descuento, con la lista de hoy: el de antes, el que se le autorizó, el que se le factura y al que regresa. Y si quedan abajo del mínimo. pedido y pagaba van con la lista del día en que lo pidió, igual que La cuenta.
 *  al_minimo: el de antes ya quedó abajo del mínimo, así que se propone el mínimo. Entonces el porcentaje de antes ya no da ese precio y no se dice. */
export function precios(base, x) {
  const s = x.solicitud, r = s.renglones[0], p = base.productos.get(r.producto), lista = valorEn(p?.lista, base.mesHoy) ?? loQuePagaba(base, s, r), era = valorEn(p?.lista, mesDelDia(base, s.dia)) ?? lista, minimo = valorEn(p?.minimo, base.mesHoy), q = x.sigue?.por_producto?.[0];
  const antes = x.descuento_antes_pct ?? r.descuento_actual_pct ?? 0, pct = x.descuento_autorizado_pct ?? s.decision?.descuento_pct ?? r.descuento_pedido_pct, al_minimo = !!q?.al_minimo, vuelve_pct = s.decision?.regresa_a_pct ?? antes, dado = precioCon(lista, pct), paga = q?.paga ?? dado, regresa = q?.regresa ?? precioCon(lista, vuelve_pct), abajo = (n) => minimo !== null && n < minimo - 0.004;
  if (esVarios(x)) return deVarios(base, x);
  const unidad = p?.unidad ?? 'pieza';
  return { con_paga: `${pesos(paga)} por ${unidad}`, con_regresa: `${pesos(regresa)} por ${unidad}`, suben: [], abajo: [], producto: p, unidad, lista, minimo, antes_pct: antes, dado_pct: pct, pedido_pct: r.descuento_pedido_pct, regresa_pct: al_minimo ? null : vuelve_pct, al_minimo, de_antes: q?.de_antes ?? precioCon(lista, vuelve_pct), antes: precioCon(lista, antes), dado, pedido: precioCon(era, r.descuento_pedido_pct), pagaba: precioCon(era, antes), paga, regresa, paga_abajo: abajo(paga), regresa_abajo: q?.regresa_abajo_del_minimo ?? abajo(regresa), con_firma: base.firma_aparte !== false, lista_cambio: x.vigencia && valorEn(p?.lista, x.vigencia.desde) !== lista };
}

/** Lo mismo cuando cubre varios productos: el porcentaje que se le dio y al que regresa. Nulos si no es el mismo en todos. suben: a los que les toca el mínimo, porque su precio de antes ya quedó abajo. abajo: los que hoy paga abajo del mínimo. */
function deVarios(base, x) {
  const s = x.solicitud, d = s.decision, q = x.sigue?.por_producto ?? [], pedido = parejo(s.renglones.map((r) => r.descuento_pedido_pct)), antes = parejo(x.descuentos ? x.descuentos.map((r) => r.antes_pct) : s.renglones.map((r) => r.descuento_actual_pct)), dado = parejo(x.descuentos ? x.descuentos.map((r) => r.autorizado_pct) : s.renglones.map((r) => r.descuento_autorizado_pct ?? d?.descuento_pct ?? r.descuento_pedido_pct)), vuelve = d?.regresa_a_pct ?? antes, abajo = q.filter((y) => y.minimo !== null && y.paga < y.minimo - 0.004);
  return { varios: true, producto: null, unidad: 'pesos', con_el: dado === null ? 'el descuento' : `el ${porciento(dado)} de descuento`, con_paga: dado === null ? 'el descuento' : `${porciento(dado)} de descuento`, con_regresa: vuelve === null ? 'el descuento que tenía antes en cada producto' : vuelve ? `${porciento(vuelve)} de descuento` : 'precio de lista', antes_pct: antes, dado_pct: dado, pedido_pct: pedido, regresa_pct: vuelve, al_minimo: false, suben: q.filter((y) => y.al_minimo), abajo, de_cuantos: q.length || s.renglones.length, paga_abajo: abajo.length > 0, regresa_abajo: q.some((y) => y.regresa_abajo_del_minimo), con_firma: base.firma_aparte !== false, lista_cambio: false };
}

/** A quien no cumplió se le deja el precio solo si después compró más durante estos meses. Con uno o dos no se sabe si va a seguir. */
const MESES_PARA_CREERLE = 3;
/** Qué cambia al mes si un descuento que ya terminó regresa al precio de antes. Dos casos: que compre igual que hoy, y que vuelva a comprar lo de antes.
 *  Si en los dos ganas, conviene regresarlo. El volumen, los precios y lo que cuesta son los de sigue.por_producto: se multiplican a mano. Nulo si no aplica. */
export function alRegresar(base, x) {
  const s = x.solicitud, r = s.renglones[0], Q = x.sigue?.por_producto, q = Q?.[0]; if (!q || !x.meses_cerrados) return null;
  const enPesos = medida(x) === 'pesos', despues = [], pedido = mesDelDia(base, s.dia), puesto = x.sigue.sigue_puesto; for (let m = x.vigencia.hasta + 1; m <= base.ultimoCerrado; m += 1) despues.push(m);
  const compro = (y, m) => base.pares.get(s.cliente)?.get(y.producto)?.get(m)?.cantidad ?? 0, alMes = (f) => suma(Q, (y) => f(y) * (enPesos ? y.paga : 1)), prom = despues.length ? alMes((y) => suma(despues, (m) => compro(y, m)) / despues.length) : alMes((y) => y.volumen);
  // En pesos, lo de antes y lo de hoy van al precio que paga hoy: así la diferencia es de lo que compra y no de un cambio de lista
  const volumen = puesto && !enPesos ? q.volumen : redondea(puesto ? alMes((y) => y.volumen) : prom, prom >= 100 ? 0 : 1), ya = enPesos ? redondea(alMes((y) => volumenDeHoy(base, s.cliente, y.producto, pedido).promedio), 0) : x.adicional?.ya_compraba ?? volumenDeHoy(base, s.cliente, r.producto, pedido).promedio;
  const comprado = enPesos ? x.comprado_pesos : x.comprado, cuesta = puesto ? x.sigue.al_mes : 0, cobras = puesto ? x.sigue.cobras : 0, de_mas = redondea(volumen - ya, 1), deja = x.dejo && comprado > 0 ? Math.max(0, redondea((x.dejo.producto.durante + x.costo) / comprado, 4)) : 0, trae = puesto ? redondea(Math.max(0, de_mas) * deja) : 0, vuelve = redondea(cobras - trae), poco = x.estado !== 'cumplio' && (x.sin_termino ? x.meses_cerrados : despues.length) < MESES_PARA_CREERLE;
  return { puesto, unidad: enPesos ? 'pesos' : q.unidad, sin_termino: !!x.sin_termino, ya_compraba: ya, volumen, de_mas, va: volumen >= ya * 1.05 ? 'mas' : volumen <= ya * 0.95 ? 'menos' : 'igual', meses: despues.length, cuesta, cobras, trae, si_compra_igual: cobras, si_vuelve: vuelve, conviene: vuelve >= 0 || poco ? 'regresa' : 'se_queda', poco_tiempo: vuelve < 0 && poco,
    cuenta: cuenta(q.al_minimo && Q.length === 1 ? 'Lo que cambia al mes si lo subes a tu mínimo' : 'Lo que cambia al mes si le regresas el precio', [Q.length > 1 ? renglon('Cobras más, si compra igual que hoy', `en ${numero(Q.filter((y) => y.cobras > 0).length)} productos, cada uno a su precio de antes${Q.some((y) => y.al_minimo) ? ' o a tu mínimo' : ''}`, cobras) : renglon('Cobras más, si compra igual que hoy', `${piezas(enPesos ? q.volumen : volumen, q.unidad)} × (${pesos(q.regresa)} − ${pesos(q.paga)})`, cobras), renglon('menos lo que te deja lo adicional que compra', trae ? (enPesos ? `(${monto(volumen)} − ${monto(ya)} de antes) × ${porciento(deja * 100, 2)}` : `(${numero(volumen)} − ${numero(ya)} de antes) × ${pesos(deja, 4)}`) : 'ya no compra más que antes', -trae)], { concepto: 'Si vuelve a comprar lo de antes', valor: vuelve, unidad: 'pesos' }, true) };
}

const MESES_DE_RENOVAR = 3;
/** El otro trato para quien no cumplió y hoy sí compra más que antes: su mismo descuento, solo en lo adicional. Nulo si ya no compra más, porque ahí toca regresar el precio, y si ese precio quedó abajo del mínimo. */
export function elOtroTrato(base, x) {
  const a = alRegresar(base, x), p = a?.puesto ? precios(base, x) : null;
  return p && !p.varios && medida(x) !== 'pesos' && x.estado === 'no_cumplio' && a.va === 'mas' && !p.paga_abajo && (x.solicitud.decision.alcance ?? 'todo') === 'todo' ? otroTrato({ ya_compraba: a.ya_compraba, volumen: a.volumen, paga: p.paga, regresa: p.regresa, unidad: p.unidad }) : null;
}

/** Lo mismo, con varios. Cada renglón es su volumen por la diferencia de precio, y la suma es el total. */
export function siLosRegresas(base, lista) {
  const l = lista.map((x) => ({ x, a: alRegresar(base, x) })).filter(({ a }) => a?.puesto).sort((p, q) => q.a.cobras - p.a.cobras), igual = redondea(suma(l, ({ a }) => a.cobras)), trae = redondea(suma(l, ({ a }) => a.trae));
  return { casos: l.length, igual, trae, vuelven: redondea(igual - trae), cuenta: cuenta('Cuánto más cobras al mes si les regresas el precio', l.map(({ x, a }) => { const p = precios(base, x), q = x.sigue.por_producto[0]; return renglon(x.cliente.nombre, p.varios ? `en ${cubre(x)}, ${numero(x.sigue.por_producto.filter((y) => y.cobras > 0).length)} productos` : `${piezas(q.volumen, p.unidad)} × (${pesos(p.regresa)} − ${pesos(p.paga)})`, a.cobras); }), { concepto: 'Si compran igual que hoy', valor: igual, unidad: 'pesos' }, true) };
}

/** Lo que dejaron esos productos antes y con el descuento, según si el cliente cumplió, y de qué está hecha la diferencia. */
export function queDejaron(h) {
  const l = h.lista.filter((x) => (x.estado === 'cumplio' || x.estado === 'no_cumplio') && x.dejo && x.regreso), arma = (nombre, estado) => { const v = l.filter((x) => x.estado === estado); return { nombre, estado, casos: v.length, dejaron_mas: v.filter((x) => x.dejo.producto.cambio > 0).length, antes: redondea(suma(v, (x) => x.dejo.producto.antes)), con: redondea(suma(v, (x) => x.dejo.producto.durante)) }; };
  const grupos = [arma('Cumplieron', 'cumplio'), arma('No cumplieron', 'no_cumplio')].filter((r) => r.casos), cambio = redondea(suma(grupos, (r) => r.con - r.antes)), trajo = redondea(suma(l, (x) => x.regreso.trajo_neto)), costo = redondea(suma(l, (x) => x.regreso.costo));
  // Lo que ya compraban, al costo de antes y al costo que tuvo mientras duró el descuento
  const subio = redondea(suma(l, (x) => { const { ya, compro } = x.regreso; return ya > 0 && compro > 0 ? ya * (costoDe(x.dejo.producto.cuenta_durante) / compro) - costoDe(x.dejo.producto.cuenta_antes) : 0; })), otros = redondea(cambio - trajo + costo + subio);
  return { casos: l.length, grupos, cambio, trajo, costo, subio, otros, cuenta: cuenta(cambio < 0 ? 'Por qué te dejaron menos' : 'Por qué te dejaron más', [renglon('Lo que dejó lo adicional que compraron', 'ya con la resta de quienes compraron menos que antes', trajo), renglon('menos lo que costaron los descuentos', '', -costo), renglon(subio >= 0 ? 'menos lo que subió el costo del producto' : 'más lo que bajó el costo del producto', 'en lo que ya compraban', -subio), renglon(otros >= 0 ? 'más lo que subió tu lista' : 'menos lo demás', 'junto con lo que cambiaron fletes, notas y crédito', otros)], { concepto: cambio < 0 ? 'Te dejaron menos' : 'Te dejaron más', valor: cambio, unidad: 'pesos' }, true) };
}
const costoDe = (k) => -(k.renglones.find((y) => /costo del producto/.test(y.concepto))?.valor ?? 0);

/** Compró más y te dejó menos: el costo por pieza al ritmo de antes y con el descuento, y si subió. Nulo si no es el caso. */
export function costoQueSubio(base, x) {
  const d = x.dejo?.producto; if (!d || d.cambio >= 0 || !(x.adicional?.comprado_mes > 0)) return null;
  const k = costoPorPieza(base, x); return k && k.piezas > k.eran ? { antes: k.antes, con: k.con, subio: k.antes > 0 && k.con / k.antes >= 1.01 } : null;
}
/** Lo que costó cada pieza al ritmo de antes y con el descuento. */
function costoPorPieza(base, x) {
  const d = x.dejo?.producto; if (!d || x.solicitud.renglones.length > 1) return null;
  const m = base.pares.get(x.solicitud.cliente)?.get(x.solicitud.renglones[0].producto), junta = (a, b) => { let q = 0; for (let k = a; k <= b; k += 1) q += m?.get(k)?.cantidad ?? 0; return q; }, antes = (junta(x.dejo.desde, x.dejo.hasta) * x.dejo.meses) / x.dejo.promedio_de, con = junta(x.vigencia.desde, x.vigencia.desde + x.dejo.meses - 1);
  return antes > 0 && con > 0 ? { eran: antes, piezas: con, antes: redondea(costoDe(d.cuenta_antes) / antes), con: redondea(costoDe(d.cuenta_durante) / con) } : null;
}
/** Lo que costó el descuento y lo que se dejó de ganar no suman lo que bajó el producto, porque mientras duró también cambiaron tu lista o tu costo. Lo dice con sus cifras. Nulo si casi cuadra o no se sabe por qué. */
export function porQueNoSuman(base, x, c) {
  const d = x.dejo?.producto, r = x.regreso, k = d && r && x.comprado > 0 ? costoPorPieza(base, x) : null; if (!k) return null;
  const deben = redondea(r.trajo_neto - x.costo), dif = redondea(d.cambio - deben), l = x.cambio_de_lista, u = x.productos[0].unidad; if (Math.abs(dif) < Math.max(20, 0.02 * Math.abs(deben))) return null;
  const porque = dif > 0 && l?.alza_pct > 0 ? `tu lista subió ${porciento(l.alza_pct)} en ${elMes(c, l.mes)} y eso te dejó más por ${u}` : dif < 0 && k.con / k.antes >= 1.005 ? `cada ${u} te costó más, de ${pesos(k.antes)} a ${pesos(k.con)}` : null; if (!porque || (r.trajo_neto >= 0 && !l)) return null;
  const junta = r.trajo_neto < 0 ? `El descuento costó ${monto(x.costo)} y dejaste de ganar ${monto(-r.trajo_neto)} por lo que dejó de comprar: son ${monto(-deben)}.` : `El descuento costó ${monto(x.costo)} y lo adicional que compró te dejó ${monto(r.trajo_neto)}: son ${monto(Math.abs(deben))} ${deben < 0 ? 'en contra' : 'a favor'}.`;
  return `${junta} ${dif > 0 === d.cambio < 0 ? 'Pero' : 'Además,'} ${porque}. Por eso este producto te dejó ${monto(Math.abs(d.cambio))} ${d.cambio < 0 ? 'menos' : 'más'}.`;
}

/** El acuerdo más nuevo de ese cliente en ese producto, si lo hay: el precio de hoy sale de ahí. */
const otroAcuerdo = (base, x) => base.solicitudes.filter((s) => s.id !== x.id && s.cliente === x.solicitud.cliente && autorizada(s) && s.dia > x.dia && s.renglones.some((r) => x.solicitud.renglones.some((y) => y.producto === r.producto))).at(-1) ?? null;
/** Lo que ya volvió a pedir en ese producto y sigue sin respuesta. */
const pideOtro = (base, x) => base.solicitudes.find((s) => !s.decision && s.cliente === x.solicitud.cliente && s.dia > x.dia && (s.tipo ?? 'precio') !== 'plazo' && s.renglones.some((r) => x.solicitud.renglones.some((y) => y.producto === r.producto))) ?? null;
/** Lo que se comprometió además del volumen. La app solo mide lo que compró: lo demás hay que confirmarlo. */
export function loDemas(x) {
  const s = x.solicitud, d = s.decision ?? {}, o = s.ofrece ?? '', dias = diasQueOfrece(s), pago = d.plazo === 0 && (s.tipo ?? 'precio') !== 'plazo' ? 0 : null;
  return { quedo: [d.sin_flete && 'recoger en la sucursal', pago === 0 && 'pagar de contado', d.otra_linea && 'comprar otra línea'].filter(Boolean),
    ofrecio: [pago === null && dias !== null && `pagar ${dias ? `a ${numero(dias)} días` : 'de contado'}`, /un solo punto de entrega/i.test(o) && 'recibir en un solo punto de entrega', /pedido completo/i.test(o) && 'hacer pedidos completos'].filter(Boolean), dias };
}

/** Lo que compró cada mes, desde antes del descuento hasta hoy. fase: antes, con o despues. */
export function mesPorMes(base, x) {
  const s = x.solicitud, enPesos = medida(x) === 'pesos', compras = base.pares.get(s.cliente)?.get(s.renglones[0].producto), promete = prometidoAlMes(x), no = x.estado === 'rechazada', pedido = mesDelDia(base, s.dia), dicho = no ? mesDelDia(base, s.decision.dia) : null, vig = x.vigencia ?? null;
  const ini = Math.max(base.primerMes ?? base.mesHoy, (no ? dicho - 3 : pedido - 6)), fin = Math.max(base.ultimoCerrado, vig ? Math.max(vig.hasta <= base.ultimoCerrado ? base.ultimoCerrado : vig.hasta, base.ultimoCerrado) : base.ultimoCerrado), salida = [];
  for (let m = ini; m <= fin; m += 1) {
    const estado = m <= base.ultimoCerrado ? 'cerrado' : m === base.mesHoy ? 'en_curso' : 'por_venir', fase = no ? (m <= dicho ? 'antes' : m <= dicho + 3 ? 'con' : 'despues') : !vig || m < vig.desde ? 'antes' : m <= vig.hasta ? 'con' : 'despues';
    salida.push({ mes: m, estado, fase, cantidad: estado === 'por_venir' ? null : enPesos ? facturadoDe(base, s, m) : compras?.get(m)?.cantidad ?? 0, prometido: fase === 'con' && !no ? promete || null : null });
  }
  return { meses: salida, dicho };
}

// ================================================================== palabras
const anioDe = (c, dia) => c.reloj.iso(dia).slice(0, 4);
/** «junio», o «junio del año pasado». */
const deAnio = (c, a) => { const n = anioDe(c, c.dia) - a; return n <= 0 ? '' : n === 1 ? ' del año pasado' : ` de ${a}`; };
const mesDicho = (c, m) => `${elMes(c, m)}${deAnio(c, delMes(c, m).anio)}`;
const diaDicho = (c, d) => (c.dia - d < 7 ? mayuscula(c.reloj.cuando(d)) : mayuscula(`${c.reloj.corta(d)}${deAnio(c, anioDe(c, d))}`));
const periodo = (c, { desde, hasta }) => (desde === hasta ? `en ${mesDicho(c, desde)}` : `de ${delMes(c, desde).anio === delMes(c, hasta).anio ? elMes(c, desde) : mesDicho(c, desde)} a ${mesDicho(c, hasta)}`);
const minuscula = (t) => t.replace(/^./, (x) => x.toLowerCase());
const elProducto = (x) => (esVarios(x) ? cubre(x) : minuscula(x.productos[0].nombre).replace(new RegExp(`, ${x.productos[0].unidad}$`), ''));
/** Lo que se le dio o pidió: «7.5%» o «60 días para pagar». */
/** Los días que tenía antes de pedir más. */
const tenia = (s) => (s.plazo_actual == null ? 'Falta confirmar cuántos tenía' : `Tenía ${s.plazo_actual}`);
const loDado = (x, p) => (esPlazo(x) ? `${x.solicitud.decision?.plazo ?? x.solicitud.plazo_pedido} días para pagar` : p.dado_pct === null ? 'un descuento' : porciento(p.dado_pct));
/** Cuánto más compró contra lo que prometió de más, con su unidad. */
function subio(x) {
  const a = x.adicional, compra = x.estado === 'en_curso' ? 'Compra' : 'Compró', de = (n) => cant(n, medida(x)), solo = (n) => sola(n, medida(x));
  if (x.sigue_igual && x.promedio_mes !== null) return `${compra} ${de(x.promedio_mes)} al mes. Quedó de seguir en ${solo(x.meses[0].prometido)}`;
  if (!a) return x.pct === null || x.pct === undefined ? '' : `Compró ${porciento(x.pct, 0)} de lo prometido`;
  return a.comprado_mes > 0 ? `${compra} ${de(a.comprado_mes)} más al mes, de ${solo(a.prometido_mes)} que prometió` : `${compra} ${a.comprado_mes < 0 ? `${de(-a.comprado_mes)} menos al mes que antes` : 'lo mismo que antes'}. Prometió ${solo(a.prometido_mes)} más`;
}
/** Los días para pagar los decide cobranza: esa respuesta no se le cuelga a la persona. */
const laDijiste = (x) => !esPlazo(x);
/** «un precio», «cuatro precios», «25 precios». */
const cuantosPrecios = (n) => `${enLetra(n, 'un')} ${n === 1 ? 'precio' : 'precios'}`;
/** Los primeros por su nombre y los demás contados. */
const nombres = (l, tope = 3) => { const n = l.map((x) => corto(x.cliente.nombre)), v = n.length > tope + 1 ? [...n.slice(0, tope), `${numero(n.length - tope)} más`] : n; return v.length > 1 ? `${v.slice(0, -1).join(', ')} y ${v.at(-1)}` : v[0] ?? ''; };
/** El día en que empieza un precio, para quien factura: «1 de octubre». */
const primeroDe = (c, m) => `1 de ${elMes(c, m)}`;
/** Lo que prometió de más y lo que compró de más, con el mismo porcentaje que enseña la lista. */
const contraLoPrometido = (x) => (x.adicional ? `${x.adicional.texto.replace(/\.$/, '')}${x.adicional.comprado_mes > 0 ? `: ${porciento(x.adicional.pct)} de ese aumento` : ''}.` : x.texto);
/** En qué va un trato que todavía no queda: 'firma' si se mandó a firmar, 'respuesta' si se le ofreció y falta que conteste. Nulo si ya quedó. */
const porQuedar = (x) => (x.estado !== 'por_empezar' || !x.falta ? null : /firme la direcci/.test(x.falta) ? 'firma' : esperaRespuesta(x.solicitud) ? 'respuesta' : null);
/** Desde qué volumen vale un descuento que es solo en lo adicional: «en lo que pase de 900 rollos en los tres meses (300 al mes)». */
/** «y 11.5% en lo demás», cuando además se le renovó el que ya tenía. */
const enLoDemas = (x, p) => (x.solicitud.decision?.regresa_a_pct !== undefined && p.antes_pct ? ` y ${porciento(p.antes_pct)} en lo demás` : '');
const enLoQuePase = (x) => { const d = x.solicitud.decision; return d?.alcance === 'adicional' && d.desde_volumen ? `en lo que pase de ${elTope(d.desde_volumen, x.productos[0].unidad, d.sin_termino ? 1 : d.meses ?? x.solicitud.meses)}` : ''; };
/** El alza de lista que movió un trato ya dado. */
const alzaDe = (c, l) => `${l.alza_pct > 0 ? 'El alza' : 'La baja'} de ${porciento(Math.abs(l.alza_pct))} en ${elMes(c, l.mes)}`;

// ================================================================== lo que se decidió sobre un descuento que ya terminó
/** Lo que la persona anotó y si de veras pasó. estado: no_regresa, sin_compra, pedido, regreso, renovado, espera_trato, otro_trato, otro_no_sale o se_queda. Nulo si no ha decidido nada. */
function decidido(e, c, x) {
  const d = e.renegociadas[x.id]; if (!d) return null;
  const captura = capturaDe(c, x.id), base = e.base, desde = mesDelDia(base, d.dia) + 1;
  if (d.accion === 'se_queda') {
    const meses = captura?.datos.renueva; if (!meses) return { ...d, captura, estado: 'se_queda' };
    const v = base.pares.get(x.solicitud.cliente)?.get(x.solicitud.renglones[0].producto), enPesos = medida(x) === 'pesos'; let q = 0, n = 0; for (let m = desde; m <= Math.min(base.ultimoCerrado, desde + meses - 1); m += 1) { q += enPesos ? facturadoDe(base, x.solicitud, m) : v?.get(m)?.cantidad ?? 0; n += 1; }
    return { ...d, captura, estado: 'renovado', desde, hasta: desde + meses - 1, promete: prometidoAlMes(x), compra: n ? redondea(q / n, q / n >= 100 ? 0 : 1) : null };
  }
  if (d.accion === 'otro_trato') {
    const n = captura?.datos ?? {}, desde_volumen = n.desde_volumen ?? redondea(x.adicional?.ya_compraba ?? 0, 0), meses = n.meses ?? MESES_DE_RENOVAR, r = compruebaOtroTrato(base, x.solicitud, d.dia, desde_volumen, meses);
    return { ...d, ...r, captura, desde_volumen, meses, hasta: desde + meses - 1, estado: d.espera_respuesta ? 'espera_trato' : r.ya_sale === false ? 'otro_no_sale' : 'otro_trato' };
  }
  const { regreso, ...r } = compruebaRegreso(base, x.solicitud, d.dia);
  return { ...d, ...r, captura, estado: regreso === false ? 'no_regresa' : regreso ? 'regreso' : base.mesHoy < r.desde ? 'pedido' : 'sin_compra' };
}
const capturaDe = (c, id) => c.capturas.findLast((y) => y.clase === 'renegocia' && (y.datos.solicitudes ?? [y.datos.solicitud]).includes(id));
/** Ya se decidió quitarlo y falta decírselo al cliente. */
const porAvisar = (x) => x.estado === 'no_cumplio' && x.solicitud.por_avisar !== undefined;
/** Todo lo de la pantalla, una vez por fecha. La base cambia cada vez que se anota algo, así que lo anotado va con ella. */
const deTodo = (e, c) => una(e.base, 'historial-pantalla', () => {
  const h = una(e.base, 'historial', () => historial(e.base)), r = una(e.base, 'renegociar', () => paraRenegociar(e.base)), no = alDecirNo(e.base), marcadas = h.lista.map((x) => [x, decidido(e, c, x)]).filter(([, d]) => d), al = new Map(h.lista.map((x) => [x.id, alRegresar(e.base, x)]));
  const porCosto = (l) => l.sort((a, z) => (al.get(z.id)?.cuesta ?? 0) - (al.get(a.id)?.cuesta ?? 0) || z.costo - a.costo), con = (k) => porCosto(marcadas.filter(([, d]) => d.estado === k).map(([x]) => x));
  const reclamos = con('no_regresa'), porDecidir = porCosto(r.lista.map((x) => h.lista.find((y) => y.id === x.id))), pendientes = [...reclamos, ...porDecidir], seQueda = (x) => al.get(x.id)?.puesto && al.get(x.id).conviene === 'se_queda';
  // Los que sí cumplieron y siguen con el descuento que ya terminó. A quien no se le puso fecha y cumple no hay nada que decidirle. Si ya tienen otro acuerdo, el precio sale de ese
  const cumplieron = porCosto(h.lista.filter((x) => x.estado === 'cumplio' && !x.sin_termino && x.sigue?.sigue_puesto && !e.renegociadas[x.id] && !otroAcuerdo(e.base, x)));
  return { h, no, porNo: new Map(no.lista.map((x) => [x.id, x])), marcadas, reclamos, pedidos: con('pedido'), sinCompra: con('sin_compra'), regresaron: con('regreso'), quedan: con('se_queda'), renovados: con('renovado'), esperan: con('espera_trato'), otros: con('otro_trato'), otrosNoSalen: con('otro_no_sale'), porDecidir, pendientes, regresar: porDecidir.filter((x) => al.has(x.id) && al.get(x.id) && (porAvisar(x) || !seQueda(x))), dejar: porDecidir.filter((x) => !porAvisar(x) && seQueda(x)), avisar: porDecidir.filter(porAvisar), cumplieron, siguen: siLosRegresas(e.base, pendientes), al, trato: new Map(porDecidir.map((x) => [x.id, elOtroTrato(e.base, x)])) };
});
/** Lo que siguen costando al mes unos cuantos, con el descuento todavía en sus facturas. */
const alMesDe = (l) => redondea(suma(l, (x) => (x.sigue?.sigue_puesto ? x.sigue.al_mes : 0)));

// ================================================================== las gráficas propias
const n2 = (x) => +(+x).toFixed(2);
const letra = (x, y, t, { tam = 12, peso = 400, ancla = 'start', color = 'var(--sec)', halo } = {}) => `<text x="${n2(x)}" y="${n2(y)}" font-size="${tam}" font-weight="${peso}" text-anchor="${ancla}" fill="${color}"${halo ? ` stroke="${halo}" stroke-width="3.5" stroke-linejoin="round" paint-order="stroke"` : ''}>${esc(t)}</text>`;
/** Una figura como las del armazón: se dibuja al ancho de su caja y se vuelve a dibujar si cambia. dibuja(W) da { alto, svg }. desliza: con el dedo encima, enseña la parte que va tocando. */
function figura({ titulo, sub, lado, dice, leyenda, clase, partes, desliza }, dibuja, toca) {
  const caja = crea('div.v-lienzo'), globo = crea('div.v-globo', { hidden: true, 'aria-hidden': 'true' }); let ancho = 0;
  const pinta = (fuerza) => { const W = Math.floor(caja.clientWidth); if (!W || (W === ancho && !fuerza)) return; ancho = W; const { alto, svg } = dibuja(W); caja.innerHTML = `<svg width="${W}" height="${alto}" viewBox="0 0 ${W} ${alto}" role="${toca || partes ? 'group' : 'img'}" aria-label="${esc(dice)}">${svg}</svg>`; caja.append(globo); globo.hidden = true; };
  const ensena = (q) => {
    globo.hidden = !q; if (!q) return;
    const [cabeza, ...l] = q.dataset.globo.split('|'); globo.replaceChildren(crea('b', null, cabeza), ...l.map((t) => { const [a, z] = t.split('::'); return crea('span', null, a, z && crea('em', null, z)); }));
    const c = caja.getBoundingClientRect(), r = (q.querySelector('.cara') ?? q).getBoundingClientRect(), y = r.top - c.top - globo.offsetHeight - 8;
    globo.style.transform = `translate(${Math.max(0, Math.min(c.width - globo.offsetWidth, r.left - c.left + r.width / 2 - globo.offsetWidth / 2))}px,${y < -50 ? r.bottom - c.top + 8 : y}px)`;
  };
  const de = (ev, k) => ev.target.closest?.(`[data-${k}]`);
  caja.addEventListener('pointerover', (ev) => { if (ev.pointerType === 'mouse') ensena(de(ev, 'globo')); }); caja.addEventListener('pointerleave', () => ensena(null));
  caja.addEventListener('click', (ev) => { const q = de(ev, 'toca'); if (toca && q) toca(+q.dataset.toca); else ensena(de(ev, 'globo')); });
  if (desliza) for (const que_ of ['pointerdown', 'pointermove']) caja.addEventListener(que_, (ev) => { if (ev.pointerType !== 'mouse') { const q = document.elementFromPoint(ev.clientX, ev.clientY)?.closest('[data-globo]'); if (q && caja.contains(q)) ensena(q); } });
  if (toca) caja.addEventListener('keydown', (ev) => { const q = de(ev, 'toca'); if (q && (ev.key === 'Enter' || ev.key === ' ')) { ev.preventDefault(); toca(+q.dataset.toca); } });
  new ResizeObserver(() => pinta()).observe(caja); document.fonts?.ready.then(() => pinta(true));
  return crea('figure.v-grafica', { clase }, crea('figcaption.v-graf-cab', null, crea('div', null, crea('h2', null, titulo), sub && crea('p', null, sub)), lado), caja,
    leyenda && crea('ul.v-leyenda', null, leyenda.map((l) => crea('li', null, l.punteada ? crea('i.p-h-puntos') : crea(`i.${l.forma ?? 'cuadro'}`, { estilo: { '--c': l.color } }), crea('span', null, l.nombre, l.valor && [' ', crea('b', null, l.valor)])))));
}

/** Una barra por descuento terminado: cuánto más compró de lo adicional que prometió. La línea punteada es la promesa y el piso, lo que ya compraba.
 *  Se sabe de quién es cada una: con el dedo o el cursor sale su nombre, y en computadora la del cliente que está al lado va marcada. */
function tiraDeCumplimiento(e, c, h, elegida) {
  const l = h.lista.filter((x) => (x.estado === 'cumplio' || x.estado === 'no_cumplio') && x.adicional).sort((a, z) => z.adicional.pct - a.adicional.pct); if (l.length < 5) return null;
  const si = l.filter((x) => x.estado === 'cumplio').length, no = l.length - si, fuera_ = h.lista.filter((x) => (x.estado === 'cumplio' || x.estado === 'no_cumplio') && !x.adicional).length, menos = l.filter((x) => x.adicional.pct < 0).length, TOPE = 128, PISO = menos ? -48 : 0, marcada = c.compu ? l.findIndex((x) => x.id === elegida?.id) : -1;
  return figura({ clase: 'p-h-tira', partes: true, desliza: true, titulo: 'Lo adicional que compraron, contra lo prometido', sub: marcada >= 0 ? `La barra marcada es la de ${corto(l[marcada].cliente.nombre)}. Pasa el cursor por otra para ver el cliente` : c.compu ? 'Pasa el cursor por cada barra para ver el cliente' : `Desliza el dedo para ver de quién es cada barra${fuera_ ? `. ${fuera_ === 1 ? 'Falta uno que no prometió' : `Faltan ${numero(fuera_)} que no prometieron`} comprar más` : ''}`, dice: `Lo adicional que compró cada cliente contra lo que prometió, en ${numero(l.length)} descuentos terminados. ${numero(si)} ${si === 1 ? 'llegó' : 'llegaron'} a su promesa y ${numero(no)} no. ${menos ? `${numero(menos)} ${menos === 1 ? 'compró' : 'compraron'} menos que antes del descuento.` : ''}` }, (W) => {
    const alto = W < 400 ? 104 : 132, arriba = 17, abajo = 4, y = (p) => arriba + ((TOPE - Math.max(PISO, Math.min(TOPE, p))) / (TOPE - PISO)) * (alto - arriba - abajo), paso = W / l.length, w = Math.min(14, paso * 0.68), cero = y(0), cien = y(100); let g = '';
    l.forEach((x, i) => {
      const p = x.adicional.pct, cumplio = x.estado === 'cumplio', a = i * paso + (paso - w) / 2, arr = Math.min(y(p), cero), h_ = Math.max(2, Math.abs(y(p) - cero)), fuera = p > TOPE || p < PISO, yc = p > 0 ? arr + 5 : arr + h_ - 6;
      g += `<g data-globo="${esc(`${corto(x.cliente.nombre)}, ${x.unidad === 'pesos' ? '' : `${enPlural(x.unidad)} `}al mes|Prometió adicional::${sola(x.adicional.prometido_mes, x.unidad)}|${p < 0 ? 'Compró de menos' : 'Compró adicional'}::${sola(Math.abs(x.adicional.comprado_mes), x.unidad)}|Llegó a::${porciento(p)}`)}" data-toca="${c.compu ? i : ''}" role="button" tabindex="-1" aria-label="${esc(`${x.cliente.nombre}, compró ${porciento(p)} de lo adicional que prometió`)}"><rect x="${n2(i * paso)}" y="0" width="${n2(paso)}" height="${alto}" fill="transparent"/><rect class="cara" x="${n2(a)}" y="${n2(arr)}" width="${n2(w)}" height="${n2(h_)}" rx="${n2(Math.min(2.5, w / 3))}" fill="var(${cumplio ? '--g-verde' : '--g-rojo'})"${i === marcada ? ' stroke="var(--tinta)" stroke-width="2.5" paint-order="stroke"' : ''}/>${fuera ? `<path d="M${n2(a - 1)} ${n2(yc + 2)}l${n2(w + 2)} -4" stroke="#fff" stroke-width="2"/>` : ''}</g>`;
    });
    g += `<line x1="0" x2="${W}" y1="${n2(cero)}" y2="${n2(cero)}" stroke="var(--sec)" stroke-width="1.2" pointer-events="none"/><line x1="0" x2="${W}" y1="${n2(cien)}" y2="${n2(cien)}" stroke="var(--tinta)" stroke-width="1.5" stroke-dasharray="4 3" pointer-events="none"/>`;
        g += '<g pointer-events="none">' + letra(W, cien - 5, 'Lo que prometieron', { ancla: 'end', color: 'var(--tinta)', peso: 600 });
    if (si) g += letra(0, 10, `${numero(si)} ${si === 1 ? 'cumplió' : 'cumplieron'}`, { peso: 700, color: 'var(--verde-hondo)' });
    if (no) g += letra(W, cien + 16, `${numero(no)} no ${no === 1 ? 'llegó' : 'llegaron'}`, { ancla: 'end', peso: 700, color: 'var(--rojo)' });
    if (menos) { const t = `${numero(menos)} ${menos === 1 ? 'compró' : 'compraron'} menos que antes`, x0 = (l.length - menos) * paso - 6; if (mide(t, 12, 600) < x0) g += letra(x0, cero + 15, t, { ancla: 'end', peso: 600, color: 'var(--rojo)' }); }
    return { alto, svg: `${g}</g>` };
  }, c.compu ? (i) => c.ve('descuento', l[i].id) : null);
}

/** Barras acostadas contra una raya. filas: [{ nombre, valor, texto, color }]. Aguanta valores para los dos lados. */
function acostadas({ filas, raya, alTocar, alto: paso = 30, ...o }) {
  const min = Math.min(0, ...filas.map((f) => f.valor), raya?.valor ?? 0), max = Math.max(0, ...filas.map((f) => f.valor), raya?.valor ?? 0);
  return figura(o, (W) => {
    const wn = Math.min(W * 0.46, Math.max(...filas.map((f) => mide(f.nombre, 13.5))) + 12), wv = Math.max(...filas.map((f) => mide(f.texto, 13.5, 600))) + 10, arriba = raya ? 20 : 2, X = (q) => wn + ((q - min) / (max - min || 1)) * (W - wn - wv), alto = arriba + filas.length * paso; let g = '';
    filas.forEach((f, i) => {
      const y = arriba + i * paso, a = Math.min(X(0), X(f.valor)), w = Math.max(2, Math.abs(X(f.valor) - X(0)));
      g += `<g${f.globo ? ` data-globo="${esc(f.globo)}"` : ''}${alTocar ? ` data-toca="${i}" role="button" tabindex="0" aria-label="${esc(`${f.nombre}, ${f.texto}`)}"` : ''}><rect class="fondo" x="-6" y="${y + 1}" width="${W + 12}" height="${paso - 2}" rx="8"/>${letra(0, y + paso / 2 + 4.5, recorta(f.nombre, wn - 8, 13.5), { tam: 13.5, color: 'var(--tinta)' })}<rect class="cara" x="${n2(a)}" y="${n2(y + paso / 2 - 6)}" width="${n2(w)}" height="12" rx="3" fill="${f.color}"/>${letra(W, y + paso / 2 + 4.5, f.texto, { tam: 13.5, peso: 600, ancla: 'end', color: f.tinta ?? 'var(--tinta)' })}</g>`;
    });
    if (min < 0) g += `<line x1="${n2(X(0))}" x2="${n2(X(0))}" y1="${arriba}" y2="${alto}" stroke="var(--g-eje)" stroke-width="1.5" pointer-events="none"/>`;
    if (raya) { const x = X(raya.valor), t = mide(raya.texto, 12, 600), al = Math.max(0, Math.min(W - t, x - t / 2)); g += `<g pointer-events="none"><line x1="${n2(x)}" x2="${n2(x)}" y1="${arriba - 3}" y2="${alto}" stroke="var(--tinta)" stroke-width="1.5" stroke-dasharray="4 3"/>${letra(al, 11, raya.texto, { peso: 600, color: 'var(--tinta)' })}</g>`; }
    return { alto, svg: g };
  }, alTocar);
}

/** Lo que dejaron antes y con el descuento, en los que cumplieron y en los que no: dos barras por grupo, en la misma escala. */
function antesYCon({ grupos }) {
  const max = Math.max(...grupos.flatMap((r) => [r.antes, r.con]), 1), dos = (r) => [['Antes', r.antes, 'var(--g-gris)', 'var(--sec)'], ['Con descuento', r.con, r.con >= r.antes ? 'var(--g-verde)' : 'var(--g-rojo)', r.con >= r.antes ? 'var(--verde-hondo)' : 'var(--rojo)']];
  return figura({ titulo: 'Lo que te dejaron, antes y con el descuento', sub: 'Los que ya terminaron, contra el mismo número de meses al ritmo de antes', dice: grupos.map((r) => `${r.nombre}: antes ${monto(r.antes)}, con el descuento ${monto(r.con)}`).join('. ') }, (W) => {
    const wn = mide('Con descuento', 13.5) + 12, wv = mide(monto(max), 13.5, 700) + 8, X = (q) => Math.max(2, (Math.max(0, q) / max) * (W - wn - wv)); let y = 0, g = '';
    for (const r of grupos) { g += letra(0, y + 14, `${r.nombre}: ${numero(r.casos)}`, { tam: 13.5, peso: 700, color: 'var(--tinta)' }); y += 22; for (const [n, q, color, tinta] of dos(r)) { g += `${letra(0, y + 14, n, { tam: 13.5 })}<rect class="cara" x="${n2(wn)}" y="${n2(y + 3)}" width="${n2(X(q))}" height="14" rx="3" fill="${color}"/>${letra(W, y + 14.5, monto(q), { tam: 13.5, peso: 600, ancla: 'end', color: tinta })}`; y += 24; } y += 12; }
    return { alto: y - 10, svg: g };
  });
}

/** Lo que compró cada mes: antes, con el descuento y después, contra lo que prometió. */
function comprasPorMes(e, c, x, T) {
  const { meses, dicho } = mesPorMes(e.base, x), no = x.estado === 'rechazada', u = medida(x), enPesos = u === 'pesos', a = T.al.get(x.id), sn = T.porNo.get(x.id), prom = (n) => (n > 1 ? `, promedio de ${mesesEnLetra(n)}` : ''); if (meses.length < 3 || !meses.some((m) => m.cantidad)) return null;
  const deAntes = volumenDeHoy(e.base, x.solicitud.cliente, x.solicitud.renglones[0].producto, mesDelDia(e.base, x.dia)), promete = meses.find((m) => m.prometido)?.prometido ?? null, ya = no ? sn?.antes ?? null : x.adicional?.ya_compraba ?? (enPesos ? facturadoAlMes(e.base, x.solicitud, mesDelDia(e.base, x.dia) - 1) : deAntes.promedio), F = (k) => meses.filter((m) => m.fase === k), cerrados = F('con').filter((m) => m.estado === 'cerrado').length;
  const fases = [ya !== null && { k: 'antes', nombre: `Antes${prom(no ? 3 : deAntes.meses.length)}`, valor: ya }, no ? sn && { k: 'con', nombre: 'Los tres meses que siguieron', valor: sn.despues } : F('con').length && { k: 'con', nombre: esPlazo(x) ? 'Con más días' : 'Con descuento', valor: cerrados ? x.promedio_mes : null }, !no && a?.meses > 0 && { k: 'despues', nombre: `Después${prom(a.meses)}`, valor: a.volumen }].filter(Boolean);
  const COLOR = { antes: 'var(--g-gris)', con: 'var(--azul)', despues: 'var(--g-claro)' }, nombre = (m) => mesDicho(c, m);
  return figura({
    titulo: enPesos ? 'Lo que compró cada mes' : `${mayuscula(enPlural(u))} que compró cada mes`, sub: enPesos ? `${mayuscula(x.solicitud.mide === 'todo' ? 'todo lo que compra' : cubre(x))}, sin IVA` : mayuscula(que(x.productos[0])),
    leyenda: [promete && { nombre: x.sigue_igual ? 'Quedó de seguir en' : 'Prometió', valor: sola(promete, u), forma: 'raya', color: 'var(--tinta)' }, ...fases.map((f) => ({ nombre: f.nombre, valor: f.valor === null ? x.estado === 'por_empezar' ? 'todavía no' : 'apenas empieza' : sola(f.valor, u), punteada: f.k === 'antes' && f.valor > 0, color: COLOR[f.k] })), no && sn && meses.at(-1).fase === 'despues' && { nombre: 'Lo que siguió', color: COLOR.despues }].filter(Boolean),
    dice: `${enPesos ? 'Lo' : mayuscula(enPlural(u))} que compró cada mes. ${meses.filter((m) => m.cantidad !== null).map((m) => `${nombre(m.mes)}, ${sola(m.cantidad, u)}`).join('; ')}.${promete ? ` Prometió ${sola(promete, u)} al mes.` : ''}`,
  }, (W) => {
    const alto = 160, arriba = no ? 20 : 8, piso = alto - 24, max = Math.max(promete ?? 0, ya ?? 0, ...meses.map((m) => m.cantidad ?? 0)) * 1.04 || 1, y = (q) => piso - (q / max) * (piso - arriba), paso = W / meses.length, w = Math.min(30, paso * 0.68), donde = new Map(meses.map((m, i) => [m.mes, i * paso])), salto = Math.ceil(27 / paso); let g = '';
    const banda = F('con'); if (banda.length && !no) g += `<rect x="${n2(donde.get(banda[0].mes))}" y="0" width="${n2(banda.length * paso)}" height="${piso + 20}" rx="9" fill="var(--azul-fondo)"/>`;
    meses.forEach((m, i) => {
      const cx = (i + 0.5) * paso, h_ = m.cantidad ? Math.max(2, piso - y(m.cantidad)) : 0, dato = [mayuscula(nombre(m.mes)), m.cantidad === null ? 'Todavía no llega' : `${m.estado === 'en_curso' ? 'Lleva' : 'Compró'}::${cant(m.cantidad, u)}`, m.prometido && `Prometió::${sola(m.prometido, u)}`].filter(Boolean).join('|');
      g += `<g data-globo="${esc(dato)}"><rect x="${n2(i * paso)}" y="0" width="${n2(paso)}" height="${piso}" fill="transparent"/>${h_ ? `<rect class="cara" x="${n2(cx - w / 2)}" y="${n2(piso - h_)}" width="${n2(w)}" height="${n2(h_)}" rx="${n2(Math.min(4, w / 4))}" fill="${COLOR[m.fase]}"${m.estado === 'en_curso' ? ' opacity=".5"' : ''}/>` : ''}</g>`;
      if ((meses.length - 1 - i) % salto === 0) { const t = delMes(c, m.mes).corto, medio = mide(t, 12) / 2 + 1; g += letra(n2(Math.max(medio, Math.min(W - medio, cx))), piso + 15, t, { ancla: 'middle', tam: 12, color: 'var(--ter)' }); }
    });
    g += `<g pointer-events="none"><line x1="0" x2="${W}" y1="${piso}" y2="${piso}" stroke="var(--g-eje)" stroke-width="1.2"/>`;
    if (ya) g += `<line x1="0" x2="${W}" y1="${n2(y(ya))}" y2="${n2(y(ya))}" stroke="var(--sec)" stroke-width="1.4" stroke-dasharray="3 3"/>`;
    if (promete && banda.length) { const a0 = donde.get(banda[0].mes) + 2, z = a0 + banda.length * paso - 4; g += `<line x1="${n2(a0)}" x2="${n2(z)}" y1="${n2(y(promete))}" y2="${n2(y(promete))}" stroke="#fff" stroke-width="5.5" stroke-linecap="round"/><line x1="${n2(a0)}" x2="${n2(z)}" y1="${n2(y(promete))}" y2="${n2(y(promete))}" stroke="var(--tinta)" stroke-width="2.4" stroke-linecap="round"/>`; }
    if (no && donde.has(dicho)) { const q = donde.get(dicho) + paso, t = 'Dijiste que no', wt = mide(t, 12, 600); g += `<line x1="${n2(q)}" x2="${n2(q)}" y1="14" y2="${piso}" stroke="var(--tinta)" stroke-width="1.5"/>${letra(Math.max(0, Math.min(W - wt, q - wt / 2)), 10, t, { peso: 600, color: 'var(--tinta)' })}`; }
    return { alto, svg: `${g}</g>` };
  });
}

/** El avance de la promesa, para un renglón de la tabla en computadora. La raya de en medio es lo que ya compraba: a la derecha compró más, hasta lo que prometió; a la izquierda, menos que antes. */
function micro(pct) {
  const t = document.createElement('template'), W = 84, C = W / 2, w = Math.max(pct ? 2.5 : 0, (Math.min(100, Math.abs(pct)) / 100) * C);
  t.innerHTML = `<svg class="v-micro" width="${W}" height="12" viewBox="0 0 ${W} 12" aria-hidden="true"><rect y="2" width="${W}" height="8" rx="4" fill="#DDE7F2"/>${w ? `<rect x="${n2(pct < 0 ? C - w : C)}" y="2" width="${n2(w)}" height="8" rx="2.5" fill="var(${pct >= 100 ? '--g-verde' : '--g-rojo'})"/>` : ''}<rect x="${C - 0.75}" width="1.5" height="12" fill="var(--sec)"/></svg>`;
  return t.content.firstChild;
}

/** Lo que lleva de todo lo que prometió. La raya es lo que ya tendría que llevar con los meses que cerraron. Nulo si todavía no compra nada. */
function avance(x) {
  const total = x.prometido_total, lleva = x.lleva_total, toca = x.meses_cerrados / x.meses.length; if (!(total > 0) || !(lleva > 0) || x.solicitud.renglones.length > 1) return null;
  const tono = x.ritmo?.va === 'atrasado' && !x.ya_llego ? 'cuidado' : lleva >= total ? 'bien' : 'azul';
  return crea('span.p-h-avance', { role: 'img', 'aria-label': `Lleva ${numero(lleva)} de ${piezas(total, x.productos[0].unidad)} que prometió en ${mesesEnLetra(x.meses.length)}` }, crea('i', { datos: { tono }, estilo: { width: `${n2(Math.min(100, (lleva / total) * 100))}%` } }), toca > 0 && crea('b', { estilo: { left: `${n2(toca * 100)}%` } }));
}
const llevaDe = (x) => `${numero(x.lleva_total)} de ${numero(x.prometido_total)}`;

const CSS = `
.v-opciones .p-op-mejor { display: inline-block; padding: 1px 8px; border-radius: 9px; background: var(--azul-fondo); color: var(--azul); font-size: 12px; font-weight: 600; vertical-align: 1px; }
.p-h-avance { position: relative; display: block; width: 100%; max-width: 150px; height: 8px; border-radius: 4px; background: #DDE7F2; } .p-h-avance i { display: block; height: 100%; min-width: 3px; border-radius: 4px; background: var(--g-azul, var(--azul)); } .p-h-avance i[data-tono=cuidado] { background: var(--g-ambar); } .p-h-avance i[data-tono=bien] { background: var(--g-verde); } .p-h-avance b { position: absolute; top: -2px; width: 1.5px; height: 12px; margin-left: -1px; background: var(--sec); }
.p-h-lleva { display: flex; align-items: center; gap: 8px; margin-top: 5px; font-size: var(--t1); white-space: nowrap; } .p-h-lleva .p-h-avance { flex: 1 1 60px; max-width: 110px; }
.p-h-tira .v-graf-cab { margin-bottom: 6px; } .p-h-tira .v-lienzo { touch-action: pan-y; } .p-h-tira .v-graf-cab p { font-size: var(--t1); } .p-h-tira .v-graf-cab h2 { font-size: var(--t2); font-weight: 600; letter-spacing: -.01em; }
.p-h-varios > .v-llave { padding-block: 9px; } .p-h-varios > .v-llave + .v-llave { border-top: 1px solid var(--raya); } .p-h-total { position: sticky; top: 0; z-index: 2; padding-block: 12px !important; box-shadow: 0 -12px 0 #EFF6FD, 0 3px 10px rgb(28 78 130 / .13) !important; } .p-h-total .v-suma { border-top: 0; padding: 0; align-items: center; } .p-h-total .v-suma > :last-child { white-space: nowrap; }
.p-h-monto small { display: inline !important; margin-left: 3px; } @container lista (min-width: 620px) { .p-h-monto small { display: none !important; } } .v-leyenda i.p-h-puntos { width: 16px; height: 0; border-radius: 0; background: none; border-top: 2px dashed var(--sec); }
.v-leyenda b { font-weight: 600; color: var(--tinta); }
.p-h-marcas .v-sim { width: 17px; height: 17px; } .p-h-fila { display: flex; flex-wrap: wrap; align-items: center; gap: 3px 10px; margin-top: 3px; }
.p-h-grupo { margin: 18px 0 2px !important; padding-top: 12px; border-top: 1.5px solid var(--raya); font-weight: 700; font-size: var(--t3); } .p-h-grupo small { display: block; font-weight: 400; font-size: var(--t2); color: var(--sec); }
.p-h-otros { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 2px 14px; margin-top: 4px; padding-top: 12px; border-top: 1px solid var(--raya); } .p-h-otros p { flex: 1 1 230px; color: var(--sec); font-size: var(--t2); margin: 0; }
@media (min-width: 1000px) { .v-frase:has(.p-h-tira) > .v-frase-lado { grid-column: 2; grid-row: 1 / span 2; } .v-frase:has(.p-h-tira) > .v-frase-texto { align-self: end; } .v-frase:has(.p-h-tira) > .v-frase-acciones { align-self: start; } }
.p-h-dos { display: flex; flex-wrap: wrap; gap: 4px 18px; margin-top: 10px; } .p-h-dos > * { min-height: 44px; } .p-h-lista .v-ver-mas + .v-suma { border-top: 0; }
@media (max-width: 999px) { .p-h-lista.v-lista .v-renglon { padding-block: 8px; } .p-h-lista > .v-panel-cab .v-enlace { min-height: 24px; } .v-frase:has(.p-h-tira) { padding-bottom: 8px; } .v-frase:has(.p-h-tira) .v-frase-lado { margin-top: 8px; } }
`;
function ponMisEstilos() { if (!document.getElementById('estilos-precios-historial')) document.head.append(crea('style', { id: 'estilos-precios-historial' }, CSS)); }

// ================================================================== la pantalla
const FILTROS = [{ id: 'renegociar', nombre: 'Para renegociar' }, { id: 'en_curso', nombre: 'En curso' }, { id: 'cumplieron', nombre: 'Cumplieron' }, { id: 'no_cumplieron', nombre: 'No cumplieron' }, { id: 'rechazadas', nombre: 'Rechazadas' }, { id: 'todos', nombre: 'Todos' }];

/** El filtro que toca: el de la dirección al llegar, y después el que la persona escoja. */
function filtroVivo(c, T) {
  const m = c.mem.historial ??= {}, vale = FILTROS.some((f) => f.id === c.ruta.id);
  if (m.ruta !== c.ruta) { m.ruta = c.ruta; m.filtro = vale ? c.ruta.id : m.filtro ?? (T.pendientes.length ? 'renegociar' : 'todos'); if (vale) m.elegida = null; }
  return m;
}

/** Lo que hay que saber en dos o tres oraciones: lo que se pidió y no ha salido en las facturas, y lo que falta por decidir. Pedirlo no es haberlo regresado. */
function enQueVa(e, c, T) {
  const { reclamos: R, pedidos: P, sinCompra: S, regresar, dejar } = T, a = (l) => (l.length === 1 ? `regresarle el precio a ${corto(l[0].cliente.nombre)}` : `regresar ${cuantosPrecios(l.length)}`), te = (l, que_) => (alMesDe(l) ? ` ${que_ ?? ''}te ${l.length === 1 ? 'cuesta' : 'cuestan'} ${monto(alMesDe(l))} al mes.` : ''), ya = R.length + P.length + S.length > 0, cobras = siLosRegresas(e.base, regresar).igual;
  return [R.length > 0 && `Pediste ${a(R)} y en las facturas ${R.length === 1 ? 'sigue' : 'siguen'} con el descuento.${te(R).replace(' te', ' Te')}`,
    T.otrosNoSalen.length > 0 && `A ${nombres(T.otrosNoSalen)} le${T.otrosNoSalen.length === 1 ? '' : 's'} ofreciste otro trato y le${T.otrosNoSalen.length === 1 ? '' : 's'} siguen dando el descuento en todo lo que compra${T.otrosNoSalen.length === 1 ? '' : 'n'} de ese producto.`,
    P.length > 0 && `${R.length ? 'También pediste' : 'Pediste'} ${a(P)} desde ${elMes(c, e.base.mesHoy + 1)}.${alMesDe(P) ? ` Mientras facturación no ${P.length === 1 ? 'lo cambie, te sigue' : 'los cambie, te siguen'} costando ${monto(alMesDe(P))} al mes.` : ''}`,
    S.length > 0 && !(R.length && P.length) && (R.length || P.length ? `${S.length === 1 ? 'Otro no ha' : `Otros ${enLetra(S.length)} no han`} comprado desde que lo pediste.` : `Pediste ${a(S)} y no ${S.length === 1 ? 'ha' : 'han'} comprado desde entonces.`),
    T.avisar.length > 0 && `Ya se decidió quitarle${T.avisar.length === 1 ? ` el descuento a ${corto(T.avisar[0].cliente.nombre)}` : `s el descuento a ${enLetra(T.avisar.length, 'uno')} clientes`} y falta avisarle${T.avisar.length === 1 ? '' : 's'}.`,
    regresar.length > 0 && `${ya ? 'También te' : 'Te'} conviene ${a(regresar)}${cobras ? `: si ${regresar.length === 1 ? 'sigue' : 'siguen'} comprando igual, cobras ${monto(cobras)} más al mes` : ''}.`,
    dejar.length > 0 && !ya && `A ${nombres(dejar)} te conviene ${dejar.length === 1 ? 'dejarle el suyo' : 'dejarles el suyo'}.`,
    !ya && !regresar.length && !dejar.length && !T.porDecidir.length && T.h.no_cumplieron > 0 && 'No falta decidir qué hacer con ninguno de ellos.'].filter(Boolean).join(' ');
}
/** La cuenta de lo que sigue costando: los que ya se pidieron y no han salido, y los que conviene regresar. */
function cuentaDeHoy(e, c, T) {
  const l = [...T.reclamos, ...T.pedidos, ...T.regresar], k = siLosRegresas(e.base, l), alMinimo = l.filter((x) => T.al.get(x.id)?.puesto && x.sigue.por_producto.some((y) => y.al_minimo)); if (!k.casos) return null;
  const quietos = l.filter((x) => !T.al.get(x.id)?.puesto), otros = [...T.dejar.map((x) => `A ${corto(x.cliente.nombre)} conviene dejárselo: te cuesta ${monto(T.al.get(x.id).cuesta)} al mes y lo adicional que compra te deja ${monto(T.al.get(x.id).trae)}.`), alMinimo.length > 0 && `A ${nombres(alMinimo)} le${alMinimo.length === 1 ? '' : 's'} toca tu mínimo, porque su precio de antes ya quedó abajo. Por eso cobrarías más de lo que hoy te ${l.length === 1 ? 'cuesta' : 'cuestan'}.`, quietos.length > 0 && `${nombres(quietos)} no ${quietos.length === 1 ? 'ha' : 'han'} vuelto a comprar, así que hoy no te ${quietos.length === 1 ? 'cuesta' : 'cuestan'}.`, `Desde que terminaron sus descuentos ya costaron ${monto(suma(l, (x) => x.sigue?.desde_que_termino ?? 0))}.`];
  return enCuenta(k.cuenta, c, { despues: k.trae ? [{ nombre: 'Menos lo que te deja lo adicional que compran', valor: -k.trae }, { nombre: 'Si vuelven a comprar lo de antes', valor: k.vuelven }] : undefined, nota: otros.filter(Boolean).join(' ') });
}

export function historia(e, c) {
  ponMisEstilos();
  const T = deTodo(e, c), { h } = T; if (!h.lista.length) return [v.frase({ titulo: 'Todavía no autorizas ningún descuento.' }), v.panel({}, v.vacio({ icono: 'historial', titulo: 'Aquí se va a ver si cumplen', texto: 'Cuando contestes una solicitud, aquí verás mes a mes si el cliente compra lo que prometió.' }))];
  const m = filtroVivo(c, T), caja = crea('div'), pon = () => v.pinta(caja, laLista(e, c, T, m, pon)), elegida = c.compu ? elegidaDe(e, T, m) : null;
  caja.append(laLista(e, c, T, m, pon));
  return [
    v.frase({ titulo: h.revisados > 1 && h.no_cumplieron ? `En ${numero(h.no_cumplieron)} de ${numero(h.revisados)} descuentos, el cliente no compró lo que prometió.` : h.frase, texto: enQueVa(e, c, T), lado: tiraDeCumplimiento(e, c, h, elegida),
      acciones: T.regresar.length + T.dejar.length + T.cumplieron.length > 1 ? [v.boton({ texto: 'Regresar varios precios', icono: 'regreso', tipo: 'claro', foco: 'regresa-varios', alTocar: () => regresaVarios(e, c, T) })] : null, cuenta: cuentaDeHoy(e, c, T) }),
    v.rejilla('lista-ficha', crea('div.v-pila', null, caja, loDecidido(e, c, T)), elegida && v.soloCompu(fichaDe(elegida, e, c, 'lado', T))),
    v.rejilla('mitades', crea('div.v-pila', null, cuandoDijisteQueNo(e, c, T), loQueDejaron(e, c, h)), porCadaVendedor(e, c)),
  ];
}

/** Los renglones de un filtro, en el orden en que conviene verlos. */
function enOrden(e, T, filtro) {
  const con = (...s) => T.h.lista.filter((x) => s.includes(x.estado)), cuesta = (x) => T.al.get(x.id)?.cuesta ?? 0;
  if (filtro === 'renegociar') return T.pendientes;
  if (filtro === 'en_curso') return con('en_curso', 'por_empezar').sort((a, z) => pesoDe(a) - pesoDe(z) || (a.vigencia?.hasta ?? 99) - (z.vigencia?.hasta ?? 99));
  return filtro === 'cumplieron' ? con('cumplio').sort((a, z) => T.cumplieron.includes(z) - T.cumplieron.includes(a) || cuesta(z) - cuesta(a)) : filtro === 'no_cumplieron' ? con('no_cumplio') : filtro === 'rechazadas' ? con('rechazada').sort((a, z) => (T.porNo.get(a.id)?.cambio_pct ?? 1e6) - (T.porNo.get(z.id)?.cambio_pct ?? 1e6)) : T.h.lista;
}
const pesoDe = (x) => (x.ritmo?.va === 'atrasado' && !x.ya_llego ? 0 : x.estado === 'en_curso' ? 1 : x.falta ? 2 : 3);
const elegidaDe = (e, T, m) => { const l = enOrden(e, T, m.filtro); return l.find((x) => x.id === m.elegida) ?? l[0] ?? T.h.lista[0]; };

function laLista(e, c, T, m, pon) {
  let q = null, solo = false;
  const vivos = enOrden(e, T, m.filtro), van = new Set(vivos.map((x) => x.id)), elegida = c.compu ? elegidaDe(e, T, m) : null, reneg = m.filtro === 'renegociar', G = Object.fromEntries(FILTROS.map((f) => [f.id, new Set(enOrden(e, T, f.id).map((x) => x.id))]));
  const primera = !c.compu && reneg ? vivos[0]?.id : null, filas = [...vivos, ...T.h.lista.filter((x) => !van.has(x.id))].map((x) => ({ ...fila(x, e, c, T, { reneg, filtro: m.filtro, fuerte: x.id === primera }), grupos: FILTROS.filter((f) => f.id !== 'todos' && G[f.id].has(x.id)).map((f) => f.id).join(' '), elegido: x.id === elegida?.id,
    ...(c.compu ? { alTocar: () => { m.elegida = x.id; c.pinta(); } } : { href: c.liga('descuento', x.id) }) }));
  const repinta = () => { if (c.compu) c.pinta(); else pon(); requestAnimationFrame(() => { const b = document.querySelector('.p-h-lista .v-filtros [aria-pressed=true]'); b?.focus({ preventScroll: true }); aLaVista(b); }); };
  const nodo = v.lista({
    clase: 'p-h-lista', titulo: 'Lo que has autorizado y rechazado', sub: c.compu ? queEs(T, m.filtro) : null,
    lado: c.compu ? null : v.enlace({ texto: m.busca ? 'Cerrar' : 'Buscar', icono: m.busca ? 'cierra' : 'lupa', alTocar: () => { m.busca = !m.busca; if (!m.busca) m.q = m.fijo = ''; pon(); if (m.busca) document.querySelector('.p-h-lista input[type=search]')?.focus(); } }),
    buscar: c.compu || m.busca ? 'Cliente o producto' : null, filtros: FILTROS, filtro: m.filtro, alFiltrar: (id) => { if (solo) return; m.fijo = q?.value; m.filtro = id; m.elegida = null; if (c.ruta.id) history.replaceState(null, '', c.liga('historial')); repinta(); },
    columnas: m.filtro === 'rechazadas' ? { nombre: 'Cliente', monto: 'Cambió su compra' } : { nombre: 'Cliente', micro: m.filtro === 'en_curso' ? 'De todo lo prometido' : 'Del aumento prometido', monto: reneg || m.filtro === 'cumplieron' ? 'Cuesta al mes' : m.filtro === 'en_curso' ? 'Ha costado' : 'Costó' }, filas, limite: seVen(vivos, 10), total: reneg && T.siguen.casos > 1 ? { nombre: 'Lo que cuestan al mes', valor: monto(alMesDe(vivos)) } : m.filtro === 'cumplieron' && T.cumplieron.length > 1 ? { nombre: 'Lo que cuestan al mes', valor: monto(alMesDe(T.cumplieron)) } : null,
    vacio: { renegociar: { icono: 'si', titulo: 'No hay nada que renegociar', texto: 'Cuando un descuento termine y el cliente no haya comprado lo que prometió, va a salir aquí.' }, en_curso: { icono: 'historial', titulo: 'No hay descuentos en curso', texto: 'Los que autorices en Solicitudes aparecerán aquí a partir del mes siguiente.' } }[m.filtro] ?? { icono: 'historial', titulo: 'Todavía no hay descuentos en esta vista' },
  });
  // Los que sí cumplieron también siguen con un descuento que ya terminó: no son para reclamar, pero hay que decidirlos
  const n = T.cumplieron.length; if (reneg && n) nodo.append(crea('div.p-h-otros', null, crea('p', null, `${n === 1 ? `${corto(T.cumplieron[0].cliente.nombre)} sí cumplió, pero su descuento ya terminó y sigue` : `Otros ${enLetra(n)} clientes sí cumplieron, pero su descuento ya terminó y siguen`} con el precio bajo. Te ${n === 1 ? 'cuesta' : 'cuestan'} ${monto(alMesDe(T.cumplieron))} al mes: ${n === 1 ? 'renuévaselo o regrésale el precio' : 'renuévaselos o regrésales el precio'}.`), v.enlace({ texto: n === 1 ? 'Verlo' : `Ver los ${enLetra(n)}`, punta: true, alTocar: () => { m.filtro = 'cumplieron'; m.elegida = null; if (c.ruta.id) history.replaceState(null, '', c.liga('historial')); repinta(); } })));
  // Quien busca un nombre lo quiere encontrar, esté en el grupo que esté: al escribir se busca en todos y al borrar regresa su filtro. Si después toca otro filtro, se respeta
  q = nodo.querySelector('input[type=search]');
  if (q) {
    const de = (id) => nodo.querySelector(`.v-filtros [data-filtro="${id}"]`), pies = [nodo.querySelector('.v-suma'), nodo.querySelector('.p-h-otros')].filter(Boolean), sub = c.compu ? nodo.querySelector('.v-panel-cab p') : null;
    q.addEventListener('input', () => { const hay = !!q.value.trim(), b = de(hay && q.value !== m.fijo ? 'todos' : m.filtro); m.q = q.value; if (!hay) m.fijo = null; for (const n of pies) n.style.display = hay ? 'none' : ''; if (b && b.getAttribute('aria-pressed') !== 'true') { solo = true; b.click(); solo = false; aLaVista(b); } if (sub) sub.textContent = queEs(T, b?.dataset.filtro ?? m.filtro); });
    if (m.q) { q.value = m.q; q.dispatchEvent(new Event('input')); }
  }
  requestAnimationFrame(() => aLaVista(nodo.querySelector('.v-filtros [aria-pressed=true]')));
  return nodo;
}
/** En celular los filtros se deslizan: el que está puesto siempre se ve. */
const aLaVista = (b) => { const p = b?.parentNode; if (p && p.scrollWidth > p.clientWidth) p.scrollLeft = b.offsetLeft - p.offsetLeft - 16; };

/** Cuántos renglones se ven de entrada: si solo falta uno, sale con los demás. */
const seVen = (l, n) => (l.length === n + 1 ? n + 1 : n);

/** Qué hay en cada filtro, en una oración. */
function queEs(T, filtro) {
  const { h } = T, n = T.cumplieron.length, atras = h.lista.filter((x) => pesoDe(x) === 0).length, faltan = h.lista.filter((x) => x.estado === 'por_empezar').length;
  return { renegociar: T.reclamos.length ? 'No cumplieron: faltan por decidir, o pediste regresar el precio y no ha salido en la factura' : T.avisar.length ? `No compraron lo que prometieron. ${T.porDecidir.length > T.avisar.length ? `Falta que decidas ${numero(T.porDecidir.length - T.avisar.length)}. A otros ${numero(T.avisar.length)}` : `A ${numero(T.avisar.length)}`} ya se decidió quitarle${T.avisar.length === 1 ? '' : 's'} el descuento y falta avisarle${T.avisar.length === 1 ? '' : 's'}` : 'Su descuento ya terminó, no compraron lo que prometieron y falta que decidas', en_curso: `${atras ? `${mayuscula(enLetra(atras, 'uno'))} ${atras === 1 ? 'va atrasado' : 'van atrasados'}` : h.en_curso ? 'Ninguno va atrasado' : 'Los que todavía no terminan'}${faltan ? ` y ${enLetra(faltan, 'uno')} no ${faltan === 1 ? 'ha' : 'han'} empezado` : ''}`,
    cumplieron: n ? `${n === h.cumplieron ? (n === 1 ? 'Sigue' : 'Todos siguen') : `${mayuscula(enLetra(n, 'uno'))} ${n === 1 ? 'sigue' : 'siguen'}`} con el precio bajo, aunque su descuento ya terminó` : 'Compraron lo que prometieron', no_cumplieron: `Mientras duraron costaron ${monto(h.costo_de_los_que_no_cumplieron)}`, rechazadas: 'Las solicitudes que rechazaste y lo que compró cada cliente después', todos: 'De lo más reciente a lo más antiguo' }[filtro];
}

function fila(x, e, c, T, { reneg, filtro, fuerte }) {
  const { motivo, contexto, boton } = comoVa(x, e, c, T), a = T.al.get(x.id), pone = (t, que_) => (c.compu ? t : que_ ? crea('span.p-h-monto', null, que_.antes && crea('small', null, `${que_.antes} `), t, que_.luego && crea('small', null, que_.luego)) : t);
  // En computadora la columna dice qué cifra es: la que no es de esas no se pone
  const mes = reneg || filtro === 'cumplieron', alMes = mes && a, sn = x.estado === 'rechazada' ? T.porNo.get(x.id) : null, otra = c.compu && (filtro === 'rechazadas' ? !sn : sn || (mes && !a)), vivo = x.estado === 'en_curso', barra = vivo ? avance(x) : null, cuanto = otra ? '' : sn ? conSignoPct(sn.cambio_pct) : alMes ? (a.puesto && T.porDecidir.concat(T.reclamos, T.pedidos, T.cumplieron).includes(x) ? pone(monto(a.cuesta), { luego: 'al mes' }) : reneg ? pone('$0', { luego: 'al mes' }) : '') : x.costo ? pone(monto(x.costo), { antes: x.estado === 'en_curso' ? 'te ha costado' : 'costó' }) : '';
  const que_ = c.compu ? [mayuscula(cubre(x)), contexto].filter(Boolean).join('. ') : barra ? [contexto, crea('span.p-h-lleva', null, barra, llevaDe(x))] : contexto;
  return { id: x.id, nombre: c.compu ? x.cliente.nombre : corto(x.cliente.nombre), monto: cuanto, motivo, contexto: que_, busca: `${x.cliente.nombre} ${x.productos.map((y) => y.nombre).join(' ')} ${x.vendedor.nombre}`,
    micro: vivo ? (c.compu && filtro === 'en_curso' ? barra : null) : x.adicional && x.estado !== 'rechazada' && filtro !== 'en_curso' ? micro(x.adicional.pct) : null, microNota: vivo ? (barra ? llevaDe(x) : null) : x.adicional ? (x.adicional.pct < 0 ? 'Compró menos' : porciento(x.adicional.pct)) : null, ...(boton ? { boton: { ...boton, fuerte: fuerte && boton.fuerte !== false } } : { punta: true }) };
}

const conSignoPct = (k) => `${k > 0 ? '+' : ''}${porciento(k)}`;

/** «67,851 piezas en tres meses»: desde dónde vale el otro trato, en un renglón. */
const enCortoTope = (d, u) => `${piezas(d.desde_volumen * d.meses, u)} en ${mesesEnLetra(d.meses)}`;
/** De un descuento en varios productos, en cuántos no han regresado los precios. */
const siguenMal = (d) => { const n = d.productos.filter((y) => !y.regreso).length; return `${n === 1 ? 'Un producto sigue' : `${mayuscula(enLetra(n, 'un'))} productos siguen`} con el descuento`; };
/** En qué va un descuento, en tres palabras y una línea corta, y el botón que le toca. */
function comoVa(x, e, c, T) {
  const d = decidido(e, c, x), a = T.al.get(x.id), u = medida(x), V = esVarios(x), decide = { texto: 'Decidir', alTocar: () => renegocia(e, c, x) }, promesa = () => `${x.sigue_igual ? 'Quedó de seguir en' : 'Prometió'} ${cant(x.meses[0].prometido, u)} al mes`;
  if (d?.estado === 'no_regresa') return { motivo: { texto: 'Sigue con el descuento', tono: 'mal' }, contexto: V ? siguenMal(d) : `Le cobraron ${pesos(d.precio)}, le tocan ${pesos(d.deberia)}`, boton: { texto: 'Insistir', alTocar: () => insiste(e, c, [[x, d]]) } };
  if (d?.estado === 'regreso') return { motivo: { texto: 'Ya regresó', tono: 'bien' }, contexto: V ? `Ya tiene ${precios(e.base, x).con_regresa}` : `Ya paga ${pesos(d.precio)}` };
  if (d?.estado === 'pedido') return { motivo: { texto: 'Pediste regresar el precio', tono: 'azul' }, contexto: `Desde ${elMes(c, d.desde)}` };
  if (d?.estado === 'sin_compra') return { motivo: { texto: 'Pediste regresar el precio', tono: 'azul' }, contexto: `No ha comprado desde ${elMes(c, d.desde)}` };
  if (d?.estado === 'espera_trato') return { motivo: { texto: 'Esperas su respuesta', tono: 'cuidado', icono: 'reloj' }, contexto: `Le ofreciste el descuento solo en lo que pase de ${enCortoTope(d, u)}` };
  if (d?.estado === 'renovado') return { motivo: { texto: `Renovado hasta ${elMes(c, d.hasta)}`, tono: 'azul', icono: 'si' }, contexto: d.compra === null ? `Prometió ${cant(d.promete, u)} al mes` : d.compra ? `Compra ${cant(d.compra, u)} al mes, de ${sola(d.promete, u)} que prometió` : `No ha comprado desde ${elMes(c, d.desde)}` };
  if (d?.estado === 'otro_no_sale') return { motivo: { texto: 'Sigue con el descuento en todo', tono: 'mal' }, contexto: `Le cobraron ${pesos(d.sale)}, le tocaban ${pesos(d.debia)} en promedio`, boton: { texto: 'Insistir', alTocar: () => insisteTrato(e, c, x, d) } };
  if (d?.estado === 'otro_trato') return { motivo: { texto: `Otro trato hasta ${elMes(c, d.hasta)}`, tono: 'azul', icono: 'si' }, contexto: d.compra ? `Compra ${piezas(d.compra, u)} al mes. Antes del descuento, ${numero(d.desde_volumen)}` : `Descuento solo en lo que pase de ${enCortoTope(d, u)}` };
  if (d) return { motivo: { texto: 'Se queda con ese precio', tono: 'azul', icono: 'si' }, contexto: subio(x) };
  if (porAvisar(x) && T.avisar.includes(x)) return { motivo: { texto: 'Falta avisarle', tono: 'cuidado' }, contexto: 'Ya se decidió quitarlo', boton: { texto: 'Avisar', alTocar: () => renegocia(e, c, x, 'regresa') } };
  if (x.estado === 'no_cumplio') return { motivo: a?.puesto && a.conviene === 'se_queda' ? { texto: 'Te conviene dejarlo', tono: 'azul', icono: 'si' } : { texto: 'No cumplió', tono: 'mal' }, contexto: a && !a.puesto && !x.sigue.ya_regreso ? 'No ha vuelto a comprar' : subio(x), boton: T.porDecidir.some((y) => y.id === x.id) ? decide : null };
  if (x.estado === 'cumplio') return { motivo: { texto: 'Cumplió', tono: 'bien' }, contexto: subio(x), boton: T.cumplieron.includes(x) ? { ...decide, fuerte: false } : null };
  if (x.estado === 'por_empezar') {
    const en = porQuedar(x); if (en) return { motivo: { texto: en === 'firma' ? 'Falta la firma' : 'Esperas su respuesta', tono: 'cuidado', icono: 'reloj' }, contexto: `${en === 'firma' ? 'Mandaste a firmar' : 'Le ofreciste'} ${loDado(x, precios(e.base, x))}` };
    const m = x.mientras, mal = m && (m.bajo || (m.debia !== null && m.debe > m.debia));
    return { motivo: { texto: 'Por empezar', tono: x.falta ? 'cuidado' : 'azul', icono: 'calendario' }, contexto: m?.bajo ? (m.detenido?.hasta === null ? 'Su pedido está detenido por falta de pago' : m.detenido ? `Su pedido estuvo detenido en ${elMes(c, m.mes)}` : m.compro > 0 ? `En ${elMes(c, m.mes)} compró ${cant(m.compro, u)}, antes ${sola(m.antes, u)}` : `No compró nada en ${elMes(c, m.mes)}`) : x.falta ? `Falta ${x.falta}` : x.vigencia ? `${x.se_puso_al_corriente !== null ? 'Se puso al corriente. ' : ''}Empieza en ${elMes(c, x.vigencia.desde)}` : '', boton: mal ? { texto: 'Avisar', fuerte: false, alTocar: () => recuerda(e, c, x) } : null };
  }
  if (x.estado === 'rechazada') { const s = T.porNo.get(x.id); return { motivo: { texto: laDijiste(x) ? 'Dijiste que no' : 'Se le dijo que no', tono: 'gris', icono: 'no' }, contexto: s ? (s.antes === s.despues ? `Compra lo mismo, ${cant(s.antes, s.unidad)} al mes` : `Compraba ${cant(s.antes, s.unidad)} al mes y después ${sola(s.despues, s.unidad)}`) : `Fue ${c.reloj.cuando(x.dia_decision)}, falta ver` }; }
  if (x.estado === 'en_curso') {
    if (x.ya_llego && !x.sigue_igual) return { motivo: { texto: 'Ya compró lo prometido', tono: 'bien' }, contexto: x.adicional ? subio(x) : `Termina en ${elMes(c, x.vigencia.hasta)}` };
    if (!x.ritmo && (!x.prometido_total || x.solicitud.medido)) return { motivo: { texto: 'En curso', tono: 'gris' }, contexto: x.prometido_total ? `Lleva ${cant(x.comprado, u)} de ${sola(x.prometido_total, u)} que prometió` : `Se dio sin pedir volumen. Termina en ${elMes(c, x.vigencia.hasta)}` };
    if (!x.ritmo) return { motivo: { texto: 'Apenas empieza', tono: 'gris' }, contexto: promesa() };
    return x.ritmo.va === 'bien' ? { motivo: { texto: 'Va bien', tono: 'bien' }, contexto: x.sigue_igual ? `Quedó de seguir en ${cant(x.meses[0].prometido, u)} al mes. Va en ${sola(x.ritmo.compra_al_mes, u)}` : `Compra ${cant(x.ritmo.compra_al_mes, u)} al mes, de ${sola(x.meses[0].prometido, u)} que prometió` } : { motivo: { texto: yaNoLlega(x) ? 'Ya no va a llegar' : 'Va atrasado', tono: 'cuidado' }, contexto: `Compra ${cant(x.ritmo.compra_al_mes, u)} al mes y necesita ${sola(x.ritmo.falta_al_mes, u)}`, boton: { texto: 'Avisar', fuerte: false, alTocar: () => avisa(e, c, x) } };
  }
  return x.estado === 'en_duda' ? { motivo: { texto: 'No está claro si cumplió', tono: 'cuidado' }, contexto: x.texto } : { motivo: { texto: 'Sin volumen a cambio', tono: 'gris' }, contexto: '' };
}

/** «de $877.68 a $954 por rollo», o «de 24% a 10% de descuento». */
const deAcuerdo = (p) => (!p.varios ? `de ${pesos(p.paga)} a ${pesos(p.regresa)} por ${p.unidad}` : p.regresa_pct === null ? 'del descuento de ahora al que tenía antes en cada producto' : p.dado_pct === null ? `del descuento de ahora ${aLo(p.con_regresa)}` : p.regresa_pct ? `de ${porciento(p.dado_pct)} a ${porciento(p.regresa_pct)} de descuento` : `de ${porciento(p.dado_pct)} de descuento a precio de lista`);
/** Lo que ya se decidió, separado por lo que dicen las facturas: pedir que regrese un precio no es haberlo regresado. */
function loDecidido(e, c, T) {
  if (!T.marcadas.length) return null;
  const D = new Map(T.marcadas.map(([x, d]) => [x.id, d])), cuesta = (l) => alMesDe(l), grupo = (titulo, l, sub, di, conMonto, extra) => l.length > 0 && [crea('p.p-h-grupo', null, `${titulo}: ${numero(l.length)}`, sub && crea('small', null, sub)), v.lista({ suelta: true, compacta: true, limite: seVen(l, 4), filas: l.map((x) => ({ id: `d${x.id}`, nombre: corto(x.cliente.nombre), contexto: di(x, D.get(x.id), x.productos[0].unidad), monto: conMonto && T.al.get(x.id)?.puesto ? (c.compu ? monto(T.al.get(x.id).cuesta) : crea('span.p-h-monto', null, monto(T.al.get(x.id).cuesta), crea('small', null, 'al mes'))) : '', punta: true, href: c.liga('descuento', x.id) })) }), extra];
  return v.panel({ titulo: 'Lo que ya decidiste', clase: 'p-h-decidido' }, [
    grupo('Siguen con descuento en sus facturas', T.reclamos, `${T.reclamos.length === 1 ? 'Te cuesta' : 'Te cuestan'} ${monto(cuesta(T.reclamos))} al mes`, (x, d, u) => (esVarios(x) ? `En ${cubre(x)}. ${siguenMal(d)}` : `Le cobraron ${pesos(d.precio)} por ${u}, le tocan ${pesos(d.deberia)}`), true, T.reclamos.length > 1 && v.boton({ texto: 'Volver a pedirlos', icono: 'mensaje', tipo: 'claro', alTocar: () => insiste(e, c, T.reclamos.map((x) => [x, D.get(x.id)])) })),
    grupo('Esperas su respuesta', T.esperan, `Le${T.esperan.length === 1 ? '' : 's'} ofreciste otro trato. Mientras, te ${T.esperan.length === 1 ? 'sigue' : 'siguen'} costando ${monto(cuesta(T.esperan))} al mes`, (x, d, u) => `Descuento solo en lo que pase de ${enCortoTope(d, u)}`),
    T.sinCompra.length > 0 && grupo(`Todavía no compran desde ${elMes(c, D.get(T.sinCompra[0].id).desde)}`, T.sinCompra, 'Su próxima factura ya tiene que salir con el otro precio', (x, d, u) => (esVarios(x) ? `Le toca ${precios(e.base, x).con_regresa}` : `Le tocan ${pesos(precios(e.base, x).regresa)} por ${u}`)),
    grupo(`Empiezan en ${elMes(c, e.base.mesHoy + 1)}`, T.pedidos, cuesta(T.pedidos) ? `Mientras, ${T.pedidos.length === 1 ? 'te sigue costando' : 'te siguen costando'} ${monto(cuesta(T.pedidos))} al mes` : null, (x) => mayuscula(deAcuerdo(precios(e.base, x))), true),
    grupo('Siguen con el descuento en todo lo que compran', T.otrosNoSalen, `${T.otrosNoSalen.length === 1 ? 'Aceptó' : 'Aceptaron'} otro trato y no ha salido en sus facturas`, (x, d) => `Le cobraron ${pesos(d.sale)}, le tocaban ${pesos(d.debia)} en promedio`),
    grupo('Con otro trato', T.otros, null, (x, d, u) => `Hasta ${elMes(c, d.hasta)}, descuento solo en lo que pase de ${enCortoTope(d, u)}${d.compra ? `. Compra ${numero(d.compra)} al mes` : ''}`),
    grupo('Ya regresaron', T.regresaron, null, (x, d, u) => (esVarios(x) ? `Tiene ${precios(e.base, x).con_regresa}` : `Paga ${pesos(d.precio)} por ${u}`)),
    grupo('Renovados', T.renovados, null, (x, d) => `Hasta ${elMes(c, d.hasta)}. Prometió ${cant(d.promete, medida(x))} al mes${d.compra === null ? '' : ` y ${d.compra ? `compra ${sola(d.compra, medida(x))}` : `no ha comprado desde ${elMes(c, d.desde)}`}`}`),
    grupo('Se quedan con el precio de hoy', T.quedan, null, (x) => { const p = precios(e.base, x); return `${p.varios ? 'Sigue con' : 'Paga'} ${p.con_paga}`; }),
  ].flat().filter(Boolean));
}

// ------------------------------------------------------------------ lo que enseñan todos juntos
function cuandoDijisteQueNo(e, c, { no }) {
  if (!no.casos) return null;
  const l = [...no.lista].sort((a, z) => z.cambio_pct - a.cambio_pct);
  return v.panel({}, acostadas({ titulo: 'Cuando dijiste que no: cuánto cambió su compra', sub: 'Los tres meses siguientes contra los tres de antes', dice: `Cambio en la compra después de decir que no. ${l.map((x) => `${corto(x.cliente.nombre)}, ${porciento(x.cambio_pct)}`).join('; ')}.`, alto: 28,
    filas: l.map((x) => ({ nombre: corto(x.cliente.nombre), valor: x.cambio_pct, texto: conSignoPct(x.cambio_pct), color: x.bajo ? 'var(--g-rojo)' : x.cambio_pct < 0 ? 'var(--g-gris)' : 'var(--g-claro)', tinta: x.bajo ? 'var(--rojo)' : null, globo: `${corto(x.cliente.nombre)}|Compraba al mes::${cant(x.antes, x.unidad)}|Después::${sola(x.despues, x.unidad)}` })) }),
  crea('p', null, no.texto), v.enlace({ texto: 'Ver las rechazadas', punta: true, href: c.liga('historial', 'rechazadas') }));
}

/** Si les convino darlos: lo que dejaron antes y con el descuento, en los que cumplieron y en los que no. */
function loQueDejaron(e, c, h) {
  const k = comoCumplen(e.base), q = queDejaron(h); if (!q.casos) return null;
  const di = (r) => { const si = r.estado === 'cumplio', m = r.dejaron_mas; return r.casos === 1 ? `El único que ${si ? 'cumplió' : 'no cumplió'} te dejó ${m ? 'más' : 'menos'} que antes.` : `De los ${enLetra(r.casos)} que ${si ? 'cumplieron' : 'no cumplieron'}, ${!m ? 'ninguno te dejó' : m === 1 ? 'solo uno te dejó' : `${enLetra(m)} te dejaron`} más que antes.`; };
  return v.panel({}, antesYCon(q), crea('p', null, `${q.grupos.map(di).join(' ')}${q.casos > 1 && Math.round(q.cambio) ? ` Todos juntos te dejaron ${monto(Math.abs(q.cambio))} ${q.cambio < 0 ? 'menos' : 'más'}.` : ''}`), k.alcanza && crea('p.p-aire', null, k.texto),
    crea('div.p-h-dos', null, verCuenta(q.cuenta, c, { texto: q.cambio < 0 ? 'Por qué te dejaron menos' : 'Por qué te dejaron más' }), k.alcanza && verCuenta(k.cuenta, c, { texto: 'Ver la cuenta del cumplimiento' })));
}

function porCadaVendedor(e, c) {
  const l = porVendedor(e.base).filter((x) => x.revisados), con = l.filter((x) => x.alcanza), pocos = l.filter((x) => !x.alcanza); if (!l.length) return null;
  const T = deTodo(e, c), marcas = (x) => { const n = v.cumplidas(x.ids.map((id) => T.h.lista.find((y) => y.id === id)).filter((y) => y.estado === 'cumplio' || y.estado === 'no_cumplio').reverse().map((y) => y.estado === 'cumplio')); n.classList.add('p-h-marcas'); return n; };
  const abre = (x) => v.abreHoja({ titulo: x.vendedor.nombre, sub: x.texto, cuerpo: v.panel({}, v.cambios(x.ids.map((id) => T.h.lista.find((y) => y.id === id)).map((y) => { const s = comoVa(y, e, c, T); return { nombre: corto(y.cliente.nombre), texto: `${s.motivo.texto}. ${s.contexto}${s.contexto ? '.' : ''}`, tono: s.motivo.tono, icono: s.motivo.icono, href: c.liga('descuento', y.id) }; }))) });
  const tabla = (g, limite) => v.lista({ suelta: true, compacta: true, limite, filas: g.map((x) => ({ id: `v${x.vendedor.id}`, nombre: x.vendedor.nombre, monto: c.compu ? monto(x.costo_de_los_que_no_cumplieron) : crea('span.p-h-monto', null, crea('small', null, 'costaron '), monto(x.costo_de_los_que_no_cumplieron)), contexto: crea('span.p-h-fila', null, marcas(x), x.alcanza && crea('span', null, `Compraron ${pesos(Math.max(0, x.de_cada_100))} de cada $100 adicionales que prometieron`)), punta: true, alTocar: () => abre(x) })), columnas: { nombre: 'Vendedor', monto: 'Costaron mientras duraron' } });
  return v.panel({ clase: 'v-lista', titulo: 'Cómo le ha ido a cada vendedor', sub: 'Cada marca es un descuento terminado. El monto es lo que te costaron los que no cumplieron.' }, con.length > 0 && tabla(con),
    pocos.length > 0 && [crea('p.p-h-grupo', null, 'Con pocos casos todavía', crea('small', null, 'Con menos de cinco descuentos terminados no se puede calificar a nadie')), tabla(pocos, seVen(pocos, c.compu ? 8 : 4))]);
}

// ================================================================== la ficha de un descuento
export const descuento = {
  de: 'historial',
  titulo: (e, c) => e.base.clientes.get(e.base.solicitudes.find((s) => s.id === c.ruta.id)?.cliente)?.nombre,
  pinta(e, c) {
    ponMisEstilos();
    const id = c.ruta.id, T = deTodo(e, c), x = T.h.lista.find((y) => y.id === id); if (x) return fichaDe(x, e, c, 'completa', T);
    const s = e.base.solicitudes.find((y) => y.id === id); if (!s) return null;
    const quien = e.base.clientes.get(s.cliente).nombre;
    return v.ficha({ titulo: quien, siglas: siglas(quien), texto: 'Todavía no le contestas.', regresar: { texto: 'Historial', href: c.liga('historial') }, consejo: { titulo: 'Esta solicitud espera tu respuesta.', texto: 'Cuando la contestes, aquí se va a ver si el cliente compra lo que promete.', tono: 'cuidado' }, acciones: [v.boton({ texto: 'Ver la solicitud', icono: 'etiqueta', tipo: 'fuerte', href: c.liga('solicitud', id) })] });
  },
};

/** Lo que compra desde que terminó el descuento, contra lo de antes. Si todavía no cierra un mes, lo que compró mientras duró. */
const compraAhora = (a, u, desde = 'Desde que terminó') => `${a.sin_termino ? 'Con el descuento compra' : a.meses ? `${desde} compra` : 'Mientras duró compró'} ${{ mas: 'más', menos: 'menos', igual: sola(a.volumen, u) === sola(a.ya_compraba, u) ? 'lo mismo' : 'casi lo mismo' }[a.va]} que antes: ${cant(a.volumen, u)} al mes${sola(a.volumen, u) === sola(a.ya_compraba, u) ? '' : ` contra ${sola(a.ya_compraba, u)}${u === 'pesos' ? ' (lo de antes, a su precio de hoy)' : ''}`}`;

/** «un producto», «tres productos». */
const cuantosProductos = (n) => `${enLetra(n, 'un')} ${n === 1 ? 'producto' : 'productos'}`;
/** Lo que hay que saber y hacer: { tono, titulo, texto, boton }. */
function consejoDe(x, e, c, T) {
  const d = decidido(e, c, x), a = T.al.get(x.id), p = precios(e.base, x), u = x.productos[0].unidad, V = esVarios(x), M = medida(x), en_ = V ? ` en ${cubre(x)}` : '', B = (texto, icono, alTocar) => v.boton({ texto, icono, tipo: 'fuerte', foco: `h-${x.id}`, alTocar }), captura = d?.captura, cambia = captura && v.boton({ texto: 'Cambiar', icono: 'reinicia', alTocar: () => (captura.datos.solicitudes ? renegocia(e, c, x) : c.quita(captura.id)) }), cuando = d && c.reloj.cuando(d.dia), vendedor = pila(x.vendedor.nombre);
  if (d?.estado === 'se_queda') return { tono: 'azul', titulo: 'Se queda con el precio de hoy.', texto: `Lo decidiste ${cuando}. ${V ? 'Sigue con' : 'Paga'} ${p.con_paga}${en_}.`, boton: cambia };
  if (d?.estado === 'renovado') return { tono: d.compra !== null && d.compra < d.promete ? 'cuidado' : 'azul', titulo: `Le renovaste el descuento hasta ${elMes(c, d.hasta)}.`, texto: d.compra === null ? `${V ? 'Sigue con' : 'Paga'} ${p.con_paga}${en_} y prometió comprar ${cant(d.promete, M)} al mes. Cuando cierre ${elMes(c, d.desde)} vas a ver aquí si los compra.` : d.compra ? `Desde ${elMes(c, d.desde)} compra ${cant(d.compra, M)} al mes, de ${sola(d.promete, M)} que prometió.` : `No ha comprado nada desde ${elMes(c, d.desde)}, y prometió ${cant(d.promete, M)} al mes.`, boton: cambia };
  if (d?.estado === 'otro_no_sale') return { tono: 'mal', titulo: 'Le siguen dando el descuento en todo lo que compra.', texto: d.texto, boton: B('Volver a pedirlo', 'mensaje', () => insisteTrato(e, c, x, d)) };
  if (d?.estado === 'espera_trato') return { tono: 'cuidado', titulo: 'Le ofreciste otro trato. Falta que acepte.', texto: `Si acepta, desde el ${primeroDe(c, d.desde)} paga ${pesos(p.paga)} por ${u} solo en lo que pase de ${elTope(d.desde_volumen, u, d.meses)}, y ${pesos(p.regresa)} en lo demás.${a?.puesto ? ` Mientras, te sigue costando ${monto(a.cuesta)} al mes.` : ''}`, boton: respondeAlTrato(c, x, d, u) };
  if (d?.estado === 'otro_trato') return { tono: 'azul', titulo: `Tiene otro trato hasta ${elMes(c, d.hasta)}.`, texto: `Desde el ${primeroDe(c, d.desde)} paga ${pesos(p.paga)} por ${u} solo en lo que pase de ${elTope(d.desde_volumen, u, d.meses)}, y ${pesos(p.regresa)} en lo demás. ${d.ya_sale === null ? 'Con la primera factura vas a ver aquí si le cobraron bien.' : `Así salió su última factura.${d.compra ? ` Compra ${numero(d.compra)} al mes.` : ''}`}`, boton: d.ya_sale === null ? [B('Los mensajes', 'mensaje', () => renegocia(e, c, x, 'otro_trato')), cambia].filter(Boolean) : cambia };
  if (d?.estado === 'no_regresa') return { tono: 'mal', titulo: 'Le siguen cobrando con el descuento.', texto: d.texto, boton: B('Volver a pedirlo', 'mensaje', () => insiste(e, c, [[x, d]])) };
  if (d?.estado === 'regreso') return { tono: 'bien', titulo: 'El precio ya regresó.', texto: d.texto };
  const pediste = d && `Pediste ${d.al_minimo_al_pedir ? 'subirlo a tu precio mínimo' : 'regresarle el precio de antes'} ${cuando}.`, arriba = d?.al_minimo_al_pedir && !p.al_minimo ? `: ${x.cambio_de_lista || p.lista_cambio ? 'tu lista subió y ' : ''}su precio de antes ya quedó arriba del mínimo` : '';
  if (d?.estado === 'pedido') return { tono: 'azul', titulo: pediste, texto: `Desde el ${primeroDe(c, d.desde)} le ${V ? 'toca' : 'tocan'} ${p.con_regresa}${en_}.${a?.puesto ? ` Mientras, te sigue costando ${monto(a.cuesta)} al mes.` : ''} Con la primera factura vas a ver aquí si le cobraron bien.`, boton: cambia };
  if (d) return { tono: 'azul', titulo: pediste, texto: `Le ${V ? 'toca' : 'tocan'} ${p.con_regresa}${en_}${arriba}. ${d.texto}`, boton: cambia };
  if (x.estado === 'rechazada') {
    const s = T.porNo.get(x.id), dio = `Pidió ${esPlazo(x) ? `${x.solicitud.plazo_pedido} días para pagar` : `${p.pedido_pct === null ? 'descuento' : porciento(p.pedido_pct)}${en_}`} y ${laDijiste(x) ? 'le dijiste' : 'le dijeron'} que no ${c.reloj.cuando(x.dia_decision)}.`;
    if (!s) return { tono: 'azul', titulo: 'Todavía no se ve si compra menos.', texto: `${dio} Cuando pasen tres meses, aquí se comparan sus compras.` };
    const hoy = compraHoy(e.base, x, s); if (s.bajo && hoy !== null && hoy >= s.antes) return { tono: 'bien', titulo: 'Le dijiste que no, bajó tres meses y se recuperó.', texto: `${s.texto} Hoy compra ${sola(hoy, s.unidad)}, sin el descuento.` };
    return { tono: s.bajo ? 'cuidado' : 'bien', titulo: s.se_fue ? 'Le dijiste que no y dejó de comprar.' : s.bajo ? `Le dijiste que no y bajó su compra ${porciento(Math.abs(s.cambio_pct))}.` : s.cambio_pct > 0 ? 'Le dijiste que no y compró más.' : 'Le dijiste que no y siguió comprando.', texto: s.texto };
  }
  if (x.estado === 'por_empezar') {
    const en = porQuedar(x), paga_hoy = esPlazo(x) ? `Mientras, sigue ${x.solicitud.plazo_actual == null ? 'con los mismos días de siempre' : x.solicitud.plazo_actual ? `pagando a ${numero(x.solicitud.plazo_actual)} días` : 'pagando de contado'}.` : x.solicitud.renglones.length > 1 ? 'Mientras, paga el precio de siempre.' : `Mientras, paga ${pesos(p.antes)} por ${u}.`, tambien = (x.falta ?? '').split(/ y (?=que )/).filter((y) => y && !/firme la direcci|que acepte/.test(y)).join(' y ');
    if (en === 'respuesta') return { tono: 'cuidado', titulo: 'Esperas su respuesta.', texto: `${tambien ? `Si acepta, todavía falta ${tambien}.` : `Si acepta este mes, empieza en ${elMes(c, e.base.mesHoy + 1)}.`} ${paga_hoy}`, boton: aceptoONo(e, c, x.solicitud) };
    if (en === 'firma') return { tono: 'cuidado', titulo: 'Falta la firma de la dirección general.', texto: `${tambien ? `También falta ${tambien}${x.cliente.vencido && /pag|corriente/i.test(tambien) ? `: debe ${monto(x.cliente.vencido)} vencidos, con IVA` : ''}. ` : ''}${paga_hoy}`, boton: B('Ya lo firmaron', 'si', () => c.anota({ clase: 'firma', datos: { solicitud: x.id }, dice: `La dirección general firmó el descuento de ${corto(x.cliente.nombre)}` })) };
    if (!x.falta) return x.se_puso_al_corriente !== null ? { tono: 'bien', titulo: `Se puso al corriente el ${elDia(c, x.se_puso_al_corriente)}.`, texto: `${alEmpezar(x, p, c, u)} ${promesaDe(e.base, x)}`.trim() } : { tono: 'azul', titulo: x.vigencia ? `Empieza en ${elMes(c, x.vigencia.desde)}.` : 'Todavía no empieza.', texto: `${`${x.vigencia ? alEmpezar(x, p, c, u) : ''} ${promesaDe(e.base, x)}`.trim()} Cada mes vas a ver aquí ${prometeMas(e.base, x) ? 'cuánto lleva' : 'si sigue igual'}.` };
    const m = x.mientras, dice = mientrasEspera(x, c), paga = /pag|corriente/i.test(x.falta);
    return { tono: m?.bajo ? 'mal' : 'cuidado', titulo: `No empieza hasta ${x.falta.replace(/ y que /g, ' y ')}.`, texto: dice ? `${dice} ${paga_hoy}` : `${x.cliente.vencido && paga ? `Debe ${monto(x.cliente.vencido)} que ya se vencieron, con IVA${x.solicitud.decision.vencido && Math.round(x.cliente.vencido - x.solicitud.decision.vencido) > 0 ? `: ${monto(x.cliente.vencido - x.solicitud.decision.vencido)} más que cuando le contestaste` : ''}.` : ''} ${paga_hoy}`.trim(),
      boton: paga ? B(`Avisarle a ${vendedor}`, 'mensaje', () => recuerda(e, c, x)) : undefined };
  }
  if (x.estado === 'en_curso') {
    const termina = `Termina en ${elMes(c, x.vigencia.hasta)}`;
    if (!x.ritmo && (!x.prometido_total || x.solicitud.medido)) return { tono: 'azul', titulo: 'Está en curso.', texto: `${x.texto} ${termina}.` };
    if (!x.ritmo) return { tono: 'azul', titulo: 'Apenas empieza.', texto: x.sigue_igual ? `Hoy compra ${cant(x.meses[0].prometido, M)} al mes. Aquí vas a ver si sigue igual.` : `${x.texto} Al cerrar el mes se ve si va a llegar.` };
    if (x.sigue_igual) return x.ritmo.va === 'bien' ? { tono: 'bien', titulo: 'Sigue comprando como antes.', texto: `${x.texto} ${termina}.` } : { tono: 'cuidado', titulo: 'Compra menos que cuando se lo diste.', texto: `${x.texto} ${termina}.`, boton: B(`Avisarle a ${vendedor}`, 'mensaje', () => avisa(e, c, x)) };
    if (x.ya_llego) return { tono: 'bien', titulo: 'Ya compró todo lo que prometió.', texto: `${termina}. Cuando termine, regrésale su precio o acuerden otro trato.` };
    if (x.ritmo.va === 'bien') return { tono: 'bien', titulo: 'Va bien.', texto: `${x.texto} ${termina}.` };
    const no = yaNoLlega(x); return { tono: 'cuidado', titulo: no ? 'Ya no va a llegar a lo que prometió.' : 'Va atrasado en lo que prometió.', texto: `${x.ritmo.texto.replace(/^Va atrasado\. /, '').replace('necesita comprar', no ? 'tendría que comprar' : 'necesita comprar')} ${termina}.`, boton: B(`Avisarle a ${vendedor}`, 'mensaje', () => avisa(e, c, x)) };
  }
  const otra = otroAcuerdo(e.base, x), cumplio = x.estado === 'cumplio';
  if (otra) return { tono: cumplio ? 'bien' : 'azul', titulo: `${cumplio ? 'Compró lo que prometió y ya' : 'Ya'} tiene otro acuerdo.`, texto: 'Este ya terminó. El precio que paga hoy sale del más reciente.', boton: v.boton({ texto: 'Ver el nuevo', icono: 'historial', href: c.liga('descuento', otra.id) }) };
  if (x.sigue?.ya_regreso) return { tono: 'bien', titulo: `${cumplio ? 'Compró lo que prometió y ya' : 'Ya'} regresó a su precio de antes.`, texto: x.texto };
  if (!a && x.estado === 'en_duda') return { tono: 'cuidado', titulo: 'No está claro si cumplió.', texto: x.texto };
  if (!a && x.estado === 'sin_promesa') return { tono: 'cuidado', titulo: `Su descuento terminó en ${mesDicho(c, x.vigencia.hasta)}.`, texto: `${x.texto} Revisa que ya pague su precio de antes.` };
  if (!a) return { tono: cumplio ? 'bien' : 'mal', titulo: cumplio ? 'Compró lo que prometió.' : 'No compró lo que prometió.', texto: x.que_hacer ?? x.texto };
  if (cumplio && x.sin_termino) return { tono: 'bien', titulo: 'Compra lo que prometió.', texto: `${x.texto} Su descuento no tiene fecha de término: conviene ponerle una para volver a revisarlo.` };
  const avisar = porAvisar(x) && T.avisar.includes(x), boton = avisar ? B('Avisar', 'mensaje', () => renegocia(e, c, x, 'regresa')) : B('Decidir', 'etiqueta', () => renegocia(e, c, x)), hasta = mesDicho(c, x.vigencia.hasta);
  if (!a.puesto) return { tono: 'cuidado', titulo: avisar ? 'Ya se decidió quitarle el descuento. Falta avisarle.' : 'Quítale el descuento antes de que vuelva a pedir.', texto: `${cumplio ? 'Compró lo que prometió, pero su' : 'Su'} descuento terminó en ${hasta} y nadie se lo ha quitado. No ha comprado desde entonces.`, boton };
  const sigue = x.sin_termino ? `Tiene ${V ? p.con_paga : `un precio de ${p.con_paga}`}${en_} sin fecha de término, y eso te cuesta ${monto(a.cuesta)} al mes.` : `El descuento terminó en ${hasta}, pero le sigues facturando ${V ? `con ${p.con_paga}` : `a ${pesos(p.paga)}`} y ${x.sigue.desde_que_termino > 0 ? `eso ya te costó ${monto(x.sigue.desde_que_termino)}` : `eso te cuesta ${monto(a.cuesta)} al mes`}.`;
  if (avisar) return { tono: 'cuidado', titulo: 'Ya se decidió quitarle el descuento. Falta avisarle.', texto: `Se decidió el ${elDia(c, x.solicitud.por_avisar)}. ${sigue}`, boton };
  const trato = T.trato.get(x.id), otro = trato ? ` Si no quieres arriesgar esa compra, ofrécele otro trato: recuperas ${monto(trato.recuperas)} al mes.` : '', subelo = p.al_minimo ? `Su precio de antes era ${pesos(p.de_antes)} y ya quedó abajo del mínimo. ` : p.suben.length ? `En ${cuantosProductos(p.suben.length)} su precio de antes ya quedó abajo del mínimo: ahí le toca el mínimo. ` : '';
  if (a.conviene === 'se_queda') return { tono: 'azul', titulo: cumplio ? 'Cumplió: te conviene renovárselo, con fecha.' : 'Te conviene dejarle ese precio.', texto: `${sigue} Aun así te conviene: lo adicional que compra te deja ${monto(a.trae)} al mes, y el descuento te cuesta ${monto(a.cuesta)}.`, boton };
  return { tono: cumplio ? 'cuidado' : 'mal', titulo: cumplio ? 'Cumplió, pero su descuento ya terminó. Renuévaselo o regrésale el precio.' : p.al_minimo ? `Súbelo a ${pesos(p.regresa)}, tu precio mínimo.` : 'Regrésale el precio de antes.', texto: `${subelo}${sigue} ${a.poco_tiempo ? unMesNoBasta(c, x, a, M) : `${compraAhora(a, M, 'Desde entonces')}${a.va === 'mas' ? ', pero eso no paga el descuento' : ''}.`}${otro}`, boton };
}
/** «Hoy paga $647.25. Desde noviembre, $604.57.» */
const alEmpezar = (x, p, c, u) => (esPlazo(x) ? `El trato empieza en ${elMes(c, x.vigencia.desde)}.` : p.varios ? `Desde ${elMes(c, x.vigencia.desde)} tiene ${p.con_paga} en ${cubre(x)}.` : `Hoy paga ${pesos(p.antes)} por ${u}. Desde ${elMes(c, x.vigencia.desde)}, ${pesos(p.dado)}${enLoQuePase(x) && ` ${enLoQuePase(x)}`}.`);
/** Los dos botones para anotar si aceptó el otro trato. Si no acepta, vuelve a estar por decidir. */
function respondeAlTrato(c, x, d, u) {
  const quien = corto(x.cliente.nombre), que_ = `el descuento solo en lo que pase de ${elTope(d.desde_volumen, u, d.meses)}`, anota = (si, dice, aviso) => c.anota({ clase: 'acepta', datos: { solicitud: x.id, si, de: 'otro_trato' }, dice, aviso });
  return [v.boton({ texto: 'Aceptó', icono: 'si', tipo: 'fuerte', foco: `acepto-trato-${x.id}`, alTocar: () => anota(true, `${quien} aceptó ${que_}`, `${quien} aceptó. Falta pedirle el cambio a facturación.`) }),
    v.boton({ texto: 'No aceptó', icono: 'no', foco: `no-acepto-trato-${x.id}`, alTocar: () => anota(false, `${quien} no aceptó ${que_}`, `${quien} no aceptó. Sigue con el descuento en todo: decide qué haces.`) })];
}
/** Ya compra más, pero hace muy poco: «En septiembre compró más, 126 cajas contra 113, pero es un solo mes». */
const unMesNoBasta = (c, x, a, u) => { const m = x.vigencia.hasta + 1; if (a.sin_termino) return `${compraAhora(a, u)}, pero lleva ${x.meses_cerrados === 1 ? 'un solo mes' : `solo ${mesesEnLetra(x.meses_cerrados)}`} con él.`; return `En ${elMes(c, m)}${a.meses > 1 ? ` y ${elMes(c, m + a.meses - 1)}` : ''} compró más que antes, ${cant(a.volumen, u)}${a.meses > 1 ? ' al mes' : ''} contra ${sola(a.ya_compraba, u)}, pero ${a.meses > 1 ? `son solo ${enLetra(a.meses)} meses` : 'es un solo mes'}.`; };
/** «28 de septiembre». */
const elDia = (c, d) => c.reloj.larga(d).replace(/^\S+ /, '');
const prometeMas = (base, x) => { const s = x.solicitud, r = s.renglones[0]; if (medida(x) === 'pesos') return prometidoAlMes(x) > facturadoAlMes(base, s, mesDelDia(base, s.dia) - 1); return (r.volumen_prometido ?? 0) > (r.volumen_hoy ?? volumenDeHoy(base, s.cliente, r.producto, mesDelDia(base, s.dia)).promedio); };
/** Lo que quedó de comprar, dicho según sea más que hoy o lo mismo. */
const promesaDe = (base, x) => { const u = medida(x), q = prometidoAlMes(x); return !q ? '' : prometeMas(base, x) ? `Prometió ${cant(q, u)} al mes.` : `Hoy compra ${cant(q, u)} al mes y quedó de seguir igual.`; };

/** Si ya se le facturó con la lista nueva. */
const yaLoVio = (x) => (x.meses ?? []).some((m) => m.mes >= x.cambio_de_lista.mes && m.comprado > 0);

function fichaDe(x, e, c, modo, T) {
  const lado = modo === 'lado', p = precios(e.base, x), u = x.productos[0].unidad, s = x.solicitud, k = consejoDe(x, e, c, T), varios = s.renglones.length > 1, no = x.estado === 'rechazada', { boton, ...consejo } = k;
  const caja = (o, ...l) => (lado ? crea('div.p-bloque', null, o.titulo && lado && o.visible && crea('p.p-sub', null, o.titulo), ...l) : v.panel(o, ...l)), grafica = comprasPorMes(e, c, x, T), a = T.al.get(x.id), vig = x.vigencia && x.estado !== 'por_empezar' ? (x.sin_termino ? `desde ${mesDicho(c, x.vigencia.desde)} y sin fecha de término` : periodo(c, x.vigencia)) : null;
  const en = porQuedar(x), cabeza = `${en ? (en === 'firma' ? 'Mandaste a firmar ' : 'Le ofreciste ') : ''}${no ? `Pidió ${esPlazo(x) ? `${s.plazo_pedido} días para pagar` : p.pedido_pct === null ? 'descuento' : porciento(p.pedido_pct)}` : p.dado_pct === null && !esPlazo(x) ? (en ? 'descuento' : 'Descuento') : `${loDado(x, p)}${esPlazo(x) ? '' : ' de descuento'}${!varios && s.decision?.alcance === 'adicional' && s.decision.desde_volumen ? `, solo ${enLoQuePase(x)}${enLoDemas(x, p)},` : ''}`} en ${elProducto(x)}${vig ? `, ${vig}` : ''}.`;
  const decide = !e.renegociadas[x.id] && !(x.sin_termino && x.estado === 'cumplio') && !otroAcuerdo(e.base, x) && a?.puesto && (x.estado === 'no_cumplio' || x.estado === 'cumplio') && caja({ titulo: p.al_minimo ? 'Si lo subes a tu mínimo' : 'Si le regresas el precio', sub: varios ? `${mayuscula(deAcuerdo(p))}, en ${cubre(x)}` : `De ${pesos(p.paga)} a ${pesos(p.regresa)} por ${u}, sin IVA` }, v.datos([
    { nombre: `Si sigue en ${sola(a.volumen, a.unidad)}`, valor: conSigno(a.si_compra_igual), tono: 'bien', nota: 'cobras más al mes' }, a.trae > 0 && { nombre: `Si vuelve a ${sola(a.ya_compraba, a.unidad)}`, valor: conSigno(a.si_vuelve), tono: a.si_vuelve < 0 ? 'mal' : 'bien', nota: 'al mes, contando lo que deja de comprar' }].filter(Boolean)), verCuenta(a.cuenta, c));
  const alza = x.cambio_de_lista, firmo = e.firmadas?.[x.id], conocia = firmo === undefined || !alza || mesDelDia(e.base, firmo) < alza.mes, vivo = alza && !x.falta && conocia && (x.estado === 'por_empezar' || x.estado === 'en_curso') && caja({ titulo: `${x.estado === 'por_empezar' ? 'El precio que acordaron' : 'Su precio'} ${alza?.a > alza?.de ? 'subió' : 'bajó'} con tu lista`, visible: true }, crea('p', null, `${alzaDe(c, alza)} movió el precio que acordaron de ${pesos(alza.de)} a ${pesos(alza.a)}${enLoQuePase(x) && ` ${enLoQuePase(x)}`}, porque su descuento es sobre la lista. ${yaLoVio(x) ? 'Ya se le facturó así: si no se lo has dicho, avísale hoy.' : x.estado === 'por_empezar' && x.vigencia ? `El trato empieza en ${elMes(c, x.vigencia.desde)}: avísale antes.` : 'Avísale antes de que vea la factura.'}`), v.enlace({ texto: `Escribirle a ${pila(x.vendedor.nombre)}`, icono: 'mensaje', alTocar: () => avisaDelAlza(e, c, x) }));
  const acordado = caja({ titulo: no ? 'Lo que pidió' : en === 'firma' ? 'Lo que mandaste a firmar' : en ? 'Lo que le ofreciste' : 'Lo que acordaron' }, losDatos(x, e, c, p)), dinero = loQueDejo(x, e, c), saber = queMas(x, e, c, T);
  return v.ficha({
    modo, titulo: x.cliente.nombre, siglas: siglas(x.cliente.nombre), texto: cabeza, regresar: { texto: 'Historial', href: c.liga('historial') }, ligaFicha: { href: c.liga('descuento', x.id) }, consejo,
    acciones: [!(lado && Array.isArray(boton)) && v.boton({ texto: 'El cliente', icono: 'clientes', href: c.liga('cliente', x.cliente.id) }), boton].flat().filter(Boolean),
    secciones: lado ? [decide, grafica, vivo, saber.length > 0 && puntos(saber)].filter(Boolean) : [v.rejilla('mitades',
      crea('div.v-pila', null, vivo, grafica && v.panel({}, grafica, x.adicional ? crea('p', null, x.adicional.texto) : null), decide, saber.length > 0 && v.panel({ titulo: 'Lo que hay que saber' }, puntos(saber))),
      crea('div.v-pila', null, acordado, ...(dinero ?? []), v.panel({ titulo: 'Qué ha pasado' }, v.historial(losPasos(x, e, c, p)))))],
  });
}

function losDatos(x, e, c, p) {
  const antesDelNo = T0(e, c, x)?.antes, s = x.solicitud, r = s.renglones[0], u = p.unidad, no = x.estado === 'rechazada', plazo = esPlazo(x), ya = x.adicional?.ya_compraba ?? r.volumen_hoy ?? volumenDeHoy(e.base, s.cliente, r.producto, mesDelDia(e.base, s.dia)).promedio, meses = s.decision?.meses ?? s.meses, mas = r.volumen_prometido > ya;
  const en = porQuedar(x), le = no ? 'Pidió' : en ? (plazo ? 'Días para pagar' : 'Descuento') : laDijiste(x) ? 'Le diste' : 'Se le dio';
  if (esVarios(x)) return datosDeVarios(x, e, c, p, le);
  const alcance = no ? null : s.decision?.alcance === 'adicional' ? `Solo en lo que pase de ${elTope(s.decision.desde_volumen ?? ya, u, s.decision.sin_termino ? 1 : meses)}${enLoDemas(x, p)}` : s.decision?.alcance === 'al_cumplir' ? 'Se le bonifica al final, si cumple' : null;
  return [v.datos([
    plazo ? { nombre: le, valor: `${s.decision?.plazo ?? s.plazo_pedido} días`, nota: tenia(s) } : { nombre: le, valor: porciento(no ? p.pedido_pct : p.dado_pct), nota: alcance ?? (p.antes_pct ? `Ya tenía ${porciento(p.antes_pct)}` : 'Pagaba precio de lista') },
    !plazo && { nombre: no ? 'Precio que pedía, sin IVA' : `Precio por ${u}, sin IVA`, valor: pesos(no ? p.pedido : p.dado), nota: no ? (p.pagaba === p.antes ? `Paga ${pesos(p.antes)} por ${u}` : `Pagaba ${pesos(p.pagaba)} y hoy, ${pesos(p.antes)}`) : x.estado === 'por_empezar' ? `Hoy paga ${pesos(p.antes)}` : `${p.antes_pct ? 'Con su descuento de antes' : 'A precio de lista'}, ${pesos(p.antes)}` },
    r.volumen_prometido > 0 && { nombre: no ? 'Dijo que compraría' : mas ? 'Prometió comprar' : 'Quedó de seguir en', valor: `${numero(r.volumen_prometido)} al mes`, nota: no ? (antesDelNo ?? ya) > 0 ? `Compraba ${piezas(antesDelNo ?? ya, u)}` : mayuscula(enPlural(u)) : mas ? `Ya compraba ${piezas(ya, u)}` : `${mayuscula(enPlural(u))}, como ya compraba` },
    { nombre: 'Por cuánto tiempo', valor: mayuscula(mesesEnLetra(meses)), nota: x.vigencia ? mayuscula(periodo(c, x.vigencia)) : null },
  ].filter(Boolean)), p.lista_cambio && !plazo && !no ? nota('Los dos precios son con tu lista de hoy, que ya cambió desde que empezó.') : null];
}
/** Lo acordado cuando cubre varios productos. Si el descuento no es el mismo en todos, abajo va el de cada uno. */
function datosDeVarios(x, e, c, p, le) {
  const s = x.solicitud, no = x.estado === 'rechazada', plazo = esPlazo(x), pct = no ? p.pedido_pct : p.dado_pct, q = prometidoAlMes(x), ya = x.adicional?.ya_compraba ?? T0(e, c, x)?.antes ?? facturadoAlMes(e.base, s, mesDelDia(e.base, s.dia) - 1), suelto = !plazo && (pct === null || !s.en), meses = s.decision?.meses ?? s.meses;
  return [v.datos([
    plazo ? { nombre: le, valor: `${s.decision?.plazo ?? s.plazo_pedido} días`, nota: tenia(s) } : { nombre: le, valor: pct === null ? 'Uno por producto' : porciento(pct), nota: p.antes_pct === null ? null : p.antes_pct ? `Ya tenía ${porciento(p.antes_pct)}` : 'Pagaba precio de lista' },
    { nombre: 'En qué productos', valor: s.en ? mayuscula(cubre(x)) : `${numero(s.renglones.length)} productos`, nota: s.en ? `Compra ${numero(s.renglones.length)} productos` : null },
    q > 0 && { nombre: no ? 'Dijo que compraría' : q > ya ? 'Prometió comprar' : 'Quedó de seguir en', valor: `${monto(q)} al mes`, nota: `Ya compraba ${monto(ya)}${s.mide === 'todo' && s.en !== 'todo' ? '. Cuenta todo lo que compra' : ''}` },
    meses > 0 && { nombre: 'Por cuánto tiempo', valor: x.sin_termino ? 'Sin fecha de término' : mayuscula(mesesEnLetra(meses)), nota: x.vigencia ? mayuscula(x.sin_termino ? `desde ${mesDicho(c, x.vigencia.desde)}` : periodo(c, x.vigencia)) : null },
  ].filter(Boolean)), suelto && v.lista({ suelta: true, limite: seVen(s.renglones, 8), filas: s.renglones.map((y, i) => ({ nombre: x.productos[i].nombre, monto: porciento(y.descuento_autorizado_pct ?? (no ? null : s.decision?.descuento_pct) ?? y.descuento_pedido_pct) })) })];
}
const T0 = (e, c, x) => deTodo(e, c).porNo.get(x.id);

/** Lo que costó el descuento, lo que se recuperó y lo que dejó el cliente antes y durante. */
function loQueDejo(x, e, c) {
  if (x.costo === null || !x.meses_cerrados) return null;
  const d = x.dejo, con = esPlazo(x) ? 'con más días' : 'con descuento', subio_ = costoQueSubio(e.base, x), u = x.productos[0].unidad, n = d && mesesEnLetra(d.meses), k = d?.promedio_de, porque = subio_ ? null : porQueNoSuman(e.base, x, c);
  return [v.panel({ titulo: x.regreso ? 'Lo que costó y lo que recuperaste' : 'Lo que costó', sub: x.estado === 'en_curso' ? 'Lo que lleva' : 'Mientras duró' }, v.datos([
    { nombre: esPlazo(x) ? 'Costaron los días de más' : 'Costó el descuento', valor: monto(x.costo), nota: x.estado === 'en_curso' && !Math.round(x.costo) && x.solicitud.decision.alcance !== 'todo' && x.solicitud.decision.alcance ? `La nota de crédito se calcula al terminar ${x.meses.length === 1 ? 'el mes' : `los ${mesesEnLetra(x.meses.length)}`}` : null, extra: x.cuenta_costo.renglones.length ? verCuenta(x.cuenta_costo, c) : null },
    x.regreso && { nombre: 'Recuperaste de cada peso', valor: pesos(x.regreso.por_peso, 2), tono: x.regreso.por_peso >= 1 ? 'bien' : 'mal', extra: verCuenta(x.regreso.cuenta, c) },
    x.sigue?.desde_que_termino > 0 && { nombre: 'Ha costado desde que terminó', valor: monto(x.sigue.desde_que_termino), extra: verCuenta(cuentaDeDespues(x), c) },
  ].filter(Boolean))), d && v.panel({ titulo: `Lo que te dejó ${con}`, sub: d.meses === 1 ? `Un mes ${con}, contra un mes al ritmo de antes` : `${mayuscula(n)} ${con}, contra ${n} al ritmo de antes` }, v.tabla({ titulo: 'Lo que te dejó antes y durante el descuento', columnas: [{ nombre: 'Te dejó' }, { nombre: 'Al ritmo de antes', corto: 'antes', num: true, celular: 'nota' }, { nombre: mayuscula(con), num: true, celular: 'principal' }], filas: [x.solicitud.en !== 'todo' && [esVarios(x) ? 'Esos productos' : 'Este producto', monto(d.producto.antes), monto(d.producto.durante)], ['Todo lo que te compra', monto(d.cliente.antes), monto(d.cliente.durante)]].filter(Boolean) }),
    subio_ && crea('p', null, subio_.subio ? `Compró más y te dejó menos. ${x.regreso?.por_peso >= 1 ? 'Lo adicional que compró pagó el descuento, pero' : 'Le bajaste el precio y además'} cada ${u} te cuesta más: de ${pesos(subio_.antes)} a ${pesos(subio_.con)}.` : 'Compró más y te dejó menos: pesó más lo que le bajaste de precio.'), porque && crea('p', null, porque),
    crea('div.p-h-dos', null, verCuenta(d.producto.cuenta_antes, c, { texto: 'La cuenta de antes' }), verCuenta(d.producto.cuenta_durante, c, { texto: `La cuenta ${con}` })),
    nota(k > 1 ? `El ritmo de antes es el promedio ${periodo(c, d).replace(/^de /, 'de ')}, los ${mesesEnLetra(k)} previos a su solicitud.` : `El ritmo de antes es ${mesDicho(c, d.desde)}, el único mes previo que hay.`))];
}
const cuentaDeDespues = (x) => cuenta('Lo que ha costado desde que terminó', x.sigue.por_mes.map((m) => ({ ...renglon(`mes ${m.mes}`, '', m.valor), mes: m.mes })), { concepto: 'Desde que terminó', valor: x.sigue.desde_que_termino, unidad: 'pesos' }, true);

/** Lo que compra hoy alguien a quien le dijiste que no hace medio año o más. Nulo si fue hace menos. */
const compraHoy = (base, x, sn) => (sn && base.ultimoCerrado - mesDelDia(base, x.solicitud.decision.dia) >= 6 ? esVarios(x) ? facturadoAlMes(base, x.solicitud, base.ultimoCerrado) : volumenDeHoy(base, x.solicitud.cliente, x.solicitud.renglones[0].producto, base.mesHoy).promedio : null);

/** El precio de hoy o el de antes, si quedan abajo del mínimo. */
function delMinimo(p, a, decidio = false) {
  if (p.varios) return a?.puesto && p.abajo.length ? `Hoy ${p.abajo.length === 1 ? 'uno' : numero(p.abajo.length)} de esos ${numero(p.de_cuantos)} productos ${p.abajo.length === 1 ? 'queda' : 'quedan'} abajo de tu mínimo.${p.con_firma && !decidio ? ' Si le dejas el descuento, lo firma la dirección general, por escrito y con fecha de término.' : ''}` : null;
  if (a && p.regresa_abajo) return `El precio de antes, ${pesos(p.regresa)}, también queda abajo del mínimo de ${pesos(p.minimo)}.${p.con_firma ? ' Para cobrarlo se necesita la firma de la dirección general, por escrito y con fecha de término.' : ''}`;
  return a?.puesto && p.paga_abajo && !p.al_minimo ? `Hoy paga ${pesos(p.paga)}, abajo del mínimo de ${pesos(p.minimo)}.${p.con_firma && !decidio ? ' Si se lo dejas, lo firma la dirección general, por escrito y con fecha de término.' : ''}` : null;
}

/** Lo demás que cambia la decisión, cada cosa con su color. */
function queMas(x, e, c, T) {
  const base = e.base, sn = T.porNo.get(x.id), hoy = compraHoy(base, x, sn), a = T.al.get(x.id), p = precios(base, x), o = loDemas(x), corre = x.estado === 'cumplio' || x.estado === 'no_cumplio' || x.estado === 'en_curso', vivo = a && !otroAcuerdo(base, x) && !x.sigue?.ya_regreso, otra = vivo && !T.marcadas.some(([y]) => y.id === x.id) ? pideOtro(base, x) : null, min = vivo ? delMinimo(p, a, !!e.renegociadas[x.id]) : null;
  const vale = T.no.casos > 1 && vivo && a.puesto && a.conviene === 'regresa' && !T.marcadas.some(([y]) => y.id === x.id);
  return [
    x.aviso && { texto: x.aviso, tono: 'mal' },
    min && { texto: min, tono: 'mal' },
    otra && { texto: `Ya te volvió a pedir descuento${esVarios(x) ? '' : ' en este producto'}. Contéstale en esa solicitud y resuelves las dos cosas.`, tono: 'cuidado', icono: 'etiqueta', href: c.liga('solicitud', otra.id) },
    x.estado === 'por_empezar' && o.quedo.length > 0 && { texto: `También quedó de ${o.quedo.join(' y ')}.`, tono: 'azul', icono: 'etiqueta' },
    corre && o.quedo.length > 0 && { texto: `${x.estado === 'cumplio' ? 'Compró lo que prometió. ' : ''}También quedó de ${o.quedo.join(' y ')}: confírmalo.`, tono: 'cuidado' },
    corre && o.ofrecio.length > 0 && { texto: `También ofreció ${o.ofrecio.join(' y ')}${o.dias !== null && o.ofrecio.length === 1 && x.cliente.paga_a !== null && x.cliente.paga_a !== undefined ? `. ${x.cliente.paga_a > o.dias ? `Hoy paga a los ${numero(x.cliente.paga_a)}` : 'Y así paga'}.` : ': confírmalo.'}`, tono: o.dias !== null && x.cliente.paga_a > o.dias ? 'mal' : 'cuidado' },
    hoy !== null && !(sn.bajo && hoy >= sn.antes) && { texto: `Hoy compra ${cant(hoy, sn.unidad)} al mes. ${hoy >= sn.antes ? `Es ${hoy > sn.antes ? 'más' : 'lo mismo'} que cuando te pidió el descuento.` : `Cuando te pidió el descuento compraba ${sola(sn.antes, sn.unidad)}.`}`, tono: hoy >= sn.antes ? 'bien' : 'cuidado' },
    x.despues?.se_adelanto && { texto: x.despues.texto, tono: 'cuidado', icono: 'historial' },
    x.estado === 'no_cumplio' && x.regreso?.por_peso >= 1 && { texto: `No llegó, pero mientras duró sí convino: por cada peso de descuento recuperaste ${pesos(x.regreso.por_peso, 2)}.`, tono: 'bien' },
    x.regreso?.trajo_neto < 0 && { texto: x.regreso.compro > 0.95 * x.regreso.ya ? `Mientras duró compró casi lo mismo que antes${medida(x) === 'pesos' ? ', solo que más barato' : ''}, así que no recuperaste nada del descuento.` : `Mientras duró ${x.regreso.texto.replace(/^C/, 'c')}`, tono: 'mal' },
    vale && { texto: T.no.texto.replace(/ Tómalo con cuidado.*$/, ''), tono: 'azul', icono: 'clientes' },
    e.no_quiso?.[x.id] && !e.renegociadas[x.id] && { texto: `${diaDicho(c, e.no_quiso[x.id].dia)} no aceptó el otro trato.`, tono: 'cuidado', icono: 'no' },
    x.cliente.vencido > 0 && x.estado !== 'por_empezar' && { texto: `Debe ${monto(x.cliente.vencido)} que ya se vencieron, con IVA.`, tono: 'mal' },
  ].filter(Boolean);
}

/** De lo más nuevo a lo más viejo. */
function losPasos(x, e, c, p) {
  const s = x.solicitud, d = decidido(e, c, x), quien = pila(x.vendedor.nombre), no = x.estado === 'rechazada', termino = x.estado === 'cumplio' || x.estado === 'no_cumplio', pidio = esPlazo(x) ? `${s.plazo_pedido} días para pagar` : esVarios(x) ? `${p.pedido_pct === null ? 'descuento' : porciento(p.pedido_pct)} en ${cubre(x)}` : porciento(p.pedido_pct), dio = esVarios(x) ? `${loDado(x, p)} en ${cubre(x)}` : loDado(x, p), suya = laDijiste(x), firma = porQuedar(x) === 'firma' || e.firmadas?.[x.id] !== undefined, ofrecio = porQuedar(x) === 'respuesta' || e.aceptadas?.[x.id] !== undefined;
  const finDe = (m) => e.base.meses.find((y) => y.mes === m)?.fin ?? 0, inicioDe = (m) => e.base.meses.find((y) => y.mes === m)?.inicio ?? 0;
  return [
    d?.accion === 'otro_trato' && !d.espera_respuesta && d.ofrecio !== undefined && { dia: d.dia, cuando: diaDicho(c, d.dia), texto: 'Aceptó el otro trato.', tono: 'bien' },
    !d && e.no_quiso?.[x.id] && { dia: e.no_quiso[x.id].dia, cuando: diaDicho(c, e.no_quiso[x.id].dia), texto: 'No aceptó el otro trato.', tono: 'hoy' },
    d && { dia: d.ofrecio ?? d.dia, cuando: diaDicho(c, d.ofrecio ?? d.dia), texto: d.estado === 'se_queda' ? 'Decidiste dejarle el precio.' : d.estado === 'renovado' ? `Le renovaste el descuento hasta ${elMes(c, d.hasta)}.` : d.accion === 'otro_trato' ? `Le ofreciste otro trato: el descuento, solo en lo que pase de ${elTope(d.desde_volumen, p.unidad, d.meses)}.` : d.al_minimo_al_pedir ? 'Pediste subirlo a tu precio mínimo.' : 'Pediste regresarle el precio de antes.', tono: 'hoy' },
    !d && porAvisar(x) && { dia: s.por_avisar, cuando: diaDicho(c, s.por_avisar), texto: 'Se decidió quitarle el descuento. Falta avisarle.', tono: 'hoy' },
    termino && !x.sin_termino && { dia: finDe(x.vigencia.hasta), cuando: mayuscula(mesDicho(c, x.vigencia.hasta)), texto: `Terminó. ${contraLoPrometido(x)}`, tono: x.estado === 'cumplio' ? 'bien' : 'mal' },
    x.vigencia && x.estado !== 'por_empezar' && { dia: inicioDe(x.vigencia.desde), cuando: mayuscula(mesDicho(c, x.vigencia.desde)), texto: esPlazo(x) ? `Empezaron sus ${loDado(x, p)}.` : 'Empezó el descuento.' },
    x.se_puso_al_corriente !== null && { dia: x.se_puso_al_corriente, cuando: diaDicho(c, x.se_puso_al_corriente), texto: 'Se puso al corriente.', tono: 'bien' },
    e.firmadas?.[x.id] !== undefined && { dia: e.firmadas[x.id], cuando: diaDicho(c, e.firmadas[x.id]), texto: 'Lo firmó la dirección general.', tono: 'bien' },
    e.aceptadas?.[x.id] !== undefined && { dia: e.aceptadas[x.id], cuando: diaDicho(c, e.aceptadas[x.id]), texto: 'Aceptó.', tono: 'bien' },
    { dia: x.dia_decision, cuando: diaDicho(c, x.dia_decision), texto: no ? (suya ? 'Dijiste que no.' : 'Le dijeron que no.') : suya ? `${firma ? 'Mandaste a firmar' : ofrecio ? 'Le ofreciste' : 'Autorizaste'} ${dio}.` : `Quedó en ${dio}.`, quien: x.condicion },
    { dia: x.dia, cuando: diaDicho(c, x.dia), texto: `${quien} pidió ${pidio}${s.motivo ? `: «${s.motivo.replace(/\.$/, '')}»` : ''}.` },
  ].filter(Boolean).sort((a, z) => z.dia - a.dia).map(({ dia, ...y }) => y);
}

// ================================================================== las hojas
/** Lo que hay que ponerle a un precio en el sistema: el descuento que se quita, el que le toca y a cuánto sale hoy. */
const paraFacturar = (p, ya = ' que terminó') => `quítale el ${porciento(p.dado_pct)}${ya}. ${p.al_minimo ? 'Déjalo en el precio mínimo' : `Le toca ${p.regresa_pct ? `${porciento(p.regresa_pct)} de descuento` : 'precio de lista'}`}, hoy ${pesos(p.regresa)}`;
/** A quien va al mínimo le toca su descuento de antes en cuanto la lista suba lo suficiente: facturación lo tiene que saber desde ahora. */
const siSubeLaLista = (p) => (p.al_minimo ? `Si la lista sube, ponle ${p.antes_pct ? `su ${porciento(p.antes_pct)} de antes` : 'el precio de lista'}, siempre que no quede abajo del mínimo.` : '');
const conClave = (x, p) => (p.varios ? cubre(x) : `${que(x.productos[0])} ${p.producto.clave}`);
/** «a 10% de descuento», «al descuento que tenía antes en cada producto». */
const aLo = (t) => `a ${t}`.replace(/^a el /, 'al ');
/** Con más productos que estos, a facturación se le mandan solo las claves: un mensaje más largo no cabe en WhatsApp. */
const TOPE_DE_RENGLONES = 12;
/** Cuando cubre varios productos: qué porcentaje le toca, parejo o por producto, y cuáles van al mínimo. cual: 'regresa' o 'dado'. */
function losDeVarios(base, x, p, cual) {
  const Q = x.sigue?.por_producto ?? [], pct = cual === 'dado' ? p.dado_pct : p.regresa_pct, dicho = (n) => (n ? `${porciento(n)} de descuento` : 'precio de lista'), clave = (i) => base.productos.get(x.productos[i].id)?.clave ?? '';
  const l = x.descuentos.map((d, i) => ({ i, pct: cual === 'dado' ? d.autorizado_pct : x.solicitud.decision.regresa_a_pct ?? d.antes_pct, al_minimo: cual === 'regresa' && !!Q[i]?.al_minimo, precio: cual === 'dado' ? Q[i]?.paga : Q[i]?.regresa, unidad: d.unidad ?? Q[i]?.unidad })), normales = l.filter((y) => !y.al_minimo), minimos = l.filter((y) => y.al_minimo);
  const uno = (y, sinClave = false) => `${mayuscula(que(x.productos[y.i]))}${sinClave ? '' : ` ${clave(y.i)}`}: ${y.al_minimo ? '' : `${dicho(y.pct)}${y.precio === undefined ? '' : sinClave ? ', ' : ', hoy '}`}${y.precio === undefined ? '' : `${pesos(y.precio)} por ${y.unidad}`}`;
  // Parejo en todo o en una línea no necesita lista. Si no, un renglón por producto, o las claves juntas por descuento cuando son muchos
  const lista = x.solicitud.en && pct !== null || !normales.length ? '' : normales.length <= TOPE_DE_RENGLONES ? normales.map((y) => uno(y)).join('\n') : [...Map.groupBy(normales, (y) => y.pct)].map(([n, ys]) => `${mayuscula(dicho(n))}: ${ys.map((y) => clave(y.i)).join(', ')}`).join('\n');
  // Para quien se lo dice al cliente y para el cliente: sin claves, y solo si cada producto lleva su precio
  const suyos = pct !== null ? '' : l.length <= TOPE_DE_RENGLONES ? l.map((y) => uno(y, true)).join('\n') : null;
  return { toca: pct === null ? null : dicho(pct), suyos, lista, minimos: !minimos.length ? '' : minimos.length <= TOPE_DE_RENGLONES ? minimos.map((y) => uno(y)).join('\n') : minimos.map((y) => `${clave(y.i)} ${pesos(y.precio)}`).join(', ') };
}
/** Lo que facturación tiene que hacer con un descuento de varios productos que se acaba. */
function pideDeVarios(base, x, p, ya = '') {
  const k = losDeVarios(base, x, p, 'regresa');
  return `quítale ${p.con_el}${ya} en ${cubre(x)}.${k.toca ? ` Le toca ${k.toca}.` : k.lista ? ' Le toca otra vez el que tenía en cada producto.' : ''}${k.lista ? `\n\n${k.lista}` : ''}${k.minimos ? `\n\nEn ${p.suben.length === 1 ? 'este producto su precio de antes ya quedó abajo del mínimo. Déjalo' : 'estos productos su precio de antes ya quedó abajo del mínimo. Déjalos'} en el mínimo:\n${k.minimos}` : ''}`;
}
/** Al cliente se le dicen los precios que no salen de su porcentaje, sin decirle por qué. */
const losOtrosPrecios = (x, p) => (!p.suben.length ? '' : p.suben.length <= 6 ? `, menos en ${p.suben.length === 1 ? 'este producto' : 'estos productos'}:\n\n${p.suben.map((y) => `${mayuscula(que(x.productos.find((z) => z.id === y.producto)))}, ${pesos(y.regresa)} por ${y.unidad}, más IVA`).join('\n')}` : `, menos en ${numero(p.suben.length)} productos. Esos precios te los paso aparte.`);

/** Los textos de lo que se decide cuando el descuento cubre varios productos: se habla en porcentaje, porque cada producto tiene su precio. */
function textosDeVarios(e, c, x, accion, p) {
  const cli = x.cliente.nombre, quien = pila(x.vendedor.nombre), en = cubre(x), tu = cubre(x, true), sigue = e.base.mesHoy + 1, desde = primeroDe(c, sigue), mes = elMes(c, sigue), hasta = elMes(c, e.base.mesHoy + MESES_DE_RENOVAR), promete = monto(prometidoAlMes(x)), paso = quePaso(x, c), dado = losDeVarios(e.base, x, p, 'dado'), lista = dado.lista ? `:\n\n${dado.lista}\n\n` : '. ', regresas = p.con_regresa.replace('tenía', 'tenías'), antes = losDeVarios(e.base, x, p, 'regresa');
  // Cada producto con su precio. Si no caben, se mandan aparte
  const asi = (k) => (k.suyos === null ? '. Los precios de cada producto te los paso aparte.' : `. Con la lista de hoy son estos precios, más IVA:\n\n${k.suyos}`);
  if (accion === 'regresa') return {
    vendedor: `${quien}, a partir del ${desde} ${cli} regresa ${antes.toca ? `${aLo(p.con_regresa)} en ${en}. Hoy tiene ${p.dado_pct === null ? 'uno mayor' : porciento(p.dado_pct)}.` : `a sus precios de antes en ${en}${asi(antes)}${antes.suyos && p.suben.length ? '\n\n' : ''}`}${p.suben.length ? `${antes.suyos ? '' : ' '}En ${cuantosProductos(p.suben.length)} su precio de antes ya quedó abajo del mínimo: ahí le toca nuestro mínimo.` : ''}\n\n${paso}\n\nAvísale antes de su próximo pedido. Si quiere otra vez ese descuento, lo vemos a cambio de que compre más.`,
    cliente: `Te aviso que tu descuento${p.dado_pct === null ? '' : ` de ${porciento(p.dado_pct)}`} en ${tu} ${x.sin_termino ? 'termina al cierre de este mes' : 'ya terminó'}. A partir del ${desde} regresas ${antes.toca ? `${aLo(regresas)}${losOtrosPrecios(x, p) || '.'}` : `a tus precios de antes${asi(antes)}`}\n\nSi vas a comprar más, dime cuánto al mes y lo volvemos a platicar.`,
    factura: `A partir del ${desde}, a ${cli} ${pideDeVarios(e.base, x, p, x.sin_termino ? '' : ' que ya terminó')}\n\nSi la lista sube, sus precios suben con ella. Confírmame cuando quede listo.`,
  };
  if (accion === 'renueva') return {
    vendedor: `${quien}, a ${cli} le renovamos ${p.con_el} en ${en}, de ${mes} a ${hasta}.\n\n${paso}\n\n${x.estado === 'cumplio' ? 'Es a cambio de lo mismo' : 'Esta vez sí tiene que cumplir'}: ${promete} al mes, sin IVA. Al cierre de ${hasta} lo revisamos, y si no los compra regresa ${aLo(p.con_regresa)}. Si la lista cambia antes, sus precios cambian con ella.`,
    cliente: `Te confirmo que te renovamos ${p.con_el} en ${tu}, de ${mes} a ${hasta}, comprando ${promete} al mes, más IVA${dado.toca ? '.' : asi(dado)}\n\nEs un descuento sobre la lista: si la lista cambia, te aviso antes.`,
    factura: `Renueva el descuento de ${cli}${p.dado_pct === null ? '' : `: ${porciento(p.dado_pct)} sobre la lista`} en ${en}${lista}Es del ${desde} al último día de ${hasta}. Si la lista sube, sus precios suben con ella.\n\nPonle esa fecha de término en el sistema y confírmame cuando quede listo.`,
  };
  return {
    vendedor: `${quien}, a ${cli} le dejamos ${p.con_el} en ${en}.\n\n${paso}\n\n${x.estado === 'cumplio' ? 'Cumplió, por eso se queda.' : 'No llegó, pero se queda con ese descuento.'} De aquí en adelante son sus precios normales, y si la lista cambia, cambian con ella. Si pide más descuento, que sea a cambio de comprar más.`,
    cliente: `Te confirmo que te dejamos ${p.con_el} en ${tu}${dado.toca ? '.' : asi(dado)}\n\nSi más adelante buscas un mejor precio, dime cuánto volumen adicional puedes comprar al mes y lo revisamos.`,
    factura: `${cli} se queda con ${p.con_el}${p.dado_pct === null ? '' : ' sobre la lista'} en ${en}${lista}Ya no tiene fecha para terminar.\n\nConfírmame cuando quede listo.`,
  };
}
/** Qué se le dio, a cambio de qué y qué compró, para el vendedor. */
const quePaso = (x, c) => { const d = x.solicitud.decision, u = medida(x), q = prometidoAlMes(x), por = x.sin_termino ? 'sin fecha de término' : `por ${mesesEnLetra(d.meses ?? x.solicitud.meses)}`; return `Se lo dimos ${por}${q ? ` a cambio de comprar ${cant(q, u)} al mes, y ${x.sin_termino ? 'compra' : 'compró'} ${sola(x.promedio_mes, u)}` : ''}.${x.sin_termino ? '' : ` Terminó en ${mesDicho(c, x.vigencia.hasta)}.`}`; };

/** Los tres textos de lo que se decide: regresa, otro_trato, se_queda o renueva. Al cliente nunca le dicen cuánto ganas ni cuál es tu mínimo. */
export function textosDe(e, c, x, accion) {
  const p = precios(e.base, x); if (p.varios) return textosDeVarios(e, c, x, accion, p);
  const u = p.unidad, prod = elProducto(x), cli = x.cliente.nombre, quien = pila(x.vendedor.nombre), sigue = e.base.mesHoy + 1, mes = elMes(c, sigue), promete = cant(prometidoAlMes(x), medida(x)), cumplio = x.estado === 'cumplio', hasta = elMes(c, e.base.mesHoy + MESES_DE_RENOVAR);
  const paso = quePaso(x, c), acaba = x.sin_termino ? 'termina al cierre de este mes' : 'ya terminó';
  if (accion === 'regresa') return {
    vendedor: `${quien}, a partir del ${primeroDe(c, sigue)} ${cli} ${p.al_minimo ? 'sube a nuestro precio mínimo' : 'regresa a su precio de antes'} en ${prod}: ${pesos(p.regresa)} por ${u}, sin IVA. Hoy paga ${pesos(p.paga)}.${p.al_minimo ? ` Su precio de antes, ${pesos(p.de_antes)}, ya quedó abajo del mínimo.` : ''}\n\n${paso}\n\nAvísale antes de su próximo pedido. Si quiere otra vez ese precio, lo vemos a cambio de que compre más.`,
    cliente: `Te aviso que el precio especial de ${prod} ${acaba}. A partir del ${primeroDe(c, sigue)} queda en ${pesos(p.regresa)} por ${u}, más IVA.\n\nSi vas a comprar más, dime cuánto al mes y lo volvemos a platicar.`,
    factura: `El descuento de ${cli} en ${conClave(x, p)} ${acaba}. A partir del ${primeroDe(c, sigue)}, ${paraFacturar(p, '')} por ${u}, sin IVA. ${p.al_minimo ? siSubeLaLista(p) : 'Si la lista sube, su precio sube con ella.'}\n\nConfírmame cuando quede listo.`,
  };
  if (accion === 'otro_trato') {
    const a = alRegresar(e.base, x), desde = elTope(elOtroTrato(e.base, x)?.desde ?? redondea(a.ya_compraba, 0), u, MESES_DE_RENOVAR);
    return {
      vendedor: `${quien}, a ${cli} le ofrecemos otro trato en ${prod}, de ${mes} a ${hasta}: ${pesos(p.paga)} por ${u} solo en lo que pase de ${desde}, y ${pesos(p.regresa)} en lo demás, sin IVA.\n\n${paso}\n\nHoy compra ${numero(a.volumen)} al mes, más que antes del descuento, y queremos que siga así. Díselo antes de su próximo pedido. Al cierre de ${hasta} lo revisamos. Si la lista cambia antes, sus precios cambian con ella.`,
      cliente: `Te aviso que el precio especial de ${prod} ${acaba} y te propongo otro trato, de ${mes} a ${hasta}: lo que pase de ${desde} te sale en ${pesos(p.paga)} por ${u} y lo demás en ${pesos(p.regresa)}, más IVA.\n\nEntre más compres, menos te cuesta en promedio cada ${u}. Son descuentos sobre la lista: si la lista cambia, te aviso antes.\n\n¿Lo dejamos así?`,
      factura: `Cambia el descuento de ${cli} en ${conClave(x, p)}. Hoy tiene ${porciento(p.dado_pct)} en todo lo que compra de ese producto. Del ${primeroDe(c, sigue)} al último día de ${hasta} queda así, sin IVA:\n\nHasta ${desde}: ${p.al_minimo ? 'el precio mínimo' : p.regresa_pct ? `${porciento(p.regresa_pct)} de descuento` : 'precio de lista'}, hoy ${pesos(p.regresa)} por ${u}.\nLo que pase de ahí: ${porciento(p.dado_pct)} de descuento, hoy ${pesos(p.paga)}.\n\nSi la lista sube, los dos precios suben con ella. Ponle esa fecha de término en el sistema y confírmame cuando quede listo.`,
    };
  }
  if (accion === 'renueva') return {
    vendedor: `${quien}, a ${cli} le renovamos el precio de ${prod}: ${pesos(p.paga)} por ${u}, sin IVA, de ${mes} a ${hasta}.\n\n${paso}\n\n${cumplio ? 'Es a cambio de lo mismo' : 'Esta vez sí tiene que cumplir'}: ${promete} al mes. Al cierre de ${hasta} lo revisamos, y si no los compra regresa a ${pesos(p.regresa)}. Si la lista cambia antes, su precio cambia con ella.`,
    cliente: `Te confirmo que te renovamos el precio de ${prod}: ${pesos(p.paga)} por ${u}, más IVA, de ${mes} a ${hasta}, comprando ${promete} al mes.\n\nEs un descuento sobre la lista: si la lista cambia, te aviso antes.`,
    factura: `Renueva el descuento de ${cli} en ${conClave(x, p)}: ${porciento(p.dado_pct)} sobre la lista, hoy ${pesos(p.paga)} por ${u}, sin IVA. Es del ${primeroDe(c, sigue)} al último día de ${hasta}. Si la lista sube, su precio sube con ella.\n\nPonle esa fecha de término en el sistema y confírmame cuando quede listo.`,
  };
  return {
    vendedor: `${quien}, a ${cli} le dejamos el precio de ${prod} en ${pesos(p.paga)} por ${u}, sin IVA.\n\n${paso}\n\n${cumplio ? 'Cumplió, por eso se queda.' : 'No llegó, pero se queda con ese precio.'} De aquí en adelante es su precio normal, y si la lista cambia, cambia con ella. Si pide más descuento, que sea a cambio de comprar más.`,
    cliente: `Te confirmo que te dejamos ${prod} en ${pesos(p.paga)} por ${u}, más IVA.\n\nSi más adelante buscas un mejor precio, dime cuánto volumen adicional puedes comprar al mes y lo revisamos.`,
    factura: `${cli} se queda con ${porciento(p.dado_pct)} de descuento sobre la lista en ${conClave(x, p)}, hoy ${pesos(p.paga)} por ${u}, sin IVA. Ya no tiene fecha para terminar.\n\nConfírmame cuando quede listo.`,
  };
}

/** Un descuento que ya terminó: que regrese al precio de antes, que se renueve con fecha o que se quede. Se anota hasta que la persona lo guarda. */
function renegocia(e, c, x, directo) {
  const T = deTodo(e, c), a = T.al.get(x.id) ?? { cuesta: 0, cobras: 0, trae: 0, si_vuelve: 0, conviene: 'regresa', de_mas: 0, volumen: 0, ya_compraba: 0, va: 'igual' }, p = precios(e.base, x), V = p.varios, u = p.unidad, M = medida(x), quien = corto(x.cliente.nombre), cumplio = x.estado === 'cumplio', otra = pideOtro(e.base, x), otro = elOtroTrato(e.base, x), hasta = elMes(c, e.base.mesHoy + MESES_DE_RENOVAR), cabeza = { titulo: `¿Qué haces con ${quien}?`, sub: `${mayuscula(cubre(x))}. ${x.sin_termino ? 'Su descuento no tiene fecha de término.' : `Su descuento terminó en ${mesDicho(c, x.vigencia.hasta)}.`}` };
  const hoja = v.abreHoja({ ...cabeza, cuerpo: v.espera(3) }), firma = p.paga_abajo ? ` ${V ? `${mayuscula(cuantosProductos(p.abajo.length))} ${p.abajo.length === 1 ? 'queda' : 'quedan'}` : 'Queda'} abajo del mínimo${p.con_firma ? ': lo firma la dirección general por escrito' : ''}.` : '', cuesta = a.puesto ? `Te cuesta ${monto(a.cuesta)} al mes${a.trae ? ` y lo adicional que compra te deja ${monto(a.trae)}` : ', y no compra más que antes'}.` : 'Lo paga desde su próximo pedido.';
  const opcion = {
    regresa: { texto: p.al_minimo ? `Súbelo a ${pesos(p.regresa)}, tu precio mínimo` : 'Regrésale el precio de antes', nota: `${p.al_minimo ? `Su precio de antes, ${pesos(p.de_antes)}, ya quedó abajo. ` : ''}${mayuscula(deAcuerdo(p))}.${p.suben.length ? ` En ${cuantosProductos(p.suben.length)} le toca tu mínimo, porque su precio de antes ya quedó abajo.` : ''} ${!a.puesto ? 'Hoy no te cuesta, porque no ha comprado.' : `Cobrarías ${monto(a.cobras)} más al mes si compra igual.${a.trae ? ` Si vuelve a lo de antes, ${a.si_vuelve < 0 ? `te deja ${monto(-a.si_vuelve)} menos` : `te deja ${monto(a.si_vuelve)} más`}.` : ''}`}`, icono: 'regreso', alTocar: () => textos('regresa') },
    otro_trato: otro && { texto: 'Ofrécele otro trato', nota: `Paga ${pesos(p.paga)} solo en lo que pase de ${elTope(otro.desde, u, MESES_DE_RENOVAR)}, y ${pesos(p.regresa)} en lo demás. Recuperas ${monto(otro.recuperas)} al mes y el cliente mantiene el incentivo para comprar más.${e.no_quiso?.[x.id] ? ' Ya se lo ofreciste y no aceptó.' : ''}`, icono: 'cambio', alTocar: () => textos('otro_trato') },
    renueva: { texto: `Renuévaselo por ${mesesEnLetra(MESES_DE_RENOVAR)}`, nota: `Sigue ${V ? `con ${p.con_paga}` : `en ${pesos(p.paga)}`} hasta ${hasta}, si compra ${cant(prometidoAlMes(x), M)} al mes, como prometió. ${a.puesto ? cuesta.replace('Te cuesta', 'Con lo que compra hoy te cuesta') : cuesta}${firma}`, icono: 'calendario', alTocar: () => textos('renueva') },
    se_queda: { texto: 'Déjaselo sin fecha', nota: `Sigue ${V ? `con ${p.con_paga} y esos son sus precios normales` : `en ${pesos(p.paga)} y ese es su precio normal`}.${cumplio || a.conviene === 'se_queda' ? '' : ` ${cuesta}`}${firma}`, icono: 'si', alTocar: () => textos('se_queda') },
  };
  // Abajo del mínimo no hay precio sin fecha: la dirección general lo firma con fecha de término
  const orden = (a.conviene === 'se_queda' ? ['renueva', 'otro_trato', 'regresa', 'se_queda'] : cumplio || p.paga_abajo ? ['regresa', 'otro_trato', 'renueva', 'se_queda'] : ['regresa', 'otro_trato', 'se_queda']).filter((k) => opcion[k] && (k !== 'se_queda' || !p.paga_abajo)), saber = [{ texto: contraLoPrometido(x), tono: cumplio ? 'bien' : 'mal' }, a.puesto && { texto: a.poco_tiempo ? unMesNoBasta(c, x, a, M) : `${compraAhora(a, M)}.`, tono: a.va === 'mas' ? 'bien' : a.va === 'menos' ? 'mal' : 'gris' }, delMinimo(p, a) && { texto: delMinimo(p, a), tono: 'mal' }, otra && { texto: `Ya te volvió a pedir descuento${esVarios(x) ? '' : ' en este producto'}. Contéstale en esa solicitud y resuelves las dos cosas.`, tono: 'cuidado', icono: 'etiqueta', href: c.liga('solicitud', otra.id), alTocar: () => hoja.cierra() }, T.no.casos > 1 && { texto: T.no.texto, tono: 'azul', icono: 'clientes' }].filter(Boolean);
  // A quien cumplió y no le conviene quedarse igual no se le recomienda una sola cosa: se le renueva o se le regresa
  const mejor = T.al.get(x.id) && (!cumplio || a.conviene === 'se_queda') ? orden[0] : null, oferta = (accion) => accion === 'otro_trato' && decidido(e, c, x)?.estado !== 'otro_trato', marcada = (k) => (k === mejor ? { ...opcion[k], texto: [opcion[k].texto, ' ', crea('span.p-op-mejor', null, 'Te conviene')] } : opcion[k]);
  const pregunta = () => hoja.pon({ ...cabeza, cuerpo: [v.panel({}, v.opciones(orden.map(marcada)), a.puesto && crea('div.p-h-dos', null, verCuenta(a.cuenta, c, otro ? { texto: p.al_minimo ? 'La cuenta de subirlo' : 'La cuenta de regresarlo' } : undefined), otro && verCuenta(otro.cuenta, c, { texto: 'La cuenta del otro trato' }))), v.panel({ titulo: 'Antes de decidir' }, puntos(saber))] });
  const DICE = V ? { regresa: () => `Pediste regresarle los precios a ${quien}: ${p.con_regresa} en ${cubre(x)} desde ${elMes(c, e.base.mesHoy + 1)}`, renueva: () => `Le renuevas ${p.con_el} a ${quien} en ${cubre(x)} hasta ${hasta}`, se_queda: () => `Le dejas ${p.con_el} a ${quien} en ${cubre(x)}` } : { regresa: () => `Pediste ${p.al_minimo ? 'subirle' : 'regresarle'} el precio a ${quien}: ${pesos(p.regresa)} por ${u} desde ${elMes(c, e.base.mesHoy + 1)}`, otro_trato: () => `Le ofreciste otro trato a ${quien}: ${pesos(p.paga)} por ${u} solo en lo que pase de ${elTope(otro.desde, u, MESES_DE_RENOVAR)}`, renueva: () => `Le renuevas el descuento a ${quien} hasta ${hasta}: ${pesos(p.paga)} por ${u}`, se_queda: () => `Le dejas el precio a ${quien}: ${pesos(p.paga)} por ${u}` };
  function textos(accion, para = accion === 'regresa' || (accion === 'otro_trato' && !oferta(accion)) ? 'factura' : 'vendedor') {
    const t = textosDe(e, c, x, accion), NOTA = { vendedor: `Para ${pila(x.vendedor.nombre)}, que es quien se lo dice al cliente.`, cliente: 'Este se lo puedes mandar al cliente.', factura: oferta(accion) ? 'Mándalo cuando el cliente acepte.' : 'Para quien actualiza los precios en tu sistema. La app no los cambia.' }, F = { id: 'factura', nombre: 'Facturación' }, VEN = { id: 'vendedor', nombre: 'Vendedor' }, C = { id: 'cliente', nombre: 'Cliente' }, ya = accion === 'otro_trato' && !oferta(accion);
    hoja.pon({ titulo: (V ? { regresa: `${quien} regresa ${p.regresa_pct === null ? 'a sus precios de antes' : p.regresa_pct ? `a ${porciento(p.regresa_pct)}` : 'a precio de lista'}`, renueva: `${quien} sigue con ${p.dado_pct === null ? 'su descuento' : porciento(p.dado_pct)} hasta ${hasta}`, se_queda: `${quien} se queda con ${p.dado_pct === null ? 'su descuento' : porciento(p.dado_pct)}` } : { regresa: `${quien} ${p.al_minimo ? 'sube' : 'regresa'} a ${pesos(p.regresa)}`, otro_trato: `Otro trato para ${quien}`, renueva: `${quien} sigue en ${pesos(p.paga)} hasta ${hasta}`, se_queda: `${quien} se queda en ${pesos(p.paga)}` })[accion], sub: V ? `Descuento en ${cubre(x)}` : `${mayuscula(que(x.productos[0]))}, precio por ${u} sin IVA`, regresar: ya ? null : pregunta,
      cuerpo: [v.segmentos({ nombre: 'Para quién es el texto', opciones: oferta(accion) ? [VEN, C, F] : [F, VEN, C], elegida: para, alCambiar: (id) => textos(accion, id) }), nota(NOTA[para]), v.mensaje({ texto: t[para], medios: ['whatsapp', 'copiar'] })],
      botones: ya ? null : [v.boton({ texto: accion === 'regresa' ? 'Ya lo pedí' : oferta(accion) ? 'Ya se lo ofrecí' : 'Ya les avisé', icono: 'si', tipo: 'fuerte', alTocar: () => { hoja.cierra(); c.anota({ clase: 'renegocia', datos: { solicitud: x.id, accion: accion === 'renueva' ? 'se_queda' : accion, ...(accion === 'renueva' && { renueva: MESES_DE_RENOVAR }), ...(accion === 'otro_trato' && { desde_volumen: otro.desde, meses: MESES_DE_RENOVAR }) }, dice: DICE[accion]() }); } })] });
  }
  if (directo) textos(directo); else pregunta();
}

/** Regresar varios precios de una vez. Vienen prendidos los que conviene regresar; los demás se prenden a mano. Salen el mensaje de facturación y uno para cada vendedor, y se anota junto, para que «Deshacer» los quite juntos. */
function regresaVarios(e, c, T) {
  const todos = [...T.regresar, ...T.dejar, ...T.cumplieron], van = new Set(T.regresar.map((x) => x.id)), mes = elMes(c, e.base.mesHoy + 1), desde = primeroDe(c, e.base.mesHoy + 1), los = () => todos.filter((x) => van.has(x.id)), P = new Map(todos.map((x) => [x.id, precios(e.base, x)])), hoja = v.abreHoja({ titulo: 'Regresa varios precios', cuerpo: v.espera(4) });
  const cobras = () => siLosRegresas(e.base, los()), baja = (x) => (P.get(x.id).varios ? deAcuerdo(P.get(x.id)) : `de ${pesos(P.get(x.id).paga)} a ${pesos(P.get(x.id).regresa)}`);
  const nota_ = (x) => { const a = T.al.get(x.id), p = P.get(x.id); return [`${mayuscula(cubre(x))}, ${baja(x)}${p.al_minimo ? ', tu precio mínimo: el de antes ya quedó abajo' : ''}.`, p.suben.length > 0 && `En ${cuantosProductos(p.suben.length)} le toca tu mínimo.`, x.sin_termino && 'No tiene fecha de término.', a.puesto ? `${conSigno(a.cobras)} al mes.` : 'No ha vuelto a comprar.', a.puesto && a.conviene === 'se_queda' && `Te conviene dejárselo: lo adicional que compra te deja ${monto(a.trae)}.`, pideOtro(e.base, x) && 'Tiene otra solicitud sin contestar.', p.regresa_abajo && `${p.varios ? 'Con ese descuento hay productos abajo del mínimo' : `Ese precio queda abajo del mínimo de ${pesos(p.minimo)}`}${p.con_firma ? ': lo firma la dirección general' : ''}.`].filter(Boolean).join(' '); };
  function escoge() {
    const total = crea('b'), son = crea('span'), sigue = v.boton({ texto: 'Ver los mensajes', icono: 'mensaje', tipo: 'fuerte', alTocar: () => textos('factura') });
    const pon = () => { const n = van.size; total.textContent = `${conSigno(cobras().igual)} al mes`; son.textContent = n ? `${mayuscula(cuantosPrecios(n))}, si ${n === 1 ? 'compra' : 'compran'} igual` : 'No has escogido ninguno'; sigue.disabled = !n; }; pon();
    const llaves = (l) => l.map((x) => v.interruptor({ texto: corto(x.cliente.nombre), nota: nota_(x), prendido: van.has(x.id), alCambiar: (si) => { van[si ? 'add' : 'delete'](x.id); pon(); } })), quietos = T.regresar.filter((x) => !T.al.get(x.id).puesto).length;
    hoja.pon({ titulo: 'Regresa varios precios', sub: `${todos.some((x) => x.sin_termino) ? '' : 'Su descuento ya terminó. '}Escoge los que quieras regresar a su precio de antes.`, cuerpo: [
      crea('div.v-panel.p-h-total', null, crea('div.v-suma', null, son, total)),
      T.regresar.length + T.dejar.length > 0 && v.panel({ clase: 'p-h-varios', titulo: 'No compraron lo que prometieron' }, llaves([...T.regresar, ...T.dejar]), quietos > 0 && nota(`${quietos === 1 ? 'Uno no ha' : `${mayuscula(enLetra(quietos))} no han`} vuelto a comprar. Si lo${quietos === 1 ? '' : 's'} regresas ahora, su próximo pedido ya sale al precio de antes.`)),
      T.cumplieron.length > 0 && v.panel({ clase: 'p-h-varios', titulo: 'Cumplieron y ya terminó', sub: 'Compraron lo que prometieron. Renuévales el descuento desde su ficha o regrésales el precio aquí.' }, llaves(T.cumplieron))], botones: [sigue] });
  }
  /** Un renglón por precio. A facturación le sirve el descuento que hay que quitar y el que toca; al vendedor, el precio y lo que pasó. */
  const factura = () => { const l = los(), uno = l.length === 1; return `${l.some((x) => x.sin_termino) ? uno ? 'Este descuento se acaba' : 'Estos descuentos se acaban' : uno ? 'Este descuento ya terminó' : 'Estos descuentos ya terminaron'}. A partir del ${desde}, factura con ${uno ? 'este precio' : 'estos precios'}, sin IVA:\n\n${l.map((x) => { const p = P.get(x.id); return p.varios ? `${x.cliente.nombre}: ${pideDeVarios(e.base, x, p, x.sin_termino ? '' : ' que terminó')}` : `${x.cliente.nombre}, ${conClave(x, p)}: ${paraFacturar(p, x.sin_termino ? '' : undefined)}.${p.al_minimo ? ` ${siSubeLaLista(p)}` : ''}`; }).join('\n\n')}\n\n${l.some((x) => !P.get(x.id).al_minimo) ? `Si la lista sube, ${uno ? 'su precio sube' : l.some((x) => P.get(x.id).al_minimo) ? 'los demás precios suben' : 'estos precios suben'} con ella. ` : ''}Confírmame cuando ${uno ? 'quede listo' : 'queden listos'}.`; };
  const alVendedor = (l) => `${pila(l[0].vendedor.nombre)}, a partir del ${desde} ${l.length === 1 ? 'le quitamos el descuento a este cliente' : 'les quitamos el descuento a estos clientes'}${l.some((x) => x.sin_termino) ? '' : ', porque ya terminó'}:\n\n${l.map((x) => `${x.cliente.nombre}, ${elProducto(x)}: ${baja(x)}${P.get(x.id).varios ? '' : ` por ${P.get(x.id).unidad}, sin IVA`}${P.get(x.id).al_minimo ? '. Es nuestro mínimo: su precio de antes ya quedó abajo' : P.get(x.id).suben.length ? `. En ${cuantosProductos(P.get(x.id).suben.length)} le toca nuestro mínimo` : ''}. ${x.estado === 'cumplio' ? 'Sí compró lo que prometió.' : `Prometió ${sola(x.meses[0].prometido, medida(x))} al mes y compró ${sola(x.promedio_mes, medida(x))}.`}`).join('\n\n')}\n\n${l.length === 1 ? 'Avísale' : 'Avísales'} antes de su próximo pedido. Si ${l.length === 1 ? '' : 'alguno '}quiere otra vez ese precio, lo vemos a cambio de que compre más.`;
  function textos(para) {
    const grupos = [...Map.groupBy(los(), (x) => x.vendedor.id).values()].sort((a, z) => z.length - a.length), k = cobras();
    hoja.pon({ titulo: van.size === 1 ? 'Pídele a facturación que regrese un precio' : `Pídele a facturación que regrese ${cuantosPrecios(van.size)}`, sub: k.igual ? `Cobrarías ${monto(k.igual)} más al mes si compran igual${k.trae ? `. Si vuelven a comprar lo de antes, ${k.vuelven < 0 ? `te dejan ${monto(-k.vuelven)} menos` : `te dejan ${monto(k.vuelven)} más`}` : ''}` : null, regresar: escoge,
      cuerpo: [v.segmentos({ nombre: 'Para quién es el texto', opciones: [{ id: 'factura', nombre: 'Facturación' }, { id: 'vendedores', nombre: grupos.length === 1 ? 'Vendedor' : 'Vendedores' }], elegida: para, alCambiar: textos }),
        ...(para === 'factura' ? [nota('Para quien actualiza los precios en tu sistema. La app no los cambia.'), v.mensaje({ texto: factura(), medios: ['whatsapp', 'copiar'] })]
          : [nota('Cada quien recibe solo lo de sus clientes.'), v.panel({}, v.opciones(grupos.map((l) => ({ texto: l[0].vendedor.nombre, nota: l.map((x) => corto(x.cliente.nombre)).join(', '), icono: 'mensaje', alTocar: () => uno(l) }))))])],
      botones: [v.boton({ texto: van.size === 1 ? 'Ya lo pedí' : 'Ya los pedí', icono: 'si', tipo: 'fuerte', alTocar: guarda })] });
  }
  const uno = (l) => hoja.pon({ titulo: `Para ${pila(l[0].vendedor.nombre)}`, sub: `${mayuscula(cuantosPrecios(l.length))}`, regresar: () => textos('vendedores'), cuerpo: v.mensaje({ texto: alVendedor(l), medios: ['whatsapp', 'copiar'] }), botones: [v.boton({ texto: 'Listo', icono: 'si', tipo: 'fuerte', alTocar: () => textos('vendedores') })] });
  function guarda() {
    const l = los(), p = P.get(l[0].id); hoja.cierra();
    c.anota({ clase: 'renegocia', datos: { solicitudes: l.map((x) => x.id), accion: 'regresa' }, dice: l.length === 1 ? `Pediste regresarle ${p.varios ? 'los precios' : 'el precio'} a ${corto(l[0].cliente.nombre)}: ${p.con_regresa}${p.varios ? ` en ${cubre(l[0])}` : ''} desde ${mes}` : `Pediste regresar ${cuantosPrecios(l.length)} desde ${mes}` });
  }
  escoge();
}

/** Se pidió regresar uno o varios precios y salieron con el descuento. l: [[x, lo que comprobó compruebaRegreso]]. */
function insiste(e, c, l) {
  const uno = l.length === 1, [x, d] = l[0], quien = corto(x.cliente.nombre), fechas = [...new Set(l.map(([, y]) => y.dia))];
  // Lo que se pidió fue con la lista de ese día: si después subió, le toca más
  const alza = (y) => (y.lista_alza_pct > 0 ? `Con el alza de ${elMes(c, y.lista_alza_mes ?? y.mes)} debía` : 'Debía'), P = new Map(l.map(([z]) => [z.id, precios(e.base, z)])), renglon_ = ([z, y]) => (P.get(z.id).varios ? `${z.cliente.nombre}, ${cubre(z)}. ${losMalos(z, y)}` : `${z.cliente.nombre}, ${conClave(z, P.get(z.id))}. ${alza(y)} salir a ${pesos(y.deberia)} y salió a ${pesos(y.precio)}.`);
  // Con varios productos, solo los que siguen saliendo mal
  const losMalos = (z, y) => { const m = y.productos.filter((q) => !q.regreso), clave = (q) => e.base.productos.get(q.producto)?.clave ?? ''; return `${m.length === 1 ? 'Este producto sigue' : 'Estos productos siguen'} saliendo con el descuento:\n${m.length <= TOPE_DE_RENGLONES ? m.map((q) => `${que(z.productos.find((k) => k.id === q.producto))} ${clave(q)}: debía salir a ${pesos(q.deberia)} por ${q.unidad} y salió a ${pesos(q.precio)}`).join('\n') : m.map((q) => `${clave(q)} a ${pesos(q.deberia)}`).join(', ')}`; }, V = P.get(x.id).varios;
  const texto = uno && V ? `El ${elDia(c, d.dia)} te pedí quitarle el descuento a ${x.cliente.nombre} en ${cubre(x)}. ${losMalos(x, d)}\n\nSon precios sin IVA. ¿Los cambias hoy y me confirmas?`
    : uno ? `El ${elDia(c, d.dia)} te pedí quitarle el descuento a ${x.cliente.nombre} en ${conClave(x, precios(e.base, x))}. ${alza(d)} salir a ${pesos(d.deberia)} por ${precios(e.base, x).unidad}, sin IVA, y en ${elMes(c, d.mes)} salió a ${pesos(d.precio)}.\n\n¿Lo cambias hoy y me confirmas?`
    : `${fechas.length === 1 ? `El ${elDia(c, fechas[0])} te pedí` : 'Ya te había pedido'} quitarles el descuento a estos clientes y siguen saliendo con él. Precios sin IVA:\n\n${l.map(renglon_).join('\n\n')}\n\n¿Los cambias hoy y me confirmas?`;
  const hoja = v.abreHoja({ titulo: uno ? 'Vuelve a pedirlo' : `Vuelve a pedir ${cuantosPrecios(l.length)}`, sub: uno && V ? `${siguenMal(d)}. Te ha costado ${monto(d.ha_costado)}` : uno ? `${quien} sigue pagando ${pesos(d.precio)}` : `Desde que los pediste te han costado ${monto(suma(l, ([, y]) => y.ha_costado))}`, cuerpo: [nota('Para quien actualiza los precios en tu sistema. La app no los cambia.'), v.mensaje({ texto, medios: ['whatsapp', 'copiar'] })],
    botones: [v.boton({ texto: uno ? 'Ya lo volví a pedir' : 'Ya los volví a pedir', icono: 'si', tipo: 'fuerte', alTocar: () => { hoja.cierra(); c.anota({ clase: 'renegocia', datos: uno ? { solicitud: x.id, accion: 'regresa' } : { solicitudes: l.map(([z]) => z.id), accion: 'regresa' }, dice: uno && V ? `Volviste a pedir que ${quien} regrese a sus precios de antes en ${cubre(x)}` : uno ? `Volviste a pedir que ${quien} regrese a ${pesos(d.deberia)} por ${precios(e.base, x).unidad}` : `Volviste a pedir que regresen ${cuantosPrecios(l.length)}` }); } })] });
}

/** Se ofreció otro trato y las facturas siguen con el descuento en toda la compra. Conserva la fecha en que termina. */
function insisteTrato(e, c, x, d) {
  const p = precios(e.base, x), u = p.unidad, quien = corto(x.cliente.nombre), desde = elTope(d.desde_volumen, u, d.meses);
  const texto = `El ${elDia(c, d.dia)} te pedí cambiar el descuento de ${x.cliente.nombre} en ${conClave(x, p)}: ${pesos(p.paga)} por ${u} solo en lo que pase de ${desde}, y ${pesos(p.regresa)} en lo demás, sin IVA. En ${elMes(c, d.mes)} salió a ${pesos(d.sale)} y le tocaban ${pesos(d.debia)} en promedio.\n\n¿Lo cambias hoy y me confirmas?`;
  const hoja = v.abreHoja({ titulo: 'Vuelve a pedirlo', sub: `Desde que lo pediste te ha costado ${monto(d.ha_costado)}`, cuerpo: [nota('Para quien actualiza los precios en tu sistema. La app no los cambia.'), v.mensaje({ texto, medios: ['whatsapp', 'copiar'] })],
    botones: [v.boton({ texto: 'Ya lo volví a pedir', icono: 'si', tipo: 'fuerte', alTocar: () => { hoja.cierra(); c.anota({ clase: 'renegocia', datos: { solicitud: x.id, accion: 'otro_trato', desde_volumen: d.desde_volumen, meses: Math.max(1, d.hasta - e.base.mesHoy), acepto: c.dia }, dice: `Volviste a pedir el trato de ${quien}: el descuento, solo en lo que pase de ${desde}` }); } })] });
}

/** Un mensaje para el vendedor. No se anota nada. */
const alVendedorLe = (x, sub, texto) => v.abreHoja({ titulo: `Avísale a ${pila(x.vendedor.nombre)}`, sub, cuerpo: v.mensaje({ texto, medios: ['whatsapp', 'copiar'] }) });

/** Un descuento en curso va atrasado, o compra menos de lo que quedó. */
function avisa(e, c, x) {
  const u = x.productos[0].unidad, M = medida(x), r = x.ritmo, faltan = r.meses_que_faltan, trato = esPlazo(x) ? 'acuerdo' : 'descuento', p = precios(e.base, x);
  if (yaNoLlega(x)) return alVendedorLe(x, `${corto(x.cliente.nombre)} ya no va a llegar a lo que prometió`, `${pila(x.vendedor.nombre)}, ${x.cliente.nombre} ya no va a llegar a lo que prometió en ${elProducto(x)}: ${cant(x.meses[0].prometido, M)} al mes, y compra ${sola(r.compra_al_mes, M)}.\n\nAvísale que en ${elMes(c, x.vigencia.hasta + 1)} regresa a ${esPlazo(x) ? `${numero(x.solicitud.plazo_actual)} días para pagar` : p.varios ? p.con_regresa : `su precio de antes${p.regresa_abajo ? '' : `, ${pesos(p.regresa)} por ${u}, sin IVA`}`}. Si quiere conservar el ${trato}, que te diga cuánto sí puede comprar y lo vemos.`);
  alVendedorLe(x, `${corto(x.cliente.nombre)} va en ${porciento(x.pct, 0)} de lo que ${x.sigue_igual ? 'quedó de comprar' : 'prometió'}`, `${pila(x.vendedor.nombre)}, ${x.cliente.nombre} va atrasado con su ${trato} en ${elProducto(x)}. ${x.sigue_igual ? 'Quedó de seguir en' : 'Prometió'} ${cant(x.meses[0].prometido, M)} al mes y compra ${sola(r.compra_al_mes, M)}.\n\nPara cumplir necesita comprar ${sola(r.falta_al_mes, M)} ${faltan === 1 ? 'en el mes que falta' : `en cada uno de los ${mesesEnLetra(faltan)} que faltan`}.\n\nHáblale hoy y dime cuánto va a pedir. Si no llega, al terminar ${esPlazo(x) ? `regresa a ${numero(x.solicitud.plazo_actual)} días para pagar` : 'le regresamos el precio de antes'}.`);
}
/** El trato espera a que pague lo vencido: si sigue comprando y cuánto debe. */
function recuerda(e, c, x) {
  const p = precios(e.base, x), dice = mientrasEspera(x, c)?.replace('cuando le contestaste', 'cuando le contestamos'), que_ = esPlazo(x) ? `los ${x.solicitud.decision.plazo ?? x.solicitud.plazo_pedido} días para pagar` : p.varios ? p.con_el : `el ${loDado(x, p)} de descuento`;
  alVendedorLe(x, `${corto(x.cliente.nombre)} todavía no paga lo vencido`, `${pila(x.vendedor.nombre)}, a ${x.cliente.nombre} le autorizamos ${que_} en ${elProducto(x)},${enLoQuePase(x) && ` solo ${enLoQuePase(x)},`} pero no empieza hasta ${x.falta.replace(/ y que /g, ' y ')}.\n\n${dice ?? (x.cliente.vencido ? `Debe ${monto(x.cliente.vencido)} que ya se vencieron, con IVA.` : 'Todavía no lo paga.')}\n\nHáblale hoy y dime qué día paga${x.mientras?.bajo && !x.mientras.detenido ? ' y por qué bajó su compra' : ''}.`);
}
/** La lista cambió y su precio con ella: el cliente se tiene que enterar antes de ver la factura. */
function avisaDelAlza(e, c, x) {
  const l = x.cambio_de_lista, u = x.productos[0].unidad, sube = l.a > l.de;
  alVendedorLe(x, `El precio de ${corto(x.cliente.nombre)} ${sube ? 'subió' : 'bajó'} con tu lista`, `${pila(x.vendedor.nombre)}, la lista ${sube ? 'subió' : 'bajó'} ${porciento(Math.abs(l.alza_pct))} en ${elMes(c, l.mes)}. A ${x.cliente.nombre} le toca el mismo descuento, así que su precio en ${elProducto(x)} pasó de ${pesos(l.de)} a ${pesos(l.a)} por ${u}${enLoQuePase(x) && ` ${enLoQuePase(x)}`}, sin IVA.${enLoQuePase(x) && ` Lo demás lo paga a ${pesos(precios(e.base, x).antes)}.`}\n\n${yaLoVio(x) ? 'Ya se le facturó así. Si no se lo has dicho, háblale hoy.' : 'Avísale antes de que vea la factura.'}`);
}
