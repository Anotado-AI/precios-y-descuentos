// Copia de la app «Precios y descuentos» de Anotado, igual a la que ya está probada. No se edita: si la persona quiere otra regla,
// lee «Si quiere otra regla» en REGLAS.md. Las pruebas están en ../pruebas/.
// Precios y descuentos: las cuentas. Funciones puras: no tocan la página ni guardan nada.
// Las reglas están en REGLAS.md; qué función alimenta cada pantalla, en PANTALLAS.md.
//
// Uso:  const base = prepara(entradas);  bandeja(base);  analiza(base, solicitud);  historial(base);  resumenDelMes(base);
//
// ENTRADAS (arreglos de objetos simples; lo que lleva ? es opcional)
//   hoy          día, en número entero. Con fechas reales: diaDeFecha('2026-12-22')
//   meses        [{mes, inicio, fin}]  números de mes seguidos, con el día en que empieza y termina cada uno.
//                Con fechas reales: mesesNaturales('2025-01-01', '2026-12-31')
//   parametros   {tasa_anual_pct: 14, margen_linea_pct?: {[linea]: 28}}   el margen por línea es sobre lo facturado, y se usa si falta el costo
//   lineas       [{id, nombre}]            vendedores  [{id, nombre}]            familias?  [{id, nombre}]   más chicas que la línea: ahí se mide la elasticidad. Sin familias se mide por línea
//   productos    [{id, clave, nombre, linea, familia?, unidad?, lista, costo, minimo, vendedor_hasta?}]   lista, costo y minimo: un número, o [{desde: mes, valor}] si cambiaron. vendedor_hasta: el precio más bajo que da un vendedor sin preguntar
//   clientes     [{id, nombre, vendedor, plazo?, mostrador?, bonificacion_pct?, flete_pct?, vencido?, en_aclaracion?, paga_a?, ciudad?}]   vencido y en_aclaracion, con IVA. plazo: 0 es de contado; sin plazo, no se sabe, y la cuenta usa paga_a
//   condiciones? [{cliente, producto?, linea?, desde: mes, descuento_pct}]   sin producto vale para todos, o para los de la línea;   el descuento sobre lista que tiene cada cliente. Si falta, sale de su última compra
//   ventas       [{mes, cliente, producto, cantidad, precio, lista?, bonificacion?, notas?, flete?}]   precio por unidad ya facturado, sin IVA
//   cargos?      [{mes, cliente, producto?, tipo: 'flete'|'bonificacion'|'nota', monto, baja_precio?}]   cuando el cargo no viene en el renglón de venta.
//                baja_precio: true solo en las notas que corrigen el precio; las de faltantes y devoluciones no lo son
//   historia_de_precios?  [{producto, mes, cantidad, lista}]   ventas de años anteriores por producto, para la elasticidad. Solo cuentan los meses de antes de `ventas`
//   solicitudes  [{id, dia, cliente, vendedor, tipo?: 'precio'|'plazo', motivo, ofrece?, meses, plazo_pedido?,
//                  renglones: [{producto, descuento_pedido_pct, volumen_prometido?, volumen_hoy?, descuento_actual_pct?}],
//                  decision: null | {dia, estado: 'autorizada'|'autorizada con condición'|'rechazada', persona?, descuento_pct?, plazo?,
//                    alcance?: 'todo'|'adicional'|'al_cumplir', desde_volumen? (al mes; se mide sumando toda la vigencia), sin_flete?, regresa_a_pct?, meses?, vigencia_desde: mes|null, falta?, condicion?, revisa_precio?: false},
//                  renegociada?: true}]
//                Un descuento en todo lo que compra, o en una línea, va sin renglones: {…, en: 'todo' | 'linea', linea?, descuento_pct, descuento_actual_pct?}. Vale también para lo que todavía no compra
//                promete_pesos_al_mes?: lo prometido en pesos, que se mide con lo facturado.   mide?: 'todo', si el descuento es en unos productos y la promesa en toda su compra
//                cuenta_con?: [cliente], otras claves del mismo dueño cuyas compras también cuentan.   duda?: 'por qué no se sabe', y entonces no dice si cumplió
//                medido?: {prometido, comprado, nota}, en pesos: una promesa que no va mes por mes, como un solo pedido. La cuenta se hace aparte y aquí entra el resultado
//                decision.sin_termino?: true, si no tiene fecha de término.   decision.bonificacion_pct?: la bonificación pactada en el mismo trato, que también cuesta
//                volumen_prometido y volumen_hoy, al mes. Sin volumen_prometido la cuenta usa lo que compra hoy y «¿Cumplió?» dice que no lo prometió. revisa_precio: false apaga el aviso de que se factura distinto de lo autorizado
// Los porcentajes van en puntos: 12 es 12%. Los descuentos son sobre el precio de lista. Todos los montos van sin IVA, menos vencido y en_aclaracion.
//
// LA CUENTA DE CADA CIFRA. Donde dice «cuenta» viene {titulo, renglones: [{concepto, detalle, valor, unidad}], total: {concepto, valor, unidad}, suma}.
// Con suma: true, los renglones suman el total al centavo; con suma: false son los pasos para llegar.

export const MESES_DE_HISTORIA = 12;       // de cuántos meses salen bonificación, notas y flete
export const MESES_DE_VOLUMEN = 6;         // de cuántos meses sale lo que compra hoy
export const CUMPLEN_SIN_HISTORIA = 50;    // qué parte de lo que prometen de más se da por buena mientras no hay descuentos terminados con qué medirlo
export const MEJORA_QUE_SE_NOTA = 1;       // en puntos de toda su compra: con menos, el cliente siente que se le dijo que no
export const CASOS_PARA_CONCLUIR = 5;      // con menos descuentos terminados, un porcentaje no dice nada
export const COMPRAS_PARA_TENER_HISTORIA = 3;  // con menos meses de compra se usan los cargos de la línea

// ------------------------------------------------------------------------------------------------ números y palabras
export const redondea = (x, dec = 2) => { const k = 10 ** dec, r = Math.floor(Math.abs(x) * k + 0.5 + 1e-7) / k; return x < 0 && r ? -r : r; };
const cent = (x) => redondea(x * 100, 0);
const de = (c) => c / 100;                 // de centavos a pesos
export const suma = (v, f = (x) => x) => v.reduce((s, x, i) => s + f(x, i), 0);
export const pctDe = (parte, todo, dec = 2) => (todo ? redondea((parte / todo) * 100, dec) : null);
export const mediana = (v) => { const o = [...v].sort((a, b) => a - b), n = o.length; return n % 2 ? o[(n - 1) / 2] : (o[n / 2 - 1] + o[n / 2]) / 2; };
const cmp = (a, b) => (typeof a === 'number' && typeof b === 'number' ? a - b : String(a).localeCompare(String(b), 'es', { numeric: true }));

const conComas = (x, dec) => { const [e, d] = Math.abs(x).toFixed(dec).split('.'); return e.replace(/\B(?=(\d{3})+(?!\d))/g, ',') + (d ? `.${d}` : ''); };
/** Un precio o lo que deja una pieza: $826 · $606.29 · $1,051.20 · −$18.50. Con centavos solo si hacen falta. */
export const pesos = (x, dec) => {
  const n = dec ?? (Number.isInteger(redondea(x)) ? 0 : 2), r = redondea(x, n);
  return `${r < 0 ? '−' : ''}$${conComas(r, n)}`;
};
export const numero = (x) => { const r = redondea(x, 2); return `${r < 0 ? '−' : ''}${conComas(r, Number.isInteger(r) ? 0 : Number.isInteger(redondea(r * 10, 4)) ? 1 : 2)}`; };
/** Una suma del mes, de la vigencia o de una cartera: sin centavos desde $10. */
export const monto = (x) => pesos(x, Math.abs(x) >= 10 ? 0 : undefined);
export const porciento = (x, dec = 1) => { const r = redondea(x, dec); return `${r < 0 ? '−' : ''}${conComas(r, Number.isInteger(r) ? 0 : dec)}%`; };
const puntos = (x) => { const r = redondea(x, 1); return `${conComas(r, Number.isInteger(r) ? 0 : 1)} ${r === 1 ? 'punto' : 'puntos'}`; };
/** El nombre de un producto a media frase: «Cinta clara» queda «cinta clara»; «PVC» se queda igual. */
export const minuscula = (t) => (/^[A-ZÁÉÍÓÚÑ][a-záéíóúñ]/.test(t) ? t.charAt(0).toLowerCase() + t.slice(1) : t);
const SIN_PLURAL = new Set(['kg', 'm', 'l', 'g']);
const SIN_TILDE = { á: 'a', é: 'e', í: 'i', ó: 'o', ú: 'u' };
const unaEnPlural = (u) => {
  if (SIN_PLURAL.has(u.toLowerCase()) || !/^[a-záéíóúñ]{2,}$/i.test(u) || !/[aeiouáéíóú]/i.test(u) || /.{2}[aeo]s$/i.test(u) || /x$/i.test(u)) return u;
  const r = /z$/i.test(u) ? u.replace(/z$/i, 'ces') : /[áéíóú][ns]$/i.test(u) ? `${u.replace(/[áéíóú](?=[ns]$)/i, (c) => SIN_TILDE[c.toLowerCase()])}es` : /[lrndsjy]$/i.test(u) ? `${u}es` : `${u}s`;
  return u === u.toUpperCase() ? r.toUpperCase() : r;
};
/** «galón» da «galones», «caja de 12» da «cajas de 12» y «kg» se queda igual. */
export const enPlural = (u) => { const [a, ...resto] = String(u).normalize('NFC').split(' '); return [unaEnPlural(a), ...(resto.length === 1 ? resto.map(unaEnPlural) : resto)].join(' '); };
export const piezas = (n, u = 'pieza') => `${numero(n)} ${n === 1 ? u : enPlural(u)}`;
const EN_LETRA = ['cero', 'un', 'dos', 'tres', 'cuatro', 'cinco', 'seis', 'siete', 'ocho', 'nueve', 'diez', 'once', 'doce'];
/** El producto como se dice al hablar: sin medidas ni especificaciones. */
export const productoCorto = (p) => { const t = p.nombre.replace(/,?\s+(?=[\d½¼¾]).*$/, '').replace(/,.*$/, '').replace(/ (talla|nivel|núm\.|de|del|con|para)$/, ''); return t.replace(/^./, (x) => x.toLowerCase()); };
export const mesesEnLetra = (n) => `${EN_LETRA[n] ?? n} ${n === 1 ? 'mes' : 'meses'}`;
export const cuenta = (titulo, renglones, total, esSuma) => ({ titulo, renglones, total, suma: esSuma });
export const renglon = (concepto, detalle, valor, unidad = 'pesos') => ({ concepto, detalle, valor, unidad });

// ------------------------------------------------------------------------------------------------ fechas reales
export const diaDeFecha = (iso) => { const [a, m, d] = iso.split('-').map(Number); return Math.round(Date.UTC(a, m - 1, d) / 86400000); };
export const mesDeFecha = (iso) => { const [a, m] = iso.split('-').map(Number); return a * 12 + m - 1; };
export function mesesNaturales(desde, hasta) {
  const r = [];
  for (let m = mesDeFecha(desde); m <= mesDeFecha(hasta); m += 1) {
    const inicio = Math.round(Date.UTC(Math.floor(m / 12), m % 12, 1) / 86400000), sigue = Math.round(Date.UTC(Math.floor((m + 1) / 12), (m + 1) % 12, 1) / 86400000);
    r.push({ mes: m, inicio, fin: sigue - 1 });
  }
  return r;
}

// ------------------------------------------------------------------------------------------------ las fórmulas cortas
/** Valen cuando todos los cargos son un porcentaje del precio. Las pantallas usan la cuenta completa; ésta es la de lápiz y papel. */
export function cuentaCorta({ venta, margen_pct, descuento_pct, crecimiento_pct = 0 }) {
  const m = margen_pct / 100, d = descuento_pct / 100, g = crecimiento_pct / 100;
  const hoy = redondea(venta * m), todo = redondea(venta * (1 + g) * (m - d)), adicional = redondea(hoy + venta * g * (m - d));
  const compensa = m - d > 1e-12 && m > 0;
  return {
    hoy, en_todo: todo, cambio_en_todo: redondea(todo - hoy), en_lo_adicional: adicional, cambio_en_lo_adicional: redondea(adicional - hoy),
    volumen_para_quedar_igual_pct: compensa ? redondea((d / (m - d)) * 100) : null,
    hay_volumen_que_lo_compense: compensa,
    descuento_maximo_pct: m > 0 && g > 0 ? redondea(((m * g) / (1 + g)) * 100) : 0,
    texto: compensa ? `Tendría que comprar ${porciento((d / (m - d)) * 100)} más para que quedes igual.` : 'No hay volumen que lo compense: el descuento se lleva todo el margen.',
  };
}
/** Cuánto volumen se puede perder con un alza y quedar igual: a ÷ (m + a). */
export function alzaCorta({ margen_pct, alza_pct }) {
  if (!(margen_pct > 0) || !(alza_pct > 0)) return null;
  return redondea((alza_pct / (margen_pct + alza_pct)) * 100);
}
/** Lo que vale que un cliente pague antes: monto × tasa anual × días que se acorta ÷ 360. */
export const pagoMasRapido = ({ monto, tasa_anual_pct, dias }) => redondea((monto * tasa_anual_pct * dias) / 36000);

// ------------------------------------------------------------------------------------------------ la cascada de una unidad
/** Del precio de lista a la contribución, por unidad. Cada renglón va redondeado y la resta sale exacta con lo que se ve.
 *  Al centavo; en productos de menos de $20 de lista, a cuatro decimales, porque ahí un centavo ya cambia la cuenta.
 *  Con plazo o tasa_anual_pct en nulo no se sabe cuánto cuesta el crédito: ese renglón, el neto y lo que deja salen nulos, no en cero.
 *  sin_credito: por qué la cuenta no trae el crédito, si no lo trae. */
export function cascada({ lista, descuento_pct = 0, precio, bonificacion_pct = 0, notas_pct = 0, flete = 0, tasa_anual_pct = 0, plazo = 0, costo = null, sin_credito = null }) {
  const p = precio ?? redondea(lista * (1 - descuento_pct / 100)), l = lista ?? p;
  const dec = l >= 20 ? 2 : 4, r = (x) => redondea(x, dec);
  const bonificacion = r((p * bonificacion_pct) / 100), notas = r((p * notas_pct) / 100), f = r(flete), credito = plazo === null || tasa_anual_pct === null ? null : r((p * tasa_anual_pct * plazo) / 36000);
  const descuento = r(l - p), neto = credito === null ? null : r(p - bonificacion - notas - f - credito), c = costo === null ? null : r(costo);
  const contribucion = c === null || neto === null ? null : r(neto - c);
  const dPct = l ? redondea((1 - p / l) * 100, 1) : 0;
  const renglones = [
    { clave: 'lista', concepto: 'Precio de lista', valor: l, nivel: 'base' },
    { clave: 'descuento', concepto: descuento < 0 ? 'más lo que paga arriba de la lista' : `menos descuento en factura (${porciento(dPct)})`, valor: -descuento || 0, nivel: 'resta' },
    { clave: 'facturado', concepto: 'Precio facturado', valor: p, nivel: 'subtotal' },
    { clave: 'bonificacion', concepto: `menos bonificación (${porciento(bonificacion_pct)} de lo facturado)`, valor: -bonificacion || 0, nivel: 'resta' },
    { clave: 'notas', concepto: `menos notas de crédito (${porciento(notas_pct)})`, valor: -notas || 0, nivel: 'resta' },
    { clave: 'flete', concepto: 'menos flete a tu cargo', valor: -f || 0, nivel: 'resta' },
    { clave: 'credito', concepto: sin_credito ? `costo del crédito, sin contar: ${sin_credito}` : `menos costo del crédito (${plazo === null ? 'falta saber cuándo paga hoy' : tasa_anual_pct === null ? 'falta decir cuánto te cuesta el dinero al año' : `${numero(plazo)} días al ${porciento(tasa_anual_pct)} anual`})`, valor: credito === null ? null : -credito || 0, nivel: 'resta' },
    { clave: 'neto', concepto: 'Precio neto', valor: neto, nivel: 'subtotal' },
    { clave: 'costo', concepto: 'menos costo del producto', valor: c === null ? null : -c, nivel: 'resta' },
    { clave: 'contribucion', concepto: 'Lo que te deja', valor: contribucion, nivel: 'total' },
  ];
  return { decimales: dec, lista: l, descuento, descuento_pct: dPct, precio: p, bonificacion, notas, flete: f, credito, neto, costo: c, contribucion,
    margen_pct: contribucion === null || neto <= 0 ? null : redondea((contribucion / neto) * 100), renglones };
}

// ------------------------------------------------------------------------------------------------ preparar lo que entra
export const valorEn = (v, mes) => {
  if (v === null || v === undefined) return null;
  if (!Array.isArray(v)) return Number.isFinite(v) ? v : null;
  let x = null, primero = null;
  for (const t of v) { if (primero === null || t.desde < primero.desde) primero = t; if (t.desde <= mes && (x === null || t.desde >= x.desde)) x = t; }
  return (x ?? primero)?.valor ?? null;
};
const porId = (v = []) => new Map(v.map((x) => [x.id, x]));

/** Ordena lo que entra para no recorrerlo en cada pantalla. Se llama una vez por fecha. */
export function prepara(entradas, hoy = entradas.hoy ?? 0) {
  const meses = [...entradas.meses].sort((a, b) => a.mes - b.mes);
  const actual = meses.find((m) => m.inicio <= hoy && hoy <= m.fin);
  if (!actual) throw new Error('El día de hoy no cae en ninguno de los meses que se dieron.');
  const base = {
    hoy, meses, mesHoy: actual.mes, ultimoCerrado: actual.mes - 1, tasa: entradas.parametros?.tasa_anual_pct ?? 0, margenLinea: entradas.parametros?.margen_linea_pct ?? {},
    lineas: porId(entradas.lineas), familias: porId(entradas.familias), historia: entradas.historia_de_precios ?? [], vendedores: porId(entradas.vendedores), productos: porId(entradas.productos), clientes: porId(entradas.clientes),
    condiciones: new Map(), pares: new Map(), pozos: new Map(), ventas: [], solicitudes: (entradas.solicitudes ?? []).map((s) => (s.decision?.sin_termino && s.decision.vigencia_desde != null ? { ...s, decision: { ...s.decision, meses: Math.max(1, actual.mes - s.decision.vigencia_desde) } } : s)), saltados: [], primerMes: null, guardado: new Map(),
  };
  const par = (c, p) => { if (!base.pares.has(c)) base.pares.set(c, new Map()); const x = base.pares.get(c); if (!x.has(p)) x.set(p, new Map()); return x.get(p); };
  const celda = (c, p, mes) => { const x = par(c, p); if (!x.has(mes)) x.set(mes, { cantidad: 0, facturado: 0, lista: 0, bonificacion: 0, notas: 0, notasPrecio: 0, flete: 0 }); return x.get(mes); };
  for (const v of entradas.ventas ?? []) {
    if (!Number.isFinite(v.cantidad) || !Number.isFinite(v.precio) || !Number.isInteger(v.mes)) { base.saltados.push({ motivo: 'Le falta el mes, la cantidad o el precio', renglon: v }); continue; }
    if (v.mes > base.mesHoy) continue;
    if (v.cantidad === 0) { if (v.bonificacion || v.notas || v.flete || v.importe) base.saltados.push({ motivo: 'Trae dinero, pero la cantidad es cero', renglon: v }); continue; }
    if (!base.productos.has(v.producto)) base.productos.set(v.producto, { id: v.producto, nombre: String(v.producto), linea: null, lista: null, costo: null, minimo: null });
    if (!base.clientes.has(v.cliente)) base.clientes.set(v.cliente, { id: v.cliente, nombre: String(v.cliente), vendedor: null, plazo: 0 });
    const x = celda(v.cliente, v.producto, v.mes), f = cent(v.cantidad * v.precio), l = v.lista ?? valorEn(base.productos.get(v.producto).lista, v.mes);
    x.cantidad += v.cantidad; x.facturado += f; x.lista += l === null ? f : cent(v.cantidad * l);
    x.bonificacion += cent(v.bonificacion ?? 0); x.notas += cent(v.notas ?? 0); x.flete += cent(v.flete ?? 0);
    base.ventas.push(v);
    if (base.primerMes === null || v.mes < base.primerMes) base.primerMes = v.mes;
  }
  for (const g of entradas.cargos ?? []) {
    if (!Number.isFinite(g.monto) || !Number.isInteger(g.mes)) { base.saltados.push({ motivo: 'Al cargo le falta el mes o el monto', renglon: g }); continue; }
    if (g.mes > base.mesHoy) continue;
    if (!base.clientes.has(g.cliente)) base.clientes.set(g.cliente, { id: g.cliente, nombre: String(g.cliente), vendedor: null, plazo: 0 });
    if (!base.pozos.has(g.cliente)) base.pozos.set(g.cliente, []);
    base.pozos.get(g.cliente).push({ ...g, producto: g.producto ?? null, centavos: cent(g.monto) });
  }
  // Una condición sin producto vale para todos, o para los de su línea. Desde que empieza la que sí lo dice, manda ella: una general más nueva no la cambia
  const pareja = (c) => c.producto === undefined || c.producto === null, condiciones = entradas.condiciones ?? [], nivel = (c) => (!pareja(c) ? 2 : c.linea === undefined || c.linea === null ? 0 : 1), manda = new Map();
  for (const c of [...condiciones].sort((x, y) => nivel(y) - nivel(x))) for (const producto of pareja(c) ? [...base.productos.values()].filter((p) => c.linea === undefined || c.linea === null || p.linea === c.linea).map((p) => p.id) : [c.producto]) {
    const k = `${c.cliente}|${producto}`;
    if ((manda.get(k) ?? []).some((x) => x.nivel > nivel(c) && x.desde <= c.desde)) continue;
    if (!manda.has(k)) manda.set(k, []); manda.get(k).push({ nivel: nivel(c), desde: c.desde });
    if (!base.condiciones.has(k)) base.condiciones.set(k, []);
    base.condiciones.get(k).push({ desde: c.desde, valor: c.descuento_pct });
  }
  // «24% en todo» no trae productos: salen de lo que ese cliente compra. Si ya se contestó y no se anotó qué prometió, o se le dio sin pedirle volumen, no se inventa que quedó de seguir igual, y la cuenta va con lo que compra hoy
  base.solicitudes = base.solicitudes.flatMap((s) => {
    if (s.renglones?.length) return [s];
    const d = s.decision, dado = d?.vigencia_desde != null && d.vigencia_desde <= base.mesHoy, renglones = !s.en ? [] : renglonesParejos(base, { cliente: s.cliente, linea: s.en === 'linea' ? s.linea : null, descuento_pct: s.descuento_pct, promete_pesos_al_mes: s.promete_pesos_al_mes ?? null, desde: dado ? d.vigencia_desde : mesDe(base, s.dia), meses: dado ? d.meses ?? s.meses : 0 }).map(({ volumen_prometido, ...r }) => ({ ...r, ...((!d || s.promete_pesos_al_mes > 0) && { volumen_prometido }), ...(Number.isFinite(s.descuento_actual_pct) && { descuento_actual_pct: s.descuento_actual_pct }) }));
    if (!renglones.length) { base.saltados.push({ motivo: s.en ? 'El cliente no ha comprado nada de lo que cubre el descuento' : 'La solicitud no dice en qué productos', renglon: s }); return []; }
    return [{ ...s, renglones }];
  });
  return base;
}

const mesDe = (base, dia) => (base.meses.find((m) => m.inicio <= dia && dia <= m.fin) ?? base.meses[dia < base.meses[0].inicio ? 0 : base.meses.length - 1]).mes;
const nombreDe = (mapa, id, si_no) => (id === null || id === undefined ? si_no : mapa.get(id)?.nombre ?? String(id));

