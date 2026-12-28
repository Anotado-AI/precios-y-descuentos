// Copia de la app «Precios y descuentos» de Anotado. No se edita aquí: para cambiar esta pantalla, lee «Cómo se cambia algo» en PANTALLAS.md.
/* Los componentes de la app. Cada función recibe un objeto y devuelve un elemento del documento.
   No saben de cobranza ni de precios: la app les da textos, cifras ya calculadas y funciones que se llaman al tocar.

   Dondequiera que se pide un texto se vale un texto, un nodo o un arreglo de los dos: ['Faltan ', b('$241,200', 'mal')].
   Los tonos son siempre los mismos: mal (roto o vencido), cuidado (hoy o detenido), azul (promesas y acciones), bien (hecho) y gris. */
import { crea, b, sinAcentos, quieto, pesos, centavos, mide } from './base.js';
import { icono, iconoDia, imagen, APPS } from './iconos.js';
import { dibujaYa } from './graficas.js';
export { crea, b, icono, iconoDia, imagen, APPS };

const cifra = (v) => (typeof v === 'number' ? (Number.isInteger(v) ? pesos(v) : centavos(v)) : v);
const lista_ = (x) => (Array.isArray(x) ? x : [x]);
/** ¿Se está viendo en computadora? Es el mismo corte que usan los estilos. */
export const enCompu = () => matchMedia('(min-width:1000px)').matches;

/* ================================================================== la pantalla */
/** El armazón completo. Se crea una vez por app y se vuelve a llenar con pon().
    armazon({ app: { nombre, corto, imagen }, empresa: 'Mi empresa', pestanas: [{ id, nombre, icono, href, aviso }], inicio: '#/', tiempo: { alPasar, alVolver, semanas: 8 } })
    → { raiz, contenido, pon({ activa, semana, datos, contenido, lista, vista, altura, pie, recuerdo }), olvida() }. En pon, lista es opcional: otras pestañas, si
    cambió un aviso o el día. vista distingue dos pantallas de la misma pestaña, como la lista y una ficha: al cambiar, la página sube, o baja a `altura` si se regresó.
    pie: los botones que van al final de cada pantalla. Lo que la persona buscó en las listas de una pantalla sigue ahí al volver a ella; `recuerdo` es la clave
    con que se guarda (de entrada, vista) y olvida() lo borra todo. */
export function armazon({ app, empresa, ejemplo = globalThis.PRECIOS_LETRERO || null, pestanas: lista, inicio = '#/', marca, tiempo }) {
  const contenido = crea('main.v-contenido', { id: 'contenido', tabindex: '-1' }), botones = crea('div.v-pie-botones');
  let cab = crea('header'), nav = crea('nav'), viva, deEsta = null;
  const recuerdos = new Map();
  const pie = crea('footer.v-pie', null, botones, crea('p.v-pie-marca', null, 'Hecha con una app de ', crea('img', { src: imagen('logo'), alt: 'Anotado', width: 74, height: 18 })));
  const raiz = crea('div.v-armazon', null, crea('a.v-salta', { href: '#contenido', onclick: (ev) => { ev.preventDefault(); contenido.focus(); } }, 'Ir al contenido'), cab, nav, contenido, pie, crea('div.v-velo'));
  const olvida = () => { recuerdos.clear(); deEsta = null; };
  const pon = ({ activa, semana = 0, datos, contenido: hijos, lista: otra, vista = activa, altura = 0, pie: losDelPie, recuerdo = vista }) => {
    if (otra) lista = otra;
    const c = encabezado({ app, empresa, ejemplo, datos, inicio: lista[0].href, semana, ...tiempo }); cab.replaceWith(c); cab = c;
    const v = pestanas({ lista, activa, inicio, marca }); nav.replaceWith(v); nav = v;
    if (losDelPie) botones.replaceChildren(...losDelPie.filter(Boolean));
    const cambia = viva !== undefined && viva !== vista; viva = vista;
    if (deEsta != null) recuerdos.set(deEsta, apunta(contenido));
    deEsta = recuerdo; cambiaPor(contenido, hijos, recuerdos.get(recuerdo));
    if (cambia) { scrollTo(0, altura); if (!quieto()) contenido.animate([{ opacity: 0.35, transform: 'translateY(6px)' }, { opacity: 1, transform: 'none' }], { duration: 220, easing: 'cubic-bezier(.22,1,.36,1)' }); }
  };
  return { raiz, contenido, pon, olvida };
}

/** El encabezado: ícono, nombre, «Empresa de ejemplo» y el tiempo. datos: [{ nombre, valor, extra }] sale solo en computadora.
    El nombre lleva a la primera pestaña (inicio). */
export function encabezado({ app, empresa, ejemplo, datos, inicio = '#', semana = 0, semanas = 8, alPasar, alVolver }) {
  return crea('header.v-encabezado', null,
    crea('a.v-app', { href: inicio }, icono3d(app.imagen),
      crea('span.v-app-textos', null, crea('b', null, crea('span.v-solo-compu', null, app.nombre), crea('span.v-solo-celular', null, app.corto || app.nombre)),
        crea('small', null, empresa && crea(ejemplo ? 'span.v-empresa.v-solo-compu' : 'span.v-empresa', null, empresa), ejemplo && crea('span.v-ejemplo', null, ejemplo)))),
    datos && crea('dl.v-enc-datos', null, datos.map((d) => crea('div', null, crea('dt', null, d.nombre), crea('dd', null, d.valor, d.extra)))),
    alPasar && tiempo({ semana, semanas, alPasar, alVolver }));
}
/** Los dos botones del tiempo. Esta app no los usa. alVolver es la función que regresa a hoy, o
    { alVolver, opciones } para que el botón redondo sea «⋯», con lo que recibe menu(). Entonces «Volver a hoy» va entre las opciones y solo queda a la vista
    cuando ya no hay más semanas. */
export function tiempo({ semana = 0, semanas = 8, alPasar, alVolver }) {
  const { opciones } = alVolver ?? {}; if (opciones) alVolver = alVolver.alVolver;
  const acabo = semana >= semanas;
  return crea('div.v-tiempo', null,
    semana > 0 && (acabo || !opciones) && crea('button.v-pastilla', { type: 'button', onclick: alVolver, clase: acabo ? '' : 'redonda', 'aria-label': 'Volver a hoy' }, icono('reinicia'), crea('span', { clase: acabo ? '' : 'v-solo-compu' }, 'Volver a hoy')),
    !acabo && crea('button.v-pastilla', { type: 'button', onclick: alPasar, datos: { foco: 'pasa-semana' } }, icono('pasa'), crea('span', null, semana > 0 ? [crea('span.v-solo-compu', null, 'Pasa otra semana'), crea('span.v-solo-celular', null, 'Otra semana')] : 'Pasa una semana')),
    opciones && menu({ opciones }));
}
/** El botón «⋯», con las acciones que no están a la vista. opciones: [{ texto, icono, alTocar }], o una función que las da al abrirlo.
    Se cierra al escoger, con Escape, al tocar afuera y al cambiar de pantalla. Se recorre con las flechas. */
