// Copia de la app «Precios y descuentos» de Anotado, igual a la que ya está probada. No se edita: si la persona quiere otra regla,
// lee «Si quiere otra regla» en REGLAS.md. Las pruebas están en ../pruebas/.
// La elasticidad: cuánto se mueve el volumen cuando se mueve el precio de lista, y si conviene. Funciones puras, igual que logica.js.
// Las reglas están en REGLAS.md, «La elasticidad».
//
// Cómo se mide: cada producto contra los demás de su familia, en los mismos meses. Lo que le pasa a toda la familia a la vez (la temporada, el
// crecimiento, un alza pareja) no cuenta, porque no dice nada del precio. Queda si el producto que subió más que sus vecinos vendió menos que ellos.
import { MESES_DE_HISTORIA, analiza, simula, precioCon, cuenta, mesesEnLetra, monto, numero, pesos, porciento, redondea, renglon, renglonesDe, suma, total, valorEn, ventana, piezas, mediana, aPreciosDeHoy } from './logica.js';

export const CAMBIOS_PARA_MEDIR = 12;          // con menos cambios de precio distintos a los de su familia, no se mide
export const PRODUCTOS_PARA_MEDIR = 5;         // ni con menos productos que hayan cambiado
export const RANGO_MAXIMO = 1.25;              // ni si el resultado puede moverse más que esto para cualquier lado
const DISTINTO = 0.005;                        // medio punto distinto del cambio promedio de la familia ya es un cambio propio
const familiaDe = (base, producto) => { const p = base.productos.get(producto); return p?.familia ?? p?.linea ?? null; };
const nombreDeFamilia = (base, id) => base.familias.get(id)?.nombre ?? base.lineas.get(id)?.nombre ?? 'Sin familia';
/** «1.8%» para el volumen que se mueve por cada 1% de precio. */
const veces = (e) => porciento(Math.abs(e));

/** Un renglón por producto y mes cerrado con venta: lo que se vendió y su precio de lista. Junta la historia anterior con las ventas de la app. */
function panel(base) {
  if (base.guardado.has('panel')) return base.guardado.get('panel');
  const celdas = new Map(), pon = (producto, mes, cantidad, lista) => { if (!(lista > 0)) return; if (!celdas.has(producto)) celdas.set(producto, new Map()); const x = celdas.get(producto).get(mes); if (x) x.q += cantidad; else celdas.get(producto).set(mes, { q: cantidad, p: lista }); };
  for (const h of base.historia) if ((base.primerMes === null || h.mes < base.primerMes) && Number.isFinite(h.cantidad)) pon(h.producto, h.mes, h.cantidad, h.lista);
  for (const porProducto of base.pares.values()) for (const [producto, porMes] of porProducto) for (const [mes, x] of porMes) if (mes <= base.ultimoCerrado) pon(producto, mes, x.cantidad, valorEn(base.productos.get(producto).lista, mes));
  const familias = new Map();
  for (const [producto, porMes] of celdas) {
    const f = familiaDe(base, producto), v = [...porMes].filter(([, x]) => x.q > 0).sort((a, b) => a[0] - b[0]).map(([mes, x]) => ({ producto, mes, q: x.q, p: x.p, x: Math.log(x.p), y: Math.log(x.q) }));
    if (f === null || v.length < 12) continue;                          // con menos de un año de ventas un producto no enseña nada
    if (!familias.has(f)) familias.set(f, []);
    familias.get(f).push(v);
  }
  base.guardado.set('panel', familias);
  return familias;
}

/** Le quita a cada dato el promedio de su producto y el de su mes, hasta que los dos quedan en cero. */
function sinPromedios(filas, clave) {
  const v = filas.map((r) => r[clave]);
  for (let vuelta = 0; vuelta < 200; vuelta += 1) {
    let mayor = 0;
    for (const por of ['producto', 'mes']) {
      const s = new Map(); filas.forEach((r, i) => { const x = s.get(r[por]) ?? [0, 0]; x[0] += v[i]; x[1] += 1; s.set(r[por], x); });
      filas.forEach((r, i) => { const [t, n] = s.get(r[por]); v[i] -= t / n; mayor = Math.max(mayor, Math.abs(t / n)); });
    }
    if (mayor < 1e-10) break;
  }
  return v;
}