/** Reparte un monto en centavos entre varios renglones, según su peso, sin perder ni un centavo. */
function reparte(total, pesosDe) {
  const todo = suma(pesosDe); let va = 0, dado = 0;
  return pesosDe.map((p, i) => {
    va += p;
    const hasta = i === pesosDe.length - 1 ? total : todo > 0 ? redondea((total * va) / todo, 0) : i === 0 ? total : dado;
    const x = hasta - dado; dado = hasta; return x;
  });
}

/** El costo de un producto en un mes. Si no hay, se estima con el margen de su línea y se avisa. */
function costoDe(base, producto, mes) {
  const p = base.productos.get(producto), c = valorEn(p?.costo, mes);
  if (c !== null) return { valor: c, estimado: !!p.costo_estimado };
  const m = base.margenLinea[p?.linea];
  if (!Number.isFinite(m)) return { valor: null, estimado: false };
  const clave = `precio|${producto}`;
  if (!base.guardado.has(clave)) {
    let f = 0, q = 0;
    for (const x of base.pares.values()) for (const [k, y] of x.get(producto) ?? []) if (k <= base.ultimoCerrado && k > base.ultimoCerrado - MESES_DE_HISTORIA) { f += y.facturado; q += y.cantidad; }
    base.guardado.set(clave, q > 0 && f > 0 ? de(f / q) : null);
  }
  const precio = base.guardado.get(clave) ?? valorEn(p?.lista, mes);
  return { valor: precio === null ? null : redondea(precio * (1 - m / 100), 4), estimado: true };
}

/** Un renglón por cliente y producto entre dos meses, en centavos. Los cargos que vienen por cliente se reparten según lo facturado. */
export function renglonesDe(base, desde, hasta) {
  const clave = `${desde}|${hasta}`;
  if (base.guardado.has(clave)) return base.guardado.get(clave);
  const salida = [];
  for (const [id, cl] of base.clientes) {
    const suyos = [];
    for (const [producto, porMes] of base.pares.get(id) ?? []) {
      const r = { cliente: id, producto, linea: base.productos.get(producto).linea ?? null, vendedor: cl.vendedor ?? null, mostrador: !!cl.mostrador, cantidad: 0, lista: 0, facturado: 0, bonificacion: 0, notas: 0, notasPrecio: 0, flete: 0, credito: 0, costo: 0, facturadoSinCosto: 0, estimado: false, meses: [] };
      for (const [mes, x] of porMes) {
        if (mes < desde || mes > hasta) continue;
        const c = costoDe(base, producto, mes);
        r.cantidad += x.cantidad; r.lista += x.lista; r.facturado += x.facturado; r.bonificacion += x.bonificacion; r.notas += x.notas; r.flete += x.flete; r.meses.push(mes);
        if (c.valor === null) r.facturadoSinCosto += x.facturado; else r.costo += cent(x.cantidad * c.valor);
        r.estimado ||= c.estimado;
      }
      if (r.meses.length) suyos.push(r);
    }
    const pozo = { bonificacion: 0, notas: 0, notasPrecio: 0, flete: 0 };
    for (const g of base.pozos.get(id) ?? []) {
      if (g.mes < desde || g.mes > hasta) continue;
      const campo = g.tipo === 'nota' ? 'notas' : g.tipo, r = g.producto === null ? null : suyos.find((x) => x.producto === g.producto);
      (r ?? pozo)[campo] += g.centavos;
      if (g.tipo === 'nota' && g.baja_precio) (r ?? pozo).notasPrecio += g.centavos;
    }
    if (!suyos.length) {
      if (!pozo.bonificacion && !pozo.notas && !pozo.flete) continue;
      suyos.push({ cliente: id, producto: null, linea: null, vendedor: cl.vendedor ?? null, mostrador: !!cl.mostrador, cantidad: 0, lista: 0, facturado: 0, bonificacion: 0, notas: 0, notasPrecio: 0, flete: 0, credito: 0, costo: 0, facturadoSinCosto: 0, estimado: false, meses: [] });
    }
    const peso = suyos.map((r) => Math.max(0, r.facturado));
    for (const campo of ['bonificacion', 'notas', 'notasPrecio', 'flete']) if (pozo[campo]) reparte(pozo[campo], peso).forEach((x, i) => { suyos[i][campo] += x; });
    reparte(redondea((suma(suyos, (r) => r.facturado) * base.tasa * diasDeCredito(cl)) / 36000, 0), peso).forEach((x, i) => { suyos[i].credito += x; });
    salida.push(...suyos);
  }
  base.guardado.set(clave, salida);
  return salida;
}

const CARGOS = ['bonificacion', 'notas', 'flete', 'credito'];
/** Junta renglones en un solo total, en pesos, con su contribución. */
export function total(rs) {
  const t = { cantidad: 0, lista: 0, facturado: 0, bonificacion: 0, notas: 0, flete: 0, credito: 0, costo: 0, facturadoSinCosto: 0 };
  let netoSinCosto = 0;                                                            // lo que se cobró de productos sin costo, ya sin sus propios cargos: sale completo, para que no parezca pérdida
  for (const r of rs) { for (const k of Object.keys(t)) t[k] += r[k]; if (r.facturadoSinCosto) netoSinCosto += r.facturadoSinCosto - Math.round((suma(CARGOS, (k) => r[k]) * r.facturadoSinCosto) / (r.facturado || r.facturadoSinCosto)); }
  const neto = t.facturado - suma(CARGOS, (k) => t[k]);
  const contribucion = neto - netoSinCosto - t.costo;
  return {
    lista: de(t.lista), descuento: de(t.lista - t.facturado), facturado: de(t.facturado), bonificacion: de(t.bonificacion), notas: de(t.notas), flete: de(t.flete), credito: de(t.credito),
    neto: de(neto), costo: de(t.costo), contribucion: de(contribucion), margen_pct: neto - netoSinCosto > 0 ? pctDe(contribucion, neto - netoSinCosto) : null,
    facturado_sin_costo: de(t.facturadoSinCosto), neto_sin_costo: de(netoSinCosto), falta_todo_el_costo: t.facturadoSinCosto > 0 && t.facturadoSinCosto >= t.facturado, costo_estimado: rs.some((r) => r.estimado),
  };
}
/** De cada $100 que facturas, cuánto te queda. Solo entre lo que sí trae costo; si no se sabe, nulo. */
export const deCada100 = (t) => { const f = t.facturado - (t.facturado_sin_costo ?? 0); return f > 0.004 ? redondea((t.contribucion / f) * 100) : null; };
const CONCEPTOS = { lista: 'A precio de lista', descuento: 'menos descuentos en factura', facturado: 'Facturado', bonificacion: 'menos bonificaciones', notas: 'menos notas de crédito', flete: 'menos fletes a tu cargo',
  credito: 'menos costo del crédito', neto: 'Precio neto', neto_sin_costo: 'menos lo que cobraste de productos sin costo', costo: 'menos costo del producto', contribucion: 'Lo que te deja' };
/** Los escalones de un total, cada uno con la parte de la lista que representa. */
function escalones(t) {
  return Object.keys(CONCEPTOS).filter((k) => k !== 'neto_sin_costo' || t[k]).map((k) => {
    const nivel = k === 'lista' ? 'base' : k === 'facturado' || k === 'neto' ? 'subtotal' : k === 'contribucion' ? 'total' : 'resta';
    return { clave: k, concepto: CONCEPTOS[k], valor: nivel === 'resta' ? -t[k] || 0 : t[k], parte_de_lista_pct: pctDe(t[k], t.lista), nivel };
  });
}
/** Lo mismo por cada $100 de lista. Las partes suman $100 exactos: el centavo que sobra al redondear va a la más grande de las que se quedaron cortas. */
export function porCien(t) {
  const claves = ['descuento', 'bonificacion', 'notas', 'flete', 'credito']; if (!t.lista) return Object.fromEntries([...claves, 'lista', 'neto', 'costo', 'contribucion', 'se_va'].map((k) => [k, 0]));
  const x = Object.fromEntries(claves.map((k) => [k, cent((t[k] / t.lista) * 100)])), neto = cent((t.neto / t.lista) * 100), contribucion = cent((t.contribucion / t.lista) * 100);
  const sobra = 10000 - neto - suma(claves, (k) => x[k]), orden = claves.filter((k) => t[k]).sort((a, b) => Math.sign(sobra) * (((t[b] / t.lista) * 10000 - x[b]) - ((t[a] / t.lista) * 10000 - x[a])));
  for (let i = 0; i < Math.abs(sobra) && orden.length; i += 1) x[orden[i % orden.length]] += Math.sign(sobra);
  const sin = cent(((t.neto_sin_costo ?? 0) / t.lista) * 100);                     // lo que se recibió de productos sin costo no es costo ni ganancia
  return { ...Object.fromEntries(claves.map((k) => [k, x[k] / 100])), lista: 100, neto: neto / 100, ...(sin && { neto_sin_costo: sin / 100 }), costo: (neto - contribucion - sin) / 100, contribucion: contribucion / 100, se_va: (10000 - neto) / 100 };
}
function cuentaDeTotal(titulo, t) {
  const resta = ['bonificacion', 'notas', 'flete', 'credito', 'neto_sin_costo', 'costo'].filter((k) => t[k]);
  return cuenta(titulo, [renglon('Facturado', '', t.facturado), ...resta.map((k) => renglon(CONCEPTOS[k], t.facturado ? `${porciento((t[k] / t.facturado) * 100)} de lo facturado` : '', -t[k]))], { concepto: 'Lo que queda', valor: t.contribucion, unidad: 'pesos' }, true);
}

// ------------------------------------------------------------------------------------------------ cuánto cuesta atender a cada cliente
export const ventana = (base, hasta, n) => [Math.max(hasta - n + 1, base.primerMes ?? hasta), hasta];

/** Los renglones de un solo cliente entre dos meses. Se separan una vez por periodo, para no recorrer a todos cada vez que se pregunta por uno. */
function renglonesDelCliente(base, desde, hasta, cliente) {
  const clave = `cliente|${desde}|${hasta}`; let m = base.guardado.get(clave);
  if (!m) { m = new Map(); for (const r of renglonesDe(base, desde, hasta)) { const l = m.get(r.cliente); if (l) l.push(r); else m.set(r.cliente, [r]); } base.guardado.set(clave, m); }
  return m.get(cliente) ?? [];
}

/** Bonificación, notas de crédito y flete como parte de lo facturado en los últimos 12 meses cerrados.
 *  Si el cliente casi no ha comprado, usa el promedio de la línea (sin mostradores) y lo dice. */
export function cargosDe(base, cliente, { linea = null, hasta = base.ultimoCerrado } = {}) {
  const [a, b] = ventana(base, hasta, MESES_DE_HISTORIA), cl = base.clientes.get(cliente), rs = base.primerMes === null || b < a ? [] : renglonesDe(base, a, b);
  const parte = (v) => { const f = suma(v, (r) => r.facturado); return f > 0 ? Object.fromEntries(['bonificacion', 'notas', 'flete'].map((k) => [`${k}_pct`, (suma(v, (r) => r[k]) / f) * 100])) : null; };
  const suyos = rs.length ? renglonesDelCliente(base, a, b, cliente) : [], conCompra = new Set(suyos.flatMap((r) => r.meses)).size, minimo = Math.min(COMPRAS_PARA_TENER_HISTORIA, Math.max(1, b - a + 1));
  const propio = conCompra >= minimo ? parte(suyos) : null;
  if (propio) return { ...propio, origen: 'cliente', texto: `Bonificación, notas y flete salen de lo que compró en los últimos ${mesesEnLetra(b - a + 1)}.`, desde: a, hasta: b };
  const otros = rs.filter((r) => !r.mostrador && r.cliente !== cliente), deLinea = linea === null ? null : parte(otros.filter((r) => r.linea === linea)), deTodos = deLinea ?? parte(otros);
  const dado = { ...(Number.isFinite(cl?.bonificacion_pct) && { bonificacion_pct: cl.bonificacion_pct }), ...(Number.isFinite(cl?.flete_pct) && { flete_pct: cl.flete_pct }) };
  const nada = conCompra ? 'Ha comprado muy poco' : 'No tiene compras todavía';
  return { bonificacion_pct: 0, notas_pct: 0, flete_pct: 0, ...deTodos, ...dado, origen: deLinea ? 'linea' : deTodos ? 'empresa' : 'sin_datos', desde: a, hasta: b,
    texto: deLinea ? `${nada}: la cuenta usa lo que cuesta en promedio atender a quien compra ${nombreDe(base.lineas, linea, 'esa línea')}.` : deTodos ? `${nada}: la cuenta usa el promedio de todos tus clientes.` : 'No hay ventas cargadas: la cuenta va sin bonificación, notas ni flete.' };
}

/** Cuánto compra hoy: el promedio de los seis meses cerrados antes de un mes. */
export function volumenDeHoy(base, cliente, producto, mes = base.mesHoy, decimales = 0) {
  if (base.primerMes === null) return { promedio: 0, meses: [] };
  const v = [], x = base.pares.get(cliente)?.get(producto);
  for (let m = Math.max(mes - MESES_DE_VOLUMEN, base.primerMes); m < mes; m += 1) v.push({ mes: m, cantidad: x?.get(m)?.cantidad ?? 0 });
  const p = v.length ? Math.max(0, suma(v, (y) => y.cantidad) / v.length) : 0;      // si devolvió más de lo que compró, cero
  return { promedio: redondea(p, p >= 1 ? decimales : 2), meses: v };
}

/** Los mismos meses del año pasado, cuando entonces compraba al menos 25% más que ahora. Sirve para no contar como ganancia del descuento lo que iba a comprar de todos modos.
 *  Si viene bajando contra hace un año no es temporada: es un cliente que se está yendo, y se dice, pero la cuenta sigue con lo de hoy. */
export function deTemporada(base, cliente, producto, { mes = base.mesHoy, meses = 3 } = {}) {
  if (base.primerMes === null) return null;
  const v = base.pares.get(cliente)?.get(producto), al = (desde, n) => { const ms = Array.from({ length: n }, (_, i) => desde + i); return ms.every((m) => m >= base.primerMes && m <= base.ultimoCerrado) ? suma(ms, (m) => Math.max(0, v?.get(m)?.cantidad ?? 0)) / n : null; };
  const n = Math.min(12, meses), hoy = volumenDeHoy(base, cliente, producto, mes).promedio, entonces = al(mes + 1 - 12, n), hace_un_ano = al(mes - 12 - MESES_DE_VOLUMEN, MESES_DE_VOLUMEN);
  if (entonces === null || !(hoy > 0) || entonces < hoy * 1.25) return null;
  return { volumen: redondea(entonces, entonces >= 1 ? 0 : 2), hoy, meses: n, desde: mes + 1 - 12, hace_un_ano: hace_un_ano === null ? null : redondea(hace_un_ano, 0), viene_bajando: hace_un_ano === null || hoy < hace_un_ano * 0.8 };
}

/** Un descuento anterior de ese cliente en ese producto que ya terminó y sigue puesto. Es lo primero que hay que arreglar antes de hablar de otro. */
export function descuentoVencido(base, s) {
  if ((s.tipo ?? 'precio') === 'plazo') return null;
  const ids = new Set(s.renglones.map((r) => r.producto)), uno = ids.size === 1;
  const anotado = autorizada(s) ? s.decision.regresa_a_pct : undefined;      // al empezar el trato nuevo, el de antes ya no se ve en las facturas
  const x = base.solicitudes.filter((y) => y.id !== s.id && y.cliente === s.cliente && y.dia < s.dia && autorizada(y) && (y.tipo ?? 'precio') !== 'plazo' && y.renglones.some((r) => ids.has(r.producto)) && y.renegociada?.accion !== 'se_queda').map((y) => cumplimiento(base, y)).filter((y) => y.sigue && (y.sigue.sigue_puesto || anotado !== undefined) && !y.sin_termino).sort((a, b) => b.vigencia.hasta - a.vigencia.hasta)[0];
  // Los dos pueden cubrir varios productos: se comparan los que tienen en común. Los porcentajes van nulos si no son los mismos en todos
  const suyos = x?.descuentos.filter((d) => ids.has(d.producto)) ?? [], parejo = (l) => (l.every((y) => Math.abs(y - l[0]) < 0.06) ? l[0] : null);
  if (!suyos.some((d) => d.autorizado_pct > d.antes_pct)) return null;
  return { id: x.id, cumplio: x.estado === 'cumplio', hasta: x.vigencia.hasta, productos: suyos.length, de: x.descuentos.length, descuento_pct: parejo(suyos.map((d) => d.autorizado_pct)), le_toca_pct: anotado ?? parejo(suyos.map((d) => d.antes_pct)), al_mes: uno ? redondea(suma(x.sigue.por_producto.filter((y) => ids.has(y.producto)), (y) => (x.sigue.sigue_puesto ? y.al_mes : 0))) : x.sigue.al_mes, desde_que_termino: x.sigue.desde_que_termino };
}

/** Lo que paga hoy un cliente en un producto: la lista, su descuento y el precio. Sin descuento pactado, el de su última compra. */
function comoPaga(base, cliente, producto, mes = base.mesHoy, descuento = undefined) {
  const p = base.productos.get(producto), compras = base.pares.get(cliente)?.get(producto), ultima = compras ? Math.max(...[...compras.keys()].filter((m) => m <= mes), -Infinity) : -Infinity, u = compras?.get(ultima);
  const deLista = valorEn(p?.lista, mes), lista = deLista ?? (u && u.cantidad ? de(u.facturado / u.cantidad) : 0), pactado = base.condiciones.get(`${cliente}|${producto}`)?.filter((x) => x.desde <= mes) ?? [];
  const d = descuento ?? (pactado.length ? valorEn(pactado, mes) : u && u.lista ? redondea((1 - u.facturado / u.lista) * 100, 4) : 0);
  return { lista, sinLista: deLista === null, descuento: d, precio: precioCon(lista, d), compras };
}
/** Las mismas piezas a los precios, descuentos y costos de hoy: sirve para decidir lo que viene, no para contar lo que pasó.
 *  Bonificación, notas y crédito se mueven con el precio. El flete se queda en pesos, porque es el mismo camión. */
export function aPreciosDeHoy(base, rs) {
  return rs.map((r) => {
    if (r.producto === null || !(r.facturado > 0) || !(r.cantidad > 0)) return r;
    const x = comoPaga(base, r.cliente, r.producto), c = costoDe(base, r.producto, base.mesHoy), facturado = cent(r.cantidad * x.precio), k = facturado / r.facturado, sin = c.valor === null;
    return { ...r, lista: cent(r.cantidad * x.lista), facturado, bonificacion: Math.round(r.bonificacion * k), notas: Math.round(r.notas * k), notasPrecio: Math.round(r.notasPrecio * k), credito: Math.round(r.credito * k), costo: sin ? 0 : cent(r.cantidad * c.valor), facturadoSinCosto: sin ? facturado : 0, estimado: c.estimado };
  });
}

// ------------------------------------------------------------------------------------------------ una solicitud: lo de hoy y lo que pide
const pendiente = (s) => !s.decision;
/** En qué se mide lo que prometió: 'pesos' si cubre varios productos, si la promesa fue en pesos o si alguien ya la midió. Nulo si es en piezas de un producto. */
export const enPesosSeMide = (s) => (s.renglones.length > 1 || Number.isFinite(s.promete_pesos_al_mes) || !!s.medido ? 'pesos' : null);
/** Qué productos cuentan para saber si cumplió: todos, los de su línea o los de la solicitud. */
const queCuenta = (base, s) => (s.mide === 'todo' || s.en === 'todo' ? () => true : s.en === 'linea' ? (p) => base.productos.get(p)?.linea === s.linea : (p) => s.renglones.some((r) => r.producto === p));
/** Lo que se le facturó en un mes de lo que cuenta para su promesa, en pesos, con los clientes que cuentan juntos. */
export function facturadoDe(base, s, mes) {
  const cuentan = queCuenta(base, s);
  return de(suma([...new Set([s.cliente, ...(s.cuenta_con ?? [])])], (c) => suma([...(base.pares.get(c) ?? [])], ([p, v]) => (cuentan(p) ? v.get(mes)?.facturado ?? 0 : 0))));
}
/** Lo mismo, el promedio de los seis meses cerrados que terminan en `hasta`. */
export const facturadoAlMes = (base, s, hasta) => { const m = base.primerMes === null ? [] : ventana(base, Math.min(hasta, base.ultimoCerrado), MESES_DE_VOLUMEN), n = m.length ? m[1] - m[0] + 1 : 0; return n > 0 ? redondea(suma(Array.from({ length: n }, (_, i) => facturadoDe(base, s, m[0] + i))) / n) : 0; };
export const autorizada = (s) => !!s.decision && s.decision.estado.startsWith('autorizada');
export const precioCon = (lista, d) => redondea(lista * (1 - d / 100));

/** De todo lo que los clientes prometieron comprar de más, cuánto compraron. Pesado en dinero: un cliente grande cuenta más. */
export function comoCumplen(base, { vendedor = null } = {}) {
  const k = `comoCumplen|${vendedor}`; if (base.guardado.has(k)) return base.guardado.get(k);
  const v = base.solicitudes.filter((s) => s.decision).map((s) => cumplimiento(base, s)).filter((x) => (x.estado === 'cumplio' || x.estado === 'no_cumplio') && x.adicional && x.adicional.prometido_pesos > 0 && (vendedor === null || x.vendedor.id === vendedor)), pedido = redondea(suma(v, (x) => x.adicional.prometido_pesos)), dado = redondea(suma(v, (x) => x.adicional.comprado_pesos)), pct = pctDe(dado, pedido, 0), alcanza = v.length >= CASOS_PARA_CONCLUIR && pedido > 0;
  const r = { alcanza, casos: v.length, prometido: pedido, comprado: dado, pct: alcanza ? pct : null, texto: alcanza ? `De cada $100 adicionales que tus clientes prometieron comprar, compraron ${pesos(Math.max(0, pct))}.` : v.length ? `${v.length === 1 ? 'Solo ha terminado un descuento' : `Solo han terminado ${numero(v.length)} descuentos`} con volumen prometido: todavía no alcanza para saber cuánto cumplen.` : 'Todavía no termina ningún descuento con volumen prometido.',
    cuenta: alcanza ? cuenta('Cuánto compran de lo adicional que prometen', [renglon('Lo adicional que prometieron', `${numero(v.length)} descuentos que ya terminaron`, pedido), renglon('Lo adicional que compraron', 'contra lo que ya compraban', dado)], { concepto: `${monto(dado)} ÷ ${monto(pedido)}`, valor: pct, unidad: 'porcentaje' }, false) : null };
  base.guardado.set(k, r); return r;
}
/** Con qué parte de lo prometido se hace la prueba del verde. Sin suficientes descuentos terminados, la mitad. */
const loQueCumplen = (base) => { const c = comoCumplen(base); return c.alcanza ? { pct: Math.min(100, Math.max(0, c.pct)), medido: true } : { pct: CUMPLEN_SIN_HISTORIA, medido: false }; };

/** De qué mes son la lista, el costo y el mínimo. En un trato que sigue vigente, los del mes en que empieza, que son los que se facturan; mientras no empiece, los de hoy. En lo demás, los del día en que se pidió. */
function mesDelPrecio(base, s, mes) {
  const d = s.decision; if (!autorizada(s)) return mes;
  if (d.vigencia_desde != null && !d.sin_termino && d.vigencia_desde + (d.meses ?? s.meses ?? 1) - 1 < base.mesHoy) return mes;
  return Math.max(mes, Math.min(base.mesHoy, d.vigencia_desde ?? base.mesHoy));
}

