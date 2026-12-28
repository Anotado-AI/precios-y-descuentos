// Copia de la app «Precios y descuentos» de Anotado. No se edita aquí: para cambiar esta pantalla, lee «Cómo se cambia algo» en PANTALLAS.md.
// Margen: a dónde se va la lista de precios, quién paga menos por lo mismo, lo que no deja y lo que se vendió abajo del mínimo. Y las
// fichas de un cliente y de un producto. «Dónde subir» y la ficha de una familia viven en subir.js.
import * as v from '../piezas/componentes.js';
import * as g from '../piezas/graficas.js';
import { esc, mide } from '../piezas/base.js';
import { autorizada, cargosDe, cuenta as arma, debajoDelMinimo, fichaCliente, historial, loQueDejaCadaUno, loQueNoDeja, margenDelMes, minuscula, pctDe, porCien, quienPagaMenos, redondea, renglon, renglonesDe, siSuboElPrecio, suma, total, valorEn } from '../../motor/logica.js';
import { fichaDeCliente, porQueQuedo, porRegresar, preciosDeProducto } from '../../motor/seguimiento.js';
import { MESES_PARA_VER_EL_ALZA, dondeSubir, elasticidadDe, elasticidades } from '../../motor/elasticidad.js';
import { b, conSigno, corto, crea, elMes, enCuenta, enLetra, enPlural, loQueCubre, loQuePide, mayuscula, mesesEnLetra, monto, nota, numero, pesos, piezas, pila, porciento, puntos, que, siglas, una, verCuenta } from './comun.js';
import { subir } from './subir.js';
export { familia } from './subir.js';

// ================================================================== cuentas que faltan en la lógica. Son puras: juntan lo que ella ya da.
const CARGO = { descuento: 'Descuentos', bonificacion: 'Bonificaciones', notas: 'Notas de crédito', flete: 'Fletes', credito: 'Costo del crédito' };
const FUERA = Object.keys(CARGO);
/** Los renglones más grandes y, en uno solo, los demás. */
function enDiez(titulo, lista, quien, total_, concepto) {
  const diez = lista.slice(0, 10), otros = lista.length - diez.length;
  return arma(titulo, [...diez.map(quien), ...(otros ? [renglon(otros === 1 ? 'El otro cliente' : `Los otros ${numero(otros)} clientes`, '', redondea(total_ - suma(diez, (x) => quien(x).valor)))] : [])], { concepto, valor: total_, unidad: 'pesos' }, true);
}
/** Quién se lleva un cargo en un mes: cada cliente, cuánto y qué parte de su lista. */
export function quienSeLoLleva(base, mes, clave) {
  const rs = renglonesDe(base, mes, mes), de = new Map(); for (const r of rs) { if (!de.has(r.cliente)) de.set(r.cliente, []); de.get(r.cliente).push(r); }
  const lista = [...de].map(([id, l]) => { const t = total(l); return { cliente: fichaCliente(base, base.clientes.get(id)), valor: t[clave], pct: pctDe(t[clave], t.lista) }; }).filter((x) => x.valor > 0).sort((x, y) => y.valor - x.valor), todo = total(rs)[clave];
  return { lista, total: todo, cuenta: enDiez(CARGO[clave], lista, (x) => renglon(x.cliente.nombre, x.pct === null ? '' : `${porciento(x.pct)} de su lista`, x.valor), todo, 'En el mes') };
}
/** La diferencia por cliente, y cuántos de sus casos son de los que se revisan primero. */
export function partesDePagaMenos(q) {
  const primero = new Map(); for (const x of q.lista) if (x.grupo === 'firme') primero.set(x.cliente.id, (primero.get(x.cliente.id) ?? 0) + 1);
  return { primero, cuenta: enDiez(`La diferencia en ${mesesEnLetra(q.meses)}, por cliente`, q.por_cliente, (x) => renglon(x.cliente.nombre, x.productos === 1 ? 'en un producto' : `en ${numero(x.productos)} productos`, x.en_juego), q.en_juego, 'Todos') };
}
/** El último descuento que se le autorizó a un cliente en un producto: hasta qué mes y si sigue. */
export function permisoDe(base, cliente, producto) {
  const s = base.solicitudes.filter((x) => x.cliente === cliente && x.tipo !== 'plazo' && autorizada(x) && x.decision.vigencia_desde != null && x.renglones.some((r) => r.producto === producto)).sort((x, y) => y.dia - x.dia)[0];
  if (!s) return null;
  const desde = s.decision.vigencia_desde, hasta = s.decision.sin_termino ? Infinity : desde + (s.decision.meses ?? s.meses) - 1;
  return { id: s.id, desde, hasta, estado: hasta < base.mesHoy ? 'termino' : desde > base.mesHoy ? 'por_empezar' : 'vigente' };
}
/** A qué precio hay que facturarle a un cliente que paga menos que los otros, y cuánto aguantas perder si lo haces. por: de dónde sale esa meta.
 *  «descuento»: tuvo uno que ya terminó, y la meta es el precio al que regresa, el mismo del Historial. «minimo»: los otros también pagan abajo del mínimo. «otros»: lo que pagan ellos, ya con su bonificación.
 *  Parte de lo que hoy se le factura. Si el alza es mayor que la más grande que has dado en esa familia, se reparte en pasos, y ninguno queda abajo del mínimo. */
export function siLoEmparejas(base, x) {
  const con = (alza_pct) => siSuboElPrecio(base, { cliente: x.cliente.id, producto: x.producto.id, alza_pct }), hoy = con(1).precio_hoy, bonificacion_pct = cargosDe(base, x.cliente.id).bonificacion_pct, p = base.productos.get(x.producto.id), lista = valorEn(p?.lista, base.mesHoy) ?? Infinity, minimo = valorEn(p?.minimo, base.mesHoy);
  const parejo = Math.min(lista, redondea(x.precio_de_los_otros / (1 - bonificacion_pct / 100))), r = porRegresar(base, una(base, 'historial', () => historial(base)), x.cliente.id, x.producto.id), regreso = r && r.decidio !== 'se_queda' ? r : null, por = regreso ? 'descuento' : minimo !== null && parejo < minimo - 0.004 ? 'minimo' : 'otros', meta = por === 'descuento' ? regreso.regresa : por === 'minimo' ? minimo : parejo;
  const comun = { precio_hoy: hoy, bonificacion_pct, meta, por, parejo, minimo, regreso: r };
  if (!(hoy > 0) || hoy >= meta) return { ...comun, ya: true };
  const alza_pct = (meta / hoy - 1) * 100, tope = elasticidadDe(base, { producto: x.producto.id }).sube_mas ?? null, n = por === 'otros' ? Math.ceil(alza_pct / (tope || 10) - 1e-9) : 1;
  return { ...comun, ya: false, ...con(alza_pct), alza_pct, tope, pasos: n > 1 ? [...new Set(Array.from({ length: n }, (_, i) => Math.max(minimo ?? 0, redondea(hoy + ((meta - hoy) * (i + 1)) / n))))] : [meta] };
}
/** Lo que cambiaron en un año el costo de un producto y su precio de lista. */
export function enUnAnio(base, producto) {
  const p = base.productos.get(producto), antes = Math.max(base.primerMes ?? 0, base.ultimoCerrado - 11), de = (h) => { const a = valorEn(h, antes), z = valorEn(h, base.mesHoy); return a && z ? pctDe(z - a, a, 1) : null; };
  return { meses: base.mesHoy - antes, costo_pct: de(p?.costo), lista_pct: de(p?.lista) };
}
/** Dos cifras y su suma, escritas para que se puedan sumar a mano: en miles si las tres caben, y si no, en pesos. Sin signo: el texto dice si es a favor o en contra. */
export function enMiles(a, z) {
  const l = [a, z, redondea(a + z)], cabe = l.every((n) => !n || (Math.abs(n) >= 1e4 && Math.abs(n) < 999500)), u = (n) => Math.round(n / 1e3);
  return cabe ? [u(a), u(z), u(a) + u(z)].map((n) => (n ? `$${numero(Math.abs(n))} mil` : '$0')) : l.map((n) => monto(Math.abs(n)));
}
/** Lo que faltó para llegar al mínimo, por vendedor. */
export function minimoPorVendedor(k) {
  const de = new Map(); for (const x of k.lista) { const n = x.cliente.vendedor_nombre; de.set(n, redondea((de.get(n) ?? 0) + x.falta)); }
  return [...de].map(([nombre, falta]) => ({ nombre, falta })).sort((x, y) => y.falta - x.falta);
}
/** De la lista a lo que queda, con todos sus renglones: suma al centavo. */
export function cuentaCompleta(t, titulo) {
  const sin = t.falta_todo_el_costo, van = [...Object.entries(CARGO), ...(sin ? [] : [['neto_sin_costo', 'Lo que cobraste de productos sin costo'], ['costo', 'Lo que te costó el producto']])];
  return arma(titulo, [renglon('A precio de lista', '', t.lista), ...van.filter(([k]) => t[k]).map(([k, n]) => renglon(n, `${pesos(cien(t, k), 2)} de cada $100`, -t[k]))], sin ? { concepto: 'Lo que recibiste', valor: t.neto, unidad: 'pesos' } : { concepto: t.contribucion < 0 ? 'Lo que perdiste' : 'Lo que te quedó', valor: t.contribucion, unidad: 'pesos' }, true);
}
/** Lo que el mostrador vendió de un producto en los mismos meses de la gráfica. No es un cliente con quien comparar precios. */
export function enMostrador(base, producto, meses) {
  const l = meses > 0 ? renglonesDe(base, base.ultimoCerrado - meses + 1, base.ultimoCerrado).filter((r) => r.producto === producto && r.mostrador && r.cantidad > 0) : [];
  return l.length ? redondea(suma(l, (r) => r.facturado)) : 0;
}
/** Los precios de lista distintos, en orden, y cuánto cambió el último. */
export function cambiosDeLista(historia) {
  const l = [...historia].sort((x, y) => x.desde - y.desde).filter((x, i, a) => !i || x.valor !== a[i - 1].valor), z = l.at(-1), a = l.at(-2);
  return { pasos: l, ultimo: a ? { mes: z.desde, de: a.valor, a: z.valor, pct: pctDe(z.valor - a.valor, a.valor, 1) } : null };
}

// ================================================================== palabras y piezas chicas
const enSerie = (l) => l.join(', ').replace(/, ([^,]*)$/, ' y $1');
/** «agosto», «septiembre del año pasado». Nunca el año. */
const mesDe = (e, c, m) => { const n = c.reloj.mes(e.base.mesHoy).anio - c.reloj.mes(m).anio; return `${elMes(c, m)}${n <= 0 ? '' : n === 1 ? ' del año pasado' : ` de hace ${enLetra(n)} años`}`; };
/** Los meses de los que habla una vista: «De marzo a agosto». */
const periodo = (e, c, n) => `De ${mesDe(e, c, Math.max(e.base.ultimoCerrado - n + 1, e.base.primerMes))} a ${elMes(c, e.base.ultimoCerrado)}`;
/** El nombre de una persona, sin su segundo apellido. */
const sinMaterno = (n) => { const p = n.split(' '); return p.length > 2 ? p.slice(0, -1).join(' ') : n; };
/** «Lo atiende Ofelia Dobladillo», o que nadie lo atiende. */
const loAtiende = (n, corta = sinMaterno) => (!n || n === 'Sin vendedor' ? 'No tiene vendedor' : `Lo atiende ${corta(n)}`);
/** Cuántos renglones se enseñan de entrada. Si sobra uno solo, se enseña también. */
const tope = (n, cuantos) => (n === cuantos + 1 ? n : cuantos);
const uno = (n, s, p) => (n === 1 ? s : p);
/** Cuánto es de cada $100 de lista. Las partes suman $100 exactos. */
const cien = (t, k) => porCien(t)[k] ?? 0;
const EL_CARGO = { descuento: 'los descuentos', bonificacion: 'las bonificaciones', notas: 'las notas de crédito', flete: 'los fletes', credito: 'el costo del crédito' };
const EMPIEZA_EN_COSTO = 'Las barras empiezan en tu costo, no en cero.';
/** Para que todas las cifras de una gráfica lleven los mismos decimales: $7.00 junto a $2.22. */
const parejo = (n) => (Number.isInteger(n) && n !== 0 && Math.abs(n) !== 100 ? `${pesos(n)}.00` : pesos(n));
const enCienPct = (n) => porciento(n).replace(/^([^.]+)%$/, '$1.0%');

const CSS = `
.p-mg-arriba { margin-bottom: 16px; } .p-mg-arriba .v-segmentos { max-width: 420px; }
.p-mg-vistas { margin: 2px 0 8px; scroll-padding: 40px; } .p-mg-vistas .v-segmentos { grid-auto-columns: auto; min-width: 100%; width: max-content; }
.p-mg-vistas button { min-height: 40px; padding: 0 7px; font-size: 13.2px; letter-spacing: -.02em; }
@media (max-width: 359px) { .p-mg-vistas button { padding: 0 5px; font-size: 12.5px; letter-spacing: -.03em; } }
.p-mg-nube svg { cursor: pointer; touch-action: manipulation; } .p-mg-nube [data-i]:focus { outline: none; } .p-mg-nube [data-i]:focus-visible .aro { stroke: var(--celeste); stroke-width: 4; }
.p-mg-clave { display: inline-block; flex: none; }
.p-mg-punto { margin-top: 12px; padding-top: 12px; border-top: 1px solid var(--raya); font-size: 14.5px; color: var(--sec); }
.p-mg-punto > .v-enlace { margin-top: 2px; }
.p-mg-prod { display: block; color: var(--tinta); }
@media (max-width: 999px) { .p-mg-lista > .v-panel-cab { display: grid; grid-template-columns: 1fr auto; gap: 2px 12px; } .p-mg-lista > .v-panel-cab > div { display: contents; } .p-mg-lista > .v-panel-cab p { grid-area: 2 / 1 / 3 / -1; margin: 0; } }
.v-ficha-lado .v-graf-cab h2, .p-mg-dos .v-graf-cab h2 { font-size: var(--t3); }
@media (min-width: 1000px) { .p-mg-justas .v-lienzo text { font-variant-numeric: proportional-nums; } .p-mg-lista .v-lista-controles, .p-mg-deja .v-lista-controles { grid-template-columns: 1fr; gap: 10px; } .p-mg-lista .v-busca, .p-mg-deja .v-busca { max-width: 380px; } .p-mg-lado .v-ficha-pie { display: flex; flex-wrap: wrap; } .p-mg-lado .v-ficha-pie > * { flex: 1 1 auto; min-width: 0; padding-inline: 12px; white-space: nowrap; } .p-mg-vistas { margin-bottom: 4px; } .p-mg-vistas .v-segmentos { min-width: 0; } .p-mg-vistas button { padding: 0 16px; font-size: 14px; } .p-mg-lado { position: sticky; top: 14px; } }`;
function estilos() { if (!document.getElementById('estilos-precios-margen')) document.head.append(crea('style', { id: 'estilos-precios-margen' }, CSS)); }

/** Una gráfica propia, al ancho de su caja: dibuja(W) devuelve { alto, svg }. */
function lienzo({ titulo, sub, clase, alto, leyenda, dice }, dibuja) {
  const caja = crea('div.v-lienzo', { estilo: { 'min-height': `${alto}px` } }); let ancho = 0;
  const pinta = (fuerza) => {
    const W = Math.floor(caja.clientWidth); if (!W || (W === ancho && !fuerza)) return; ancho = W;
    const d = dibuja(W); caja.innerHTML = `<svg width="${W}" height="${d.alto}" viewBox="0 0 ${W} ${d.alto}" role="${d.grupo ? 'group' : 'img'}" aria-label="${esc(dice)}">${d.svg}</svg>`;
  };
  new ResizeObserver(() => pinta()).observe(caja); document.fonts?.ready.then(() => pinta(true));
  const fig = crea('figure.v-grafica', { clase }, crea('figcaption.v-graf-cab', null, crea('div', null, crea('h2', null, titulo), sub && crea('p', null, sub))), caja, leyenda);
  return { fig, caja, pinta };
}
const n1 = (x) => +(+x).toFixed(1);
const letrero = (x, y, t, { ancla = 'start', color = 'var(--sec)', peso = 400, tam = 12, halo = '#fff' } = {}) => `<text x="${n1(x)}" y="${n1(y)}" font-size="${tam}" font-weight="${peso}" text-anchor="${ancla}" fill="${color}" stroke="${halo}" stroke-width="3.5" stroke-linejoin="round" paint-order="stroke" pointer-events="none">${esc(t)}</text>`;

/** El mensaje para el vendedor. Nada se manda solo: abre WhatsApp o lo copia. */
function escribeA(vendedor, sub, texto, hoja, regresar) {
  const o = { titulo: `Escríbele a ${pila(vendedor)}`, sub, cuerpo: [nota('Es para tu vendedor, no para el cliente. Cámbiale lo que quieras.'), v.mensaje({ texto, medios: ['whatsapp', 'copiar'] })] };
  return hoja ? hoja.pon({ ...o, regresar }) : v.abreHoja(o);
}
const conVendedor = (cl) => cl.vendedor != null;