/** La elasticidad de una familia, solo con sus datos. */
function mide(base, familia) {
  const clave = `elasticidad|${familia}`;
  if (base.guardado.has(clave)) return base.guardado.get(clave);
  const series = panel(base).get(familia) ?? [], filas = series.flat(), propios = [], movieron = new Set(), porMes = new Map();
  for (const v of series) for (let i = 1; i < v.length; i += 1) if (v[i].mes - v[i - 1].mes === 1) { if (!porMes.has(v[i].mes)) porMes.set(v[i].mes, []); porMes.get(v[i].mes).push({ producto: v[i].producto, c: v[i].p / v[i - 1].p - 1 }); }
  for (const v of porMes.values()) { const m = suma(v, (x) => x.c) / v.length; for (const x of v) if (Math.abs(x.c - m) >= DISTINTO && x.c) { propios.push(x.c); movieron.add(x.producto); } }
  const comun = { familia, nombre: nombreDeFamilia(base, familia), cambios: propios.length, productos: movieron.size, productos_en_total: series.length, desde: filas.length ? Math.min(...filas.map((r) => r.mes)) : null, hasta: filas.length ? Math.max(...filas.map((r) => r.mes)) : null, baja_mas: propios.length ? redondea(Math.min(0, ...propios) * 100, 1) : 0, sube_mas: propios.length ? redondea(Math.max(0, ...propios) * 100, 1) : 0 };
  const no = (motivo) => ({ ...comun, alcanza: false, valor: null, de: null, a: null, motivo, puntos: [] });
  let r;
  const seMovio = [...porMes.values()].some((v) => v.some((x) => Math.abs(x.c) > 1e-6));
  if (!propios.length) r = no(!series.length ? 'Esta familia casi no tiene ventas.' : seMovio ? 'En esta familia la lista siempre subió pareja, así que no hay un producto contra el cual comparar a otro.' : 'En tus datos, la lista de esta familia nunca ha cambiado, así que no se puede ver qué pasa cuando sube.');
  else if (propios.length < CAMBIOS_PARA_MEDIR || movieron.size < PRODUCTOS_PARA_MEDIR) r = no(`Solo hay ${numero(propios.length)} ${propios.length === 1 ? 'cambio' : 'cambios'} de precio para comparar, y hacen falta ${CAMBIOS_PARA_MEDIR}.`);
  else {
    const x = sinPromedios(filas, 'x'), y = sinPromedios(filas, 'y'), sxx = suma(x, (z) => z * z), e = suma(x, (z, i) => z * y[i]) / sxx;
    // Qué tanto puede moverse el resultado: el error, agrupado por producto, y el rango donde cae 8 de cada 10 veces
    const g = new Map(); filas.forEach((f, i) => g.set(f.producto, (g.get(f.producto) ?? 0) + x[i] * (y[i] - e * x[i])));
    const G = g.size, N = filas.length, K = G + new Set(filas.map((f) => f.mes)).size, error = Math.sqrt((((suma([...g.values()], (z) => z * z) * G) / (G - 1)) * (N - 1)) / (N - K)) / sxx, t = 1.2816 + 0.8466 / (G - 1), medio = t * error;
    // Para la gráfica: los meses en diez grupos, del que más barato estuvo contra su familia al que más caro
    const orden = x.map((z, i) => i).filter((i) => Math.abs(x[i]) > 1e-9).sort((a, b) => x[a] - x[b]), puntos = Array.from({ length: 10 }, (_, k) => orden.slice(Math.floor((k * orden.length) / 10), Math.floor(((k + 1) * orden.length) / 10))).filter((v) => v.length).map((v) => ({ precio_pct: redondea((Math.exp(suma(v, (i) => x[i]) / v.length) - 1) * 100, 2), volumen_pct: redondea((Math.exp(suma(v, (i) => y[i]) / v.length) - 1) * 100, 2), meses: v.length }));
    const medida = { valor: redondea(e, 1), sin_redondear: e, error, de: redondea(e - medio, 1), a: Math.min(0, redondea(e + medio, 1)), puntos };        // subir el precio nunca hace que se venda más: el rango se corta en cero
    r = e >= 0 ? { ...no('Sus ventas no muestran una relación clara con el precio.'), puntos } : medio > RANGO_MAXIMO ? { ...no(`El rango va de ${numero(medida.de)} a ${numero(medida.a)}: es demasiado amplio para usarlo.`), puntos } : { ...comun, alcanza: true, motivo: null, ...medida };
  }
  base.guardado.set(clave, r);
  return r;
}

/** Todas las familias con venta, medidas o con el motivo por el que no se pudo. */
export function elasticidades(base) {
  const lista = [...panel(base).keys()].map((f) => mide(base, f)), si = lista.filter((x) => x.alcanza);
  return { lista: lista.sort((a, b) => (a.valor ?? 9) - (b.valor ?? 9) || String(a.nombre).localeCompare(String(b.nombre), 'es')), medidas: si.length, sin_medir: lista.length - si.length };
}

/** Lo que la medida contesta y lo que no: compara productos que subieron contra vecinos que no, y ahí parte de lo que se pierde se queda en casa. */
export const SI_SUBES_TODOS = 'Esto mide qué pasa cuando subes unos productos y otros no. Si subes toda la familia, lo normal es que pierdas menos, porque el cliente no tiene a cuál cambiarse.';
/** La elasticidad que le toca a una familia o a un producto. Si la suya no se puede medir, la de en medio de su línea, con el rango de todas ellas. Con menos de dos vecinas medidas no se da cifra. */
export function elasticidadDe(base, { producto = null, familia = producto === null ? null : familiaDe(base, producto) } = {}) {
  const propia = familia === null ? null : mide(base, familia);
  const quien = producto === null ? '' : ' Es la de su familia: un producto solo no ha cambiado de precio las veces que hacen falta.';
  if (propia?.alcanza) return { ...propia, nivel: 'familia', texto: `En ${propia.nombre.toLowerCase()}, si subes el precio 1% vendes ${veces(propia.valor)} menos.`, de_donde: `Sale de ${numero(propia.cambios)} cambios de precio en ${numero(propia.productos)} productos. Ocho de cada diez veces vendes entre ${veces(propia.a)} y ${veces(propia.de)} menos.${quien}` };
  const lineaDe = (f) => { for (const p of base.productos.values()) if ((p.familia ?? p.linea) === f) return p.linea ?? null; return null; };
  const linea = lineaDe(familia), todas = elasticidades(base).lista.filter((x) => x.alcanza), vecinas = todas.filter((x) => lineaDe(x.familia) === linea), usa = vecinas, comun = { familia, nombre: propia?.nombre ?? nombreDeFamilia(base, familia), cambios: propia?.cambios ?? 0, productos: propia?.productos ?? 0, productos_en_total: propia?.productos_en_total ?? 0, baja_mas: Math.min(0, ...usa.map((x) => x.baja_mas)), sube_mas: Math.max(0, ...usa.map((x) => x.sube_mas)), puntos: [], alcanza: false, motivo: propia?.motivo ?? 'No hay ventas de esta familia.' };
  if (usa.length < 2) return { ...comun, nivel: 'no_alcanza', valor: null, de: null, a: null, texto: 'Todavía no se puede medir cuánto dejas de vender cuando subes el precio.', de_donde: `${comun.motivo} Para medirlo, no apliques la próxima alza pareja: empieza con la mitad de los productos.` };
  const valor = redondea(mediana(usa.map((x) => x.valor)), 1), de = Math.min(...usa.map((x) => x.de)), a = Math.max(...usa.map((x) => x.a)), donde = `las familias de ${base.lineas.get(linea)?.nombre?.toLowerCase() ?? 'su línea'}`;
  return { ...comun, nivel: 'linea', valor, de, a, texto: `En ${comun.nombre.toLowerCase()} no se puede medir. En ${donde}, si subes el precio 1% vendes ${veces(valor)} menos.`, de_donde: `${comun.motivo} Por eso usamos la familia de en medio, con un rango que va de la que menos se mueve (${veces(a)}) a la que más (${veces(de)}).` };
}

