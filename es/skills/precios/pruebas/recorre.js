// Recorre todas las pantallas de una página ya armada, toca lo que abre una hoja y dice qué está mal. La usan pantallas.test.js y mi_app.mjs.
import { availableParallelism } from 'node:os';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { abrePagina } from './pagina.js';

/** Lo que nunca debe leer la persona. Los tres primeros cuentan siempre. Los demás son de estilo: con datos de verdad, un producto puede llamarse «Lámina 4 – 6 mm». */
export const FEO = [[/\bNaN\b|\bundefined\b|\bInfinity\b|∞|\[object|\bInvalid Date\b/, 'enseña un valor de programa'], [/\bnull\b/, 'enseña «null»'], [/No pude armar esta pantalla/, 'no se pudo armar'], [/—|–/, 'trae una raya larga'], [/−−|[$]−|[$] |−[$]0(?![.\d,])/, 'escribe mal un monto'], [/(?:^|[^.])\.\.(?!\.)| ,| \.(?!\d)|¿¿|\?\./, 'trae la puntuación mal'], [/\b(?:de el|a el) (?!que\b)[a-záéíóú]/, 'no juntó «de el» o «a el»']];
const NO_TOCA = /WhatsApp|Copiar|Copiado|Imprimir|PDF|Guardar|Quitar|Borrar|Deshacer|Ya pasó|Ya le|Ya quedó|Traer una copia|Cerrar|^Listo|Cobranza dijo/;
const TIRAS = /v-segmentos/;

/** Todas las direcciones que enseña la pantalla abierta. */
const ligasDe = (n) => [...new Set((n?.querySelectorAll('a') ?? []).map((x) => x.atributos.href || '').filter((x) => x.startsWith('#/') && x.length > 2))];
const mira = (texto, donde, fallas, { estilo = true } = {}) => { for (const [re, que] of estilo ? FEO : FEO.slice(0, 3)) { const m = re.exec(texto); if (m) fallas.push(`${donde}: ${que}: «…${texto.slice(Math.max(0, m.index - 50), m.index + 50)}…»`); } };

/** Abre la página y recorre: cada pestaña, cada liga que aparezca (hasta `fichas` de cada tipo) y cada botón que no guarda ni manda nada.
 *  tope: segundos. Con una empresa grande deja de abrir pantallas nuevas al llegar ahí, y `faltaron` dice cuántas no vio.
 *  estilo: falso con los datos de una persona. Entonces solo busca lo que está mal con cualquier dato. */
export async function recorre(html, { anchos = [390, 1200], fichas = 4, desde = [], toca = true, hoy = null, guardado, estilo = true, tope = Infinity } = {}) {
  const fallas = [], vistas = [], alto = Date.now() + tope * 1000; let faltaron = 0;
  for (const ancho of anchos) {
    const p = await abrePagina(html, { ancho, hoy, ...(guardado && { guardado }) }), di = (r) => `${r}, a ${ancho} de ancho`, ya = new Set(), cuantas = {}, faltan = [], agrega = (l) => { for (const x of l) { const tipo = x.split('/')[1]; if (ya.has(x) || !tipo) continue; const esFicha = x.split('/').length > 2 && !['margen', 'historial'].includes(tipo); if (esFicha && (cuantas[tipo] ?? 0) >= fichas) continue; if (esFicha) cuantas[tipo] = (cuantas[tipo] ?? 0) + 1; ya.add(x); faltan.push(x); } };
    mira(p.todo(), di('Al abrir'), fallas, { estilo }); agrega(desde); agrega(ligasDe(p.document.body));
    while (faltan.length) {
      if (Date.now() > alto) { faltaron += faltan.length; break; }
      const r = faltan.shift(); await p.ve(r); const texto = p.texto(); vistas.push([r, ancho, texto]);
      mira(p.todo(), di(r), fallas, { estilo }); if (texto.length < 40) fallas.push(`${di(r)}: salió vacía.`); if (/No encontré lo que buscas/.test(texto)) fallas.push(`${di(r)}: no encontró lo que enseña una liga de la app.`);
      agrega(ligasDe(p.document.body)); if (toca) await botones(p, r, di, fallas, vistas, agrega, estilo, ancho);
    }
    // Lo que va al pie: el resumen, lo anotado y lo que supone la app
    for (const t of ['Resumen para mandar', 'Lo que has anotado', 'Qué supone la app']) { const b = p.document.body.querySelectorAll('.v-pie button').find((x) => x.textContent.trim() === t); if (!b) continue; b.toca(); await p.espera(); const h = p.hoja(); if (!h) fallas.push(`${di(t)}: no abrió.`); else { vistas.push([t, ancho, p.textoDeLaHoja()]); mira(p.textoDeLaHoja(), di(t), fallas, { estilo }); h.remove(); } }
    p.errores.forEach((x) => fallas.push(`A ${ancho} de ancho, la consola dice: ${x.slice(0, 600)}`));
  }
  return { fallas: [...new Set(fallas)], vistas, faltaron };
}
/** Varios recorridos a la vez, para no esperar uno por uno. trabajos: [{ html, ...opciones de recorre }]. Regresa los resultados en el mismo orden. */
export function recorreVarios(trabajos, { a_la_vez = Math.max(1, Math.min(6, availableParallelism() - 2, trabajos.length)) } = {}) {
  const sale = []; let va = 0;
  return Promise.all(Array.from({ length: a_la_vez }, () => new Promise((si, no) => {
    const w = new Worker(new URL(import.meta.url), { workerData: { recorre: true } }), sigue = () => { if (va >= trabajos.length) { w.terminate(); return si(); } const n = va; va += 1; return w.postMessage({ n, ...trabajos[n] }); };
    w.on('message', ({ n, ...r }) => { sale[n] = r; sigue(); }); w.on('error', no); sigue();
  }))).then(() => sale);
}
if (!isMainThread && workerData?.recorre) parentPort.on('message', async ({ n, html, ...o }) => { try { parentPort.postMessage({ n, ...(await recorre(html, o)) }); } catch (e) { parentPort.postMessage({ n, fallas: [e.stack], vistas: [], faltaron: 0 }); } });
const escondido = (x) => { for (; x; x = x.padre) if (x.hidden) return true; return false; };
/** Toca cada botón de la pantalla y, si abre una hoja, cada opción de esa hoja y lo que sigue. Cada cosa se toca una vez por pantalla. */
async function botones(p, r, di, fallas, vistas, agrega, estilo, ancho) {
  const nombre = (b) => (b.getAttribute('aria-label') ?? b.textContent).replace(/\s+/g, ' ').trim(), sirve = (b) => !b.disabled && !escondido(b) && b.getAttribute('role') !== 'switch' && !NO_TOCA.test(nombre(b)), ya = new Set(); let vueltas = 0;
  const revisa = async (camino, nivel) => {
    const h = p.hoja(); if (!h) return; const t = p.textoDeLaHoja(); vistas.push([`${r} › ${camino.join(' › ')}`, ancho, t]); mira(t, di(`${r} › ${camino.join(' › ')}`), fallas, { estilo }); if (nivel >= 3) return;
    const l = h.querySelectorAll('button').filter(sirve).map(nombre).filter((x) => x && !ya.has(`${nivel}·${x}`));
    for (const n of l) { ya.add(`${nivel}·${n}`); let d = p.hoja(); if (!d) { if (!(await llega(camino))) return; d = p.hoja(); } const b = d.querySelectorAll('button').find((x) => nombre(x) === n && sirve(x)); if (!b) { p.hoja()?.remove(); if (!(await llega(camino))) return; continue; } const antes = p.textoDeLaHoja(); if (!(await pulsa(b, [...camino, n]))) return; if (p.hoja() && p.textoDeLaHoja() !== antes) await revisa([...camino, n], nivel + 1); }
  };
  const pulsa = async (b, camino) => { vueltas += 1; const antes = p.ruta(); try { b.toca(); await p.espera(); } catch (e) { fallas.push(`${di(`${r} › ${camino.join(' › ')}`)}: se rompe al tocarlo: ${e.message}`); return false; } if (p.ruta() !== antes) { agrega([p.ruta()]); p.hoja()?.remove(); await p.ve(r); return false; } return true; };
  const llega = async (camino) => { p.hoja()?.remove(); await p.ve(r); for (const [i, n] of camino.entries()) { const b = (i ? p.hoja() : p.main())?.querySelectorAll('button').find((x) => nombre(x) === n && sirve(x)); if (!b || !(await pulsa(b, camino.slice(0, i + 1)))) return false; } return !!p.hoja(); };
  // Una lista repite el mismo botón en cada renglón: basta con los primeros de cada clase
  const clases = {}, lista = p.main().querySelectorAll('button').filter(sirve).filter((b) => { const k = `${b.className}|${b.padre?.className}`; clases[k] = (clases[k] ?? 0) + 1; return clases[k] <= (TIRAS.test(b.padre?.className ?? '') ? 8 : 5); }).map(nombre);
  for (const n of new Set(lista)) { if (vueltas > 90) break; const b = p.main().querySelectorAll('button').find((x) => nombre(x) === n && sirve(x)); if (!b) continue; if (!(await pulsa(b, [n]))) continue; const antes = p.hoja(); if (antes) { await revisa([n], 1); p.hoja()?.remove(); } else { mira(p.texto(), di(`${r} › ${n}`), fallas, { estilo }); vistas.push([`${r} › ${n}`, ancho, p.texto()]); agrega(ligasDe(p.main())); } }
  p.hoja()?.remove();
}
