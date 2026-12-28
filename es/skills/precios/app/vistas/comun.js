// Copia de la app «Precios y descuentos» de Anotado. No se edita aquí: para cambiar esta pantalla, lee «Cómo se cambia algo» en PANTALLAS.md.
// Lo que comparten las pantallas de Precios: nombres cortos, colores, la cuenta en el formato del armazón y unas piezas chicas.
// Aquí no se calcula nada. Las cifras salen de logica.js, seguimiento.js y elasticidad.js.
import * as v from '../piezas/componentes.js';
import { corto as recorta, mayuscula } from '../piezas/comun.js';
import { productoCorto, losProductos, monto, pesos, numero, numero as enNumero, porciento, mesesEnLetra, piezas, piezas as enPiezas, enPlural } from '../../motor/logica.js';
export { mayuscula, monto, pesos, numero, porciento, mesesEnLetra, piezas, enPlural };
export const { crea, b } = v;
/** El nombre corto de un cliente. La regla está en piezas/comun.js. */
export const corto = (n) => recorta(String(n).replace(/ en Línea$/, ''));

// ---------------------------------------------------------------- una vez por base
const guardado = new WeakMap();
/** Hace una cuenta una sola vez mientras no cambien la fecha ni lo anotado: una(e.base, 'historial', () => historial(e.base)). */
export function una(base, clave, fn) {
  if (!guardado.has(base)) guardado.set(base, new Map());
  const m = guardado.get(base); if (!m.has(clave)) m.set(clave, fn());
  return m.get(clave);
}

// ---------------------------------------------------------------- palabras
const LETRA = ['cero', 'una', 'dos', 'tres', 'cuatro', 'cinco', 'seis', 'siete', 'ocho', 'nueve', 'diez'];
/** Un conteo en letra hasta el diez. En femenino: una solicitud, dos solicitudes. */
export const enLetra = (n, uno = 'una') => (n === 1 ? uno : LETRA[n] ?? numero(n));
/** El producto sin sus medidas, para decirlo en una oración. */
export const que = productoCorto;
/** Dos letras para la ficha. */
export const siglas = (n) => corto(n).split(' ').filter((t) => /^[A-ZÁÉÍÓÚÑ]/.test(t)).slice(-2).map((t) => t[0]).join('');
/** El nombre de pila. */
export const pila = (n) => String(n ?? '').split(' ')[0];
/** Una cifra con su signo, para decir lo que cambia: −$31,349 o +$3,574. */
/** Hasta dónde llega lo que va al precio de siempre: «900 rollos en los tres meses (300 al mes)». Se junta en toda la vigencia. */
export const elTope = (desde, u, meses = 1) => (meses > 1 ? `${piezas(redondeaTope(desde * meses), u)} en los ${mesesEnLetra(meses)} (${numero(desde)} al mes)` : `${piezas(desde, u)} al mes`);
const redondeaTope = (n) => Math.round(n * 100) / 100;
export const conSigno = (n) => (Math.round(n) === 0 ? '$0' : `${n < 0 ? '−' : '+'}${monto(Math.abs(n))}`);
/** Un precio por pieza, con centavos solo si los tiene. */
export const precioDe = (n) => pesos(n);
/** Lo mismo en palabras. */
export const enPalabras = (n, cuando = 'al mes') => (Math.round(n) === 0 ? `Quedas igual ${cuando}` : n < 0 ? `Dejas de ganar ${monto(-n)} ${cuando}` : `Ganas ${monto(n)} más ${cuando}`);
/** Hace cuántos días, para lo que espera respuesta. */
export const espera = (n) => (n <= 0 ? 'Llegó hoy' : n === 1 ? 'Llegó ayer' : `Lleva ${numero(n)} días esperando respuesta`);

