// Copia de la app «Precios y descuentos» de Anotado. No se edita aquí: para cambiar esta pantalla, lee «Cómo se cambia algo» en PANTALLAS.md.
/* Las gráficas de la app, en SVG y sin librerías.

   Cada función recibe un objeto y devuelve un <figure> listo para meterse en la pantalla. Todas llevan «titulo», que dice
   qué se grafica (no lo que hay que concluir), y se dibujan al ancho real de su caja: en una caja angosta cambian de forma,
   no de tamaño de letra. Si la caja cambia de ancho, se vuelven a dibujar solas.

   Lo común a todas: titulo, sub (una línea gris), lado (algo a la derecha del título, como verCuenta), clase,
   dice (lo que oye quien usa lector de pantalla; si no se da, se arma solo) y formato (cómo se escribe una cifra). */
import { crea, esc, mide, parte, recorta, pesos, corto, enMillones } from './base.js';

/* ------------------------------------------------------------------ la figura común */
const pendientes = new WeakMap();
let serie = 0;

/** dibuja(W) devuelve { alto, svg }. Los grupos con data-toca="i" llaman a toca(i); los que llevan data-globo enseñan su detalle. */
function figura({ titulo, sub, lado, leyenda, clase, dice, sinCabeza }, dibuja, toca) {
  const lienzo = crea('div.v-lienzo'), globo = crea('div.v-globo', { hidden: true, 'aria-hidden': 'true' });
  const fig = crea('figure.v-grafica', { clase },
    (titulo || lado) && crea('figcaption.v-graf-cab', { clase: sinCabeza ? 'v-lector' : '' },
      crea('div', null, crea('h2', null, titulo), sub && crea('p', null, sub)), lado),
    lienzo, leyenda && leyendaDe(leyenda));
  let ancho = 0;
  const pinta = (fuerza, W = Math.floor(lienzo.clientWidth)) => {
    if (!W || (W === ancho && !fuerza)) return;
    ancho = W;
    const { alto, svg } = dibuja(W);
    const papa = toca ? 'role="group"' : 'role="img"';
    lienzo.innerHTML = `<svg width="${W}" height="${alto}" viewBox="0 0 ${W} ${alto}" ${papa} aria-label="${esc(dice || titulo)}">${svg}</svg>`;
    lienzo.append(globo); globo.hidden = true;
  };
  pendientes.set(fig, pinta);
  fig.dataset.grafica = '';
  new ResizeObserver(() => pinta()).observe(lienzo);
  document.fonts?.ready.then(() => pinta(true));

  const con = (ev, que) => ev.target.closest?.(`[data-${que}]`);
  if (toca) {
    lienzo.addEventListener('click', (ev) => { const g = con(ev, 'toca'); if (g) toca(+g.dataset.toca); });
    lienzo.addEventListener('keydown', (ev) => { const g = con(ev, 'toca'); if (g && (ev.key === 'Enter' || ev.key === ' ')) { ev.preventDefault(); toca(+g.dataset.toca); } });
  }
  const ensena = (g) => {
    if (!g) { globo.hidden = true; return; }
    const [cabeza, ...lineas] = g.dataset.globo.split('|');
    globo.replaceChildren(crea('b', null, cabeza), ...lineas.map((l) => { const [a, z] = l.split('::'); return crea('span', null, a, z && crea('em', null, z)); }));
    globo.hidden = false;
    const c = lienzo.getBoundingClientRect(), r = (g.querySelector('path, .cara, circle') || g).getBoundingClientRect(), w = globo.offsetWidth, h = globo.offsetHeight;
    const x = Math.max(0, Math.min(c.width - w, r.left - c.left + r.width / 2 - w / 2)), arriba = r.top - c.top - h - 8;
    globo.style.transform = `translate(${x}px,${arriba < -40 ? r.bottom - c.top + 8 : arriba}px)`;
  };
  lienzo.addEventListener('pointerover', (ev) => { if (ev.pointerType === 'mouse') ensena(con(ev, 'globo')); });
  lienzo.addEventListener('pointerleave', () => ensena(null));
  if (!toca) lienzo.addEventListener('click', (ev) => ensena(con(ev, 'globo')));
  return fig;
}
/* Para el papel, las anchas se dibujan al ancho de la hoja: encogidas no se leerían. También las que esta pantalla tenía escondidas, porque la hoja es más angosta
   que una computadora y saca lo del celular. Al terminar vuelven a su ancho. */
const HOJA = 640;
globalThis.addEventListener?.('beforeprint', () => { for (const f of document.querySelectorAll('[data-grafica]')) { const W = f.querySelector('.v-lienzo')?.clientWidth ?? 0; if (!W || W > HOJA) pendientes.get(f)?.(true, HOJA); } });
globalThis.addEventListener?.('afterprint', () => { for (const f of document.querySelectorAll('[data-grafica]')) pendientes.get(f)?.(); });
/** Dibuja de una vez las gráficas de un contenedor recién puesto (lo usa pinta(), para poder mover los bloques). */
export function dibujaYa(contenedor) { for (const f of contenedor.querySelectorAll('[data-grafica]')) pendientes.get(f)?.(); }

function leyendaDe(l) {
  return crea('ul.v-leyenda', null, l.map((x) => crea('li', null, crea(`i.${x.forma || 'cuadro'}`, { estilo: { '--c': x.color } }), x.nombre)));
}
const n = (v) => +(+v).toFixed(2);
/** ¿Se toca con el dedo? Es el mismo corte que usa armazon.css. Un renglón que se toca mide ahí 46, para que conteste en 44. */
const conDedo = () => matchMedia('(max-width: 999.98px), (pointer: coarse)').matches;
const tx = (x, y, t, { tam = 12, peso = 400, ancla = 'start', color = 'var(--sec)', mas = '' } = {}) =>
  `<text x="${n(x)}" y="${n(y)}" font-size="${tam}" font-weight="${peso}" text-anchor="${ancla}" fill="${color}" ${mas}>${esc(t)}</text>`;
/** Lo que mide una cifra ya dibujada: en las gráficas todos los dígitos ocupan lo mismo que el cero. Medida con su propio ancho, «$1,117» se saldría. */
const mideCifra = (t, tam, peso) => mide(String(t).replace(/\d/g, '0'), tam, peso);
const TONO = { azul: 'var(--azul)', claro: 'var(--g-claro)', naranja: 'var(--g-naranja)', verde: 'var(--g-verde)', rojo: 'var(--g-rojo)', ambar: 'var(--g-ambar)', gris: 'var(--g-gris)', tinta: 'var(--tinta)', mal: 'var(--g-rojo)', bien: 'var(--g-verde)', cuidado: 'var(--g-ambar)', hoy: 'var(--azul)' };
const LETRA = { mal: 'var(--rojo)', bien: 'var(--verde-hondo)', cuidado: 'var(--ambar)', azul: 'var(--azul)', gris: 'var(--sec)' };
const color = (t, def = 'azul') => TONO[t] || t || TONO[def];
/** Rectángulo con las esquinas redondas de un solo lado: arriba, abajo, der o izq. */
function barra(x, y, w, h, r, lado) {
  r = Math.min(r, Math.abs(w), Math.abs(h));
  if (lado === 'arriba') return `M${n(x)} ${n(y + h)}V${n(y + r)}q0 ${-r} ${r} ${-r}H${n(x + w - r)}q${r} 0 ${r} ${r}V${n(y + h)}Z`;
  if (lado === 'abajo') return `M${n(x)} ${n(y)}V${n(y + h - r)}q0 ${r} ${r} ${r}H${n(x + w - r)}q${r} 0 ${r} ${-r}V${n(y)}Z`;
  if (lado === 'der') return `M${n(x)} ${n(y)}H${n(x + w - r)}q${r} 0 ${r} ${r}V${n(y + h - r)}q0 ${r} ${-r} ${r}H${n(x)}Z`;
  return `M${n(x + w)} ${n(y)}H${n(x + r)}q${-r} 0 ${-r} ${r}V${n(y + h - r)}q0 ${r} ${r} ${r}H${n(x + w)}Z`;
}
/** Un paso redondo para el eje: 1, 2, 2.5 o 5 por una potencia de diez. */
function pasoRedondo(tope, cuantos) {
  const p = tope / cuantos, m = 10 ** Math.floor(Math.log10(p));
  return [1, 2, 2.5, 5, 10].map((k) => k * m).find((k) => k >= p);
}

/* ================================================================== 1. la regla de bloques
   Cada bloque mide su monto y se pone uno tras otro contra un compromiso: cobros contra la nómina, proyectos contra el
   límite de capital, acuerdos de alza contra la meta. Tocar un bloque llama a alTocar(bloque).
   bloques: [{ id, numero, nombre, monto, estado }], estado: pendiente (de entrada), hecho, falla o detenido.
   compromiso: { nombre, monto }. saldo: { texto, tono } si «Sobran…» y «Faltan…» no es lo que hay que decir. */
