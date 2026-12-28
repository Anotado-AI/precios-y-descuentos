// Anotar una solicitud nueva y corregir una que sigue sin contestar. Es la misma pantalla. Lo que se guarda es un renglón de DATOS.md.
//
// Lo que la persona va escribiendo vive en c.mem.captura: si se va a otra pestaña y regresa, sigue ahí. Al guardar, la app abre esa solicitud.
import * as v from './piezas/componentes.js';
import { sinAcentos } from './piezas/base.js';
import { analiza, enPlural, monto, numero, pesos, piezas, plazoAcordado, porciento, precioCon, renglonesParejos, valorEn } from '../motor/logica.js';
import { claveDeNueva, esDeLaApp, filaDe, sinCostos } from './datos.js';
const { crea } = v;

export const botonDeAnotar = (c) => v.boton({ texto: 'Anotar una solicitud', icono: 'mas', tipo: 'claro', href: c.liga('nueva') });
const numeroDe = (t) => { const n = parseFloat(String(t ?? '').replace(/[$,%\s]/g, '')); return Number.isFinite(n) ? n : null; };
const orden = (m) => [...m.values()].sort((a, b) => String(a.nombre).localeCompare(String(b.nombre), 'es'));
/** El precio de lista de hoy; si no tiene, lo último que pagó ese cliente. Nulo si no hay contra qué hacer la cuenta. */
const seSabe = (base, cliente, producto) => valorEn(base.productos.get(producto)?.lista, base.mesHoy) ?? (base.pares.get(cliente)?.has(producto) ? 1 : null);

/** Un campo que ayuda a escoger de una lista larga: se escriben unas letras y salen los que se parecen. */
function escoge({ nombre, ejemplo, lista, elegido, error, ayuda, alEscoger }) {
  const salen = crea('div.a-salen'), de = (t) => { const q = sinAcentos(t).split(/\s+/).filter(Boolean); return q.length ? lista.filter((x) => { const y = sinAcentos(`${x.nombre} ${x.clave ?? x.id}`); return q.every((p) => y.includes(p)); }) : []; };
  const caja = v.campo({ nombre, ejemplo, valor: elegido?.nombre ?? '', error, ayuda, alCambiar: (t) => { alEscoger(null); const l = de(t); salen.replaceChildren(...(l.length ? [v.opciones(l.slice(0, 6).map((x) => ({ texto: x.nombre, nota: x.nota, alTocar: () => { salen.replaceChildren(); alEscoger(x, true); } })))] : []), ...(l.length > 6 ? [crea('p.v-nota', null, `Hay ${numero(l.length - 6)} más. Escribe otra letra.`)] : t.trim() && !l.length ? [crea('p.v-nota', null, 'No está en tus datos.')] : [])); } });
  caja.querySelector('input').setAttribute('autocomplete', 'off');
  return crea('div', null, caja, salen);
}