// ---------------------------------------------------------------- colores del semáforo, siempre con palabras
export const TONO = { rojo: 'mal', amarillo: 'cuidado', verde: 'bien', sin_datos: 'gris' };
export const ICONO = { rojo: 'no', amarillo: 'aviso', verde: 'si', sin_datos: 'reloj' };
/** El semáforo en dos o tres palabras, para un renglón. Si la solicitud ya se contestó, en pasado: lo que pedía ya no está sobre la mesa. */
export function semaforoEnCorto(a) {
  const { color, motivos } = a.semaforo, ya = a.estado !== 'pendiente';
  if (color === 'rojo') return motivos.some((m) => m.clave === 'abajo_del_minimo') ? (ya ? 'Quedaba abajo del mínimo' : 'Abajo del mínimo') : ya ? 'Perdías en cada pieza' : 'Pierdes en cada pieza';
  const promete = a.renglones.some((r) => r.pide.volumen > r.hoy.volumen);      // si no ofrece comprar más, no hay nada que cumplir
  const que = motivos[0]?.clave;
  return { amarillo: que === 'descuento_vencido' ? (ya ? 'Su descuento había terminado' : 'Su descuento ya terminó') : que === 'solo_si_cumple' ? (ya ? 'Solo ganabas si cumplía todo' : 'Solo ganas si cumple todo') : promete ? (ya ? 'Ganabas menos aunque cumpliera' : 'Ganas menos aunque cumpla') : ya ? 'Te habría dejado menos' : 'Te deja menos que hoy', verde: ya ? 'Ganabas más' : 'Ganas más', sin_datos: 'Falta el costo' }[color];
}
/** Qué cubre un descuento, para decirlo después de «en»: «todo lo que compra», «lonas y viniles», «cinta canela y fleje» o «13 productos». tu: al hablarle al cliente. */
export const loQueCubre = (s, productos, { tu } = {}) => (productos.length > 1 && s.en === 'todo' ? `todo lo que compra${tu ? 's' : ''}` : productos.length > 1 && s.en === 'linea' && productos[0].linea_nombre ? minuscula(productos[0].linea_nombre) : productos.length > 1 ? losProductos(productos.map((p) => que(p))) : que(productos[0]));
/** El mismo descuento en todos, o nulo si cambia de un producto a otro. */
export const parejo = (l) => { const v = l.filter((x) => x !== undefined && x !== null); return v.length === l.length && v.length && v.every((x) => Math.abs(x - v[0]) < 0.06) ? v[0] : null; };
const dia = (c, d) => c.reloj.larga(d).replace(/^\S+ /, '');
/** Lo que compró en el último mes cerrado quien compró menos que antes. Si su pedido estuvo detenido, ese es el motivo. m: {mes, compro, antes, detenido}. u: la unidad, o «pesos». */
export function comproMenos(m, u, c) {
  const cuanto = (n) => (u === 'pesos' ? monto(n) : enPiezas(n, u)), en = elMes(c, m.mes), d = m.detenido;
  if (d) return `${m.compro > 0 ? `En ${en} compró ${cuanto(m.compro)}` : `No compró nada en ${en}`}, porque su pedido ${d.hasta === null ? `está detenido por falta de pago desde el ${dia(c, d.desde)}` : `estuvo detenido por falta de pago del ${dia(c, d.desde)} al ${dia(c, d.hasta)}`}.`;
  return m.compro > 0 ? `En ${en} compró ${cuanto(m.compro)}; antes compraba ${u === 'pesos' ? monto(m.antes) : enNumero(m.antes)} al mes.` : `No compró nada en ${en}; antes compraba ${cuanto(m.antes)} al mes.`;
}
/** Un trato que todavía no empieza porque el cliente no paga: si dejó de comprar o si debe más. x: lo que regresa cumplimiento(). Nulo si no ha cambiado nada. */
export function mientrasEspera(x, c) {
  const m = x.mientras; if (!m) return null;
  const mas = m.debia === null ? 0 : Math.round(m.debe - m.debia), compra = m.bajo ? comproMenos(m, m.unidad ?? x.productos[0].unidad, c) : null;
  return compra || mas > 0 ? [compra, m.debe > 0 && `Debe ${monto(m.debe)} vencidos, con IVA${mas > 0 ? `: ${monto(mas)} más que cuando le contestaste` : ''}.`].filter(Boolean).join(' ') : null;
}
/** Lo que compra al mes, dicho según de dónde sale: su promedio de hoy o lo que compró en los mismos meses del año pasado. */
export const siComproLoMismo = (r) => (r.hoy.temporada ? `Si compra ${numero(r.hoy.volumen)}, como el año pasado` : `Si sigue en ${numero(r.hoy.volumen)}`);
/** Lo que compró al mes, dicho con los meses de donde sale el promedio. Con u, también la unidad. */
export const compraba = (r, u) => { const n = r.hoy.meses?.length || 6; return `en ${n === 1 ? 'el último mes' : `los últimos ${mesesEnLetra(n)}`} compró ${u ? piezas(r.hoy.promedio, u) : numero(r.hoy.promedio)} al mes`; };
/** Qué pide, con el producto o con lo que cubre: «Pide 60 días para pagar todo lo que compra». */
export const loQuePide = (a) => pideEnCorto(a, a.renglones.length > 1 ? loQueCubre(a.solicitud, a.renglones.map((x) => x.producto)) : que(a.renglones[0].producto));
/** De un descuento anterior que terminó y sigue puesto: qué es y qué le toca. */
export const suVencido = (v) => `Su descuento${v.descuento_pct === null ? '' : ` de ${porciento(v.descuento_pct)}`}${v.productos > 1 ? ` en ${enNumero(v.productos)} productos` : ''} ya terminó y sigue activo. Le ${v.le_toca_pct === null ? 'tocan sus precios de antes' : `toca ${v.le_toca_pct ? porciento(v.le_toca_pct) : 'el precio de lista'}`}.`;
/** Qué pide, en una línea corta. Quien ya tiene descuento pide puntos, que es como lo dice el vendedor. Con `en`, también en qué producto: «Pide 6 puntos más en martillo: de 9% a 15%». */
export function pideEnCorto(a, en = '') {
  const r = a.renglones[0], mas = r.pide.puntos_mas, donde = en && ` en ${en}`;
  if (a.tipo === 'plazo') return `Pide ${numero(r.pide.plazo)} días para pagar${r.hoy.plazo_sin_confirmar ? `${en && ` ${en}`}. Falta confirmar cuántos tiene hoy` : `${en ? ` ${en}. Hoy` : ' y hoy'} ${r.hoy.plazo ? `tiene\u00a0${numero(r.hoy.plazo)}` : 'paga de contado'}`}`;
  if (a.renglones.length > 1) { const pide = parejo(a.renglones.map((x) => x.pide.descuento_pct)), hoy = parejo(a.renglones.map((x) => x.hoy.descuento_pct)); return `Pide ${pide === null ? 'descuento' : porciento(pide)} en ${loQueCubre(a.solicitud, a.renglones.map((x) => x.producto))}${pide !== null && hoy ? ` y hoy tiene ${porciento(hoy)}` : ''}`; }
  if (!r.hoy.descuento_pct) return `Pide ${porciento(r.pide.descuento_pct)}${donde}`;
  return mas > 0 ? `Pide ${numero(mas)} ${mas === 1 ? 'punto' : 'puntos'} más${donde}: de\u00a0${porciento(r.hoy.descuento_pct)} a\u00a0${porciento(r.pide.descuento_pct)}` : `Pide seguir con ${porciento(r.pide.descuento_pct)}${donde}`;
}

