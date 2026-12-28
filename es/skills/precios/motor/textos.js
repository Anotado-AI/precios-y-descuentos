// Copia de la app «Precios y descuentos» de Anotado, igual a la que ya está probada. No se edita: si la persona quiere otra regla,
// lee «Si quiere otra regla» en REGLAS.md. Las pruebas están en ../pruebas/.
// Los textos de la app: los que ya vienen escritos para la empresa de ejemplo, las plantillas fijas
// y las cifras que puede llevar un texto; la revisión la hace cifras.js. Funciones puras: las plantillas entran como argumento.
import { LO_DECIDE_COBRANZA, esDeDias, productoCorto, analiza, simula, alternativas, desdeRedondo, diasQueOfrece, pesos, monto, numero, porciento, piezas, enPlural, mesesEnLetra, minuscula, losProductos, suma } from './logica.js';
import { revisaCifras as revisa } from './cifras.js';

const ELLOS = /^(sobre|fleje|guante|impermeable|lente|empaque|envase|estante|cable|alambre|aceite|jarabe|ribbon|film|gis|cubreboca|porta\w*|mapa|sistema|programa|agua|paquete|lote|bote|kit|par|kg)$/, ELLAS = /^(base|llave|clase|clave|torre|serie|sal|cal|piel|miel|señal|flor|labor|mano|foto|moto)$/;
/** «el», «la», «los» o «las», por la primera palabra del nombre. Nulo si no es seguro: el texto se escribe sin artículo, que suena seco pero no se equivoca. */
function articulo(palabra) {
  const uno = (p) => (ELLOS.test(p) ? 'el' : ELLAS.test(p) || /(a|ción|sión|dad|tud|umbre)$/.test(p) ? 'la' : /(o|or|al|el|il|[oó]n|[ií]n)$/.test(p) ? 'el' : null), p = palabra.toLowerCase(), solo = uno(p); if (solo) return solo;
  const varios = /s$/.test(p) && p.length > 4 ? uno(p.slice(0, -1)) ?? (/es$/.test(p) ? uno(p.slice(0, -2)) : null) : null; return varios && { el: 'los', la: 'las' }[varios];
}
/** El nombre de un producto a media oración: { el: 'la película para máquina', del: 'de la película para máquina' }. */
export function conArticulo(nombre) {
  const n = minuscula(nombre), a = /^[a-záéíóúñ]/.test(n) ? articulo(n.split(/[\s,]/)[0]) : null;
  return a ? { el: `${a} ${n}`, del: `${a === 'el' ? 'del' : `de ${a}`} ${n}` } : { el: n, del: `de ${n}` };
}
/** ¿Se le da justo lo que pidió? Si no, lo que recibe es una propuesta y no un acuerdo. Pagar en los días que él mismo ofreció no la cambia. */
export function comoLoPide(base, solicitud, propuesta = {}) {
  const a = analiza(base, solicitud), e = simula(base, solicitud, propuesta), ofrece = diasQueOfrece(solicitud);
  return (propuesta.alcance ?? 'todo') === 'todo' && !propuesta.sin_flete && !propuesta.otra_linea && (propuesta.meses ?? a.meses) === a.meses && a.renglones.every((r, i) => e.renglones[i].descuento_pct === r.pide.descuento_pct && [r.pide.plazo, ofrece].includes(e.renglones[i].plazo));
}

/** Si el trato cubre varios productos. «En todo lo que compra» también cuenta aunque hoy compre uno solo. */
const cubreVarios = (s) => s.renglones.length > 1 || !!s.en;
/** Desde cuántas piezas al mes empieza el precio nuevo, cuando se da solo en lo adicional que compre. */
const desdeDe = (propuesta, r) => propuesta.desde_volumen ?? desdeRedondo(r.hoy.volumen, r.pide.volumen);
/** Los datos, ya escritos, que llenan las plantillas. propuesta: la que se autoriza; vacía es lo que pide el cliente.
 *  cuando: { de: 'octubre', a: 'diciembre' }, los meses en que rige, si ya se saben. falta: lo que espera para empezar. */
