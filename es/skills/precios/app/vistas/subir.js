// Copia de la app «Precios y descuentos» de Anotado. No se edita aquí: para cambiar esta pantalla, lee «Cómo se cambia algo» en PANTALLAS.md.
// Dónde puedes subir el precio: la misma alza en todas las familias, cada una con su rango. Y la ficha de cada familia.
// Las cifras salen de elasticidad.js. Aquí solo se agrupan (reparte), se escoge qué decir de ellas (loDeLaFamilia) y se dibujan.
import * as v from '../piezas/componentes.js';
import { esc, mide, quieto } from '../piezas/base.js';
import { barrasOrdenadas } from '../piezas/graficas.js';
import { redondea, suma } from '../../motor/logica.js';
import { CAMBIOS_PARA_MEDIR, MESES_PARA_VER_EL_ALZA, PRODUCTOS_PARA_MEDIR, SI_SUBES_TODOS, cambioDeVolumen, comoVaElAlza, conGrupo, cuantoLlego, curvaDePrecio, dondePierdes, dondeSubir, elasticidadDe, elasticidades, planDeSubir, siMueveElPrecio } from '../../motor/elasticidad.js';
import { calendarioDelPlan } from '../../motor/seguimiento.js';
import { conSigno, crea, elMes, enCuenta, enLetra, mayuscula, mesesEnLetra, monto, nota, numero, porciento, puntos, una, verCuenta } from './comun.js';

// ================================================================== palabras
/** Son estimaciones: se dicen en miles o en millones. La cifra al centavo está en «Ver la cuenta». */
const mil = (n) => { const a = Math.abs(n); return a < 500 ? '$0' : a >= 999500 ? `$${(a / 1e6).toFixed(1)} M` : `$${Math.round(a / 1e3)} mil`; };
const conMas = (n) => (mil(n) === '$0' ? '$0' : `${n < 0 ? '−' : '+'}${mil(n)}`);
const enLargo = (n) => { const t = mil(n).replace('.0 M', ' M'); return t === '$1 M' ? '$1 millón' : t.replace(/ M$/, ' millones'); };
/** «$592 a $786 mil», «−$0.8 a $1.2 M»: las dos con la misma unidad. */
const rango = (a, z) => { const M = Math.max(Math.abs(a), Math.abs(z)) >= 999500, u = (n) => { const t = M ? (Math.abs(n) / 1e6).toFixed(1) : String(Math.round(Math.abs(n) / 1e3)); return `${n < 0 && +t ? '−' : ''}$${t}`; }; return `${u(a)} a ${u(z)} ${M ? 'M' : 'mil'}`; };
/** «de $693 a $745 mil», o «en todo el rango» si las dos se escriben igual. */
const deRango = (a, z) => { const t = rango(a, z), [x, y] = t.split(' a '); return y.startsWith(`${x} `) ? 'casi igual en todo el rango' : `de ${t}`; };
/** «$3.3 y $5.2 millones», «$88 y $222 mil». */
const entreDos = (a, z) => rango(a, z).replace(' a ', ' y ').replace(/ M$/, ' millones');
const pct = (n) => porciento(Math.abs(n));
const ejePct = (n) => (n ? `${n > 0 ? '+' : '−'}${pct(n)}` : 'Hoy');
const chica = (t) => t.replace(/^./, (x) => x.toLowerCase());
/** «a, b y c». Con punto y coma si algún nombre ya trae una «y»: «separadores y esquineros; charola agrícola». */
const enFila = (l) => (l.some((x) => / y /.test(x)) && l.length > 1 ? l.join('; ') : l.length > 1 ? `${l.slice(0, -1).join(', ')} y ${l.at(-1)}` : l[0] ?? '');
const anios = (m) => { const n = Math.round((m.hasta - m.desde + 1) / 12); return n === 1 ? 'un año' : `${['', '', 'dos', 'tres', 'cuatro', 'cinco', 'seis', 'siete', 'ocho', 'nueve', 'diez'][n] ?? n} años`; };
/** «Vendes 14% menos» */
const seVende = (x) => (x.volumen_pct === 0 ? 'lo mismo' : `${pct(x.volumen_pct)} ${x.volumen_pct < 0 ? 'menos' : 'más'}`);

const GRUPO = {
  conviene: { nombre: 'Conviene', nota: 'Ganas más aun en lo peor del rango', tono: 'bien', icono: 'si' },
  sin_probar: { nombre: 'Sin probar', nota: 'La cuenta sale a favor, pero nunca has subido tanto', tono: 'cuidado', icono: 'aviso' },
  poco: { nombre: 'Ganas poco', nota: 'Ganas incluso en el peor escenario, pero muy poco', tono: 'claro', icono: 'pausa' },
  depende: { nombre: 'Depende', nota: 'Puedes ganar o perder', tono: 'cuidado', icono: 'aviso' },
  no_conviene: { nombre: 'No conviene', nota: 'Pierdes incluso en el mejor escenario', tono: 'mal', icono: 'no' },
  recien: { nombre: 'Acaban de subir', nota: 'Falta ver cuánto volumen se fue', tono: 'azul', icono: 'reloj' },
  no_se_sabe: { nombre: 'No se sabe', nota: 'Estimado con el rango de familias parecidas', tono: 'gris', icono: 'lupa' },
};
const ORDEN = ['conviene', 'sin_probar', 'poco', 'depende', 'no_conviene', 'recien', 'no_se_sabe'];

// ================================================================== lo que se agrupa
/** Las familias que subieron hace poco: todavía no se sabe cuánto volumen se fue y no toca moverlas otra vez. */
const alzas = (base) => una(base, 'alzas', () => new Map([...base.familias.keys()].map((f) => [f, comoVaElAlza(base, f)]).filter(([, x]) => x && x.alza_pct > 0)));
const recien = (base, f) => { const x = alzas(base).get(f); return x && x.meses < MESES_PARA_VER_EL_ALZA ? x : null; };
/** La misma alza en todas las familias, por grupo. */
export const reparte = (base, alza) => una(base, `subir-${alza}`, () => { const d = dondeSubir(base, { alza_pct: alza }); return { ...d, alza, gana: d.ganas, plan: planDeSubir(base, { alza_pct: alza, donde: d }), cuenta: d.convienen ? d.cuenta : null, por: Object.fromEntries(ORDEN.map((g) => [g, d.lista.filter((x) => x.grupo === g)])) }; });
/** Lo que se dice de una familia, de una vez: su medida, su curva, hasta dónde aguanta, sus productos y si acaba de subir. */
const loDeLaFamilia = (base, id) => una(base, `familia-${id}`, () => {
  const medida = elasticidadDe(base, { familia: id }), prestada = medida.nivel !== 'familia', curva = curvaDePrecio(base, { familia: id }), dentro = curva.filter((p) => !p.fuera);
  let hasta = null; for (const p of dentro.filter((x) => x.cambio_pct > 0)) { if (p.peor <= 0) break; hasta = p.cambio_pct; }
  const tope = hasta !== null && dentro.at(-1).cambio_pct === hasta; if (tope && medida.sube_mas > hasta && siMueveElPrecio(base, { familia: id }, medida.sube_mas).rango.peor > 0) hasta = medida.sube_mas;
  const baja = dentro.filter((p) => p.cambio_pct < 0 && p.peor > 0).sort((a, z) => z.peor - a.peor)[0] ?? null, hoy = siMueveElPrecio(base, { familia: id }, 0).hoy;
  const suyos = [...base.productos.values()].filter((p) => (p.familia ?? p.linea) === id && siMueveElPrecio(base, { producto: p.id }, 1).hay), lineas = new Set(suyos.map((p) => p.linea)), linea = suyos[0]?.linea ?? null;
  const deLinea = (f) => [...base.productos.values()].some((p) => p.familia === f && lineas.has(p.linea)), todas = elasticidades(base).lista, propia = todas.find((x) => x.familia === id);
  return { id, nombre: base.familias.get(id).nombre, medida, prestada, curva, hasta, tope, baja: baja && baja.peor >= (hoy?.contribucion ?? 0) / 1000 ? baja : null, hoy, suyos, linea: base.lineas.get(linea)?.nombre ?? 'su línea', vecinas: prestada ? todas.filter((x) => x.alcanza && (deLinea(x.familia))) : [], conHistoria: propia?.productos_en_total ?? 0, alza: alzas(base).get(id) ?? null, recien: recien(base, id) };
});
/** Cada producto de la familia con su propia ganancia. La medida es la de la familia: uno solo no ha cambiado de precio las veces que hacen falta. */
const porProducto = (base, f, cambio) => una(base, `productos-${f.id}-${cambio}`, () => f.suyos.map((p) => ({ p, ...siMueveElPrecio(base, { producto: p.id }, cambio) })).sort((a, z) => (z.cambio ?? 0) - (a.cambio ?? 0)));
/** Los productos en dos mitades parecidas en venta, para subir primero una y comparar: uno para acá, dos para allá, dos para acá. */
const mitades = (base, f) => una(base, `mitades-${f.id}`, () => {
  const l = f.suyos.map((p) => ({ nombre: p.nombre, vende: siMueveElPrecio(base, { producto: p.id }, 0).hoy.facturado })).sort((a, z) => z.vende - a.vende), dos = [[], []];
  l.forEach((x, i) => dos[[0, 1, 1, 0][i % 4]].push(x));
  return dos.map((x) => ({ productos: x, vende: redondea(suma(x, (y) => y.vende)) }));
});
/** La oración de elasticidad para el resumen que se manda. */
export function oracionDeSubir(base, alza = 3) {
  const r = reparte(base, alza), l = (r.plan.tandas[0] ?? []).map((x) => `${chica(x.nombre)}, ${porciento(x.alza_pct)}`);
  return r.convienen ? `${r.frase} Entre todas serían de ${entreDos(r.peor, r.mejor).replace(' y ', ' a ')} más al año${r.por.recien.length ? `, sin contar ${r.por.recien.length === 1 ? 'la familia que acaba' : `las ${numero(r.por.recien.length)} que acaban`} de subir` : ''}. Empieza por ${l.length > 1 ? 'estas' : 'esta'}: ${l.join('; ')}.` : null;
}

/** El título cuenta también las familias donde ganas poco: ahí subir te deja más, pero no lo suficiente para moverlas. */
export function tituloDeSubir(r) {
  const de = `de tus ${numero(r.lista.length)} familias`, si = porciento(r.alza), n = r.convienen, p = r.ganan_poco, s = r.sin_probar, otras = (k) => (k === 1 ? 'otra' : `otras ${numero(k)}`);
  if (!n && !p) return r.frase;
  if (r.lista.length === 1) return n ? r.frase : `Subir ${si} te deja muy poco: no vale la pena.`;
  if (!n) return `Subir ${si} te deja muy poco: en ninguna ${de} vale la pena.`;
  return `Te conviene subir ${si} en ${n === 1 ? 'una' : numero(n)} ${de}.${p ? ` En ${otras(p)} ganas poco${s ? ` y en ${s === 1 ? 'una' : numero(s)} nunca has subido tanto` : ''}.` : s ? ` En ${otras(s)} nunca has subido tanto.` : ''}`;
}

// ================================================================== la pista: un rango con su punto y la línea del cero
/** Un renglón de la gráfica de rangos. Se crea una vez y con pon() se mueve a sus valores nuevos. */
function pista() {
  const rayas = crea('span.p-rayas'), barra = crea('i.p-rango'), punto = crea('i.p-punto'), el = crea('div.p-pista', { 'aria-hidden': 'true' }, rayas, barra, punto); let escala;
  el.pon = (x, esc_, prestada = false) => {
    if (escala !== esc_) { escala = esc_; rayas.replaceChildren(...esc_.marcas.map((m) => crea('i', { clase: m === 0 ? 'cero' : '', estilo: { left: `${esc_.X(m)}%` } }))); }
    const hay = x && x.valor !== null; barra.hidden = !hay || x.de === null; punto.hidden = !hay; if (!hay) return el;
    if (x.de !== null) { barra.style.left = `${esc_.X(x.de)}%`; barra.style.width = `${esc_.X(x.a) - esc_.X(x.de)}%`; barra.classList.toggle('prestada', prestada); }
    punto.style.left = `${esc_.X(x.valor)}%`; return el;
  };
  return el;
}
/** De dónde a dónde va la gráfica, con marcas redondas. */
function escalaDe(valores, formato, cuantas = 4) {
  const lo = Math.min(0, ...valores), hi = Math.max(0, ...valores), aire = (hi - lo) * 0.03 || 1, a = lo - (lo < 0 ? aire : 0), z = hi + (hi > 0 ? aire : 0) || 1, p = (z - a) / cuantas, m = 10 ** Math.floor(Math.log10(p)), paso = [1, 2, 2.5, 5, 10].map((k) => k * m).find((k) => k >= p), marcas = [];
  for (let k = Math.ceil(a / paso); k * paso <= z; k += 1) marcas.push(k * paso);
  return { X: (n) => redondea(((n - a) / (z - a)) * 100, 3), marcas, formato };
}
/** Los rótulos de la escala. El de en medio se quita si no cabe. */
const eje = (e) => crea('div.p-eje-marcas', { 'aria-hidden': 'true' }, e.marcas.map((m, i) => crea('span', { clase: [m !== 0 && i !== e.marcas.length - 1 && 'medio', e.X(m) < 1 && 'orilla'].filter(Boolean).join(' '), estilo: { left: `${e.X(m)}%` } }, e.formato(m))));
const enEje = (n) => (n ? `${n < 0 ? '−' : ''}${mil(n).replace('.0 M', ' M')}` : '$0');
/** La escala solo cambia al pasar de 3 y de 6%: así, al subir el alza, los rangos crecen a la vista. */
const escalaDelAlza = (base, alza) => { const tope = [3, 6, 10].find((t) => alza <= t); return una(base, `escala-${tope}`, () => escalaDe(reparte(base, tope).lista.filter((x) => x.rango).flatMap((x) => [x.rango.peor, x.rango.mejor]), enEje)); };
const enPista = (x) => ({ valor: x.cambio, de: x.rango?.peor ?? null, a: x.rango?.mejor ?? null });

