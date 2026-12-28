// Los datos que vienen en la página y lo que la persona anota en ella.
//
// Cada solicitud es un renglón de DATOS.md. Contestarla, pedir la firma o regresar un precio cambia ese renglón, y el renglón cambiado es lo que se guarda.
// Se guarda en este navegador, con el nombre de la empresa. Si la persona borra su historial se pierde, así que «Guardar una copia» lo pone en un archivo:
// va en datos/capturas.json, arma.mjs lo mete en la página siguiente y aquí se junta con lo del navegador. De cada solicitud vale lo último que se tocó.
//
// Además de lo que pide DATOS.md, un renglón guardado lleva:
//   tocada     cuándo se cambió por última vez
//   anotado    [{ id, fecha, clase, dice, datos, antes }]: lo que se le ha hecho desde la app. `antes` es el renglón como estaba, para poder quitarlo
//   quitada    se borró de la app. También va en la copia que se guarda, para que una vieja no la reviva
import { bandeja, decide, mesDeFecha, prepara, diaDeFecha } from '../motor/logica.js';
import { claveQueSigue, conCapturas, contestaFila, decididoDe, deVendedor, entradasDe, fechaDeMes, loUltimo } from '../herramientas/entradas.js';
import { creaReloj, fechaDeHoy } from './reloj.js';

const D = JSON.parse(document.getElementById('datos').textContent), T = D.tablas;
export const empresa = T.empresa ?? 'Mi empresa';
export const usuario = T.usuario ?? null;
export const plantillas = D.plantillas;
/** La versión que arma `arma.mjs --sin-costos`: no trae costos, mínimos ni lo que deja una venta. */
export const sinCostos = T.parametros?.sin_costos === true;
/** Solo la empresa inventada del ejemplo lleva la fecha detenida. */
export const inventada = T.inventada === true;
export const hoy = () => (inventada && T.hoy) || fechaDeHoy();
// La versión para vendedores guarda aparte: en la computadora de quien dirige se pueden abrir las dos sin que se mezclen
const LLAVE = `${sinCostos ? 'precios-vendedor' : 'precios'}:${empresa}`, FIRMA = 'que firme la dirección general', ACEPTA = 'que acepte';

// ---------------------------------------------------------------- guardar
const sirve = (l) => Array.isArray(l) && l.every((x) => x && typeof x === 'object' && x.id !== undefined && x.id !== null);
const delNavegador = () => { try { const l = JSON.parse(localStorage.getItem(LLAVE) ?? '[]'); return sirve(l) ? l : []; } catch { return []; } };
const junta = (a, b) => loUltimo([...a, ...b]);        // si se tocaron a la misma hora, queda la de b
let capturas = junta(D.capturas ?? [], delNavegador()), hecho = null, guardado = true;
function pon(l) { capturas = l; hecho = null; try { localStorage.setItem(LLAVE, JSON.stringify(l)); guardado = true; } catch { guardado = false; } return guardado; }
/** Cambia lo anotado y devuelve cómo deshacerlo. Solo regresa las solicitudes que cambió, y lo que se anotó mientras tanto en otra pestaña se queda, también si fue en la misma solicitud: entonces da falso. */
function cambiaCon(l) {
  const por = (v) => new Map(v.map((s) => [String(s.id), s])), antes = por(capturas), puso = new Map([...por(l)].filter(([k, s]) => antes.get(k) !== s)); pon(l);
  return () => { const ahora_ = por(capturas), suyas = [...puso].filter(([k, s]) => ahora_.get(k)?.tocada === s.tocada).map(([k]) => k), van = new Set(suyas); pon(capturas.flatMap((s) => (van.has(String(s.id)) ? antes.get(String(s.id)) ?? [] : [s]))); return suyas.length === puso.size; };
}
/** Falso si el navegador no dejó guardar lo último. */
export const seGuardo = () => guardado;
/** Si la app está abierta en dos pestañas, la otra se entera de lo que se anota aquí. */
export const alCambiarAfuera = (fn) => addEventListener('storage', (ev) => { if (ev.key !== LLAVE) return; capturas = junta(D.capturas ?? [], delNavegador()); hecho = null; fn(); });

