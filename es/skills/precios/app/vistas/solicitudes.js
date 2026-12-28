// Copia de la app «Precios y descuentos» de Anotado. No se edita aquí: para cambiar esta pantalla, lee «Cómo se cambia algo» en PANTALLAS.md.
// Solicitudes: qué está esperando respuesta, qué cambia si dices que sí y qué te conviene contestar. Y la ficha de cada una.
import * as v from '../piezas/componentes.js';
import * as g from '../piezas/graficas.js';
import { cumplimiento, historial, paraRenegociar } from '../../motor/logica.js';
import { alDecirNo, darloOPerderlo, porVer, precedente, precioEnCero, quienAutoriza, siDicesQueSi } from '../../motor/seguimiento.js';
import { comoLoPide } from '../../motor/textos.js';
import { abreMensajes, aceptoONo, contesta, enCorto, esDeDias, esperaRespuesta, guarda, porContestar, sugerida } from './contestar.js';
import { acuerdo, aFirmar, loQuePide, suVencido, compraba, condicionDe, conSigno, contraQue, corto, crea, elMes, enCuenta, enLetra, enPalabras, enPocas, espera, faltaFirma, ICONO, mayuscula, mientrasEspera, monto, noAcepto, nota, numero, pideEnCorto, piezas, pila, porciento, precioDe, puntos, que, quienFirma, semaforoEnCorto, siComproLoMismo, siglas, TONO, una, verCuenta, yaNoLlega, yaPago } from './comun.js';

export function solicitudes(e, c) {
  c.mem.contestada = null;
  const lista = porContestar(e), abre = (id) => { if (!c.compu) return c.ve('solicitud', id); c.mem.elegida = id; return c.pinta(); };
  const elegida = lista.find((x) => x.id === c.mem.elegida) ?? lista[0], n = lista.length, tuyas = lista.filter((x) => !e.esperan[x.id] && !esDeDias(x.solicitud)), listas = tuyas.length, primera = tuyas[0];
  if (!n) return sinPendientes(e, c);
  const r = una(e.base, 'si', () => siDicesQueSi(e.base)), quien = primera && corto(primera.cliente.nombre);
  const titulo = !primera ? `${n === 1 ? 'Una solicitud espera' : `${mayuscula(enLetra(n))} solicitudes esperan`} ${lista.every((x) => esDeDias(x.solicitud)) ? 'lo que decida cobranza' : lista.some((x) => esDeDias(x.solicitud)) ? 'un dato o lo que decida cobranza' : 'un dato que ya pediste'}.` : listas === 1 ? `${quien} espera tu respuesta.` : `${mayuscula(enLetra(listas))} solicitudes esperan tu respuesta. Empieza por ${quien}.`;
  // El número de la pestaña cuenta también las que decide cobranza: aquí se dice cuántas son
  const deCobranza = primera ? lista.filter((x) => esDeDias(x.solicitud)).length : 0, texto = [r.texto, deCobranza && (deCobranza === 1 ? 'Una más la decide cobranza.' : `Otras ${enLetra(deCobranza)} las decide cobranza.`)].filter(Boolean).join(' ');
  return [
    v.frase({ cuando: mayuscula(c.reloj.larga(c.dia)), titulo, texto, cuenta: r.texto && enCuenta(r.si_cumplen.cuenta, c, r.prometen ? { nota: `${r.solicitudes === 1 ? 'Si no compra' : 'Si nadie compra'} más de lo que compra hoy, son ${conSigno(r.si_no_suben.total)}.` } : {}) }),
    v.rejilla('lista-ficha',
      crea('div.v-pila', null,
        conPunta(v.lista({ titulo: 'Por contestar', sub: `Lo que cambia al mes si dices que sí${r.prometen ? ' y cumplen' : ''}`, columnas: { nombre: 'Cliente', micro: 'Pide y mínimo', monto: 'Si dices que sí' }, filas: lista.map((x) => renglon(x, e, c, { elegida: c.compu && x.id === elegida.id, primera: x.id === primera?.id, abre })) }), c),
        juntas(lista, e, c), porFirmar(e, c), hoyContestaste(e, c), pendientesDeAntes(e, c)),
      v.soloCompu(fichaDe(elegida, e, c, 'lado'))),
  ];
}

