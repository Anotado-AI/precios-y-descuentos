// Copia de la app «Precios y descuentos» de Anotado, igual a la que ya está probada. No se edita: si la persona quiere otra regla,
// lee «Si quiere otra regla» en REGLAS.md. Las pruebas están en ../pruebas/.
// Lo que pasa alrededor de un descuento: qué precio rige en una fecha, cuánto compran los clientes de lo que prometen, quién va atrasado,
// a quién más habría que darle lo mismo y si el precio de veras regresó. Funciones puras, igual que logica.js.
import { CASOS_PARA_CONCLUIR, LO_DECIDE_COBRANZA, MEJORA_QUE_SE_NOTA, MESES_DE_HISTORIA, MESES_DE_VOLUMEN, alternativas, analiza, autorizada, bandeja, comoCumplen, cuenta, cumplimiento, deCada100, diasDeCredito, esDeDias, facturadoDe, fichaCliente, fichaProducto, historial, loQueNoDeja, losProductos, mediana, mesesEnLetra, minuscula, monto, numero, pctDe, pesos, piezas, porciento, precioCon, quienPagaMenos, redondea, renglon, renglonDe, renglonesDe, renglonesParejos, simula, siSuboElPrecio, suma, total, valorEn, ventana, volumenDeHoy } from './logica.js';
import { cambioDeVolumen, elasticidadDe } from './elasticidad.js';

export { CASOS_PARA_CONCLUIR, comoCumplen, renglonesParejos };
export const PIEZAS_PARA_ESTIMAR = 10;                     // con menos piezas al mes, una elasticidad no dice nada de un solo cliente

// ------------------------------------------------------------------------------------------------ el precio que rige
/** El precio de un cliente y un producto en un mes: el de lista, el que tiene siempre o el que se le autorizó.
 *  pregunta: {cliente, producto, cantidad?: 1, mes?: el de hoy, comprado_en_el_mes?, de_contado?, recoge?}
 *  de_contado y recoge: true si cumple, false si no. Si no se dicen y el descuento lo pide, viene en `condiciones` para preguntarlo en la caja. */
export function precioVigente(base, { cliente, producto, cantidad = 1, mes = base.mesHoy, comprado_en_el_mes = null, de_contado = null, recoge = null }) {
  const p = base.productos.get(producto) ?? { id: producto, nombre: String(producto) }, lista = valorEn(p.lista, mes), minimo = valorEn(p.minimo, mes), u = p.unidad ?? 'pieza', clave = `${cliente}|${producto}`;
  const suyas = base.solicitudes.filter((s) => s.cliente === cliente && (s.tipo ?? 'precio') !== 'plazo' && autorizada(s) && renglonDe(base, s, producto)), hasta = (s) => (s.decision.sin_termino ? Infinity : s.decision.vigencia_desde + (s.decision.meses ?? s.meses) - 1), empezo = (s) => s.decision.vigencia_desde != null && s.decision.vigencia_desde <= mes;
  const ultima = suyas.filter(empezo).sort((a, b) => b.decision.vigencia_desde - a.decision.vigencia_desde || b.decision.dia - a.decision.dia)[0] ?? null, espera = suyas.filter((s) => !empezo(s)).sort((a, b) => b.decision.dia - a.decision.dia)[0] ?? null;
  const pactado = (base.condiciones.get(clave) ?? []).filter((x) => x.desde <= mes), deLaCompra = () => { const v = base.pares.get(cliente)?.get(producto), x = v ? [...v].filter(([m]) => m <= mes && !(m >= ultima?.decision.vigencia_desde)).sort((a, b) => b[0] - a[0])[0]?.[1] : null; return x?.lista ? redondea((1 - x.facturado / x.lista) * 100, 2) : 0; };
  const siempre = pactado.length ? valorEn(pactado, mes) : deLaCompra(), suyo = (s) => renglonDe(base, s, producto), deAntes = (s) => suyo(s).descuento_actual_pct ?? siempre, deAhora = (s) => suyo(s).descuento_autorizado_pct ?? s.decision.descuento_pct ?? suyo(s).descuento_pedido_pct;
  // El que tiene siempre. Si lo último que cambió su precio fue un descuento que ya terminó, se regresa al de antes, a menos que se haya decidido dejarlo
  const cambioDespues = ultima && pactado.some((x) => x.desde > ultima.decision.vigencia_desde), acordo = ultima?.renegociada?.espera_respuesta ? undefined : ultima?.renegociada, empieza = acordo ? (base.meses.find((m) => m.inicio <= acordo.dia && acordo.dia <= m.fin)?.mes ?? base.mesHoy) + 1 : null, seQueda = acordo?.accion === 'se_queda' && !(acordo.renueva && mes >= empieza + acordo.renueva);
  // Otro trato con quien no cumplió: el mismo descuento, pero solo en lo que pase de lo que ya compraba, desde el mes que sigue
  const otro = acordo?.accion === 'otro_trato' && acordo.desde_volumen > 0 ? { ...ultima, decision: { ...ultima.decision, alcance: 'adicional', desde_volumen: acordo.desde_volumen, meses: acordo.meses ?? 3, sin_termino: false, vigencia_desde: empieza } } : null;
  const yaTermino = ultima && mes > hasta(ultima), habitual = !ultima ? siempre : cambioDespues ? siempre : seQueda ? deAhora(ultima) : (yaTermino && ultima.decision.regresa_a_pct) || deAntes(ultima);
  const vigente = otro && mes >= empieza ? (mes <= hasta(otro) ? otro : null) : ultima && mes <= hasta(ultima) && acordo?.accion !== 'regresa' ? ultima : null, d = vigente?.decision, avisos = [], condiciones = [];
  // Si su precio de antes ya quedó abajo del mínimo, regresa al mínimo, como en el Historial
  const alMinimo = ultima && (!vigente || vigente === otro) && !seQueda && !cambioDespues && ultima.decision.regresa_a_pct === undefined && lista !== null && minimo !== null && precioCon(lista, habitual) < minimo, en = (x) => (lista === null ? null : alMinimo && x === habitual ? minimo : precioCon(lista, x));
  let descuento = habitual, origen = habitual ? 'habitual' : 'lista', tramos = null;
  if (vigente) {
    const pide = [...(d.plazo === 0 ? [['contado', de_contado, 'pague de contado']] : []), ...(d.sin_flete ? [['recoge', recoge, 'recoja en la sucursal']] : [])], falla = pide.find(([, cumple]) => cumple === false);
    if (falla) avisos.push({ clave: `sin_${falla[0]}`, texto: `Tiene autorizado ${porciento(deAhora(vigente))}, pero solo si ${falla[2] === 'pague de contado' ? 'paga de contado' : 'recoge en la sucursal'}. Va el precio de siempre.` });
    else if (d.alcance === 'al_cumplir') avisos.push({ clave: 'al_cumplir', texto: `Se cobra el precio de siempre. Si compra lo que prometió, al terminar se le devuelve la diferencia a ${pesos(en(deAhora(vigente)))}.` });
    else {
      for (const [k, cumple, que] of pide) { condiciones.push(k); if (cumple === null) avisos.push({ clave: `falta_${k}`, texto: `Este precio es solo si ${que === 'pague de contado' ? 'paga de contado' : 'recoge en la sucursal'}.` }); }
      origen = 'autorizado'; descuento = deAhora(vigente);
      if (d.alcance === 'adicional') {
        // Se junta en toda la vigencia: los meses que ya pasaron más lo de este mes
        const meses = d.sin_termino ? mes - d.vigencia_desde + 1 : d.meses ?? vigente.meses, compro = (m) => base.pares.get(cliente)?.get(producto)?.get(m)?.cantidad ?? 0, desde = (d.desde_volumen ?? volumenDeHoy(base, cliente, producto, d.vigencia_desde).promedio) * meses, lleva = suma(Array.from({ length: mes - d.vigencia_desde }, (_, i) => d.vigencia_desde + i), compro) + (comprado_en_el_mes ?? compro(mes)), normal = redondea(Math.min(cantidad, Math.max(0, desde - lleva))), nuevo = redondea(cantidad - normal);
        tramos = [[normal, habitual], [nuevo, descuento]].filter(([q]) => q > 0).map(([q, x]) => ({ cantidad: q, descuento_pct: redondea(x), precio: en(x), importe: en(x) === null ? null : redondea(q * en(x)) }));
        if (normal) avisos.push({ clave: 'adicional', texto: `Hasta ${piezas(desde, u)} ${meses === 1 ? 'en el mes' : `en los ${mesesEnLetra(meses)}`} va a ${pesos(en(habitual))}. ${lleva ? `Lleva ${numero(lleva)}. ` : ''}De ahí en adelante, a ${pesos(en(descuento))}.` });
        if (!nuevo) { descuento = habitual; origen = habitual ? 'habitual' : 'lista'; }
      }
    }
  } else if (ultima && !seQueda && !cambioDespues && redondea(deAhora(ultima)) !== redondea(habitual)) avisos.push({ clave: 'vencido', texto: `El ${porciento(deAhora(ultima))} que tenía autorizado ya terminó. ${alMinimo ? 'Su precio de antes ya quedó abajo del mínimo, así que va el mínimo' : 'Va el precio de antes'}.` });
  if (espera && !vigente) avisos.push({ clave: 'por_empezar', texto: espera.decision.falta ? `Tiene autorizado ${porciento(deAhora(espera))}, pero todavía no empieza: falta ${espera.decision.falta}.` : `Tiene autorizado ${porciento(deAhora(espera))}, y todavía no empieza.` });
  const precio = en(descuento); tramos ??= [{ cantidad, descuento_pct: redondea(descuento), precio, importe: precio === null ? null : redondea(cantidad * precio) }];
  const abajo = minimo !== null && tramos.some((t) => t.precio !== null && t.precio < minimo - 0.004);
  return { cliente, producto, mes, unidad: u, lista, minimo, descuento_pct: alMinimo && descuento === habitual ? redondea((1 - minimo / lista) * 100) : redondea(descuento), precio, precio_de_siempre: en(habitual), al_minimo: alMinimo === true, origen, solicitud: vigente?.id ?? null, hasta: vigente && Number.isFinite(hasta(vigente)) ? hasta(vigente) : null, alcance: vigente?.decision.alcance ?? null, desde_volumen: vigente?.decision.desde_volumen ?? null, tramos, importe: precio === null ? null : redondea(suma(tramos, (t) => t.importe)), condiciones, avisos, aviso: avisos[0] ?? null,
    abajo_del_minimo: abajo, con_permiso: abajo && origen === 'autorizado', texto: precio === null ? 'No tiene precio de lista.' : `${pesos(precio)} por ${u}. ${origen === 'autorizado' ? `Es el descuento de ${porciento(descuento)} que se le autorizó.` : alMinimo ? 'Es el precio mínimo: el que tenía antes ya quedó abajo.' : origen === 'habitual' ? `Es su precio de siempre, ${porciento(descuento)} abajo de la lista.` : 'Es el precio de lista.'}` };
}