let cuenta = 0;
const ahora = () => new Date().toISOString(), claveNueva = () => `n${Date.now().toString(36)}${(cuenta += 1).toString(36)}`, sinMarcas = ({ tocada, anotado, ...f }) => f;
const viva = (id) => capturas.find((s) => String(s.id) === String(id) && !s.quitada), original = (id) => (T.solicitudes ?? []).find((s) => String(s.id) === String(id));
export const filaDe = (id) => viva(id) ?? original(id) ?? null;
/** Cambia una o varias solicitudes a la vez, como una sola cosa anotada. cambia(fila) regresa el renglón nuevo. Devuelve { id, deshacer }. */
function apunta(ids, { clase, dice, datos }, cambia) {
  const id = claveNueva(), fecha = hoy(), t = ahora();
  const filas = ids.map((k) => { const f = viva(k) ?? original(k) ?? { id: k }, antes = viva(k) || !original(k) ? sinMarcas(f) : null; return { ...cambia(sinMarcas(f)), id: f.id, tocada: t, anotado: [...(f.anotado ?? []), { id, fecha, clase, dice, datos, antes }] }; });
  return { id, deshacer: cambiaCon(junta(capturas, filas)) };
}
/** Quita algo anotado y lo que se le hizo después a la misma solicitud. Con «borra-» y su clave, borra una solicitud completa. Devuelve cómo regresarlo. */
export function quita(id) {
  const t = ahora();
  return cambiaCon(capturas.map((s) => {
    if (id === `borra-${s.id}`) return { id: s.id, quitada: true, tocada: t };
    // Lo que ya venía decidido en los datos de la persona no se anotó aquí, pero también se puede cambiar
    if (id === `dato-${s.id}`) return { ...s, tocada: t, renegociada: undefined, espera_dato: undefined };
    const i = (s.anotado ?? []).findIndex((x) => x.id === id); if (i < 0) return s;
    const { antes } = s.anotado[i], quedan = s.anotado.slice(0, i); if (antes && Object.keys(antes).length > 1) return { ...antes, tocada: t, ...(quedan.length && { anotado: quedan }) };
    // Sin un antes, lo primero que se le hizo fue a una solicitud que venía en los datos: queda como venía. Solo se borra la que nació en la app
    return !antes && original(s.id) ? { ...original(s.id), tocada: t } : { id: s.id, quitada: true, tocada: t };
  }).concat(id.startsWith('dato-') && !viva(id.slice(5)) && original(id.slice(5)) ? [{ ...original(id.slice(5)), tocada: t, renegociada: undefined, espera_dato: undefined }] : []));
}