function renglon(x, e, c, { elegida, primera, abre }) {
  const r = x.renglones[0], falta = e.esperan[x.id], no = noAcepto(x.solicitud), n = x.casos?.cumple.cambio_mes, una_ = x.renglones.length === 1 && x.tipo === 'precio';
  return {
    id: x.id, nombre: c.compu ? x.cliente.nombre : corto(x.cliente.nombre), elegido: elegida, alTocar: () => abre(x.id), estado: falta ? 'detenido' : null,
    monto: x.casos ? crea('span', { datos: { tono: Math.round(n) === 0 ? null : n < 0 ? 'mal' : 'bien' } }, conSigno(n)) : '',
    motivo: esDeDias(x.solicitud) ? { texto: 'Lo decide cobranza', tono: 'gris', icono: 'reloj' } : falta ? { texto: 'Esperas un dato', tono: 'cuidado', icono: 'reloj' } : { texto: semaforoEnCorto(x), tono: TONO[x.semaforo.color], icono: ICONO[x.semaforo.color] },
    contexto: falta ? mayuscula(falta.que) : no ? `No aceptó ${no.corto}` : loQuePide(x),
    micro: una_ && r.minimo !== null && r.costo !== null ? g.microPrecio({ costo: r.costo, minimo: r.minimo, pedido: r.pide.precio, lista: r.lista }) : null,
    boton: { texto: esDeDias(x.solicitud) ? 'A cobranza' : 'Contestar', fuerte: primera && !c.compu, alTocar: () => contesta(e, c, x.solicitud) },
  };
}

/** En el celular el renglón abre la ficha, y se dice con una punta junto al nombre. En la computadora la ficha ya está al lado. */
function conPunta(lista, c) { if (!c.compu) for (const x of lista.querySelectorAll('button.v-r-nombre')) x.append(v.icono('punta')); return lista; }

/** Las que se pueden autorizar de una vez, tal como las piden: ganas aunque compren lo que suelen cumplir, y no falta nada: ni pago, ni reclamo, ni firma, ni dato. Los días para pagar tampoco: los decide cobranza.
 *  Una contrapropuesta nunca entra aquí: se contesta sola, con su condición. */
function juntas(lista, e, c) {
  const l = lista.filter((x) => !esDeDias(x.solicitud) && x.semaforo.color === 'verde' && !e.esperan[x.id] && !(x.cliente.en_aclaracion > 0)).map((x) => ({ x, r: sugerida(e, c, x.solicitud) })).filter(({ r }) => r.estado === 'autorizada' && !r.falta && !Object.keys(r.propuesta).length), n = enLetra(l.length);
  if (l.length < 2) return null;
  return v.panel({ titulo: `Puedes autorizar ${n} como las piden`, sub: 'Quedan arriba del mínimo y no tienen saldo vencido. Ganas más que hoy aunque solo compren lo que tus clientes suelen cumplir.' }, puntos(l.map(({ x, r }) => ({ nombre: corto(x.cliente.nombre), texto: `${enCorto(e, x.solicitud, r)} ${r.porque}`, tono: 'bien', href: c.liga('solicitud', x.id) }))),
    v.boton({ texto: `Autorizar las ${n}`, icono: 'si', alTocar: () => guarda(e, c, l.map(({ x, r }) => ({ s: x.solicitud, r }))) }));
}

/** Lo que se contestó y todavía no es un trato, porque falta que el cliente acepte o que firme la dirección general. Trae los botones para anotarlo. Nulo si ya no espera a ninguno de los dos. */
function enEspera(e, c, s) {
  const d = s.decision, quien = corto(e.base.clientes.get(s.cliente).nombre); if (!d) return null;
  if (faltaFirma(d)) return { titulo: aFirmar(e.base, s), en_lista: aFirmar(e.base, s), texto: quienFirma(d), corto: quienFirma(d), botones: [v.boton({ texto: 'Ya lo firmaron', icono: 'si', tipo: 'fuerte', foco: `firma-${s.id}`, alTocar: () => c.anota({ clase: 'firma', datos: { solicitud: s.id }, dice: `La dirección general firmó el descuento de ${quien}` }) })] };
  if (!esperaRespuesta(s)) return null;
  const ofrece = condicionDe(d).replace(/^./, (x) => x.toLowerCase()), poco = enPocas(s, d.propuesta);
  return { titulo: 'Esperas su respuesta', en_lista: `Esperas la respuesta de ${quien}`, texto: `Todavía no es un acuerdo. Le ofreciste ${ofrece}`, corto: `Le ofreciste ${poco ? `${poco}.` : ofrece} Todavía no es un acuerdo.`, botones: aceptoONo(e, c, s) };
}
/** Un renglón de lo contestado: qué dijiste, en qué va y sus botones. ligas: lo que se puede hacer con él. */
function hecho({ icono, tono, titulo, texto, botones, ligas }) {
  const i = v.icono(icono); if (tono) i.dataset.tono = tono;
  return crea('div.p-hecho', null, crea('p', null, i, crea('span', null, titulo && crea('b', null, titulo), texto)), botones && crea('div.p-anota', null, botones), ligas?.length > 0 && crea('div.p-ligas', null, ligas));
}