/** Por qué conviene una respuesta: lo que ganas si cumple, lo que pasa si no compra más y cómo lo va a ver el cliente. */
export function porQueConviene(base, solicitud, { estado, propuesta = {} }) {
  if (esDeDias(solicitud)) return LO_DECIDE_COBRANZA;
  const a = analiza(base, solicitud);
  if (estado === 'rechazada') return porQueNo(base, solicitud, a);
  const uno = a.renglones.length === 1, r = a.renglones[0], x = simula(base, solicitud, propuesta), y = simula(base, solicitud, { ...propuesta, renglones: a.renglones.map((q) => ({ ...(propuesta.renglones?.find((z) => z.producto === q.producto.id) ?? { producto: q.producto.id }), volumen: q.hoy.volumen })) }), contra = uno && r.hoy.temporada ? ' que con lo del año pasado' : ' que hoy', que = (n) => (Math.round(n) === 0 ? 'quedas igual' : uno && Math.abs(n) < 0.001 * r.hoy.precio * r.hoy.volumen ? 'quedas casi igual' : n > 0 ? `ganas ${monto(n)} más al mes${contra}` : `dejas de ganar ${monto(-n)} al mes`), sube = a.renglones.some((q) => q.crecimiento_prometido_pct > 0);
  if (x.cambio_mes === null) return a.semaforo.texto;
  const poco = uno && x.alcance === 'adicional' && x.mejora_pct !== null ? ` Para él es ${porciento(x.mejora_pct)} menos en todo lo que compra de ese producto, y pide ${r.hoy.descuento_pct ? `${numero(r.pide.puntos_mas)} puntos más` : porciento(r.pide.descuento_pct)}.` : '';
  const le_toca = a.vencido && x.contra_le_toca_mes !== undefined ? (a.vencido.le_toca_pct ? porciento(a.vencido.le_toca_pct) : 'el precio de lista') : null, deja = le_toca && uno && sube ? y.contra_le_toca_mes : null;
  // Con un descuento que ya terminó, quedar igual que hoy no es gratis: se le sigue dando lo que ya no le toca
  const toca = !le_toca || deja < -0.5 ? '' : ` Eso es contra el ${porciento(a.vencido.descuento_pct)} que hoy paga. Contra ${a.vencido.le_toca_pct ? `el ${le_toca}` : le_toca} que le toca, ${que(x.contra_le_toca_mes).replace(contra, '')}.`;
  return `${sube ? `Si cumple, ${que(x.cambio_mes)}. Si no compra más, ${x.alcance === 'al_cumplir' ? 'no le pagas nada' : deja < -0.5 && Math.round(y.cambio_mes) === 0 ? `sigues dejando ir ${monto(-deja)} al mes: hoy paga con ${porciento(a.vencido.descuento_pct)} y ya le toca ${le_toca}` : que(y.cambio_mes)}.` : `Así, ${que(x.cambio_mes)}.`}${toca}${poco}`;
}
/** Por qué no, y qué sí se le puede dar. */
function porQueNo(base, solicitud, a) {
  const v = alternativas(base, solicitud).alternativas, reclamo = v.find((x) => x.clave === 'una_vez'); if (reclamo) return reclamo.que_es;
  if (a.vencido && !a.vencido.cumplio && a.semaforo.color !== 'rojo') return `${a.semaforo.texto} Esa vez no compró lo que prometió. Primero regrésale su precio.`;
  const cabe = v.find((x) => x.clave === 'adicional' && x.aplica) ?? v.find((x) => x.clave === 'descuento_menor' && x.aplica), e = cabe && simula(base, solicitud, cabe.propuesta), d = e?.renglones[0].descuento_pct;
  return e && e.mejora_pct !== null && e.mejora_pct < MEJORA_QUE_SE_NOTA && a.renglones.length === 1 ? `${a.semaforo.texto} Arriba del mínimo solo cabe ${porciento(d)}, y para él sería casi lo mismo que hoy.` : a.semaforo.texto;
}

/** Lo que se contesta a quien pide más días: que lo decide cobranza. No trae propuesta, para que nadie la tome por una oferta. */
const A_COBRANZA = { estado: 'a_cobranza', propuesta: {}, falta: null, porque: LO_DECIDE_COBRANZA };
/** La respuesta que conviene. Es la misma en Solicitudes, en A cambio y al contestar. Si lo que pide pasa la prueba, primero se le ofrece solo en lo adicional, que deja más y no cuesta si no compra; `si_no_acepta` dice que como lo pide también conviene. Si no la pasa, el trato que más deja de los que no pierden ni con lo que suelen cumplir
 *  y que además le mejoran el precio al cliente; si hace falta para no perder, se le pide que recoja o que pague de contado. */