// ================================================================== las cinco vistas
const VISTAS = [{ id: 'mes', nombre: 'A dónde se va', corto: 'El mes' }, { id: 'paga-menos', nombre: 'Quién paga menos', corto: 'Pagan menos' }, { id: 'no-deja', nombre: 'Qué deja cada uno', corto: 'Qué dejan' }, { id: 'minimo', nombre: 'Abajo del mínimo', corto: 'Mínimo' }, { id: 'subir', nombre: 'Dónde subir', corto: 'Subir' }];
const PINTA = { mes: vistaMes, 'paga-menos': vistaPagaMenos, 'no-deja': vistaNoDeja, minimo: vistaMinimo, subir: (e, c) => subir(e, c) };

export function margen(e, c) {
  const id = c.ruta.id ?? 'mes'; if (!PINTA[id]) return null;
  estilos(); c.mem.vista = id;
  const tiras = crea('nav.p-segmentos.p-mg-vistas', { 'aria-label': 'Qué quieres ver del margen' }, v.segmentos({ nombre: 'Vistas del margen', elegida: id, opciones: VISTAS.map((x) => ({ id: x.id, nombre: c.compu ? x.nombre : x.corto })), alCambiar: (x) => c.ve('margen', x === 'mes' ? undefined : x) }));
  // Si no caben todas, que la elegida se vea
  requestAnimationFrame(() => { const p = tiras.querySelector('[aria-pressed=true]'); if (p && tiras.scrollWidth > tiras.clientWidth) tiras.scrollLeft = p.offsetLeft - (tiras.clientWidth - p.offsetWidth) / 2; });
  return [tiras, e.base.primerMes === null || e.base.ultimoCerrado < e.base.primerMes ? v.panel({}, v.vacio({ icono: 'embudo', titulo: 'Todavía no hay un mes completo', texto: 'Cuando termine el primer mes con ventas, aquí vas a ver a dónde se va tu lista de precios.' })) : PINTA[id](e, c)].flat();
}
// ------------------------------------------------------------------ de dónde vienes
/** El cascarón no dice de qué pantalla vienes, así que aquí se anota cada cambio y, al regresar, se borra el paso. */
const camino = [], sinConsulta = (h = '') => h.replace(/\?.*$/, '');
/** Pone al día por dónde has pasado; la última es donde estás. Se puede llamar varias veces: al pintar una ficha, este aviso puede no haber llegado todavía. */
function apuntaElPaso() {
  const h = location.hash.slice(1) || '/', son = (i) => camino.length >= -i && sinConsulta(camino.at(i)) === sinConsulta(h);
  if (son(-2)) camino.pop(); if (son(-1)) camino[camino.length - 1] = h; else { camino.push(h); if (camino.length > 50) camino.shift(); }
}
if (typeof location === 'object' && typeof addEventListener === 'function') { apuntaElPaso(); addEventListener('hashchange', apuntaElPaso); }
const SE_LLAMA = { solicitudes: 'Solicitudes', solicitud: 'La solicitud', cuenta: 'La cuenta', cambio: 'A cambio', historial: 'Historial', descuento: 'El descuento', familia: 'La familia', producto: 'El producto' };
/** El regreso de una ficha: a la pantalla en la que estabas, con su nombre. Si no vienes de esta app, a Margen. */
function deVuelta(e, c) {
  apuntaElPaso(); const antes = camino.at(-2) ?? '', [pantalla, id] = sinConsulta(antes).split('/').filter(Boolean).map(decodeURIComponent), vista = VISTAS.find((x) => x.id === (id ?? 'mes'));
  const texto = pantalla === 'margen' ? vista && (vista.id === 'mes' ? 'Margen' : vista.nombre) : pantalla === 'cliente' ? e.base.clientes.has(id) && corto(e.base.clientes.get(id).nombre) : SE_LLAMA[pantalla];
  return texto ? { texto, href: `#${/[?&]que=/.test(antes) ? sinConsulta(antes) : antes}` } : { texto: 'Margen', href: c.liga('margen') };
}

// ------------------------------------------------------------------ 1. a dónde se va
/** De la lista a lo que recibes. La línea de abajo es el costo: lo que sobresale es lo que te queda. */
function cascadaDe(t, { titulo, en = 'cien', alTocar, sub }) {
  const x = (k) => (en === 'cien' ? cien(t, k) : t[k]), queda = t.contribucion >= 0;
  const sin = t.falta_todo_el_costo;
  return g.cascada({ titulo, sub: sin ? sub?.replace(EMPIEZA_EN_COSTO, '').trim() || null : sub, base: sin ? null : { nombre: 'Tu costo', valor: x('costo') }, formato: en === 'cien' ? parejo : undefined, alTocar,
    renglones: [{ nombre: 'Lista', valor: x('lista'), tipo: 'total' }, ...Object.keys(CARGO).filter((k) => t[k] > 0).map((k) => ({ clave: k, nombre: k === 'credito' ? 'Crédito' : CARGO[k], valor: -x(k) })), { nombre: 'Recibes', valor: x('neto'), tipo: 'total', tono: sin ? 'azul' : queda ? 'verde' : 'mal' }] });
}
/** La oración que cierra la cascada: lo que recibes, lo que te costó y lo que te queda. */
const loQueQueda = (t, titulo, c) => crea('p', null, `${t.credito > 0 ? 'Ya con el costo del crédito, de' : 'De'} cada $100 de lista recibes ${pesos(cien(t, 'neto'))}. ${t.falta_todo_el_costo ? 'Falta el costo para saber cuánto te queda. ' : `${t.neto_sin_costo ? `De eso, ${pesos(cien(t, 'neto_sin_costo'))} son de productos sin costo; los demás te cuestan` : 'El producto te cuesta'} ${pesos(cien(t, 'costo'))} y ${t.contribucion < 0 ? 'pierdes' : 'te quedan'} `}`, !t.falta_todo_el_costo && [b(pesos(Math.abs(cien(t, 'contribucion'))), t.contribucion < 0 ? 'mal' : 'bien'), '. '], verCuenta(cuentaCompleta(t, titulo), c, { enLinea: true }));

function vistaMes(e, c) {
  const base = e.base, m = una(base, 'margen', () => margenDelMes(base)), antes = m.contra_mes_anterior.length ? una(base, 'margen-antes', () => margenDelMes(base, { mes: m.mes - 1 })) : null, mes = elMes(c, m.mes), previo = antes && elMes(c, antes.mes), t = m.total;
  if (!t.lista) return [v.frase({ titulo: `En ${mes} no hubo ventas.` })];
  const caja = crea('div'), pon = (en) => { c.mem.en = en; v.pinta(caja, cascadaDe(t, { titulo: `De tu precio de lista a lo que recibes, ${en === 'cien' ? 'por cada $100' : 'en pesos'}, ${mes}`, sub: `${EMPIEZA_EN_COSTO} Toca cualquier barra para ver quién se lo lleva.`, en, alTocar: (r) => (r.clave ? abreQuien(e, c, m.mes, r.clave) : v.abreHoja({ titulo: `Tu mes de ${mes}`, cuerpo: v.panel({}, v.cuenta(enCuenta(cuentaCompleta(t, ''), c))) })) })); };
  pon(c.mem.en ?? 'cien');
  return [
    v.frase({ cuando: `${mayuscula(mes)}, tu último mes cerrado`, titulo: `De cada $100 de tu lista se te fueron ${pesos(m.se_va_pct)} en ${mes}.`, texto: enQueSeFue(m, antes, previo), cuenta: enCuenta(m.cuenta_se_fue, c) }),
    v.rejilla('ancha-angosta',
      v.panel({}, crea('div.p-mg-arriba', null, v.segmentos({ nombre: 'En qué se mide', elegida: c.mem.en ?? 'cien', opciones: [{ id: 'cien', nombre: 'Por cada $100' }, { id: 'pesos', nombre: 'En pesos' }], alCambiar: pon })), caja, crea('div.v-abajo', null, loQueQueda(t, `Tu mes de ${mes}`, c))),
      porDonde(e, c)),
    v.rejilla('mitades', antes?.total.lista ? contraElOtro(m, antes, mes, previo) : null, porQuien(e, c, m, antes, mes, previo)),
  ];
}
/** «$1.8 millones», «$992 mil». */
const redondo = (n) => { const a = Math.abs(n); return a >= 999500 ? `$${+(a / 1e6).toFixed(1)} ${+(a / 1e6).toFixed(1) === 1 ? 'millón' : 'millones'}` : a >= 1e4 ? `$${numero(Math.round(a / 1e3))} mil` : monto(a); };
/** Cuánto fue el mes anterior, cuánto es en pesos y en qué se fue más. Lo demás de la comparación va abajo, junto a su gráfica. */
export function enQueSeFue(m, antes, previo) {
  const [k] = [...FUERA].sort((x, y) => cien(m.total, y) - cien(m.total, x)), que_ = k === 'credito' ? EL_CARGO[k] : EL_CARGO[k].replace(/^l[ao]s /, ''), cuanto = m.se_va_pct > 0 && `En pesos son ${monto(m.cuenta_se_fue.total.valor)}, ${cien(m.total, k) === m.se_va_pct ? 'todo' : cien(m.total, k) > m.se_va_pct / 2 ? 'la mayor parte' : 'sobre todo'} en ${que_}.`;
  if (!antes?.total.lista) return cuanto || '';
  const cambio = redondea(m.se_va_pct - antes.se_va_pct), ahora = m.total.bonificacion > 0, tuvo = antes.total.bonificacion > 0, por = ahora !== tuvo && cambio && cambio > 0 === ahora ? `, porque ese mes ${tuvo ? '' : 'no '}diste bonificaciones` : '';
  return [cambio ? `En ${previo} fueron ${pesos(antes.se_va_pct)}${por}.` : `En ${previo} fue lo mismo.`, cuanto].filter(Boolean).join(' ');
}
/** Por qué se fue más o menos que el mes anterior. Las bonificaciones no se pagan todos los meses: si solo uno de los dos las trae, se dicen primero, y aparte cuánto se movió lo demás. */
export function contraElMes(m, antes, mes, previo) {
  const cambio = redondea(m.se_va_pct - antes.se_va_pct), s = m.contra.sin_bonificacion, ahora = m.total.bonificacion > 0, unoSolo = ahora !== antes.total.bonificacion > 0, resto = unoSolo ? redondea(s.ahora - s.antes) : cambio, va = (n) => (n > 0 ? 'subió' : 'bajó');
  const movio = resto ? FUERA.filter((k) => !unoSolo || k !== 'bonificacion').map((k) => ({ k, cambio: (cien(m.total, k) - cien(antes.total, k)) * Math.sign(resto) })).sort((x, y) => y.cambio - x.cambio)[0] : null, cual = movio?.cambio > 0 ? EL_CARGO[movio.k] : null;
  const total = cambio ? `${mayuscula(va(cambio))} de ${pesos(antes.se_va_pct)} a ${pesos(m.se_va_pct)}` : `Se te fue lo mismo que en ${previo}`;
  if (!unoSolo) return `${total}${cual ? `, sobre todo por ${cual}` : ''}.`;
  return `${total}${cambio && cambio > 0 === ahora ? ' porque' : ', aunque'} en ${mes} ${ahora ? '' : 'no '}diste bonificaciones. Lo demás ${resto ? `${resto * cambio > 0 ? 'también ' : ''}${va(resto)} ${pesos(Math.abs(resto))}${cual ? `, sobre todo ${cual}` : ''}` : 'quedó igual'}.`;
}
/** Por qué te quedaron más o menos pesos: porque cambió la venta, porque cambió lo que te queda de cada $100, o por las dos cosas. Cuánto fue ya lo dice la cifra de arriba. */
export function porQueTeQuedo(m, antes, previo) {
  const q = porQueQuedo(m.total, antes.total); if (!q || Math.round(q.dif) === 0 || m.total.falta_todo_el_costo || antes.total.falta_todo_el_costo) return '';
  const mas = (n) => (n > 0 ? 'más' : 'menos'), va = (n) => n * q.dif > 0, pesa = (n) => va(n) && Math.abs(n) >= Math.abs(q.dif) * 0.2;
  const por = [pesa(q.por_venta) && `vendiste ${redondo(q.lista)} ${mas(q.lista)} a precio de lista`, pesa(q.por_cada_100) && `te quedó ${mas(q.por_cada_100)} de cada $100`].filter(Boolean);
  return `Te quedó ${mas(q.dif)} dinero que en ${previo} porque ${por.join(' y ')}.`;
}
/** «$3.3 y $5.6 millones», «$320 y $480 mil»: las dos con la misma unidad. Son estimaciones, por eso van redondas. */
const entre = (a, z) => { const M = Math.max(Math.abs(a), Math.abs(z)) >= 999500, u = (n) => { const x = M ? (Math.abs(n) / 1e6).toFixed(1) : String(Math.round(Math.abs(n) / 1e3)); return `${n < 0 && +x ? '−' : ''}$${x}`; }; return `${u(a)} y ${u(z)} ${M ? 'millones' : 'mil'}`; };
/** Por dónde empezar: cuatro caminos, cada uno con su cifra. Primero lo que ya se vendió mal; al final, lo que se puede ganar subiendo la lista. */
function porDonde(e, c) {
  const base = e.base, d = c.luego('margen-subir-3', () => dondeSubir(base, { alza_pct: 3 })), q = una(base, 'paga-menos', () => quienPagaMenos(base)), n = una(base, 'no-deja', () => loQueNoDeja(base)), k = una(base, 'minimo', () => debajoDelMinimo(base)), mes = elMes(c, k.mes), firme = q.por_grupo.firme;
  return v.panel({ titulo: 'Por dónde empezar' }, v.cambios([
    k.ventas > 0 && { nombre: `${mayuscula(enLetra(k.ventas))} ${uno(k.ventas, 'venta', 'ventas')} abajo de tu precio mínimo`, texto: `Al mínimo habrías recibido ${monto(k.falta)} más en ${mes}.${k.abajo_del_costo ? ` En ${enLetra(k.abajo_del_costo)} cobraste menos de lo que te cuesta el producto.` : ''}`, icono: 'aviso', tono: 'mal', href: c.liga('margen', 'minimo') },
    n.clientes.length > 0 && { nombre: `${mayuscula(enLetra(n.clientes.length, 'un'))} ${uno(n.clientes.length, 'cliente te cuesta', 'clientes te cuestan')} dinero`, texto: `Perdiste ${monto(-n.pierden_clientes)} con ${uno(n.clientes.length, 'él', 'ellos')} en ${mesesEnLetra(n.meses)}.`, icono: 'baja', tono: 'mal', href: c.liga('margen', 'no-deja') },
    q.casos > 0 && { nombre: `${mayuscula(enLetra(q.clientes, 'un'))} ${uno(q.clientes, 'cliente paga', 'clientes pagan')} menos por lo mismo`, texto: `La diferencia con los demás suma ${monto(q.en_juego)} en ${mesesEnLetra(q.meses)}.${firme.casos && firme.casos < q.casos ? ` Son ${numero(q.casos)} casos, uno por cada cliente y producto, y ${firme.casos === 1 ? 'el más claro es de' : `los ${enLetra(firme.casos)} más claros suman`} ${monto(firme.en_juego)}.` : ''}`, icono: 'clientes', tono: 'cuidado', href: c.liga('margen', 'paga-menos') },
    d?.convienen ? { nombre: d.lista.length === 1 ? 'Puedes subir 3%' : `En ${enLetra(d.convienen)} de tus ${numero(d.lista.length)} familias puedes subir 3%`, texto: `Ganarías entre ${entre(d.peor, d.mejor)} más al año.`, icono: 'etiqueta', tono: 'azul', href: c.liga('margen', 'subir') }
      : { nombre: 'Dónde puedes subir el precio', texto: d ? d.frase : 'Calculando el resultado de cada familia.', icono: 'etiqueta', tono: 'azul', href: c.liga('margen', 'subir') },
  ].filter(Boolean)));
}
function contraElOtro(m, antes, mes, previo) {
  const queda = m.contra_mes_anterior.find((x) => x.clave === 'contribucion'), claves = FUERA.filter((k) => cien(m.total, k) || cien(antes.total, k));
  return v.panel({}, g.barrasOrdenadas({ titulo: `Lo que se va de cada $100 de lista, ${mes} contra ${previo}`, clase: 'p-mg-justas', formato: parejo, ordena: false, tono: 'naranja', serie: mayuscula(mes), anterior: mayuscula(previo), filas: claves.map((k) => ({ nombre: CARGO[k], valor: cien(m.total, k), antes: cien(antes.total, k), tono: cien(m.total, k) ? undefined : 'transparent', nota: innerWidth < 360 ? null : `En ${previo}, ${parejo(cien(antes.total, k))}` })) }),
    v.datos([{ nombre: 'Se te van de cada $100', valor: pesos(m.se_va_pct), nota: `En ${previo}, ${pesos(antes.se_va_pct)}` }, ...(m.total.falta_todo_el_costo || antes.total.falta_todo_el_costo ? [] : [{ nombre: 'Te quedan de cada $100', valor: pesos(cien(m.total, 'contribucion')), nota: `En ${previo}, ${pesos(cien(antes.total, 'contribucion'))}` }, { nombre: `Te quedó en ${mes}`, valor: monto(queda.ahora), nota: Math.round(queda.cambio) === 0 ? `Lo mismo que en ${previo}` : `${monto(Math.abs(queda.cambio))} ${queda.cambio < 0 ? 'menos' : 'más'} que en ${previo}` }])]),
    crea('p.v-abajo', null, [contraElMes(m, antes, mes, previo), porQueTeQuedo(m, antes, previo)].filter(Boolean).join(' ')));
}
/** Lo que se va por línea o por vendedor. Tocar uno abre su cascada. */
function porQuien(e, c, m, antes, mes, previo) {
  const caja = crea('div'), quieto = m.por_vendedor.find((x) => x.id === null && x.lista > 0 && !x.se_va_pct), pon = (por) => {
    c.mem.por = por; const campo = `por_${por}`, l = m[campo].filter((x) => x.se_va_pct > 0);
    v.pinta(caja, g.barrasOrdenadas({ titulo: `Lo que se va de cada $100 de lista, por ${por === 'linea' ? 'línea' : 'vendedor'}, ${mes}`, sub: 'Toca cualquier barra para ver su cuenta', clase: 'p-mg-justas', formato: parejo, tono: 'naranja', serie: mayuscula(mes), anterior: previo && mayuscula(previo),
      filas: l.map((x) => ({ x, nombre: por === 'linea' ? x.nombre : sinMaterno(x.nombre), valor: x.se_va_pct, antes: antes?.[campo].find((y) => y.id === x.id)?.se_va_pct ?? null })), alTocar: (f) => abreGrupo(f.x, mes, c) }),
      por === 'vendedor' && quieto && nota(`El mostrador vende a precio de lista: ${monto(quieto.lista)} en ${mes}.`));
  };
  pon(c.mem.por ?? 'linea');
  return v.panel({}, crea('div.p-mg-arriba', null, v.segmentos({ nombre: 'Cómo se parte', elegida: c.mem.por ?? 'linea', opciones: [{ id: 'linea', nombre: 'Por línea' }, { id: 'vendedor', nombre: 'Por vendedor' }], alCambiar: pon })), caja);
}
const abreGrupo = (x, mes, c) => v.abreHoja({ titulo: x.nombre, sub: `Facturó ${monto(x.facturado)} en ${mes}`, cuerpo: v.panel({}, cascadaDe(x, { titulo: `De la lista a lo que recibes, por cada $100, ${mes}`, sub: EMPIEZA_EN_COSTO }), crea('div.v-abajo', null, loQueQueda(x, `${x.nombre}, ${mes}`, c))) });
function abreQuien(e, c, mes, clave) {
  const x = una(e.base, `lleva-${clave}`, () => quienSeLoLleva(e.base, mes, clave)), nombre = elMes(c, mes);
  v.abreHoja({ titulo: `${CARGO[clave]} de ${nombre}`, sub: `${monto(x.total)} en ${numero(x.lista.length)} ${uno(x.lista.length, 'cliente', 'clientes')}`, cuerpo: v.panel({}, g.barrasOrdenadas({ titulo: x.lista.length > 10 ? 'Los diez clientes con mayor monto y qué parte de su lista representa' : uno(x.lista.length, 'Qué cliente se lo lleva y qué parte de su lista representa', 'Qué clientes se lo llevan y qué parte de su lista representa'), formato: monto, tono: 'naranja', filas: x.lista.slice(0, 10).map((y) => ({ id: y.cliente.id, nombre: corto(y.cliente.nombre), valor: y.valor, nota: y.pct === null ? null : porciento(y.pct) })), alTocar: (f) => c.ve('cliente', f.id) }), crea('div.v-abajo', null, verCuenta(x.cuenta, c))) });
}