function contexto(base, s, { cargos_hasta, como_se_pidio = false } = {}) {
  const cl = base.clientes.get(s.cliente) ?? { id: s.cliente, nombre: String(s.cliente) }, mes = pendiente(s) ? base.mesHoy : mesDe(base, s.dia), mesPrecio = como_se_pidio ? mes : mesDelPrecio(base, s, mes), hasta = cargos_hasta ?? Math.min(base.ultimoCerrado, mes - 1);
  // Quien pide días pregunta justo por el crédito: si no se sabe cuándo paga hoy o cuánto cuesta el dinero, la cuenta queda sin cifra. En un precio, lo que no se sabe no se cuenta y se avisa
  const deDias = (s.tipo ?? 'precio') === 'plazo', sinPlazo = plazoAcordado(cl, s) === null, plazoHoy = deDias && sinPlazo && !Number.isFinite(cl.paga_a) ? null : diasDeCredito(cl, s), falta = deDias ? loQueFaltaDeDias(base, cl, s) : null;
  const renglones = s.renglones.map((r) => {
    const p = base.productos.get(r.producto) ?? { id: r.producto, nombre: String(r.producto), linea: null };
    const pagaba = comoPaga(base, s.cliente, r.producto, mes, r.descuento_actual_pct), { sinLista, descuento: d, compras } = pagaba, lista = (mesPrecio === mes ? null : valorEn(p.lista, mesPrecio)) ?? pagaba.lista, precio = precioCon(lista, d), g = cargosDe(base, s.cliente, { linea: p.linea ?? null, hasta }), costo = costoDe(base, r.producto, mesPrecio);
    const flete = (precio * g.flete_pct) / 100, vol = Number.isFinite(r.volumen_hoy) ? { promedio: r.volumen_hoy, meses: [] } : volumenDeHoy(base, s.cliente, r.producto, mes, s.en ? 2 : 0);      // en todo o en una línea, los volúmenes chicos cuentan: no se redondean a piezas enteras
    const promete = r.volumen_prometido ?? vol.promedio, t = Number.isFinite(r.volumen_hoy) || !(promete > vol.promedio) || (s.tipo ?? 'precio') === 'plazo' ? null : deTemporada(base, s.cliente, r.producto, { mes, meses: Math.max(1, s.meses ?? 1) }), parte = t && !t.viene_bajando ? Math.min(t.volumen, promete) : vol.promedio;
    const comun = { lista, bonificacion_pct: g.bonificacion_pct, notas_pct: g.notas_pct, tasa_anual_pct: deDias && !base.tasa ? null : base.tasa, costo: costo.valor, sin_credito: deDias ? null : !base.tasa ? 'falta decir cuánto te cuesta el dinero al año' : sinPlazo && !Number.isFinite(cl.paga_a) ? 'no se sabe cuándo paga' : null };
    return { producto: p, unidad: p.unidad ?? 'pieza', lista, sinLista, minimo: valorEn(p.minimo, mesPrecio), costoEstimado: costo.estimado, cargos: g, comun, flete, descuentoHoy: redondea(d, 2), plazoHoy, volumenHoy: parte, promedioHoy: vol.promedio, temporada: t, mesesDeVolumen: vol.meses,
      sinCompras: !compras, prometido: Math.max(0, r.volumen_prometido ?? vol.promedio), pedido: r.descuento_pedido_pct ?? redondea(d, 2), hoy: cascada({ ...comun, precio, flete, plazo: plazoHoy }) };
  });
  return { cumplen: loQueCumplen(base), vencido: descuentoVencido(base, s), cliente: cl, mes, plazoHoy, sinPlazo, falta, plazoPedido: s.plazo_pedido ?? plazoHoy, tipo: s.tipo ?? 'precio', meses: Math.max(1, s.meses ?? 1), renglones };
}

/** Lo que pasa al mes si se acepta una propuesta. Es la única función que hace esta cuenta: la usan la bandeja, las alternativas y el control que mueve la persona. */
function escenario(ctx, prop = {}) {
  const alcance = prop.alcance ?? 'todo', meses = Math.max(1, prop.meses ?? ctx.meses), sumandos = [], hoySumandos = [], rs = ctx.renglones.map((r) => {
    const propio = prop.renglones?.find((x) => x.producto === r.producto.id) ?? {}, d = propio.descuento_pct ?? prop.descuento_pct ?? r.pedido, plazo = prop.plazo ?? ctx.plazoPedido, volumen = propio.volumen ?? prop.volumen ?? r.prometido;
    const con = cascada({ ...r.comun, precio: precioCon(r.lista, d), flete: prop.sin_flete ? 0 : r.flete, plazo, ...(prop.plazo !== undefined && r.comun.tasa_anual_pct && { sin_credito: null }) }), desde = propio.desde_volumen ?? prop.desde_volumen ?? r.volumenHoy;
    const alPrecioDeHoy = alcance === 'adicional' ? Math.min(volumen, desde) : 0, alNuevo = redondea(volumen - alPrecioDeHoy);
    const pideAlgo = alPrecioDeHoy > 0 && (prop.sin_flete || (prop.plazo !== undefined && ctx.tipo !== 'plazo')), igual = pideAlgo ? cascada({ ...r.comun, precio: r.hoy.precio, flete: prop.sin_flete ? 0 : r.flete, plazo: prop.plazo !== undefined && ctx.tipo !== 'plazo' ? prop.plazo : ctx.plazoHoy }).contribucion : r.hoy.contribucion;
    const h = r.hoy.contribucion, c = con.contribucion, dec = r.hoy.decimales, x = (n, y) => `${numero(n)} × ${pesos(y, dec)}`;
    if (h !== null) {
      hoySumandos.push(renglon(`${piezas(r.volumenHoy, r.unidad)} a ${pesos(r.hoy.precio)}`, x(r.volumenHoy, h), redondea(r.volumenHoy * h)));
      if (alPrecioDeHoy) sumandos.push(renglon(`${piezas(alPrecioDeHoy, r.unidad)} a ${pesos(r.hoy.precio)}, como hoy`, x(alPrecioDeHoy, igual), redondea(alPrecioDeHoy * igual)));
      if (alNuevo || !alPrecioDeHoy) sumandos.push(renglon(`${piezas(alNuevo, r.unidad)} a ${pesos(con.precio)}`, x(alNuevo, c), redondea(alNuevo * c)));
    }
    return { producto: r.producto.id, unidad: r.unidad, descuento_pct: d, precio: con.precio, minimo: r.minimo, plazo, volumen, al_precio_de_hoy: alPrecioDeHoy, al_precio_nuevo: alNuevo, contribucion_unidad: c, contribucion_unidad_hoy: h, cascada: con,
      abajo_del_minimo: r.minimo !== null && cent(con.precio) < cent(r.minimo) };
  });
  const falta = rs.some((r) => r.cascada.costo === null) ? 'costo' : ctx.falta, sinCuenta = falta !== null, hoy = sinCuenta ? null : redondea(suma(hoySumandos, (x) => x.valor)), con = sinCuenta ? null : redondea(suma(sumandos, (x) => x.valor));
  const cambio = sinCuenta ? null : redondea(con - hoy), pagaria = suma(rs, (r, i) => r.al_precio_de_hoy * ctx.renglones[i].hoy.precio + r.al_precio_nuevo * r.precio), pagaHoy = suma(rs, (r, i) => r.volumen * ctx.renglones[i].hoy.precio);
  return { alcance, mejora_pct: pagaHoy > 0 ? redondea((1 - pagaria / pagaHoy) * 100, 1) : null, renglones: rs, contribucion_mes: con, contribucion_hoy_mes: hoy, cambio_mes: cambio, cambio_vigencia: sinCuenta ? null : redondea(cambio * meses), meses, falta,
    cuenta: sinCuenta ? null : cuenta('Lo que deja al mes', sumandos, { concepto: 'Lo que te deja al mes', valor: con, unidad: 'pesos' }, true),
    cuenta_del_cambio: sinCuenta ? null : cuenta('Contra lo que deja hoy', [renglon('Con esta propuesta', sumandos.map((x) => x.detalle).join(' + '), con), renglon('menos lo que deja hoy', hoySumandos.map((x) => x.detalle).join(' + '), -hoy || 0)], { concepto: cambio < 0 ? 'Dejas de ganar al mes' : 'Ganas más al mes', valor: cambio, unidad: 'pesos' }, true) };
}

/** Lo que cambia la cuenta si compra de más solo la parte que tus clientes suelen cumplir. Es la prueba que pide el verde. */
function comoSuelen(ctx, e, prop) {
  if (e.cambio_mes === null || !ctx.renglones.some((r) => r.prometido > r.volumenHoy)) return null;
  if (e.alcance === 'al_cumplir') return null;                                    // si no llega no se le paga nada, así que no hay riesgo que medir
  const lleva = (r) => Math.round(r.volumenHoy + (Math.max(0, r.prometido - r.volumenHoy) * ctx.cumplen.pct) / 100);
  return escenario(ctx, { ...prop, volumen: undefined, renglones: ctx.renglones.map((r) => { const { volumen, ...propio } = prop.renglones?.find((x) => x.producto === r.producto.id) ?? {}; return { ...propio, producto: r.producto.id, volumen: volumen !== undefined && volumen < lleva(r) ? volumen : lleva(r) }; }) });
}
/** Rojo: abajo del mínimo o sin ganancia. Verde: ganas si cumple y también con lo que suelen cumplir. Amarillo: lo demás, o cuando otro descuento suyo ya terminó y sigue puesto. */
function semaforo(ctx, e, prop = {}) {
  const motivos = [];
  for (const [i, r] of e.renglones.entries()) {
    const u = r.unidad, donde = e.renglones.length > 1 ? ` en ${minuscula(ctx.renglones[i].producto.nombre)}` : '';      // con varios productos hay que decir cuál
    if (r.abajo_del_minimo) motivos.push({ clave: 'abajo_del_minimo', texto: `Queda ${pesos(redondea(r.minimo - r.precio))} abajo del mínimo${donde}: ${pesos(r.precio)} contra ${pesos(r.minimo)}.` });
    if (r.contribucion_unidad !== null && r.contribucion_unidad <= 0) motivos.push({ clave: 'sin_contribucion', texto: r.contribucion_unidad < 0 ? `Con ese precio pierdes ${pesos(-r.contribucion_unidad)} por ${u}${donde}.` : `Con ese precio no te queda nada por ${u}${donde}.` });
  }
  if (motivos.length) {
    const n = (k) => motivos.filter((m) => m.clave === k).length, abajo = n('abajo_del_minimo'), pierde = n('sin_contribucion'), de = numero(e.renglones.length), en = (x) => `En ${numero(x)} de ${de} productos`;
    return { color: 'rojo', motivos, texto: Math.max(abajo, pierde) < 4 ? motivos[0].texto : [abajo && `${en(abajo)} queda abajo del mínimo.`, pierde && `${en(pierde)} no te queda nada.`].filter(Boolean).join(' ') };
  }
  if (e.cambio_mes === null) return { color: 'sin_datos', motivos: [{ clave: `sin_${e.falta}`, texto: QUE_FALTA[e.falta] }], texto: QUE_FALTA[e.falta] };
  const nada = e.cambio_mes === 0 && e.renglones.every((r) => r.contribucion_unidad === r.contribucion_unidad_hoy);
  if (ctx.vencido && !nada) { const v = ctx.vencido, t = `Su descuento${v.descuento_pct === null ? '' : ` de ${porciento(v.descuento_pct)}`}${v.productos > 1 ? ` en ${numero(v.productos)} productos` : ''} ya terminó y sigue activo. Le ${v.le_toca_pct === null ? 'tocan sus precios de antes' : `toca ${v.le_toca_pct ? porciento(v.le_toca_pct) : 'la lista'}`}.`; return { color: 'amarillo', motivos: [{ clave: 'descuento_vencido', texto: t }], texto: t }; }
  if (e.cambio_mes > 0 || nada) {
    if (nada) { const t = 'No cambia nada contra lo que paga hoy.'; return { color: 'verde', motivos: [{ clave: 'sube', texto: t }], texto: t }; }
    const u = comoSuelen(ctx, e, prop), parte = ctx.cumplen.medido ? 'lo que suelen cumplir tus clientes' : 'la mitad de lo adicional que promete';
    if (u && u.cambio_mes < 0) { const t = `Solo te conviene si cumple todo: ganarías ${monto(e.cambio_mes)} más al mes. Con ${parte}, dejas de ganar ${monto(-u.cambio_mes)}.`; return { color: 'amarillo', motivos: [{ clave: 'solo_si_cumple', texto: t }], texto: t }; }
    const t = u ? `Queda arriba del mínimo. Ganas ${monto(e.cambio_mes)} más al mes si cumple y ${monto(u.cambio_mes)} con ${parte}.` : `Queda arriba del mínimo y ganas ${monto(e.cambio_mes)} más al mes${e.alcance === 'al_cumplir' ? ' si cumple' : ''}.`;
    return { color: 'verde', motivos: [{ clave: 'sube', texto: t }], texto: t };
  }
  const t = e.cambio_mes === 0 ? 'Queda arriba del mínimo, pero no ganas nada a cambio.' : ctx.renglones.some((r) => r.prometido > r.volumenHoy) ? `Queda arriba del mínimo, pero aunque compre lo que promete dejas de ganar ${monto(-e.cambio_mes)} al mes.` : `Queda arriba del mínimo, pero dejas de ganar ${monto(-e.cambio_mes)} al mes, porque no promete comprar más.`;
  return { color: 'amarillo', motivos: [{ clave: 'baja', texto: t }], texto: t };
}

/** Cuánto volumen de más hace falta para quedar igual si se da en todo el pedido. */
function paraQuedarIgual(ctx, e) {
  if (e.contribucion_mes === null) return { pct: null, hay: false, texto: e.falta === 'costo' ? 'Falta el costo para hacer esta cuenta.' : QUE_FALTA[e.falta], cuenta: null };
  const hoy = e.contribucion_hoy_mes, conVolumenDeHoy = redondea(suma(e.renglones.map((x, i) => redondea(ctx.renglones[i].volumenHoy * x.contribucion_unidad)))), uno = ctx.renglones.length === 1 ? ctx.renglones[0] : null, x = e.renglones[0];
  if (!ctx.renglones.some((r) => r.volumenHoy > 0)) return { pct: null, hay: false, texto: 'Hoy no compra este producto, así que no hay nada que igualar.', cuenta: null };
  if (hoy <= 0) return { pct: null, hay: false, texto: `Hoy ya pierdes con este cliente en ${uno ? 'este producto' : `estos ${numero(ctx.renglones.length)} productos juntos`}: vender más no lo arregla.`, cuenta: null };
  if (conVolumenDeHoy <= 0) return { pct: null, hay: false, texto: `No hay volumen que lo compense: ${uno ? `con ese precio ya no ganas nada por ${uno.unidad}` : 'con esos precios ya no ganas nada en total'}.`, cuenta: null };
  const pct = redondea((hoy / conVolumenDeHoy - 1) * 100), promete = uno && uno.volumenHoy ? redondea((uno.prometido / uno.volumenHoy - 1) * 100) : null;
  const necesita = uno ? Math.ceil(redondea(hoy / x.contribucion_unidad, 6)) : null, alcanza = uno ? uno.prometido >= necesita : e.cambio_mes >= 0;
  const veces = redondea(hoy / conVolumenDeHoy, 1), cuanto = pct <= 0 ? null : pct <= 200 ? `${porciento(pct)} más` : `${numero(veces)} veces lo de hoy`;
  const texto = pct <= 0 ? 'No necesita comprar más: esta propuesta no baja lo que te deja.' : uno ? `Para que quedes igual tendría que comprar ${piezas(necesita, uno.unidad)} al mes, ${cuanto}. Promete ${numero(uno.prometido)}.` : `Para que quedes igual tendría que comprar ${cuanto}.`;
  return { pct, hay: true, volumen: necesita, promete_pct: promete, alcanza, texto, cuenta: uno ? cuenta('Volumen para quedar igual', [renglon('Lo que deja hoy al mes', `${numero(uno.volumenHoy)} × ${pesos(uno.hoy.contribucion, uno.hoy.decimales)}`, hoy), renglon(`Lo que dejaría cada ${uno.unidad}`, `a ${pesos(x.precio)}`, x.contribucion_unidad)],
    { concepto: `${monto(hoy)} ÷ ${pesos(x.contribucion_unidad, uno.hoy.decimales)}`, valor: necesita, unidad: uno.unidad }, false) : null };
}

/** El descuento más grande, en medios puntos, que respeta el precio mínimo y deja algo. Nulo si ya no hay espacio sobre lo que tiene hoy. */
function tope(ctx, r, plazo) {
  for (let d = Math.floor((r.minimo !== null && r.lista ? (1 - r.minimo / r.lista) * 100 : 100) * 2 + 1e-9) / 2; d > r.descuentoHoy; d -= 0.5) {
    const c = cascada({ ...r.comun, precio: precioCon(r.lista, d), flete: r.flete, plazo });
    if ((r.minimo === null || cent(c.precio) >= cent(r.minimo)) && (c.contribucion === null || c.contribucion > 0)) return d;
  }
  return null;
}

/** A cuántos días quedó de pagar, en una solicitud o en su ficha. Nulo si no se sabe, que no es lo mismo que de contado: eso es 0. El público en general paga en la caja. */
export const plazoAcordado = (cl, s = {}) => s.plazo_actual ?? cl?.plazo ?? (cl?.mostrador ? 0 : null);
/** Los días de crédito que entran en las cuentas. Si no se sabe a cuántos quedaron, los días en que de verdad paga; si tampoco se saben, ninguno. */
export const diasDeCredito = (cl, s) => plazoAcordado(cl, s) ?? cl?.paga_a ?? 0;
/** Lo que falta para saber cuánto cuestan unos días de más: cuándo paga hoy, o cuánto cuesta el dinero. Agregar días no cuesta lo mismo que dar el plazo completo, así que sin eso no se da la cifra. */
const loQueFaltaDeDias = (base, cl, s) => (plazoAcordado(cl, s) === null && !Number.isFinite(cl?.paga_a) ? 'plazo' : !base.tasa ? 'tasa' : null);
export const QUE_FALTA = { costo: 'Falta el costo del producto o el margen de su línea.', plazo: 'Falta saber cuándo paga hoy.', tasa: 'Falta cargar cuánto te cuesta el dinero al año.' };
/** Quien pide más días para pagar no pide precio: lo decide quien lleva la cobranza. El motor calcula cuánto cuestan y escribe el recado, pero no ofrece días, no los autoriza ni se los promete a nadie. */
export const esDeDias = (s) => s?.tipo === 'plazo';
export const LO_DECIDE_COBRANZA = 'Los días para pagar los decide quien lleva la cobranza.';
/** Lo mismo, dicho: «Tiene 30 días para pagar», «Paga de contado» o «Plazo sin confirmar. En la práctica paga a 58 días». */
export const elPlazo = (cl) => { const n = plazoAcordado(cl); return n === null ? `Plazo sin confirmar${cl.paga_a ? `. En la práctica paga a ${numero(cl.paga_a)} días` : ''}` : n ? `Tiene ${numero(n)} días para pagar` : 'Paga de contado'; };
export const fichaCliente = (base, c) => ({ id: c.id, nombre: c.nombre, vendedor: c.vendedor ?? null, vendedor_nombre: nombreDe(base.vendedores, c.vendedor, c.mostrador ? 'Mostrador' : 'Sin vendedor'), plazo: plazoAcordado(c), vencido: c.vencido ?? null, en_aclaracion: c.en_aclaracion ?? null, paga_a: c.paga_a ?? null, ciudad: c.ciudad ?? null });
export const fichaProducto = (base, p) => ({ id: p.id, clave: p.clave ?? null, nombre: p.nombre, linea: p.linea ?? null, linea_nombre: nombreDe(base.lineas, p.linea, 'Sin línea'), unidad: p.unidad ?? 'pieza' });

/** Los días en que ofrece pagar. Si el dato no viene aparte, se lee de lo que escribió el vendedor: «pagar de contado», «pago a 15 días». Nulo si no ofrece pagar antes. */
export function diasQueOfrece(s) {
  if (Number.isFinite(s.plazo_ofrecido)) return s.plazo_ofrecido;
  const t = s.ofrece ?? '', x = t.match(/pag\w*\s+a\s+(\d+)\s+d[ií]as/i);
  return /pag\w*\s+de\s+contado/i.test(t) ? 0 : x ? Number(x[1]) : null;
}
/** Lo que deja al mes todo lo que compra el cliente. Nulo si casi no compra otra cosa. */
function siSeVaConTodo(base, s, deja) {
  if (base.primerMes === null || base.ultimoCerrado < base.primerMes) return null;
  const [a, b] = ventana(base, base.ultimoCerrado, MESES_DE_HISTORIA), rs = renglonesDe(base, a, b).filter((r) => r.cliente === s.cliente && r.producto !== null && !r.facturadoSinCosto), t = redondea(total(aPreciosDeHoy(base, rs)).contribucion / (b - a + 1));
  return t > deja * 1.1 ? { deja_hoy_mes: t, texto: `Si se va con todo lo que te compra, pierdes ${monto(t)}.` } : null;
}

