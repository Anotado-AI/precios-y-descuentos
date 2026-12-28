// Copia de la app «Precios y descuentos» de Anotado. No se edita aquí: para cambiar esta pantalla, lee «Cómo se cambia algo» en PANTALLAS.md.
// La hoja para contestar una solicitud. La abren Solicitudes, La cuenta y A cambio. Nada se anota hasta que la persona lo guarda.
import * as v from '../piezas/componentes.js';
import { analiza, decide, esDeDias, simula } from '../../motor/logica.js';
import { pideFirma, siNoCompraMas, sugiereOtraVez } from '../../motor/seguimiento.js';
import { cifrasDe, comoLoPide, condicionEnCorto, datosParaPlantilla, fuentesDe, hayOtroProveedor, listaDePrecios, llena, paraCobranza, paraFacturar, paraLaDireccion, propuestaDe, respuestaEscrita, respuestaFija, textoParaCliente } from '../../motor/textos.js';
import { conSigno, corto, crea, pila, mayuscula, monto, una, nota, noAcepto, numero, porciento, elMes, enLetra, enPalabras, enPocas, TONO } from './comun.js';

/** La respuesta que se propone: la misma en la ficha, en A cambio y aquí. Si ya le ofreciste algo y no aceptó, es otra. */
export const sugerida = (e, c, s) => una(e.base, `sugerida-${s.id}`, () => sugiereOtraVez(e.base, s));
/** «8% solo en lo que pase de 900 rollos en los tres meses (300 al mes). Empieza cuando pague lo vencido.» */
export const enCorto = (e, s, r) => condicionEnCorto(e.base, s, r);
const sinEmpieza = (t) => t.replace(/\. Empieza cuando .*$/, '').replace(/\.$/, '');
/** ¿Es lo mismo que ya le ofreciste y no aceptó? */
export const yaSeLoOfreci = (e, s, propuesta) => !!s.no_acepto && !!propuesta && sinEmpieza(enCorto(e, s, { estado: 'autorizada', propuesta })) === sinEmpieza(s.no_acepto.condicion);
export { esDeDias };
/** Las que siguen por contestar: primero las que piden decidir, después las que esperan un dato y al final las que decide cobranza. */
export const porContestar = (e) => { const va = (x) => (esDeDias(x.solicitud) ? 2 : e.esperan[x.id] ? 1 : 0); return [...e.bandeja.lista].sort((x, y) => va(x) - va(y)); };
/** «a tu vendedor, al cliente y a facturación» */
const enFila = (l) => (l.length > 1 ? `${l.slice(0, -1).join(', ')} y ${l.at(-1)}` : l[0]);
/** Lo que se anota. respuestas: [{ s, r, escritos }]; escritos, lo que la persona le cambió a los textos. Con varias a la vez es una sola captura, para que «Deshacer» las regrese juntas. La propuesta se guarda tal cual,
 *  para volver a armar los mismos mensajes. aviso: lo que dice al guardar, si no es lo mismo que queda anotado. */