/** Rangos sueltos, uno por renglón: para el alza que ya entró, las familias vecinas y el resumen. filas: [{ nombre, nota, valor, de, a, texto, tono, prestada }]. */
export function rangos({ titulo, sub, lado, filas, formato, dice }) {
  const e = escalaDe(filas.flatMap((f) => [f.valor, f.de ?? f.valor, f.a ?? f.valor]), formato);
  return crea('figure.v-grafica.p-rangos', null, crea('figcaption.v-graf-cab', null, crea('div', null, crea('h2', null, titulo), sub && crea('p', null, sub)), lado),
    crea('p.v-lector', null, dice ?? filas.map((f) => `${f.nombre}: ${f.texto}`).join('. ')),
    crea('div.p-rangos-caja', { 'aria-hidden': 'true' }, crea('div.p-r.p-eje', null, eje(e)), filas.map((f) => crea('div.p-r', { datos: { tono: f.tono ?? 'azul' } }, crea('span.p-r-nombre', null, f.nombre), pista().pon(f, e, f.prestada), crea('b', null, f.texto)))));
}

/** Las familias donde más deja subir, con su rango, para la hoja que se manda. */
export const rangosDeSubir = (base, alza = 3, cuantas = 5) => rangos({ titulo: `Ganancia adicional al año si subes ${porciento(alza)}`, sub: 'El punto es lo más probable. 8 de cada 10 veces el resultado cae dentro de la barra.', formato: enEje, filas: reparte(base, alza).por.conviene.slice(0, cuantas).map((x) => ({ nombre: x.nombre, ...enPista(x), texto: conMas(x.cambio), tono: 'bien' })) });

// ================================================================== la lista de familias, que es también la gráfica
function listaDeFamilias({ c, base, elegida, alElegir }) {
  const CABEN = c.compu ? 8 : 3, abiertos = c.mem.abiertos ??= {};
  const filas = new Map(), grupos = new Map(ORDEN.map((g) => { const o = GRUPO[g], cuantas = crea('em'), ul = crea('ul'), escala_ = c.compu ? null : crea('div.p-fam.p-eje'), otras = crea('button.p-otras', { type: 'button', datos: { foco: `otras-${g}` }, onclick: () => { abiertos[g] = !abiertos[g]; recorta(g); } }), caja = crea('section.p-grupo', { datos: { tono: o.tono } }, crea('h3', null, v.icono(o.icono), o.nombre, cuantas, crea('small', null, o.nota)), escala_, ul, otras); return [g, { caja, ul, cuantas, escala_, otras }]; }));
  /** De entrada, las primeras de cada grupo. La que está elegida a la derecha siempre se ve, y si solo se esconde una, sale también. */
  const recorta = (g) => { const { otras } = grupos.get(g), l = r_.por[g], sobran = l.length > CABEN + 1 ? l.filter((x, i) => i >= CABEN && !(c.compu && x.familia === viva)) : []; l.forEach((x) => { filas.get(x.familia).li.hidden = !abiertos[g] && sobran.includes(x); }); otras.hidden = !sobran.length; otras.setAttribute('aria-expanded', String(!!abiertos[g])); otras.textContent = abiertos[g] ? 'Ver menos' : sobran.length === 1 ? 'Ver la otra' : `Ver las otras ${numero(sobran.length)}`; };
  const cabeza = c.compu ? crea('div.p-fam.p-eje') : null, cuerpo = crea('div.p-familias', null, cabeza, [...grupos.values()].map((g) => g.caja)); let viva = elegida, escala, r_;
  const nueva = (x) => {
    const p = pista(), toca = c.compu ? { type: 'button', onclick: () => alElegir(x.familia) } : { href: c.liga('familia', x.familia) };
    const nombre = crea(c.compu ? 'button.v-r-nombre' : 'a.v-r-nombre', { ...toca, datos: { foco: `fam-${x.familia}` } }, x.nombre), vende = crea('span.p-vende'), cuanto = crea('b'), monto_ = crea('strong'), entre = crea('small.p-entre'), tanto = crea('span'), ojo = crea('small.p-ojo', { hidden: true }, tanto); vende.append(crea('i', null, 'Vendes '), cuanto);
    const li = crea('li.p-fam', null, nombre, vende, p, monto_, entre, ojo, crea('span.p-punta', { 'aria-hidden': 'true' }, v.icono('punta')));
    return { li, pon(y, esc_, plan) {        // plan: lo que tu plan hace con ella. Si la sube más que el deslizador, el renglón lo dice
      const mas = plan?.alza_pct > y.cambio_pct;
      li.dataset.tono = GRUPO[y.grupo].tono; p.pon(enPista(y), esc_, y.grupo === 'no_se_sabe'); ojo.hidden = !mas && (!y.fuera_de_experiencia || y.grupo === 'no_se_sabe'); tanto.textContent = mas ? `Tu plan la sube ${porciento(plan.alza_pct)} y ganas ${mil(plan.cambio)}` : `Lo más que has subido aquí es ${porciento(y.elasticidad.sube_mas)}`; ojo.dataset.tono = mas ? 'azul' : 'cuidado'; ojo.querySelector('.v-sim')?.remove(); ojo.prepend(v.icono(mas ? 'alza' : 'aviso')); li.toggleAttribute('data-ojo', !ojo.hidden);
      vende.hidden = y.cambio === null; cuanto.textContent = y.cambio === null ? '' : seVende(y); monto_.textContent = y.cambio === null ? 'No se sabe' : conMas(y.cambio); entre.textContent = y.rango ? rango(y.rango.peor, y.rango.mejor) : '';
      nombre.setAttribute('aria-label', `${y.nombre}. ${y.texto} ${y.rango ? `Entre ${rango(y.rango.peor, y.rango.mejor)}.` : ''} ${GRUPO[y.grupo].nombre}`);
    } };
  };
  const marca = () => { for (const [f, x] of filas) if (c.compu && f === viva) x.li.setAttribute('aria-current', 'true'); else x.li.removeAttribute('aria-current'); };
  const pon = (r) => {
    r_ = r; const antes = new Map(); if (filas.size && !quieto()) for (const [f, x] of filas) if (!x.li.hidden) antes.set(f, x.li.getBoundingClientRect().top);
    const esc_ = escalaDelAlza(base, r.alza);
    if (esc_ !== escala) { escala = esc_; for (const g of grupos.values()) g.escala_?.replaceChildren(eje(esc_)); cabeza?.replaceChildren(crea('span.p-c-nombre', null, 'Familia'), crea('span.p-vende', null, 'Vendes'), eje(esc_), crea('span.p-c-monto', null, 'Al año')); }
    for (const g of ORDEN) {
      const { caja, ul, cuantas } = grupos.get(g), l = r.por[g]; caja.hidden = !l.length; cuantas.textContent = String(l.length); if (g === 'no_se_sabe') caja.querySelector('small').textContent = l.some((x) => x.cambio === null) ? 'Todavía falta historial para medirlas' : GRUPO[g].nota;
      l.forEach((x, i) => { if (!filas.has(x.familia)) filas.set(x.familia, nueva(x)); const f = filas.get(x.familia); f.pon(x, esc_, r.plan.lista.find((y) => y.familia === x.familia)); if (ul.children[i] !== f.li) ul.insertBefore(f.li, ul.children[i] ?? null); });
      recorta(g);
    }
    marca();
    for (const [f, y] of antes) { const li = filas.get(f).li; if (li.hidden) continue; const dy = y - li.getBoundingClientRect().top; if (Math.abs(dy) > 1) li.animate([{ transform: `translateY(${dy}px)` }, { transform: 'none' }], { duration: 360, easing: 'cubic-bezier(.22,1,.36,1)' }); }
  };
  return { cuerpo, pon, elige: (f) => { viva = f; for (const g of ORDEN) recorta(g); marca(); } };
}

// ================================================================== cuando ninguna familia se puede medir
/** Una empresa que nunca ha subido unos productos sí y otros no todavía no sabe cuánto volumen se va. Lo que sí se sabe es cuánto aguanta perder. */
function sinMedida(e, c) {
  const base = e.base; let alza = c.mem.alza ?? 3; const caja = crea('div');
  const pon = () => {
    const l = reparte(base, alza).lista, con = l.filter((x) => x.empata_con_volumen_pct !== null), sin = l.filter((x) => x.empata_con_volumen_pct === null);
    v.pinta(caja, con.length > 0 && barrasOrdenadas({ titulo: 'Cuánto volumen aguantas perder', sub: `Si subes ${porciento(alza)} y vendes eso menos, ganas lo mismo que hoy`, formato: pct, filas: con.map((x) => ({ id: x.familia, nombre: x.nombre, valor: -x.empata_con_volumen_pct, ...(c.compu && { nota: `Vendes ${enLargo(x.hoy.facturado)} al año` }) })), alTocar: (f) => c.ve('familia', f.id) }),
      sin.length > 0 && nota(`${sin.length === 1 ? `${sin[0].nombre} no sale` : `${enLetra(sin.length).replace(/^./, (x) => x.toUpperCase())} familias no salen`} porque hoy ${sin.length === 1 ? 'te cuesta' : 'te cuestan'} más de lo que cobras: ahí subir siempre te ayuda.`));
  };
  const control = v.deslizador({ nombre: 'Si subes la lista', valor: alza, min: 1, max: 10, paso: 1, formato: (n) => `${n}%`, alMover: (n) => { if (n === alza) return; alza = c.mem.alza = n; pon(); } }); pon();
  return [v.frase({ titulo: 'Todavía no se puede saber cuánto volumen pierdes si subes el precio.', texto: 'Tu lista no ha cambiado o siempre subió pareja, y sin comparar unos productos con otros no hay medida. Mientras, aquí ves cuánto aguantas perder en cada familia.', lado: v.panel({ clase: 'v-justo' }, control) }),
    v.rejilla('mitades', v.panel({}, caja), v.panel({ titulo: 'Cómo medirlo en tu próxima alza' }, pasos([[v.b('Sube la mitad de los productos'), ' de una familia y deja igual la otra mitad. En la ficha de cada familia ya están las dos mitades.'], [v.b('Espera tres meses'), ' y compara lo que vendió cada mitad.'], [v.b('Sube la otra mitad.'), ' Con doce cambios de precio, la app ya te dice cuánto volumen se va y dónde te conviene subir.']]), crea('div.p-pie', null, v.enlace({ texto: 'Cómo se mide', icono: 'lupa', alTocar: () => comoSeMide(e) }))))];
}

// ================================================================== la pantalla
export function subir(e, c) {
  if (!c.luego('elasticidades', () => elasticidades(e.base))) return [v.frase({ titulo: 'Dónde puedes subir el precio', texto: 'Calculando cuánto volumen cambia en cada familia cuando sube el precio.' }), v.panel({}, v.espera(5, 'Calculando'))];
  const base = e.base; let alza = c.mem.alza ?? 3, r = reparte(base, alza);
  if (!r.lista.length && /costo/.test(r.frase)) return [v.frase({ titulo: r.frase }), v.panel({}, v.vacio({ icono: 'etiqueta', titulo: 'Falta un dato', texto: 'Carga el costo de cada producto o el margen de su línea para ver cuánto ganas o pierdes al subir precios.' }))];
  if (!r.lista.length) return [v.frase({ titulo: r.frase, texto: 'Con las ventas y los precios de lista de un año ya se puede empezar a medir.' }), v.panel({}, v.vacio({ icono: 'etiqueta', titulo: 'Faltan ventas', texto: 'Cuando tengas ventas registradas, aquí verás cuánto ganas o pierdes al subir cada familia.' }))];
  if (r.lista.every((x) => x.cambio === null)) return sinMedida(e, c);
  const subieron = [...alzas(base).values()].filter((x) => x.meses < MESES_PARA_VER_EL_ALZA), elegida = r.lista.some((x) => x.familia === c.mem.familia) ? c.mem.familia : (r.por.conviene[0] ?? r.lista[0]).familia;
  const laFrase = (lado) => v.frase({ titulo: tituloDeSubir(r), lado, cuenta: enCuenta(r.cuenta, c, { nota: elRango(r) }),
    texto: [r.convienen ? `${r.convienen === 1 ? 'Sería' : 'Entre todas serían'} ${enLargo(r.gana)} más al año, con un rango de ${entreDos(r.peor, r.mejor).replace(' y ', ' a ')}.` : r.sin_probar ? 'Prueba con un alza más chica, o sube primero la mitad de los productos y compara.' : 'Prueba con un alza más chica o abre una familia para ver por qué.', subieron.length > 0 && ` No cuento ${subieron.length === 1 ? 'la familia que acaba' : `las ${numero(subieron.length)} que acaban`} de subir.`].filter(Boolean).join('') });
  const lado = crea('div.p-pegado'), pintaLado = () => c.compu && v.pinta(lado, alLado(e, c, c.mem.familia ?? elegida, alza));
  const empieza = crea('div'), antes = crea('div'), pintaEmpieza = () => { v.pinta(empieza, r.plan.suben.length > 0 && tuPlan(r, base, c, (f) => { c.mem.familia = f; lista.elige(f); pintaLado(); })); v.pinta(antes, r.convienen > 0 && antesDeSubir(r, base, c)); };
  const lista = listaDeFamilias({ c, base, elegida, alElegir: (f) => { c.mem.familia = f; lista.elige(f); pintaLado(); } });
  const control = v.deslizador({ nombre: 'Si subes la lista', valor: alza, min: 1, max: 10, paso: 1, formato: (n) => `${n}%`, alMover: (n) => { if (n === alza) return; alza = c.mem.alza = n; r = reparte(base, n); arriba.querySelector('.v-frase-texto').replaceWith(laFrase().querySelector('.v-frase-texto')); lista.pon(r); pintaLado(); pintaEmpieza(); } });
  const arriba = laFrase(v.panel({ clase: 'v-justo' }, control)); lista.pon(r); pintaLado(); pintaEmpieza();
  return [arriba, v.rejilla('lista-ficha',
    crea('div.v-pila', null,
      empieza,
      v.panel({ titulo: `Lo que cambia tu ganancia al año${c.compu ? ', por familia' : ''}`, sub: c.compu ? 'El punto es lo más probable. 8 de cada 10 veces el resultado cae dentro de la barra.' : '8 de cada 10 veces el resultado cae dentro de la barra.' }, lista.cuerpo, crea('div.p-pie', null, v.enlace({ texto: 'Cómo se mide', icono: 'lupa', alTocar: () => comoSeMide(e) }))),
      subieron.length > 0 && v.panel({}, comoVan(subieron, base, c)), antes),
    v.soloCompu(lado))];
}

