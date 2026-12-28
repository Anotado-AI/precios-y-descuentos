// Copia de la app «Precios y descuentos» de Anotado. No se edita aquí: para cambiar esta pantalla, lee «Cómo se cambia algo» en PANTALLAS.md.
// La cuenta: mueves el descuento y ves en vivo lo que te deja cada pieza y qué pasa con cada volumen que el cliente podría comprar.
// Abajo, cuánto se mueve la venta de la familia con el precio y cuánto suelen cumplir los clientes. En lo que ya se contestó, también cuánto aguantas perder si le subes el precio.
// Las cifras salen de logica.js, seguimiento.js y elasticidad.js.
import * as v from '../piezas/componentes.js';
import * as g from '../piezas/graficas.js';
import { analiza, cumplimiento, redondea, simula, siSuboElPrecio } from '../../motor/logica.js';
import { comoCumplen, volumenes } from '../../motor/seguimiento.js';
import { cambioDeVolumen, comoVaElAlza, elasticidadDe, MESES_PARA_VER_EL_ALZA, porElPuroPrecio } from '../../motor/elasticidad.js';
import { contesta, enCorto, esDeDias, porContestar, sugerida } from './contestar.js';
import { b, condicionDe, conSigno, contraQue, corto, crea, elMes, elTope, enCuenta, faltaFirma, ICONO, mayuscula, mesesEnLetra, mientrasEspera, monto, nota, numero, pesos, pideEnCorto, piezas, enPlural, porciento, puntos, que, semaforoEnCorto, TONO, una, verCuenta } from './comun.js';

const quieto = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const dijoQueSi = (s) => !!s.decision && s.decision.estado !== 'rechazada';
const contestadas = (base) => base.solicitudes.filter((s) => s.decision).sort((x, y) => y.decision.dia - x.decision.dia || y.id - x.id);
/** La que pide la dirección. Sin número, la que se estaba viendo, aunque ya esté contestada, la primera por contestar o, si no hay, la última que se autorizó. */
function escoge(e, c) {
  if (c.ruta.id) return e.base.solicitudes.find((s) => s.id === c.ruta.id) ?? null;
  const vista = c.mem.contestada && e.base.solicitudes.find((s) => s.id === c.mem.contestada && s.decision); if (vista) return vista;
  const l = porContestar(e), x = l.find((y) => y.id === c.mem.elegida) ?? l[0];
  return x?.solicitud ?? contestadas(e.base).find(dijoQueSi) ?? contestadas(e.base)[0] ?? null;
}

/** Lo que se dice en lugar de la cuenta, según el dato que falta. */
const SIN_CUENTA = {
  costo: (k) => ({ titulo: `Falta el costo de ${que((k.a.renglones.find((y) => y.hoy.cascada.costo === null) ?? k.r).producto)}`, texto: 'Carga el costo del producto o el margen de su línea para ver la cuenta completa.' }),
  plazo: (k) => ({ titulo: `Faltan los días de pago de ${k.quien}`, texto: `Carga su plazo acordado, o los días en que paga en realidad, para ver cuánto cambia si le das ${numero(k.r.pide.plazo)}.` }),
  tasa: () => ({ titulo: 'Falta el costo del dinero', texto: 'Carga la tasa anual que pagas por un crédito para calcular cuánto cuesta cada día adicional.' }),
};
export const cuenta = {
  titulo: (e, c) => { const s = escoge(e, c); return s && `La cuenta de ${corto(e.base.clientes.get(s.cliente)?.nombre ?? '')}`; },
  pinta(e, c) {
    estilos();
    const s = escoge(e, c);
    if (!s) return c.ruta.id ? null : v.panel({}, v.vacio({ icono: 'cuenta', titulo: 'Todavía no hay solicitudes', texto: 'Cuando un vendedor pida un descuento, aquí vas a poder moverlo y ver cuánto te deja.' }));
    const k = elCaso(e, c, s);
    if (k.sim(k.valor).contribucion_mes === null) return [v.frase({ cuando: cabeza(k), titulo: k.a.falta === 'costo' ? 'Falta el costo para hacer esta cuenta.' : k.a.que_falta, texto: k.a.falta === 'costo' ? k.a.semaforo.texto : 'Sin ese dato no se puede saber cuánto cambia lo que ganas.' }), v.panel({}, v.vacio({ icono: 'cuenta', ...SIN_CUENTA[k.a.falta](k), boton: { texto: 'Volver a Solicitudes', href: c.liga('solicitudes') } }))];
    if (!s.decision) { c.mem.elegida = s.id; c.mem.contestada = null; } else if (c.ruta.id) c.mem.contestada = s.id;
    return pantalla(k);
  },
};

// ================================================================== de qué se habla y qué se puede mover

/** Todo lo de una solicitud que no cambia con el deslizador, y las funciones que sí. */
function elCaso(e, c, s) {
  const { base } = e, a = una(base, `analiza-${s.id}`, () => analiza(base, s)), d = s.decision, si = dijoQueSi(s), esPlazo = a.tipo === 'plazo', varios = a.renglones.length > 1;
  const i = varios ? Math.min(c.mem.producto?.[s.id] ?? 0, a.renglones.length - 1) : 0, r = a.renglones[i], u = r.producto.unidad;
  const borrador = d ? null : c.mem.borrador?.[s.id], de = borrador ?? (si ? d : {});
  // Lo que viene de «A cambio» o de lo autorizado y aquí no se mueve: solo en lo adicional, si recoge, si paga antes
  const lasDe = (p) => Object.fromEntries(Object.entries({ alcance: p.alcance === 'todo' ? null : p.alcance, desde_volumen: p.desde_volumen, sin_flete: p.sin_flete || null, otra_linea: p.otra_linea, meses: p.meses === s.meses ? null : p.meses, plazo: esPlazo || p.plazo === r.pide.plazo ? null : p.plazo }).filter(([, x]) => x !== null && x !== undefined)), extras = lasDe(de);
  const suyo = a.renglones.map((x, j) => de.renglones?.find((y) => y.producto === x.producto.id)?.descuento_pct ?? (si ? s.renglones[j].descuento_autorizado_pct : null) ?? de.descuento_pct ?? x.pide.descuento_pct);
  const hoy = esPlazo ? r.hoy.plazo : r.hoy.descuento_pct, pide = esPlazo ? r.pide.plazo : r.pide.descuento_pct, valor = esPlazo ? de.plazo ?? pide : suyo[i];
  // Con qué se compara lo que mueve la persona: la propuesta que trae de «A cambio» si es la que conviene y, si no, lo que pide el cliente
  const conviene = d || varios || !Object.keys(extras).length ? null : sugerida(e, c, s).propuesta, propuesta = conviene && JSON.stringify(lasDe(conviene)) === JSON.stringify(extras) ? (esPlazo ? conviene.plazo : conviene.descuento_pct) ?? null : null;
  const prop = (x) => (esPlazo ? { ...extras, plazo: x } : varios ? { ...extras, renglones: a.renglones.map((y, j) => ({ producto: y.producto.id, descuento_pct: j === i ? x : suyo[j] })) } : { ...extras, descuento_pct: x });
  const hechas = new Map(), sim = (x) => { if (!hechas.has(x)) hechas.set(x, simula(base, s, prop(x))); return hechas.get(x); };
  // Hasta dónde llega el control: de lo que tiene hoy a un poco más allá de lo que pide y del mínimo
  const paso = esPlazo ? ([hoy, pide, valor].every((x) => x % 5 === 0) ? 5 : 1) : [pide, valor].every((x) => Number.isInteger(x * 2)) ? 0.5 : 0.1;
  const min = Math.min(valor, esPlazo ? hoy : Math.floor(hoy * 2) / 2), lejos = Math.max(valor, pide, esPlazo || r.minimo === null ? 0 : (1 - r.minimo / r.lista) * 100, hoy + 2 * paso), max = redondea(min + Math.ceil(((lejos - min) * (esPlazo ? 1.5 : 1.15)) / paso) * paso);
  const t = si ? una(base, `cumple-${s.id}`, () => cumplimiento(base, s)) : null, fue = !!d && !['por_empezar', 'en_curso'].includes(t?.estado);      // lo que ya terminó, o no se dio, va en pasado
  // Lo de hoy, para lo que ya se contestó: su precio y la lista pueden haber cambiado desde ese día
  const no = !!d && !si, ahora = d && !varios ? una(base, `ahora-${s.cliente}-${r.producto.id}`, () => siSuboElPrecio(base, { cliente: s.cliente, producto: r.producto.id, alza_pct: 1 })) : null;
  const nueva = t?.cambio_de_lista ?? (ahora && base.productos.get(r.producto.id)?.lista != null && ahora.hoy.lista !== r.lista ? { lista_a: ahora.hoy.lista } : null);
  // La cuenta va con los días acordados. Si paga más tarde, se dice junto a la cascada lo que deja con los días en que de verdad paga
  const tarde = varios || extras.plazo !== undefined || (fue && !no) ? null : a.paga_en_realidad, alPagar = (x) => simula(base, s, { ...prop(x), plazo: tarde.dias }).renglones[i].contribucion_unidad;
  return { e, c, base, s, a, d, si, no, ahora, nueva, tarde, alPagar, t, fue, i, r, u, esPlazo, varios, extras, hoy, pide, propuesta, partida: propuesta ?? pide, temporada: !d && !!r.hoy.temporada, valor, prop, sim, paso, min, max, original: valor, quien: corto(a.cliente.nombre), promete: a.renglones.some((y) => y.pide.volumen > y.hoy.volumen),
    dice: (x) => (esPlazo ? `${numero(x)} días` : porciento(x)), pieza: (x, cascada = r.hoy.cascada) => (cascada.decimales > 2 ? pesos(x, cascada.decimales) : pesos(x)) };
}
const conExtras = (k) => Object.keys(k.extras).length > 0;
/** Contra qué se compara: lo de hoy, lo de antes de contestar o lo que compró el año pasado en los mismos meses. */
/** Ya se autorizó y todavía no empieza: lo que paga hoy sigue siendo lo de antes. */
const porEmpezar = (k) => !!k.d && k.t?.estado === 'por_empezar';
/** Ya empezó, ya terminó o se le dijo que no: lo de ese día se cuenta en pasado. */
const yaPaso = (k) => !!k.d && !porEmpezar(k);
const queAntes = (k) => (yaPaso(k) ? 'antes' : k.temporada ? 'con lo del año pasado' : 'hoy');
/** Lo que ya contestó la persona, en verbo: todavía no se lo dio si falta que acepte o que firmen. */
const leDije = (d) => (faltaFirma(d) ? 'mandaste a firmar' : d.espera_respuesta ? 'le ofreciste' : 'le diste');
/** ¿Dejó de comprar o compra bastante menos? A ese no se le propone subirle el precio. */
const compraMenos = (k) => { const x = k.t ?? una(k.base, `cumple-${k.s.id}`, () => cumplimiento(k.base, k.s)); return !!(x.mientras?.bajo || x.tras_el_no?.bajo || k.ahora?.volumen_hoy === 0); };
/** ¿Está puesto justo lo que pidió, sin nada más? */
const comoPide = (k) => k.valor === k.pide && !conExtras(k) && !k.varios;