export function guarda(e, c, respuestas, aviso) {
  const datos = { respuestas: respuestas.map(({ s, r, escritos }) => ({ solicitud: s.id, decision: { ...decide(e.base, s, { ...r, condicion: enCorto(e, s, r) }).decision, propuesta: r.propuesta ?? {}, ...(!esDeDias(s) && r.estado !== 'rechazada' && !comoLoPide(e.base, s, r.propuesta) && { propone: true }), ...(escritos && Object.keys(escritos).length && { escritos }) } })) };
  const uno = respuestas[0], quien = corto(e.base.clientes.get(uno.s.cliente).nombre), que = () => enCorto(e, uno.s, uno.r).replace(/^./, (x) => x.toLowerCase()).replace(/\.$/, '');

  const loDado = () => (uno.s.renglones.length === 1 && Object.keys(uno.r.propuesta ?? {}).every((k) => k === 'descuento_pct') ? `${porciento(uno.r.propuesta?.descuento_pct ?? uno.s.renglones[0].descuento_pedido_pct)} a ${quien}` : `a ${quien} ${sinEmpieza(que())}`), todas = respuestas.every(({ s, r }) => r.estado !== 'rechazada' && !r.falta?.includes(FIRMA) && comoLoPide(e.base, s, r.propuesta));
  const dice = respuestas.length > 1 ? `${todas ? 'Autorizaste' : 'Contestaste'} ${enLetra(respuestas.length)} solicitudes: ${respuestas.map(({ s }) => corto(e.base.clientes.get(s.cliente).nombre)).join(' y ')}`
    : esDeDias(uno.s) ? (uno.r.estado === 'rechazada' ? `Cobranza no le dio más días a ${quien}` : `Cobranza le dio a ${quien} ${que()}`)
    : uno.r.estado === 'rechazada' ? `Le dijiste que no a ${quien}` : uno.r.falta?.includes(FIRMA) ? `Le pediste a la dirección general la firma para darle ${loDado()}` : comoLoPide(e.base, uno.s, uno.r.propuesta) ? `Le autorizaste un descuento a ${quien}: ${que()}` : `Le ofreciste a ${quien} ${que()}`;
  return c.anota({ clase: 'respuesta', datos, dice, aviso: aviso ?? (respuestas.length > 1 ? 'Guardadas. Falta mandar los mensajes de cada una.' : dice) });
}

/** Un precio abajo del mínimo no lo firma quien dirige ventas: la respuesta sale con esa condición. */
const FIRMA = 'que firme la dirección general', CONVIENE = 'Te conviene';
const conFirma = (base, s, r) => (r.estado === 'rechazada' || r.falta?.includes(FIRMA) || !pideFirma(base, s, r.propuesta) ? r : { ...r, estado: 'autorizada con condición', falta: [r.falta, FIRMA].filter(Boolean).join(' y ') });

/** La respuesta que ya se guardó, para volver a armar sus mensajes. Si ya empezó, o si el cliente ya aceptó, deja de ser una propuesta aunque falte que pague. */
export function laGuardada(base, s) {
  const d = s.decision, no = d.estado === 'rechazada';
  // «Que acepte» no va en los mensajes: la contrapropuesta ya se lo pregunta
  return { estado: d.estado, propuesta: propuestaDe(base, s), falta: (d.falta ?? '').replace(/^que acepte( y )?/, '') || null, desde: d.vigencia_desde ?? null, empezo: !no && ((!d.falta && d.dia < base.hoy) || (!!d.propone && !d.espera_respuesta && !d.falta?.includes(FIRMA))), escritos: d.escritos };
}
/** ¿Se le ofreció algo y falta que conteste el cliente? */
export const esperaRespuesta = (s) => !!s.decision?.espera_respuesta && !s.decision.falta.includes(FIRMA);
/** Los dos botones para anotar qué contestó el cliente. Si no aceptó, la solicitud vuelve a la lista para contestarle otra vez. */
export function aceptoONo(e, c, s) {
  const quien = corto(e.base.clientes.get(s.cliente).nombre), que = sinEmpieza(s.decision.condicion).replace(/^./, (x) => x.toLowerCase());
  return [v.boton({ texto: 'Aceptó', icono: 'si', tipo: 'fuerte', foco: `acepto-${s.id}`, alTocar: () => c.anota({ clase: 'acepta', datos: { solicitud: s.id, si: true }, dice: `${quien} aceptó ${que}` }) }),
    v.boton({ texto: 'No aceptó', icono: 'no', foco: `no-acepto-${s.id}`, alTocar: () => c.anota({ clase: 'acepta', datos: { solicitud: s.id, si: false }, dice: `${quien} no aceptó ${que}`, aviso: `${quien} no aceptó. Su solicitud regresó a la lista para que le contestes otra vez.` }) })];
}
/** Los tres textos de una respuesta que ya se guardó, para mandarlos después. */
export const abreMensajes = (e, c, s) => contesta(e, c, s, laGuardada(e.base, s), { guardada: true });

