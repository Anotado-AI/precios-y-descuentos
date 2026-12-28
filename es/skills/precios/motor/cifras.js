// Copia de la app «Precios y descuentos» de Anotado, igual a la que ya está probada. No se edita: si la persona quiere otra regla,
// lee «Si quiere otra regla» en REGLAS.md. Las pruebas están en ../pruebas/.
//
// Revisa que cada cifra de un texto haya salido de las cuentas. Sirve cuando la app, o la IA, redacta algo con cifras.

import { ErrorDeApp, sinAcentos, partesDe, existeFecha } from './comun.js';

// ---------- Las cifras de un texto ----------

const UNIDADES = { cero: 0, un: 1, uno: 1, una: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10, once: 11, doce: 12, trece: 13, catorce: 14, quince: 15, dieciseis: 16, diecisiete: 17, dieciocho: 18, diecinueve: 19, veinte: 20, veintiun: 21, veintiuno: 21, veintiuna: 21, veintidos: 22, veintitres: 23, veinticuatro: 24, veinticinco: 25, veintiseis: 26, veintisiete: 27, veintiocho: 28, veintinueve: 29, treinta: 30, cuarenta: 40, cincuenta: 50, sesenta: 60, setenta: 70, ochenta: 80, noventa: 90, cien: 100, ciento: 100, doscientos: 200, doscientas: 200, trescientos: 300, trescientas: 300, cuatrocientos: 400, cuatrocientas: 400, quinientos: 500, quinientas: 500, seiscientos: 600, seiscientas: 600, setecientos: 700, setecientas: 700, ochocientos: 800, ochocientas: 800, novecientos: 900, novecientas: 900 };
// «Treintaicinco», todo junto, también es un número
for (const [d, n] of Object.entries(UNIDADES).filter(([, x]) => x >= 30 && x <= 90)) for (const [u, m] of Object.entries(UNIDADES).filter(([, x]) => x >= 1 && x <= 9)) { UNIDADES[`${d}i${u}`] = n + m; UNIDADES[`${d}y${u}`] = n + m; }
const FRACCIONES = { '½': 0.5, '¼': 0.25, '¾': 0.75 };
const RELATIVAS = { mitad: 0.5, doble: 2, triple: 3, tercio: 1 / 3, segunda: 2, segundo: 2, tercera: 3, tercer: 3, tercero: 3, cuarta: 4, cuarto: 4, quinta: 5, quinto: 5, sexta: 6, sexto: 6, septima: 7, septimo: 7, octava: 8, octavo: 8, novena: 9, noveno: 9, decima: 10, decimo: 10 };
const MESES = { ene: 1, feb: 2, mar: 3, abr: 4, may: 5, jun: 6, jul: 7, ago: 8, sep: 9, oct: 10, nov: 11, dic: 12 };
const MES = '(?:enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|octubre|noviembre|diciembre|ene|feb|mar|abr|may|jun|jul|ago|sept|sep|oct|nov|dic)(?![a-z])\\.?';
const DIA = '(?:lunes|martes|miercoles|jueves|viernes|sabado|domingo|lun|mar|mie|jue|vie|sab|dom)(?![a-z])\\.?';
const NUM = '(?:\\d{1,3}(?:,\\d{3})+(?![\\d])|\\d+)(?:\\.\\d+)?';
const POR = '(?: ?(millones|millon|mdp|mil|k|m)(?![a-z]))?';
const FACTOR = { millones: 1e6, millon: 1e6, mdp: 1e6, m: 1e6, mil: 1e3, k: 1e3 };
const mesDe = (t) => MESES[t.slice(0, 3)];
const parte = (t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// Saca todas las cifras de un texto: con número o con letra, pesos, porcentajes, días y fechas.
// Cada una trae cómo venía escrita, su tipo, su valor y hasta dónde está redondeada. `literales` son claves que se dan por buenas.
export function cifrasDe(texto, literales = []) {
  const original = String(texto).replace(/[\u00a0\u2000-\u200a\u202f]/g, ' ');
  // Sin acentos pero del mismo largo, para poder señalar lo que venía escrito
  let t = Array.from(original.split(''), (c) => { const s = sinAcentos(/\p{Nd}/u.test(c) ? c.normalize('NFKC') : c); return s.length === 1 ? s : ' '; }).join('');
  const halladas = [];
  const busca = (patron, arma) => {
    t = t.replace(new RegExp(patron, 'g'), (todo, ...r) => {
      const indice = r.findIndex((x) => typeof x === 'number'), donde = r[indice], cifras = arma(r.slice(0, indice), todo);
      if (!cifras) return todo;
      [cifras].flat().forEach((c) => halladas.push({ texto: original.slice(donde, donde + todo.length).trim(), donde, ...c }));
      return ' '.repeat(todo.length - 1) + '|';                                // tapa lo ya leído sin juntar lo que queda a los lados
    });
  };
  const valor = (n, por) => {
    const f = FACTOR[por] ?? 1, decimales = (n.split('.')[1] ?? '').length, v = Number(n.replaceAll(',', '')) * f, medio = 0.5 * 10 ** -decimales * f;
    return { valor: v, margen: f > 1 ? Math.min(medio, v * 0.05) : medio };   // «$1 millón» es un redondeo de $1,020,000, no de $600,000
  };
  const fecha = (d, m, a) => ({ tipo: 'fecha', valor: { d: +d, m, a: a ? (a.length === 2 ? 2000 + +a : +a) : null } });

  for (const l of literales.map((x) => sinAcentos(x).trim()).filter(Boolean).sort((a, b) => b.length - a.length)) busca(`(?<![a-z\\d]|\\d[.,])${parte(l)}(?![a-z\\d]|[.,]\\d)`, () => []);
  let n = 0;                                                                   // la numeración de una lista: 1. 2. 3.
  t = t.replace(/^([ \t]*)(\d{1,2})([.)])(?= )/gm, (todo, a, num) => (+num === n + 1 || +num === 1 ? (n = +num, ' '.repeat(todo.length)) : todo));

  const pocas = Object.keys(UNIDADES).filter((k) => UNIDADES[k] >= 1 && UNIDADES[k] < 100).join('|');
  busca(`(?<![a-z\\d])(?<!por )(?:(media|\\d{1,2}|${pocas}) )?docenas?(?![a-z])`, ([c]) => ({ tipo: 'numero', valor: 12 * (!c ? 1 : c === 'media' ? 0.5 : UNIDADES[c] ?? +c), margen: 1e-6 }));
  busca('(?<!\\d)(\\d{4})-(\\d{2})-(\\d{2})(?!\\d)', ([a, m, d]) => fecha(d, +m, a));
  busca('(?<![\\d/])(\\d{1,2})[/-](\\d{1,2})[/-](\\d{4}|\\d{2})(?![\\d/])', ([d, m, a]) => (+m <= 12 ? fecha(d, +m, a) : null));
  busca('(?<![\\d/.,])(\\d{1,2})/(\\d{1,2})(?![\\d/])', ([d, m]) => (+m <= 12 ? fecha(d, +m) : null));
  busca(`(?<![\\d.,$])(\\d{1,2}) (?:al|a|y|o) (?:el )?(\\d{1,2}) (?:de )?(${MES})(?: (?:del? )?(\\d{4}))?`, ([d1, d2, m, a]) => [fecha(d1, mesDe(m), a), fecha(d2, mesDe(m), a)]);
  busca(`(?<![\\d.,$])(\\d{1,2})[o°]? ?(?:de )?(${MES})(?:,? (?:del? )?(\\d{4}))?`, ([d, m, a]) => fecha(d, mesDe(m), a));
  busca(`(?<![a-z])(${DIA}),? (\\d{1,2})(?![\\d:%]|[.,]\\d| ?(?:%|por ciento|mil|millon|dias|facturas|pesos))`, ([, d]) => ({ tipo: 'fecha', valor: { d: +d, m: null, a: null } }));
  busca(`(?:mxn|mx|us)? ?\\$ ?(${NUM})${POR}`, ([x, por]) => ({ tipo: 'pesos', ...valor(x, por) }));
  busca(`(?<![\\d.,])(${NUM})${POR}(?: de)? pesos`, ([x, por]) => ({ tipo: 'pesos', ...valor(x, por) }));
  busca(`(?<![\\d.,])(${NUM}) ?(?:%|por ciento|puntos)`, ([x]) => ({ tipo: 'porcentaje', ...valor(x) }));
  busca(`(?<![\\d.,])(${NUM}) (?:a|y|o) (${NUM}) dias?(?![a-z])`, ([x, y]) => [{ tipo: 'dias', ...valor(x) }, { tipo: 'dias', ...valor(y) }]);
  busca(`(?<![\\d.,])(${NUM}) dias?(?![a-z])`, ([x]) => ({ tipo: 'dias', ...valor(x) }));
  busca(`(${NUM})${POR}`, ([x, por]) => ({ tipo: 'numero', ...valor(x, por) }));

  busca('(?<![a-z])un par de(?![a-z])', () => ({ tipo: 'numero', valor: 2, margen: 1e-6 }));
  busca('[½¼¾]', (_, todo) => ({ tipo: 'numero', valor: FRACCIONES[todo], margen: 1e-6 }));
  // Con letra. «Un» y «una» solos son artículos, y «por ciento» no es cien
  const palabras = [...Object.keys(UNIDADES), 'mil', 'millon', 'millones'].sort((a, b) => b.length - a.length).join('|');
  busca(`(?<![a-z])(?<!por )(?:medio millon|(?:${palabras})(?:(?: y)? (?:${palabras}))*(?: y medi[oa])?)(?![a-z])(?! gracias)(?:( de pesos| pesos)|( por ciento)|( dias?))?`, ([pesos, ciento, dias], todo) => {
    const p = todo.trim().replace(/ (de pesos|pesos|por ciento|dias?)$/, '').split(' ').filter((x) => x !== 'y');
    let total = 0, grupo = 0, millones = 0;
    if (p.join(' ') === 'medio millon') total = 5e5;
    else {
      const medio = /^medi[oa]$/.test(p[p.length - 1]);
      if (medio) p.pop();
      let escala = 1;
      for (const x of p) {
        if (x === 'mil') { total += (grupo || 1) * 1e3; grupo = 0; escala = 1e3; } else if (x.startsWith('millon')) { millones += (total + grupo || 1) * 1e6; total = 0; grupo = 0; escala = 1e6; } else grupo += UNIDADES[x];
      }
      total += millones + grupo + (medio ? 0.5 * escala : 0);
      if (total === 1 && !medio && !pesos && !ciento && !dias) return null;
    }
    return { tipo: pesos ? 'pesos' : ciento ? 'porcentaje' : dias ? 'dias' : 'numero', valor: total, margen: 1e-6 };
  });
  busca(`(?<![a-z])(en segundo (?:lugar|termino)|${Object.keys(RELATIVAS).join('|')})s?(?![a-z])`, ([p]) => (p in RELATIVAS ? { tipo: 'numero', valor: RELATIVAS[p], margen: 1e-6 } : []));
  return halladas.sort((a, b) => a.donde - b.donde).map(({ donde, ...c }) => c);
}