// donde: en qué lo pide. 'todo', 'linea' o, si pide días para pagar, también 'producto'
const VACIO = { cliente: null, que: 'precio', productos: [{}], donde: 'todo', linea: null, descuento: '', promete: null, dias: '', meses: '3', motivo: '', ofrece: '' };
/** Si la pantalla enseña los productos uno por uno. */
const porProducto = (k) => k.que === 'precio' || (k.que === 'plazo' && k.donde === 'producto');
/** De un renglón de DATOS.md a lo que enseña la pantalla. Si el precio no se toca, se guarda con el mismo campo con que venía. */
function deFila(base, f) {
  const s = base.solicitudes.find((x) => x.id === String(f.id)), a = analiza(base, s), plazo = s.tipo === 'plazo', conPrecio = (r) => !plazo || (r.precio_pedido ?? r.descuento_pedido_pct ?? null) !== null;
  return { ...VACIO, era: plazo ? 'plazo' : 'precio', cliente: s.cliente, que: plazo ? 'plazo' : f.renglones?.length ? 'precio' : 'parejo', donde: plazo && f.renglones?.length ? 'producto' : f.en ?? 'todo', linea: f.linea == null ? null : String(f.linea), descuento: f.descuento_pct ?? '', promete: f.promete_pesos_al_mes ?? null, dias: f.plazo_pedido ?? '', meses: String(f.meses ?? 3), motivo: f.motivo ?? '', ofrece: f.ofrece ?? '',
    productos: (f.renglones ?? []).map((r, i) => ({ id: s.renglones[i].producto, precio: conPrecio(r) ? Math.round(a.renglones[i].pide.precio * 100) / 100 : '', volumen: r.volumen_prometido ?? '', venia: r })) };
}
/** Lo que falta o no se entiende, en el orden en que se lee la pantalla. Vacío si ya se puede guardar. */
function loQueFalta(base, k) {
  if (!k.cliente) return { cliente: 'Escoge un cliente de la lista.' };
  if (k.que === 'plazo') { const hoy = plazoAcordado(base.clientes.get(k.cliente)); if (!(numeroDe(k.dias) > 0)) return { dias: 'Escribe a cuántos días quiere pagar.' }; if (hoy !== null && numeroDe(k.dias) <= hoy) return { dias: `Hoy ya tiene ${numero(hoy)} días para pagar.` }; }
  if (!porProducto(k)) {
    if (k.donde === 'linea' && !k.linea) return { linea: 'Escoge una línea.' };
    if (k.que === 'parejo' && !(numeroDe(k.descuento) > 0 && numeroDe(k.descuento) < 100)) return { descuento: 'Escribe el descuento que pide, como 12.' };
    return parejos(base, k).length ? null : { cliente: 'Ese cliente no compró nada de eso en los últimos seis meses. Anótalo por producto.' };
  }
  for (const [i, p] of k.productos.entries()) {
    if (!p.id) return { i, producto: 'Escoge un producto de la lista.' };
    if (k.productos.findIndex((x) => x.id === p.id) !== i) return { i, producto: 'Ese producto ya está arriba.' };
    if (seSabe(base, k.cliente, p.id) === null) return { i, producto: 'No tiene precio de lista y este cliente nunca lo ha comprado, así que no hay contra qué hacer la cuenta.' };
    if (k.que === 'precio' && !(numeroDe(p.precio) > 0)) return { i, precio: 'Escribe el precio que pide.' };
  }
  return null;
}
const parejos = (base, k) => renglonesParejos(base, { cliente: k.cliente, linea: k.donde === 'linea' ? k.linea : null, descuento_pct: k.que === 'parejo' ? numeroDe(k.descuento) ?? 0 : undefined, promete_pesos_al_mes: k.promete || null });
/** Lo que hoy compra al mes, en pesos, de lo que cubre una solicitud: el promedio de seis meses, sin ajustar por temporada. a: lo que regresa analiza(). */
export const compraAlMes = (a) => a.renglones.reduce((s, r) => s + r.hoy.precio * (r.hoy.promedio ?? r.hoy.volumen), 0);
function aFila(base, k) {
  const suya = { cliente: k.cliente, vendedor: base.clientes.get(k.cliente)?.vendedor ?? null, tipo: k.que === 'plazo' ? 'plazo' : 'precio', motivo: k.motivo.trim(), ofrece: k.ofrece.trim(), meses: Math.min(36, Math.max(1, Math.round(numeroDe(k.meses) ?? 3))) };
  if (k.que === 'plazo') Object.assign(suya, { ...(plazoAcordado(base.clientes.get(k.cliente)) !== null && { plazo_actual: plazoAcordado(base.clientes.get(k.cliente)) }), plazo_pedido: Math.round(numeroDe(k.dias)) });
  if (!porProducto(k)) return { ...suya, en: k.donde, ...(k.donde === 'linea' && { linea: k.linea }), ...(k.que === 'parejo' && { descuento_pct: numeroDe(k.descuento) }), ...(k.promete > 0 && { promete_pesos_al_mes: k.promete }) };
  return { ...suya, renglones: k.productos.map((p) => { const { precio_pedido, descuento_pedido_pct, volumen_prometido, ...venia } = p.venia ?? {}, promete = numeroDe(p.volumen); return { ...venia, producto: p.id, ...(p.venia && !p.toco && (k.que === 'precio' || k.era === 'plazo') ? { ...(precio_pedido !== undefined && { precio_pedido }), ...(descuento_pedido_pct !== undefined && { descuento_pedido_pct }) } : k.que === 'plazo' ? {} : { precio_pedido: numeroDe(p.precio) }), ...(promete > 0 && { volumen_prometido: promete }) }; }) };
}

