// Del formato de DATOS.md (tablas con fechas y claves de verdad) a lo que recibe prepara() del motor. Corre igual en Node y en el navegador.
//
//   const e = entradasDe(tablas, { hoy: '2026-12-24' });    // hoy es opcional: si no va, la fecha de la computadora, o la del ejemplo si son sus datos
//   const base = prepara(e);
//   e.supuestos       lo que la app está suponiendo, en frases para enseñarlas
//   e.faltan_meses    cuántos meses completos faltan por cargar; con más de cero, la pantalla lo dice
//
// Aquí se resuelve lo que en los archivos de una empresa casi siempre pasa: la clave repetida, el mes a medias, el costo que cambió,
// el mínimo que sale de un margen, el flete que solo se sabe en porcentaje. Las cuentas las hace el motor; esto solo le acomoda los datos.
import { analiza, diaDeFecha, mesDeFecha, mesesNaturales, minuscula, monto, numero, pesos, plazoAcordado, redondea, valorEn } from '../motor/logica.js';
import { nombreDelMes } from '../motor/formato.js';

const dos = (n) => String(n).padStart(2, '0');
export const fechaDeDia = (dia) => new Date(dia * 864e5).toISOString().slice(0, 10);
export const fechaDeMes = (mes) => `${Math.floor(mes / 12)}-${dos((mes % 12) + 1)}-01`;
/** 24322 → «noviembre de 2026». Con { anio: false }, «noviembre». */
export const nombreDeMes = (mes, { anio = true } = {}) => `${nombreDelMes((mes % 12) + 1)}${anio ? ` de ${Math.floor(mes / 12)}` : ''}`;
/** Las cuentas mes por mes del motor dicen «mes 24322». Esto les pone el nombre. */
export const conNombresDeMes = (cuenta) => (cuenta ? { ...cuenta, renglones: cuenta.renglones.map((r) => (Number.isInteger(r.mes) ? { ...r, concepto: nombreDeMes(r.mes) } : r)) } : cuenta);
/** Un precio que cambia antes del día 16 rige ese mes; después, desde el siguiente. Las cuentas van por mes completo. */
export const mesQueRige = (fecha) => mesDeFecha(fecha) + (Number(fecha.slice(8, 10)) > 15 ? 1 : 0);
/** «2026-11» como el número de mes que usa el motor. Si no es un mes, nulo. */
export const mesEscrito = (x) => (Number.isInteger(x) ? x : /^\d{4}-(0[1-9]|1[0-2])(-\d\d)?$/.test(x ?? '') ? mesDeFecha(`${x.slice(0, 7)}-01`) : null);

const hay = (x) => x !== null && x !== undefined && x !== '';
const num = (x) => (hay(x) && Number.isFinite(Number(x)) ? Number(x) : null);
/** Un campo que solo viaja si viene: { ...si('linea', 'A') } */
const si = (campo, valor) => (valor === null || valor === undefined ? {} : { [campo]: valor });
/** Aplica una cuenta a un número o a cada tramo de una historia. */
const enCada = (v, f) => (v === null ? null : Array.isArray(v) ? v.map((x) => ({ desde: x.desde, valor: f(x.valor) })) : f(v));
/** El precio mínimo que sale del margen más bajo que acepta la persona, al centavo de arriba: costo ÷ (1 − margen).
 *  Si ese margen es ya después de flete y bonificaciones, el precio también tiene que cubrirlos: costo ÷ (1 − margen − cargos), con los cargos como parte de lo facturado.
 *  Costo de $58 y margen de 20%: $72.50. Si además se le van 10 de cada $100 en flete y bonificaciones: 58 ÷ 0.70 = $82.86. Sin precio que alcance, nulo. */
export const minimoDe = (costo, margen_pct, cargos_pct = 0) => { const queda = 100 - margen_pct - cargos_pct; return queda > 0 ? Math.ceil((costo * 10000) / queda - 1e-6) / 100 : null; };
/** «Cliente 45» que en realidad es el 12: se sigue la cadena hasta el último. */
function deQuien(tabla) {
  const de = new Map((tabla ?? []).filter((x) => hay(x.mismo_que)).map((x) => [String(x.id), String(x.mismo_que)]));
  return (id) => { let x = String(id); const vistos = new Set(); while (de.has(x) && !vistos.has(x)) { vistos.add(x); x = de.get(x); } return x; };
}
/** Los meses que la persona confirmó en cero, como «2026-11». Los dice en `control`; en la página ya armada, que no lleva el control, vienen en `meses_en_cero`. */
export const enCero = (t) => [...new Set([...(Array.isArray(t.control) ? t.control : []).filter((c) => num(c?.facturado) === 0).map((c) => c.mes), ...(t.meses_en_cero ?? [])].map(mesEscrito).filter((m) => m !== null))].map((m) => fechaDeMes(m).slice(0, 7));
/** El último mes completo de los datos, el mes que corre para la app y cuántos meses completos faltan por cargar. La empresa de ejemplo trae su propia fecha, en `hoy`: así enseña siempre lo mismo.
 *  Un mes sin ninguna venta casi siempre es un archivo que falta. Si es el último y nadie ha confirmado que fue cero, las cuentas se quedan en el anterior.
 *  en_cero: los meses sin ventas que la persona confirmó.   sin_confirmar: los que hay que preguntarle. */
