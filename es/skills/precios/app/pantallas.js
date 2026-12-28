// Qué pantallas tiene la app, qué pestañas y qué dice el encabezado. Aquí no se suma nada: las cifras salen del motor.
//
// Las pantallas viven en vistas/. Lo que aquí se les agrega es lo que se anota al usar la app: escribir una
// solicitud, corregirla, decir que ya pasó lo que faltaba y decir que ya se regresó un precio. PANTALLAS.md explica cómo cambiar una o agregar otra.
import * as v from './piezas/componentes.js';
import { historial, margenDelMes, resumenDelMes } from '../motor/logica.js';
import * as seguimiento from '../motor/seguimiento.js';
import { monto, nota, pesos, ponEstilos, una } from './vistas/comun.js';
import { solicitudes, solicitud } from './vistas/solicitudes.js';
import { cuenta } from './vistas/cuenta.js';
import { cambio } from './vistas/acambio.js';
import { historia, descuento } from './vistas/historial.js';
import { margen, cliente, producto, familia } from './vistas/margen.js';
import { secciones } from './vistas/resumen.js';
import { oracionDeSubir } from './vistas/subir.js';
import { botonDeAnotar, corrige, nueva, ponEstilosDeCaptura } from './capturar.js';
const { crea } = v;

const FIRMA = /que firme la direcci/, ACEPTA = 'que acepte';
/** Pone el botón de anotar debajo de la frase de Solicitudes. */
function conAnotar(l, c) { const frase = l.flat(Infinity).find((x) => x?.classList?.contains('v-frase')); (frase?.querySelector('.v-frase-texto') ?? frase)?.append(crea('div.v-frase-acciones', null, botonDeAnotar(c))); return l; }
/** En la ficha de una solicitud por contestar: corregir lo que se anotó. */
const conCorregir = (nodo, e, c) => { if (nodo && e.bandeja.lista.some((x) => x.id === c.ruta.id)) nodo.querySelector('.v-ficha-quien')?.append(crea('p', null, v.enlace({ texto: 'Corregir lo que pide', icono: 'edita', href: c.liga('corrige', c.ruta.id) }))); return nodo; };

/** Lo que falta para que empiece un descuento, y si ya se cambió el precio de uno que terminó. La app no se puede enterar sola: lo dice la persona. */
function loQueDices(e, c, id) {
  const s = e.base.solicitudes.find((x) => x.id === id), d = s?.decision; if (!d) return null;
  const quien = e.base.clientes.get(s.cliente)?.nombre ?? 'el cliente', partes = String(d.falta ?? '').split(/ y (?=que )/).filter(Boolean), falta = partes.filter((x) => x !== ACEPTA && !FIRMA.test(x)).join(' y '), r = e.renegociadas[id];
  const contesto = (si) => () => c.anota({ clase: 'acepta', datos: { solicitud: id, si }, dice: `${quien} ${si ? 'aceptó' : 'no aceptó'} lo que le ofreciste`, ...(!si && { aviso: `${quien} no aceptó. Su solicitud regresó a la lista para que le contestes otra vez.` }) });
  if (partes.includes(ACEPTA)) return v.panel({ titulo: '¿Aceptó lo que le ofreciste?' }, nota(`Márcalo cuando te conteste. ${partes.length > 1 ? `Después todavía falta ${partes.filter((x) => x !== ACEPTA).join(' y ')}.` : 'Si acepta, el descuento empieza el mes que sigue.'}`), crea('div.v-frase-acciones', null, v.boton({ texto: 'Aceptó', icono: 'si', tipo: 'fuerte', foco: `acepto-${id}`, alTocar: contesto(true) }), v.boton({ texto: 'No aceptó', icono: 'no', foco: `no-acepto-${id}`, alTocar: contesto(false) })));
  if (falta) return v.panel({ titulo: '¿Ya pasó lo que faltaba?', sub: `Este descuento espera ${falta}.` }, nota(`Márcalo cuando pase. ${FIRMA.test(d.falta) ? 'Después todavía falta la firma.' : 'El descuento empieza el mes que sigue.'}`), v.boton({ texto: 'Ya pasó', icono: 'si', foco: `empieza-${id}`, alTocar: () => c.anota({ clase: 'empieza', datos: { solicitud: id }, dice: `Ya pasó lo que esperaba el descuento de ${quien}` }) }));
  if (r?.accion !== 'regresa') return null;
  const ya = r.cambiado !== undefined && c.capturas.findLast((x) => x.clase === 'regreso' && x.datos.solicitud === id);
  return v.panel({ titulo: r.cambiado === undefined ? '¿Ya le regresaste el precio?' : 'Dijiste que ya le regresaste el precio' }, nota(r.cambiado === undefined ? 'Márcalo cuando lo cambies en tu sistema. Las facturas del mes que sigue dicen si de veras regresó.' : `Lo marcaste ${c.reloj.cuando(r.cambiado)}. La app lo comprueba en las facturas cuando cargues las ventas del mes.`),
    r.cambiado === undefined ? v.boton({ texto: 'Ya le regresé el precio', icono: 'si', foco: `regreso-${id}`, alTocar: () => c.anota({ clase: 'regreso', datos: { solicitud: id }, dice: `Ya le regresaste el precio a ${quien}` }) }) : ya && v.enlace({ texto: 'Quitar', icono: 'reinicia', alTocar: () => c.quita(ya.id) }));
}
/** Va justo debajo del consejo de la ficha. */
function conLoQueDices(nodo, e, c) { const p = nodo && !nodo.querySelector(`[data-foco="acepto-${CSS.escape(c.ruta.id)}"]`) && loQueDices(e, c, c.ruta.id), consejo = p && nodo.querySelector('.v-consejo'); if (p) { if (consejo) consejo.after(p); else nodo.append(p); } return nodo; }