/** Cada respuesta de hoy, con lo último que se anotó de ella: si aceptó o si ya firmaron. De las que se contestaron dos veces sale solo la última. */
function deHoy(c) {
  const l = [];
  for (const x of c.capturas) if (x.dia === c.dia) {
    if (x.clase === 'respuesta') l.push({ ids: x.datos.respuestas.map((r) => r.solicitud), capturas: [x] });
    else if ((x.clase === 'acepta' && !x.datos.de) || x.clase === 'firma') { const id = x.datos.solicitud, y = l.findLast((z) => z.ids.includes(id)); if (y) y.capturas.push(x); else l.push({ ids: [id], capturas: [x] }); }
  }
  return l.filter((y, i) => !l.slice(i + 1).some((z) => y.ids.every((id) => z.ids.includes(id))));
}

/** Lo de hoy, con los mensajes a la mano: guardar no los manda. Si se autorizaron varias juntas, cada cliente tiene los suyos. «Quitar» deshace lo último que se anotó de esa respuesta. */
function hoyContestaste(e, c) {
  const l = deHoy(c), respuestas = c.capturas.filter((x) => x.dia === c.dia && x.clase === 'respuesta'), de = (id) => e.base.solicitudes.find((s) => s.id === id), nueva = respuestas.length > (c.mem.anotadas ?? respuestas.length) && respuestas.at(-1).datos.respuestas; c.mem.anotadas = respuestas.length;
  const panel = l.length > 0 && v.panel({ titulo: 'Lo que contestaste hoy', sub: 'La app no manda nada: los mensajes los mandas tú.' }, l.map(({ ids, capturas }) => {
    const ultima = capturas.at(-1), s = de(ids[0]), quita = v.enlace({ texto: 'Quitar', icono: 'reinicia', alTocar: () => c.quita(ultima.id) }), dice = ultima.dice.replace(/([^.])$/, '$1.'), va = ids.length === 1 && enEspera(e, c, s);
    if (!s.decision) return hecho({ icono: 'no', tono: 'cuidado', texto: `${corto(e.base.clientes.get(s.cliente).nombre)} no aceptó ${noAcepto(s)?.corto ?? 'lo que le ofreciste'}. Su solicitud regresó a la lista.`, ligas: [quita] });
    const ligas = [...ids.filter((id) => !esDeDias(de(id))).map((id) => v.enlace({ texto: ids.length > 1 ? `Mensajes de ${corto(e.base.clientes.get(de(id).cliente).nombre)}` : 'Ver los mensajes', icono: 'mensaje', alTocar: () => mensajes(e, c, de(id)) })), quita];
    return va ? hecho({ icono: 'reloj', tono: 'cuidado', titulo: va.en_lista, texto: va.corto, botones: va.botones, ligas }) : hecho({ icono: 'si', texto: ultima.clase === 'respuesta' ? dice : `${dice} ${enQueQuedo(e, c, s)}`, ligas });
  }));
  if (nueva && !esDeDias(de(nueva[0].solicitud))) setTimeout(() => mensajesEnElAviso(nueva.length > 1 ? () => { v.quitaAviso(); panel.scrollIntoView({ block: 'center', behavior: 'smooth' }); } : () => mensajes(e, c, de(nueva[0].solicitud))));
  return panel;
}
/** Cuándo empieza lo que ya se acordó. */
const enQueQuedo = (e, c, s) => { const x = cumplimiento(e.base, s); return yaPago(x, c) ?? x.texto; };
/** Lo que se mandó a firmar en días anteriores: se queda aquí hasta que se anote la firma. */
function porFirmar(e, c) {
  const l = e.base.solicitudes.filter((s) => e.decisiones[s.id] && faltaFirma(s.decision) && s.decision.dia < c.dia); if (!l.length) return null;
  return v.panel({ titulo: 'Lo que mandaste a firmar' }, l.map((s) => { const va = enEspera(e, c, s); return hecho({ icono: 'reloj', tono: 'cuidado', titulo: va.en_lista, texto: [va.corto, mientrasEspera(cumplimiento(e.base, s), c)].filter(Boolean).join(' '), botones: va.botones, ligas: [v.enlace({ texto: 'Ver los mensajes', icono: 'mensaje', alTocar: () => mensajes(e, c, s) })] }); }));
}
/** A quién esperas, cuando ya no queda nada por contestar. Nulo si a nadie. */
function aQuienEsperas(e) {
  const mias = e.base.solicitudes.filter((s) => e.decisiones[s.id] && s.decision), n = mias.filter(esperaRespuesta).length, f = mias.filter((s) => faltaFirma(s.decision)).length;
  return n + f ? `Esperas ${[n && `la respuesta de ${n === 1 ? 'un cliente' : `${enLetra(n)} clientes`}`, f && `${f === 1 ? 'una firma' : `${enLetra(f)} firmas`} de la dirección general`].filter(Boolean).join(' y ')}.` : null;
}
const mensajes = (e, c, s) => { v.quitaAviso(); abreMensajes(e, c, s); };
/** El aviso de que se guardó dice que falta mandarla. Aquí se le pone el botón que abre los mensajes, junto a «Deshacer». */
function mensajesEnElAviso(abre) { document.querySelector('.v-aviso button')?.before(crea('button.p-ver', { type: 'button', onclick: abre }, 'Ver los mensajes')); }