export function calendario(tablas, hoy = tablas.hoy ?? fechaDeDia(Math.floor((Date.now() - new Date().getTimezoneOffset() * 60000) / 864e5))) {
  const hasta = tablas.datos_hasta, m = mesDeFecha(hasta), cerrado = fechaDeMes(mesDeFecha(fechaDeDia(diaDeFecha(hasta) + 1))) !== fechaDeMes(m) ? m : m - 1;
  const con = new Set((tablas.ventas ?? []).map((v) => mesEscrito(v?.fecha)).filter((x) => x !== null)), ceros = new Set(enCero(tablas).map(mesEscrito)), en_cero = [], sin_confirmar = [];
  if (con.size) for (let x = Math.min(...con); x <= cerrado; x += 1) if (!con.has(x)) (ceros.has(x) ? en_cero : sin_confirmar).push(x);
  let completo = cerrado; while (sin_confirmar.includes(completo)) completo -= 1; const corre = completo + 1;
  const [a, b] = [diaDeFecha(fechaDeMes(corre)), diaDeFecha(fechaDeMes(corre + 1)) - 1], real = diaDeFecha(hoy);
  return { hoy_real: hoy, dia_real: real, ultimo_completo: completo, mes_que_corre: corre, hoy: Math.min(b, Math.max(a, real)), faltan_meses: Math.max(0, mesDeFecha(hoy) - corre), en_cero, sin_confirmar };
}
/** Lo que hay que preguntar por los meses sin ninguna venta, y qué hacen las cuentas mientras. Nulo si no falta ninguno. */
export function porConfirmar({ sin_confirmar: v, ultimo_completo: u }) {
  if (!v.length) return null; const dice = (l) => l.map((m) => nombreDeMes(m)).join(', ').replace(/, ([^,]*)$/, ' y $1'), antes = v.filter((m) => m < u);
  return `No hay ninguna venta en ${dice(v)}. ¿Falta el archivo o de verdad no se vendió nada? Mientras no se sepa, ${[v.at(-1) > u && `las cuentas llegan a ${nombreDeMes(u)}`, antes.length > 0 && `${antes.length === 1 ? 'ese mes cuenta' : 'esos meses cuentan'} en cero${v.length > antes.length ? `: ${dice(antes)}` : ''}`].filter(Boolean).join(' y ')}.`;
}

/** Las ventas por mes: junta los renglones iguales en cliente, producto, precio y lista. Los totales quedan iguales al centavo y la app abre más rápido.
 *  Por eso, en las pantallas, una venta es lo que un cliente compró de un producto en el mes al mismo precio, no cada factura. */
function juntaVentas(ventas = [], cl = String, pr = String) {
  const junto = new Map(); let sinCantidad = 0, pesosSinCantidad = 0;
  for (const v of ventas) {
    const cantidad = num(v.cantidad), importe = num(v.importe) ?? (num(v.precio) === null || cantidad === null ? null : cantidad * num(v.precio));
    if (!cantidad) { sinCantidad += 1; pesosSinCantidad += importe ?? 0; continue; }
    if (importe === null) continue;
    const mes = mesDeFecha(v.fecha), cliente = cl(v.cliente), producto = pr(v.producto), lista = num(v.lista), k = `${mes}|${cliente}|${producto}|${redondea(importe / cantidad)}|${lista ?? ''}|${cantidad > 0}`;
    const x = junto.get(k) ?? junto.set(k, { mes, cliente, producto, cantidad: 0, importe: 0, lista, bonificacion: 0, notas: 0, flete: 0 }).get(k);
    x.cantidad += cantidad; x.importe += importe; for (const c of ['bonificacion', 'notas', 'flete']) x[c] += num(v[c]) ?? 0;
  }
  // A la millonésima, para que junte igual aquí que dentro de la página
  return { juntas: [...junto.values()].map((x) => ({ ...x, cantidad: redondea(x.cantidad, 6), importe: redondea(x.importe, 6) })), sinCantidad, pesosSinCantidad };
}
/** Las mismas tablas con las ventas ya por mes y sin lo que la app no usa (folios, RFC, notas de la revisión). Es lo que se guarda dentro de la página. */
export function compacta(tablas) {
  const { control, revisado, ...t } = tablas, ceros = enCero(tablas), limpio = (x) => Object.fromEntries(Object.entries(x).filter(([, v]) => v !== null && v !== 0)), exacto = (x) => Math.round(x * 1e6) / 1e6;
  return { ...t, ...(ceros.length && { meses_en_cero: ceros }), clientes: (t.clientes ?? []).map(({ rfc, ...c }) => c), ventas: [...juntaVentas(t.ventas).juntas.map(({ mes, ...v }) => ({ fecha: fechaDeMes(mes), ...limpio({ ...v, cantidad: exacto(v.cantidad), importe: exacto(v.importe) }), importe: exacto(v.importe) })), ...(t.ventas ?? []).filter((v) => !num(v.cantidad)).map(({ fecha, cliente, producto, importe }) => ({ fecha, cliente, producto, cantidad: 0, importe }))] };
}