// ================================================================== la pantalla

function pantalla(k) {
  const { e, c, s } = k, listo = c.luego('volumenes', () => { elasticidadDe(k.base, { producto: k.r.producto.id }); comoCumplen(k.base); return true; });
  const arriba = crea('div.p-cu-frase'), casos = crea('div'), abajo = crea('div.p-cu-botones'), escalera = crea('div'), aplicada = crea('div'), aviso = crea('div.p-cu-suyo'), idea = sugerencia(k);
  const control = deslizador(k, (x, hasta) => mueve(x, hasta));
  // Mientras el control viaja a una marca, lo que se guarda y lo que se contesta ya es la marca, no el valor de paso
  function mueve(x, hasta = x, primera) {
    const otro = primera || hasta !== k.valor; k.valor = hasta;
    if (!primera) guarda(k);
    v.pinta(arriba, laFrase(k, x)); if (otro) { v.pinta(abajo, botones(k)); v.pinta(aviso, masDeLoQuePide(k, mueve) ?? (primera && tuPrueba(k, mueve))); } v.pinta(escalera, cascada(k, x)); control.pon(x);
    if (listo) { v.pinta(casos, losCasos(k, x)); v.pinta(aplicada, porElPrecio(k, x)); }
  }
  control.nodo.append(aviso); mueve(k.valor, k.valor, true); reservaAltura(arriba, k);
  if (!listo) casos.append(v.espera(4, 'Haciendo la cuenta con cada volumen'));
  return [
    arriba,
    v.rejilla('mitades',
      v.panel({ clase: 'p-cu-mando' }, k.varios && escogeProducto(k), control.nodo, conExtras(k) && condiciones(k), k.nueva && otraLista(k), crea('div.p-cu-corte', null, casos), abajo, idea && crea('div.p-cu-corte', null, idea)),
      v.panel({ titulo: `Del precio de lista a lo que te deja cada ${k.u}`, sub: `${k.r.producto.nombre}, sin IVA` }, escalera),
      debajo(k, listo, aplicada)),
  ];
}

/** Lo de hasta abajo. Mientras pide un descuento, o su trato sigue vigente, no se habla de subirle: eso sale cuando ya terminó o se le dijo que no. */
function debajo(k, listo, aplicada) {
  const l = [!k.esPlazo && !k.varios && k.extras.alcance !== 'adicional' && (listo ? laElasticidad(k, aplicada) : v.panel({ titulo: T_ELASTICA }, v.espera(3))), k.fue && !k.varios && !compraMenos(k) && (listo ? siSube(k) : v.panel({ titulo: '¿Y si le subes el precio?' }, v.espera(3)))].filter(Boolean);
  if (l.length === 1) v.completo(l[0]);
  return l;
}

/** Lo que movió la persona se queda para «A cambio». Si regresa a lo que pide el cliente, ya no hay nada que recordar. */
function guarda(k) {
  if (k.d) return;
  const m = { ...k.c.mem.borrador }; if (comoPide(k)) delete m[k.s.id]; else m[k.s.id] = k.prop(k.valor);
  k.c.mem.borrador = m;
}

// ================================================================== la frase, y de quién es la solicitud

function cabeza(k) {
  const { c, s, a } = k, sinPendientes = !c.ruta.id && !!s.decision && c.mem.contestada !== s.id;
  return [sinPendientes && crea('span.p-cu-aviso', null, `Nada por contestar. Esta es la última ${k.esPlazo ? 'que se contestó' : k.si ? 'que autorizaste' : 'que contestaste'}.`), crea('span.p-cu-quien', null,
    crea('button.p-cu-pastilla', { type: 'button', 'aria-label': `${k.quien}. Escoger otra solicitud`, onclick: () => otras(k) }, crea('span', null, k.quien, s.decision ? (k.si ? (k.varios ? ', ya contestada' : `, ${k.esPlazo ? 'le dan' : leDije(s.decision)} ${k.dice(k.original)}`) : k.esPlazo ? ', le dijeron que no' : ', le dijiste que no') : k.varios && !k.esPlazo ? ` ${pideEnCorto(a).replace(/^./, (x) => x.toLowerCase())}` : ` pide ${k.dice(k.pide)}`), v.icono('punta')),
    v.enlace({ texto: 'Ficha', href: c.liga('solicitud', s.id), punta: true }))];
}

const losDemas = (u) => (/a$/.test(u) ? 'Las demás' : 'Los demás');
function laFrase(k, x) {
  if (k.no) return laDelNo(k, x);
  const { u, r, esPlazo } = k, e = k.sim(x).renglones[k.i], queda = e.contribucion_unidad, deHoy = r.hoy.cascada.contribucion, adicional = k.extras.alcance === 'adicional', luz = TONO[k.sim(x).semaforo.color], enSuyo = k.d && x === k.original;
  const con = esPlazo ? `Con ${k.dice(x)} para pagar` : x === k.hoy && !conExtras(k) ? `Con ${!x ? 'el precio de lista' : k.temporada ? `el ${k.dice(x)} que ya tiene` : 'su descuento de hoy'}` : enSuyo ? `Con el ${k.dice(x)} que ${!k.si ? 'pidió' : leDije(k.d)}` : `Con ${k.dice(x)}`, cada = `cada ${u}${adicional ? ' adicional' : ''}`;
  const [te, pierdes] = !k.fue ? ['te deja', 'pierdes'] : enSuyo ? ['te dejó', 'perdiste'] : ['te habría dejado', 'habrías perdido'];
  const deja = queda === 0 ? `, no te queda nada por ${u}.` : queda < 0 ? [`, ${pierdes} `, b(k.pieza(-queda), 'mal'), ` en ${cada}.`] : [`, ${cada} ${te} `, b(k.pieza(queda), luz), '.'];
  const antes = x === k.hoy && !conExtras(k) ? '' : adicional ? ` ${losDemas(u)}, ${k.pieza(deHoy)}.` : k.temporada ? ` Con ${k.hoy ? `el ${k.dice(k.hoy)} que ya tiene` : 'el precio de lista'}, ${k.pieza(deHoy)}.` : ` ${yaPaso(k) ? 'Antes te dejaba' : 'Hoy te deja'} ${k.pieza(deHoy)}.`;
  const vol = (enSuyo && k.t?.promedio_mes) || (k.promete ? r.pide.volumen : r.hoy.volumen);
  return v.frase({ cuando: cabeza(k), titulo: [con, deja, antes], texto: bajada(k, x), cuenta: enCuenta(completa(k, x, vol), k.c, { nota: k.varios ? null : enTodo(k, x, vol) }) });
}

function bajada(k, x) {
  const { t, fue } = k, n = k.sim(x).cambio_mes, vol = piezas(k.r.pide.volumen, k.u), igual = Math.round(n) === 0, suyo = k.si && x === k.original;
  if (suyo && t.estado !== 'por_empezar') return t.texto;
  // Si dejó de comprar mientras su trato no empieza, eso es lo que importa, y no lo que ganarías si cumpliera
  const mientras = suyo && mientrasEspera(t, k.c); if (mientras) return `${mientras} ${t.texto.replace(/^Todavía/, 'Su descuento todavía')}`;
  const va = enDinero(k, n), alFinal = k.extras.alcance === 'al_cumplir' && !fue ? ' Si no llega, no le pagas nada.' : '';
  const dinero = k.varios && k.promete ? `${n < 0 ? (fue ? 'Aunque hubiera cumplido' : 'Aunque cumpla') : fue ? 'Si hubiera cumplido' : 'Si cumple'}, ${va}.` : !k.promete ? (igual ? (k.temporada ? 'Así no cambia nada.' : `Así ${yaPaso(k) ? 'estaba' : 'está hoy'}: no cambia nada.`) : `No ${k.d ? 'prometió' : 'promete'} comprar más, así que ${va}.`)
    : `${n < 0 ? (fue ? `Aunque hubiera cumplido y comprado ${vol}` : `Aunque cumpla y compre ${vol}`) : fue ? `Si hubiera cumplido y comprado ${vol}` : `Si cumple y compra ${vol}`}, ${va}.`;
  // Con los días acordados todavía deja y con los días en que de verdad paga ya no: eso decide, así que va arriba
  const pierde = k.tarde && k.sim(x).renglones[k.i].contribucion_unidad > 0 ? k.alPagar(x) : 0;
  return `${suyo ? `${t.texto} ` : ''}${dinero}${alFinal}${pierde < 0 ? ` Paga a los ${numero(k.tarde.dias)} días, ${k.tarde.plazo ? `no a los ${numero(k.tarde.plazo)}` : 'no de contado'}: con ese atraso pierdes ${k.pieza(-pierde)} en cada ${k.u}.` : ''}`;
}
/** Lo que cambia al mes, en palabras y en su tiempo. */
const enDinero = (k, n) => (Math.round(n) === 0 ? (k.fue ? 'habrías quedado igual que antes' : `quedas igual que ${queAntes(k)}`) : n < 0 ? `${k.fue ? 'habrías dejado' : 'dejas'} de ganar ${monto(-n)} al mes` : `${k.fue ? 'habrías ganado' : 'ganas'} ${monto(n)} más al mes${!k.fue && k.r.hoy.temporada ? ' que con lo del año pasado' : ''}`);

/** Si le dijiste que no, nada cambió: arriba va lo que te sigue dejando, y abajo lo que habría pasado con lo que esté puesto en el control. */
function laDelNo(k, x) {
  const { u, r } = k, dejaba = r.hoy.cascada.contribucion, deja = k.ahora?.contribucion_hoy ?? dejaba, igual = k.pieza(deja) === k.pieza(dejaba), q = k.sim(x), e = q.renglones[k.i].contribucion_unidad, n = q.cambio_mes, vol = piezas(r.pide.volumen, u), di = (y) => b(k.pieza(Math.abs(y)));
  const le = k.esPlazo ? 'Le dijeron que no' : 'Le dijiste que no', titulo = k.varios ? (k.esPlazo ? `A ${k.quien} le dijeron que no.` : `A ${k.quien} le dijiste que no.`) : igual ? [`${le} y `, ...(deja < 0 ? ['sigues perdiendo ', di(deja), ` en cada ${u}.`] : [`cada ${u} te sigue dejando `, di(deja), '.'])]
    : [`${le}. Ese día `, ...(dejaba < 0 ? ['perdías ', di(dejaba), ` en cada ${u}`] : [`cada ${u} te dejaba `, di(dejaba)]), ` y hoy ${deja < 0 ? 'pierdes' : 'te deja'} `, di(deja), '.'];
  const cada = `cada ${u} de ${que(r.producto)}`, pone = x === k.original ? 'lo que pidió' : k.dice(x);
  const con = x === k.hoy && !k.varios ? 'Con lo que ya tenía no cambia nada.' : [k.varios ? `Con ${pone}, ` : `Con ${k.dice(x)} `, e < 0 ? `habrías perdido ${k.pieza(-e)} en ${k.varios ? cada : `cada ${u}`}` : e === 0 ? `no te habría quedado nada por ${u}` : `${k.varios ? `${cada} ` : ''}te habría dejado ${k.pieza(e)}`,
    k.varios && k.promete ? `. ${n < 0 ? 'Aunque hubiera cumplido' : 'Si hubiera cumplido'}, ${enDinero(k, n)}.` : k.promete ? `. ${n < 0 ? 'Aunque hubiera cumplido y comprado' : 'Si hubiera cumplido y comprado'} ${vol}, ${enDinero(k, n)}.` : `, y ${enDinero(k, n)}.`].join('');
  return v.frase({ cuando: cabeza(k), titulo, texto: con, cuenta: enCuenta(completa(k, x, k.promete ? r.pide.volumen : r.hoy.volumen), k.c, { nota: enTodo(k, x, k.promete ? r.pide.volumen : r.hoy.volumen) }) });
}