export function sugiere(base, solicitud) {
  if (esDeDias(solicitud)) return A_COBRANZA;
  const a = analiza(base, solicitud), falta = a.cliente.vencido > 0 ? 'que pague lo vencido' : null, si = (propuesta) => ({ estado: falta || Object.keys(propuesta).length ? 'autorizada con condición' : 'autorizada', propuesta, falta, porque: porQueConviene(base, solicitud, { estado: 'autorizada', propuesta }) }), plano = ({ renglones, ...p }) => (renglones && a.renglones.length === 1 ? { descuento_pct: renglones[0].descuento_pct, ...p } : renglones ? { renglones, ...p } : p), no = () => ({ estado: 'rechazada', propuesta: {}, falta: null, porque: porQueNo(base, solicitud, a) });
  if (a.semaforo.color === 'sin_datos') return { estado: 'sin_datos', propuesta: {}, falta: null, porque: 'Falta el costo para saber si conviene.' };      // no es un no: es que no se sabe
  if (a.semaforo.color === 'verde') {
    const x = alternativas(base, solicitud).alternativas.find((y) => y.clave === 'adicional' && y.aplica && y.propuesta), t = x && simula(base, solicitud, x.propuesta), todo = t && simula(base, solicitud, {});
    if (!t || !(t.cambio_mes > todo.cambio_mes) || t.semaforo.color !== 'verde' || (a.renglones.length === 1 && !(t.mejora_pct >= MEJORA_QUE_SE_NOTA))) return si({});
    const s = si(plano(x.propuesta)); return { ...s, si_no_acepta: { propuesta: {}, cambio_mes: todo.cambio_mes }, porque: `${s.porque} Si no lo acepta, como lo pide también ganas: ${monto(todo.cambio_mes)} más al mes, si cumple.` };
  }
  const v = alternativas(base, solicitud).alternativas, hay = (k) => v.find((x) => x.clave === k && x.aplica);
  if (hay('una_vez') || (a.vencido && !a.vencido.cumplio)) return no();
  const pide = [hay('menos_flete') && { n: hay('menos_flete').vale_mes, p: { sin_flete: true } }, hay('pago_rapido') && { n: hay('pago_rapido').vale_mes, p: { plazo: 0 } }].filter(Boolean).sort((x, y) => y.n - x.n).map((x) => x.p);
  const pasa = (p) => { const e = simula(base, solicitud, p); return e.cambio_mes >= 0 && (e.semaforo.color === 'verde' || (a.vencido && e.semaforo.color === 'amarillo')) && (a.renglones.length > 1 || e.mejora_pct >= MEJORA_QUE_SE_NOTA) ? { p, n: e.cambio_mes } : null; };
  const buenas = v.filter((x) => x.aplica && x.propuesta).map((x) => { const l = [x.propuesta, ...pide.map((y) => ({ ...x.propuesta, ...y })), ...(pide.length > 1 ? [{ ...x.propuesta, ...pide[0], ...pide[1] }] : [])]; for (const p of l) { const y = pasa(p); if (y) return { ...y, extras: l.indexOf(p) }; } return null; }).filter(Boolean).sort((x, y) => x.extras - y.extras || y.n - x.n);
  return buenas.length ? si(plano(buenas[0].p)) : no();
}

/** Lo que cuestan al mes los descuentos que no cumplieron y siguen en las facturas: los que faltan por decidir y los que ya arreglaste (regresar el precio u otro trato) y salieron otra vez con todo el descuento.
 *  Si le ofreciste otro trato y no ha contestado, sigue contando. El que ya arreglaste y todavía no compra no cuenta: no se sabe si el precio cambió. */
export function sinCumplirAlMes(base, h) {
  return redondea(suma(h.lista.filter((x) => { const r = x.solicitud.renegociada; return x.estado === 'no_cumplio' && x.sigue?.sigue_puesto && (!r || r.espera_respuesta || (r.accion === 'regresa' && compruebaRegreso(base, x.solicitud, r.dia).regreso === false) || (r.accion === 'otro_trato' && compruebaOtroTrato(base, x.solicitud, r.dia, r.desde_volumen, r.meses).ya_sale === false)); }), (x) => x.sigue.al_mes));
}

/** Qué pasó cuando se dijo que no: lo que compró al mes en los tres meses siguientes contra los tres de antes. */
export function alDecirNo(base) {
  const todas = base.solicitudes.filter((s) => s.decision && !autorizada(s)), lista = todas.map((s) => {
    const mes = base.meses.find((m) => m.inicio <= s.decision.dia && s.decision.dia <= m.fin)?.mes, v = base.pares.get(s.cliente)?.get(s.renglones[0].producto), despues = [1, 2, 3].map((k) => mes + k).filter((m) => m <= base.ultimoCerrado), antes = [1, 2, 3].map((k) => mes - k).filter((m) => m >= base.primerMes), enPesos = s.renglones.length > 1, al = (ms) => suma(ms, (m) => (enPesos ? facturadoDe(base, s, m) : v?.get(m)?.cantidad ?? 0)) / ms.length;
    if (mes === undefined || despues.length < 3 || antes.length < 3 || !(al(antes) >= 0.05)) return null;      // con cifras que se pueden repetir: un decimal si son menos de cien
    const d = (n) => redondea(n, n < 100 ? 1 : 0), x = d(al(antes)), y = d(al(despues)), cambio = redondea((y / x - 1) * 100, 0), u = enPesos ? 'pesos' : base.productos.get(s.renglones[0].producto)?.unidad ?? 'pieza';
    return { id: s.id, unidad: u, cliente: fichaCliente(base, base.clientes.get(s.cliente)), producto: fichaProducto(base, base.productos.get(s.renglones[0].producto)), antes: x, despues: y, cambio_pct: cambio, bajo: cambio <= -20, se_fue: y === 0, texto: `Compraba ${enPesos ? monto(x) : piezas(x, u)} al mes y en los tres meses siguientes compró ${enPesos ? monto(y) : numero(y)}.` };
  }).filter(Boolean), n = lista.length, bajaron = lista.filter((x) => x.bajo).length, fueron = lista.filter((x) => x.se_fue).length, solo = bajaron - fueron, letra = (k) => mesesEnLetra(k).split(' ')[0].replace(/^un$/, 'uno'), mas = lista.some((x) => x.cambio_pct === -20) ? '20% o más' : 'más de 20%';
  // Las que todavía no tienen con qué compararse se dicen: si no, 9 parecen todas y el filtro enseña 13
  const veces = todas.length, faltan = n < veces, de = (cuales) => `Dijiste que no ${numero(veces)} veces. En ${cuales}, con tres meses antes y tres después,`;
  return { veces, casos: n, bajaron, se_fueron: fueron, lista, texto: !n ? 'Todavía no hay solicitudes rechazadas con tres meses de ventas después.' : n === 1 ? `${faltan ? de('la única que ya se puede comparar') : 'La vez que dijiste que no,'} el cliente ${fueron ? 'dejó de comprar ese producto' : bajaron ? 'bajó su compra 20% o más' : 'no bajó su compra ni 20%'}.` : `${faltan ? de(`las ${numero(n)} que ya se pueden comparar`) : `De ${numero(n)} veces que dijiste que no,`} ${!bajaron ? `nadie bajó su compra ${mas}` : `${fueron ? `${letra(fueron)} ${fueron === 1 ? 'dejó' : 'dejaron'} de comprar ese producto` : 'nadie dejó de comprar'}${solo ? ` y ${letra(solo)} ${solo === 1 ? 'bajó' : 'bajaron'} su compra ${mas}` : ''}`}.${bajaron < n / 2 ? ' Tómalo con cuidado: casi siempre dices que no cuando ves poco riesgo de que se vaya.' : ''}` };
}

/** Los volúmenes que vale la pena ver en una solicitud, cada uno con lo que cambia contra hoy. propuesta: la que está en pantalla. */
export function volumenes(base, solicitud, propuesta = {}) {
  if (solicitud.renglones.length > 1) return [];
  const a = analiza(base, solicitud), r = a.renglones[0], u = r.producto.unidad, hoy = r.hoy.volumen, promete = r.pide.volumen, salida = [], esPlazo = a.tipo === 'plazo', meses = propuesta.meses ?? a.meses;
  const alCumplir = propuesta.alcance === 'al_cumplir';
  // Con el descuento al final, quien no llega a lo que prometió se queda con su precio de siempre
  const pon = (clave, nombre, volumen, nota, mas = {}) => { const sin_pagar = alCumplir && volumen < promete, e = simula(base, solicitud, { ...propuesta, volumen, ...(sin_pagar && { alcance: 'todo', renglones: undefined, descuento_pct: r.hoy.descuento_pct }) }); salida.push({ sin_pagar, clave, nombre, nota, volumen, texto: piezas(volumen, u), cambio_mes: e.cambio_mes, cambio_vigencia: e.cambio_vigencia, contribucion_mes: e.contribucion_mes, cuenta: e.cuenta_del_cambio, ...mas }); };
  pon('hoy', r.hoy.temporada ? 'Si compra lo del año pasado' : 'Si compra lo mismo', hoy, r.hoy.temporada ? 'Lo que compró al mes en esos mismos meses del año pasado.' : 'Lo que compró al mes en los últimos seis meses.');
  if (promete > hoy) {
    const c = comoCumplen(base); if (c.alcanza && c.pct > 0 && c.pct < 100) pon('como_suelen', 'Como suelen cumplir', Math.round(hoy + ((promete - hoy) * c.pct) / 100), c.texto);
    pon('promete', 'Si cumple', promete, `Lo que promete comprar al mes por ${mesesEnLetra(meses)}.`);
  }
  const igual = simula(base, solicitud, propuesta).para_quedar_igual;
  // al_volumen: lo mismo con el volumen ya redondeado hacia arriba, que es el que se enseña
  if (!alCumplir && igual?.hay && igual.volumen > hoy) salida.push({ clave: 'igual', nombre: 'Para quedar igual', nota: igual.texto, volumen: igual.volumen, texto: piezas(igual.volumen, u), cambio_mes: 0, cambio_vigencia: 0, contribucion_mes: null, cuenta: igual.cuenta, al_volumen: hoy > 0 ? { cambio_mes: simula(base, solicitud, { ...propuesta, volumen: igual.volumen }).cambio_mes, mas_pct: redondea((igual.volumen / hoy - 1) * 100, 1), veces: redondea(igual.volumen / hoy, 1) } : null });
  return salida.sort((x, y) => x.volumen - y.volumen);
}