/** Cuánto cambia el volumen con un cambio de precio, en por ciento y con un decimal, que es como se enseña: (1 + a) elevado a la elasticidad, menos uno. */
export const cambioDeVolumen = (elasticidad, cambio_pct) => redondea(((1 + cambio_pct / 100) ** elasticidad - 1) * 100, 1);

/** Lo que factura y lo que deja una familia, un producto o un cliente con un producto: las piezas de los últimos 12 meses cerrados, a los precios y costos de hoy.
 *  dejo_en_el_periodo es lo que de verdad dejaron esos meses, con los precios y costos que había. */
function loDeHoy(base, { familia = null, producto = null, cliente = null }) {
  if (base.primerMes === null || base.ultimoCerrado < base.primerMes) return null;
  const [a, b] = ventana(base, base.ultimoCerrado, MESES_DE_HISTORIA), rs = renglonesDe(base, a, b).filter((r) => r.producto !== null && !r.facturadoSinCosto && (producto === null ? familia === null || familiaDe(base, r.producto) === familia : r.producto === producto) && (cliente === null || r.cliente === cliente));
  const t = total(aPreciosDeHoy(base, rs));
  return t.facturado > 0 ? { ...t, dejo_en_el_periodo: total(rs).contribucion, meses: b - a + 1, unidades: producto === null ? null : redondea(suma(rs, (r) => r.cantidad)) } : null;
}