export function menu({ opciones, nombre = 'Más opciones' }) {
  let lista = null;
  const boton = crea('button.v-pastilla.redonda', { type: 'button', 'aria-label': nombre, 'aria-haspopup': 'menu', 'aria-expanded': 'false', datos: { foco: 'menu' }, onclick: (ev) => (lista ? cierra() : abre(ev.detail === 0)) }, icono('puntos'));
  const raiz = crea('div.v-menu', null, boton);
  const afuera = (ev) => { if (!raiz.contains(ev.target)) cierra(); };
  const tecla = (ev) => {
    if (ev.key === 'Escape') { ev.preventDefault(); return cierra(true); }
    if (ev.key === 'Tab') return cierra();
    const todas = [...lista.children], en = todas.indexOf(document.activeElement);
    const a = { ArrowDown: en + 1, ArrowUp: en < 0 ? -1 : en - 1, Home: 0, End: -1 }[ev.key];
    if (a != null) { ev.preventDefault(); todas.at(a % todas.length).focus(); }
  };
  const oye = (que) => { document[que]('pointerdown', afuera, true); document[que]('keydown', tecla, true); globalThis[que]('hashchange', cierra); };
  function cierra(alBoton) {
    if (!lista) return;
    oye('removeEventListener'); lista.remove(); lista = null; boton.setAttribute('aria-expanded', 'false');
    if (alBoton === true) boton.focus({ preventScroll: true });
  }
  // Con el teclado se llega a la primera opción; con el dedo no se marca ninguna
  function abre(conTeclado) {
    const l = (typeof opciones === 'function' ? opciones() : opciones).filter(Boolean);
    lista = crea('div.v-menu-lista', { role: 'menu', 'aria-label': nombre, tabindex: '-1' }, l.map((o) => crea('button', { type: 'button', role: 'menuitem', tabindex: '-1', onclick: () => { cierra(true); o.alTocar(); } }, crea('span', null, o.texto), icono(o.icono))));
    raiz.append(lista); boton.setAttribute('aria-expanded', 'true'); oye('addEventListener');
    (conTeclado ? lista.firstElementChild : lista)?.focus({ preventScroll: true });
  }
  return raiz;
}

/** Las pestañas: abajo y flotantes en el celular; en la computadora, a la izquierda con el logotipo de Anotado arriba.
    lista: [{ id, nombre, icono, href, aviso }]. aviso es un número chico, como los pendientes. */
export function pestanas({ lista, activa, inicio = '#/', marca = 'https://anotado.ai' }) {
  return crea('nav.v-pestanas', { 'aria-label': 'Pantallas de la app' },
    crea('a.v-marca', { href: marca }, crea('img', { src: imagen('logo'), alt: 'Anotado', width: 82, height: 20 })),
    crea('div.v-pestanas-lista', { estilo: { '--n': lista.length } }, lista.map((p) => crea('a', { href: p.href, 'aria-current': p.id === activa ? 'page' : null }, crea('span.v-pest-icono', null, icono(p.icono), p.aviso ? crea('i.v-globito', null, p.aviso) : null), crea('span', null, p.nombre)))),
  );
}

/** La frase de arriba: qué hacer o qué pasa, en tinta y en una oración. cuenta: lo mismo que recibe verCuenta(). lado: un nodo que
    en la computadora va a la derecha (la línea de la semana, un control). regresar: { texto, href }. */
export function frase({ cuando, titulo, texto, cuenta: suma, lado, acciones, regresar }) {
  return crea('section.v-frase', { 'aria-live': 'polite', datos: { lado: lado ? 'si' : null } },
    crea('div.v-frase-texto', null,
      regresar && crea('a.v-regresa', { href: regresar.href, onclick: regresar.alTocar }, icono('atras'), regresar.texto),
      cuando && crea('p.v-cuando', null, cuando), crea('h1', null, titulo),
      texto || suma ? crea('p.v-bajada', null, texto || null, suma ? [' ', verCuenta({ ...suma, enLinea: true })] : null) : null),          // un cero de quien la llama no se pinta
    acciones && crea('div.v-frase-acciones', null, acciones), lado && crea('div.v-frase-lado', null, lado));
}

/** Una hoja blanca con título. */
export function panel({ titulo, sub, lado, clase, id, etiqueta = 'section' } = {}, ...hijos) {
  return crea(`${etiqueta}.v-panel`, { clase, id }, (titulo || lado) && crea('header.v-panel-cab', null, crea('div', null, titulo && crea('h2', null, titulo), sub && crea('p', null, sub)), lado), hijos);
}
/** Cómo se acomodan los paneles en la computadora. tipo: 'una', 'mitades', 'lista-ficha' (la ficha a la derecha, de 352) o 'ancha-angosta'.
    En el celular todo se apila. Un hijo con data-todo ocupa el renglón completo: completo(nodo). */
export const rejilla = (tipo, ...hijos) => crea('div.v-rejilla', { datos: { tipo } }, hijos);
export const completo = (nodo) => { nodo.dataset.todo = ''; return nodo; };
export const soloCompu = (nodo) => { nodo.classList.add('v-solo-compu'); return nodo; };
export const soloCelular = (nodo) => { nodo.classList.add('v-solo-celular'); return nodo; };

/** El ícono 3D en su ficha blanca. tam: 'chico', nada o 'grande'. */
export const icono3d = (nombre, tam) => crea('span.v-icono3d', { datos: { tam } }, crea('img', { src: nombre.includes('/') ? nombre : imagen(nombre), alt: '' }));

/** Cambia lo que hay en un contenedor sin perder el foco ni lo que la persona buscó en sus listas. Lo que lleve data-mueve="clave" se desliza a su lugar nuevo. */
export function pinta(contenedor, ...hijos) { cambiaPor(contenedor, hijos, apunta(contenedor)); }
/* Cada lista sabe decir qué movió en ella la persona y volver a ponerlo: { clave, lee(), pon(x) } */
const LISTAS = new WeakMap();
const deListas = (contenedor) => { const van = new Map(); return [...contenedor.querySelectorAll('.v-lista')].filter((x) => LISTAS.has(x)).map((x) => { const l = LISTAS.get(x), i = van.get(l.clave) ?? 0; van.set(l.clave, i + 1); return [`${l.clave} ${i}`, l]; }); };
const apunta = (contenedor) => new Map(deListas(contenedor).map(([k, l]) => [k, l.lee()]));
function cambiaPor(contenedor, hijos, recuerdo) {
  const antes = new Map(), activo = document.activeElement, tiene = activo?.closest?.('[data-foco]'), foco = tiene?.dataset.foco, cursor = foco && activo.type === 'search' ? [activo.selectionStart, activo.selectionEnd] : null;
  const conEse = () => [...contenedor.querySelectorAll(`[data-foco="${CSS.escape(foco)}"]`)], cual = foco ? Math.max(0, conEse().indexOf(tiene)) : 0;      // dos listas pueden traer el mismo buscador
  if (!quieto()) for (const x of contenedor.querySelectorAll('[data-mueve]')) antes.set(x.dataset.mueve, x.getBoundingClientRect());
  contenedor.replaceChildren(...[hijos].flat(Infinity).filter(Boolean));
  dibujaYa(contenedor);
  if (recuerdo?.size) for (const [k, l] of deListas(contenedor)) if (recuerdo.has(k)) l.pon(recuerdo.get(k));
  const otra = foco && (conEse()[cual] ?? conEse()[0]);
  if (otra && otra !== document.activeElement) { otra.focus({ preventScroll: true }); if (cursor && otra.type === 'search') otra.setSelectionRange(...cursor); }
  for (const x of antes.size ? contenedor.querySelectorAll('[data-mueve]') : []) {
    const a = antes.get(x.dataset.mueve), z = x.getBoundingClientRect(); if (!a || !z.width) continue;
    const dx = a.left - z.left, dy = a.top - z.top;
    if (Math.abs(dx) > 1 || Math.abs(dy) > 1) x.animate([{ transform: `translate(${dx}px,${dy}px)` }, { transform: 'none' }], { duration: 420, easing: 'cubic-bezier(.22,1,.36,1)' });
  }
}