// ---------------------------------------------------------------- lo que se puede anotar
const mesQueSigue = () => fechaDeMes(mesDeFecha(hoy()) + 1);
/** Quita de lo que falta una de sus partes. Si ya no falta nada, el descuento empieza el mes que sigue. */
const yaPaso = (d, parte) => { const queda = String(d.falta ?? '').split(/ y (?=que )/).filter((x) => !parte(x)).join(' y ') || null; return { ...d, falta: queda, ...(!queda && { desde: mesQueSigue() }) }; };
const HACE = {
  /** Contestar una o varias. La decisión llega como la arma la pantalla; aquí se vuelve a pasar por decide() para congelar el precio y el volumen de hoy. */
  respuesta(datos) {
    const { base } = estado(), de = new Map(datos.respuestas.map((r) => [String(r.solicitud), r.decision]));
    return [[...de.keys()], (f) => {
      const d = de.get(String(f.id)), s = base.solicitudes.find((x) => x.id === String(f.id)), quien = sinCostos ? base.vendedores.get(s.vendedor)?.nombre ?? null : usuario;
      const { espera_dato, no_acepto, firmada, aceptada, para_vendedor: suyo, ...resto } = f, lista = { ...resto, ...(suyo?.ofrece && { para_vendedor: { ofrece: suyo.ofrece } }) }, nueva = contestaFila(base, lista, decide(base, s, { estado: d.estado, propuesta: d.propuesta ?? {}, falta: [d.propone && ACEPTA, d.falta].filter(Boolean).join(' y ') || null, condicion: d.condicion ?? '', persona: quien }), hoy());
      return { ...nueva, decision: { ...nueva.decision, ...(d.propuesta && { propuesta: d.propuesta }), ...(d.escritos && { escritos: d.escritos }) } };
    }];
  },
  /** Le falta un dato para contestar: se queda esperando. */
  dato: ({ solicitud, que }) => [[solicitud], (f) => ({ ...f, espera_dato: { que, fecha: hoy() } })],
  /** Un descuento que ya terminó: pidió regresar el precio, se lo deja, se lo renueva unos meses (renueva) o le ofrece otro trato (desde_volumen y meses). El otro trato no empieza hasta que el cliente acepta. */
  renegocia: ({ solicitud, solicitudes = [solicitud], acepto, ...trato }) => [solicitudes, (f) => ({ ...f, renegociada: { ...trato, fecha: hoy(), ...(acepto !== undefined && { acepto: hoy() }) } })],
  /** Ya cambió el precio en su sistema. Las facturas del mes que sigue dicen si de veras regresó. */
  regreso: ({ solicitud }) => [[solicitud], (f) => ({ ...f, renegociada: { ...f.renegociada, accion: 'regresa', cambiado: hoy() } })],
  /** Lo que contestó el cliente a una contrapropuesta, o al otro trato que se le ofreció cuando su descuento ya había terminado (de: 'otro_trato'). Si no aceptó, la solicitud vuelve a esperar respuesta y se recuerda qué se le ofreció. */
  acepta: ({ solicitud, si, de }) => [[solicitud], (f) => { if (de === 'otro_trato') { const { renegociada, ...resto } = f; return si ? { ...f, renegociada: { ...renegociada, acepto: hoy() } } : { ...resto, no_quiso: { fecha: hoy() } }; } if (si) return { ...f, aceptada: hoy(), decision: yaPaso(f.decision, (x) => x === ACEPTA) }; const { decision, firmada, ...resto } = f; return { ...resto, no_acepto: { fecha: hoy(), condicion: decision.condicion, propuesta: decision.propuesta } }; }],
  firma: ({ solicitud }) => [[solicitud], (f) => ({ ...f, firmada: hoy(), decision: yaPaso(f.decision, (x) => x.includes(FIRMA)) })],
  /** Ya pasó lo que faltaba, como el pago. La firma se marca aparte. */
  empieza: ({ solicitud }) => [[solicitud], (f) => ({ ...f, decision: yaPaso(f.decision, (x) => !x.includes(FIRMA) && x !== ACEPTA) })],
  nueva: ({ solicitud, fila }) => [[solicitud], (f) => ({ ...f, fecha: hoy(), ...fila })],
  corrige: ({ solicitud, fila }) => [[solicitud], (f) => { const { renglones, en, linea, descuento_pct, promete_pesos_al_mes, plazo_pedido, para_vendedor, ...resto } = f; return { ...resto, ...fila }; }],
};
/** Anota algo y devuelve { id, deshacer }. */
export function anota({ clase, datos, dice }) { const [ids, cambia] = HACE[clase](datos); return apunta(ids, { clase, dice, datos: clase === 'respuesta' ? { respuestas: datos.respuestas.map(({ solicitud }) => ({ solicitud })) } : clase === 'nueva' || clase === 'corrige' ? { solicitud: datos.solicitud } : datos }, cambia); }
/** La clave de una solicitud nueva. Las de cada vendedor llevan otra, para que dos teléfonos no le pongan la misma a dos solicitudes distintas. */
export const claveDeNueva = () => (sinCostos ? `ven-${claveNueva()}` : claveQueSigue({ solicitudes: [...(T.solicitudes ?? []), ...capturas] }));
/** Si la solicitud se anotó en la app, y por eso se puede borrar completa. */
export const esDeLaApp = (id) => !original(id);