/** Lo que el cliente paga y compra hoy de un producto, y a cuánto equivale el precio que pide. */
function comoEsta(base, cliente, p, conPrecio = true) {
  if (!cliente || !p.id || seSabe(base, cliente, p.id) === null) return null;
  const r = analiza(base, { id: 'nueva', dia: base.hoy, cliente, tipo: 'precio', meses: 1, renglones: [{ producto: p.id }], decision: null }).renglones[0], lista = valorEn(base.productos.get(p.id).lista, base.mesHoy), u = r.producto.unidad, pide = conPrecio ? numeroDe(p.precio) : null;
  const compra = r.hoy.volumen > 0, hoy = compra ? `Hoy paga ${pesos(r.hoy.precio)}${lista && r.hoy.descuento_pct > 0 ? `, ${porciento(r.hoy.descuento_pct)} abajo de la lista de ${pesos(lista)}` : lista ? ', el precio de lista' : ''}, y compra ${piezas(r.hoy.volumen >= 1 ? Math.round(r.hoy.volumen) : r.hoy.volumen, u)} al mes.` : `Hoy no lo compra.${lista ? ` La lista está en ${pesos(lista)}.` : ''}`;
  const pct = pide > 0 && lista ? (1 - pide / lista) * 100 : null; return `${hoy}${pct === null ? '' : pct > 0.05 ? ` Pide ${porciento(pct)} de descuento sobre la lista.` : pct < -0.05 ? ' Lo que pide es más que tu precio de lista: revísalo.' : ' Pide el precio de lista.'}`;
}

