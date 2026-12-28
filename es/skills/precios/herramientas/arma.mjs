#!/usr/bin/env node
// Junta la app en un solo archivo que se abre con doble clic: las pantallas, las cuentas y los datos.
//
//   node precios/herramientas/arma.mjs                               lee datos/ y escribe Precios.html
//   node precios/herramientas/arma.mjs --sin-costos                  la app para vendedores, en Precios_vendedor.html
//   node precios/herramientas/arma.mjs precios/ejemplo Ejemplo.html  la empresa inventada
//   arma.mjs [carpeta de los datos] [archivo que sale] [--sin-costos] [--sale X] [--app X]
//
// Las pantallas son las de precios/app/. Si la persona cambió alguna, la suya está en app/, en su carpeta, con el mismo nombre y en el mismo lugar:
// cada archivo se toma primero de ahí. Con el ejemplo se usan siempre las del paquete, para saber si algo falla por un cambio o por los datos.
// Sus colores van en datos/mia.css, y sus palabras en los mensajes, en app/plantillas.json.
//
// Con --sin-costos quita de los datos los costos, los mínimos, los márgenes, los fletes y la tasa del crédito, y deja en cada producto solo hasta qué
// precio llega un vendedor. De cada solicitud deja las cifras: qué pide, cuánto promete comprar y qué se le contestó. La condición la vuelve a escribir desde
// esas cifras. Lo escrito a mano no va, porque ahí cabe un costo y un programa no lo sabe reconocer; solo pasa lo que la persona leyó y aprobó, en
// `para_vendedor`. Después lee el archivo ya armado y comprueba que no quedó nada de eso, ni en los datos de la app ni en la hoja que se lee sin programas.
// No basta con esconder pantallas: lo que va dentro del archivo se puede leer. Por eso tampoco lleva La cuenta, A cambio ni Margen: pone vendedor.js en el
// lugar de pantallas.js. Y pide que el tope del vendedor sea un número de la persona: con la mitad del camino entre la lista y el mínimo, cualquiera saca el mínimo.
//
// Por qué un solo archivo: el navegador no deja que una página abierta desde el disco cargue otros archivos de código. Aquí cada archivo con
// import y export se vuelve un pedazo de la misma página, sin cambiarle nada más. No instala ni descarga nada.
//
// Por qué no se puede mandar nada afuera: la página lleva una política de seguridad que el propio navegador hace cumplir. Le prohíbe pedir o
// mandar datos, cargar imágenes o letras de internet y correr código que no sea el que se armó aquí. Por lo mismo no sirven los onclick="…"
// escritos en el HTML: las pantallas usan addEventListener. Lo único que sale es lo que la persona toca: WhatsApp, con el mensaje a la vista.
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Script } from 'node:vm';
import { prepara } from '../motor/logica.js';
import { quienAutoriza } from '../motor/seguimiento.js';
import { condicionEnCorto, propuestaDe } from '../motor/textos.js';
import { SE_ACORDO, compacta, conCapturas, enCero, entradasDe, loUltimo } from './entradas.js';
import { RESERVADO, conTitulo } from './ensena.mjs';
import { EMPIEZA, ESTILOS, hojaDeAviso, hojaDelVendedor } from './hoja.mjs';
import { abreNombres, corre, falla as dice, leeJson, seCorrio } from './nombres.mjs';
import { enPalabras, revisa } from './revisa.mjs';

const AQUI = dirname(fileURLToPath(import.meta.url)), PAQUETE = resolve(AQUI, '..'), APP = join(PAQUETE, 'app');
/** De qué archivo se lee uno de app/: el de la persona si lo cambió, o el del paquete. suyas: la carpeta app/ de la persona. */
const deCual = (ruta, suyas) => { const r = relative(APP, ruta); if (!suyas || r.startsWith('..')) return ruta; const suyo = resolve(suyas, r); return existsSync(suyo) ? suyo : ruta; };
const nombres = (t) => t.split(',').map((x) => x.trim()).filter(Boolean).map((x) => x.split(/\s+as\s+/));

/** De un archivo con import y export a un solo texto que corre en cualquier navegador. global: deja a la mano lo que exporta el primero. suyas: la carpeta
 *  con las pantallas que cambió la persona. en_lugar: { 'pantallas.js': 'vendedor.js' } pone un archivo de app/ en el lugar de otro. */