// ---------------------------------------------------------------- lo que ya se contestó y todavía no es un trato
const minuscula = (t) => String(t).replace(/^./, (x) => x.toLowerCase()), sinPunto = (t) => String(t).replace(/\.$/, '');
/** Lo que se le ofrece, en pocas palabras: «15.5% en lo adicional que compre» o «45 días para pagar». p: la propuesta, o la decisión. */
export const enPocas = (s, p) => (s.tipo === 'plazo' ? (p?.plazo ? `${numero(p.plazo)} días para pagar` : '') : p?.descuento_pct ? `${porciento(p.descuento_pct)}${p.alcance === 'adicional' ? ' en lo adicional que compre' : p.alcance === 'al_cumplir' ? ' al final, si cumple' : ''}` : '');
/** Lo que la persona contestó, completo. Lo que falta para empezar se dice como está hoy: si ya pagó, no se repite que espera el pago. d: la decisión. */
export const condicionDe = (d) => (!d.propuesta || d.estado === 'rechazada' ? d.condicion : `${sinPunto(d.condicion.replace(/\. Empieza cuando .*$/, ''))}.${d.falta ? ` Empieza cuando ${d.falta.replace(/^que /, '').replace(/ y que /g, ' y ')}.` : ''}`);
/** Lo que se le ofreció y no aceptó, para el renglón y para la ficha. Nulo si no ha dicho que no a nada. */
export const noAcepto = (s) => (s.no_acepto ? { corto: enPocas(s, s.no_acepto.propuesta) || minuscula(sinPunto(s.no_acepto.condicion)), completo: minuscula(sinPunto(s.no_acepto.condicion.replace(/\. Empieza cuando .*$/, ''))) } : null);
/** Un precio abajo del mínimo que todavía no firma la dirección general. d: la decisión. */
export const faltaFirma = (d) => /firme la direcci/.test(d?.falta ?? '');
export const aFirmar = (base, s) => `Mandaste a firmar ${s.decision.descuento_pct ? `${porciento(s.decision.descuento_pct)} para` : 'el precio de'} ${corto(base.clientes.get(s.cliente)?.nombre ?? '')}`;
/** Qué le falta a lo que se mandó a firmar. Si además debe, también eso. */
export const quienFirma = (d) => `Falta la firma de la dirección general${/vencido/.test(d.falta) ? ' y que pague lo vencido' : ''}.`;
/** El cliente que debía ya pagó: cuándo empieza su trato. x: lo que regresa cumplimiento(). Nulo si no estaba esperando el pago. */
export const yaPago = (x, c) => (x.se_puso_al_corriente === null || x.falta ? null : `Se puso al corriente y el trato ${x.estado === 'por_empezar' && x.vigencia ? `empieza en ${elMes(c, x.vigencia.desde)}` : 'ya empezó'}.`);

