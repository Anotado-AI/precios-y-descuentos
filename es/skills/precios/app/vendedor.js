// La app para quien no debe ver costos. arma.mjs --sin-costos la pone en el lugar de pantallas.js, con datos que ya no traen costos, mínimos, márgenes ni fletes.
//
// Sin el costo no se sabe si un descuento conviene, así que aquí no hay recomendaciones ni colores de semáforo. Hay dos respuestas: el precio cabe en lo que
// el vendedor puede dar solo, o le tiene que preguntar a su jefe, y para eso la app le escribe el recado.
import * as v from './piezas/componentes.js';
import { elPlazo, historial as elHistorial, losProductos, mesesEnLetra, monto, numero, pesos, piezas, porciento } from '../motor/logica.js';
import { fichaDeCliente } from '../motor/seguimiento.js';
import { conArticulo, condicionEnCorto, listaDePrecios, paraFacturar, textoParaCliente } from '../motor/textos.js';
import { corto, elMes, enLetra, espera, mayuscula, nota, pideEnCorto, ponEstilos, puntos, que, siglas, una } from './vistas/comun.js';
import { botonDeAnotar, compraAlMes, corrige, nueva, ponEstilosDeCaptura } from './capturar.js';
import { estado } from './datos.js';
import { laPuedeDar, llegaHasta, loDa } from './hasta_donde.js';
const { crea } = v;

// ---------------------------------------------------------------- hasta dónde llega
const hastaDonde = (r) => llegaHasta(estado().base, r.producto.id), leToca = (a) => laPuedeDar(estado().base, a);
const alMes = (n, u) => piezas(n >= 1 ? Math.round(n) : n, u);
const ESPERA = 'la respuesta de tu jefe';

// ---------------------------------------------------------------- en qué lo pide y qué promete
const minuscula = (t) => String(t).replace(/^./, (x) => x.toLowerCase()), plazoDe = (n) => (n ? `${numero(n)} días` : 'de contado');
/** Qué cubre una solicitud, para decirlo después de «en»: «todo lo que compra», «lonas y viniles», «sábana queen» o «18 productos». productos: con su nombre. */
const cubre = (s, productos) => (s.en === 'todo' ? 'todo lo que compra' : s.en === 'linea' ? minuscula(estado().base.lineas.get(s.linea)?.nombre ?? s.linea) : losProductos(productos.map(que)));
/** Qué pide, en una línea. x: lo que regresa analiza(). */
const loQuePide = (x) => pideEnCorto(x, x.renglones.length === 1 || x.tipo === 'plazo' ? cubre(x.solicitud, x.renglones.map((r) => r.producto)) : '');
const prometeMas = (r) => r.pide.volumen > r.hoy.volumen;
/** Lo que promete contra lo que compra hoy. Nulo si no promete nada, o si promete algo distinto en cada producto: eso sale en la tabla. */
function loQuePromete(x) {
  const s = x.solicitud, r = x.renglones[0], u = r.producto.unidad, hoy = compraAlMes(x);
  if (s.promete_pesos_al_mes > 0) return `comprar ${monto(s.promete_pesos_al_mes)} al mes. ${hoy > 0 ? `Hoy compra cerca de ${monto(hoy)}.` : 'Hoy no compra nada de esto.'}`;
  return x.renglones.length > 1 || !prometeMas(r) ? null : `comprar ${alMes(r.pide.volumen, u)} al mes. ${r.hoy.volumen > 0 ? `Hoy compra ${numero(r.hoy.volumen >= 1 ? Math.round(r.hoy.volumen) : r.hoy.volumen)}.` : 'Hoy no lo compra.'}`;
}
/** El mismo número en todos, o nulo si cambia de un producto a otro. */
const igualEnTodos = (l) => (l.length && l.every((n) => Number.isFinite(n) && Math.abs(n - l[0]) < 0.06) ? l[0] : null);
/** Qué se le dio, o qué pidió si se le dijo que no: «13% en todo lo que compra» o «45 días para pagar todo lo que compra». x: un renglón del historial. */
function loQueSeLeDio(x) {
  const s = x.solicitud, d = s.decision, no = x.estado === 'rechazada', en = cubre(s, x.productos), pidio = no ? 'Pidió ' : '';
  if (s.tipo === 'plazo') { const dias = (no ? null : d.plazo) ?? s.plazo_pedido; return `${pidio}${dias ? `${numero(dias)} días para pagar ${en}` : `más días para pagar ${en}`}`; }
  const pct = igualEnTodos(no ? s.renglones.map((r) => r.descuento_pedido_pct) : x.descuentos?.map((y) => y.autorizado_pct) ?? s.renglones.map((r) => r.descuento_autorizado_pct ?? d.descuento_pct ?? r.descuento_pedido_pct));
  return `${pidio}${pct === null ? (no ? 'descuento' : 'Descuento') : porciento(pct)} en ${en}`;
}

