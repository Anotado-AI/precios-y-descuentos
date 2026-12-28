// Copia de la app «Precios y descuentos» de Anotado. No se edita aquí: para cambiar esta pantalla, lee «Cómo se cambia algo» en PANTALLAS.md.
// A cambio: qué le das al cliente, qué le pides por ello y cómo quedas al mes. Se arma el trato y se contesta.
// «Lo que tú le das» se escoge de una lista y «Lo que le pides a cambio» se va sumando. Todo se mide igual: contra lo que ganas hoy.
import * as v from '../piezas/componentes.js';
import { alternativas, cumplimiento, historial, redondea, simula } from '../../motor/logica.js';
import { comoCumplen, porQueNoSeRecomienda, siNoCompraMas } from '../../motor/seguimiento.js';
import { comoLoPide, datosParaPlantilla } from '../../motor/textos.js';
import { abreMensajes, aceptoONo, contesta, enCorto, esDeDias, esperaRespuesta, laGuardada, porContestar, sugerida, yaSeLoOfreci } from './contestar.js';
import { acuerdo, aFirmar, conSigno, corto, crea, elMes, enCuenta, enLetra, faltaFirma, ICONO, mayuscula, mesesEnLetra, mientrasEspera, monto, noAcepto, numero, pideEnCorto, piezas, porciento, precioDe, quienFirma, semaforoEnCorto, siComproLoMismo, TONO, una, loQuePide } from './comun.js';

// ================================================================== las cuentas del trato, sin pantalla
/** Lo que se le da, como lo piden simula() y decide(). Nulo si no se le baja nada. */
const loQueDa = (t) => (t.base === 'nada' ? null : t.ajustes[t.base]);
/** La propuesta completa: lo que se le da y lo que cambia la cuenta de cada pieza a cambio. */
export const propuestaDe = (t) => ({ ...loQueDa(t), ...(t.pago !== null && { plazo: t.pago }), ...(t.recoge && { sin_flete: true }), ...(t.otra && { otra_linea: { linea: t.otra.linea, monto: t.otra.monto } }) });

/** El trato paso por paso: cuánto cambia lo que ganas al mes con lo que le das y con cada cosa que te da. La suma de los pasos es el total. */
export function cuentasDelTrato(base, x, t) {
  const s = x.solicitud, pide = simula(base, s, {}).cambio_mes;
  if (t.base === 'nada') return { cambio: 0, no_sube: 0, pide, contra_lo_que_pide: redondea(-pide), pasos: [], semaforo: null, detalle: null, mejora: null, contra_le_toca: null };
  const pasos = []; let p = { ...loQueDa(t) }, e = simula(base, s, p), va = e.cambio_mes;
  pasos.push({ clave: 'da', valor: va }); const detalle = e;
  for (const [clave, mas] of [['pago', t.pago !== null && { plazo: t.pago }], ['recoge', t.recoge && { sin_flete: true }]]) {
    if (!mas) continue;
    p = { ...p, ...mas }; e = simula(base, s, p); pasos.push({ clave, valor: redondea(e.cambio_mes - va) }); va = e.cambio_mes;
  }
  const no_sube = x.renglones.some((y) => y.pide.volumen > y.hoy.volumen) || t.otra ? siNoCompraMas(base, s, p) : null;
  if (t.otra) { const o = alternativas(base, s, { linea: t.otra.linea, monto_otra_linea: t.otra.monto }).alternativas.find((y) => y.clave === 'otra_linea'); pasos.push({ clave: 'otra', valor: o.vale_mes }); va = redondea(va + o.vale_mes); }
  return { cambio: va, no_sube, pide, contra_lo_que_pide: redondea(va - pide), pasos, semaforo: e.semaforo, detalle, propuesta: p, mejora: e.mejora_pct, contra_le_toca: e.contra_le_toca_mes === undefined ? null : redondea(e.contra_le_toca_mes + va - e.cambio_mes) };
}

// ================================================================== de qué se parte
/** Lo de una solicitud que usan todas las piezas de esta pantalla. */
function mesa(e, c, x) {
  const k = una(e.base, `cambio-${x.id}`, () => alternativas(e.base, x.solicitud)), r = x.renglones[0];
  // En temporada la cuenta no se compara contra lo de hoy, sino contra lo que compró en esos mismos meses del año pasado
  const tempo = x.renglones.length === 1 && !!r.hoy.temporada;
  return { tempo, contra: tempo ? 'contra lo del año pasado' : 'contra hoy', queHoy: tempo ? 'que con lo del año pasado' : 'que hoy', noMas: tempo ? 'Si compra lo del año pasado' : 'Si no compra más', e, c, x, k, r, s: x.solicitud, base: e.base, quien: corto(x.cliente.nombre), u: r.producto.unidad, uno: x.renglones.length === 1, dias: x.tipo === 'plazo', sube: x.renglones.some((y) => y.pide.volumen > y.hoy.volumen), alt: (clave) => k.alternativas.find((y) => y.clave === clave) };
}
/** Una propuesta de la lógica con un solo producto, sin el arreglo de renglones: así entra a los controles y casa con la respuesta ya escrita. */
function enPlano(m, p) {
  const { renglones, ...lo } = p; if (!renglones || !m.uno) return p;
  return m.dias ? lo : { descuento_pct: renglones[0].descuento_pct, ...lo };
}
const claveDe = (m, p) => (p.alcance === 'adicional' ? 'adicional' : p.alcance === 'al_cumplir' ? 'al_cumplir' : m.dias && p.plazo !== undefined ? 'menos_dias' : p.descuento_pct !== undefined || p.renglones ? 'descuento_menor' : 'pide');

/** Lo que hay guardado de esta solicitud para «La cuenta» y «A cambio», en texto, para saber si cambió. */
const enTexto = (m) => JSON.stringify(m.c.mem.borrador?.[m.x.id] ?? null);
/** Lo que se arma aquí también lo ve «La cuenta». Si es justo como lo pide, o no se le da nada, no hay nada que recordar. */
function guarda(m, t) {
  const p = t.base === 'nada' ? {} : propuestaDe(t), hay = Object.keys(p).length > 0; if (JSON.stringify(hay ? p : null) === t.mio) return;
  const todos = { ...m.c.mem.borrador }; if (hay) todos[m.x.id] = p; else delete todos[m.x.id];
  m.c.mem.borrador = todos; t.mio = enTexto(m); t.borrador = false;
}
/** Lo que se recomienda, en texto. Si cambia, porque no aceptó lo que le ofreciste o porque pasó la semana, el trato se arma otra vez. */
const paraQue = (m) => { const r = sugerida(m.e, m.c, m.s); return JSON.stringify([r.estado, r.propuesta]); };
/** El trato con el que abre la pantalla: el que la persona movió en «La cuenta», el que se sugiere en Solicitudes o el que más deja. */
function arranque(m) {
  const { base, x, c, e } = m, t = { mio: enTexto(m), base: 'pide', ajustes: { pide: {} }, pago: null, recoge: false, otra: null, vencido: x.cliente.vencido > 0, borrador: false }, cuanto = (y) => cuentasDelTrato(base, x, y);
  for (const k of ['adicional', 'al_cumplir', 'descuento_menor', 'menos_dias']) { const y = m.alt(k); if (y?.aplica && y.propuesta && !(k === 'descuento_menor' && y.vale_mes <= 0)) t.ajustes[k] = enPlano(m, y.propuesta); }
  const hoy = m.dias ? m.r.hoy.plazo : m.r.hoy.descuento_pct, campo = m.dias ? 'plazo' : 'descuento_pct';
  const pon = (p) => {
    const { sin_flete, otra_linea, ...lo } = p, da = enPlano(m, lo); t.recoge = !!sin_flete; t.otra = otra_linea ? { ...otra_linea } : null;
    if (!m.dias && da.plazo !== undefined) { if (da.plazo < m.r.hoy.plazo) t.pago = da.plazo; delete da.plazo; }
    if (da.alcance === 'todo') delete da.alcance;
    if (!da.alcance && da[campo] === m.r.pide[campo]) delete da[campo];
    if (m.uno && !da.alcance && da[campo] <= hoy) { Object.assign(t, { base: 'nada', recoge: false, pago: null }); return; }
    t.base = claveDe(m, da); t.ajustes[t.base] = da;
  };
  const mio = c.mem.borrador?.[x.id], sug = sugerida(e, c, m.s), reclamo = m.alt('una_vez'); t.para = paraQue(m);
  if (sug.estado === 'rechazada') t.base = 'nada'; else pon(sug.propuesta);      // la misma recomendación que en Solicitudes
  const ayuda = yLista([t.recoge && 'recoge', t.pago === 0 && 'paga de contado'].filter(Boolean)); t.salva = ayuda ? `si ${ayuda}` : '';
  t.de_entrada = t.base; t.recomendado = JSON.stringify(t.ajustes[t.base] ?? null); t.con = { recoge: t.recoge, pago: t.pago }; t.vale = cuanto(t).cambio;
  // Lo que la persona ya movió en «La cuenta» manda sobre lo que se le recomienda
  if (mio && Object.keys(mio).length) { Object.assign(t, { recoge: false, pago: null, borrador: true }); pon(mio); }
  // El orden se fija aquí, para que los renglones no brinquen al mover un control
  if (reclamo || t.base === 'nada') t.ajustes.nada = null;
  t.orden = ['pide', ...Object.keys(t.ajustes).filter((k) => k !== 'pide').map((k) => ({ k, n: cuanto({ ...t, base: k, pago: null, recoge: false }).cambio })).sort((a, z) => z.n - a.n).map((y) => y.k)];
  // Lo que se le pide va de lo que más vale a lo que menos, dentro de este trato
  const con = { pago: { pago: 0 }, recoge: { recoge: true }, otra: { otra: { linea: m.alt('otra_linea')?.linea, monto: 10000 } } }, aplica = { pago: 'pago_rapido', recoge: 'menos_flete', otra: 'otra_linea' };
  t.pides = Object.keys(con).filter((k) => m.alt(aplica[k])?.aplica).map((k) => ({ k, n: cuanto({ ...t, base: t.base === 'nada' ? 'pide' : t.base, pago: null, recoge: false, otra: null, ...con[k] }).pasos.at(-1).valor })).sort((a, z) => z.n - a.n).map((y) => y.k);
  return t;
}