/** Con cada descuento la frase puede ocupar un renglón más. Se aparta el lugar de la más larga, para que el control no brinque bajo el dedo. */
function reservaAltura(caja, k) {
  const todas = []; for (let x = k.min; x <= k.max + 1e-9; x = redondea(x + k.paso)) { const f = laFrase(k, x); todas.push([f.querySelector('h1').textContent.length + f.textContent.length, f]); }
  const largas = todas.sort((a, z) => z[0] - a[0]).slice(0, 3).map(([, f]) => f); let ancho = 0;
  new ResizeObserver(() => {
    const w = caja.clientWidth; if (!w || w === ancho) return; ancho = w;
    const prueba = crea('div.p-cu-prueba', { 'aria-hidden': 'true', inert: true }, largas); caja.append(prueba);
    const alto = Math.max(...largas.map((f) => f.offsetHeight)); prueba.remove(); caja.style.minHeight = `${alto}px`;
  }).observe(caja);
}

/** Lo mismo, en todos los meses que dura. */
const enTodo = (k, x, volumen) => k.varios ? null : `En ${mesesEnLetra(k.sim(x).meses)} ${k.fue ? 'habrían sido' : 'son'} ${conSigno(simula(k.base, k.s, { ...k.prop(x), volumen }).cambio_vigencia)}.`;

/** Otra solicitud: las que esperan y las últimas que ya se contestaron. */
function otras(k) {
  const { e, c } = k, l = porContestar(e), ya = contestadas(e.base).slice(0, 8);
  v.abreHoja({ titulo: '¿Cuál quieres revisar?', cuerpo: [
    l.length > 0 && v.panel({ titulo: 'Por contestar' }, v.cambios(l.map((x) => ({ nombre: x.cliente.nombre, texto: `${pideEnCorto(x)}. ${semaforoEnCorto(x)}.`, tono: TONO[x.semaforo.color], icono: ICONO[x.semaforo.color], href: c.liga('cuenta', x.id), alTocar: () => v.cierraHoja() })))),
    ya.length > 0 && v.panel({ titulo: 'Lo último que contestaste' }, v.cambios(ya.map((s) => ({ nombre: e.base.clientes.get(s.cliente)?.nombre ?? '', texto: [esDeDias(s) ? `Le dijeron que ${dijoQueSi(s) ? 'sí' : 'no'}.` : dijoQueSi(s) ? leDiste(s) : 'Le dijiste que no.', condicionDe(s.decision)].filter(Boolean).join(' '), tono: 'gris', icono: dijoQueSi(s) ? 'si' : 'no', href: c.liga('cuenta', s.id), alTocar: () => v.cierraHoja() })))),
  ].filter(Boolean) });
}

const leDiste = ({ tipo, decision: d, renglones: [r] }) => (tipo === 'plazo' ? (d.plazo != null ? `${mayuscula(leDije(d))} ${numero(d.plazo)} días.` : '') : `${mayuscula(leDije(d))} ${porciento(r.descuento_autorizado_pct ?? d.descuento_pct ?? r.descuento_pedido_pct)}.`);

function escogeProducto(k) {
  const { c, s, a } = k;
  return crea('div.p-segmentos.p-cu-abajo', null, v.segmentos({ nombre: 'Producto', opciones: a.renglones.map((r, j) => ({ id: j, nombre: mayuscula(que(r.producto)) })), elegida: k.i, alCambiar: (j) => { c.mem.producto = { ...c.mem.producto, [s.id]: j }; c.pinta(); } }));
}

/** La condición que viene de «A cambio» o de lo que se autorizó. Se puede quitar mientras no se haya contestado. */
function condiciones(k) {
  const { e, c, s, extras } = k, meses = extras.meses ?? s.decision?.meses ?? s.meses, junta = extras.alcance === 'adicional' && meses > 1, t = [extras.alcance === 'adicional' && `Solo en lo que pase de ${elTope(extras.desde_volumen ?? k.r.hoy.volumen, k.u, meses)}`, extras.alcance === 'al_cumplir' && 'Se lo pagas al final, solo si cumple', extras.sin_flete && 'Si recoge en la sucursal', extras.plazo === 0 && 'Si paga de contado', extras.plazo > 0 && `Si paga a ${numero(extras.plazo)} días`, extras.otra_linea && `Si te compra ${monto(extras.otra_linea.monto)} más al mes de ${k.base.lineas.get(extras.otra_linea.linea)?.nombre.toLowerCase() ?? 'otra línea'}, que no está en esta cuenta`, extras.meses && !junta && `Por ${mesesEnLetra(extras.meses)}`].filter(Boolean);
  if (!t.length) return null;
  return crea('p.p-cu-condicion', null, v.icono('cambio'), crea('span', null, `${t.join('. ')}.`), !k.d && v.enlace({ texto: 'Quitar', alTocar: () => { const solo = Object.fromEntries(Object.entries(k.prop(k.valor)).filter(([q]) => !(q in extras))); c.mem.borrador = { ...c.mem.borrador, [s.id]: solo }; if (k.valor === k.pide && !k.varios) delete c.mem.borrador[s.id]; c.pinta(); } }));
}

/** Cuando regresa y el control sigue donde lo dejó, se dice, para que no parezca lo que pide el cliente. */
function tuPrueba(k, mueve) {
  if (k.d || k.varios || comoPide(k) || (conExtras(k) && (k.propuesta === null || k.valor === k.propuesta))) return null;
  return crea('p.p-cu-condicion', null, v.icono('edita'), crea('span', null, `${k.esPlazo ? `Estos ${k.dice(k.valor)}` : `Este ${k.dice(k.valor)}`} lo${k.esPlazo ? 's' : ''} pusiste tú.`), regresa(k, mueve));
}
/** Dar más de lo que pide el cliente es regalar: se dice cuánto deja de ganar y cómo regresar. */
function masDeLoQuePide(k, mueve) {
  if (k.d || k.varios || !(k.valor > k.pide)) return null;
  const n = k.sim(k.partida).cambio_mes - k.sim(k.valor).cambio_mes;
  return crea('p.p-cu-condicion', { datos: { tono: 'cuidado' } }, v.icono('aviso'), crea('span', null, `Es más de lo que pide.${n > 0.5 ? ` Con ${k.dice(k.partida)} ganas ${monto(n)} más al mes.` : ''}`), regresa(k, mueve));
}
const regresa = (k, mueve) => v.enlace({ texto: k.propuesta === null ? 'Volver a lo que pide' : 'Volver a la propuesta', alTocar: () => mueve(k.partida) });

/** Si la lista cambió después, hay dos listas a la vista: se dice con cuál va esta cuenta y en cuánto quedó su precio. */
function otraLista(k) {
  const x = k.nueva, conMes = x.mes !== undefined, hoy = k.ahora?.hoy.lista; if (hoy != null && hoy === k.r.lista) return null;      // la cuenta ya va con la lista de hoy
  const dia = `Esta cuenta va con la lista ${k.si && !k.fue ? 'del mes en que empezó' : 'del día en que lo pidió'}, ${pesos(k.r.lista)}.`;
  const sigue = conMes ? `En ${elMes(k.c, x.mes)} ${x.lista_a > x.lista_de ? 'subió' : 'bajó'} a ${pesos(x.lista_a)}, y con ${porciento(k.original)} su precio ${k.t.estado === 'por_empezar' ? 'queda' : 'quedó'} en ${pesos(x.a)}.` : `Hoy está en ${pesos(x.lista_a)}.`;
  return crea('p.p-cu-condicion', null, v.icono('etiqueta'), crea('span', null, `${dia} ${sigue}`));
}

// ================================================================== el deslizador, con sus zonas y sus marcas

/** Con el volumen que promete: hasta dónde te conviene, hasta dónde sigue arriba del mínimo y dónde ya queda abajo. igual: lo más que puedes dar sin ganar menos que hoy si cumple. */
function zonasDe(k) {
  return una(k.base, `zonas-${k.s.id}-${k.i}-${JSON.stringify(k.prop(-1))}`, () => {
    const paso = k.esPlazo ? 1 : 0.1, l = []; let gana = null, baja = false;
    for (let n = 0; n <= Math.round((k.max - k.min) / paso); n += 1) {
      const x = redondea(k.min + n * paso, 1), { cambio_mes, semaforo: { color, motivos } } = simula(k.base, k.s, k.prop(x)); if (l.at(-1)?.color === color) l.at(-1).a = x; else l.push({ color, de: x, a: x, motivos });
      if (color !== 'rojo') { if (cambio_mes >= 0) gana = x; else baja = true; }
    }
    return { zonas: l.length > 1 && l[0].de === l[0].a ? l.slice(1) : l, igual: baja && gana > k.hoy ? gana : null };      // el puro precio de hoy no es una zona
  });
}