/* ================================================================== botones y controles */
/** tipo: fuerte (uno por pantalla), suave, claro (blanco, sobre el cielo), verde (terminar algo) o plano (solo texto). */
export function boton({ texto, icono: i, tipo = 'suave', alTocar, href, chico, apagado, aria, foco }) {
  return crea(href ? 'a.v-boton' : 'button.v-boton', { type: href ? null : 'button', href, onclick: alTocar, disabled: apagado, clase: `${tipo}${chico ? ' chico' : ''}`, 'aria-label': aria, datos: { foco } }, i && icono(i), crea('span', null, texto));
}
export const enlace = ({ texto, icono: i, alTocar, href, punta }) => crea(href ? 'a.v-enlace' : 'button.v-enlace', { type: href ? null : 'button', href, onclick: alTocar }, i && icono(i), texto, punta && icono('punta'));
/** Dos o tres opciones que se excluyen. opciones: [{ id, nombre }]. */
export function segmentos({ opciones, elegida, alCambiar, nombre }) {
  const caja = crea('div.v-segmentos', { role: 'group', 'aria-label': nombre }, opciones.map((o) => crea('button', { type: 'button', 'aria-pressed': String(o.id === elegida), datos: { foco: `seg-${o.id}` }, onclick: (ev) => {
    for (const x of caja.children) x.setAttribute('aria-pressed', String(x === ev.currentTarget)); alCambiar?.(o.id);
  } }, o.nombre)));
  return caja;
}
/** Un control para mover una cifra. alMover(valor) se llama en vivo. marca: { valor, texto } pone una rayita, como el máximo que aguanta. */
export function deslizador({ nombre, valor, min = 0, max = 100, paso = 1, formato = String, alMover, marca, nota }) {
  const p = (v) => `calc(14px + (100% - 28px) * ${(v - min) / (max - min)})`, sal = crea('output', null, formato(valor));
  const entrada = crea('input', { type: 'range', min, max, step: paso, value: valor, 'aria-label': nombre, 'aria-valuetext': formato(valor), oninput: (ev) => {
    const v = +ev.target.value; sal.textContent = formato(v); ev.target.style.setProperty('--p', p(v)); ev.target.setAttribute('aria-valuetext', formato(v)); alMover?.(v);
  }, estilo: { '--p': p(valor) } });
  return crea('label.v-desliza', null, crea('span', null, nombre, nota && crea('small', null, nota)), sal, crea('span.v-desliza-via', null, entrada, marca && crea('i', { estilo: { '--m': (marca.valor - min) / (max - min) } }, crea('em', null, marca.texto))));
}
export function interruptor({ texto, nota, prendido, alCambiar }) {
  return crea('label.v-llave', null, crea('span', null, texto, nota && crea('small', null, nota)), crea('input', { type: 'checkbox', role: 'switch', checked: prendido, onchange: (ev) => alCambiar?.(ev.target.checked) }));
}
export function buscador({ texto, valor = '', alEscribir }) {
  return crea('label.v-busca', null, icono('lupa'), crea('input', { type: 'search', placeholder: texto, 'aria-label': texto, value: valor, autocomplete: 'off', enterkeyhint: 'search', datos: { foco: `busca-${texto}` }, oninput: (ev) => alEscribir?.(ev.target.value, ev) }));
}
let numeroCampo = 0;
/** Un campo de captura. tipo: text, pesos, number, textarea… ayuda va debajo; error la sustituye en rojo. Con 'pesos', valor es un número: se escribe
    con su signo y sus comas, y alCambiar recibe el número, o null si está vacío. También entiende «44 mil», «1.5 millones» y «$44 M»: la cifra completa aparece al escribir la palabra. Para una fecha usa calendario(): el campo del navegador enseña el año. */
export function campo({ nombre, valor = '', tipo = 'text', ejemplo, ayuda, error, alCambiar, renglones = 5 }) {
  const c = tipo === 'pesos' ? campoDePesos({ valor, ejemplo, alCambiar }) : tipo === 'textarea' ? crea('textarea', { rows: renglones, placeholder: ejemplo, oninput: (ev) => alCambiar?.(ev.target.value) }, valor) : crea('input', { type: tipo, value: valor, placeholder: ejemplo, inputmode: tipo === 'number' ? 'decimal' : null, oninput: (ev) => alCambiar?.(ev.target.value) });
  if (error) c.setAttribute('aria-invalid', 'true');
  const nota = (error || ayuda) && crea('small', { id: `v-ayuda-${++numeroCampo}`, role: error ? 'alert' : null }, error || ayuda);
  if (nota) c.setAttribute('aria-describedby', nota.id);
  const etiqueta = crea('span', { id: `v-campo-${++numeroCampo}` }, nombre);
  c.setAttribute('aria-labelledby', etiqueta.id);
  return crea('label.v-campo', { datos: { error: !!error } }, etiqueta, c, nota);
}
/* La cifra de un monto dicho con palabras: cada palabra multiplica el número que tiene antes, y si después viene otro número, se suman: «1 millón 200 mil».
   Una palabra a medias o que no es de estas (MXN, M.N., pesos) no multiplica. */
const veces = (p) => (/^mil *mill/i.test(p) ? 1e9 : /^(mill|mdp\b|mm\b)/i.test(p) || /^M(?![\w.]| ?N)/.test(p) ? 1e6 : /^(mil|k\b)/i.test(p) ? 1e3 : 1);
export function leePesos(texto) {
  const l = [...String(texto).normalize('NFD').replace(/[\u0300-\u036f]/g, '').matchAll(/(\d[\d,]*(?:\.\d*)?|\.\d+)([^\d]*)/g)].map(([, x, p]) => [parseFloat(x.replace(/,/g, '')), veces(p.trim())]);
  return l.some(([, k]) => k > 1) ? Math.round(l.reduce((t, [x, k]) => t + x * k, 0) * 100) / 100 : null;      // null: no trae ninguna de esas palabras
}
function campoDePesos({ valor, ejemplo, alCambiar }) {
  const escribe = (t) => { const [e, d] = t.replace(/[^\d.]/g, '').split('.'); return e || d != null ? `$${(+e || 0).toLocaleString('en-US')}${d != null ? `.${d.slice(0, 2)}` : ''}` : ''; };
  const cifras = (t) => t.replace(/[^\d.]/g, '').length;
  // El campo solo enseña cifras. Lo que la persona va diciendo con palabras se guarda aparte, para que «mil» pueda seguir hasta «millones»
  let dicho = null, puesto = '';
  const oye = (t, alFinal) => {
    const mas = dicho != null && alFinal && t.startsWith(puesto) ? t.slice(puesto.length) : null;
    dicho = mas != null && !(/\p{L}$/u.test(dicho) && /^[\d.]/.test(mas)) ? dicho + mas : alFinal && /\p{L}/u.test(t) ? t : null;
    const n = dicho != null ? leePesos(dicho) : null;
    return n != null ? String(n) : dicho ?? t;
  };
  return crea('input', { type: 'text', inputmode: 'decimal', autocomplete: 'off', value: escribe(String(valor ?? '')), placeholder: ejemplo ?? '$0', oninput: ({ target: x }) => {
    const cola = cifras(x.value.slice(x.selectionEnd)); x.value = puesto = escribe(oye(x.value, x.selectionEnd === x.value.length));
    let i = x.value.length; while (i > 1 && cifras(x.value.slice(i)) < cola) i--;        // el cursor se queda junto a la misma cifra
    x.setSelectionRange(i, i);
    const n = parseFloat(x.value.replace(/[$,]/g, '')); alCambiar?.(Number.isFinite(n) ? n : null);
  } });
}
/** Escoger un día sin escribirlo, en un calendario chico que nunca enseña el año. Va en lugar de un campo de fecha.
    calendario({ nombre: 'Para el día', reloj, elegido: 3, desde: 0, semanas: 3, alCambiar(dia), error }). Los días son números, como en el reloj. */