// ---------------------------------------------------------------- Solicitudes
const enOrden = (e) => [...e.bandeja.lista].sort((x, y) => !!e.esperan[x.id] - !!e.esperan[y.id] || leToca(y) - leToca(x));
function solicitudes(e, c) {
  const l = enOrden(e), n = l.length, suyas = l.filter((x) => leToca(x) && !e.esperan[x.id]).length, faltan = l.filter((x) => !leToca(x) && !e.esperan[x.id]).length, cuando = mayuscula(c.reloj.larga(c.dia)), acciones = [botonDeAnotar(c)];
  if (!n) return [v.frase({ cuando, titulo: 'No hay solicitudes por contestar.', acciones }), v.panel({}, v.vacio({ icono: 'si', titulo: 'Todo contestado', texto: 'Cuando un cliente te pida un descuento, anótalo aquí y la app te dice si lo puedes dar tú.' }))];
  const elegida = l.find((x) => x.id === c.mem.elegida) ?? l[0], abre = (id) => { if (!c.compu) return c.ve('solicitud', id); c.mem.elegida = id; return c.pinta(); };
  return [
    v.frase({ cuando, titulo: `${n === 1 ? 'Una solicitud espera' : `${mayuscula(enLetra(n))} solicitudes esperan`} respuesta.`, texto: [suyas > 0 && `${mayuscula(enLetra(suyas))} ${suyas === 1 ? 'la puedes' : 'las puedes'} dar tú.`, faltan > 0 && `Pregúntale a tu jefe por ${suyas ? enLetra(faltan) : n === 1 ? 'ella' : 'todas'}: la app ya escribió el mensaje.`].filter(Boolean).join(' ') || `Ya le preguntaste a tu jefe por ${n === 1 ? 'ella' : 'todas'}.`, acciones }),
    v.rejilla('lista-ficha', v.lista({ titulo: 'Por contestar', columnas: { nombre: 'Cliente' }, filas: l.map((x) => { const falta = e.esperan[x.id], si = leToca(x); return { id: x.id, nombre: x.cliente.nombre, elegido: c.compu && x.id === elegida.id, alTocar: () => abre(x.id), estado: falta ? 'detenido' : null, motivo: falta ? { texto: `Esperas ${falta.que}`, tono: 'cuidado', icono: 'reloj' } : si ? { texto: 'La puedes dar tú', tono: 'bien' } : { texto: 'Pregúntale a tu jefe', tono: 'azul', icono: 'mensaje' }, contexto: loQuePide(x), boton: { texto: si ? 'Contestar' : 'Preguntar', alTocar: () => (si ? contesta(e, c, x) : pregunta(e, c, x)) } }; }) }), v.soloCompu(ficha(elegida, e, c, 'lado'))),
  ];
}
const solicitud = {
  de: 'solicitudes', titulo: (e, c) => e.base.clientes.get(e.base.solicitudes.find((s) => s.id === c.ruta.id)?.cliente)?.nombre,
  pinta(e, c) {
    const x = e.bandeja.lista.find((y) => y.id === c.ruta.id); if (x) return ficha(x, e, c);
    const s = e.base.solicitudes.find((y) => y.id === c.ruta.id); if (!s) return null;
    const quien = e.base.clientes.get(s.cliente).nombre, no = s.decision.estado === 'rechazada';
    return v.ficha({ titulo: quien, siglas: siglas(quien) || '·', texto: 'Esta solicitud ya está contestada.', regresar: { texto: 'Solicitudes', href: c.liga('solicitudes') }, consejo: { titulo: no ? 'Se le dijo que no.' : 'Se le autorizó.', texto: s.decision.condicion || null, tono: no ? 'cuidado' : 'bien' }, acciones: [v.boton({ texto: 'Ver cómo va', icono: 'historial', tipo: 'fuerte', href: c.liga('descuento', s.id) })] });
  },
};
function ficha(x, e, c, modo = 'completa') {
  const s = x.solicitud, r = x.renglones[0], uno = x.renglones.length === 1 && x.tipo !== 'plazo', si = leToca(x), hasta = uno ? hastaDonde(r) : null, falta = e.esperan[x.id], quien = x.cliente.nombre;
  const consejo = falta ? { titulo: `Esperas ${falta.que}.`, texto: `Se lo preguntaste ${c.reloj.cuando(falta.dia)}. No le digas que sí al cliente hasta que te conteste.`, tono: 'cuidado' }
    : si ? { titulo: 'La puedes dar tú.', texto: uno && hasta !== null ? `Llegas hasta ${pesos(hasta)} por ${r.producto.unidad} y pide ${pesos(r.pide.precio)}.` : uno ? 'No pide rebaja sobre el precio de lista.' : 'Todos los precios quedan dentro de lo que puedes dar.', tono: 'bien' }
      : { titulo: 'Pregúntale a tu jefe.', texto: x.tipo === 'plazo' ? 'Los días para pagar los decide quien lleva la cobranza, y tu jefe le pregunta. No le digas que sí al cliente hasta que te conteste.' : `${hasta !== null ? `Llegas hasta ${pesos(hasta)} por ${r.producto.unidad} y pide ${pesos(r.pide.precio)}. ` : uno ? '' : 'Hay precios abajo de lo que puedes dar. '}No le digas que sí al cliente hasta que te conteste.`, tono: 'azul' };
  const acciones = [v.boton({ texto: 'El cliente', icono: 'clientes', href: c.liga('cliente', x.cliente.id) }), si ? v.boton({ texto: 'Contestar', icono: 'mensaje', tipo: 'fuerte', foco: `f-${x.id}`, alTocar: () => contesta(e, c, x) }) : v.boton({ texto: 'Preguntar', icono: 'mensaje', tipo: 'fuerte', foco: `f-${x.id}`, alTocar: () => pregunta(e, c, x) })];
  const dicho = v.panel({}, [['Qué promete', loQuePromete(x)], ['Por cuánto tiempo', mesesEnLetra(x.meses)], ['Por qué lo pide', s.motivo], ['Qué ofrece', s.ofrece]].filter(([, y]) => String(y ?? '').trim()).map(([k, y]) => crea('p', null, v.b(`${k}: `), y)));
  const saber = [x.cliente.vencido > 0 && { texto: `Debe ${monto(x.cliente.vencido)} que ya se vencieron.`, tono: 'mal' }, x.cliente.en_aclaracion > 0 && { texto: `Tiene ${monto(x.cliente.en_aclaracion)} sin pagar por facturas que tiene en aclaración.`, tono: 'cuidado' }, x.antecedentes.texto && { texto: x.antecedentes.texto, tono: x.antecedentes.no_cumplio > 0 ? 'cuidado' : 'gris', icono: 'historial' }].filter(Boolean), tabla = x.tipo !== 'plazo' ? precios(x, c) : !s.en && x.renglones.length > 1 && losDias(x);
  const op = { modo, titulo: quien, siglas: siglas(quien) || '·', texto: `${loQuePide(x)}. ${espera(x.dias_esperando)}.`, regresar: { texto: 'Solicitudes', href: c.liga('solicitudes') }, ligaFicha: { href: c.liga('solicitud', x.id) }, consejo, acciones };
  return v.ficha({ ...op, secciones: modo === 'lado' ? [saber.length > 0 && puntos(saber)].filter(Boolean) : [dicho, tabla && (x.tipo === 'plazo' ? v.panel({ titulo: 'Los productos' }, tabla) : tabla), saber.length > 0 && v.panel({ titulo: 'Lo que conviene saber' }, puntos(saber))].filter(Boolean) });
}
/** Los precios que pide, primero los que no puede dar solo. En el celular, si son muchos, salen los primeros y se pueden abrir los demás. */
const CABEN = 8;
function precios(x, c) {
  const corta = (r) => !loDa(estado().base, r), l = [...x.renglones].sort((a, b) => corta(b) - corta(a)), titulo = l.length > 1 ? 'Los precios, uno por uno' : 'El precio', prometen = l.length > 1 && !x.solicitud.promete_pesos_al_mes && l.some(prometeMas), hoy = (r) => (r.hoy.volumen > 0 ? pesos(r.hoy.precio) : 'No lo compra'), llega = (r) => { const h = hastaDonde(r); return h === null ? 'Pregunta' : pesos(h); }, promete = (r) => (prometeMas(r) ? alMes(r.pide.volumen, r.producto.unidad) : 'Lo de hoy');
  if (!c.compu && l.length > CABEN) return v.lista({ titulo, limite: CABEN, filas: l.map((r) => ({ nombre: r.producto.nombre, monto: pesos(r.pide.precio), motivo: corta(r) ? { texto: hastaDonde(r) === null ? 'Pregúntale a tu jefe' : `Llegas hasta ${llega(r)}`, tono: 'mal' } : null, contexto: [r.lista && `Lista ${pesos(r.lista)}`, r.hoy.volumen > 0 ? `hoy compra ${alMes(r.hoy.volumen, r.producto.unidad)} al mes a ${pesos(r.hoy.precio)}` : 'hoy no lo compra', !corta(r) && hastaDonde(r) !== null && `llegas hasta ${llega(r)}`, prometen && prometeMas(r) && `promete ${promete(r)}`].filter(Boolean).join(', ').replace(/^./, (y) => y.toUpperCase()) })) });
  const nota_ = { num: true, celular: 'nota' };
  return v.panel({ titulo }, v.tabla({ columnas: [{ nombre: 'Producto' }, { nombre: 'Lista', ...nota_ }, { nombre: 'Paga hoy', ...nota_ }, { nombre: 'Llegas hasta', ...nota_ }, { nombre: 'Compra al mes', ...nota_ }, prometen && { nombre: 'Promete', ...nota_ }, { nombre: 'Pide', num: true, celular: 'principal' }].filter(Boolean), filas: l.map((r) => [r.producto.nombre, r.lista ? pesos(r.lista) : 'Sin lista', hoy(r), llega(r), alMes(r.hoy.volumen, r.producto.unidad), ...(prometen ? [promete(r)] : []), { valor: pesos(r.pide.precio), tono: corta(r) ? 'mal' : null }]) }));
}
/** Si pide más días en unos productos, cuánto compra y cuánto promete de cada uno. */
const losDias = (x) => v.tabla({ columnas: [{ nombre: 'Producto' }, { nombre: 'Paga hoy', num: true, celular: 'nota' }, { nombre: 'Compra al mes', num: true, celular: 'nota' }, { nombre: 'Promete', num: true, celular: 'principal' }], filas: x.renglones.map((r) => [r.producto.nombre, r.hoy.volumen > 0 ? pesos(r.hoy.precio) : 'No lo compra', alMes(r.hoy.volumen, r.producto.unidad), prometeMas(r) ? alMes(r.pide.volumen, r.producto.unidad) : 'Lo de hoy']) });