// ================================================================== las palabras del trato
/** Después de «Si compra lo del año pasado» ya no hace falta decir contra qué se compara. */
const siNoSube = (n, m) => `${m.noMas}, ${dicho(n, m.tempo ? { ...m, queHoy: '' } : m).trim()}.`;
const dicho = (n, m) => (Math.round(n) === 0 ? (m.tempo ? 'quedas igual' : `quedas igual ${m.queHoy}`) : n > 0 ? `ganas ${monto(n)} más al mes ${m.queHoy}` : `dejas de ganar ${monto(-n)} al mes`);
const yLista = (l) => (l.length > 1 ? `${l.slice(0, -1).join(', ')} y ${l.at(-1)}` : l[0]);
const cuantoDa = (m, p) => (m.dias ? `${numero(p.plazo ?? m.r.pide.plazo)} días` : m.uno ? porciento(p.descuento_pct ?? m.r.pide.descuento_pct) : `descuento en ${enLetra(m.x.renglones.length, 'un')} productos`);
const promete = (m) => piezas(m.r.pide.volumen, m.u), desdeQue = (m, p) => datosParaPlantilla(m.base, m.s, p).el_tope;
/** El nombre corto de cada manera de darlo, para su renglón. */
function nombreDe(m, clave, p) {
  if (clave === 'nada') return m.alt('una_vez') ? 'Nada: resuelve su aclaración' : 'Nada: que siga como está';
  const n = cuantoDa(m, p);
  return { pide: m.dias ? `${n} para pagar` : m.uno ? `${n} en todo el pedido` : n, adicional: m.uno ? `${n} en lo que pase de ${numero(p.desde_volumen ?? m.r.hoy.volumen)}` : `${n}, solo en lo adicional que compre`, al_cumplir: `${n} al final, si ${m.uno ? `llega a ${numero(m.r.pide.volumen)}` : 'compra lo que promete'}`, descuento_menor: `${n} en todo el pedido`, menos_dias: `${n} para pagar` }[clave];
}
/** El mismo nombre a media oración, donde ya no se ve que todo va al mes. */
const nombreAlMes = (m, clave, p) => `${nombreDe(m, clave, p)}${clave === 'adicional' && m.uno ? ' al mes' : ''}`;
/** Un trato que pierde, o que queda abajo del mínimo, no se redacta como recomendación. */
const noConviene = (k) => k.pasos.length > 0 && (k.cambio < -0.5 || k.semaforo?.color === 'rojo');
/** ¿Es lo que la app recomienda, o eso mismo con algo más a cambio? */
const esLoQueConviene = (t) => t.base === t.de_entrada && JSON.stringify(t.ajustes[t.base] ?? null) === t.recomendado && (!t.con.recoge || t.recoge) && (t.con.pago === null || t.pago === t.con.pago);
/** Quita lo que la persona probó, aquí y en «La cuenta», y arma otra vez lo recomendado. */
function vuelve(m) {
  const { c, x } = m, { [x.id]: _, ...otros } = c.mem.borrador ?? {}; c.mem.borrador = otros; delete c.mem.tratos[x.id]; c.pinta();
}
/** ¿Son dos cosas? Su descuento ya terminó: se lo renuevas y además le das otro, en lo adicional que compre o al final. */
const renueva = (m, t) => m.uno && !m.dias && !!m.x.vencido && ['adicional', 'al_cumplir'].includes(t.base);
/** El trato en una oración: «Dale 8% solo en lo que pase de 900 rollos en los tres meses (300 al mes)». Lo que falta para que empiece va en el texto. Lo que la persona está probando no se dice como recomendación. */
function enFrase(m, t, k) {
  const suyo = !esLoQueConviene(t);
  if (k && noConviene(k) && !t.borrador) {
    const aun = [t.recoge && 'recoja en la sucursal', t.pago !== null && (t.pago ? `pague a ${t.pago} días` : 'pague de contado'), t.otra && `te compre ${lineaDe(m, t).nombre.toLowerCase()}`].filter(Boolean);
    return `Con ${nombreAlMes(m, t.base, loQueDa(t))} ${k.cambio < -0.5 ? dicho(k.cambio, m) : 'quedas abajo de tu mínimo'}${aun.length && aun.length < 3 ? `, aunque ${yLista(aun)}` : ''}.`;
  }
  if (t.base === 'nada') return suyo ? `Tu prueba: que ${m.quien} siga como está.` : m.alt('una_vez') ? `Resuelve la aclaración de ${m.quien}, no ${m.dias ? 'los días' : 'el precio'}.` : `Deja a ${m.quien} como está.`;
  const p = loQueDa(t), n = cuantoDa(m, p), da = p.alcance === 'adicional' ? (m.uno ? `${n} solo en lo que pase de ${desdeQue(m, p)}` : `${n}, solo en lo adicional que compre`) : p.alcance === 'al_cumplir' ? `${n} al final` : m.dias ? `${n} para pagar` : t.base === 'pide' ? `${n}, como lo pide` : `${n} en todo el pedido`;
  const si = [p.alcance === 'al_cumplir' && (m.uno ? `llega a ${promete(m)} al mes` : 'compra lo que promete'), t.recoge && 'recoge en la sucursal', t.pago !== null && (t.pago ? `paga a ${t.pago} días` : 'paga de contado'), t.otra && `te compra ${lineaDe(m, t).nombre.toLowerCase()}`].filter(Boolean), suya = renueva(m, t) && porciento(m.x.vencido.descuento_pct);
  return `${suya ? (suyo ? `Tu prueba: renovarle ${suya} y darle ` : `Renuévale ${suya} y dale `) : suyo ? 'Tu prueba: ' : 'Dale '}${da}${si.length > 3 ? `, a cambio de ${enLetra(si.length)} cosas` : si.length ? `, si ${yLista(si)}` : ''}.`;
}
function bajada(m, t, k) {
  const abajo = k.semaforo?.motivos.find((y) => y.clave === 'abajo_del_minimo'), reclamo = m.alt('una_vez'), sug = sugerida(m.e, m.c, m.s);
  if (t.base === 'nada') {
    const otro = t.orden.map((q) => ({ q, ...(q !== 'nada' && q !== 'pide' && cuentasDelTrato(m.base, m.x, { ...t, base: q })) })).filter((y) => y.cambio > 0).sort((a, z) => z.cambio - a.cambio)[0];
    if (!reclamo && t.de_entrada === 'nada') return sug.porque;
    return `${reclamo ? `Tiene ${monto(m.x.cliente.en_aclaracion)} sin pagar, con IVA, de una factura en aclaración. Eso se arregla una sola vez. ` : ''}${m.dias ? 'Darle más días' : 'El descuento'} te cuesta ${monto(-k.pide)} cada mes.${otro ? ` Si insiste, dale ${nombreAlMes(m, otro.q, t.ajustes[otro.q])}. Si ${m.uno ? `llega a ${numero(m.r.pide.volumen)}` : 'compra lo que promete'}, ${dicho(otro.cambio, m)}.` : ''}`;
  }
  const no = !esLoQueConviene(t) && t.de_entrada === 'nada' && !reclamo && !noConviene(k) && !esMas(m, loQueDa(t)) ? porQueNoSeRecomienda(m.base, m.s, propuestaDe(t)) : null;
  const mejor = esLoQueConviene(t) ? '' : t.de_entrada === 'nada' ? (reclamo ? ' Te conviene más resolver su aclaración.' : `${no ? ` ${no.texto}.` : ''} Te conviene más dejarlo como está.`) : ` Te conviene más darle ${nombreAlMes(m, t.de_entrada, JSON.parse(t.recomendado))}${t.salva ? `, ${t.salva}` : ''}.`;
  if (noConviene(k)) {
    const cumple = t.borrador && k.cambio < -0.5 ? (m.sube ? `Aunque ${m.uno ? `llegue a ${numero(m.r.pide.volumen)}` : 'compre lo que promete'}, ${dicho(k.cambio, m)}. ${siNoSube(k.no_sube, m)}` : `Así ${dicho(k.cambio, m)}.`) : k.cambio >= -0.5 ? `Si ${m.uno ? `llega a ${numero(m.r.pide.volumen)}` : 'compra lo que promete'}, ${dicho(k.cambio, m)}.` : m.sube ? `Y eso si ${m.uno ? `llega a ${numero(m.r.pide.volumen)}` : 'compra lo que promete'}. ${siNoSube(k.no_sube, m)}` : '';
    return `${cumple}${abajo && k.cambio >= -0.5 ? ` ${abajo.texto}` : ''}${mejor}`.replace('  ', ' ').trim();
  }
  const si = m.sube && m.uno ? `Si llega a ${numero(m.r.pide.volumen)}, ${dicho(k.cambio, m)}.` : m.sube ? `Si compra lo que promete, ${dicho(k.cambio, m)}.` : `Así ${dicho(k.cambio, m)}.`;
  const contra = mejor && (t.de_entrada === 'nada' || k.cambio < t.vale - 0.5) ? `${m.sube ? ` ${siNoSube(k.no_sube, m)}` : ''}${mejor}` : t.base === 'pide' && k.pasos.length === 1 && m.sube ? ` ${siNoSube(k.no_sube, m)}` : '';
  const ve = m.uno && !m.dias && t.base === 'adicional' && k.mejora !== null && !mejor && !renueva(m, t) ? ` Para él es ${porciento(k.mejora)} menos en todo lo que compra de ese producto.` : '', dos = renueva(m, t) ? `Su ${porciento(m.x.vencido.descuento_pct)} ya terminó: se lo renuevas, y el ${cuantoDa(m, loQueDa(t))} va ${t.base === 'adicional' ? 'solo en lo adicional que compre' : 'al final, si cumple'}. ` : '';
  return `${dos}${si}${contra}${ve}${t.vencido ? ' Empieza cuando pague lo vencido.' : ''}`;
}
const lineaDe = (m, t) => { const l = m.alt('otra_linea').lineas; return l.find((y) => y.linea === t.otra?.linea) ?? l[0]; };
const NOMBRE_PASO = (m, t) => ({ da: mayuscula(nombreDe(m, t.base, loQueDa(t))), pago: t.pago ? `Que pague a ${t.pago} días` : 'Que pague de contado', recoge: 'Que recoja en la sucursal', otra: t.otra && `Que te compre ${monto(t.otra.monto)} más de ${lineaDe(m, t).nombre.toLowerCase()}` });
/** La cuenta del trato: lo que deja cada pieza y lo que suma cada cosa que le pides. */
function cuentaDe(m, t, k) {
  if (!k.pasos.length) return null;
  const nota = m.sube && k.no_sube !== null ? siNoSube(k.no_sube, m) : null, toca = m.x.vencido && k.contra_le_toca !== null ? `Contra el ${porciento(m.x.vencido.le_toca_pct)} que le toca, ${dicho(k.contra_le_toca, { queHoy: '' }).trim()}.` : null, total = { concepto: `${k.cambio < 0 ? 'Dejas de ganar al mes' : 'Ganas más al mes'}, ${m.contra}`, valor: k.cambio, unidad: 'pesos' }, N = NOMBRE_PASO(m, t);
  // Primero lo que dejan las piezas y lo que dejan hoy, como en «La cuenta». Después, lo que se suma a cambio
  const flete = m.alt('menos_flete')?.cuenta, linea = t.otra && lineaDe(m, t), DE = { pago: `${numero(m.r.hoy.plazo - (t.pago ?? 0))} días menos de crédito en todo lo que compra`, recoge: flete && flete.total.valor === k.pasos.find((y) => y.clave === 'recoge')?.valor ? flete.renglones.map((y) => y.detalle).join(' + ') : 'el flete de todo lo que compra', otra: linea && `${monto(t.otra.monto)} × ${linea.deja_pct.toFixed(2)}%` };
  const renglones = [...k.detalle.cuenta.renglones, k.detalle.cuenta_del_cambio.renglones.at(-1), ...k.pasos.slice(1).map((y) => ({ concepto: N[y.clave], detalle: DE[y.clave], valor: y.valor, unidad: 'pesos' }))];
  return enCuenta({ titulo: 'Cómo quedas al mes', renglones, total, suma: true }, m.c, { nota: [nota, toca].filter(Boolean).join(' ') || null, sub: `${m.quien}, con este trato` });
}