export function datosParaPlantilla(base, solicitud, propuesta = {}, { cuando = null, falta = null } = {}) {
  const a = analiza(base, solicitud), r = a.renglones[0], u = r.producto.unidad, e = simula(base, solicitud, propuesta), x = e.renglones[0], pide = a.si_en_todo.cambio_mes, meses = propuesta.meses ?? a.meses, desde = desdeDe(propuesta, r), v = a.vencido;
  const cambio = (c) => (c === null ? null : Math.abs(c) < 1 ? (r.hoy.temporada ? 'quedamos igual' : 'quedamos igual que hoy') : c < 0 ? `dejamos de ganar ${monto(-c)} al mes` : `ganamos ${monto(c)} más al mes${r.hoy.temporada ? ' que con lo del año pasado' : ''}`);
  // Con varios productos: todos los nombres, el descuento de cada uno y el que hace que no se pueda
  const todos = a.renglones.map((y) => minuscula(y.producto.nombre)), clave = a.semaforo.motivos[0].clave, falla = a.renglones[Math.max(0, a.si_en_todo.renglones.findIndex((y) => (clave === 'abajo_del_minimo' ? y.abajo_del_minimo : clave === 'sin_contribucion' && y.contribucion_unidad <= 0)))];
  const cadaUno = a.renglones.map((y, i) => `${porciento(e.renglones[i].descuento_pct)} en ${todos[i]}, a ${pesos(e.renglones[i].precio)} por ${y.producto.unidad}`), pcts = [...new Set(e.renglones.map((y) => y.descuento_pct))].sort((y, z) => y - z);
  // «En todo lo que compra» y «en cama» se dicen así, sin nombrar los productos. Si el descuento es el mismo en todos, con el porcentaje basta
  const cubre = solicitud.en === 'todo' ? 'todo lo que compra' : solicitud.en === 'linea' ? minuscula(base.lineas.get(solicitud.linea)?.nombre ?? 'esa línea') : null, muchos = cubre ?? losProductos(todos, { articulo: true }), parejo_ = cubre && pcts.length === 1 ? porciento(pcts[0]) : null, soloLoDeMas = (propuesta.alcance ?? 'todo') === 'adicional';
  const enPesos = Number.isFinite(solicitud.promete_pesos_al_mes) ? solicitud.promete_pesos_al_mes : null, hoyTiene = [...new Set(a.renglones.map((y) => y.hoy.descuento_pct))];
  // Lo que hace falta para que el texto se pueda mandar tal cual: el artículo, qué ofrece él, qué más se le puede pedir y a qué regresa
  const uno = !cubreVarios(solicitud), promete = a.renglones.some((y) => y.pide.volumen > y.hoy.volumen), nombre = uno ? conArticulo(r.producto.nombre) : { el: muchos, del: `de ${muchos}` }, cada = conArticulo(u).el, letra = mesesEnLetra(meses), rige = !cuando || falta ? null : `de ${cuando.de} a ${cuando.a}`;
  const ofrece = diasQueOfrece(solicitud), pronto = ofrece !== null && ofrece < r.pide.plazo ? ofrece : null, mas = r.hoy.descuento_pct > 0 && r.pide.puntos_mas > 0, varios = enPlural(u), art = articulo(varios.split(' ')[0]);
  const conElla = enPesos !== null ? `los ${monto(enPesos)}` : r.pide.volumen !== 1 && art ? `${varios === u && art === 'el' ? 'los' : art} ${piezas(r.pide.volumen, u)}` : piezas(r.pide.volumen, u), prometido = enPesos !== null ? `los ${monto(enPesos)} al mes` : uno ? `${conElla} al mes` : 'lo que nos prometes comprar', extras = [propuesta.sin_flete && 'recogiendo en la sucursal', propuesta.otra_linea && 'comprando la otra línea'].filter(Boolean);
  const abierto = [!promete && 'comprarnos más', pronto === null && r.hoy.plazo > 0 && (solicitud.tipo ?? 'precio') !== 'plazo' && 'pagar antes', a.renglones.some((y) => y.hoy.cascada?.flete > 0) && 'recoger en la sucursal'].filter(Boolean).slice(0, 2);
  return {
    el_producto: nombre.el, el_producto_corto: uno ? conArticulo(productoCorto(r.producto)).el : nombre.el, del_producto: nombre.del, los_que_promete: conElla ? `${conElla}${r.pide.volumen === 1 && enPesos === null ? '' : ' que promete'}` : null, promete_pesos: enPesos === null ? null : monto(enPesos), promete_pesos_total: enPesos === null ? null : `${monto(enPesos * meses)}${meses === 1 ? '' : ' en total'}`, cubre: parejo_ && cubre, descuento_parejo: parejo_,
    lo_demas: solicitud.en === 'todo' ? 'El precio no cambia.' : 'Lo demás sigue igual y el precio no cambia.', solo_en: solicitud.en === 'todo' ? `en ${muchos}` : `solo en ${nombre.el}`, al_terminar: v ? (v.le_toca_pct === null ? 'sus precios de antes' : v.le_toca_pct ? `${porciento(v.le_toca_pct)} de descuento` : 'precio de lista') : hoyTiene.length > 1 ? 'sus precios de siempre' : hoyTiene[0] ? `su ${porciento(hoyTiene[0])} de siempre` : 'precio de lista', la_unidad: cada === u ? `cada ${u}` : cada, vigencia: !rige ? letra : meses === 1 ? `el mes de ${cuando.de}` : `${letra}, ${rige}`, los_meses: rige && meses > 1 ? `los ${letra} ${rige}` : meses === 1 ? 'el mes' : `los ${letra}`, los_meses_solos: meses === 1 ? 'el mes' : `los ${letra}`, vigencia_factura: rige && meses === 1 ? `el mes de ${cuando.de}` : `${letra}, ${rige ?? (falta ? 'desde el mes que sigue' : 'desde el mes que entra')}`,
    lo_que_pide: mas ? `${r.pide.puntos_mas === 1 ? 'el punto' : `los ${numero(r.pide.puntos_mas)} puntos`} más que pide, de ${porciento(r.hoy.descuento_pct)} a ${porciento(r.pide.descuento_pct)}` : `el ${porciento(r.pide.descuento_pct)} que pide`,
    lo_que_pidio: mas ? `pasar de ${porciento(r.hoy.descuento_pct)} a ${porciento(r.pide.descuento_pct)} de descuento` : `${porciento(r.pide.descuento_pct)} de descuento`,
    cuesta_si_pide: pide === null || pide >= 1 ? null : `${pide > -1 ? 'no ganamos nada a cambio' : cambio(pide)}${promete ? `, aunque compre ${uno ? `${piezas(r.pide.volumen, u)} al mes` : 'lo que promete'}` : ''}`,
    lo_prometido: prometido, si_cumple: e.cambio_mes < 1 ? 'Aunque cumpla' : 'Si cumple', si_compra: e.cambio_mes < 1 ? 'aunque compre' : 'si compra', tope: piezas(desde * meses, u), meta_en_total: enPesos !== null ? `${monto(enPesos * meses)}${meses === 1 ? '' : ` en total (${monto(enPesos)} al mes)`}` : meses === 1 ? piezas(r.pide.volumen, u) : `${piezas(r.pide.volumen * meses, u)} en total (${numero(r.pide.volumen)} al mes)`, abajo_de_lista: x.descuento_pct > 0 ? `${porciento(x.descuento_pct)} abajo de la lista` : null,
    lo_que_ofrece: promete || pronto !== null ? `${enFila([promete && prometido, pronto !== null && `el pago ${pronto ? `a ${numero(pronto)} días` : 'de contado'}`].filter(Boolean))}${uno || enPesos !== null || pronto !== null ? ' que nos ofreces' : ''}` : null, ofrece_pagar: pronto === null || (propuesta.plazo ?? null) !== null || !comoLoPide(base, solicitud, propuesta) ? null : pronto ? `a ${numero(pronto)} días` : 'de contado', puerta: abierto.length ? abierto.join(' o ') : null,
    lo_vencido: a.cliente.vencido ? `los ${monto(a.cliente.vencido)} que ya se vencieron${a.cliente.en_aclaracion ? ', sin contar la factura en aclaración' : ''}` : null, con_los_dias: x.plazo ? `${numero(x.plazo)} días${extras.length > 1 ? `, ${extras.join(' y ')}` : extras.length ? ` y ${extras[0]}` : ''}` : null,
    le_toca: v ? (v.le_toca_pct === null ? 'su precio de antes' : v.le_toca_pct ? porciento(v.le_toca_pct) : 'el precio de lista') : null, regresas: !uno ? (v || (propuesta.alcance ?? 'todo') !== 'todo' ? null : 'regresas a tus precios de siempre') : v ? (v.le_toca_pct ? `regresas a tu ${porciento(v.le_toca_pct)} de siempre` : 'regresas al precio de lista') : (propuesta.alcance ?? 'todo') !== 'todo' ? null : r.hoy.descuento_pct ? `regresas a tu ${porciento(r.hoy.descuento_pct)} de siempre` : 'regresas al precio de lista', cumplio: !!v?.cumplio,
    productos: muchos, cada_descuento: parejo_ ? (soloLoDeMas && solicitud.en === 'todo' ? parejo_ : `${parejo_} en ${muchos}`) : cadaUno.length > 3 || cubre ? (pcts.length === 1 ? `${porciento(pcts[0])} en ${muchos}` : `de ${porciento(pcts[0])} a ${porciento(pcts.at(-1))} en ${muchos}, según la lista que va aparte`) : cadaUno.length > 1 ? `${cadaUno.slice(0, -1).join(', ')}, y ${cadaUno.at(-1)}` : cadaUno[0], da_menos: a.renglones.some((y, i) => e.renglones[i].descuento_pct < y.pide.descuento_pct),
    producto_que_falla: minuscula(falla.producto.nombre), unidad_que_falla: falla.producto.unidad, precio_que_falla: pesos(falla.pide.precio), minimo_que_falla: falla.minimo === null ? null : pesos(falla.minimo), descuento_que_falla: porciento(falla.pide.descuento_pct),
    paga_a: a.cliente.paga_a ? numero(a.cliente.paga_a) : null, dias_completos: a.dias_completos_mes ? monto(a.dias_completos_mes) : null,
    cliente: a.cliente.nombre, vendedor: a.vendedor.id === null ? 'Hola' : a.vendedor.nombre.split(' ')[0], producto: minuscula(r.producto.nombre), unidad: u, unidades: enPlural(u), meses: mesesEnLetra(meses), pasa_de_total: `${piezas(desde * meses, u)}${meses === 1 ? ' en el mes' : ` en los ${mesesEnLetra(meses)}`}`, todo_lo_prometido: `${enPesos !== null ? monto(enPesos * meses) : piezas(r.pide.volumen * meses, u)}${meses === 1 ? '' : ` en ${mesesEnLetra(meses)}`}`,
    dame: !uno ? `${cubre && a.renglones.every((y) => y.pide.descuento_pct === r.pide.descuento_pct) ? porciento(r.pide.descuento_pct) : 'descuento'} en ${solicitud.en === 'todo' ? 'todo lo que te compro' : muchos}` : r.pide.puntos_mas > 0 ? (r.hoy.descuento_pct ? `${numero(r.pide.puntos_mas)} ${r.pide.puntos_mas === 1 ? 'punto' : 'puntos'} más` : `${porciento(r.pide.descuento_pct)} de descuento`) : `otra vez el ${porciento(r.pide.descuento_pct)}`, te_cumpli: a.vencido?.cumplio || a.antecedentes.ultima?.estado === 'cumplio' ? 'La vez pasada te prometí volumen y te cumplí.' : null, lo_que_falto: (solicitud.motivo ?? '').match(/\b(?:l[oa]s?|el)\s[^.,;]{3,40}\sque\s(?:me\s|le\s|nos\s)?falt(?:ó|aron)\b/i)?.[0].toLowerCase() ?? null,
    pedido_en_corto: r.hoy.descuento_pct ? `${numero(r.pide.puntos_mas)} ${r.pide.puntos_mas === 1 ? 'punto' : 'puntos'} más` : `${porciento(r.pide.descuento_pct)} de descuento`,
    precio_hoy: pesos(r.hoy.precio), precio_pedido: pesos(r.pide.precio), precio_autorizado: pesos(x.precio), precio_minimo: r.minimo === null ? null : pesos(r.minimo),
    vencido_pct: v && v.descuento_pct !== null ? porciento(v.descuento_pct) : null, regresa_a: v ? (v.le_toca_pct === null ? 'sus precios de antes' : v.le_toca_pct ? `su ${porciento(v.le_toca_pct)} de siempre` : 'precio de lista') : r.hoy.descuento_pct ? `su ${porciento(r.hoy.descuento_pct)} de siempre` : 'precio de lista', descuento_hoy: porciento(r.hoy.descuento_pct), descuento_pedido: porciento(r.pide.descuento_pct), descuento_autorizado: porciento(x.descuento_pct),
    plazo_hoy: r.hoy.plazo_sin_confirmar ? 'los mismos días de siempre' : r.hoy.plazo ? `${numero(r.hoy.plazo)} días` : 'pago de contado', plazo_pedido: `${numero(r.pide.plazo)} días`, plazo_autorizado: x.plazo ? `${numero(x.plazo)} días` : 'pago de contado', cambia_dias: propuesta.plazo !== undefined && propuesta.plazo !== null && propuesta.plazo !== r.hoy.plazo,
    otra_linea: propuesta.otra_linea ? `${monto(propuesta.otra_linea.monto)} más al mes de ${minuscula(base.lineas.get(propuesta.otra_linea.linea)?.nombre ?? 'otra línea')}` : null,
    volumen_hoy: enPesos !== null ? monto(suma(a.renglones, (y) => y.hoy.volumen * y.hoy.precio)) : piezas(r.hoy.volumen, u), volumen_prometido: enPesos !== null ? monto(enPesos) : piezas(r.pide.volumen, u), lo_que_pasa_de: piezas(desde, u), pasa_de_al_mes: numero(desde), el_tope: meses === 1 ? `${piezas(desde, u)} al mes` : `${piezas(desde * meses, u)} en los ${mesesEnLetra(meses)} (${numero(desde)} al mes)`, vencido: a.cliente.vencido ? monto(a.cliente.vencido) : null, reclamo: a.cliente.en_aclaracion ? monto(a.cliente.en_aclaracion) : null,
    cambio_si_pide: cambio(pide), cambio_si_suelen: a.casos?.suelen ? cambio(a.casos.suelen.cambio_mes) : null, cambio_si_no_compra: a.casos ? cambio(a.casos.no_sube.cambio_mes) : null, cambio_autorizado: cambio(e.cambio_mes), semaforo: a.semaforo.color, causa: clave, promete_mas: promete, no_promete_mas: !promete,
  };
}

