#!/usr/bin/env node
// Guarda copias de lo que es de la persona, escribe sus datos sin perder lo que había y deshace un cambio sin mover lo demás.
//
//   node precios/herramientas/respaldo.mjs guarda antes de cambiar Margen      hace una copia ahora, y adentro apunta para qué
//   node precios/herramientas/respaldo.mjs lista                               las copias, qué trae cada una y qué ha cambiado desde entonces
//   node precios/herramientas/respaldo.mjs regresa datos                       deshace el último cambio en los datos, y nada más
//   node precios/herramientas/respaldo.mjs regresa 3 pantallas                 deja las pantallas como estaban en la copia 3
//   node precios/herramientas/respaldo.mjs capturas "datos/capturas (1).json"  pone en datos/ el archivo de «Guardar una copia»
//
// Cada parte se regresa por separado:
//   datos       datos/empresa.json              capturas    datos/capturas.json, lo que ella anotó en la app
//   programa    prepara_datos.mjs               pantallas   la carpeta app/, con las pantallas que cambiaron
//   colores     datos/mia.css                   todo        las cinco
//
// Desde prepara_datos.mjs:  import { escribeDatos } from './precios/herramientas/respaldo.mjs';
//                           console.log(escribeDatos({ empresa, datos_hasta, ventas, … }));
//
// Las copias van en respaldos/precios/, afuera del paquete. Ninguna se borra sola, y antes de regresar una se guarda lo que había. No traen datos/ajustes.json ni la
// lista de quién es quién, porque deshacer un dato no cambia un permiso ni el número de un cliente.
//
// Las que hizo este programa están en respaldos/precios/lista_de_copias.json, con su huella. Un archivo que no está en esa lista, o que alguien cambió después, es de
// la persona aunque se llame igual: no se regresa, no se borra y no se escribe encima. Tampoco se toca un empresa.json o un capturas.json que no sea de esta app.
import { createHash, randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, unlinkSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { trato } from './ensena.mjs';
import { abreNombres, corre, falla, leeJson, nombresDeAhora, seCorrio } from './nombres.mjs';
import { sinAcentos } from '../motor/comun.js';
import { deVendedor } from './entradas.js';

const APP = 'precios', NOMBRE = /^precios_(\d{4,})_.*\.json$/, ES_LISTA = 'lista de copias de Precios', huella = (x) => createHash('sha256').update(x).digest('hex');
/** Lo que se guarda, por parte. Cada archivo lleva un nombre en la copia: los de datos/ y prepara_datos.mjs, el suyo; las pantallas, su dirección desde app/. */
const PARTES = { datos: 'los datos', capturas: 'lo que se anotó en la app', programa: 'prepara_datos.mjs', pantallas: 'las pantallas de app/', colores: 'los colores de mia.css' }, SUYOS = { 'empresa.json': 'datos', 'capturas.json': 'capturas', 'prepara_datos.mjs': 'programa', 'mia.css': 'colores' };
/** De app/ solo cuentan los archivos que una pantalla puede usar. Una foto o un Excel que la persona dejó ahí no se guarda ni se quita. */
const DE_PANTALLA = /^app\/(?:.+\.(?:js|css|woff2)|plantillas\.json|piezas\/.+\.webp)$/;
const parteDe = (k) => SUYOS[k] ?? (DE_PANTALLA.test(k) && !k.includes('\\') && k.split('/').every((x) => x && !x.startsWith('.')) ? 'pantallas' : null), junta = (v) => (v.length < 2 ? v.join('') : `${v.slice(0, -1).join(', ')} y ${v.at(-1)}`);
export const dondeVan = (carpeta = 'datos') => join(dirname(resolve(carpeta)), 'respaldos', APP);
const suLugar = (carpeta, k) => (k === 'prepara_datos.mjs' || k.startsWith('app/') ? join(dirname(resolve(carpeta)), k) : join(carpeta, k));
/** Un texto se guarda como texto. Una imagen, como { base64 }. */
const abre = (ruta) => { const b = readFileSync(ruta), t = b.toString('utf8'); return Buffer.from(t, 'utf8').equals(b) ? t : { base64: b.toString('base64') }; }, esArchivo = (x) => typeof x === 'string' || typeof x?.base64 === 'string', mismo = (a, b) => a === b || (a?.base64 !== undefined && a.base64 === b?.base64);
function loQueHay(carpeta) {
  const de = (d) => { const r = suLugar(carpeta, `${d}/`); return existsSync(r) ? readdirSync(r, { withFileTypes: true }).filter((x) => !x.name.startsWith('.') && x.name !== 'node_modules').flatMap((x) => (x.isDirectory() ? de(`${d}/${x.name}`) : x.isFile() ? [`${d}/${x.name}`] : [])) : []; };
  return Object.fromEntries([...Object.keys(SUYOS).filter((k) => existsSync(suLugar(carpeta, k))), ...de('app').filter(parteDe).sort()].map((k) => [k, abre(suLugar(carpeta, k))]));
}
/** Las partes en que una copia es distinta de lo que hay. De la parte que una copia no trae no se dice nada. */
const distintas = (x, hay) => { const claves = [...new Set([...Object.keys(x.archivos), ...Object.keys(hay)])]; return x.partes.filter((p) => claves.some((k) => parteDe(k) === p && !mismo(x.archivos[k], hay[k]))); };
const dos = (n) => String(n).padStart(2, '0'), ahora = () => { const d = new Date(); return `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())} ${dos(d.getHours())}:${dos(d.getMinutes())}`; }, enNombre = (t) => sinAcentos(t).replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 50) || 'copia';
/** Lo que el programa escribe solo. Lo demás lo escribió alguien y puede traer un nombre: no va en el del archivo, y en la lista sale sin él mientras la persona no deje ver los nombres. */
const DE_SIEMPRE = /^(?:copia|datos nuevos|antes de meter datos|antes de poner capturas|antes de regresar la \d+)$/, comoSeDice = (que, N) => (N.ve || DE_SIEMPRE.test(que) ? que : trato(que, N.conocidos()));
/** Primero a un archivo aparte, con un nombre que nadie más tiene, y luego se cambia por el bueno: si la computadora se apaga a la mitad, queda el de antes. */
function pon(ruta, x) { const aparte = `${ruta}.${randomUUID()}.nuevo`; mkdirSync(dirname(ruta), { recursive: true }); writeFileSync(aparte, typeof x === 'string' ? x : Buffer.from(x.base64, 'base64'), { flag: 'wx' }); try { renameSync(aparte, ruta); } catch (e) { unlinkSync(aparte); throw e; } }
/** La lista de las copias que hizo este programa: [{ archivo, huella }]. Si la persona tiene un archivo con ese nombre, la lista va en lista_de_copias_2.json. */
function suLista(carpeta) {
  for (let i = 1; ; i += 1) { const ruta = join(dondeVan(carpeta), `lista_de_copias${i > 1 ? `_${i}` : ''}.json`); if (!existsSync(ruta)) return { ruta, copias: [] }; try { const x = JSON.parse(readFileSync(ruta, 'utf8')); if (x?.que_es === ES_LISTA && Array.isArray(x.copias)) return { ruta, copias: x.copias }; } catch { /* no es la suya */ } }
}
/** Falla si ya hay un archivo con ese nombre que no es de esta app. De uno suyo siempre se guarda una copia antes de cambiarlo. */
function esSuyo(ruta, loEs) { if (!existsSync(ruta)) return; let x = null; try { x = JSON.parse(readFileSync(ruta, 'utf8').replace(/^\uFEFF/, '')); } catch { /* no se entiende */ } if (!loEs(x)) falla(`Ya hay un archivo ${ruta.replaceAll('\\', '/')}, y no es de esta app o quedó a medias. No lo toqué. Pregúntale a la persona qué es y muévelo a otra carpeta.`); }