/** Lo que cambia contra hoy si se dice que sí a todas: si todos compran lo que prometen y si nadie compra más. Las de más días para pagar no entran, porque esas las decide cobranza. */
export function siDicesQueSi(base) {
  const todas = bandeja(base).lista.filter((x) => x.tipo !== 'plazo'), lista = todas.filter((x) => x.casos), arma = (k, titulo) => { const v = lista.map((x) => renglon(x.cliente.nombre, `${mesesEnLetra(x.meses)} a ${monto(x.casos[k].cambio_mes)} al mes`, x.casos[k].cambio_vigencia)), t = redondea(suma(v, (x) => x.valor)); return { total: t, cuenta: cuenta(titulo, v, { concepto: 'En toda su vigencia', valor: t, unidad: 'pesos' }, true) }; };
  const n = lista.length, uno = n === 1, prometen = lista.some((x) => x.renglones.some((r) => r.pide.volumen > r.hoy.volumen)), cumplen = arma('cumple', !prometen ? 'Si dices que sí' : uno ? 'Si compra lo que promete' : 'Si todos compran lo que prometen'), igual = arma('no_sube', uno ? 'Si no compra más' : 'Si nadie compra más');
  const f = (x) => (Math.round(x) === 0 ? 'quedas igual' : x < 0 ? `dejas de ganar ${monto(-x)}` : `ganas ${monto(x)} más`), letra = (k) => mesesEnLetra(k).split(' ')[0].replace(/^un$/, 'uno'), dura = [...new Set(lista.map((x) => x.meses))].sort((a, b) => a - b), a = dura[0], z = dura.at(-1);
  // En cuánto tiempo: cada trato dura lo suyo, y la suma no es de un mes
  const en = dura.length < 2 ? `en ${mesesEnLetra(z)}` : z - a === 1 ? `en los ${letra(a)} o ${mesesEnLetra(z)} que dura cada trato` : `en lo que dura cada trato, de ${letra(a)} a ${mesesEnLetra(z)}`, si = uno ? 'Si le dices que sí' : `Si dices que sí a las ${letra(n)}`, sin = todas.length - n;
  return { solicitudes: n, prometen, si_cumplen: cumplen, si_no_suben: igual, texto: !n ? '' : `${prometen ? `${si} y ${uno ? 'compra lo que promete' : 'compran lo que prometen'}, ${f(cumplen.total)} ${en}. Si no compra${uno ? '' : 'n'} más que hoy, ${f(igual.total)}.` : `${si}, ${f(igual.total)} ${en}.`}${sin ? ` Falta el costo de ${sin === 1 ? 'una' : letra(sin)}, que no está en esta cuenta.` : ''}` };
}

/** A quién más le tendrías que dar lo mismo: los clientes que compran ese producto y qué pagan. */
export function precedente(base, solicitud) {
  if (solicitud.renglones.length > 1 || (solicitud.tipo ?? 'precio') === 'plazo' || base.primerMes === null) return null;
  const a = analiza(base, solicitud), r = a.renglones[0], x = preciosDeProducto(base, r.producto.id), otros = x.puntos.filter((p) => p.cliente.id !== solicitud.cliente), igual = otros.filter((p) => p.al_mes >= r.hoy.volumen), arriba = igual.filter((p) => p.precio > r.pide.precio), costaria = redondea(suma(arriba, (p) => redondea(p.al_mes * redondea(p.precio - r.pide.precio)))), centro = igual.length ? redondea(mediana(igual.map((p) => p.precio))) : null;
  // Si ya hoy paga menos que quienes compran igual o más, bajarle más agranda la diferencia
  const pm = quienPagaMenos(base).lista.find((q) => q.cliente.id === solicitud.cliente && q.producto.id === r.producto.id);
  return { paga_menos: pm ? { precio: pm.precio, precio_de_los_otros: pm.precio_de_los_otros, grupo: pm.grupo, firme: pm.grupo === 'firme', texto: `Ya paga menos que otros que compran lo mismo o más: ${pesos(pm.precio)} contra ${pesos(pm.precio_de_los_otros)}.` } : null, clientes: otros.length, parecidos: igual.length, pagan_mas: arriba.length, mediana: centro, costaria_mes: costaria,
    texto: !otros.length ? 'Nadie más compra este producto.' : !igual.length ? (otros.length === 1 ? 'Lo compra otro cliente, y compra menos que él.' : `Lo compran otros ${numero(otros.length)} clientes, y todos compran menos que él.`) : `${igual.length === 1 ? 'Otro cliente compra' : `Otros ${numero(igual.length)} clientes compran`} lo mismo o más y ${igual.length === 1 ? `paga ${pesos(centro)}` : igual.length === 2 ? `pagan ${pesos(centro)} en promedio` : igual.length > 10 ? `la mitad paga ${pesos(centro)} o más` : `${mesesEnLetra(igual.filter((p) => p.precio >= centro).length).split(' ')[0]} pagan ${pesos(centro)} o más`}.${costaria ? ` Si ${arriba.length === 1 ? 'te pide' : 'te piden'} el mismo precio, dejas de ganar ${monto(costaria)} al mes.` : ''}`,
    cuenta: costaria ? cuenta('Si te piden el mismo precio', arriba.map((p) => renglon(p.cliente.nombre, `${numero(p.al_mes)} × (${pesos(p.precio)} − ${pesos(r.pide.precio)})`, redondea(p.al_mes * redondea(p.precio - r.pide.precio)))), { concepto: 'Al mes', valor: costaria, unidad: 'pesos' }, true) : null };
}

// ------------------------------------------------------------------------------------------------ los que hay que ver
/** Los descuentos en curso que piden una llamada: van atrasados o terminan este mes o el que sigue. */
export function porVer(base) {
  const lista = historial(base).lista.filter((x) => x.estado === 'en_curso').map((x) => ({ ...x, atrasado: x.ritmo?.va === 'atrasado', termina_pronto: x.vigencia.hasta <= base.mesHoy + 1 })).filter((x) => x.atrasado || x.termina_pronto).sort((a, b) => b.atrasado - a.atrasado || a.vigencia.hasta - b.vigencia.hasta || b.costo - a.costo);
  return { total: lista.length, atrasados: lista.filter((x) => x.atrasado).length, lista };
}

