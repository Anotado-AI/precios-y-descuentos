// Copia de la app «Precios y descuentos» de Anotado. No se edita aquí: para cambiar esta pantalla, lee «Cómo se cambia algo» en PANTALLAS.md.
/* Lo mínimo que usan los componentes y las gráficas: crear elementos, texto con partes en negritas,
   medir texto y escribir cifras. No sabe de ninguna app. */

/** Crea un elemento. crea('div.v-panel.chico', { onclick, datos:{ id:3 }, estilo:{ '--w':'20%' }, 'aria-label':'…' }, 'texto', nodo, [más])
    Los hijos pueden ser texto, nodos, arreglos o nada (null y false se ignoran). El texto nunca se interpreta como HTML. */
export function crea(etiqueta, atributos, ...hijos) {
  const [nombre, ...clases] = etiqueta.split('.');
  const el = document.createElement(nombre || 'div');
  if (clases.length) el.className = clases.join(' ');
  for (const [k, v] of Object.entries(atributos || {})) {
    if (v == null || v === false) continue;
    if (k === 'clase') el.className = `${el.className} ${v}`.trim();
    else if (k === 'datos') { for (const [a, x] of Object.entries(v)) if (x != null && x !== false) el.dataset[a] = x === true ? '' : x; }
    else if (k === 'estilo') { for (const [a, x] of Object.entries(v)) if (x != null) el.style.setProperty(a, x); }
    else if (typeof v === 'function') el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...hijos.flat(Infinity).filter((x) => x != null && x !== false && x !== ''));
  return el;
}

/** Un pedazo de texto en negritas, con tono si hace falta: ['Faltan ', b('$241,200', 'mal')]. */
export const b = (texto, tono) => crea('b.v-b', { datos: { tono } }, texto);

export const esc = (x) => String(x ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
export const sinAcentos = (t) => String(t ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
export const quieto = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ---- cifras. Las apps pueden pasar su propio «formato»; estas son las de entrada. */
/* Se redondea como a mano. 1.65 se guarda como 1.6499…, y toFixed(1) lo escribe 1.6; aquí es 1.7. Lo que redondea a cero no lleva signo. */
const aMano = (x, decimales = 0) => { const f = 10 ** decimales; return Math.round(Number((Math.abs(x) * f).toPrecision(15))) / f; };
const signo = (n, r) => (n < 0 && r ? '−$' : '$');
export const pesos = (n) => { const r = aMano(n); return signo(n, r) + r.toLocaleString('en-US'); };
export const centavos = (n) => { const r = aMano(n, 2); return signo(n, r) + r.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); };
/** $38.4 M, $250 mil, $900. Para ejes y rótulos chicos. */
export const corto = (n) => {
  const a = Math.abs(n);
  if (a >= 999500) return `${signo(n, a)}${aMano(a / 1e6, a >= 1e8 ? 0 : 1)} M`;
  if (a >= 10000) return `${signo(n, a)}${aMano(a / 1e3)} mil`;
  return pesos(n);
};
export const enMillones = (n) => { const r = aMano(n / 1e6, 1); return `${signo(n, r)}${r.toFixed(1)}`; };

/* ---- medir texto, para que ningún rótulo se corte ni se encime */
let pluma;
export function mide(texto, tam = 12, peso = 400) {
  pluma ??= document.createElement('canvas').getContext('2d');
  pluma.font = `${peso} ${tam}px Inter, system-ui, sans-serif`;
  return pluma.measureText(texto).width;
}
/** Parte un texto en renglones que caben en «ancho». */
export function parte(texto, ancho, tam = 12, peso = 400, max = 2) {
  const palabras = String(texto).split(' '), r = [];
  let l = '';
  for (const p of palabras) {
    const n = l ? `${l} ${p}` : p;
    if (l && mide(n, tam, peso) > ancho) { r.push(l); l = p; } else l = n;
  }
  if (l) r.push(l);
  if (r.length > max) { r.length = max; r[max - 1] = recorta(`${r[max - 1]}…`, ancho, tam, peso); }
  return r;
}
export function recorta(texto, ancho, tam = 12, peso = 400) {
  if (mide(texto, tam, peso) <= ancho) return texto;
  let t = texto.replace(/…$/, '');
  while (t.length > 1 && mide(`${t}…`, tam, peso) > ancho) t = t.slice(0, -1).trimEnd();
  return `${t}…`;
}