export function reglaDeBloques({ bloques, compromiso, saldo, alTocar, formato = pesos, tope, ...o }) {
  const id = `v${++serie}`, vive = (b) => !b.estado || b.estado === 'pendiente' || b.estado === 'hecho';
  const orden = [...bloques.filter(vive), ...bloques.filter((b) => b.estado === 'falla'), ...bloques.filter((b) => b.estado === 'detenido')];
  const suma = bloques.filter(vive).reduce((s, b) => s + b.monto, 0), todo = bloques.reduce((s, b) => s + b.monto, 0);
  const meta = compromiso?.monto ?? 0, dif = suma - meta;
  const s = saldo ?? (compromiso && { texto: dif === 0 ? 'Alcanza justo' : `${dif < 0 ? 'Faltan' : 'Sobran'} ${formato(Math.abs(dif))}`, tono: dif < 0 ? 'mal' : 'bien' });
  const dice = o.dice || `${o.titulo}. ${orden.map((b) => `${b.nombre}, ${formato(b.monto)}`).join('; ')}. ${compromiso ? `${compromiso.nombre}, ${formato(meta)}. ` : ''}${s?.texto || ''}`;
  return figura({ ...o, dice, clase: `v-regla ${o.clase || ''}` }, (W) => {
    const amplio = W >= 560, T = tope || Math.max(todo, meta) * 1.035, X = (v) => (v / T) * W;
    const TL = amplio ? 13 : 12, y0 = compromiso ? (amplio ? 32 : 29) : 2, H = amplio ? 48 : 40, piso = y0 + H + 6, alto = piso + 27;
    let g = `<defs><linearGradient id="${id}a" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="var(--azul-bloque)"/><stop offset="1" stop-color="var(--azul)"/></linearGradient><linearGradient id="${id}h" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1C8541"/><stop offset="1" stop-color="#147336"/></linearGradient><pattern id="${id}d" width="10" height="10" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="10" height="10" fill="#FFF6E6"/><rect width="5" height="10" fill="#FCE2B6"/></pattern></defs>`;
    // eje
    const paso = pasoRedondo(T, amplio ? 5 : 4);
    g += `<line x1="0" x2="${W}" y1="${piso}" y2="${piso}" stroke="#8CA5C1" stroke-width="1.5"/>`;
    for (let v = 0; v <= T; v += paso / 5) { const mayor = Math.abs(v / paso - Math.round(v / paso)) < 1e-6, x = Math.min(W - 0.75, Math.max(0.75, X(v))); g += `<line x1="${n(x)}" x2="${n(x)}" y1="${piso}" y2="${piso + (mayor ? 9 : 5)}" stroke="${mayor ? '#8CA5C1' : '#B4C6DA'}" stroke-width="${mayor ? 1.5 : 1}"/>`; }
    for (let v = 0; v <= T; v += paso) { const t = v ? corto(v) : '$0', w = mide(t, 12) / 2; g += tx(v ? Math.min(X(v), W - w) : 0, piso + 24, t, { ancla: v ? 'middle' : 'start', color: 'var(--ter)' }); }
    // bloques
    let x = 0; const van = orden.map((q) => {
      const a = X(x), w = Math.max(3, X(q.monto) - 2.5), m = X(meta), corta = compromiso && m > a + 1 && m < a + w - 1, est = q.estado || 'pendiente'; x += q.monto;
      // el texto va en el lado del bloque que la línea del compromiso deja más libre
      let ia = a, fa = a + w; if (corta) { if (m - a > a + w - m) fa = m - 2; else ia = m + 2; }
      const numero = est === 'hecho' ? null : q.numero, mt = formato(q.monto), cn = q.corto || q.nombre, deDos = numero != null && String(numero).length > 1, izq = deDos ? 35 : est === 'hecho' || numero != null ? 27 : 11;
      return { q, a, w, ia, libre: fa - ia, est, numero, mt, cn, deDos, izq, dos: Math.max(mide(cn, 12.5, 700), mide(mt, 12.5)) + izq + 8, uno: mide(mt, 12.5, 600) + izq + 13 };
    });
    const completo = amplio || van.every((k) => Math.min(k.dos, k.uno) <= k.libre);        // en una caja angosta, todos dicen su monto o ninguno
    van.forEach(({ q, a, w, ia, libre, est, numero, mt, cn, deDos, izq, dos, uno }) => {
      const i = bloques.indexOf(q), tinta = est === 'pendiente' || est === 'hecho' ? '#fff' : est === 'falla' ? 'var(--rojo)' : '#7A3C00';
      const fondo = est === 'pendiente' ? `url(#${id}a)` : est === 'hecho' ? `url(#${id}h)` : est === 'detenido' ? `url(#${id}d)` : '#fff';
      const liso = est === 'pendiente' || est === 'hecho';
      let c = liso ? `<rect x="${n(a)}" y="${y0 + 4}" width="${n(w)}" height="${H}" rx="9" fill="${est === 'hecho' ? '#0E5A27' : 'var(--azul-canto)'}"/>` : '';
      c += `<rect class="cara" x="${n(a + (liso ? 0 : 0.75))}" y="${y0 + (liso ? 0 : 0.75)}" width="${n(w - (liso ? 0 : 1.5))}" height="${H - (liso ? 0 : 1.5) + (est === 'detenido' ? 3 : 0)}" rx="9" fill="${fondo}"${est === 'falla' ? ' stroke="#D9716A" stroke-width="1.5" stroke-dasharray="4 3"' : est === 'detenido' ? ' stroke="#E9BE7C" stroke-width="1.2"' : ''}/>`;
      if (liso) c += `<path d="M${n(a + 8)} ${y0 + 0.8}H${n(a + w - 8)}" stroke="#fff" stroke-opacity=".32" stroke-width="1.2" stroke-linecap="round"/>`;
      const marca = (cx) => est === 'hecho' ? `<path d="M${n(cx - 5.5)} ${y0 + H / 2 + 0.5}l3.800 3.8 7.4-8" fill="none" stroke="#fff" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/>` : numero != null ? tx(cx, y0 + H / 2 + 5, numero, { tam: 14, peso: 700, ancla: 'middle', color: tinta }) : '';
      if (completo && dos <= libre) c += marca(ia + (deDos ? 18 : 15)) + tx(ia + izq, y0 + H / 2 - 3, cn, { tam: 12.5, peso: 700, color: tinta }) + tx(ia + izq, y0 + H / 2 + 13, mt, { tam: 12.5, color: tinta });
      else if (completo && uno <= libre) c += marca(ia + (deDos ? 18 : 15)) + tx(ia + izq, y0 + H / 2 + 4.5, mt, { tam: 12.5, peso: 600, color: tinta });
      else if (izq > 11) { if (libre > (numero != null ? mide(String(numero), 14, 700) + 5 : 15)) c += marca(ia + libre / 2); }
      else if (mide(cn, 12, 700) + 6 <= libre) c += tx(ia + libre / 2, y0 + H / 2 + 4.5, cn, { tam: 12, peso: 700, ancla: 'middle', color: tinta });
      else if (est === 'detenido' && libre > 14) c += tx(ia + libre / 2, y0 + H / 2 + 5, '!', { tam: 14, peso: 700, ancla: 'middle', color: tinta });
      const pista = `${q.nombre}|${mt}`;
      g += `<g class="v-bloque" data-mueve="bloque-${esc(q.id ?? i)}" data-globo="${esc(pista)}"${alTocar ? ` data-toca="${i}" role="button" tabindex="0" aria-pressed="${est === 'falla'}" aria-label="${esc(`${q.nombre}, ${mt}`)}"` : ''}>${alTocar ? `<rect x="${n(a)}" y="${y0 - 1}" width="${n(w)}" height="${H + 6}" fill="transparent"/>` : ''}${c}</g>`;
    });
    // el compromiso
    if (compromiso) {
      const m = X(meta), et = `${compromiso.nombre} `, mt = formato(meta), w = mide(et, TL) + mide(mt, TL, 700) + 20, h = amplio ? 24 : 22, derecha = m < w;
      const a = derecha ? Math.min(m - 1, W - w) : m - w + 1;
      g += `<g pointer-events="none"><line x1="${n(m)}" x2="${n(m)}" y1="2" y2="${piso + 1}" stroke="#fff" stroke-width="5" stroke-opacity=".55"/><rect x="${n(a)}" y="0" width="${n(w)}" height="${h}" rx="7" fill="var(--tinta)"/><rect x="${n(m - 1)}" y="${h - 9}" width="2" height="${piso - h + 11}" fill="var(--tinta)"/>`
        + `<text x="${n(a + 10)}" y="${h / 2 + 4.4}" font-size="${TL}" fill="#fff">${esc(et)}<tspan font-weight="700">${esc(mt)}</tspan></text>`;
      if (s) {
        const ws = mide(s.texto, TL, 700), cabe = derecha ? a + w + 8 + ws <= W : m + 8 + ws <= W, xs = derecha ? a + w + 8 : m + 8;
        if (cabe) g += tx(xs, h / 2 + 4.4, s.texto, { tam: TL, peso: 700, color: LETRA[s.tono] || LETRA.gris });
        else if (!derecha && a - 8 - ws >= 0) g += tx(a - 8, h / 2 + 4.4, s.texto, { tam: TL, peso: 700, ancla: 'end', color: LETRA[s.tono] || LETRA.gris });
      }
      g += '</g>';
    }
    return { alto, svg: g };
  }, alTocar && ((i) => alTocar(bloques[i])));
}