/** En la computadora, la ficha de la derecha sigue a la lista: si al buscar o filtrar se esconde el renglón elegido, pasa al primero que se ve. Si no queda ninguno, pide escoger. */
function sigueALaLista(caja, filas, lado, muestra) {
  const li = [...caja.querySelectorAll('.v-filas > li')], revisa = () => {
    const viejo = li.find((x) => x.hasAttribute('aria-current')), i = li.findIndex((x) => !x.hidden); if (viejo && !viejo.hidden) return;
    viejo?.removeAttribute('aria-current'); if (i < 0) { v.pinta(lado, v.panel({}, v.vacio({ icono: 'lupa', titulo: 'Escoge un renglón', texto: 'Aquí vas a ver su detalle.' }))); return; }
    li[i].setAttribute('aria-current', 'true'); muestra(filas[i]);
  };
  caja.addEventListener('input', revisa); caja.addEventListener('click', revisa); return caja;
}
/** Al tocar un renglón en la computadora se marca y se ve a la derecha. */
const marca = (ev) => { for (const li of ev.currentTarget.closest('.v-contenido, main').querySelectorAll('.v-filas > [aria-current]')) li.removeAttribute('aria-current'); ev.currentTarget.closest('li').setAttribute('aria-current', 'true'); };
/** La columna del monto se mide sin su nota («de $11,072,082») y con números angostos, y luego se salen. Aquí se le da lugar: todas las cifras ocupan lo mismo que un cero. */
function conLugar(caja, filas) {
  const ancho = (t, ...k) => mide(String(t ?? '').replace(/\d/g, '0'), ...k), falta = Math.ceil(Math.max(0, ...filas.map((f) => Math.max(ancho(f.montoNota, 12.5), ancho(f.monto, 16, 700))))) + 4, l = caja.style.getPropertyValue('--cols').trim().split(' '), i = l.length - 2;
  if (i > 0 && parseFloat(l[i]) < falta) { l[i] = `${falta}px`; caja.style.setProperty('--cols', l.join(' ')); } return caja;
}
/** Al escribir en el buscador se quita el filtro: quien busca un nombre lo quiere encontrar, esté en el grupo que esté. */
function buscaEnTodos(l) { l.addEventListener('input', (ev) => { if (ev.target.value) [...l.querySelectorAll('.v-filtros button')].find((x) => x.textContent.startsWith('Tod') && x.getAttribute('aria-pressed') !== 'true')?.click(); }); return l; }

// ------------------------------------------------------------------ 2. quién paga menos por lo mismo
const clave = (x) => `${x.cliente.id}-${x.producto.id}`;
const seisMeses = (e) => mesesEnLetra(una(e.base, 'paga-menos', () => quienPagaMenos(e.base)).meses);
/** Lo que pagan los otros, en corto: «dos de los otros tres, $234.69 o más». */
const otroPaga = (x) => { const p = pesos(x.precio_de_los_otros), n = x.comparados; return n === 1 ? `el otro, ${p}` : n === 2 ? `los otros dos, ${p} en promedio` : n > 10 ? `la mitad de los otros ${numero(n)}, ${p} o más` : x.pagan_eso_o_mas >= n ? `los otros ${enLetra(n)}, ${p} o más` : `${enLetra(x.pagan_eso_o_mas, 'uno')} de los otros ${enLetra(n)}, ${p} o más`; };
/** Los grupos en que se parten los casos: cómo se llaman, por qué están juntos y qué se dice en el renglón. */
const GRUPO = {
  firme: { nombre: 'Revísalos primero', dice: 'Paga menos que tres clientes o más que compran igual o más de ese producto, y tampoco te compra más que ellos en total.' },
  grande: { nombre: 'Compran más en total', dice: 'En total te compran más que los otros, y eso puede explicar su precio.', motivo: { texto: 'En total compra más', tono: 'azul', icono: 'clientes' } },
  pocos: { nombre: 'Uno o dos para comparar', dice: 'Solo uno o dos clientes compran igual o más: son muy pocos para asegurar que el precio está mal.' },
  permiso: { nombre: 'Con permiso', dice: 'Su precio está autorizado.', motivo: { texto: 'Tiene permiso', tono: 'bien' } },
  todos: { nombre: 'Todos', dice: 'Cada renglón muestra un cliente y un producto.' },
};
function deQuePermiso(e, c, x) {
  const p = permisoDe(e.base, x.cliente.id, x.producto.id); if (!p) return null;
  return { ...p, texto: p.estado === 'vigente' ? p.hasta === Infinity ? 'Tiene un descuento autorizado, sin fecha de término.' : `Tiene un descuento autorizado hasta ${elMes(c, p.hasta)}.` : p.estado === 'termino' ? `${suDescuento(e, c, p)}${comoLeFue(emparejado(x, e).regreso)}` : `Tiene un descuento autorizado que empieza en ${elMes(c, p.desde)}.` };
}
const suDescuento = (e, c, p) => `Su descuento terminó en ${mesDe(e, c, p.hasta)}`;
/** Qué pasó con un descuento que ya terminó, para seguir la oración: lo que cumplió o lo que ya decidiste en Historial. */
const comoLeFue = (r) => ({ regresa: '. Ya pediste regresar su precio.', se_queda: ' y decidiste dejarle ese precio.', otro_trato: ' y le ofreciste otro trato.' }[r?.decidio] ?? { cumplio: ' y sí cumplió.', no_cumplio: ' y no compró lo que prometió.' }[r?.estado] ?? '.');
function vistaPagaMenos(e, c) {
  const base = e.base, q = una(base, 'paga-menos', () => quienPagaMenos(base)), cuando = periodo(e, c, q.meses);
  if (!q.casos) return [v.frase({ cuando, titulo: 'Nadie paga menos que otro cliente que compra igual o más.' }), v.panel({}, v.vacio({ icono: 'si', titulo: 'Tus precios están parejos', texto: 'Si a alguien se le baja el precio de más, va a salir aquí con su diferencia.' }))];
  const p = una(base, 'paga-menos-partes', () => partesDePagaMenos(q)), meses = mesesEnLetra(q.meses), porCliente = c.mem.junta === 'cliente', lado = crea('div.p-mg-lado.v-solo-compu'), firme = q.por_grupo.firme;
  const muestra = (x) => { c.mem.caso = clave(x); v.pinta(lado, c.luego('margen-mide', () => elasticidades(base) && true) ? casoAlLado(x, e, c) : v.panel({}, v.espera(5))); pega(lado); };
  const grupo = c.mem.grupo === 'todos' || q.por_grupo[c.mem.grupo]?.casos ? c.mem.grupo : firme.casos ? 'firme' : 'todos', suyos = q.lista.filter((x) => grupo === 'todos' || x.grupo === grupo), elegido = suyos.find((x) => clave(x) === c.mem.caso) ?? suyos[0];
  const delGrupo = crea('span'), dice = (g_) => { c.mem.grupo = g_; delGrupo.textContent = `${GRUPO[g_].dice}${['firme', 'todos'].includes(g_) ? '' : ` ${q.por_grupo[g_].casos > 1 ? 'Suman' : 'Es una diferencia de'} ${monto(q.por_grupo[g_].en_juego)}.`} Los precios ya descuentan bonificaciones y notas de crédito.`; };
  const porCaso = () => { dice(grupo); return sigueALaLista(buscaEnTodos(v.lista({ titulo: 'Las diferencias más grandes', sub: delGrupo, clase: 'p-mg-lista', filtro: grupo, alFiltrar: dice, lado: v.enlace({ texto: 'Por cliente', icono: 'clientes', alTocar: () => { c.mem.junta = 'cliente'; c.pinta(); } }), buscar: 'Busca un cliente o un producto', limite: Math.max(10, suyos.indexOf(elegido) + 1), columnas: { nombre: 'Cliente y producto', micro: 'Él y los otros', monto: 'Diferencia' },
    filtros: ['firme', 'grande', 'pocos', 'permiso', 'todos'].filter((k) => k === 'todos' || q.por_grupo[k].casos).map((k) => ({ id: k, nombre: GRUPO[k].nombre })),
    filas: q.lista.map((x) => ({
      id: clave(x), nombre: c.compu ? x.cliente.nombre : corto(x.cliente.nombre), monto: monto(x.en_juego), elegido: c.compu && x === elegido, busca: `${x.cliente.nombre} ${x.producto.nombre}`, grupos: x.grupo, punta: true,
      contexto: [crea('span.p-mg-prod', null, x.producto.nombre), `Paga ${pesos(x.precio)} y ${x.comparados === 1 ? 'el otro' : 'los otros'}, ${pesos(x.precio_de_los_otros)}`, conDescuentoTerminado(x, e, c), x.grupo === 'pocos' ? v.motivo({ texto: x.comparados === 1 ? 'Solo hay uno para comparar' : 'Solo hay dos para comparar', tono: 'gris', icono: 'clientes' }) : GRUPO[x.grupo].motivo && v.motivo(GRUPO[x.grupo].motivo)],
      micro: c.compu ? microBrecha(x, base) : null,
      alTocar: (ev) => { if (!c.compu) return abreCaso(x, e, c); marca(ev); return muestra(x); },
    })) })), q.lista, lado, muestra); };
  const lista = porCliente ? v.lista({ titulo: 'Los que pagan menos, por cliente', sub: `La diferencia en ${meses}`, lado: v.enlace({ texto: 'Por producto', icono: 'etiqueta', alTocar: () => { c.mem.junta = null; c.pinta(); } }), buscar: 'Busca un cliente', limite: 10, columnas: { nombre: 'Cliente', monto: 'Diferencia' },
    filas: q.por_cliente.map((x) => { const k = p.primero.get(x.cliente.id); return { id: x.cliente.id, nombre: c.compu ? x.cliente.nombre : corto(x.cliente.nombre), monto: monto(x.en_juego), contexto: `En ${x.productos === 1 ? 'un producto' : `${numero(x.productos)} productos`}${k ? x.productos === 1 ? ', de los que van primero' : `, y ${k === 1 ? 'uno va' : `${enLetra(k)} van`} primero` : ''}. ${loAtiende(x.cliente.vendedor_nombre)}`, punta: true, href: c.liga('cliente', x.cliente.id) }; }) }) : porCaso();
  if (c.compu && !porCliente) muestra(elegido);
  return [
    v.frase({ cuando, titulo: `${mayuscula(enLetra(q.clientes, 'un'))} ${uno(q.clientes, 'cliente paga', 'clientes pagan')} menos que otros que compran igual o más.`,
      texto: `${q.casos === 1 ? 'Es un solo caso, de' : `Son ${numero(q.casos)} casos, uno por cada cliente y producto, y la diferencia suma`} ${monto(q.en_juego)} en ${meses}. ${firme.casos && firme.casos < q.casos ? `Empieza por ${firme.casos === 1 ? 'el más claro, de' : `los ${enLetra(firme.casos)} más claros, que suman`} ${monto(firme.en_juego)}.` : firme.casos ? 'Pregunta la razón de cada precio antes de cambiarlo.' : 'En ninguno es claro que el precio esté mal: pregunta la razón de cada uno.'}`, cuenta: enCuenta(p.cuenta, c) }),
    porCliente ? v.rejilla('una', lista) : v.rejilla('lista-ficha', lista, lado),
  ];
}
/** «Su descuento terminó en agosto», igual que en Abajo del mínimo. */
const conDescuentoTerminado = (x, e, c) => { const p = permisoDe(e.base, x.cliente.id, x.producto.id); return p?.estado === 'termino' && v.motivo({ texto: suDescuento(e, c, p), tono: 'cuidado' }); };
/** El panel de la derecha acompaña a la lista. Si es más alto que la ventana, se pega de abajo. */
function pega(lado) { requestAnimationFrame(() => { lado.style.top = `${Math.min(14, innerHeight - lado.offsetHeight - 14)}px`; }); }

/** En un renglón: lo que paga (punto) contra lo que pagan los otros (raya), entre el precio más bajo posible y la lista. */
function microBrecha(x, base) {
  const p = base.productos.get(x.producto.id), lista = valorEn(p.lista, base.mesHoy), piso = Math.min(valorEn(p.minimo, base.mesHoy) ?? x.precio, x.precio) * 0.98; if (lista === null) return null;
  const X = (n) => 7 + ((n - piso) / (lista - piso || 1)) * 70, t = document.createElement('template');
  t.innerHTML = `<svg class="v-micro" width="84" height="22" viewBox="0 0 84 22" role="img" aria-label="Paga ${pesos(x.precio)} y los otros ${pesos(x.precio_de_los_otros)}"><rect y="8" width="84" height="6" rx="3" fill="#DCE7F3"/><rect x="${n1(X(x.precio))}" y="8" width="${n1(X(x.precio_de_los_otros) - X(x.precio))}" height="6" fill="var(--g-naranja-claro)"/><rect x="${n1(X(x.precio_de_los_otros) - 1)}" y="3" width="2.4" height="16" rx="1.2" fill="var(--tinta)"/><circle cx="${n1(X(x.precio))}" cy="11" r="7" fill="#fff"/><circle cx="${n1(X(x.precio))}" cy="11" r="5" fill="var(--g-naranja)"/></svg>`;
  return t.content.firstChild;
}

