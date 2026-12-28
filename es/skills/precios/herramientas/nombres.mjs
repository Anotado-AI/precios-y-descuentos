#!/usr/bin/env node
// Para trabajar sin ver los nombres. Aquí está quién es quién, y de aquí salen los datos con que corren las órdenes del paquete.
//
//   node precios/herramientas/nombres.mjs                              cuántos hay, y si ya se pueden ver
//   node precios/herramientas/nombres.mjs --pon "1=14, 2=ninguno"      la persona dijo que la Duda 1 es el Cliente 14 y que la 2 no es ninguno
//
// Mientras datos/ajustes.json no diga { "la_ia_ve_nombres": true }, las órdenes no trabajan con los datos tal cual: antes de cualquier cuenta sacan una copia donde
// cada quien es «Cliente 14» o «Vendedor 3», y las líneas y los productos sin una clave con número, «Línea 2» y «Producto 7». Lo que alguien escribió a mano queda como
// «texto reservado». Las cifras son las mismas, y como la frase se escribe desde esa copia, no hay nombre que tapar. Qué puede salir está en ensena.mjs.
//
// La lista de quién es quién queda en datos/quien_es_quien.txt, para la persona. El número de cada quien no cambia de un mes a otro: los nuevos se agregan al final.
//
// Desde prepara_datos.mjs, para un archivo que trae el nombre escrito a mano y no la clave:
//   const quien = quienEs(clientes);          clientes: [{ id, nombre }]
//   quien('Nube Cuadrada')                    la clave, o nulo si no está claro. Lo que no está claro va a la lista, para que la persona lo diga
//   console.log(quien.dice());                cuántos reconoció y cuántos faltan
import { existsSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { RESERVADO, esClave, esDato, esEstado, plano } from './ensena.mjs';
import { COLUMNAS, TRATO } from './palabras.js';

export { esClave };
const PAQUETE = resolve(dirname(fileURLToPath(import.meta.url)), '..'), hay = (x) => x !== null && x !== undefined && x !== '';
export const LISTA = 'quien_es_quien.txt';

/** Todas las órdenes pasan por este archivo: aquí se avisa si Node es viejo, antes de que algo falle sin decir por qué. */
export const nodoViejo = (v) => (Number(v.split('.')[0]) >= 22 ? null : `Este paquete necesita Node 22 o más nuevo, y esta computadora tiene el ${v}. Baja de nodejs.org la versión que dice LTS, instálala y corre otra vez la orden.`);
const viejo = nodoViejo(process.versions.node); if (viejo) { console.log(viejo); process.exit(1); }

// ------------------------------------------------------------------ los errores, sin lo que traen los archivos
/** Un error que ya viene escrito para leerse y sin ningún dato de la persona. */
export const falla = (t) => { throw Object.assign(new Error(t), { propio: true }); };
/** Un error cualquiera puede traer pedazos del archivo. De esos se dice de qué tipo es y dónde pasó, y no qué traía. */
export function dilo(e) {
  if (e?.propio || (e?.name === 'ErrorDeApp' && !/[«"]/.test(e.message))) return e.message; if (e && veNombres()) return String(e.stack ?? e);
  const donde = String(e?.stack ?? '').split('\n').filter((x) => /^\s+at /.test(x)).slice(0, 3).map((x) => /([^/\\(]+:\d+):\d+\)?$/.exec(x)?.[1]).filter(Boolean), tipo = /^[A-Z_\d]+$/.test(e?.code ?? '') ? e.code : ['TypeError', 'ReferenceError', 'RangeError', 'SyntaxError', 'ErrorDeApp'].includes(e?.name) ? e.name : null;
  return `Falló por algo que no esperaba${tipo ? `: ${tipo}` : ''}.${donde.length ? ` Pasó en ${donde.join(', ')}.` : ''} Revisa ahí qué dato puede faltar o venir mal.`;
}
/** Corre una orden. Si falla, lo dice sin enseñar datos y termina con 1. */
export async function corre(f) { try { await f(); } catch (e) { console.log(dilo(e)); process.exitCode = 1; } }
export const seCorrio = (url) => !!process.argv[1] && existsSync(process.argv[1]) && realpathSync(process.argv[1]) === fileURLToPath(url);
/** Lee un archivo de datos. El error de Node copia un pedazo del archivo; éste no. */
export function leeJson(ruta) {
  const t = readFileSync(ruta, 'utf8').replace(/^\ufeff/, '');
  try { return JSON.parse(t); } catch (e) { const n = Number(/position (\d+)/.exec(e.message)?.[1]); falla(`No pude leer «${basename(ruta)}»: ${t.trim() ? `está mal escrito${Number.isFinite(n) && n > 0 ? `, cerca del renglón ${t.slice(0, n).split('\n').length}` : ''}. Vuelve a escribirlo con tu programa` : 'viene vacío'}.`); }
}
/** Solo un «true» escrito por la persona, o porque ella lo pidió, deja ver los nombres. */
export function veNombres(carpeta = 'datos') { const r = join(carpeta, 'ajustes.json'); if (!existsSync(r)) return false; try { return JSON.parse(readFileSync(r, 'utf8')).la_ia_ve_nombres === true; } catch { return false; } }

// ------------------------------------------------------------------ las palabras de un nombre
const parte = (t) => [...String(t ?? '').normalize('NFC').matchAll(/[\p{L}\d]+/gu)].map((m) => ({ o: m[0], p: plano(m[0]), i: m.index, f: m.index + m[0].length }));
const junto = (t) => parte(t).map((x) => x.p).join(' '), LIGAS = new Set(['de', 'del', 'la', 'el', 'los', 'las', 'y', 'e', 'en', 'a', 'al']);
const SOCIEDAD = /(?: (?:s ?a ?p ?i|s ?a ?b|s ?a|s ?de ?r ?l|s ?r ?l|s ?c|a ?c|s ?p ?r)(?: de (?:r ?l|r ?s|c ?v))*(?: (?:de )?c ?v)?(?: sofom| s ?f ?p| e ?n ?r)?)$/;
const sinSociedad = (n) => { let t = junto(n), a; do { a = t; t = t.replace(SOCIEDAD, ''); } while (t !== a); return t; };
const ABREVIADAS = { sta: 'santa', sto: 'santo', gpo: 'grupo', hnos: 'hermanos', cia: 'compania', rest: 'restaurante', dist: 'distribuidora', suc: 'sucursal', col: 'colonia', av: 'avenida' };
const palabrasDe = (n) => sinSociedad(n).split(' ').filter((w) => w && !LIGAS.has(w)).map((w) => ABREVIADAS[w] ?? w);
/** El giro y el rumbo los comparten muchas empresas: no distinguen a ninguna. */
const GIRO = /^(taller|llanter|refacc|transport|fletes?$|servicio|autoserv|constru|material|comerc|distrib|ferreter|tlapaler|papeler|abarrot|minisuper|super$|grupo|maquinar|renta|industri|product|aliment|agro|hotel|hostal|posada|meson|motel|cabana|restauran|cafeter|cafe$|cocina|fonda|taquer|pasteler|panader|lavander|banquet|evento|salon|club|spa$|gimnas|colegio|escuela|boutique|muebler|corporat|cooperat|sociedad|compania|empresa|negocio|tienda|almacen|proveed|import|export|sucursal|matriz|norte$|sur$|centro$|oriente$|poniente$|mexic|nacional|internac|hermano|san$|santa$|santo$)/;
const propias = (n) => palabrasDe(n).filter((w) => !GIRO.test(w));

// ------------------------------------------------------------------ la lista de la persona
const ARRIBA = 'Este archivo es para ti. Tu IA no lo abre: ella ve «Cliente 14», «Vendedor 3» o «Línea 2», y aquí ves quién es cada uno.', PREGUNTAS = 'Nombres que no supe de quién son. Dile a tu IA el número de la duda y de qué cliente es: «la 1 es el Cliente 14 y la 2 no es ninguno».';
/** De qué tablas se lleva número. De los productos, las líneas y las familias, solo de los que no traen una clave con número. */
const TIPOS = ['Cliente', 'Vendedor', 'Línea', 'Familia', 'Producto'], vacia = () => Object.fromEntries([...TIPOS, 'Duda'].map((k) => [k, []]));
function leeLista(carpeta) {
  const r = join(carpeta, LISTA), l = vacia(); if (!existsSync(r)) return l;
  for (const x of readFileSync(r, 'utf8').normalize('NFC').split(/\r?\n/)) { const m = /^(Cliente|Vendedor|Línea|Familia|Producto|Duda) (\d+)\t([^\t]*)(?:\t([^\t]*))?(?:\t([^\t]*))?/.exec(x); if (m) l[m[1]].push(m[1] === 'Duda' ? { n: +m[2], texto: m[3], es: m[4] ?? '', puede: m[5] ?? '' } : { n: +m[2], id: m[3], nombre: m[4] ?? '' }); }
  return l;
}
function escribeLista(carpeta, l) {
  // Lo que la persona haya apuntado en su lista se queda, al final
  const r = join(carpeta, LISTA), suyo = !existsSync(r) ? [] : readFileSync(r, 'utf8').normalize('NFC').split(/\r?\n/).filter((x) => x.trim() && x !== ARRIBA && x !== PREGUNTAS && !/^(?:Cliente|Vendedor|Línea|Familia|Producto|Duda) \d+\t/.test(x));
  const limpio = (x) => String(x ?? '').replace(/[\t\r\n]+/g, ' ').trim(), bloque = (que) => l[que].map((x) => `${que} ${x.n}\t${limpio(x.id)}\t${limpio(x.nombre)}`);
  mkdirSync(carpeta, { recursive: true });
  writeFileSync(r, `${[ARRIBA, ...TIPOS.flatMap((k) => ['', ...bloque(k)]), ...(l.Duda.length ? ['', PREGUNTAS, ...l.Duda.map((d) => `Duda ${d.n}\t${limpio(d.texto)}\t${d.es || 'por aclarar'}\t${limpio(d.puede)}`)] : []), ...(suyo.length ? ['', ...suyo] : [])].join('\n').replace(/\n{3,}/g, '\n\n').trimEnd()}\n`);
}
/** Les pone número a los que no tienen. Dice si cambió algo. */
function numera(l, que, gente) {
  const de = new Map(l[que].map((x) => [x.id, x])); let n = l[que].reduce((m, x) => Math.max(m, x.n), 0), cambio = false;
  for (const { id, nombre } of gente) { const k = String(id).replace(/[\t\r\n]+/g, ' ').trim(), x = de.get(k), suyo = String(nombre ?? '').replace(/[\t\r\n]+/g, ' ').trim(); if (!x) { n += 1; const y = { n, id: k, nombre: suyo || k }; de.set(k, y); l[que].push(y); cambio = true; } else if (suyo && suyo !== k && x.nombre !== suyo) { x.nombre = suyo; cambio = true; } }
  return cambio;
}

// ------------------------------------------------------------------ la copia con que trabajan las órdenes
/** Lo que se le dice a un vendedor de algo que falta y que alguien escribió con sus palabras. */
const SE_ACORDO = 'que se cumpla lo acordado', SUELTO = /^(?:Cliente|Vendedor|Línea|Familia|Producto) (?:\d+|sin número)(?: con espacios de más)?$/;
/** Qué tipo de clave trae cada campo, y cada tabla en su id. */
const DE_CAMPO = { cliente: 'Cliente', cuenta_con: 'Cliente', vendedor: 'Vendedor', producto: 'Producto', linea: 'Línea', otra_linea: 'Línea', familia: 'Familia' }, DE_TABLA = { clientes: 'Cliente', vendedores: 'Vendedor', productos: 'Producto', lineas: 'Línea', familias: 'Familia' };

/** Junta a los de unas tablas y les pone número. ve: true los deja como están. */
export function nombrador(tablas = {}, { ve = false, lista = vacia() } = {}) {
  const T = (k) => (Array.isArray(tablas?.[k]) ? tablas[k].filter(Boolean) : []), gente = Object.fromEntries(TIPOS.map((k) => [k, new Map()])), simple = (x) => ['string', 'number'].includes(typeof x);
  const pon = (que, id, nombre) => { if (!hay(id) || !simple(id) || (!['Cliente', 'Vendedor'].includes(que) && esClave(id))) return; const m = gente[que], k = String(id); if (!m.has(k) || (hay(nombre) && m.get(k) === k)) m.set(k, hay(nombre) ? String(nombre).trim() : m.get(k) ?? k); };
  // Una clave que también es el nombre de alguien, como «3K», no se enseña. Si a los clientes se les puso su nombre como clave, tampoco se enseña ninguna que lleve letras
  const conLetras = (x) => /\p{L}/u.test(String(x)), suyos = new Set(), sonNombres = {};
  for (const [t, que] of [['clientes', 'Cliente'], ['vendedores', 'Vendedor']]) { const v = T(t); for (const x of v) if (hay(x.nombre) && conLetras(x.nombre)) suyos.add(plano(x.nombre)); sonNombres[que] = v.length > 1 && v.filter((x) => hay(x.id) && !esClave(x.id)).length * 2 >= v.length; }
  const esNombre = (x) => suyos.has(plano(x)), claveQueSeVe = (que, x) => esClave(x) && !esNombre(x) && !(sonNombres[que] && conLetras(x));
  const refiere = (que, id) => { if (!SUELTO.test(id)) pon(que, id); };                    // «Cliente 14», escrito donde va una clave, no es otro cliente
  for (const c of T('clientes')) { pon('Cliente', c.id, c.nombre); refiere('Vendedor', c.vendedor); }
  for (const c of T('clientes')) refiere('Cliente', c.mismo_que);
  for (const [t, que] of Object.entries(DE_TABLA)) if (t !== 'clientes') for (const x of T(t)) { pon(que, x.id, x.nombre); if (t === 'productos') { refiere('Producto', x.mismo_que); refiere('Línea', x.linea); refiere('Familia', x.familia); } }
  for (const k of ['ventas', 'cargos', 'condiciones', 'solicitudes', 'cambios', 'historia']) for (const x of T(k)) for (const y of [x, ...(k === 'solicitudes' && Array.isArray(x.renglones) ? x.renglones.filter(Boolean) : [])]) for (const [campo, que] of Object.entries(DE_CAMPO)) for (const z of [y[campo]].flat()) if (z !== undefined && !(simple(z) && gente[que].has(String(z)))) refiere(que, z);
  const cambio = TIPOS.map((k) => numera(lista, k, [...gente[k]].map(([id, nombre]) => ({ id, nombre })))).some(Boolean);
  const norma = (id) => String(id).replace(/[\t\r\n]+/g, ' ').trim(), num = Object.fromEntries(TIPOS.map((k) => [k, new Map(lista[k].map((x) => [x.id, x]))])), suyo = (que, id) => num[que].get(norma(id));
  const suNumero = (que, id) => { const x = suyo(que, id); return x ? `${que} ${x.n}` : SUELTO.test(id) ? String(id) : `${que} sin número`; }, como = (que) => (id) => (ve ? suyo(que, id)?.nombre ?? String(id) : suNumero(que, id)), cliente = como('Cliente'), vendedor = como('Vendedor');
  /** Con su clave, para decir de quién se habla: «101 Hotel…» o «Cliente 14, clave 101». */
  const dice = (id) => (ve ? `${id} ${suyo('Cliente', id)?.nombre ?? ''}`.trim() : `${cliente(id)}${claveQueSeVe('Cliente', id) ? `, clave ${id}` : ''}`);

  // ---------- Cada valor, antes de hacer cualquier cuenta. Una clave que no se puede enseñar se cambia por su número en todas las tablas, para que se sigan encontrando
  const clave = (que, x) => (!hay(x) ? x : !simple(x) ? RESERVADO : (['Cliente', 'Vendedor'].includes(que) ? claveQueSeVe(que, x) : esClave(x)) ? x : `${suNumero(que, x)}${String(x) === norma(x) ? '' : ' con espacios de más'}`), nombre = (que, x) => (!hay(x.nombre) ? x.nombre : ['Cliente', 'Vendedor'].includes(que) || !esClave(x.id) ? suNumero(que, x.id) : `${que} ${norma(x.id)}`);
  const enOrden = (que) => { const m = new Map(); return (x, n = m.size + 1) => { const k = String(x); if (!m.has(k)) m.set(k, n); return `${que}-${m.get(k)}`; }; }, folio = enOrden('folio'), solicitud_ = enOrden('número');
  /** El número de una solicitud es una fecha y sus claves: «2026-08-20-121-13». Si trae otra cosa, sale su lugar en la tabla: «número-7». */
  const deFecha = (k) => /^\d{4}-\d{2}-\d{2}[-_]/.test(k) && k.slice(11).split(/[-_]/).every((y) => claveQueSeVe('Cliente', y) || /^(todo|plazo)$/i.test(y)), solicitud = (id) => (ve || !hay(id) || (simple(id) && (claveQueSeVe('Cliente', id) || deFecha(String(id)))) ? id : solicitud_(id)); if (!ve) T('solicitudes').forEach((s, i) => { if (solicitud(s.id) !== s.id) solicitud_(s.id, i + 1); });
  function valor(k, x) {
    if (Array.isArray(x)) return x.map((y) => valor(k, y)); if (x && typeof x === 'object') return fila(x); if (Object.hasOwn(DE_CAMPO, k)) return clave(DE_CAMPO[k], x); if (typeof x !== 'string' || !x.trim()) return x;
    if (k === 'falta') return [...new Set(x.split(/ y (?=que )/).map((y) => (esEstado(y) ? y : SE_ACORDO)))].join(' y '); if (k === 'folio') return !esNombre(x) && (esClave(x) || esDato(x)) ? x : folio(x);
    return esEstado(x) || (!esNombre(x) && (esDato(x) || (k === 'clave' && esClave(x)))) ? x : RESERVADO;
  }
  const fila = (x) => Object.fromEntries(Object.entries(x).map(([k, v]) => [k, valor(k, v)])), originales = new WeakMap();
  /** Las mismas tablas, sin nombres ni nada escrito a mano. Con permiso, las tablas tal cual. */
  function copia(t) {
    if (ve || !t || typeof t !== 'object') return t;
    return Object.fromEntries(Object.entries(t).map(([k, v]) => [k, !Array.isArray(v) ? valor(k, v) : v.map((x) => { if (!x || typeof x !== 'object') return valor(k, x); const que = DE_TABLA[k], y = fila(x); if (que) { y.id = clave(que, x.id); if ('nombre' in x) y.nombre = nombre(que, x); if ('mismo_que' in x) y.mismo_que = clave(que, x.mismo_que); } else if (k === 'solicitudes') y.id = solicitud(x.id); originales.set(y, x); return y; })]));
  }
  /** El renglón de verdad de uno de la copia. Solo para comparar nombres y escritos por dentro: lo que se lea de aquí no se imprime. */
  const original = (x) => originales.get(x) ?? x;
  /** Las palabras de los nombres completos y de las líneas, con lo que se pone en su lugar, para leer un cuaderno: «18% en Línea 2». */
  const conocidos = () => { const m = new Map(), mete = (t, pone) => { const w = parte(t).map((x) => x.p), k = w.join(' '); if ((k.length > 2 || /\d/.test(k)) && !/^[\d ]+$/.test(k)) m.set(k, m.has(k) && m.get(k)[1] !== pone ? [w, '[…]'] : [w, pone]); }; for (const que of ['Cliente', 'Vendedor', 'Línea', 'Familia']) for (const x of lista[que]) for (const y of new Set([x.nombre, ...(que === 'Cliente' ? [sinSociedad(x.nombre)] : []), ...(esClave(x.id) ? [] : [x.id])])) if (['Cliente', 'Vendedor'].includes(que) || parte(y).some((z) => !TRATO.has(z.p) && !COLUMNAS.has(z.p))) mete(y, `${que} ${x.n}`); return [...m.values()].sort((a, b) => b[0].length - a[0].length); };
  /** «Cliente 14», como lo escribe la IA en prepara_datos.mjs, vuelve a ser su clave. */
  const claveDe = (x) => { const m = typeof x === 'string' && /^(Cliente|Vendedor|Línea|Familia|Producto) (\d+)$/.exec(x.normalize('NFC').trim()); if (!m) return x; const y = lista[m[1]].find((z) => z.n === +m[2]); return y ? y.id : falla(`No hay ${x.trim()} en la lista de quién es quién.`); };
  return { ve, esNombre: (x) => !ve && esNombre(x), cliente, vendedor, dice, solicitud, copia, original, conocidos, claveDe, lista, cambio, cuantos: { clientes: lista.Cliente.length, vendedores: lista.Vendedor.length } };
}

/** El nombrador de unos datos, con los números de siempre. Deja la lista junto a los datos, menos cuando son los del paquete. */
export function abreNombres(tablas, carpeta = 'datos', { escribe = true } = {}) {
  const ajena = `${resolve(carpeta)}${sep}`.startsWith(`${PAQUETE}${sep}`), N = nombrador(tablas, { ve: !ajena && veNombres(carpeta), lista: ajena ? undefined : leeLista(carpeta) });
  if (escribe && !ajena && N.cambio) escribeLista(carpeta, N.lista);
  return N;
}
/** El nombrador antes de tener datos, con lo que ya haya. Sirve para leer archivos. */
export function nombresDeAhora(carpeta = 'datos', opciones = {}) { const r = join(carpeta, 'empresa.json'); let t = {}; if (existsSync(r)) try { t = JSON.parse(readFileSync(r, 'utf8')); } catch { /* se lee sin conocer a nadie: tapa más, no menos */ } return abreNombres(t, carpeta, opciones); }

// ------------------------------------------------------------------ de quién es un nombre escrito a mano
function cerca(a, b, tope) { if (Math.abs(a.length - b.length) > tope) return false; let antes = Array.from({ length: b.length + 1 }, (_, i) => i); for (let i = 1; i <= a.length; i += 1) { const va = [i]; for (let k = 1; k <= b.length; k += 1) va[k] = Math.min(antes[k] + 1, va[k - 1] + 1, antes[k - 1] + (a[i - 1] === b[k - 1] ? 0 : 1)); if (Math.min(...va) > tope) return false; antes = va; } return antes[b.length] <= tope; }
const abrevia = (a, b) => a === b || (a.length > 2 && b.startsWith(a)) || (b.length > 2 && a.startsWith(b));
/** { id, seguro } o { id: null, puede: [ids] }. Seguro: todas sus palabras están en un solo cliente. */
export function masParecido(nombre, gente) {
  const w = palabrasDe(nombre), corto = sinSociedad(nombre); if (!w.length) return { id: null, puede: [] };
  const exacto = gente.filter((c) => sinSociedad(c.nombre) === corto || String(c.id).toUpperCase() === String(nombre).trim().toUpperCase()); if (exacto.length === 1) return { id: exacto[0].id, seguro: true };
  const peso = (x) => (GIRO.test(x) || x.length < 3 ? 0.3 : 1), total = w.reduce((s, x) => s + peso(x), 0);
  const p = gente.map((c) => { const suyas = palabrasDe(c.nombre); let n = 0, todas = true, algo = false; for (const x of w) { const y = suyas.find((z) => abrevia(x, z)), casi = y ?? (x.length > 4 ? suyas.find((z) => cerca(x, z, x.length > 7 ? 2 : 1)) : undefined); if (y) n += peso(x); else { todas = false; if (casi) n += peso(x) * 0.8; } if (casi && !GIRO.test(x)) algo = true; } return { id: c.id, n: n / total - suyas.length / 1000, todas, algo }; }).filter((x) => x.algo && x.n > 0.45).sort((a, b) => b.n - a.n);
  const enteros = p.filter((x) => x.todas); if (enteros.length === 1) return { id: enteros[0].id, seguro: true };
  return { id: null, puede: (enteros.length ? enteros : p).slice(0, 3).map((x) => x.id) };
}
/** Para un archivo que trae nombres y no claves. Lo que no está claro queda en la lista como «Duda 1», con los que se le parecen, y sale nulo hasta que la persona conteste. */
export function quienEs(gente, { carpeta = 'datos', que = 'Cliente' } = {}) {
  const l = leeLista(carpeta), van = gente.filter((x) => hay(x?.id) && !hay(x.mismo_que)); if (numera(l, que, van)) escribeLista(carpeta, l);
  const N = new Map(l[que].map((x) => [x.id, x.n])), deN = new Map(l[que].map((x) => [x.n, x.id])), listos = new Map(), faltan = new Set(); let si = 0;
  const f = (nombre) => {
    const t = String(nombre ?? '').replace(/\s+/g, ' ').trim(); if (!t) return null; if (listos.has(t)) return listos.get(t);
    const m = masParecido(t, van); let id = m.seguro ? m.id : null;
    if (id === null) {
      let d = l.Duda.find((x) => junto(x.texto) === junto(t)); if (!d) { d = { n: l.Duda.reduce((a, x) => Math.max(a, x.n), 0) + 1, texto: t, es: '', puede: m.puede.length ? `puede ser ${m.puede.map((x) => `${que} ${N.get(String(x))}, ${van.find((y) => y.id === x).nombre}`).join(' · ')}` : 'no se parece a ninguno' }; l.Duda.push(d); escribeLista(carpeta, l); }
      const n = /^(?:Cliente|Vendedor) (\d+)$/.exec(d.es); if (n) id = deN.get(+n[1]) ?? null; else if (d.es !== 'ninguno') faltan.add(d.n);
    }
    if (id !== null) si += 1; listos.set(t, id); return id;
  };
  f.faltan = () => [...faltan].sort((a, b) => a - b);
  f.dice = () => { const v = f.faltan(); return `Reconocí ${si} ${si === 1 ? 'nombre' : 'nombres'}.${v.length ? ` No sé de quién ${v.length === 1 ? 'es la Duda' : 'son las Dudas'} ${v.join(', ')}: pídele a la persona que abra ${carpeta}/${LISTA} y te diga de qué cliente es cada una. Lo que conteste va en nombres.mjs --pon.` : ''}`; };
  return f;
}
/** Guarda lo que contestó la persona: "1=14, 2=ninguno". */
export function ponRespuestas(texto, { carpeta = 'datos' } = {}) {
  const l = leeLista(carpeta), van = String(texto ?? '').split(/[,;\n]+/).map((x) => x.trim()).filter(Boolean).map((x) => { const m = /^(?:duda\s*)?(\d+)\s*[=:]\s*(?:(cliente|vendedor)\s*)?(\d+|ninguno|nadie)$/i.exec(x); if (!m) falla('Escríbelo así: --pon "1=14, 2=ninguno". El primer número es el de la duda y el segundo, el del cliente en la lista.'); const d = l.Duda.find((y) => y.n === +m[1]) ?? falla(`No hay una Duda ${m[1]} en la lista.`), que = /^v/i.test(m[2] ?? '') ? 'Vendedor' : 'Cliente'; if (/^\d/.test(m[3]) && !l[que].some((y) => y.n === +m[3])) falla(`No hay ${que} ${m[3]} en la lista.`); return [d, /^\d/.test(m[3]) ? `${que} ${m[3]}` : 'ninguno']; });
  if (!van.length) falla('Di cuál es cada una: --pon "1=14, 2=ninguno".');
  for (const [d, es] of van) d.es = es; escribeLista(carpeta, l); return { puestas: van.length, faltan: l.Duda.filter((d) => !d.es || d.es === 'por aclarar').map((d) => d.n) };
}

if (seCorrio(import.meta.url)) await corre(() => {
  const a = process.argv.slice(2), k = a.indexOf('--pon');
  if (k >= 0) { const r = ponRespuestas(a[k + 1]); console.log(`Quedó${r.puestas === 1 ? '' : 'n'} ${r.puestas} ${r.puestas === 1 ? 'respuesta' : 'respuestas'}.${r.faltan.length ? ` Falta${r.faltan.length === 1 ? ' la Duda' : 'n las Dudas'} ${r.faltan.join(', ')}.` : ''} Corre otra vez prepara_datos.mjs.`); return; }
  const N = nombresDeAhora(), n = N.cuantos, d = N.lista.Duda.filter((x) => !x.es || x.es === 'por aclarar').map((x) => x.n);
  console.log(N.ve ? 'La persona dejó ver los nombres: datos/ajustes.json dice "la_ia_ve_nombres": true.' : 'Los nombres están ocultos.');
  console.log(n.clientes || n.vendedores ? `Hay ${n.clientes} clientes y ${n.vendedores} vendedores. Quién es cada uno está en datos/${LISTA}, para la persona.${d.length ? ` Le falta contestar ${d.length === 1 ? 'la Duda' : 'las Dudas'} ${d.join(', ')}.` : ''}` : 'Todavía no hay datos.');
});