/** Cómo le ha ido a cada vendedor con los descuentos que consiguió. */
export function porVendedor(base) {
  const g = new Map(); for (const x of historial(base).lista) { if (!g.has(x.vendedor.id)) g.set(x.vendedor.id, []); g.get(x.vendedor.id).push(x); }
  const con = (v, e) => v.filter((x) => x.estado === e);
  return [...g.values()].map((v) => { const si = con(v, 'cumplio'), no = con(v, 'no_cumplio'), n = si.length + no.length, c = comoCumplen(base, { vendedor: v[0].vendedor.id }), costo = redondea(suma(no, (x) => x.costo)); return { vendedor: v[0].vendedor, solicitudes: v.length, revisados: n, cumplieron: si.length, no_cumplieron: no.length, en_curso: con(v, 'en_curso').length, rechazadas: con(v, 'rechazada').length, costo_de_los_que_no_cumplieron: costo, de_cada_100: c.pct, alcanza: c.alcanza, ids: v.map((x) => x.id), texto: !n ? 'Todavía no termina ninguno.' : `${n === 1 ? `El único que ha terminado ${no.length ? 'no cumplió' : 'cumplió'}` : !no.length ? `Los ${numero(n)} cumplieron` : no.length === n ? `Ninguno de los ${numero(n)} cumplió` : `${numero(no.length)} de ${numero(n)} no ${no.length === 1 ? 'cumplió' : 'cumplieron'}`}. ${c.alcanza ? `De cada $100 adicionales que prometieron, compraron ${pesos(Math.max(0, c.pct))}.` : `${n === 1 ? 'Es' : 'Son'} muy poco${n === 1 ? '' : 's'} para calificar a alguien.`}` }; })
    .sort((a, b) => b.costo_de_los_que_no_cumplieron - a.costo_de_los_que_no_cumplieron || b.revisados - a.revisados);
}

/** ¿De veras regresó? Después de que se pidió quitar un descuento vencido, compara lo facturado contra el precio de antes. dia: cuándo se pidió. */
export function compruebaRegreso(base, solicitud, dia) {
  const desde = base.meses.find((m) => m.inicio <= dia && dia <= m.fin)?.mes + 1, x = cumplimiento(base, solicitud), nada = { regreso: null, desde, texto: base.mesHoy < desde ? 'El precio de antes entra en vigor el mes que viene. Con la primera factura podrás confirmar si se aplicó.' : 'Todavía no vuelve a comprar desde el cambio. Con su próxima factura podrás confirmar si ya sale con el precio correcto.' };
  if (!x.descuentos) return nada;
  // Si al pedirlo su precio de antes quedaba abajo del mínimo, lo que se pidió fue subirlo al mínimo. Después puede subir la lista y ya no quedar abajo
  if (x.descuentos.length === 1 && solicitud.decision?.regresa_a_pct === undefined) { const [q] = x.descuentos, r = base.productos.get(q.producto), l = valorEn(r?.lista, desde - 1), m = valorEn(r?.minimo, desde - 1); if (l !== null && m !== null && precioCon(l, q.antes_pct) < m) nada.al_minimo_al_pedir = true; }
  // Lo que le toca es lo mismo que en «sigue»: el descuento al que regresa, que casi siempre es el que tenía antes. pediste: ese precio con la lista del día en que se pidió
  const ve = x.descuentos.map(({ producto, antes_pct: el_de_antes }) => {
    const antes_pct = solicitud.decision?.regresa_a_pct ?? el_de_antes;
    const p = base.productos.get(producto), porMes = base.pares.get(solicitud.cliente)?.get(producto), v = porMes ? [...porMes].filter(([m, y]) => m >= desde && y.cantidad > 0).sort((i, j) => i[0] - j[0]) : [], ultimo = v.at(-1); if (!ultimo) return null;
    // Contra la lista que trae cada venta, como en el historial: puede cambiar a media quincena
    const enLista = (y) => redondea(y.lista / 100 / y.cantidad), [mes, y] = ultimo, precio = redondea(y.facturado / 100 / y.cantidad), alMinimo = (m, x) => (solicitud.decision?.regresa_a_pct === undefined ? Math.max(x, valorEn(p.minimo, m) ?? 0) : x), debe = alMinimo(mes, precioCon(enLista(y), antes_pct));
    return { producto, nombre: p.nombre, unidad: p.unidad ?? 'pieza', mes, precio, deberia: debe, pediste: alMinimo(desde - 1, precioCon(valorEn(p.lista, desde - 1) ?? enLista(y), antes_pct)), lista_alza_pct: redondea((enLista(y) / (valorEn(p.lista, desde - 1) || enLista(y)) - 1) * 100, 1), lista_alza_mes: Array.isArray(p.lista) ? p.lista.filter((z) => z.desde >= desde && z.desde <= mes).at(-1)?.desde ?? null : null, regreso: precio >= debe - Math.max(0.011, 0.002 * debe), falta: redondea(suma(v, ([, z]) => Math.max(0, redondea(z.cantidad * precioCon(enLista(z), antes_pct) - z.facturado / 100)))) };
  }).filter(Boolean);
  if (!ve.length) return nada;
  const mal = ve.filter((y) => !y.regreso), y = mal[0] ?? ve[0], si = !mal.length, falta = si ? 0 : redondea(suma(mal, (z) => z.falta)), uno = x.descuentos.length === 1, u = y.unidad;
  return { ...nada, regreso: si, desde, mes: Math.max(...ve.map((z) => z.mes)), precio: y.precio, deberia: y.deberia, pediste: y.pediste, lista_alza_pct: y.lista_alza_pct, lista_alza_mes: y.lista_alza_mes, mes: y.mes, ha_costado: falta, productos: ve,
    texto: uno ? (si ? `El precio ya regresó: la última factura salió a ${pesos(y.precio)} por ${u}.` : `Pediste regresarlo y se le sigue facturando a ${pesos(y.precio)} por ${u}. ${y.lista_alza_pct > 0 ? `Con el alza de ${porciento(y.lista_alza_pct)} en la lista ya le tocan` : 'Le tocan'} ${pesos(y.deberia)}. Desde entonces te ha costado ${monto(falta)}.`)
      : si ? `Los precios ya regresaron en ${ve.length === 1 ? 'el producto' : `los ${numero(ve.length)} productos`} que ha comprado desde entonces.` : `Pediste regresarlos y ${mal.length === 1 ? `${minuscula(mal[0].nombre)} se le sigue facturando a ${pesos(y.precio)} por ${u}, no a ${pesos(y.deberia)}` : `en ${numero(mal.length)} de ${numero(x.descuentos.length)} productos se le sigue facturando con el descuento`}. Desde entonces te ha costado ${monto(falta)}.` };
}

// ------------------------------------------------------------------------------------------------ las fichas
/** Un producto: qué paga cada cliente, cuánto compra y su elasticidad. Seis meses cerrados, sin mostradores. */
export function preciosDeProducto(base, producto) {
  const p = base.productos.get(producto), lista = valorEn(p?.lista, base.mesHoy), minimo = valorEn(p?.minimo, base.mesHoy), [a, b] = base.primerMes === null ? [0, -1] : ventana(base, base.ultimoCerrado, MESES_DE_VOLUMEN), n = b - a + 1;
  const rs = n > 0 ? renglonesDe(base, a, b).filter((r) => r.producto === producto && !r.mostrador && r.cantidad > 0 && r.lista > 0) : [], menos = new Map(quienPagaMenos(base).lista.filter((x) => x.producto.id === producto).map((x) => [x.cliente.id, x]));
  const puntos = rs.map((r) => { const pct = redondea(((r.facturado - r.bonificacion - r.notasPrecio) / r.lista) * 100), t = total([r]), c = menos.get(r.cliente); return { cliente: fichaCliente(base, base.clientes.get(r.cliente)), al_mes: redondea(r.cantidad / n, r.cantidad / n >= 1 ? 0 : 2), paga_pct: pct, precio: lista === null ? redondea(t.facturado / r.cantidad) : redondea((lista * pct) / 100), facturado: t.facturado, queda: t.contribucion, paga_menos: !!c, en_juego: c?.en_juego ?? 0, comparados: c?.comparados ?? null, texto: c?.texto ?? null }; }).sort((x, y) => y.al_mes - x.al_mes || y.paga_pct - x.paga_pct);
  const [c, d] = base.primerMes === null ? [0, -1] : ventana(base, base.ultimoCerrado, MESES_DE_HISTORIA), anio = d >= c ? total(renglonesDe(base, c, d).filter((r) => r.producto === producto)) : null;
  return { producto: fichaProducto(base, p ?? { id: producto, nombre: String(producto) }), lista, minimo, minimo_pct: lista && minimo !== null ? redondea((minimo / lista) * 100) : null, meses: Math.max(0, n), puntos, pagan_menos: menos.size, en_juego: redondea(suma([...menos.values()], (x) => x.en_juego)), anio, meses_del_anio: Math.max(0, d - c + 1), elasticidad: elasticidadDe(base, { producto }), historia_de_lista: Array.isArray(p?.lista) ? p.lista : lista === null ? [] : [{ desde: a, valor: lista }] };
}