/** Las copias que hizo este programa, en orden. Los demás archivos se cuentan aparte, aunque se llamen igual. */
export function copias(carpeta = 'datos') {
  const de = dondeVan(carpeta), mias = [], ajenas = [], lista = suLista(carpeta), huellas = new Map(lista.copias.map((x) => [x?.archivo, x?.huella]));
  for (const archivo of existsSync(de) ? readdirSync(de).filter((x) => x.endsWith('.json') && x !== basename(lista.ruta)) : []) { const n = Number(NOMBRE.exec(archivo)?.[1]); let x = null; if (n && huellas.has(archivo)) try { const t = readFileSync(join(de, archivo)); if (huella(t) === huellas.get(archivo)) x = JSON.parse(t.toString('utf8')); } catch { /* se cuenta como ajena */ } if (x?.app === APP && x.archivos && Object.entries(x.archivos).every(([k, t]) => parteDe(k) && esArchivo(t))) mias.push({ n, archivo, cuando: x.cuando ?? '', que: x.que ?? '', partes: (x.partes ?? []).filter((p) => p in PARTES), archivos: x.archivos }); else ajenas.push(archivo); }
  return { mias: mias.sort((a, b) => a.n - b.n), ajenas };
}
/** Guarda lo que es de la persona. Si nada cambió desde la última copia, no hace otra. Si no hay nada, regresa nulo. sin: las partes que, si son lo único que hay o lo único que cambió, no piden una copia. */
export function guarda(que = 'copia', carpeta = 'datos', { sin = [] } = {}) {
  const archivos = loQueHay(carpeta), partes = Object.keys(PARTES), { mias, ajenas } = copias(carpeta), ultima = mias.at(-1); if (!Object.keys(archivos).some((k) => !sin.includes(parteDe(k)))) return null;
  if (ultima && partes.every((p) => ultima.partes.includes(p)) && !distintas(ultima, archivos).some((p) => !sin.includes(p))) return { ...ultima, nueva: false };
  const n = Math.max(0, ...mias.map((x) => x.n), ...ajenas.map((x) => Number(NOMBRE.exec(x)?.[1]) || 0)) + 1, cuando = ahora(), archivo = `precios_${String(n).padStart(4, '0')}_${enNombre(DE_SIEMPRE.test(que) ? que : 'copia')}_${cuando.slice(0, 10)}.json`;
  const texto = `${JSON.stringify({ app: APP, cuando, que, partes, archivos })}\n`; mkdirSync(dondeVan(carpeta), { recursive: true }); writeFileSync(join(dondeVan(carpeta), archivo), texto, { flag: 'wx' });
  const lista = suLista(carpeta); pon(lista.ruta, `${JSON.stringify({ que_es: ES_LISTA, copias: [...lista.copias, { archivo, huella: huella(texto) }] }, null, 1)}\n`);
  return { n, archivo, cuando, que, partes, archivos, nueva: true };
}
/** Regresa una parte, o todas, a como estaban en una copia. Sin número, a la más nueva que sea distinta de lo que hay en esa parte. Sin parte, solo si cambió una: si cambiaron varias, pide que se diga cuál. */
export function regresa(n = null, carpeta = 'datos', parte = null) {
  if (parte !== null && parte !== 'todo' && !(parte in PARTES)) falla(`Las partes son ${junta(Object.keys(PARTES))}, o todo.`);
  const { mias } = copias(carpeta), hay = loQueHay(carpeta), quiere = (y) => distintas(y, hay).filter((p) => parte === null || parte === 'todo' || p === parte), x = n === null ? mias.filter((y) => quiere(y).length).at(-1) : mias.find((y) => y.n === n);
  if (!x) falla(n !== null ? `No hay una copia ${n} de Precios. Míralas con «lista».` : parte === null || parte === 'todo' ? 'No hay una copia distinta de lo que tienes ahora.' : `No hay una copia con otra versión de ${PARTES[parte]}.`);
  if (parte in PARTES && !x.partes.includes(parte)) falla(`La copia ${x.n} no trae ${PARTES[parte]}. No cambié nada.`);
  const van = quiere(x); if (!van.length) falla(`${parte in PARTES ? `En ${PARTES[parte]}, lo` : 'Lo'} que tienes ahora es igual a la copia ${x.n}. No cambié nada.`);
  if (parte === null && van.length > 1) falla(`Desde la copia ${x.n} cambiaron ${junta(van.map((p) => PARTES[p]))}. Di qué regreso, y lo demás no se mueve: ${van.map((p) => `regresa ${x.n} ${p}`).join(', ')} o regresa ${x.n} todo.`);
  const antes = guarda(`antes de regresar la ${x.n}`, carpeta);
  for (const k of new Set([...Object.keys(x.archivos), ...Object.keys(hay)])) if (van.includes(parteDe(k))) { if (k in x.archivos) pon(suLugar(carpeta, k), x.archivos[k]); else unlinkSync(suLugar(carpeta, k)); }        // entonces no existía; quedó en la copia que se acaba de hacer
  // Si los datos regresan y el programa que los escribe no, el siguiente mes vuelve a poner lo que se deshizo
  return { ...x, van, antes: antes?.n ?? null, programa: van.includes('datos') && !van.includes('programa') && 'prepara_datos.mjs' in hay ? (!('prepara_datos.mjs' in x.archivos) ? 'no_venia' : mismo(x.archivos['prepara_datos.mjs'], hay['prepara_datos.mjs']) ? 'es_el_mismo' : 'es_otro') : null };
}