export function calendario({ nombre, reloj, elegido = null, desde = reloj.hoy, semanas = 3, alCambiar, error }) {
  const lunes = reloj.lunesDe(desde), dias = Array.from({ length: semanas * 7 }, (_, i) => lunes + i), mes = (d) => reloj.corta(d).split(' ')[2], num = (d) => reloj.corta(d).split(' ')[1];
  const dice = crea('output', null, elegido == null ? 'Escoge un día' : reloj.larga(elegido));
  const caja = crea('div.v-cal-dias', { role: 'group', 'aria-label': nombre }, ['L', 'M', 'M', 'J', 'V', 'S', 'D'].map((x) => crea('span', { 'aria-hidden': 'true' }, x)),
    dias.map((d, i) => crea('button', { type: 'button', disabled: d < desde, 'aria-pressed': String(d === elegido), 'aria-label': reloj.larga(d), datos: { hoy: d === reloj.hoy || null, finde: i % 7 > 4 || null }, onclick: (ev) => {
      for (const x of caja.querySelectorAll('button')) x.setAttribute('aria-pressed', String(x === ev.currentTarget)); dice.textContent = reloj.larga(d); alCambiar?.(d);
    } }, num(d), (i === 0 || num(d) === '1') && crea('small', null, mes(d)))));
  return crea('div.v-cal', { datos: { error: !!error } }, crea('div.v-cal-cab', null, crea('span', null, nombre), dice), caja, error && crea('small.v-cal-error', null, error));
}
/** Renglones que se tocan para escoger: el resultado de una llamada, a quién se le asigna. */
export const opciones = (l) => crea('ul.v-opciones', null, l.map((o) => crea('li', null, crea('button', { type: 'button', onclick: o.alTocar }, o.icono && icono(o.icono), crea('span', null, o.texto, o.nota && crea('small', null, o.nota)), o.valor != null && crea('em', null, cifra(o.valor)), icono('punta')))));

/* ================================================================== lista y renglón */
/** El motivo en color, con su ícono: { texto, tono, icono }. */
const DE_TONO = { mal: 'no', cuidado: 'calendario', azul: 'promesa', bien: 'si', gris: 'reloj' };
export const motivo = ({ texto, tono = 'gris', icono: i }) => crea('b.v-motivo', { datos: { tono } }, icono(i || DE_TONO[tono]), crea('span', null, texto));

/** Un renglón: quién, cuánto, por qué y qué hacer.
    { id, numero, nombre, monto, montoNota, motivo, contexto, micro, microNota, boton: { texto, largo, icono, fuerte, alTocar }, punta,
      estado: 'detenido' (fondo ámbar) o 'hecho', elegido, alTocar, href, grupos: 'vencido sucursal-2', busca } */
export function renglon(r) {
  const nombre = crea(r.href ? 'a.v-r-nombre' : r.alTocar ? 'button.v-r-nombre' : 'span.v-r-nombre', { type: r.alTocar && !r.href ? 'button' : null, href: r.href, onclick: r.alTocar, datos: { foco: r.id != null ? `r-${r.id}` : null } }, r.nombre);
  const bt = r.boton && crea('button.v-capsula', { type: 'button', clase: r.boton.fuerte ? 'fuerte' : '', onclick: r.boton.alTocar, datos: { foco: r.id != null ? `b-${r.id}` : null } }, r.boton.icono && icono(r.boton.icono),
    r.boton.largo ? [crea('span.v-corto', null, r.boton.texto), crea('span.v-largo', null, r.boton.largo)] : crea('span', null, r.boton.texto), crea('span.v-lector', null, `: ${typeof r.nombre === 'string' ? r.nombre : ''}`));
  return crea('li.v-renglon', { 'aria-current': r.elegido ? 'true' : null, datos: { estado: r.estado, tocable: r.alTocar || r.href ? '' : null, mueve: r.id != null ? `renglon-${r.id}` : null, texto: sinAcentos(r.busca || [r.nombre, r.contexto, r.motivo?.texto].filter((x) => typeof x === 'string').join(' ')), grupos: r.grupos } },
    crea('div.v-r1', null, r.numero != null && crea('i.v-numero', { datos: { estado: r.estado }, 'aria-hidden': 'true' }, r.estado === 'hecho' ? icono('si') : r.numero), nombre, r.monto != null && crea('strong.v-r-monto', null, cifra(r.monto), r.montoNota && crea('small', null, r.montoNota))),
    crea('div.v-r2', null, (r.motivo || r.contexto) && crea('p.v-r-porque', null, r.motivo && motivo(r.motivo), r.contexto && crea('span.v-r-contexto', null, r.contexto)),
      r.micro && crea('div.v-r-micro', null, r.micro, r.microNota && crea('small', null, r.microNota)), bt || (r.punta && crea('span.v-r-punta', null, r.punta === true ? icono('punta') : r.punta))));
}

/** La lista. En una caja angosta cada renglón va en tres líneas; de 640 px en adelante, en columnas con su encabezado.
    { titulo, sub, lado, filas: [renglón], columnas: { nombre, micro, monto, boton }, buscar: 'Busca un cliente', filtros: [{ id, nombre }],
      filtro, alFiltrar, vacio: { titulo, texto }, limite: 12, total: { nombre, valor }, busqueda }
    Si la pantalla se vuelve a pintar, se queda lo que la persona escribió en el buscador, si pidió ver los demás y el filtro que tocó (este, solo si no hay
    alFiltrar: con él, el filtro lo lleva la app). busqueda es el texto con que abre el buscador; quien la da, aunque sea '', se encarga de recordarlo.
    Quien busca un nombre lo encuentra aunque esté en otro filtro: mientras hay algo escrito se busca en toda la lista, y al borrarlo regresa el filtro que estaba.
    Si después de escribir toca un filtro, se busca solo ahí. A alFiltrar nada más se le avisa del filtro que la persona toca. */