const VEREDICTO = (peor, mejor) => (peor > 0 ? 'conviene' : mejor <= 0 ? 'no_conviene' : 'depende');
/** ¿Y si muevo el precio? de: {familia} | {producto} | {producto, cliente}. cambio_pct va con signo. `elasticidad` permite poner otra a mano. */
export function siMueveElPrecio(base, de, cambio_pct, { elasticidad = null } = {}) {
  const hoy = loDeHoy(base, de), medida = elasticidadDe(base, de.producto === undefined || de.producto === null ? { familia: de.familia } : { producto: de.producto }), e = elasticidad ?? medida.valor;
  if (!hoy) return { hay: false, elasticidad: medida, texto: 'No hay ventas para hacer esta cuenta.' };
  // Bonificación, notas y crédito son una parte del precio y se mueven con él; el flete y el costo van con las piezas
  const a = cambio_pct / 100, sobrePrecio = redondea(hoy.facturado - hoy.bonificacion - hoy.notas - hoy.credito), C = hoy.contribucion, mas = redondea(sobrePrecio * a);
  const con = (el) => { const volumen_pct = cambioDeVolumen(el, cambio_pct), precio = redondea((mas * (100 + volumen_pct)) / 100), volumen = redondea((C * volumen_pct) / 100); return { volumen_pct, precio, volumen, cambio: redondea(precio + volumen) }; };
  const nada = C + mas <= 0, empate = C <= 0 || nada || !a ? null : redondea((C / (C + mas) - 1) * 100, 1), necesaria = C <= 0 || nada || !a ? null : Math.log(C / (C + mas)) / Math.log(1 + a);
  const comun = { hay: true, cambio_pct, elasticidad: medida, usada: e === null ? null : redondea(e, 1), a_mano: elasticidad !== null, hoy, meses: hoy.meses, empata_con_volumen_pct: empate, empata_con_elasticidad: necesaria === null ? null : redondea(necesaria, 1), si_no_se_mueve: mas };
  if (e === null) return { ...comun, cambio: null, rango: null, veredicto: 'no_se_sabe', texto: a > 0 && empate === null ? 'Hoy esta familia te cuesta más de lo que cobras, así que vender menos no te hace perder más.' : a > 0 ? `Si subes ${porciento(cambio_pct)} puedes perder hasta ${porciento(-empate)} del volumen y quedas igual. Todavía no se puede medir cuánto se iría.` : `Si bajas ${porciento(-cambio_pct)} tendrías que vender ${porciento(empate)} más para quedar igual.`, cuenta: null };
  const x = con(e), lados = elasticidad !== null ? [x] : [con(medida.de), con(medida.a)], peor = Math.min(x.cambio, ...lados.map((y) => y.cambio)), mejor = Math.max(x.cambio, ...lados.map((y) => y.cambio)), veredicto = !a ? 'igual' : VEREDICTO(peor, mejor);
  const fuera = a > 0 ? cambio_pct > medida.sube_mas : cambio_pct < medida.baja_mas, alAnio = hoy.meses === 12 ? 'al año' : `en ${mesesEnLetra(hoy.meses)}`, mueve = `${a > 0 ? 'subes' : 'bajas'} ${porciento(Math.abs(cambio_pct))}`, vende = `vendes ${porciento(Math.abs(x.volumen_pct))} ${x.volumen_pct < 0 ? 'menos' : 'más'}`;
  return { ...comun, ...x, cambio_mes: redondea(x.cambio / hoy.meses), rango: { peor, mejor, volumen: lados.map((y) => y.volumen_pct).sort((p, q) => p - q) }, veredicto, fuera_de_experiencia: fuera,
    texto: !a ? 'Mueve el precio para ver qué pasa.' : `Si ${mueve}, ${vende} y ${x.cambio >= 0 ? `ganas ${monto(x.cambio)} más` : `ganas ${monto(-x.cambio)} menos`} ${alAnio}.`,
    seguridad: { conviene: `En lo peor del rango todavía ganas ${monto(peor)} más.`, no_conviene: mejor < 0 ? `En lo mejor del rango dejas de ganar ${monto(-mejor)}.` : 'En lo mejor del rango quedas igual.', depende: `No es seguro: puede ir de perder ${monto(-peor)} a ganar ${monto(mejor)}.`, igual: '' }[veredicto],
    aviso: fuera ? `Nunca has ${a > 0 ? 'subido' : 'bajado'} un precio tanto en esta familia. Lo más que has ${a > 0 ? 'subido' : 'bajado'} es ${porciento(Math.abs(a > 0 ? medida.sube_mas : medida.baja_mas))}.` : null,
    cuenta: cuenta(`Lo que cambia ${alAnio}`, [renglon(a > 0 ? 'Más precio en lo que te siguen comprando' : 'Menos precio en todo lo que vendes', `${monto(sobrePrecio)} × ${porciento(cambio_pct)} × ${porciento(100 + x.volumen_pct)}`, x.precio), renglon(x.volumen_pct < 0 ? 'Lo que dejan las piezas que se van' : 'Lo que dejan las piezas adicionales', `${monto(C)} × ${porciento(x.volumen_pct)}`, x.volumen)], { concepto: x.cambio >= 0 ? 'Ganancia adicional' : 'Dejas de ganar', valor: x.cambio, unidad: 'pesos' }, true) };
}

/** Los puntos de la curva: lo que cambia la contribución con cada precio, con su mejor y su peor caso. */
export function curvaDePrecio(base, de, { desde = -10, hasta = 15, paso = 1, elasticidad = null } = {}) {
  const v = [];
  for (let p = desde; p <= hasta + 1e-9; p += paso) { const x = siMueveElPrecio(base, de, redondea(p, 2), { elasticidad }); if (!x.hay || x.cambio === null) return []; v.push({ cambio_pct: redondea(p, 2), cambio: p ? x.cambio : 0, peor: p ? x.rango.peor : 0, mejor: p ? x.rango.mejor : 0, fuera: !!x.fuera_de_experiencia }); }
  return v;
}

/** Lo que subió el costo de una familia en los últimos meses y todavía no pasa a la lista, y cuánto habría que subir para recuperarlo en cada pieza. Nulo si no falta nada. */
export function costoSinPasar(base, familia) {
  const c = casiTodo(base), piezas_ = c.porFamilia.get(familia); if (!piezas_) return null;
  let antes = 0, hoy = 0, falta = 0, cobra = 0, desde = null; const listas = [0, 0], m = base.mesHoy, de6 = Math.max(base.primerMes ?? m, m - 6);
  for (const [id, x] of piezas_) {
    const p = base.productos.get(id), c0 = valorEn(p.costo, de6), c1 = valorEn(p.costo, m), l0 = valorEn(p.lista, de6), l1 = valorEn(p.lista, m); if (!(c0 > 0) || !(c1 > 0) || !(l0 > 0) || !(l1 > 0)) continue;
    antes += c0 * x.cantidad; hoy += c1 * x.cantidad; listas[0] += l0 * x.cantidad; listas[1] += l1 * x.cantidad; cobra += x.facturado; falta += (c1 - c0) * x.cantidad - x.facturado * (1 - l0 / l1);
    if (c1 > c0 && Array.isArray(p.costo)) { const u = p.costo.filter((y) => y.desde > de6 && y.desde <= m).map((y) => y.desde).sort((a, b) => a - b)[0]; if (u !== undefined && (desde === null || u < desde)) desde = u; }
  }
  if (!antes || !cobra || desde === null) return null;
  const costo_pct = redondea((hoy / antes - 1) * 100, 1), alza_pct = redondea((falta / cobra) * 100, 1);
  return costo_pct >= 3 && alza_pct >= 1 ? { costo_pct, lista_pct: redondea((listas[1] / listas[0] - 1) * 100, 1), desde, alza_pct, al_anio: redondea(falta) } : null;
}
/** En qué productos de una familia pierdes en cada pieza, a los costos de hoy: hoy mismo y con esa alza. necesita_pct es el alza, a medios puntos, con la que ninguno pierde.
 *  No depende de la elasticidad: si la pieza pierde, pierde con cualquier volumen. */