/** Lo que cuesta al mes financiar completos los días que pide, con lo que compra hoy. No es lo que cambia: para eso hay que saber cuándo paga hoy. */
const diasCompletos = (ctx, e) => (ctx.tipo !== 'plazo' ? null : redondea(suma(e.renglones, (r, i) => redondea(ctx.renglones[i].volumenHoy * -(r.cascada.renglones.find((x) => x.clave === 'credito')?.valor ?? 0)))) || null);
/** Pantalla «La cuenta»: todo lo de una solicitud. */
export function analiza(base, solicitud, opciones = {}) {
  const s = solicitud, ctx = contexto(base, s, opciones), todo = escenario(ctx), adicional = escenario(ctx, { alcance: 'adicional' }), luz = semaforo(ctx, todo), igual = paraQuedarIgual(ctx, todo), cl = ctx.cliente;
  const renglones = ctx.renglones.map((r, i) => {
    const e = todo.renglones[i], porUnidad = r.hoy.contribucion === null ? null : redondea(r.hoy.contribucion - e.contribucion_unidad, r.hoy.decimales);
    return { producto: fichaProducto(base, r.producto), lista: r.lista, minimo: r.minimo, costo: r.comun.costo, costo_estimado: r.costoEstimado,
      hoy: { descuento_pct: r.descuentoHoy, precio: r.hoy.precio, plazo: ctx.plazoHoy, ...(ctx.sinPlazo && { plazo_sin_confirmar: true }), volumen: r.volumenHoy, promedio: r.promedioHoy, temporada: r.temporada && !r.temporada.viene_bajando ? r.temporada : null, meses: r.mesesDeVolumen, cascada: r.hoy }, pide: { descuento_pct: r.pedido, puntos_mas: redondea(r.pedido - r.descuentoHoy), precio: e.precio, plazo: ctx.plazoPedido, volumen: r.prometido, cascada: e.cascada },
      crecimiento_prometido_pct: r.volumenHoy ? redondea((r.prometido / r.volumenHoy - 1) * 100) : null, cuesta_por_unidad: porUnidad };
  });
  const sumandos = renglones.filter((r) => r.cuesta_por_unidad !== null).map((r) => renglon(`${numero(r.pide.volumen)} al mes por ${mesesEnLetra(ctx.meses)}`, `${numero(r.pide.volumen)} × ${ctx.meses} × ${pesos(r.cuesta_por_unidad, r.hoy.cascada.decimales)}`, redondea(r.pide.volumen * ctx.meses * r.cuesta_por_unidad)));
  const enJuego = todo.contribucion_mes === null ? null : redondea(suma(sumandos, (x) => x.valor));
  const avisos = []; let ritmo = null;
  const avisa = (clave, texto, monto) => avisos.push({ clave, texto, ...(monto !== undefined && { monto }) });
  if (cl.vencido > 0) avisa('debe', `Debe ${monto(cl.vencido)} que ya se vencieron, con IVA.`, cl.vencido);
  if (cl.en_aclaracion > 0) avisa('en_aclaracion', `Tiene ${monto(cl.en_aclaracion)} sin pagar, con IVA, de una factura en aclaración.`, cl.en_aclaracion);
  if (ctx.sinPlazo && base.tasa) avisa('plazo_sin_confirmar', ctx.falta === 'plazo' ? 'Falta saber cuándo paga hoy, así que aquí no sale cuánto cambia lo que ganas.' : `No se sabe a cuántos días quedó de pagar. ${cl.paga_a ? `La cuenta usa los ${numero(cl.paga_a)} en que de verdad paga.` : 'La cuenta no trae lo que cuesta su crédito.'}`);
  if (cl.paga_a && cl.paga_a > ctx.plazoHoy + 5 && base.tasa) {
    // La cuenta va con los días que tiene pactados. Si paga más tarde, aquí se dice cuánto cambia
    const r = ctx.renglones.length === 1 ? ctx.renglones[0] : null, con = r && ctx.tipo !== 'plazo' && r.hoy.contribucion !== null ? [r.hoy.precio, todo.renglones[0].precio].map((precio) => cascada({ ...r.comun, precio, flete: r.flete, plazo: cl.paga_a }).contribucion) : null;
    if (con) ritmo = { dias: cl.paga_a, plazo: ctx.plazoHoy, deja_hoy: con[0], deja_pide: con[1], cambia: con[1] < 0 && todo.renglones[0].contribucion_unidad > 0 };
    avisa('paga_tarde', `${ctx.plazoHoy ? `Tiene ${numero(ctx.plazoHoy)} días de crédito` : 'Debería pagar de contado'} y paga a los ${numero(cl.paga_a)}. ${con ? `Por ese atraso ${con[0] < 0 ? `pierdes ${pesos(-con[0])} por ${r.unidad}` : `cada ${r.unidad} te deja ${pesos(con[0])} y no ${pesos(r.hoy.contribucion)}`}.${con[1] === con[0] ? '' : ` Así, con el ${porciento(r.pedido)} que pide ${con[1] < 0 ? `perderías ${pesos(-con[1])} por ${r.unidad}` : `te dejaría ${pesos(con[1])}`}.`}` : 'Ese atraso te cuesta más de lo que dice esta cuenta.'}`);
  }
  if (ctx.vencido && !autorizada(s)) { const v = ctx.vencido; avisa('descuento_vencido', `Mientras no lo regreses a ${v.le_toca_pct === null ? 'sus precios de antes' : v.le_toca_pct ? porciento(v.le_toca_pct) : 'la lista'}, te cuesta ${monto(v.al_mes)} al mes. ${v.cumplio ? 'Esa vez sí compró lo que prometió.' : 'Esa vez no compró lo que prometió.'}`, v.al_mes); }
  for (const r of ctx.renglones) if (r.temporada) {
    const t = r.temporada, n = t.meses === 1 ? 'En el mismo mes' : `En los mismos ${mesesEnLetra(t.meses)}`, u = r.unidad;
    if (!t.viene_bajando) avisa('temporada', `${n} del año pasado te compró ${piezas(t.volumen, u)} al mes, sin este descuento. La cuenta parte de ahí y no de ${numero(t.hoy)}, su promedio de los últimos seis meses.`);
    else if (t.hace_un_ano) avisa('viene_bajando', `Viene bajando: hace un año compraba ${piezas(t.hace_un_ano, u)} al mes, y en los últimos seis meses, ${numero(t.hoy)}.`);
  }
  const ofrece = diasQueOfrece(s);
  if (ofrece !== null && ofrece < ctx.plazoPedido && ctx.tipo !== 'plazo' && base.tasa && todo.cambio_mes !== null) {
    const y = escenario(ctx, { plazo: ofrece }).cambio_mes, dice = (x) => (x < 0 ? `dejas de ganar ${monto(-x)}` : `ganas ${monto(x)} más`);
    avisa('ofrece_pagar_antes', `Ofrece pagar ${ofrece ? `a ${numero(ofrece)} días` : 'de contado'}. Si cumple, ${dice(y)} al mes, y no ${monto(Math.abs(todo.cambio_mes))}.`, y);
  }
  // Si el costo acaba de subir, el precio que se dé hoy tiene que aguantarlo
  if (ctx.renglones.length === 1) { const p = ctx.renglones[0].producto, c = Array.isArray(p.costo) ? [...p.costo].filter((x) => x.desde <= ctx.mes).sort((x, y) => x.desde - y.desde) : [], u = c.at(-1), w = c.at(-2), sube = u && w && w.valor > 0 ? (u.valor / w.valor - 1) * 100 : 0, hace = u ? ctx.mes - u.desde : 0; if (sube >= 3 && hace <= MESES_DE_VOLUMEN) avisa('subio_el_costo', `El costo de este producto subió ${porciento(sube)} ${hace ? `hace ${mesesEnLetra(hace)}` : 'este mes'}. Deja escrito que si vuelve a subir se ajusta el precio.`); }
  // Un aviso por tema. Con varios productos dice en cuáles, o en cuántos si son muchos
  const varios = ctx.renglones.length > 1, son = (f, clave, uno, muchos) => { const l = ctx.renglones.filter(f); if (!l.length) return; if (l.length === 1) avisa(clave, uno(l[0], l[0].producto.nombre)); else avisa(clave, muchos(losProductos(l.map((r) => minuscula(r.producto.nombre))), l)); };
  const sinHistoria = new Set(ctx.renglones.filter((r) => r.cargos.origen !== 'cliente').map((r) => r.cargos.texto)); for (const t of sinHistoria) avisa('sin_historia', t);
  son((r) => r.costoEstimado, 'costo_estimado', (r, n) => `El costo de ${n} se estimó con el margen de la línea que cargaste.`, (l) => `El costo de ${l} se estimó con el margen de la línea que cargaste.`);
  son((r) => r.minimo === null, 'sin_minimo', (r, n) => `${n} no tiene precio mínimo, así que aquí solo revisamos que no te deje pérdida.`, (l) => `No tienen precio mínimo ${l}, así que aquí solo revisamos que no te dejen pérdida.`);
  son((r) => r.sinLista, 'sin_lista', (r, n) => `${n} no tiene precio de lista: se usa el último precio que pagó.`, (l) => `No tienen precio de lista ${l}: se usa el último precio que pagó.`);
  son((r) => r.sinCompras, 'nunca_lo_compra', (r, n) => `Nunca ha comprado ${n}: se compara contra ${r.descuentoHoy ? 'su precio de hoy' : 'la lista'}.`, (l) => `Nunca ha comprado ${l}: se comparan contra su precio de hoy o contra la lista.`);
  { const l = ctx.renglones.filter((r) => !r.sinCompras && r.prometido <= r.volumenHoy); if (l.length) avisa('no_promete_mas', l.length === ctx.renglones.length ? 'No promete comprar más de lo que ya compra.' : `No promete comprar más de ${losProductos(l.map((r) => minuscula(r.producto.nombre)))}.`); }
  { const l = ctx.renglones.filter((r) => r.minimo !== null && cent(r.hoy.precio) < cent(r.minimo)); if (l.length) avisa('ya_abajo', !varios ? `Hoy ya paga ${pesos(redondea(l[0].minimo - l[0].hoy.precio))} menos que el mínimo.` : `Hoy ya paga menos que el mínimo en ${losProductos(l.map((r) => minuscula(r.producto.nombre)))}.`); }
  // Lo que de verdad cambia contra hoy, en dos casos: si compra lo que promete y si sigue comprando lo mismo
  const noSube = todo.contribucion_mes === null ? null : escenario(ctx, { renglones: ctx.renglones.map((r) => ({ producto: r.producto.id, volumen: r.volumenHoy })) }), suelen = comoSuelen(ctx, todo, {}), caso = (e) => ({ contribucion_mes: e.contribucion_mes, cambio_mes: e.cambio_mes, cambio_vigencia: e.cambio_vigencia, cuenta: e.cuenta_del_cambio });
  // Lo que cuesta decir que sí contra lo que cuesta perderlo, los dos en pesos al mes
  const deja = noSube && noSube.contribucion_hoy_mes > 0 ? noSube.contribucion_hoy_mes : null, cuesta = deja === null ? null : redondea(-noSube.cambio_mes), seVa = deja === null || cuesta <= 0 ? null : (() => {
    const conTodo = siSeVaConTodo(base, s, deja), que = varios ? 'esos productos' : 'el producto', dar = ctx.tipo === 'plazo' ? 'Darle los días' : varios ? 'Dárselo' : `Darle el ${porciento(ctx.renglones[0].pedido)}`, parte = cuesta / deja;
    return { deja_hoy_mes: deja, cuesta_mes: cuesta, conviene: cuesta < deja, con_todo: conTodo,
      texto: `${dar} te cuesta ${monto(cuesta)} al mes si no compra más. ${cuesta >= deja ? `Es más de lo que pierdes si deja ${que}: ${monto(deja)}.` : parte >= 0.85 ? `Es casi lo mismo que perder ${que}: ${monto(deja)}.` : `Si deja ${que}, pierdes ${monto(deja)}.`}${conTodo ? ` ${conTodo.texto}` : ''}`,
      cuenta: cuenta('Decir que sí contra perderlo, al mes', [renglon(varios ? 'Lo que te dejan hoy esos productos' : 'Lo que te deja hoy ese producto', '', deja), renglon('menos lo que cuesta darle lo que pide', 'si compra lo mismo', -cuesta || 0)], { concepto: cuesta < deja ? 'Te quedaría' : 'Perderías', valor: redondea(deja - cuesta), unidad: 'pesos' }, true) };
  })();
  return { id: s.id, solicitud: s, tipo: ctx.tipo, estado: s.decision?.estado ?? 'pendiente', dia: s.dia, dias_esperando: pendiente(s) ? base.hoy - s.dia : null, cliente: fichaCliente(base, cl), vendedor: { id: s.vendedor ?? null, nombre: nombreDe(base.vendedores, s.vendedor, 'Sin vendedor') },
    motivo: s.motivo ?? '', ofrece: s.ofrece ?? '', meses: ctx.meses, renglones, semaforo: luz, paga_en_realidad: ritmo, vencido: ctx.vencido, cumplen: ctx.cumplen, falta: todo.falta, que_falta: QUE_FALTA[todo.falta] ?? null, dias_completos_mes: diasCompletos(ctx, todo), si_en_todo: todo, casos: noSube && { cumple: caso(todo), suelen: suelen && { ...caso(suelen), volumen: ctx.renglones.length === 1 ? suelen.renglones[0].volumen : null }, no_sube: caso(noSube) }, si_se_va: seVa, si_en_lo_adicional: adicional, para_quedar_igual: igual, en_juego: enJuego,
    cuenta_en_juego: enJuego === null ? null : cuenta(ctx.tipo === 'plazo' ? 'Lo que cuestan los días de más, si compra lo que promete' : 'Todo el descuento que le darías, si compra lo que promete', sumandos, { concepto: `En ${mesesEnLetra(ctx.meses)}`, valor: enJuego, unidad: 'pesos' }, true),
    cargos: ctx.renglones[0] && { ...ctx.renglones[0].cargos, bonificacion_pct: redondea(ctx.renglones[0].cargos.bonificacion_pct), notas_pct: redondea(ctx.renglones[0].cargos.notas_pct), flete_pct: redondea(ctx.renglones[0].cargos.flete_pct) }, antecedentes: antecedentes(base, s, ctx.renglones.length === 1 ? ctx.renglones[0].descuentoHoy : 0), avisos };
}

/** Lo que cambia contra el precio que le toca, cuando sigue pagando un descuento que ya terminó. */
const contraLeToca = (ctx, e) => redondea(e.cambio_mes - escenario(ctx, { descuento_pct: ctx.vencido.le_toca_pct, volumen: ctx.renglones[0].volumenHoy }).cambio_mes);

/** El control de «La cuenta»: mueve descuento, plazo, volumen o alcance y mira qué pasa.
 *  propuesta: {descuento_pct?, plazo?, volumen?, alcance?: 'todo'|'adicional'|'al_cumplir', desde_volumen?, sin_flete?, meses?} */
export function simula(base, solicitud, propuesta = {}, opciones = {}) {
  const ctx = contexto(base, solicitud, opciones), e = escenario(ctx, propuesta);
  return { ...e, ...(ctx.vencido && ctx.renglones.length === 1 && ctx.vencido.le_toca_pct !== null && e.cambio_mes !== null && { contra_le_toca_mes: contraLeToca(ctx, e) }), semaforo: semaforo(ctx, e, propuesta), ...(e.alcance === 'todo' && { para_quedar_igual: paraQuedarIgual(ctx, e) }) };
}

/** Qué pasó con los descuentos anteriores de este cliente. */
function antecedentes(base, s, ya = 0) {
  const previas = base.solicitudes.filter((x) => x.id !== s.id && x.cliente === s.cliente && x.dia < s.dia && x.decision).sort((a, b) => b.dia - a.dia).map((x) => cumplimiento(base, x));
  const revisadas = previas.filter((x) => x.estado === 'cumplio' || x.estado === 'no_cumplio'), u = revisadas[0];
  return { solicitudes: previas.length, cumplio: revisadas.filter((x) => x.estado === 'cumplio').length, no_cumplio: revisadas.filter((x) => x.estado === 'no_cumplio').length, ultima: u ? { id: u.id, estado: u.estado, pct: u.pct, texto: u.texto } : null,
    texto: u ? `La vez pasada ${u.estado === 'cumplio' ? 'cumplió' : 'no cumplió'}: ${u.texto.charAt(0).toLowerCase()}${u.texto.slice(1)}` : previas[0]?.estado === 'en_duda' ? `Ya tiene un descuento y no está claro si cumplió. ${previas[0].texto}` : previas[0]?.estado === 'sin_promesa' ? 'Ya se le había autorizado un descuento sin pedirle volumen a cambio.' : previas[0]?.sin_termino ? 'Ya tiene un descuento sin fecha de término.' : previas.length ? `Ya había pedido ${previas[0].solicitud.tipo === 'plazo' ? 'más días' : 'descuento'}, pero todavía no hay nada que revisar.` : s.tipo === 'plazo' ? 'Es la primera vez que pide más días para pagar.' : ya > 0 ? `Ya tiene ${porciento(ya)} de descuento. Es la primera vez que pide más.` : 'Es la primera vez que pide descuento.' };
}

const ORDEN = { rojo: 0, amarillo: 0, sin_datos: 0, verde: 1 };
/** Pantalla «Piden descuento»: las solicitudes por contestar. Primero rojas y amarillas; dentro de cada grupo, la que más cuesta. */
export function bandeja(base) {
  const lista = base.solicitudes.filter(pendiente).map((s) => analiza(base, s)).sort((a, b) => ORDEN[a.semaforo.color] - ORDEN[b.semaforo.color] || (b.en_juego ?? Infinity) - (a.en_juego ?? Infinity) || a.dia - b.dia || cmp(a.id, b.id));
  const cuantas = (c) => lista.filter((x) => x.semaforo.color === c).length, primera = lista[0], n = lista.length;
  const renglones = lista.filter((x) => x.en_juego !== null).map((x) => renglon(x.cliente.nombre, x.cuenta_en_juego.renglones.map((r) => r.detalle).join(' + '), x.en_juego)), t = redondea(suma(renglones, (x) => x.valor));
  let frase = 'No hay solicitudes por contestar.';
  if (n) {
    const r = primera.renglones[0], pide = primera.tipo === 'plazo' ? `pide pagar a ${r.pide.plazo} días` : primera.renglones.length > 1 ? `pide descuento en ${EN_LETRA[primera.renglones.length] ?? primera.renglones.length} productos` : r.hoy.descuento_pct ? `pide ${puntos(r.pide.puntos_mas)} más de descuento` : `pide ${porciento(r.pide.descuento_pct)} de descuento`;
    frase = `${n === 1 ? 'Hay una solicitud' : `Hay ${EN_LETRA[n] ?? n} solicitudes`} por contestar. ${n === 1 ? 'Es' : 'Empieza por la'} de ${primera.cliente.nombre}: ${pide}. ${primera.semaforo.texto}`;
  }
  return { titulo: !n ? 'No hay solicitudes por contestar' : n === 1 ? 'Hay una solicitud por contestar' : `Hay ${EN_LETRA[n] ?? n} solicitudes por contestar`, frase, pendientes: n, rojas: cuantas('rojo'), amarillas: cuantas('amarillo'), verdes: cuantas('verde'), sin_datos: cuantas('sin_datos'), en_juego: t, cuenta_en_juego: cuenta('Todo lo que les darías, si compran lo que prometen', renglones, { concepto: 'En toda su vigencia', valor: t, unidad: 'pesos' }, true), lista };
}

// ------------------------------------------------------------------------------------------------ qué pedir a cambio
/** De 303 a 300: dos cifras, para que se pueda decir y recordar. Si con eso ya no queda nada de más, se deja exacto. */
export function desdeRedondo(volumen, promete = Infinity) {
  if (!(volumen >= 100)) return volumen;
  const k = 10 ** (Math.floor(Math.log10(volumen)) - 1), x = Math.round(volumen / k) * k;
  return x < promete ? x : volumen;
}

/** Pantalla «Qué pedir a cambio». Cada alternativa trae vale_mes: cuánto mejora la cuenta contra darle lo que pide, tal como lo pide.
 *  opciones: {dias_menos?, monto_otra_linea?, linea?} para mover los controles. */