/** Un renglón por dato: se puede leer, y si algo está mal escrito se sabe en qué renglón. */
const enRenglones = (t) => `{\n${Object.entries(t).filter(([, v]) => v !== undefined).map(([k, v]) => `${JSON.stringify(k)}: ${Array.isArray(v) && v.length ? `[\n${v.map((x) => JSON.stringify(x)).join(',\n')}\n]` : JSON.stringify(v)}`).join(',\n')}\n}\n`, cuantos = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;
const REFIERE = new Set(['cliente', 'vendedor', 'mismo_que', 'cuenta_con', 'producto', 'linea', 'otra_linea', 'familia']);
/** Escribe datos/empresa.json. Guarda una copia de lo que había y otra de cómo quedó, con el programa que lo escribió, y cambia «Cliente 14» y «Vendedor 3» por su clave. Regresa lo que hizo, en una frase. */
export function escribeDatos(tablas, { carpeta = 'datos', que = 'antes de meter datos' } = {}) {
  if (!tablas || typeof tablas !== 'object' || !Array.isArray(tablas.ventas)) falla('escribeDatos recibe las tablas de DATOS.md, y por lo menos trae ventas.');
  esSuyo(join(carpeta, 'empresa.json'), (x) => Array.isArray(x?.ventas));
  // «Línea 2» puede ser como de verdad se llama una línea: entonces no se cambia
  const de_verdad = new Set(['clientes', 'vendedores', 'productos', 'lineas', 'familias'].flatMap((k) => (Array.isArray(tablas[k]) ? tablas[k].flatMap((x) => [x?.id, ...(k === 'productos' ? [x?.linea, x?.familia] : [])]).map(String) : []))), usa = new Set(), busca = (x) => { if (Array.isArray(x)) x.forEach(busca); else if (x && typeof x === 'object') for (const [k, v] of Object.entries(x)) { if (REFIERE.has(k)) for (const y of [v].flat()) if (typeof y === 'string' && /^(Cliente|Vendedor|Línea|Familia|Producto) \d+$/.test(y) && !de_verdad.has(y)) usa.add(y); if (v && typeof v === 'object') busca(v); } }; busca(tablas);
  let t = tablas; if (usa.size) { const suyo = (x) => (Array.isArray(x) ? x.map(suyo) : usa.has(x) ? N.claveDe(x) : x), N = abreNombres({ ...tablas, clientes: (tablas.clientes ?? []).map((c) => ({ ...c, vendedor: usa.has(c.vendedor) ? null : c.vendedor, mismo_que: usa.has(c.mismo_que) ? null : c.mismo_que })), ventas: [], cargos: [], condiciones: [], solicitudes: [] }, carpeta), cambia = (x) => (Array.isArray(x) ? x.map(cambia) : x && typeof x === 'object' ? Object.fromEntries(Object.entries(x).map(([k, v]) => [k, REFIERE.has(k) ? suyo(v) : cambia(v)])) : x); t = cambia(tablas); }
  const texto = enRenglones(t), sigue = loQueHay(carpeta)['empresa.json'] === texto, antes = sigue ? null : guarda(que, carpeta, { sin: ['programa'] }); if (!sigue) { pon(join(carpeta, 'empresa.json'), texto); guarda('datos nuevos', carpeta); }
  const N = abreNombres(t, carpeta);
  return `${sigue ? `${carpeta}/empresa.json quedó igual` : `Escribí ${carpeta}/empresa.json`}: ${cuantos(t.ventas.length, 'venta', 'ventas')}, ${cuantos(t.clientes?.length ?? 0, 'cliente', 'clientes')}, ${cuantos(t.productos?.length ?? 0, 'producto', 'productos')} y ${cuantos(t.solicitudes?.length ?? 0, 'descuento', 'descuentos')}.${antes ? ` Lo de antes está en la copia ${antes.n}.` : ''}${N.ve ? '' : ` Quién es cada cliente está en ${carpeta}/quien_es_quien.txt, para la persona.`}`;
}
/** Pone en datos/ el archivo que bajó la persona con «Guardar una copia». Junta por solicitud: la que se tocó al último gana, y ninguna se pierde. La que se borró también se anota, para que no regrese.
 *  Si la copia es de un vendedor, no quita las notas ni los textos de quien dirige, porque a él no le llegan. */