/** Lo que hay que saber del rango del total, en «Ver la cuenta». */
const elRango = (r) => `${r.convienen > 1 ? `El rango de ${entreDos(r.peor, r.mejor).replace(' y ', ' a ')} suma lo peor de cada familia y lo mejor de cada una, como si a todas les fuera mal o bien al mismo tiempo. Son los extremos: lo normal es que a unas les vaya mejor que a otras y el total caiga más cerca del centro. ` : ''}Medimos cada familia por separado, con las piezas de los últimos 12 meses a los precios y costos de hoy. La cuenta supone que el alza llega completa a la factura.`;
const porElCosto = (x, c) => { const p = x.sin_pasar, mes = c.reloj.mes(p.desde)?.nombre; return `Su costo subió ${porciento(p.costo_pct)} en ${mes} y su lista ${p.lista_pct ? `solo ${porciento(p.lista_pct)}` : 'no se ha movido'}.`; };
/** Si con esa alza recupera el costo que no ha pasado, o cuánto le falta. */
const loRecupera = (x) => (x.alza_pct + 0.25 >= x.sin_pasar.alza_pct ? `Con ${porciento(x.alza_pct)} recuperas ese costo` : `Recuperarlo pide ${porciento(x.sin_pasar.alza_pct)}, y nunca has subido más de ${porciento(x.elasticidad.sube_mas)} aquí. Con ${porciento(x.alza_pct)}`);
const loPeor = (x) => (enLargo(x.rango.peor) === enLargo(x.cambio) ? 'Aun en lo peor del rango ganas casi lo mismo.' : `En lo peor del rango ganas ${enLargo(x.rango.peor)}.`);
/** Lo que deja el plan contra la misma alza en esas mismas familias, y de cuáles sale la diferencia. */
export function contraParejo(p) {
  const { dif, suben_mas: mas } = p.en_las_mismas, n = p.suben.length, estas = n === 1 ? 'esa familia' : `esas ${numero(n)}`, tope = p.suben.filter((x) => x.alza_pct < p.alza_pct), gana = `Ganas cerca de ${enLargo(p.ganas)} más al año`;
  if (dif >= 0.01 * p.ganas) { let suma_ = 0; const todo = suma(mas, (x) => x.dif), l = mas.filter((x) => { const cabe = suma_ < 0.9 * todo; if (cabe) suma_ += x.dif; return cabe; }).slice(0, 3), son = suma(l, (x) => x.dif); return `${gana}, ${enLargo(dif)} más que si a ${n === 1 ? 'esa misma familia' : `esas mismas ${numero(n)} familias`} ${n === 1 ? 'le' : 'les'} subes ${porciento(p.alza_pct)}${n === 1 ? '' : ' a todas'}. ${son >= 0.995 * todo ? 'La diferencia sale' : son >= 0.75 * todo ? 'Casi todo sale' : 'Lo que más suma sale'} de subir ${enFila(l.map((x) => `${chica(x.nombre)} ${porciento(x.alza_pct)}`))}.`; }
  return `${gana} al aplicar el alza en ${estas}.${tope.length ? ` ${tope.length === 1 ? `${mayuscula(chica(tope[0].nombre))} sube` : `${mayuscula(enLetra(tope.length))} suben`} menos de ${porciento(p.alza_pct)}, porque nunca ${tope.length === 1 ? 'la has' : 'las has'} subido tanto.` : ''}`;
}
/** «No le subas a tarimas: ahí pierdes. Tampoco muevas por ahora otras seis: en tres puedes perder…» */
export function dondeNo(p) {
  const de = (g) => p.quietas.filter((x) => x.grupo === g), no = de('no_conviene'), otras = p.quietas.filter((x) => x.grupo !== 'no_conviene'), RAZON = [['depende', (n) => `en ${enLetra(n)} puedes perder`], ['poco', (n) => `en ${enLetra(n)} ganas muy poco`], ['sin_probar', (n) => `en ${enLetra(n)} nunca has subido tanto`], ['no_se_sabe', (n) => `${enLetra(n)} todavía no se ${n === 1 ? 'puede' : 'pueden'} medir`], ['recien', (n) => `${enLetra(n)} ${n === 1 ? 'acaba' : 'acaban'} de subir`]], por = RAZON.filter(([g]) => de(g).length).map(([g, f]) => f(de(g).length));
  return [no.length && `No le subas a ${no.map((x, i) => `${!i ? '' : i === no.length - 1 ? ' ni a ' : ', a '}${chica(x.nombre)}`).join('')}: ahí pierdes.`, otras.length && `${no.length ? 'Tampoco muevas' : 'No muevas'} por ahora ${otras.length === 1 ? chica(otras[0].nombre) : `otras ${enLetra(otras.length)}`}: ${otras.length === 1 ? por[0].replace(/^en una /, 'ahí ').replace(/^una /, '') : enFila(por)}.`].filter(Boolean).join(' ');
}
/** Tu plan en un calendario: qué familias suben cada trimestre, con cuánto, y lo que llevas ganado al año. */
function tuPlan(r, base, c, elige) {
  const p = r.plan, l = calendarioDelPlan(base, p, MESES_PARA_VER_EL_ALZA), parejas = (f) => f.every((x) => x.alza_pct === f[0].alza_pct), no = dondeNo(p);
  const porque = (x) => (x.sin_pasar ? `Su costo subió ${porciento(x.sin_pasar.costo_pct)} en ${elMes(c, x.sin_pasar.desde)}` : x.al_tope ? 'Es lo más que has subido aquí' : null), una_ = (x, i) => { const por = i === 0 && porque(x); return crea('li', null, crea(c.compu ? 'button' : 'a', { type: c.compu ? 'button' : null, href: c.compu ? null : c.liga('familia', x.familia), onclick: c.compu ? () => elige(x.familia) : null }, crea('span', null, x.nombre, por && crea('small', null, por)), crea('b', null, porciento(x.alza_pct)))); };
  // en el celular las que siguen van en una oración: las primeras tres son las que se tocan hoy
  const enTexto = (f) => (parejas(f) ? `${mayuscula(enFila(f.map((x) => chica(x.nombre))))}, ${porciento(f[0].alza_pct)}` : mayuscula(enFila(f.map((x) => `${chica(x.nombre)} ${porciento(x.alza_pct)}`))));
  return v.panel({ titulo: l.length === 1 ? `Tu plan: ${p.suben.length === 1 ? 'sube esta familia' : `sube estas ${enLetra(p.suben.length)}`}` : `Tu plan: ${enLetra(l[0].familias.length)} familias cada trimestre`, sub: contraParejo(p) },
    crea('div.p-tri', null, crea('div.p-tri-cab', { 'aria-hidden': 'true' }, crea('span', null, 'Cuándo'), crea('span', null, 'Cuánto subes'), crea('span', null, 'Llevas al año')), crea('ol', null, l.map((x, i) => crea('li', null,
      crea('p.p-tri-c', null, crea('b', null, i === 0 ? 'Ahora' : mayuscula(elMes(c, x.mes))), i > 0 && crea('small', null, x.dentro_de === 12 ? 'en un año' : `en ${numero(x.dentro_de)} meses`)),
      c.compu || i === 0 ? crea('ul.p-tri-f', null, x.familias.map((y) => una_(y, i))) : crea('p.p-tri-f', null, `${enTexto(x.familias)}.`),
      crea('p.p-tri-g', null, crea('small', null, i ? 'Llevas ' : ''), conMas(x.lleva), crea('small', null, i ? '' : ' al año')), crea('span.p-tri-b', { 'aria-hidden': 'true' }, crea('i', { estilo: { width: `${Math.max(2, (x.lleva / p.ganas) * 100)}%` } })))))),
    no && crea('p.p-aire', null, no),
    crea('div.p-aire', null, v.boton({ texto: 'Ver el plan y mandarlo', icono: 'resumen', alTocar: () => elPlan(p, r, base, c) })));
}
/** «Ahora», «En diciembre», «En un año». */
const cuando = (c, base, i) => (i === 0 ? 'Ahora' : i === 4 ? 'En un año' : i > 4 ? `En ${numero(i * MESES_PARA_VER_EL_ALZA)} meses` : `En ${elMes(c, base.mesHoy + i * MESES_PARA_VER_EL_ALZA)}`);
/** Por qué no se mueve cada grupo: en la hoja y en el texto que se manda. */
function lasQuietas(p, base, c) {
  const de = (g) => p.quietas.filter((x) => (Array.isArray(g) ? g.includes(x.grupo) : x.grupo === g)), cierre = (l) => c.reloj.mes(Math.max(...l.map((x) => alzas(base).get(x.familia).desde)) + MESES_PARA_VER_EL_ALZA - 1)?.nombre;
  // cada grupo con lo que le dices a la persona y lo que ella le dice a su equipo
  return [
    [de('no_conviene'), (l) => [`${l.length === 1 ? 'Ahí pierdes' : 'En estas pierdes'} más por lo que dejas de vender que lo que ganas por precio.`, `${l.length === 1 ? 'Ahí perderíamos' : 'En estas perderíamos'} más por lo que dejamos de vender que lo que ganamos por precio.`]],
    [de(['depende', 'igual']), (l) => [`${l.length === 1 ? 'Aquí' : 'En estas'} no es seguro que ganes: puedes perder.`, `${l.length === 1 ? 'Ahí' : 'En estas'} no es seguro que ganemos: podemos perder.`]],
    [de('poco'), (l) => [`${l.length === 1 ? 'Aquí' : 'En estas'} ganas muy poco: si esos clientes compran un poco menos de lo demás, se borra.`, `${l.length === 1 ? 'Ahí' : 'En estas'} ganaríamos muy poco para lo que arriesgamos.`]],
    [de('sin_probar'), () => ['La cuenta sale a favor, pero nunca has subido tanto ahí. Pruébalo primero en la mitad de los productos.', 'La cuenta sale a favor, pero nunca hemos subido tanto. Primero hacemos una prueba chica.']],
    [de('no_se_sabe'), (l) => [`Todavía no se puede medir cuánto dejarías de vender. ${l.length === 1 ? 'Abre su ficha' : 'Abre cada ficha'} para ver cómo probarla.`, 'Todavía no sabemos cuánto dejaríamos de vender. Primero hacemos una prueba chica.']],
    [de('recien'), (l) => { const m = cierre(l) ?? 'el trimestre', a = l.length === 1 ? 'Acaba' : 'Acaban'; return [`${a} de subir. Espera a que cierre ${m} para ver cuánto volumen se fue.`, `${a} de subir. Esperamos a que cierre ${m} para ver cuánto volumen se fue.`]; }],
  ].filter(([l]) => l.length).map(([l, f]) => { const [texto, manda] = f(l); return { grupo: l[0].grupo, familias: l.map((x) => x.nombre), texto, manda }; });
}
/** El plan en texto, listo para WhatsApp: qué sube, cuánto, cuándo y qué no se mueve. */
export function textoDelPlan(p, base, c) {
  const parejas = (l) => l.every((x) => x.alza_pct === l[0].alza_pct), tanda = (l, i) => (i === 0 ? `Ahora:\n${l.map((x) => `• ${x.nombre}, ${porciento(x.alza_pct)}.${x.sin_pasar ? ` ${porElCosto(x, c)}` : ''}`).join('\n')}` : parejas(l) ? `${cuando(c, base, i)}, ${porciento(l[0].alza_pct)}: ${enFila(l.map((x) => chica(x.nombre)))}.` : `${cuando(c, base, i)}: ${l.map((x) => `${chica(x.nombre)}, ${porciento(x.alza_pct)}`).join('; ')}.`);
  const quietas = lasQuietas(p, base, c), [ahora, ...luego] = p.tandas.map(tanda);
  return [`Plan para subir la lista${c.E?.meta?.nombre && !c.E.meta.letrero ? `. ${c.E.meta.nombre}` : ''}`, ahora, luego.join('\n'), quietas.length && `No las movemos por ahora:\n${quietas.map((q) => `• ${mayuscula(enFila(q.familias.map(chica)))}. ${q.manda}`).join('\n')}`,
    `Cada familia sube completa, con todos sus productos al mismo tiempo.${p.tandas.length > 1 ? ' Antes de pasar a las siguientes vemos cuánto volumen se fue.' : ''}`, `Al aplicar el alza en ${p.suben.length === 1 ? 'esa familia' : 'todas'}, calculamos cerca de ${enLargo(p.ganas)} más al año, con un rango de ${entreDos(p.peor, p.mejor).replace(' y ', ' a ')}.`].filter(Boolean).join('\n\n');
}
function elPlan(p, r, base, c) {
  const quietas = lasQuietas(p, base, c), manda = v.panel({ titulo: 'El plan, listo para mandar', sub: 'Cámbiale lo que quieras.' }, v.mensaje({ texto: textoDelPlan(p, base, c), medios: ['whatsapp', 'copiar'] }));
  v.abreHoja({ titulo: 'Tu plan para subir la lista', sub: contraParejo(p), ancha: true, botones: [v.boton({ texto: 'Mandar el plan', icono: 'mensaje', tipo: 'fuerte', alTocar: () => manda.scrollIntoView({ block: 'start', behavior: quieto() ? 'auto' : 'smooth' }) })], cuerpo: [
    v.tabla({ titulo: 'Cuánto sube cada familia y cuándo', columnas: [{ nombre: 'Familia' }, { nombre: 'Cuándo', corto: '' }, { nombre: 'Sube', num: true }, { nombre: 'Ganas al año', num: true }], filas: p.tandas.flatMap((l, i) => l.map((x) => [x.nombre, cuando(c, base, i), porciento(x.alza_pct), conMas(x.cambio)])), total: ['Con todo el plan aplicado', '', '', enLargo(p.ganas)] }),
    nota(`El rango va de ${entreDos(p.peor, p.mejor).replace(' y ', ' a ')}. ${p.suben.some((x) => x.sin_pasar) ? 'Donde el costo subió, el alza es la que lo recupera. ' : ''}Ninguna pasa de lo que ya has subido en esa familia.`),
    quietas.length > 0 && v.panel({ titulo: 'No les muevas por ahora' }, puntos(quietas.map((q) => ({ nombre: mayuscula(enFila(q.familias.map(chica))), texto: q.texto, tono: GRUPO[q.grupo]?.tono ?? 'cuidado', icono: GRUPO[q.grupo]?.icono ?? 'aviso' })))),
    manda].filter(Boolean) });
}
/** Lo que esta cuenta no garantiza: el volumen que se va, si el alza llega a la factura y la competencia. En el celular va en una hoja, para no alargar la pantalla. */
function antesDeSubir(r, base, c) {
  const p = loDeAntes(r, base, c); if (c.compu) return v.panel({ titulo: 'Antes de subir' }, puntos(p));
  return v.panel({ clase: 'v-justo' }, crea('button.p-abre', { type: 'button', onclick: () => v.abreHoja({ titulo: 'Antes de subir', cuerpo: v.panel({}, puntos(p)) }) }, crea('span', null, crea('b', null, 'Antes de subir'), crea('small', null, `${enFila(p.map((x) => x.corto))}.`)), v.icono('punta')));
}
function loDeAntes(r, base, c) {
  const k = cuantoLlego(base), t = r.venta, peor = k?.no_llego[0];
  return [
    { corto: `Tu venta ${t.cambia < 0 ? 'baja' : 'sube'}`, nombre: `Tu venta ${t.cambia < 0 ? 'baja' : 'sube'}`, texto: `Si subes ${r.convienen === 1 ? 'esa' : `las ${numero(r.convienen)}`}, facturas cerca de ${enLargo(t.cambia)} ${t.cambia < 0 ? 'menos' : 'más'} al año, con todo y el precio nuevo. ${t.cambia < 0 ? 'Ganas más vendiendo menos.' : 'Vendes menos piezas, pero más caras.'}`, tono: 'cuidado', icono: 'aviso' },
    k && { corto: `de tu alza de ${c.reloj.mes(k.mes)?.nombre} ${k.llego_pct >= 95 ? 'llegó casi todo' : `llegó ${porciento(k.llego_pct, 0)}`} a la factura`, nombre: `De tu alza de ${c.reloj.mes(k.mes)?.nombre} ${k.llego_pct >= 95 ? 'llegó casi todo' : `llegó ${porciento(k.llego_pct, 0)}`} a la factura`, texto: `Subiste la lista ${porciento(k.alza_pct)} y los mismos clientes pagan ${porciento(k.cobrado_pct)} más por lo mismo.${peor ? ` En ${chica(peor.nombre)} no llegó: la lista subió ${porciento(peor.alza_pct)} y pagan ${peor.cobrado_pct > 0 ? `${porciento(peor.cobrado_pct)} más` : 'lo mismo'}.` : ''}${t.con_descuento_pct ? ` Cuídalo: ${porciento(t.con_descuento_pct, 0)} de esa venta tiene un descuento negociado.` : ''}`, tono: peor ? 'cuidado' : 'bien', icono: peor ? 'aviso' : 'si', href: peor ? c.liga('familia', peor.familia) : null },
    { corto: 'la cuenta no incluye a tu competencia', nombre: 'No incluye a tu competencia', texto: 'La cuenta sale de tus ventas. No incluye a cuánto venden los demás ni si van a subir también.', tono: 'gris', icono: 'lupa' }].filter(Boolean);
}