// ================================================================== contestar con el trato
/** Abre la hoja de los tres textos con lo que se armó aquí. */
function contestaCon(m, t) {
  const { e, c, s } = m, falta = t.vencido ? 'que pague lo vencido' : null, propuesta = propuestaDe(t);
  if (t.base === 'nada') return contesta(e, c, s, { estado: 'rechazada', propuesta: {}, falta: null });
  return contesta(e, c, s, { estado: falta || Object.keys(propuesta).length ? 'autorizada con condición' : 'autorizada', propuesta, falta });
}

// ================================================================== la pantalla
export const cambio = {
  titulo: (e, c) => { const s = e.base.solicitudes.find((y) => y.id === c.ruta.id ?? c.mem.contestada ?? c.mem.elegida); return s && !esDeDias(s) ? `Qué pedirle a ${corto(e.base.clientes.get(s.cliente)?.nombre ?? '')}` : 'Qué pedir a cambio'; },
  pinta(e, c) {
    ponEstilosDeCambio();
    // Sin número en la dirección, sigue con la que se estaba viendo en «La cuenta»
    const todas = porContestar(e), lista = todas.filter((y) => !esDeDias(y.solicitud)), vista = !c.ruta.id && c.mem.contestada && e.base.solicitudes.some((y) => y.id === c.mem.contestada && y.decision) ? c.mem.contestada : null, id = c.ruta.id ? c.ruta.id : vista, x = id === null ? lista.find((y) => y.id === c.mem.elegida) ?? lista[0] : lista.find((y) => y.id === id);
    if (x) { c.mem.elegida = x.id; c.mem.contestada = null; return negocia(mesa(e, c, x), lista); }
    const dias = id === null ? !lista.length && todas[0] : todas.find((y) => y.id === id); if (dias) return deCobranza(dias, e, c, lista);
    if (id === null) return sinPendientes(e, c);
    const s = e.base.solicitudes.find((y) => y.id === id); return s ? yaContestada(s, e, c, lista) : null;
  },
};

/** Más días para pagar no se negocian aquí: los decide cobranza. */
function deCobranza(x, e, c, lista) {
  const quien = corto(x.cliente.nombre), sigue = lista[0];
  return [v.frase({ cuando: mayuscula(c.reloj.larga(c.dia)), titulo: `Los días que pide ${quien} los decide cobranza.`, texto: 'Mándale el mensaje a cobranza y anota qué contestó.', acciones: [sigue && v.boton({ texto: `Seguir con ${corto(sigue.cliente.nombre)}`, icono: 'cambio', tipo: 'claro', href: c.liga('cambio', sigue.id) }), v.boton({ texto: 'A cobranza', icono: 'mensaje', tipo: 'fuerte', foco: 'contestar', alTocar: () => contesta(e, c, x.solicitud) })].filter(Boolean) }), v.rejilla('una', loQueSePidio(e, c))];
}