/** Cada vista de la app, con sus estilos puestos y lo que se le agregue aquí. */
const con = (p, agrega = (x) => x) => { const pinta = p.pinta ?? p, nueva_ = (e, c) => { ponEstilos(); ponEstilosDeCaptura(); return agrega(pinta(e, c), e, c); }; return p.pinta ? { ...p, pinta: nueva_ } : { pinta: nueva_ }; };

export default {
  pestanas: ({ bandeja: q }) => [
    { id: 'solicitudes', nombre: 'Solicitudes', icono: 'etiqueta', aviso: q.pendientes || null },
    { id: 'cuenta', nombre: 'La cuenta', icono: 'cuenta' },
    { id: 'cambio', nombre: 'A cambio', icono: 'cambio' },
    { id: 'historial', nombre: 'Historial', icono: 'historial' },
    { id: 'margen', nombre: 'Margen', icono: 'embudo' },
  ],
  encabezado({ base }) {
    const m = una(base, 'margen', () => margenDelMes(base)), h = una(base, 'historial', () => historial(base)), sin = una(base, 'sin-cumplir', () => seguimiento.sinCumplirAlMes?.(base, h) ?? h.siguen_al_mes);
    return [m && Number.isFinite(m.se_va_pct) && { nombre: 'Se te va de cada $100', valor: pesos(m.se_va_pct) }, sin > 0 && { nombre: 'Descuentos sin cumplir, al mes', valor: monto(sin) }].filter(Boolean);
  },
  resumen({ base }, c) {
    const mes = c.reloj.mes(base.ultimoCerrado).nombre, r = resumenDelMes(base, { nombre_mes: mes, empresa: c.E.meta.nombre });
    return { titulo: `Precios y descuentos de ${mes}`, texto: [r.texto, r.margen && oracionDeSubir(base)].filter(Boolean).join('\n\n'), entrada: r.texto.split('\n\n')[1], secciones: () => secciones(base, r, c) };
  },
  pantallas: {
    solicitudes: con(solicitudes, (l, e, c) => conAnotar([l], c)), solicitud: con(solicitud, conCorregir), nueva: con(nueva), corrige: con(corrige),
    cuenta: con(cuenta), cambio: con(cambio), historial: con(historia), descuento: con(descuento, conLoQueDices),
    margen: con(margen), cliente: con(cliente), producto: con(producto), familia: con(familia),
  },
};