/** El detalle de la familia elegida, junto a la lista. */
function alLado(e, c, id, alza) {
  const f = loDeLaFamilia(e.base, id), x = reparte(e.base, alza).lista.find((y) => y.familia === id), g = x.grupo, dibujo = curva({ f, titulo: 'Lo que ganas o pierdes al año según el precio', alto: 168, corta: true });
  const plan = reparte(e.base, alza).plan.lista.find((y) => y.familia === id), falta = plan.alza_pct > alza && x.sin_pasar, muestra = falta ? plan : x; dibujo.mueve(muestra);        // si el plan la sube más, la curva y lo que aguantas son con esa alza
  const conviene = () => [falta ? `Súbele ${porciento(plan.alza_pct)}, no solo ${porciento(alza)}.` : `Sí le puedes subir ${porciento(alza)}.`, falta ? `${porElCosto(x, c)} ${loRecupera(plan)} y ganas cerca de ${enLargo(plan.cambio)} más al año. Con ${porciento(alza)} serían ${enLargo(x.cambio)}.` : `Ganas cerca de ${enLargo(x.cambio)} más al año. ${loPeor(x)}`], dice = { conviene, poco: () => (falta ? conviene() : [`Con ${porciento(alza)} ganas poco.`, porQuePoco(e.base, x)]),
    sin_probar: () => [`La cuenta sale a favor, pero nunca has subido más de ${porciento(x.elasticidad.sube_mas)} aquí.`, `Ganarías cerca de ${enLargo(x.cambio)} más al año si tus clientes responden como hasta ahora. Pruébalo primero en la mitad de los productos${plan.alza_pct ? `, o sube ${porciento(plan.alza_pct)} en toda la familia` : ''}.`],
    depende: () => [`No es seguro que ${porciento(alza)} te convenga.`, `Con ${porciento(alza)} ${puedeIr(x)}`], no_conviene: () => ['No le subas.', `Dejas de ganar cerca de ${enLargo(x.cambio)} al año, y ni en lo mejor del rango sales ganando. ${SUELTOS}`],
    recien: () => ['Espera antes de moverle otra vez.', `Subió ${porciento(f.recien.alza_pct)} en ${c.reloj.mes(f.recien.desde)?.nombre} y falta ver cuánto volumen se fue.`], no_se_sabe: () => ['No se sabe cuánto volumen se iría.', noSeMide(f)] }[g]();
  return v.ficha({ modo: 'lado', titulo: f.nombre, texto: loQueVende(f), consejo: { titulo: dice[0], texto: dice[1], tono: { bien: 'bien', cuidado: 'cuidado', mal: 'mal' }[GRUPO[falta ? 'conviene' : g].tono] ?? 'azul' },
    secciones: [aguante(muestra), f.curva.length > 0 && dibujo].filter(Boolean), acciones: [v.boton({ texto: 'Ver la familia', icono: 'lupa', tipo: 'fuerte', href: c.liga('familia', id) })] });
}
/** La salvedad de «no conviene»: sale de subir productos sueltos, y ahí los clientes se cambian al de al lado. */
const SUELTOS = 'La medida sale de subir productos sueltos. Si subes toda la familia suele irse menos volumen, pero no hay con qué asegurar que ganes.';
const noSeMide = (f) => `${f.medida.motivo ?? ''} ${f.medida.valor === null ? 'Por eso aquí solo ves cuánto aguantas perder.' : 'Lo que ves aquí usa el rango de familias parecidas.'}`.trim();
/** Lo que vende y deja a los precios y costos de hoy, y si en el año dejó otra cosa, también. */
const loQueVende = (f) => { const { facturado, contribucion: hoy, dejo_en_el_periodo: antes } = f.hoy, otra = Math.abs(hoy - antes) > 0.1 * Math.abs(antes); return `A precios y costos de hoy, vende ${enLargo(facturado)} al año y te deja ${enLargo(hoy)}.${otra ? ` En los últimos 12 meses te dejó ${enLargo(antes)}${hoy < antes ? ': el costo subió más que el precio' : ', porque en promedio ganabas menos por pieza'}.` : ''}`; };
const puedeIr = (x) => `puedes ir de perder ${enLargo(x.rango.peor)} a ganar ${enLargo(x.rango.mejor)} al año.`;
/** Por qué ganar poco no alcanza, y desde qué alza sí conviene. */
const porQuePoco = (base, x) => { const n = una(base, `desde-${x.familia}-${x.cambio_pct}`, () => { for (let k = Math.floor(x.cambio_pct) + 1; k <= 10; k += 1) if (conGrupo(base, x.familia, k).grupo === 'conviene') return k; return null; }); return `Serían ${enLargo(x.cambio)} más al año. Esos clientes te dejan otros ${enLargo(x.demas.deja)} con lo demás que compran: si de eso compran ${porciento(x.demas.aguanta_pct ?? 0)} menos, se borra lo que ganaste.${n ? ` Desde ${porciento(n)} ya conviene.` : ''}`; };

const dice = (x) => (x === 0 ? 'lo mismo' : `${pct(x)} ${x < 0 ? 'menos' : 'más'}`);
/** La cuenta del alza en oraciones: lo que vendiste, lo mismo hace un año y lo que queda sin la temporada. */
function loDelAlza(x, c) {
  const mes = c.reloj.mes(x.desde)?.nombre, uno = x.meses === 1, cuando = uno ? `En ${mes}` : `En los ${enLetra(x.meses)} meses desde el alza`, limpio = x.sin_temporada_pct;
  if (limpio === null) return `${cuando} vendiste ${dice(x.vendio_pct)} que el promedio de los seis meses anteriores.${x.esperado_pct === null ? '' : ` Esperábamos ${dice(x.esperado_pct)}.`}`;
  return `${cuando} vendiste ${dice(x.vendio_pct)} que el promedio de los seis meses anteriores. Hace un año, en ${uno ? mes : 'esas fechas'}${Math.abs(x.alza_hace_un_anio_pct) < 1 ? ' y sin alza' : ''}, la misma comparación dio ${dice(x.hace_un_anio_pct)}. ${limpio < 0 ? `Por eso calculamos que el alza te quitó ${pct(limpio)} de la venta.` : `Por eso calculamos que el alza ${uno ? 'todavía no te quita' : 'no te ha quitado'} venta: ya sin la temporada, vendiste ${dice(limpio)}.`}${x.esperado_pct === null ? '' : ` Esperábamos que te quitara ${pct(x.esperado_pct)}.`}`;
}
/** Una frase: si se va más o menos de lo que esperábamos y si ya se puede concluir. */
function comoVaEnCorto(l, { menos, faltan, listo }) {
  const va = menos ? 'Se va menos volumen del que esperábamos' : l.every((x) => x.esperado_pct === null) ? 'Ya hay un mes para comparar' : 'Se va más o menos lo que esperábamos', n = Math.max(...l.map((x) => x.meses));
  return faltan ? `${va}, pero con ${n === 1 ? 'un solo mes' : `${enLetra(n)} meses`} no se puede concluir.${listo ? ` Vuelve a verlo cuando cierre ${listo}.` : ''}` : `${va}.`;
}
/** Lo que esperábamos contra lo que vendiste, en las familias que acaban de subir. */
function comoVan(l, base, c) {
  const mes = c.reloj.mes(l[0].desde)?.nombre, cerrado = l.some((x) => x.meses > 0), listo = c.reloj.mes(l[0].desde + MESES_PARA_VER_EL_ALZA - 1)?.nombre, varias = l.length > 1, faltan = l.some((x) => x.meses < MESES_PARA_VER_EL_ALZA), menos = cerrado && l.some((x) => x.pareja && x.esperado_pct < 0 && (x.sin_temporada_pct ?? x.vendio_pct) > x.rango[1]);
  const filas = l.flatMap((x) => { const de = varias ? `${base.familias.get(x.familia).nombre.replace(/^Película estirable /, 'Película ')}, ` : '', con = (t) => mayuscula(`${de}${t}`); return [x.esperado_pct !== null && { nombre: con('esperábamos'), valor: x.esperado_pct, de: x.rango[0], a: x.rango[1], texto: ejePct(x.esperado_pct), tono: 'gris' }, x.vendio_pct !== null && { nombre: con(varias || x.sin_temporada_pct === null ? 'vendiste' : 'vendiste, ya descontada la temporada'), valor: x.sin_temporada_pct ?? x.vendio_pct, texto: ejePct(x.sin_temporada_pct ?? x.vendio_pct), tono: 'azul' }].filter(Boolean); });
  return [rangos({ titulo: `Cómo va el alza de ${mes}`, sub: `Piezas vendidas contra el promedio de los seis meses anteriores${varias && l.some((x) => x.sin_temporada_pct !== null) ? ', ya descontada la temporada' : ''}`, filas, formato: (n) => (n ? ejePct(n) : '0%') }),
    crea('p.p-aire', null, !cerrado ? `El alza de ${porciento(l[0].alza_pct)} entró este mes. Cuando cierre ${mes} vas a ver el primer dato.` : comoVaEnCorto(l, { menos, faltan, listo }), cerrado && ' ', cerrado && v.enlace({ texto: 'Por qué', punta: true, alTocar: () => v.abreHoja({ titulo: `Cómo va el alza de ${mes}`, cuerpo: [...l.map((x) => v.panel({ titulo: varias ? base.familias.get(x.familia).nombre : null }, crea('p', null, loDelAlza(x, c)))), menos && nota('Puede irse menos volumen porque subiste toda la familia al mismo tiempo y tus clientes no tuvieron a cuál cambiarse.')].filter(Boolean) }) })),
    varias && crea('div.p-ligas', null, l.map((x) => v.enlace({ texto: base.familias.get(x.familia).nombre, punta: true, href: c.liga('familia', x.familia) })))];
}