export function alternativas(base, solicitud, opciones = {}) {
  if (esDeDias(solicitud)) return { alternativas: [], texto: LO_DECIDE_COBRANZA, tope_pct: null };
  const ctx = contexto(base, solicitud, opciones), pide = escenario(ctx), n = ctx.meses, r = ctx.renglones[0], u = r.unidad, dec = r.hoy.decimales, salida = [];
  if (pide.contribucion_mes === null) return { alternativas: [], texto: 'Falta el costo del producto o el margen de su línea para comparar alternativas.', tope_pct: null };
  const uno = ctx.renglones.length === 1, topes = ctx.renglones.map((x) => ({ producto: x.producto.id, descuento_pct: tope(ctx, x, ctx.plazoPedido) })), topeDe = uno ? topes[0].descuento_pct : null, sinEspacio = topes.every((t) => t.descuento_pct === null);
  const cabe = { renglones: ctx.renglones.map((x, i) => ({ producto: x.producto.id, descuento_pct: Math.min(x.pedido, topes[i].descuento_pct ?? x.descuentoHoy) })) }, dAlt = cabe.renglones[0].descuento_pct, recortado = uno && dAlt < r.pedido;
  const agrega = (x) => salida.push({ aplica: true, por_que_no: null, propuesta: null, semaforo: null, cuenta: null, ...x, vale_mes: x.vale_mes === undefined ? null : x.vale_mes, vale_vigencia: x.vale_mes === undefined || x.vale_mes === null ? null : redondea(x.vale_mes * n) });
  const noAplica = (clave, titulo, por_que_no) => agrega({ clave, titulo, aplica: false, por_que_no });
  const conEscenario = (x, prop) => { const e = escenario(ctx, prop); agrega({ ...x, propuesta: prop, contribucion_mes: e.contribucion_mes, cambio_mes: e.cambio_mes, cambio_vigencia: e.cambio_vigencia, precio: uno ? e.renglones[0].precio : null, descuento_pct: uno ? e.renglones[0].descuento_pct : null, semaforo: semaforo(ctx, e, prop), cuenta: e.cuenta, vale_mes: redondea(e.contribucion_mes - pide.contribucion_mes) }); return e; };
  const adicionales = ctx.renglones.some((x) => x.prometido > x.volumenHoy), corto = recortado ? ` El ${porciento(r.pedido)} que pide queda abajo del mínimo: lo más que puedes dar es ${porciento(dAlt)}.` : '';

  // 0. Si está molesto por algo que falló, eso se arregla una vez; el descuento se paga todos los meses
  if (ctx.cliente.en_aclaracion > 0 && pide.cambio_mes < 0) agrega({ clave: 'una_vez', titulo: 'Resuelve la aclaración, no el precio', que_es: `Tiene ${monto(ctx.cliente.en_aclaracion)} sin pagar, con IVA, de una factura en aclaración. Si procede, una nota de crédito lo arregla una sola vez. El descuento te cuesta ${monto(-pide.cambio_mes)} cada mes.`, vale_mes: redondea(-pide.cambio_mes), contribucion_mes: pide.contribucion_hoy_mes, cambio_mes: 0, cambio_vigencia: 0, cuenta: pide.cuenta_del_cambio });

  // 1. Solo en lo adicional. Desde un número redondo, que es el que se dice y se escribe
  const desde = uno ? desdeRedondo(r.volumenHoy, r.prometido) : null;
  if (!adicionales) noAplica('adicional', 'Solo en lo adicional', 'No promete comprar más, así que no hay piezas adicionales.');
  else if (sinEspacio) noAplica('adicional', 'Solo en lo adicional', 'Ya está en el precio mínimo o muy cerca: no hay descuento que dar.');
  else if (ctx.renglones.every((x) => !x.volumenHoy)) noAplica('adicional', 'Solo en lo adicional', `Todavía no compra ${uno ? 'este producto' : 'estos productos'}: todo sería adicional.`);
  else conEscenario({ clave: 'adicional', titulo: 'Solo en lo adicional', que_es: uno ? `${porciento(dAlt)} solo en lo que pase de ${n > 1 ? `${piezas(redondea(desde * n), u)} en los ${mesesEnLetra(n)} (${numero(desde)} al mes)` : `${piezas(desde, u)} al mes`}. Lo que ya compra se queda como está.${corto}` : 'El descuento solo aplica a lo adicional que compre. Lo que ya compra se queda como está.' }, { alcance: 'adicional', ...(uno && { desde_volumen: desde }), ...cabe });

  // 2. Bonificación al cumplir
  if (!adicionales) noAplica('al_cumplir', 'Bonificación al cumplir', 'No promete un volumen mayor que se pueda revisar.');
  else if (sinEspacio) noAplica('al_cumplir', 'Bonificación al cumplir', 'Ya está en el precio mínimo o muy cerca: no hay descuento que dar.');
  else {
    // Con lo más que permite el mínimo puedes perder aunque cumpla. Se ofrece el descuento más alto con el que sí ganas
    let da = cabe, si = escenario(ctx, { alcance: 'al_cumplir', ...da }), dFin = dAlt;
    for (let d = Math.ceil(dAlt * 2) / 2 - 0.5; uno && !(si.cambio_mes > 0) && d > r.descuentoHoy; d -= 0.5) { const x = { renglones: [{ producto: r.producto.id, descuento_pct: d }] }, y = escenario(ctx, { alcance: 'al_cumplir', ...x }); if (y.cambio_mes > 0) { da = x; si = y; dFin = d; } }
    const menor = dFin < dAlt ? ` Con más de ${porciento(dFin)} en todo el pedido ganas menos que hoy, aunque cumpla.` : corto, costo = redondea(suma(si.renglones.map((x) => redondea(x.volumen * redondea(x.contribucion_unidad_hoy - x.contribucion_unidad, dec))))), sinCumplir = redondea(suma(si.renglones.map((x, i) => redondea(ctx.renglones[i].volumenHoy * x.contribucion_unidad_hoy))));
    if (uno && !(si.cambio_mes > 0)) noAplica('al_cumplir', 'Bonificación al cumplir', 'Con cualquier descuento en todo el pedido ganas menos que hoy, aunque cumpla.');
    else {
    const pideSinCumplir = redondea(suma(pide.renglones.map((x, i) => redondea(ctx.renglones[i].volumenHoy * x.contribucion_unidad))));
    agrega({ clave: 'al_cumplir', titulo: 'Bonificación al cumplir', que_es: `Paga el precio de hoy y al terminar ${n === 1 ? 'el mes' : `los ${mesesEnLetra(n)}`} le devuelves ${uno ? `la diferencia a ${pesos(si.renglones[0].precio)}` : 'el descuento'}, solo si llegó a lo que prometió.${menor}`, propuesta: { alcance: 'al_cumplir', ...da }, precio: uno ? si.renglones[0].precio : null, descuento_pct: uno ? dFin : null, contribucion_mes: si.contribucion_mes, cambio_mes: si.cambio_mes, cambio_vigencia: si.cambio_vigencia, semaforo: semaforo(ctx, si),
      si_cumple: { cuesta_mes: costo, cuesta_vigencia: redondea(costo * n), contribucion_mes: si.contribucion_mes, cambio_mes: si.cambio_mes }, si_no_cumple: { cuesta_mes: 0, cuesta_vigencia: 0, contribucion_mes: sinCumplir, cambio_mes: 0 }, vale_mes: redondea(sinCumplir - pideSinCumplir), vale_si: 'si no cumple',
      cuenta: cuenta('Lo que te ahorras si no cumple, al mes', [renglon('Al precio de hoy, con lo que ya compra', uno ? `${numero(r.volumenHoy)} × ${pesos(r.hoy.contribucion, dec)}` : '', sinCumplir), renglon('menos lo que quedaría con el descuento ya dado', uno ? `${numero(r.volumenHoy)} × ${pesos(pide.renglones[0].contribucion_unidad, dec)}` : '', -pideSinCumplir || 0)], { concepto: 'Te ahorras', valor: redondea(sinCumplir - pideSinCumplir), unidad: 'pesos' }, true) });
    }
  }

  // 3. Un descuento menor
  const cargoFijo = (x) => 1 - (x.comun.bonificacion_pct + x.comun.notas_pct) / 100;
  if (!uno) noAplica('descuento_menor', 'Un descuento menor', 'Pide varios productos: mueve el descuento de cada uno en la cuenta.');
  else if (r.hoy.contribucion <= 0) noAplica('descuento_menor', 'Un descuento menor', 'Hoy ya pierdes con este producto: cualquier descuento lo empeora.');
  else if (r.prometido <= r.volumenHoy) noAplica('descuento_menor', 'Un descuento menor', 'Si no compra más, cualquier descuento te deja menos.');
  else {
    const debeDejar = (r.volumenHoy * r.hoy.contribucion) / r.prometido, k = cargoFijo(r) - (base.tasa * ctx.plazoPedido) / 36000, precioIgual = (debeDejar + r.hoy.flete + r.hoy.costo) / k, exacto = redondea((1 - precioIgual / r.lista) * 100, 2);
    let d = Math.floor(Math.min(exacto, r.pedido) * 2 + 1e-9) / 2; if (topeDe !== null) d = Math.min(d, topeDe);
    while (d > r.descuentoHoy && escenario(ctx, { descuento_pct: d }).cambio_mes < 0) d -= 0.5;
    if (sinEspacio || d <= r.descuentoHoy) noAplica('descuento_menor', 'Un descuento menor', sinEspacio ? 'Ya está en el precio mínimo o muy cerca: no hay descuento que dar.' : `Con lo que promete, lo más que aguanta es ${porciento(Math.floor(exacto * 10 + 1e-9) / 10)}, menos de medio punto sobre lo que ya tiene.`);
    else conEscenario({ clave: 'descuento_menor', titulo: d >= r.pedido ? 'El descuento que pide cabe' : `${porciento(d)} en lugar de ${porciento(r.pedido)}`, que_es: d >= r.pedido ? (topeDe !== null && topeDe < exacto ? `Con ${piezas(r.prometido, u)} al mes puedes llegar hasta ${porciento(topeDe)}. Más abajo quedas debajo del precio mínimo.` : `Con ${piezas(r.prometido, u)} al mes aguantas hasta ${porciento(Math.floor(exacto * 10 + 1e-9) / 10)} sin ganar menos que hoy.`) : topeDe !== null && topeDe < exacto ? `Es lo más que puedes dar en todo el pedido sin bajar del precio mínimo. Si compra ${piezas(r.prometido, u)} al mes, no ganas menos que hoy.` : `Es lo más que puedes dar en todo el pedido sin ganar menos que hoy, si compra ${piezas(r.prometido, u)} al mes.`, maximo_exacto_pct: exacto, lo_limita: topeDe !== null && topeDe < exacto ? 'el precio mínimo' : 'lo que deja hoy' }, { descuento_pct: d });
  }

  // 4. Pago más rápido
  const ventaMes = redondea(suma(pide.renglones, (x) => redondea(x.volumen * x.precio)));
  {
    const plazo = ctx.plazoPedido, ofrece = diasQueOfrece(solicitud), yaOfrece = ofrece !== null && ofrece < plazo, dias = Math.min(opciones.dias_menos ?? (yaOfrece ? plazo - ofrece : plazo), plazo), vale = (k) => pagoMasRapido({ monto: ventaMes, tasa_anual_pct: base.tasa, dias: k });
    if (!plazo || !base.tasa) noAplica('pago_rapido', 'Pago más rápido', plazo ? 'Falta cargar cuánto te cuesta el dinero al año.' : ctx.sinPlazo ? 'Falta confirmar a cuántos días paga hoy.' : 'Ya paga de contado.');
    else agrega({ clave: 'pago_rapido', ya_lo_ofrece: yaOfrece && dias === plazo - ofrece, titulo: yaOfrece && dias === plazo - ofrece ? `Ya ofrece pagar ${ofrece ? `a ${numero(ofrece)} días` : 'de contado'}` : dias === plazo ? 'Que pague de contado' : `Que pague a ${plazo - dias} días`, que_es: yaOfrece && dias === plazo - ofrece ? `Hoy ${ctx.sinPlazo ? 'paga a los' : 'tiene'} ${plazo} días. Tómale la palabra y déjalo escrito en la respuesta.` : `Hoy ${ctx.sinPlazo ? 'paga a los' : 'tiene'} ${plazo} días. Cada día que se acorta baja el costo de darle crédito.`, vale_mes: vale(dias), dias_menos: dias, opciones: [...new Set([15, 30, plazo].filter((k) => k <= plazo))].map((k) => ({ dias_menos: k, queda_a: plazo - k, vale_mes: vale(k), vale_vigencia: redondea(vale(k) * n) })),
      cuenta: cuenta('Lo que vale que pague antes, al mes', [renglon('Lo que te compraría al mes', pide.renglones.map((x) => `${numero(x.volumen)} × ${pesos(x.precio)}`).join(' + '), ventaMes), renglon('Costo del dinero al año', '', base.tasa, 'porcentaje'), renglon('Días que se acorta', '', dias, 'días')], { concepto: `${monto(ventaMes)} × ${porciento(base.tasa)} × ${dias} ÷ 360`, valor: vale(dias), unidad: 'pesos' }, false) });
  }

  // 5. Otra línea
  const pierde = Math.max(0, -pide.cambio_mes), otras = margenDeOtrasLineas(base, ctx, solicitud.cliente), elegida = otras.find((x) => x.linea === opciones.linea) ?? otras[0];
  if (!elegida) noAplica('otra_linea', 'Otra línea', `Ninguna otra línea deja más que ${uno ? 'este producto' : 'estos productos'}.`);
  else {
    const compra = opciones.monto_otra_linea ?? (pierde ? Math.ceil(pierde / (elegida.deja_pct / 100) / 100) * 100 : 10000), v = redondea((compra * elegida.deja_pct) / 100);
    agrega({ clave: 'otra_linea', titulo: `Que te compre ${elegida.nombre.toLowerCase()}`, que_es: opciones.monto_otra_linea === undefined && pierde ? `Para recuperar los ${monto(pierde)} que dejas de ganar al mes tendría que comprarte ${monto(compra)} al mes de esa línea.${elegida.ya_compra_mes ? ` Hoy te compra ${monto(elegida.ya_compra_mes)}.` : ' Hoy no te compra nada de ella.'}` : `De cada $100 que te compre de esa línea te quedan ${pesos(elegida.deja_pct)}.`, vale_mes: v, linea: elegida.linea, monto_mes: compra, lineas: otras,
      cuenta: cuenta('Lo que deja la otra línea al mes', [renglon('Lo que tendría que comprar', '', compra), renglon('Lo que deja esa línea con este cliente', elegida.explica, elegida.deja_pct, 'porcentaje')], { concepto: `${monto(compra)} × ${porciento(elegida.deja_pct, 2)}`, valor: v, unidad: 'pesos' }, false) });
  }

  // 6. Menos flete
  const fleteMes = redondea(suma(ctx.renglones.map((x) => redondea(x.prometido * x.hoy.flete))));
  if (!fleteMes) noAplica('menos_flete', 'Que recoja en sucursal', 'Hoy no pagas flete por este cliente.');
  else agrega({ clave: 'menos_flete', titulo: 'Que recoja en sucursal', que_es: uno ? `Llevarle cada ${u} te cuesta ${pesos(r.hoy.flete)}. Si recoge, eso se queda contigo.` : 'Si recoge, el flete se queda contigo.', vale_mes: fleteMes, cuenta: cuenta('El flete que dejas de pagar al mes', ctx.renglones.map((x) => renglon(x.producto.nombre, `${numero(x.prometido)} × ${pesos(x.hoy.flete, x.hoy.decimales)}`, redondea(x.prometido * x.hoy.flete))), { concepto: 'Flete al mes', valor: fleteMes, unidad: 'pesos' }, true) });

  return { alternativas: salida, pide: { contribucion_mes: pide.contribucion_mes, cambio_mes: pide.cambio_mes, cambio_vigencia: pide.cambio_vigencia, semaforo: semaforo(ctx, pide) }, tope_pct: topeDe, meses: n,
    texto: sinEspacio ? 'Ya paga el precio mínimo o muy cerca: solo queda negociar pago, flete u otra línea.' : recortado ? `Sin bajar del mínimo puedes llegar a ${porciento(topeDe)}: ${pesos(precioCon(r.lista, topeDe))}.` : 'Lo que pide queda arriba del mínimo.' };
}

/** Lo que dejaría cada peso de otras líneas con este cliente: el margen de la línea menos lo que cuesta atenderlo. */
function margenDeOtrasLineas(base, ctx, cliente) {
  if (base.primerMes === null || base.ultimoCerrado < base.primerMes) return [];
  const [a, b] = ventana(base, base.ultimoCerrado, MESES_DE_HISTORIA), rs = renglonesDe(base, a, b).filter((x) => !x.mostrador && x.linea !== null), r = ctx.renglones[0], g = r.cargos, atenderlo = g.bonificacion_pct + g.notas_pct + g.flete_pct + (base.tasa * ctx.plazoHoy) / 360;
  const deja = r.hoy.precio ? (r.hoy.contribucion / r.hoy.precio) * 100 : 0, suyas = new Set(ctx.renglones.map((x) => x.producto.linea)), salida = [];
  for (const l of base.lineas.values()) {
    const v = rs.filter((x) => x.linea === l.id && !x.facturadoSinCosto), f = suma(v, (x) => x.facturado);
    if (suyas.has(l.id) || f <= 0) continue;
    const bruto = redondea((1 - suma(v, (x) => x.costo) / f) * 100), pct = redondea(bruto - redondea(atenderlo));
    if (pct > deja && pct > 0) salida.push({ linea: l.id, nombre: l.nombre, deja_pct: pct, explica: `${porciento(bruto, 2)} de margen menos ${porciento(redondea(atenderlo), 2)} que cuesta atenderlo`, ya_compra_mes: redondea(de(suma(v.filter((x) => x.cliente === cliente), (x) => x.facturado)) / (b - a + 1), 0) });
  }
  return salida.sort((x, y) => y.deja_pct - x.deja_pct);
}

/** ¿Y si subo el precio? Cuánto volumen se puede perder y quedar igual. ya_subio: cuánto cambió su precio desde su primera compra de los últimos doce meses. deja_hoy_mes: lo que se pierde si se va. */
export function siSuboElPrecio(base, { cliente, producto, alza_pct }) {
  const s = { id: null, dia: base.hoy, cliente, tipo: 'precio', meses: 1, renglones: [{ producto }], decision: null }, ctx = contexto(base, s), r = ctx.renglones[0], precio = redondea(r.hoy.precio * (1 + alza_pct / 100)), con = cascada({ ...r.comun, precio, flete: r.flete, plazo: ctx.plazoHoy }), c0 = r.hoy.contribucion, c1 = con.contribucion;
  const primera = [...(base.pares.get(cliente)?.get(producto) ?? [])].filter(([m, y]) => m >= base.mesHoy - MESES_DE_HISTORIA && m < base.mesHoy && y.cantidad > 0 && y.facturado > 0).sort((x, y) => x[0] - y[0])[0], era = primera && redondea(primera[1].facturado / 100 / primera[1].cantidad);
  const comun = { ya_subio: era ? { desde: primera[0], de: era, a: r.hoy.precio, pct: redondea((r.hoy.precio / era - 1) * 100, 1) } : null, deja_hoy_mes: c0 === null ? null : redondea(r.volumenHoy * c0), precio_hoy: r.hoy.precio, precio_nuevo: precio, contribucion_hoy: c0, contribucion_nueva: c1, volumen_hoy: r.volumenHoy, hoy: r.hoy, con_alza: con, formula_corta_pct: c0 > 0 ? alzaCorta({ margen_pct: r.hoy.margen_pct, alza_pct }) : null };
  if (c0 === null) return { ...comun, puede_perder_pct: null, texto: 'Falta el costo para hacer esta cuenta.', cuenta: null };
  if (!(alza_pct > 0)) return { ...comun, puede_perder_pct: null, texto: 'Escribe un alza mayor que cero.', cuenta: null };
  if (c0 <= 0) return { ...comun, puede_perder_pct: null, texto: c1 > 0 ? 'Hoy pierdes con este producto. Con el alza empieza a dejar.' : 'Hoy pierdes con este producto, y con esa alza todavía no deja.', cuenta: null };
  const pct = Math.floor((1 - c0 / c1) * 1000 + 1e-9) / 10;      // es un máximo: se redondea hacia abajo
  return { ...comun, puede_perder_pct: pct, puede_perder_volumen: Math.floor(redondea((r.volumenHoy * pct) / 100, 4)), gana_mes_si_no_pierde: redondea(r.volumenHoy * redondea(c1 - c0, r.hoy.decimales)), texto: `Si subes ${porciento(alza_pct)} puedes perder hasta ${porciento(pct)} del volumen y quedas igual.`,
    cuenta: cuenta('Cuánto volumen aguantas perder', [renglon(`Lo que deja hoy cada ${r.unidad}`, `a ${pesos(r.hoy.precio)}`, c0), renglon(`Lo que dejaría cada ${r.unidad}`, `a ${pesos(precio)}`, c1)], { concepto: `1 − ${pesos(c0, r.hoy.decimales)} ÷ ${pesos(c1, r.hoy.decimales)}`, valor: pct, unidad: 'porcentaje' }, false) };
}

// ------------------------------------------------------------------------------------------------ ¿cumplió?
/** Qué parte de lo prometido lleva. Si no llegó nunca dice 100, aunque le falte una pieza. */
const avance = (compro, prometio) => (prometio ? (compro < prometio ? Math.min(99.9, redondea((compro / prometio) * 100, 2)) : redondea((compro / prometio) * 100, 2)) : null);
const avanceTexto = (p) => (p >= 98.5 && p < 100 ? porciento(Math.min(99.9, Math.floor(p * 10) / 10), 1) : porciento(p, 0));      // quien no llegó no puede leerse como si hubiera llegado