/** A cómo se le factura hoy un producto a un cliente: su última compra, llevada a la lista de hoy. vigente es lo que le toca; si no es lo mismo, distinto es verdadero. */
export function loQuePagaHoy(base, cliente, producto) {
  const v = precioVigente(base, { cliente, producto }), compras = [...(base.pares.get(cliente)?.get(producto) ?? [])].filter(([, y]) => y.cantidad > 0 && y.lista > 0).sort((i, j) => i[0] - j[0]).at(-1)?.[1], lis = valorEn(base.productos.get(producto)?.lista, base.mesHoy), pct = compras ? redondea((1 - compras.facturado / compras.lista) * 100, 1) : v.descuento_pct, factura = compras && lis ? redondea((lis * compras.facturado) / compras.lista) : v.precio;
  return { vigente: v, factura, pct, distinto: Math.abs(factura - v.precio) > Math.max(0.011, 0.002 * v.precio) };
}

/** Un cliente: lo que compra, a qué precio, lo que deja y lo que ha pedido. Doce meses cerrados. */
export function fichaDeCliente(base, id) {
  const cl = base.clientes.get(id); if (!cl) return null;
  const [a, b] = base.primerMes === null ? [0, -1] : ventana(base, base.ultimoCerrado, MESES_DE_HISTORIA), n = Math.max(0, b - a + 1), rs = n ? renglonesDe(base, a, b).filter((r) => r.cliente === id && r.producto !== null) : [], t = rs.length ? total(rs) : null, menos = quienPagaMenos(base).lista.filter((x) => x.cliente.id === id), no = loQueNoDeja(base).clientes.find((x) => x.cliente.id === id) ?? null;
  const productos = rs.map((r) => { const x = total([r]), { vigente: v, factura, pct, distinto } = loQuePagaHoy(base, id, r.producto), caso = menos.find((y) => y.producto.id === r.producto);
    return { producto: fichaProducto(base, base.productos.get(r.producto)), precio: factura, descuento_pct: distinto ? pct : v.descuento_pct, le_toca: distinto ? { precio: v.precio, descuento_pct: v.descuento_pct } : null, origen: v.origen, aviso: v.aviso, minimo: v.minimo, abajo_del_minimo: v.minimo !== null && v.minimo !== undefined && redondea(factura * 100, 0) < redondea(v.minimo * 100, 0), al_mes: volumenDeHoy(base, id, r.producto).promedio, facturado: x.facturado, queda: x.contribucion, sin_costo: x.falta_todo_el_costo, deja_pct: pctDe(x.contribucion, x.facturado), paga_menos: caso ? { en_juego: caso.en_juego, texto: caso.texto, precio: caso.precio } : null }; }).sort((x, y) => y.facturado - x.facturado);
  const pedidas = base.solicitudes.filter((s) => s.cliente === id).sort((x, y) => y.dia - x.dia);
  return { cliente: fichaCliente(base, cl), meses: n, total: t, de_cada_100: t ? deCada100(t) : null, no_deja: no, productos, paga_menos: { casos: menos.length, en_juego: redondea(suma(menos, (x) => x.en_juego)) }, pendientes: pedidas.filter((s) => !s.decision).map((s) => s.id), descuentos: pedidas.filter((s) => s.decision).map((s) => cumplimiento(base, s)),
    texto: !t ? 'No ha comprado en el último año.' : t.falta_todo_el_costo ? `En ${mesesEnLetra(n)} le facturaste ${monto(t.facturado)}, antes de notas de crédito. Falta el costo de lo que compra para saber cuánto te deja.` : t.contribucion < 0 ? `En ${mesesEnLetra(n)} le facturaste ${monto(t.facturado)}, antes de notas de crédito, y perdiste ${monto(-t.contribucion)}.` : `En ${mesesEnLetra(n)} le facturaste ${monto(t.facturado)}, antes de notas de crédito, y te dejó ${monto(t.contribucion)}.` };
}

/** ¿Y si le subo el precio a este cliente? Lo que se espera que deje de comprar, con su rango. Parte del precio que paga hoy, el mismo de siSuboElPrecio, que dice cuánto se aguanta perder. */
export function siLeSubo(base, { cliente, producto, alza_pct }) {
  const q = siSuboElPrecio(base, { cliente, producto, alza_pct }), e = elasticidadDe(base, { producto }), hoy = q.volumen_hoy, u = base.productos.get(producto)?.unidad ?? 'pieza', pct = (precio) => redondea((1 - precio / q.hoy.lista) * 100, 6), d = pct(q.precio_hoy);
  const comun = { elasticidad: e, precio_hoy: q.precio_hoy, precio_nuevo: q.precio_nuevo, volumen_hoy: hoy }, s = { id: null, dia: base.hoy, cliente, tipo: 'precio', meses: 1, renglones: [{ producto, descuento_actual_pct: d, descuento_pedido_pct: d }], decision: null };
  if (e.valor === null || !(hoy > 0) || q.contribucion_hoy === null) return { ...comun, se_espera: null, rango: null, peor: null, mejor: null, veredicto: 'no_se_sabe', texto: 'No se puede estimar cuánto dejaría de comprar.', cuenta: null };
  if (hoy < PIEZAS_PARA_ESTIMAR) return { ...comun, se_espera: null, rango: null, peor: null, mejor: null, veredicto: 'no_se_sabe', texto: `Compra ${hoy < 1 ? 'menos de una' : piezas(hoy, u)} al mes. Son muy pocas para estimar cuánto dejaría de comprar.`, cuenta: null };
  const en = (el) => { const cambia = cambioDeVolumen(el, alza_pct), volumen = Math.max(0, redondea(hoy * (1 + cambia / 100), hoy < 100 ? 1 : 0)), y = simula(base, s, { descuento_pct: pct(q.precio_nuevo), volumen }); return { dato: { volumen, pierde_pct: redondea(-cambia, 1), cambio_mes: y.cambio_mes }, y }; };
  const x = en(e.valor), lados = [en(e.de), en(e.a)].map((k) => k.dato).sort((p, z) => p.volumen - z.volumen), cambios = [x.dato, ...lados].map((k) => k.cambio_mes), peor = Math.min(...cambios), mejor = Math.max(...cambios);
  return { ...comun, se_espera: x.dato, rango: lados, peor, mejor, veredicto: peor > 0 ? 'conviene' : mejor <= 0 ? 'no_conviene' : 'depende', texto: `Se espera que pase de ${numero(hoy)} a ${piezas(x.dato.volumen, u)} al mes. ${x.dato.cambio_mes >= 0 ? `Ganas ${monto(x.dato.cambio_mes)} más` : `Dejas de ganar ${monto(-x.dato.cambio_mes)}`} al mes.`,
    cuenta: cuenta(`Lo que cambia al mes si subes ${porciento(alza_pct)}`, [...x.y.cuenta.renglones, x.y.cuenta_del_cambio.renglones[1]], x.y.cuenta_del_cambio.total, true) };
}

/** El precio con el que ya no queda nada, por unidad, con los cargos y los días de pago de esa solicitud. */
export function precioEnCero(renglonAnalizado, tasa) {
  const c = renglonAnalizado.pide.cascada; if (c.costo === null || !(c.precio > 0)) return null;
  const k = 1 - (c.bonificacion + c.notas) / c.precio - (tasa * renglonAnalizado.pide.plazo) / 36000;
  return k > 0 ? redondea((c.costo + c.flete) / k) : null;
}

// ------------------------------------------------------------------------------------------------ descuento parejo y quién lo firma
/** Quién puede autorizar un precio. El vendedor llega hasta una parte del camino entre la lista y el mínimo; de ahí al mínimo firma quien dirige ventas; abajo del mínimo, la dirección general, por escrito.
 *  parte_del_vendedor: 0.5 es la mitad. vendedor_pct: si la regla es «hasta 10% de descuento», 10. Un producto puede traer su propio tope, en vendedor_hasta, y ese manda. Sin mínimo y sin tope propio, todo lo ve quien dirige ventas.
 *  Si el tope que se le puso llega al mínimo o lo pasa, en ese producto pregunta cualquier rebaja: decirle hasta dónde llega sería enseñarle el mínimo. Es la única regla: la usan la app de quien dirige, la del vendedor y su hoja. */