/** Lo que ya se autorizó y hay que voltear a ver: tratos que no empiezan y el cliente dejó de comprar o debe más, los que van atrasados y los que terminaron sin cumplir. */
function pendientesDeAntes(e, c) {
  const p = una(e.base, 'por_ver', () => porVer(e.base)), r = una(e.base, 'renegociar', () => paraRenegociar(e.base)), h = una(e.base, 'historial', () => historial(e.base)), atrasados = p.lista.filter((x) => x.atrasado);
  const filas = [
    ...h.lista.filter((x) => x.mientras && !(e.decisiones[x.id] && faltaFirma(x.solicitud.decision))).map((x) => ({ nombre: corto(x.cliente.nombre), texto: mientrasEspera(x, c), tono: 'mal', href: c.liga('descuento', x.id) })).filter((x) => x.texto).slice(0, 3),
    ...atrasados.slice(0, 3).map((x) => ({ nombre: corto(x.cliente.nombre), texto: yaNoLlega(x) ? `Ya no va a llegar: ${x.ritmo.texto.replace(/^Va atrasado\. C/, 'c').replace('para cumplir necesita comprar', 'tendría que comprar')}` : x.ritmo.texto, tono: yaNoLlega(x) ? 'mal' : 'cuidado', href: c.liga('descuento', x.id) })),
    r.total > 0 && { nombre: `${mayuscula(enLetra(r.total, 'un'))} descuento${r.total === 1 ? '' : 's'} para renegociar`, texto: r.total === 1 ? 'Ya terminó y el cliente no compró lo que prometió.' : 'Ya terminaron y los clientes no compraron lo que prometieron.', tono: 'mal', href: c.liga('historial', 'renegociar') },
  ].filter(Boolean);
  return filas.length > 0 && v.panel({ titulo: 'Seguimiento de lo ya autorizado' }, v.cambios(filas));
}

function sinPendientes(e, c) {
  const p = una(e.base, 'por_ver', () => porVer(e.base)), n = p.atrasados, esperas = aQuienEsperas(e);
  return [
    v.frase({ cuando: mayuscula(c.reloj.larga(c.dia)), titulo: 'No hay solicitudes por contestar.', texto: esperas ? esperas : n ? `${n === 1 ? 'Un cliente con descuento va atrasado' : `${mayuscula(enLetra(n, 'un'))} clientes con descuento van atrasados`} en lo que ${n === 1 ? 'prometió' : 'prometieron'} comprar.` : null }),
    v.rejilla('una', porFirmar(e, c), hoyContestaste(e, c), pendientesDeAntes(e, c) || v.panel({}, v.vacio({ icono: 'si', titulo: 'Todo contestado', texto: 'Cuando un vendedor pida un descuento, va a salir aquí con su cuenta hecha.' }))),
  ];
}

// ================================================================== la ficha de una solicitud