/** Cambia cada {dato} por su valor. Si falta alguno regresa null, para que nunca se vea una llave en pantalla. */
export function llena(plantilla, datos) {
  let falta = false;
  // Un nombre de producto que ya trae comas, «caja impresa 60×40 cm, 2 tintas», se cierra con otra si la oración sigue
  const t = plantilla.replace(/\{(\w+)\}/g, (m, k, i) => { const x = datos[k]; if (x === undefined || x === null || x === '') { falta = true; return ''; } return /^d?el_producto$/.test(k) && x.includes(',') && plantilla[i + m.length] === ' ' ? `${x},` : x; });
  return falta ? null : t;
}

const sinPunto = (t) => t.replace(/\.$/, ''), enFila = (l) => (l.length > 1 ? `${l.slice(0, -1).join(', ')} y ${l.at(-1)}` : l[0]);
/** Lo que se le pide a cambio, en una oración: que pague antes, que recoja, que compre otra línea. p trae la oración y cómo se dice cada cosa. */
function aCambio(p, d, propuesta, plazo) {
  const l = [!plazo && (propuesta.plazo === 0 ? 'de_contado' : d.cambia_dias && 'a_dias'), propuesta.sin_flete && 'recoge', d.otra_linea && 'otra_linea'].filter(Boolean).map((k) => llena(p.cosas[k], d));
  return l.length ? p.a_cambio.replace('{cosas}', enFila(l)) : null;
}
const ES_EL_PAGO = /vencid|corriente/i, ES_LA_FIRMA = /que firme la direcci/;
/** Lo que falta para que empiece puede ser más de una cosa: «que pague lo vencido y que firme la dirección general». La firma se dice aparte. */
const loQueFalta = (falta, d) => { const l = (falta ?? '').split(/ y (?=que )/).filter((x) => x && !/^que firme la direcci/.test(x)), pago = !!d.vencido && l.some((x) => ES_EL_PAGO.test(x)); return { firma: ES_LA_FIRMA.test(falta ?? ''), pago, otras: l.filter((x) => !(pago && ES_EL_PAGO.test(x))).join(' y ') }; };
/** Las redacciones de una plantilla van de la más completa a la más corta: sale la primera que tiene todos sus datos. */
const primera = (x, d) => [x].flat().filter(Boolean).map((y) => llena(y, d)).find(Boolean) ?? null;
/** Lo que ya decidió cobranza sobre unos días, como respuesta. Nulo mientras no decida: hasta entonces no hay nada que decirle al cliente ni que facturar. */
const loDeCobranza = (base, s) => (s.decision ? { estado: s.decision.estado, propuesta: propuestaDe(base, s), falta: s.decision.falta ?? null, empezo: true } : null);
/** En una solicitud de días manda lo que decidió cobranza, diga lo que diga quien llama. En las de precio, la respuesta que trae. */
const laQueVale = (base, s, r) => (esDeDias(s) ? loDeCobranza(base, s) : r);
/** La respuesta al vendedor con plantillas fijas. respuesta: {estado, propuesta?, falta?, empezo?}. empezo: la propuesta ya corre, así que se trata como acuerdo. */
export function respuestaFija(plantillas, base, solicitud, respuesta) {
  const vale = laQueVale(base, solicitud, respuesta); if (!vale) return primera(plantillas.respuesta_al_vendedor.a_cobranza, datosParaPlantilla(base, solicitud));
  const { estado, propuesta = {}, falta = null, empezo = false } = vale, varios = cubreVarios(solicitud), fija = plantillas.respuesta_al_vendedor, p = varios ? { ...fija, ...fija.varios_productos } : fija, d = datosParaPlantilla(base, solicitud, propuesta);
  // Con lo que ganas y las piezas, un vendedor saca tu margen. Si la persona no quiere que lo sepa, el texto da la razón sin la cifra
  if (base.ganancia_al_vendedor === false) for (const k of ['cambio_si_pide', 'cambio_si_suelen', 'cambio_autorizado', 'cuesta_si_pide']) d[k] = null;
  const si = estado !== 'rechazada', plazo = (solicitud.tipo ?? 'precio') === 'plazo', alcance = propuesta.alcance ?? 'todo', partes = [];
  const recorta = si && (plazo ? d.plazo_autorizado !== d.plazo_pedido : (varios ? d.da_menos : d.descuento_autorizado !== d.descuento_pedido) || alcance !== 'todo'), acuerdo = si && (empezo || comoLoPide(base, solicitud, propuesta)), f = loQueFalta(falta, d); d.le_ofrecemos = acuerdo ? 'le damos' : 'le ofrecemos';
  const firma = si && f.firma; if (firma) partes.push(fija.falta_firma);
  const abre = (p.abre[si ? (plazo ? (acuerdo ? 'plazo' : 'plazo_propuesta') : alcance === 'todo' && !acuerdo ? 'todo_propuesta' : alcance) : plazo ? 'rechazada_plazo' : 'rechazada'] ?? fija.abre.rechazada_plazo);
  // Si falta la firma, el saludo ya va arriba y todavía no se dice «adelante»
  partes.push(firma ? `Si firma, ${abre.replace(/^\{vendedor\}, (a \{cliente\} |adelante con \{cliente\}\. )?/, '').replace(/^./, (x) => x.toLowerCase())}` : abre);
  if (si) partes.push(aCambio(p, d, propuesta, plazo), acuerdo && fija.ofrecio);
  // Por qué no lo que pide y qué deja este trato van juntos, para que se comparen. Al cumplir no se repite: ya se le da lo que pide, pero al final
  const cumple = !plazo && alcance === 'al_cumplir', porque = si && d.vencido_pct ? (alcance === 'todo' ? fija.regresa : d.cumplio ? fija.renueva : fija.renueva_sin_cumplir) : (!si || recorta) && (!cumple || d.causa === 'solo_si_cumple' || (varios ? d.da_menos : d.descuento_autorizado !== d.descuento_pedido)) ? (plazo ? fija.porque_no_plazo : p.porque_no)[d.causa] : null;
  partes.push([porque, si && (cumple ? p.cuenta_al_cumplir : d.promete_mas ? p.cuenta : plazo ? fija.cuenta_plazo : fija.cuenta_sin_promesa)].map((x) => primera(x, d)).filter(Boolean).join(' '));
  if (si && falta) partes.push(f.pago && p.vencido, f.otras && (f.pago ? p.falta_ademas : p.falta).replace('{falta}', f.otras));
  if (d.reclamo) partes.push(si ? fija.reclamo_primero : plazo ? fija.reclamo_plazo : fija.reclamo);
  if (si) partes.push([!acuerdo && !plazo && !varios && !cumple && fija.no_bajes, d.promete_mas && (acuerdo || firma ? p.seguimiento : p.si_acepta)].map((x) => primera(x, d)).filter(Boolean).join(' '));
  else { const compite = !plazo && d.causa === 'abajo_del_minimo' && hayOtroProveedor(solicitud); partes.push(compite && fija.pide_la_cotizacion, d.vencido ? (d.reclamo ? fija.que_pague_aparte : fija.que_pague) : !d.reclamo && !compite && fija.que_sigue); }
  return partes.filter(Boolean).map((x) => primera(x, d)).filter(Boolean).join('\n\n');
}