const mesPedidoDe = (base, s) => mesDe(base, s.dia);
/** Los días de ese mes en que no se le surtió por falta de pago: {desde, hasta}, o nulo. */
const detenidoEn = (base, cl, mes) => { const m = base.meses.find((z) => z.mes === mes); return cl.detenido?.findLast((y) => y.desde <= m.fin && (y.hasta === null || y.hasta >= m.inicio)) ?? null; };
/** Un descuento autorizado, mes con mes: lo que prometió, lo que compró, lo que costó y lo que dejó. */
export function cumplimiento(base, s) {
  const d = s.decision, cl = base.clientes.get(s.cliente) ?? { id: s.cliente, nombre: String(s.cliente) }, comun = { id: s.id, solicitud: s, cliente: fichaCliente(base, cl), vendedor: { id: s.vendedor ?? null, nombre: nombreDe(base.vendedores, s.vendedor, 'Sin vendedor') }, productos: s.renglones.map((r) => fichaProducto(base, base.productos.get(r.producto) ?? { id: r.producto, nombre: String(r.producto) })), dia: s.dia, dia_decision: d?.dia ?? null, condicion: d?.condicion ?? null };
  // El trato es un porcentaje de la lista: si la lista cambia, su precio cambia, y hay que avisarle
  const mesDecidio = d ? mesDe(base, d.dia) : null, cambioDeLista = !d || !autorizada(s) || s.renglones.length !== 1 || s.tipo === 'plazo' ? null : (() => { const r = s.renglones[0], p = base.productos.get(r.producto), era = valorEn(p?.lista, mesDecidio), hasta = d.vigencia_desde == null ? base.mesHoy : Math.min(base.mesHoy, d.vigencia_desde + (d.meses ?? s.meses) - 1), es = valorEn(p?.lista, hasta), pct = r.descuento_autorizado_pct ?? d.descuento_pct ?? r.descuento_pedido_pct; if (!era || !es || cent(era) === cent(es) || !Number.isFinite(pct)) return null; return { lista_de: era, lista_a: es, alza_pct: redondea((es / era - 1) * 100, 1), de: precioCon(era, pct), a: precioCon(es, pct), mes: p.lista.filter((x) => x.desde > mesDecidio && x.desde <= hasta).at(-1)?.desde ?? hasta }; })();
  // Mientras no paga lo vencido el trato no empieza: lo que importa es si sigue comprando y si debe más
  const mientras = !d?.falta || !(base.ultimoCerrado >= mesDecidio) ? null : (() => { const r = s.renglones[0], unidad = enPesosSeMide(s), antes = unidad ? facturadoAlMes(base, s, mesPedidoDe(base, s) - 1) : volumenDeHoy(base, s.cliente, r.producto, mesPedidoDe(base, s)).promedio, compro = Math.max(0, unidad ? facturadoDe(base, s, base.ultimoCerrado) : base.pares.get(s.cliente)?.get(r.producto)?.get(base.ultimoCerrado)?.cantidad ?? 0); return { unidad, mes: base.ultimoCerrado, compro, antes, bajo: compro < antes * 0.8, debe: cl.vencido ?? 0, debia: d.vencido ?? null, detenido: detenidoEn(base, cl, base.ultimoCerrado) }; })();
  // Si se le dijo que no: lo que compró en el último mes completo después de la respuesta contra lo que compraba
  const tras = !d || autorizada(s) || s.renglones.length !== 1 || !(base.ultimoCerrado > mesDecidio) ? null : (() => { const r = s.renglones[0], antes = volumenDeHoy(base, s.cliente, r.producto, mesPedidoDe(base, s)).promedio, compro = Math.max(0, base.pares.get(s.cliente)?.get(r.producto)?.get(base.ultimoCerrado)?.cantidad ?? 0); return { mes: base.ultimoCerrado, compro, antes, bajo: compro < antes * 0.8, detenido: detenidoEn(base, cl, base.ultimoCerrado) }; })();
  comun.cambio_de_lista = cambioDeLista; comun.mientras = mientras; comun.tras_el_no = tras; comun.se_puso_al_corriente = d?.pago_dia ?? null;
  const vacio = { meses: [], prometido: null, comprado: null, pct: null, costo: null, dejo: null, sigue: null, adicional: null, despues: null, ritmo: null, regreso: null };
  if (!d) return { ...comun, ...vacio, estado: 'pendiente', texto: 'Falta contestarla.' };
  if (!autorizada(s)) return { ...comun, ...vacio, estado: 'rechazada', texto: d.condicion ?? 'No se autorizó.' };
  if (d.vigencia_desde === null || d.vigencia_desde === undefined || d.vigencia_desde > base.mesHoy) return { ...comun, ...vacio, estado: 'por_empezar', vigencia: d.vigencia_desde == null ? null : { desde: d.vigencia_desde, hasta: d.vigencia_desde + (d.meses ?? s.meses) - 1 }, falta: d.falta ?? null, texto: d.falta ? `Todavía no empieza: falta ${d.falta}.` : d.vigencia_desde == null ? 'Todavía no empieza.' : d.vigencia_desde - base.mesHoy === 1 ? 'Empieza el mes que viene.' : `Empieza en ${mesesEnLetra(d.vigencia_desde - base.mesHoy)}.` };
  // Lo prometido puede cerrarse antes que el descuento: un solo pedido grande, por ejemplo. Si para entonces no llegó, el descuento ya no le toca y se acaba ahí
  const pactados = d.meses ?? s.meses, desde = d.vigencia_desde, cierra = s.medido?.hasta, corta = Number.isFinite(cierra) && cierra >= desde && cierra < desde + pactados - 1 && cierra <= base.ultimoCerrado && s.medido.comprado < s.medido.prometido, n = corta ? cierra - desde + 1 : pactados, hasta = desde + n - 1, mesPedido = mesDe(base, s.dia), varios = s.renglones.length > 1, alCumplir = d.alcance === 'al_cumplir', esPlazo = s.tipo === 'plazo';
  const deRenglon = (r) => {
    const p = base.productos.get(r.producto) ?? {}, pactado = base.condiciones.get(`${s.cliente}|${r.producto}`)?.filter((x) => x.desde <= mesPedido) ?? [], ventas = base.pares.get(s.cliente)?.get(r.producto), previa = ventas ? [...ventas.entries()].filter(([m]) => m <= mesPedido && m < desde).sort((a, b) => b[0] - a[0])[0]?.[1] : null;
    const antes = r.descuento_actual_pct ?? (pactado.length ? valorEn(pactado, mesPedido) : previa?.lista ? (1 - previa.facturado / previa.lista) * 100 : 0), aut = r.descuento_autorizado_pct ?? d.descuento_pct ?? r.descuento_pedido_pct ?? antes;
    // Sin precio de lista, el descuento se mide contra lo que pagaba antes
    const pagaba = previa?.cantidad > 0 && antes < 100 ? de(previa.facturado / previa.cantidad) / (1 - antes / 100) : 0, listaEn = (m) => valorEn(p.lista, m) ?? pagaba;
    return { producto: r.producto, unidad: p.unidad ?? 'pieza', prometido: r.volumen_prometido ?? 0, antes, autorizado: aut, precioRegreso: (m) => precioCon(listaEn(m), d.regresa_a_pct ?? antes), precioAntes: (m) => precioCon(listaEn(m), antes), precioNuevo: (m) => precioCon(listaEn(m), aut), sinLista: (m) => valorEn(p.lista, m) === null, en: (m) => ventas?.get(m) ?? { cantidad: 0, facturado: 0 } };
  };
  // Lo prometido en pesos se mide con lo que se facturó. Con varios productos y la promesa en piezas, todas van al precio autorizado del primer mes
  const enFactura = Number.isFinite(s.promete_pesos_al_mes), enPesos = enPesosSeMide(s) === 'pesos', quienes = [...new Set([s.cliente, ...(s.cuenta_con ?? [])])];
  const facturo = (m) => facturadoDe(base, s, m), piezasDe = (r, m) => suma(quienes, (c) => base.pares.get(c)?.get(r.producto)?.get(m)?.cantidad ?? 0);
  const rs = s.renglones.map(deRenglon), peso = (r) => (enPesos && !enFactura ? r.precioNuevo(desde) : 1), u = enPesos ? 'pesos' : rs[0].unidad, compro = (m) => (enFactura ? facturo(m) : redondea(suma(rs, (r) => piezasDe(r, m) * peso(r))));
  const meses = [];
  for (let m = desde; m <= hasta; m += 1) {
    const estado = m <= base.ultimoCerrado ? 'cerrado' : m === base.mesHoy ? 'en_curso' : 'por_venir', prometido = enFactura ? s.promete_pesos_al_mes : redondea(suma(rs, (r) => r.prometido * peso(r))), comprado = estado === 'por_venir' ? null : compro(m);
    meses.push({ mes: m, estado, prometido, comprado, comprado_pesos: estado === 'por_venir' ? null : de(suma(rs, (r) => r.en(m).facturado)), prometido_pesos: redondea(suma(rs, (r) => r.prometido * r.precioNuevo(m))), pct: comprado === null ? null : avance(comprado, prometido) });
  }
  const cerrados = meses.filter((m) => m.estado === 'cerrado'), vistos = meses.filter((m) => m.estado !== 'por_venir'), termino = hasta <= base.ultimoCerrado, enCifraCerrada = (v) => (Math.abs(v - Math.round(v)) <= 0.0051 * n ? Math.round(v) : v), prometido = s.medido?.prometido ?? enCifraCerrada(redondea(suma(cerrados, (m) => m.prometido))), comprado = s.medido?.comprado ?? redondea(suma(cerrados, (m) => m.comprado)), llevaTodo = s.medido?.comprado ?? redondea(suma(vistos, (m) => m.comprado)), prometidoTotal = s.medido?.prometido ?? enCifraCerrada(redondea(suma(meses, (m) => m.prometido)));      // 200 en tres meses son 66.67 al mes, y no 200.01 en total
  const pct = avance(comprado, prometido), llego = termino ? comprado >= prometidoTotal : llevaTodo >= prometidoTotal, prom = cerrados.length ? redondea(comprado / cerrados.length, comprado / cerrados.length >= 1 ? 0 : 2) : null;
  // Si el descuento empezó antes de la primera venta que hay, no se sabe cuánto compró en esos meses
  const duda = s.duda ?? (base.primerMes !== null && desde < base.primerMes && !s.medido ? 'No hay ventas de todos esos meses para saber si cumplió.' : null);
  const estado = !termino ? 'en_curso' : !prometidoTotal ? 'sin_promesa' : duda ? 'en_duda' : llego ? 'cumplio' : 'no_cumplio', q = (x) => (enPesos ? monto(x) : numero(x));
  // Lo que costó: el descuento autorizado por las unidades que sí compró
  // «Solo en lo adicional» se mide sumando toda la vigencia: un mes alto y dos bajos no son más compra
  const umbral = (r) => (d.desde_volumen ?? volumenDeHoy(base, s.cliente, r.producto, mesPedido).promedio) * n, pasados = (r, m) => Math.max(0, suma(meses.filter((x) => x.mes <= m), (x) => r.en(x.mes).cantidad) - umbral(r));
  const conDescuento = (r, m) => (d.alcance === 'adicional' ? redondea(pasados(r, m) - pasados(r, m - 1)) : Math.max(0, r.en(m).cantidad));
  const costos = alCumplir ? [] : vistos.filter((m) => rs.some((r) => r.en(m.mes).cantidad > 0) && (d.alcance !== 'adicional' || rs.some((r) => conDescuento(r, m.mes) > 0))).map((m) => ({ ...renglon(`mes ${m.mes}`, varios ? '' : `${numero(conDescuento(rs[0], m.mes))} × (${pesos(rs[0].precioAntes(m.mes))} − ${pesos(rs[0].precioNuevo(m.mes))})`, redondea(suma(rs, (r) => redondea(conDescuento(r, m.mes) * redondea(r.precioAntes(m.mes) - r.precioNuevo(m.mes)))))), mes: m.mes }));
  const deMenosEn = (m) => de(suma(rs, (r) => cent(r.en(m).cantidad * r.precioRegreso(m)) - r.en(m).facturado));      // ya terminada la vigencia: lo que se factura de menos contra el precio de antes
  let costo = redondea(suma(costos, (x) => x.valor));
  if (d.plazo !== undefined && d.plazo !== null && s.tipo === 'plazo' && loQueFaltaDeDias(base, cl, s)) { costos.length = 0; costo = null; }
  else if (d.plazo !== undefined && d.plazo !== null && s.tipo === 'plazo') { costos.length = 0; const de_mas = plazoAcordado(cl, s) === null ? Math.max(0, d.plazo - diasDeCredito(cl, s)) : d.plazo - plazoAcordado(cl, s); for (const m of vistos) if (m.comprado_pesos) costos.push({ ...renglon(`mes ${m.mes}`, `${monto(m.comprado_pesos)} × ${porciento(base.tasa)} × ${de_mas} días ÷ 360`, pagoMasRapido({ monto: m.comprado_pesos, tasa_anual_pct: base.tasa, dias: de_mas })), mes: m.mes }); costo = redondea(suma(costos, (x) => x.valor)); }
  if (alCumplir && termino && llego) { costos.length = 0; for (const m of cerrados) costos.push({ ...renglon(`mes ${m.mes}`, '', redondea(suma(rs, (r) => r.en(m.mes).cantidad * redondea(r.precioAntes(m.mes) - r.precioNuevo(m.mes))))), mes: m.mes }); costo = redondea(suma(costos, (x) => x.valor)); }
  // La bonificación que se le pactó junto con el descuento también cuesta. Va en su propio renglón
  const pactada = d.bonificacion_pct > 0 && !(alCumplir && !llego) ? suma(vistos, (m) => m.comprado_pesos) : 0, bonificacion = redondea((pactada * (d.bonificacion_pct ?? 0)) / 100);
  if (bonificacion) { costos.push(renglon('Bonificación que se le pactó', `${monto(pactada)} × ${porciento(d.bonificacion_pct)}`, bonificacion)); costo = redondea((costo ?? 0) + bonificacion); }
  // Lo que se cobró de menos contra lo autorizado. Solo en lo adicional se factura en dos precios; con la bonificación al cumplir, el precio no se mueve
  const deMenos = d.revisa_precio === false || esPlazo ? 0 : redondea(suma(vistos, (m) => suma(rs, (r) => {
    const x = r.en(m.mes); if (!(x.cantidad > 0) || !(x.lista > 0)) return 0;
    const lista = de(x.lista / x.cantidad), con = alCumplir ? 0 : Math.min(x.cantidad, conDescuento(r, m.mes)), toca = redondea((x.cantidad - con) * redondea(lista * (1 - r.antes / 100)) + con * redondea(lista * (1 - r.autorizado / 100))), falta = redondea(toca - de(x.facturado));
    return falta > 0.002 * toca ? falta : 0;
  })));
  const mal = alCumplir || d.alcance === 'adicional' || d.revisa_precio === false ? undefined : vistos.find((m, i) => rs.some((r) => {
    // Contra la lista que trae cada venta, porque puede cambiar a media quincena. En el primer mes pudo comprar algo antes de que empezara
    const x = r.en(m.mes); if (!(x.cantidad > 0) || (r.sinLista(m.mes) && x.lista === x.facturado)) return false;
    const lista = de(x.lista / x.cantidad), nuevo = lista * (1 - r.autorizado / 100), viejo = lista * (1 - r.antes / 100), paga = de(x.facturado / x.cantidad), holgura = Math.max(0.011, 0.002 * nuevo);
    if (Math.abs(paga - nuevo) <= holgura) return false;
    return !(i === 0 && paga > nuevo && paga <= viejo + holgura && (vistos.length > 1 || paga < viejo - holgura));
  }));
  // Lo que dejó: los meses cerrados con descuento contra otros tantos al ritmo de los seis meses de antes, los mismos con los que se mide si compró más
  let dejo = null;
  const deAntes = volumenDeHoy(base, s.cliente, rs[0].producto, mesPedido).meses.map((x) => x.mes);
  if (cerrados.length && d.revisa_precio !== false && deAntes.length) {
    const k = cerrados.length, n6 = deAntes.length, ids = new Set(rs.map((r) => r.producto)), bon = cargosDe(base, s.cliente).bonificacion_pct, suyo = (a, b, f) => total(renglonesDelCliente(base, a, b, s.cliente).filter(f));
    // La bonificación se paga cada tres meses: si los meses con descuento no son múltiplo de tres, en los dos lados va la que le toca en promedio
    const parejo = (t) => { if (!(k % 3)) return t; const y = redondea((t.facturado * bon) / 100), d2 = redondea(t.bonificacion - y); return { ...t, bonificacion: y, neto: redondea(t.neto + d2), contribucion: redondea(t.contribucion + d2) }; };
    const alRitmo = (t) => { const x = Object.fromEntries(Object.entries(t).map(([c, y]) => [c, typeof y === 'number' && c !== 'margen_pct' ? redondea((y * k) / n6) : y])); x.neto = redondea(x.facturado - x.bonificacion - x.notas - x.flete - x.credito); x.contribucion = redondea(x.neto - x.neto_sin_costo - x.costo); return x; };
    const lado = (f) => { const antes = alRitmo(parejo(suyo(deAntes[0], deAntes.at(-1), f))), durante = parejo(suyo(desde, desde + k - 1, f)), cambio = redondea(durante.contribucion - antes.contribucion); return { antes: antes.contribucion, durante: durante.contribucion, cambio, cuenta_antes: cuentaDeTotal(`${k === 1 ? 'Un mes' : mesesEnLetra(k).replace(/^./, (c) => c.toUpperCase())} al ritmo de antes`, antes), cuenta_durante: cuentaDeTotal(`${k === 1 ? 'El mes' : `Los ${mesesEnLetra(k)}`} con ${esPlazo ? 'más días para pagar' : 'descuento'}`, durante) }; };
    const sinCosto = (f) => suyo(deAntes[0], desde + k - 1, f).falta_todo_el_costo;
    if (!sinCosto((x) => ids.has(x.producto))) dejo = { meses: k, promedio_de: n6, desde: deAntes[0], hasta: deAntes.at(-1), producto: lado((x) => ids.has(x.producto)), cliente: lado(() => true) };
  }
  // Si ya terminó y el precio bajo sigue puesto, lo que ha costado desde entonces
  let sigue = null;
  if (termino && !alCumplir && s.tipo !== 'plazo') {
    const nueva = base.solicitudes.filter((x) => x.id !== s.id && x.cliente === s.cliente && autorizada(x) && x.decision.vigencia_desde > desde && x.renglones.some((r) => rs.some((y) => y.producto === r.producto))).map((x) => x.decision.vigencia_desde), corte = Math.min(base.mesHoy, ...nueva.map((m) => m - 1)), porMes = [];
    let ultimoBajo = null;                                                        // el precio del último mes en que compró: es el que tiene hoy
    for (let m = hasta + 1; m <= corte; m += 1) {
      const c = deMenosEn(m), aPrecioDeAntes = suma(rs, (r) => r.en(m).cantidad * r.precioRegreso(m)), bajo = c > Math.max(0.002 * aPrecioDeAntes, 0.0051 * suma(rs, (r) => r.en(m).cantidad));      // menos que eso es redondeo de centavos
      if (bajo) porMes.push({ mes: m, valor: c });
      if (aPrecioDeAntes > 0) ultimoBajo = bajo;
    }
    const hastaDonde = Math.min(base.ultimoCerrado, corte), nMeses = hastaDonde - hasta, volvio = nMeses > 0 && rs.some((r) => Array.from({ length: nMeses }, (_, i) => r.en(hasta + 1 + i)).some((x) => x.cantidad > 0));      // si después compró unos productos y otros no, los que dejó no cuestan
    // Piezas al mes desde que terminó, por la diferencia entre el precio de antes y el que se le factura, los dos con la lista de hoy
    const porProducto = rs.map((r) => {
      const ventas = Array.from({ length: Math.max(0, corte - hasta) }, (_, i) => r.en(hasta + 1 + i)), ultima = ventas.filter((x) => x.cantidad > 0 && x.lista > 0).at(-1), piezasDe = nMeses > 0 ? suma(ventas.slice(0, nMeses), (x) => Math.max(0, x.cantidad)) / nMeses : 0, volumen = piezasDe || (!volvio && cerrados.length ? suma(cerrados, (m) => r.en(m.mes).cantidad) / cerrados.length : 0);
      const lista = valorEn(base.productos.get(r.producto)?.lista, base.mesHoy), min = valorEn(base.productos.get(r.producto)?.minimo, base.mesHoy), de_antes = r.precioRegreso(base.mesHoy), regresa = d.regresa_a_pct === undefined && min !== null && min > de_antes ? min : de_antes, paga = ultima && lista ? redondea((lista * ultima.facturado) / ultima.lista) : r.precioNuevo(base.mesHoy), v = redondea(volumen, volumen >= 100 ? 0 : 1);
      // Si su precio de antes ya quedó abajo del mínimo, se le sube al mínimo. al_mes: lo que cuesta el descuento contra su precio de antes. cobras: lo que cobrarías de más si le pones el precio que le toca
      return { producto: r.producto, unidad: r.unidad, volumen: v, paga, regresa, de_antes, al_minimo: regresa !== de_antes, dif: redondea(Math.max(0, regresa - paga)), cobras: redondea(v * redondea(Math.max(0, regresa - paga))), al_mes: redondea(v * redondea(Math.max(0, de_antes - paga))), minimo: min, regresa_abajo_del_minimo: min !== null && cent(regresa) < cent(min) };
    });
    sigue = d.sin_termino ? { por_producto: porProducto, sigue_puesto: ultimoBajo !== false && !nueva.some((m) => m <= base.mesHoy), ya_regreso: ultimoBajo === false, desde_que_termino: 0, al_mes: ultimoBajo === false ? 0 : redondea(suma(porProducto, (x) => x.al_mes)), cobras: ultimoBajo === false ? 0 : redondea(suma(porProducto, (x) => x.cobras)), por_mes: [] } : { por_producto: porProducto, sigue_puesto: ultimoBajo === true && !nueva.some((m) => m <= base.mesHoy), ya_regreso: ultimoBajo === false, desde_que_termino: redondea(suma(porMes, (x) => x.valor)), al_mes: ultimoBajo ? redondea(suma(porProducto, (x) => x.al_mes)) : 0, cobras: ultimoBajo ? redondea(suma(porProducto, (x) => x.cobras)) : 0, por_mes: porMes };
  }
  const conUnidad = (x) => (enPesos ? monto(x) : piezas(x, u));
  // Lo que prometió comprar de más, contra lo que ya compraba: el total prometido esconde a quien casi no creció
  const otros = (p) => suma(quienes.slice(1), (c) => volumenDeHoy(base, c, p, mesPedido).promedio), yaCompraba = enFactura ? (deAntes.length ? redondea(suma(deAntes, facturo) / deAntes.length) : 0) : redondea(suma(s.renglones.map((r, i) => ((Number.isFinite(r.volumen_hoy) ? r.volumen_hoy : volumenDeHoy(base, s.cliente, r.producto, mesPedido).promedio) + otros(r.producto)) * peso(rs[i])))), k = cerrados.length, dePesos = (x) => redondea(x * (enPesos ? 1 : rs[0].precioNuevo(desde))), deMas = redondea(meses[0].prometido - yaCompraba);
  const adicional = !k || !prometidoTotal || deMas <= 0 || s.medido ? null : (() => { const pide = redondea(deMas * k), trajo = redondea(comprado - yaCompraba * k); return { ya_compraba: yaCompraba, prometido_mes: deMas, comprado_mes: redondea(trajo / k, 0), prometido: pide, comprado: trajo, pct: redondea((redondea(trajo / k, 0) / deMas) * 100, 0), prometido_pesos: dePesos(pide), comprado_pesos: dePesos(trajo),
    texto: trajo <= 0 ? `Prometió ${conUnidad(deMas)} más al mes y compró ${Math.round(trajo / k) < 0 ? `${q(redondea(-trajo / k, 0))} menos` : 'lo mismo'} que antes.` : `Prometió ${conUnidad(deMas)} más al mes y compró ${q(redondea(trajo / k, 0))} más.` }; })();
  // En pesos, un descuento baja la factura aunque el cliente compre las mismas piezas. Para saber si de verdad compró más, todo va al precio de antes del mismo mes
  const aPrecioDeAntes = (ms) => { const y = rs.map((r) => ({ r, eran: volumenDeHoy(base, s.cliente, r.producto, mesPedido, 2).promedio })), junta = (f) => redondea(suma(ms, (m) => suma(y, (z) => f(z, m) * z.r.precioAntes(m)))); return { compro: junta((z, m) => Math.max(0, z.r.en(m).cantidad)), ya: junta((z) => z.eran) }; };
  // Después de terminar: si en los dos meses que siguen baja de lo que ya compraba, solo se adelantó
  const siguientes = [hasta + 1, hasta + 2].filter((m) => m <= base.ultimoCerrado), despues = !termino || !siguientes.length || !yaCompraba || !prometidoTotal || s.medido ? null : (() => { const v = redondea(suma(siguientes, compro) / siguientes.length, 0), parejo = enPesos ? aPrecioDeAntes(siguientes) : { compro: v, ya: yaCompraba }, cae = parejo.compro < parejo.ya * 0.8; return { meses: siguientes.length, al_mes: v, ya_compraba: yaCompraba, se_adelanto: llego && cae, texto: `${siguientes.length === 1 ? 'El mes que siguió' : 'En los dos meses que siguieron'} compró ${conUnidad(v)}${siguientes.length === 1 ? '' : ' al mes'}. Antes del descuento compraba ${q(yaCompraba)}.${llego && cae ? ' Puede ser que solo haya adelantado compras.' : ''}` }; })();
  // En curso: lo que tendría que comprar en los meses que faltan para llegar
  const porCerrar = meses.filter((m) => m.estado !== 'cerrado').length, ritmo = termino || !prometidoTotal || !k || s.medido ? null : (() => { const falta = Math.max(0, redondea((prometidoTotal - comprado) / porCerrar, 0)), va = pct >= 95 ? 'bien' : 'atrasado'; return { va, falta_al_mes: falta, compra_al_mes: prom, meses_que_faltan: porCerrar, texto: va === 'bien' ? (deMas > 0 ? `Va bien: lleva ${avanceTexto(pct)} de lo prometido.` : `Va bien: compra ${conUnidad(prom)} al mes y quedó de seguir en ${q(meses[0].prometido)}.`) : `Va atrasado. Compra ${conUnidad(prom)} al mes y para cumplir necesita comprar ${q(falta)} ${porCerrar === 1 ? 'en el mes que falta' : `en cada uno de los ${mesesEnLetra(porCerrar)} que faltan`}.` }; })();
  // Cuánto regresó de cada peso de descuento: lo que deja lo adicional que compró, sin el descuento, contra lo que costó dárselo a todo
  const mideLoMismo = !enPesos || (quienes.length === 1 && (s.mide !== 'todo' || s.en === 'todo'));
  const regreso = !termino || esPlazo || !mideLoMismo || !adicional || !(costo > 0) || !dejo || !(comprado > 0) ? null : (() => { const { compro: todo, ya } = enPesos ? aPrecioDeAntes(cerrados.map((m) => m.mes)) : { compro: comprado, ya: redondea(yaCompraba * k) }, mas = redondea(todo - ya), deja = redondea((dejo.producto.durante + costo) / todo, 4), trajo = redondea(Math.max(0, mas) * Math.max(0, deja)), neto = redondea(mas * Math.max(0, deja)); return { trajo, trajo_neto: neto, costo, compro: todo, ya, por_peso: redondea(trajo / costo), texto: neto < 0 ? `Compró menos que antes, así que no recuperaste nada del descuento. Además dejaste de ganar ${monto(-neto)} por lo que ya no compró.` : `Por cada peso de descuento recuperaste ${pesos(redondea(trajo / costo), 2)}.`, cuenta: cuenta('Lo que recuperaste de cada peso', [renglon(enPesos ? 'Lo adicional que compró en la vigencia, a su precio de antes' : 'Lo adicional que compró en la vigencia', enPesos ? `${monto(todo)} − ${monto(ya)}` : '', Math.max(0, mas), u), renglon(enPesos ? 'Lo que deja cada peso de eso, sin el descuento' : `Lo que deja cada ${u} sin el descuento`, '', deja), renglon('Eso trajo', '', trajo), renglon('Costó el descuento', '', costo)], { concepto: `${monto(trajo)} ÷ ${monto(costo)}`, valor: redondea(trajo / costo), unidad: 'pesos' }, false) }; })();
  const sigueIgual = prometidoTotal > 0 && deMas <= 0 && !s.medido;      // no prometió comprar más, solo seguir como iba
  const texto = !prometidoTotal ? (d.condicion ? `Se autorizó sin pedir volumen, con esta condición: ${d.condicion.replace(/^./, (y) => y.toLowerCase()).replace(/\.$/, '')}. Revisa si la cumplió.` : 'Se autorizó sin pedir volumen a cambio.') : estado === 'en_duda' ? duda : s.medido ? `Prometió comprar ${conUnidad(prometido)} y compró ${q(comprado)}: ${avanceTexto(pct)}.${corta ? ' Como no llegó, el descuento ya no le toca.' : ''}${s.medido.nota ? ` ${s.medido.nota}` : ''}` : sigueIgual ? `Quedó de seguir en ${conUnidad(meses[0].prometido)} al mes. ${!k ? (llevaTodo ? `Lleva ${q(llevaTodo)} en el mes que corre` : 'Este mes todavía no compra') : termino ? `Compró ${q(prom)} al mes` : `Va en ${q(prom)}`}.` : termino ? `Prometió ${conUnidad(prometido)} en ${mesesEnLetra(n)} y compró ${q(comprado)}: ${avanceTexto(pct)}.` : cerrados.length === 1 ? `Prometió ${conUnidad(prometido)} al mes y lleva ${q(comprado)}: ${avanceTexto(pct)}.` : cerrados.length ? `Prometió ${conUnidad(prometido)} en ${mesesEnLetra(cerrados.length)} y lleva ${q(comprado)}: ${avanceTexto(pct)}.` : `Prometió ${conUnidad(meses[0].prometido)} al mes. ${llevaTodo ? `Lleva ${q(llevaTodo)} en el mes que corre` : 'Este mes todavía no compra'}.`;
  return { ...comun, estado, sin_termino: !!d.sin_termino, vigencia: { desde, hasta }, unidad: u, meses, meses_cerrados: cerrados.length, prometido, comprado, promedio_mes: prom, prometido_total: prometidoTotal, lleva_total: llevaTodo, ya_llego: !termino && llego && prometidoTotal > 0, falta_para_cumplir: Math.max(0, redondea(prometidoTotal - llevaTodo)), pct, comprado_pesos: redondea(suma(cerrados, (m) => m.comprado_pesos)), prometido_pesos: redondea(suma(cerrados, (m) => m.prometido_pesos)), descuento_antes_pct: varios ? null : redondea(rs[0].antes), descuento_autorizado_pct: varios ? null : redondea(rs[0].autorizado), descuentos: rs.map((r) => ({ producto: r.producto, antes_pct: redondea(r.antes), autorizado_pct: redondea(r.autorizado) })), alcance: d.alcance ?? 'todo', desde_total: d.alcance === 'adicional' && !varios ? umbral(rs[0]) : null, costo,
    cuenta_costo: cuenta(esPlazo ? 'Lo que costó darle más días para pagar' : 'Lo que costó el descuento', costos, { concepto: esPlazo ? 'Los días de más por lo que compró' : 'Descuento por lo que sí compró', valor: costo, unidad: 'pesos' }, true),
    cuenta_volumen: s.medido ? null : cuenta('Lo que compró', cerrados.map((m) => ({ ...renglon(`mes ${m.mes}`, `de ${q(m.prometido)} que prometió`, m.comprado, u), mes: m.mes })), { concepto: `de ${q(prometido)} que prometió`, valor: comprado, unidad: u }, true), dejo, sigue, adicional, despues, ritmo, regreso, casi: estado === 'no_cumplio' && pct >= 90, sigue_igual: sigueIgual, aviso: mal ? `Se le ${termino ? 'facturó' : 'está facturando'} a un precio distinto del que se autorizó${varios || !(rs[0].en(mal.mes).lista > 0) ? '' : `: ${porciento((1 - rs[0].en(mal.mes).facturado / rs[0].en(mal.mes).lista) * 100)} en lugar de ${porciento(rs[0].autorizado)}`}.${deMenos ? ` ${termino ? 'Cobraste' : 'Llevas'} ${monto(deMenos)} ${termino ? 'de menos' : 'cobrados de menos'}.` : ''}` : deMenos ? `Se le facturó ${monto(deMenos)} menos de lo que se autorizó.` : null, de_menos: deMenos, texto };
}

/** De todos los descuentos que ya terminaron: cuánto regresó de cada peso. Quien compró menos que antes resta. */
function regresoDe(v) {
  const trajo = redondea(suma(v, (x) => x.regreso.trajo_neto)), costo = redondea(suma(v, (x) => x.regreso.costo)), antes = redondea(suma(v, (x) => x.dejo.producto.antes)), durante = redondea(suma(v, (x) => x.dejo.producto.durante));
  return v.length < 5 || !costo ? null : { casos: v.length, trajo, costo, dejo: { antes, durante, cambio: redondea(durante - antes) }, por_peso: redondea(trajo / costo), texto: `Por cada peso que diste de descuento recuperaste ${pesos(redondea(trajo / costo), 2)}.`, cuenta: cuenta('Lo que recuperaste de cada peso', [renglon('Lo que dejó lo adicional que compraron', `${numero(v.length)} descuentos que ya terminaron, menos los que compraron menos que antes`, trajo), renglon('Lo que costaron los descuentos', '', costo)], { concepto: `${monto(trajo)} ÷ ${monto(costo)}`, valor: redondea(trajo / costo), unidad: 'pesos' }, false) };
}