// ================================================================== la ficha de una familia
export const familia = {
  de: 'margen',
  titulo: (e, c) => e.base.familias.get(c.ruta.id)?.nombre,
  pinta(e, c) {
    const base = e.base, id = c.ruta.id, nombre = base.familias.get(id)?.nombre; if (!nombre) return null;
    const regresar = { texto: 'Dónde subir', href: c.liga('margen', 'subir') };
    if (!c.luego('elasticidades', () => elasticidades(base))) return [v.ficha({ titulo: nombre, regresar }), v.panel({}, v.espera(5, 'Midiendo'))];
    const f = loDeLaFamilia(base, id); if (!f.hoy) return v.ficha({ titulo: nombre, regresar, secciones: [v.panel({}, v.vacio({ icono: 'etiqueta', titulo: 'Faltan ventas o falta el costo de esta familia', texto: 'Carga ventas y costos de esta familia para ver cuánto ganas o pierdes al mover su precio.' }))] });
    const clave = `mueve-${id}`, toca = reparte(base, c.mem.alza ?? 3).plan.lista.find((x) => x.familia === id)?.alza_pct; let cambio = c.mem[clave] ?? (f.recien ? 0 : toca || (c.mem.alza ?? 3));        // abre en el alza que le toca, la misma que dice el consejo; si acaba de subir, en el precio de hoy
    const dibujo = curva({ f, titulo: 'Lo que ganas o pierdes al año según el precio', sub: `Contra lo que te deja hoy${f.prestada ? ', con el rango de familias parecidas' : ''}. Desliza para mover el precio.`, alMover: (n, fin) => { const i = control.querySelector('input'); i.value = n; i.dispatchEvent(new Event(fin ? 'change' : 'input', { bubbles: true })); } });
    const pierdes = crea('div'), dice = crea('div'), aguanta = crea('div'), productos = crea('div'), antes = crea('div'); let dicho = cambio;
    const mueve = () => { const x = siMueveElPrecio(base, { familia: id }, cambio); dibujo.mueve(x); v.pinta(dice, loQuePasa(x, c)); v.pinta(aguanta, aguante(x) ?? nota('Mueve el precio para ver cuánto volumen se iría y cuánto aguantas.')); pierdes.style.opacity = cambio === dicho ? '' : '.4'; };        // el aviso de arriba cambia al soltar: si creciera al jalar, la curva brincaría bajo el dedo
    const alSoltar = () => { dicho = cambio; pierdes.style.opacity = ''; v.pinta(pierdes, enCualesPierdes(base, id, cambio)); v.pinta(productos, cambio ? losProductos(base, f, cambio, c) : comoEstanHoy(base, f, c)); v.pinta(antes, antesDeMover(base, f, cambio, reparte(base, c.mem.alza ?? 3).lista.find((x) => x.familia === id)?.grupo === 'no_conviene')); };
    const control = v.deslizador({ nombre: 'Si mueves la lista', valor: cambio, min: -10, max: 15, paso: 0.5, formato: (n) => (n ? ejePct(n) : 'Igual'), alMover: (n) => { cambio = c.mem[clave] = n; mueve(); } });
    control.addEventListener('change', alSoltar); mueve(); alSoltar();
    return v.ficha({
      titulo: nombre, imagen: 'caja', regresar, texto: `${f.suyos.length === 1 ? 'Un producto' : `${numero(f.suyos.length)} productos`} con venta. ${loQueVende(f)}`, consejo: elConsejo(base, f, c),
      secciones: [f.alza && v.panel({}, comoVan([f.alza], base, c)), f.prestada && porQueNo(base, f),
        v.rejilla('mitades', crea('div.v-pila.p-suelta', null, v.panel({}, pierdes, f.curva.length > 0 && dibujo, crea('div.p-aire', null, control), crea('div.p-aire', null, dice)), va(4, productos)), crea('div.v-pila.p-suelta', null, va(2, v.panel({}, aguanta)), va(3, f.medida.valor === null ? v.panel({ titulo: f.medida.texto }, crea('p', null, f.medida.de_donde)) : f.prestada ? enSuLugar(f) : laMedida(f, e)), va(5, antes)))],
    });
  },
};

/** En el celular las dos columnas se vuelven una, y esto dice en qué lugar va cada panel. */
const va = (lugar, nodo) => { nodo.style.setProperty('--lugar', lugar); return nodo; };

/** Lo primero de la ficha: qué hacer con esta familia. */
function elConsejo(base, f, c) {
  const alza = c.mem.alza ?? 3, r = reparte(base, alza), x = r.lista.find((y) => y.familia === f.id), y = r.plan.lista.find((z) => z.familia === f.id), unos = () => { const p = porProducto(base, f, alza), si = p.filter((z) => z.veredicto === 'conviene').length; return si > 0 ? ` En ${si === 1 ? 'uno' : numero(si)} de sus ${numero(p.length)} productos sí conviene.` : ''; };
  if (f.recien) return { titulo: 'Espera antes de moverle otra vez.', texto: `Subió ${porciento(f.recien.alza_pct)} en ${c.reloj.mes(f.recien.desde)?.nombre} y falta ver cuánto volumen se fue.`, tono: 'azul' };
  if (f.prestada) return { titulo: 'No se sabe cuánto volumen se iría.', texto: noSeMide(f), tono: 'cuidado' };
  if (!x) return null;
  if (y.alza_pct > 0) {
    const costo = x.sin_pasar, hasta = y.al_tope ? `${porciento(y.alza_pct)} es lo más que has subido aquí.` : f.tope ? `La cuenta sale a favor hasta ${porciento(f.hasta)}, que es lo más que has subido.` : f.hasta ? `Arriba de ${porciento(f.hasta)} ya puedes perder.` : '';
    return { titulo: `${costo || y.al_tope ? `Súbele ${porciento(y.alza_pct)}.` : `Sí le puedes subir. Con ${porciento(y.alza_pct)}`} ${costo || y.al_tope ? 'Ganas' : 'ganas'} cerca de ${enLargo(y.cambio)} más al año.`, texto: [costo && porElCosto(x, c), loPeor(y), costo && y.al_tope && hasta, costo ? 'Explícale a tu cliente que subió el costo: es la razón que mejor se entiende.' : hasta].filter(Boolean).join(' '), tono: 'bien' };
  }
  if (x.grupo === 'poco') return { titulo: `Con ${porciento(alza)} ganas poco.`, texto: porQuePoco(base, x), tono: 'azul' };
  if (x.grupo !== 'no_conviene') return { titulo: 'No es seguro que te convenga subirle.', texto: `Con ${porciento(alza)} ${puedeIr(x)}${unos()}`, tono: 'cuidado' };
  return { titulo: 'No le subas.', texto: `Con ${porciento(alza)} dejas de ganar cerca de ${enLargo(x.cambio)} al año. ${SUELTOS}${f.baja ? ` Bajarle tampoco es seguro: con ${pct(f.baja.cambio_pct)} menos la cuenta da ${enLargo(f.baja.cambio)} más, pero con toda la familia abajo suele llegar menos volumen del que medimos.` : ''}${unos()}`, tono: 'mal' };
}

/** Arriba de la curva: en cuántos productos pierdes con ese precio y con cuánto dejas de perder en todos. */
function enCualesPierdes(base, id, cambio) {
  const d = dondePierdes(base, id, cambio), n = d.con.length, h = d.hoy.length, uno = (l) => (l.length === 1 ? `un producto: ${l[0].producto.nombre}` : `${enLetra(l.length)} productos`), aviso = (titulo, texto, tono = 'cuidado') => v.consejo({ titulo, texto, tono, dentro: true });
  const necesita = h && `${h === 1 ? `Con ${porciento(d.necesita_pct)} dejas de perder con él` : `Para dejar de perder en todos necesitas ${porciento(d.necesita_pct)} en toda la familia`}${d.fuera_de_experiencia ? `, pero nunca has subido más de ${porciento(d.sube_mas)} aquí` : ''}.`;
  if (cambio < 0) return n > h ? aviso(`Con ${pct(cambio)} menos perderías dinero en ${uno(d.con)}.`, h ? `Hoy pierdes en ${h === 1 ? 'uno' : enLetra(h)}.` : 'Hoy no pierdes en ninguno.', 'mal') : n > 0 && aviso(`Hoy pierdes dinero en ${uno(d.hoy)}.`, `Con ${pct(cambio)} menos perderías más en cada pieza.`, 'mal');
  if (!h) return null;
  if (!n) return aviso(h === 1 ? `Con ${porciento(cambio)} ya no pierdes con ${d.hoy[0].producto.nombre}.` : `Con ${porciento(cambio)} ya no pierdes dinero en ningún producto.`, h === 1 ? null : `Hoy pierdes en ${enLetra(h)}, a los costos de hoy.`, 'bien');
  return aviso(cambio ? `Con ${porciento(cambio)} todavía pierdes dinero en ${uno(d.con)}.` : `A los costos de hoy pierdes dinero en ${uno(d.hoy)}.`, necesita);
}

/** Debajo del deslizador: lo que pasa con ese precio. */
function loQuePasa(x, c) {
  if (!x.cambio_pct) return nota('Con el precio de hoy no cambia nada.');
  const [a, z] = x.rango?.volumen ?? [];
  return [x.cambio !== null && v.datos([
    { nombre: 'Vendes', valor: mayuscula(seVende(x)), nota: `entre ${pct(Math.min(Math.abs(a), Math.abs(z)))} y ${pct(Math.max(Math.abs(a), Math.abs(z)))}` },
    { nombre: 'Tu ganancia al año', valor: conMas(x.cambio), tono: x.cambio < 0 ? 'mal' : 'bien', nota: deRango(x.rango.peor, x.rango.mejor) }]),
  x.cambio === null && crea('p', null, x.texto), x.aviso && crea('div.p-aire', null, puntos([{ texto: `${x.aviso}${x.cambio_pct > 0 ? ' Pruébalo primero en la mitad de los productos.' : ''}`, tono: 'cuidado' }])), verCuenta(x.cuenta, c, { nota: `Con las piezas de los últimos ${mesesEnLetra(x.meses)}, a los precios y costos de hoy, sin IVA. Calculamos que vendes ${seVende(x)} porque el volumen se mueve ${pct(x.usada)} por cada 1% de precio.` })];
}