function deslizador(k, alMover) {
  const { zonas, igual } = zonasDe(k), F = (x) => (x - k.min) / (k.max - k.min), abajoA = (x) => redondea(k.min + Math.floor((x - k.min) / k.paso + 1e-6) * k.paso);
  const rojo = zonas.find((z) => z.color === 'rojo'), antesDelRojo = zonas[zonas.indexOf(rojo) - 1];
  const marcas = [
    { f: F(k.pide), nombre: k.d ? 'Pidió' : 'Pide', cifra: k.dice(k.pide), lado: 'arriba', a: k.pide },
    { f: F(k.hoy), nombre: yaPaso(k) ? 'Tenía' : k.temporada ? 'Ya tiene' : 'Hoy', cifra: k.dice(k.hoy), lado: 'abajo', a: abajoA(k.hoy), sinRaya: true },
    k.si && k.original !== k.pide && { f: F(k.original), nombre: k.esPlazo ? 'Le dan' : mayuscula(leDije(k.d)), cifra: k.dice(k.original), lado: 'arriba', a: k.original },
    igual !== null && { f: F(igual), nombre: !k.promete ? 'Quedas igual' : k.d ? 'Igual si cumplía' : 'Igual si cumple', cifra: k.dice(igual), lado: 'abajo', a: abajoA(igual) },
    rojo && antesDelRojo && { f: F(antesDelRojo.a), nombre: rojo.motivos.some((m) => m.clave === 'abajo_del_minimo') ? 'Tu mínimo' : 'Ya no ganas', cifra: k.dice(antesDelRojo.a), lado: 'abajo', a: abajoA(antesDelRojo.a) },
  ].filter(Boolean);
  const nombre = k.esPlazo ? 'Días para pagar' : 'Descuento', sal = crea('output'), precio = crea('span.p-cu-precio'), luz = crea('span');
  const entrada = crea('input', { type: 'range', min: k.min, max: k.max, step: k.paso, value: k.valor, 'aria-label': `${nombre} en ${que(k.r.producto)}`, datos: { foco: 'descuento' }, oninput: (ev) => { cancelAnimationFrame(vuelo); alMover(redondea(+ev.target.value)); } });
  let vuelo = 0, visto = k.valor;
  /** Al tocar una marca, el control viaja hasta ahí y la cuenta se mueve con él. */
  const viaja = (hasta) => {
    cancelAnimationFrame(vuelo); if (quieto()) return alMover(hasta);
    const de = visto, t0 = performance.now(), cuadro = (t) => { const p = Math.min(1, Math.max(0, t - t0) / 420), x = p === 1 ? hasta : redondea(k.min + Math.round((de + (hasta - de) * (1 - (1 - p) ** 3) - k.min) / k.paso) * k.paso); if (x !== visto || p === 1) alMover(x, hasta); if (p < 1) vuelo = requestAnimationFrame(cuadro); };
    vuelo = requestAnimationFrame(cuadro);
  };
  const pon = (x) => {
    visto = x; const q = k.sim(x), { color } = q.semaforo, t = letrero(k, x), p = `${k.pieza(q.renglones[k.i].precio)} por ${k.u}`;
    sal.textContent = k.dice(x); precio.textContent = k.c.compu ? p : `A ${k.pieza(q.renglones[k.i].precio)}`; luz.replaceChildren(v.motivo({ texto: t, tono: TONO[color], icono: ICONO[color] }));
    entrada.value = x; entrada.style.setProperty('--t', { rojo: 'var(--g-rojo)', amarillo: 'var(--g-ambar)', verde: 'var(--g-verde)' }[color]); entrada.setAttribute('aria-valuetext', `${k.dice(x)}, ${p}. ${t}`);
  };
  return { pon, nodo: crea('div.v-desliza.p-cu-desliza', null, crea('span', null, `${nombre} en ${que(k.r.producto)}`), sal, crea('div.p-cu-debajo', null, precio, luz),
    via({ marcas: marcas.map((m) => ({ ...m, alTocar: () => viaja(m.a) })), zonas: zonas.map((z, j) => ({ de: j ? F(zonas[j - 1].a) : 0, a: j === zonas.length - 1 ? 1 : F(z.a), tono: z.color })), encima: entrada })) };
}
/** Lo que quiere decir la zona donde está, en tres o cuatro palabras. */
function letrero(k, x) {
  const q = k.sim(x), { color, motivos } = q.semaforo;
  if (color === 'rojo') return motivos.some((m) => m.clave === 'sin_contribucion') ? `${k.fue ? 'Perdías' : 'Pierdes'} en cada ${k.u}` : 'Abajo del mínimo';
  if (Math.round(q.cambio_mes) === 0) return k.fue ? 'Te habría dejado lo mismo' : 'Quedas igual';
  if (q.cambio_mes < 0) return k.fue ? 'Te habría dejado menos' : k.promete ? 'Ganas menos aunque cumpla' : `Te deja menos que ${k.d ? 'antes' : 'hoy'}`;
  if (!k.promete) return k.fue ? 'Te habría dejado más' : 'Te deja más';
  return color === 'verde' ? (k.fue ? 'Te convenía si cumplía' : 'Te conviene si cumple') : motivos[0].clave === 'solo_si_cumple' ? (k.fue ? 'Solo ganabas si cumplía todo' : 'Solo ganas si cumple todo') : (k.fue ? 'Ganabas más si cumplía' : 'Ganas más si cumple');
}

/** Una vía con zonas de color y marcas con nombre, arriba o abajo. La usan el deslizador, la elasticidad y el alza. Los nombres se miden y se
    apartan para no encimarse. marcas: [{ f: de 0 a 1, nombre, cifra, lado, tono, alTocar }]. zonas: [{ de, a, tono }]. encima: el control. */
function via({ marcas, zonas, banda, punto, encima, dice }) {
  const l = marcas.map((m) => ({ ...m, rayita: m.sinRaya ? null : crea('i', { estilo: { '--f': m.f }, datos: { lado: m.lado } }), letra: crea(m.alTocar ? 'button.p-cu-marca' : 'span.p-cu-marca', { type: m.alTocar ? 'button' : null, onclick: m.alTocar, datos: { lado: m.lado, tono: m.tono }, 'aria-label': m.alTocar ? `${m.nombre} ${m.cifra}. Poner ahí` : null }, m.nombre && crea('span', null, m.nombre), ' ', crea('b', null, m.cifra)) }));
  const caja = crea('div.p-cu-via', { datos: { arriba: l.some((m) => m.lado === 'arriba') ? '' : null, abajo: l.some((m) => m.lado === 'abajo') ? '' : null, quieta: encima ? null : '' }, role: dice ? 'img' : null, 'aria-label': dice },
    crea('span.p-cu-zonas', { 'aria-hidden': 'true' }, zonas.map((z, j) => crea('span', { datos: { tono: z.tono, primera: j === 0 ? '' : null, ultima: j === zonas.length - 1 ? '' : null }, estilo: { '--de': z.de, '--a': z.a } })), banda && crea('span.p-cu-banda', { estilo: { '--de': banda[0], '--a': banda[1] } }), punto !== undefined && crea('span.p-cu-punto', { estilo: { '--f': punto } }), l.map((m) => m.rayita)),
    encima, l.map((m) => m.letra));
  const acomoda = () => {
    const W = caja.clientWidth, M = encima ? 14 : 6; if (!W) return;
    for (const lado of ['arriba', 'abajo']) {
      const x = l.filter((m) => m.lado === lado).sort((p, q) => p.f - q.f).map((m) => { const w = m.letra.offsetWidth; return { m, w, x: Math.max(0, Math.min(W - w, M + (W - 2 * M) * m.f - w / 2)) }; });
      for (let n = 0; n < 6; n += 1) for (let j = 1; j < x.length; j += 1) { const falta = x[j - 1].x + x[j - 1].w + 10 - x[j].x; if (falta > 0) { x[j - 1].x = Math.max(0, x[j - 1].x - falta / 2); x[j].x = Math.min(W - x[j].w, x[j].x + falta / 2); } }
      for (const y of x) y.m.letra.style.left = `${Math.round(y.x)}px`;
    }
  };
  new ResizeObserver(acomoda).observe(caja); document.fonts?.ready.then(acomoda);
  return caja;
}

/** El principio y el final de la escala, para las que no se mueven. */
const orillas = (tope) => [0, tope].map((n) => ({ f: n / tope, nombre: '', cifra: porciento(n), lado: 'abajo', tono: 'escala', sinRaya: true }));

// ================================================================== «¿Y si compra…?»

const DESDE = 'Desde aquí ganas igual o más', NOMBRE = { como_suelen: 'Como suelen cumplir', promete: 'Lo que promete', igual: DESDE, real: 'Lo que ha comprado' };
const nombreDe = (k, x) => (x.clave !== 'hoy' ? null : k.r.hoy.temporada ? 'Como el año pasado' : yaPaso(k) ? null : k.varios ? 'Lo mismo que hoy' : `Promedio de ${mesesEnLetra(k.r.hoy.meses?.length || 6)}`) ?? (k.d ? { hoy: yaPaso(k) ? 'Lo mismo que antes' : null, promete: 'Lo que prometió', igual: k.fue ? DESDE.replace('ganas', 'ganabas') : DESDE }[x.clave] : null) ?? NOMBRE[x.clave];
/** Cuánto más tendría que comprar, con el volumen que se enseña: «21.4% más» o «16.5 veces lo de hoy». */
const cuantoMas = (k, y) => (y.al_volumen ? (y.al_volumen.mas_pct <= 200 ? `${porciento(y.al_volumen.mas_pct)} más` : `${numero(y.al_volumen.veces)} veces lo de${yaPaso(k) ? ' antes' : k.temporada ? 'l año pasado' : ' hoy'}`) : null);

/** Los volúmenes que podrían pasar, de menor a mayor. */
function casosDe(k, x) {
  const { base, s, a } = k, p = k.prop(x);
  if (k.varios) return [{ clave: 'hoy', ...simula(base, s, { ...p, renglones: a.renglones.map((y, j) => ({ ...(p.renglones?.[j] ?? { producto: y.producto.id }), volumen: y.hoy.volumen })) }) }, a.renglones.some((y) => y.pide.volumen > y.hoy.volumen) && { clave: 'promete', ...k.sim(x) }].filter(Boolean).map((y) => ({ clave: y.clave, volumen: null, cambio_mes: y.cambio_mes, cuenta: { ...y.cuenta_del_cambio, renglones: [...y.cuenta.renglones, y.cuenta_del_cambio.renglones[1]] } }));
  // El de quedar igual va con las piezas ya redondeadas, que son las que se enseñan
  let l = volumenes(base, s, p).map((y) => (y.clave === 'igual' && y.al_volumen ? { ...y, cambio_mes: y.al_volumen.cambio_mes } : y)); const { t } = k;
  if (t?.promedio_mes) { const y = simula(base, s, { ...p, volumen: t.promedio_mes }); l.push({ clave: 'real', volumen: t.promedio_mes, texto: piezas(t.promedio_mes, k.u), nota: t.texto, cambio_mes: y.cambio_mes }); }
  // Si coincide con otro renglón se queda uno solo, que dice las dos cosas
  const igual = l.find((y) => y.clave === 'igual'), otro = igual && l.find((y) => y !== igual && y.volumen === igual.volumen);
  if (otro) { otro.desde_aqui = true; l = l.filter((y) => y !== igual); }
  return l.sort((y, z) => y.volumen - z.volumen);
}