export function lista({ titulo, sub, lado, filas, columnas, buscar, filtros, filtro = 'todos', alFiltrar, vacio: v, limite, total, compacta, clase, suelta, busqueda }) {
  const con = (k) => filas.some((f) => f[k] != null);
  // cada renglón es su propia cuadrícula, así que las columnas se miden una vez para todos
  const ancho = (textos, tam, peso, min, mas) => `${Math.ceil(Math.max(min, ...textos.map((t) => (typeof t === 'string' ? mide(t, tam, peso) : 0))) + mas)}px`;
  const piezas = [con('numero') && ['n', '28px'], ['q', 'minmax(0,1fr)'], con('micro') && ['m', ancho([columnas?.micro], 12.5, 400, 80, 2)], con('monto') && ['s', ancho([...filas.map((f) => cifra(f.monto)), columnas?.monto], 16, 700, 40, 2)],
    con('boton') ? ['b', ancho(filas.map((f) => f.boton?.largo || f.boton?.texto), 13.5, 600, 74, 52)] : con('punta') && ['b', ancho(filas.map((f) => f.punta), 13.5, 400, 15, 2)]].filter(Boolean);
  const areas = (f) => `"${piezas.map(([k]) => (k === 'q' ? f : k)).join(' ')}"`;
  const ul = crea('ul.v-filas', null, filas.map((f) => (f instanceof Node ? f : renglon(f)))), sinNada = vacio(v || { icono: 'si', titulo: 'Todavía no hay nada aquí', texto: 'Cuando haya algo pendiente, aparecerá en esta lista.' }), nada = crea('div', { hidden: filas.length > 0 }, sinNada);
  const mas = crea('div.v-ver-mas', { hidden: true }, boton({ texto: '', tipo: 'plano', alTocar: () => { tope = Infinity; filtra(); } }));
  let q = busqueda ?? '', g = filtro, tope = limite || Infinity, enTodos = false, deTodos = filtros?.find((f) => f.id === 'todos')?.nombre;                 // enTodos: hay algo escrito y se busca en toda la lista
  const botones = filtros && crea('div.v-filtros', { role: 'group', 'aria-label': 'Filtros' }), esDe = (li, id) => id === 'todos' || (li.dataset.grupos || '').split(' ').includes(id), marca = () => { for (const x of botones?.children ?? []) x.setAttribute('aria-pressed', String(x.dataset.filtro === String(enTodos ? 'todos' : g))); };
  const filtra = () => {
    let hay = 0, otros = 0; for (const li of ul.children) { const dice = (li.dataset.texto || '').includes(sinAcentos(q)), si = dice && (enTodos || esDe(li, g)); hay += si; otros += dice && !si; li.hidden = !si || hay > tope; }
    nada.hidden = hay > 0; mas.hidden = hay <= tope;
    if (hay > tope) { mas.querySelector('span').textContent = `Ver ${hay - tope} más`; mas.dataset.papel = hay - tope === 1 ? 'Hay 1 más en la app.' : `Hay ${hay - tope} más en la app.`; }          // lo segundo sale al imprimir, en lugar del botón
    if (!hay) nada.replaceChildren(!q ? sinNada : otros ? vacio({ icono: 'lupa', titulo: 'No está en este filtro', texto: `«${q}» sí está en tu lista${deTodos ? `. Toca «${deTodos}» para verlo.` : ', pero en otro filtro.'}` }) : vacio({ icono: 'lupa', titulo: 'No hay resultados', texto: `«${q}» no está en esta lista. Prueba con otra palabra.` }));
  };
  const busca = (t, ev) => {
    const antes = sinAcentos(q); q = t;
    // Solo cuando escribe la persona: si la app vuelve a poner el texto al pintar otra vez, el filtro es el que ella diga. Los botones se marcan al terminar el evento, por si la app también lo escucha
    enTodos = !!sinAcentos(t) && (enTodos || ev.isTrusted && !antes); setTimeout(marca);
    filtra();
  };
  const cuantos = (id) => [...ul.children].filter((li) => esDe(li, id)).length;
  botones?.append(...filtros.map((f) => crea('button', { type: 'button', 'aria-pressed': String(f.id === g), datos: { filtro: f.id }, onclick: () => { g = f.id; enTodos = false; marca(); filtra(); alFiltrar?.(g); } }, f.nombre, crea('em', null, cuantos(f.id)))));
  const cuerpo = [
    (buscar || filtros) && crea('div.v-lista-controles', null, buscar && buscador({ texto: buscar, valor: q, alEscribir: busca }), botones),
    columnas && crea('div.v-columnas-cab', { 'aria-hidden': 'true' }, piezas.map(([k]) => crea('span', { clase: k === 's' ? 'der' : '', estilo: { 'grid-area': k } }, { n: '', q: columnas.nombre, m: columnas.micro, s: columnas.monto, b: columnas.boton }[k] || ''))),
    ul, nada, mas, total && crea('div.v-suma', null, crea('span', null, total.nombre), crea('b', null, cifra(total.valor)))];
  const atrs = { clase: `v-lista${compacta ? ' compacta' : ''} ${clase || ''}` }; filtra();
  const caja = suelta ? crea('div', atrs, cuerpo) : panel({ titulo, sub, lado, clase: atrs.clase }, cuerpo);
  caja.style.setProperty('--cols', piezas.map(([, a]) => a).join(' ')); caja.style.setProperty('--areas', `${areas('q')} ${areas('t')}`); caja.style.setProperty('--areas-cab', areas('q'));
  LISTAS.set(caja, { clave: buscar || (typeof titulo === 'string' ? titulo : ''),
    lee: () => ({ q, g: g === filtro ? null : g, de: filtro, todo: tope === Infinity, enTodos }),
    pon: (x) => {
      if (x.todo) tope = Infinity;
      if (x.g != null && !alFiltrar && x.de === filtro && filtros?.some((f) => f.id === x.g)) g = x.g;
      const entrada = busqueda == null && !q && x.q && caja.querySelector('input[type=search]');
      // con su evento, como si la persona lo hubiera escrito: así también se entera la app que lo escucha
      if (entrada) { entrada.value = q = x.q; entrada.dispatchEvent?.(new Event('input', { bubbles: true })); }
      enTodos = !!x.enTodos && !!q; marca(); filtra();
    } });
  return caja;
}
/** Cuánto va hecho de la lista: «2 de 6». */
export const avance = (van, son) => crea('span.v-avance', null, `${van} de ${son}`);

/* ================================================================== ficha, datos e historial */
/** La ficha de un cliente, un acuerdo, una causa o un proyecto. Abre con el consejo, no con los datos.
    modo 'completa': la pantalla entera. En el celular, centrada; en la computadora, el nombre a la izquierda y los botones a la derecha.
    modo 'lado': el panel de la derecha en la computadora, con los botones al pie.
    { titulo, siglas, imagen, texto, consejo: { titulo, texto, tono }, acciones: [boton], secciones: [nodo], regresar, ligaFicha } */
export function ficha({ modo = 'completa', titulo, siglas, imagen: foto, texto, consejo: c, acciones = [], secciones = [], regresar, ligaFicha }) {
  if (modo === 'lado') return crea('aside.v-panel.v-ficha-lado', { 'aria-label': 'Detalle' }, crea('header.v-panel-cab', null, crea('div', null, crea('h2', null, titulo), texto && crea('p', null, texto)), ligaFicha && enlace({ texto: 'Ficha', punta: true, ...ligaFicha })),
    c && consejo({ ...c, dentro: true }), secciones, acciones.length > 0 && crea('div.v-ficha-pie', null, acciones));
  return crea('div.v-ficha', null, crea('header.v-ficha-cab', null, regresar && crea('a.v-regresa', { href: regresar.href, onclick: regresar.alTocar }, icono('atras'), regresar.texto),
    foto ? icono3d(foto, 'grande') : siglas && crea('span.v-siglas', { 'aria-hidden': 'true' }, siglas), crea('div.v-ficha-quien', null, crea('h1', null, titulo), texto && crea('p', null, texto)), acciones.length > 0 && crea('div.v-ficha-acciones', null, acciones)),
    c && consejo(c), secciones);
}
/** Lo primero que se lee de una ficha: qué conviene hacer y por qué. */
export const consejo = ({ titulo, texto, tono = 'azul', dentro, lado }) => crea('section.v-consejo', { datos: { tono, dentro: dentro ? '' : null } }, crea('h2', null, titulo), texto && crea('p', null, texto), lado);

/** Lo que ha pasado, de lo más nuevo a lo más viejo. [{ cuando, texto, tono, quien }], tono: bien, mal, cuidado, hoy o nada. */
export const historial = (l) => crea('ol.v-historial', null, l.map((x) => crea('li', { datos: { tono: x.tono } }, crea('i', { 'aria-hidden': 'true' }, x.tono === 'bien' ? icono('si') : x.tono === 'mal' ? icono('no') : x.tono === 'cuidado' ? icono('pausa') : null), crea('time', null, x.cuando), crea('p', null, x.texto, x.quien && crea('small', null, x.quien)))));

/** Qué cambió, renglón por renglón: { nombre, texto, tono, monto, antes, ahora, href, imagen, icono }. Con antes y ahora, enseña los dos. Con imagen, el
    ícono 3D de una app. Es lo que usa la hoja de «Pasa una semana». */
export const cambios = (l) => crea('ul.v-cambios', null, l.map((x) => {
  const dentro = [x.imagen ? icono3d(x.imagen, 'chico') : crea('i', { datos: { tono: x.tono || 'gris' }, 'aria-hidden': 'true' }, icono(x.icono || DE_TONO[x.tono] || 'reloj')),
    crea('span.v-cambio-que', null, x.nombre && crea('b', null, x.nombre), x.texto && crea('span', null, x.texto)),
    x.antes != null ? crea('span.v-cambio-cifra', null, crea('s', null, cifra(x.antes)), crea('b', { datos: { tono: x.tono } }, cifra(x.ahora))) : x.monto != null && crea('span.v-cambio-cifra', null, crea('b', { datos: { tono: x.tono } }, cifra(x.monto))), x.href && icono('punta')];
  return crea('li', null, x.href ? crea('a', { href: x.href, onclick: x.alTocar }, dentro) : crea('div', null, dentro));
}));
/** Datos cortos en celdas. [{ nombre, valor, nota, extra, tono }]. Son para la ficha; no para poner cifras grandes arriba. */
export const datos = (l) => crea('dl.v-datos', null, l.map((x) => crea('div', null, crea('dt', null, x.nombre), crea('dd', { datos: { tono: x.tono } }, x.valor), x.extra && crea('dd.v-datos-extra', null, x.extra), x.nota && crea('dd.v-datos-nota', null, x.nota))));
/** Las palomitas y taches de «cumplió 1 de 3». */
export const cumplidas = (l) => crea('span.v-cumplidas', { role: 'img', 'aria-label': `${l.filter(Boolean).length} de ${l.length}` }, l.map((x) => crea('i', { datos: { tono: x ? 'bien' : 'mal' } }, icono(x ? 'si' : 'no'))));