/** Lo que se decidió con un descuento que ya terminó, con sus días como número. «Ofrécele otro trato» es una propuesta: espera respuesta hasta que la persona anota que el cliente aceptó, y entonces corre desde ese día. */
export function decididoDe(x, dia = diaDeFecha) {
  if (!x || typeof x !== 'object') return x ? true : null;
  const r = { accion: x.accion ?? 'se_queda', dia: dia(x.fecha), ...si('cambiado', hay(x.cambiado) ? dia(x.cambiado) : null), ...si('renueva', num(x.renueva)), ...si('desde_volumen', num(x.desde_volumen)), ...si('meses', num(x.meses)) };
  return r.accion !== 'otro_trato' ? r : hay(x.acepto) ? { ...r, ofrecio: r.dia, dia: dia(x.acepto) } : { ...r, ofrecio: r.dia, espera_respuesta: true };
}

export function entradasDe(tablas, { hoy } = {}) {
  const cal = calendario(tablas, hoy), P = tablas.parametros ?? {}, deVendedor = P.sin_costos === true, supuestos = [], supone = (t) => supuestos.push(t), cl = deQuien(tablas.clientes), pr = deQuien(tablas.productos), hoyMes = cal.mes_que_corre;

  const pregunta = porConfirmar(cal); if (pregunta) supone(pregunta);
  const { juntas, sinCantidad, pesosSinCantidad } = juntaVentas(tablas.ventas, cl, pr), ventas = juntas.map(({ importe, lista, ...x }) => ({ ...x, cantidad: redondea(x.cantidad, 6), precio: importe / x.cantidad, ...(lista !== null && { lista }) }));
  if (sinCantidad) supone(`${numero(sinCantidad)} ${sinCantidad === 1 ? 'renglón de venta no trae' : 'renglones de venta no traen'} cantidad y ${sinCantidad === 1 ? 'quedó' : 'quedaron'} fuera de las cuentas: ${sinCantidad === 1 ? 'suma' : 'suman'} ${monto(pesosSinCantidad)}.`);

  // Los productos, con la historia de su lista, su costo y su mínimo
  const lineas = new Map((tablas.lineas ?? []).map((l) => [String(l.id), { ...l, id: String(l.id) }])), familias = new Map((tablas.familias ?? []).map((f) => [String(f.id), { ...f, id: String(f.id) }])), cambios = new Map(), listasDeVenta = new Map();
  for (const c of tablas.cambios ?? []) { const k = pr(c.producto); if (!cambios.has(k)) cambios.set(k, []); cambios.get(k).push(c); }
  for (const v of ventas) if (v.lista !== undefined && v.cantidad > 0) { if (!listasDeVenta.has(v.producto)) listasDeVenta.set(v.producto, new Map()); const m = listasDeVenta.get(v.producto); if (!m.has(v.mes)) m.set(v.mes, new Map()); m.get(v.mes).set(v.lista, (m.get(v.mes).get(v.lista) ?? 0) + v.cantidad); }
  const enTramos = (pares) => pares.sort((a, b) => a.desde - b.desde).filter((x, i, v) => v[i + 1]?.desde !== x.desde).filter((x, i, v) => !i || v[i - 1].valor !== x.valor);
  const historia = (p, campo, otra = []) => {
    const t = enTramos([...(cambios.get(p.id) ?? []).filter((c) => num(c[campo]) !== null).map((c) => ({ desde: mesQueRige(c.desde), valor: num(c[campo]) })), ...otra]), hoyVale = num(p[campo]);
    if (hoyVale !== null && (!t.length || valorEn(t, hoyMes) !== hoyVale)) return t.length ? [...t.filter((x) => x.desde < hoyMes), { desde: hoyMes, valor: hoyVale }] : hoyVale;
    return t.length ? t.filter((x, i) => !i || x.desde <= hoyMes) : null;
  };
  const productos = (tablas.productos ?? []).filter((p) => !hay(p.mismo_que)).map((p) => {
    const id = String(p.id), linea = hay(p.linea) ? String(p.linea) : null, familia = hay(p.familia) ? String(p.familia) : null, q = { ...p, id };
    if (linea !== null && !lineas.has(linea)) lineas.set(linea, { id: linea, nombre: linea });
    if (familia !== null && !familias.has(familia)) familias.set(familia, { id: familia, nombre: familia });
    // Si no hay historia de la lista pero cada venta trae la suya, sale de ahí: la que más se usó en cada mes
    const deVentas = (cambios.get(id) ?? []).some((c) => num(c.lista) !== null) ? [] : [...(listasDeVenta.get(id) ?? [])].map(([mes, m]) => ({ desde: mes, valor: [...m].sort((a, b) => b[1] - a[1])[0][0] }));
    const lista = historia(q, 'lista', deVentas), suCosto = historia(q, 'costo'), minimo = historia(q, 'minimo');
    // «Me cuesta 60 de cada $100 de lista»: sin costo de verdad, sale de la lista que regía en cada fecha y queda marcado como estimado
    const parte = num(p.costo_pct_de_lista) ?? num(lineas.get(linea)?.costo_pct_de_lista), costo = suCosto ?? (parte === null ? null : enCada(lista, (x) => redondea((x * parte) / 100, 4)));
    return { id, clave: hay(p.clave) ? String(p.clave) : id, nombre: hay(p.nombre) ? String(p.nombre).trim() : id, linea, familia: familia ?? linea, unidad: hay(p.unidad) ? minuscula(String(p.unidad).trim()) : 'pieza', lista, costo, ...(suCosto === null && costo !== null && { costo_estimado: true }), minimo, ...si('vendedor_hasta', num(p.vendedor_hasta)) };
  });

  // Los clientes y los vendedores. Los que solo salen en ventas, cargos o solicitudes también entran: si no, su dinero se perdería sin avisar
  const vendedores = new Map((tablas.vendedores ?? []).map((v) => [String(v.id), { id: String(v.id), nombre: v.nombre ?? String(v.id) }])), quienVende = (x) => { if (!hay(x)) return null; const id = String(x); if (!vendedores.has(id)) vendedores.set(id, { id, nombre: id }); return id; };
  const clientes = (tablas.clientes ?? []).filter((c) => !hay(c.mismo_que)).map((c) => ({ id: String(c.id), nombre: hay(c.nombre) ? String(c.nombre).trim() : String(c.id), vendedor: quienVende(c.vendedor), plazo: num(c.plazo), mostrador: !!c.mostrador, ...(hay(c.ciudad) && { ciudad: c.ciudad }), vencido: 0, en_aclaracion: 0, paga_a: num(c.paga_a), ...(Array.isArray(c.detenido) && { detenido: c.detenido.filter((x) => hay(x.desde)).map((x) => ({ desde: diaDeFecha(x.desde), hasta: hay(x.hasta) ? diaDeFecha(x.hasta) : null })) }), ...(num(c.bonificacion_pct) !== null && { bonificacion_pct: num(c.bonificacion_pct) }), ...(num(c.flete_pct) !== null && { flete_pct: num(c.flete_pct) }) }));
  const deCliente = new Map(clientes.map((c) => [c.id, c])), deProducto = new Map(productos.map((p) => [p.id, p]));
  for (const c of tablas.clientes ?? []) { const x = deCliente.get(cl(c.id)); if (x) { x.vencido = redondea(x.vencido + (num(c.vencido) ?? 0)); x.en_aclaracion = redondea(x.en_aclaracion + (num(c.en_aclaracion) ?? 0)); } }        // lo que debe con sus dos claves
  const nuevos = { clientes: 0, productos: 0 }, conCliente = (id) => { if (!deCliente.has(id)) { const c = { id, nombre: id, vendedor: null, plazo: null }; deCliente.set(id, c); clientes.push(c); nuevos.clientes += 1; } }, conProducto = (id) => { if (!deProducto.has(id)) { const p = { id, clave: id, nombre: id, linea: null, unidad: 'pieza', lista: null, costo: null, minimo: null }; deProducto.set(id, p); productos.push(p); nuevos.productos += 1; } };
  for (const v of ventas) { conCliente(v.cliente); conProducto(v.producto); }

  // Lo que se le regresa al cliente después de facturar, y el flete
  const cargos = (tablas.cargos ?? []).filter((g) => num(g.monto)).map((g) => ({ mes: mesDeFecha(g.fecha), cliente: cl(g.cliente), producto: hay(g.producto) ? pr(g.producto) : null, tipo: g.tipo, monto: num(g.monto), ...(g.tipo === 'nota' && { baja_precio: !!g.corrige_precio }) }));
  for (const g of cargos) { conCliente(g.cliente); if (g.producto !== null) conProducto(g.producto); }
  // El flete o la bonificación que solo se saben en porcentaje: se cargan cada mes sobre lo facturado, a quien no trae los suyos
  const facturado = new Map(); for (const v of ventas) { const k = `${v.cliente}|${v.mes}`; facturado.set(k, (facturado.get(k) ?? 0) + v.cantidad * v.precio); }
  for (const [campo, tipo, que] of [['flete_pct', 'flete', 'El flete'], ['bonificacion_pct', 'bonificacion', 'La bonificación']]) {
    const suyos = new Set([...cargos.filter((g) => g.tipo === tipo).map((g) => g.cliente), ...ventas.filter((v) => v[tipo]).map((v) => v.cliente)]), con = clientes.filter((c) => c[campo] > 0 && !suyos.has(c.id)); let n = 0;
    for (const c of con) { let puso = false; for (const [k, f] of facturado) if (k.startsWith(`${c.id}|`) && f > 0) { cargos.push({ mes: Number(k.slice(c.id.length + 1)), cliente: c.id, producto: null, tipo, monto: redondea((f * c[campo]) / 100) }); puso = true; } n += puso; }
    if (n) supone(`${que} de ${n === 1 ? 'un cliente' : `${numero(n)} clientes`} es el porcentaje que diste, no lo que se pagó.`);
  }

  // Los mínimos que faltan salen del margen más bajo que acepta la persona en la línea, también cuando el costo es estimado
  const doce = (x) => x.mes > cal.ultimo_completo - 12 && x.mes <= cal.ultimo_completo, suma = (v, f) => v.reduce((s, x) => s + f(x), 0), margenLinea = Object.fromEntries([...lineas.values()].filter((l) => num(l.margen_pct) !== null).map((l) => [l.id, num(l.margen_pct)]));
  const vendio = new Map(); for (const v of ventas) if (doce(v)) { const x = vendio.get(v.producto) ?? vendio.set(v.producto, { f: 0, q: 0 }).get(v.producto); x.f += redondea(v.cantidad * v.precio); x.q += v.cantidad; }
  const facturo = suma(ventas.filter(doce), (v) => v.cantidad * v.precio), despues = P.minimo_despues_de_cargos === true && !deVendedor, cargosPct = despues && facturo > 0 ? redondea((suma(ventas.filter(doce), (v) => v.flete + v.bonificacion) + suma(cargos.filter((g) => doce(g) && g.tipo !== 'nota'), (g) => g.monto)) * 100 / facturo) : 0;
  // Con margen_pct el motor estima el costo sobre el precio promedio de los últimos doce meses, o sobre la lista si no se vendió: aquí, igual
  const costoPorMargen = (p) => { const m = margenLinea[p.linea], x = vendio.get(p.id), precio = x?.q > 0 && x.f > 0 ? x.f / x.q : valorEn(p.lista, hoyMes); return m === undefined || precio === null ? null : redondea(precio * (1 - m / 100), 4); };
  for (const p of productos) { const margen = num(lineas.get(p.linea)?.margen_minimo_pct), costo = p.costo ?? costoPorMargen(p); if (p.minimo !== null || margen === null || costo === null) continue; const m = enCada(costo, (c) => minimoDe(c, margen, cargosPct)); if (Array.isArray(m) ? m.some((x) => x.valor === null) : m === null) continue; p.minimo = m; if (p.costo === null || p.costo_estimado) p.minimo_estimado = true; }
  if (despues) supone(`Tu margen más bajo es después de flete y bonificaciones. Por eso el precio mínimo ya cubre los ${pesos(cargosPct)} que se van en ellos, en promedio, de cada $100 que facturas.`);

  // Las solicitudes. Un precio pedido se vuelve descuento sobre la lista de ese mes, o sobre lo último que pagó si no hay lista
  const ultimo = new Map(); for (const v of ventas) { const k = `${v.cliente}|${v.producto}`, x = ultimo.get(k); if (!x || v.mes > x.mes) ultimo.set(k, { mes: v.mes, q: v.cantidad, f: v.cantidad * v.precio }); else if (v.mes === x.mes) { x.q += v.cantidad; x.f += v.cantidad * v.precio; } }
  const solicitudes = (tablas.solicitudes ?? []).map((s) => {
    const cliente = cl(s.cliente), d = s.decision ?? null, dia = Math.min(cal.hoy, diaDeFecha(s.fecha)), mes = d ? mesDeFecha(fechaDeDia(dia)) : hoyMes; conCliente(cliente);
    const plazoHoy = plazoAcordado(deCliente.get(cliente), { plazo_actual: num(s.plazo_actual) }), autorizo = d && d.estado !== 'rechazada';
    const renglones = (s.renglones ?? []).map((r) => {
      const producto = pr(r.producto); conProducto(producto); const u = ultimo.get(`${cliente}|${producto}`), lista = valorEn(deProducto.get(producto).lista, mes) ?? (u?.q ? u.f / u.q : null), pct = (precio, directo) => num(directo) ?? (num(precio) === null || !lista ? null : (1 - num(precio) / lista) * 100);
      const pide = pct(r.precio_pedido, r.descuento_pedido_pct), hoyTiene = pct(r.precio_actual, r.descuento_actual_pct), autorizado = pct(r.precio_autorizado, r.descuento_autorizado_pct);
      return { producto, ...(pide !== null && { descuento_pedido_pct: pide }), ...(num(r.volumen_prometido) !== null && { volumen_prometido: num(r.volumen_prometido) }), ...(num(r.volumen_hoy) !== null && { volumen_hoy: num(r.volumen_hoy) }), ...(hoyTiene !== null && { descuento_actual_pct: hoyTiene }), ...(autorizado !== null && { descuento_autorizado_pct: autorizado }) };
    });
    const decidio = d && Math.min(cal.hoy, diaDeFecha(d.fecha ?? s.fecha)), uno = renglones.length === 1 ? renglones[0] : null, m = s.medido;
    // «En todo» y «en la línea» van sin lista de productos: el motor los arma. Quien pide más días para pagar los pide en todo, si no dice otra cosa. Si ya se autorizó y no prometió nada, va en cero para que diga «sin promesa» y no lo mida contra lo que ya compraba
    const en = s.en ?? (s.tipo === 'plazo' && !renglones.length ? 'todo' : null), parejo = !renglones.length && hay(en), promete = num(s.promete_pesos_al_mes) ?? (parejo && autorizo && !m ? 0 : null), otras = [...new Set((s.cuenta_con ?? []).map(cl))].filter((c) => c !== cliente); otras.forEach(conCliente);
    return { id: s.id, dia, cliente, vendedor: quienVende(s.vendedor) ?? deCliente.get(cliente).vendedor ?? quienVende('Equipo de ventas'), tipo: s.tipo ?? 'precio', motivo: s.motivo ?? '', ofrece: s.ofrece ?? '', meses: num(s.meses) ?? 3, ...si('plazo_actual', plazoHoy), ...(num(s.plazo_pedido) !== null && { plazo_pedido: num(s.plazo_pedido) }), ...((renglones.length || !parejo) && { renglones }),
      ...(hay(en) && { en, ...si('linea', hay(s.linea) ? String(s.linea) : null) }), ...si('descuento_pct', num(s.descuento_pct)), ...si('descuento_actual_pct', num(s.descuento_actual_pct)), ...si('promete_pesos_al_mes', promete), ...(hay(s.mide) && { mide: s.mide }), ...(otras.length && { cuenta_con: otras }), ...(hay(s.duda) && { duda: String(s.duda) }), ...(m && { medido: { prometido: num(m.prometido), comprado: num(m.comprado), nota: m.nota ?? '', ...si('hasta', mesEscrito(m.hasta)) } }),
      ...(s.renegociada && { renegociada: decididoDe(s.renegociada.fecha || s.renegociada === true ? s.renegociada : { ...s.renegociada, fecha: d?.fecha ?? s.fecha }) }), ...(hay(s.por_avisar) && { por_avisar: diaDeFecha(s.por_avisar) }),
      decision: !d ? null : { dia: decidio, estado: d.estado, persona: d.persona ?? null, condicion: d.condicion ?? '', ...(autorizo && { descuento_pct: num(d.descuento_pct) ?? uno?.descuento_autorizado_pct ?? uno?.descuento_pedido_pct ?? (hay(s.en) ? num(s.descuento_pct) : null), plazo: num(d.plazo), alcance: d.alcance ?? 'todo', desde_volumen: num(d.desde_volumen), sin_flete: !!d.sin_flete, meses: num(d.meses) ?? num(s.meses) ?? 3, falta: d.falta ?? null, ...(d.sin_termino && { sin_termino: true }), ...si('bonificacion_pct', num(d.bonificacion_pct)), ...si('regresa_a_pct', num(d.regresa_a_pct)), ...si('vencido', num(d.vencido)), ...(d.revisa_precio === false && { revisa_precio: false }), vigencia_desde: hay(d.desde) ? mesQueRige(d.desde) : d.falta ? null : mesDeFecha(fechaDeDia(decidio)) + 1 }) } };
  });

  const sinCosto = productos.filter((p) => p.costo === null), estimados = sinCosto.filter((p) => p.linea in margenLinea).length, deLista = productos.filter((p) => p.costo_estimado).length, cuantos = (n) => (n === 1 ? 'un producto' : `${numero(n)} productos`);
  if (deLista) supone(`El costo de ${cuantos(deLista)} es la parte de la lista que diste, no lo que cobró el proveedor.`);
  if (estimados) supone(`El costo de ${cuantos(estimados)} sale del margen que diste para su línea.`);
  if (sinCosto.length > estimados && !deVendedor) supone(`${sinCosto.length - estimados === 1 ? 'Un producto no tiene' : `${numero(sinCosto.length - estimados)} productos no tienen`} costo ni margen de su línea: su venta se enseña, pero no lo que deja.`);
  if (nuevos.clientes) supone(`${nuevos.clientes === 1 ? 'Un cliente no estaba' : `${numero(nuevos.clientes)} clientes no estaban`} en tu lista de clientes: se ${nuevos.clientes === 1 ? 've' : 'ven'} con su clave.`);
  if (nuevos.productos) supone(`${nuevos.productos === 1 ? 'Un producto no estaba' : `${numero(nuevos.productos)} productos no estaban`} en tu lista de productos: se ${nuevos.productos === 1 ? 've' : 'ven'} con su clave.`);
  // Un plazo que no viene no es «de contado»: se dice que no se sabe, y si se conoce a cuántos días paga de verdad, la cuenta usa esos
  const compran = new Set(ventas.map((v) => v.cliente)), sinPlazo = clientes.filter((c) => compran.has(c.id) && plazoAcordado(c) === null), conocidos = sinPlazo.filter((c) => c.paga_a).length;
  if (sinPlazo.length && num(P.tasa_anual_pct) && !deVendedor) supone(`No se sabe a cuántos días ${sinPlazo.length === 1 ? 'quedó de pagar un cliente' : `quedaron de pagar ${numero(sinPlazo.length)} clientes`}. ${!conocidos ? 'Su cuenta no trae lo que cuesta el crédito.' : conocidos === sinPlazo.length ? 'La cuenta usa los días en que de verdad pagan.' : `En ${conocidos === 1 ? 'uno' : numero(conocidos)} la cuenta usa los días en que de verdad paga${conocidos === 1 ? '' : 'n'}; en ${sinPlazo.length - conocidos === 1 ? 'el otro' : 'los demás'} no trae lo que cuesta el crédito.`}`);
  if (!num(P.tasa_anual_pct) && !deVendedor) supone('No se cuenta el costo del crédito, porque falta la tasa del dinero.');

  const historiaDe = (tablas.historia ?? []).filter((h) => num(h.cantidad) !== null && num(h.lista) !== null).map((h) => ({ producto: pr(h.producto), mes: mesDeFecha(`${String(h.mes).slice(0, 7)}-01`), cantidad: num(h.cantidad), lista: num(h.lista) }));
  const primero = Math.min(hoyMes, ...[ventas, cargos, historiaDe].map((v) => v.reduce((m, x) => Math.min(m, x.mes), Infinity)), ...solicitudes.map((s) => mesDeFecha(fechaDeDia(s.dia))));
  return {
    hoy: cal.hoy, meses: mesesNaturales(fechaDeMes(primero), fechaDeMes(hoyMes + 36)), 
    // Las cuentas usan los dos primeros. Los demás son para las pantallas: qué ve quien abre la app, hasta dónde llega un vendedor y contra qué se compara el mínimo
    parametros: { tasa_anual_pct: num(P.tasa_anual_pct) ?? 0, margen_linea_pct: margenLinea, ...(deVendedor && { sin_costos: true }), ...si('vendedor_pct', num(P.vendedor_pct)), ...si('parte_del_vendedor', num(P.parte_del_vendedor)), ...(despues && { minimo_despues_de_cargos: true, cargos_en_el_minimo_pct: cargosPct }) },
    lineas: [...lineas.values()].map((l) => ({ id: l.id, nombre: l.nombre ?? l.id })), familias: [...familias.values()].map((f) => ({ id: f.id, nombre: f.nombre ?? f.id })), vendedores: [...vendedores.values()], productos, clientes,
    ...(tablas.condiciones?.length && { condiciones: tablas.condiciones.map((c) => ({ cliente: cl(c.cliente), ...(hay(c.producto) ? { producto: pr(c.producto) } : si('linea', hay(c.linea) ? String(c.linea) : null)), desde: hay(c.desde) ? mesQueRige(c.desde) : primero, descuento_pct: num(c.descuento_pct) ?? 0 })) }),
    ventas, cargos, historia_de_precios: historiaDe, solicitudes, supuestos, faltan_meses: cal.faltan_meses, ultimo_mes_completo: cal.ultimo_completo,
  };
}