export function ponCapturas(ruta, { carpeta = 'datos' } = {}) {
  if (!ruta || !existsSync(ruta)) falla('Di qué archivo: respaldo.mjs capturas ruta/del/archivo.json. Es el que baja «Guardar una copia», al pie de la app.');
  const suyas = (x) => (Array.isArray(x) ? x : x?.solicitudes), nuevo = leeJson(ruta), v = suyas(nuevo); if (!Array.isArray(v) || v.some((x) => !x || x.id === undefined)) falla(`«${basename(ruta)}» no es una copia de lo que se captura en Precios.`);
  const destino = join(carpeta, 'capturas.json'); esSuyo(destino, (x) => Array.isArray(suyas(x)));
  const habia = existsSync(destino) ? leeJson(destino) : null, suyos = existsSync(join(carpeta, 'empresa.json')) ? leeJson(join(carpeta, 'empresa.json')) : {}, { empresa } = suyos;
  if (empresa && nuevo.empresa && nuevo.empresa !== empresa) falla('Esa copia es de otra empresa. No cambié nada.');
  const m = new Map((suyas(habia) ?? []).map((x) => [String(x.id), x])); let entran = 0; const deEl = !Array.isArray(nuevo) && nuevo.de_vendedor === true, ya = new Map((suyos.solicitudes ?? []).map((x) => [String(x.id), x]));
  for (const z of v) { const k = String(z.id), x = deEl ? deVendedor(z, m.get(k) ?? ya.get(k)) : z; if (!x) continue; const y = m.get(String(x.id)); if (!y || String(x.tocada ?? '') > String(y.tocada ?? '')) { m.set(String(x.id), x); entran += 1; } }
  const antes = guarda('antes de poner capturas', carpeta); pon(destino, `${JSON.stringify({ ...(Array.isArray(nuevo) ? {} : nuevo), de_vendedor: undefined, solicitudes: [...m.values()] }, null, 1)}\n`);
  const bajas = [...m.values()].filter((x) => x.quitada).length, n = m.size - bajas;
  return `${n === 1 ? 'Quedó' : 'Quedaron'} ${cuantos(n, 'solicitud capturada', 'solicitudes capturadas')} en ${carpeta}/capturas.json${bajas ? `, y ${bajas === 1 ? 'una que se borró' : `${bajas} que se borraron`}` : ''}; ${entran === 1 ? 'una es nueva o cambió' : `${entran} son nuevas o cambiaron`}.${antes ? ` Lo de antes está en la copia ${antes.n}.` : ''}`;
}