const emparejado = (x, e) => una(e.base, `empareja-${clave(x)}`, () => siLoEmparejas(e.base, x));
const casiIgual = (a, z) => Math.abs(a - z) <= Math.max(0.011, 0.002 * z);
/** La lista trae el precio ya con su bonificación; la ficha del cliente, el de factura. Aquí se dicen los dos, si son distintos. */
function deFactura(x, s, meses) {
  const neto = redondea(s.precio_hoy * (1 - s.bonificacion_pct / 100)); if (casiIgual(s.precio_hoy, x.precio)) return '';
  if (casiIgual(neto, x.precio)) return `En factura paga ${pesos(s.precio_hoy)}; con su bonificación, ${pesos(x.precio)}. `;
  return `Hoy se le factura a ${pesos(s.precio_hoy)}${casiIgual(neto, s.precio_hoy) ? '' : `, ${pesos(neto)} con su bonificación`}. Los ${pesos(x.precio)} son su promedio de ${meses}. `;
}
/** Su tamaño y sus días para pagar contra los de los otros: las dos cosas que pueden explicar un precio. */
function tamanoYDias(x, e) {
  const n = x.comparados, real = e.base.clientes.get(x.cliente.id)?.paga_a, ellos = (cifra, mas) => (n === 1 ? `el otro, ${cifra}` : n === 2 ? `los otros dos, ${cifra} en promedio` : `la mitad de los otros, ${cifra} o ${mas ? 'más' : 'menos'}`), dias = (k) => (k ? `${numero(k)} días` : 'cero días');
  const tiene = x.plazo ? `Tiene ${numero(x.plazo)} días para pagar` : 'Es de contado', d = x.plazo === null ? 'No se sabe a cuántos días quedó de pagar.' : x.plazo === x.plazo_de_los_otros ? `${tiene}, ${n === 1 ? 'igual que el otro' : 'lo normal entre ellos'}.` : `${tiene} y ${ellos(dias(x.plazo_de_los_otros), x.paga_antes)}.${x.paga_antes ? ' Eso también puede explicar una parte.' : ''}`;
  return `En todos sus productos te compra ${monto(x.compra_al_mes)} al mes y ${ellos(monto(x.otros_compran_al_mes), !x.compra_mas_en_total)}.${x.compra_mas_en_total ? ' Puede ser la razón de su precio.' : ''} ${d}${real && x.plazo === null ? ` En la práctica paga a los ${numero(real)}.` : real > x.plazo + 5 ? ` En realidad paga a los ${numero(real)}.` : ''}`;
}
/** Lo que decide si se le sube: cuánto aguantas perder. Un cliente solo no se comporta como el promedio, así que no se adivina cuánto dejaría de comprar. */
function siLeCobrasIgual(x, s, c) {
  const u = x.producto.unidad; if (s.ya) return { texto: `Hoy ya se le factura a ${pesos(s.precio_hoy)}. La diferencia es de los meses pasados.`, tono: 'bien' };
  const que_ = s.contribucion_hoy === null ? 'Falta su costo para saber cuánto aguantas perder.' : s.puede_perder_pct === null ? s.contribucion_nueva > 0 ? `Hoy pierdes en cada ${u}. A ese precio ya ganas ${pesos(s.contribucion_nueva)}.` : `Hoy pierdes en cada ${u}, y a ese precio todavía pierdes.`
    : `Aguantas perder hasta ${porciento(s.puede_perder_pct)} de sus ${enPlural(u)} sin ganar menos. Si compra lo mismo, ganas ${monto(s.gana_mes_si_no_pierde)} más al mes.`;
  const n = s.pasos.length, pasos = n > 1 ? ` Es mucho para una sola vez${s.tope ? `: lo más que has subido ahí es ${porciento(s.tope)}` : ''}. Hazlo en ${enLetra(n)} pasos, con ${mesesEnLetra(MESES_PARA_VER_EL_ALZA)} entre uno y otro, y empieza en ${pesos(s.pasos[0])}.` : s.por === 'minimo' && s.tope && s.alza_pct > s.tope ? ` Es más de lo que has subido ahí, ${porciento(s.tope)}: avísale con tiempo.` : '';
  return { nombre: s.por === 'otros' ? `Si le facturas a ${pesos(s.meta)}, ${porciento(s.alza_pct)} más` : `${s.por === 'minimo' || s.regreso.al_minimo ? 'Súbelo' : 'Regrésalo'} a ${pesos(s.meta)}, ${esaMeta(s, 'tu')}: ${porciento(s.alza_pct)} más`, texto: [`${porQueEsaMeta(x, s)}${que_}${pasos} `, s.cuenta && verCuenta(s.cuenta, c, { enLinea: true })], tono: 'azul', icono: 'etiqueta' };
}
/** «tu precio mínimo» o «su precio de antes». */
const esaMeta = (s, de) => (s.por === 'minimo' || s.regreso?.al_minimo ? `${de} precio mínimo` : 'su precio de antes');
/** De dónde sale el precio al que se le quiere llegar, para que la cifra no aparezca sola. */
function porQueEsaMeta(x, s) {
  const otros = x.comparados === 1 ? 'El otro también paga' : 'Los otros también pagan';
  if (s.por === 'minimo') return `${otros} abajo de tu mínimo. `;
  if (s.por === 'descuento') return s.regreso.al_minimo ? x.precio_de_los_otros < s.meta ? `${otros} abajo de tu mínimo. ` : 'El precio que tenía antes de su descuento ya quedó abajo. ' : s.meta < s.parejo && !casiIgual(s.meta, s.parejo) ? `Todavía pagaría menos que ${x.comparados === 1 ? 'el otro' : 'los otros'}. ` : '';
  return s.bonificacion_pct < 0.05 ? '' : casiIgual(s.meta * (1 - s.bonificacion_pct / 100), x.precio_de_los_otros) ? `Con su bonificación le queda en ${pesos(x.precio_de_los_otros)}, igual que ${x.comparados === 1 ? 'al otro' : 'a los otros'}. ` : 'Es tu precio de lista. ';
}
/** Lo que hay que saber de un caso: si algo explica su precio, si tuvo permiso y qué aguantas si le cobras lo mismo que a los otros. */
function saberDelCaso(x, e, c) {
  const s = emparejado(x, e), p = deQuePermiso(e, c, x);
  return puntos([
    { texto: tamanoYDias(x, e), tono: x.compra_mas_en_total || x.paga_antes ? 'cuidado' : 'gris', icono: 'clientes' },
    x.comparados < 3 && { texto: `${x.comparados === 1 ? 'Solo un cliente compra' : 'Solo dos clientes compran'} igual o más que él. Es poco para decir que su precio está mal.`, tono: 'cuidado', icono: 'clientes' },
    p && { texto: p.texto, tono: p.estado === 'termino' ? 'cuidado' : 'azul', icono: 'historial', href: c.liga('descuento', p.id) },
    siLeCobrasIgual(x, s, c),
  ]);
}
const mensajeCaso = (x, e, c) => `${pila(x.cliente.vendedor_nombre)}, revisa por favor el precio de ${corto(x.cliente.nombre)} en ${minuscula(x.producto.nombre)}.\n\nPaga ${pesos(x.precio)}${emparejado(x, e).bonificacion_pct >= 0.05 ? ' ya con su bonificación' : ''}. ${x.los_otros} La diferencia suma ${monto(x.en_juego)} en ${seisMeses(e)}.\n\n${loQueLePides(x, e, c)}`;
/** Cómo cierra el mensaje: con la misma meta que enseña la pantalla. */
function loQueLePides(x, e, c) {
  const s = emparejado(x, e), p = deQuePermiso(e, c, x), a = pesos(s.meta), termino = p?.estado === 'termino' ? `${suDescuento(e, c, p)}${s.regreso?.decidio === 'se_queda' ? ' y decidimos dejarle ese precio' : s.regreso?.decidio === 'regresa' ? '. Ya pedí regresar su precio' : comoLeFue(s.regreso).replace(/\.$/, '')}.` : '';
  if (s.ya) return `${termino} Hoy ya se le factura a ${pesos(s.precio_hoy)}. ¿Por qué pagaba menos?`.trim();
  if (s.por === 'descuento') return `${termino} ${s.regreso.estado === 'cumplio' && !s.regreso.decidio ? `¿Se lo renovamos o lo regresamos a ${a}, ${esaMeta(s, 'nuestro')}?` : `Hay que ${s.regreso.al_minimo ? 'subirlo' : 'regresarlo'} a ${a}, ${esaMeta(s, 'nuestro')}. ¿Desde cuándo se lo podemos facturar así?`}`;
  return `${termino ? `${termino} ` : ''}¿Por qué tiene ese precio? ${s.por === 'minimo' ? `Los otros también pagan abajo de nuestro mínimo, así que la meta es ${a}. Si no hay una razón, dime desde cuándo se lo podemos facturar así.` : `Si no hay una razón, dime desde cuándo le podemos facturar a ${a}${casiIgual(s.meta, x.precio_de_los_otros) ? `, lo mismo que ${x.comparados === 1 ? 'al otro' : 'a los demás'}` : s.meta < s.parejo - 0.004 || !casiIgual(s.meta * (1 - s.bonificacion_pct / 100), x.precio_de_los_otros) ? '' : `. Ya con su bonificación le queda igual que ${x.comparados === 1 ? 'al otro' : 'a los demás'}`}.`}`;
}
const consejoCaso = (x, e, c) => ({ titulo: `Paga ${pesos(x.precio)} y ${otroPaga(x)}.`, texto: [`${deFactura(x, emparejado(x, e), seisMeses(e))}La diferencia es de ${monto(x.en_juego)} en ${seisMeses(e)}. `, verCuenta(x.cuenta, c, { enLinea: true })] });
function casoAlLado(x, e, c) {
  return v.ficha({ modo: 'lado', titulo: x.cliente.nombre, texto: x.producto.nombre, ligaFicha: { href: c.liga('cliente', x.cliente.id) }, consejo: { ...consejoCaso(x, e, c), tono: 'cuidado' },
    secciones: [nubeDe(x.producto.id, e, c, { elegido: x.cliente.id, sinNombre: true }), saberDelCaso(x, e, c)],
    acciones: [v.boton({ texto: 'El producto', icono: 'etiqueta', href: c.liga('producto', x.producto.id) }), conVendedor(x.cliente) && v.boton({ texto: `Escríbele a ${pila(x.cliente.vendedor_nombre)}`, icono: 'mensaje', tipo: 'fuerte', alTocar: () => escribeA(x.cliente.vendedor_nombre, `Por el precio de ${corto(x.cliente.nombre)}`, mensajeCaso(x, e, c)) })].filter(Boolean) });
}
function abreCaso(x, e, c) {
  const h = v.abreHoja({ titulo: corto(x.cliente.nombre), sub: x.producto.nombre, cuerpo: v.panel({}, v.espera(5)) });
  const pon = () => { h.pon({ titulo: corto(x.cliente.nombre), sub: x.producto.nombre,
    cuerpo: [v.consejo(consejoCaso(x, e, c)), v.panel({}, nubeDe(x.producto.id, e, c, { elegido: x.cliente.id, sinNombre: true })), v.panel({ titulo: 'Antes de moverle' }, saberDelCaso(x, e, c)), crea('div.v-dos', null, v.boton({ texto: 'Cliente', icono: 'clientes', tipo: 'claro', href: c.liga('cliente', x.cliente.id) }), v.boton({ texto: 'Producto', icono: 'etiqueta', tipo: 'claro', href: c.liga('producto', x.producto.id) }))],
    botones: conVendedor(x.cliente) ? [v.boton({ texto: `Escríbele a ${pila(x.cliente.vendedor_nombre)}`, icono: 'mensaje', tipo: 'fuerte', alTocar: () => escribeA(x.cliente.vendedor_nombre, `Por el precio de ${corto(x.cliente.nombre)}`, mensajeCaso(x, e, c), h, pon) })] : [] }); };
  setTimeout(pon, 60);
}

// ------------------------------------------------------------------ la nube: cuánto compra cada cliente y qué precio paga
/** Un punto por cliente. A la derecha, el que más compra; arriba, el que paga más. Con uno elegido se ve contra quiénes se compara, lo que
    pagan y cuánto le falta. Se toca cualquier punto y con las flechas se recorren. */
function nubeDe(producto, e, c, { elegido, titulo, sinNombre } = {}) {
  const p = una(e.base, `producto-${producto}`, () => preciosDeProducto(e.base, producto)), casos = new Map(una(e.base, 'paga-menos', () => quienPagaMenos(e.base)).lista.filter((x) => x.producto.id === producto).map((x) => [x.cliente.id, x])), u = p.producto.unidad, l = [...p.puntos].sort((x, y) => x.al_mes - y.al_mes);
  if (l.length < 2) {
    const mostro = enMostrador(e.base, producto, p.meses), [solo] = l;
    if (!solo) return crea('p', null, mostro ? `En ${mesesEnLetra(p.meses)} solo se ha vendido en el mostrador: ${monto(mostro)}.` : `Nadie lo ha comprado en ${mesesEnLetra(p.meses)}.`);
    return crea('div', null, crea('p', null, mostro ? 'Además del mostrador, solo lo compra ' : 'Solo lo compra ', b(solo.cliente.nombre), `: ${piezas(solo.al_mes, u)} al mes a ${pesos(solo.precio)}. No hay con quién compararlo.`), v.enlace({ texto: 'Ver al cliente', punta: true, href: c.liga('cliente', solo.cliente.id) }));
  }
  let en = Math.max(0, l.findIndex((x) => x.cliente.id === (elegido ?? [...l].sort((x, y) => (y.comparados >= 3) - (x.comparados >= 3) || y.en_juego - x.en_juego)[0].cliente.id))), sitios = [];
  const detalle = crea('div.p-mg-punto', { 'aria-live': 'polite' }), hay = l.some((x) => x.paga_menos);
  const cuenta = (nueva = true) => { const x = l[en], k = casos.get(x.cliente.id); if (!nueva) { detalle.replaceChildren(crea('p', null, 'Toca otro punto para ver quién es y cuánto paga.')); return; } detalle.replaceChildren(crea('p', null, b(corto(x.cliente.nombre)), ` compra ${piezas(x.al_mes, u)} al mes y paga ${pesos(x.precio)}. ${k ? k.los_otros : en === l.length - 1 ? 'Es el que más compra.' : 'No paga menos que los que compran igual o más.'}`), v.enlace({ texto: 'Ver al cliente', punta: true, href: c.liga('cliente', x.cliente.id) })); };
  const simbolo = (tipo) => { const t = document.createElement('template'); t.innerHTML = `<svg class="p-mg-clave" width="13" height="12" viewBox="0 0 13 12" aria-hidden="true">${tipo ? '<path d="M1 1.5h11L6.500 11Z" fill="var(--g-naranja)"/>' : '<circle cx="6.5" cy="6" r="5" fill="var(--g-claro)"/>'}</svg>`; return t.content.firstChild; };
  const leyenda = crea('ul.v-leyenda', null, hay && crea('li', null, simbolo(true), 'Paga menos que quien compra igual o más'), crea('li', null, simbolo(false), hay ? 'Los demás clientes' : 'Cada cliente'));
  const ALTO = 270, { fig, caja, pinta } = lienzo({ titulo: titulo ?? 'Cuánto compra cada cliente y qué precio paga', sub: `${sinNombre ? mayuscula(enPlural(u)) : `${p.producto.nombre}. ${mayuscula(enPlural(u))}`} al mes y precio por ${u}, sin IVA. ${periodo(e, c, p.meses)}, con la lista de hoy, ya descontando bonificaciones`, clase: 'p-mg-nube', alto: ALTO, leyenda,
    dice: `Cuánto compra al mes cada cliente y qué precio paga. ${l.length} clientes. Lista ${pesos(p.lista ?? 0)}${p.minimo === null ? '' : `, mínimo ${pesos(p.minimo)}`}` }, (W) => {
    const min = l[0].al_mes, max = l.at(-1).al_mes, porPotencias = max / min > 15, f = porPotencias ? Math.log10 : (n) => n, a = porPotencias ? f(min) : 0, z = f(max), X = (n) => 14 + ((f(n) - a) / (z - a || 1)) * (W - 28);
    const arriba = 34, piso = ALTO - 38, val = [...l.map((x) => x.precio), p.lista, p.minimo].filter((n) => n !== null), lo = Math.min(...val), hi = Math.max(...val), aire = (hi - lo) * 0.08 || hi * 0.05, Y = (n) => arriba + (1 - (n - lo + aire) / (hi - lo + aire * 1.2)) * (piso - arriba);
    const x = l[en], k = casos.get(x.cliente.id), xs = X(x.al_mes), ys = Y(x.precio), ym = k && Y(k.precio_de_los_otros); let s = '';
    if (p.minimo !== null) s += `<rect x="0" y="${n1(Y(p.minimo))}" width="${W}" height="${n1(piso - Y(p.minimo))}" fill="var(--rojo-fondo)"/>`;
    if (k) s += `<rect x="${n1(xs)}" y="17" width="${n1(W - xs)}" height="${piso - 17}" fill="var(--azul)" opacity=".07"/>`;
    // el eje de abajo: cuánto compra
    const paso = porPotencias ? null : [1, 2, 2.5, 5, 10].map((q) => q * 10 ** Math.floor(Math.log10(max / 4))).find((q) => q >= max / 4), marcas = porPotencias ? [0.1, 1, 10, 100, 1e3, 1e4, 1e5, 1e6].flatMap((q) => (z - a < 1.6 ? [q, 2 * q, 5 * q] : z - a < 2.6 ? [q, 3 * q] : [q])).filter((q) => q >= min * 0.999 && q <= max * 1.001) : Array.from({ length: 6 }, (_, i) => i * paso).filter((q) => q <= max * 1.001);
    s += `<line x1="0" x2="${W}" y1="${piso}" y2="${piso}" stroke="var(--g-eje)"/>`; let fin = -9;
    for (const q of marcas) { const t = numero(q), w = mide(t, 12) / 2, cx = Math.min(W - w, Math.max(w, X(q))); if (cx - w < fin + 10) continue; fin = cx + w; s += `<line x1="${n1(X(q))}" x2="${n1(X(q))}" y1="${piso}" y2="${piso + 4}" stroke="var(--g-eje)"/>${letrero(cx, piso + 17, t, { ancla: 'middle', color: 'var(--ter)' })}`; }
    s += letrero(W / 2, ALTO - 4, `${mayuscula(enPlural(u))} al mes`, { ancla: 'middle' });
    if (p.lista !== null) s += `<line x1="0" x2="${W}" y1="${n1(Y(p.lista))}" y2="${n1(Y(p.lista))}" stroke="#8CA5C1" stroke-width="1.5"/>${letrero(0, Y(p.lista) - 7, `Lista ${pesos(p.lista)}`)}`;
    if (p.minimo !== null) s += `<line x1="0" x2="${W}" y1="${n1(Y(p.minimo))}" y2="${n1(Y(p.minimo))}" stroke="var(--tinta)" stroke-width="1.5" stroke-dasharray="5 4"/>`;
    if (k) s += `<line x1="${n1(xs)}" x2="${W}" y1="${n1(ym)}" y2="${n1(ym)}" stroke="var(--azul)" stroke-width="2"/><line x1="${n1(xs)}" x2="${n1(xs)}" y1="${n1(ym)}" y2="${n1(ys)}" stroke="var(--g-naranja)" stroke-width="2.5"/>`;
    sitios = l.map((y) => [X(y.al_mes), Y(y.precio)]);
    const punto = (i) => { const y = l[i], [px, py] = sitios[i], viva = i === en, r = viva ? 8.5 : 6; return `<g data-i="${i}" role="button" tabindex="${viva ? 0 : -1}" aria-pressed="${viva}" aria-label="${esc(`${y.cliente.nombre}, ${piezas(y.al_mes, u)} al mes, paga ${pesos(y.precio)}${y.paga_menos ? ', paga menos que quien compra igual o más' : ''}`)}">${viva ? `<circle class="aro" cx="${n1(px)}" cy="${n1(py)}" r="13" fill="#fff" stroke="var(--tinta)" stroke-width="2"/>` : ''}${y.paga_menos ? `<path d="M${n1(px - r)} ${n1(py - r * 0.75)}h${n1(r * 2)}L${n1(px)} ${n1(py + r)}Z" fill="var(--g-naranja)" stroke="#fff" stroke-width="1.6" stroke-linejoin="round" paint-order="stroke"/>` : `<circle cx="${n1(px)}" cy="${n1(py)}" r="${r}" fill="var(--g-claro)" stroke="#fff" stroke-width="1.6"/>`}</g>`; };
    s += [...l.keys()].filter((i) => i !== en).sort((i, j) => l[i].paga_menos - l[j].paga_menos).map(punto).join('') + punto(en);
    if (p.minimo !== null) {   // donde tape menos puntos
      const t = `Mínimo ${pesos(p.minimo)}`, w = mide(t, 12), libre = (x0, y) => sitios.filter(([px, py]) => px > x0 - 8 && px < x0 + w + 8 && py > y - 17 && py < y + 8).length + (k && xs > x0 && xs < x0 + w ? 1 : 0), ym_ = Y(p.minimo), cual = [[0, ym_ + 15], [0, ym_ - 7], [W - w, ym_ + 15], [W - w, ym_ - 7], [(W - w) / 2, ym_ + 15]].filter(([, y]) => y < piso - 2).sort((i, j) => libre(...i) - libre(...j))[0];
      s += letrero(...cual, t, { halo: cual[1] > ym_ ? '#FDECEA' : '#fff', color: 'var(--rojo)' });
    }
    if (k) {
      const t = pesos(k.precio_de_los_otros), w = mide(t, 13, 600), tapa = (y) => sitios.filter(([px, py]) => px > W - w - 8 && py > y - 17 && py < y + 8).length + (p.lista !== null && Math.abs(y - 5 - Y(p.lista)) < 11 ? 9 : 0) + (p.minimo !== null && Math.abs(y - 5 - Y(p.minimo)) < 9 ? 2 : 0);
      s += letrero(W, 11, 'Compran igual o más', { ancla: 'end', color: 'var(--azul)', peso: 600 }) + letrero(W, [ym - 9, ym + 18].sort((i, j) => tapa(i) - tapa(j))[0], t, { ancla: 'end', color: 'var(--azul)', peso: 600, tam: 13 });
    }
    return { alto: ALTO, svg: s, grupo: true };
  });
  const elige = (i, foco) => { en = i; pinta(true); cuenta(); if (foco) caja.querySelector(`[data-i="${i}"]`)?.focus(); };
  const cerca = (ev) => { const r = caja.getBoundingClientRect(), px = ev.clientX - r.left, py = ev.clientY - r.top; let m = 42, q = null; sitios.forEach(([sx, sy], i) => { const d = Math.hypot(sx - px, sy - py); if (d < m) { m = d; q = i; } }); return q; };
  caja.addEventListener('click', (ev) => { const i = cerca(ev) ?? ev.target.closest?.('[data-i]')?.dataset.i; if (i != null) elige(+i); });
  caja.addEventListener('keydown', (ev) => { const d = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[ev.key]; if (d) { ev.preventDefault(); elige((en + d + l.length) % l.length, true); } });
  const globo = crea('div.v-globo', { hidden: true, 'aria-hidden': 'true' }); fig.append(globo); fig.style.position = 'relative';
  caja.addEventListener('pointermove', (ev) => { if (ev.pointerType !== 'mouse') return; const i = cerca(ev); if (i === null) { globo.hidden = true; return; } const y = l[i]; globo.replaceChildren(crea('b', null, corto(y.cliente.nombre)), crea('span', null, 'Compra', crea('em', null, `${piezas(y.al_mes, u)} al mes`)), crea('span', null, 'Paga', crea('em', null, pesos(y.precio)))); globo.hidden = false; const w = globo.offsetWidth, [sx, sy] = sitios[i]; globo.style.transform = `translate(${Math.max(0, Math.min(caja.clientWidth - w, sx - w / 2))}px,${caja.offsetTop + sy - globo.offsetHeight - 14}px)`; });
  caja.addEventListener('pointerleave', () => { globo.hidden = true; });
  cuenta(!elegido); fig.append(detalle);
  return fig;
}

