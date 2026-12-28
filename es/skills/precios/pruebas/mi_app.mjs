#!/usr/bin/env node
// Lo que tiene que pasar la app ya armada, con los datos de la persona.
//
//   node precios/pruebas/mi_app.mjs                       revisa datos/empresa.json, sus pantallas de app/ y Precios.html; si existe, también Precios_vendedor.html
//   node precios/pruebas/mi_app.mjs --sin-pagina          solo los datos y las cuentas, antes de armar la app
//
// También abre la página en una computadora de mentiras (pagina.js), recorre sus pantallas y toca sus botones. No abre un navegador ni cambia nada.
// Mientras la persona no deje ver los nombres, revisa las cuentas y recorre las pantallas con la copia sin nombres de nombres.mjs, y comprueba aparte que sus cifras sean
// las mismas que con los datos tal cual. Termina con 1 si algo falla. Lo que una computadora no puede ver está
// en PRUEBAS.md, «Lo que se revisa a ojo».
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runInNewContext } from 'node:vm';
import * as M from '../motor/index.js';
import { empaca, pagina, quedanCostos, revisaPagina, sinCostos } from '../herramientas/arma.mjs';
import { compacta, conCapturas, entradasDe, nombreDeMes } from '../herramientas/entradas.js';
import { corre, dilo, leeJson } from '../herramientas/nombres.mjs';
import { abre, catalogo, plantillas } from '../herramientas/que_da.mjs';
import { revisa } from '../herramientas/revisa.mjs';
import { recorreVarios } from './recorre.js';

const PAQUETE = resolve(dirname(fileURLToPath(import.meta.url)), '..'), a = process.argv.slice(2), op = (k, si_no) => { const i = a.indexOf(`--${k}`); return i >= 0 ? a[i + 1] : si_no; };
const RUTA = op('datos', 'datos/empresa.json'), suya = op('app', 'app'), APP = existsSync(suya) ? suya : null, HTML = op('pagina', 'Precios.html'), VENDEDOR = op('vendedor', 'Precios_vendedor.html'), iguales = (x, y, t = 0.011) => Math.abs(x - y) <= t;
let fallas = 0;
function prueba(nombre, f) { try { const r = f(); const mal = Array.isArray(r) ? r : r === undefined || r === true ? [] : [String(r)]; if (mal.length) { fallas += 1; console.log(`Falla   ${nombre}`); for (const x of mal.slice(0, 6)) console.log(`          ${x}`); if (mal.length > 6) console.log(`          y ${mal.length - 6} más`); } else console.log(`Bien    ${nombre}`); } catch (e) { fallas += 1; console.log(`Falla   ${nombre}\n          ${dilo(e)}`); } }