function losCasos(k, x) {
  const l = casosDe(k, x), igual = k.sim(x).para_quedar_igual, u = enPlural(k.u);
  // La escala no cambia al mover: es la del descuento más chico y el más grande
  const orilla = una(k.base, `orilla-${k.s.id}-${k.i}-${JSON.stringify(k.prop(-1))}`, () => { const n = [k.min, k.max].flatMap((y) => casosDe(k, y)).map((y) => y.cambio_mes); return { peor: Math.max(0, -Math.min(...n)), mejor: Math.max(0, ...n) }; }), ancho = orilla.peor + orilla.mejor || 1, cero = 6 + (orilla.peor / ancho) * 88;
  const barra = (n) => crea('span.p-cu-barra', { 'aria-hidden': 'true' }, Math.round(n) !== 0 && crea('span', { datos: { tono: n < 0 ? 'mal' : 'bien' }, estilo: n < 0 ? { right: `${100 - cero}%`, width: `${Math.min(cero, Math.max(0.8, (-n / ancho) * 88))}%` } : { left: `${cero}%`, width: `${Math.min(100 - cero, Math.max(0.8, (n / ancho) * 88))}%` } }));
  const cuanto = (y) => crea('span.p-cu-cuanto', { datos: { tono: Math.round(y.cambio_mes) === 0 ? null : y.cambio_mes < 0 ? 'mal' : 'bien' } }, conSigno(y.cambio_mes));
  const filas = l.map((y) => crea('li', { datos: { mueve: `caso-${y.clave}`, clave: y.clave } }, crea('button', { type: 'button', datos: { foco: `caso-${y.clave}` }, 'aria-label': `${nombreDe(k, y)}${y.volumen === null ? '' : `, ${piezas(y.volumen, k.u)} al mes`}: ${conSigno(y.cambio_mes)} al mes. Ver la cuenta`, onclick: () => abreCaso(k, x, y) },
    y.volumen !== null && crea('span.p-cu-volumen', null, numero(y.volumen)), crea('span.p-cu-nombre', null, nombreDe(k, y), (y.clave === 'igual' || y.desde_aqui) && crea('small', null, y.desde_aqui ? nombreDe(k, { clave: 'igual' }) : cuantoMas(k, y))), barra(y.cambio_mes), cuanto(y), v.icono('cuenta'))));
  // Cuando ningún volumen lo arregla, o cuando ya no hace falta, también se dice
  const sinIgual = !k.varios && (k.extras.alcance ?? 'todo') === 'todo' && !l.some((y) => y.clave === 'igual') && !l.some((y) => y.desde_aqui) && igual && (!igual.hay ? `Ningún volumen te ${k.fue ? 'habría dejado' : 'deja'} igual` : k.fue ? 'No necesitaba comprar más para que quedaras igual' : 'No necesita comprar más para que quedes igual');
  if (sinIgual) filas[igual.hay ? 'unshift' : 'push'](crea('li', { datos: { mueve: 'caso-igual', clave: 'igual' } }, crea('p', null, v.icono(igual.hay ? 'si' : 'no'), sinIgual)));
  return [crea('div.p-cu-titulo', null, crea('h2', null, k.fue ? '¿Y si hubiera comprado…?' : '¿Y si compra…?'), crea('p', null, `${k.varios ? 'Lo' : `${mayuscula(u)} al mes y lo`} que ${k.fue ? 'habría cambiado' : 'cambia'} tu ganancia${k.varios ? ' al mes' : ''}`)),
    crea('div.p-cu-casos', { datos: { solos: k.varios ? '' : null }, estilo: { '--cero': `${cero}%`, '--vol': `${Math.max(3, ...l.map((y) => (y.volumen === null ? 0 : numero(y.volumen).length)))}ch` } }, crea('ul', null, filas))];
}

/** La cuenta de un caso: de dónde sale el volumen y qué cambia con él. */
function abreCaso(k, x, y) {
  const { base, s, c, r, a } = k, cuantas = y.volumen === null ? '' : piezas(y.volumen, k.u), pan = (titulo, ...t) => v.panel({ titulo }, ...t), con = (q, mas) => v.cuenta(enCuenta(q, c, mas));
  const dinero = k.varios ? y.cuenta : completa(k, x, y.volumen, y.sin_pagar);
  const origen = {
    hoy: () => (r.hoy.temporada ? [crea('p', null, a.avisos.find((q) => q.clave === 'temporada')?.texto)] : [v.cuenta({ renglones: r.hoy.meses.map((m) => ({ nombre: mayuscula(elMes(c, m.mes)), valor: piezas(m.cantidad, k.u) })), total: { nombre: 'Promedio al mes', valor: cuantas } })]),
    como_suelen: () => { const q = comoCumplen(base); return [crea('p', null, `${q.texto} Si ${k.quien} cumple igual que ellos:`), v.cuenta({ renglones: [{ nombre: r.hoy.temporada ? 'Lo que compró el año pasado' : `Lo que ya compra${k.d ? 'ba' : ''}`, valor: piezas(r.hoy.volumen, k.u) }, { nombre: `El ${porciento(q.pct)} de lo adicional que ${k.d ? 'prometió' : 'promete'}`, nota: `${porciento(q.pct)} de ${piezas(redondea(r.pide.volumen - r.hoy.volumen), k.u)}`, valor: piezas(redondea(y.volumen - r.hoy.volumen), k.u) }], total: { nombre: 'Compraría al mes', valor: cuantas } }), nota(`El ${porciento(q.pct)} sale de ${numero(q.casos)} descuentos que ya terminaron. Prometieron comprar ${monto(q.prometido)} adicionales y compraron ${monto(q.comprado)}.`)]; },
    promete: () => [crea('p', null, `Es lo que ofreció el cliente${s.ofrece ? `: «${s.ofrece.replace(/\.$/, '')}»` : ''}. ${r.hoy.temporada && !k.varios ? `Son ${piezas(r.pide.volumen, k.u)} al mes. En los últimos meses compró ${numero(r.hoy.promedio)} al mes, pero viene su temporada. ` : ''}La cuenta parte de lo que ${r.hoy.temporada ? `compró en los mismos meses del año pasado, ${piezas(r.hoy.volumen, k.u)} al mes` : k.d ? `compraba, ${piezas(r.hoy.volumen, k.u)} al mes en promedio` : (r.hoy.meses?.length === 1 ? `compró en el último mes, ${piezas(r.hoy.volumen, k.u)}` : `compró en los últimos ${mesesEnLetra(r.hoy.meses?.length || 6)}, ${piezas(r.hoy.volumen, k.u)} al mes en promedio`)}.`)],
    real: () => [crea('p', null, y.nota), nota(`La cuenta usa los costos y los ${piezas(r.hoy.volumen, k.u)} al mes que compraba cuando lo pidió. En «${k.fue ? 'Ver si cumplió' : 'Ver cómo va'}» está lo que pasó mes por mes.`)],
    igual: () => [crea('p', null, `${k.fue ? 'Habría tenido' : 'Tendría'} que comprar ${cuantas} al mes${y.al_volumen ? `, ${cuantoMas(k, y)}` : ''}. ${k.promete ? `${k.d ? 'Prometió' : 'Promete'} ${numero(r.pide.volumen)}.` : `No ${k.d ? 'prometió' : 'promete'} comprar más.`}`), con(contraQue(y.cuenta, r), { nota: `Se redondea hacia arriba. Con ${cuantas} ${Math.round(y.cambio_mes) === 0 ? `${k.fue ? 'quedabas' : 'quedas'} igual` : `${k.fue ? 'ganabas' : 'ganas'} ${monto(y.cambio_mes)} más al mes`} que ${queAntes(k)}.` })],
  }[y.clave];
  v.abreHoja({ titulo: y.volumen === null ? nombreDe(k, y) : y.clave === 'igual' ? `Desde ${cuantas} al mes` : `${y.clave === 'real' ? (k.fue ? 'Compró' : 'Compra') : k.fue ? 'Si hubiera comprado' : 'Si compra'} ${cuantas} al mes`, sub: `${y.clave === 'igual' ? `${k.fue ? 'Ganabas' : 'Ganas'} lo mismo que ${queAntes(k)}, o más` : nombreDe(k, y)}. ${k.esPlazo ? `A ${k.dice(x)}` : `Con ${k.dice(x)} de descuento`}`, cuerpo: [
    y.volumen !== null && pan(y.clave === 'igual' ? 'Cuánto tendría que comprar' : `De dónde salen ${enPlural(k.u) === 'kg' ? 'los' : /a$/.test(k.u) ? 'las' : 'los'} ${numero(y.volumen)}`, origen()),
    y.clave !== 'igual' && pan('Lo que cambia al mes', con(dinero, k.varios ? {} : { nota: y.sin_pagar ? 'No llega a lo que prometió, así que no le pagas la bonificación.' : enTodo(k, x, y.volumen) })),
  ].filter(Boolean) });
}

// ================================================================== los botones y lo que conviene

function botones(k) {
  const { e, c, s, a } = k, id = s.id, igualQueHoy = k.valor === k.hoy && !conExtras(k) && !k.varios;
  if (k.d) return [v.boton({ texto: !k.si ? 'Ver qué pasó después' : k.fue ? 'Ver si cumplió' : 'Ver cómo va', icono: 'historial', tipo: 'fuerte', href: c.liga('descuento', id) })];
  if (k.esPlazo) return [v.boton({ texto: 'A cobranza', icono: 'mensaje', tipo: 'fuerte', foco: 'contestar', alTocar: () => contesta(e, c, s) })];
  const debe = a.cliente.vencido > 0 ? 'que pague lo vencido' : null, propuesta = comoPide(k) ? {} : k.prop(k.valor);
  const respuesta = igualQueHoy ? { estado: 'rechazada', propuesta: {}, falta: null } : { estado: debe || Object.keys(propuesta).length ? 'autorizada con condición' : 'autorizada', propuesta, falta: debe };
  // Lo que pierde, queda abajo del mínimo o no es lo que más conviene se puede contestar, pero primero se ofrece pedir algo a cambio
  const luz = k.sim(k.valor).semaforo.color, r = sugerida(e, c, s), otra = r.estado === 'rechazada' || (Object.keys(r.propuesta).length > 0 && k.valor !== k.propuesta), alto = !igualQueHoy && k.valor !== k.propuesta && (luz === 'rojo' || luz === 'amarillo' || otra);
  if (alto) return [v.boton({ texto: 'Contestar', foco: 'contestar', aria: `Contestar con ${k.varios ? 'esto' : k.dice(k.valor)}`, alTocar: () => contesta(e, c, s, respuesta) }), v.boton({ texto: 'Qué pedirle a cambio', icono: 'cambio', tipo: 'fuerte', href: c.liga('cambio', id) })];
  return [v.boton({ texto: 'A cambio', icono: 'cambio', href: c.liga('cambio', id), aria: 'Ver qué pedir a cambio' }), v.boton({ texto: igualQueHoy ? 'Contestar que no' : k.varios ? 'Contestar con esto' : `Contestar con ${k.dice(k.valor)}`, icono: 'mensaje', tipo: 'fuerte', foco: 'contestar', alTocar: () => contesta(e, c, s, respuesta) })];
}

/** La salida que más deja, si no es lo que pide. Lleva a «A cambio», donde se arma. */
function sugerencia(k) {
  if (k.d || k.esPlazo || conExtras(k)) return null;
  const { e, c, s } = k, r = sugerida(e, c, s), no = r.estado === 'rechazada';
  if (!no && !Object.keys(r.propuesta).length) return null;
  const n = no ? null : simula(k.base, s, r.propuesta).cambio_mes, t = no ? null : Math.round(n) === 0 ? `quedas igual que ${queAntes(k)}` : n < 0 ? `dejas de ganar ${monto(-n)} al mes` : `ganas ${monto(n)} más al mes`;
  return puntos([{ nombre: no ? 'Te conviene decirle que no' : n < -0.5 ? 'Lo que menos te cuesta' : 'Lo que más te conviene', texto: no ? r.porque : `${enCorto(e, s, { ...r, falta: null })} ${k.promete ? `Si cumple, ${t}` : mayuscula(t)}.`, tono: 'azul', icono: 'cambio', href: c.liga('cambio', s.id) }]);
}