export function dondePierdes(base, familia, alza_pct = 0) {
  const lista = [...base.productos.values()].filter((p) => (p.familia ?? p.linea) === familia).map((p) => ({ p, h: loDeHoy(base, { producto: p.id }) })).filter(({ h }) => h && h.facturado - h.bonificacion - h.notas - h.credito > 0)
    .map(({ p, h }) => { const falta = (-h.contribucion / (h.facturado - h.bonificacion - h.notas - h.credito)) * 100; return { producto: { id: p.id, nombre: p.nombre }, deja_al_anio: h.contribucion, falta, necesita_pct: Math.ceil(redondea(falta * 2, 4)) / 2 }; }).sort((a, b) => a.deja_al_anio - b.deja_al_anio);
  const hoy = lista.filter((x) => x.falta > 0), con = lista.filter((x) => x.falta > alza_pct + 1e-9), necesita_pct = hoy.length ? Math.max(...hoy.map((x) => x.necesita_pct)) : null, { sube_mas } = elasticidadDe(base, { familia });
  return { alza_pct, hoy, con, necesita_pct, sube_mas, fuera_de_experiencia: necesita_pct !== null && necesita_pct > sube_mas };
}
/** Lo de los últimos 12 meses a precios de hoy, junto una sola vez: por familia y producto, y lo que deja cada cliente en cada familia. */
function casiTodo(base) {
  if (base.guardado.has('casi-todo')) return base.guardado.get('casi-todo');
  const [a, b] = ventana(base, base.ultimoCerrado, MESES_DE_HISTORIA), rs = aPreciosDeHoy(base, renglonesDe(base, a, b).filter((r) => r.producto !== null && !r.facturadoSinCosto)), porFamilia = new Map(), porCliente = new Map(), grupos = new Map(); let venta = 0;
  for (const r of rs) {
    const f = familiaDe(base, r.producto), t = r.facturado / 100; venta += t;
    if (!porFamilia.has(f)) porFamilia.set(f, new Map()); const x = porFamilia.get(f).get(r.producto) ?? { cantidad: 0, facturado: 0, con_descuento: 0 }; x.cantidad += r.cantidad; x.facturado += t; if (r.facturado < r.lista * 0.995) x.con_descuento += t; porFamilia.get(f).set(r.producto, x);
    if (!r.mostrador) { const k = `${r.cliente}|${f}`; if (!grupos.has(k)) grupos.set(k, { cliente: r.cliente, familia: f, rs: [] }); grupos.get(k).rs.push(r); }
  }
  for (const g of grupos.values()) { if (!porCliente.has(g.cliente)) porCliente.set(g.cliente, new Map()); porCliente.get(g.cliente).set(g.familia, total(g.rs).contribucion); }
  const z = { porFamilia, porCliente, venta }; base.guardado.set('casi-todo', z); return z;
}
/** Lo que dejan al año, en las demás familias, los clientes que compran esta. Es lo que se pone en riesgo si el alza los molesta. */
const enLoDemas = (base, familia) => redondea(suma([...casiTodo(base).porCliente.values()].filter((x) => x.has(familia)), (x) => suma([...x].filter(([f]) => f !== familia), ([, c]) => c)));

/** Los meses que tienen que pasar después de un alza para saber cuánto volumen se fue. */
export const MESES_PARA_VER_EL_ALZA = 3;
/** Cuánto de la última alza de lista llegó a la factura: los mismos clientes con los mismos productos, tres meses antes y hasta tres después, con las piezas de después para que solo cambie el precio.
 *  Una lista que sube y un descuento que crece igual no es un alza. */
export function cuantoLlego(base) {
  if (base.primerMes === null) return null;
  if (base.guardado.has('cuanto-llego')) return base.guardado.get('cuanto-llego');
  const guarda = (x) => { base.guardado.set('cuanto-llego', x); return x; }, conLista = [...base.productos.values()].filter((p) => Array.isArray(p.lista)); let mes = null;
  for (let m = base.ultimoCerrado; m > base.ultimoCerrado - 12 && m - 3 >= base.primerMes && mes === null; m -= 1) if (conLista.length && conLista.filter((p) => valorEn(p.lista, m) >= (valorEn(p.lista, m - 1) ?? Infinity) * 1.01).length >= conLista.length / 2) mes = m;
  if (mes === null) return guarda(null);
  const hasta = Math.min(base.ultimoCerrado, mes + 2), junta = (a, b) => new Map(renglonesDe(base, a, b).filter((r) => !r.mostrador && r.producto !== null && r.cantidad > 0 && r.lista > 0).map((r) => [`${r.cliente}|${r.producto}`, r])), antes = junta(mes - 3, mes - 1), grupos = new Map(), todo = { l0: 0, l1: 0, f0: 0, f1: 0 }, casos = [];
  for (const [k, z] of junta(mes, hasta)) {
    const a = antes.get(k); if (!a) continue;
    const l1 = z.lista / 100, l0 = ((a.lista / a.cantidad) * z.cantidad) / 100, f1 = z.facturado / 100, f0 = ((a.facturado / a.cantidad) * z.cantidad) / 100, f = familiaDe(base, z.producto);
    if (!grupos.has(f)) grupos.set(f, { l0: 0, l1: 0, f0: 0, f1: 0 }); for (const g of [todo, grupos.get(f)]) { g.l0 += l0; g.l1 += l1; g.f0 += f0; g.f1 += f1; }
    const falta = redondea((f0 * l1) / l0 - f1); if (falta > 0.005 * f1) casos.push({ cliente: z.cliente, producto: z.producto, falta });
  }
  if (!(todo.l1 > todo.l0) || !(todo.f0 > 0)) return guarda(null);
  const mide = (g) => { const alza = (g.l1 / g.l0 - 1) * 100, cobro = (g.f1 / g.f0 - 1) * 100; return { alza_pct: redondea(alza, 1), cobrado_pct: redondea(cobro, 1), llego_pct: alza >= 0.5 ? redondea((cobro / alza) * 100, 0) : null, falta: redondea((g.f0 * g.l1) / g.l0 - g.f1) }; };
  const familias = [...grupos].map(([familia, g]) => ({ familia, nombre: nombreDeFamilia(base, familia), ...mide(g) })).sort((a, b) => (a.llego_pct ?? 1000) - (b.llego_pct ?? 1000));
  return guarda({ mes, meses: hasta - mes + 1, ...mide(todo), familias, no_llego: familias.filter((x) => x.llego_pct !== null && x.llego_pct < 70), casos: casos.sort((a, b) => b.falta - a.falta) });
}