const CLAVES = ['pesos', 'porcentaje', 'dias', 'numero', 'fecha', 'texto'];

// Revisa que cada cifra del texto sea una de las calculadas. `calculadas` es una lista donde cada elemento es:
//   412000                        un número, sirva para lo que sirva
//   { pesos: 412000 }             o { dias }, { numero }, { porcentaje: 0.12 } (fracción), { fecha } (Date o «2026-12-22»)
//   'F-57788'                     algo que se vale tal cual: un folio, una medida o un nombre con número, como «Tres Aldabas»
//   { texto: queja.texto }        se valen las cifras que ya vienen en ese otro texto, el que escribió el cliente
// El tipo importa: con { dias: 45 }, «45 días» vale y «45 facturas» no.
// Una cifra redondeada vale: $38.4 millones es 38,440,851.69. El signo no se compara: «se pierden $264,000» es -264,000.
// Devuelve { ok, ajenas }, con las cifras que no salieron de las cuentas, como venían escritas.
export function revisaCifras(texto, calculadas = []) {
  const permitidas = [], literales = [];
  for (const c of calculadas.flat()) {
    if (typeof c === 'number') permitidas.push({ tipo: null, valor: c });
    else if (typeof c === 'string') literales.push(c);
    else if (c && typeof c === 'object' && Object.keys(c).length === 1 && CLAVES.includes(Object.keys(c)[0])) {
      const [[tipo, v]] = Object.entries(c);
      for (const x of [v].flat()) {
        if (tipo === 'texto') permitidas.push(...cifrasDe(x).map((y) => ({ ...y, escrita: true, ...(y.tipo === 'porcentaje' && { valor: y.valor / 100 }) })));
        else permitidas.push({ tipo, valor: tipo === 'fecha' ? partesDe(x) : x });
      }
    } else throw new ErrorDeApp('dato_invalido', `No entiendo la cifra ${JSON.stringify(c)}. Va un número, un texto o un objeto con una sola clave: ${CLAVES.join(', ')}.`);
  }
  const cerca = (a, b, margen) => Math.abs(Math.abs(a) - Math.abs(b)) <= margen * (1 + 1e-9) + 1e-9;
  const vale = (h) => permitidas.some((p) => {
    if (h.tipo === 'fecha') return p.tipo === 'fecha' && p.valor.d === h.valor.d && (h.valor.m === null || p.valor.m === null || p.valor.m === h.valor.m) && (h.valor.a === null || p.valor.a === null || p.valor.a === h.valor.a);
    if (p.tipo === 'fecha') return h.tipo === 'numero' && p.valor.a === h.valor;                                   // «en 2027»
    if (h.tipo === 'porcentaje') {
      if (p.tipo === 'porcentaje') return cerca(p.valor * 100, h.valor, h.margen);
      return p.tipo === null && (cerca(p.valor, h.valor, h.margen) || (Math.abs(p.valor) < 1 && cerca(p.valor * 100, h.valor, h.margen)));
    }
    if (h.tipo === 'numero') return (p.tipo === null || p.tipo === 'numero' || (p.tipo === 'pesos' && Math.abs(h.valor) >= 1000)) && cerca(p.valor, h.valor, h.margen);
    const sinSigno = h.tipo === 'pesos' && p.tipo === 'numero' && p.escrita && Math.abs(h.valor) >= 1000;          // las notas dicen «10 millones»
    return (p.tipo === null || p.tipo === h.tipo || sinSigno || (h.tipo === 'dias' && p.tipo === 'numero')) && cerca(p.valor, h.valor, h.margen);
  });
  const ajenas = cifrasDe(texto, literales).filter((h) => !vale(h)).map((h) => h.texto);
  return { ok: ajenas.length === 0, ajenas };
}