// ================================================================== la cascada de una pieza

/** Del precio de lista a lo que te deja una pieza. La franja gris es el costo: lo que queda a su derecha es tuyo. El contorno punteado, lo de hoy. */
function cascada(k, x) {
  const { r, u } = k, q = k.sim(x).renglones[k.i], luz = TONO[k.sim(x).semaforo.color], z = q.cascada, h = r.hoy.cascada, peor = k.sim(k.max).renglones[k.i].cascada, C = z.costo, paga = k.tarde && k.alPagar(x);
  const alto = Math.max(z.lista, z.precio, h.precio), bajo = Math.min(C, peor.neto, z.neto, ...(k.tarde ? [C + k.alPagar(k.max), C + paga] : [])) - (alto - C) * 0.09, X = (n) => ((n - bajo) / (alto - bajo)) * 100, abajo = q.abajo_del_minimo, P = (n) => k.pieza(n, z);
  let va = z.lista;
  const filas = z.renglones.filter((y) => y.nivel !== 'resta' || ['descuento', 'costo'].includes(y.clave) || y.valor || h.renglones.find((w) => w.clave === y.clave).valor).map((y) => { const de = va; if (y.nivel === 'resta') va = redondea(va + y.valor, 4); return { ...y, de, a: y.nivel === 'resta' ? va : y.valor }; });
  const deja = k.no || (k.fue && x !== k.original) ? (z.contribucion < 0 ? 'Habrías perdido en' : 'Te habría dejado') : k.fue ? (z.contribucion < 0 ? 'Perdiste en' : 'Te dejó') : z.contribucion < 0 ? 'Pierdes en' : 'Te deja', deMas = k.extras.alcance === 'adicional' ? ' adicional' : '';
  const deHoy = k.extras.alcance === 'adicional' ? `${losDemas(u)}, ${P(h.contribucion)}` : h.contribucion < 0 ? `${k.no ? 'Ese día perdías' : yaPaso(k) ? 'Antes perdías' : 'Hoy pierdes'} ${P(-h.contribucion)}` : `${k.no ? (k.ahora && k.pieza(k.ahora.contribucion_hoy) === k.pieza(h.contribucion) ? 'Te sigue dejando' : 'Ese día te dejaba') : yaPaso(k) ? 'Antes te dejaba' : k.temporada ? `Con ${k.hoy ? k.dice(k.hoy) : 'el precio de lista'},` : 'Hoy te deja'} ${P(h.contribucion)}`;
  const angosto = !k.c.compu && matchMedia('(max-width: 359px)').matches;
  const nombres = { lista: k.nueva && k.ahora?.hoy.lista !== r.lista ? 'Lista de ese día' : 'Precio de lista', descuento: z.descuento < 0 ? 'Paga arriba de la lista' : angosto ? 'Descuento' : `Descuento de ${porciento(z.descuento_pct)}`, facturado: angosto ? 'Le cobras' : 'Precio al cliente', bonificacion: 'Bonificación', notas: 'Notas de crédito', flete: 'Flete', credito: q.plazo ? `Crédito de ${numero(q.plazo)} días` : 'Paga de contado', neto: 'Lo que recibes', costo: 'Tu costo', contribucion: `${deja} cada ${u}${deMas}` };
  const trazo = (clave, m, n, tono) => crea(`span.${clave}`, { datos: { tono, corto: Math.abs(X(n) - X(m)) < 3 ? '' : null }, estilo: { left: `${Math.min(X(m), X(n))}%`, width: `${Math.max(0.7, Math.abs(X(n) - X(m)))}%` } });
  const conMinimo = new Set(['lista', 'descuento', 'facturado']), fila = (y, j) => {
    const fin = y.clave === 'contribucion', sig = filas[j + 1];
    const dentro = fin ? [trazo('p-cu-fantasma', C, redondea(C + h.contribucion, 4)), trazo('p-cu-tramo', C, z.neto, luz)]
      : y.clave === 'costo' ? [trazo('p-cu-tramo', bajo, C, 'gris')] : y.nivel === 'resta' ? [y.valor !== 0 && trazo('p-cu-tramo', y.de, y.a, 'naranja')] : [trazo('p-cu-tramo', C, y.a, y.a < C || (y.clave === 'facturado' && abajo) ? 'mal' : y.clave === 'neto' ? 'bien' : 'azul')];
    return crea('div', { datos: { fin: fin ? '' : null, total: y.nivel === 'resta' ? null : '' } }, crea('dt', null, nombres[y.clave], fin && crea('small', null, deHoy)),
      crea('dd.p-cu-pista', { 'aria-hidden': 'true' }, crea('span.p-cu-costo', { estilo: { width: `${X(C)}%` } }), r.minimo !== null && conMinimo.has(y.clave) && crea('span.p-cu-minimo', { estilo: { left: `${X(r.minimo)}%` } }), dentro, sig && y.clave !== 'costo' && !['neto'].includes(y.clave) && crea('span.p-cu-hilo', { estilo: { left: `${X(y.a)}%` } })),
      crea('dd.p-cu-valor', { datos: { tono: fin ? luz : null } }, P(fin ? z.contribucion : y.valor)));
  };
  // Con los días en que de verdad paga. Se ve junto a lo acordado, con la misma escala
  const suAtraso = k.tarde && crea('div', { datos: { tarde: '' } }, crea('dt', null, `Si paga a ${numero(k.tarde.dias)} días`, crea('small', null, `${k.no ? 'Ese día te dejaba' : yaPaso(k) ? 'Antes te dejaba' : k.temporada ? 'Con lo que ya tiene te deja' : 'Hoy te deja'} ${P(k.tarde.deja_hoy)}`)),
    crea('dd.p-cu-pista', { 'aria-hidden': 'true' }, crea('span.p-cu-costo', { estilo: { width: `${X(C)}%` } }), trazo('p-cu-fantasma', C, redondea(C + k.tarde.deja_hoy, 4)), paga !== 0 && trazo('p-cu-tramo', C, redondea(C + paga, 4), paga < 0 ? 'mal' : luz)), crea('dd.p-cu-valor', { datos: { tono: paga < 0 ? 'mal' : luz } }, P(paga)));
  return [crea('p.p-cu-empieza', null, crea('i', { 'aria-hidden': 'true' }), crea('span', null, `Las barras empiezan en tu costo, ${P(C)}. Lo que queda a la derecha es tuyo.`)), crea('dl.p-cu-cascada', null, r.minimo !== null && crea('div', { datos: { regla: '' } }, crea('dt', null, crea('span.v-lector', null, 'Precio mínimo')), crea('dd.p-cu-pista', null, crea('span.p-cu-letrero', { datos: { tono: abajo ? 'mal' : null }, estilo: { left: `${X(r.minimo)}%` } }, `Mínimo ${P(r.minimo)}`)), crea('dd.p-cu-valor')), filas.map(fila), suAtraso),
    suAtraso && nota(k.tarde.plazo ? `Tiene ${numero(k.tarde.plazo)} días para pagar y en promedio paga a los ${numero(k.tarde.dias)}. Las demás cifras van con los ${numero(k.tarde.plazo)} acordados.` : `Quedó de pagar de contado y en promedio paga a los ${numero(k.tarde.dias)} días. Las demás cifras van con el pago de contado.`)];
}

// ================================================================== cuánto se mueve la venta con el precio

const T_ELASTICA = 'Cuánto se mueve la venta con el precio';
/** Corto y al final. Mide a toda la familia junta y no dice qué va a hacer este cliente: de él se sabe cuánto suelen cumplir los demás. Los datos completos están en la ficha de la familia. */
function laElasticidad(k, aplicada) {
  const m = una(k.base, `elastica-${k.r.producto.id}`, () => elasticidadDe(k.base, { producto: k.r.producto.id })), V = (n) => porciento(Math.abs(n)); if (m.valor === null) return null;
  const suelen = !k.d && k.a.casos?.suelen?.volumen, { r } = k;
  // De este cliente se sabe lo que compra, lo que promete y cuánto suelen cumplir los demás
  const dibujo = suelen && g.barrasOrdenadas({ titulo: `Lo que compraría ${k.quien} al mes`, sub: mayuscula(enPlural(k.u)), ordena: false, formato: numero, filas: [{ nombre: r.hoy.temporada ? 'El año pasado' : 'Compra hoy', valor: r.hoy.volumen, tono: 'gris' }, { nombre: 'Como suelen cumplir', valor: suelen, tono: 'azul' }, { nombre: 'Lo que promete', valor: r.pide.volumen, tono: 'claro' }] });
  return v.panel({ titulo: T_ELASTICA, sub: m.nivel === 'familia' ? m.nombre : `${m.nombre}, con lo que ha pasado en las demás familias de su línea` },
    crea('div.p-cu-elastica', { datos: { con: dibujo ? 'dibujo' : null } }, dibujo && crea('div', null, dibujo, crea('p.p-cu-suelen', null, comoCumplen(k.base).texto)),
      crea('div', null, crea('p', null, 'En toda la familia, cuando el precio baja 1% se vende ', b(`${V(m.valor)} más`), '.'), aplicada, nota(`Esa medida se llama elasticidad y puede ir de ${V(m.a)} a ${V(m.de)}. No dice qué va a hacer un solo cliente.`), v.enlace({ texto: 'Ver los datos de donde sale', href: k.c.liga('familia', m.familia), punta: true }))));
}
/** La misma medida, con el precio que está puesto. */
function porElPrecio(k, x) {
  if (k.esPlazo || k.varios || k.extras.alcance === 'adicional') return null;
  const p = porElPuroPrecio(k.base, k.s, k.prop(x)), { r } = k; if (!p) return crea('p', null, 'Mueve el descuento para ver cuánto más vendería la familia.');
  const mas = cambioDeVolumen(p.elasticidad.valor, p.baja_pct), baja = porciento(-p.baja_pct);
  const cuenta = { titulo: 'Lo que vendería la familia', renglones: [{ concepto: 'Baja el precio', detalle: `de ${pesos(r.hoy.precio)} a ${pesos(k.sim(x).renglones[k.i].precio)}`, valor: p.baja_pct, unidad: 'porcentaje' }, { concepto: 'Por cada 1% que baja el precio, la venta sube', detalle: p.elasticidad.nombre, valor: Math.abs(p.elasticidad.valor), unidad: 'porcentaje' }],
    total: { concepto: `Con ${baja} menos de precio, la venta sube`, valor: mas, unidad: 'porcentaje' } };
  return [crea('p', null, `Con un precio ${baja} más bajo, la familia vendería ${porciento(mas)} más. `, v.verCuenta({ ...enCuenta(cuenta, k.c, { nota: `El efecto se compone punto por punto, por eso no es una multiplicación directa de ${numero(-p.baja_pct)} × ${numero(Math.abs(p.elasticidad.valor))}.${p.baja_pct < p.elasticidad.baja_mas ? ` Lo más que has bajado la lista en esta familia es ${porciento(-p.elasticidad.baja_mas)}: más allá, es una estimación.` : ''}` }), enLinea: true }))];
}