/** La hoja de quien pide más días: el recado para cobranza, con lo que cuesta, y abajo lo que contestó. Aquí no se dice si conviene: eso lo sabe quien cobra. */
function deDias(e, c, s) {
  const quien = corto(e.base.clientes.get(s.cliente).nombre), anota = (estado) => { hoja.cierra(); guarda(e, c, [{ s, r: { estado, propuesta: {}, falta: null } }]); };
  const hoja = v.abreHoja({ titulo: 'Lo decide cobranza', sub: `${quien} pide ${numero(s.plazo_pedido)} días para pagar`,
    cuerpo: crea('div.p-msj', null, nota('Mándale este mensaje a quien lleva la cobranza y anota aquí qué contestó. Incluye tu ganancia: no se lo reenvíes al cliente.'), v.mensaje({ texto: paraCobranza(c.textos.plantillas, e.base, s), medios: ['whatsapp', 'copiar'] })),
    botones: [v.boton({ texto: 'Dijo que no', icono: 'no', aria: 'Cobranza dijo que no', alTocar: () => anota('rechazada') }), v.boton({ texto: 'Dijo que sí', icono: 'si', tipo: 'fuerte', aria: 'Cobranza dijo que sí', alTocar: () => anota('autorizada') })] });
  return hoja;
}

