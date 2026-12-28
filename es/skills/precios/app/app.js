// La app: qué pantalla toca, lo que recibe cada una y lo que va al pie. Todo pasa en este archivo y en este navegador; nada se manda.
//
// Una pantalla es una función (e, c) que regresa lo que se pinta. `e` trae los datos y las cuentas (datos.js, estado()). `c` trae lo demás:
//   liga, ve       la dirección de otra pantalla, y cómo ir a ella            ruta      { pantalla, id } de la que está abierta
//   anota, quita   guardar algo que decidió la persona, y borrarlo             mem       lo que la pantalla quiere recordar mientras esté abierta la página
//   luego          un cálculo que tarda: nulo mientras se hace                 compu     verdadero en una pantalla ancha
//   reloj, dia     las fechas con su nombre, y el día de hoy                   capturas  lo anotado, en orden
// arma.mjs --sin-costos pone vendedor.js en el lugar de pantallas.js: por eso aquí no se nombra ninguna pantalla.
import * as v from './piezas/componentes.js';
import { respira } from './piezas/comun.js';
import { anota, alCambiarAfuera, borradas, cuantas, empresa, estado, inventada, nombreDeLaCopia, paraCopiar, plantillas, quita, seGuardo, sinCostos, trae } from './datos.js';
import app from './pantallas.js';
const { crea } = v;

