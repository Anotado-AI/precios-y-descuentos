// Hasta qué precio llega un vendedor sin preguntar. Lo usan las pantallas de vendedor.js y la hoja que se lee sin programas, de herramientas/hoja.mjs.
// La regla no está aquí: es quienAutoriza(), la misma con la que la app de quien dirige dice «lo podía dar sin preguntarte». Al vendedor no le llegan los
// mínimos, así que arma.mjs ya le dejó en cada producto su tope, vendedor_hasta. El producto que no lo trae siempre se pregunta.
import { quienAutoriza } from '../motor/seguimiento.js';

/** El precio más bajo que da sin preguntar. Nulo si en ese producto siempre pregunta, o si su tope es la lista: ahí pregunta cualquier rebaja. */
export const llegaHasta = (base, producto) => { const q = quienAutoriza(base, { producto, precio: 0 }); return q.vendedor_hasta === null || q.vendedor_hasta >= q.lista - 0.004 ? null : q.vendedor_hasta; };
/** Puede dar un renglón: { producto, pide }. */
export const loDa = (base, r) => quienAutoriza(base, { producto: r.producto.id, precio: r.pide.precio }).quien === 'vendedor';
/** Puede dar una solicitud si pide precio y todos los productos quedan dentro de lo que autoriza solo. a: lo que regresa analiza(). */
export const laPuedeDar = (base, a) => a.tipo !== 'plazo' && a.renglones.every((r) => loDa(base, r));
