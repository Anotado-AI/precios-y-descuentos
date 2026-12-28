// Una página de mentiras, lo mínimo para abrir Precios.html en Node: pinta las pantallas, deja tocar botones, escribir y leer lo que dicen.
// No sustituye verla en un navegador. Sirve para saber, sin instalar nada, que ninguna pantalla se rompe con los datos de la persona.
import vm from 'node:vm';

const camello = (t) => t.replace(/-(\w)/g, (_, x) => x.toUpperCase());
class Nodo {
  get nextSibling() { return this.vecino(1); } get nextElementSibling() { return this.vecino(1, true); } get previousElementSibling() { return this.vecino(-1, true); }
  vecino(d, elemento) { const l = this.padre && (elemento ? this.padre.children : this.padre.hijos); return l?.[l.indexOf(this) + d] ?? null; }
  get parentNode() { return this.padre; } get parentElement() { return this.padre; }
  remove() { if (this.padre) { this.padre.hijos.splice(this.padre.hijos.indexOf(this), 1); this.padre = null; } }
  mete(l, d) { const p = this.padre; if (!p) return; const v = p.pon(l), i = p.hijos.indexOf(this) + d; p.hijos.splice(i, 0, ...v); }
  before(...l) { this.mete(l, 0); } after(...l) { this.mete(l, 1); } replaceWith(...l) { this.mete(l, 0); this.remove(); }
}
class Texto extends Nodo { constructor(t) { super(); this.t = String(t); this.padre = null; } get textContent() { return this.t; } set textContent(t) { this.t = String(t); } cloneNode() { return new Texto(this.t); } }

/** Un selector: nombre, .clase, [atributo], [atributo=valor], :not(…), :scope y las combinaciones con espacio, >, + y coma. */
const partes = (s) => { const l = []; let n = 0, va = ''; for (const c of s) { if (c === '(' || c === '[') n += 1; if (c === ')' || c === ']') n -= 1; if (c === ',' && !n) { l.push(va.trim()); va = ''; } else va += c; } return [...l, va.trim()]; }, guardados = new Map();
function pasosDe(s) { if (!guardados.has(s)) guardados.set(s, partes(s).map((x) => { const l = []; let n = 0, va = '', como = ' '; const mete = () => { if (va) { l.push({ como, simple: va }); va = ''; como = ' '; } }; for (const c of x) { if (c === '(' || c === '[') n += 1; if (c === ')' || c === ']') n -= 1; if (!n && /[\s>+~]/.test(c)) { mete(); if (c.trim()) como = c; } else va += c; } mete(); return l; })); return guardados.get(s); }
function simple(x, s, raiz) {
  const m = /^([\w-]+|\*)?(.*)$/s.exec(s); if (m[1] && m[1] !== '*' && m[1].toLowerCase() !== x.nombre) return false;
  let resto = m[2]; while (resto) {
    let r;
    if ((r = /^\.([\w-]+)/.exec(resto))) { if (!x.classList.contains(r[1])) return false; }
    else if ((r = /^#([\w-]+)/.exec(resto))) { if (x.atributos.id !== r[1]) return false; }
    else if ((r = /^\[([\w-]+)(?:([*^$]?)=["']?([^"'\]]*)["']?)?\]/.exec(resto))) { const y = x.getAttribute(r[1]); if (y === null && x[r[1]] !== true) return false; if (r[3] !== undefined && !(r[2] === '*' ? y.includes(r[3]) : r[2] === '^' ? y.startsWith(r[3]) : r[2] === '$' ? y.endsWith(r[3]) : y === r[3])) return false; }
    else if ((r = /^:not\(([^)]*)\)/.exec(resto))) { if (x.coincide(r[1], raiz)) return false; } else if ((r = /^:is\(([^)]*)\)/.exec(resto))) { if (!x.coincide(r[1], raiz)) return false; }
    else if ((r = /^:has\(([^)]*)\)/.exec(resto))) { if (!x.querySelector(r[1])) return false; }
    else if ((r = /^:scope/.exec(resto))) { if (x !== raiz) return false; } else if ((r = /^:first-child/.exec(resto))) { if (x.padre?.children[0] !== x) return false; } else if ((r = /^:last-child/.exec(resto))) { if (x.padre?.children.at(-1) !== x) return false; }
    else if ((r = /^:nth-child\((\d+)\)/.exec(resto))) { if (x.padre?.children[r[1] - 1] !== x) return false; } else if ((r = /^:(?:checked|disabled)/.exec(resto))) { if (!x[r[0].slice(1)]) return false; }
    else throw new Error(`La página de mentiras no entiende el selector «${s}»: agrégalo en pagina.js.`);
    resto = resto.slice(r[0].length);
  }
  return true;
}
const sigue = (x, l, i, raiz) => { if (!simple(x, l[i].simple, raiz)) return false; if (i === 0) return l[0].como === ' ' || x.padre === raiz; const c = l[i].como; if (c === '>') return !!x.padre && sigue(x.padre, l, i - 1, raiz); if (c === '+') return !!x.previousElementSibling && sigue(x.previousElementSibling, l, i - 1, raiz); for (let p = x.padre; p; p = p.padre) if (sigue(p, l, i - 1, raiz)) return true; return false; };

