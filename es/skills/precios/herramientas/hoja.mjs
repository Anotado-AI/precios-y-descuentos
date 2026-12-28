// Los precios del vendedor ya escritos en la página, sin programas. Un iPhone que abre el archivo desde WhatsApp, el correo o Archivos no corre los programas
// que trae: sin esta hoja se vería en blanco. Donde sí corren, la hoja no se ve y se abre la app completa.
//
// Trae lo que un vendedor necesita frente al cliente: a cómo está cada producto, hasta dónde puede bajar y qué paga cada quien. Se hace con los datos que ya
// no traen costos ni mínimos, los mismos que van en el archivo. Las pestañas son botones de escoger y los clientes se abren con <details>: no usan programas.
import { bandeja, elPlazo, monto, numero, pesos, piezas, prepara, valorEn, volumenDeHoy } from '../motor/logica.js';
import { loQuePagaHoy } from '../motor/seguimiento.js';
import { fechaLarga } from '../motor/formato.js';
import { llegaHasta, laPuedeDar } from '../app/hasta_donde.js';
import { loQuePide } from '../app/vistas/comun.js';
import { conCapturas, entradasDe, loUltimo } from './entradas.js';

const limpio = (t) => String(t ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]), PREGUNTA = 'Pregunta', ABIERTAS = 40;
const p = (t, clase) => (t ? `<p${clase ? ` class="${clase}"` : ''}>${limpio(t)}</p>` : ''), porNombre = (a, b) => String(a.nombre).localeCompare(String(b.nombre), 'es', { numeric: true });
const tabla = (cabeza, filas) => `<table><thead><tr>${cabeza.map((x) => `<th scope="col">${x}</th>`).join('')}</tr></thead><tbody>${filas.map(([nombre, nota, otro, hasta]) => `<tr><th scope="row">${limpio(nombre)}<small>${limpio(nota)}</small></th><td>${limpio(otro)}</td><td${hasta === PREGUNTA ? ' class="hf-pregunta"' : ''}>${limpio(hasta)}</td></tr>`).join('')}</tbody></table>`;
const abre = (clase, titulo, nota, adentro, abierta) => `<details class="${clase}"${abierta ? ' open' : ''}><summary><b>${limpio(titulo)}</b>${nota ? `<span>${limpio(nota)}</span>` : ''}</summary>${adentro}</details>`;
/** Los renglones, juntos por lo que diga de(x). Regresa [[clave, renglones]], en el orden en que salen. */
const juntos = (l, de) => [...l.reduce((m, x) => m.set(de(x), [...(m.get(de(x)) ?? []), x]), new Map())];