/** Abre la hoja. Con `r` va directo a los textos de esa respuesta; sin ella, primero pregunta qué contestas. guardada: solo enseña los textos, sin volver a guardar. */
export function contesta(e, c, s, r = null, { guardada = false } = {}) {
  ponEstilos();
  if (esDeDias(s)) return deDias(e, c, s);
  const base = e.base, a = analiza(base, s), quien = corto(a.cliente.nombre), vendedor = a.vendedor?.id == null ? null : a.vendedor.nombre, el = vendedor ? pila(vendedor) : 'tu vendedor', P = c.textos.plantillas, trae = vendedor ? `Lo trae ${vendedor}` : 'No tiene vendedor';
  const debe = a.cliente.vencido > 0 ? 'que pague lo vencido' : null, propuesta = s.decision ? null : sugerida(e, c, s), mandados = new Set(), escritos = { ...r?.escritos }; let guardo = guardada;
  const hoja = v.abreHoja({ titulo: `Contéstale a ${quien}`, sub: trae, cuerpo: v.espera(3), alCerrar: () => { if (mandados.size && !guardo) v.aviso(`Mandaste el mensaje, pero no guardaste la respuesta. ${quien} sigue por contestar.`, { tono: 'mal' }); } });

  const uno = a.renglones.length === 1, r0 = a.renglones[0], promete = a.renglones.some((x) => x.pide.volumen > x.hoy.volumen), cambia = (p) => simula(base, s, p).cambio_mes;

  function pregunta() {
    const no = propuesta.estado === 'rechazada', sinDatos = propuesta.estado === 'sin_datos', directa = !no && !sinDatos && comoLoPide(base, s, propuesta.propuesta), rechazo = noAcepto(s);
    const comoPide = conFirma(base, s, directa ? propuesta : { estado: debe ? 'autorizada con condición' : 'autorizada', propuesta: {}, falta: debe }), abajo = simula(base, s, {}).renglones.some((x) => x.abajo_del_minimo);
    // Cada opción dice qué es y, abajo, lo que cambia al mes: si compra lo que promete y si no compra más. Las cifras van en columna, para comparar las opciones de un vistazo
    const tono = (n) => (n === null ? 'gris' : n < -0.5 ? 'mal' : n > 0.5 ? 'bien' : 'gris'), temporada = uno && r0.hoy.temporada, caso = (cuando, n) => crea('span.p-op-caso', { datos: { tono: tono(n) } }, cuando, crea('b', null, conSigno(n)));
    const alMes = (p) => { const n = p === null ? 0 : cambia(p); return n === null || !promete || p === null ? crea('span.p-op-mes', { datos: { tono: tono(n) } }, n === null ? 'Falta su costo para saber cuánto cambia' : enPalabras(n)) : [caso(uno ? `Si llega a ${numero(r0.pide.volumen)}` : 'Si compra lo que promete', n), caso(temporada ? 'Si compra lo del año pasado' : 'Si no compra más', siNoCompraMas(base, s, p))]; };
    const cual = (texto, marca) => [texto, marca && [' ', crea('span.p-op-mejor', { datos: { tono: marca === CONVIENE ? null : 'bien' } }, marca)]], n = cambia({}), firma = comoPide.falta?.includes(FIRMA);
    // Por qué va primero la contrapropuesta, cuando con lo que pide también ganas
    const mia = directa || no || !promete ? null : cambia(propuesta.propuesta), cuesta = mia === null ? 0 : -siNoCompraMas(base, s, propuesta.propuesta), costaba = -siNoCompraMas(base, s, {});
    const porque = mia === null || !(n > 0.5) || mia <= n ? null : `${propuesta.si_no_acepta ? 'Las dos te convienen. ' : ''}Si cumple, la primera te deja ${monto(mia - n)} más al mes que la segunda. Si ${temporada ? 'compra lo del año pasado' : 'no compra más'}, ${cuesta < 0.5 ? (a.vencido ? 'quedas como hoy' : 'no te cuesta') : `te cuesta ${monto(cuesta)} y no ${monto(costaba)}`}.`;
    hoja.pon({ titulo: `Contéstale a ${quien}`, sub: trae, cuerpo: v.panel({ titulo: '¿Qué le dices?', sub: rechazo ? `Ya le ofreciste ${rechazo.completo} y no aceptó.` : porque ?? 'Lo que cambia tu ganancia al mes' }, v.opciones([
      !directa && !no && !sinDatos && { texto: cual(rechazo ? 'Otra contrapropuesta' : 'Contrapropuesta', CONVIENE), nota: [enCorto(e, s, propuesta), alMes(propuesta.propuesta)], icono: 'cambio', alTocar: () => textos(propuesta) },
      { texto: cual('Sí, como lo pide', directa && propuesta.estado !== 'sin_datos' ? CONVIENE : propuesta.si_no_acepta && 'También ganas'), nota: [enCorto(e, s, { ...comoPide, falta: debe }), alMes({}), abajo && crea('span.p-op-mes', { datos: { tono: 'mal' } }, `Queda abajo de tu mínimo${firma ? ' y lo firma la dirección general' : ''}`)], icono: abajo || n < -0.5 ? 'aviso' : 'si', alTocar: () => textos(comoPide) },
      { texto: cual('Dile que no', no && CONVIENE), nota: ['Se queda en el precio de hoy', alMes(null)], icono: 'no', alTocar: () => textos({ estado: 'rechazada', propuesta: {}, falta: null }) },
      { texto: 'Me falta un dato', nota: `Pídeselo a ${el} y contesta después`, icono: 'reloj', alTocar: () => dato() },
    ].filter(Boolean))) });
  }

  /** Lo que hay que ver antes de mandarla: que ya se lo ofreciste, o que le das más de lo que pide y ganas menos que con la sugerida. */
  function ojo(r) {
    if (guardada || r.estado === 'rechazada') return null;
    const otra = propuesta.estado !== 'rechazada' && propuesta !== r && !yaSeLoOfreci(e, s, propuesta.propuesta) ? propuesta : null, dif = otra ? cambia(otra.propuesta) - cambia(r.propuesta) : 0, ya = yaSeLoOfreci(e, s, r.propuesta);
    const suya = otra && (comoLoPide(base, s, otra.propuesta) ? 'lo que pide' : enPocas(s, { ...otra.propuesta, descuento_pct: otra.propuesta.descuento_pct ?? r0.pide.descuento_pct }) || 'la contrapropuesta que te conviene'), conOtra = otra && ya ? ` Ahora te conviene ofrecerle ${suya}.` : otra && dif > 0.5 ? ` Con ${suya} ganas ${monto(dif)} más al mes.` : propuesta.estado === 'rechazada' ? ' Te conviene más decirle que no.' : '';
    const x = simula(base, s, r.propuesta), mas = a.renglones.some((y, i) => x.renglones[i].descuento_pct > y.pide.descuento_pct + 0.001), texto = ya ? 'Ya le ofreciste esto y no aceptó.' : mas ? 'Es más de lo que pide.' : null;
    return texto && crea('div.p-msj-firma', { datos: { tono: 'cuidado' } }, crea('span', null, `${texto}${conOtra}`), otra && conOtra && v.boton({ texto: 'Ver esa', chico: true, foco: 'la-sugerida', alTocar: () => textos(otra) }));
  }

  /** Los tres textos de una respuesta: para el vendedor, para el cliente y para quien factura. */
  async function textos(r, para = 'vendedor') {
    const no = r.estado === 'rechazada', acuerdo = !no && (r.empezo || comoLoPide(base, s, r.propuesta)), espera = r.falta?.includes(FIRMA), condicion = enCorto(e, s, r), meses = r.propuesta?.meses ?? a.meses, desde = guardada ? r.desde : r.falta ? null : base.mesHoy + 1;
    const cuando = no || desde === null ? null : { de: elMes(c, desde), a: elMes(c, desde + meses - 1) }, factura = paraFacturar(P, base, s, r, cuando), escrito = r.empezo ? null : respuestaEscrita(c.textos.respuestas_al_vendedor, base, s, r, corto);      // la que ya viene escrita se lo ofrece: cuando acepta ya no sirve
    // Con más de tres productos los textos no los enlistan: su precio, uno por uno, va aparte
    const lista = !no && !espera && s.renglones.length > 3 ? listaDePrecios(base, s, r.propuesta) : null;
    const OPCIONES = [{ id: 'vendedor', nombre: 'Vendedor' }, { id: 'cliente', nombre: 'Cliente' }, factura && { id: 'factura', nombre: 'Facturación' }, lista && { id: 'lista', nombre: 'Precios' }].filter(Boolean).map((x) => ({ ...x, nombre: mandados.has(x.id) ? [x.nombre, v.icono('si')] : x.nombre }));
    const { texto } = para === 'vendedor' ? await c.ia.redacta({ clave: `respuesta/${s.id}`, escrito, plantilla: () => respuestaFija(P, base, s, r), cifras: cifrasDe(...fuentesDe(base, s, r.propuesta), condicion) }) : { texto: para === 'cliente' ? textoParaCliente(P, base, s, r, cuando) : para === 'lista' ? lista : factura };
    const NOTA = { vendedor: `Solo para ${el}. ${base.ganancia_al_vendedor === false ? 'No incluye tu ganancia ni tu precio mínimo.' : 'Incluye tu ganancia, pero no tu precio mínimo.'}`, cliente: `${no ? 'Le explica que no.' : espera ? 'Todavía no le ofrece nada: solo le dice que lo estás viendo.' : !acuerdo ? 'Es una propuesta, no un acuerdo.' : r.falta ? 'Le dice que sí, y qué falta para empezar.' : 'Le confirma el acuerdo.'} No incluye tu mínimo ni tu ganancia.`, factura: espera ? 'Le pide esperar hasta que firme la dirección general.' : acuerdo ? 'Para quien actualiza los precios en tu sistema.' : 'Mándalo cuando el cliente acepte.', lista: 'Precio de cada producto, sin IVA. Se lo puedes mandar al cliente y a facturación: no incluye tu mínimo ni tu ganancia.' };
    // Lo que la persona escribió vale mientras el precio sea el mismo: si la lista cambió, sale el texto nuevo
    const clave = `${para}/${condicion}${no ? '' : `/${simula(base, s, r.propuesta).renglones[0].precio}`}`, papel = v.mensaje({ texto: escritos[clave] ?? texto, medios: ['whatsapp', 'copiar'], alMandar: () => { mandados.add(para); const b = hoja.dialogo.querySelector(`[data-foco="seg-${para}"]`); if (b && !b.querySelector('svg')) b.append(v.icono('si')); } });
    // Lo que la persona le cambie a un texto se queda aunque vea los otros
    papel.querySelector('textarea').addEventListener('input', (ev) => { escritos[clave] = ev.target.value; });
    hoja.pon({
      titulo: no ? `A ${quien} le ${guardada ? 'dijiste' : 'dices'} que no` : espera ? `Falta la firma para ${quien}` : acuerdo && !comoLoPide(base, s, r.propuesta) ? `Tu trato con ${quien}` : acuerdo ? `A ${quien} le ${guardada ? 'dijiste' : 'dices'} que sí` : `Contrapropuesta para ${quien}`, sub: espera ? enCorto(e, s, { ...r, falta: r.falta.replace(/( y )?que firme la dirección general/, '') || null }) : condicion, regresar: guardada || r === directo ? null : pregunta,
      cuerpo: crea('div.p-msj', null, ojo(r), espera && crea('div.p-msj-firma', null, crea('span', null, 'Abajo de tu mínimo: lo firma la dirección general.'), v.boton({ texto: 'Pedir la firma', chico: true, foco: 'pide-firma', alTocar: () => firma(r) })), v.segmentos({ nombre: 'Para quién es el texto', opciones: OPCIONES, elegida: para, alCambiar: (id) => textos(r, id) }), nota(NOTA[para]), papel),
      botones: guardada ? null : [v.boton({ texto: 'Guardar la respuesta', icono: 'si', tipo: 'fuerte', alTocar: () => { guardo = true; hoja.cierra(); guarda(e, c, [{ s, r, escritos }], alGuardar(r, { no, acuerdo, espera, factura })); } })],
    });
  }

  /** Lo que dice al guardar: guardar no manda nada, así que dice a quién falta mandársela. */
  function alGuardar(r, { no, acuerdo, espera, factura }) {
    if (espera) return `Guardada. ${quien} todavía no tiene este precio. ${mandados.has('firma') ? 'Falta que firme la dirección general.' : 'Falta pedirle la firma a la dirección general.'}`;
    const falta = [!mandados.has('vendedor') && `a ${el}`, !mandados.has('cliente') && 'al cliente', factura && acuerdo && !mandados.has('factura') && 'a facturación'].filter(Boolean), luego = factura && !acuerdo && !mandados.has('factura') ? ' A facturación, cuando acepte.' : '';
    return `Guardada. ${falta.length ? `Falta mandarla ${enFila(falta)}.` : no ? 'Ya la mandaste.' : 'Ya mandaste los mensajes.'}${luego}`;
  }

  /** El recado para la dirección general. Al regresar siguen los otros tres textos. */
  const firma = (r) => hoja.pon({ titulo: 'Pide la firma', sub: `El precio de ${quien} queda abajo del mínimo`, regresar: () => textos(r), cuerpo: crea('div.p-msj', null, nota('Para la dirección general. Incluye tu precio mínimo: no se lo reenvíes al cliente.'), v.mensaje({ texto: paraLaDireccion(P, base, s, r), medios: ['whatsapp', 'copiar'], alMandar: () => mandados.add('firma') })) });

  /** Falta un dato: se le pide al vendedor y la solicitud espera, al final de la lista. */
  function dato(cual) {
    const D = P.pide_un_dato, hay = [hayOtroProveedor(s) && 'cotizacion', a.cliente.en_aclaracion > 0 && 'reclamo', a.cliente.vencido > 0 && 'pago', 'pedido'].filter(Boolean);
    if (!cual) return hoja.pon({ titulo: '¿Qué te falta?', sub: `Para contestarle a ${quien}`, regresar: pregunta, cuerpo: v.panel({}, v.opciones(hay.map((k) => ({ texto: mayuscula(D[k].que), icono: 'mensaje', alTocar: () => dato(k) })))) });
    const texto = llena(D[cual].texto, { ...datosParaPlantilla(base, s), vendedor: vendedor ? pila(vendedor) : 'Hola', cliente: quien, vencido: monto(a.cliente.vencido) });
    return hoja.pon({ titulo: `Pídeselo a ${el}`, sub: mayuscula(D[cual].que), regresar: () => dato(), cuerpo: crea('div.p-msj', null, v.mensaje({ texto, medios: ['whatsapp', 'copiar'] })),
      botones: [v.boton({ texto: 'Esperar el dato', icono: 'reloj', tipo: 'fuerte', alTocar: () => { guardo = true; hoja.cierra(); c.anota({ clase: 'dato', datos: { solicitud: s.id, que: D[cual].que }, dice: `Le pediste a ${el} ${D[cual].que}, para contestarle a ${quien}` }); } })] });
  }
  const directo = r && (guardada ? r : conFirma(base, s, r));
  if (r) textos(directo); else pregunta();
  return hoja;
}
export { TONO };