const igual = (a, b) => ['descuento_pct', 'plazo', 'alcance', 'desde_volumen', 'sin_flete', 'meses', 'otra_linea'].every((k) => (a?.[k] ?? null) === (b?.[k] ?? null));
/** El texto ya escrito para la empresa de ejemplo, solo si la respuesta en pantalla es la misma para la que se escribió y sus cifras siguen siendo las de esta fecha. Si no, null: usa respuestaFija. corto: cómo se acorta el nombre del cliente, que va donde dice {cliente}. */
export function respuestaEscrita(respuestas, base, solicitud, { estado, propuesta = {}, falta = null }, corto = (n) => n) {
  if (esDeDias(solicitud)) return null;
  const r = respuestas.respuestas.find((x) => x.solicitud === solicitud.id && x.estado === estado && (x.falta ?? null) === falta && igual(x.propuesta, propuesta));
  return r && cuadra(r.texto, ...fuentesDe(base, solicitud, propuesta), r.condicion).ok ? r.texto.replaceAll('{cliente}', corto(base.clientes.get(solicitud.cliente).nombre)) : null;
}

/** Todo lo que se puede citar de una solicitud. Son las cifras que puede llevar un texto: se revisa que cada una haya salido de las cuentas. */
export const fuentesDe = (base, solicitud, propuesta = {}) => { const a = analiza(base, solicitud), n = propuesta.meses ?? a.meses; return [a, alternativas(base, solicitud), simula(base, solicitud, propuesta), propuesta, a.renglones.map((r) => ({ desde: desdeDe(propuesta, r), hasta: desdeDe(propuesta, r) * n, promete: r.pide.volumen * n }))]; };