// ------------------------------------------------------------------------------------------------ lo que la persona captura en la app
/** Guarda una respuesta. fila: la solicitud en el formato de DATOS.md; contestada: lo que devolvió decide(base, solicitud, …); hoy: la fecha de verdad.
 *  Congela el precio y el volumen de ese día: con ellos se mide después si cumplió, aunque los datos cambien. */
export function contestaFila(base, fila, contestada, hoy) {
  const s = base.solicitudes.find((x) => String(x.id) === String(fila.id)), a = analiza(base, s), { dia, vigencia_desde: mes, ...d } = contestada.decision;
  // El precio nuevo empieza el mes que sigue al de hoy, aunque los datos cargados sean de un mes más viejo
  const desde = mes === base.mesHoy + 1 ? Math.max(mes, mesDeFecha(hoy) + 1) : mes, decision = { ...d, fecha: hoy, ...(mes !== undefined && { desde: mes === null ? null : fechaDeMes(desde) }) };
  const congela = (r, i) => { const x = a.renglones[i], nuevo = contestada.renglones[i].descuento_autorizado_pct; return { ...r, ...(x.lista ? { descuento_actual_pct: (1 - x.hoy.precio / x.lista) * 100 } : {}), volumen_hoy: x.hoy.volumen, ...(nuevo !== undefined && { descuento_autorizado_pct: nuevo }) }; };
  if (fila.renglones?.length) return { ...fila, renglones: fila.renglones.map(congela), decision };
  // «En todo» y «en la línea» se guardan sin lista de productos: el descuento vale también para lo que el cliente empiece a comprar
  const dados = new Set(contestada.renglones.map((r) => r.descuento_autorizado_pct ?? d.descuento_pct));
  if (d.estado === 'rechazada') return { ...fila, decision };
  if (dados.size === 1) return { ...fila, decision: { ...decision, descuento_pct: [...dados][0] } };
  // Si quedó un descuento distinto en cada producto, solo vale en los que se vieron: a los demás nadie se lo autorizó
  const { en, linea, descuento_pct, descuento_actual_pct, ...resto } = fila, prometio = num(fila.promete_pesos_al_mes) !== null;
  return { ...resto, ...(prometio && en === 'todo' && { mide: 'todo' }), renglones: s.renglones.map(({ volumen_prometido, ...r }, i) => congela({ ...r, ...(prometio && { volumen_prometido }) }, i)), decision };
}
/** La clave de una solicitud capturada en la app: app-1, app-2. Lleva su propia cuenta para no chocar nunca con el número de un renglón que llegue después en los archivos de la persona. */
export const claveQueSigue = (tablas) => `app-${1 + (tablas.solicitudes ?? []).reduce((m, s) => Math.max(m, Number(/^app-(\d+)$/.exec(s.id)?.[1] ?? 0)), 0)}`;
/** Lo que falta para que empiece un descuento, cuando lo escribió una persona con sus palabras: al vendedor le llega dicho así. */
export const SE_ACORDO = 'que se cumpla lo acordado';
/** Una solicitud que regresa de la app de un vendedor. A él no le llegó por qué la pidió el cliente, ni las notas, ni lo escrito a mano: lo que de eso ya había de este lado se conserva. mia: como está aquí.
 *  Regresa nulo si la borró, o si le quitó lo que había anotado, cuando aquí ya tenía respuesta: eso solo lo hace quien dirige. */