function negocia(m, lista) {
  const { e, c, x, k } = m, falta = e.esperan[x.id], rechazo = noAcepto(m.s); c.mem.negociando = x.id;
  if (!k.alternativas.length) return [v.frase({ cuando: cual(m, lista), titulo: `Todavía no se puede armar un trato con ${m.quien}.`, texto: k.texto }), v.panel({}, v.vacio({ icono: 'aviso', titulo: 'Falta un dato', texto: 'Carga el costo del producto para ver qué pedirle a cambio y cuánto vale cada condición.' }))];
  const tratos = (c.mem.tratos ??= {}), de = tratos[x.id];
  // Si movió algo en «La cuenta» desde la última vez, el trato se arma otra vez, sin perder lo que solo se escoge aquí
  if (!de || de.para !== paraQue(m)) tratos[x.id] = arranque(m);
  else if (de.mio !== enTexto(m)) tratos[x.id] = { ...arranque(m), ...(de && { otra: de.otra, vencido: de.vencido }) };
  const t = tratos[x.id], cuentas = (y = t) => cuentasDelTrato(m.base, x, y);
  t.escala ??= escalaDe(t.orden.flatMap((q) => { const y = cuentas({ ...t, base: q, pago: null, recoge: false, otra: null }); return [y.cambio, y.no_sube]; }));
  const cajas = { frase: crea('div.p-ac-frase'), da: crea('div'), mas: crea('div'), ajuste: crea('aside.v-panel.p-ac-trato', { 'aria-label': 'Ajusta el trato' }), pie: null };

  /** Se vuelve a pintar todo lo que depende del trato, menos lo que la persona está moviendo. */
  let abierta = false;
  function vivo(menos) {
    if (abierta) guarda(m, t); abierta = true;
    const k_ = cuentas();
    // En la computadora va arriba del título, para que los controles no brinquen al empezar a moverlos
    const suyo = !esLoQueConviene(t), regresa = suyo && c.compu && v.enlace({ texto: 'Volver a lo que te conviene', icono: 'reinicia', alTocar: () => vuelve(m) });
    v.pinta(cajas.frase, v.frase({ cuando: cual(m, lista, regresa), titulo: enFrase(m, t, k_), texto: [falta && `Esperas ${falta.que}. `, rechazo && `Ya le ofreciste ${rechazo.completo} y no aceptó. `, bajada(m, t, k_)], cuenta: cuentaDe(m, t, k_), acciones: c.compu ? null : [suyo && v.boton({ texto: 'Volver a lo que te conviene', tipo: 'claro', foco: 'volver', alTocar: () => vuelve(m) }), v.boton({ texto: 'Contestar', icono: suyo ? null : 'mensaje', tipo: 'fuerte', foco: 'contestar', alTocar: () => contestaCon(m, t) })].filter(Boolean) }));
    v.pinta(cajas.da, loQueLeDas(m, t, cuentas, escoge));
    if (menos !== 'mas') v.pinta(cajas.mas, loQueLePides(m, t, cuentas, vivo, cajas)); else cajas.alDia?.();
    if (c.compu && menos !== 'ajuste') v.pinta(cajas.ajuste, ajusta(m, t, cuentas, vivo), crea('div.p-ac-trato-pie', null, v.boton({ texto: 'Contestar con este trato', icono: 'mensaje', tipo: 'fuerte', foco: 'contestar', alTocar: () => contestaCon(m, t) })));
    else if (c.compu) cajas.ajuste.querySelector('.p-ac-queda')?.replaceWith(comoQueda(m, t, cuentas()));
  }
  /** En la computadora los controles están al lado. En el celular se abren en una hoja. */
  function escoge(clave) {
    t.base = clave; vivo(); if (c.compu) return;
    const hoja = v.abreHoja({ titulo: esMas(m, t.ajustes[clave]) ? 'Más de lo que pide' : TITULO(m)[clave], sub: `${m.quien} ${pideEnCorto(x).replace(/^P/, 'p')}`, cuerpo: ajusta(m, t, cuentas, () => hoja.dialogo.querySelector('.p-ac-queda')?.replaceWith(comoQueda(m, t, cuentas()))), alCerrar: () => vivo(),
      botones: [v.boton({ texto: 'Dejarlo así', icono: 'si', alTocar: () => hoja.cierra() }), v.boton({ texto: 'Contestar', icono: 'mensaje', tipo: 'fuerte', alTocar: () => contestaCon(m, t) })] });
  }
  m.vivo = vivo; vivo();
  // El trato acompaña a la página. Si es más alto que la ventana, se acomoda para que siempre se vea su botón
  if (c.compu) new ResizeObserver(() => cajas.ajuste.style.setProperty('top', `${Math.min(16, innerHeight - cajas.ajuste.offsetHeight - 16)}px`)).observe(cajas.ajuste);
  return [cajas.frase, v.rejilla('lista-ficha', crea('div.v-pila', null, cajas.da, cajas.mas), c.compu && cajas.ajuste)];
}

/** De quién es la solicitud y cómo cambiar a otra: cabe en el renglón de la fecha, así que no quita altura. */
function cual(m, lista, regresa) {
  const { c, x } = m, i = lista.indexOf(x), sigue = lista[(i + 1) % lista.length], dice = `${m.quien} pide ${m.dias ? `${numero(m.r.pide.plazo)} días` : m.uno ? porciento(m.r.pide.descuento_pct) : loQuePide(x).replace(/^Pide /, '').replace(/ y hoy tiene.*$/, '')}`;
  if (lista.length < 2) return regresa ? crea('span.p-ac-cual', null, dice, regresa) : dice;
  return crea('span.p-ac-cual', null, crea('button.p-ac-cual-boton', { type: 'button', 'aria-haspopup': 'dialog', onclick: () => {
    const hoja = v.abreHoja({ titulo: '¿Con quién vas a negociar?', sub: 'Lo que cambia tu ganancia al mes si le dices que sí', cuerpo: v.panel({}, v.opciones(lista.map((y) => ({ texto: corto(y.cliente.nombre), nota: pideEnCorto(y), icono: ICONO[y.semaforo.color], valor: y.casos ? conSigno(y.casos.cumple.cambio_mes) : null, alTocar: () => { hoja.cierra(); c.ve('cambio', y.id); } })))) });
  } }, crea('span', null, dice), v.icono('punta')), v.enlace({ texto: `${i + 1} de ${lista.length}`, punta: true, href: c.liga('cambio', sigue.id) }), regresa);
}

// ------------------------------------------------------------------ lo que tú le das
/** De dónde a dónde va la recta que comparten todos los renglones. Siempre trae el cero, que es quedarse como hoy. */
const escalaDe = (l) => { const n = [0, ...l.filter((y) => y !== null)], a = Math.min(...n), z = Math.max(...n), aire = (z - a || 1) * 0.05; return [a - aire, z + aire]; };
/** Una recta por renglón: la rayita es hoy, el punto lleno es si cumple y el círculo vacío es si no compra más. */
function recta([a, z], cumple, noSube) {
  const p = (n) => Math.max(0, Math.min(100, ((n - a) / (z - a)) * 100)), pct = (n) => `${p(n).toFixed(2)}%`, de = (n) => (Math.round(n) === 0 ? null : n < 0 ? 'mal' : 'bien'), tono = de(cumple), izq = noSube === null ? cumple : Math.min(cumple, noSube), der = noSube === null ? cumple : Math.max(cumple, noSube);
  return crea('span.p-ac-via', { 'aria-hidden': 'true' }, crea('span', { estilo: { '--hoy': pct(0) } }, crea('i.p-ac-via-mal'), noSube !== null && crea('i.p-ac-via-tramo', { datos: { tono }, estilo: { left: pct(izq), width: `${(p(der) - p(izq)).toFixed(2)}%` } }), crea('i.p-ac-via-hoy'),
    noSube !== null && crea('i.p-ac-via-no', { datos: { tono: de(noSube) }, estilo: { left: pct(noSube) } }), crea('i.p-ac-via-si', { datos: { tono }, estilo: { left: pct(cumple) } })));
}