/** El recado para pedir permiso. Trae todo lo que el jefe necesita para contestar sin preguntar nada más. */
function recado(x, base) {
  const s = x.solicitud, r = x.renglones[0], uno = x.renglones.length === 1, u = r.producto.unidad, plazo = x.tipo === 'plazo', hasta = uno && !plazo ? hastaDonde(r) : null;
  const el = (y) => conArticulo(y.producto.nombre).el, en = s.en === 'linea' ? `la línea ${base.lineas.get(s.linea)?.nombre ?? s.linea}` : s.en ? 'todo lo que compra' : uno ? el(r) : `${numero(x.renglones.length)} productos`, mas = (y) => (prometeMas(y) ? `, y promete ${alMes(y.pide.volumen, y.producto.unidad)} al mes` : '');
  // Tres productos caben en una oración. Si son más, va uno en cada renglón
  const uno_ = (y) => `${el(y)}${plazo ? '' : ` a ${pesos(y.pide.precio)}`}${mas(y)}`, cada = s.en || uno ? '' : x.renglones.length > 3 ? `:\n${x.renglones.map((y) => mayuscula(uno_(y))).join('\n')}\n` : `: ${x.renglones.map(uno_).join('; ')}`;
  const pide = plazo ? `Pide ${numero(r.pide.plazo)} días para pagar ${en}${cada}. ${r.hoy.plazo_sin_confirmar ? 'Falta confirmar cuántos tiene hoy' : `Hoy ${r.hoy.plazo ? `tiene ${numero(r.hoy.plazo)}` : 'paga de contado'}`}.` : s.en ? `Pide ${porciento(s.descuento_pct)} de descuento en ${en}.` : uno ? `Pide ${pesos(r.pide.precio)} por ${el(r)}.${r.hoy.volumen > 0 ? ` Hoy paga ${pesos(r.hoy.precio)}.` : ''}` : `Pide descuento en ${en}${cada}.`;
  const compra = !uno || s.promete_pesos_al_mes > 0 ? '' : `${r.hoy.volumen > 0 ? `Compra ${alMes(r.hoy.volumen, u)} al mes` : 'Hoy no lo compra'}${prometeMas(r) ? ` y promete ${alMes(r.pide.volumen, u)}${r.hoy.volumen > 0 ? '' : ' al mes'}` : ''}.`;
  return [`${x.cliente.nombre}. ${pide}`.replace(/\n\. ?/g, '\n'), uno && !plazo && r.lista && `La lista está en ${pesos(r.lista)}.`, compra, s.promete_pesos_al_mes > 0 && `Promete ${loQuePromete(x)}`, `Lo quiere por ${mesesEnLetra(x.meses)}.`, s.motivo && `Por qué lo pide: ${s.motivo.replace(/[.\s]+$/, '')}.`, s.ofrece && `Ofrece: ${s.ofrece.replace(/[.\s]+$/, '')}.`, x.cliente.vencido > 0 && `Debe ${monto(x.cliente.vencido)} vencidos.`, x.antecedentes.texto, `${hasta !== null ? `Yo llego hasta ${pesos(hasta)}. ` : ''}¿Se lo autorizas?`].filter(Boolean).join(' ').replace(/\n /g, '\n');
}
function pregunta(e, c, x) {
  ponEstilosDeHoja(); const quien = corto(x.cliente.nombre), hoja = v.abreHoja({ titulo: 'Pregúntale a tu jefe', sub: loQuePide(x), cuerpo: crea('div.a-msj', null, nota(`No le digas que sí a ${quien} hasta que te conteste.`), v.mensaje({ texto: recado(x, e.base), medios: ['whatsapp', 'copiar'] })), botones: [v.boton({ texto: 'Ya le pregunté', icono: 'reloj', tipo: 'fuerte', alTocar: () => { hoja.cierra(); c.anota({ clase: 'dato', datos: { solicitud: x.id, que: ESPERA }, dice: `Le preguntaste a tu jefe por la solicitud de ${quien}` }); } })] });
}
/** Contestar lo que sí puede dar: que sí, que sí cuando pague lo vencido, o que no. */
function contesta(e, c, x) {
  ponEstilosDeHoja(); const { base } = e, s = x.solicitud, quien = corto(x.cliente.nombre), debe = x.cliente.vencido > 0, hoja = v.abreHoja({ titulo: `Contéstale a ${quien}`, sub: loQuePide(x), cuerpo: v.espera(3) });
  const elige = () => hoja.pon({ titulo: `Contéstale a ${quien}`, sub: loQuePide(x), cuerpo: v.panel({ titulo: '¿Qué le dices?' }, v.opciones([
    debe && { texto: 'Sí, cuando pague lo vencido', nota: `Debe ${monto(x.cliente.vencido)}`, icono: 'reloj', alTocar: () => textos({ estado: 'autorizada con condición', propuesta: {}, falta: 'que pague lo vencido' }) },
    { texto: 'Sí, como lo pide', nota: `Empieza en ${elMes(c, base.mesHoy + 1)}`, icono: 'si', alTocar: () => textos({ estado: 'autorizada', propuesta: {}, falta: null }) },
    { texto: 'Dile que no', nota: 'Se queda en el precio de hoy', icono: 'no', alTocar: () => textos({ estado: 'rechazada', propuesta: {}, falta: null }) },
    { texto: 'Mejor pregúntale a tu jefe', icono: 'mensaje', alTocar: () => pregunta(e, c, x) }].filter(Boolean))) });
  function textos(r, para = 'cliente') {
    const no = r.estado === 'rechazada', desde = base.mesHoy + 1, cuando = no || r.falta ? null : { de: elMes(c, desde), a: elMes(c, desde + x.meses - 1) }, factura = paraFacturar(c.textos.plantillas, base, s, r, cuando), lista = !no && s.renglones.length > 3 && listaDePrecios(base, s), texto = para === 'cliente' ? textoParaCliente(c.textos.plantillas, base, s, r, cuando) : para === 'lista' ? lista : factura, condicion = !no && s.en ? `${porciento(s.descuento_pct)} en ${cubre(s, [])} por ${mesesEnLetra(x.meses)}${r.falta ? '. Empieza cuando pague lo vencido' : ''}.` : condicionEnCorto(base, s, r);
    hoja.pon({ titulo: `A ${quien} le dices que ${no ? 'no' : 'sí'}`, sub: condicion, regresar: elige, cuerpo: crea('div.a-msj', null, factura && v.segmentos({ nombre: 'Para quién es el texto', opciones: [{ id: 'cliente', nombre: 'Cliente' }, { id: 'factura', nombre: 'Facturación' }, lista && { id: 'lista', nombre: 'Precios' }].filter(Boolean), elegida: para, alCambiar: (k) => textos(r, k) }), v.mensaje({ texto, medios: ['whatsapp', 'copiar'] })),
      botones: [v.boton({ texto: 'Guardar la respuesta', icono: 'si', tipo: 'fuerte', alTocar: () => { hoja.cierra(); c.anota({ clase: 'respuesta', datos: { respuestas: [{ solicitud: s.id, decision: { estado: r.estado, falta: r.falta, propuesta: {}, condicion } }] }, dice: no ? `Le dijiste que no a ${quien}` : `Le autorizaste un descuento a ${quien}`, aviso: 'Guardada. Falta mandar los mensajes, si no los has mandado.' }); } })] });
  }
  elige();
}