/* ================================================================== tabla */
/** Una celda con un número sale en pesos; lo que no es dinero va como texto: String(12), '43 días'. Una celda con color: { valor, tono }.
    columnas: [{ nombre, num, corto, celular }]. En el celular, celular dice qué hace la columna: 'titulo' (la primera, de entrada),
    'principal' (a la derecha del título), 'nota' (debajo, con su nombre, o con corto si se da; corto: '' la deja sin nombre) o 'no' (se esconde).
    filas: [{ celdas: [...], alTocar, elegida, tono }]. total: [...]. ancha: true deja la tabla completa y se desliza de lado, con la primera columna fija. */
export function tabla({ titulo, columnas, filas, total, ancha, nota }) {
  const c = columnas.map((x, i) => ({ ...x, celular: x.celular || (i === 0 ? 'titulo' : i === columnas.length - 1 ? 'principal' : 'nota') }));
  const celda = (t, v, i) => crea(t, { clase: c[i].num ? 'num' : '', datos: { cel: c[i].celular, corto: c[i].corto ?? c[i].nombre, tono: v?.tono } }, cifra(v?.valor ?? v));
  return crea('div.v-tabla', { datos: { ancha: ancha ? '' : null }, tabindex: ancha ? 0 : null, role: ancha ? 'region' : null, 'aria-label': ancha ? titulo : null }, crea('table', null, titulo && crea('caption.v-lector', null, titulo),
    crea('thead', null, crea('tr', null, c.map((x) => crea('th', { scope: 'col', clase: x.num ? 'num' : '' }, x.nombre)))),
    crea('tbody', null, filas.map((f) => crea('tr', { 'aria-current': f.elegida ? 'true' : null, onclick: f.alTocar, tabindex: f.alTocar ? 0 : null, onkeydown: f.alTocar && ((ev) => { if (ev.key === 'Enter' && ev.target === ev.currentTarget) f.alTocar(ev); }), datos: { tocable: f.alTocar ? '' : null, tono: f.tono } }, (f.celdas || f).map((v, i) => celda('td', v, i))))),
    total && crea('tfoot', null, crea('tr', null, total.map((v, i) => celda('td', v, i))))), nota && crea('p.v-nota', null, nota));
}

/* ================================================================== la cuenta */
/** La cuenta a la vista: los sumandos y el total. renglones: [{ nombre, valor, nota }]; un valor negativo resta.
    total: { nombre, valor }. despues: [{ nombre, valor, tono }] son renglones contra los que se compara, como la nómina y lo que sobra.
    Si los números no suman el total, lo dice en la consola: así se nota al construir. */
export function cuenta({ renglones, total, despues, nota }) {
  if (total && typeof total.valor === 'number' && renglones.every((r) => typeof r.valor === 'number')) {
    const s = renglones.reduce((t, r) => t + r.valor, 0); if (Math.abs(s - total.valor) > 1.01) console.error(`cuenta: «${total.nombre}» dice ${total.valor} y los renglones suman ${s}`);
  }
  const fila = (r, clase) => crea(`div.${clase}`, { datos: { tono: r.tono } }, crea('dt', null, r.nombre, r.nota && crea('small', null, r.nota)), crea('dd', null, cifra(r.valor)));
  return crea('div.v-cuenta', null, crea('dl', null, renglones.map((r) => fila(r, 'v-c-renglon')), total && fila(total, 'v-c-total'), (despues || []).map((r) => fila(r, 'v-c-despues'))), nota && crea('p.v-nota', null, nota));
}
/** El botón «Ver la cuenta», que abre los sumandos en una hoja. Recibe lo mismo que cuenta(), más titulo y sub. */
export function verCuenta({ texto = 'Ver la cuenta', titulo = 'La cuenta', sub, enLinea, ...o }) {
  const alTocar = () => abreHoja({ titulo, sub, cuerpo: panel({}, cuenta(o)) });
  return crea('button.v-enlace', { type: 'button', clase: enLinea ? 'en-linea' : '', onclick: alTocar }, icono('cuenta'), texto);
}

/* ================================================================== hoja que sube y aviso */
let hojaViva = null, dondeAvisa = null;
/* Con una hoja abierta, el botón de regresar del teléfono y del navegador la cierra y la persona se queda en su pantalla. Para eso, al abrirla se aparta un paso
   en el historial, con la misma dirección y con lo que la página ya guardaba en history.state. Cuando la persona cierra la hoja con la tache, con Esc, tocando
   afuera o jalándola, ese paso se quita. Cuando la cierra una liga o un botón de adentro, no: quitarlo tarda un instante y se cruzaría con la liga. Ahí se queda
   gastado: la siguiente hoja lo usa y, si no hay otra, el botón de regresar se lo salta solo. */
let estaba = globalThis.location?.href, seQuita = false;
const apartaRegreso = () => {
  const h = globalThis.history; if (typeof h?.pushState !== 'function') return;
  try { estaba = location.href; if (h.state?.vHoja === 'arriba') return; h.replaceState({ ...h.state, vHoja: 'abajo' }, ''); h.pushState({ ...h.state, vHoja: 'arriba' }, ''); } catch { /* hay visores que no dejan tocar el historial: la hoja abre igual */ }
};
globalThis.addEventListener?.('popstate', (ev) => {
  const misma = estaba === location.href; estaba = location.href;
  if (seQuita) { seQuita = false; if (misma) { if (hojaViva) apartaRegreso(); return; } }       // si mientras tanto se abrió otra hoja, le toca su propio paso
  if (!misma || ev.state?.vHoja !== 'abajo') return;
  if (!hojaViva) return history.back();
  // Es el mismo paso que la flecha de la hoja. Reponemos el único paso reservado, sin apilar entradas.
  const flecha = hojaViva.dialogo.querySelector('.v-hoja-cab .v-cierra.regresa');
  if (flecha) { apartaRegreso(); flecha.click(); }
  else hojaViva.cierra();
});
globalThis.addEventListener?.('hashchange', () => { estaba = location.href; seQuita = false; });
const quitaRegreso = () => { if (!hojaViva && globalThis.history?.state?.vHoja === 'arriba') { seQuita = true; history.back(); } };
const pon_ = (caja, ...hijos) => caja.replaceChildren(...hijos.flat(Infinity).filter((x) => x != null && x !== false));
/** Sube una hoja desde abajo; en la computadora sale al centro. Devuelve { cierra, dialogo, pon }. Se cierra con su tache, tocando afuera, con Esc, jalándola hacia
    abajo o con el botón de regresar.
    { titulo, sub, imagen, cara, cuerpo: nodo o [nodos], botones: [boton], alCerrar, ancha }
    pon({ titulo, sub, cuerpo, botones, regresar }) cambia lo de adentro sin cerrarla, para una hoja de varios pasos. regresar es una función
    y pone la flecha de regreso. El título y el subtítulo que no se den se quedan; los botones y la flecha se quitan. */