function loQueLeDas(m, t, cuentas, escoge) {
  const { x, k } = m, solo = { pago: null, recoge: false, otra: null };
  // Una opción que deja más y no se recomienda dice por qué, con la misma razón con que se escogió la otra. Si solo te conviene cuando cumple todo, eso ya se ve en sus dos cifras
  const yaDicha = new Set(), porQueNo = (q, p, y) => {
    if (q === 'nada' || q === 'pide' || !p || esMas(m, p)) return null; if (yaSeLoOfreci(m.e, m.s, p)) return crea('span.p-ac-op-no', null, 'Ya se lo ofreciste y no aceptó');
    const no = y.cambio > 0.5 && t.recomendado !== JSON.stringify(p) && porQueNoSeRecomienda(m.base, m.s, p); if (!no || no.clave === 'solo_si_cumple' || yaDicha.has(no.clave)) return null;
    if (no.clave !== 'casi_igual') yaDicha.add(no.clave);      // la misma razón para todas se dice una vez, en la que más deja
    return crea('span.p-ac-op-no', null, no.texto);
  };
  const filas = t.orden.map((q) => {
    const ajustar = !m.c.compu && t.base === q && seAjusta(m, q, t.ajustes[q]) && crea('span.p-ac-ajustar', null, v.icono('edita'), 'Ajustar');
    const y = cuentas({ ...t, ...solo, base: q }), puesta = t.base === q, rojo = y.semaforo?.color === 'rojo', p = t.ajustes[q];
    const abajo = [
      q === 'pide' ? v.motivo({ texto: semaforoEnCorto(x), tono: TONO[x.semaforo.color], icono: ICONO[x.semaforo.color] }) : rojo ? v.motivo({ texto: 'Abajo del mínimo', tono: 'mal' }) : q === t.de_entrada && t.recomendado === JSON.stringify(p ?? null) && v.motivo({ texto: y.cambio < -0.5 && t.salva ? `Te conviene ${t.salva}` : 'Te conviene', tono: 'bien' }),
      crea('span', null, q === 'pide' ? 'Como lo pide' : q === 'nada' ? 'Quedas como hoy' : q === 'al_cumplir' ? 'Si no llega, no le das nada' : m.sube ? `${m.noMas}, ${conSigno(y.no_sube)}` : esMas(m, p) ? 'Más de lo que pide' : 'Menos de lo que pide'), porQueNo(q, p, y), ajustar];
    return crea('li', null, crea('button.p-ac-op', { type: 'button', 'aria-pressed': String(puesta), onclick: () => escoge(q), datos: { foco: `op-${q}` } }, crea('i.p-ac-op-bola', { 'aria-hidden': 'true' }),
      crea('b', null, mayuscula(nombreDe(m, q, p))), recta(t.escala, y.cambio, m.sube && q !== 'nada' ? y.no_sube : null), crea('span.p-ac-op-abajo', null, abajo), crea('strong', { datos: { tono: Math.round(y.cambio) < 0 ? 'mal' : Math.round(y.cambio) > 0 ? 'bien' : null } }, conSigno(y.cambio))));
  });
  const leyenda = crea('ul.v-leyenda.p-ac-leyenda', null, crea('li', null, crea('i.palo'), m.tempo ? 'Lo del año pasado' : 'Hoy'), crea('li', null, crea('i.p-ac-lleno'), m.sube ? (m.uno ? `Si llega a ${piezas(m.r.pide.volumen, m.u)}` : 'Si compra lo que promete') : 'Con el cambio'), m.sube && crea('li', null, crea('i.p-ac-vacio'), m.uno ? siComproLoMismo(m.r) : 'Si compra lo de hoy'));
  const h = una(m.base, 'historial', () => historial(m.base)), a = x.antecedentes, ojo = !m.sube ? null : a.cumplio || a.no_cumplio ? a.texto : h.revisados >= 5 ? h.frase : null;
  return v.panel({ titulo: 'Lo que tú le das', sub: `Lo que cambia tu ganancia al mes, ${m.contra}` }, leyenda, crea('ul.p-ac-ops', null, filas), ojo && crea('p.v-nota', null, ojo), apagadas(k.alternativas.filter((y) => ['adicional', 'al_cumplir', 'descuento_menor', 'menos_dias'].includes(y.clave) && !y.aplica && !(y.clave in t.ajustes)), m));
}
const APAGADA = { adicional: 'Solo en lo adicional que compre', al_cumplir: 'Al final, si cumple', descuento_menor: 'Un descuento más chico', menos_dias: 'Menos días', pago_rapido: 'Que pague antes', otra_linea: 'Que te compre otra línea', menos_flete: 'Que recoja en la sucursal' };
/** Las que no se pueden, con su porqué. */
const apagadas = (l) => l.length > 0 && crea('div.p-ac-apagadas', null, crea('h3', null, l.length === 1 ? 'Opción que no aplica aquí' : 'Opciones que no aplican aquí'), crea('ul', null, l.map((y) => crea('li', null, crea('b', null, APAGADA[y.clave]), ' ', y.por_que_no))));

// ------------------------------------------------------------------ lo que le pides a cambio
function loQueLePides(m, t, cuentas, vivo, cajas) {
  const { x, r, c, k } = m, pago = m.alt('pago_rapido'), flete = m.alt('menos_flete'), otra = m.alt('otra_linea'), montos = {}, laOtra = () => t.otra ?? { linea: otra.linea, monto: 10000 };
  // Lo que vale cada cosa dentro de este trato, esté puesta o no
  const vale = (que) => cuentas({ ...t, base: t.base === 'nada' ? 'pide' : t.base, ...(que === 'pago' ? { pago: t.pago ?? 0 } : que === 'recoge' ? { recoge: true } : { otra: laOtra() }) }).pasos.find((y) => y.clave === que).valor;
  const cambia = (hazlo) => (si) => { if (t.base === 'nada' && si) t.base = 'pide'; hazlo(si); vivo(); };
  const fila = (k, { titulo, nota, prendido, alCambiar, cifra, abajo, control }) => crea('li', { datos: { si: prendido ? '' : null } }, crea('label.v-llave.p-ac-mas', null, crea('span', null, titulo, crea('small', null, nota)), montos[k] = crea('strong', null, cifra, crea('small', null, abajo)), crea('input', { type: 'checkbox', role: 'switch', checked: prendido, datos: { foco: `mas-${k}` }, onchange: (ev) => alCambiar(ev.target.checked) })), prendido && control);
  const tarda = x.paga_en_realidad, unidad = r.hoy.cascada, porPieza = unidad.renglones?.find((y) => y.clave === 'flete');
  const HACE = {
    recoge: () => flete?.aplica && fila('recoge', { titulo: 'Recoge en la sucursal', nota: m.uno && porPieza ? `Llevárselo te cuesta ${precioDe(Math.abs(porPieza.valor))} por ${m.u}. Solo lo ganas si de veras te ahorras ese flete` : 'Solo lo ganas si de veras te ahorras ese flete', prendido: t.recoge, alCambiar: cambia((si) => { t.recoge = si; }), cifra: conSigno(vale('recoge')), abajo: 'al mes' }),
    pago: () => pago?.aplica && fila('pago', { titulo: t.pago ? `Paga a ${t.pago} días` : 'Paga de contado', nota: `Hoy ${r.hoy.plazo_sin_confirmar ? `paga a los ${numero(r.hoy.plazo)} días` : `tiene ${numero(r.hoy.plazo)} días de crédito`}${tarda ? ` y paga a los ${numero(tarda.dias)}. Esta cuenta usa los ${numero(r.hoy.plazo)}` : '. Se calcula sobre todo lo que compra'}`, prendido: t.pago !== null, alCambiar: cambia((si) => { t.pago = si ? 0 : null; }), cifra: conSigno(vale('pago')), abajo: 'al mes',
      control: r.hoy.plazo > 15 && desliza({ nombre: 'Días para pagar', valor: t.pago ?? 0, min: 0, max: r.hoy.plazo - 5, paso: 5, formato: (n) => (n ? `${n} días` : 'De contado'), alMover: (n) => { t.pago = n; vivo('mas'); } }) }),
    otra: () => { if (!otra?.aplica) return null; const o = laOtra(), l = otra.lineas.find((y) => y.linea === o.linea), tope = Math.max(50000, Math.ceil((otra.monto_mes * 1.6) / 10000) * 10000);      // con aire, para que quepa la marca de «Quedas igual»
      return fila('otra', { titulo: `Te compra ${l.nombre.toLowerCase()}`, nota: `De cada $100 te quedan ${precioDe(l.deja_pct)}. ${l.ya_compra_mes ? `Hoy te compra ${monto(l.ya_compra_mes)} al mes` : 'Hoy no te compra esta línea'}`, prendido: !!t.otra, alCambiar: cambia((si) => { t.otra = si ? { ...o } : null; }), cifra: conSigno(vale('otra')), abajo: `por ${monto(o.monto)}`,
        control: t.otra && [otra.lineas.length > 1 && crea('div.p-ac-lineas', { role: 'group', 'aria-label': 'Qué línea' }, otra.lineas.map((y) => crea('button', { type: 'button', 'aria-pressed': String(y.linea === t.otra.linea), datos: { foco: `linea-${y.linea}` }, onclick: () => { t.otra.linea = y.linea; vivo(); } }, y.nombre))), desliza({ nombre: 'Compra adicional al mes', nota: 'Sin IVA', valor: t.otra.monto, min: 5000, max: tope, paso: 5000, formato: monto, marca: t.base === 'pide' && t.pago === null && !t.recoge && k.pide.cambio_mes < 0 ? { valor: otra.monto_mes, texto: `Quedas igual: ${monto(otra.monto_mes)}` } : null, alMover: (n) => { t.otra.monto = n; vivo('mas'); } })] }); },
  };
  const vencido = x.cliente.vencido > 0 && fila('vencido', { titulo: 'Paga lo vencido', nota: 'El trato empieza cuando pague', prendido: t.vencido && t.base !== 'nada', alCambiar: cambia((si) => { t.vencido = si; }), cifra: monto(x.cliente.vencido), abajo: 'con IVA' });
  // al mover un control de aquí solo cambian los montos: el control se queda en su lugar
  const pie = crea('div.p-ac-pie'), alPie = () => pie.replaceChildren(crea('div.v-suma', null, crea('span', null, `Así quedas al mes, ${m.contra}`), crea('b', null, conSigno(cuentas().cambio))), v.boton({ texto: 'Contestar con este trato', icono: 'mensaje', alTocar: () => contestaCon(m, t) }));
  cajas.alDia = () => {
    for (const k of ['recoge', 'pago', 'otra']) if (montos[k]) montos[k].replaceChildren(conSigno(vale(k)), crea('small', null, k === 'otra' ? `por ${monto(laOtra().monto)}` : 'al mes'));
    const titulo = montos.pago?.parentNode.firstChild; if (titulo) titulo.firstChild.textContent = t.pago ? `Paga a ${t.pago} días` : 'Paga de contado';
    if (!c.compu) alPie();
  };
  if (!c.compu) alPie();
  return v.panel({ titulo: 'Lo que le pides a cambio', sub: !vencido && !t.pides.length ? null : t.base === 'nada' ? `Si de todos modos le das ${m.dias ? 'más días' : 'un descuento'}, pídele algo de esto` : 'Cada condición que actives se suma al trato' }, vencido && [crea('h3.p-ac-rotulo', null, 'Antes de empezar'), crea('ul.p-ac-pides', null, vencido), t.pides.length > 0 && crea('h3.p-ac-rotulo', null, 'Lo que te suma al mes')], crea('ul.p-ac-pides', null, t.pides.map((k) => HACE[k]())), apagadas([pago, flete, otra].filter((y) => y && !y.aplica)), !c.compu && t.base !== 'nada' && pie);
}