/** Producto por producto: la misma alza, según lo que deja cada uno. */
function losProductos(base, f, cambio, c) {
  const l = porProducto(base, f, cambio).filter((x) => x.cambio !== null), sube = cambio > 0, fuera = sube && !f.prestada && !!l[0]?.fuera_de_experiencia, sigue = (x) => x.hoy.contribucion < 0 && x.hoy.contribucion + x.cambio < 0, n = (k) => l.filter((x) => x.veredicto === k && !(k === 'conviene' && sigue(x))).length, siguen = l.filter((x) => x.veredicto === 'conviene' && sigue(x)).length, son = [['conviene', ...(fuera ? ['sale a favor', 'salen a favor'] : ['conviene', 'convienen'])], ['depende', 'depende', 'dependen'], ['no_conviene', 'no conviene', 'no convienen']].filter(([k]) => n(k)).map(([k, uno, mas]) => `${numero(n(k))} ${n(k) === 1 ? uno : mas}`).concat(siguen ? `${numero(siguen)} ${siguen === 1 ? 'mejora, pero sigue' : 'mejoran, pero siguen'} perdiendo` : []);
  // sin medida propia no se dice «conviene»: se dice qué pasa con el rango prestado
  const VER = f.prestada ? { conviene: 'Gana en todo el rango prestado', depende: 'Puede ganar o perder', no_conviene: 'Pierde en todo el rango prestado' } : { conviene: fuera ? 'Sale a favor, sin probar' : 'Conviene', depende: 'Depende', no_conviene: 'No conviene' }, signo = (g) => GRUPO[f.prestada ? 'no_se_sabe' : fuera && g === 'conviene' ? 'sin_probar' : g];
  const marca = (x) => (x.veredicto === 'conviene' && sigue(x) ? { texto: 'Pierde menos, pero sigue perdiendo', tono: 'cuidado', icono: 'aviso' } : { texto: VER[x.veredicto], tono: signo(x.veredicto).tono, icono: signo(x.veredicto).icono });
  return l.length > 0 && v.lista({ titulo: `Producto por producto, si ${sube ? 'subes' : 'bajas'} ${pct(cambio)}`, sub: `${f.prestada ? '' : `${mayuscula(enFila(son))}${fuera ? ', pero nunca has subido tanto' : ''}. `}Lo más probable es que vendas ${seVende(l[0])} de cada uno. Lo que cambia es cuánto te deja.`, limite: 5, columnas: { nombre: 'Producto', monto: 'Al año' },
    filas: l.map((x) => ({ id: `p${x.p.id}`, nombre: x.p.nombre, monto: conSigno(x.cambio), motivo: marca(x), contexto: x.hoy.contribucion <= 0 ? `Hoy pierdes ${mil(-x.hoy.contribucion)} al año con él${sube && !sigue(x) ? ', y así ya ganas' : ''}` : x.empata_con_volumen_pct === null ? 'No hay volumen que lo compense' : sube ? `Aguanta vender ${pct(x.empata_con_volumen_pct)} menos` : `Necesita vender ${pct(x.empata_con_volumen_pct)} más`, punta: true, href: c.liga('producto', x.p.id) })) });
}
/** Lo mismo con el control en cero: lo que deja cada producto a los precios y costos de hoy. Los que pierden van primero. */
function comoEstanHoy(base, f, c) {
  const l = porProducto(base, f, 0).map(({ p, hoy }) => ({ p, deja: hoy.contribucion, vende: hoy.facturado })), pierde = (x) => x.deja < 0, n = l.filter(pierde).length; l.sort((a, z) => pierde(z) - pierde(a) || (pierde(a) ? a.deja - z.deja : z.deja - a.deja));
  return l.length > 0 && v.lista({ titulo: 'Producto por producto, a precio de hoy', sub: n ? `En ${n === 1 ? 'uno' : numero(n)} de ${numero(l.length)} pierdes dinero, a los costos de hoy. ${n === 1 ? 'Va' : 'Van'} primero.` : 'Lo que te deja cada uno al año, a los costos de hoy. No pierdes en ninguno.', limite: 5, columnas: { nombre: 'Producto', monto: 'Te deja al año' },
    filas: l.map((x) => ({ id: `p${x.p.id}`, nombre: x.p.nombre, monto: `${x.deja < 0 ? '−' : ''}${monto(Math.abs(x.deja))}`, motivo: x.deja < 0 ? { texto: 'Pierdes', tono: 'mal', icono: 'no' } : null, contexto: `Vende ${enLargo(x.vende)} al año`, punta: true, href: c.liga('producto', x.p.id) })) });
}

/** La elasticidad en palabras, con un caso y los puntos de donde salió. */
function laMedida(f, e) {
  const m = f.medida, caso = m.puntos.map((p, i) => ({ ...p, i, falta: Math.abs(p.volumen_pct - cambioDeVolumen(m.valor, p.precio_pct)) })).filter((p) => p.precio_pct > 2 && p.volumen_pct < 0).sort((a, z) => a.falta - z.falta)[0];
  return v.panel({ titulo: `Si subes 1%, vendes ${pct(m.valor)} menos`, sub: `Puede ser entre ${pct(m.a)} y ${pct(m.de)}. A esto se le llama elasticidad.` },
    crea('p', null, 'Comparamos cada producto con los demás de su familia, en los mismos meses. ', caso && `Cuando uno había subido ${pct(caso.precio_pct)} más que los otros, vendió ${pct(caso.volumen_pct)} menos que ellos. Es el punto naranja.`),
    nube({ m, marca: caso?.i }), nota(`Sale de ${numero(m.cambios)} cambios de precio en ${numero(m.productos)} productos, en ${anios(m)}.`), v.enlace({ texto: 'Cómo se mide', icono: 'lupa', alTocar: () => comoSeMide(e) }));
}

/** Cuando la familia no se puede medir: por qué, y qué hacer para medirla la próxima vez. */
function porQueNo(base, f) {
  const n = f.conHistoria, alcanza = n >= PRODUCTOS_PARA_MEDIR, van = f.medida.cambios + n;
  return v.panel({ titulo: alcanza ? 'Cómo medirla la próxima vez que subas' : 'Por qué no se va a poder medir sola' },
    alcanza ? pasos([[v.b('Sube 3% la mitad de los productos'), ' y deja igual la otra mitad.'], [v.b('Espera tres meses'), ' y compara lo que vendió cada mitad contra lo que vendía antes.'], [v.b('Sube la otra mitad.'), ` Al terminar vas a tener ${numero(van)} cambios de precio; hacen falta ${CAMBIOS_PARA_MEDIR} para medir${van < CAMBIOS_PARA_MEDIR ? ', así que repítelo en la siguiente alza' : ''}.`]])
      : crea('p', null, `Solo ${n === 1 ? 'un producto tiene' : `${enLetra(n)} productos tienen`} un año de ventas, y hacen falta ${enLetra(PRODUCTOS_PARA_MEDIR)} para comparar unos con otros. Si le subes, empieza con 1% o 2%, y a los tres meses compara lo que vendes contra los seis meses anteriores.`),
    alcanza && f.suyos.length > 1 && crea('div.p-aire', null, v.boton({ texto: 'Ver las dos mitades', icono: 'resumen', tipo: 'fuerte', alTocar: () => lasMitades(base, f) })));
}
/** Las familias de donde sale el rango prestado. */
function enSuLugar(f) {
  const m = f.medida, menos = (x) => ({ valor: -x.valor, de: -x.a, a: -x.de });
  return v.panel({}, rangos({ titulo: 'Cuánto volumen se va por cada 1% que subes', sub: `Las familias de ${chica(f.linea)} que sí se pudieron medir`, formato: (n) => pct(n),
    filas: [{ nombre: `${f.nombre}, prestado`, ...menos(m), texto: pct(m.valor), tono: 'gris', prestada: true }, ...[...f.vecinas].sort((a, z) => a.valor - z.valor).map((x) => ({ nombre: x.nombre, ...menos(x), texto: pct(x.valor), tono: 'azul' }))] }),
  nota(`Usamos la de en medio, ${pct(m.valor)}, con un rango que las cubre a todas: de ${pct(m.a)} a ${pct(m.de)}.`));
}
const pasos = (l) => crea('ol.p-pasos', null, l.map((x) => crea('li', null, crea('span', null, x))));

/** Qué cuidar con ese precio. La prueba por mitades solo va cuando no es seguro o nunca has subido tanto: si ya conviene, la familia sube completa. */
function antesDeMover(base, f, cambio, yaDicho) {        // yaDicho: el consejo de arriba ya contó de dónde sale la medida
  const x = cambio > 0 && !f.prestada ? conGrupo(base, f.id, cambio) : null, prueba = !!x && (x.grupo === 'depende' || (x.fuera_de_experiencia && ['sin_probar', 'depende'].includes(x.grupo))) && f.suyos.length >= 4;
  return v.panel({ titulo: 'Antes de mover el precio' }, puntos([
    f.recien && cambio > 0 && { nombre: 'Acabas de subirle', texto: `Este cambio va encima del ${porciento(f.recien.alza_pct)} que ya subiste, y todavía falta ver cuánto volumen se fue con ese.`, icono: 'reloj', tono: 'azul' },
    ['conviene', 'poco'].includes(x?.grupo) && f.suyos.length > 1 && { nombre: 'Sube toda la familia al mismo tiempo', texto: 'Si dejas unos productos abajo, tus clientes se cambian a esos y el alza no te deja lo que dice la cuenta.', icono: 'si', tono: 'bien' },
    prueba && { nombre: 'Pruébalo primero en la mitad de los productos', texto: `${x.fuera_de_experiencia ? `Nunca has subido más de ${porciento(f.medida.sube_mas)} aquí.` : `Con ${porciento(cambio)} no es seguro que ganes.`} En tres meses ves cuánto volumen se fue, y la medida mejora.`, icono: 'lupa', tono: 'azul' },
    { nombre: 'No incluye a tu competencia', texto: 'La cuenta sale de tus ventas. No incluye a cuánto venden los demás ni si van a subir también.', icono: 'aviso', tono: 'cuidado' },
    !(yaDicho && cambio >= 0) && { nombre: 'La medida sale de subir unos productos y otros no', texto: cambio < 0 ? 'Si bajas toda la familia, quizá llegue menos volumen de lo que dice aquí: parte de lo que gana un producto barato se lo quita a los otros tuyos.' : 'Si subes toda la familia, tus clientes no tienen a cuál cambiarse y quizá se vaya menos volumen de lo que dice aquí.', icono: 'cambio', tono: 'gris' }]),
  prueba && crea('div.p-aire', null, v.boton({ texto: 'Ver las dos mitades', icono: 'resumen', alTocar: () => lasMitades(base, f) })));
}
function lasMitades(base, f) {
  const m = mitades(base, f), una_ = (x, i) => v.panel({ titulo: ['Suben primero', 'Se quedan igual'][i], sub: `${numero(x.productos.length)} ${x.productos.length === 1 ? 'producto que vende' : 'productos que venden'} ${enLargo(x.vende)} al año` }, crea('ul.v-puntos', null, x.productos.map((p) => crea('li', null, p.nombre))));
  v.abreHoja({ titulo: 'Las dos mitades', sub: `${f.nombre}. Las dos venden parecido, para que las puedas comparar.`, cuerpo: [...m.map(una_), v.panel({ titulo: 'Qué revisar a los tres meses' }, crea('p', null, 'Compara lo que vendió cada mitad contra lo que vendía antes. Después suma las dos. Si lo que perdió una lo ganó la otra, tus clientes no se fueron: se cambiaron de producto.'))], botones: [v.boton({ texto: 'Copiar los que suben', icono: 'copia', tipo: 'fuerte', alTocar: async () => { const ok = await v.copia(`${f.nombre}: suben primero\n${m[0].productos.map((p) => p.nombre).join('\n')}`); v.aviso(ok ? 'Lista copiada' : 'No pude copiarla. Selecciona el texto y cópialo.', { tono: ok ? 'bien' : 'mal' }); } })] });
}
/** De dónde salen las cifras y qué tan seguras son, sin fórmulas. */
function comoSeMide(e) {
  const m = elasticidades(e.base), uno = m.lista.find((x) => x.alcanza);
  v.abreHoja({ titulo: 'Cómo se mide', sub: 'Cuánto volumen se va cuando sube el precio', cuerpo: [
    v.panel({}, pasos([
      [v.b('Comparamos cada producto con los demás de su familia.'), ' Lo que les pasa a todos en el mismo mes, como la temporada o un alza pareja, no lo contamos: ahí no se ve qué hizo el precio.'],
      [v.b('Vemos qué pasó cuando uno subió más que los otros.'), ' Si subió 2% más y vendió 5% menos que ellos, perdió cerca de 2.5% de venta por cada 1% de precio. A eso se le llama elasticidad.'],
      [v.b(`Juntamos los cambios${uno ? ` de ${anios(uno)}` : ''}.`), ` Hacen falta por lo menos ${CAMBIOS_PARA_MEDIR} cambios de precio en ${PRODUCTOS_PARA_MEDIR} productos. ${m.lista.length === 1 ? `Con eso ${m.medidas ? 'sí' : 'no'} se pudo medir` : `Con eso pudimos medir ${numero(m.medidas)} de tus ${numero(m.lista.length)} familias`}.`],
      [v.b('Calculamos cuánto cambia tu ganancia.'), ' Sumamos lo que cobras de más y restamos lo que dejaban las piezas que ya no vendes.']])),
    v.panel({ titulo: 'Qué tan seguro es' }, puntos([
      { texto: 'Con tus ventas pasadas, el resultado cae dentro del rango 8 de cada 10 veces. Lo que hagan tus clientes esta vez puede quedar afuera.', tono: 'cuidado', icono: 'riesgo' },
      { texto: SI_SUBES_TODOS, tono: 'azul', icono: 'cambio' },
      { texto: 'Es de la familia completa. Un producto o un cliente solo no cambia de precio las veces que hacen falta para medirlo.', tono: 'gris', icono: 'caja' },
      { texto: 'No incluye a qué precio vende tu competencia ni si va a subir cuando tú subas.', tono: 'gris', icono: 'lupa' },
      { texto: 'Arriba de lo que ya has subido no hay ventas que lo respalden: suponemos que el cliente se comportará igual, y la pantalla te lo marca.', tono: 'gris', icono: 'aviso' }])),
    v.panel({ titulo: 'Si sabes de estadística' }, crea('p', null, 'Es una regresión del logaritmo de las piezas contra el logaritmo del precio de lista, con efectos fijos por producto y por mes. El error va agrupado por producto y el rango es de 80%. No corrige un sesgo: si le subiste a un producto justo porque se vendía más, la medida dice que se va menos volumen del que de verdad se va.'))] });
}