class Elemento extends Nodo {
  constructor(nombre, pagina) {
    super(); Object.assign(this, { nombre: nombre.toLowerCase(), pagina, hijos: [], padre: null, atributos: {}, oyentes: {}, crudo: '', hidden: false, value: '', disabled: false, checked: false, scrollLeft: 0, scrollTop: 0, selectionStart: 0, selectionEnd: 0, tabIndex: 0 });
    this.style = new Proxy({ setProperty(k, x) { this[k] = String(x); }, getPropertyValue(k) { return this[k] ?? ''; }, removeProperty(k) { delete this[k]; } }, { get: (o, k) => o[k] ?? '', set: (o, k, x) => { o[k] = String(x); return true; } });
    this.dataset = new Proxy({}, { set: (o, k, x) => { o[k] = String(x); return true; } });
    const yo = this, l = () => yo.className.split(' ').filter(Boolean); this.classList = { add: (...x) => { yo.className = [...new Set([...l(), ...x])].join(' '); }, remove: (...x) => { yo.className = l().filter((y) => !x.includes(y)).join(' '); }, contains: (x) => l().includes(x), toggle: (x, si) => { const pone = si ?? !l().includes(x); yo.classList[pone ? 'add' : 'remove'](x); return pone; } };
  }
  get tagName() { return this.nombre.toUpperCase(); } get id() { return this.atributos.id ?? ''; } set id(x) { this.atributos.id = x; } get type() { return this.atributos.type ?? ''; } get href() { return this.atributos.href ?? ''; }
  get className() { return this.atributos.class || ''; } set className(x) { this.atributos.class = x; }
  setAttribute(k, x) { if (k.startsWith('data-')) this.dataset[camello(k.slice(5))] = x; else if (k === 'value') this.value = String(x); else if (['disabled', 'checked', 'hidden'].includes(k)) this[k] = true; if (k !== 'hidden') this.atributos[k] = String(x); }
  getAttribute(k) { return k.startsWith('data-') ? this.dataset[camello(k.slice(5))] ?? null : this.atributos[k] ?? null; } hasAttribute(k) { return this.getAttribute(k) !== null; } toggleAttribute(k, si) { if (si) this.setAttribute(k, ''); else this.removeAttribute(k); }
  removeAttribute(k) { if (k.startsWith('data-')) delete this.dataset[camello(k.slice(5))]; delete this.atributos[k]; if (k === 'hidden' || k === 'disabled') this[k] = false; }
  pon(l) { return l.map((x) => { const y = x instanceof Nodo ? x : new Texto(x); y.remove(); y.padre = this; return y; }); }
  append(...l) { this.hijos.push(...this.pon(l)); } prepend(...l) { this.hijos.unshift(...this.pon(l)); } appendChild(x) { this.append(x); return x; } insertBefore(x, y) { if (y) y.before(x); else this.append(x); return x; } insertAdjacentElement(donde, x) { ({ beforebegin: () => this.before(x), afterbegin: () => this.prepend(x), beforeend: () => this.append(x), afterend: () => this.after(x) })[donde](); return x; }
  replaceChildren(...l) { this.hijos.forEach((x) => { x.padre = null; }); this.hijos = []; this.crudo = ''; this.append(...l); }
  contains(x) { while (x) { if (x === this) return true; x = x.padre; } return false; }
  cloneNode(todo) { const n = new Elemento(this.nombre, this.pagina); Object.assign(n.atributos, this.atributos); Object.assign(n.dataset, this.dataset); n.crudo = this.crudo; n.value = this.value; if (todo) n.append(...this.hijos.map((x) => x.cloneNode(true))); return n; }
  get children() { return this.hijos.filter((x) => x instanceof Elemento); } get childElementCount() { return this.children.length; } get childNodes() { return this.hijos; } get firstChild() { return this.hijos[0] || null; } get firstElementChild() { return this.children[0] ?? null; } get lastElementChild() { return this.children.at(-1) ?? null; } get isConnected() { let x = this; while (x.padre) x = x.padre; return x === this.pagina.raiz; }
  get content() { return this; }
  // Un dibujo entra como texto: se guarda y se vuelve un solo elemento, con sus textos a la vista
  set innerHTML(t) { this.replaceChildren(); const x = String(t); if (this.nombre === 'template' || /^\s*<svg/.test(x)) { const s = new Elemento('svg', this.pagina); s.crudo = x; this.append(s); } else this.crudo = x; } get innerHTML() { return this.crudo || this.hijos.map((x) => (x instanceof Elemento ? x.crudo : x.t)).join(''); }
  get textContent() { return `${[...this.crudo.matchAll(/<(?:text|title|desc|tspan|b|span|small)[^>]*>([^<]*)</g)].map((x) => x[1]).join(' ')}${this.hijos.map((x) => (x instanceof Elemento && x.hidden ? '' : x.textContent)).join(this.hijos.length > 1 && !['p', 'b', 'h1', 'h2', 'h3', 'span', 'small', 'button', 'a', 'dt', 'dd', 'li'].includes(this.nombre) ? ' ' : '')}`; } set textContent(t) { this.replaceChildren(String(t)); }
  todos() { return this.children.flatMap((x) => [x, ...x.todos()]); }
  coincide(s, raiz = this.pagina.raiz) { return pasosDe(s).some((l) => sigue(this, l, l.length - 1, raiz)); } matches(s) { return this.coincide(s); }
  querySelectorAll(s) { return this.todos().filter((x) => x.coincide(s, this)); } querySelector(s) { return this.querySelectorAll(s)[0] || null; }
  closest(s) { let x = this; while (x) { if (x.coincide?.(s)) return x; x = x.padre; } return null; }
  addEventListener(t, f) { (this.oyentes[t] ||= []).push(f); } removeEventListener() {} dispatchEvent(ev) { this.avisa(ev.type, ev); return true; }
  avisa(t, ev = {}) { const e = { target: this, currentTarget: this, preventDefault() {}, stopPropagation() {}, pointerType: 'mouse', pointerId: 1, clientX: 0, clientY: 0, type: t, ...(ev.key && { key: ev.key }) }; for (let x = this; x; x = x.padre) { const y = { ...e, currentTarget: x }; x[`on${t}`]?.(y); (x.oyentes?.[t] || []).forEach((f) => f(y)); if (!['click', 'input', 'change'].includes(t)) break; } }
  toca() { if (this.disabled) throw new Error(`El botón «${this.textContent.trim()}» está apagado.`); const donde = this.nombre === 'a' && this.atributos.href; this.avisa('click'); if (donde && donde.startsWith('#')) this.pagina.ve(donde); else if (donde) this.pagina.salio.push(donde); this.pagina.corre(); }
  escribe(x) { this.value = String(x); this.avisa('input'); this.avisa('change'); this.pagina.corre(); }
  click() { this.avisa('click'); if (this.nombre === 'a' && this.atributos.href) this.pagina.salio.push(this.atributos.href); } focus() { this.pagina.document.activeElement = this; } blur() {} select() {} setSelectionRange() {} animate() { return { finished: Promise.resolve(), cancel() {} }; } showModal() { this.open = true; } close() { this.open = false; } setPointerCapture() {} releasePointerCapture() {} scrollIntoView() {} scrollTo() {} scrollBy() {}
  get clientWidth() { return this.pagina.ancho; } get scrollWidth() { return this.pagina.ancho; } get clientHeight() { return 400; } get scrollHeight() { return 400; } get offsetWidth() { return 100; } get offsetHeight() { return 40; } get offsetLeft() { return 0; } get offsetTop() { return 0; } getBoundingClientRect() { return { left: 0, top: 0, right: 300, bottom: 40, width: 300, height: 40, x: 0, y: 0 }; }
  getContext() { return { font: '', measureText: (t) => ({ width: String(t).length * 6.4 }) }; } getTotalLength() { return 100; } getPointAtLength() { return { x: 0, y: 0 }; }
}