export const solicitud = {
  de: 'solicitudes',
  titulo: (e, c) => e.base.clientes.get(e.base.solicitudes.find((s) => s.id === c.ruta.id)?.cliente)?.nombre,
  pinta(e, c) {
    const id = c.ruta.id, x = e.bandeja.lista.find((y) => y.id === id);
    if (x) { c.mem.elegida = id; c.mem.contestada = null; return fichaDe(x, e, c, 'completa'); }
    const s = e.base.solicitudes.find((y) => y.id === id); if (!s) return null;
    c.mem.contestada = id;                                                            // «La cuenta» de la barra abre a esta misma
    // Ya se contestó: se dice qué, quién lo decidió y en qué va, y se lleva a su historia
    const quien = e.base.clientes.get(s.cliente).nombre, d = s.decision, mia = !!e.decisiones[id], no = d.estado === 'rechazada', dijo = d.estado === 'autorizada con condición' ? 'ofreció esto' : `dijo que ${no ? 'no' : 'sí'}`, va = mia && enEspera(e, c, s), ofreci = mia && !no && d.propuesta && !comoLoPide(e.base, s, d.propuesta), q = cumplimiento(e.base, s);
    const consejo = va ? { titulo: va.titulo, texto: va.texto, tono: 'cuidado', lado: crea('div.p-anota', null, va.botones) }
      : { titulo: esDeDias(s) ? (no ? 'No le dan más días' : `Le dan ${numero(d.plazo)} días para pagar`) : mia ? (ofreci ? (d.propone ? 'Aceptó lo que le ofreciste' : 'Le ofreciste esto') : `Le dijiste que ${no ? 'no' : 'sí'}`) : `Se le ${dijo}`, texto: mia ? [condicionDe(d) || (!no && mayuscula(acuerdo(s))), !no && yaPago(q, c)].filter(Boolean).join(' ') : no ? d.condicion : mayuscula(acuerdo(s)), tono: no ? 'cuidado' : 'bien' };
    return v.ficha({ titulo: quien, siglas: siglas(quien), texto: va ? 'Ya la contestaste.' : 'Esta solicitud ya está contestada.', regresar: { texto: 'Solicitudes', href: c.liga('solicitudes') }, consejo,
      acciones: [mia && !esDeDias(s) && v.boton({ texto: 'Ver los mensajes', icono: 'mensaje', alTocar: () => mensajes(e, c, s) }), v.boton({ texto: 'Ver cómo va', icono: 'historial', tipo: va ? 'suave' : 'fuerte', href: c.liga('descuento', id) })].filter(Boolean) });
  },
};

/** El nombre de pila del vendedor, o «tu vendedor» si el cliente no tiene. */
const suVendedor = (x) => (x.vendedor?.id == null ? 'tu vendedor' : pila(x.vendedor.nombre));