/** La hoja del vendedor. tablas: las que regresa sinCostos(). hoy: el día en que se armó la página, como «2026-12-24». */
export function hojaDelVendedor({ tablas, capturas = [], hoy }) {
  const entradas = entradasDe(conCapturas(tablas, loUltimo(capturas).filter((s) => s.quitada || (s.fecha && s.cliente))), { hoy }), base = prepara(entradas);
  // Si ya paga menos de lo que el vendedor puede dar solo, bajarle más es cosa de su jefe
  const hasta = (producto, paga) => { const x = llegaHasta(base, producto.id); return x === null || x >= paga - 0.004 ? PREGUNTA : pesos(x); };
  const productos = [...base.productos.values()].map((x) => ({ ...x, precio: valorEn(x.lista, base.mesHoy) })).filter((x) => x.precio > 0).sort(porNombre), lineas = juntos(productos, (x) => base.lineas.get(x.linea)?.nombre ?? '').sort(([a], [b]) => !a - !b || a.localeCompare(b, 'es', { numeric: true }));
  const precios = lineas.map(([linea, l]) => { const t = tabla(['Producto', 'Lista', 'Llegas hasta'], l.map((x) => [x.nombre, `Por ${x.unidad ?? 'pieza'}`, pesos(x.precio), hasta(x, x.precio)])); return lineas.length > 1 ? abre('hf-grupo', linea || 'Los demás', productos.length > ABIERTAS ? `${numero(l.length)} ${l.length === 1 ? 'producto' : 'productos'}` : '', t, productos.length <= ABIERTAS) : `<div class="hf-grupo">${t}</div>`; }).join('');
  const loQueCompra = (id) => [...(base.pares.get(id)?.keys() ?? [])].map((x) => ({ producto: base.productos.get(x), al_mes: volumenDeHoy(base, id, x).promedio })).filter((x) => x.producto && x.al_mes > 0).map((x) => ({ ...x, precio: loQuePagaHoy(base, id, x.producto.id).factura })).filter((x) => x.precio !== null).sort((a, b) => b.precio * b.al_mes - a.precio * a.al_mes);
  const espera = juntos(bandeja(base).lista, (x) => x.cliente.id), pendientes = new Map(espera), fichas = [...base.clientes.values()].filter((k) => !k.mostrador).sort(porNombre).map((k) => ({ k, pide: pendientes.get(k.id) ?? [], compra: loQueCompra(k.id) })).filter((x) => x.compra.length || x.pide.length);
  const delCliente = ({ k, pide, compra }) => abre('hf-cliente', k.nombre, [pide.length > 0 && 'Espera respuesta', k.vencido > 0 && `Debe ${monto(k.vencido)}`].filter(Boolean).join('. '), [
    p(`${[k.ciudad, elPlazo(k)].filter(Boolean).join('. ')}.`), k.vencido > 0 && p(`Debe ${monto(k.vencido)} que ya se vencieron, con IVA.`, 'hf-mal'),
    ...pide.map((x) => p(`${loQuePide(x)}. ${laPuedeDar(base, x) ? 'La puedes dar tú.' : 'Pregúntale a tu jefe antes de decirle que sí.'}`, 'hf-pide')),
    compra.length > 0 && tabla(['Producto', 'Paga hoy', 'Llegas hasta'], compra.map((y) => [y.producto.nombre, `${piezas(y.al_mes >= 1 ? Math.round(y.al_mes) : y.al_mes, y.producto.unidad ?? 'pieza')} al mes`, pesos(y.precio), hasta(y.producto, y.precio)]))].filter(Boolean).join(''));
  const deQuien = juntos(fichas, (x) => base.vendedores.get(x.k.vendedor)?.nombre ?? '').sort(([a], [b]) => !a - !b || a.localeCompare(b, 'es')), clientes = deQuien.length > 1 ? deQuien.map(([quien, l]) => abre('hf-grupo', quien || 'Sin vendedor', l.length === 1 ? 'Un cliente' : `${numero(l.length)} clientes`, l.map(delCliente).join(''))).join('') : fichas.length ? `<div class="hf-grupo">${fichas.map(delCliente).join('')}</div>` : '';
  const leyenda = (t) => (t.includes('hf-pregunta') ? p(`Donde dice «${PREGUNTA}», solo tu jefe puede autorizar un precio más bajo.`, 'hf-nota') : '');
  const TABS = [['precios', 'Precios', precios && `${leyenda(precios)}${precios}`], ['clientes', 'Clientes', clientes && `${p(deQuien.length > 1 ? 'Toca tu nombre y luego el del cliente.' : 'Toca un cliente para ver sus precios.', 'hf-nota')}${leyenda(clientes)}${clientes}`]].filter(([, , x]) => x);
  return `<div class="hf">${TABS.map(([k], i) => `<input type="radio" name="hf" id="hf-${k}"${i ? '' : ' checked'}>`).join('')}
<header><b>${limpio(tablas.empresa ?? 'Mi empresa')}</b><span>Precios sin IVA, al ${fechaLarga(hoy, { anio: false }).replace(/^\S+ /, '')}</span></header>
<h1>${TABS.length ? 'Tus precios y hasta dónde puedes bajar' : 'Abre este archivo en una computadora'}</h1>
<p>Aquí solo se lee. Para anotar una solicitud o escribirle a tu jefe, abre este archivo en una computadora.</p>
${TABS.length > 1 ? `<nav>${TABS.map(([k, n]) => `<label for="hf-${k}">${n}</label>`).join('')}</nav>` : ''}
${TABS.map(([k, , x]) => `<section data-hf="${k}">${x}</section>`).join('\n')}</div>`;
}
/** Lo mismo para la app completa, que lleva los costos y no se usa en el teléfono: solo dice qué hacer. */
export const hojaDeAviso = () => '<div class="hf"><h1>Abre este archivo en una computadora</h1><p>Aquí no funciona. Para el teléfono, tu IA te hace la versión para vendedores, que no lleva costos.</p></div>';