/** Si basta que esos clientes compren 1% menos de lo demás para borrar lo ganado, ganas, pero poco para lo que mueves. */
export const AGUANTA_AL_MENOS = 1;
/** Las que conviene subir a la vez: con más, ya no se sabe qué cliente se fue por cuál. */
export const FAMILIAS_POR_TANDA = 3;
/** Una familia con un alza: lo que cambia, lo que aguanta y su grupo. sin_probar: la cuenta sale a favor, pero nunca has subido tanto ahí. */
export function conGrupo(base, familia, alza_pct) {
  const m = siMueveElPrecio(base, { familia }, alza_pct), x = { ...m, demas: null }; if (!m.hay) return { ...x, grupo: null };
  if (m.cambio !== null) { const deja = enLoDemas(base, familia); x.demas = { deja, aguanta_pct: deja > 0 && m.cambio > 0 ? redondea((m.cambio / deja) * 100, 1) : null }; }
  const alza = comoVaElAlza(base, familia), reciente = !!alza && alza.alza_pct > 0 && alza.meses < MESES_PARA_VER_EL_ALZA;
  x.grupo = m.cambio === null || m.elasticidad.nivel !== 'familia' ? 'no_se_sabe' : reciente ? 'recien' : m.veredicto !== 'conviene' ? m.veredicto : x.demas.aguanta_pct !== null && x.demas.aguanta_pct < AGUANTA_AL_MENOS ? 'poco' : m.fuera_de_experiencia ? 'sin_probar' : 'conviene';
  return x;
}
const primeroLasDelCosto = (a, b) => (b.sin_pasar?.alza_pct ?? 0) - (a.sin_pasar?.alza_pct ?? 0) || b.rango.peor - a.rango.peor;
/** Dónde sí puedes subir: la misma alza en cada familia, de la que más deja a la que más quita. grupo: lo que toca hacer con cada una.
 *  «conviene» solo si tiene medida propia, no acaba de subir, ya has subido eso alguna vez y lo que ganas aguanta que esos clientes compren un poco menos de lo demás. Lo que no conviene se enseña aparte y no entra en el total.
 *  primero: por cuáles empezar. Primero las que ya cargan un costo que no ha pasado al precio, y luego las que más dejan en lo peor del rango. */
export function dondeSubir(base, { alza_pct = 3 } = {}) {
  const lista = [...panel(base).keys()].map((familia) => { const x = conGrupo(base, familia, alza_pct); return { familia, nombre: nombreDeFamilia(base, familia), ...x, sin_pasar: x.hay ? costoSinPasar(base, familia) : null }; }).filter((x) => x.hay).sort((a, b) => (b.cambio ?? -Infinity) - (a.cambio ?? -Infinity)), en = (v) => lista.filter((x) => x.grupo === v), si = en('conviene'), n = si.length, s = en('sin_probar').length, t = (f) => redondea(suma(si, f)), gana = t((x) => x.cambio);
  const ventaDe = (f) => casiTodo(base).porFamilia.get(f) ?? new Map(), hoy = t((x) => x.hoy.facturado), con = suma(si, (x) => suma([...ventaDe(x.familia).values()], (y) => y.con_descuento)), despues = redondea(suma(si, (x) => x.hoy.facturado * (1 + alza_pct / 100) * (1 + x.volumen_pct / 100)));
  const primero = [...si].sort(primeroLasDelCosto).slice(0, FAMILIAS_POR_TANDA), otras = !s ? '' : ` En ${s === 1 ? 'otra' : `otras ${numero(s)}`} también sale a favor, pero nunca has subido tanto.`;
  return { alza_pct, lista, convienen: n, sin_probar: s, no_convienen: en('no_conviene').length, dependen: en('depende').length, ganan_poco: en('poco').length, recien: en('recien').length, no_se_sabe: en('no_se_sabe').length, ganas: gana, peor: t((x) => x.rango.peor), mejor: t((x) => x.rango.mejor), primero,
    venta: { hoy, cambia: redondea(despues - hoy), con_descuento_pct: hoy ? redondea((con / hoy) * 100, 0) : null },
    cuenta: cuenta(`Lo que ganas al año si subes ${porciento(alza_pct)} donde conviene`, si.map((x) => renglon(x.nombre, `vendes ${porciento(-x.volumen_pct)} menos`, x.cambio)), { concepto: 'Al año', valor: gana, unidad: 'pesos' }, true),
    frase: !lista.length ? base.ultimoCerrado >= base.primerMes && base.primerMes !== null && total(renglonesDe(base, base.primerMes, base.ultimoCerrado)).falta_todo_el_costo ? 'Falta el costo de tus productos para saber dónde puedes subir.' : 'Todavía no hay ventas para medir dónde puedes subir.' : n ? `Te conviene subir ${porciento(alza_pct)}${lista.length === 1 ? '' : ` en ${n === 1 ? 'una' : numero(n)} de tus ${numero(lista.length)} familias`}.${otras || (n > FAMILIAS_POR_TANDA ? ' No las subas todas juntas.' : '')}` : s ? `En ${s === 1 ? 'una familia' : `${numero(s)} familias`} la cuenta sale a favor, pero nunca has subido ${porciento(alza_pct)} ahí.` : `En ninguna familia es seguro que subir ${porciento(alza_pct)} te deje más.` };
}