/** Pantalla «Historial»: lo decidido, lo que prometió cada cliente y lo que compró. */
export function historial(base) {
  const lista = base.solicitudes.filter((s) => s.decision).map((s) => cumplimiento(base, s)).sort((a, b) => b.dia_decision - a.dia_decision || cmp(b.id, a.id)), con = (e) => lista.filter((x) => x.estado === e), no = con('no_cumplio'), si = con('cumplio'), revisados = no.length + si.length;
  const pierden = no.filter((x) => x.costo > 0), costo = redondea(suma(no, (x) => x.costo)), cuesta = (x) => x.sigue?.sigue_puesto && x.solicitud.renegociada?.accion !== 'se_queda', siguen = no.filter(cuesta), siSiguen = si.filter(cuesta);      // pedir que regrese un precio no lo regresa: deja de contar cuando sale en la factura
  return { revisados, cumplieron: si.length, no_cumplieron: no.length, en_curso: con('en_curso').length, por_empezar: con('por_empezar').length, rechazadas: con('rechazada').length, sin_promesa: con('sin_promesa').length, en_duda: con('en_duda').length,
    costo_de_los_que_no_cumplieron: costo, cuenta_costo: cuenta('Lo que costaron los descuentos que no cumplieron', pierden.map((x) => renglon(x.cliente.nombre, x.texto, x.costo)), { concepto: 'Durante su vigencia', valor: costo, unidad: 'pesos' }, true),
    cuenta_revisados: cuenta('Descuentos que ya terminaron', [renglon('Compró lo que prometió', '', si.length, 'descuentos'), renglon('No llegó', '', no.length, 'descuentos')], { concepto: 'Revisados', valor: revisados, unidad: 'descuentos' }, true),
    siguen_puestos: siguen.length, siguen_costando: redondea(suma(siguen, (x) => x.sigue.desde_que_termino)), siguen_al_mes: redondea(suma(no.filter((x) => x.sigue?.sigue_puesto && x.solicitud.renegociada?.accion !== 'se_queda'), (x) => x.sigue.al_mes)), cumplieron_y_siguen: { cuantos: siSiguen.length, costando: redondea(suma(siSiguen, (x) => x.sigue.desde_que_termino)), al_mes: redondea(suma(siSiguen, (x) => x.sigue.al_mes)) }, casi: no.filter((x) => x.casi).length, se_adelantaron: si.filter((x) => x.despues?.se_adelanto).length, regreso: regresoDe([...si, ...no].filter((x) => x.regreso)),
    frase: !revisados ? 'Todavía no termina ningún descuento con volumen prometido.' : [...no, ...si].some((x) => x.sin_termino) ? (revisados === 1 ? `En el único descuento con volumen prometido, el cliente ${no.length ? 'no ha comprado lo que prometió' : 'ya compró lo que prometió'}.` : `De ${numero(revisados)} descuentos con volumen prometido, en ${numero(no.length)} el cliente no ha comprado lo que prometió.`) : revisados === 1 ? `El único descuento que ya terminó ${no.length ? 'no llegó al volumen que prometió el cliente' : 'cumplió: el cliente compró lo que prometió'}.` : no.length ? `De ${numero(revisados)} descuentos que ya terminaron, en ${numero(no.length)} el cliente no compró lo que prometió.` : `Los ${numero(revisados)} descuentos que ya terminaron cumplieron lo que prometieron.`, lista };
}

/** Los nombres de unos productos. De cuatro en adelante, cuántos son: una lista de sesenta nombres no la lee nadie. */
export const losProductos = (l, { articulo = false } = {}) => { const n = l.map((p) => (typeof p === 'string' ? p : p.nombre)); return n.length > 3 ? `${articulo ? 'los ' : ''}${numero(n.length)} productos` : n.length > 1 ? `${n.slice(0, -1).join(', ')} y ${n.at(-1)}` : n[0] ?? ''; };

/** Qué hacer con un descuento que no cumplió, según lo que se le dio. */
function queHacer(x) {
  if (x.alcance === 'al_cumplir') return 'No llegó, así que no hay bonificación que pagar. Si la vuelve a pedir, acuerden un volumen que sí alcance.';
  if (x.solicitud.tipo === 'plazo') { const tenia = plazoAcordado(x.cliente, x.solicitud); return `Regrésalo a ${tenia === null ? 'los días que tenía antes' : tenia ? `${numero(tenia)} días para pagar` : 'pago de contado'} o pide un volumen que sí alcance.`; }
  if (x.sin_termino) return `No tiene fecha de término y te cuesta ${monto(x.sigue?.al_mes ?? 0)} al mes. Regresa al precio de antes o ponle fecha y un volumen que sí alcance.`;
  return x.sigue?.sigue_puesto ? `El precio con descuento sigue activo y ha costado ${monto(x.sigue.desde_que_termino)} desde que terminó. Regrésalo al precio de antes o acuerda un volumen que sí alcance.` : 'Ya no compra con ese precio. Quítalo antes de que vuelva a pedir.';
}
/** «Para renegociar»: terminó la vigencia, no llegó y nadie lo ha arreglado. Si ya regresó al precio de antes, sale solo. Primero, los que más siguen costando. */
export function paraRenegociar(base) {
  const lista = historial(base).lista.filter((x) => x.estado === 'no_cumplio' && !x.solicitud.renegociada && !x.sigue?.ya_regreso && !base.solicitudes.some((s) => s.id !== x.id && s.cliente === x.solicitud.cliente && s.dia > x.dia && autorizada(s) && s.renglones.some((r) => x.solicitud.renglones.some((y) => y.producto === r.producto))))
    .map((x) => ({ ...x, que_hacer: queHacer(x) }))
    .sort((a, b) => b.sin_termino - a.sin_termino || (b.sin_termino ? b.sigue.al_mes - a.sigue.al_mes : (b.sigue?.desde_que_termino ?? 0) - (a.sigue?.desde_que_termino ?? 0)) || b.costo - a.costo || cmp(a.id, b.id)), t = redondea(suma(lista, (x) => x.sigue?.desde_que_termino ?? 0));
  return { total: lista.length, siguen_costando: t, cuenta: cuenta('Lo que han costado después de terminar', lista.filter((x) => x.sigue?.desde_que_termino).map((x) => renglon(x.cliente.nombre, losProductos(x.productos), x.sigue.desde_que_termino)), { concepto: 'Desde que terminó cada vigencia', valor: t, unidad: 'pesos' }, true), lista };
}

// ------------------------------------------------------------------------------------------------ dónde se va el margen
/** La cascada de toda la empresa entre dos meses cerrados, por línea y por vendedor. */
export function margen(base, { desde = base.ultimoCerrado, hasta = desde } = {}) {
  const rs = renglonesDe(base, desde, hasta), t = total(rs), arma = (clave, nombre) => {
    const g = new Map(); for (const r of rs) { if (!g.has(r[clave])) g.set(r[clave], []); g.get(r[clave]).push(r); }
    return [...g].map(([id, v]) => { const x = total(v); return { id, nombre: nombre(id, v), ...x, escalones: escalones(x), se_va_pct: x.lista ? porCien(x).se_va : null, de_cada_100_facturados: deCada100(x) }; }).sort((a, b) => b.facturado - a.facturado || cmp(a.nombre, b.nombre));
  };
  return { desde, hasta, total: t, escalones: escalones(t), se_va_pct: t.lista ? porCien(t).se_va : null, cuenta: cuentaDeTotal('Lo que queda', t), por_linea: arma('linea', (id, v) => nombreDe(base.lineas, id, v.every((r) => r.producto === null) ? 'Notas y fletes de quien no compró' : 'Sin línea')), por_vendedor: arma('vendedor', (id, v) => nombreDe(base.vendedores, id, v.every((r) => r.mostrador) ? 'Mostrador' : 'Sin vendedor')) };
}

/** La cascada del mes contra la del mes anterior. */
export function margenDelMes(base, { mes = base.ultimoCerrado } = {}) {
  if (base.primerMes === null || mes < base.primerMes) return null;
  const ahora = margen(base, { desde: mes }), antes = mes - 1 >= base.primerMes ? margen(base, { desde: mes - 1 }) : null;
  const cambios = antes ? ahora.escalones.map((e) => { const a = antes.escalones.find((x) => x.clave === e.clave); return { clave: e.clave, concepto: e.concepto, ahora: e.valor, antes: a?.valor ?? 0, cambio: redondea(e.valor - (a?.valor ?? 0)), cambio_puntos: e.parte_de_lista_pct === null || !a || a.parte_de_lista_pct === null ? null : redondea(e.parte_de_lista_pct - a.parte_de_lista_pct) }; }) : [];
  const t = ahora.total, fuera = redondea(t.descuento + t.bonificacion + t.notas + t.flete + t.credito), cien = porCien(t);
  // Las bonificaciones no se pagan todos los meses: sin ellas se ve si el mes de veras mejoró
  const sinBon = (x) => (x.lista ? redondea(porCien(x).se_va - porCien(x).bonificacion) : null), a = antes?.total ?? null, subio = cambios.filter((x) => ['descuento', 'notas', 'flete', 'credito'].includes(x.clave) && x.cambio_puntos > 0).sort((x, y) => y.cambio_puntos - x.cambio_puntos)[0] ?? null;
  const contra = !a ? null : { mes: mes - 1, sin_bonificacion: { antes: sinBon(a), ahora: sinBon(t) }, subio, lista: redondea(t.lista - a.lista), quedo: redondea(t.contribucion - a.contribucion) };
  return { mes, ...ahora, contra, de_cada_100_facturados: deCada100(t), contra_mes_anterior: cambios, frase: t.lista ? `De cada $100 de lista, ${pesos(cien.se_va)} se fueron en descuentos, bonificaciones, notas de crédito, fletes y el costo del crédito.` : 'No hay ventas en el mes.',
    cuenta_se_fue: cuenta('Lo que se fue de la lista', ['descuento', 'bonificacion', 'notas', 'flete', 'credito'].filter((k) => t[k]).map((k) => renglon(CONCEPTOS[k].replace('menos ', '').replace(/^./, (c) => c.toUpperCase()), `${pesos(cien[k], 2)} de cada $100`, t[k])), { concepto: 'Total', valor: fuera, unidad: 'pesos' }, true) };
}

/** Lo que se podía cobrar menos por un descuento vigente ese mes. Tener un permiso no basta: el precio tiene que ser el que se autorizó. */
const conPermiso = (base, c, p, mes, precio, listaDe = valorEn(base.productos.get(p)?.lista, mes)) => base.solicitudes.some((s) => {
  const d = s.decision, r = s.cliente === c ? renglonDe(base, s, p) : undefined; if (s.tipo === 'plazo' || !r || !autorizada(s) || d.vigencia_desde == null || d.vigencia_desde > mes || (!d.sin_termino && mes >= d.vigencia_desde + (d.meses ?? s.meses)) || d.alcance === 'al_cumplir') return false;
  const pct = r.descuento_autorizado_pct ?? d.descuento_pct ?? r.descuento_pedido_pct; return !listaDe || !Number.isFinite(pct) || precio >= listaDe * (1 - pct / 100) * 0.998 - 0.011;
});
/** Lo que pagan los otros, con todas sus letras. Con uno o dos se dice su precio; hasta diez, cuántos pagan eso o más; con más, la mitad. */
const losOtrosPagan = (n, pagan, precio) => { const letra = (k) => (k === 1 ? 'uno' : EN_LETRA[k] ?? numero(k)); return n === 1 ? `El otro cliente que compra igual o más paga ${pesos(precio)}.` : n === 2 ? `Los otros dos que compran igual o más pagan ${pesos(precio)} en promedio.` : n > 10 ? `De los ${letra(n)} que compran igual o más, la mitad paga ${pesos(precio)} o más.` : pagan >= n ? `Los ${letra(n)} que compran igual o más pagan ${pesos(precio)} o más.` : `De los ${letra(n)} que compran igual o más, ${letra(pagan)} ${pagan === 1 ? 'paga' : 'pagan'} ${pesos(precio)} o más.`; };
/** Los renglones de un descuento parejo, «24% en todo» o «18% en la línea»: uno por producto que el cliente ya compra. Lo que promete en pesos se reparte como compra hoy, al precio ya con descuento; si pide días y no descuento, al precio que paga.
 *  Si el descuento ya se dio, desde es el mes en que empezó y meses cuántos duró: entran también los productos que empezó a comprar con él, sin promesa propia, para que cuenten en lo que compró.
 *  Sirve para armar la solicitud; lo demás de la app trabaja igual con un producto que con sesenta. */
export function renglonesParejos(base, { cliente, linea = null, descuento_pct, promete_pesos_al_mes = null, desde = base.mesHoy, meses = 0 }) {
  const suyos = (a, b) => (base.primerMes === null || b < a ? [] : renglonesDe(base, a, b).filter((r) => r.cliente === cliente && r.producto !== null && r.cantidad > 0 && (linea === null || r.linea === linea)));
  const antes = base.primerMes === null ? [] : suyos(...ventana(base, Math.min(base.ultimoCerrado, desde - 1), MESES_DE_VOLUMEN)), durante = meses > 0 ? suyos(desde, Math.min(base.ultimoCerrado, desde + meses - 1)) : [], vistos = new Set(antes.map((r) => r.producto));
  const l = [...antes, ...durante.filter((r) => !vistos.has(r.producto))].map((r) => { const hoy = volumenDeHoy(base, cliente, r.producto, desde, 2).promedio, lista = valorEn(base.productos.get(r.producto).lista, desde) ?? redondea(r.lista / 100 / r.cantidad); return { producto: r.producto, hoy, compro: r.cantidad / Math.max(1, meses), precio: Number.isFinite(descuento_pct) ? precioCon(lista, descuento_pct) : redondea(r.facturado / 100 / r.cantidad) }; }).filter((x) => x.hoy > 0 || (meses > 0 && x.compro > 0));
  // Un cliente nuevo no tiene compras de antes: su promesa se reparte como compró durante el descuento
  const parte = (x) => (l.some((y) => y.hoy > 0) ? x.hoy : x.compro), compra = suma(l, (x) => parte(x) * x.precio);
  return l.map((x) => ({ producto: x.producto, descuento_pedido_pct: descuento_pct, volumen_hoy: x.hoy, volumen_prometido: !(promete_pesos_al_mes > 0) || !compra ? x.hoy : redondea((parte(x) * promete_pesos_al_mes) / compra, meses > 0 ? 6 : 2) }));
}

/** El renglón de una solicitud para un producto. En un descuento «en todo» o «en la línea» vale para cualquiera, también para el que todavía no compra. */
export const renglonDe = (base, s, producto) => s.renglones.find((r) => r.producto === producto) ?? (s.en === 'todo' || (s.en === 'linea' && s.linea != null && base.productos.get(producto)?.linea === s.linea) ? { producto, descuento_pedido_pct: s.descuento_pct, descuento_actual_pct: s.descuento_actual_pct } : undefined);

/** Quién paga menos por lo mismo. Para cada producto, los clientes que pagan una parte de la lista menor que la mediana de quienes compran igual o más que ellos.
 *  Lo que paga es lo facturado menos su bonificación y las notas que corrigen precio. El flete y el crédito no son precio: esos salen en «Lo que no deja». */
export function quienPagaMenos(base, { meses = MESES_DE_VOLUMEN } = {}) {
  const vacio = { casos: 0, clientes: 0, en_juego: 0, meses: 0, lista: [], por_cliente: [], por_grupo: Object.fromEntries(['firme', 'grande', 'pocos', 'permiso'].map((k) => [k, { casos: 0, clientes: 0, en_juego: 0 }])) };
  if (base.primerMes === null || base.ultimoCerrado < base.primerMes) return vacio;
  const [a, b] = ventana(base, base.ultimoCerrado, meses), porProducto = new Map(), n = b - a + 1;
  for (const r of renglonesDe(base, a, b)) if (!r.mostrador && r.producto !== null && r.cantidad > 0 && r.lista > 0) { if (!porProducto.has(r.producto)) porProducto.set(r.producto, []); porProducto.get(r.producto).push(r); }
  // Compra menos piezas de este producto, pero puede ser un cliente más grande o que paga antes: eso también explica un precio
  const enTotal = new Map(); for (const r of renglonesDe(base, a, b)) if (!r.mostrador && r.producto !== null) enTotal.set(r.cliente, (enTotal.get(r.cliente) ?? 0) + r.facturado);
  const plazoDe = (id) => diasDeCredito(base.clientes.get(id)), contra = (r, rs) => { const otros = rs.filter((x) => x !== r && x.cantidad >= r.cantidad), suyo = redondea(de(enTotal.get(r.cliente) ?? 0) / n), ellos = redondea(mediana(otros.map((x) => de(enTotal.get(x.cliente) ?? 0))) / n), dias = redondea(mediana(otros.map((x) => plazoDe(x.cliente))), 0); return { compra_al_mes: suyo, otros_compran_al_mes: ellos, plazo: plazoAcordado(base.clientes.get(r.cliente)), plazo_de_los_otros: dias, compra_mas_en_total: suyo > ellos, paga_antes: plazoDe(r.cliente) < dias }; };
  const lista = [];
  for (const [producto, rs] of porProducto) {
    const p = base.productos.get(producto), listaHoy = valorEn(p.lista, base.mesHoy), conLista = listaHoy !== null;
    const parte = (r) => { const pagado = r.facturado - r.bonificacion - r.notasPrecio; return conLista ? redondea((pagado / r.lista) * 100) : redondea(de(pagado / r.cantidad), 4); };
    for (const r of rs) {
      const otros = rs.filter((x) => x !== r && x.cantidad >= r.cantidad).map(parte); if (!otros.length) continue;
      const suyo = parte(r), med = redondea(mediana(otros), conLista ? 2 : 4); if (!(suyo < med)) continue;
      const pagan = otros.filter((x) => x >= med - 0.005).length;
      const brecha = redondea(med - suyo, conLista ? 2 : 4), aLista = de(r.lista), dif = conLista ? redondea((aLista * brecha) / 100) : redondea(brecha * r.cantidad); if (dif <= 0) continue;
      const precio = conLista ? redondea((listaHoy * suyo) / 100) : redondea(de((r.facturado - r.bonificacion - r.notasPrecio) / r.cantidad)), otro = conLista ? redondea((listaHoy * med) / 100) : redondea(med), cl = base.clientes.get(r.cliente);
      lista.push({ cliente: fichaCliente(base, cl), producto: fichaProducto(base, p), cantidad: redondea(r.cantidad), paga_pct: conLista ? suyo : null, otros_pagan_pct: conLista ? med : null, precio, precio_de_los_otros: otro, comparados: otros.length, pagan_eso_o_mas: pagan, los_otros: losOtrosPagan(otros.length, pagan, otro), brecha_puntos: conLista ? brecha : null, con_permiso: conPermiso(base, r.cliente, producto, base.mesHoy, de(r.facturado / r.cantidad), de(r.lista / r.cantidad)), en_juego: dif, ...contra(r, rs),
        texto: `Paga ${pesos(precio)}. ${losOtrosPagan(otros.length, pagan, otro)}`,
        cuenta: conLista ? cuenta(`Lo que dejaste de cobrarle en ${mesesEnLetra(n)}`, [renglon('Lo que compró, a precio de lista', piezas(redondea(r.cantidad), p.unidad ?? 'pieza'), aLista), { ...renglon('Paga de la lista', '', suyo, 'porcentaje'), decimales: 2 }, { ...renglon('Los otros pagan de la lista', '', med, 'porcentaje'), decimales: 2 }], { concepto: `${pesos(aLista)} × ${porciento(brecha, 2)}`, valor: dif, unidad: 'pesos' }, false)
          : cuenta(`Lo que dejaste de cobrarle en ${mesesEnLetra(n)}`, [renglon('Lo que compró', '', redondea(r.cantidad), p.unidad ?? 'pieza'), renglon('Lo que paga', '', suyo), renglon('Lo que pagan los otros', '', med)], { concepto: `${numero(r.cantidad)} × ${pesos(brecha, 4)}`, valor: dif, unidad: 'pesos' }, false) });
    }
  }
  lista.sort((x, y) => y.en_juego - x.en_juego || cmp(x.producto.id, y.producto.id) || cmp(x.cliente.id, y.cliente.id));
  // Firme: contra tres o más, sin permiso y sin ser un cliente más grande que ellos. Lo demás puede tener una razón
  for (const x of lista) x.grupo = x.con_permiso ? 'permiso' : x.compra_mas_en_total ? 'grande' : x.comparados < 3 ? 'pocos' : 'firme';
  const porGrupo = Object.fromEntries(['firme', 'grande', 'pocos', 'permiso'].map((k) => { const l = lista.filter((x) => x.grupo === k); return [k, { casos: l.length, clientes: new Set(l.map((x) => x.cliente.id)).size, en_juego: redondea(suma(l, (x) => x.en_juego)) }]; }));
  const g = new Map(); for (const x of lista) { if (!g.has(x.cliente.id)) g.set(x.cliente.id, []); g.get(x.cliente.id).push(x); }
  return { casos: lista.length, clientes: g.size, en_juego: redondea(suma(lista, (x) => x.en_juego)), meses: n, lista, por_grupo: porGrupo,
    por_cliente: [...g.values()].map((v) => { const t = redondea(suma(v, (x) => x.en_juego)); return { cliente: v[0].cliente, productos: v.length, con_permiso: v.filter((x) => x.con_permiso).length, en_juego: t, cuenta: cuenta('Lo que dejaste de cobrarle', v.map((x) => renglon(x.producto.nombre, x.texto, x.en_juego)), { concepto: `En ${mesesEnLetra(n)}`, valor: t, unidad: 'pesos' }, true) }; }).sort((x, y) => y.en_juego - x.en_juego || cmp(x.cliente.id, y.cliente.id)) };
}