// ================================================================== las gráficas en SVG
const n = (x) => +(+x).toFixed(2);
const tx = (x, y, t, { tam = 12, peso = 400, ancla = 'start', color = 'var(--sec)', halo } = {}) => `<text ${halo ? 'stroke="#fff" stroke-width="4" stroke-linejoin="round" paint-order="stroke" ' : ''}x="${n(x)}" y="${n(y)}" font-size="${tam}" font-weight="${peso}" text-anchor="${ancla}" fill="${color}">${esc(t)}</text>`;
let serie = 0;
/** Una figura que se dibuja al ancho de su caja, con el mismo marco que las del armazón. dibuja(W) devuelve { alto, svg }. */
function lienzo({ titulo, sub, clase, dice }, dibuja) {
  const caja = crea('div.v-lienzo'), fig = crea('figure.v-grafica', { clase }, titulo && crea('figcaption.v-graf-cab', null, crea('div', null, crea('h2', null, titulo), sub && crea('p', null, sub))), caja); let ancho = 0;
  fig.pinta = () => { const W = Math.floor(caja.clientWidth); if (!W) return; ancho = W; const { alto, svg } = dibuja(W); caja.innerHTML = `<svg width="${W}" height="${alto}" viewBox="0 0 ${W} ${alto}" role="img" aria-label="${esc(dice())}">${svg}</svg>`; };
  new ResizeObserver(() => { if (Math.floor(caja.clientWidth) !== ancho) fig.pinta(); }).observe(caja); document.fonts?.ready.then(() => ancho && fig.pinta());
  fig.caja = caja; return fig;
}
const pasoRedondo = (tope, cuantos) => { const p = tope / cuantos, m = 10 ** Math.floor(Math.log10(p)); return [1, 2, 2.5, 5, 10].map((k) => k * m).find((k) => k >= p); };
const trazo = (l, X, Y, k) => l.map((p, i) => `${i ? 'L' : 'M'}${n(X(p.cambio_pct))} ${n(Y(p[k]))}`).join('');
const letrero = (x, y, t, W, color = 'var(--tinta)') => { const w = mide(t, 12.5, 700) + 18, a = Math.max(0, Math.min(W - w, x - w / 2)); return `<rect x="${n(a)}" y="${n(y)}" width="${n(w)}" height="24" rx="8" fill="${color}"/>${tx(a + w / 2, y + 16.5, t, { tam: 12.5, peso: 700, ancla: 'middle', color: '#fff' })}`; };

/** Lo que ganas o pierdes al año con cada precio: la línea es lo esperado, la franja va de lo peor a lo mejor y lo rayado es donde nunca has estado. */
function curva({ f, titulo, sub, alto: H, corta, alMover }) {
  const l = f.curva, id = `pc${++serie}`, desde = l[0]?.cambio_pct ?? -10, hasta = l.at(-1)?.cambio_pct ?? 15, dentro = l.filter((p) => !p.fuera), a = f.prestada ? desde : dentro[0]?.cambio_pct, z = f.prestada ? hasta : dentro.at(-1)?.cambio_pct; let x = null;
  const lo = Math.min(0, ...l.map((p) => p.peor)), hi = Math.max(0, ...l.map((p) => p.mejor)), aire = (hi - lo) * 0.07, abajo = lo - aire, arriba = hi + aire, borde = 7;
  const Xde = (W) => (p) => borde + ((p - desde) / (hasta - desde)) * (W - borde * 2);
  const fig = lienzo({ titulo, sub, clase: 'p-curva', dice: () => `${titulo}. ${l.filter((p) => p.cambio_pct % 5 === 0 && p.cambio_pct).map((p) => `Con ${ejePct(p.cambio_pct)}, ${conMas(p.cambio)}, de ${rango(p.peor, p.mejor)}${p.fuera ? ', donde nunca has estado' : ''}`).join('. ')}` }, (W) => {
    const alto = H ?? (W < 480 ? 226 : 268), pie = f.prestada || corta ? 24 : 58, piso = alto - pie, X = Xde(W), Y = (k) => 6 + (piso - 6) * (1 - (k - abajo) / (arriba - abajo)), franja = `${trazo(l, X, Y, 'mejor')}${trazo([...l].reverse(), X, Y, 'peor').replace('M', 'L')}Z`, paso = pasoRedondo(arriba - abajo, alto < 200 ? 3 : 4);
    let s = `<defs><pattern id="${id}r" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="7" height="7" fill="#F6F9FC"/><rect width="1.6" height="7" fill="#D5E0EC"/></pattern><clipPath id="${id}d"><rect x="${n(X(a))}" y="0" width="${n(X(z) - X(a))}" height="${alto}"/></clipPath></defs>`;
    if (!f.prestada) for (const [p, q] of [[desde, a], [z, hasta]]) if (q > p) s += `<rect x="${n(X(p) - (p === desde ? borde : 0))}" y="0" width="${n(X(q) - X(p) + borde)}" height="${piso}" rx="6" fill="url(#${id}r)"/>`;
    for (let k = Math.ceil(abajo / paso); k * paso <= arriba; k += 1) if (k) s += `<line x1="0" x2="${W}" y1="${n(Y(k * paso))}" y2="${n(Y(k * paso))}" stroke="var(--raya)"/>`;
    s += `<path d="${franja}" fill="var(--azul)" opacity=".07"/><path d="${franja}" fill="var(--azul)" opacity=".13" clip-path="url(#${id}d)"/><line x1="0" x2="${W}" y1="${n(Y(0))}" y2="${n(Y(0))}" stroke="#8CA5C1" stroke-width="1.5"/><line x1="${n(X(0))}" x2="${n(X(0))}" y1="0" y2="${piso}" stroke="#8CA5C1" stroke-dasharray="3 4"/>`;
    s += `<path d="${trazo(l, X, Y, 'cambio')}" fill="none" stroke="var(--g-claro)" stroke-width="2.2" stroke-dasharray="2 5" stroke-linecap="round"/>${f.prestada ? '' : `<path d="${trazo(l, X, Y, 'cambio')}" fill="none" stroke="var(--azul)" stroke-width="2.8" stroke-linejoin="round" clip-path="url(#${id}d)"/>`}`;
    for (let k = Math.ceil(abajo / paso); k * paso <= arriba; k += 1) s += tx(2, Math.max(12, Y(k * paso) - 5), enEje(k * paso), { tam: 11.5, color: 'var(--ter)', halo: true });
    for (let p = desde; p <= hasta; p += 5) { const t = ejePct(p), w = mide(t, 12) / 2; s += tx(Math.max(w, Math.min(W - w, X(p))), piso + 17, t, { ancla: 'middle', color: p ? 'var(--ter)' : 'var(--tinta)', peso: p ? 400 : 600 }); }
    if (!f.prestada && !corta) { const izq = a > desde, der = z < hasta; if (izq) s += tx(0, piso + 38, 'Nunca has bajado', { tam: 11.5 }) + tx(0, piso + 52, `más de ${pct(f.medida.baja_mas)}`, { tam: 11.5 }); if (der) s += tx(W, piso + 38, 'Nunca has subido', { tam: 11.5, ancla: 'end' }) + tx(W, piso + 52, `más de ${pct(f.medida.sube_mas)}`, { tam: 11.5, ancla: 'end' }); }
    if (x && x.cambio !== null) {
      const px = X(x.cambio_pct), py = Y(x.cambio), cae = x.cambio < 0, tono = !x.cambio_pct ? 'var(--tinta)' : cae ? 'var(--rojo)' : 'var(--verde-hondo)', t = x.cambio_pct ? conMas(x.cambio) : 'Hoy', yl = py - 42 > 0 ? py - 42 : py + 18;
      if (x.cambio_pct) s += `<line x1="${n(px)}" x2="${n(px)}" y1="${n(Y(x.rango.mejor))}" y2="${n(Y(x.rango.peor))}" stroke="${tono}" stroke-width="5" stroke-linecap="round" opacity=".38"/>`;
      s += `<circle cx="${n(px)}" cy="${n(py)}" r="9.5" fill="#fff"/><circle cx="${n(px)}" cy="${n(py)}" r="7" fill="${tono}"/>${letrero(px, yl, t, W, tono)}`;
    }
    return { alto, svg: s };
  });
  fig.mueve = (y) => { x = y; fig.pinta(); };
  if (alMover && l.length) {
    let jala = false; const donde = (ev) => { const c = fig.caja.getBoundingClientRect(), p = desde + ((ev.clientX - c.left - borde) / (c.width - borde * 2)) * (hasta - desde); return Math.max(desde, Math.min(hasta, Math.round(p * 2) / 2)); };
    fig.caja.classList.add('p-jala'); fig.caja.addEventListener('pointerdown', (ev) => { jala = true; fig.caja.setPointerCapture(ev.pointerId); alMover(donde(ev)); }); fig.caja.addEventListener('pointermove', (ev) => jala && alMover(donde(ev)));
    for (const t of ['pointerup', 'pointercancel']) fig.caja.addEventListener(t, (ev) => { if (jala) { jala = false; if (t === 'pointerup') alMover(donde(ev), true); } });
  }
  return fig;
}

/** Los puntos de donde sale la medida: qué tan caro estuvo un producto contra sus vecinos y cuánto vendió contra ellos, con su recta y su rango. */
function nube({ m, marca }) {
  const l = m.puntos, tx_ = Math.ceil(Math.max(...l.map((p) => Math.abs(p.precio_pct))) + 0.6), ty = Math.max(...l.map((p) => Math.abs(p.volumen_pct))) * 1.14, xs = Array.from({ length: 21 }, (_, i) => -tx_ + (i * tx_) / 10), titulo = `Precio y ventas de cada producto contra los demás de su familia, ${anios(m)}`, casos = Math.round(suma(l, (p) => p.meses) / l.length);
  return lienzo({ titulo, sub: `Cada punto junta unos ${numero(casos)} casos. Un caso es un producto en un mes.`, dice: () => `${titulo}. ${l.map((p) => `Con el precio ${ejePct(p.precio_pct)}, vendió ${ejePct(p.volumen_pct)}`).join('; ')}` }, (W) => {
    const alto = 236, piso = alto - 40, X = (p) => W / 2 + (p / tx_) * (W / 2 - 6), Y = (k) => 6 + (piso - 6) * (1 - (k + ty) / (2 * ty)), linea = (e) => xs.map((p, i) => `${i ? 'L' : 'M'}${n(X(p))} ${n(Y(cambioDeVolumen(e, p)))}`).join(''), paso = pasoRedondo(ty, 2);
    let s = '';
    for (let k = -Math.floor(ty / paso); k * paso <= ty; k += 1) s += `<line x1="0" x2="${W}" y1="${n(Y(k * paso))}" y2="${n(Y(k * paso))}" stroke="${k ? 'var(--raya)' : '#8CA5C1'}"/>${k ? tx(k > 0 ? W : 0, Y(k * paso) - 5, `Vendió ${pct(k * paso)} ${k > 0 ? 'más' : 'menos'}`, { tam: 11.5, color: 'var(--ter)', ancla: k > 0 ? 'end' : 'start' }) : ''}`;
    s += `<line x1="${n(X(0))}" x2="${n(X(0))}" y1="0" y2="${piso}" stroke="#8CA5C1"/><svg width="${W}" height="${piso}" overflow="hidden"><path d="${linea(m.de)}${[...xs].reverse().map((p) => `L${n(X(p))} ${n(Y(cambioDeVolumen(m.a, p)))}`).join('')}Z" fill="var(--azul)" opacity=".14"/><path d="${linea(m.valor)}" fill="none" stroke="var(--azul)" stroke-width="2.4"/></svg>`;
    l.forEach((p, i) => { const c = i === marca; s += `<circle cx="${n(X(p.precio_pct))}" cy="${n(Y(p.volumen_pct))}" r="${c ? 7.5 : 5.5}" fill="${c ? 'var(--g-naranja)' : 'var(--g-claro)'}" stroke="#fff" stroke-width="2"/>`; });
    const lados = tx_ >= 5 ? 5 : 2;
    for (const p of [-lados, 0, lados]) s += tx(X(p), piso + 16, p ? ejePct(p) : 'Igual', { ancla: 'middle', color: 'var(--ter)' });
    const quien = W < 320 ? '' : ' que los demás'; s += tx(0, piso + 34, `Subió menos${quien}`, { tam: 11.5 }) + tx(W, piso + 34, `Subió más${quien}`, { tam: 11.5, ancla: 'end' });
    return { alto, svg: s };
  });
}