/** El deslizador de siempre. Si su marca cae cerca de una orilla, el texto se acomoda hacia adentro para que no se corte. */
function desliza(o) {
  const nodo = v.deslizador(o), f = o.marca ? (o.marca.valor - o.min) / (o.max - o.min) : 0.5;
  if (f < 0.3 || f > 0.7) nodo.querySelector('.v-desliza-via em').dataset.orilla = f < 0.5 ? 'inicio' : 'final';
  return nodo;
}

// ------------------------------------------------------------------ ajustar lo que le das
const TITULO = (m) => ({ pide: 'Como lo pide', nada: m.alt('una_vez') ? `Resuelve la aclaración, no ${m.dias ? 'los días' : 'el precio'}` : 'Déjalo como está', adicional: 'Solo en lo adicional que compre', al_cumplir: 'Al final, si cumple', descuento_menor: 'Un descuento más chico', menos_dias: 'Menos días de los que pide' });
/** En «La cuenta» se puede mover más allá de lo que pide el cliente. */
const esMas = (m, p) => !!p && (m.dias ? p.plazo > m.r.pide.plazo : p.descuento_pct > m.r.pide.descuento_pct);
/** De dónde a dónde se puede mover lo que se le da. */
function limites(m, p) {
  const { r } = m, campo = m.dias ? 'plazo' : 'descuento_pct', de = m.dias ? r.hoy.plazo : r.hoy.descuento_pct, pide = m.dias ? r.pide.plazo : r.pide.descuento_pct, va = p[campo] ?? pide;
  return { campo, de, pide, va, tope: Math.max(pide, va), paso: m.dias ? 5 : Number.isInteger(va * 2) ? 0.5 : 0.1, desde: m.dias ? de + 5 : Math.floor(de * 2) / 2 + 0.5 };
}
const seAjusta = (m, q, p) => { if (!p || !(m.uno || m.dias)) return false; const { tope, desde } = limites(m, p); return tope > desde || (q === 'adicional' && m.uno); };
function ajusta(m, t, cuentas, vivo) {
  const { r, k, base, s } = m, q = t.base, p = loQueDa(t), QUE = {
    de_mas: 'Es más de lo que pide. No tienes por qué darle tanto.', pide: m.dias ? 'Los días que pide. Muévelos y mira qué cambia.' : 'El descuento que pide, en todo lo que compra. Muévelo y mira qué cambia.',
    nada: m.alt('una_vez')?.que_es ?? `Nada de lo que pide te conviene hoy. Se queda con ${m.dias ? 'sus días' : 'su precio'}.`,
    adicional: `Lo que ya te compra sigue como hoy. El precio nuevo va en lo adicional que compre${m.x.meses > 1 ? `. Al terminar los ${mesesEnLetra(m.x.meses)} ves cuánto fue` : ''}.`, al_cumplir: `Paga el precio de hoy. Al terminar ${m.x.meses === 1 ? 'el mes' : `los ${mesesEnLetra(m.x.meses)}`} le devuelves la diferencia, solo si llegó a lo que prometió.`,
    descuento_menor: 'Un descuento más chico, en todo lo que compra.', menos_dias: 'Le das más días que hoy, pero menos de los que pide.' }[esMas(m, p) ? 'de_mas' : q];
  const controles = [];
  if (p && (m.uno || m.dias)) {
    const { campo, de, pide, va, tope, paso, desde } = limites(m, p), igual = m.alt('descuento_menor');
    const muestra = (n) => (m.dias ? `${n} días` : `${porciento(n)}, a ${precioDe(simula(base, s, { ...loQueDa(t), descuento_pct: n }).renglones[0].precio)}`);
    const enTodo = q === 'pide' || q === 'descuento_menor', marca = m.dias ? null : enTodo && igual?.aplica && igual.vale_mes > 0 && igual.descuento_pct > de && igual.descuento_pct < pide && igual.descuento_pct !== k.tope_pct ? { valor: igual.descuento_pct, texto: `Quedas igual: ${porciento(igual.descuento_pct)}` } : k.tope_pct !== null && k.tope_pct < pide ? { valor: k.tope_pct, texto: `Sin bajar del mínimo: ${porciento(k.tope_pct)}` } : null;
    if (tope > desde) controles.push(desliza({ nombre: m.dias ? 'Días para pagar' : 'Descuento', nota: m.dias ? `Hoy tiene ${numero(de)}` : r.hoy.descuento_pct ? `Hoy tiene ${porciento(de)}` : 'Hoy paga la lista', valor: va, min: desde, max: tope, paso, formato: muestra, marca, alMover: (n) => {
      // Moverle a «como lo pide» ya es otro trato: se pasa a su renglón y el de lo que pide se queda para comparar
      if (enTodo || q === 'menos_dias') { const otro = m.dias ? 'menos_dias' : 'descuento_menor', b = n === pide ? 'pide' : otro; if (b !== 'pide') { t.ajustes[b] = { ...t.ajustes[b], [campo]: n }; if (!t.orden.includes(b)) t.orden.push(b); } t.base = b; }
      else t.ajustes[q] = { ...t.ajustes[q], [campo]: n };
      vivo('ajuste');
    } }));
    // Al soltarlo, si ya es otro trato, el panel de la computadora toma su nombre
    const entrada = controles[0]?.querySelector('input'); if (entrada && m.c.compu) { entrada.dataset.foco = 'mueve-lo-que-das'; entrada.addEventListener('change', () => { if (t.base !== q) vivo(); }); }
  }
  if (q === 'adicional' && m.uno) {
    const hoy = r.hoy.volumen, van = r.pide.volumen, paso = van - hoy > 1500 ? 10 : van - hoy > 400 ? 5 : 1, min = hoy - paso * Math.floor((hoy * 0.2) / paso), max = min + paso * Math.floor((van - paso - min) / paso);
    controles.push(desliza({ nombre: `Desde cuántos ${enPluralDe(m.u)} al mes`.replace('cuántos', /a$/.test(m.u) ? 'cuántas' : 'cuántos'), nota: `Promete ${numero(van)}`, valor: p.desde_volumen ?? hoy, min, max, paso, formato: numero, marca: { valor: hoy, texto: r.hoy.temporada ? `El año pasado, ${numero(hoy)}` : `Compra ${numero(hoy)} al mes` }, alMover: (n) => { t.ajustes.adicional = { ...t.ajustes.adicional, desde_volumen: n }; vivo('ajuste'); } }));
  }
  const cab = m.c.compu && crea('header.v-panel-cab', null, crea('div', null, crea('h2', null, esMas(m, p) ? 'Más de lo que pide' : TITULO(m)[q]), crea('p', null, QUE)));
  return m.c.compu ? [cab, ...controles, comoQueda(m, t, cuentas())] : [v.panel({}, crea('p.p-ac-que', null, QUE), controles), v.panel({ clase: 'p-ac-queda-caja' }, comoQueda(m, t, cuentas()))];
}
const enPluralDe = (u) => piezas(2, u).replace(/^\S+ /, '');

/** Cómo quedas con el trato: contra hoy, si no compra más, y contra darle lo que pide. */
function comoQueda(m, t, k) {
  const N = NOMBRE_PASO(m, t), tono = (n) => (Math.round(n) < 0 ? 'mal' : Math.round(n) > 0 ? 'bien' : null), abajo = k.semaforo?.motivos.find((y) => y.clave === 'abajo_del_minimo' || y.clave === 'sin_contribucion'), q = cuentaDe(m, t, k), dif = Math.round(k.cambio) - Math.round(k.pide);      // de las cifras que se ven, para que cuadren a la vista
  if (t.base === 'nada') return crea('div.p-ac-queda', null, v.datos([{ nombre: `Al mes, ${m.contra}`, valor: '$0', nota: 'no cambia nada' }, { nombre: 'Si le das lo que pide', valor: conSigno(k.pide), tono: tono(k.pide), nota: `al mes, ${m.contra}` }]));
  const si = m.sube ? (m.uno ? `Si llega a ${numero(m.r.pide.volumen)}` : 'Si compra lo que promete') : 'Con este trato', no = m.uno ? siComproLoMismo(m.r) : 'Si no compra más';
  return crea('div.p-ac-queda', null,
    k.pasos.length > 1 ? v.cuenta({ renglones: k.pasos.map((y) => ({ nombre: N[y.clave], valor: conSigno(y.valor) })), total: { nombre: `${si}, al mes ${m.contra}`, valor: conSigno(k.cambio) }, despues: m.sube ? [{ nombre: no, valor: conSigno(k.no_sube), tono: tono(k.no_sube) }] : null })
      : v.datos([{ nombre: si, valor: conSigno(k.cambio), tono: tono(k.cambio), nota: m.tempo ? 'al mes' : 'al mes, contra hoy' }, m.sube && { nombre: no, valor: conSigno(k.no_sube), tono: tono(k.no_sube), nota: loQueDa(t).alcance === 'al_cumplir' ? 'no le devuelves nada' : m.tempo ? 'al mes' : 'al mes, contra hoy' }].filter(Boolean)),
    abajo && v.motivo({ texto: abajo.texto, tono: 'mal' }),
    dif !== 0 && crea('p.p-ac-contra', null, `Son ${monto(Math.abs(dif))} ${dif > 0 ? 'más' : 'menos'} al mes que si le dices que sí a todo.`),
    q && v.verCuenta(q));
}