const aMediosPuntos = (n) => Math.round(n * 2) / 2;
/** Un alza distinta para cada familia: la que recupera el costo que no ha pasado al precio o, si no le falta nada, la que se dé. Nunca más de lo que ya has subido ahí, y cero donde no es seguro que ganes.
 *  tandas: de tres en tres, una cada trimestre, para ver cuánto volumen se fue en cada una. parejo: lo que dejaría la misma alza en todas, sin contar las que acaban de subir. */
export function planDeSubir(base, { alza_pct = 3, donde = null } = {}) {
  const clave = `plan|${alza_pct}`; if (base.guardado.has(clave)) return base.guardado.get(clave);
  const r = donde ?? dondeSubir(base, { alza_pct }), lista = r.lista.map((x) => {
    if (x.grupo === 'no_se_sabe' || x.grupo === 'recien') return { ...x, alza_pct: 0, por_costo: false, al_tope: false };
    const pide = Math.max(alza_pct, x.sin_pasar ? aMediosPuntos(x.sin_pasar.alza_pct) : 0), a = Math.min(pide, Math.floor(x.elasticidad.sube_mas * 2) / 2), y = a === alza_pct ? x : { ...x, ...conGrupo(base, x.familia, a) }, va = y.grupo === 'conviene';
    return { ...(va ? y : x), alza_pct: va ? a : 0, por_costo: va && !!x.sin_pasar, al_tope: va && a < pide };
  }), suben = lista.filter((x) => x.alza_pct > 0).sort(primeroLasDelCosto), t = (f) => redondea(suma(suben, f)), ganas = t((x) => x.cambio), otras = r.lista.filter((x) => x.grupo !== 'recien' && x.cambio !== null), parejo = redondea(suma(otras, (x) => x.cambio));
  const mismas = redondea(suma(suben, (x) => r.lista.find((y) => y.familia === x.familia).cambio)), mas = suben.filter((x) => x.alza_pct > alza_pct).map((x) => ({ familia: x.familia, nombre: x.nombre, alza_pct: x.alza_pct, dif: redondea(x.cambio - r.lista.find((y) => y.familia === x.familia).cambio) })).sort((x, y) => y.dif - x.dif);
  const plan = { alza_pct, lista, suben, tandas: Array.from({ length: Math.ceil(suben.length / FAMILIAS_POR_TANDA) }, (_, i) => suben.slice(i * FAMILIAS_POR_TANDA, (i + 1) * FAMILIAS_POR_TANDA)), quietas: lista.filter((x) => !(x.alza_pct > 0)), ganas, peor: t((x) => x.rango.peor), mejor: t((x) => x.rango.mejor),
    // en_las_mismas: contra la misma alza en las familias que sí suben, y de cuáles sale la diferencia
    parejo: { familias: otras.length, ganas: parejo, dif: redondea(ganas - parejo) }, en_las_mismas: { ganas: mismas, dif: redondea(ganas - mismas), suben_mas: mas },
    cuenta: cuenta('Lo que ganas al año con tu plan', suben.map((x) => renglon(x.nombre, `sube ${porciento(x.alza_pct)}, vendes ${porciento(-x.volumen_pct)} menos`, x.cambio)), { concepto: 'Al año, con todo el plan aplicado', valor: ganas, unidad: 'pesos' }, true) };
  base.guardado.set(clave, plan); return plan;
}