export function quienAutoriza(base, { producto, precio, parte_del_vendedor = 0.5, vendedor_pct = null }) {
  const p = base.productos.get(producto), lista = valorEn(p?.lista, base.mesHoy), minimo = valorEn(p?.minimo, base.mesHoy), suyo = p?.vendedor_hasta ?? null;
  if (lista === null || (minimo === null && suyo === null) || (minimo !== null && !(lista > minimo))) return { quien: 'ventas', vendedor_hasta: null, minimo, lista, vendedor_hasta_pct: null, minimo_pct: null, texto: lista === null ? 'No tiene precio de lista, así que lo decides tú.' : minimo === null ? 'No tiene precio mínimo, así que lo decides tú.' : 'Su mínimo no es menor que la lista, así que lo decides tú.' };
  const tope = suyo ?? (vendedor_pct === null ? null : precioCon(lista, vendedor_pct)), pregunta = tope !== null && minimo !== null && tope <= minimo + 0.004, hasta = pregunta ? lista : tope ?? redondea(lista - (lista - minimo) * parte_del_vendedor), quien = precio >= hasta - 0.004 ? 'vendedor' : minimo === null || precio >= minimo - 0.004 ? 'ventas' : 'direccion', pct = (x) => (x === null ? null : redondea((1 - x / lista) * 100, 1));
  return { quien, lista, minimo, vendedor_hasta: hasta, vendedor_hasta_pct: pct(hasta), minimo_pct: pct(minimo),
    texto: quien === 'vendedor' ? `Tu vendedor lo puede autorizar solo: llega hasta ${pesos(hasta)}.` : quien === 'ventas' ? `Lo autorizas tú. ${pregunta ? 'En este producto tu vendedor te pregunta cualquier rebaja.' : `Tu vendedor llega hasta ${pesos(hasta)}.`}` : `Lo tiene que firmar la dirección general, por escrito y con fecha de término: queda abajo de tu mínimo de ${pesos(minimo)}.` };
}

/** ¿Hace falta la firma de la dirección general? Cuando un precio queda abajo del mínimo y es más bajo que el que ya paga. */
export const pideFirma = (base, solicitud, propuesta = {}) => base.firma_aparte !== false && (solicitud.tipo ?? 'precio') !== 'plazo' && analiza(base, solicitud).renglones.some((r, i) => { const x = simula(base, solicitud, propuesta).renglones[i]; return x.abajo_del_minimo && x.precio < r.hoy.precio; });

// ------------------------------------------------------------------------------------------------ comparar opciones y volver a ofrecer
/** Lo que cambia al mes contra hoy si el cliente no compra más de lo que ya compra. Con el descuento al final, si no llega no se le devuelve nada. */
export function siNoCompraMas(base, solicitud, propuesta = {}) {
  const extras = { ...((propuesta.plazo ?? null) !== null && { plazo: propuesta.plazo }), ...(propuesta.sin_flete && { sin_flete: true }) }, alFinal = propuesta.alcance === 'al_cumplir'; if (alFinal && !Object.keys(extras).length) return 0;
  const de = (y) => (alFinal ? { descuento_pct: y.hoy.descuento_pct } : propuesta.renglones?.find((z) => z.producto === y.producto.id));
  return simula(base, solicitud, { ...(alFinal ? extras : propuesta), renglones: analiza(base, solicitud).renglones.map((y) => ({ ...de(y), producto: y.producto.id, volumen: y.hoy.volumen })) }).cambio_mes;
}
/** Por qué no se recomienda una opción que sí deja más al mes. Son las mismas reglas de sugiere(), en el mismo orden. Nulo si las pasa todas. */
export function porQueNoSeRecomienda(base, solicitud, propuesta = {}) {
  const a = analiza(base, solicitud), e = simula(base, solicitud, propuesta), c = e.semaforo.motivos[0]?.clave, pasa = e.semaforo.color === 'verde' || (a.vencido && e.semaforo.color === 'amarillo'), dice = (clave, texto) => ({ clave, texto });
  if (alternativas(base, solicitud).alternativas.some((x) => x.clave === 'una_vez')) return dice('en_aclaracion', 'Primero resuelve su factura en aclaración');
  if (a.vencido && !a.vencido.cumplio) return dice('no_cumplio', 'La vez pasada no compró lo que prometió');
  if (e.semaforo.color === 'rojo') { const sin = a.renglones.filter((r, i) => e.renglones[i].contribucion_unidad <= 0); return dice(c, c === 'abajo_del_minimo' ? 'Queda abajo del mínimo' : a.renglones.length === 1 ? `Con ese precio no ganas nada por ${sin[0].producto.unidad}` : `Con esos precios no ganas nada en ${losProductos(sin.map((r) => minuscula(r.producto.nombre)))}`); }
  if (e.cambio_mes < 0) return dice('baja', 'Ganas menos que hoy');
  if (a.tipo !== 'plazo' && a.renglones.length === 1 && e.mejora_pct < MEJORA_QUE_SE_NOTA) return dice('casi_igual', `Para él es casi igual que hoy: ${porciento(e.mejora_pct)} menos`);
  return pasa ? null : dice(c, c === 'solo_si_cumple' ? 'Solo te conviene si cumple todo' : 'Ganas menos que hoy');
}
/** Lo que cambia al mes con los días en que de verdad paga, y no con los que tiene. Si paga a tiempo es lo mismo que simula(). */
export function conSusDias(base, solicitud, propuesta = {}) {
  const cl = base.clientes.get(solicitud.cliente), tarde = (solicitud.tipo ?? 'precio') !== 'plazo' && cl?.paga_a > diasDeCredito(cl, solicitud);
  return simula(base, tarde ? { ...solicitud, plazo_actual: cl.paga_a, plazo_pedido: null } : solicitud, propuesta).cambio_mes;
}
/** Qué contestarle a quien no aceptó lo que se le ofreció: un trato que para él sea mejor que ese y que a ti también te deje. Si no hay, se queda como está. Sin nada rechazado es lo mismo que sugiere(). */
export function sugiereOtraVez(base, solicitud) {
  if (esDeDias(solicitud)) return A_COBRANZA;
  const sug = sugiere(base, solicitud), no = solicitud.no_acepto; if (!no || sug.estado === 'sin_datos') return sug;
  const a = analiza(base, solicitud), falta = a.cliente.vencido > 0 ? 'que pague lo vencido' : null, antes = no.propuesta ?? {}, uno = a.renglones.length === 1;
  // Lo que ve el cliente: cuánto baja su compra. A igual precio, es mejor el que le pide menos cosas
  const le_da = (p) => simula(base, solicitud, p).mejora_pct, le_pide = (p) => (!!p.sin_flete) + ((p.plazo ?? null) !== null) + (!!p.otra_linea) + (p.alcance === 'al_cumplir'), mejor = (p) => le_da(p) > le_da(antes) + 0.04 || (Math.abs(le_da(p) - le_da(antes)) <= 0.04 && le_pide(p) < le_pide(antes));
  if (sug.estado !== 'rechazada' && mejor(sug.propuesta)) return sug;
  const plano = ({ renglones, ...p }) => (renglones && uno ? { descuento_pct: renglones[0].descuento_pct, ...p } : renglones ? { renglones, ...p } : p);
  const otras = [sug.si_no_acepta?.propuesta, ...alternativas(base, solicitud).alternativas.filter((x) => x.aplica && x.propuesta).map((x) => plano(x.propuesta)).sort((x, y) => simula(base, solicitud, y).cambio_mes - simula(base, solicitud, x).cambio_mes)].filter((p) => p && mejor(p) && !porQueNoSeRecomienda(base, solicitud, p) && conSusDias(base, solicitud, p) > 0), p = otras[0];
  if (p) return { estado: falta || Object.keys(p).length ? 'autorizada con condición' : 'autorizada', propuesta: p, falta, porque: porQueConviene(base, solicitud, { estado: 'autorizada', propuesta: p }), otra_vez: true };
  const pide = a.si_en_todo.cambio_mes; return { estado: 'rechazada', propuesta: {}, falta: null, porque: `No hay un trato mejor para él con el que tú también ganes.${pide < -0.5 ? ` Como lo pide, dejas de ganar ${monto(-pide)} al mes${a.renglones.some((r) => r.pide.volumen > r.hoy.volumen) ? ', aunque cumpla' : ''}.` : ''}`, otra_vez: true };
}