function pantalla(e, c, { id = null } = {}) {
  const { base } = e, clave = id ?? 'nueva'; if (c.mem.captura?.clave !== clave) c.mem.captura = { clave, k: id ? deFila(base, filaDe(id)) : structuredClone(VACIO), mal: null };
  const M = c.mem.captura, k = M.k, mal = M.mal ?? {}, clientes = orden(base.clientes).map((x) => ({ ...x, nota: [x.id !== x.nombre && `Clave ${x.id}`, base.vendedores.get(x.vendedor)?.nombre].filter(Boolean).join('. ') })), productos = orden(base.productos).map((p) => { const l = valorEn(p.lista, base.mesHoy); return { ...p, nota: [p.clave !== p.nombre && `Clave ${p.clave}`, l && `Lista ${pesos(l)}`].filter(Boolean).join('. ') }; }), lineas = orden(base.lineas);
  const vuelve = () => { M.mal = null; c.pinta(); }, campo = (nombre, en, op) => v.campo({ nombre, valor: k[en] ?? '', error: mal[en], ...op, alCambiar: (x) => { k[en] = x; op?.alCambiar?.(x); } }), regresa = id ? c.liga('solicitud', id) : c.liga('solicitudes');
  const guarda = () => {
    M.mal = loQueFalta(base, k); if (M.mal) { c.pinta(); return; }
    const fila = aFila(base, k), quien = base.clientes.get(k.cliente).nombre, suId = id ?? claveDeNueva(), que = id ? 'corrige' : 'nueva'; c.mem.captura = null;
    if (c.anota({ clase: que, datos: { solicitud: suId, fila }, dice: id ? `Corregiste la solicitud de ${quien}` : `Anotaste la solicitud de ${quien}` })) c.ve('solicitud', suId);
  };
  const cual = (p, i) => {
    const dice = crea('p.v-nota', { 'aria-live': 'polite' }, comoEsta(base, k.cliente, p, k.que === 'precio')), suyo = mal.i === i ? mal : {}, u = p.id && base.productos.get(p.id)?.unidad;
    return crea('div.a-producto', null, k.productos.length > 1 && crea('div.a-cab', null, crea('b', null, `Producto ${numero(i + 1)}`), v.enlace({ texto: 'Quitar', icono: 'cierra', alTocar: () => { k.productos.splice(i, 1); vuelve(); } })),
      escoge({ nombre: 'Producto', ejemplo: 'Escribe unas letras', lista: productos, elegido: p.id && base.productos.get(p.id), error: suyo.producto, alEscoger: (x, ya) => { p.id = x?.id ?? null; if (x && p.venia && String(p.venia.producto) !== x.id) p.venia = null; if (ya) vuelve(); } }), dice,
      crea('div', { clase: k.que === 'precio' ? 'v-dos' : null }, k.que === 'precio' && v.campo({ nombre: `Precio que pide${u ? ` por ${u}` : ''}, sin IVA`, tipo: 'pesos', valor: typeof p.precio === 'number' && p.precio % 1 ? p.precio.toFixed(2) : p.precio ?? '', error: suyo.precio, alCambiar: (x) => { p.precio = x; p.toco = true; dice.textContent = comoEsta(base, k.cliente, p) ?? ''; } }), v.campo({ nombre: `Cuánto promete comprar al mes${u ? `, en ${enPlural(u)}` : ''}`, tipo: 'number', valor: p.volumen ?? '', ejemplo: 'Opcional', alCambiar: (x) => { p.volumen = x; } })));
  };
  const unoPorUno = () => [k.productos.map(cual), v.boton({ texto: 'Agregar otro producto', icono: 'mas', alTocar: () => { k.productos.push({}); vuelve(); } })];
  /** En qué lo pide: en todo lo que compra, en una línea o, si son días para pagar, en un producto. Con lo que hoy compra de eso, para que la promesa se entienda. */
  const enQue = (opciones) => { const l = !porProducto(k) && k.cliente && (k.donde !== 'linea' || k.linea) ? parejos(base, k) : null, n = l?.length, hoy = n > 0 && compraAlMes(analiza(base, { id: 'nueva', dia: base.hoy, cliente: k.cliente, tipo: 'precio', en: k.donde, meses: 1, renglones: l.map((x) => ({ producto: x.producto })), decision: null })); return [
    opciones.length > 1 && crea('div.a-campo', null, crea('span', null, '¿En qué?'), v.segmentos({ nombre: 'En qué lo pide', opciones, elegida: k.donde, alCambiar: (x) => { k.donde = x; if (x === 'producto' && !k.productos.length) k.productos = [{}]; vuelve(); } })),
    k.donde === 'linea' && escoge({ nombre: 'Línea', ejemplo: lineas.slice(0, 2).map((x) => x.nombre).join(', '), lista: lineas, elegido: k.linea && base.lineas.get(k.linea), error: mal.linea, alEscoger: (x, ya) => { k.linea = x?.id ?? null; if (ya) vuelve(); } }),
    l && crea('p.v-nota', null, n ? `En los últimos seis meses compró ${n === 1 ? 'un producto' : `${numero(n)} productos`}${k.donde === 'linea' ? ' de ahí' : ''}, cerca de ${monto(hoy)} al mes. ${k.que === 'plazo' ? 'Los días van' : 'El descuento va'} en ${n === 1 ? 'ese' : 'todos'}, y también en lo que empiece a comprar.` : 'En los últimos seis meses no compró nada de esto.')]; };
  const enLinea = lineas.length > 1 ? [{ id: 'linea', nombre: 'En una línea' }] : [], promete = () => campo('Cuánto promete comprar al mes, en pesos y sin IVA', 'promete', { tipo: 'pesos', ejemplo: 'Opcional' });
  const parejo = () => [enQue([{ id: 'todo', nombre: 'En todo lo que compra' }, ...enLinea]), crea('div.v-dos', null, campo('Descuento que pide sobre la lista, en %', 'descuento', { tipo: 'number', ejemplo: '12' }), promete())];
  const plazo = () => { const hoy = k.cliente && plazoAcordado(base.clientes.get(k.cliente)); return [campo('Días para pagar que pide', 'dias', { tipo: 'number', ejemplo: '60', ayuda: k.cliente ? (hoy === null ? 'Falta confirmar cuántos tiene hoy.' : hoy ? `Hoy tiene ${numero(hoy)} días.` : 'Hoy paga de contado.') : null }), enQue([{ id: 'todo', nombre: 'En todo' }, ...enLinea, { id: 'producto', nombre: 'En un producto' }]), porProducto(k) ? unoPorUno() : promete()]; };
  // Lo que quedó anotado cuando se capturó. No lo trae la que llegó en una copia sin su historia: esa la borra quien dirige, no un vendedor
  const suNota = (x) => c.capturas.find((y) => y.clase === 'nueva' && String(y.datos.solicitud) === x);
  return v.ficha({ titulo: id ? 'Corregir la solicitud' : 'Anotar una solicitud', texto: id ? 'Cambia lo que haga falta. La cuenta se vuelve a hacer.' : `Lo que te pidió un cliente. Al guardarla ves ${sinCostos ? 'si la puedes dar tú' : 'si te conviene'}.`, regresar: { texto: id ? 'La solicitud' : 'Solicitudes', href: regresa }, secciones: [crea('div.a-captura', null,
    v.panel({}, escoge({ nombre: 'Cliente', ejemplo: 'Escribe unas letras', lista: clientes, elegido: k.cliente && base.clientes.get(k.cliente), error: mal.cliente, alEscoger: (x, ya) => { k.cliente = x?.id ?? null; if (ya) vuelve(); } }),
      crea('div.a-campo', null, crea('span', null, '¿Qué pide?'), v.segmentos({ nombre: 'Qué pide', opciones: [{ id: 'precio', nombre: 'Un precio' }, { id: 'parejo', nombre: 'Un descuento parejo' }, { id: 'plazo', nombre: 'Más días' }], elegida: k.que, alCambiar: (x) => { k.que = x; if (x === 'parejo' && k.donde === 'producto') k.donde = 'todo'; if (porProducto(k) && !k.productos.length) k.productos = [{}]; vuelve(); } }))),
    v.panel({ titulo: k.que === 'precio' ? (k.productos.length > 1 ? 'Los productos' : 'El producto') : k.que === 'parejo' ? 'El descuento' : 'Los días para pagar' }, k.que === 'precio' ? unoPorUno() : k.que === 'parejo' ? parejo() : plazo()),
    v.panel({ titulo: 'Lo demás' }, crea('div.v-dos', null, campo('Durante cuántos meses', 'meses', { tipo: 'number' }), campo('Por qué lo pide', 'motivo', { ejemplo: 'Va a comprar más' })), campo('Qué ofrece a cambio', 'ofrece', { ejemplo: 'Hacer un solo pedido al mes' })),
    crea('div.v-dos', null, id && esDeLaApp(id) && (suNota(id) || !sinCostos) && v.boton({ texto: 'Borrar esta solicitud', icono: 'cierra', alTocar: () => { c.mem.captura = null; c.ve('solicitudes'); c.quita(suNota(id)?.id ?? `borra-${id}`, 'Se borró la solicitud'); } }), v.boton({ texto: id ? 'Guardar los cambios' : 'Guardar la solicitud', icono: 'si', tipo: 'fuerte', foco: 'captura-guarda', alTocar: guarda })))] });
}
export const nueva = { de: 'solicitudes', titulo: () => 'Anotar una solicitud', pinta: (e, c) => pantalla(e, c) };
export const corrige = { de: 'solicitudes', titulo: () => 'Corregir la solicitud', pinta: (e, c) => { const s = e.base.solicitudes.find((x) => x.id === c.ruta.id); return s && !s.decision ? pantalla(e, c, { id: s.id }) : null; } };