// ---------------------------------------------------------------- la cuenta
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
/** El mes con su nombre, aunque caiga después del último del calendario de la empresa: un descuento puede terminar el año que entra. */
export const delMes = (c, m) => c.reloj.mes(m) ?? (() => { const [a, k] = c.reloj.iso(c.reloj.mes(0).dia_inicio).split('-').map(Number), n = a * 12 + k - 1 + m, nombre = MESES[((n % 12) + 12) % 12]; return { nombre, corto: nombre.slice(0, 3), anio: Math.floor(n / 12) }; })();
/** El nombre de un mes contado. */
export const elMes = (c, m) => delMes(c, m).nombre;
/** Una cuenta de la lógica ({titulo, renglones, total, suma}) en el formato de v.cuenta y v.verCuenta. Los meses van con su nombre. */
export function enCuenta(k, c, mas = {}) {
  if (!k) return null;
  const nombra = (t) => mayuscula(String(t).replace(/\bmes (-?\d+)\b/g, (x, n) => (c ? elMes(c, Number(n)) : x)));
  const escribe = (x, enPesos) => (x.unidad === 'pesos' ? (enPesos ? x.valor : pesos(x.valor)) : x.unidad === 'porcentaje' ? porciento(x.valor, x.decimales ?? 1) : x.unidad === 'veces' ? `${numero(x.valor)} veces` : x.unidad ? piezas(x.valor, x.unidad) : numero(x.valor));
  const suma = k.suma && k.total?.unidad === 'pesos' && k.renglones.every((r) => r.unidad === 'pesos');
  return { titulo: k.titulo, renglones: k.renglones.map((r) => ({ nombre: nombra(r.concepto), nota: r.detalle ? nombra(r.detalle) : null, valor: escribe(r, suma) })), total: k.total && { nombre: nombra(k.total.concepto), valor: escribe(k.total, suma) }, ...mas };
}
/** Cuando se compara contra lo del año pasado, la cuenta no puede decir «hoy»: hoy compra otra cosa. k: una cuenta de la lógica; r: su producto. */
export const contraQue = (k, r) => { if (!k || !r.hoy.temporada) return k; const t = (x) => x.replace('deja hoy', 'deja con lo del año pasado'); return { ...k, titulo: t(k.titulo), renglones: k.renglones.map((y) => ({ ...y, concepto: t(y.concepto) })) }; };
/** El botón «Ver la cuenta» de una cuenta de la lógica. Nulo si no hay. */
export const verCuenta = (k, c, mas) => (k ? v.verCuenta(enCuenta(k, c, mas)) : null);