// ------------------------------------------------------------------ 3. qué deja cada uno
const dosQuePesan = (x) => { const l = x.pesa_mas.slice(0, 2); return l.length ? mayuscula(enSerie(l.map((y) => `${y.concepto.replace(/^(el|la|las|los) /, '')} de ${porciento(y.pct)}`))) : 'Se vende abajo del costo'; };
/** Lo que más pesa, si es lo mismo para todos: «el descuento y el flete». */
const loMismo = (l) => { const s = new Set(l.map((x) => enSerie(x.pesa_mas.slice(0, 2).map((y) => y.concepto).sort()))); return s.size === 1 && [...s][0] ? [...s][0] : null; };
const loDeCadaUno = (e) => una(e.base, 'deja-cada-uno', () => loQueDejaCadaUno(e.base));
/** Quedar en ceros es dejar de perder, no ganar: se dice junto a lo que dejan los demás. */
const noEsLaMeta = (e) => { const n = loDeCadaUno(e).con_nombre?.de_cada_100; return n > 0 ? `, pero esa no es la meta: tus clientes te dejan ${pesos(n)} de cada $100 que les facturas` : ', pero esa no es la meta'; };
/** «En un año su costo subió 10.2% y tu precio de lista no ha cambiado.» */
function costoYLista(e, producto) {
  const x = una(e.base, `anio-${producto}`, () => enUnAnio(e.base, producto)), mueve = (n) => `${n > 0 ? 'subió' : 'bajó'} ${porciento(Math.abs(n))}`; if (!x.costo_pct) return '';
  return `En ${x.meses === 12 ? 'un año' : mesesEnLetra(x.meses)} su costo ${mueve(x.costo_pct)}${x.lista_pct === null ? '' : ` y tu precio de lista ${x.lista_pct ? mueve(x.lista_pct) : 'no ha cambiado'}`}.`;
}
/** Lo que hoy se le factura a un cliente por un producto: su última compra, a la lista de hoy. */
const hoyPaga = (base, cliente, producto) => una(base, `hoy-${cliente}-${producto}`, () => siSuboElPrecio(base, { cliente, producto, alza_pct: 1 }).precio_hoy);
/** A quiénes se les vende un producto abajo del mínimo, con lo que hoy se les factura. */
const quienesPaganMenos = (x, e) => una(e.base, `abajo-${x.producto.id}`, () => x.hoy.quienes_abajo.map((id) => ({ cliente: fichaCliente(e.base, e.base.clientes.get(id)), precio: hoyPaga(e.base, id, x.producto.id), minimo: valorEn(e.base.productos.get(x.producto.id).minimo, e.base.mesHoy) })));
/** Lo que quedaría es menos de $1 de cada $1,000 que se le facturan: eso es quedar en ceros, no ganar. */
const casiEnCeros = (x) => x.hoy.queda < x.facturado / 1000;
/** Qué hacer con un cliente o un producto que no deja. Lo que hay que subir sale de los precios y costos de hoy, no de los del año que pasó. Lo primero es el mínimo. */
function paraQueDeje(x, e, antes = '') {
  const h = x.hoy, es = !!x.cliente, n = h.abajo_del_minimo, gana = h.queda >= 0, [hoy, sube, queda] = enMiles(h.queda, h.al_minimo), ceros = !gana && h.alza_pct !== null, solo = !es && x.detalle?.length === 1;
  const otros = enSerie((x.pesa_mas ?? []).filter((y) => !n || y.clave !== 'descuento').slice(0, 2).map((y) => y.concepto)), alza = `${es ? 'Subirle' : 'Subirlo'} ${porciento(h.alza_pct ?? 0)} parejo ${solo || es ? '' : 'a todos '}te dejaría en ceros${noEsLaMeta(e)}.`;
  return { tono: gana ? 'cuidado' : 'mal',
    titulo: n ? es ? `Sube a su mínimo ${n === 1 ? 'el producto que está abajo' : `los ${enLetra(n)} productos que están abajo`}.` : n === 1 ? `Cóbrale el mínimo a ${corto(quienesPaganMenos(x, e)[0].cliente.nombre)}.` : `Cóbrales el mínimo a los ${enLetra(n)} clientes que pagan menos.`
      : gana ? 'Con los precios de hoy ya no pierdes.' : ceros ? `Con ${porciento(h.alza_pct)} más de precio quedas en ceros.` : 'No hay alza que alcance: recorta los gastos que más le pesan.',
    texto: [antes, `Con los precios y costos de hoy ${!gana ? `perderías ${hoy} al año` : casiEnCeros(x) ? 'quedas casi en ceros' : `ya no pierdes: te quedarían ${hoy} al año`} si ${es ? 'compra' : 'vendes'} lo mismo.`,
      !n ? '' : gana ? ` Con el mínimo te quedarían ${sube} más.` : h.queda_al_minimo < 0 ? ` Con el mínimo recuperas ${sube} y faltarían ${queda}${otros ? `, que pueden salir ${`de ${otros}`.replace(/\bde el /, 'del ')}` : ''}.` : ` Con el mínimo recuperas ${sube} y quedarías con ${queda} a favor.`,
      ceros ? n ? h.alza_pct < 0.5 ? '' : ` ${alza}` : `${otros ? ` También sirve bajar ${otros}.` : ''} Quedar en ceros frena la pérdida${noEsLaMeta(e)}.` : ''].join('') };
}
const conLoDeHoy = (x) => (x.hoy.queda < 0 ? `Hoy perderías ${enMiles(x.hoy.queda, 0)[0]} al año` : 'Con los precios de hoy ya no pierdes');
function vistaNoDeja(e, c) {
  const quienes = loDeCadaUno(e).con_nombre;
  if (quienes?.cuantos > 0 && quienes.de_cada_100 === null) return [v.frase({ cuando: periodo(e, c, una(e.base, 'no-deja', () => loQueNoDeja(e.base)).meses), titulo: 'Falta el costo para saber qué te deja cada cliente.' }), v.panel({}, v.vacio({ icono: 'clientes', titulo: 'Falta un dato', texto: 'Carga el costo de cada producto o el margen de su línea para ver quién te deja ganancia y quién te cuesta dinero.' }))];
  const n = una(e.base, 'no-deja', () => loQueNoDeja(e.base)), en = c.mem.deja ?? (n.clientes.length ? 'cuestan' : 'clientes'), [frase, ...resto] = { cuestan: losQueCuestan, clientes: todosLosClientes, productos: losProductos }[en](e, c, n, mesesEnLetra(n.meses), periodo(e, c, n.meses));
  return [frase, crea('div.p-mg-arriba', null, v.segmentos({ nombre: 'De quién quieres ver lo que deja', elegida: en, opciones: [{ id: 'cuestan', nombre: 'Te cuestan' }, { id: 'clientes', nombre: c.compu ? 'Todos tus clientes' : 'Clientes' }, { id: 'productos', nombre: 'Productos' }], alCambiar: (x) => { c.mem.deja = x; c.pinta(); } })), ...resto].filter(Boolean);
}
const idNoDeja = (x) => (x.cliente ? `cliente-${x.cliente.id}` : `producto-${x.producto.id}`);
/** Una o dos listas con la ficha a la derecha en la computadora. En el celular, cada renglón abre la ficha completa. */
function conFichaAlLado(e, c, doce, listas, mas) {
  const todos = listas.flatMap((l) => l.quienes), lado = crea('div.p-mg-lado.v-solo-compu'), elegido = todos.find((x) => idNoDeja(x) === c.mem.noDeja) ?? todos[0], muestra = (x) => { c.mem.noDeja = idNoDeja(x); v.pinta(lado, noDejaAlLado(x, e, c, doce)); pega(lado); };
  if (c.compu) muestra(elegido);
  return v.rejilla('lista-ficha', crea('div.v-pila', null, listas.map(({ quienes, renglon: de, ...o }) => {
    const filas = quienes.map((x) => { const t = x.cliente ? 'cliente' : 'producto'; return { id: idNoDeja(x), nombre: t === 'cliente' && !c.compu ? corto(x.cliente.nombre) : x[t].nombre, punta: true, elegido: c.compu && x === elegido, ...de(x), ...(c.compu ? { alTocar: (ev) => { marca(ev); muestra(x); } } : { href: c.liga(t, x[t].id) }) }; });
    return conLugar(v.lista({ ...o, filas }), filas);
  }), mas), lado);
}
const perdio = (motivo) => (x) => ({ monto: conSigno(x.queda), montoNota: `de ${monto(x.facturado)}`, motivo: motivo ? { texto: dosQuePesan(x), tono: 'mal', icono: 'baja' } : null, contexto: conLoDeHoy(x) });
const yaPierden = (l, e, quien) => ({ titulo: 'Con el costo de hoy ya pierdes', sub: `Ganaron en el año, pero ya no. Es lo que perderías al año si ${quien === 'Cliente' ? 'te compran' : 'vendes'} lo mismo`, columnas: { nombre: quien, monto: 'Perderías' }, quienes: l,
  renglon: (x) => { const k = x.producto && una(e.base, `anio-${x.producto.id}`, () => enUnAnio(e.base, x.producto.id)).costo_pct; return { monto: conSigno(x.hoy.queda), montoNota: 'al año', motivo: k > 0 ? { texto: `Su costo subió ${porciento(k)} en un año`, tono: 'mal', icono: 'baja' } : null, contexto: `En doce meses te dejó ${monto(x.queda)}`.replace('doce meses', mesesEnLetra(una(e.base, 'no-deja', () => loQueNoDeja(e.base)).meses)) }; } });
/** Cuántas veces lo normal, si ya es para notarse. */
const veces = (x, normal) => { const k = normal > 0 ? redondea(x / normal, 1) : 0; return k >= 1.5 ? `${numero(k)} veces lo normal` : null; };