export function deVendedor(s, mia) {
  if (s.quitada) return mia?.decision ? null : s; if (!mia || mia.quitada) return s; const r = { ...s }, d = s.decision, e = mia.decision; if (e && !d && !s.anotado?.length) return null;
  for (const k of ['motivo', 'ofrece', 'nota', 'para_vendedor']) if (hay(mia[k]) && (!hay(s[k]) || s[k] === mia.para_vendedor?.[k])) r[k] = mia[k];
  if (hay(mia.duda)) r.duda = mia.duda;
  if (d && e && d.fecha === e.fecha && d.estado === e.estado) r.decision = { ...e, ...d, ...(hay(e.condicion) && { condicion: e.condicion }), ...(d.falta?.includes(SE_ACORDO) && { falta: e.falta }) };
  return r;
}
/** De cada solicitud, lo último que se tocó. Borrarla también es tocarla: la baja gana a la copia vieja que todavía la trae. */
export const loUltimo = (capturadas = []) => { const m = new Map(); for (const s of capturadas) { const k = String(s.id), x = m.get(k); if (!x || String(s.tocada ?? '') >= String(x.tocada ?? '')) m.set(k, s); } return [...m.values()]; };
/** Junta lo que ya venía en los datos con lo capturado en la app. Si una solicitud está en los dos lados, gana lo capturado. La que la persona borró trae `quitada` y sale también de los datos. */
export const conCapturas = (tablas, capturadas = []) => { const m = new Map((tablas.solicitudes ?? []).map((s) => [String(s.id), s])); for (const s of loUltimo(capturadas)) if (s.quitada) m.delete(String(s.id)); else m.set(String(s.id), s); return { ...tablas, solicitudes: [...m.values()] }; };