if (seCorrio(import.meta.url)) await corre(() => {
  const [que, ...resto] = process.argv.slice(2);
  const trae = (x) => { const n = Object.keys(x.archivos).filter((k) => parteDe(k) === 'pantallas').length; let v = 'datos sin ventas'; try { v = cuantos(JSON.parse(x.archivos['empresa.json']).ventas.length, 'venta', 'ventas'); } catch { if (!('empresa.json' in x.archivos)) v = null; } return junta([v, 'capturas.json' in x.archivos && 'lo que se anotó en la app', 'prepara_datos.mjs' in x.archivos && 'prepara_datos.mjs', n && `${cuantos(n, 'archivo', 'archivos')} de app/`, 'mia.css' in x.archivos && 'los colores'].filter(Boolean)) || 'nada'; };
  if (que === 'guarda') { const x = guarda(resto.join(' ') || 'copia'); console.log(!x ? 'Todavía no hay nada que guardar.' : x.nueva ? `Guardé la copia ${x.n}, con ${trae(x)}: respaldos/${APP}/${x.archivo}` : `Nada ha cambiado desde la copia ${x.n}. No hice otra.`); }
  else if (que === 'lista') { const { mias, ajenas } = copias(), hay = loQueHay('datos'), N = nombresDeAhora('datos', { escribe: false }); console.log(mias.length ? mias.map((x) => { const d = distintas(x, hay); return `${x.n}. ${x.cuando}, ${comoSeDice(x.que, N)}: ${trae(x)}. ${d.length ? `Hoy es distinto en ${junta(d.map((p) => PARTES[p]))}.` : 'Igual que hoy.'}`; }).join('\n') : 'Todavía no hay copias.'); if (ajenas.length) console.log(`En esa carpeta hay ${cuantos(ajenas.length, 'archivo que no hice yo o que alguien cambió', 'archivos que no hice yo o que alguien cambió')}. No lo${ajenas.length === 1 ? '' : 's'} uso ni lo${ajenas.length === 1 ? '' : 's'} toco.`); }
  else if (que === 'regresa') { const num = resto.filter((x) => /^\d+$/.test(x)), parte = resto.filter((x) => !/^\d+$/.test(x)); if (num.length > 1 || parte.length > 1) falla('Di el número de la copia, como sale en «lista», y una parte: regresa 3 pantallas.');
    const x = regresa(num.length ? Number(num[0]) : null, 'datos', parte[0] ?? null); console.log(`Regresé ${junta(x.van.map((p) => PARTES[p]))} a como ${x.van.length === 1 && x.van[0] === 'programa' ? 'estaba' : 'estaban'} en la copia ${x.n}, del ${x.cuando}.${parte[0] === 'todo' ? '' : ' Lo demás no se movió.'}${x.antes ? ` Lo que había quedó en la ${x.antes}.` : ''}`);
    if (x.programa) console.log(`Ojo: no moví prepara_datos.mjs, y si lo vuelves a correr puede escribir otra vez lo que acabas de deshacer. ${x.programa === 'es_otro' ? `No es el de esa copia: regrésalo con «regresa ${x.n} programa», o corrígelo` : `${x.programa === 'no_venia' ? 'No venía en esa copia' : 'Es el mismo de esa copia'}: revisa si el cambio está ahí o en un archivo de entrada/, y corrígelo`}.`);
    console.log(x.van.length === 1 && x.van[0] === 'programa' ? 'Ahora córrelo y vuelve a armar la app.' : 'Ahora vuelve a armar la app.'); }
  else if (que === 'capturas') console.log(ponCapturas(resto.join(' ')));
  else falla('Di qué hago: guarda, lista, regresa o capturas.');
});