/** La ficha, en el orden en que se decide: qué pide, qué te conviene, qué dice el vendedor, lo que más pesa, las cifras y lo demás. */
function fichaDe(x, e, c, modo) {
  const lado = modo === 'lado', s = x.solicitud, r = x.renglones[0], varios = x.renglones.length > 1, falta = e.esperan[x.id], sug = sugerida(e, c, s), directa = sug.estado !== 'rechazada' && !Object.keys(sug.propuesta).length, vendedor = suVendedor(x), promete = x.renglones.some((y) => y.crecimiento_prometido_pct > 0);
  const dias = esDeDias(s), consejo = dias ? { titulo: 'Lo decide cobranza.', texto: x.casos ? `Con los ${numero(r.pide.plazo)} días que pide${promete ? ', si compra lo que promete,' : ''} ${enPalabras(x.casos.cumple.cambio_mes).replace(/^./, (t) => t.toLowerCase())}.${r.hoy.plazo_sin_confirmar ? ` Falta confirmar cuántos días tiene: la cuenta va contra los ${numero(r.hoy.plazo)} en que paga.` : ''}` : loQueFaltaSaber(x), tono: 'azul' }
    : falta ? { titulo: `Esperas ${falta.que}`, texto: `Se lo pediste a ${vendedor} ${c.reloj.cuando(falta.dia)}.`, tono: 'cuidado' }
    : sug.estado === 'sin_datos' ? { tono: 'azul', titulo: 'Falta el costo para recomendarte algo.', texto: 'Carga el costo del producto o el margen de su línea para ver si te conviene.' }
    : { tono: sug.estado === 'rechazada' ? 'cuidado' : directa ? 'bien' : 'azul', titulo: sug.estado === 'rechazada' ? `Dile que no. ${enCorto(e, s, sug)}` : directa ? (sug.falta ? 'Dile que sí, cuando pague lo vencido.' : 'Dile que sí.') : `Dale ${enCorto(e, s, sug).replace(/^[A-ZÁÉÍÓÚ](?=[a-záéíóú])/, (t) => t.toLowerCase())}`, texto: sug.porque };
  const acciones = [v.boton({ texto: 'La cuenta', icono: 'cuenta', href: c.liga('cuenta', x.id) }), !dias && v.boton({ texto: 'A cambio', icono: 'cambio', href: c.liga('cambio', x.id) }), v.boton({ texto: dias ? 'A cobranza' : 'Contestar', icono: 'mensaje', tipo: 'fuerte', foco: `ficha-${x.id}`, alTocar: () => contesta(e, c, s) })].filter(Boolean);
  const { pesan, demas } = loQueHayQueSaber(x, e, c, dias && x.falta === 'plazo' ? consejo.texto : falta || dias ? '' : sug.porque, !dias && sug.estado === 'rechazada'), titulo = varios ? 'Si le das lo que pide' : x.tipo === 'plazo' ? `Si le das los ${numero(r.pide.plazo)} días` : `Si le das el ${porciento(r.pide.descuento_pct)} que pide`;
  const casos = x.casos && [v.cuenta({ renglones: [
    promete && { nombre: varios ? 'Si compra todo lo que promete' : `Si compra ${numero(r.pide.volumen)}, como promete`, valor: conSigno(x.casos.cumple.cambio_mes), tono: x.casos.cumple.cambio_mes < 0 ? 'mal' : 'bien' },
    x.casos.suelen && { nombre: `Si compra ${x.casos.suelen.volumen === null ? 'lo que suelen cumplir' : `${numero(x.casos.suelen.volumen)}, como suelen cumplir`}`, valor: conSigno(x.casos.suelen.cambio_mes), tono: x.casos.suelen.cambio_mes < 0 ? 'mal' : 'bien' },
    { nombre: varios ? 'Si compra lo mismo que hoy' : siComproLoMismo(r), valor: conSigno(x.casos.no_sube.cambio_mes), tono: x.casos.no_sube.cambio_mes < 0 ? 'mal' : 'bien' },
  ].filter(Boolean) }), verCuenta(contraQue((promete ? x.casos.cumple : x.casos.no_sube).cuenta, r), c)];
  const recta = dondeCae(x, e), ofrece = loQueOfrece(x), dicho = [s.motivo && crea('blockquote.p-dicho', null, crea('b', null, `Lo que dice ${vendedor}`), s.motivo), ofrece && crea('p', null, ofrece)].filter(Boolean);
  const ficha = { modo, titulo: x.cliente.nombre, siglas: siglas(x.cliente.nombre), texto: `${varios ? loQuePide(x) : pideEnCorto(x, r.producto.nombre.replace(/^./, (t) => t.toLowerCase()))}. ${espera(x.dias_esperando)}.`, regresar: { texto: 'Solicitudes', href: c.liga('solicitudes') }, ligaFicha: { href: c.liga('solicitud', x.id) }, consejo };
  if (lado) return v.ficha({ ...ficha, secciones: [crea('div.v-ficha-pie.p-tres', null, acciones), dicho.length > 0 && crea('div', null, dicho), casos && crea('div', null, crea('h3.p-sub', null, `${titulo}, al mes`), casos), pesan.length > 0 && puntos(pesan.slice(0, 1)), (pesan.length > 1 || demas.length > 0 || varios || recta) && v.enlace({ texto: 'Lo demás que conviene saber', punta: true, href: c.liga('solicitud', x.id) })].filter(Boolean) });
  const pesa = pesan.length > 0 && v.panel({ titulo: 'Lo que más pesa' }, puntos(pesan)), cifras = casos && v.panel({ titulo, sub: 'Lo que cambia tu ganancia al mes' }, casos), resto = [demas.length > 0 && v.panel({ titulo: 'Lo demás que conviene saber' }, puntos(demas)), varios && x.tipo !== 'plazo' && losProductos(x)], suyo = dicho.length > 0 && v.panel({}, dicho), precio = recta && v.panel({}, recta);
  // En el celular va todo en ese orden. En la computadora, a la izquierda lo que dice y las cifras, y a la derecha lo que hay que saber
  return v.ficha({ ...ficha, acciones, secciones: c.compu ? [v.rejilla('mitades', crea('div.v-pila', null, suyo, cifras, precio), crea('div.v-pila', null, pesa, resto))] : [suyo, pesa, cifras, precio, ...resto].filter(Boolean) });
}

/** En una solicitud de días sin cuenta: qué dato falta y, si es cuándo paga hoy, lo que cuesta financiar el plazo completo, que no es lo que cambia. */
const loQueFaltaSaber = (x) => (x.falta === 'costo' ? 'Falta el costo para saber cuánto cambia lo que ganas.' : x.falta === 'plazo' ? `Falta saber cuándo paga hoy para decirte cuánto cambia lo que ganas.${x.dias_completos_mes ? ` Con lo que compra hoy, financiarle los ${numero(x.renglones[0].pide.plazo)} días completos te cuesta ${monto(x.dias_completos_mes)} al mes.` : ''}` : x.que_falta);
/** Lo que promete, en sus palabras y con el volumen que sí compra. Si el vendedor ya dijo la cifra, no se repite. */
function loQueOfrece(x) {
  const r = x.renglones[0], s = x.solicitud, u = r.producto.unidad, t = r.hoy.temporada, dice = s.ofrece ? `Ofrece ${s.ofrece.replace(/^./, (y) => y.toLowerCase()).replace(/\.$/, '')}. ` : '';
  if (x.renglones.length > 1) return dice.trim();
  if (!(r.pide.volumen > r.hoy.volumen)) return `No promete comprar más: ${t ? `en esos meses del año pasado compró ${piezas(t.volumen, u)} al mes` : compraba(r, u)}.`;
  const ya = s.motivo.includes(numero(r.pide.volumen)), hoy = t ? `en esos meses del año pasado compró ${numero(t.volumen)} al mes` : r.hoy.promedio > 0 ? compraba(r, ya && u) : 'hoy no lo compra';
  return ya ? `${mayuscula(hoy)}.` : `${dice || 'Promete comprar más. '}Son ${piezas(r.pide.volumen, u)} al mes; ${hoy}.`;
}