/** Las cifras de esas fuentes, como las pide la revisión de cifras.js: cada número y cada texto que traen adentro. */
export function cifrasDe(...fuentes) {
  const salida = [], vistos = new Set();
  const junta = (x) => {
    if (typeof x === 'number') { if (Number.isFinite(x)) salida.push(Math.abs(x)); }
    else if (typeof x === 'string') { if (/\d|[a-z]/i.test(x)) salida.push({ texto: x }); }
    else if (x && typeof x === 'object' && !vistos.has(x)) { vistos.add(x); for (const y of x instanceof Map ? x.values() : Object.values(x)) junta(y); }
  };
  fuentes.forEach(junta);
  return salida;
}
/** Revisa un texto contra esas fuentes, con la revisión de cifras.js: {ok, ajenas}. Con una sola cifra ajena, la pantalla usa la redacción fija. */
export const cuadra = (texto, ...fuentes) => revisa(texto, cifrasDe(...fuentes));

/** La lista que va aparte cuando son muchos productos: un renglón por producto con su descuento y su precio. No trae costos ni mínimos, así que sí se le puede mandar al cliente. */
export const listaDePrecios = (base, solicitud, propuesta = {}) => simula(base, solicitud, propuesta).renglones.map((x) => `${base.productos.get(x.producto)?.nombre ?? x.producto}: ${porciento(x.descuento_pct)}, a ${pesos(x.precio)} por ${x.unidad}`).join('\n');