function losQueCuestan(e, c, n, doce, cuando) {
  const l = n.clientes, nc = l.length, nuevos = n.empiezan_a_perder.clientes, comun = loMismo(l), hoy = redondea(suma(l, (x) => x.hoy.queda));
  if (!nc && !nuevos.length) return [v.frase({ cuando, titulo: 'Ningún cliente te cuesta dinero.', texto: 'Todos te dejan algo después del descuento, el flete y el crédito.' }), v.panel({}, v.vacio({ icono: 'si', titulo: 'Ningún cliente te cuesta dinero', texto: 'Si algún cliente empieza a dejarte pérdida, aparecerá aquí.' }))];
  const flete = (x) => pctDe(-x.escalones.find((y) => y.clave === 'flete').valor, x.facturado) ?? 0, desc = (x) => x.escalones.find((y) => y.clave === 'descuento').parte_de_lista_pct ?? 0, barras = (titulo, de, normal, o) => g.barrasOrdenadas({ titulo, formato: enCienPct, tono: 'naranja', serie: 'Cada cliente', anterior: 'El promedio de todos tus clientes', filas: l.map((x) => ({ id: x.cliente.id, nombre: corto(x.cliente.nombre), valor: de(x), antes: normal, nota: veces(de(x), normal) })), alTocar: (f) => c.ve('cliente', f.id), ...o });
  return [
    v.frase({ cuando, titulo: nc ? `${mayuscula(enLetra(nc, 'un'))} ${uno(nc, 'cliente te costó', 'clientes te costaron')} ${monto(-n.pierden_clientes)} en ${doce}.` : `Con el costo de hoy ya pierdes con ${enLetra(nuevos.length, 'un')} ${uno(nuevos.length, 'cliente', 'clientes')}.`,
      texto: nc ? `${nc === 1 ? 'Te compra' : 'Te compran'}, pero ${comun ?? 'el descuento, el flete y lo demás'} se ${comun && !comun.includes(' y ') ? 'lleva' : 'llevan'} más de lo que ganas. Con los precios y costos de hoy ${hoy < 0 ? `perderías ${enMiles(hoy, 0)[0]} al año con ${uno(nc, 'él', 'ellos')}` : `ya no pierdes con ${uno(nc, 'él', 'ellos')}`}.` : 'En el año todavía te dejaron algo.', cuenta: nc ? enCuenta(n.cuenta_clientes, c) : null }),
    conFichaAlLado(e, c, doce, [nc && { titulo: 'Clientes que te cuestan', sub: `Lo que perdiste en ${doce} y lo que perderías con los precios y costos de hoy`, columnas: { nombre: 'Cliente', monto: 'Perdiste' }, quienes: l, renglon: perdio(!comun) }, nuevos.length && yaPierden(nuevos, e, 'Cliente')].filter(Boolean),
      nc > 0 && v.panel({ titulo: 'Lo que se llevan el descuento y el flete', clase: 'p-mg-dos' }, barras('Descuento sobre tu lista', desc, n.costo_para_todos.descuento_pct ?? 0, { leyenda: [] }), barras('Flete sobre lo que facturas', flete, n.costo_para_todos.flete_pct ?? 0))),
  ];
}
/** Todos los clientes, del que más deja al que menos. */
function todosLosClientes(e, c, n, doce, cuando) {
  const x = loDeCadaUno(e), l = x.clientes.filter((y) => !y.mostrador), t = x.con_nombre, m = x.hacen_la_mitad; if (!l.length) return [v.frase({ cuando, titulo: x.texto })];
  const filas = l.map((y) => ({ id: y.cliente.id, nombre: c.compu ? y.cliente.nombre : corto(y.cliente.nombre), busca: y.cliente.nombre, monto: y.de_cada_100 === null ? 'Sin costo' : conSigno(y.queda).replace(/^\+/, ''), montoNota: `de ${monto(y.facturado)}`, contexto: y.de_cada_100 === null ? null : y.queda < 0 ? `Pierdes ${pesos(-y.de_cada_100)} de cada $100` : `Te quedan ${pesos(y.de_cada_100)} de cada $100`, punta: true, href: c.liga('cliente', y.cliente.id) }));
  return [
    v.frase({ cuando, titulo: m === null ? x.texto : `De tus ${numero(t.cuantos)} clientes, ${m === 1 ? 'uno solo te deja' : `${enLetra(m)} te dejan`} la mitad de la ganancia.`, texto: m === null ? null : `Todos juntos te dejaron ${monto(t.queda)} en ${doce}: ${pesos(t.de_cada_100)} de cada $100 que les facturas.${x.mostrador.queda > 0 ? ` El mostrador dejó otros ${monto(x.mostrador.queda)}.` : ''}`, cuenta: enCuenta(x.cuenta, c) }),
    conLugar(v.lista({ titulo: 'Lo que te deja cada cliente', sub: 'Del que más te deja al que menos', clase: 'p-mg-deja', buscar: 'Busca un cliente', limite: tope(l.length, 12), columnas: { nombre: 'Cliente', monto: 'Te dejó' }, filas }), filas),
  ];
}
function losProductos(e, c, n, doce, cuando) {
  const l = n.productos, np = l.length, nuevos = n.empiezan_a_perder.productos, ne = nuevos.length, ya = l.filter((x) => x.hoy.queda >= 0).length;
  if (!np && !ne) return [v.frase({ cuando, titulo: 'Todos tus productos te dejan dinero.' }), v.panel({}, v.vacio({ icono: 'si', titulo: 'Ningún producto te cuesta dinero', texto: 'Si algún producto empieza a dejarte pérdida después del descuento y del flete, aparecerá aquí.' }))];
  return [
    v.frase({ cuando, titulo: np ? `${mayuscula(enLetra(np, 'un'))} ${uno(np, 'producto te costó', 'productos te costaron')} ${monto(-n.pierden_productos)} en ${doce}.` : `Con el costo de hoy ya pierdes con ${enLetra(ne, 'un')} ${uno(ne, 'producto', 'productos')}.`,
      texto: np ? [ya ? np === 1 ? 'Con los precios de hoy ya gana.' : ya === np ? 'Con los precios de hoy ya ganan.' : `Con los precios de hoy, ${enLetra(ya, 'uno')} ya ${uno(ya, 'gana', 'ganan')}.` : '', ne ? `${ne === 1 ? 'Otro ganó' : `Otros ${enLetra(ne)} ganaron`} en el año, pero con el costo de hoy ya ${uno(ne, 'pierde', 'pierden')}.` : ''].filter(Boolean).join(' ') || 'Su precio no alcanza a pagar su descuento y su flete.' : `En el año todavía te ${uno(ne, 'dejó', 'dejaron')} algo.`, cuenta: np ? enCuenta(n.cuenta_productos, c) : null }),
    conFichaAlLado(e, c, doce, [np && { titulo: 'Productos que te cuestan', sub: `Lo que perdiste en ${doce} y lo que perderías con los precios y costos de hoy${n.clientes.length ? '. En parte son las ventas de los clientes que te cuestan, así que no se suman' : ''}`, columnas: { nombre: 'Producto', monto: 'Perdiste' }, quienes: l, renglon: perdio(true) }, ne && yaPierden(nuevos, e, 'Producto')].filter(Boolean)),
  ];
}
/** Por qué no deja: cada cargo contra lo normal. */
const porQueNoDeja = (x, quien) => x.pesa_mas?.length > 0 && g.barrasOrdenadas({ titulo: 'Lo que se lleva cada cosa, contra lo normal', sub: 'El descuento, de tu lista; lo demás, de lo que facturas', formato: enCienPct, ordena: false, tono: 'naranja', serie: quien, anterior: 'Tus clientes en promedio', filas: x.pesa_mas.map((y) => ({ nombre: { credito: 'Costo del crédito', flete: 'Flete', descuento: 'Descuento', bonificacion: 'Bonificación', notas: 'Notas de crédito' }[y.clave], valor: y.pct, antes: y.normal_pct })) });
/** Los productos que hoy se le facturan abajo de su mínimo. */
const abajoDeSuMinimo = (x, e) => una(e.base, `cliente-${x.cliente.id}`, () => fichaDeCliente(e.base, x.cliente.id)).productos.filter((y) => y.abajo_del_minimo);
function mensajeNoDeja(x, e, doce) {
  const h = x.hoy, n = h.abajo_del_minimo, gana = h.queda >= 0, [hoy, sube, queda] = enMiles(h.queda, h.al_minimo), l = abajoDeSuMinimo(x, e).slice(0, 8);
  return [`${pila(x.cliente.vendedor_nombre)}, en ${doce} ${corto(x.cliente.nombre)} nos compró ${monto(x.facturado)} y perdimos ${monto(-x.queda)}. ${gana ? casiEnCeros(x) ? 'Con los precios y costos de hoy quedamos casi en ceros.' : `Con los precios y costos de hoy nos quedarían ${hoy} al año.` : `Con los precios y costos de hoy perderíamos ${hoy} al año.`}`,
    x.pesa_mas.length && `Lo que más pesa: ${enSerie(x.pesa_mas.slice(0, 3).map((y) => `${y.concepto} (${porciento(y.pct)}; lo normal es ${porciento(y.normal_pct)})`))}.`,
    n ? `Lo primero es subir a su mínimo ${n === 1 ? 'el producto que está abajo' : `los ${enLetra(n)} productos que están abajo`}. ${gana ? `Eso nos da ${sube} más al año.` : h.queda_al_minimo < 0 ? `Con eso recuperamos ${sube} al año y todavía faltarían ${queda}.` : `Con eso recuperamos ${sube} al año y quedamos con ${queda} a favor.`}${l.length ? `\n${l.map((y) => `• ${y.producto.nombre}: hoy a ${pesos(y.precio)}, el mínimo es ${pesos(y.minimo)}`).join('\n')}` : ''}`
      : !gana && h.alza_pct !== null ? `Para quedar en ceros habría que subirle ${porciento(h.alza_pct)}, o quitarle parte de lo anterior. Y quedar en ceros no es la meta.` : '',
    'Tráeme una propuesta de cómo lo arreglamos y desde cuándo.'].filter(Boolean).join('\n\n');
}
function noDejaAlLado(x, e, c, doce) {
  const t = x.cliente ? 'cliente' : 'producto', otro = t === 'cliente' ? 'producto' : 'cliente', bajos = (x.cliente ? abajoDeSuMinimo(x, e).map((y) => [y.producto, y]) : quienesPaganMenos(x, e).map((y) => [y.cliente, y])).slice(0, 8), peores = bajos.length ? [] : (x.detalle ?? []).filter((y) => y.queda < 0 && (y.producto || y.cliente)).slice(0, 4), costo = t === 'producto' && costoYLista(e, x.producto.id);
  const lista = (titulo, l) => l.length > 0 && crea('section', null, crea('h3', { estilo: { 'font-size': 'var(--t3)', 'margin-bottom': '8px' } }, titulo), v.cambios(l));
  return v.ficha({ modo: 'lado', titulo: x[t].nombre, texto: `${t === 'cliente' ? 'Compró' : 'Vendiste'} ${monto(x.facturado)} en ${doce} y te ${x.queda < 0 ? `costó ${monto(-x.queda)}` : `dejó ${monto(x.queda)}`}.`, ligaFicha: { href: c.liga(t, x[t].id) }, consejo: paraQueDeje(x, e),
    secciones: [costo && crea('p', null, costo), lista(t === 'cliente' ? 'Los que están abajo de su mínimo' : 'Quién lo paga abajo del mínimo', bajos.map(([y, k]) => ({ nombre: y.nombre, texto: `Hoy a ${pesos(k.precio)}, y el mínimo es ${pesos(k.minimo)}`, tono: 'mal', icono: t === 'cliente' ? 'etiqueta' : 'clientes', href: c.liga(otro, y.id) }))), porQueNoDeja(x, t === 'cliente' ? corto(x.cliente.nombre) : 'Este producto'), x.cuenta && crea('div', null, verCuenta(x.cuenta, c)),
      lista(t === 'cliente' ? 'Los productos donde más pierdes' : 'Los clientes con los que más pierdes', peores.map((y) => ({ texto: t === 'cliente' ? y.producto.nombre : y.cliente.nombre, monto: conSigno(y.queda), tono: 'mal', icono: t === 'cliente' ? 'etiqueta' : 'clientes', href: c.liga(otro, y[otro].id) })))].filter(Boolean),
    acciones: t === 'cliente' && conVendedor(x.cliente) ? [v.boton({ texto: `Escríbele a ${pila(x.cliente.vendedor_nombre)}`, icono: 'mensaje', tipo: 'fuerte', alTocar: () => escribeA(x.cliente.vendedor_nombre, `Por ${corto(x.cliente.nombre)}`, mensajeNoDeja(x, e, doce)) })] : [] });
}
// ------------------------------------------------------------------ 4. abajo del mínimo
function permisoDeVenta(x, k, e, c) {
  if (x.con_permiso) return { grupo: 'con', texto: 'Tenía permiso', tono: 'bien' };
  const p = permisoDe(e.base, x.cliente.id, x.producto.id); if (!p) return { grupo: 'sin', texto: 'No tiene permiso', tono: 'mal' };
  return p.hasta < k.mes ? { grupo: 'termino', texto: suDescuento(e, c, p), tono: 'cuidado', id: p.id } : p.desde <= k.mes ? { grupo: 'sin', texto: 'Se cobró menos de lo autorizado', tono: 'mal', id: p.id } : { grupo: 'sin', texto: `No tenía permiso; el suyo empieza en ${elMes(c, p.desde)}`, tono: 'mal', id: p.id };
}
function vistaMinimo(e, c) {
  const base = e.base, k = una(base, 'minimo', () => debajoDelMinimo(base)), mes = elMes(c, k.mes), cuando = `${mayuscula(mes)}, tu último mes cerrado`, antes = k.mes > base.primerMes ? una(base, 'minimo-antes', () => debajoDelMinimo(base, { mes: k.mes - 1 })) : null;
  if (![...base.productos.values()].some((p) => valorEn(p.minimo, base.mesHoy) !== null)) return [v.frase({ cuando, titulo: 'Todavía no hay precios mínimos para comparar.' }), v.panel({}, v.vacio({ icono: 'etiqueta', titulo: 'Faltan tus precios mínimos', texto: 'Carga el precio mínimo de cada producto o el margen mínimo de su línea para ver qué ventas quedaron abajo.' }))];
  if (!k.ventas) return [v.frase({ cuando, titulo: `En ${mes} no vendiste nada abajo de tu precio mínimo.` }), v.panel({}, v.vacio({ icono: 'si', titulo: 'Se respetó el mínimo', texto: 'Si alguien vende abajo del mínimo, aparecerá aquí con su cliente y su vendedor.' }))];
  // Lo que se vendió abajo del costo es lo más grave: va primero
  const l = [...k.lista.filter((x) => x.abajo_del_costo), ...k.lista.filter((x) => !x.abajo_del_costo)], bajoCosto = k.abajo_del_costo, permisos = l.map((x) => permisoDeVenta(x, k, e, c)), grupos = l.map((x, i) => `${permisos[i].grupo}${x.abajo_del_costo ? ' costo' : ''}`), cuantos = (t) => grupos.filter((y) => y.split(' ').includes(t)).length;
  const primero = k.por_cliente[0], lado = crea('div.p-mg-lado.v-solo-compu'), sin = k.ventas - k.con_permiso, idDe = (x) => `m-${clave(x)}`, porCliente = c.mem.juntaMin === 'cliente', grupo = cuantos(c.mem.grupoMin) ? c.mem.grupoMin : 'todos', suyas = l.filter((x, i) => grupo === 'todos' || grupos[i].split(' ').includes(grupo)), elegido = suyas.find((x) => idDe(x) === c.mem.venta) ?? suyas[0];
  const muestra = (x) => { c.mem.venta = idDe(x); const d = detalleMinimo(x, k, e, c); v.pinta(lado, v.ficha({ modo: 'lado', titulo: x.cliente.nombre, texto: x.producto.nombre, ligaFicha: { href: c.liga('cliente', x.cliente.id) }, consejo: d.consejo, secciones: [d.recta, d.cuenta, d.saber], acciones: [v.boton({ texto: 'El producto', icono: 'etiqueta', href: c.liga('producto', x.producto.id) }), conVendedor(x.cliente) && v.boton({ texto: `Escríbele a ${pila(x.cliente.vendedor_nombre)}`, icono: 'mensaje', tipo: 'fuerte', alTocar: () => escribeA(x.cliente.vendedor_nombre, `Por la venta a ${corto(x.cliente.nombre)}`, d.mensaje) })].filter(Boolean) })); pega(lado); };
  const lista = porCliente ? v.lista({ titulo: 'A quién le vendiste abajo del mínimo', sub: `Lo que faltó para llegar, ${mes}`, lado: v.enlace({ texto: 'Por venta', icono: 'etiqueta', alTocar: () => { c.mem.juntaMin = null; c.pinta(); } }), buscar: 'Busca un cliente', limite: 10, columnas: { nombre: 'Cliente', monto: 'Faltó' },
    filas: k.por_cliente.map((x) => ({ id: x.cliente.id, nombre: c.compu ? x.cliente.nombre : corto(x.cliente.nombre), monto: loQueFalto(x.falta, c), contexto: `${mayuscula(enLetra(x.ventas))} ${uno(x.ventas, 'venta', 'ventas')}. ${loAtiende(x.cliente.vendedor_nombre)}`, punta: true, href: c.liga('cliente', x.cliente.id) })) })
    : sigueALaLista(buscaEnTodos(v.lista({ titulo: 'Las ventas abajo del mínimo', sub: bajoCosto && bajoCosto < k.ventas ? 'Primero las que salieron abajo de lo que te cuesta el producto' : null, clase: 'p-mg-lista', lado: v.enlace({ texto: 'Por cliente', icono: 'clientes', alTocar: () => { c.mem.juntaMin = 'cliente'; c.pinta(); } }), buscar: 'Cliente, producto o vendedor', limite: Math.max(10, suyas.indexOf(elegido) + 1), columnas: { nombre: 'Cliente y producto', micro: 'Precio y mínimo', monto: 'Faltó' },
      filtro: grupo, alFiltrar: (g_) => { c.mem.grupoMin = g_; }, filtros: [{ id: 'todos', nombre: 'Todas' }, { id: 'costo', nombre: 'Abajo del costo' }, { id: 'sin', nombre: 'Sin permiso' }, { id: 'termino', nombre: 'Su descuento terminó' }, { id: 'con', nombre: 'Con permiso' }].filter((x) => x.id === 'todos' || cuantos(x.id)),
      filas: l.map((x, i) => { const p = base.productos.get(x.producto.id), lis = valorEn(p.lista, k.mes); return {
        id: idDe(x), nombre: c.compu ? x.cliente.nombre : corto(x.cliente.nombre), monto: loQueFalto(x.falta, c), busca: `${x.cliente.nombre} ${x.producto.nombre} ${x.cliente.vendedor_nombre}`, grupos: grupos[i], punta: true, elegido: c.compu && x === elegido,
        contexto: [crea('span.p-mg-prod', null, x.producto.nombre), `A ${pesos(x.precio)}, y el mínimo es ${pesos(x.minimo)}`, x.abajo_del_costo && v.motivo({ texto: 'Abajo de tu costo', tono: 'mal', icono: 'baja' }), permisos[i].id && v.motivo(permisos[i]), permisos[i].grupo === 'con' && v.motivo(permisos[i])],
        micro: c.compu && x.costo !== null && lis !== null ? conDice(g.microPrecio({ costo: Math.min(x.costo, x.precio), minimo: x.minimo, pedido: x.precio, lista: lis }), `Se vendió a ${pesos(x.precio)} y el mínimo es ${pesos(x.minimo)}`) : null,
        alTocar: (ev) => { if (!c.compu) return abreVenta(x, k, e, c); marca(ev); return muestra(x); },
      }; }) })), l, lado, muestra);
  if (c.compu && !porCliente) muestra(elegido);
  return [
    v.frase({ cuando, titulo: `En ${mes} hubo ${enLetra(k.ventas)} ${uno(k.ventas, 'venta', 'ventas')} abajo de tu precio mínimo.`,
      texto: [bajoCosto && bajoCosto === k.ventas ? `${k.ventas === 1 ? 'Cobraste' : 'En todas cobraste'} menos de lo que te cuesta el producto.` : '',
        `${k.con_permiso === 0 ? uno(k.ventas, 'No tenía', 'Ninguna tenía') : sin === 0 ? uno(k.ventas, 'Tenía', 'Todas tenían') : k.con_permiso === 1 ? 'Solo una tenía' : `Solo ${enLetra(k.con_permiso)} tenían`} permiso.`,
        `Si ${uno(k.ventas, 'la', 'las')} hubieras cobrado al mínimo, habrías recibido ${monto(k.falta)} más${k.clientes > 1 ? `; ${monto(primero.falta)} son de ${corto(primero.cliente.nombre)}` : ''}.`, antes ? antes.ventas ? `En ${elMes(c, antes.mes)} ${antes.ventas === 1 ? 'fue una' : `fueron ${enLetra(antes.ventas)}`}.` : `En ${elMes(c, antes.mes)} no hubo ninguna.` : '',
        bajoCosto && bajoCosto < k.ventas ? `Empieza por ${bajoCosto === 1 ? 'la venta' : `las ${enLetra(bajoCosto, 'una')}`} en que cobraste menos de lo que te cuesta el producto.` : ''].filter(Boolean).join(' '), cuenta: enCuenta(k.cuenta, c) }),
    porCliente ? v.rejilla('ancha-angosta', lista, deQuienEs(k, c, mes)) : v.rejilla('lista-ficha', crea('div.v-pila', null, lista, deQuienEs(k, c, mes)), lado),
  ];
}
/** En el celular no hay encabezado de columna: la cifra dice sola qué es. */
const loQueFalto = (n, c) => (c.compu ? monto(n) : `Faltaron ${monto(n)}`);
const conDice = (svg, t) => { svg.setAttribute('aria-label', t); return svg; };
function deQuienEs(k, c, mes) {
  const caja = crea('div'), pon = (por) => { c.mem.minPor = por; const l = por === 'cliente' ? k.por_cliente.map((x) => ({ id: x.cliente.id, nombre: corto(x.cliente.nombre), valor: x.falta })) : minimoPorVendedor(k).map((x) => ({ nombre: sinMaterno(x.nombre), valor: x.falta }));
    v.pinta(caja, g.barrasOrdenadas({ titulo: `Lo que faltó para llegar al mínimo, por ${por}, ${mes}`, sub: l.length > 8 ? `Las ocho diferencias más grandes, de ${numero(l.length)} ${por === 'cliente' ? 'clientes' : 'vendedores'}` : null, formato: monto, tono: 'naranja', filas: l.slice(0, 8), alTocar: por === 'cliente' ? (f) => c.ve('cliente', f.id) : undefined })); };
  pon(c.mem.minPor ?? 'vendedor');
  return v.panel({}, crea('div.p-mg-arriba', null, v.segmentos({ nombre: 'De quién es', elegida: c.mem.minPor ?? 'vendedor', opciones: [{ id: 'vendedor', nombre: 'Por vendedor' }, { id: 'cliente', nombre: 'Por cliente' }], alCambiar: pon })), caja);
}
/** Dónde cayó una venta entre lo que te cuesta y la lista. El punto de la venta va encima de todo; lo demás son rayas con su nombre abajo. */
function rectaDeVenta({ titulo, precio, costo, minimo, lista }) {
  const val = [precio, costo, minimo, lista].filter((n) => n != null), aire = (Math.max(...val) - Math.min(...val)) * 0.07 || 1, lo = Math.min(...val) - aire, hi = Math.max(...val) + aire, ALTO = 112, Y = 46, rayas = [costo != null && ['Te cuesta', costo], ['Mínimo', minimo], lista != null && ['Lista', lista]].filter(Boolean).sort((i, j) => i[1] - j[1]);
  return lienzo({ titulo, alto: ALTO, dice: `${titulo}. Se vendió a ${pesos(precio)}. ${rayas.map(([n, x]) => `${n}: ${pesos(x)}`).join('; ')}` }, (W) => {
    const X = (n) => ((n - lo) / (hi - lo)) * W, xs = X(precio), franja = (a, z, color) => `<rect x="${n1(a)}" y="${Y - 6}" width="${n1(Math.max(0, z - a))}" height="12" fill="${color}"/>`, aqui = `Se vendió a ${pesos(precio)}`, w = mide(aqui, 14, 600) / 2;
    let s = `<clipPath id="p-mg-orilla"><rect x="0" y="${Y - 6}" width="${W}" height="12" rx="6"/></clipPath><g clip-path="url(#p-mg-orilla)">${franja(0, W, '#DCE7F3')}${franja(0, X(minimo), 'var(--g-naranja-claro)')}${costo != null ? franja(0, Math.min(X(costo), X(minimo)), 'var(--g-rojo-claro)') : ''}</g>`;
    // los nombres de abajo se apartan si no caben, cada uno con su hilo
    const cajas = rayas.map(([n, x]) => { const a = Math.max(mide(n, 12), mide(pesos(x), 13, 600)); return { n, x, a, c: Math.min(W - a / 2, Math.max(a / 2, X(x))) }; });
    for (let i = 1; i < cajas.length; i += 1) cajas[i].c = Math.max(cajas[i].c, cajas[i - 1].c + (cajas[i - 1].a + cajas[i].a) / 2 + 10);
    for (let i = cajas.length - 1, tope_ = W; i >= 0; i -= 1) { cajas[i].c = Math.min(cajas[i].c, tope_ - cajas[i].a / 2); tope_ = cajas[i].c - cajas[i].a / 2 - 10; }
    for (const y of cajas) s += `<path d="M${n1(X(y.x))} ${Y - 9}V${Y + 11}L${n1(y.c)} ${Y + 21}" fill="none" stroke="${y.n === 'Mínimo' ? 'var(--tinta)' : '#8CA5C1'}" stroke-width="${y.n === 'Mínimo' ? 2 : 1.5}"/>${letrero(y.c, Y + 36, y.n, { ancla: 'middle' })}${letrero(y.c, Y + 53, pesos(y.x), { ancla: 'middle', peso: 600, tam: 13, color: 'var(--tinta)' })}`;
    s += `<circle cx="${n1(xs)}" cy="${Y}" r="10" fill="#fff"/><circle cx="${n1(xs)}" cy="${Y}" r="7.5" fill="var(--rojo)"/>${letrero(Math.min(W - w, Math.max(w, xs)), 22, aqui, { ancla: 'middle', peso: 600, tam: 14, color: 'var(--rojo)' })}`;
    return { alto: ALTO, svg: s };
  }).fig;
}
function detalleMinimo(x, k, e, c) {
  const p = e.base.productos.get(x.producto.id), lista = valorEn(p.lista, k.mes), u = x.producto.unidad, permiso = permisoDeVenta(x, k, e, c), sigue = permiso.grupo === 'termino' ? aDondeRegresa(x, e) : null, mes = elMes(c, k.mes), una_ = x.cantidad === 1, fue = `${una_ ? 'Fue' : 'Fueron'} ${piezas(x.cantidad, u)} en ${mes}. Al mínimo habrías recibido ${monto(x.falta)} más.`;
  return {
    consejo: x.abajo_del_costo ? { titulo: `Se vendió abajo de lo que te cuesta: pierdes ${pesos(redondea(x.costo - x.precio))} en cada ${u}, antes del flete.`, texto: fue, tono: 'mal' } : { titulo: `Se vendió ${pesos(redondea(x.minimo - x.precio))} abajo del mínimo.`, texto: fue, tono: permiso.tono },
    recta: rectaDeVenta({ titulo: `Precio por ${u} en ${mes}, sin IVA`, precio: x.precio, costo: x.costo, minimo: x.minimo, lista }),
    cuenta: crea('div', null, v.verCuenta({ titulo: 'Lo que faltó para llegar', renglones: [{ nombre: 'Precio mínimo', valor: pesos(x.minimo) }, { nombre: 'Se vendió a', valor: pesos(x.precio) }, { nombre: mayuscula(enPlural(u)), valor: numero(x.cantidad) }], total: { nombre: x.detalle, valor: monto(x.falta) } })),
    saber: puntos([{ ...permiso, texto: `${permiso.texto}${sigue ? ` y se lo sigues dando. ${sigue.saber}` : '.'}`, href: permiso.id ? c.liga('descuento', permiso.id) : null }, { texto: x.cliente.vendedor_nombre === 'Sin vendedor' ? 'Ese cliente no tiene vendedor.' : x.cliente.vendedor_nombre === 'Mostrador' ? 'Fue venta de mostrador.' : `Lo vendió ${x.cliente.vendedor_nombre}.`, tono: 'gris', icono: 'personas' }]),
    mensaje: `${pila(x.cliente.vendedor_nombre)}, en ${mes} le vendimos a ${corto(x.cliente.nombre)} ${piezas(x.cantidad, u)} de ${minuscula(x.producto.nombre)} a ${pesos(x.precio)}. ${x.abajo_del_costo ? `Es menos de lo que nos cuesta: perdimos en cada ${u}, antes del flete. El mínimo es ${pesos(x.minimo)} y faltaron ${monto(x.falta)} para llegar.` : `El mínimo es ${pesos(x.minimo)}, así que faltaron ${monto(x.falta)}.`}\n\n${permiso.grupo === 'con' ? 'Tenía permiso para ese mes. ¿Ya sabe el cliente que el precio regresa?' : permiso.grupo === 'termino' ? `${permiso.texto}${sigue ? ` y se lo seguimos dando. ${sigue.mensaje}` : '. ¿Ya se le está facturando arriba del mínimo?'}` : permiso.id && permiso.texto.startsWith('Se cobró') ? 'Tiene un descuento autorizado, pero se le cobró todavía menos. ¿Qué pasó?' : 'No encuentro el permiso. ¿Quién lo autorizó y desde cuándo tiene ese precio?'}`,
  };
}
/** Qué sigue con un descuento que ya terminó, con la misma cifra que da el Historial. */
function aDondeRegresa(x, e) {
  const r = porRegresar(e.base, una(e.base, 'historial', () => historial(e.base)), x.cliente.id, x.producto.id); if (!r) return null;
  const a = pesos(r.regresa), que_ = r.al_minimo ? 'Súbelo' : 'Regrésalo', de = (q) => (r.al_minimo ? `${q} precio mínimo` : 'su precio de antes'), hay = `Hay que ${r.al_minimo ? 'subirlo' : 'regresarlo'} a ${a}, ${de('nuestro')}. ¿Desde cuándo se lo podemos facturar así?`;
  if (r.decidio === 'regresa') return { saber: `Ya pediste ${r.al_minimo ? 'subirlo' : 'regresarlo'} a ${a}.`, mensaje: `Ya pedí ${r.al_minimo ? 'subirlo' : 'regresarlo'} a ${a}. ¿Desde cuándo sale así en la factura?` };
  if (r.decidio === 'otro_trato') return { saber: 'Ya le ofreciste otro trato: el descuento solo en lo adicional que compre. Está en Historial.', mensaje: 'Ya le ofrecimos otro trato: el descuento solo en lo adicional que compre. ¿Ya sale así en la factura?' };
  if (r.decidio) return { saber: 'Ya decidiste qué hacer: está en Historial.', mensaje: 'Decidimos dejarle ese precio, pero está abajo del mínimo. ¿Cómo lo ves?' };
  return r.estado === 'cumplio' ? { saber: `Compró lo que prometió: renuévale el descuento o ${r.al_minimo ? 'súbele' : 'regrésale'} el precio a ${a}, ${de('tu')}.`, mensaje: `Compró lo que prometió. ¿Le renovamos el descuento o le ${r.al_minimo ? 'subimos' : 'regresamos'} el precio a ${a}, ${de('nuestro')}?` } : { saber: `${que_} a ${a}, ${de('tu')}.`, mensaje: hay };
}
function abreVenta(x, k, e, c) {
  const h = v.abreHoja({ titulo: corto(x.cliente.nombre), sub: x.producto.nombre }), pon = () => { const d = detalleMinimo(x, k, e, c); h.pon({ titulo: corto(x.cliente.nombre), sub: x.producto.nombre, cuerpo: [v.consejo(d.consejo), v.panel({}, d.recta, d.cuenta), v.panel({}, d.saber), crea('div.v-dos', null, v.boton({ texto: 'Cliente', icono: 'clientes', tipo: 'claro', href: c.liga('cliente', x.cliente.id) }), v.boton({ texto: 'Producto', icono: 'etiqueta', tipo: 'claro', href: c.liga('producto', x.producto.id) }))],
    botones: conVendedor(x.cliente) ? [v.boton({ texto: `Escríbele a ${pila(x.cliente.vendedor_nombre)}`, icono: 'mensaje', tipo: 'fuerte', alTocar: () => escribeA(x.cliente.vendedor_nombre, `Por la venta a ${corto(x.cliente.nombre)}`, d.mensaje, h, pon) })] : [] }); };
  pon();
}

