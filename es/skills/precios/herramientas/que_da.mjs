#!/usr/bin/env node
// Enseña lo que regresa cada función del motor con los datos de la persona, para saber qué campos hay antes de hacer una pantalla.
//
//   node precios/herramientas/que_da.mjs                 las funciones que hay, por pantalla
//   node precios/herramientas/que_da.mjs bandeja         los campos que trae y un ejemplo de cada uno
//   node precios/herramientas/que_da.mjs analiza --todo  el resultado completo, en JSON
//   Con --datos precios/ejemplo/empresa.json usa la empresa de ejemplo
//
// Mientras la persona no deje ver los nombres, las cuentas se hacen con una copia donde cada quien es «Cliente 14» o «Vendedor 3» y lo escrito a mano es «texto reservado». Las cifras son las mismas.
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as M from '../motor/index.js';
import { calendario, conCapturas, entradasDe, nombreDeMes, porConfirmar } from './entradas.js';
import { abreNombres, corre, leeJson, seCorrio } from './nombres.mjs';

export const plantillas = JSON.parse(readFileSync(join(dirname(fileURLToPath(import.meta.url)), '../motor/plantillas.json'), 'utf8'));
/** Cada función que usa una pantalla, llamada con algo de los datos: [pantalla, nombre, función].
 *  Las de contestar usan una petición de precio. Los días para pagar los decide quien lleva la cobranza: de esa petición sale paraCobranza, y si es la única que hay, las demás lo dicen. */
export function catalogo(base) {
  const pendientes = M.bandeja(base).lista.map((x) => x.solicitud), de = (f) => pendientes.find(f) ?? base.solicitudes.find(f) ?? null, dias = de(M.esDeDias), s = de((x) => !M.esDeDias(x)) ?? dias, esDias = !!s && s === dias, r = s && !s.decision ? M.sugiere(base, s) : { estado: 'autorizada', propuesta: {} };
  const mayor = (c) => { const x = new Map(); for (const v of base.ventas) if (!base.clientes.get(v.cliente)?.mostrador) x.set(v[c], (x.get(v[c]) ?? 0) + v.cantidad * v.precio); return [...x].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null; };
  const cliente = s?.cliente ?? mayor('cliente'), producto = s?.renglones[0].producto ?? mayor('producto'), familia = base.productos.get(producto)?.familia ?? base.productos.get(producto)?.linea ?? null, con = (f) => (s ? f : () => null), pidio = base.solicitudes.find((x) => x.renegociada?.accion === 'regresa');
  return [
    ['Solicitudes', 'bandeja', () => M.bandeja(base)], ['Solicitudes', 'siDicesQueSi', () => M.siDicesQueSi(base)],
    ['Una solicitud', 'analiza', con(() => M.analiza(base, s))], ['Una solicitud', 'sugiere', con(() => M.sugiere(base, s))], ['Una solicitud', 'porQueConviene', con(() => M.porQueConviene(base, s, r))], ['Una solicitud', 'simula', con(() => M.simula(base, s, esDias ? {} : { alcance: 'adicional' }))], ['Una solicitud', 'volumenes', con(() => M.volumenes(base, s, {}))], ['Una solicitud', 'precedente', con(() => M.precedente(base, s))], ['Una solicitud', 'alternativas', con(() => M.alternativas(base, s))],
    ['Una solicitud', 'quienAutoriza', () => (esDias ? { quien: 'cobranza', texto: M.LO_DECIDE_COBRANZA } : M.quienAutoriza(base, { producto, precio: s ? M.analiza(base, s).renglones[0].pide.precio : 0 }))],
    ['Contestar', 'condicionEnCorto', con(() => M.condicionEnCorto(base, s, r))], ['Contestar', 'respuestaFija', con(() => M.respuestaFija(plantillas, base, s, r))], ['Contestar', 'textoParaCliente', con(() => M.textoParaCliente(plantillas, base, s, r))], ['Contestar', 'paraFacturar', con(() => M.paraFacturar(plantillas, base, s, r))], ['Contestar', 'pideFirma', con(() => M.pideFirma(base, s, r.propuesta))], ['Contestar', 'paraLaDireccion', con(() => M.paraLaDireccion(plantillas, base, s, r))], ['Contestar', 'paraCobranza', () => (dias ? M.paraCobranza(plantillas, base, dias) : null)], ['Contestar', 'listaDePrecios', con(() => M.listaDePrecios(base, s, r.propuesta))],
    ['Historial', 'historial', () => M.historial(base)], ['Historial', 'paraRenegociar', () => M.paraRenegociar(base)], ['Historial', 'compruebaRegreso', () => (pidio ? M.compruebaRegreso(base, pidio, pidio.renegociada.dia) : null)], ['Historial', 'comoCumplen', () => M.comoCumplen(base)], ['Historial', 'porVer', () => M.porVer(base)], ['Historial', 'porVendedor', () => M.porVendedor(base)], ['Historial', 'alDecirNo', () => M.alDecirNo(base)],
    ['Margen', 'margenDelMes', () => M.margenDelMes(base)], ['Margen', 'quienPagaMenos', () => M.quienPagaMenos(base)], ['Margen', 'loQueDejaCadaUno', () => M.loQueDejaCadaUno(base)], ['Margen', 'loQueNoDeja', () => M.loQueNoDeja(base)], ['Margen', 'debajoDelMinimo', () => M.debajoDelMinimo(base)], ['Margen', 'fichaDeCliente', () => M.fichaDeCliente(base, cliente)], ['Margen', 'preciosDeProducto', () => M.preciosDeProducto(base, producto)], ['Margen', 'precioVigente', () => M.precioVigente(base, { cliente, producto, cantidad: 10 })],
    ['Subir precios', 'dondeSubir', () => M.dondeSubir(base, { alza_pct: 5 })], ['Subir precios', 'elasticidades', () => M.elasticidades(base)], ['Subir precios', 'elasticidadDe', () => M.elasticidadDe(base, { producto })], ['Subir precios', 'siMueveElPrecio', () => M.siMueveElPrecio(base, { familia }, 5)], ['Subir precios', 'curvaDePrecio', () => M.curvaDePrecio(base, { familia })], ['Subir precios', 'costoSinPasar', () => M.costoSinPasar(base, familia)], ['Subir precios', 'cuantoLlego', () => M.cuantoLlego(base)], ['Subir precios', 'siSuboElPrecio', () => M.siSuboElPrecio(base, { cliente, producto, alza_pct: 5 })], ['Subir precios', 'siLeSubo', () => M.siLeSubo(base, { cliente, producto, alza_pct: 5 })], ['Subir precios', 'comoVaElAlza', () => M.comoVaElAlza(base, familia)],
    ['Resumen del mes', 'resumenDelMes', () => M.resumenDelMes(base, { nombre_mes: nombreDeMes(base.ultimoCerrado) })],
  ];
}
/** Los datos de datos/empresa.json con lo que se capturó en la app, ya preparados y sin nombres, salvo que la persona los deje ver. crudas: los mismos con sus nombres, para armar la página o compararla. De ahí no se imprime nada. */
export function abre(ruta = 'datos/empresa.json', { hoy } = {}) {
  const t = leeJson(ruta), suyas = join(dirname(ruta), 'capturas.json'), c = existsSync(suyas) ? leeJson(suyas) : [], todas = conCapturas(t, Array.isArray(c) ? c : c.solicitudes ?? []), N = abreNombres(todas, dirname(ruta)), tablas = N.copia(todas), entradas = entradasDe(tablas, { hoy });
  return { tablas, entradas, base: M.prepara(entradas), N, crudas: todas };
}
function forma(x, sangria = '  ', hondo = 0) {
  if (Array.isArray(x)) return `lista de ${x.length}${x.length && typeof x[0] === 'object' && x[0] !== null ? `. El primero:${forma(x[0], sangria, hondo)}` : x.length ? `: ${JSON.stringify(x.slice(0, 3))}` : ''}`;
  if (x === null || typeof x !== 'object') { const t = JSON.stringify(x) ?? 'indefinido'; return t.length > 150 ? `${t.slice(0, 150)}…` : t; }
  if (hondo > 2) return `{ ${Object.keys(x).join(', ')} }`;
  return Object.entries(x).map(([k, v]) => `\n${sangria}${k}: ${k === 'solicitud' ? 'la solicitud, como la recibió' : forma(v, `${sangria}  `, hondo + 1)}`).join('');
}