/** La hoja de los mensajes: el texto se desliza adentro de su papel y los botones se quedan siempre a la vista, aunque el texto sea largo o la pantalla chica. */
const CSS = `
.v-hoja-cuerpo:has(> .p-msj) { display: flex; flex-direction: column; min-height: 0; overflow-y: auto; }
.p-msj { flex: 0 1 auto; display: flex; flex-direction: column; gap: 10px; min-height: 270px; } .p-msj > * { flex: none; } .p-msj > .v-nota { margin: 0; }
.p-msj > .v-mensaje { flex: 0 1 auto; display: flex; flex-direction: column; gap: 10px; min-height: 0; } .p-msj .v-dos { flex: none; }
.p-msj .v-mensaje-papel { flex: 0 1 auto; display: flex; min-height: 0; padding: 10px; }
.p-msj textarea { flex: 1; min-height: 76px; resize: none; overflow-y: auto; overscroll-behavior: contain;
  background: linear-gradient(#fff 30%, rgb(255 255 255 / 0)) center top / 100% 34px no-repeat local, linear-gradient(rgb(255 255 255 / 0), #fff 70%) center bottom / 100% 34px no-repeat local, linear-gradient(rgb(20 60 40 / .16), transparent) center top / 100% 9px no-repeat scroll, linear-gradient(transparent, rgb(20 60 40 / .16)) center bottom / 100% 9px no-repeat scroll, #fff; }
.p-msj .v-segmentos button .v-sim { display: inline-block; width: 13px; height: 13px; margin-left: 4px; vertical-align: -2px; color: var(--verde-hondo); }
.p-msj-firma { display: flex; align-items: center; gap: 10px; padding: 9px 10px 9px 14px; border-radius: 14px; background: var(--rojo-fondo); font-size: var(--t2); line-height: 1.35; } .p-msj-firma[data-tono=cuidado] { background: var(--ambar-fondo); } .p-msj-firma > span { flex: 1; } .p-msj-firma > .v-boton { flex: none; }
.v-opciones .p-op-mes { display: block; margin-top: 2px; font-weight: 600; color: var(--sec); } .v-opciones .p-op-mes[data-tono=mal] { color: var(--rojo); } .v-opciones .p-op-mes[data-tono=bien] { color: var(--verde-hondo); }
.v-opciones .p-op-caso { display: flex; justify-content: space-between; gap: 10px; } .v-opciones .p-op-caso b { flex: none; white-space: nowrap; font-weight: 600; font-variant-numeric: tabular-nums; } .v-opciones :not(.p-op-caso) + .p-op-caso, .v-opciones .p-op-caso:first-of-type { margin-top: 3px; } .v-opciones .p-op-caso[data-tono=mal] b { color: var(--rojo); } .v-opciones .p-op-caso[data-tono=bien] b { color: var(--verde-hondo); }
.v-opciones .p-op-mejor { display: inline-block; padding: 1px 8px; border-radius: 9px; background: var(--azul-fondo); color: var(--azul); font-size: 12px; font-weight: 600; vertical-align: 1px; } .v-opciones .p-op-mejor[data-tono=bien] { background: var(--verde-fondo); color: var(--verde-hondo); }
.v-opciones button:has(.p-op-mes[data-tono=mal], .p-op-caso:first-of-type[data-tono=mal]) > .v-sim:first-child { color: var(--rojo); }
@media (max-width: 350px) { .p-msj .v-segmentos button { padding: 0 6px; } .p-msj-firma { flex-wrap: wrap; } }
`;
function ponEstilos() { if (!document.getElementById('estilos-precios-contestar')) document.head.append(crea('style', { id: 'estilos-precios-contestar' }, CSS)); }