export function abreHoja({ titulo, sub, imagen: foto, cara, cuerpo, botones, alCerrar, ancha }) {
  cierraHoja(true);
  const abrio = document.activeElement?.closest('[data-foco]')?.dataset.foco;
  const cab = crea('header.v-hoja-cab'), dentro = crea('div.v-hoja-cuerpo'), avisos = crea('div.v-hoja-avisos'), pie = crea('footer.v-hoja-pie');   // un aviso sale arriba de los botones del final, midan lo que midan
  const d = crea('dialog.v-hoja', { clase: ancha ? 'ancha' : '', autofocus: true, tabindex: '-1' }, cab, dentro, avisos, pie);
  const arma = (o) => {
    titulo = o.titulo ?? titulo; sub = o.sub ?? sub;

    const lado = o.regresar ? crea('button.v-cierra.regresa', { type: 'button', 'aria-label': 'Regresar', onclick: () => o.regresar() }, icono('atras')) : cara ? crea('img.v-cara', { src: imagen(cara), alt: '' }) : foto && icono3d(foto);
    pon_(cab, lado, crea('div', null, crea('h2', null, titulo), sub && crea('p', null, sub)), crea('button.v-cierra', { type: 'button', 'aria-label': 'Cerrar', onclick: () => porMano() }, icono('cierra')));
    d.setAttribute('aria-label', cab.querySelector('h2').textContent);
    pon_(dentro, o.cuerpo); pon_(pie, o.botones); pie.hidden = !pie.childElementCount;
  };
  const pon = (o) => {
    if (ya) return;
    const teniaFoco = d.contains(document.activeElement);
    arma(o); dentro.scrollTop = 0; dibujaYa(dentro);
    if (teniaFoco && !d.contains(document.activeElement)) d.focus({ preventScroll: true });
    if (!quieto()) dentro.animate([{ opacity: 0, transform: `translateX(${o.regresar ? 14 : -14}px)` }, { opacity: 1, transform: 'none' }], { duration: 220, easing: 'cubic-bezier(.22,1,.36,1)' });
  };
  arma({ cuerpo, botones });
  let ya = false;
  const cierra = (deGolpe) => {
    if (ya) return; ya = true; if (hojaViva?.dialogo === d) hojaViva = null; d.classList.remove('arriba', 'jalando'); mudaAviso(document.body, avisos);
    dejaTeclado();
    const fin = () => {
      d.close(); d.remove(); alCerrar?.();
      // Al cambiar de semana se reconstruye el encabezado y el navegador ya no encuentra el botón original.
      if (!hojaViva && abrio && document.activeElement === document.body) {
        document.querySelector(`[data-foco="${CSS.escape(abrio)}"]`)?.focus({ preventScroll: true });
      }
    }; deGolpe === true || quieto() ? fin() : setTimeout(fin, 300);
  };
  const porMano = () => { if (!ya) { cierra(); quitaRegreso(); } };
  d.addEventListener('cancel', (ev) => { ev.preventDefault(); porMano(); });
  d.addEventListener('click', (ev) => { if (ev.target === d) porMano(); });
  // en el celular se baja jalando de la cabeza
  let y0 = null;
  cab.addEventListener('pointerdown', (ev) => { if (ev.target.closest('button') || innerWidth >= 700) return; y0 = ev.clientY; d.classList.add('jalando'); cab.setPointerCapture(ev.pointerId); });
  cab.addEventListener('pointermove', (ev) => { if (y0 != null) d.style.setProperty('--jala', `${Math.max(0, ev.clientY - y0)}px`); });
  const suelta = (ev) => { if (y0 == null) return; const baja = ev.clientY - y0; y0 = null; d.classList.remove('jalando'); if (baja > 110) porMano(); else d.style.setProperty('--jala', '0px'); };
  cab.addEventListener('pointerup', suelta); cab.addEventListener('pointercancel', suelta);
  const dejaTeclado = ajustaAlTeclado(d, dentro);
  document.body.append(d); d.showModal(); apartaRegreso(); d.focus({ preventScroll: true }); dibujaYa(d); d.getBoundingClientRect(); d.classList.add('arriba');
  hojaViva = { cierra, dialogo: d, pon }; dondeAvisa = avisos; mudaAviso(avisos, document.body);
  return hojaViva;
}
// El anillo del foco es para quien se mueve con el teclado. Después de escribir en una hoja, Safari también lo pinta en el botón que la abrió, aunque se use el dedo.
globalThis.addEventListener?.('pointerdown', (ev) => document.documentElement.toggleAttribute('data-dedo', ev.pointerType === 'touch'), true);
globalThis.addEventListener?.('keydown', (ev) => { if (ev.key === 'Tab' || ev.key.startsWith('Arrow')) document.documentElement.removeAttribute('data-dedo'); }, true);
// En el teléfono el teclado puede achicar sólo el área visible. El pie debe seguir encima del teclado.
// Al hacer zoom no se mueve la hoja. El navegador deja recorrerla libremente.
// Safari recorre la pantalla de atrás para hacerle lugar al teclado y ahí la deja. Al bajar el teclado, regresa a donde estaba.
function ajustaAlTeclado(d, cuerpo) {
  const pantalla = globalThis.visualViewport;
  if (!pantalla) return () => {};
  const estaba = scrollY, en = location.hash; let pendiente;
  const regresa = () => { if (location.hash === en && scrollY !== estaba) scrollTo({ top: estaba, behavior: 'instant' }); };
  function ajusta() {
    const campo = document.activeElement;
    const cambia = pantalla.scale === 1 && innerHeight - pantalla.height > 100 &&
      (d.contains(campo) && campo.matches('textarea, input, [contenteditable=true]') || d.hasAttribute('data-teclado'));
    const habia = d.hasAttribute('data-teclado'); d.toggleAttribute('data-teclado', cambia);
    if (!cambia) { if (habia && pantalla.scale === 1) regresa(); return; }
    d.style.setProperty('--alto-visible', `${pantalla.height}px`);
    d.style.setProperty('--borde-visible', `${Math.max(0, innerHeight - pantalla.height - pantalla.offsetTop)}px`);
    if (!cuerpo.contains(campo)) return;
    const r = campo.getBoundingClientRect(), c = cuerpo.getBoundingClientRect();
    if (r.top < c.top || r.height > c.height) cuerpo.scrollTop += r.top - c.top - 6;
    else if (r.bottom > c.bottom) cuerpo.scrollTop += r.bottom - c.bottom + 6;
  }
  const mueve = () => { cancelAnimationFrame(pendiente); pendiente = requestAnimationFrame(ajusta); };
  pantalla.addEventListener('resize', mueve); pantalla.addEventListener('scroll', mueve); d.addEventListener('focusin', mueve);
  return () => {
    cancelAnimationFrame(pendiente); if (d.hasAttribute('data-teclado')) regresa();
    pantalla.removeEventListener('resize', mueve); pantalla.removeEventListener('scroll', mueve); d.removeEventListener('focusin', mueve);
  };
}
export const cierraHoja = (deGolpe) => hojaViva?.cierra(deGolpe);

let relojAviso;
/* Una hoja tapa todo lo demás. Por eso el aviso que ya estaba en la pantalla se pasa a la hoja que se abre, y el que salió en una hoja se queda en la pantalla cuando se cierra. */
function mudaAviso(a, de) {
  const x = [...de.children].find((y) => y.classList.contains('v-aviso')); if (!x) return;
  x.style.bottom = ''; a.append(x); if (a !== document.body) globalThis.requestAnimationFrame?.(() => libra(x));
}
/* En una hoja, el aviso sale arriba de los botones del final. Si ahí cae sobre algo que se toca, sube hasta librarlo; si no hay lugar, se queda abajo. Se mide un
   cuadro después, porque lo que se acaba de tocar puede agregar algo a la hoja, como la pregunta «¿Ya lo mandaste?». */