if (seCorrio(import.meta.url)) await corre(() => {
  const a = process.argv.slice(2), k = a.indexOf('--datos'), ruta = k >= 0 ? a.splice(k, 2)[1] : 'datos/empresa.json', [cual] = a.filter((x) => !x.startsWith('--'));
  if (!existsSync(ruta)) { console.log(`Todavía no está ${ruta}. Primero corre tu programa, prepara_datos.mjs.`); process.exitCode = 1; return; }
  // Va por el canal de los avisos: lo que sale con --todo sigue siendo JSON limpio
  const { base, tablas } = abre(ruta), c = catalogo(base), pregunta = porConfirmar(calendario(tablas)); if (pregunta) console.error(`Ojo: ${pregunta} Pregúntale a la persona antes de darle una cifra.`);
  if (!cual) { for (const p of new Set(c.map((x) => x[0]))) console.log(`${p}: ${c.filter((x) => x[0] === p).map((x) => x[1]).join(', ')}`); return; }
  const x = c.find((y) => y[1] === cual); if (!x) { console.log(`No conozco «${cual}». Corre que_da.mjs sin nada para ver las que hay.`); process.exitCode = 1; return; }
  const r = x[2](); console.log(a.includes('--todo') ? JSON.stringify(r, null, 1) : `${cual}, de la pantalla «${x[0]}». ${r === null ? 'Con estos datos regresa nulo: la pantalla tiene que decirlo.' : `Regresa: ${forma(r)}`}`);
});