// ---------------------------------------------------------------- lo que reciben las pantallas
/** { base, entradas, reloj, dia, bandeja, decisiones, renegociadas, no_quiso, esperan, firmadas, aceptadas, capturas }. Se calcula una vez y se vuelve a hacer cuando algo cambia o cuando pasa la medianoche. */
export function estado() {
  const real = hoy(); if (hecho?.real === real) return hecho;
  const tablas = conCapturas(T, capturas), entradas = entradasDe(tablas, { hoy: real }), filas = new Map(tablas.solicitudes.map((s) => [String(s.id), s])), dia = entradas.hoy, enDia = (f) => (f >= real ? dia : Math.min(dia - 1, diaDeFecha(f)));
  // Las claves van como texto: así llegan también en la dirección de cada pantalla
  entradas.solicitudes = entradas.solicitudes.map((s) => { const id = String(s.id), { decision: d, no_acepto: no } = filas.get(id); return { ...s, id, ...(no && { no_acepto: { dia: enDia(no.fecha), condicion: no.condicion, propuesta: no.propuesta } }), decision: s.decision && { ...s.decision, ...(String(s.decision.falta ?? '').split(/ y (?=que )/).includes(ACEPTA) && { espera_respuesta: true }), ...(d.propuesta && { propuesta: d.propuesta }), ...(d.escritos && { escritos: d.escritos }), ...(d.otra_linea && { otra_linea: d.otra_linea }) } }; });
  // Una empresa sin familias mide por línea; y si tampoco tiene líneas, todo junto
  for (const p of entradas.productos) { p.familia ??= p.linea ?? 'todos'; if (!entradas.familias.some((x) => x.id === p.familia)) entradas.familias.push({ id: p.familia, nombre: entradas.lineas.find((x) => x.id === p.familia)?.nombre ?? 'Todos tus productos' }); }
  const base = prepara(entradas), { vendedor_pct, parte_del_vendedor } = entradas.parametros, de = (campo) => [...filas].filter(([, f]) => f[campo]), objeto = (l) => Object.fromEntries(l), sucesos = new Map();
  base.firma_aparte = tablas.firma_aparte !== false;                              // si quien usa la app también decide abajo del mínimo, no hay firma que pedir
  base.ganancia_al_vendedor = tablas.ganancia_al_vendedor === true;               // con lo que ganas y las piezas, un vendedor saca tu margen: solo si la persona lo pide
  for (const f of filas.values()) for (const x of f.anotado ?? []) if (!sucesos.has(x.id)) sucesos.set(x.id, { id: x.id, dia: enDia(x.fecha), clase: x.clase, dice: x.dice, datos: x.datos });
  const lista = [...sucesos.values()].sort((a, b) => (a.id < b.id ? -1 : 1)), ultimo = (id, clase) => lista.findLast((x) => x.clase === clase && (x.datos.solicitudes ?? [x.datos.solicitud]).map(String).includes(id));
  // Lo que ya venía decidido en los datos también se puede cambiar desde la pantalla, así que se enseña como algo anotado
  for (const [id, f] of filas) if ((f.renegociada?.accion && !ultimo(id, 'renegocia')) || (f.espera_dato && !ultimo(id, 'dato'))) lista.unshift({ id: `dato-${id}`, dia: enDia((f.renegociada ?? f.espera_dato).fecha), clase: f.renegociada ? 'renegocia' : 'dato', datos: f.renegociada ? { solicitud: id, ...f.renegociada } : { solicitud: id, que: f.espera_dato.que }, deLosDatos: true });
  hecho = {
    real, entradas, base, dia, regla_vendedor: { ...(vendedor_pct !== undefined && { vendedor_pct }), ...(parte_del_vendedor !== undefined && { parte_del_vendedor }) }, reloj: creaReloj({ hoy: dia, real }), bandeja: bandeja(base), capturas: lista,
    decisiones: objeto(base.solicitudes.filter((s) => s.decision).map((s) => [s.id, s.decision])),
    renegociadas: objeto(de('renegociada').map(([id, f]) => [id, decididoDe({ ...(f.renegociada === true ? {} : f.renegociada), fecha: f.renegociada.fecha ?? f.decision?.fecha ?? f.fecha }, enDia)])), no_quiso: objeto(de('no_quiso').map(([id, f]) => [id, { dia: enDia(f.no_quiso.fecha) }])),
    esperan: objeto(de('espera_dato').filter(([, f]) => !f.decision).map(([id, f]) => [id, { que: f.espera_dato.que, dia: enDia(f.espera_dato.fecha), captura: (ultimo(id, 'dato') ?? {}).id ?? `dato-${id}` }])),
    firmadas: objeto(de('firmada').map(([id, f]) => [id, enDia(f.firmada)])), aceptadas: objeto(de('aceptada').map(([id, f]) => [id, enDia(f.aceptada)])),
  };
  return hecho;
}

// ---------------------------------------------------------------- la copia
/** Lo que se guarda en el archivo: todo lo anotado y también lo que se borró, para que no regrese con una copia vieja. */
export const paraCopiar = () => ({ app: 'precios', empresa, ...(sinCostos && { de_vendedor: true }), hecho: ahora(), solicitudes: capturas });
export const nombreDeLaCopia = sinCostos ? 'capturas_vendedor.json' : 'capturas.json';
/** Cuántas solicitudes hay por guardar, contando las que se borraron. */
export const cuantas = () => capturas.length;
export const borradas = () => capturas.filter((s) => s.quitada).length;
/** Junta una copia con lo de este navegador. Regresa { cuantas, deshacer }, o truena si el archivo no es una copia de esta app. */
export function trae(texto) {
  const x = JSON.parse(texto); let l = Array.isArray(x) ? x : x.solicitudes;
  if (!sirve(l) || (x.app && x.app !== 'precios')) throw new Error('Ese archivo no es una copia de esta app.');
  if (x.empresa && x.empresa !== empresa) throw new Error(`Esa copia es de ${x.empresa}.`);
  if (x.de_vendedor && !sinCostos) l = l.map((s) => deVendedor(s, filaDe(s.id))).filter(Boolean);
  const antes = new Map(capturas.map((s) => [String(s.id), s])), nuevas = l.filter((s) => { const y = antes.get(String(s.id)); return !y || (s.tocada ?? '') > (y.tocada ?? ''); }); return { cuantas: nuevas.length, deshacer: cambiaCon(junta(l, capturas)) };
}