export function empaca(entrada, { global = null, suyas = null, en_lugar = {} } = {}) {
  const hechos = new Map(), orden = [], falla = (ruta, t) => { dice(`${relative(process.cwd(), deCual(ruta, suyas))}: ${t}`); };
  function modulo(pide, camino) {
    const otro = en_lugar[relative(APP, pide).replaceAll('\\', '/')], ruta = otro ? join(APP, otro) : pide, archivo = deCual(ruta, suyas);
    if (hechos.has(ruta)) return hechos.get(ruta);
    if (camino.includes(ruta)) falla(ruta, `se piden en círculo: ${[...camino, ruta].map((x) => basename(x)).join(' → ')}`);
    if (!existsSync(archivo)) falla(camino.at(-1) ?? ruta, `importa ${basename(ruta)}, que no existe`);
    let t = readFileSync(archivo, 'utf8').replace(/^#!.*/, ''); const da = [], sale = new Map(), trajo = new Map();        // sale: cada nombre que exporta y de qué archivo viene; trajo: lo mismo, de lo que importa
    const de = (x) => { if (!x.startsWith('.')) falla(ruta, `importa «${x}». La página solo puede usar archivos de esta carpeta`); return modulo(resolve(dirname(ruta), x), [...camino, ruta]); };
    const tiene = (m, n, x) => { if (!m.sale.has(n)) falla(ruta, `pide «${n}» a ${x}, que no lo exporta. Si está ahí en un const con varios nombres, ponle su propio renglón`); };
    const pon = (n, valor = n, origen = trajo.get(valor) ?? `${ruta} ${valor}`) => { if (sale.get(n) === origen) return; if (sale.has(n)) falla(ruta, `exporta «${n}» dos veces`); sale.set(n, origen); da.push(valor === n ? n : `${n}: ${valor}`); };      // el mismo valor por dos caminos no estorba
    t = t.replace(/^import\s+(?:([\w$*{][^'";]*?)\s+from\s+)?(['"])([^'"\n]+)\2;?[ \t]*(?:\/\/.*)?$/gm, (_, que, _c, x) => {
      const m = de(x); if (!que) return ''; const partes = [];
      const todo = /\*\s+as\s+([\w$]+)/.exec(que), llaves = /\{([\s\S]*)\}/.exec(que), solo = /^([\w$]+)\s*(?:,|$)/.exec(que);
      if (solo) { tiene(m, 'default', x); trajo.set(solo[1], m.sale.get('default')); partes.push(`const ${solo[1]} = ${m.id}.default;`); }
      if (todo) partes.push(`const ${todo[1]} = ${m.id};`);
      if (llaves) { const v = nombres(llaves[1]); for (const [a, b = a] of v) { tiene(m, a, x); trajo.set(b, m.sale.get(a)); } partes.push(`const { ${v.map(([a, b]) => (b ? `${a}: ${b}` : a)).join(', ')} } = ${m.id};`); }
      return partes.join(' ');
    });
    t = t.replace(/^export\s*\*\s*from\s*(['"])([^'"\n]+)\1;?[ \t]*$/gm, (_, _c, x) => { const m = de(x); for (const [n, origen] of m.sale) if (n !== 'default') pon(n, `${m.id}.${n}`, origen); return ''; });
    t = t.replace(/^export\s*\{([^}]*)\}\s*(?:from\s*(['"])([^'"\n]+)\2)?;?[ \t]*$/gm, (_, v, _c, x) => { const m = x && de(x); for (const [a, b = a] of nombres(v)) { if (m) tiene(m, a, x); if (m) pon(b, `${m.id}.${a}`, m.sale.get(a)); else pon(b, a); } return ''; });
    t = t.replace(/^export\s+default\s+/gm, () => { pon('default', '_principal'); return 'const _principal = '; });
    t = t.replace(/^export\s+((?:async\s+)?function\s*\*?|class|const|let|var)\s+([\w$]+)/gm, (_, que, n) => { pon(n); return `${que} ${n}`; });
    // export const { a, b: c } = otro;
    t = t.replace(/^export\s+(const|let)\s*\{([^{}]*)\}\s*=/gm, (_, que, v) => { for (const x of v.split(',')) if (x.trim()) pon(x.split(':').at(-1).split('=')[0].trim()); return `${que} {${v}} =`; });
    const quedo = /^\s*(?:import\b\s*[\w${*'"(]|export\b\s*[\w{*]).*/m.exec(t); if (quedo) falla(ruta, `no entiendo «${quedo[0].trim().slice(0, 80)}». Usa import { a } from './b.js' y export const o export function, uno por renglón`);
    if (/\bimport\.meta\b|\bimport\s*\(/.test(t.replace(/\/\/.*$/gm, ''))) falla(ruta, 'usa import() o import.meta, que no sirven en una página de un solo archivo');
    const m = { ruta, sale }; m.id = `M${hechos.size + 1}_${basename(ruta).replace(/\.\w+$/, '').replace(/\W/g, '_')}`;
    // Un paréntesis de más dejaría toda la página en blanco: se dice en qué archivo está, antes de armarla
    if (archivo !== ruta) try { new Script(`(() => {'use strict';${t}\n})`); } catch (e) { falla(ruta, `está mal escrito${/:(\d+)\n/.test(e.stack) ? `, cerca del renglón ${/:(\d+)\n/.exec(e.stack)[1]}` : ''}: ${e.message}`); }
    hechos.set(ruta, m); orden.push(`// ${relative(dirname(resolve(entrada)), ruta).replaceAll('\\', '/')}\nconst ${m.id} = (() => {\n${t.trim()}\nreturn { ${da.join(', ')} };\n})();`);
    return m;
  }
  const primero = modulo(resolve(entrada), []);
  return { codigo: `(() => {\n'use strict';\n${orden.join('\n\n')}\n${global ? `globalThis.${global} = ${primero.id};\n` : ''}})();`, archivos: [...hechos.keys()] };
}

/** Lo que el navegador va a hacer cumplir. Solo corre el código que tiene una de estas huellas. */
export const politica = (...codigos) => `default-src 'none'; script-src ${codigos.map((x) => `'sha256-${createHash('sha256').update(x).digest('base64')}'`).join(' ')}; style-src 'unsafe-inline'; img-src data: blob:; font-src data:; form-action 'none'; base-uri 'none'`;
const enPagina = (t) => t.replace(/<\/(script)/gi, '<\\/$1').replace(/<!--/g, '<\\!--');

// Las únicas direcciones que puede traer: el nombre del formato de los dibujos, el botón de WhatsApp y la liga del logotipo. Ninguna se abre sola
const SE_VALE = ['http://www.w3.org/', 'https://wa.me/', 'https://anotado.ai'];
/** Busca en la página lo que podría sacar datos o traer algo de afuera. Regresa lo que encontró, en frases. */
export function revisaPagina(html) {
  const mal = [], codigos = [...html.matchAll(/<script(?![^>]*application\/json)[^>]*>([\s\S]*?)<\/script>/g)].map((x) => x[1]), codigo = codigos.join('\n'), sinDatos = html.replace(/<script[^>]*application\/json[^>]*>[\s\S]*?<\/script>/g, ''), afuera = sinDatos.replace(/<script[^>]*>[\s\S]*?<\/script>/g, '');
  const csp = /<meta http-equiv="Content-Security-Policy" content="([^"]*)"/.exec(html)?.[1];
  if (!csp) mal.push('No trae la política de seguridad, que va en el <head>.'); else if (csp !== politica(...codigos)) mal.push('La política de seguridad no es la que pone arma.mjs. No la cambies a mano: con ella el navegador impide que salgan datos.');
  for (const [r, que] of [[/\bfetch\s*\(/, 'fetch'], [/XMLHttpRequest/, 'XMLHttpRequest'], [/\bWebSocket\b/, 'WebSocket'], [/\bEventSource\b/, 'EventSource'], [/sendBeacon/, 'sendBeacon'], [/RTCPeerConnection|WebTransport/, 'una conexión directa'], [/\bwindow\.open\s*\(/, 'window.open'], [/\bnew Function\b|\beval\s*\(/, 'eval'], [/\blocation(?:\.href)?\s*=(?!=)\s*(?!['"`]#)|\blocation\.(?:assign|replace)\s*\(\s*(?!['"`]#)/, 'un salto a otra página; para cambiar de pantalla usa location.hash']]) if (r.test(codigo)) mal.push(`El código usa ${que}. La app no necesita salir de la página.`);
  for (const x of new Set((sinDatos.match(/(?:https?|wss?|ftp):\/\/[^\s'"`<>)]+/g) ?? []).filter((x) => !SE_VALE.some((y) => x.startsWith(y))))) mal.push(`Hay una dirección de internet: ${x}.`);
  if (/<link\b(?![^>]*href="data:)|<(?:iframe|object|embed|base|form)\b/i.test(afuera)) mal.push('Trae <link>, <iframe>, <form> u otra etiqueta que carga o manda algo. Todo va dentro del mismo archivo.');
  if (/@import|url\(\s*['"]?(?!data:|#)/i.test(afuera)) mal.push('Los estilos piden una letra o una imagen de afuera. Usa letras del sistema, o la imagen dentro del archivo como data:.');
  if (/\son\w+\s*=\s*["']/i.test(afuera)) mal.push('Trae un onclick o parecido escrito en la etiqueta. El navegador lo va a bloquear: usa addEventListener.');
  return mal;
}

/** Las frases del paquete con las que cambió la persona. En app/plantillas.json van solo esas, en su mismo lugar. Una que no existe no saldría en ningún lado, así que se dice. */
function conSusFrases(todas, suyas, donde = '') {
  const r = { ...todas };
  for (const [k, x] of Object.entries(suyas)) { const a = todas[k], es = (y) => (Array.isArray(y) ? 'lista' : typeof y); if (a === undefined) dice(`app/plantillas.json: no existe la frase «${donde}${k}». Los nombres están en precios/motor/plantillas.json.`); if (es(a) !== es(x)) dice(`app/plantillas.json: «${donde}${k}» debe ser ${{ string: 'un texto', lista: 'una lista', object: 'un grupo de frases' }[es(a)] ?? es(a)}, como en precios/motor/plantillas.json.`); r[k] = es(a) === 'object' ? conSusFrases(a, x, `${donde}${k}.`) : x; }
  return r;
}
const enTexto = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const diaLocal = (t) => { const d = new Date(t); return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((x) => String(x).padStart(2, '0')).join('-'); };
/** La fecha de la hoja sin programas: la del día en que se armó, o la del ejemplo. datos: los que van dentro de la página. */
const diaDeLaHoja = ({ tablas, hecho }) => (tablas.inventada ? tablas.hoy : diaLocal(hecho));
/** La página completa. app: la carpeta con las pantallas que cambió la persona, si la hay. colores: sus estilos, los de datos/mia.css. */
export function pagina({ app = null, tablas, plantillas = null, capturas = [], colores = '', hecho = new Date().toISOString() }) {
  const deVendedor = tablas.parametros?.sin_costos === true, archivo = (r) => { const x = deCual(join(APP, r), app); if (!existsSync(x)) dice(`Falta ${relative(process.cwd(), x)}. Baja otra vez el paquete.`); return x; }, lee = (r) => readFileSync(archivo(r), 'utf8'), b64 = (r) => readFileSync(archivo(r)).toString('base64');
  const suyas = app && join(app, 'plantillas.json'), originales = JSON.parse(readFileSync(join(PAQUETE, 'motor/plantillas.json'), 'utf8')), todas = plantillas ?? (suyas && existsSync(suyas) ? conSusFrases(originales, leeJson(suyas)) : originales), P = deVendedor ? { para_el_cliente: todas.para_el_cliente, para_facturar: todas.para_facturar } : todas;
  const nombres_ = new Set([join(APP, 'piezas/iconos'), app && join(app, 'piezas/iconos')].filter((x) => x && existsSync(x)).flatMap((x) => readdirSync(x)).filter((x) => x.endsWith('.webp'))), imagenes = Object.fromEntries([...nombres_].sort().map((n) => [n.replace('.webp', ''), `data:image/webp;base64,${b64(`piezas/iconos/${n}`)}`]));
  const estilo = [lee('piezas/armazon.css').replace(/url\(\.\/letras\/([\w-]+\.woff2)\)/g, (_, n) => `url(data:font/woff2;base64,${b64(`piezas/letras/${n}`)})`), '.v-otras { display: none !important; }', /--azul\s*:/.test(colores) ? lee('color.css') : '', ESTILOS, colores].filter(Boolean).join('\n');
  if (/<\/style/i.test(estilo)) dice('Los estilos traen «</style», que cortaría la página.');
  const codigo = `\nglobalThis.IMAGENES = ${JSON.stringify(imagenes)};\n${enPagina(empaca(join(APP, 'app.js'), { suyas: app, en_lugar: deVendedor ? { 'pantallas.js': 'vendedor.js' } : {} }).codigo)}\n`, van = JSON.parse(JSON.stringify({ hecho, tablas: compacta(tablas), plantillas: P, capturas })), datos = JSON.stringify(van).replace(/</g, '\\u003c');
  const html = `<!doctype html>
<html lang="es-MX">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="${politica(EMPIEZA, codigo)}">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="robots" content="noindex">
<title>Precios y descuentos | ${enTexto(tablas.empresa ?? 'Mi empresa')}</title>
<link rel="icon" href="${imagenes.descuento ?? 'data:,'}">
<style>
${estilo}
</style>
<script id="empieza">${EMPIEZA}</script>
</head>
<body class="v-cuerpo" data-app="precios">
<div class="v-armazon"><main class="v-contenido"><div class="v-espera v-empieza" role="status" aria-label="Haciendo las cuentas"><i></i><i></i><i></i><i></i></div></main></div>
${deVendedor ? hojaDelVendedor({ tablas: van.tablas, capturas: van.capturas, hoy: diaDeLaHoja(van) }) : hojaDeAviso()}
<script type="application/json" id="datos">${datos}</script>
<script>${codigo}</script>
</body>
</html>
`;
  const mal = revisaPagina(html); if (mal.length) dice(`La página no pasa la revisión de seguridad:\n  ${mal.join('\n  ')}`);
  return html;
}

// ------------------------------------------------------------------------------------------------ la app para quien no debe ver costos
/** Lo único que se queda de cada tabla donde puede venir un costo. Es una lista de lo que sí, para que un campo que la persona agregó, como «última compra», no se cuele. */
const SE_QUEDA = {
  productos: ['id', 'clave', 'nombre', 'linea', 'familia', 'unidad', 'lista', 'mismo_que', 'vendedor_hasta'], lineas: ['id', 'nombre'], familias: ['id', 'nombre'], vendedores: ['id', 'nombre'], cambios: ['producto', 'desde', 'lista'], parametros: ['sin_costos'],
  ventas: ['fecha', 'folio', 'cliente', 'producto', 'cantidad', 'importe', 'precio', 'lista', 'bonificacion', 'notas', 'moneda'], cargos: ['fecha', 'cliente', 'producto', 'tipo', 'monto', 'corrige_precio'],
  clientes: ['id', 'nombre', 'vendedor', 'plazo', 'mostrador', 'ciudad', 'vencido', 'en_aclaracion', 'paga_a', 'detenido', 'bonificacion_pct', 'mismo_que'],
  condiciones: ['cliente', 'producto', 'linea', 'desde', 'descuento_pct'], historia: ['producto', 'mes', 'cantidad', 'lista'],
}, TABLAS = [...Object.keys(SE_QUEDA), 'empresa', 'datos_hasta', 'hoy', 'inventada', 'solicitudes', 'meses_en_cero'];
/** De una solicitud, lo que el vendedor necesita, y todo son cifras, fechas y claves. Lo demás son cosas de quien dirige: quién la autorizó, por qué la pidió el cliente, las notas y los mensajes. Los textos (qué ofrece, la condición, lo que falta y la duda) los pone paraVendedor(). */
const DE_SOLICITUD = {
  solicitud: ['id', 'fecha', 'cliente', 'vendedor', 'tipo', 'meses', 'renglones', 'en', 'linea', 'descuento_pct', 'descuento_actual_pct', 'plazo_actual', 'plazo_pedido', 'promete_pesos_al_mes', 'mide', 'cuenta_con', 'medido', 'decision', 'renegociada', 'tocada', 'quitada'],
  renglones: ['producto', 'precio_pedido', 'descuento_pedido_pct', 'volumen_prometido', 'volumen_hoy', 'precio_actual', 'descuento_actual_pct', 'precio_autorizado', 'descuento_autorizado_pct'], medido: ['prometido', 'comprado', 'hasta'],
  decision: ['fecha', 'estado', 'desde', 'meses', 'alcance', 'descuento_pct', 'plazo', 'sin_termino', 'desde_volumen', 'sin_flete', 'bonificacion_pct', 'regresa_a_pct', 'vencido', 'revisa_precio'], renegociada: ['accion', 'fecha', 'acepto', 'cambiado', 'renueva', 'desde_volumen', 'meses'],
}, DUDA = 'No se sabe si cumplió.';
const hay = (x) => x !== null && x !== undefined && x !== '', SI_VA = new Set(['sin_costos', 'sin_flete']), ES_COSTO = /cost|margen|minimo|mínimo|flete|utilidad|ganancia|parte_del_vendedor|tasa/i, NO_SE_DICE = new Set(['rfc', 'usuario', 'firma_aparte', 'nota', 'revisado', 'control', 'vendedor_pct']);
const HABLA = /costo|cuesta|margen|m[ií]nimo|utilidad|ganancia|ganamos|perdemos|pierde|(?:no|nos) deja/i;
/** Cómo se dice un campo que la persona o su IA le agregó a los datos. Si su nombre no dice qué trae, sale así, porque pudo venir del título de una columna. */
const CAMPOS = new Set([...Object.values(SE_QUEDA), ...Object.values(DE_SOLICITUD), TABLAS, ['costo', 'minimo', 'flete', 'flete_pct', 'margen_pct', 'margen_minimo_pct', 'minimo_despues_de_cargos', 'costo_pct_de_lista', 'tasa_anual_pct', 'vendedor_pct', 'parte_del_vendedor', 'propuesta', 'para_vendedor', 'condicion', 'falta', 'duda', 'ofrece', 'motivo', 'nota', 'persona', 'usuario', 'revisado', 'control']].flat()), campo = (k) => (CAMPOS.has(k) || conTitulo(k) ? k : 'un campo con otro nombre');
const solo = (x, campos) => Object.fromEntries(Object.entries(x).filter(([k]) => campos.includes(k)));
/** Lo que puede faltar para que un descuento empiece, dicho siempre igual. Si la persona lo escribió de otra forma, al vendedor le llega que falta algo que se acordó, sin decir qué. */
const FALTAN = [[/vencid|corriente/i, 'que pague lo vencido'], [/firm.*direcci/i, 'que firme la dirección general'], [/^que acepte\.?$/i, 'que acepte']], LO_QUE_FALTA = [...FALTAN.map(([, t]) => t), SE_ACORDO];
const loQueFalta = (t) => [...new Set(String(t).split(/ y (?=que )/).filter((x) => x.trim()).map((x) => FALTAN.find(([r]) => r.test(x.trim()))?.[1] ?? SE_ACORDO))].join(' y ');
/** La condición escrita desde las cifras del trato: el descuento, en qué, por cuántos meses y a cambio de qué. s: el renglón de DATOS.md. */
function condicionArmada(base, s, falta) {
  const x = base.solicitudes.find((y) => String(y.id) === String(s.id)), d = s.decision; if (!x?.decision) return null;
  const c = condicionEnCorto(base, x, { estado: d.estado, falta: String(falta ?? '').replace(/^que acepte( y )?/, '') || null, propuesta: propuestaDe(base, { ...x, decision: { ...x.decision, ...(d.propuesta && { propuesta: d.propuesta }), ...(d.otra_linea && { otra_linea: d.otra_linea }) } }) });
  return d.sin_termino ? c.replace(/ por [a-z]+ mes(es)?(?=[,.])/, ', sin fecha de término') : c;
}
const aprobado = (s, k) => (typeof s.para_vendedor?.[k] === 'string' && s.para_vendedor[k].trim()) || null;
/** Una solicitud como la lee un vendedor. Lo escrito a mano se queda afuera, aunque parezca inofensivo: un programa no sabe si «Piso $470.95» es un mínimo. Solo pasa lo que la persona leyó y aprobó, en `para_vendedor`. */
function paraVendedor(s, base) {
  const r = solo(s, DE_SOLICITUD.solicitud), d = s.decision, ofrece = aprobado(s, 'ofrece'); if (ofrece) r.ofrece = ofrece; if (hay(s.duda)) r.duda = DUDA;        // la duda cuenta, pero la pregunta es de quien dirige
  if (Array.isArray(s.renglones)) r.renglones = s.renglones.map((x) => solo(x, DE_SOLICITUD.renglones)); for (const k of ['medido', 'renegociada']) if (s[k] && typeof s[k] === 'object') r[k] = solo(s[k], DE_SOLICITUD[k]);
  if (d) { r.decision = solo(d, DE_SOLICITUD.decision); if (hay(d.falta)) r.decision.falta = loQueFalta(d.falta); const c = aprobado(s, 'condicion') ?? condicionArmada(base, s, r.decision.falta); if (c) r.decision.condicion = c; }
  return r;
}
/** ¿Tiene algo escrito a mano que al vendedor no le llega? Por qué lo pidió el cliente y las notas nunca le llegan, así que no se cuentan. */
const sinAprobar = (s) => (hay(s.ofrece) && !aprobado(s, 'ofrece')) || (hay(s.decision?.condicion) && !s.decision.propuesta && !aprobado(s, 'condicion')) || (hay(s.decision?.falta) && loQueFalta(s.decision.falta).includes(SE_ACORDO));
const conFecha = (l) => loUltimo(l).filter((s) => s.quitada || (s.fecha && s.cliente)), lasDos = (tablas, capturas, hoy) => [tablas, conCapturas(tablas, conFecha(capturas))].map((t) => prepara(entradasDe(t, { hoy })));
/** Los datos para un vendedor: sin costos, mínimos, márgenes, fletes, notas ni textos que nadie aprobó. Regresa las tablas y lo capturado, ya limpios, y lo que hay que decirle a la persona:
 *  quitados: campos que no conocía y quitó.   sin_aprobar: las solicitudes con algo escrito a mano que no le llega.   aprobados: los textos que sí va a leer.
 *  sin_tope: los productos con mínimo y sin un tope propio. Su tope sería la mitad del camino, y con la lista a la vista esa mitad dice el mínimo: por eso ahí siempre pregunta. */
export function sinCostos(tablas, { hoy, capturas = [] } = {}) {
  const [base, conLoSuyo] = lasDos(tablas, capturas, hoy), { vendedor_pct = null } = entradasDe(tablas, { hoy }).parametros, quitados = new Set(), sin_tope = [];
  /** El mismo límite que ve quien dirige: sale de quienAutoriza() con sus mínimos, y al vendedor le llega solo el resultado. */
  const llega = (id) => {
    const p = base.productos.get(id); if (!p) return null; const q = quienAutoriza(base, { producto: id, precio: 0, vendedor_pct });
    if (vendedor_pct === null && (p.vendedor_hasta ?? null) === null) { if (q.minimo !== null && q.vendedor_hasta !== null) sin_tope.push(id); return null; }
    return q.vendedor_hasta;
  };
  const deja = (tabla, x) => Object.fromEntries(Object.entries(x).filter(([k]) => { const va = SE_QUEDA[tabla].includes(k); if (!va && !ES_COSTO.test(k) && !NO_SE_DICE.has(k)) quitados.add(`${tabla}.${campo(k)}`); return va; }));
  const ceros = enCero(tablas), limpia = { ...solo(tablas, TABLAS), ...(ceros.length && { meses_en_cero: ceros }), parametros: { ...deja('parametros', tablas.parametros ?? {}), sin_costos: true } }; for (const k of Object.keys(tablas)) if (!TABLAS.includes(k) && !ES_COSTO.test(k) && !NO_SE_DICE.has(k)) quitados.add(campo(k));
  for (const t of ['lineas', 'familias', 'vendedores', 'ventas', 'clientes', 'cambios', 'cargos', 'condiciones', 'historia']) if (tablas[t]) limpia[t] = tablas[t].filter((x) => t !== 'cargos' || x.tipo !== 'flete').map((x) => deja(t, x)).filter((x) => t !== 'cambios' || hay(x.lista));
  limpia.clientes?.forEach((c) => { if (Array.isArray(c.detenido)) c.detenido = c.detenido.map((x) => solo(x, ['desde', 'hasta'])); });
  limpia.productos = (tablas.productos ?? []).map(({ vendedor_hasta, ...p }) => { const hasta = hay(p.mismo_que) ? null : llega(String(p.id)); return { ...deja('productos', p), ...(hasta !== null && { vendedor_hasta: hasta }) }; });
  if (tablas.solicitudes) limpia.solicitudes = tablas.solicitudes.map((s) => paraVendedor(s, base));
  const todas = conCapturas(tablas, capturas).solicitudes, dice_ = (s) => ['ofrece', 'condicion'].filter((k) => k === 'ofrece' || s.decision).map((k) => aprobado(s, k)).filter(Boolean).join(' · ');
  return { tablas: limpia, capturas: loUltimo(capturas).map((s) => paraVendedor(s, conLoSuyo)), quitados: [...quitados], sin_tope, sin_aprobar: todas.filter(sinAprobar).map((s) => String(s.id)), aprobados: todas.map((s) => ({ id: String(s.id), dice: dice_(s) })).filter((x) => x.dice).map((x) => ({ ...x, ...(HABLA.test(x.dice) && { ojo: true }) })) };
}
/** Los textos que sí pueden ir en una solicitud. Se revisan uno por uno. */
const TEXTOS = { solicitud: ['ofrece', 'duda'], decision: ['condicion', 'falta'] };
const FECHA = /^\d{4}-\d\d(-\d\d(T[\d:.]+Z?)?)?$/, CLAVES = new Set(['id', 'cliente', 'vendedor', 'linea', 'producto', 'cuenta_con']), DICE = { tipo: ['precio', 'plazo'], en: ['todo', 'linea'], mide: ['todo'], estado: ['autorizada', 'autorizada con condición', 'rechazada'], alcance: ['todo', 'adicional', 'al_cumplir'], accion: ['regresa', 'se_queda', 'otro_trato'], duda: [DUDA] };
/** Lee la página ya armada y busca adentro lo que no debe ir. Regresa los lugares donde encontró un costo, un mínimo, un margen, la tasa, quién autorizó, una nota o un texto que nadie aprobó; vacío si está limpia.
 *  Revisa los datos con que se arma la app y comprueba que la hoja que se lee sin programas salga de esos mismos datos y de nada más. */
export function quedanCostos(html, tablas, { hoy, capturas = [] } = {}) {
  const datos = JSON.parse(/<script[^>]*application\/json[^>]*>([\s\S]*?)<\/script>/.exec(html)[1]), mal = [];
  const mira = (x, lugar) => { if (Array.isArray(x)) x.forEach((y, i) => mira(y, `${lugar} ${i + 1}`)); else if (x && typeof x === 'object') for (const [k, v] of Object.entries(x)) { if (ES_COSTO.test(k) && !SI_VA.has(k) && hay(v)) mal.push(`${lugar}, ${campo(k)}`); mira(v, `${lugar}, ${campo(k)}`); } };
  mira(datos.tablas, 'datos'); mira(datos.capturas, 'capturas'); datos.tablas.cargos?.forEach((g, i) => { if (g.tipo === 'flete') mal.push(`datos, cargos ${i + 1}, flete`); });
  const sobra = (x, que, lugar) => { if (!x || typeof x !== 'object') return; for (const [k, v] of Object.entries(x)) if (!DE_SOLICITUD[que].includes(k) && !(TEXTOS[que] ?? []).includes(k) && hay(v)) mal.push(`${lugar}, ${campo(k)}`); };
  // Los textos: uno que aprobó la persona, uno que se arma con las cifras o uno de los que la app dice siempre igual. Cualquier otro lo escribió alguien
  const [base, conLoSuyo] = lasDos(tablas, capturas, hoy), e = entradasDe(tablas, { hoy }), de = new Map(e.productos.map((p) => [p.id, [p.costo, p.minimo].flatMap((v) => (Array.isArray(v) ? v.map((x) => x.valor) : v === null ? [] : [v]))]));
  const texto = (k, v, s, b) => (Array.isArray(v) ? v.every((x) => typeof x !== 'object' && texto(k, x, s, b)) : typeof v !== 'string' || CLAVES.has(k) || FECHA.test(v) || (v.trim() !== '' && Number.isFinite(Number(v))) || (k in DICE ? DICE[k].includes(v) : k === 'falta' ? v.split(/ y (?=que )/).every((x) => LO_QUE_FALTA.includes(x)) : !!s && (k === 'ofrece' ? v === aprobado(s, 'ofrece') : k === 'condicion' && (v === aprobado(s, 'condicion') || v === condicionArmada(b, s, hay(s.decision?.falta) ? loQueFalta(s.decision.falta) : null)))));
  const leeTextos = (x, s, b, lugar) => { for (const [k, v] of Object.entries(x ?? {})) { if (v && typeof v === 'object' && !Array.isArray(v)) leeTextos(v, s, b, `${lugar}, ${campo(k)}`); else if (!texto(k, v, s, b)) mal.push(`${lugar}, ${campo(k)}: un texto que nadie aprobó`); } };
  const secretos = (s, b) => { const x = b.solicitudes.find((y) => String(y.id) === String(s?.id)), dice_ = s ? ['ofrece', 'condicion'].map((k) => aprobado(s, k)).filter(Boolean).join(' ') : ''; return (dice_.match(/\$\s?[\d,]+(?:\.\d+)?|\b\d[\d,]*\.\d+/g) ?? []).some((n) => x?.renglones.some((r) => de.get(r.producto)?.some((c) => Math.abs(c - Number(n.replace(/[$,\s]/g, ''))) < 0.005))); };
  for (const [donde, v, originales, b] of [['datos, solicitudes', datos.tablas.solicitudes, tablas.solicitudes, base], ['capturas', datos.capturas, loUltimo(capturas), conLoSuyo]]) { const suyas = new Map((originales ?? []).map((s) => [String(s.id), s])); (v ?? []).forEach((s, i) => { const l = `${donde} ${i + 1}`, antes = mal.length, o = suyas.get(String(s.id)); sobra(s, 'solicitud', l); for (const k of ['medido', 'decision', 'renegociada']) sobra(s[k], k, `${l}, ${k}`); (s.renglones ?? []).forEach((r, n) => sobra(r, 'renglones', `${l}, renglones ${n + 1}`)); if (mal.length === antes) { const { renglones, ...resto } = s; leeTextos(resto, o, b, l); (renglones ?? []).forEach((r, n) => leeTextos(r, o, b, `${l}, renglones ${n + 1}`)); if (secretos(o, b)) mal.push(`${l}: el texto que se aprobó dice el costo o el mínimo del producto`); } }); }
  if (hay(datos.tablas.usuario)) mal.push('datos, usuario');
  // Y por valor: que ningún número de un producto sea su costo o su mínimo con otro nombre
  for (const [i, p] of (datos.tablas.productos ?? []).entries()) for (const [k, v] of Object.entries(p)) if (k !== 'lista' && typeof v === 'number' && v !== p.lista && de.get(String(p.id))?.some((x) => Math.abs(x - v) < 0.005)) mal.push(`datos, productos ${i + 1}, ${campo(k)}`);
  if (!html.includes(hojaDelVendedor({ tablas: datos.tablas, capturas: datos.capturas, hoy: diaDeLaHoja(datos) }))) mal.push('la hoja que se lee sin programas, que no sale de los datos del archivo');
  return [...new Set(mal)];
}

/** Una página que armó este programa. Solo una de esas se cambia por la nueva. */
const HECHA = /<body class="v-cuerpo" data-app="precios">/;
if (seCorrio(import.meta.url)) await corre(() => {
  const a = process.argv.slice(2), CON_VALOR = ['datos', 'app', 'sale'], op = (k, si_no) => { const i = a.indexOf(`--${k}`); return i >= 0 ? a[i + 1] : si_no; }, sueltos = a.filter((x, i) => !x.startsWith('--') && !CON_VALOR.includes(a[i - 1]?.slice(2)));
  const carpeta = sueltos[0] ?? 'datos', ruta = op('datos', join(carpeta, 'empresa.json')), deVendedor = a.includes('--sin-costos'), delPaquete = !relative(PAQUETE, resolve(dirname(ruta))).startsWith('..'), nombre = delPaquete ? 'Ejemplo' : 'Precios', sale = op('sale', sueltos[1] ?? `${nombre}${deVendedor ? '_vendedor' : ''}.html`), app = op('app', !delPaquete && existsSync('app') ? 'app' : null);
  const junto = (n) => join(dirname(ruta), n), suyas = junto('capturas.json'), colores = existsSync(junto('mia.css')) ? readFileSync(junto('mia.css'), 'utf8') : '';
  if (!existsSync(ruta)) dice(`Todavía no está ${ruta}. Primero corre tu programa, prepara_datos.mjs.`);
  if (existsSync(sale) && !HECHA.test(readFileSync(sale, 'utf8'))) dice(`Ya hay un archivo con ese nombre, y no lo hizo Precios. No lo toqué. Dale otro nombre a la app con --sale.`);
  const tablas = leeJson(ruta), guardadas = existsSync(suyas) ? leeJson(suyas) : [], capturas = Array.isArray(guardadas) ? guardadas : guardadas.solicitudes ?? [], N = abreNombres(conCapturas(tablas, capturas), dirname(ruta)), r = revisa(tablas, { N, ...(tablas.inventada && { hoy: tablas.hoy }) }); if (deVendedor) r.errores = r.errores.filter((x) => x.codigo !== 'sin_costos');      // solo ese: los demás errores también le darían cifras malas a él
  if (r.errores.length && !a.includes('--aunque-no-cuadre')) dice(`Los datos todavía no están bien, y las cifras saldrían mal. No armé la app.\n\n${enPalabras(r)}`);
  const hoy = tablas.inventada ? tablas.hoy : undefined, v = deVendedor ? sinCostos(tablas, { hoy, capturas }) : null;
  if (v?.sin_tope.length) dice(`Falta decir hasta dónde llega un vendedor sin preguntar${v.sin_tope.length < tablas.productos.length ? `, en ${v.sin_tope.length === 1 ? 'un producto' : `${v.sin_tope.length} productos`}` : ''}. No armé su versión.\n\nSin ese dato la app usa ${tablas.parametros?.parte_del_vendedor === undefined ? 'la mitad' : 'una parte'} del camino entre la lista y el mínimo, y así cualquiera que tenga la lista saca tu mínimo con una resta. Pregúntale a la persona cuánto descuento puede dar un vendedor sin preguntarle y ponlo en parametros.vendedor_pct: 10 es hasta 10%. Si cambia de un producto a otro, pon en cada uno vendedor_hasta, el precio más bajo que puede dar.`);
  const html = pagina({ app, tablas: v?.tablas ?? tablas, capturas: v?.capturas ?? capturas, colores }), quedan = v ? quedanCostos(html, tablas, { hoy, capturas }) : [], anotadas = capturas.filter((s) => !s.quitada).length;
  if (quedan.length) dice(`Todavía queda en el archivo algo que un vendedor no debe ver, así que no lo escribí:\n  ${quedan.slice(0, 12).join('\n  ')}`);
  writeFileSync(sale, html);
  console.log(`${sale}: ${(statSync(sale).size / 1048576).toFixed(1)} MB, con ventas a ${r.resumen.ultimo_mes_completo}${anotadas ? ` y ${anotadas === 1 ? 'una solicitud anotada' : `${anotadas} solicitudes anotadas`} en la app` : ''}. Ábrelo con doble clic.`);
  if (v) {
    console.log(`No lleva los campos de costo, mínimo, margen y flete ni la tasa de tu crédito: leí el archivo ya armado, la app y la hoja del iPhone, y no quedó ninguno. Tampoco lleva quién autorizó cada descuento, por qué lo pidió el cliente ni tus notas. ${v.aprobados.length ? `De lo escrito a mano lleva solo ${v.aprobados.length === 1 ? 'el texto que aprobaste' : `los ${v.aprobados.length} textos que aprobaste`}.` : 'No lleva nada escrito a mano.'}`);
    console.log('En un iPhone solo se lee: los precios, hasta dónde puede bajar el vendedor y lo que paga cada cliente. Para anotar, se abre en una computadora.');
    if (v.quitados.length) console.log(`También quité estos campos, porque no sé si dicen un costo: ${v.quitados.join(', ')}.`);
    if (v.sin_aprobar.length) console.log(`En ${v.sin_aprobar.length === 1 ? 'esta solicitud' : 'estas solicitudes'} hay algo escrito a mano que no va, como lo que ofrece el cliente o la condición: ${v.sin_aprobar.slice(0, 12).map(N.solicitud).join(', ')}${v.sin_aprobar.length > 12 ? ` y ${v.sin_aprobar.length - 12} más` : ''}. En su lugar va el trato, escrito desde sus cifras. Si hace falta que un vendedor lea alguno, que la persona lo revise y ponlo en para_vendedor, como dice DATOS.md.`);
    if (v.aprobados.length) console.log(`Tus vendedores van a leer estos textos, que la persona ya aprobó. ${N.ve ? 'Revísalos con ella' : 'No te digo qué dicen: pídele que los lea en la página, en Historial,'} antes de mandar el archivo:\n${v.aprobados.slice(0, 40).map((x) => `  ${N.solicitud(x.id)}: ${(N.ve ? x.dice : RESERVADO).replace(/\s+/g, ' ').replace(/^(.{500}).+$/, '$1…')}${x.ojo ? ' [ojo: habla de costo, margen o mínimo]' : ''}`).join('\n')}${v.aprobados.length > 40 ? `\n  Y otros ${v.aprobados.length - 40}. Míralos en la página, en Historial.` : ''}`);
  } else if (!delPaquete) console.log('Lleva tus costos y tus mínimos: que no salga de esta computadora. Para el celular o para tus vendedores, arma la otra con --sin-costos.');
  if (r.avisos.length) console.log(`${r.avisos.length === 1 ? 'Queda un aviso' : `Quedan ${r.avisos.length} avisos`} de los datos por ver con la persona: node precios/herramientas/revisa.mjs`);
});