// ================================================================== la ficha de un cliente
export const cliente = {
  de: 'margen',
  titulo: (e, c) => e.base.clientes.get(c.ruta.id)?.nombre,
  pinta(e, c) {
    const id = c.ruta.id, f = una(e.base, `cliente-${id}`, () => fichaDeCliente(e.base, id)); if (!f) return null;
    estilos();
    const k = f.cliente, no = f.no_deja, doce = mesesEnLetra(f.meses), cuando = periodo(e, c, f.meses), t = f.total, pide = f.pendientes.map((i) => e.bandeja.lista.find((x) => x.id === i)).filter(Boolean), pm = f.paga_menos, mostrador = k.vendedor === null, bajos = f.productos.filter((x) => x.abajo_del_minimo && x.origen !== 'autorizado');
    const sinCosto = f.de_cada_100 === null, deja = (antes) => (sinCosto ? '' : `${antes} ${pesos(f.de_cada_100)} de cada $100 que le facturas.`);
    const consejo = !t ? null : no ? paraQueDeje(no, e) : pide.length ? { titulo: 'Tiene una solicitud esperando tu respuesta.', texto: `${deja('Hoy te deja')}${pm.casos ? ` Ya paga menos que otros en ${enLetra(pm.casos, 'un')} ${uno(pm.casos, 'producto', 'productos')}.` : ''}`, tono: 'azul' }
      : bajos.length ? { titulo: `Tiene ${bajos.length === 1 ? 'un producto abajo de su mínimo' : `${enLetra(bajos.length)} productos abajo de su mínimo`}.`, texto: `${bajos.length === 1 ? `${bajos[0].producto.nombre}: hoy a ${pesos(bajos[0].precio)}, y el mínimo es ${pesos(bajos[0].minimo)}. ` : ''}${pm.casos ? `Paga menos que otros en ${enLetra(pm.casos, 'un')} ${uno(pm.casos, 'producto', 'productos')}: la diferencia ${pm.casos === 1 ? 'es de' : 'suma'} ${monto(pm.en_juego)} en ${seisMeses(e)}. ` : ''}${deja('Aun así te deja')}`.trim(), tono: 'cuidado' }
      : pm.casos ? { titulo: `Paga menos que otros en ${enLetra(pm.casos, 'un')} ${uno(pm.casos, 'producto', 'productos')}.`, texto: `La diferencia ${pm.casos === 1 ? 'es de' : 'suma'} ${monto(pm.en_juego)} en ${seisMeses(e)}. ${deja('Aun así te deja')}`.trim(), tono: 'cuidado' }
      : sinCosto ? { titulo: 'Falta el costo para saber cuánto te deja.', texto: mostrador ? null : 'No paga menos que los que compran igual o más.', tono: 'azul' }
      : { titulo: `Te deja ${pesos(f.de_cada_100)} de cada $100 que le facturas.`, texto: mostrador ? 'Aquí se vende a precio de lista.' : 'No paga menos que los que compran igual o más.', tono: 'bien' };
    const manda = !mostrador && t && v.boton({ texto: `Escríbele a ${pila(k.vendedor_nombre)}`, icono: 'mensaje', tipo: pide.length ? 'suave' : 'fuerte', alTocar: () => escribeA(k.vendedor_nombre, `Por ${corto(k.nombre)}`, no ? mensajeNoDeja(no, e, doce) : mensajeCliente(f, doce)) });
    return v.ficha({
      titulo: k.nombre, siglas: siglas(k.nombre), regresar: deVuelta(e, c), texto: `${t ? f.texto.replace(/^En \S+ mes(es)?/, cuando) : f.texto}${mostrador ? '' : ` ${loAtiende(k.vendedor_nombre, (x) => x)}.`}`, consejo,
      acciones: [manda, pide.length > 0 && v.boton({ texto: 'Ver su solicitud', icono: 'etiqueta', tipo: 'fuerte', href: c.liga('solicitud', pide[0].id) })].filter(Boolean),
      secciones: [!t ? v.panel({}, v.vacio({ icono: 'clientes', titulo: 'Sin compras en el último año', texto: 'Cuando te compre, aquí vas a ver a qué precio y qué te deja.' })) : v.rejilla('mitades',
        crea('div.v-pila', null, v.panel({}, cascadaDe(t, { titulo: 'De tu precio de lista a lo que recibes, por cada $100', sub: `${cuando}. ${EMPIEZA_EN_COSTO}` }), crea('div.v-abajo', null, loQueQueda(t, `${corto(k.nombre)}, ${doce}`, c))), !mostrador && comoTePaga(e.base.clientes.get(id)), no && v.panel({}, porQueNoDeja(no, corto(k.nombre))), !mostrador && loQuePidio(f, pide, c)),
        loQueCompra(f, e, c, doce))].filter(Boolean),
    });
  },
};
const mensajeCliente = (f, doce) => { const l = f.productos.filter((x) => x.paga_menos).slice(0, 4), bajo = f.productos.filter((x) => x.abajo_del_minimo); return `${pila(f.cliente.vendedor_nombre)}, estoy viendo a ${corto(f.cliente.nombre)}. En ${doce} compró ${monto(f.total.facturado)}${f.total.falta_todo_el_costo ? '' : ` y nos dejó ${monto(f.total.contribucion)}`}.${l.length ? `\n\nPaga menos que otros clientes que compran igual o más en:\n${l.map((x) => `• ${x.producto.nombre}`).join('\n')}` : ''}${bajo.length ? `\n\nY le facturamos abajo del mínimo:\n${bajo.slice(0, 4).map((x) => `• ${x.producto.nombre}, a ${pesos(x.precio)}. El mínimo es ${pesos(x.minimo)}`).join('\n')}` : ''}\n\n${l.length || bajo.length ? '¿Por qué tiene esos precios? Dime cuáles podemos corregir y desde cuándo.' : '¿Cómo lo ves? ¿Qué más le podemos vender?'}`; };
/** Lo que debe y a cuántos días paga de verdad. Lo vencido sale de la cartera y trae IVA. */
function comoTePaga(cl) {
  const tarde = cl.paga_a == null || cl.plazo === null ? null : cl.paga_a - cl.plazo;
  return v.panel({ titulo: 'Cómo te paga' }, v.datos([cl.vencido != null && { nombre: 'Tiene vencido', valor: monto(cl.vencido), tono: cl.vencido > 0 ? 'mal' : null, nota: cl.vencido > 0 ? 'Con IVA' : 'Va al corriente' }, { nombre: 'Acordaron', valor: cl.plazo === null ? 'Sin confirmar' : cl.plazo ? `${numero(cl.plazo)} días` : 'De contado' }, cl.paga_a != null && { nombre: 'Paga a los', valor: `${numero(cl.paga_a)} días`, nota: tarde === null ? 'En la práctica' : tarde > 0 ? `${numero(tarde)} ${tarde === 1 ? 'día' : 'días'} después de lo acordado` : 'A tiempo' }].filter(Boolean)),
    cl.en_aclaracion > 0 && crea('p.v-nota', null, `Tiene otros ${monto(cl.en_aclaracion)} en aclaración.`));
}
/** «Ese descuento ya terminó: le toca $156.62.» Si hoy se le factura a otro precio del que le toca. */
const leToca = (x, e, cliente_) => (!x.le_toca ? '' : x.le_toca.precio < x.precio && x.le_toca.descuento_pct > 0 ? ` Ya tiene autorizado ${porciento(x.le_toca.descuento_pct)}: le toca ${pesos(x.le_toca.precio)}${{ falta_contado: ' si paga de contado', falta_recoge: ' si recoge en la sucursal' }[x.aviso?.clave] ?? ''}.` : x.aviso?.clave === 'vencido' ? terminado(x, e, cliente_) : ` Le toca ${pesos(x.le_toca.precio)}.`);
/** Con un descuento que ya terminó, el precio al que va es el del Historial. Si ahí ya no aparece, el que le toca, sin bajar del mínimo. */
const terminado = (x, e, cliente_) => { const r = porRegresar(e.base, una(e.base, 'historial', () => historial(e.base)), cliente_, x.producto.id); return ` Ese descuento ya terminó: ${r?.al_minimo ? 'súbelo a' : r ? 'regrésalo a' : 'le toca'} ${pesos(r?.regresa ?? Math.max(x.le_toca.precio, x.minimo ?? 0))}${r?.al_minimo ? ', tu precio mínimo' : ''}.`; };
function loQueCompra(f, e, c, doce) {
  const cargos = cargosDe(e.base, f.cliente.id), bon = cargos.origen === 'cliente' && cargos.bonificacion_pct >= 0.05 ? cargos.bonificacion_pct : 0, menos = (x) => `Paga menos que otros: ${monto(x.paga_menos.en_juego)} en ${seisMeses(e)}`;
  const filas = f.productos.map((x) => ({
    id: `p-${x.producto.id}`, nombre: x.producto.nombre, monto: x.sin_costo ? 'Sin costo' : conSigno(x.queda).replace('+', ''), montoNota: `de ${monto(x.facturado)}`, punta: true, href: c.liga('producto', x.producto.id),
    motivo: x.abajo_del_minimo ? { texto: `Abajo del mínimo de ${pesos(x.minimo)}`, tono: 'mal' } : x.paga_menos ? { texto: menos(x), tono: 'cuidado', icono: 'clientes' } : x.queda < 0 ? { texto: 'No te deja', tono: 'mal', icono: 'baja' } : null,
    contexto: `Hoy a ${pesos(x.precio)}${x.descuento_pct > 0 ? `, con ${porciento(x.descuento_pct)} de descuento` : ', precio de lista'}.${bon && x.paga_menos && casiIgual(x.precio * (1 - bon / 100), x.paga_menos.precio) ? ` Con su bonificación, ${pesos(x.paga_menos.precio)}.` : ''}${leToca(x, e, f.cliente.id)}${x.paga_menos && x.abajo_del_minimo ? ` ${menos(x)}.` : ''}`,
  }));
  return conLugar(v.lista({ titulo: 'Lo que compra y a qué precio', sub: `Lo que te dejó cada producto en ${doce}. Los precios son de factura, sin IVA${bon ? `; aparte tiene ${porciento(bon)} de bonificación` : ''}`, limite: tope(f.productos.length, 8), buscar: f.productos.length > 12 ? 'Busca un producto' : null, columnas: { nombre: 'Producto', monto: 'Te dejó' }, filas }), filas);
}
/** «Pide 4 puntos más en cinta canela: de 3% a 7%», «Pide 60 días para pagar y hoy tiene 30». */
const DEL_DESCUENTO = { cumplio: 'bien', no_cumplio: 'mal', en_curso: 'azul', por_empezar: 'azul', rechazada: 'cuidado', sin_promesa: 'gris' };
function loQuePidio(f, pide, c) {
  const l = [...pide.map((x) => ({ nombre: 'Espera tu respuesta', texto: `${loQuePide(x)}.`, tono: 'cuidado', icono: 'reloj', href: c.liga('solicitud', x.id) })),
    ...f.descuentos.map((x) => ({ nombre: `${{ cumplio: 'Cumplió', no_cumplio: 'No cumplió', en_curso: 'En curso', por_empezar: 'Por empezar', rechazada: 'Rechazada', sin_promesa: 'Sin promesa' }[x.estado] ?? 'Descuento'}: ${x.productos.length > 1 ? loQueCubre(x.solicitud, x.productos) : minuscula(x.productos[0]?.nombre ?? '')}`, texto: x.texto, tono: DEL_DESCUENTO[x.estado], href: c.liga('descuento', x.id) }))];
  return v.panel({ titulo: 'Los descuentos que ha pedido' }, l.length ? v.cambios(l) : crea('p', null, `No ha pedido ninguno.${f.productos.some((x) => x.origen === 'habitual' && x.descuento_pct > 0) ? ' Los descuentos que tiene son los de su precio habitual.' : ''}`));
}