/* ================================================================== 2. barras por semana, con capas y compromiso
   series: [{ id, nombre, color }], de abajo hacia arriba. semanas: [{ id, etiqueta: 'texto' o ['12','ene'], valores: { serie: monto }, marca }].
   marca es lo que hay que pagar esa semana (o el presupuesto de ese mes) y se dibuja como una línea sobre la barra.
   Sirve igual para meses. elegida es el id de la columna marcada; alTocar(semana) la cambia. Un valor negativo se dibuja hacia abajo del cero.
   formato escribe los rótulos y exacto, la cifra completa del detalle, que de entrada va en pesos: para piezas o porcentajes se dan los dos. */
export function barrasPorSemana({ series, semanas, marca, elegida, alTocar, formato = enMillones, exacto = pesos, alto: H = 0, referencia, ...o }) {
  const total = (d) => series.reduce((t, q) => t + (d.valores[q.id] || 0), 0), suma = (d, signo) => series.reduce((t, q) => t + Math.max(0, signo * (d.valores[q.id] || 0)), 0);
  const dice = o.dice || `${o.titulo}. ${semanas.map((d) => `${[].concat(d.etiqueta).join(' ')}: ${formato(total(d))}${d.marca ? `, ${marca?.nombre || 'compromiso'} ${formato(d.marca)}` : ''}`).join('; ')}`;
  const leyenda = o.leyenda ?? ((series.length > 1 || marca) && [...(series.length > 1 ? series.map((q) => ({ nombre: q.nombre, color: color(q.color) })) : [{ nombre: series[0].nombre, color: color(series[0].color) }]), ...(marca ? [{ nombre: marca.nombre, forma: 'raya' }] : [])]);
  return figura({ ...o, leyenda, dice, clase: `v-columnas ${o.clase || ''}` }, (W) => {
    const alto = H || (W < 480 ? 208 : 250), dos = semanas.some((d) => Array.isArray(d.etiqueta)), abajo = dos ? 37 : 23, arriba = 22, min = Math.min(0, referencia?.valor || 0, ...semanas.map((d) => Math.min(-suma(d, -1), d.marca || 0))), util = alto - abajo - arriba - (min < 0 ? 18 : 0);
    const max = Math.max(referencia?.valor || 0, ...semanas.map((d) => Math.max(suma(d, 1), d.marca || 0))), y = (v) => arriba + util * (1 - (v - min) / (max - min || 1));
    const banda = W / semanas.length, w = Math.min(38, banda * 0.6), rot = Math.max(...semanas.map((d) => mide(formato(total(d)), 12.5, 600))) + 6 <= banda;
    const mayor = semanas.reduce((a, d) => (total(d) > total(a) ? d : a), semanas[0]), menor = min < 0 && semanas.reduce((a, d) => (total(d) < total(a) ? d : a), semanas[0]), salto = Math.ceil(28 / banda);
    let g = '';
    // El monto de la primera y de la última no se sale de la caja. El de la última se omite si caería sobre la barra de junto: sale al tocarla
    const dentro = (cx, t) => { const m = mide(t, 12.5, 600) / 2; return Math.max(m, Math.min(W - m, cx)); };
    const cabeLaUltima = (() => { const i = semanas.length - 1, u = semanas[i], a = semanas[i - 1], t = formato(total(u)), cx = banda * (i + 0.5); return !a || dentro(cx, t) - mide(t, 12.5, 600) / 2 > cx - banda + w / 2 + 3 || (total(u) < 0 ? y(-suma(a, -1)) < y(-suma(u, -1)) + 4 : y(Math.max(suma(a, 1), a.marca || 0)) > y(Math.max(suma(u, 1), u.marca || 0)) - 4); })();
    semanas.forEach((d, i) => {
      const cx = banda * (i + 0.5), x = cx - w / 2, viva = d.id === elegida, vivas = series.filter((q) => d.valores[q.id]), suben = vivas.filter((q) => d.valores[q.id] > 0), bajan = vivas.filter((q) => d.valores[q.id] < 0), cima = suma(d, 1);
      let v = 0, c = `<rect class="fondo" x="${n(banda * i + 1.5)}" y="0" width="${n(banda - 3)}" height="${alto}" rx="12"/>`;
      suben.forEach((q, k) => { const a = y(v), z = y(v += d.valores[q.id]); c += `<path fill="${color(d.color || q.color)}" d="${barra(x, z, w, Math.max(1.5, a - z - (k ? 2 : 0)), k === suben.length - 1 ? 5 : 0, 'arriba')}"/>`; });
      v = 0; bajan.forEach((q, k) => { const a = y(v) + (k ? 2 : 0), z = y(v += d.valores[q.id]); c += `<path fill="${color(d.color || q.color)}" d="${barra(x, a, w, Math.max(1.5, z - a), k === bajan.length - 1 ? 5 : 0, 'abajo')}"/>`; });
      if (d.marca) c += `<line x1="${n(cx - w / 2 - 5)}" x2="${n(cx + w / 2 + 5)}" y1="${n(y(d.marca))}" y2="${n(y(d.marca))}" stroke="#fff" stroke-width="5.5" stroke-linecap="round"/><line x1="${n(cx - w / 2 - 5)}" x2="${n(cx + w / 2 + 5)}" y1="${n(y(d.marca))}" y2="${n(y(d.marca))}" stroke="var(--tinta)" stroke-width="2.2" stroke-linecap="round"/>`;
      if (rot || viva || d === mayor || d === menor || i === semanas.length - 1 && cabeLaUltima) {
        // el monto va encima de la barra, y debajo si es negativo. Si la línea del compromiso cae ahí, la libra
        const arribaDe = d.marca > cima && y(cima) - y(d.marca) < 25 || d.marca && Math.abs(y(cima) - y(d.marca)) < 4 ? Math.max(d.marca, cima) : cima;
        c += tx(dentro(cx, formato(total(d))), total(d) < 0 ? y(Math.min(-suma(d, -1), d.marca || 0)) + 16 : y(arribaDe) - 8, formato(total(d)), { tam: 12.5, peso: 600, ancla: 'middle', color: 'var(--tinta)', mas: rot ? '' : 'paint-order="stroke" stroke="#fff" stroke-width="5" stroke-linejoin="round"' });
      }
      if (i % salto === 0 || viva) [].concat(d.etiqueta).forEach((t, k) => { c += tx(cx, alto - abajo + 17 + k * 14, t, { tam: 12, peso: viva ? 700 : 400, ancla: 'middle', color: viva ? 'var(--tinta)' : 'var(--ter)' }); });
      const pista = [[].concat(d.etiqueta).join(' '), ...vivas.map((q) => `${q.nombre}::${exacto(d.valores[q.id])}`), ...(d.marca ? [`${marca?.nombre || 'Compromiso'}::${exacto(d.marca)}`] : [])].join('|');
      g += `<g class="v-col${viva ? ' viva' : ''}" data-globo="${esc(pista)}"${alTocar ? ` data-toca="${i}" role="button" tabindex="0" aria-pressed="${viva}" aria-label="${esc(pista.replace(/\|/g, ', ').replace(/::/g, ' '))}"` : ''}>${c}</g>`;
    });
    g += `<line x1="0" x2="${W}" y1="${n(y(0) + 0.5)}" y2="${n(y(0) + 0.5)}" stroke="var(--g-eje)" pointer-events="none"/>`;
    if (referencia) g += `<line x1="0" x2="${W}" y1="${n(y(referencia.valor))}" y2="${n(y(referencia.valor))}" stroke="var(--sec)" stroke-width="1.5" stroke-dasharray="6 4"/>${tx(W, y(referencia.valor) - 6, `${referencia.nombre} ${formato(referencia.valor)}`, { peso: 600, ancla: 'end', color: 'var(--tinta)' })}`;
    return { alto, svg: g };
  }, alTocar && ((i) => alTocar(semanas[i])));
}