// ------------------------------------------------------------------------------------------------ lo que juntan las pantallas de Margen
/** El último descuento de un cliente en un producto, si ya terminó y se le sigue cobrando igual, con el precio al que regresa: el mismo que propone el Historial. h: lo que da historial(base).
 *  decidio: lo que la persona ya resolvió sobre ese precio. Nulo si no tiene un descuento así. */
export function porRegresar(base, h, cliente, producto) {
  const x = h.lista.filter((y) => y.solicitud.cliente === cliente && (y.solicitud.tipo ?? 'precio') !== 'plazo' && autorizada(y.solicitud) && y.solicitud.renglones.some((r) => r.producto === producto)).sort((a, b) => b.solicitud.dia - a.solicitud.dia)[0];
  const p = x?.sigue?.sigue_puesto && !x.sin_termino ? x.sigue.por_producto.find((y) => y.producto === producto) : null;
  return p ? { id: x.id, estado: x.estado, paga: p.paga, regresa: p.regresa, al_minimo: !!p.al_minimo, decidio: x.solicitud.renegociada?.accion ?? null } : null;
}
/** Por qué un mes te dejó más o menos pesos que otro: una parte es lo que cambió la venta a precio de lista y otra lo que te queda de cada $100. Las dos suman la diferencia. ahora y antes: el total de margenDelMes. */
export function porQueQuedo(ahora, antes) {
  if (!(ahora?.lista > 0) || !(antes?.lista > 0)) return null;
  const dif = redondea(ahora.contribucion - antes.contribucion), lista = redondea(ahora.lista - antes.lista), por_venta = redondea((lista * antes.contribucion) / antes.lista);
  return { dif, lista, por_venta, por_cada_100: redondea(dif - por_venta) };
}
/** El plan de alzas puesto en meses: qué familias suben en cada uno, lo que agregan al año y lo que se lleva junto. El último llega al total del plan. */
export function calendarioDelPlan(base, plan, cada = 3) {
  let lleva = 0; return plan.tandas.map((familias, i) => { const ganas = redondea(suma(familias, (x) => x.cambio)); lleva = redondea(lleva + ganas); return { mes: base.mesHoy + i * cada, dentro_de: i * cada, familias, ganas, lleva }; });
}

// ------------------------------------------------------------------------------------------------ otro trato para quien no cumplió
/** El mismo descuento, pero solo en lo que pase de lo que ya compraba antes. Recuperas la diferencia de precio en lo de antes y el cliente conserva el motivo para seguir comprando más.
 *  ya_compraba y volumen son piezas al mes; paga es el precio con descuento y regresa, el de antes. Nulo si ya no compra más que antes: ahí toca regresar el precio. */
export function otroTrato({ ya_compraba, volumen, paga, regresa, unidad = 'pieza' }) {
  const desde = redondea(ya_compraba, 0), adicional = redondea(volumen - desde, 1), dif = redondea(regresa - paga); if (!(desde > 0) || !(adicional > 0) || !(dif > 0)) return null;
  const base_ = redondea(desde * regresa), extra = redondea(adicional * paga), hoy = redondea(volumen * paga), recuperas = redondea(base_ + extra - hoy);
  return { desde, adicional, recuperas, le_sigues_dando: redondea(adicional * dif),
    cuenta: cuenta('Lo que recuperas al mes con otro trato', [renglon('Lo que ya compraba, a su precio de antes', `${piezas(desde, unidad)} × ${pesos(regresa)}`, base_), renglon('más lo adicional, con el descuento', `${numero(adicional)} × ${pesos(paga)}`, extra), renglon('menos lo que cobras hoy', `${numero(volumen)} × ${pesos(paga)}`, -hoy)], { concepto: 'Recuperas al mes', valor: recuperas, unidad: 'pesos' }, true) };
}
/** Si las facturas ya salen con el otro trato. dia: el día en que se acordó; empieza el mes que sigue y dura meses. Lo que va a su precio de antes se junta en todo el trato: desde_volumen por meses. sale es lo que se cobró por pieza en el último mes que compró y debia, lo que tocaba con esa compra.
 *  ya_sale: nulo si todavía no empieza o no ha comprado. compra: el promedio de los meses cerrados desde que empezó. */
export function compruebaOtroTrato(base, solicitud, dia, desde_volumen, meses = 3) {
  const desde = base.meses.find((m) => m.inicio <= dia && dia <= m.fin)?.mes + 1, x = cumplimiento(base, solicitud), d = x.descuentos?.length === 1 ? x.descuentos[0] : null, p = d && base.productos.get(d.producto), porMes = d && base.pares.get(solicitud.cliente)?.get(d.producto);
  const cerrados = Array.from({ length: Math.max(0, base.ultimoCerrado - desde + 1) }, (_, i) => porMes?.get(desde + i)?.cantidad ?? 0), prom = cerrados.length ? suma(cerrados) / cerrados.length : null, compra = prom === null ? null : redondea(prom, prom >= 100 ? 0 : 1);
  const v = porMes ? [...porMes].filter(([m, y]) => m >= desde && y.cantidad > 0).sort((i, j) => i[0] - j[0]) : [], nada = { ya_sale: null, desde, compra, texto: base.mesHoy < desde ? 'El trato empieza el mes que viene. Con la primera factura podrás confirmar si le facturaron bien.' : 'No ha comprado desde que empezó el trato.' }; if (!v.length) return nada;
  let lleva = 0; const antes_pct = solicitud.decision?.regresa_a_pct ?? d.antes_pct, ve = v.map(([mes, y]) => { const lista = redondea(y.lista / 100 / y.cantidad), de_antes = precioCon(lista, antes_pct), regresa = solicitud.decision?.regresa_a_pct === undefined ? Math.max(de_antes, valorEn(p?.minimo, mes) ?? 0) : de_antes, baja = precioCon(lista, d.autorizado_pct), a = mes >= desde + meses ? y.cantidad : Math.min(y.cantidad, Math.max(0, desde_volumen * meses - lleva)); lleva += y.cantidad; return { mes, sale: redondea(y.facturado / 100 / y.cantidad), debia: redondea((a * regresa + (y.cantidad - a) * baja) / y.cantidad), falta: Math.max(0, redondea(a * regresa + (y.cantidad - a) * baja - y.facturado / 100)) }; });
  const z = ve.at(-1), ya_sale = z.sale >= z.debia - Math.max(0.011, 0.002 * z.debia), ha_costado = redondea(suma(ve, (y) => y.falta)), u = p?.unidad ?? 'pieza';
  return { ya_sale, desde, compra, mes: z.mes, sale: z.sale, debia: z.debia, ha_costado, texto: ya_sale ? 'El trato ya sale en sus facturas.' : `La última factura salió a ${pesos(z.sale)} por ${u} y con el trato le tocaban ${pesos(z.debia)} en promedio. Desde que empezó te ha costado ${monto(ha_costado)}.` };
}

// ------------------------------------------------------------------------------------------------ lo que pesa al contestar
/** Darle el descuento que pide contra perder ese producto, al mes y sin que compre más, con los días en que de verdad paga. Con los días acordados, dárselo puede salir más barato que perderlo, y con los suyos más caro.
 *  a: lo que regresa analiza(). cambia: si la conclusión es otra que con los días acordados. Nulo si paga a tiempo o si no hay qué comparar. */
export function darloOPerderlo(a) {
  const q = a.si_se_va, p = a.paga_en_realidad; if (!q || !p) return null;
  const v = a.renglones[0].hoy.volumen, darlo = redondea(v * redondea(p.deja_hoy - p.deja_pide, 4)), perderlo = redondea(v * p.deja_hoy), conviene = darlo < perderlo, cambia = conviene !== q.conviene, que = `te cuesta ${conviene ? 'menos' : 'más'} dárselo`, tarde = `Pero paga a los ${numero(p.dias)} días, no ${p.plazo ? `a los ${numero(p.plazo)}` : 'de contado'}`;
  return { dias: p.dias, plazo: p.plazo, darlo_mes: darlo, perderlo_mes: perderlo, conviene, cambia,
    texto: !cambia ? `Con los ${numero(p.dias)} días en que de verdad paga también ${que} que perder este producto.` : perderlo <= 0 ? `${tarde}, y así hoy ya no te deja nada: ${que} que perder este producto.` : `${tarde}. Con ese atraso, dar el descuento te cuesta ${monto(darlo)} y perder el producto, ${monto(perderlo)}: ${que}.` };
}