// ---------------------------------------------------------------- piezas chicas
export const nota = (...t) => crea('p.v-nota', null, t);
/** Qué se acordó, en una oración que sigue a dos puntos. «Volumen por tres meses» se dice con su porcentaje. */
export function acuerdo(s) {
  const minuscula = (t) => t.replace(/^./, (x) => x.toLowerCase()), sinPunto = (t) => t.replace(/\.$/, '');
  const d = s.decision, t = sinPunto(d.condicion ?? ''); if (d.estado === 'rechazada') return `le dijeron que no.${t ? ` ${t}.` : ''}`;
  return /^Volumen por/.test(t) || !t ? `${d.descuento_pct ? `${porciento(d.descuento_pct)} por ${mesesEnLetra(d.meses ?? s.meses)}, a cambio del volumen que prometió` : 'como lo pidió'}.` : `${minuscula(t.replace(/^Excepción firmada por la Dirección General: /, 'la dirección general firmó '))}.`;
}
/** Un renglón de cuidado lleva el signo de aviso, y no el calendario del armazón, que es para fechas. */
export const conAviso = (l) => l.filter(Boolean).map((x) => (x.tono === 'cuidado' && !x.icono ? { ...x, icono: 'aviso' } : x));
/** Los puntos que hay que saber, cada uno con su color y su ícono. [{texto, tono, nombre}] */
export const puntos = (l) => v.cambios(conAviso(l));
/** Dos o tres resultados lado a lado, con su nota abajo. [{nombre, valor, tono, nota, extra}] */
export const resultados = (l) => v.datos(l.filter(Boolean));

/** Los estilos propios de Precios. Son pocos: lo demás es del armazón. Se ponen una vez. */
const CSS = `
.p-segmentos { max-width: 100%; overflow-x: auto; scrollbar-width: none; } .p-segmentos::-webkit-scrollbar { display: none; } .p-segmentos .v-segmentos { width: max-content; min-width: 100%; grid-auto-columns: auto; } .p-segmentos .v-segmentos button { white-space: nowrap; }
.v-aviso:has(.p-ver) { flex-wrap: wrap; justify-content: flex-end; gap: 6px 9px; } .v-aviso:has(.p-ver) > span { flex: 1 1 75%; } .v-aviso .p-ver { margin-right: 6px; }
.p-hecho { padding: 10px 0; } .p-hecho + .p-hecho { border-top: 1px solid var(--raya); }
.p-hecho p { display: flex; gap: 8px; } .p-hecho p > .v-sim { flex: none; color: var(--verde-hondo); margin-top: 2px; }
.p-hecho p > .v-sim[data-tono=cuidado] { color: var(--ambar); } .p-hecho p > span > b { display: block; font-weight: 600; }
.p-hecho .p-ligas { display: flex; flex-wrap: wrap; gap: 2px 18px; padding-left: 27px; margin-top: 4px; } .p-hecho .v-enlace { min-height: 34px; }
.p-anota { display: grid; grid-template-columns: repeat(auto-fit, minmax(120px, 1fr)); gap: 8px; margin-top: 10px; max-width: 360px; } .p-hecho .p-anota { padding-left: 27px; box-sizing: content-box; max-width: 333px; } .p-anota .v-boton { width: 100%; }
[data-app=precios] .v-r-nombre > .v-sim { display: inline-block; width: 12px; height: 12px; margin-left: 5px; color: #8CA0B8; vertical-align: -1px; }
.v-ficha-lado .p-tres { grid-auto-flow: row; grid-template-columns: 1fr 1fr; } .p-tres > .fuerte { grid-column: 1 / -1; order: -1; }
.p-sub { font-size: var(--t4); font-weight: 600; letter-spacing: -.015em; line-height: 1.3; margin-bottom: 8px; }
[data-app=precios] .v-r-monto { text-align: right; } .v-r-monto > [data-tono=mal] { color: var(--rojo); } .v-r-monto > [data-tono=bien] { color: var(--verde-hondo); } [data-app=precios] .v-r-monto small { text-align: right; }
[data-app=precios] .v-panel > p + .v-boton, [data-app=precios] .v-panel > .v-cambios + .v-boton { margin-top: 14px; }
.p-bloque { padding: 4px 0; }
.v-hoja .v-consejo > .v-boton { margin-top: 12px; }
.p-dicho { margin: 0; border-left: 3px solid var(--g-claro); padding: 2px 0 2px 12px; color: var(--sec); }
.p-dicho b { display: block; color: var(--tinta); font-weight: 600; font-size: var(--t2); } .p-dicho + p { margin-top: 8px; font-size: var(--t2); color: var(--sec); }
`;
export function ponEstilos() {
  if (document.getElementById('estilos-precios')) return;
  document.head.append(crea('style', { id: 'estilos-precios' }, CSS));
}

/** Necesita comprar varias veces lo que compra: ya no va a llegar a lo que prometió. */
export const yaNoLlega = (x) => x.ritmo?.va === 'atrasado' && !x.sigue_igual && !x.ya_llego && x.ritmo.falta_al_mes >= 3 * Math.max(1, x.ritmo.compra_al_mes);