// ================================================================== ¿y si le subes el precio?

/** Solo en lo que ya se contestó. No dice si conviene: un cliente solo no se comporta como su familia. Dice cuánto aguantas perder, cuánto se le ha subido ya y si hay que esperar. */
function siSube(k) {
  const { base, c, s, r, u } = k, de = { cliente: s.cliente, producto: r.producto.id }, hoy = k.ahora, m = elasticidadDe(base, { producto: r.producto.id }), va = una(base, `alza-${m.familia}`, () => comoVaElAlza(base, m.familia)), abajo = crea('div.p-cu-alza');
  const tope = Math.ceil(Math.max(9, siSuboElPrecio(base, { ...de, alza_pct: 10 }).puede_perder_pct ?? 0) * 1.05 / 5) * 5, y = hoy.ya_subio;
  const pinta = (x) => {
    c.mem.alza = x;
    if (!x) return v.pinta(abajo, crea('p', null, 'Mueve el porcentaje para ver cuánto volumen aguantas perder.'));
    const q = siSuboElPrecio(base, { ...de, alza_pct: x }), queda = `Quedaría en ${pesos(q.precio_nuevo)} por ${u}.`;
    if (q.puede_perder_pct === null || !q.volumen_hoy) return v.pinta(abajo, crea('p', null, queda, ' ', q.puede_perder_pct === null ? q.texto : 'En los últimos seis meses no te ha comprado, así que no hay volumen que perder.'));
    const f = q.puede_perder_pct / tope, n = q.puede_perder_volumen;
    return v.pinta(abajo, crea('p', null, queda, ' Aguantas que compre hasta ', b(`${porciento(q.puede_perder_pct)} menos`), n >= 1 ? `, ${piezas(n, u)} al mes, sin ganar menos que hoy.` : ' sin ganar menos que hoy.', ` Si sigue comprando ${numero(q.volumen_hoy)}, ganas ${monto(q.gana_mes_si_no_pierde)} más al mes. Si se va, pierdes ${monto(q.deja_hoy_mes)}.`),
      crea('div.p-cu-figura', null, crea('h3', null, 'Lo que bajaría su compra, en % de lo que compra hoy'), via({ dice: `Aguantas perder ${porciento(q.puede_perder_pct)} de lo que compra`, zonas: [{ de: 0, a: f, tono: 'verde' }, { de: f, a: 1, tono: 'rojo' }], marcas: [{ f, nombre: 'Aguantas perder', cifra: porciento(q.puede_perder_pct), lado: 'abajo' }, ...orillas(tope)] })),
      verCuenta(q.cuenta, c), x > m.sube_mas && nota(`Nunca has subido tanto la lista en esta familia: lo más ha sido ${porciento(m.sube_mas)}.`));
  };
  const x0 = c.mem.alza ?? 3; pinta(x0);
  const antes = y && (Math.abs(y.pct) < 0.5 ? `Paga lo mismo que ${cuandoEra(k, y)}.` : `${mayuscula(cuandoEra(k, y))} pagaba ${pesos(y.de)}: ${y.pct > 0 ? 'ya se le subió' : 'su precio ha bajado'} ${porciento(Math.abs(y.pct))}.`), espera = va && va.alza_pct > 0 && va.meses < MESES_PARA_VER_EL_ALZA;
  return v.panel({ titulo: '¿Y si le subes el precio?', sub: `Hoy paga ${pesos(hoy.precio_hoy)} por ${u}, sin IVA. ${antes ?? ''}` },
    espera && v.consejo({ dentro: true, tono: 'cuidado', titulo: `Espera: esta familia subió ${porciento(va.alza_pct)} en ${elMes(c, va.desde)}.`, texto: 'Falta ver cuánto volumen se fue antes de volverle a subir.' }),
    v.deslizador({ nombre: 'Le subes', valor: x0, min: 0, max: 10, paso: 0.5, formato: porciento, alMover: pinta }), abajo);
}
/** Cuándo fue la primera compra con la que se compara su precio: hace un año o el mes en que empezó. */
const cuandoEra = (k, y) => (k.base.mesHoy - y.desde >= 12 ? 'hace un año' : `en ${elMes(k.c, y.desde)}`);

// ================================================================== la cuenta de un volumen

/** La cuenta completa de un volumen: lo que dejan las piezas de cada precio, menos lo que deja hoy. Son los mismos renglones de simula(), juntos.
    sin_pagar: con la bonificación al cumplir, quien no llega a lo prometido se queda con su precio de siempre. */
function completa(k, x, volumen, sin_pagar) {
  const y = k.varios ? k.sim(x) : simula(k.base, k.s, { ...k.prop(x), volumen, ...(sin_pagar && { alcance: 'todo', descuento_pct: k.hoy }) }), { total } = y.cuenta_del_cambio;
  return { titulo: `Lo que ${k.fue ? 'habría cambiado' : 'cambia'} al mes${k.varios ? '' : `, con ${piezas(volumen, k.u)}`}`, renglones: [...y.cuenta.renglones, { ...y.cuenta_del_cambio.renglones[1], concepto: `menos lo que ${k.d ? 'dejaba antes' : k.temporada ? 'deja con lo del año pasado' : 'deja hoy'}` }], total: k.fue ? { ...total, concepto: total.valor < 0 ? 'Habrías dejado de ganar al mes' : 'Habrías ganado más al mes' } : total, suma: true };
}

// ================================================================== estilos