/** Lo que no deja: clientes y productos que en 12 meses quedaron en cero o en negativo después de todos los cargos. */
export function loQueNoDeja(base, { meses = MESES_DE_HISTORIA } = {}) {
  if (base.primerMes === null || base.ultimoCerrado < base.primerMes) return { meses: 0, clientes: [], productos: [], empiezan_a_perder: { clientes: [], productos: [] }, pierden_clientes: 0, pierden_productos: 0 };
  const [a, b] = ventana(base, base.ultimoCerrado, meses), rs = renglonesDe(base, a, b), credito = total(rs.filter((r) => !r.mostrador)), n = b - a + 1;
  const NOMBRE = { descuento: 'el descuento', bonificacion: 'la bonificación', notas: 'las notas de crédito', flete: 'el flete', credito: 'el costo del crédito' };
  const empiezan = {}, arma = (clave, ficha) => {
    const g = new Map(); for (const r of rs) if (r[clave] !== null) { if (!g.has(r[clave])) g.set(r[clave], []); g.get(r[clave]).push(r); }
    // Lo que pasó en el año se cuenta con los precios y costos de cada mes. Lo que hay que subir se calcula con los de hoy
    const alzaPara = (t) => { const queda = t.facturado ? 1 - (t.bonificacion + t.notas + t.credito) / t.facturado : 0, conCosto = t.facturado - t.facturado_sin_costo; return queda > 0 && conCosto > 0 ? Math.max(0, Math.ceil(((-t.contribucion / (conCosto * queda)) * 100) * 10 - 1e-9) / 10) : null; };
    const aHoy = (v) => {
      const t = total(aPreciosDeHoy(base, v)), k = 12 / n; let falta = 0; const abajo = new Set();
      for (const r of v) if (r.producto !== null && !r.mostrador && r.cantidad > 0) { const min = valorEn(base.productos.get(r.producto)?.minimo, base.mesHoy), p = comoPaga(base, r.cliente, r.producto).precio; if (min !== null && cent(p) < cent(min)) { abajo.add(clave === 'cliente' ? r.producto : r.cliente); falta += r.cantidad * redondea(min - p) * (1 - (r.facturado > 0 ? (r.bonificacion + r.notas + r.credito) / r.facturado : 0)); } }
      const queda = redondea(t.contribucion * k); return { queda, sin_costo: redondea(t.neto_sin_costo * k), facturado: redondea(t.facturado * k), alza_pct: t.contribucion < 0 ? alzaPara(t) : 0, abajo_del_minimo: abajo.size, quienes_abajo: [...abajo], al_minimo: redondea(falta * k), queda_al_minimo: redondea(queda + falta * k) };
    };
    // Si a una parte de lo que compra le falta el costo, solo entra si pierde aunque esa parte se quedara completa
    const todos = [...g].map(([id, v]) => ({ id, t: total(v), rs: v })).filter(({ t }) => !t.falta_todo_el_costo), pierden = todos.filter(({ t }) => t.contribucion + t.neto_sin_costo <= 0 && (t.facturado > 0 || t.contribucion < 0));
    empiezan[clave] = todos.filter(({ id, t }) => t.contribucion > 0 && !(clave === 'cliente' && base.clientes.get(id)?.mostrador)).map(({ id, t, rs: v }) => ({ ...ficha(id), queda: t.contribucion, facturado: t.facturado, hoy: aHoy(v) })).filter((x) => x.hoy.queda + x.hoy.sin_costo < 0).sort((x, y) => x.hoy.queda - y.hoy.queda);
    return pierden.map(({ id, t, rs: v }) => {
      const pesa = Object.keys(NOMBRE).map((k) => { const parte = k === 'descuento' ? pctDe(t[k], t.lista) : pctDe(t[k], t.facturado), normal = k === 'descuento' ? pctDe(credito[k], credito.lista) : pctDe(credito[k], credito.facturado); return { clave: k, concepto: NOMBRE[k], monto: t[k], pct: parte ?? 0, normal_pct: normal ?? 0, de_mas_pct: redondea((parte ?? 0) - (normal ?? 0)) }; }).filter((x) => x.de_mas_pct > 0.5).sort((x, y) => y.de_mas_pct - x.de_mas_pct);
      const alza = alzaPara(t);
      return { ...ficha(id), facturado: t.facturado, queda: t.contribucion, sin_costo: t.facturado_sin_costo, margen_pct: t.margen_pct, costo_estimado: t.costo_estimado, pesa_mas: pesa, alza_para_quedar_en_ceros_pct: alza, hoy: aHoy(v), escalones: escalones(t), cuenta: cuentaDeTotal(`Lo que queda en ${mesesEnLetra(n)}`, t),
        texto: `Te compró ${monto(t.facturado)} y ${t.contribucion < 0 ? `te costó ${monto(-t.contribucion)}` : 'no te dejó nada'}.${pesa.length ? ` Lo que más pesa: ${pesa.slice(0, 4).map((x) => x.concepto).join(', ').replace(/, ([^,]*)$/, ' y $1')}.` : ''}${t.facturado_sin_costo ? ` No cuenta ${monto(t.facturado_sin_costo)} de productos que no traen costo.${t.contribucion + t.neto_sin_costo < -0.5 ? ` Aunque esos no te costaran nada, perderías ${monto(-t.contribucion - t.neto_sin_costo)}.` : ''}` : ''}`,
        detalle: [...v].map((r) => { const x = total([r]); return { ...(clave === 'cliente' ? { producto: r.producto === null ? null : fichaProducto(base, base.productos.get(r.producto)) } : { cliente: fichaCliente(base, base.clientes.get(r.cliente)) }), facturado: x.facturado, queda: x.contribucion }; }).sort((x, y) => x.queda - y.queda) };
    }).sort((x, y) => x.queda - y.queda);
  };
  const clientes = arma('cliente', (id) => ({ cliente: fichaCliente(base, base.clientes.get(id)) })), productos = arma('producto', (id) => ({ producto: fichaProducto(base, base.productos.get(id)) })).map((x) => ({ ...x, texto: x.texto.replace('Te compró', 'Vendiste') }));
  const junta = (v, quien) => { const t = redondea(suma(v, (x) => x.queda)); return cuenta('Lo que cuestan juntos', v.map((x) => renglon(x[quien].nombre, `facturó ${monto(x.facturado)}`, x.queda)), { concepto: `En ${mesesEnLetra(n)}`, valor: t, unidad: 'pesos' }, true); };
  return { meses: n, clientes, productos, empiezan_a_perder: { clientes: empiezan.cliente, productos: empiezan.producto }, pierden_clientes: redondea(suma(clientes, (x) => x.queda)), pierden_productos: redondea(suma(productos, (x) => x.queda)), cuenta_clientes: junta(clientes, 'cliente'), cuenta_productos: junta(productos, 'producto'), costo_para_todos: { descuento_pct: pctDe(credito.descuento, credito.lista), flete_pct: pctDe(credito.flete, credito.facturado) } };
}

/** Cuánto te deja cada cliente en 12 meses, con la misma cuenta de «Lo que no deja», de más a menos. Los mostradores vienen marcados. */
export function loQueDejaCadaUno(base, { meses = MESES_DE_HISTORIA } = {}) {
  if (base.primerMes === null || base.ultimoCerrado < base.primerMes) return { meses: 0, clientes: [], total: null };
  const [a, b] = ventana(base, base.ultimoCerrado, meses), rs = renglonesDe(base, a, b), g = new Map(), n = b - a + 1; for (const r of rs) { if (!g.has(r.cliente)) g.set(r.cliente, []); g.get(r.cliente).push(r); }
  const todo = total(rs);
  const clientes = [...g].map(([id, v]) => { const t = total(v), cl = base.clientes.get(id); return { cliente: fichaCliente(base, cl), mostrador: !!cl.mostrador, facturado: t.facturado, queda: t.contribucion, de_cada_100: deCada100(t), descuento_pct: pctDe(t.descuento, t.lista), sin_costo: t.facturado_sin_costo, costo_estimado: t.costo_estimado, cuenta: cuentaDeTotal(`Lo que queda en ${mesesEnLetra(n)}`, t) }; }).sort((x, y) => y.queda - x.queda || cmp(x.cliente.id, y.cliente.id));
  // El mostrador no es un cliente con nombre: se dice aparte
  const suyos = clientes.filter((x) => !x.mostrador), junta = (l) => { const f = redondea(suma(l, (x) => x.facturado)), q = redondea(suma(l, (x) => x.queda)); return { cuantos: l.length, facturado: f, queda: q, de_cada_100: deCada100({ facturado: f, facturado_sin_costo: suma(l, (x) => x.sin_costo), contribucion: q }) }; };
  const ellos = junta(suyos), mostrador = junta(clientes.filter((x) => x.mostrador)); let lleva = 0; const mitad = ellos.queda > 0 ? suyos.findIndex((x) => { lleva += x.queda; return lleva >= ellos.queda / 2; }) + 1 : null, cuando = `en ${mesesEnLetra(n)}`;
  return { meses: n, clientes, total: { facturado: todo.facturado, queda: todo.contribucion, de_cada_100: deCada100(todo) }, con_nombre: ellos, mostrador, hacen_la_mitad: mitad,
    texto: [mitad ? `Tus clientes te dejaron ${monto(ellos.queda)} ${cuando}, y ${mitad === 1 ? 'uno solo dejó' : `${numero(mitad)} de ellos dejaron`} la mitad.` : suyos.length ? `Tus clientes no te dejaron nada ${cuando}.` : '', mostrador.queda > 0 ? `El mostrador dejó ${suyos.length ? 'otros ' : ''}${monto(mostrador.queda)}${suyos.length ? '' : ` ${cuando}`}.` : ''].filter(Boolean).join(' ') || `No te quedó nada ${cuando}.`,
    cuenta: cuenta('Lo que deja cada cliente', clientes.map((x) => renglon(x.cliente.nombre, `facturó ${monto(x.facturado)}`, x.queda)), { concepto: `En ${mesesEnLetra(n)}`, valor: todo.contribucion, unidad: 'pesos' }, true) };
}

/** Ventas debajo del precio mínimo en un mes cerrado: cuántas, con quién y cuánto suman. Sin mostradores. */
export function debajoDelMinimo(base, { mes = base.ultimoCerrado } = {}) {
  const lista = [];
  for (const v of base.ventas) {
    if (v.mes !== mes || v.cantidad <= 0) continue;
    const cl = base.clientes.get(v.cliente), p = base.productos.get(v.producto), minimo = valorEn(p.minimo, mes); if (cl.mostrador || minimo === null || cent(v.precio) >= cent(minimo)) continue;
    const falta = redondea(redondea(minimo - v.precio) * v.cantidad), costo = valorEn(p.costo, mes);
    lista.push({ costo, abajo_del_costo: costo !== null && cent(v.precio) < cent(costo), cliente: fichaCliente(base, cl), producto: fichaProducto(base, p), cantidad: v.cantidad, precio: v.precio, minimo, venta: redondea(v.precio * v.cantidad), falta, con_permiso: conPermiso(base, v.cliente, v.producto, mes, v.precio), detalle: `${numero(v.cantidad)} × (${pesos(minimo)} − ${pesos(v.precio)})` });
  }
  lista.sort((x, y) => y.falta - x.falta || cmp(x.cliente.id, y.cliente.id) || cmp(x.producto.id, y.producto.id));
  const falta = redondea(suma(lista, (x) => x.falta)), g = new Map(); for (const x of lista) { if (!g.has(x.cliente.id)) g.set(x.cliente.id, { cliente: x.cliente, ventas: 0, venta: 0, falta: 0 }); const y = g.get(x.cliente.id); y.ventas += 1; y.venta = redondea(y.venta + x.venta); y.falta = redondea(y.falta + x.falta); }
  return { mes, ventas: lista.length, clientes: g.size, venta: redondea(suma(lista, (x) => x.venta)), falta, con_permiso: lista.filter((x) => x.con_permiso).length, abajo_del_costo: lista.filter((x) => x.abajo_del_costo).length, lista, por_cliente: [...g.values()].sort((x, y) => y.falta - x.falta || cmp(x.cliente.id, y.cliente.id)), cuenta: cuenta('Lo que faltó para llegar al mínimo', lista.map((x) => renglon(`${x.cliente.nombre}, ${x.producto.nombre}`, x.detalle, x.falta)), { concepto: 'En el mes', valor: falta, unidad: 'pesos' }, true) };
}

/** Lo que se contestó hoy: la respuesta y lo que cambia al mes si el cliente compra lo que prometió. De una que se negó, también lo que habría cambiado dársela como la pedía. */
const contestadasHoy = (base) => base.solicitudes.filter((s) => s.decision?.dia === base.hoy).map((s) => {
  const d = s.decision, no = d.estado === 'rechazada', p = d.propuesta ?? Object.fromEntries(['descuento_pct', 'plazo', 'alcance', 'desde_volumen', 'sin_flete', 'otra_linea', 'meses'].filter((k) => d[k] !== null && d[k] !== undefined).map((k) => [k, d[k]]));
  return { id: s.id, cliente: fichaCliente(base, base.clientes.get(s.cliente)), estado: d.estado, condicion: d.condicion ?? '', cambio_mes: no ? 0 : simula(base, s, p).cambio_mes, como_lo_pedia: simula(base, s, {}).cambio_mes };
});

/** Lo mismo en pocas letras, para el mensaje: primero las que más cambian; de la quinta en adelante se juntan. */
function enElMensaje(hoy) {
  const y = (l) => l.join(', ').replace(/, ([^,]*)$/, ' y $1'), no = hoy.filter((x) => x.estado === 'rechazada'), si = hoy.filter((x) => x.estado !== 'rechazada').sort((a, b) => Math.abs(b.cambio_mes ?? 0) - Math.abs(a.cambio_mes ?? 0)), van = si.length > 5 ? 4 : si.length, otras = si.slice(van);
  const cambia = (n) => (n === null ? 'falta su costo' : Math.round(n) === 0 ? 'igual' : `${monto(Math.abs(n))} ${n > 0 ? 'más' : 'menos'}`), nos = no.map((x) => x.cliente.nombre);
  return [si.length ? 'Lo que contestaste hoy, con lo que ganas al mes si cumplen:' : 'Lo que contestaste hoy:', ...si.slice(0, van).map((x) => `${x.cliente.nombre}${x.estado === 'autorizada' ? '' : ', con condición'}: ${cambia(x.cambio_mes)}.`),
    otras.length > 0 && `Otras ${numero(otras.length)}: ${cambia(suma(otras, (x) => x.cambio_mes ?? 0))}.`, no.length > 0 && `Le dijiste que no a ${y(nos.length > 3 ? [...nos.slice(0, 2), `otros ${numero(nos.length - 2)}`] : nos)}.`].filter(Boolean);
}

/** La hoja del mes, con las cuatro vistas y el texto para copiar. nombre_mes lo pone la pantalla, con la fecha real. */
export function resumenDelMes(base, { mes = base.ultimoCerrado, nombre_mes = 'el último mes cerrado', empresa = '' } = {}) {
  const m = margenDelMes(base, { mes });
  if (!m) return { mes, texto: 'Todavía no hay un mes cerrado con ventas.', margen: null, paga_menos: null, no_deja: null, abajo_del_minimo: null, historial: null };
  const hasta = base.ultimoCerrado === mes ? base : { ...base, ultimoCerrado: mes, guardado: base.guardado }, pm = quienPagaMenos(hasta), nd = loQueNoDeja(hasta), mi = debajoDelMinimo(base, { mes }), h = historial(base), rn = paraRenegociar(base), pierden = nd.clientes.filter((x) => x.queda < 0), limites = base.meses.find((x) => x.mes === mes);
  const decididas = base.solicitudes.filter((s) => s.decision && s.decision.dia >= limites.inicio && s.decision.dia <= limites.fin), si = decididas.filter(autorizada).length, hoy = contestadasHoy(base), firmes = pm.por_grupo.firme, t = m.total, parte = (k) => porciento(pctDe(t[k], t.lista) ?? 0), ln = [];
  ln.push(`Precios y descuentos, ${nombre_mes}${empresa ? `. ${empresa}` : ''}`);
  if (hoy.length) ln.push(...enElMensaje(hoy));
  ln.push('');
  const gastos = [['bonificacion', 'bonificaciones'], ['notas', 'notas de crédito'], ['flete', 'fletes'], ['credito', 'el costo del crédito']].filter(([k]) => t[k]).map(([, x]) => x).join(', ').replace(/, ([^,]*)$/, ' y $1');
  if (!t.facturado && !t.lista) ln.push(`No vendiste nada.${t.contribucion < 0 && gastos ? ` Aun así se fueron ${monto(-t.contribucion)} en ${gastos}.` : ''}`, '');
  else ln.push(`Facturaste ${monto(t.facturado)}. A precio de lista eran ${monto(t.lista)}.`, `De la lista se fue ${[['descuento', 'en descuentos'], ['bonificacion', 'en bonificaciones'], ['notas', 'en notas de crédito'], ['flete', 'en fletes'], ['credito', 'en el costo del crédito']].filter(([k]) => t[k]).map(([k, x]) => `${parte(k)} ${x}`).join(', ').replace(/, ([^,]*)$/, ' y $1') || 'nada'}.`, t.falta_todo_el_costo ? 'Falta el costo de tus productos para saber cuánto quedó.' : `Después de pagar producto, fletes y crédito quedaron ${monto(t.contribucion)}${t.neto_sin_costo ? `, sin contar ${monto(t.neto_sin_costo)} de productos sin costo` : ''}.`, '');
  if (mi.ventas) ln.push(`Hubo ${numero(mi.ventas)} ${mi.ventas === 1 ? 'venta' : 'ventas'} abajo del precio mínimo, con ${numero(mi.clientes)} ${mi.clientes === 1 ? 'cliente' : 'clientes'}. Faltaron ${monto(mi.falta)} para llegar al mínimo.${mi.abajo_del_costo ? mi.ventas === 1 ? ' Se cobró menos de lo que cuesta el producto.' : ` En ${mi.abajo_del_costo === mi.ventas ? 'todas' : numero(mi.abajo_del_costo)} cobraste menos de lo que te cuesta.` : ''}`);
  if (pierden.length) ln.push(`En ${mesesEnLetra(nd.meses)}, ${numero(pierden.length)} ${pierden.length === 1 ? 'cliente costó' : 'clientes costaron'} más de lo que ${pierden.length === 1 ? 'dejó' : 'dejaron'}. ${pierden.length === 1 ? 'Es' : 'El que más pérdida dejó es'} ${pierden[0].cliente.nombre}: compró ${monto(pierden[0].facturado)} y te costó ${monto(-pierden[0].queda)}.`);
  if (pm.casos) ln.push(`Hay ${numero(pm.clientes)} ${pm.clientes === 1 ? 'cliente que paga' : 'clientes que pagan'} menos que otros que compran lo mismo o más. En ${mesesEnLetra(pm.meses)} son ${monto(pm.en_juego)}${firmes.casos && firmes.casos < pm.casos ? `, y ${monto(firmes.en_juego)} en los casos más claros` : ''}.`);
  if (h.revisados) ln.push(`${h.frase}${rn.siguen_costando ? ` Los que siguen con el precio bajo han costado ${monto(rn.siguen_costando)} desde entonces.` : ''}`);
  if (hoy.length) ;                                                                // ya se dijo arriba lo que se contestó hoy
  else if (decididas.length === 1) ln.push(`En el mes se contestó una solicitud y quedó ${si ? 'autorizada' : 'rechazada'}.`);
  else if (decididas.length) ln.push(`En el mes se contestaron ${numero(decididas.length)} solicitudes: ${numero(si)} ${si === 1 ? 'autorizada' : 'autorizadas'} y ${numero(decididas.length - si)} ${decididas.length - si === 1 ? 'rechazada' : 'rechazadas'}.`);
  return { mes, texto: ln.join('\n').trim(), margen: m, paga_menos: { casos: pm.casos, clientes: pm.clientes, en_juego: pm.en_juego, meses: pm.meses, por_grupo: pm.por_grupo, primeros: [...pm.lista.filter((x) => x.grupo === 'firme'), ...pm.lista.filter((x) => x.grupo !== 'firme' && x.grupo !== 'permiso')].slice(0, 5) }, no_deja: { meses: nd.meses, clientes: nd.clientes.slice(0, 5), total_clientes: nd.clientes.length, productos: nd.productos.slice(0, 5), total_productos: nd.productos.length, pierden_clientes: nd.pierden_clientes }, abajo_del_minimo: { mes, ventas: mi.ventas, clientes: mi.clientes, venta: mi.venta, falta: mi.falta, abajo_del_costo: mi.abajo_del_costo, primeras: mi.lista.slice(0, 5), por_cliente: mi.por_cliente.slice(0, 3) }, historial: { revisados: h.revisados, no_cumplieron: h.no_cumplieron, para_renegociar: rn.total, siguen_costando: rn.siguen_costando }, decididas: { total: decididas.length, autorizadas: si, rechazadas: decididas.length - si }, contestadas_hoy: hoy };
}

// ------------------------------------------------------------------------------------------------ decidir y comparar
/** Contesta una solicitud. Regresa una copia; la pantalla la guarda y vuelve a preparar la base. */
export function decide(base, solicitud, { estado, propuesta = {}, persona = null, condicion = '', falta = null, vigencia_desde }) {
  const vencido = descuentoVencido(base, solicitud), autoriza = estado !== 'rechazada', uno = solicitud.renglones.length === 1, d = propuesta.renglones?.[0]?.descuento_pct ?? propuesta.descuento_pct ?? solicitud.renglones[0]?.descuento_pedido_pct;
  const renglones = autoriza && !uno ? solicitud.renglones.map((r) => ({ ...r, descuento_autorizado_pct: propuesta.renglones?.find((x) => x.producto === r.producto)?.descuento_pct ?? propuesta.descuento_pct ?? r.descuento_pedido_pct })) : solicitud.renglones;
  return { ...solicitud, renglones, decision: { dia: base.hoy, estado, persona, condicion, vencido: base.clientes.get(solicitud.cliente)?.vencido ?? 0, ...(autoriza && { descuento_pct: uno ? d : null, plazo: propuesta.plazo ?? solicitud.plazo_pedido ?? null, alcance: propuesta.alcance ?? 'todo', desde_volumen: propuesta.desde_volumen ?? null, sin_flete: !!propuesta.sin_flete, ...(vencido && vencido.le_toca_pct !== null && { regresa_a_pct: vencido.le_toca_pct }), otra_linea: propuesta.otra_linea ?? null, meses: propuesta.meses ?? solicitud.meses, falta, vigencia_desde: vigencia_desde === undefined ? (falta ? null : base.mesHoy + 1) : vigencia_desde }) } };
}

/** La hoja «Qué cambió»: compara dos fechas ya preparadas. */
export function queCambio(antes, ahora) {
  const era = new Map(antes.solicitudes.map((s) => [s.id, s])), cambios = [], pon = (clave, tono, texto, id = null, extra = {}) => cambios.push({ clave, tono, texto, solicitud: id, ...extra }), quien = (s) => ahora.clientes.get(s.cliente)?.nombre ?? String(s.cliente);
  for (const s of ahora.solicitudes) {
    const a = era.get(s.id);
    if (s.decision && !a?.decision) pon('contestada', s.decision.estado === 'rechazada' ? 'rojo' : 'verde', `${quien(s)}: ${a ? '' : 'llegó y ya quedó '}${s.decision.estado}.${s.decision.condicion ? ` ${s.decision.condicion}` : ''}`, s.id);
    if (!a && !s.decision) { const x = analiza(ahora, s); pon('nueva', x.semaforo.color === 'verde' ? 'verde' : x.semaforo.color === 'rojo' ? 'rojo' : 'ambar', `${quien(s)} pide ${s.tipo === 'plazo' ? 'más días para pagar' : 'descuento'}. ${x.semaforo.texto}`, s.id); }
  }
  const ha = historial(antes), hb = historial(ahora), estabaEn = new Map(ha.lista.map((x) => [x.id, x.estado]));
  for (const x of hb.lista) { const e = estabaEn.get(x.id); if (e && e !== x.estado && (x.estado === 'cumplio' || x.estado === 'no_cumplio')) pon(x.estado, x.estado === 'cumplio' ? 'verde' : 'rojo', `${x.cliente.nombre} ${x.estado === 'cumplio' ? 'cumplió' : 'no cumplió'}. ${x.texto}`, x.id); else if (e === 'por_empezar' && x.estado === 'en_curso') pon('empezo', 'azul', `${x.solicitud.tipo === 'plazo' ? 'Ya empezaron los nuevos días para pagar' : 'Ya empezó el descuento'} de ${x.cliente.nombre}.`, x.id); }
  const subio = [...ahora.productos.values()].map((p) => [valorEn(antes.productos.get(p.id)?.lista, antes.mesHoy), valorEn(p.lista, ahora.mesHoy)]).filter(([x, y]) => x && y && cent(x) !== cent(y)), alza = subio.length ? suma(subio, ([x, y]) => (y / x - 1) * 100) / subio.length : 0;
  if (subio.length) pon('cambio_la_lista', 'azul', `${alza > 0 ? 'Subió' : 'Bajó'} el precio de lista de ${piezas(subio.length, 'producto')}, ${porciento(Math.abs(alza))} en promedio.`, null, { productos: subio.length, alza_pct: redondea(alza) });
  if (ahora.ultimoCerrado > antes.ultimoCerrado) pon('cerro_mes', 'azul', 'Cerró el mes: ya se actualizó «A dónde se va».', null, { mes: ahora.ultimoCerrado });
  const n = (b) => b.solicitudes.filter(pendiente).length;
  return { cambios, pendientes_antes: n(antes), pendientes_ahora: n(ahora), no_cumplieron_antes: ha.no_cumplieron, no_cumplieron_ahora: hb.no_cumplieron, frase: cambios.length ? `${n(ahora) === 0 ? 'No queda ninguna solicitud' : n(ahora) === 1 ? 'Queda una solicitud' : `Quedan ${EN_LETRA[n(ahora)] ?? n(ahora)} solicitudes`} por contestar.` : 'No cambió nada.' };
}