// ================================================================== cuando no hay nada que negociar
/** «Volumen por tres meses» se lee mejor como «Le pediste volumen por tres meses». */
const pediste = (t = '') => (t ? t.replace(/^Volumen/, 'Le pediste volumen').replace(/\.?$/, '.') : '');
/** Las últimas que se autorizaron y ya se pueden revisar: qué se pidió a cambio y si cumplieron. */
function loQueSePidio(e, c) {
  const h = una(e.base, 'historial', () => historial(e.base)), l = h.lista.filter((y) => ['cumplio', 'no_cumplio', 'en_curso'].includes(y.estado)).slice(0, 6), porEmpezar = h.lista.filter((y) => y.estado === 'por_empezar').length;
  const ESTADO = { cumplio: ['Cumplió', 'bien'], no_cumplio: ['No cumplió', 'mal'] }, de = (y) => ESTADO[y.estado] ?? (y.ritmo ? (y.ritmo.va === 'bien' ? ['Va bien', 'bien'] : ['Va atrasado', 'cuidado']) : ['Apenas empieza', 'gris']);
  return l.length > 0 && v.panel({ titulo: 'Lo que pediste a cambio y si cumplieron', sub: 'Las últimas que autorizaste' }, v.cambios(l.map((y) => { const [dice, tono] = de(y); return { nombre: `${corto(y.cliente.nombre)}: ${dice.toLowerCase()}`, texto: `${pediste(y.solicitud.decision.condicion)} ${(y.ritmo?.texto ?? y.texto).replace(/^Va (atrasado|bien)[.:] /, '').replace(/^./, (z) => z.toUpperCase())}`, tono, href: c.liga('descuento', y.id) }; })),
    porEmpezar > 0 && crea('p.v-nota', null, `${mayuscula(enLetra(porEmpezar, 'una'))} más ${porEmpezar === 1 ? 'todavía no empieza' : 'todavía no empiezan'}.`), v.boton({ texto: 'Ver todo el historial', icono: 'historial', href: c.liga('historial') }));
}
function sinPendientes(e, c) {
  const k = comoCumplen(e.base);
  return [
    v.frase({ cuando: mayuscula(c.reloj.larga(c.dia)), titulo: 'No hay nada que negociar hoy.', texto: k.alcanza ? `${k.texto} Por eso conviene dar el precio solo en lo adicional que compren.` : 'Cuando un vendedor pida un descuento, aquí sale qué pedirle a cambio y cuánto vale.', cuenta: enCuenta(k.cuenta, c) }),
    loQueSePidio(e, c) || v.panel({}, v.vacio({ icono: 'si', titulo: 'Todo contestado', texto: 'Cuando llegue otra solicitud, aquí armas el trato.' })),
  ];
}
/** En qué va una solicitud que ya se contestó: se le ofreció y falta que acepte, falta la firma, ya aceptó y falta que pague, ya va a empezar o ya corre. Solo cuando arranca se dice que ya quedó el trato.
 *  y: lo que regresa cumplimiento(). */
function enQueVa(s, e, c, y) {
  if (esDeDias(s)) { const a = `A ${corto(y.cliente.nombre)}`; return s.decision.estado === 'rechazada' ? { titulo: `${a} no le dan más días.`, texto: s.decision.condicion } : { titulo: `${a} le dan ${numero(s.decision.plazo)} días para pagar.`, texto: y.estado === 'por_empezar' && y.vigencia ? `Empiezan en ${elMes(c, y.vigencia.desde)}.` : y.ritmo?.texto ?? y.texto }; }
  const d = s.decision, quien = corto(y.cliente.nombre), r = laGuardada(e.base, s), ofrecio = !comoLoPide(e.base, s, r.propuesta), pct = d.plazo && s.tipo === 'plazo' ? `${numero(d.plazo)} días` : d.descuento_pct ? porciento(d.descuento_pct) : 'un descuento';
  // La condición sin lo que falta: eso se dice aparte, una sola vez
  const trato = mayuscula(enCorto(e, s, { ...r, falta: null })), debe = /vencido/.test(d.falta ?? ''), empieza = y.vigencia ? `empieza en ${elMes(c, y.vigencia.desde)}` : 'empieza el mes que sigue', junta = (...l) => l.filter(Boolean).join(' ');
  if (d.estado === 'rechazada') return { titulo: `A ${quien} ya le dijiste que no.`, texto: d.condicion || y.texto };
  if (faltaFirma(d)) return { titulo: `${aFirmar(e.base, s)}.`, texto: quienFirma(d), firma: true };
  if (esperaRespuesta(s)) return { titulo: `Le ofreciste ${pct} a ${quien}. Falta que acepte.`, texto: junta(trato, debe ? 'Si acepta, empieza cuando pague lo vencido.' : 'Si acepta, empieza el mes que sigue.'), botones: true };
  if (y.estado === 'cumplio' || y.estado === 'no_cumplio') return { titulo: `${quien} ${y.estado === 'cumplio' ? 'sí' : 'no'} cumplió el trato.`, texto: junta(trato, y.texto) };
  const leDio = ofrecio ? `${quien} aceptó.` : `Le dijiste que sí a ${quien}.`;
  if (y.estado === 'por_empezar' && d.falta) return { titulo: `${leDio} Falta ${d.falta}.`, texto: junta(trato, mientrasEspera(y, c)) };
  if (y.estado === 'por_empezar') return { titulo: y.se_puso_al_corriente !== null ? `${quien} ya pagó lo vencido. El trato ${empieza}.` : `${leDio} El trato ${empieza}.`, texto: junta(trato) };
  return { titulo: `Con ${quien} ya quedó el trato.`, texto: junta(trato, y.se_puso_al_corriente !== null && 'Ya pagó lo vencido.', y.ritmo?.texto ?? y.texto) };
}
/** La liga de una solicitud que ya se contestó. */
function yaContestada(s, e, c, lista) {
  const y = una(e.base, `cumplio-${s.id}`, () => cumplimiento(e.base, s)), no = s.decision.estado === 'rechazada', sigue = lista.find((z) => !e.esperan[z.id]) ?? lista[0], va = enQueVa(s, e, c, y);
  // Al guardar la respuesta, la pantalla cambia: se sube para que se vea en qué quedó
  if (c.mem.negociando === s.id) { c.mem.negociando = null; requestAnimationFrame(() => scrollTo(0, 0)); }
  return [
    v.frase({ cuando: `${mayuscula(c.reloj.larga(c.dia))}`, titulo: va.titulo, texto: va.texto, acciones: va.botones ? aceptoONo(e, c, s).map((b, i) => { if (i) b.classList.add('claro'); return b; }) : [sigue && v.boton({ texto: `Seguir con ${corto(sigue.cliente.nombre)}`, icono: 'cambio', tipo: 'fuerte', href: c.liga('cambio', sigue.id) }), v.boton({ texto: no ? 'Ver la solicitud' : ['cumplio', 'no_cumplio'].includes(y.estado) ? 'Ver qué pasó' : 'Ver cómo va', icono: 'historial', tipo: 'claro', href: c.liga('descuento', s.id) })].filter(Boolean) }),
    (va.botones || va.firma) && crea('p.p-ac-sigue', null, v.enlace({ texto: 'Ver los mensajes', icono: 'mensaje', alTocar: () => { v.quitaAviso(); abreMensajes(e, c, s); } }), va.botones && sigue && v.enlace({ texto: `Seguir con ${corto(sigue.cliente.nombre)}`, punta: true, href: c.liga('cambio', sigue.id) })),
    v.rejilla('una', loQueSePidio(e, c)),
  ];
}