/** Dónde cae el precio que pide entre el mínimo y la lista. Si queda abajo del mínimo, también se ve desde dónde ya no ganas. */
function dondeCae(x, e) {
  if (x.tipo === 'plazo' || x.renglones.length > 1) return null;
  const r = x.renglones[0], abajo = r.minimo !== null && r.pide.precio < r.minimo, cero = (abajo || r.minimo === null) && precioEnCero(r, e.base.tasa), hoy = r.hoy.precio !== r.lista;
  const marcas = [cero && { nombre: 'Ya no ganas', valor: cero, tono: 'gris' }, { nombre: 'Pide', valor: r.pide.precio, tono: abajo ? 'mal' : 'azul' }, r.minimo !== null && { nombre: 'Mínimo', valor: r.minimo }, { nombre: hoy ? 'Hoy' : 'Paga hoy la lista', valor: r.hoy.precio, tono: 'claro' }, hoy && { nombre: 'Lista', valor: r.lista, tono: 'gris' }].filter(Boolean);
  const val = marcas.map((m) => m.valor), a = Math.min(...val), z = Math.max(...val), aire = (z - a) * 0.08;
  const dibujo = g.recta({ titulo: `Precio por ${r.producto.unidad}, sin IVA`, desde: a - aire, hasta: z + aire, minimo: r.minimo ?? undefined, marcas, formato: precioDe }), real = x.paga_en_realidad;
  // «Ya no ganas» sale con los días acordados. Si paga más tarde y con eso ya pierde, se dice aquí mismo para que no se contradigan
  return cero && real?.cambia ? [dibujo, nota(`«Ya no ganas» supone que paga a ${numero(real.plazo)} días. Como paga a los ${numero(real.dias)}, ya pierdes abajo de ${precioDe(precioEnCero({ ...r, pide: { ...r.pide, plazo: real.dias } }, e.base.tasa))}.`)] : dibujo;
}