/** Cuánto se iría contra cuánto aguantas. Con una baja, cuánto más venderías contra lo que necesitas. */
function aguante(x) {
  if (!x.cambio_pct || x.volumen_pct === undefined) return null;
  const sube = x.cambio_pct > 0, espera = Math.abs(x.volumen_pct), [p, q] = x.rango.volumen.map(Math.abs).sort((a, z) => a - z), tope = x.empata_con_volumen_pct === null ? null : Math.abs(x.empata_con_volumen_pct), bien = tope !== null && (sube ? espera <= tope : espera >= tope), titulo = sube ? 'Cuánto se iría y cuánto aguantas' : 'Cuánto más venderías y cuánto necesitas';
  const probable = x.elasticidad.nivel === 'familia' ? 'Lo más probable es que vendas' : 'Si le pasa lo que a familias parecidas, venderías', flaca = sube && bien && x.hoy.contribucion < 0.05 * x.hoy.facturado ? ' Aguantas tanto porque hoy casi no le ganas: con cada pieza que se va pierdes muy poco.' : '';
  const frase = tope === null && sube ? 'Hoy esta familia te cuesta más de lo que cobras. Con ese precio, vender menos no te hace perder más.' : tope === null ? `${probable} ${pct(espera)} más, y con ese precio no hay volumen que te deje igual.` : sube ? `${probable} ${pct(espera)} menos. ${bien ? `Podrías vender hasta ${pct(tope)} menos sin ganar menos que hoy.${flaca}` : `Solo aguantas ${pct(tope)} menos sin ganar menos que hoy.`}` : `${probable} ${pct(espera)} más. Para ganar lo mismo que hoy necesitas vender ${pct(tope)} más.`, dibujo = tope === null ? null : lienzo({ clase: 'p-aguante', dice: () => frase }, (W) => {
    const max = Math.max(tope, q) * 1.14, X = (k) => 6 + (k / max) * (W - 12), y = 40, xt = X(tope), c = bien ? 'var(--verde-hondo)' : 'var(--rojo)', rojo = 'var(--g-rojo-claro)', verde = '#BFE6CB', te = `${sube ? 'Se iría' : 'Venderías'} ${pct(espera)}${sube ? '' : ' más'}`, tt = `${sube ? 'Aguantas' : 'Necesitas'} ${pct(tope)}${sube ? '' : ' más'}`, we = mide(te, 13, 600) / 2 + 2, wt = mide(tt, 13, 600) / 2 + 2, izq = sube ? verde : rojo, der = sube ? rojo : verde;
    return { alto: 78, svg: `<rect x="0" y="${y - 6}" width="${W}" height="12" rx="6" fill="${der}"/><path d="M${n(xt)} ${y - 6}H6a6 6 0 0 0 0 12H${n(xt)}Z" fill="${izq}"/><rect x="${n(xt - 3)}" y="${y - 11}" width="6" height="22" rx="3" fill="#fff"/><rect x="${n(xt - 1.4)}" y="${y - 10}" width="2.8" height="20" rx="1.4" fill="var(--tinta)"/><rect x="${n(X(p))}" y="${y - 3}" width="${n(Math.max(3, X(q) - X(p)))}" height="6" rx="3" fill="${c}" opacity=".5"/><circle cx="${n(X(espera))}" cy="${y}" r="9" fill="#fff"/><circle cx="${n(X(espera))}" cy="${y}" r="6.5" fill="${c}"/>${tx(Math.max(we, Math.min(W - we, X(espera))), 20, te, { tam: 13, peso: 600, ancla: 'middle', color: c })}${tx(Math.max(wt, Math.min(W - wt, xt)), y + 31, tt, { tam: 13, peso: 600, ancla: 'middle', color: 'var(--tinta)' })}` };
  });
  return crea('div', null, crea('div.v-graf-cab', null, crea('div', null, crea('h2', null, titulo), crea('p', null, frase))), dibujo);
}

// ================================================================== estilos
if (typeof document !== 'undefined' && !document.getElementById('estilos-precios-subir')) document.head.append(crea('style', { id: 'estilos-precios-subir' }, `
.p-familias { container: familias / inline-size; }
.p-fam { position: relative; display: grid; grid-template: "n m x" auto "v r x" auto "p p x" 22px "o o x" auto / minmax(0, 1fr) minmax(100px, auto) 14px; column-gap: 8px; align-items: center; padding: 9px 0 6px; --c: var(--g-gris); }
.p-fam[data-tono=bien], .p-r[data-tono=bien] { --c: var(--g-verde); } .p-fam[data-tono=cuidado] { --c: var(--g-ambar); } .p-fam[data-tono=mal], .p-r[data-tono=mal] { --c: var(--g-rojo); } .p-fam[data-tono=azul], .p-r[data-tono=azul] { --c: var(--azul); } .p-r[data-tono=claro] { --c: var(--g-claro); } .p-fam[data-tono=gris], .p-r[data-tono=gris] { --c: #7F93AB; }
.p-fam + .p-fam { border-top: 1px solid var(--raya); }
.p-fam .v-r-nombre { grid-area: n; margin-right: -32px; } .p-fam strong { grid-area: m; text-align: right; font-weight: 700; letter-spacing: -.02em; font-variant-numeric: tabular-nums; } .p-entre { grid-area: r; text-align: right; font-size: var(--t1); color: var(--sec); font-variant-numeric: tabular-nums; white-space: nowrap; }
.p-vende { grid-area: v; font-size: var(--t1); color: var(--sec); font-variant-numeric: tabular-nums; } .p-vende i { font-style: normal; } .p-vende b { font-weight: 400; } .p-punta { grid-area: x; color: #8CA0B8; } .p-punta .v-sim { width: 14px; height: 14px; } .p-c-nombre, .p-c-monto, .p-eje .p-vende { display: none; } .p-ojo { grid-area: o; display: flex; gap: 5px; color: var(--ambar); font-size: var(--t1); font-weight: 600; } .p-ojo .v-sim { width: 14px; height: 14px; margin-top: 2px; }
.p-pista { grid-area: p; position: relative; align-self: stretch; min-height: 20px; } .p-pista i { position: absolute; }
.p-rayas i { top: 0; bottom: 0; width: 1px; background: var(--raya); } .p-rayas i.cero { width: 1.5px; background: #8CA5C1; }
.p-rango { top: 50%; height: 14px; margin-top: -7px; border-radius: 7px; background: var(--c); opacity: .3; transition: left .34s var(--ease), width .34s var(--ease); } .p-rango.prestada { opacity: .6; background: repeating-linear-gradient(90deg, var(--c) 0 3px, transparent 3px 6px); }
.p-punto { top: 50%; width: 8px; height: 8px; margin: -4px 0 0 -4px; border-radius: 50%; background: var(--c); transition: left .34s var(--ease); }
.p-eje, .p-fam.p-eje { padding: 0; grid-template: "p x" 18px / minmax(0, 1fr) 14px; } .p-eje-marcas { grid-area: p; position: relative; height: 18px; font-size: 11.5px; color: var(--ter); } .p-eje-marcas span { position: absolute; translate: -50% 0; white-space: nowrap; } .p-eje-marcas .orilla { translate: 0; }
.p-grupo + .p-grupo { margin-top: 10px; } .p-grupo h3 { display: flex; flex-wrap: wrap; align-items: center; gap: 0 6px; padding: 8px 0 6px; border-bottom: 1px solid var(--raya); font-size: var(--t2); font-weight: 700; } .p-grupo h3 .v-sim { width: 16px; height: 16px; } .p-grupo h3 em { font-style: normal; opacity: .75; } .p-grupo h3 small { font-weight: 400; font-size: var(--t1); color: var(--sec); }
.p-grupo[data-tono=bien] h3 { color: var(--verde-hondo); } .p-grupo[data-tono=cuidado] h3 { color: var(--ambar); } .p-grupo[data-tono=mal] h3 { color: var(--rojo); } .p-grupo[data-tono=azul] h3 { color: var(--azul); } .p-grupo[data-tono=gris] h3 { color: var(--sec); }
.v-panel > div:empty { display: none; } .v-panel > div:empty + * { margin-top: 0 !important; } .v-panel > div > .v-nota:only-child { margin-top: 0 !important; }
.p-pie { margin-top: 8px; } .p-aire { margin-top: 14px !important; } .p-ligas { display: flex; flex-wrap: wrap; gap: 0 18px; margin-top: 6px; } @media (pointer: coarse), (max-width: 759px) { .p-ligas .v-enlace { min-height: 44px; } }
@container familias (max-width: 290px) { .p-eje-marcas .medio { display: none; } }
@container familias (min-width: 560px) {
  .p-fam { grid-template: "n v p m x" auto "n v p r x" auto "o o p r x" auto / minmax(0, 200px) 84px minmax(0, 1fr) 112px 12px; column-gap: 14px; padding: 7px 0; } .p-fam:not([data-ojo]) { grid-template: "n v p m x" auto "n v p r x" auto / minmax(0, 200px) 84px minmax(0, 1fr) 112px 12px; }
  .p-fam .v-r-nombre { margin-right: 0; } .p-pista { margin-block: -7px; } .p-vende, .p-eje .p-vende { display: block; white-space: nowrap; font-size: var(--t2); } .p-vende i { display: none; }
  .p-fam.p-eje { grid-template: "n v p m x" auto / minmax(0, 200px) 84px minmax(0, 1fr) 112px 12px; font-size: var(--t1); color: var(--ter); padding-bottom: 2px; } .p-c-nombre { display: block; grid-area: n; } .p-c-monto { display: block; grid-area: m; text-align: right; } .p-eje .p-vende { font-size: inherit; color: inherit; }
  .p-fam[aria-current]::before { content: ''; position: absolute; inset: 0 -10px; border-radius: 13px; background: var(--azul-fondo); z-index: 0; } .p-fam[aria-current] > * { z-index: 1; }
}
.p-fam[data-tono=claro] { --c: var(--g-claro); } .p-grupo[data-tono=claro] h3 { color: var(--azul-hondo); } .p-ojo[data-tono=azul] { color: var(--azul); } .p-fam[hidden], .p-otras[hidden] { display: none; } .p-grupo .p-eje { margin-top: 5px; } .p-grupo .p-eje + ul > .p-fam:first-child { border-top: 0; }
.p-otras { display: block; width: 100%; min-height: 44px; border-top: 1px solid var(--raya) !important; color: var(--azul) !important; font-size: var(--t2) !important; font-weight: 600 !important; text-align: center; }
.p-abre { display: flex; align-items: center; justify-content: space-between; gap: 12px; width: 100%; min-height: 44px; text-align: left; } .p-abre b { font-size: var(--t4); letter-spacing: -.015em; } .p-abre small { display: block; font-size: var(--t2); color: var(--sec); } .p-abre .v-sim { flex: none; width: 14px; height: 14px; color: #8CA0B8; }
.p-tri { container: tri / inline-size; margin-top: 14px; } .p-tri ol { display: grid; } .p-tri ol > li { display: grid; grid-template: "c g" auto "f f" auto "b b" 6px / 1fr auto; gap: 6px 12px; padding: 12px 0; } .p-tri ol > li + li { border-top: 1px solid var(--raya); }
.p-tri-c { grid-area: c; } .p-tri-c b { font-weight: 700; } .p-tri-c small { color: var(--sec); font-size: var(--t1); margin-left: 6px; } .p-tri-g { grid-area: g; font-weight: 700; font-variant-numeric: tabular-nums; letter-spacing: -.02em; } .p-tri-g small { font-weight: 400; font-size: var(--t1); color: var(--sec); letter-spacing: 0; }
.p-tri-b { grid-area: b; height: 6px; border-radius: 3px; background: var(--celda); overflow: hidden; } .p-tri-b i { display: block; height: 100%; border-radius: 3px; background: var(--g-verde); } .p-tri-f { grid-area: f; } p.p-tri-f { font-size: 14.5px; color: #35455B; }
.p-tri-f a, .p-tri-f button { display: flex; align-items: center; justify-content: space-between; gap: 12px; width: 100%; min-height: 44px; text-align: left; color: var(--tinta) !important; } .p-tri-f small { display: block; font-size: var(--t1); color: var(--sec); font-weight: 400; } .p-tri-f b { flex: none; padding: 2px 8px; border-radius: 8px; background: var(--verde-fondo); color: var(--verde-hondo); font-size: var(--t2); font-variant-numeric: tabular-nums; } .p-tri-cab { display: none; }
@media (min-width: 1000px) { .p-tri-f button { min-height: 30px; } }
@container tri (min-width: 560px) {
  .p-tri-cab, .p-tri ol > li { display: grid; grid-template: "c f g" auto "c f b" 1fr / 92px minmax(0, 1fr) 118px; gap: 6px 18px; align-items: start; } .p-tri ol > li { padding: 10px 0; } .p-tri-cab { grid-template: "c f g" auto / 92px minmax(0, 1fr) 118px; font-size: var(--t1); color: var(--ter); padding-bottom: 4px; border-bottom: 1px solid var(--raya); } .p-tri-cab span:nth-child(2) { grid-area: f; } .p-tri-cab span:last-child { grid-area: g; }
  .p-tri-c small { display: block; margin: 0; } .p-tri-g small { display: none; } .p-tri-b { height: 8px; border-radius: 4px; } ul.p-tri-f { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 4px 14px; } .p-tri-f a, .p-tri-f button { min-height: 0; padding: 0; justify-content: flex-start; align-items: flex-start; flex-direction: row-reverse; gap: 8px; font-size: var(--t2) !important; line-height: 1.3; } .p-tri-f a > span, .p-tri-f button > span { flex: 1; } .p-tri-f b { min-width: 47px; padding-inline: 0; text-align: center; } .p-tri-f button:hover > span { color: var(--azul); }
}
.p-pegado { position: sticky; top: 16px; }
@media (max-width: 999px) { .p-suelta { display: contents; } .p-suelta > * { order: var(--lugar, 1); } }
.p-jala { cursor: ew-resize; touch-action: pan-y; }
.p-rangos-caja { container: rangos / inline-size; } .p-r { display: grid; grid-template: "n b" auto "p p" 20px / minmax(0, 1fr) auto; column-gap: 12px; padding: 5px 0; --c: var(--azul); } .p-r-nombre { grid-area: n; font-size: var(--t2); } .p-r b { grid-area: b; font-size: var(--t2); font-weight: 600; font-variant-numeric: tabular-nums; text-align: right; } .p-r.p-eje { grid-template: "p" 18px / 1fr; padding: 0; }
@container rangos (min-width: 460px) { .p-r, .p-r.p-eje { grid-template: "n p b" auto / 38% minmax(0, 1fr) 96px; padding: 7px 0; } .p-r.p-eje { padding: 0; } .p-r .p-pista { margin-block: -7px; } .v-papel .p-r:not(.p-eje) { padding: 3px 0; } .v-papel .p-r .p-pista { margin-block: -3px; } }
.p-pasos { display: grid; gap: 11px; counter-reset: paso; } .p-pasos li { display: grid; grid-template-columns: 22px 1fr; gap: 10px; counter-increment: paso; } .p-pasos li::before { content: counter(paso); display: grid; place-items: center; width: 22px; height: 22px; border-radius: 7px; background: var(--azul-fondo); color: var(--azul); font: 700 12.5px/1 Inter; }
`));