const CSS = `
.a-captura { display: grid; gap: 14px; max-width: 760px; } .a-captura > .v-panel { display: grid; gap: 14px; } .a-captura .v-nota { margin: 0; }
.a-campo { display: grid; gap: 5px; } .a-campo > span { font-weight: 600; font-size: var(--t2); } .a-campo .v-segmentos button { padding-inline: 8px; }
.a-producto { display: grid; gap: 10px; } .a-producto + .a-producto { padding-top: 14px; border-top: 1px solid var(--raya); } .a-cab { display: flex; justify-content: space-between; align-items: center; }
.a-salen:not(:empty) { margin-top: 6px; padding: 2px 12px; border-radius: 14px; background: var(--celda); }
/* Dos campos lado a lado: el nombre de uno puede ocupar dos renglones, y las cajas siguen parejas */
.a-captura .v-dos > .v-campo { grid-row: span 3; grid-template-rows: subgrid; row-gap: 5px; } .a-captura .v-dos > .v-campo > span { align-self: end; } .a-captura .v-nota:empty { display: none; }
/* Esta ficha no lleva las siglas de un cliente, así que el regreso va en su propio renglón */
.v-ficha:has(.a-captura) .v-ficha-cab { justify-items: start; text-align: left; } .v-ficha:has(.a-captura) .v-ficha-cab .v-regresa { margin-bottom: 0; }
.v-ficha-quien .v-enlace { margin-top: 4px; }
`;
export function ponEstilosDeCaptura() { if (!document.getElementById('estilos-captura')) document.head.append(crea('style', { id: 'estilos-captura' }, CSS)); }