// ================================================================== la ficha de un producto
export const producto = {
  de: 'margen',
  titulo: (e, c) => e.base.productos.get(c.ruta.id)?.nombre,
  pinta(e, c) {
    const id = c.ruta.id; if (!e.base.productos.has(id)) return null;
    estilos();
    const k = e.base.productos.get(id), regresar = deVuelta(e, c), u = k.unidad ?? 'pieza';
    if (!c.luego('margen-mide', () => elasticidades(e.base) && true)) return v.ficha({ titulo: k.nombre, imagen: 'caja', regresar, secciones: [v.panel({}, v.espera(5))] });
    const p = una(e.base, `producto-${id}`, () => preciosDeProducto(e.base, id)), n = una(e.base, 'no-deja', () => loQueNoDeja(e.base)), no = n.productos.find((x) => x.producto.id === id), nuevo = n.empiezan_a_perder.productos.find((x) => x.producto.id === id), t = p.anio, vende = t?.lista > 0, doce = mesesEnLetra(p.meses_del_anio), seis = mesesEnLetra(p.meses);
    const consejo = no ? paraQueDeje(no, e, `Te costó ${monto(-no.queda)} en ${doce}. `) : nuevo ? paraQueDeje(nuevo, e, `En ${doce} todavía te dejó ${monto(nuevo.queda)}. `)
      : p.pagan_menos ? { titulo: `${mayuscula(enLetra(p.pagan_menos, 'un'))} ${uno(p.pagan_menos, 'cliente paga', 'clientes pagan')} menos que ${p.puntos.length === 2 ? 'el otro, que compra' : 'otros que compran'} igual o más.`, texto: `La diferencia es de ${monto(p.en_juego)} en ${seis}.`, tono: 'cuidado' }
      : vende && t.falta_todo_el_costo ? { titulo: 'Falta su costo para saber cuánto te deja.', texto: p.puntos.length > 1 ? 'Nadie paga menos que otro que compre igual o más.' : null, tono: 'azul' }
      : vende ? { titulo: `Te deja ${pesos(cien(t, 'contribucion'))} de cada $100 de lista.`, texto: p.puntos.length > 1 ? 'Nadie paga menos que otro que compre igual o más.' : null, tono: 'bien' } : null;
    return v.ficha({
      titulo: k.nombre, imagen: 'caja', regresar, texto: `${p.lista === null ? 'No tiene precio de lista' : `Lista ${pesos(p.lista)} por ${u}`}${p.minimo === null ? '' : ` y mínimo ${pesos(p.minimo)}`}, sin IVA. ${p.producto.linea_nombre}.`, consejo,
      secciones: [v.rejilla('mitades',
        crea('div.v-pila', null, v.panel({}, nubeDe(id, e, c, { sinNombre: true })), p.puntos.length > 1 && quienLoCompra(p, u, seis, e, c)),
        crea('div.v-pila', null, vende && v.panel({}, cascadaDe(t, { titulo: 'De tu precio de lista a lo que recibes, por cada $100', sub: `${periodo(e, c, p.meses_del_anio)}. ${EMPIEZA_EN_COSTO}` }), crea('div.v-abajo', null, loQueQueda(t, `${k.nombre}, ${doce}`, c))),
          p.lista !== null && v.panel({}, escaleraDeLista(k, p, e, c)), siLoSubes(p.elasticidad, c)))].filter(Boolean),
    });
  },
};
/** El precio de la lista ya trae bonificación y notas; el mínimo va contra la factura de hoy, y por eso se dice junto. */
function quienLoCompra(p, u, seis, e, c) {
  const mostro = enMostrador(e.base, p.producto.id, p.meses) > 0, bajo = (x) => { const y = hoyPaga(e.base, x.cliente.id, p.producto.id); return p.minimo !== null && y !== null && y < p.minimo - 0.004 ? y : null; };
  return v.lista({ titulo: 'Quién lo compra', sub: `Del que más compra al que menos, en ${seis}. Precios ya descontando bonificaciones y notas de crédito${mostro ? ', sin contar el mostrador' : ''}`, limite: tope(p.puntos.length, 6), columnas: { nombre: 'Cliente', monto: 'Paga' }, filas: p.puntos.map((x) => ({ id: `c-${x.cliente.id}`, nombre: c.compu ? x.cliente.nombre : corto(x.cliente.nombre), monto: pesos(x.precio), montoNota: `por ${u}`, motivo: bajo(x) !== null ? { texto: 'Abajo del mínimo', tono: 'mal' } : x.paga_menos ? { texto: 'Paga menos que otros', tono: 'cuidado', icono: 'clientes' } : null, contexto: `${piezas(x.al_mes, u)} al mes. ${bajo(x) !== null && !casiIgual(bajo(x), x.precio) ? `Hoy le facturas a ${pesos(bajo(x))}. ` : ''}${p.anio?.falta_todo_el_costo ? '' : x.queda < 0 ? `Perdiste ${monto(-x.queda)}.` : `Te dejó ${monto(x.queda)}.`}${bajo(x) !== null && x.paga_menos ? ' Paga menos que otros.' : ''}`, punta: true, href: c.liga('cliente', x.cliente.id) })) });
}
const siLoSubes = (x, c) => v.panel({ titulo: '¿Y si le subes el precio?' }, crea('p', null, x.texto), nota(x.de_donde), x.familia != null && v.boton({ texto: 'Ver la familia completa', icono: 'etiqueta', href: c.liga('familia', x.familia) }));

/** La historia del precio de lista y del mínimo, en escalones. */
function escaleraDeLista(k, p, e, c) {
  const { pasos, ultimo } = cambiosDeLista(p.historia_de_lista), hoy = e.base.mesHoy, desde = pasos[0].desde, u = k.unidad ?? 'pieza', min = (Array.isArray(k.minimo) ? cambiosDeLista(k.minimo).pasos : []).filter((x) => x.desde <= hoy), l = pasos.filter((x) => x.desde <= hoy), ALTO = 190;
  const anio = (m) => { const d = c.reloj.mes(hoy).anio - c.reloj.mes(m).anio; return d <= 0 ? 'este año' : d === 1 ? 'año pasado' : `hace ${d} años`; };
  const { fig } = lienzo({ titulo: `Precio de lista por ${u}, sin IVA`, sub: `Desde ${mesDe(e, c, desde)}`, alto: ALTO, dice: `Precio de lista: ${l.map((x) => `${pesos(x.valor)} desde ${mesDe(e, c, x.desde)}`).join('; ')}` }, (W) => {
    const val = [...l, ...min].map((x) => x.valor), lo = Math.min(...val), hi = Math.max(...val), arriba = 26, piso = ALTO - 38, X = (m) => ((m - desde) / (hoy + 1 - desde || 1)) * W, Y = (n) => arriba + (1 - (n - lo + (hi - lo) * 0.18) / ((hi - lo) * 1.18 || 1)) * (piso - arriba), camino = (q) => q.map((x, i) => `${i ? `H${n1(X(x.desde))}V` : `M${n1(Math.max(0, X(x.desde)))} `}${n1(Y(x.valor))}`).join('') + `H${W}`;
    let s = `<path d="${camino(l)}V${piso}H0Z" fill="var(--azul)" opacity=".08"/><line x1="0" x2="${W}" y1="${piso}" y2="${piso}" stroke="var(--g-eje)"/>${min.length ? `<path d="${camino(min)}" fill="none" stroke="var(--tinta)" stroke-width="1.5" stroke-dasharray="5 4"/>` : ''}<path d="${camino(l)}" fill="none" stroke="var(--azul)" stroke-width="2.5" stroke-linejoin="round"/>`, fin = -9, finX = -9;
    l.forEach((x, i) => { const t = pesos(x.valor), w = mide(t, 13, 600), px = Math.min(X(x.desde), W - w); if (px > fin + 8) { s += letrero(px, Y(x.valor) - 8, t, { peso: 600, tam: 13, color: 'var(--tinta)' }); fin = px + w; }
      const m = c.reloj.mes(x.desde).corto, a = anio(x.desde), wx = Math.max(mide(m, 12), mide(a, 12)), cx = Math.min(X(x.desde), W - wx); if (i) s += `<line x1="${n1(X(x.desde))}" x2="${n1(X(x.desde))}" y1="${n1(Y(x.valor))}" y2="${piso + 4}" stroke="var(--g-eje)" stroke-dasharray="2 3"/>`; if (cx > finX + 6) { s += letrero(cx, piso + 17, m, { color: 'var(--ter)' }) + letrero(cx, piso + 32, a, { color: 'var(--ter)' }); finX = cx + wx; } });
    if (min.length) s += letrero(W, Y(min.at(-1).valor) - 8, `Mínimo ${pesos(min.at(-1).valor)}`, { ancla: 'end' });
    return { alto: ALTO, svg: s };
  });
  return [fig, crea('p.v-abajo', null, ultimo ? `En ${mesDe(e, c, ultimo.mes)} ${ultimo.pct < 0 ? 'bajó' : 'subió'} ${porciento(Math.abs(ultimo.pct))}: de ${pesos(ultimo.de)} a ${pesos(ultimo.a)}.` : `No ha cambiado desde ${mesDe(e, c, desde)}.`, ` ${costoYLista(e, k.id)}`)];
}