await corre(async () => {
prueba('El paquete está completo y nadie le cambió nada', () => readFileSync(join(PAQUETE, 'HUELLAS.txt'), 'utf8').trim().split('\n').flatMap((l) => { const [h, r] = [l.slice(0, 64), l.slice(66)], x = join(PAQUETE, r); return !existsSync(x) ? [`Falta ${r}. Bájalo otra vez.`] : createHash('sha256').update(readFileSync(x)).digest('hex') !== h ? [`${r} ya no es igual al original. ${/^app\//.test(r) ? 'Las pantallas se cambian en la carpeta app/ de la persona, como dice PANTALLAS.md' : 'Si fue a propósito, lee «Si quiere otra regla» en REGLAS.md'}.`] : []; }));
prueba('Las pruebas de las cuentas pasan en esta computadora', () => { const t = readdirSync(join(PAQUETE, 'pruebas')).filter((x) => x.endsWith('.test.js')).map((x) => join(PAQUETE, 'pruebas', x)), { NODE_TEST_CONTEXT, ...env } = process.env, r = spawnSync(process.execPath, ['--test', '--test-reporter=tap', ...t], { encoding: 'utf8', env }); return r.status === 0 ? [] : (r.stdout.match(/^\s*not ok .*/gm) ?? [r.stderr.slice(0, 400)]); });
if (!existsSync(RUTA)) { console.log(`Falla   Todavía no está ${RUTA}. Primero corre tu programa, prepara_datos.mjs.`); process.exitCode = 1; return; }

const crudas = leeJson(RUTA), hoy = crudas.inventada ? crudas.hoy : undefined, { tablas, base, N: nombres, crudas: conLoAnotado } = abre(RUTA, { hoy }), N = base.ultimoCerrado, datos = revisa(conLoAnotado, { N: nombres, hoy });
prueba('Los datos no tienen errores', () => datos.errores.map((x) => x.texto));
prueba('La venta se comparó con un reporte de la persona', () => (tablas.control?.some((c) => c.facturado) || tablas.revisado?.sin_control ? [] : ['Falta `control` en los datos: lo que facturó sin IVA en dos o tres meses, según otro reporte. Si de veras no lo hay, apúntalo en `revisado`, en sin_control, con la razón.']));

/** Recorre un resultado: ningún número roto, ningún texto con un hueco, y las cuentas que dicen que suman, suman. */
function recorre(x, donde, mal = [], vistos = new Set()) {
  if (typeof x === 'number' && !Number.isFinite(x)) mal.push(`${donde} no es un número`); else if (typeof x === 'string' && /\b(NaN|undefined|null|Infinity)\b|\{\w+\}/.test(x)) mal.push(`${donde} dice «${x.slice(0, 90)}»`);
  if (x === null || typeof x !== 'object' || vistos.has(x)) return mal; vistos.add(x);
  if (x.suma === true && x.total && Array.isArray(x.renglones) && Number.isFinite(x.total.valor)) { const s = x.renglones.reduce((t, r) => t + (r.valor ?? 0), 0); if (!iguales(s, x.total.valor, 0.006 * (x.renglones.length + 1))) mal.push(`${donde}: los renglones suman ${s.toFixed(2)} y el total dice ${x.total.valor}`); }
  for (const [k, v] of x instanceof Map ? [] : Object.entries(x)) recorre(v, `${donde}.${k}`, mal, vistos); return mal;
}
/** Todas las cifras de un resultado, de menor a mayor. Sirve para comparar dos sin decir de quién es cada una. */
const cifras = (x, l = [], vistos = new Set()) => { if (typeof x === 'number') l.push(x); else if (x && typeof x === 'object' && !vistos.has(x)) { vistos.add(x); for (const v of x instanceof Map ? x.values() : Object.values(x)) cifras(v, l, vistos); } return l; }, enFila = (x) => cifras(x).sort((p, q) => p - q);
if (!nombres.ve) prueba('Sin los nombres salen las mismas cifras que con ellos', () => { const b = M.prepara(entradasDe(conLoAnotado, { hoy })); return ['bandeja', 'historial', 'margenDelMes', 'quienPagaMenos', 'loQueNoDeja', 'debajoDelMinimo', 'porVendedor', 'elasticidades'].filter((k) => { const p = enFila(M[k](base)), q = enFila(M[k](b)); return p.length !== q.length || p.some((x, i) => !iguales(x, q[i], Math.max(0.011, Math.abs(x) * 1e-9))); }).map((k) => `${k} no da lo mismo.`); });
prueba('Cada función da cifras completas y sus cuentas suman', () => catalogo(base).flatMap(([, n, f]) => recorre(f(), n)));
prueba('Todas las solicitudes se pueden abrir', () => base.solicitudes.flatMap((s) => [...recorre(M.analiza(base, s), `solicitud ${s.id}`), ...recorre(M.alternativas(base, s), `alternativas de la ${s.id}`)]));
prueba('No se quedó ningún renglón sin leer', () => base.saltados.map((x) => x.motivo));
const doce = base.primerMes === null ? null : M.margen(base, { desde: Math.max(base.primerMes, N - 11), hasta: N });
prueba('Lo facturado en 12 meses es la suma de las ventas, contada aparte', () => { if (!doce) return ['No hay un mes completo con ventas.']; let s = 0; for (const v of tablas.ventas) { const [y, m] = v.fecha.split('-').map(Number), mes = y * 12 + m - 1; if (v.cantidad && mes <= N && mes > N - 12) s += v.importe ?? v.cantidad * v.precio; } return iguales(s, doce.total.facturado, Math.max(1, s * 1e-6)) ? [] : [`La app dice ${doce.total.facturado} y las ventas suman ${s.toFixed(2)}.`]; });
prueba('Por línea, por vendedor y en total sale lo mismo', () => ['facturado', 'contribucion', 'descuento', 'flete'].flatMap((k) => ['por_linea', 'por_vendedor'].flatMap((g) => { const s = doce[g].reduce((t, x) => t + (x[k] ?? 0), 0); return iguales(s, doce.total[k], 0.5) ? [] : [`${k} ${g.replace('_', ' ')} suma ${s.toFixed(2)} y el total dice ${doce.total[k]}`]; })));
prueba('Lo que devuelven bonificaciones, notas y fletes entró completo', () => { const s = (tablas.cargos ?? []).reduce((t, g) => { const [y, m] = g.fecha.split('-').map(Number), mes = y * 12 + m - 1; return mes <= N && mes > N - 12 ? t + g.monto : t; }, 0), x = doce.total.bonificacion + doce.total.notas + doce.total.flete, propios = (tablas.ventas ?? []).some((v) => v.flete || v.bonificacion || v.notas) || (tablas.clientes ?? []).some((c) => c.flete_pct || c.bonificacion_pct); return (propios ? x >= s - 1 : iguales(s, x, 1)) ? [] : [`En tus datos son ${s.toFixed(2)} y la app cuenta ${x.toFixed(2)}.`]; });
// ---------- Los descuentos: lo que se contesta en el mostrador y lo que se le reclama a un cliente
const quien = (tabla) => { const m = new Map((tablas[tabla] ?? []).filter((x) => x.mismo_que).map((x) => [String(x.id), String(x.mismo_que)])); return (x) => { let k = String(x); for (let i = 0; i < 9 && m.has(k); i += 1) k = m.get(k); return k; }; }, clienteDe = quien('clientes'), productoDe = quien('productos'), cerca = (x, y, t = 0.06) => Number.isFinite(x) && Math.abs(x - y) <= t;
const dados = base.solicitudes.filter((s) => M.autorizada(s) && s.tipo !== 'plazo' && s.decision.vigencia_desde !== null && s.decision.vigencia_desde <= base.mesHoy);
prueba('Ningún descuento que ya terminó sale en «¿A cómo se lo doy?»', () => dados.filter((s) => !s.decision.sin_termino && s.decision.vigencia_desde + s.decision.meses - 1 < base.mesHoy && s.renegociada?.accion !== 'se_queda').flatMap((s) => {
  const suyo = base.pares.get(s.cliente) ?? new Map(), desde = s.decision.vigencia_desde, pct = s.decision.descuento_pct ?? s.renglones[0].descuento_autorizado_pct ?? s.renglones[0].descuento_pedido_pct;
  // Si ya pagaba eso antes, o si alguien decidió dejárselo, sí es su precio de siempre
  if ([...suyo.values()].some((v) => [...v].some(([m, x]) => m < desde && x.lista > 0 && cerca((1 - x.facturado / x.lista) * 100, pct, 0.3))) || base.solicitudes.some((o) => o.cliente === s.cliente && o.renegociada?.accion === 'se_queda' && cerca(o.decision?.descuento_pct, pct))) return [];
  return [...suyo.keys()].filter((p) => { const x = M.precioVigente(base, { cliente: s.cliente, producto: p }); return x.origen === 'habitual' && cerca(x.descuento_pct, pct) && !cerca(M.renglonDe(base, s, p)?.descuento_actual_pct, pct) && !(base.condiciones.get(`${s.cliente}|${p}`) ?? []).some((c) => cerca(c.valor, pct)); }).map((p) => `${base.clientes.get(s.cliente)?.nombre}, ${base.productos.get(p).nombre}: contesta ${M.porciento(pct)}, que terminó en ${nombreDeMes(desde + s.decision.meses - 1)}. Si era parejo, va con en: "todo" o en: "linea", sin lista de productos. Si es su precio de siempre, ponlo en condiciones.`);
}));
prueba('Lo que dice que compró cada cliente es lo que se facturó, contado aparte', () => dados.filter((s) => !s.medido && (s.promete_pesos_al_mes > 0 || (s.renglones.length === 1 && !s.en && s.renglones[0].volumen_prometido > 0))).flatMap((s) => {
  const x = M.cumplimiento(base, s), enPesos = s.promete_pesos_al_mes > 0, meses = new Set(x.meses.filter((m) => m.estado === 'cerrado').map((m) => m.mes)), quienes = new Set([s.cliente, ...(s.cuenta_con ?? [])]), entra = s.en === 'todo' || s.mide === 'todo' ? () => true : s.en === 'linea' ? (p) => base.productos.get(p)?.linea === s.linea : (p) => s.renglones.some((r) => r.producto === p); let suma = 0;
  for (const v of tablas.ventas) { const [y, m] = v.fecha.split('-').map(Number); if (v.cantidad && meses.has(y * 12 + m - 1) && quienes.has(clienteDe(v.cliente)) && entra(productoDe(v.producto))) suma += enPesos ? v.importe ?? v.cantidad * v.precio : v.cantidad; }
  return iguales(suma, x.comprado, Math.max(1, Math.abs(suma) * 1e-6)) ? [] : [`Solicitud ${s.id}, ${x.cliente.nombre}: la app dice ${M.numero(x.comprado)} y las ventas suman ${M.numero(suma)}`];
}));
prueba('Ningún cliente con dos claves sale como incumplido sin haberlo preguntado', () => datos.avisos.filter((x) => x.codigo === 'promesa_entre_dos_claves').flatMap((x) => x.ejemplos.map((e) => `${e}. Pon cuenta_con si las dos cuentan, o duda mientras no te contesten.`)));

/** Si el texto trae esa cifra completa: «$68» no está en «$685.30». */
const dice = (t, x) => new RegExp(`${x.replace(/[$.]/g, '\\$&')}(?![\\d]|[.,]\\d)`).test(t);
prueba('El texto para el cliente no trae el mínimo, el costo ni lo que se gana', () => base.solicitudes.flatMap((s) => { const an = M.analiza(base, s); return [{ estado: 'rechazada', propuesta: {} }, { estado: 'autorizada', propuesta: {} }, ...M.alternativas(base, s).alternativas.filter((x) => x.propuesta).map((x) => ({ estado: 'autorizada con condición', propuesta: x.propuesta }))].flatMap((r) => { const t = M.textoParaCliente(plantillas, base, s, r) ?? '', permitidos = new Set(an.renglones.flatMap((x) => [x.lista, x.hoy.precio, x.pide.precio]).concat(M.simula(base, s, r.propuesta).renglones.map((x) => x.precio)).map((x) => M.pesos(x))), secretos = an.renglones.flatMap((x) => [x.minimo, x.costo]).filter((x) => x !== null).map((x) => M.pesos(x)).filter((x) => !permitidos.has(x)); return /m[ií]nimo|costo|margen|contribuci|gan(a|amos|ancia)\b|perd/i.test(t) || secretos.some((x) => dice(t, x)) ? [`Solicitud ${s.id}, ${r.estado}: ${t.slice(0, 120)}`] : []; }); }));
/** En qué se distinguen dos resultados, sin contar el polvo de los decimales. Dice las tres primeras diferencias. */
function distinto(a, b, donde = '', l = []) {
  if (l.length > 2) return l;
  if (typeof a === 'number' && typeof b === 'number') { if (Math.abs(a - b) > Math.max(1e-6, Math.abs(a) * 1e-9)) l.push(`${donde}: aquí da ${a} y en la página ${b}`); return l; }
  if (a === null || b === null || typeof a !== 'object' || typeof b !== 'object') { if (a !== b) l.push(`${donde}: aquí dice «${String(a).slice(0, 80)}» y en la página «${String(b).slice(0, 80)}»`); return l; }
  for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) distinto(a[k], b[k], donde ? `${donde}.${k}` : k, l); return l;
}
prueba('Dentro de la página las cuentas dan lo mismo que aquí', () => { const caja = { console }; runInNewContext(empaca(join(PAQUETE, 'motor/index.js'), { global: 'Precios' }).codigo, caja); const e = entradasDe(JSON.parse(JSON.stringify(compacta(tablas))), { hoy }), P = caja.Precios, b = P.prepara(e), da = (m, x) => JSON.parse(JSON.stringify({ bandeja: m.bandeja(x), historial: m.historial(x), resumenDelMes: m.resumenDelMes(x, {}), quienPagaMenos: m.quienPagaMenos(x), loQueNoDeja: m.loQueNoDeja(x) })); return distinto(da(M, base), da(P, b)); });

if (!a.includes('--sin-pagina')) {
  const lee = (x) => (existsSync(x) ? readFileSync(x, 'utf8') : null), html = lee(HTML), delVendedor = lee(VENDEDOR), adentro = (h) => JSON.parse(/<script type="application\/json" id="datos">([\s\S]*?)<\/script>/.exec(h)[1]), colores = lee(join(dirname(RUTA), 'mia.css')) ?? '';
  const CAPTURAS = join(dirname(RUTA), 'capturas.json'), leidas = existsSync(CAPTURAS) ? leeJson(CAPTURAS) : [], capturas = Array.isArray(leidas) ? leidas : leidas.solicitudes ?? [];
  const alDia = (h, o) => (pagina({ app: APP, capturas, colores, hecho: adentro(h).hecho, ...o }) === h ? [] : [`Cambió algo después de armarla: los datos, una pantalla o los colores. Corre otra vez ${o.tablas === crudas ? 'arma.mjs' : 'arma.mjs --sin-costos'}.`]);
  prueba(`${HTML} está hecho y no puede mandar nada afuera`, () => (html ? revisaPagina(html) : ['Todavía no existe. Corre: node precios/herramientas/arma.mjs']));
  if (html) prueba(`${HTML} está al día con los datos, las pantallas y las cuentas`, () => alDia(html, { tablas: crudas }));
  if (delVendedor) {
    prueba(`${VENDEDOR} no puede mandar nada afuera y está al día`, () => [...revisaPagina(delVendedor), ...(({ tablas, capturas: suyas }) => alDia(delVendedor, { tablas, capturas: suyas }))(sinCostos(crudas, { hoy, capturas }))]);
    prueba(`${VENDEDOR} no trae costos, no recomienda y no dice cuánto deja una venta`, () => {
      const d = adentro(delVendedor), b = M.prepara(entradasDe(conCapturas(d.tablas, d.capturas), { hoy })), v = b.ventas.at(-1), una = { id: 'prueba', dia: b.hoy, cliente: v.cliente, vendedor: null, tipo: 'precio', motivo: '', meses: 3, renglones: [{ producto: v.producto, descuento_pedido_pct: 12 }], decision: null };
      return [...quedanCostos(delVendedor, crudas, { hoy, capturas }).map((x) => `Adentro del archivo quedó ${x}`), ...[una, ...b.solicitudes.filter((s) => !s.decision)].filter((s) => M.sugiere(b, s).estado !== 'sin_datos').map((s) => `Recomienda qué contestar en la solicitud ${s.id}`), ...b.solicitudes.filter((s) => M.autorizada(s) && M.cumplimiento(b, s).dejo).map((s) => `Dice cuánto dejaba lo del descuento ${s.id}`)];
    });
  }
  // Se abre cada una, se tocan sus botones y se lee lo que dicen. Con una empresa grande se ven las primeras de cada tipo
  // Mientras no se vean los nombres, se abren hechas con la copia sin nombres. Que las de verdad salgan de los datos de hoy ya se comprobó arriba
  const sinVer = nombres.ve || !(html || delVendedor) ? null : { tablas: nombres.copia(crudas), capturas: nombres.copia({ solicitudes: capturas }).solicitudes, app: APP, colores }, laDeEl = sinVer && delVendedor && sinCostos(sinVer.tablas, { hoy, capturas: sinVer.capturas });
  const seVe = html && (sinVer ? pagina(sinVer) : html), seVeLaDeEl = delVendedor && (sinVer ? pagina({ ...sinVer, tablas: laDeEl.tablas, capturas: laDeEl.capturas }) : delVendedor);
  const trabajos = [html && [HTML, seVe, ['#/solicitudes', '#/cuenta', '#/cambio', '#/historial', '#/margen', '#/margen/paga-menos', '#/margen/no-deja', '#/margen/minimo', '#/margen/subir', '#/nueva']], delVendedor && [VENDEDOR, seVeLaDeEl, ['#/solicitudes', '#/historial', '#/nueva']]].filter(Boolean).flatMap(([n, h, desde]) => [390, 1200].map((ancho) => ({ n, html: h, anchos: [ancho], desde, fichas: 3, tope: 40, estilo: false, guardado: {} })));
  const vio = await recorreVarios(trabajos.map(({ n, ...x }) => x));
  for (const n of new Set(trabajos.map((x) => x.n))) { const suyos = vio.filter((_, i) => trabajos[i].n === n), v = suyos.flatMap((x) => x.vistas), faltaron = suyos.reduce((s, x) => s + x.faltaron, 0);
    prueba(`${n}: se abren sus pantallas y sus hojas, en celular y en computadora`, () => suyos.flatMap((x) => x.fallas)); console.log(`          Vi ${M.numero(v.length)} pantallas y hojas.${faltaron ? ` Por el tamaño de la empresa no alcancé a ver otras ${M.numero(faltaron)}.` : ''}`);
    const laHoja = n === VENDEDOR ? seVeLaDeEl.split('<div class="hf">')[1]?.split('<script')[0].replace(/<[^>]+>/g, ' ') ?? '' : null; if (n === VENDEDOR) prueba(`${n}: en un iPhone, que no corre programas, se leen sus precios`, () => (/undefined|NaN|\[object/.test(laHoja) ? ['A la hoja le falta un dato.'] : /\$\d/.test(laHoja) ? [] : ['La hoja salió sin precios. Revisa que los productos traigan su precio de lista.']));
    if (n === VENDEDOR) prueba(`${n}: ninguna pantalla habla de costos, de mínimos ni de lo que deja`, () => { v.push(['La hoja que se lee sin programas', null, laHoja]); const suyas = new RegExp([...(tablas.productos ?? []), ...(tablas.clientes ?? [])].map((x) => x.nombre).filter((x) => /m[ií]nim|margen|costo|flete/i.test(x ?? '')).map((x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|') || '(?!)', 'g'); return v.flatMap(([donde, , t]) => { const m = /te conviene|precio mínimo|abajo del mínimo|te deja\b|margen|tu costo|dejas de ganar|ganas \$|flete/i.exec(t.replace(suyas, '')); return m ? [`${donde} dice «${m[0]}»`] : []; }); });
  }
  // Lo que cambió la persona, o su IA, en app/
  const enCarpeta = (c) => (c ? readdirSync(c, { recursive: true, withFileTypes: true }).filter((x) => x.isFile() && !x.name.startsWith('.')).map((x) => join(x.parentPath, x.name).slice(resolve(c).length === c.length ? c.length + 1 : join(c, '/').length).replaceAll('\\', '/')) : []), suyos = enCarpeta(APP), delPaquete = new Set(enCarpeta(join(PAQUETE, 'app')));
  if (suyos.length) {
    const van = new Set(['pantallas.js', 'vendedor.js'].flatMap((x) => empaca(join(PAQUETE, 'app/app.js'), { suyas: APP, en_lugar: { 'pantallas.js': x } }).archivos).map((x) => x.slice(join(PAQUETE, 'app/').length).replaceAll('\\', '/'))), entra = (x) => van.has(x) || x === 'plantillas.json' || (!x.endsWith('.js') && delPaquete.has(x)) || /^piezas\/iconos\/.+\.webp$/.test(x);
    // Un archivo que no es de la app puede llevar en su nombre el de un cliente
    const comoSale = (x) => (nombres.ve || delPaquete.has(x) || /\.(?:js|css|webp|woff2)$/.test(x) || x === 'plantillas.json' ? x : `un archivo ${/\.[a-z\d]{1,5}$/i.exec(x)?.[0] ?? 'sin terminación'}`);
    prueba('Lo que cambiaron en app/ sí entra en la página', () => suyos.filter((x) => !entra(x)).map((x) => (x === 'mia.css' ? 'app/mia.css no entra: los colores van en datos/mia.css.' : `app/${comoSale(x)} no lo usa ninguna pantalla. ¿Está en el mismo lugar que en precios/app/, o falta importarlo?`)));
    prueba('No quedan pantallas por hacer', () => suyos.filter((x) => x.endsWith('.js') && /por hacer/i.test(readFileSync(join(APP, x), 'utf8'))).map((x) => `app/${x} dice «por hacer».`));
    console.log(`Nota    Tuyos en app/: ${suyos.map(comoSale).join(', ')}. Si actualizas el paquete, compáralos con los nuevos.`);
    const usa = (deCual) => { const t = [...delPaquete].filter((x) => x.endsWith('.js')).map((x) => readFileSync(deCual && existsSync(join(deCual, x)) ? join(deCual, x) : join(PAQUETE, 'app', x), 'utf8')).concat(deCual ? suyos.filter((x) => x.endsWith('.js') && !delPaquete.has(x)).map((x) => readFileSync(join(deCual, x), 'utf8')) : []).join('\n'); return new Set(catalogo(base).map((x) => x[1]).filter((n) => new RegExp(`\\b${n}\\b`).test(t))); }, ya = usa(APP), dejaron = [...usa(null)].filter((n) => !ya.has(n));
    if (dejaron.length) console.log(`Nota    Con tus cambios, ninguna pantalla usa ya ${dejaron.join(', ')}. Si dejaste fuera algo a propósito, está bien.`);
  }
}
console.log(fallas ? `\n${fallas === 1 ? 'Falla una prueba' : `Fallan ${fallas} pruebas`}.` : '\nTodo pasa. Sigue con «Lo que se revisa a ojo», en PRUEBAS.md.'); process.exitCode = fallas ? 1 : 0;
});