/** En una solicitud de descuento: cuánto más se vendería por el puro precio, contra lo que hace falta para quedar igual. */
export function porElPuroPrecio(base, solicitud, propuesta = {}) {
  if ((solicitud.tipo ?? 'precio') === 'plazo' || solicitud.renglones.length > 1) return null;
  const a = analiza(base, solicitud), r = a.renglones[0], m = elasticidadDe(base, { producto: r.producto.id }), precio = propuesta.descuento_pct === undefined ? r.pide.precio : precioCon(r.lista, propuesta.descuento_pct), baja = redondea((precio / r.hoy.precio - 1) * 100, 1);
  if (m.valor === null || !(r.hoy.volumen > 0) || !(baja < 0)) return null;
  const en = (e) => Math.round(r.hoy.volumen * (1 + cambioDeVolumen(e, baja) / 100)), volumen = en(m.valor), i = simula(base, solicitud, { ...propuesta, alcance: 'todo' }).para_quedar_igual, necesaria = i.hay && i.volumen > r.hoy.volumen ? redondea(Math.log(i.volumen / r.hoy.volumen) / Math.log(1 + baja / 100), 1) : null;
  return { elasticidad: m, baja_pct: baja, volumen, rango: [en(m.a), en(m.de)], hace_falta: i.hay ? i.volumen : null, elasticidad_necesaria: necesaria,
    texto: `Por el puro precio pasaría de ${numero(r.hoy.volumen)} a ${piezas(volumen, r.producto.unidad)} al mes.${i.hay ? ` Para quedar igual necesitas ${numero(i.volumen)}.` : ' Y con ese precio no hay volumen que te deje igual.'}`,
    cuenta: cuenta('Lo que compraría por el puro precio', [renglon('Compra hoy al mes', '', r.hoy.volumen, r.producto.unidad), renglon('Baja el precio', `de ${pesos(r.hoy.precio)} a ${pesos(precio)}`, baja, 'porcentaje'), renglon('Sube el volumen por cada 1% que baja', m.nivel === 'familia' ? m.nombre : 'la familia de en medio', Math.abs(m.valor), 'porcentaje')], { concepto: 'Compraría al mes', valor: volumen, unidad: r.producto.unidad }, false) };
}

/** Cómo va un alza que ya entró: lo que se esperaba contra lo que se vendió. Solo si subió esta familia y no todas a la vez, en los últimos seis meses. pareja: subieron todos sus productos. */
export function comoVaElAlza(base, familia) {
  if (base.primerMes === null) return null;
  const familias = [...panel(base).keys()], alza = (f, m) => { let hoy = 0, antes = 0; for (const [id, p] of base.productos) if (familiaDe(base, id) === f) { const a = valorEn(p.lista, m - 1), b = valorEn(p.lista, m); if (a && b) { antes += 1; hoy += b / a; } } return antes ? (hoy / antes - 1) * 100 : 0; };
  let desde = null; for (let m = base.mesHoy; m > base.mesHoy - 6 && desde === null; m -= 1) if (Math.abs(alza(familia, m)) >= 1 && familias.filter((f) => Math.abs(alza(f, m)) >= 1).length <= familias.length / 3) desde = m;
  if (desde === null) return null;
  const alza_pct = redondea(alza(familia, desde), 1), e = elasticidadDe(base, { familia }), esperado = e.valor === null ? null : cambioDeVolumen(e.valor, alza_pct), k = base.ultimoCerrado - desde + 1, quien = nombreDeFamilia(base, familia).toLowerCase();
  // Las piezas de cada mes, todas al mismo precio de lista, para que el alza no se confunda con volumen
  const fijo = (id) => valorEn(base.productos.get(id).lista, desde - 1) ?? 0, piezasDe = (a, b) => { let t = 0; for (const x of base.pares.values()) for (const [id, porMes] of x) if (familiaDe(base, id) === familia) for (const [m, c] of porMes) if (m >= a && m <= b) t += c.cantidad * fijo(id); return t / (b - a + 1); };
  const suyos = [...base.productos.values()].filter((p) => (p.familia ?? p.linea) === familia && valorEn(p.lista, desde - 1) && valorEn(p.lista, desde)), comun = { familia, desde, alza_pct, pareja: suyos.every((p) => valorEn(p.lista, desde) > valorEn(p.lista, desde - 1)), alza_hace_un_anio_pct: redondea(alza(familia, desde - 12), 1), esperado_pct: esperado, rango: e.valor === null ? null : [cambioDeVolumen(e.de, alza_pct), cambioDeVolumen(e.a, alza_pct)], meses: Math.max(0, k) };
  if (k <= 0) return { ...comun, vendio_pct: null, hace_un_anio_pct: null, sin_temporada_pct: null, texto: `El alza de ${porciento(alza_pct)} en ${quien} entró este mes.${esperado === null ? '' : ` Lo más probable es que vendas ${porciento(-esperado)} menos.`} Cuando cierre el mes vas a ver el primer dato.` };
  const cambio = (corre) => { const antes = piezasDe(desde - 6 - corre, desde - 1 - corre); return antes > 0 ? piezasDe(desde - corre, desde - corre + k - 1) / antes : null; }, enPct = (x) => (x === null ? null : redondea((x - 1) * 100, 1)), ahora = cambio(0), previo = desde - 6 - 12 >= base.primerMes ? cambio(12) : null, vendio = enPct(ahora), antes = enPct(previo), limpio = ahora === null || !previo ? null : enPct(ahora / previo), dice = (x) => (x === 0 ? 'lo mismo' : `${porciento(Math.abs(x))} ${x < 0 ? 'menos' : 'más'}`);
  return { ...comun, vendio_pct: vendio, hace_un_anio_pct: antes, sin_temporada_pct: limpio, texto: `Con el alza de ${porciento(alza_pct)}, en ${k === 1 ? 'el primer mes' : `los primeros ${mesesEnLetra(k)}`} vendiste ${dice(vendio)} que en los seis de antes.${antes === null ? '' : ` Hace un año, en esas fechas, vendiste ${dice(antes)}. Ya descontada la temporada, vendiste ${dice(limpio)}.`}${esperado === null ? '' : ` Esperábamos ${porciento(-esperado)} menos.`}${k < 3 ? ' Con tan poco tiempo todavía no se puede concluir.' : ''}` };
}