/** Abre el archivo ya armado. Devuelve lo que hace falta para recorrerlo. hoy: detiene la fecha de la computadora, como «2026-12-24». */
export async function abrePagina(html, { ancho = 700, guardado = {}, hoy = null, noGuarda = false } = {}) {
  const errores = [], pagina = { ancho, salio: [] }, oyentes = {}, raiz = new Elemento('html', pagina), head = new Elemento('head', pagina), body = new Elemento('body', pagina); pagina.raiz = raiz; raiz.append(head, body);
  for (const [, id, texto] of html.matchAll(/<script type="application\/json" id="(\w+)">([\s\S]*?)<\/script>/g)) { const s = new Elemento('script', pagina); s.atributos.id = id; s.append(texto); body.append(s); }
  const guion = html.match(/<script>([\s\S]*)<\/script>\s*<\/body>/)?.[1]; if (!guion) throw new Error('La página no trae su programa.');
  const datos = [...body.children], almacen = { ...guardado }, cola = []; let dir = '';
  const document = { body, head, documentElement: raiz, activeElement: null, title: '', visibilityState: 'visible', fonts: { ready: { then() {} } }, createElement: (n) => new Elemento(n, pagina), createElementNS: (_, n) => new Elemento(n, pagina), createTextNode: (t) => new Texto(t), createDocumentFragment: () => new Elemento('div', pagina), getElementById: (id) => raiz.todos().find((x) => x.atributos.id === id) ?? datos.find((x) => x.atributos.id === id) ?? null, querySelector: (s) => raiz.querySelector(s), querySelectorAll: (s) => raiz.querySelectorAll(s), addEventListener: (t, f) => { (oyentes[t] ||= []).push(f); }, execCommand: () => true }; pagina.document = document;
  const DeEseDia = !hoy ? Date : class extends Date { constructor(...x) { if (x.length) super(...x); else { const [a, m, d] = hoy.split('-').map(Number), real = new Date(); super(a, m - 1, d, real.getHours(), real.getMinutes(), real.getSeconds(), real.getMilliseconds()); } } };
  const mundo = {
    document, Node: Nodo, Element: Elemento, HTMLElement: Elemento, Date: DeEseDia, location: { href: 'file:///Precios.html', get hash() { return dir; }, set hash(x) { if (x !== dir) { dir = x; cola.push(() => (oyentes.hashchange || []).forEach((f) => f({}))); } } }, history: { replaceState: (_, __, x) => { if (x) dir = x; } }, localStorage: { getItem: (k) => almacen[k] ?? null, setItem: (k, x) => { if (noGuarda) throw new Error('El navegador no deja guardar'); almacen[k] = String(x); }, removeItem: (k) => { delete almacen[k]; } }, matchMedia: (q) => ({ matches: /reduced-motion/.test(q) || (/min-width:\s*1000/.test(q) && ancho >= 1000), addEventListener() {} }), CSS: { escape: (x) => x }, navigator: { clipboard: { writeText: async () => {} } },
    ResizeObserver: class { constructor(f) { this.f = f; } observe(x) { this.f([{ target: x, contentRect: { width: ancho } }]); } unobserve() {} disconnect() {} }, IntersectionObserver: class { observe() {} disconnect() {} }, addEventListener: (t, f) => { (oyentes[t] ||= []).push(f); }, removeEventListener() {}, scrollTo() {}, scrollY: 0, print() {}, innerWidth: ancho, innerHeight: 800, getComputedStyle: () => ({ bottom: '0', getPropertyValue: () => '' }),
    setTimeout: (f, ms = 0) => { if (ms < 400) cola.push(f); return cola.length; }, clearTimeout() {}, requestAnimationFrame: () => 0, cancelAnimationFrame() {}, Event: class { constructor(t) { this.type = t; } }, structuredClone, URL: Object.assign(function URL_(...x) { return new URL(...x); }, { createObjectURL: (b) => { pagina.bajo = b; return 'blob:x'; }, revokeObjectURL() {} }), Blob: class { constructor(l, o) { this.texto = l.join(''); this.type = o?.type; } }, Intl, TextEncoder,
    console: { ...console, error: (...x) => errores.push(x.map((y) => y?.stack || String(y)).join(' ')), warn: (...x) => errores.push(x.map(String).join(' ')) },
  };
  mundo.globalThis = mundo; mundo.window = mundo; mundo.self = mundo; vm.createContext(mundo);
  pagina.corre = () => { let n = 0; while (cola.length && n < 500) { n += 1; const f = cola.shift(); try { f(); } catch (e) { errores.push(e.stack); } } };
  /** Deja que terminen los cálculos que se hacen aparte. */
  const espera = async () => { for (let i = 0; i < 40; i += 1) { await null; await new Promise((s) => { setImmediate(s); }); if (cola.length) pagina.corre(); else if (i > 1) break; } };
  pagina.ve = (ruta) => { mundo.location.hash = ruta; pagina.corre(); };
  vm.runInContext(guion, mundo, { filename: 'Precios.html' }); await espera();
  const main = () => body.querySelector('main'), hoja = () => body.querySelector('dialog'), junto = (x) => (x?.textContent || '').replace(/\s+/g, ' ').trim();
  return {
    errores, almacen, document, mundo, pagina, espera, main, hoja,
    /** Lo que otra pestaña acaba de guardar: el navegador lo cambia aquí y avisa. */
    deOtraPestana: async (suyo) => { for (const [key, newValue] of Object.entries(suyo)) { almacen[key] = newValue; (oyentes.storage || []).forEach((f) => f({ key, newValue })); } pagina.corre(); await espera(); },
    ve: async (ruta) => { pagina.ve(ruta); await espera(); }, ruta: () => mundo.location.hash,
    texto: () => junto(main()), textoDeLaHoja: () => junto(hoja()), todo: () => junto(body.querySelector('.v-armazon')),
    /** El primer botón o liga que empieza con ese texto. */
    boton: (t, donde = hoja() || body) => { const l = donde.querySelectorAll('button,a').filter((x) => (typeof t === 'string' ? x.textContent.trim().startsWith(t) : t.test(x.textContent.trim()))); if (!l.length) throw new Error(`No encontré el botón «${t}». Hay: ${donde.querySelectorAll('button,a').map((x) => x.textContent.trim()).filter(Boolean).slice(0, 40).join(' | ')}`); return l[0]; },
    /** El campo con ese nombre. */
    campo: (t, donde = hoja() || body) => { const l = donde.querySelectorAll('label').filter((x) => x.textContent.trim().startsWith(t)); if (!l.length) throw new Error(`No encontré el campo «${t}».`); return l[0].querySelector('input,textarea'); },
    toca: async function toca(t, donde) { this.boton(t, donde).toca(); await espera(); },
  };
}