globalThis.PRECIOS_LETRERO = inventada ? 'Empresa inventada' : null;                 // sale junto al nombre, en la app y en el resumen del ejemplo
const FICHA = { nombre: 'Precios y descuentos', corto: 'Precios', imagen: 'descuento' }, PRIMERA = 'solicitudes', NO_GUARDA = 'Este navegador no lo pudo guardar. Guarda una copia antes de cerrar la página.';
const liga = (pantalla, id) => `#/${[pantalla, id].filter((x) => x !== undefined && x !== null && x !== '').map((x) => encodeURIComponent(x)).join('/')}`;
const leeRuta = () => { const [pantalla = '', id = null] = location.hash.replace(/^#\/?/, '').split('/').map((x) => { try { return decodeURIComponent(x); } catch { return x; } }); return { pantalla: app.pantallas[pantalla] ? pantalla : PRIMERA, id }; };
const mem = {};
let ruta = leeRuta(), viva = null, tardes = new Map(), deEsta = null;

/** Hace algo que guarda. Si no se puede, lo dice y no truena la pantalla. */
function intenta(fn) { try { return fn(); } catch (err) { console.error(err); v.aviso(`No se pudo guardar. ${err.message}`, { tono: 'mal' }); return null; } }
/** «Deshacer». Si algo ya no se pudo regresar porque cambió en otra pestaña, lo dice. */
function regresa(deshacer) { const todo = deshacer(); pinta(); if (!todo) v.aviso('Eso ya cambió en otra pestaña, así que se quedó como está allá'); }
function contexto(e) {
  const c = {
    ruta, mem, liga, pinta, reloj: e.reloj, dia: e.dia, capturas: e.capturas, compu: v.enCompu(), E: { meta: { nombre: empresa } },
    // Las respuestas salen siempre de las plantillas: aquí no hay textos escritos a mano para una solicitud
    textos: { plantillas, respuestas_al_vendedor: { respuestas: [] } }, ia: { redacta: async ({ escrito, plantilla }) => ({ texto: escrito ?? plantilla() }) },
    ve: (pantalla, id) => { const a = liga(pantalla, id); if (location.hash === a) pinta(); else location.hash = a; },
    luego: (clave, fn) => { if (!tardes.has(clave)) { const suyas = tardes; tardes.set(clave, null); respira().then(() => { suyas.set(clave, fn()); if (suyas === tardes) pinta(); }).catch((err) => console.error(`${clave}:`, err)); } return tardes.get(clave); },
    anota: ({ aviso, ...x }) => intenta(() => { const { id, deshacer } = anota(x); pinta(); v.aviso(seGuardo() ? aviso ?? x.dice : NO_GUARDA, { tono: seGuardo() ? 'bien' : 'mal', deshacer: () => regresa(deshacer) }); return id; }),
    quita: (id, aviso = 'Se borró lo que anotaste') => intenta(() => { const deshacer = quita(id); pinta(); v.aviso(seGuardo() ? aviso : NO_GUARDA, { ...(!seGuardo() && { tono: 'mal' }), deshacer: () => regresa(deshacer) }); }),
  };
  return c;
}

// ---------------------------------------------------------------- lo que va al pie
function resumen(e, c) {
  const r = app.resumen(e, c), hoja = v.papel({ titulo: r.titulo, empresa, fecha: e.reloj.larga(e.dia), entrada: r.entrada, secciones: r.secciones?.() ?? [{ cuerpo: r.texto }] });
  v.abreHoja({ titulo: 'Resumen para mandar', sub: 'Se manda esta página, no tus datos', ancha: true, cuerpo: hoja, botones: v.mandar({ hoja, texto: r.texto }) });
}
/** Guarda un archivo en la computadora de la persona. No sale de ahí: lo hace el propio navegador. */
function baja() {
  const url = URL.createObjectURL(new Blob([JSON.stringify(paraCopiar(), null, 1)], { type: 'application/json' })), a = crea('a', { href: url, download: nombreDeLaCopia });
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 5000);
}
function sube() {
  const f = crea('input', { type: 'file', accept: '.json,application/json' });
  f.onchange = async () => { try { const { cuantas: n, deshacer } = trae(await f.files[0].text()); v.cierraHoja(); pinta(); v.aviso(!seGuardo() ? NO_GUARDA : n ? `Entraron ${n === 1 ? 'los cambios de una solicitud' : `los cambios de ${n} solicitudes`}` : 'Esa copia no trae nada nuevo', { tono: seGuardo() ? 'bien' : 'mal', deshacer: () => regresa(deshacer) }); } catch (err) { console.error(err); v.aviso(err instanceof SyntaxError ? 'Ese archivo no es una copia de esta app.' : err.message, { tono: 'mal' }); } };
  f.click();
}
function copias(e, c) {
  const l = e.capturas.filter((x) => !x.deLosDatos).reverse(), fuera = borradas(), lista = v.historial(l.slice(0, 40).map((x) => ({ cuando: e.reloj.corta(x.dia), texto: x.dice })));
  // Quitar una borra también lo que se le hizo después a esa misma solicitud, porque dependía de ella
  [...lista.children].forEach((li, i) => li.querySelector('p').append(crea('small', null, v.enlace({ texto: 'Quitar', alTocar: () => { v.cierraHoja(); c.quita(l[i].id, 'Se quitó, con lo que anotaste después de esa solicitud'); } }))));
  v.abreHoja({ titulo: 'Lo que has anotado', sub: l.length ? `${l.length} ${l.length === 1 ? 'cosa' : 'cosas'}` : fuera ? `Borraste ${fuera === 1 ? 'una solicitud' : `${fuera} solicitudes`}` : cuantas() ? 'Quitaste lo que habías anotado' : 'Todavía no anotas nada', cuerpo: [
    l.length > 0 && v.panel({}, lista),
    v.panel({ titulo: 'Cuídalo' }, crea('p', null, sinCostos ? 'Lo que anotas vive solo en este navegador. Guarda una copia y mándasela a tu jefe para que también quede en su app.' : `Lo que anotas vive solo en este navegador. Guarda una copia seguido y ponla en la carpeta datos, con el nombre ${nombreDeLaCopia}. Así no se pierde, y tu IA la mete en la app cuando la vuelve a armar.`), (fuera > 0 || (!l.length && cuantas() > 0)) && crea('p', null, `La copia también lleva ${fuera === 1 ? 'la que borraste, para que no regrese' : fuera ? 'las que borraste, para que no regresen' : 'lo que quitaste, para que no regrese'}. Ponla en lugar de la anterior aunque ya no te quede nada anotado.`), !seGuardo() && crea('p', null, v.b(NO_GUARDA, 'mal'))),
  ].filter(Boolean), botones: [v.boton({ texto: 'Traer una copia', alTocar: sube }), v.boton({ texto: 'Guardar una copia', tipo: 'fuerte', apagado: !cuantas(), alTocar: baja })] });
}
const supone = (e) => v.abreHoja({ titulo: 'Qué está suponiendo la app', sub: 'Con mejores datos, estas cifras salen más exactas', cuerpo: v.panel({}, crea('ul.v-puntos', null, e.entradas.supuestos.map((x) => crea('li', null, x)))) });
/** Lo que hay que saber de los datos antes de creerles: meses que faltan y renglones que no se pudieron leer. */
function losDatos(e) {
  const n = e.entradas.faltan_meses, s = e.base.saltados.length, mes = e.reloj.mes(e.entradas.ultimo_mes_completo);
  return (n > 0 || s > 0) && v.panel({}, v.cambios([n > 0 && { nombre: `Faltan las ventas de ${n === 1 ? 'un mes completo' : `${n} meses completos`}`, texto: `Las cuentas llegan a ${mes.nombre} de ${mes.anio}. Pídele a tu IA que cargue lo que falta.`, tono: 'cuidado', icono: 'calendario' }, s > 0 && { nombre: `${s === 1 ? 'Un renglón de tus archivos no se pudo leer' : `${s} renglones de tus archivos no se pudieron leer`}`, texto: `${e.base.saltados[0].motivo}. Enséñaselo a tu IA.`, tono: 'cuidado', icono: 'aviso' }].filter(Boolean)));
}

// ---------------------------------------------------------------- pintar
const trono = (que, err) => { console.error(`${que}:`, err); return v.panel({}, v.vacio({ icono: 'aviso', titulo: 'No pude armar esta pantalla', texto: 'Las demás siguen funcionando. Cuéntale a tu IA cuál fue.', boton: { texto: 'Volver a intentar', alTocar: () => pinta() } })); };
export function pinta() {
  let e, c, lista;
  try { e = estado(); if (deEsta !== e) { deEsta = e; tardes = new Map(); } c = contexto(e); lista = app.pestanas(e, c).map((p) => ({ ...p, href: liga(p.id) })); } catch (err) { document.body.replaceChildren(crea('main.v-contenido', null, trono('Al hacer las cuentas', err), copiaDeEmergencia())); return; }
  const p = app.pantallas[ruta.pantalla], activa = lista.some((x) => x.id === ruta.pantalla) ? ruta.pantalla : (typeof p.de === 'function' ? p.de(e, c) : p.de) ?? lista[0].id;
  let contenido, arriba = null, titulo = null;
  try { contenido = p.pinta(e, c) ?? v.panel({}, v.vacio({ icono: 'lupa', titulo: 'No encontré lo que buscas', texto: 'Puede que la liga sea vieja o que ya no esté en tus datos.', boton: { texto: 'Ir al principio', href: liga(activa) } })); titulo = typeof p.titulo === 'function' ? p.titulo(e, c) : p.titulo; } catch (err) { contenido = trono(`Pantalla «${ruta.pantalla}»`, err); }
  try { arriba = app.encabezado?.(e, c) ?? null; } catch (err) { console.error('El encabezado:', err); }
  if (!viva) { viva = v.armazon({ app: FICHA, empresa, pestanas: lista, inicio: '#/', marca: 'https://anotado.ai' }); document.body.replaceChildren(viva.raiz); }
  document.title = `${titulo ?? lista.find((x) => x.id === activa).nombre} | ${empresa}`;
  viva.pon({ activa, lista, vista: [ruta.pantalla, ruta.id].filter(Boolean).join('/'), datos: arriba, contenido: [lista.some((x) => x.id === ruta.pantalla) && losDatos(e), contenido],
    pie: [app.resumen && v.boton({ texto: 'Resumen para mandar', icono: 'comparte', tipo: 'claro', alTocar: () => resumen(e, c) }), v.boton({ texto: 'Lo que has anotado', icono: 'historial', tipo: 'claro', alTocar: () => copias(e, c) }), e.entradas.supuestos.length > 0 && v.boton({ texto: 'Qué supone la app', icono: 'supuestos', tipo: 'claro', alTocar: () => supone(e) })] });
}
/** Si las cuentas truenan, lo anotado sigue en el navegador: por lo menos se puede sacar. */
const copiaDeEmergencia = () => cuantas() > 0 && v.panel({ titulo: 'Lo que has anotado no se perdió' }, crea('p', null, 'Guarda una copia y dásela a tu IA.'), v.boton({ texto: 'Guardar una copia', icono: 'descarga', alTocar: baja }));

addEventListener('hashchange', () => { v.cierraHoja(true); ruta = leeRuta(); pinta(); });
let compu = v.enCompu(); addEventListener('resize', () => { if (compu !== v.enCompu()) { compu = v.enCompu(); pinta(); } });
alCambiarAfuera(pinta);
// Si la página se queda abierta de un día para otro, al regresar a ella se pinta con la fecha nueva
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && deEsta && estado() !== deEsta) pinta(); });
respira().then(pinta);