const CSS = `
.p-cu-frase { position: relative; } .p-cu-frase .v-frase { padding-bottom: 4px; } .p-cu-prueba { position: absolute; inset: 0 0 auto; visibility: hidden; } .p-cu-prueba > * + * { margin-top: 0 !important; }
.p-cu-aviso { display: block; margin-bottom: 6px; }
.p-cu-quien { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-bottom: 7px; }
.p-cu-pastilla { display: inline-flex !important; align-items: center; gap: 7px; min-width: 0; min-height: 34px; padding: 0 12px 0 13px !important; border-radius: 17px; background: #fff !important; box-shadow: var(--s-panel); color: var(--azul) !important; font-size: var(--t2) !important; font-weight: 600 !important; text-align: left; }
.p-cu-pastilla { position: relative; } .p-cu-pastilla::after { content: ''; position: absolute; inset: -6px 0; } .p-cu-pastilla > span { min-width: 0; line-height: 1.25; padding-block: 5px; } .p-cu-pastilla .v-sim { flex: none; } .p-cu-pastilla .v-sim { width: 12px; height: 12px; rotate: 90deg; }
.p-cu-abajo { margin-bottom: 14px; }
.p-cu-corte { margin-top: 14px !important; border-top: 1px solid var(--raya); padding-top: 14px; }
.p-cu-condicion { display: flex; align-items: center; gap: 8px; margin-top: 10px !important; padding: 7px 12px !important; border-radius: 12px; background: var(--azul-fondo); font-size: var(--t2); } .p-cu-condicion > span { flex: 1; } .p-cu-condicion > .v-sim { color: var(--azul); } .p-cu-condicion[data-tono=cuidado] { background: var(--ambar-fondo); } .p-cu-condicion[data-tono=cuidado] > .v-sim { color: var(--ambar); }

.p-cu-desliza { gap: 1px 12px !important; } .p-cu-desliza > span:first-child { font-size: 14.2px; line-height: 1.3; } .p-cu-desliza output { align-self: end; min-width: 2.9em; text-align: right; line-height: 1.2; }
.p-cu-suyo { grid-column: 1 / -1; } .p-cu-suyo:empty { display: none; } .p-cu-suyo > .p-cu-condicion { flex-wrap: wrap; gap: 0 8px; } .p-cu-suyo > .p-cu-condicion > span { flex: 1 1 225px; } @media (max-width: 699px) { .p-cu-suyo .v-enlace { margin-left: 28px; } } .p-cu-suelen { margin-top: 12px !important; } .p-cu-elastica { display: grid; gap: 14px; } @media (min-width: 900px) { .p-cu-elastica[data-con=dibujo] { grid-template-columns: 1fr 1fr; gap: 9px 48px; align-items: start; } }
.p-cu-debajo { grid-column: 1 / -1; display: flex; flex-wrap: wrap; justify-content: space-between; gap: 0 12px; font-size: var(--t2); color: var(--sec); font-variant-numeric: tabular-nums; }
.p-cu-via { grid-column: 1 / -1; position: relative; } .p-cu-via > input { z-index: 3; } .p-cu-via[data-arriba] { padding-top: 21px; } .p-cu-via[data-abajo] { padding-bottom: 32px; }
.p-cu-via[data-quieta] { --m: 6px; height: 34px; box-sizing: content-box; } .p-cu-via { --m: 14px; }
.p-cu-zonas { position: absolute; left: 0; right: 0; top: 12px; height: 10px; } .p-cu-via[data-arriba] > .p-cu-zonas { top: 33px; }
.p-cu-zonas > span:not(.p-cu-banda, .p-cu-punto) { position: absolute; top: 0; bottom: 0; left: calc(var(--m) + (100% - 2 * var(--m)) * var(--de) + 1px); right: calc(100% - var(--m) - (100% - 2 * var(--m)) * var(--a) + 1px); background: #DCE7F3; }
.p-cu-zonas > span[data-primera] { left: 0 !important; border-radius: 5px 0 0 5px; } .p-cu-zonas > span[data-ultima] { right: 0 !important; border-radius: 0 5px 5px 0; } .p-cu-zonas > span[data-primera][data-ultima] { border-radius: 5px; }
.p-cu-zonas > [data-tono=verde] { background: #A5DCB5 !important; } .p-cu-zonas > [data-tono=amarillo] { background: #F6D296 !important; } .p-cu-zonas > [data-tono=rojo] { background: #F0B5AF !important; }
.p-cu-zonas > i { position: absolute; left: calc(var(--m) + (100% - 2 * var(--m)) * var(--f) - 1px); width: 2px; height: 15px; border-radius: 1px; background: var(--tinta); } .p-cu-zonas > i[data-lado=arriba] { bottom: 0; } .p-cu-zonas > i[data-lado=abajo] { top: 0; }
.p-cu-banda { position: absolute; top: -4px; bottom: -4px; left: calc(var(--m) + (100% - 2 * var(--m)) * var(--de)); right: calc(100% - var(--m) - (100% - 2 * var(--m)) * var(--a)); min-width: 6px; border-radius: 9px; background: rgb(10 95 180 / .26); box-shadow: inset 0 0 0 1.5px rgb(10 95 180 / .5); }
.p-cu-punto { position: absolute; z-index: 1; top: -3px; left: calc(var(--m) + (100% - 2 * var(--m)) * var(--f) - 8px); width: 16px; height: 16px; border-radius: 50%; background: var(--azul); border: 2.5px solid #fff; box-shadow: 0 1px 3px rgb(16 62 112 / .4); }
.p-cu-desliza input::-webkit-slider-runnable-track { background: none !important; } .p-cu-desliza input::-moz-range-track { background: none !important; }
.p-cu-desliza input::-webkit-slider-thumb { background: radial-gradient(circle, var(--t) 0 6.5px, #fff 7.2px) !important; } .p-cu-desliza input::-moz-range-thumb { background: radial-gradient(circle, var(--t) 0 6.5px, #fff 7.2px) !important; }
.p-cu-marca { position: absolute; z-index: 2; white-space: nowrap; font-size: var(--t1) !important; line-height: 1.25; text-align: center; color: var(--sec); font-variant-numeric: tabular-nums; } .p-cu-marca b { font-weight: 600; font-size: var(--t2); color: var(--tinta); }
.p-cu-marca[data-lado=arriba] { top: 0; } button.p-cu-marca[data-lado=arriba] { top: -8px; padding: 8px 5px 6px !important; } .p-cu-marca[data-lado=abajo] { bottom: 0; } .p-cu-marca[data-lado=abajo] :is(span, b) { display: block; }
.p-cu-marca[data-tono=escala] b { font-weight: 400; font-size: var(--t1); color: var(--ter); } button.p-cu-marca::after { content: ''; position: absolute; inset: -9px -6px -2px; } button.p-cu-marca b { color: var(--azul); }

.p-cu-titulo h2 { font-size: 16.5px; font-weight: 700; letter-spacing: -.02em; line-height: 1.25; } .p-cu-titulo p { font-size: var(--t2); color: var(--sec); margin-top: 1px; }
.p-cu-casos { container: casos / inline-size; margin-top: 6px; }
.p-cu-casos li + li { border-top: 1px solid var(--raya); } .p-cu-casos li > button { display: grid; width: 100%; grid-template: 'n q m i' auto 'n b b b' auto / minmax(calc(var(--vol) * 1.1), auto) minmax(0, 1fr) auto 15px; align-items: center; gap: 4px 10px; min-height: 44px; padding: 6px 0 7px; text-align: left; font-variant-numeric: tabular-nums; }
.p-cu-volumen { grid-area: n; font-weight: 600; text-align: right; } .p-cu-nombre { grid-area: q; font-size: 14px; line-height: 1.25; } .p-cu-nombre small { margin-left: 6px; font-size: var(--t1); color: var(--sec); } .p-cu-cuanto { grid-area: m; font-weight: 600; text-align: right; } .p-cu-cuanto[data-tono=mal] { color: var(--rojo); } .p-cu-cuanto[data-tono=bien] { color: var(--verde-hondo); }
.p-cu-casos .v-sim { width: 15px; height: 15px; color: #8CA0B8; } .p-cu-casos button > .v-sim { grid-area: i; }
.p-cu-barra { grid-area: b; position: relative; height: 8px; border-radius: 4px; background: #EFF4F9; } .p-cu-barra::before { content: ''; position: absolute; z-index: 1; left: var(--cero); inset-block: -3px; width: 1.5px; background: #7E93AC; }
.p-cu-barra > span { position: absolute; top: 0; bottom: 0; } .p-cu-barra > [data-tono=mal] { background: var(--g-rojo); border-radius: 4px 0 0 4px; } .p-cu-barra > [data-tono=bien] { background: var(--g-verde); border-radius: 0 4px 4px 0; }
.p-cu-casos li[data-clave=igual] > * { background: var(--azul-fondo); border-radius: 10px; margin-inline: -8px; padding-inline: 8px; width: calc(100% + 16px); } .p-cu-casos li[data-clave=igual], .p-cu-casos li[data-clave=igual] + li { border-color: transparent; } .p-cu-casos li[data-clave=igual] .p-cu-barra { display: none; } li[data-clave=igual] small { display: block; margin: 1px 0 0; }
.p-cu-casos li > p { display: flex; align-items: center; gap: 8px; min-height: 40px; font-size: 14px; }
.p-cu-casos[data-solos] li > button { grid-template: 'q m i' auto 'b b b' auto / minmax(0, 1fr) auto 15px; }
@container casos (max-width: 300px) { .p-cu-casos li:not([data-clave=igual]) > button { grid-template-areas: 'n q m m' 'n b b i'; column-gap: 8px; } }
@container casos (min-width: 430px) { .p-cu-casos li > button { grid-template: 'n q b m i' auto / minmax(calc(var(--vol) * 1.1), auto) minmax(172px, auto) minmax(0, 1fr) 74px 15px !important; min-height: 37px; padding: 5px 0; } .p-cu-casos[data-solos] li > button { grid-template: 'q b m i' auto / 160px minmax(0, 1fr) 80px 15px !important; } .p-cu-barra { height: 12px; } .p-cu-barra::before { inset-block: -13px; } .p-cu-nombre { width: 172px; } li[data-clave=igual] .p-cu-nombre { width: auto; white-space: nowrap; } .p-cu-casos li[data-clave=igual] .p-cu-barra { display: block; visibility: hidden; } li[data-clave=igual] small { display: inline; margin-left: 6px; } .p-cu-casos li > p { min-height: 37px; } }
.p-cu-botones { display: grid; grid-template-columns: auto 1fr; gap: 8px; margin-top: 14px; } .p-cu-botones .v-boton { padding: 0 14px !important; } @media (max-width: 699px) { .p-cu-botones .v-boton { padding: 0 11px !important; gap: 7px; font-size: 15px; white-space: nowrap; } } @media (max-width: 374px) { .p-cu-botones .v-sim { display: none; } .p-cu-botones .v-boton { padding: 0 7px !important; font-size: 14px !important; } } .p-cu-botones .v-boton:only-child { grid-column: 1 / -1; }

.p-cu-cascada { display: grid; grid-template-columns: fit-content(42%) minmax(0, 1fr) auto; } .p-cu-cascada > div { display: contents; }
.p-cu-cascada :is(dt, dd) { min-height: 33px; display: flex; align-items: center; font-size: 13.5px; line-height: 1.2; } .p-cu-cascada dt { padding-right: 10px; } .p-cu-cascada .p-cu-valor { justify-content: flex-end; padding-left: 10px; font-weight: 600; font-variant-numeric: tabular-nums; } .p-cu-cascada [data-total] dt { font-weight: 600; } @media (min-width: 360px) { .p-cu-cascada > :not([data-fin]) dt { white-space: nowrap; } }
.p-cu-pista { position: relative; } .p-cu-pista > span:not(.p-cu-letrero) { position: absolute; } .p-cu-costo { left: 0; top: 0; bottom: 0; background: linear-gradient(90deg, rgb(226 234 243 / 0), #E2EAF3 65%); border-right: 1.5px solid #8CA5C1; }
.p-cu-tramo { top: 8px; bottom: 8px; border-radius: 0 4px 4px 0; background: var(--azul); } .p-cu-tramo[data-tono=naranja] { background: var(--g-naranja); border-radius: 4px 0 0 4px; } .p-cu-tramo[data-tono=gris] { background: linear-gradient(90deg, rgb(140 165 193 / .1), #8CA5C1 75%); border-radius: 0; } .p-cu-tramo[data-tono=mal] { background: var(--g-rojo); } .p-cu-tramo[data-tono=bien] { background: var(--g-verde); } .p-cu-tramo[data-tono=cuidado] { background: var(--g-ambar); } .p-cu-tramo[data-corto] { border-radius: 1px; }
.p-cu-hilo { top: calc(100% - 8px); height: 16px; width: 1px; background: #A9BBD0; } .p-cu-minimo { z-index: 1; top: 0; bottom: 0; width: 1.5px; background: repeating-linear-gradient(var(--tinta) 0 4px, transparent 4px 7px); }
.p-cu-letrero { position: absolute; bottom: 1px; translate: -50% 0; white-space: nowrap; font-size: var(--t1); font-weight: 600; } .p-cu-letrero[data-tono=mal] { color: var(--rojo); } .p-cu-cascada [data-regla] > * { min-height: 20px; }
.p-cu-cascada [data-fin] > * { min-height: 50px; border-top: 1px solid var(--raya); } .p-cu-cascada :is([data-fin], [data-tarde]) dt { padding-block: 8px; } .p-cu-cascada [data-fin] dt { flex-direction: column; align-items: flex-start; justify-content: center; font-size: var(--t3); } .p-cu-cascada [data-fin] small { font-weight: 400; font-size: var(--t2); color: var(--sec); } .p-cu-cascada [data-fin] .p-cu-valor { font-size: var(--t4); font-weight: 700; } .p-cu-valor[data-tono=bien] { color: var(--verde-hondo); } .p-cu-valor[data-tono=mal] { color: var(--rojo); } .p-cu-valor[data-tono=cuidado] { color: var(--ambar); } .p-cu-cascada [data-fin] .p-cu-tramo { top: 13px; bottom: 13px; } .p-cu-fantasma { top: 10px; bottom: 10px; border: 1.5px dashed #6FAE84; border-left: 0; border-radius: 0 5px 5px 0; background: #EFF9F2; }

.p-cu-empieza { display: flex; gap: 8px; font-size: var(--t2); line-height: 1.36; color: var(--sec); margin-bottom: 10px !important; } .p-cu-empieza i { flex: none; width: 12px; margin-top: 2px; height: 14px; background: linear-gradient(90deg, rgb(226 234 243 / .2), #C9D7E6); border-right: 2px solid #7E98B5; }
.p-cu-cascada [data-tarde] > * { min-height: 46px; border-top: 1px solid var(--raya); } .p-cu-cascada [data-tarde] dt { flex-direction: column; align-items: flex-start; justify-content: center; white-space: normal; } .p-cu-cascada [data-tarde] small { font-size: var(--t2); color: var(--sec); } .p-cu-cascada [data-tarde] .p-cu-tramo { top: 14px; bottom: 14px; } .p-cu-cascada [data-tarde] .p-cu-fantasma { top: 11px; bottom: 11px; }
.p-cu-figura { margin: 14px 0; } .p-cu-figura h3 { font-size: var(--t2); font-weight: 600; margin-bottom: 8px; }
.p-cu-alza { margin-top: 6px; } .p-cu-veredicto { display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: 2px 12px; color: var(--sec); font-size: var(--t2); } .p-cu-veredicto .v-motivo { font-size: var(--t4); } .p-cu-veredicto .v-sim { width: 18px; height: 18px; margin-top: 3px; } .p-cu-ligas { display: flex; flex-wrap: wrap; gap: 2px 18px; margin-top: 6px; }
@media (hover: hover) { .p-cu-casos li > button:hover .p-cu-nombre, button.p-cu-marca:hover span { color: var(--azul); } .p-cu-pastilla:hover { box-shadow: var(--s-alta); } }
`;
function estilos() { if (!document.getElementById('estilos-precios-cuenta')) document.head.append(crea('style', { id: 'estilos-precios-cuenta' }, CSS)); }