/* ================================================================== 3. días de pago contra el plazo */
/** La versión chica, para el renglón de una lista. Devuelve el SVG solo. */
export function microPagos(valores, plazo, { ancho = 76, alto = 26 } = {}) {
  const max = Math.max(1, ...valores, plazo * 1.25), y = (v) => alto - (v / max) * (alto - 1), paso = ancho / valores.length, w = paso - 3;
  const g = valores.map((v, i) => {
    const x = i * paso + 1.5, a = y(Math.min(v, plazo));
    return `<rect x="${n(x)}" y="${n(a)}" width="${n(w)}" height="${n(alto - a)}" fill="var(--g-claro)"/>${v - plazo > 0.5 ? `<path d="${barra(x, y(v), w, y(plazo) - y(v), 1.5, 'arriba')}" fill="var(--g-naranja)"/>` : ''}`;
  }).join('');
  return svgSuelto(ancho, alto, `${g}<line x1="0" x2="${ancho}" y1="${n(y(plazo))}" y2="${n(y(plazo))}" stroke="var(--tinta)" stroke-width="1.2"/>`, valores.length === 1 ? `Su último pago tardó ${valores[0]} ${valores[0] === 1 ? 'día' : 'días'}; su plazo es de ${plazo} días.` : `Sus últimos ${valores.length} pagos tardaron ${valores.join(', ')} días; su plazo es de ${plazo} días.`);
}
/** La versión de la ficha: un pago por barra, con sus días, y la línea del plazo. */
export function diasDePago({ valores, plazo, alto: H = 138, ...o }) {
  const dice = o.dice || `${o.titulo}: ${valores.join(', ')} días. Su plazo es de ${plazo} días.`;
  return figura({ ...o, dice, clase: `v-dias-pago ${o.clase || ''}` }, (W) => {
    const et = `Plazo ${plazo}`, der = mide(et, 12, 600) + 12, arriba = 20, alto = H, max = Math.max(1, ...valores, plazo * 1.1), y = (v) => arriba + (alto - arriba - 2) * (1 - v / max);
    const banda = (W - der) / valores.length, w = Math.min(30, banda * 0.66);
    let g = `<line x1="0" x2="${n(W - der)}" y1="${alto - 1.5}" y2="${alto - 1.5}" stroke="var(--g-eje)"/>`;
    valores.forEach((v, i) => {
      const cx = banda * (i + 0.5), x = cx - w / 2, tope = Math.min(v, plazo);
      g += `<g data-globo="${v} ${v === 1 ? 'día' : 'días'}|${v > plazo ? `${v - plazo} ${v - plazo === 1 ? 'día' : 'días'} más que su plazo` : 'Dentro de su plazo'}"><rect x="${n(banda * i)}" y="0" width="${n(banda)}" height="${alto}" fill="transparent"/><path d="${barra(x, y(tope), w, alto - 2 - y(tope), v > plazo ? 0 : 4, 'arriba')}" fill="var(--g-claro)"/>${v > plazo ? `<path d="${barra(x, y(v), w, Math.max(1.5, y(plazo) - y(v) - 2), 4, 'arriba')}" fill="var(--g-naranja)"/>` : ''}${tx(cx, y(v) - 6, v, { tam: 12.5, peso: 600, ancla: 'middle', color: 'var(--tinta)' })}</g>`;
    });
    g += `<line x1="0" x2="${W}" y1="${n(y(plazo) - 1)}" y2="${n(y(plazo) - 1)}" stroke="var(--tinta)" stroke-width="1.5" stroke-dasharray="6 4"/>${tx(W, y(plazo) - 7, et, { peso: 600, ancla: 'end', color: 'var(--tinta)' })}`;
    return { alto, svg: g };
  });
}

/* ================================================================== 4. líneas de tiempo */
/** La semana en una línea. dias: [{ nombre: 'Lun 11', texto, tono, hoy }], tono: mal, cuidado, azul, bien o fijo (un pago de la empresa). */
export function lineaDeSemana({ dias, ...o }) {
  const dice = o.dice || dias.map((d) => `${d.nombre}: ${d.texto || 'sin movimientos'}`).join('; '), hoy = dias.findIndex((d) => d.hoy);
  return figura({ titulo: 'La semana', ...o, dice, clase: `v-semana ${o.clase || ''}` }, (W) => {
    const banda = W / dias.length, partes = dias.map((d) => (d.texto ? parte(d.texto, banda - 5, 12.5, 400, 3) : [])), y = 32, alto = 50 + Math.max(1, ...partes.map((p) => p.length)) * 15.5, X = (i) => banda * (i + 0.5);
    let g = `<line x1="${n(X(0))}" x2="${n(X(dias.length - 1))}" y1="${y}" y2="${y}" stroke="#BCD0E6" stroke-width="2"/>${hoy > 0 ? `<line x1="${n(X(0))}" x2="${n(X(hoy))}" y1="${y}" y2="${y}" stroke="#7F9DBD" stroke-width="2"/>` : ''}`;
    dias.forEach((d, i) => {
      const x = X(i), c = d.hoy ? 'var(--azul)' : d.tono === 'fijo' ? 'var(--tinta)' : d.tono ? color(d.tono === 'azul' ? 'var(--celeste)' : d.tono) : null;
      g += tx(x, 13, d.nombre, { tam: 12.5, peso: d.hoy ? 700 : 600, ancla: 'middle', color: d.hoy ? 'var(--azul)' : 'var(--sec)' });
      if (d.hoy) g += `<circle cx="${n(x)}" cy="${y}" r="12" fill="var(--azul)" opacity=".2"/>`;
      g += d.tono === 'fijo' ? `<rect x="${n(x - 9)}" y="${y - 9}" width="18" height="18" rx="6" fill="#fff"/><rect x="${n(x - 7)}" y="${y - 7}" width="14" height="14" rx="4" fill="${c}"/>` : c ? `<circle cx="${n(x)}" cy="${y}" r="9" fill="#fff"/><circle cx="${n(x)}" cy="${y}" r="7" fill="${c}"/>` : `<circle cx="${n(x)}" cy="${y}" r="5.8" fill="#fff" stroke="#A9BFD6" stroke-width="2.5"/>`;
      partes[i].forEach((l, k) => { g += tx(x, 60 + k * 15.5, l, { tam: 12.5, ancla: 'middle', color: 'var(--tinta)' }); });
    });
    return { alto, svg: g };
  });
}
/** Lo que pasa en el tiempo, un renglón por cosa: la vida de una factura, un acuerdo que se movió tres veces, un proyecto.
    desde, hasta y hoy son números de día. escala: [{ en, texto }], los rótulos de abajo; los que no caben junto a otro no salen.
    filas: [{ nombre, nota, tono, valor, tramos: [{ de, a, tono, seguro }], marcas: [{ en, texto }] }]. En un tramo, seguro: false lo dibuja rayado.
    Si el nombre, la nota y el valor no caben en un renglón, bajan a otros y la fila crece: no se enciman. Cada uno tiene hasta cinco renglones; lo demás se recorta. */