// ---------------------------------------------------------------- Historial
const ESTADO = { en_curso: ['En curso', 'azul', 'reloj'], por_empezar: ['Por empezar', 'cuidado'], en_duda: ['Falta decidir', 'cuidado'], no_cumplio: ['No cumplió', 'mal'], cumplio: ['Cumplió', 'bien'], sin_promesa: ['No prometió volumen', 'gris'], rechazada: ['Se le dijo que no', 'gris', 'no'] };
/** Un descuento del historial. Con enQue, el nombre es qué se le dio y no quién: así sale en la ficha del cliente. */
const renglon = (x, c, { enQue = false } = {}) => { const [texto, tono, icono] = ESTADO[x.estado] ?? [x.estado, 'gris']; const dio = loQueSeLeDio(x), pasa = x.estado === 'rechazada' ? x.condicion : x.texto; return { id: x.id, nombre: enQue ? dio : x.cliente.nombre, motivo: { texto, tono, icono }, contexto: [!enQue && `${dio}.`, pasa].filter(Boolean).join(' ') || null, grupos: x.estado, href: c.liga('descuento', x.id), punta: true, busca: `${x.cliente.nombre} ${dio} ${x.productos.map((p) => p.nombre).join(' ')}` }; };
function historial(e, c) {
  const h = una(e.base, 'historial', () => elHistorial(e.base)), hay = Object.keys(ESTADO).filter((k) => h.lista.some((x) => x.estado === k)), atrasados = h.lista.filter((x) => x.estado === 'en_curso' && x.ritmo && x.ritmo.va !== 'bien');
  if (!h.lista.length) return [v.frase({ titulo: 'Todavía no hay descuentos en el historial.' }), v.panel({}, v.vacio({ icono: 'historial', titulo: 'Aquí van a salir', texto: 'Cada descuento que se conteste en Solicitudes queda aquí, con lo que prometió el cliente y lo que compró.' }))];
  return [
    v.frase({ titulo: h.frase }),
    atrasados.length > 0 && v.panel({ titulo: 'Llámales esta semana', sub: 'Van atrasados en lo que prometieron comprar' }, puntos(atrasados.slice(0, 5).map((x) => ({ nombre: corto(x.cliente.nombre), texto: x.ritmo.texto, tono: 'cuidado', href: c.liga('descuento', x.id) })))),
    v.lista({ titulo: 'Todos los descuentos', columnas: { nombre: 'Cliente' }, buscar: 'Busca un cliente o un producto', filtros: [{ id: 'todos', nombre: 'Todos' }, ...hay.map((k) => ({ id: k, nombre: ESTADO[k][0] }))], limite: 20, filas: h.lista.map((x) => renglon(x, c)) }),
  ].filter(Boolean);
}
const descuento = {
  de: 'historial', titulo: (e, c) => e.base.clientes.get(e.base.solicitudes.find((s) => s.id === c.ruta.id)?.cliente)?.nombre,
  pinta(e, c) {
    const x = una(e.base, 'historial', () => elHistorial(e.base)).lista.find((y) => y.id === c.ruta.id); if (!x) return null;
    const di = (n) => (n === null || n === undefined ? '' : x.unidad === 'pesos' ? monto(n) : piezas(n, x.unidad)), pct = (n) => (n === null || n === undefined ? 'No se sabe' : porciento(n)), mes = (m) => { const y = c.reloj.mes(m); return `${y.nombre} de ${y.anio}`; }, MES = { en_curso: 'Va corriendo', por_venir: 'Por venir' }, nombre = (p) => x.productos.find((y) => y.id === p)?.nombre ?? p, [dice, tono] = ESTADO[x.estado] ?? [x.estado, 'gris'], quien = x.cliente.nombre, g = x.vigencia, s = x.solicitud, l = x.descuentos ?? [], tenia = igualEnTodos(l.map((d) => d.antes_pct)), dio = igualEnTodos(l.map((d) => d.autorizado_pct)), leDio = loQueSeLeDio(x), solo_ = s.renglones.length === 1 && s.renglones[0].volumen_prometido, dijo = s.promete_pesos_al_mes > 0 ? monto(s.promete_pesos_al_mes) : solo_ > 0 ? alMes(solo_, x.productos[0].unidad ?? 'pieza') : null,
    texto = x.estado === 'rechazada' ? x.condicion : [x.texto, x.ritmo?.texto, dijo && !/romet/.test(x.texto ?? '') && `Prometió comprar ${dijo} al mes.`].filter(Boolean).join(' '), repite = (y) => y.startsWith(leDio) && /^( por [^.,]+ mes(es)?)?\.?$/.test(y.slice(leDio.length));
    return v.ficha({ titulo: quien, siglas: siglas(quien) || '·', texto: `${leDio}.${!g ? '' : x.sin_termino ? ` Desde ${mes(g.desde)}, sin fecha de término.` : g.desde === g.hasta ? ` Solo en ${mes(g.desde)}.` : ` Desde ${mes(g.desde)} hasta ${mes(g.hasta)}.`}`, regresar: { texto: 'Historial', href: c.liga('historial') }, consejo: { titulo: `${dice}.`, texto: texto === dice ? null : texto || null, tono: tono === 'gris' ? 'azul' : tono }, acciones: [v.boton({ texto: 'El cliente', icono: 'clientes', href: c.liga('cliente', x.cliente.id) })], secciones: [
      x.condicion && !repite(x.condicion) && !minuscula(texto ?? '').includes(minuscula(x.condicion).replace(/\.$/, '')) && v.panel({ titulo: 'La condición' }, crea('p', null, x.condicion)),
      // Con lo que se midió aparte (medido), los meses no suman lo que dice arriba: no se enseñan
      !s.medido && x.meses?.length > 0 && x.prometido_total > 0 && v.panel({ titulo: 'Mes por mes', sub: x.adicional?.texto }, v.tabla({ columnas: [{ nombre: 'Mes' }, { nombre: 'Prometió', num: true, celular: 'nota' }, { nombre: 'Compró', num: true, celular: 'nota' }, { nombre: 'Llegó a', num: true, celular: 'principal' }], filas: x.meses.map((m) => [mayuscula(mes(m.mes)), di(m.prometido), m.estado === 'por_venir' ? '' : di(m.comprado), m.estado === 'cerrado' ? porciento(m.pct) : MES[m.estado] ?? '']) })),
      s.tipo === 'plazo' ? x.estado !== 'rechazada' && v.panel({ titulo: 'Los días para pagar' }, crea('p', null, `${s.plazo_actual == null ? 'Falta confirmar cuántos días tenía. Pidió' : `${s.plazo_actual ? `Tenía ${numero(s.plazo_actual)} días` : 'Pagaba de contado'}, pidió`} ${plazoDe(s.plazo_pedido)}${s.decision.plazo ? ` y se le dieron ${numero(s.decision.plazo)}` : ''}.`))
        : l.length > 1 && dio !== null && tenia !== null ? v.panel({ titulo: 'El descuento' }, crea('p', null, `${tenia ? `Tenía ${porciento(tenia)}` : 'No tenía descuento'} y se le dio ${porciento(dio)} en ${cubre(s, x.productos)}${s.en ? `. Hoy son ${numero(l.length)} productos` : ''}.`))
          : l.length > 0 && v.panel({ titulo: 'El descuento' }, v.tabla({ columnas: [{ nombre: 'Producto' }, { nombre: 'Tenía', num: true, celular: 'nota' }, { nombre: 'Se le dio', num: true, celular: 'principal' }], filas: l.map((d) => [nombre(d.producto), pct(d.antes_pct), pct(d.autorizado_pct)]) }))].filter(Boolean) });
  },
};