/** Va en el <head>. Si los programas corren, esconde la hoja. Si la app no alcanza a abrir, porque el navegador es muy viejo, la vuelve a enseñar. */
export const EMPIEZA = "const h = document.documentElement.classList; h.add('js'); addEventListener('error', () => { if (document.querySelector('.v-empieza')) h.remove('js'); });";
export const ESTILOS = `.js .hf, html:not(.js) .v-armazon { display: none; }
.hf { max-width: 640px; margin: 0 auto; padding: 16px 16px 120px; line-height: 1.42; } .hf > input { position: absolute; opacity: 0; pointer-events: none; } .hf p, .hf h1 { margin: 0; }
.hf header { display: grid; font-size: 15px; } .hf header span, .hf > p, .hf small, .hf summary span, .hf-nota { color: var(--sec); } .hf h1 { margin: 16px 0 6px; font-size: 25px; line-height: 1.16; letter-spacing: -.02em; font-weight: 700; text-wrap: balance; } .hf > p { font-size: 15px; }
.hf nav { position: sticky; z-index: 1; top: calc(8px + env(safe-area-inset-top)); display: flex; gap: 4px; margin: 16px 0 14px; padding: 4px; border-radius: 999px; background: #fff; box-shadow: 0 6px 24px rgb(20 50 90 / .18); } .hf nav label { flex: 1; min-height: 44px; border-radius: 999px; font-size: 15px; font-weight: 600; line-height: 44px; text-align: center; cursor: pointer; }
.hf section { display: none; grid-template-columns: minmax(0, 1fr); gap: 12px; } ${['precios', 'clientes'].map((k) => `#hf-${k}:checked ~ section[data-hf=${k}] { display: grid; } #hf-${k}:checked ~ nav label[for=hf-${k}] { background: var(--azul); color: #fff; } #hf-${k}:focus-visible ~ nav label[for=hf-${k}] { outline: 3px solid var(--celeste); outline-offset: 2px; }`).join(' ')}
.hf-nota { font-size: 15px; } .hf-grupo { padding: 4px 16px; border-radius: 18px; background: #fff; box-shadow: 0 1px 2px rgb(20 50 90 / .08), 0 8px 24px -12px rgb(20 50 90 / .2); }
.hf summary { display: flex; justify-content: space-between; align-items: baseline; gap: 12px; padding: 12px 0; cursor: pointer; list-style: none; } .hf summary::-webkit-details-marker { display: none; } .hf summary b { flex: 1; min-width: 0; font-weight: 600; overflow-wrap: anywhere; } .hf-grupo > summary b { font-size: 18px; letter-spacing: -.015em; font-weight: 700; } .hf summary span { flex: none; max-width: 48%; font-size: 14px; text-align: right; } .hf summary::after { content: '›'; flex: none; margin-left: -4px; color: var(--sec); font-weight: 600; } .hf [open] > summary::after { transform: rotate(90deg); }
.hf-cliente { border-top: 1px solid var(--raya); } .hf-cliente > p { padding-bottom: 8px; font-size: 15px; } .hf-mal { color: #B3261E; } .hf-pregunta { color: var(--sec); } .hf-pide { font-weight: 600; }
.hf table { width: 100%; margin-bottom: 10px; border-collapse: collapse; font-variant-numeric: tabular-nums; } .hf th, .hf td { padding: 9px 0; border-top: 1px solid var(--raya); vertical-align: top; text-align: right; font-weight: 400; text-wrap: balance; } .hf thead th { border: 0; padding-bottom: 4px; color: var(--sec); font-size: 13px; } .hf th:first-child { text-align: left; overflow-wrap: anywhere; } .hf td, .hf th + th { padding-left: 14px; white-space: nowrap; } .hf td:last-child { font-weight: 600; } .hf small { display: block; font-size: 13px; }`;