/** Lo que hay que saber antes de contestar, en dos grupos: lo que más pesa en la respuesta y lo demás. Un renglón por tema. Lo que ya dice el consejo (`ya`) no se repite. */
function loQueHayQueSaber(x, e, c, ya = '', noConviene = false) {
  const r = x.renglones[0], uno = x.renglones.length === 1, plazo = x.tipo === 'plazo', a = x.antecedentes, vencido = x.vencido, p = una(e.base, `precedente-${x.id}`, () => precedente(e.base, x.solicitud)), rechazo = noAcepto(x.solicitud), firma = plazo || !uno ? null : quienAutoriza(e.base, { producto: r.producto.id, precio: r.pide.precio, ...e.regla_vendedor });
  const noPasa = noConviene && una(e.base, 'al_decir_no', () => alDecirNo(e.base)), aviso = (clave) => x.avisos.find((y) => y.clave === clave), motivos = x.semaforo.motivos.filter((m) => m.clave !== 'sube' && m.clave !== 'descuento_vencido'), nuevos = motivos.filter((m) => !ya.includes(m.texto.replace(/\.$/, ''))), tarde = aviso('paga_tarde') && { texto: aviso('paga_tarde').texto, tono: x.paga_en_realidad?.cambia ? 'mal' : 'cuidado', icono: 'reloj' }, direccion = e.base.firma_aparte !== false && firma?.quien === 'direccion' && r.pide.precio < r.hoy.precio;
  const pesan = [
    rechazo && { texto: `No aceptó ${rechazo.completo}.`, tono: 'cuidado', icono: 'no' },
    (nuevos.length > 0 || direccion) && { texto: [...nuevos.map((m) => m.texto), direccion && 'Lo tendría que firmar la dirección general, por escrito y con fecha de término.'].filter(Boolean).join(' '), tono: TONO[x.semaforo.color] },
    x.paga_en_realidad?.cambia && tarde,
    ...['debe', 'en_aclaracion'].map((k) => aviso(k)).filter((y) => y && !ya.includes(numero(Math.round(y.monto)))).map((y) => ({ texto: y.texto, tono: y.clave === 'debe' ? 'mal' : 'cuidado' })),
    vencido && !(a.ultima?.id === vencido.id && ya.includes('ya terminó')) && { texto: `${suVencido(vencido)}${a.ultima?.id === vencido.id ? '' : ` Esa vez ${vencido.cumplio ? 'sí' : 'no'} compró lo que prometió.`}`, tono: 'cuidado', href: c.liga('descuento', vencido.id) },
    p?.paga_menos?.firme && { texto: p.paga_menos.texto, tono: 'cuidado', icono: 'clientes', href: c.liga('margen', 'paga-menos') },
    (a.cumplio || a.no_cumplio) > 0 && { texto: a.texto, tono: a.ultima.estado === 'cumplio' ? 'bien' : 'mal', href: c.liga('descuento', a.ultima.id) },
    x.si_se_va && !(r.crecimiento_prometido_pct > 0 && x.semaforo.color === 'verde') && { texto: siLoPierdes(x, nuevos.some((m) => m.clave === 'baja')), tono: 'azul', icono: 'visita' },
    noConviene && noPasa?.casos >= 5 && { texto: noPasa.texto, tono: 'azul', icono: 'historial', href: c.liga('historial') },
  ].filter(Boolean);
  const APARTE = new Set(['debe', 'en_aclaracion', 'paga_tarde', 'descuento_vencido', ...(uno ? ['no_promete_mas'] : []), ...(ya.includes('Falta saber cuándo paga hoy') ? ['plazo_sin_confirmar'] : [])]);
  return { pesan, demas: [
    !x.paga_en_realidad?.cambia && tarde,
    firma?.quien === 'vendedor' && { texto: `${mayuscula(suVendedor(x))} lo podía dar sin preguntarte: en este producto llega hasta ${precioDe(firma.vendedor_hasta)}, ${porciento(firma.vendedor_hasta_pct)} abajo de la lista.`, tono: 'gris', icono: 'visita' },
    ...x.avisos.filter((y) => !APARTE.has(y.clave)).map((y) => ({ texto: y.texto, tono: ['temporada', 'viene_bajando', 'subio_el_costo', 'no_promete_mas'].includes(y.clave) ? 'cuidado' : 'gris', ...(y.clave === 'temporada' && { icono: 'calendario' }) })),
    !(a.cumplio || a.no_cumplio) && { texto: a.texto, tono: 'gris', icono: 'historial' },
    !plazo && p && { texto: p.texto, tono: 'gris', icono: 'clientes', href: c.liga('producto', r.producto.id) },
  ].filter(Boolean) };
}
/** Lo que cuesta darlo contra lo que se perdería, al mes. Son dos casos y no una probabilidad: esa nadie la sabe. Si paga tarde, la conclusión va con los días en que de verdad paga. dicho: lo que cuesta ya salió en el renglón de arriba. */
function siLoPierdes(x, dicho = false) {
  const q = x.si_se_va, promete = x.renglones.some((r) => r.pide.volumen > r.hoy.volumen), deja = x.renglones.length > 1 ? 'dejara esos productos' : 'dejara este producto', todo = q.con_todo && monto(q.con_todo.deja_hoy_mes), tarde = darloOPerderlo(x);
  return `${dicho && !promete && q.conviene ? '' : `${promete ? 'Si no compra más, dárselo' : 'Dárselo'} te cuesta ${monto(q.cuesta_mes)} al mes. `}${q.conviene ? `Si ${deja} perderías ${monto(q.deja_hoy_mes)}${todo ? `; si se fuera con todo, ${todo}` : ''}.` : `Es más de lo que perderías si ${deja}: ${monto(q.deja_hoy_mes)}.${todo ? ` Si se fuera con todo, perderías ${todo}.` : ''}`}${tarde ? ` ${tarde.texto}` : ''}`;
}
const losProductos = (x) => v.panel({ titulo: 'Lo que pide, producto por producto' }, v.tabla({ columnas: [{ nombre: 'Producto' }, { nombre: 'Hoy', num: true, celular: 'nota' }, { nombre: 'Pide', num: true, celular: 'principal' }, { nombre: 'Mínimo', num: true, celular: 'nota' }], filas: x.renglones.map((r) => [r.producto.nombre, precioDe(r.hoy.precio), { valor: precioDe(r.pide.precio), tono: r.pide.precio < r.minimo ? 'mal' : null }, r.minimo === null ? '' : precioDe(r.minimo)]) }));