export function lineaDeTiempo({ desde, hasta, hoy, escala = [], filas, ...o }) {
  const dice = o.dice || `${o.titulo}. ${filas.map((f) => [f.nombre, f.nota, f.valor].filter(Boolean).join(', ')).join('; ')}`, id = `v${++serie}`;
  return figura({ ...o, dice, clase: `v-tiempo-linea ${o.clase || ''}` }, (W) => {
    const letreros = filas.map((f) => letrerosDe(f, W)), alturas = letreros.map((l) => 32 + l.length * RENGLON), alto = alturas.reduce((s, x) => s + x, 0) + 20, X = (d) => Math.max(0, Math.min(1, (d - desde) / (hasta - desde))) * W, xh = X(hoy);
    let g = `<defs><pattern id="${id}" width="8" height="10" patternUnits="userSpaceOnUse"><rect width="8" height="10" fill="#EDF2F8"/><rect width="4" height="10" fill="var(--azul-rayado)"/></pattern></defs>`, y = 0;
    g += `<line x1="${n(xh)}" x2="${n(xh)}" y1="6" y2="${alto - 17}" stroke="var(--azul)" stroke-width="1.5" opacity=".5"/>`;
    filas.forEach((f, i) => {
      // el fondo blanco va detrás de cada texto, para que la raya de hoy no lo cruce
      letreros[i].forEach((l, k) => l.forEach((t) => { g += `<rect x="${n(t.x - 3)}" y="${n(y + k * RENGLON)}" width="${n(t.w + 6)}" height="20" fill="#fff"/>${tx(t.ancla ? W : t.x, y + k * RENGLON + 15, t.texto, t)}`; }));
      const b = y + letreros[i].length * RENGLON + 7;
      g += `<rect x="0" y="${b}" width="${W}" height="10" rx="5" fill="#EDF2F8"/>`;
      (f.tramos || []).forEach((t, k, todos) => {
        const a = X(t.de), z = X(t.a), primero = !k, ultimo = k === todos.length - 1, w = Math.max(2, z - a - (ultimo ? 0 : 1));
        g += `<rect x="${n(a)}" y="${b}" width="${n(w)}" height="10" rx="${primero || ultimo ? 5 : 0}" fill="${t.seguro === false ? `url(#${id})` : color(t.tono, 'claro')}"/>${primero && !ultimo ? `<rect x="${n(Math.max(a, z - 7))}" y="${b}" width="${n(Math.min(6, w))}" height="10" fill="${t.seguro === false ? `url(#${id})` : color(t.tono, 'claro')}"/>` : ''}${ultimo && !primero ? `<rect x="${n(a)}" y="${b}" width="${n(Math.min(6, w))}" height="10" fill="${t.seguro === false ? `url(#${id})` : color(t.tono, 'claro')}"/>` : ''}`;
      });
      (f.marcas || []).forEach((m) => { const x = Math.min(W - 1.5, Math.max(1.5, X(m.en))); g += `<g data-globo="${esc(m.texto || '')}"><rect x="${n(x - 8)}" y="${b - 7}" width="16" height="24" fill="transparent"/><rect x="${n(x - 2.75)}" y="${b - 4.5}" width="5.5" height="19" rx="2.75" fill="#fff"/><rect x="${n(x - 1.3)}" y="${b - 3}" width="2.6" height="16" rx="1.3" fill="var(--tinta)"/></g>`; });
      y += alturas[i];
    });
    const wh = mide('Hoy', 12, 700) / 2, h = Math.min(W - wh, Math.max(wh, xh)), puestos = [[h - wh, h + wh]];
    g += tx(h, alto - 3, 'Hoy', { peso: 700, ancla: 'middle', color: 'var(--azul)' });
    escala.forEach((m) => { const x = X(m.en), w = mide(m.texto, 12) / 2; if (x - w >= 0 && x + w <= W && puestos.every(([a, z]) => x + w + 6 < a || x - w - 6 > z)) { puestos.push([x - w, x + w]); g += tx(x, alto - 3, m.texto, { ancla: 'middle', color: 'var(--ter)' }); } });
    return { alto, svg: g };
  });
}
const RENGLON = 18;
/** Los renglones de texto de una fila de la línea de tiempo: [[{ texto, x, w, tam, peso, color }]]. Todo en uno si cabe; si no, el nombre completo y la nota
    abajo; el valor va a la derecha del primero donde quepa. */
function letrerosDe({ nombre, nota, tono, valor }, W) {
  const largo = (t, e) => mideCifra(t, e.tam, e.peso);
  const NOMBRE = { tam: 14, peso: 600, color: 'var(--tinta)' }, NOTA = { tam: 13.5, peso: tono ? 600 : 400, color: LETRA[tono] || LETRA.gris }, letra = (t, e, x = 0) => ({ texto: t, x, w: largo(t, e), ...e });
  const en = (t, e) => (t ? parte(t, W - 4, e.tam, e.peso, 5).map((l) => [letra(recorta(l, W, e.tam, e.peso), e)]) : []);
  const wn = largo(nombre ?? '', NOMBRE), wt = nota ? largo(nota, NOTA) + 7 : 0, wv = valor ? largo(valor, NOMBRE) : 0, l = wn + wt + (valor ? wv + 14 : 0) <= W ? [[letra(nombre ?? '', NOMBRE), ...(nota ? [letra(nota, NOTA, wn + 7)] : [])]] : [...en(nombre, NOMBRE), ...en(nota, NOTA)];
  if (valor) {
    const cabe = l.find((r) => r.at(-1).x + r.at(-1).w + 14 + wv <= W);
    if (cabe) cabe.push({ ...letra(valor, NOMBRE, W - wv), ancla: 'end' }); else l.push(...en(valor, NOMBRE));
  }
  return l;
}

/* ================================================================== 5. la cascada: de un total a otro, por renglones que suman
   renglones: [{ nombre, valor, tipo, destacado, nota }]. tipo: 'total' (el de arranque, los subtotales y el final) o nada (lo que suma o resta).
   Los totales pueden venir sin valor: se calculan. Si traen valor y no cuadra con la suma, avisa en la consola.
   base: { nombre, valor, nota } mueve el cero. En Precios, la base es el costo: así cada barra enseña lo que queda arriba de él.
   lineas: [{ nombre, valor }] son referencias, como el precio mínimo. bajoEsMejor pinta de verde lo que resta (gastos). */
export function cascada({ renglones, base, lineas = [], formato = corto, bajoEsMejor, alTocar, alto: H = 0, ...o }) {
  const piso = base?.valor ?? 0; let va = 0;
  const p = renglones.map((r) => {
    if (r.tipo === 'total') { if (r.valor != null) { if (va && Math.abs(r.valor - va) > Math.max(1, Math.abs(r.valor) * 1e-6)) console.error(`cascada «${o.titulo}»: ${r.nombre} dice ${r.valor} y los renglones suman ${va}`); va = r.valor; } return { ...r, total: true, valor: va, de: piso, a: va }; }
    const de = va; va += r.valor; return { ...r, de, a: va };
  });
  const hayDestacado = p.some((r) => r.destacado);
  const pinta = (r) => (r.total ? color(r.tono, 'azul') : (r.valor >= 0) !== !!bajoEsMejor ? 'var(--g-verde)' : hayDestacado && !r.destacado ? 'var(--g-naranja-claro)' : 'var(--g-naranja)');
  const cifra = (r) => (r.total ? formato(r.valor) : `${r.valor > 0 ? '+' : ''}${formato(r.valor)}`);
  const dice = o.dice || `${o.titulo}. ${p.map((r) => `${r.nombre}: ${cifra(r)}`).join('; ')}${base ? `. ${base.nombre}: ${formato(base.valor)}` : ''}`;
  const min = Math.min(piso, ...p.map((r) => Math.min(r.de, r.a))), max = Math.max(...p.map((r) => Math.max(r.de, r.a)), ...lineas.map((l) => l.valor));
  const exacto = formato === corto ? pesos : formato, globo = (r) => `${r.nombre}|${!r.total && r.valor > 0 ? '+' : ''}${exacto(r.valor)}${r.nota ? `|${r.nota}` : ''}`;
  const grupo = (r, i, c) => `<g class="v-paso${r.elegido ? ' viva' : ''}" data-globo="${esc(globo(r))}"${alTocar ? ` data-toca="${i}" role="button" tabindex="0" aria-label="${esc(globo(r).replace(/\|/g, ', '))}"` : ''}>${c}</g>`;
  return figura({ ...o, dice, clase: `v-cascada ${o.clase || ''}` }, (W) => {
    const banda = W / p.length, cabe = W >= 560 && banda >= 62;
    if (!cabe) { // en el celular, renglón por renglón
      const wn = Math.min(W * 0.42, Math.max(...p.map((r) => mide(r.nombre, 13.5, r.total ? 600 : 400))) + 10), wv = Math.max(...p.map((r) => mideCifra(cifra(r), 13.5, 600))) + 12;
      const x0 = wn, x1 = W - wv, X = (v) => x0 + ((v - min) / (max - min || 1)) * (x1 - x0), paso = alTocar && conDedo() ? 46 : 33, hb = paso > 33 ? 20 : 17, medio = (paso - hb) / 2, arriba = lineas.length ? 20 : 2, abajo = base ? 20 : 2, alto = arriba + p.length * paso + abajo;
      let g = '', encima = `<line x1="${n(X(piso))}" x2="${n(X(piso))}" y1="${arriba}" y2="${alto - abajo}" stroke="var(--g-eje)"/>`; // los hilos van encima del fondo del renglón elegido
      p.forEach((r, i) => {
        const y = arriba + i * paso, a = Math.min(X(r.de), X(r.a)), w = Math.max(2, Math.abs(X(r.a) - X(r.de))), nombre = parte(r.nombre, wn - 6, 13.5, r.total ? 600 : 400);
        let c = `<rect class="fondo" x="-8" y="${y + 1}" width="${W + 16}" height="${paso - 2}" rx="9"/>`;
        nombre.forEach((l, k) => { c += tx(0, y + paso / 2 + (nombre.length > 1 ? -3.5 : 4.5) + k * 15, l, { tam: 13.5, peso: r.total ? 600 : 400, color: 'var(--tinta)' }); });
        c += `<path d="${barra(a, y + medio, w, hb, 4, r.a >= r.de ? 'der' : 'izq')}" fill="${pinta(r)}"/>`;
        if (p[i + 1]) encima += `<line x1="${n(X(r.a))}" x2="${n(X(r.a))}" y1="${y + paso - medio}" y2="${y + paso + medio}" stroke="#A9BBD0"/>`;
        c += tx(W, y + paso / 2 + 4.5, cifra(r), { tam: 13.5, peso: 600, ancla: 'end', color: 'var(--tinta)' });
        g += grupo(r, i, c);
      });
      g += `<g pointer-events="none">${encima}</g>`;
      lineas.forEach((l) => { const x = X(l.valor), t = `${l.nombre} ${formato(l.valor)}`, w = mide(t, 12, 600) / 2; g += `<line x1="${n(x)}" x2="${n(x)}" y1="${arriba - 3}" y2="${alto - abajo}" stroke="var(--tinta)" stroke-width="1.5" stroke-dasharray="6 4" pointer-events="none"/>${tx(Math.min(W - w, Math.max(w, x)), 12, t, { peso: 600, ancla: 'middle', color: 'var(--tinta)' })}`; });
      if (base) { const t = `${base.nombre} ${formato(base.valor)}`; g += tx(Math.min(X(piso), W - mide(t, 12)), alto - 4, t, { color: 'var(--sec)' }); }
      return { alto, svg: g };
    }
    // en la computadora, de izquierda a derecha
    const alto = H || 262, wl = lineas.length ? Math.max(...lineas.map((l) => mide(l.nombre, 12, 600), ...lineas.map((l) => mide(formato(l.valor), 12, 600)))) + 12 : 0, B = (W - wl) / p.length;
    const nombres = p.map((r) => parte(r.nombre, B - 6, 12.5, r.total ? 600 : 400)), dos = Math.max(...nombres.map((l) => l.length)), abajo = 10 + dos * 15 + (base ? 18 : 0), arriba = 20, util = alto - arriba - abajo;
    const y = (v) => arriba + util * (1 - (v - min) / (max - min || 1)), w = Math.min(54, B * 0.62);
    let g = '', encima = `<line x1="0" x2="${n(W - wl)}" y1="${n(y(piso) + 0.5)}" y2="${n(y(piso) + 0.5)}" stroke="var(--g-eje)"/>`;
    p.forEach((r, i) => {
      const cx = B * (i + 0.5), x = cx - w / 2, t = Math.min(y(r.de), y(r.a)), h = Math.max(2, Math.abs(y(r.a) - y(r.de)));
      let c = `<rect class="fondo" x="${n(B * i + 2)}" y="0" width="${n(B - 4)}" height="${alto}" rx="12"/>`;
      if (p[i + 1]) encima += `<line x1="${n(x + w)}" x2="${n(B * (i + 1.5) - w / 2)}" y1="${n(y(r.a))}" y2="${n(y(r.a))}" stroke="#A9BBD0"/>`;
      c += `<path d="${barra(x, t, w, h, 5, r.a >= r.de ? 'arriba' : 'abajo')}" fill="${pinta(r)}"/>`;
      c += tx(cx, t - 7, cifra(r), { tam: 13, peso: 600, ancla: 'middle', color: 'var(--tinta)' });
      nombres[i].forEach((l, k) => { c += tx(cx, alto - abajo + 19 + k * 15 + (base ? 0 : 0), l, { tam: 12.5, peso: r.total ? 600 : 400, ancla: 'middle', color: r.total ? 'var(--tinta)' : 'var(--sec)' }); });
      g += grupo(r, i, c);
    });
    g += `<g pointer-events="none">${encima}</g>`;
    lineas.forEach((l) => { const Y = y(l.valor); g += `<line x1="0" x2="${W}" y1="${n(Y)}" y2="${n(Y)}" stroke="var(--tinta)" stroke-width="1.5" stroke-dasharray="6 4" pointer-events="none"/>${tx(W, Y - 7, l.nombre, { peso: 600, ancla: 'end', color: 'var(--tinta)' })}${tx(W, Y + 16, formato(l.valor), { peso: 600, ancla: 'end', color: 'var(--tinta)' })}`; });
    if (base) g += tx(0, alto - 3, `La línea de abajo marca ${base.nombre.toLowerCase()}: ${formato(base.valor)}.${base.nota ? ` ${base.nota}` : ''}`, { color: 'var(--sec)' });
    return { alto, svg: g };
  }, alTocar && ((i) => alTocar(renglones[i], i)));
}

/* ================================================================== 6. barras ordenadas
   filas: [{ nombre, valor, antes, nota, tono, alTocar }]. Se ordenan solas de mayor a menor (ordena: false lo evita).
   antes pone una marca con el valor del periodo anterior; «anterior» es su nombre en la leyenda. */
export function barrasOrdenadas({ filas, formato = pesos, ordena = true, tono = 'azul', anterior, elegida, alTocar, serie: nombreSerie, ...o }) {
  const l = ordena ? [...filas].sort((a, z) => Math.abs(z.valor) - Math.abs(a.valor)) : filas;
  const max = Math.max(...l.map((f) => Math.max(Math.abs(f.valor), Math.abs(f.antes || 0)))) || 1;
  const dice = o.dice || `${o.titulo}. ${l.map((f) => `${f.nombre}: ${formato(f.valor)}${f.antes != null ? `, antes ${formato(f.antes)}` : ''}${f.nota ? `, ${f.nota}` : ''}`).join('; ')}`;
  const leyenda = o.leyenda ?? (anterior && [{ nombre: nombreSerie || 'Ahora', color: color(tono) }, { nombre: anterior, forma: 'palo' }]);
  return figura({ ...o, leyenda, dice, clase: `v-ordenadas ${o.clase || ''}` }, (W) => {
    const wn = Math.max(...l.map((f) => mide(f.nombre, 14))) + 16, wv = Math.max(...l.map((f) => mide(formato(f.valor), 14, 600))) + 12, wt = Math.max(0, ...l.map((f) => (f.nota ? mide(f.nota, 13) + 14 : 0)));
    const lado = W >= 480 && W - wn - wv - wt > 140, paso = lado && !(alTocar && conDedo()) ? 34 : 46, alto = l.length * paso, base = paso / 2 + 5;
    let g = '';
    l.forEach((f, i) => {
      const y = i * paso, viva = elegida != null && f.id === elegida, x0 = lado ? wn : 0, largo = lado ? W - wn - wv - wt : W, w = Math.max(3, (Math.abs(f.valor) / max) * largo), yb = lado ? y + (paso - 14) / 2 : y + 27, hb = lado ? 14 : 10;
      let c = `<rect class="fondo" x="-8" y="${y + 1}" width="${W + 16}" height="${paso - 2}" rx="10"/>`;
      c += tx(0, lado ? y + base : y + 18, lado ? f.nombre : recorta(f.nombre, W - wv - (f.nota ? wt : 0) - 4, 14), { tam: 14, peso: viva ? 600 : 400, color: 'var(--tinta)' });
      if (!lado) c += `<rect x="0" y="${yb}" width="${W}" height="${hb}" rx="${hb / 2}" fill="#EDF2F8"/>`;
      c += lado ? `<path d="${barra(x0, yb, w, hb, 4, 'der')}" fill="${color(f.tono || tono)}"/>` : `<rect x="0" y="${yb}" width="${n(Math.max(w, hb))}" height="${hb}" rx="${hb / 2}" fill="${color(f.tono || tono)}"/>`;
      if (f.antes != null) { const x = x0 + (Math.abs(f.antes) / max) * largo; c += `<rect x="${n(x - 2.75)}" y="${yb - 4}" width="5.5" height="${hb + 8}" rx="2.7" fill="#fff"/><rect x="${n(x - 1.25)}" y="${yb - 3}" width="2.5" height="${hb + 6}" rx="1.25" fill="var(--tinta)"/>`; }
      const xv = lado ? x0 + Math.max(w, f.antes != null ? (Math.abs(f.antes) / max) * largo + 3 : 0) + 8 : W;
      c += tx(xv, lado ? y + base : y + 18, formato(f.valor), { tam: 14, peso: 600, ancla: lado ? 'start' : 'end', color: 'var(--tinta)' });
      if (f.nota) c += lado ? tx(W, y + base, f.nota, { tam: 13, ancla: 'end' }) : tx(W - wv, y + 18, f.nota, { tam: 13, ancla: 'end' });
      const dato = `${f.nombre}|${formato(f.valor)}${f.antes != null ? `|${anterior || 'Antes'}::${formato(f.antes)}` : ''}`;
      g += `<g class="v-paso${viva ? ' viva' : ''}" data-globo="${esc(dato)}"${alTocar ? ` data-toca="${i}" role="button" tabindex="0" aria-pressed="${viva}" aria-label="${esc(dato.replace(/\|/g, ', ').replace(/::/g, ' '))}"` : ''}>${c}</g>`;
    });
    return { alto, svg: g };
  }, alTocar && ((i) => alTocar(l[i])));
}

/* ================================================================== 7. la tabla de calor: causas por sucursal
   filas y columnas son nombres; valores[f][c] es el conteo. Es una tabla de verdad: el color ayuda y el número manda. */
export function tablaDeCalor({ filas, columnas, valores, esquina = '', total = true, formato = String, alTocar, ...o }) {
  const max = Math.max(1, ...valores.flat());
  const paso = (v) => (v ? Math.max(1, Math.ceil((v / max) * 5)) : 0);
  const fig = crea('figure.v-grafica.v-calor', { clase: o.clase },
    crea('figcaption.v-graf-cab', null, crea('div', null, crea('h2', null, o.titulo), o.sub && crea('p', null, o.sub)), o.lado),
    crea('table', { 'aria-label': o.dice || o.titulo },
      crea('thead', null, crea('tr', null, crea('th', { scope: 'col' }, esquina), columnas.map((c) => crea('th', { scope: 'col' }, c)), total && crea('th', { scope: 'col' }, 'Total'))),
      crea('tbody', null, filas.map((f, i) => crea('tr', null, crea('th', { scope: 'row' }, f),
        valores[i].map((v, j) => crea('td', null, crea(alTocar && v ? 'button' : 'span', { datos: { paso: paso(v) }, type: alTocar && v ? 'button' : null, onclick: alTocar && v ? () => alTocar(i, j) : null, 'aria-label': `${f}, ${columnas[j]}: ${formato(v)}` }, formato(v)))),
        total && crea('td.suma', null, formato(valores[i].reduce((s, v) => s + v, 0))))))));
  return fig;
}

/* ================================================================== 8. escenarios: base, pesimista y optimista
   periodos: ['Hoy', 'Año 1', …]. series: [{ id, nombre, valores, tono, principal, punteada }]. La franja va de la más baja a la más alta.
   Sirve también para lo prometido contra lo real: una serie con valores más corta se queda donde termina. */
export function escenarios({ periodos, series, franja = true, formato = corto, alto: H = 0, ...o }) {
  const dice = o.dice || `${o.titulo}. ${series.map((q) => `${q.nombre}: ${q.valores.map((v, i) => `${periodos[i]} ${formato(v)}`).join(', ')}`).join('; ')}`;
  return figura({ ...o, dice, clase: `v-escenarios ${o.clase || ''}` }, (W) => {
    const movil = W < 480, alto = H || (movil ? 236 : 268), der = Math.max(...series.flatMap((q) => [mide(q.nombre, 12.5, 600), mide(formato(q.valores.at(-1)), 12.5)])) + 16, arriba = 12, abajo = 26;
    const todos = series.flatMap((q) => q.valores), lo = Math.min(0, ...todos), hi = Math.max(0, ...todos), aire = (hi - lo) * 0.04, a = lo - aire, z = hi + aire;
    const izq = 4, X = (i) => izq + (i / (periodos.length - 1)) * (W - der - izq), Y = (v) => arriba + (alto - arriba - abajo) * (1 - (v - a) / (z - a));
    let g = ''; const paso = pasoRedondo(z - a, movil ? 3 : 4);
    for (let v = Math.ceil(a / paso) * paso; v <= z; v += paso) { const cero = Math.abs(v) < paso / 100; g += `<line x1="0" x2="${n(W - der)}" y1="${n(Y(v))}" y2="${n(Y(v))}" stroke="${cero ? '#8CA5C1' : 'var(--raya)'}"/>${tx(0, Y(v) - 5, cero ? '$0' : formato(v), { tam: 11.5, color: 'var(--ter)' })}`; }
    if (franja && series.length > 1) {
      const m = Math.min(...series.map((q) => q.valores.length)), i = [...Array(m).keys()];
      g += `<path d="M${i.map((k) => `${n(X(k))} ${n(Y(Math.max(...series.map((q) => q.valores[k]))))}`).join('L')}L${i.reverse().map((k) => `${n(X(k))} ${n(Y(Math.min(...series.map((q) => q.valores[k]))))}`).join('L')}Z" fill="var(--azul)" opacity=".08"/>`;
    }
    periodos.forEach((t, i) => { const w = mide(t, 12) / 2; g += tx(Math.max(w, X(i)), alto - 5, t, { ancla: 'middle', color: 'var(--ter)' }); });
    const orden = [...series].sort((q, r) => !!q.principal - !!r.principal);
    orden.forEach((q) => { const c = color(q.tono, q.principal ? 'azul' : 'claro'); g += `<path d="M${q.valores.map((v, i) => `${n(X(i))} ${n(Y(v))}`).join('L')}" fill="none" stroke="${c}" stroke-width="${q.principal ? 2.8 : 2}" stroke-linecap="round" stroke-linejoin="round"${q.punteada ? ' stroke-dasharray="2 6"' : ''}/>`; });
    // rótulos al final de cada línea; si se juntan, se separan y una rayita los une con su punto
    const fin = series.map((q) => ({ q, x: X(q.valores.length - 1), y: Y(q.valores.at(-1)) })).sort((r, s) => r.y - s.y); let ultimo = -99;
    fin.forEach((f) => { f.t = Math.max(f.y, ultimo + 34); ultimo = f.t; });
    for (let k = fin.length - 1, tope = alto - abajo - 6; k >= 0; k--) { fin[k].t = Math.min(fin[k].t, tope); tope = fin[k].t - 34; }
    fin.forEach(({ q, x, y, t }) => {
      const c = color(q.tono, q.principal ? 'azul' : 'claro'), xt = W - der + 12;
      if (Math.abs(t - y) > 3 || xt - x > 16) g += `<line x1="${n(x + 6)}" y1="${n(y)}" x2="${n(xt - 3)}" y2="${n(t)}" stroke="#A9BBD0"/>`;
      g += `<circle cx="${n(x)}" cy="${n(y)}" r="6.5" fill="#fff"/><circle cx="${n(x)}" cy="${n(y)}" r="4.5" fill="${c}"/>`;
      g += tx(xt, t - 2, q.nombre, { tam: 12.5, peso: 600, color: 'var(--tinta)' }) + tx(xt, t + 13, formato(q.valores.at(-1)), { tam: 12.5, color: LETRA[q.valores.at(-1) < 0 ? 'mal' : 'gris'] });
    });
    periodos.forEach((t, i) => { const w = (W - der) / (periodos.length - 1), pista = `${t}|${series.filter((q) => q.valores[i] != null).map((q) => `${q.nombre}::${formato(q.valores[i])}`).join('|')}`; g += `<g class="v-periodo" data-globo="${esc(pista)}"><rect x="${n(Math.max(0, X(i) - w / 2))}" y="0" width="${n(i ? w : w / 2)}" height="${alto}" fill="transparent"/><line x1="${n(X(i))}" x2="${n(X(i))}" y1="${arriba}" y2="${alto - abajo}" stroke="var(--azul)" stroke-dasharray="none"/></g>`; });
    return { alto, svg: g };
  });
}

/* ================================================================== 9. proyectos lado a lado
   proyectos: [{ id, nombre, corto, marca, tono, elegido }]. medidas: [{ nombre, nota, valores: [...], formato, barra, mejor }].
   Una columna por proyecto y un renglón por medida. mejor: 'alto' o 'bajo' pone en negritas al que gana. barra: false deja solo la cifra. */
export function comparacion({ proyectos, medidas, alTocar, ...o }) {
  const c = proyectos.length;
  const celda = (m, v, i) => {
    const fm = m.formato || corto, max = Math.max(...m.valores.map((x) => Math.abs(x || 0))) || 1, validos = m.valores.filter((x) => x != null), gana = m.mejor && v != null && v === (m.mejor === 'alto' ? Math.max(...validos) : Math.min(...validos));
    const w = v == null ? 0 : Math.max(2, (Math.abs(v) / max) * 100);
    return crea('div.v-comp-celda', { role: 'cell', datos: { gana, elegido: proyectos[i].elegido, tono: v < 0 ? 'mal' : null } }, crea('span', null, v == null ? (m.sinDato || 'No regresa') : fm(v)),
      m.barra !== false && crea('i.v-barrita', { 'aria-hidden': 'true', estilo: { '--w': `${n(w)}%`, '--c': v < 0 ? 'var(--g-rojo)' : proyectos[i].elegido === false ? 'var(--g-claro)' : 'var(--azul)' } }));
  };
  return crea('figure.v-grafica.v-comparacion', { clase: o.clase },
    crea('figcaption.v-graf-cab', null, crea('div', null, crea('h2', null, o.titulo), o.sub && crea('p', null, o.sub)), o.lado),
    crea('div.v-comp', { role: 'table', 'aria-label': o.dice || o.titulo, estilo: { '--n': c } },
      crea('div.v-comp-fila.cabeza', { role: 'row' }, crea('span.v-comp-nombre', { role: 'columnheader' }, crea('span.v-lector', null, 'Medida')),
        proyectos.map((p) => crea('div.v-comp-proy', { role: 'columnheader', datos: { elegido: p.elegido } },
          crea(alTocar ? 'button' : 'b', alTocar ? { type: 'button', onclick: () => alTocar(p) } : null, crea('span.v-solo-compu', null, p.nombre), crea('span.v-solo-celular', null, p.corto || p.nombre)), p.marca && crea('small', { datos: { tono: p.tono } }, p.marca)))),
      medidas.map((m) => crea('div.v-comp-fila', { role: 'row' }, crea('span.v-comp-nombre', { role: 'rowheader' }, m.nombre, m.nota && crea('small', null, m.nota)), m.valores.map((v, i) => celda(m, v, i))))));
}

/* ================================================================== 10. lo demás */
/** Los porcentajes de un todo, que suman 100: se redondean hacia abajo y los puntos que faltan van a los que perdieron más. Lo que no llega a 1% dice «<1%», y entonces lo demás suma hasta 99. */
export function porcentajes(valores) {
  const t = valores.reduce((s, v) => s + v, 0) || 1, p = valores.map((v) => (v / t) * 100), chico = p.map((v) => v > 0 && v < 1), r = p.map((v, i) => (chico[i] ? 0 : Math.floor(v + 1e-9)));
  const suman = Math.round(p.reduce((s, v, i) => s + (chico[i] ? 0 : v), 0)), faltan = (chico.includes(true) ? Math.min(99, suman) : suman) - r.reduce((s, v) => s + v, 0);
  p.map((v, i) => [v - r[i], i]).filter(([, i]) => !chico[i]).sort((a, b) => b[0] - a[0]).slice(0, Math.max(0, faltan)).forEach(([, i]) => { r[i] += 1; });
  return r.map((v, i) => (chico[i] ? '<1%' : `${v}%`));
}
/** Un todo partido en pedazos, como la cartera por antigüedad. partes: [{ nombre, valor, tono }]. */
export function partes({ partes: l, formato = corto, ...o }) {
  const t = l.reduce((s, x) => s + x.valor, 0) || 1, por = porcentajes(l.map((x) => x.valor)), pc = new Map(l.map((x, i) => [x, por[i]]));
  const dice = o.dice || `${o.titulo}. ${l.map((x) => `${x.nombre}: ${formato(x.valor)}, ${pc.get(x)}`).join('; ')}`;
  const fig = figura({ ...o, dice, clase: `v-partes ${o.clase || ''}` }, (W) => {
    const vivas = l.filter((x) => x.valor > 0), hueco = 2, util = W - hueco * (vivas.length - 1); let x = 0;
    // a los pedazos muy chicos se les da un mínimo de 5 px, que se quita a los demás en proporción
    const crudo = vivas.map((q) => Math.max(5, (q.valor / t) * util)), sobra = crudo.reduce((s, v) => s + v, 0) - util, grandes = crudo.filter((v) => v > 5).reduce((s, v) => s + v, 0);
    const g = vivas.map((q, i) => { const w = crudo[i] > 5 ? crudo[i] - (crudo[i] / grandes) * sobra : 5, d = `<path data-globo="${esc(`${q.nombre}|${formato(q.valor)}|${pc.get(q)} del total`)}" d="${i === 0 ? barra(x, 0, w, 14, 7, 'izq') : i === vivas.length - 1 ? barra(x, 0, w, 14, 7, 'der') : `M${n(x)} 0h${n(w)}v14h${n(-w)}Z`}" fill="${color(q.tono)}"/>`; x += w + hueco; return d; }).join('');
    return { alto: 14, svg: g };
  });
  fig.append(crea('ul.v-partes-lista', null, l.map((x) => crea('li', null, crea('i', { estilo: { '--c': color(x.tono) } }), crea('span', null, x.nombre), crea('b', null, formato(x.valor)), crea('em', null, pc.get(x))))));
  return fig;
}

/** Dónde cae un precio entre el costo y la lista. marcas: [{ nombre, valor, tono }]; minimo pinta de rojo lo que queda debajo.
    Sirve también para «hasta dónde aguanta» un supuesto. */
export function recta({ desde, hasta, minimo, marcas, formato = pesos, ...o }) {
  const dice = o.dice || `${o.titulo}. ${marcas.map((m) => `${m.nombre}: ${formato(m.valor)}`).join('; ')}`;
  return figura({ ...o, dice, clase: `v-recta ${o.clase || ''}` }, (W) => {
    const X = (v) => 6 + ((v - desde) / (hasta - desde)) * (W - 12), y = 52, l = [...marcas].sort((a, z) => a.valor - z.valor);
    let g = `<rect x="0" y="${y - 5}" width="${W}" height="10" rx="5" fill="#DCE7F3"/>`;
    if (minimo != null) g += `<path d="${barra(0, y - 5, X(minimo), 10, 5, 'izq')}" fill="var(--g-rojo-claro)"/>`;
    // los rótulos se alternan arriba y abajo y no se enciman
    const fila = { a: -99, z: -99 }; let alto = 64;
    l.forEach((m, i) => {
      const w = Math.max(mide(m.nombre, 12.5), mide(formato(m.valor), 13.5, 600)), x = X(m.valor), cx = Math.min(W - w / 2, Math.max(w / 2, x));
      const donde = m.lado || (cx - w / 2 > fila.a + 8 ? 'a' : 'z'), arr = donde === 'a' || donde === 'arriba'; fila[arr ? 'a' : 'z'] = cx + w / 2; if (!arr) alto = 104;
      g += `<line x1="${n(x)}" x2="${n(x)}" y1="${arr ? y - 13 : y + 5}" y2="${arr ? y - 5 : y + 13}" stroke="${m.valor === minimo ? 'var(--tinta)' : '#A9BBD0'}" stroke-width="1.5"/>`;
      g += m.valor === minimo ? `<rect x="${n(x - 2.75)}" y="${y - 10}" width="5.5" height="20" rx="2.75" fill="#fff"/><rect x="${n(x - 1.3)}" y="${y - 9}" width="2.6" height="18" rx="1.3" fill="var(--tinta)"/>` : `<circle cx="${n(x)}" cy="${y}" r="8.5" fill="#fff"/><circle cx="${n(x)}" cy="${y}" r="6.5" fill="${color(m.tono, 'azul')}"/>`;
      g += tx(cx, arr ? 14 : y + 28, m.nombre, { tam: 12.5, ancla: 'middle' }) + tx(cx, arr ? 31 : y + 45, formato(m.valor), { tam: 13.5, peso: 600, ancla: 'middle', color: LETRA[m.tono] && m.tono !== 'azul' ? LETRA[m.tono] : 'var(--tinta)' });
    });
    return { alto, svg: g };
  });
}
/** La recta en miniatura para un renglón: el mínimo es la rayita y el punto es lo que piden. dice: lo que oye quien usa lector de pantalla. De entrada, «Pide $28 y el
    mínimo es $25»; si el precio ya se autorizó o ya se vendió, dilo así: { dice: 'Se vendió a $28 y el mínimo es $25.' }. */
export function microPrecio({ costo, minimo, pedido, lista }, { ancho = 84, alto = 22, dice = `Pide ${pesos(pedido)} y el mínimo es ${pesos(minimo)}.` } = {}) {
  const X = (v) => 6 + Math.max(0, Math.min(1, (v - costo) / (lista - costo))) * (ancho - 12), y = alto / 2, mal = pedido < minimo;
  return svgSuelto(ancho, alto, `<rect x="0" y="${y - 3}" width="${ancho}" height="6" rx="3" fill="#DCE7F3"/><path d="${barra(0, y - 3, X(minimo), 6, 3, 'izq')}" fill="var(--g-rojo-claro)"/><rect x="${n(X(minimo) - 1)}" y="${y - 8}" width="2" height="16" rx="1" fill="var(--tinta)"/><circle cx="${n(X(pedido))}" cy="${y}" r="7" fill="#fff"/><circle cx="${n(X(pedido))}" cy="${y}" r="5" fill="${mal ? 'var(--g-rojo)' : 'var(--azul)'}"/>`, dice);
}
/** Una línea chiquita con su último punto. */
export function chispa(valores, { ancho = 72, alto = 24, tono = 'azul' } = {}) {
  const a = Math.min(...valores), z = Math.max(...valores), X = (i) => 3 + (i / (valores.length - 1)) * (ancho - 8), Y = (v) => alto - 5 - ((v - a) / (z - a || 1)) * (alto - 10), d = valores.map((v, i) => `${i ? 'L' : 'M'}${n(X(i))} ${n(Y(v))}`).join('');
  return svgSuelto(ancho, alto, `<path d="${d}" fill="none" stroke="${color(tono)}" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/><circle cx="${n(X(valores.length - 1))}" cy="${n(Y(valores.at(-1)))}" r="3.8" fill="${color(tono)}" stroke="#fff" stroke-width="1.5"/>`);
}
/** Barritas de compra por mes, para el renglón de una alerta. Los meses en cero se ven como un hueco. */
export function microMeses(valores, { ancho = 76, alto = 26, ultimos = 0 } = {}) {
  const max = Math.max(...valores) || 1, paso = ancho / valores.length;
  return svgSuelto(ancho, alto, valores.map((v, i) => { const h = v > 0 ? Math.max(2, (v / max) * (alto - 2)) : 0, x = i * paso + 1; return h ? `<path d="${barra(x, alto - 1 - h, paso - 2, h, 1.5, 'arriba')}" fill="${i >= valores.length - ultimos ? 'var(--g-naranja)' : 'var(--g-claro)'}"/>` : `<rect x="${n(x)}" y="${alto - 2.5}" width="${n(paso - 2)}" height="1.5" fill="var(--g-rojo)"/>`; }).join('') + `<line x1="0" x2="${ancho}" y1="${alto - 0.5}" y2="${alto - 0.5}" stroke="var(--g-eje)"/>`, valores.length === 1 ? 'Compras del último mes' : `Compras de los últimos ${valores.length} meses`);
}

function svgSuelto(w, h, dentro, dice = '') {
  const t = document.createElement('template');
  t.innerHTML = `<svg class="v-micro" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" ${dice ? `role="img" aria-label="${esc(dice)}"` : 'aria-hidden="true"'}>${dentro}</svg>`;
  return t.content.firstChild;
}