function libra(a) {
  const dentro = a.closest('.v-hoja-avisos')?.previousElementSibling; if (!dentro) return;
  const k = dentro.getBoundingClientRect(), de = parseFloat(getComputedStyle(a).bottom), abajo = k.bottom - de, alto = a.offsetHeight, medio = (k.left + k.right) / 2, ancho = a.offsetWidth / 2; let sube = 0;
  const tocan = [...dentro.querySelectorAll('button, a, input, textarea:focus, select, summary')].map((x) => x.getBoundingClientRect()).filter((r) => r.width && r.top < k.bottom && r.bottom > k.top && r.left < medio + ancho && r.right > medio - ancho).sort((p, q) => q.bottom - p.bottom);
  for (const r of tocan) if (r.top < abajo - sube + 6 && r.bottom > abajo - sube - alto - 6) sube = abajo - r.top + 8;
  if (sube && abajo - sube - alto > k.top) a.style.bottom = `${de + sube}px`;
}
/** Quita el aviso que esté puesto, por ejemplo cuando su «Deshacer» ya no viene al caso. */
export const quitaAviso = () => { document.querySelector('.v-aviso')?.remove(); clearTimeout(relojAviso); };
/** Un aviso que se va solo. Con deshacer, trae su botón: aviso('Quedó anotada la llamada', { deshacer: () => … }). */
export function aviso(texto, { deshacer, tono } = {}) {
  document.querySelector('.v-aviso')?.remove(); clearTimeout(relojAviso);
  const a = crea('div.v-aviso', { role: 'status', datos: { tono } }, tono && icono(DE_TONO[tono]), crea('span', null, texto), deshacer && crea('button', { type: 'button', onclick: () => { a.remove(); deshacer(); } }, 'Deshacer'));
  a.onclick = (ev) => { if (!ev.target.closest?.('button, a')) a.remove(); };                       // tocarlo lo quita, por si tapa algo
  (hojaViva ? dondeAvisa : document.body).append(a); a.getBoundingClientRect(); a.classList.add('se-ve'); if (hojaViva) globalThis.requestAnimationFrame?.(() => libra(a));
  relojAviso = setTimeout(() => { a.classList.remove('se-ve'); setTimeout(() => a.remove(), 300); }, deshacer ? 5200 : 3000);
  return a;
}
/** Un estado vacío: dice qué falta y qué hacer. Lleva imagen (3D) o icono. */
export const vacio = ({ imagen: foto, icono: i, titulo, texto, boton: bt }) => crea('div.v-vacio', null, foto ? icono3d(foto, 'grande') : i && crea('span.v-vacio-icono', null, icono(i)), crea('b', null, titulo), texto && crea('p', null, texto), bt && (bt instanceof Node ? bt : boton({ tipo: 'suave', ...bt })));
/** Mientras algo tarda: renglones grises, no una rueda. */
export const espera = (n = 3, texto = 'Cargando') => crea('div.v-espera', { role: 'status', 'aria-label': texto }, Array.from({ length: n }, () => crea('i')));

/* ================================================================== mensajes, ensayos y la hoja para mandar */
/** La liga de WhatsApp con el texto puesto y sin número: ahí se escoge a quién se le manda. */
export const ligaWhatsApp = (texto) => `https://wa.me/?text=${encodeURIComponent(texto)}`;
/** Un mensaje listo para mandar, que se puede corregir. medios: ['whatsapp', 'copiar']. El botón abre WhatsApp con
    el texto puesto, o lo copia, y luego llama a alMandar(medio, texto). */
export function mensaje({ texto, medio = 'whatsapp', asunto, alMandar, medios = ['whatsapp', 'copiar'] }) {
  const area = crea('textarea', { 'aria-label': 'Mensaje', rows: 8 }, texto), NOMBRE = { whatsapp: ['WhatsApp', 'mensaje', 'verde'], correo: ['Correo', 'correo', 'fuerte'], copiar: ['Copiar', 'copia', 'suave'] };
  return crea('div.v-mensaje', { datos: { medio } }, asunto && crea('p.v-asunto', null, 'Asunto: ', crea('b', null, asunto)), crea('div.v-mensaje-papel', null, area),
    crea('div.v-dos', null, medios.map((m) => boton({ texto: NOMBRE[m][0], icono: NOMBRE[m][1], tipo: NOMBRE[m][2], alTocar: async () => {
      if (m === 'copiar') { const ok = await copia(area.value); aviso(ok ? 'Mensaje copiado' : 'No se pudo copiar. Selecciona el texto y cópialo.', { tono: ok ? 'bien' : 'mal' }); if (!ok) return; }
      else abreLiga(ligaWhatsApp(area.value));
      alMandar?.(m, area.value);
    } }))));
}
const abreLiga = (href) => { const a = crea('a', { href, target: '_blank', rel: 'noopener' }); document.body.append(a); a.click(); a.remove(); };
/** El ensayo de una llamada o una negociación. con: { nombre, texto, cara o siglas }. turnos: [{ mio, texto }]. respuestas: [{ texto, alTocar }]. */
export const platica = ({ con, turnos, respuestas, pensando }) => crea('div.v-platica', null, con && crea('header', null, con.cara ? crea('img.v-cara', { src: imagen(con.cara), alt: '' }) : con.siglas && crea('span.v-siglas.chica', { 'aria-hidden': 'true' }, con.siglas), crea('div', null, crea('b', null, con.nombre), crea('span', null, con.texto))),
  crea('div.v-hilo', { 'aria-live': 'polite' }, turnos.map((t) => crea('p', { clase: t.mio ? 'mio' : '' }, t.texto)), pensando && crea('p.v-pensando', { 'aria-label': 'Escribiendo' }, crea('i'), crea('i'), crea('i'))),
  respuestas && crea('div.v-respuestas', null, respuestas.map((r) => crea('button', { type: 'button', onclick: r.alTocar }, r.texto))));

/** Una página para imprimir, guardar como PDF o mandar. secciones: [{ titulo, cuerpo: nodo, texto o [nodos] }]. ejemplo: null quita el letrero de arriba, logo: false
    quita el logotipo del final y pie: null quita el final completo. */
export function papel({ titulo, fecha, empresa, ejemplo = globalThis.PRECIOS_LETRERO || null, entrada, secciones = [], pie, logo = true }) {
  return crea('article.v-papel', { datos: { logo: logo ? null : 'no' } }, crea('header', null, crea('div', null, crea('h2', null, titulo), crea('p', null, empresa ? [empresa, fecha].filter(Boolean).join(', ') : fecha?.replace(/^\p{Ll}/u, (x) => x.toUpperCase()))), ejemplo && crea('span.v-ejemplo', null, ejemplo)),
    entrada && crea('p.v-papel-entrada', null, entrada), secciones.map((s) => crea('section', null, s.titulo && crea('h3', null, s.titulo), lista_(s.cuerpo).map((x) => (typeof x === 'string' ? crea('p', null, x) : x)))),
    pie !== null && crea('footer', null, crea('span', null, pie || 'Hecho con una app de Anotado'), crea('img', { src: imagen('logo'), alt: 'Anotado', width: 66, height: 16 })));
}
/** Los botones de esa página. texto es la versión que se copia o se manda por WhatsApp. */
export function mandar({ hoja, texto }) {
  return crea('div.v-mandar', null,
    crea('a.v-boton.verde', { href: ligaWhatsApp(texto), target: '_blank', rel: 'noopener' }, icono('mensaje'), crea('span', null, 'WhatsApp')),
    boton({ texto: 'Copiar', icono: 'copia', alTocar: async () => { const ok = await copia(texto); aviso(ok ? 'Texto copiado' : 'No se pudo copiar', { tono: ok ? 'bien' : 'mal' }); } }),
    boton({ texto: 'Imprimir', icono: 'imprime', alTocar: () => imprime(hoja) }));
}
/** Imprime solo esa hoja: lo demás de la página no sale. */
export function imprime(hoja) {
  const marco = crea('div.v-impresion', null, hoja.cloneNode(true)); document.body.append(marco); document.documentElement.classList.add('v-imprimiendo');
  // en el iPhone, afterprint llega antes de que termine de armar la página: se espera un segundo para quitarla
  addEventListener('afterprint', () => setTimeout(() => { marco.remove(); document.documentElement.classList.remove('v-imprimiendo'); }, 1000), { once: true }); print();
}
export async function copia(t) {
  try { await navigator.clipboard.writeText(t); return true; } catch {
    const anterior = document.activeElement, x = crea('textarea', { readonly: true, estilo: { position: 'fixed', opacity: 0 } }, t);
    (hojaViva?.dialogo || document.body).append(x);
    try { x.select(); return document.execCommand('copy'); }
    catch { return false; }
    finally { x.remove(); anterior?.focus({ preventScroll: true }); }
  }
}