// ---------------------------------------------------------------- el cliente
const cliente = {
  de: 'solicitudes', titulo: (e, c) => e.base.clientes.get(c.ruta.id)?.nombre,
  pinta(e, c) {
    if (!e.base.clientes.has(c.ruta.id)) return null;
    const f = fichaDeCliente(e.base, c.ruta.id), k = e.base.clientes.get(c.ruta.id), suyos = una(e.base, 'historial', () => elHistorial(e.base)).lista.filter((x) => x.cliente.id === k.id), pendientes = e.bandeja.lista.filter((x) => x.cliente.id === k.id), vendedor = e.base.vendedores.get(k.vendedor)?.nombre;
    const compra = f?.productos.filter((p) => p.al_mes > 0) ?? [], total = f?.total?.facturado;
    return v.ficha({ titulo: k.nombre, siglas: siglas(k.nombre) || '·', texto: [k.ciudad, vendedor && `Lo atiende ${vendedor}`, elPlazo(k)].filter(Boolean).join('. ').concat('.'), regresar: { texto: 'Solicitudes', href: c.liga('solicitudes') }, consejo: total > 0 ? { titulo: `Compró ${monto(total)} en ${mesesEnLetra(f.meses)}.`, texto: k.vencido > 0 ? `Debe ${monto(k.vencido)} que ya se vencieron.` : null, tono: k.vencido > 0 ? 'cuidado' : 'azul' } : { titulo: 'No ha comprado en el último año.', tono: 'azul' }, secciones: [
      pendientes.length > 0 && v.panel({ titulo: 'Espera respuesta' }, puntos(pendientes.map((x) => ({ nombre: loQuePide(x), texto: espera(x.dias_esperando), tono: 'azul', href: c.liga('solicitud', x.id) })))),
      compra.length > 0 && v.lista({ titulo: 'Lo que compra', columnas: { nombre: 'Producto', monto: 'Paga' }, buscar: compra.length > 12 ? 'Busca un producto' : null, limite: 12, filas: compra.map((p) => ({ nombre: p.producto.nombre, monto: p.precio === null ? 'Sin precio' : pesos(p.precio), contexto: `${alMes(p.al_mes, p.producto.unidad)} al mes${p.descuento_pct > 0.05 ? `, ${porciento(p.descuento_pct)} abajo de la lista` : ''}` })) }),
      suyos.length > 0 && v.lista({ titulo: 'Lo que ha pedido', columnas: { nombre: 'Qué se le dio' }, limite: 8, filas: suyos.map((x) => renglon(x, c, { enQue: true })) })].filter(Boolean) });
  },
};

const CSS = '.a-msj { display: grid; gap: 10px; } .a-msj .v-nota { margin: 0; } .a-msj textarea { min-height: 210px; }';
const ponEstilosDeHoja = () => { if (!document.getElementById('estilos-vendedor')) document.head.append(crea('style', { id: 'estilos-vendedor' }, CSS)); };
const con = (p) => { const pinta = p.pinta ?? p; return { ...(p.pinta && p), pinta: (e, c) => { ponEstilos(); ponEstilosDeCaptura(); return pinta(e, c); } }; };
export default {
  pestanas: ({ bandeja: q }) => [{ id: 'solicitudes', nombre: 'Solicitudes', icono: 'etiqueta', aviso: q.pendientes || null }, { id: 'historial', nombre: 'Historial', icono: 'historial' }],
  pantallas: { solicitudes: con(solicitudes), solicitud: con(solicitud), nueva: con(nueva), corrige: con(corrige), historial: con(historial), descuento: con(descuento), cliente: con(cliente) },
};