// ================================================================== estilos
const CSS = `
.p-ac-cual { display: flex; align-items: center; justify-content: space-between; gap: 10px; margin-bottom: 7px; }
.p-ac-cual-boton { display: inline-flex; align-items: center; gap: 7px; min-width: 0; min-height: 34px; padding: 5px 12px 5px 14px !important; border-radius: 99px; background: #fff !important; box-shadow: var(--s-panel); color: var(--azul) !important; font-size: var(--t2) !important; font-weight: 600 !important; text-align: left; line-height: 1.25; position: relative; }
.p-ac-cual-boton::after { content: ''; position: absolute; inset: -5px 0; } .p-ac-cual-boton .v-sim { width: 12px; height: 12px; rotate: 90deg; }
.p-ac-frase + * { margin-top: 0 !important; } .p-ac-frase .v-boton { white-space: nowrap; }
.p-ac-leyenda { margin: 0 0 4px !important; } .p-ac-leyenda i.palo { background: var(--tinta); } .p-ac-leyenda i.p-ac-lleno, .p-ac-leyenda i.p-ac-vacio { width: 11px; height: 11px; border-radius: 50%; background: var(--sec); } .p-ac-leyenda i.p-ac-vacio { background: #fff; box-shadow: inset 0 0 0 2.5px var(--sec); }
.p-ac-ops { container: ops / inline-size; margin: 0 -10px !important; }
.p-ac-ops li { position: relative; } .p-ac-ops li + li::before { content: ''; position: absolute; top: 0; left: 40px; right: 10px; height: 1px; background: var(--raya); }
.p-ac-ops li:has([aria-pressed=true])::before, .p-ac-ops li:has([aria-pressed=true]) + li::before { display: none; }
.p-ac-op { display: grid; width: 100%; grid-template: "o q s" auto ". v v" auto ". a a" auto / 20px minmax(0, 1fr) auto; gap: 3px 10px; align-items: center; padding: 10px !important; text-align: left; border-radius: 15px; transition: background .15s; }
.p-ac-op[aria-pressed=true] { background: var(--azul-fondo); position: relative; z-index: 1; }
.p-ac-op-bola { grid-area: o; width: 20px; height: 20px; border-radius: 50%; background: #fff; box-shadow: inset 0 0 0 1.75px #8FA6BF; } .p-ac-op[aria-pressed=true] .p-ac-op-bola { box-shadow: inset 0 0 0 6px var(--azul); }
.p-ac-op > b { grid-area: q; font-weight: 600; letter-spacing: -.015em; line-height: 1.3; } .p-ac-op > strong { grid-area: s; font-weight: 700; letter-spacing: -.02em; font-variant-numeric: tabular-nums; white-space: nowrap; }
.p-ac-op strong[data-tono=mal] { color: var(--rojo); } .p-ac-op strong[data-tono=bien] { color: var(--verde-hondo); }
.p-ac-op-no { flex-basis: 100%; color: var(--ambar); } .p-ac-sigue { display: flex; flex-wrap: wrap; gap: 2px 22px; margin: -6px 0 14px !important; }
.p-ac-op-abajo { grid-area: a; display: flex; flex-wrap: wrap; gap: 1px 10px; font-size: var(--t2); color: var(--sec); line-height: 1.36; }
.p-ac-via { grid-area: v; display: block; height: 20px; padding: 0 7px; } .p-ac-via > span { position: relative; display: block; height: 100%; } .p-ac-via i { position: absolute; top: 50%; }
.p-ac-via > span::before { content: ''; position: absolute; top: calc(50% - 3px); left: -7px; right: -7px; height: 6px; border-radius: 3px; background: #DCE7F3; }
.p-ac-via-mal { left: -7px; width: calc(var(--hoy) + 7px); height: 6px; margin-top: -3px; border-radius: 3px 0 0 3px; background: var(--g-rojo-claro); }
.p-ac-via-tramo { height: 4px; margin-top: -2px; background: #8FA6BF; } .p-ac-via-tramo[data-tono=bien] { background: var(--g-verde); } .p-ac-via-tramo[data-tono=mal] { background: var(--g-rojo); }
.p-ac-via-hoy { left: var(--hoy); width: 2.5px; height: 22px; margin: -11px 0 0 -1.25px; border-radius: 2px; background: var(--tinta); box-shadow: 0 0 0 1.5px #fff; }
.p-ac-via-si, .p-ac-via-no { width: 13px; height: 13px; margin: -6.5px 0 0 -6.5px; border-radius: 50%; background: #8FA6BF; box-shadow: 0 0 0 2px #fff; transition: left .18s var(--ease); } .p-ac-via-si[data-tono=bien] { background: var(--g-verde); } .p-ac-via-si[data-tono=mal] { background: var(--g-rojo); }
.p-ac-via-no { background: #fff; box-shadow: inset 0 0 0 2.75px #8FA6BF, 0 0 0 1.5px #fff; } .p-ac-via-no[data-tono=bien] { box-shadow: inset 0 0 0 2.75px var(--g-verde), 0 0 0 1.5px #fff; } .p-ac-via-no[data-tono=mal] { box-shadow: inset 0 0 0 2.75px var(--g-rojo), 0 0 0 1.5px #fff; }
.p-ac-apagadas { margin-top: 12px; padding-top: 12px; border-top: 1px solid var(--raya); font-size: var(--t2); color: var(--ter); } .p-ac-apagadas h3 { font-size: var(--t2); font-weight: 600; color: var(--sec); } .p-ac-apagadas li { margin-top: 5px; } .p-ac-apagadas b { font-weight: 600; } .p-ac-apagadas b::after { content: '.'; }
.p-ac-rotulo { font-size: var(--t2); font-weight: 600; color: var(--sec); margin-bottom: 8px !important; } .p-ac-pides + .p-ac-rotulo { margin-top: 4px; padding-top: 13px; border-top: 1px solid var(--raya); } .p-ac-ajustar { display: inline-flex; align-items: center; gap: 5px; margin-left: auto; color: var(--azul); font-weight: 600; white-space: nowrap; } .p-ac-ajustar .v-sim { width: 14px; height: 14px; }
.p-ac-pides > li + li { border-top: 1px solid var(--raya); } .p-ac-pides > li { padding: 9px 0; } .p-ac-pides > li:first-child { padding-top: 0; } .p-ac-pides .v-desliza { margin-top: 10px; }
.p-ac-mas { gap: 12px; } .p-ac-mas > span { flex: 1; min-width: 0; line-height: 1.32; } .p-ac-mas > strong { font-weight: 700; text-align: right; letter-spacing: -.02em; font-variant-numeric: tabular-nums; white-space: nowrap; } .p-ac-mas small { line-height: 1.36; letter-spacing: 0; }
.p-ac-lineas { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 8px; } .p-ac-lineas button { min-height: 36px; padding: 0 12px; border-radius: 99px; background: var(--celda); color: var(--sec); font-size: var(--t2); font-weight: 600; } .p-ac-lineas button[aria-pressed=true] { background: var(--azul-fondo); color: var(--azul); box-shadow: inset 0 0 0 1.5px var(--azul); }
.v-desliza-via em[data-orilla] { translate: none; transform: none; } .v-desliza-via em[data-orilla=inicio] { left: -8px; right: auto; } .v-desliza-via em[data-orilla=final] { left: auto; right: -8px; }
.p-ac-pie { display: grid; gap: 4px; margin-top: 2px; } .p-ac-apagadas + .p-ac-pie { margin-top: 14px; } .p-ac-pie .v-boton { width: 100%; }
.p-ac-trato { display: grid; gap: 18px; } .p-ac-trato > * { margin: 0 !important; min-width: 0; } .p-ac-trato .v-panel-cab h2 { font-size: var(--t5); letter-spacing: -.025em; } .p-ac-trato-pie .v-boton { width: 100%; }
.p-ac-que { color: var(--sec); } .p-ac-que + .v-desliza, .v-panel > .v-desliza + .v-desliza { margin-top: 16px; }
.p-ac-queda { display: grid; gap: 10px; justify-items: start; } .p-ac-queda > .v-datos, .p-ac-queda > .v-cuenta { width: 100%; margin: 0 !important; } .p-ac-contra { font-size: var(--t2); color: var(--sec); }
@container ops (min-width: 600px) { .p-ac-op { grid-template: "o q v s" auto "o a v s" auto / 20px minmax(0, 1fr) minmax(180px, 250px) 84px; column-gap: 14px; padding-block: 9px !important; } .p-ac-op > strong { text-align: right; font-size: 16px; } .p-ac-op-bola { align-self: center; } }
@media (hover: hover) { .p-ac-op:not([aria-pressed=true]):hover { background: #F5F9FE; } .p-ac-lineas button:hover { color: var(--azul); } }
@media (max-width: 999px) { .p-ac-frase .v-frase-acciones .v-boton { flex: 1; } }
@media (min-width: 1000px) { .p-ac-trato { position: sticky; top: 16px; } .p-ac-cual { justify-content: flex-start; gap: 14px; margin-bottom: 9px; } }
`;
function ponEstilosDeCambio() {
  if (document.getElementById('estilos-precios-cambio')) return;
  document.head.append(crea('style', { id: 'estilos-precios-cambio' }, CSS));
}