/** ¿El cliente dice que otro proveedor se lo da a mejor precio? */
export const hayOtroProveedor = (solicitud) => /otro proveedor|competencia|cotizaci/i.test(solicitud.motivo ?? '');
const SI_O_NO = (estado) => estado !== 'rechazada';
/** Lo que recibe el cliente. Solo dice la oferta, la condición y desde cuándo: nunca el mínimo, el costo ni lo que ganas. Es un acuerdo solo si se le da lo que pidió y no falta nada;
 *  si se le da otra cosa es una propuesta, y mientras falte la firma no se le ofrece nada. cuando: { de, a }, los nombres de los meses en que rige. */
export function textoParaCliente(plantillas, base, solicitud, respuesta, cuando = null) {
  const vale = laQueVale(base, solicitud, respuesta); if (!vale) return primera(plantillas.para_el_cliente.en_revision_plazo, datosParaPlantilla(base, solicitud));
  const { estado, propuesta = {}, falta = null, empezo = false } = vale, varios = cubreVarios(solicitud), fijo = plantillas.para_el_cliente, p = varios ? { ...fijo, ...fijo.varios_productos } : fijo, d = datosParaPlantilla(base, solicitud, propuesta, { cuando, falta }), si = SI_O_NO(estado), plazo = (solicitud.tipo ?? 'precio') === 'plazo', alcance = propuesta.alcance ?? 'todo', f = loQueFalta(falta, d);
  const disculpa = d.reclamo && fijo.disculpa, junta = (l) => l.filter(Boolean).map((x) => primera(x, d)).filter(Boolean).map((x, i) => (disculpa && i === 1 ? x.replace(/^Revisamos/, 'También revisamos') : x)).join('\n\n').replace(/todo lo que compra\b/g, 'todo lo que compras');
  // Si el precio que pide queda abajo del mínimo, pagar lo vencido no lo cambia: no se le promete revisarlo por eso. Con otro proveedor de por medio se le pide la cotización
  const abajo = !plazo && d.causa === 'abajo_del_minimo', compite = abajo && hayOtroProveedor(solicitud);
  if (!si) return junta([disculpa, plazo ? fijo.rechazada_plazo : compite ? p.rechazada_otro_proveedor : d.vencido_pct && !varios ? fijo.rechazada_vencido : p.rechazada, compite ? (d.vencido ? fijo.pide_cotizacion_y_pago : fijo.pide_cotizacion) : d.vencido ? (abajo ? fijo.que_dia_pagas : fijo.si_paga) : d.reclamo ? fijo.tras_el_reclamo : fijo.que_sigue]);
  if (f.firma) return junta([disculpa, p.en_revision, f.pago && fijo.mientras_paga]);
  const acuerdo = empezo || comoLoPide(base, solicitud, propuesta), k = plazo ? (acuerdo ? 'plazo' : 'plazo_propuesta') : alcance, que = primera((plazo ? fijo.trato : p.trato)[k], d);
  return junta([disculpa, acuerdo ? (falta ? (comoLoPide(base, solicitud, propuesta) ? [f.pago && `${fijo.como_pides_debe} ${que}`, `${fijo.como_pides} ${que}`] : [f.pago && `${fijo.quedamos_debe} ${que}`, `${fijo.confirma} ${que}`]) : `${fijo.confirma} ${que}`) : [f.pago && `${fijo.primero_paga}\n\n${fijo.propone_despues} ${que}`, `${fijo.propone} ${que}`],
    !plazo && alcance === 'adicional' && p.como_se_paga, aCambio(p, d, propuesta, plazo), acuerdo && d.promete_mas && p.compromiso, acuerdo && !d.promete_mas && fijo.ofreciste, !plazo && p.lista, f.otras && fijo.falta, !acuerdo && (f.pago ? (d.promete_mas ? p.cierra_debe : fijo.cierra_debe_sin_promesa) : d.promete_mas ? p.cierra : fijo.cierra_sin_promesa)]);
}
/** Lo que recibe quien factura: qué mover, desde cuándo, cómo y a qué regresarlo. Nulo si se dijo que no, o si son días y cobranza no ha decidido. cuando: { de, a }, los nombres de los meses en que rige. */
export function paraFacturar(plantillas, base, solicitud, respuesta, cuando = null) {
  const { estado = 'rechazada', propuesta = {}, falta = null } = laQueVale(base, solicitud, respuesta) ?? {}; if (!SI_O_NO(estado)) return null;
  const fijo = plantillas.para_facturar, varios = cubreVarios(solicitud), p = varios ? { ...fijo, ...fijo.varios_productos } : fijo, d = datosParaPlantilla(base, solicitud, propuesta, { cuando, falta }), plazo = (solicitud.tipo ?? 'precio') === 'plazo', alcance = propuesta.alcance ?? 'todo', f = loQueFalta(falta, d);
  const espera = falta && (f.pago ? (f.firma ? fijo.espera.pago_y_firma : fijo.espera.pago) : f.firma ? fijo.espera.firma : fijo.espera.otra), acuerdo = comoLoPide(base, solicitud, propuesta);
  const que = [(plazo ? fijo : p)[plazo ? 'plazo' : alcance], aCambio(fijo, d, propuesta, plazo), acuerdo && fijo.ofrecio, !plazo && alcance !== 'todo' && (d.vencido_pct ? fijo.termina_vencido : fijo.termina)].filter(Boolean).map((x) => primera(x, d)).filter(Boolean).join(' ');
  return espera ? `${llena(espera, d)}\n\n${que}` : que;
}
/** El recado para la dirección general, cuando el precio queda abajo del mínimo y hace falta su firma. Los días no pasan por ahí: nulo. */
export function paraLaDireccion(plantillas, base, solicitud, { propuesta = {}, falta = null } = {}) {
  if (esDeDias(solicitud)) return null;
  const p = plantillas.para_la_direccion, d = datosParaPlantilla(base, solicitud, propuesta), varios = cubreVarios(solicitud);
  return [varios ? p.varios_productos : p.pide, !varios && p.alcance[propuesta.alcance], aCambio(plantillas.respuesta_al_vendedor, d, propuesta, false), varios ? p.cuenta : d.promete_mas ? p.promete : p.no_promete, p.termina, loQueFalta(falta, d).pago && p.vencido, p.motivo].filter(Boolean).map((x) => llena(x, { ...d, motivo: (solicitud.motivo ?? '').trim() })).filter(Boolean).join('\n\n');
}
/** El recado para quien lleva la cobranza, cuando el cliente pide más días: qué pide, cuánto cuesta y cuánto debe. No recomienda nada, porque lo decide cobranza. Si no se sabe cuándo paga hoy, lo dice y no da la diferencia. Nulo si no pide días. */
export function paraCobranza(plantillas, base, solicitud) {
  if (!esDeDias(solicitud)) return null;
  const p = plantillas.para_cobranza, d = datosParaPlantilla(base, solicitud), a = analiza(base, solicitud), hoy = a.renglones[0].hoy, sinConfirmar = d.paga_a ? 'paga_a' : 'sin_confirmar', dice = (...l) => l.map((x) => primera(x, { ...d, motivo: sinPunto((solicitud.motivo ?? '').trim()) })).filter(Boolean).join(' ');
  return [dice(p.pide[hoy.plazo_sin_confirmar ? sinConfirmar : hoy.plazo ? 'con_dias' : 'de_contado'], p.motivo), dice(a.falta ? p.falta[a.falta] : d.promete_mas ? p.cuesta_si_promete : p.cuesta), dice(p.vencido, p.reclamo), dice(p.decide)].filter(Boolean).join('\n\n');
}
/** «, si paga a 15 días y recoge en la sucursal» */
function pideA(d, propuesta, plazo) {
  const l = [!plazo && (propuesta.plazo === 0 ? 'paga de contado' : d.cambia_dias && `paga a ${d.plazo_autorizado}`), propuesta.sin_flete && 'recoge en la sucursal', d.otra_linea && `compra ${d.otra_linea}`].filter(Boolean);
  return l.length ? `, si ${enFila(l)}` : '';
}
/** El trato de una decisión, como propuesta: con él se vuelven a escribir sus textos desde las cifras, sin lo que alguien haya puesto a mano. */
export function propuestaDe(base, solicitud) {
  const d = solicitud.decision; if (!d || d.estado === 'rechazada') return {}; if (d.propuesta) return d.propuesta;
  return { ...(d.descuento_pct !== null && d.descuento_pct !== undefined && { descuento_pct: d.descuento_pct }), ...((d.alcance ?? 'todo') !== 'todo' && { alcance: d.alcance, ...(d.desde_volumen && { desde_volumen: d.desde_volumen }) }), ...((d.plazo ?? null) !== null && d.plazo !== analiza(base, solicitud).renglones[0].hoy.plazo && { plazo: d.plazo }), ...(d.sin_flete && { sin_flete: true }), ...(d.otra_linea && { otra_linea: d.otra_linea }), ...(d.meses && { meses: d.meses }) };
}
/** La condición en un renglón, para el historial. */
export function condicionEnCorto(base, solicitud, { estado, propuesta = {}, falta = null }) {
  if (estado === 'a_cobranza') return LO_DECIDE_COBRANZA;
  const d = datosParaPlantilla(base, solicitud, propuesta), plazo = (solicitud.tipo ?? 'precio') === 'plazo', alcance = propuesta.alcance ?? 'todo';
  if (!SI_O_NO(estado)) return plazo ? `Se queda en ${d.plazo_hoy}.` : 'Se queda en el precio de hoy.';
  const que = plazo ? `${d.plazo_autorizado}${solicitud.en === 'todo' ? ` en ${d.productos}` : `, solo en ${d.productos}`}` : d.cubre ? (alcance === 'adicional' ? `${d.descuento_parejo} solo en lo adicional que compre${solicitud.en === 'todo' ? '' : ` de ${d.cubre}`}` : `${d.descuento_parejo} en ${d.cubre}${alcance === 'al_cumplir' ? ', que se paga al final si cumple' : ` por ${d.meses}`}`) : cubreVarios(solicitud) ? `Descuento en ${numero(solicitud.renglones.length)} productos${alcance === 'adicional' ? ', solo en lo adicional que compre' : alcance === 'al_cumplir' ? ', que se paga al final si cumple' : ''}` : alcance === 'adicional' ? `${d.descuento_autorizado} solo en lo que pase de ${d.el_tope}${d.vencido_pct ? ` y ${d.vencido_pct} en lo demás` : ''}` : alcance === 'al_cumplir' ? `${d.descuento_autorizado} al final, solo si llegó a ${d.volumen_prometido} al mes` : `${d.descuento_autorizado} por ${d.meses}`;
  return `${que}${pideA(d, propuesta, plazo)}${falta ? `. Empieza cuando ${falta.replace(/^que /, '').replace(/ y que /g, ' y ')}` : ''}.`;
}
