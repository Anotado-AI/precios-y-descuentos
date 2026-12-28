#!/usr/bin/env node
// Hace empresa.json: una empresa inventada, para ver la app antes de meter datos. Siempre sale lo mismo.
//
//   node precios/ejemplo/hace_ejemplo.mjs        vuelve a escribir precios/ejemplo/empresa.json
//
// Blancos La Cobija Despierta vende sábanas, toallas y manteles a hoteles y restaurantes. La empresa, sus clientes y sus vendedores no existen.
// Son 18 meses de ventas, de junio de 2025 a noviembre de 2026, y los tres años de antes con las piezas y la lista de cada producto.
// `hoy` detiene la fecha en el 8 de diciembre de 2026. Solo va en el ejemplo: con los datos de una persona, la app creería que no pasa el tiempo.
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const HOY = '2026-12-08', M = (t) => { const [a, m] = t.split('-').map(Number); return a * 12 + m - 1; }, PRIMERO = M('2025-06'), ULTIMO = M('2026-11'), MESES = ULTIMO - PRIMERO + 1, ANTES = 36;
const dos = (n) => String(n).padStart(2, '0'), mes = (m) => `${Math.floor(m / 12)}-${dos((m % 12) + 1)}`, fecha = (m, d = 1) => `${mes(m)}-${dos(d)}`, cent = (x) => Math.round(x * 100) / 100, deLista = (x) => (x < 100 ? Math.round(x * 10) / 10 : Math.round(x * 2) / 2);
const azar = (semilla) => { let a = semilla >>> 0; const r = () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; r.normal = () => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r()); return r; };

// ------------------------------------------------------------------ lo que vende
const LINEAS = [{ id: 'CAMA', nombre: 'Cama', margen_minimo_pct: 20 }, { id: 'BANO', nombre: 'Baño', margen_minimo_pct: 18 }, { id: 'MESA', nombre: 'Mesa', margen_minimo_pct: 24 }];
// mueve: la elasticidad con la que se hizo cada familia. La app la encuentra sin conocerla. Las almohadas siempre subieron parejo y no hay cómo medirlas
const FAMILIAS = [{ id: 'SAB', nombre: 'Sábanas', linea: 'CAMA', mueve: -1.5 }, { id: 'ALM', nombre: 'Almohadas y protectores', linea: 'CAMA', mueve: -1.8, pareja: true }, { id: 'COB', nombre: 'Cobertores', linea: 'CAMA', mueve: -1.2 }, { id: 'TOA', nombre: 'Toallas', linea: 'BANO', mueve: -3.2 }, { id: 'BAT', nombre: 'Batas y tapetes', linea: 'BANO', mueve: -0.9 }, { id: 'MAN', nombre: 'Mantelería', linea: 'MESA', mueve: -2.1 }];
const DE = { SB: 'SAB', AL: 'ALM', CB: 'COB', TO: 'TOA', BT: 'BAT', MN: 'MAN' };
// [clave, nombre, lista de junio de 2025, qué parte de la lista cuesta, qué tanto se vende, unidad]. La toalla facial se vende casi al costo
const PRODUCTOS = [
  ['SB01', 'Sábana individual 180 hilos', 158, 0.64, 1.3], ['SB02', 'Sábana matrimonial 180 hilos', 194, 0.63, 1.6], ['SB03', 'Sábana queen 200 hilos', 248, 0.62, 1.2], ['SB04', 'Sábana king 200 hilos', 302, 0.62, 1.1], ['SB05', 'Funda de almohada estándar', 39.5, 0.65, 3.6], ['SB06', 'Funda de almohada king', 51, 0.64, 2.4], ['SB07', 'Sábana king 300 hilos', 415, 0.59, 0.5],
  ['AL01', 'Almohada estándar de fibra', 93, 0.64, 1.6], ['AL02', 'Almohada king de fibra', 129, 0.63, 1.2], ['AL03', 'Almohada de microgel', 204, 0.6, 0.7], ['AL04', 'Protector de almohada', 45.5, 0.65, 2], ['AL05', 'Protector de colchón matrimonial', 234, 0.64, 0.7], ['AL06', 'Protector de colchón king', 302, 0.64, 0.5],
  ['CB01', 'Cobertor ligero individual', 221, 0.63, 0.8], ['CB02', 'Cobertor ligero matrimonial', 274, 0.62, 0.8], ['CB03', 'Cobertor térmico queen', 392, 0.62, 0.5], ['CB04', 'Edredón queen', 566, 0.6, 0.35], ['CB05', 'Edredón king', 650, 0.6, 0.35], ['CB06', 'Pie de cama', 177, 0.59, 0.7],
  ['TO01', 'Toalla facial', 21, 0.89, 6], ['TO02', 'Toalla de manos', 43.5, 0.66, 3.6], ['TO03', 'Toalla de medio baño', 83.5, 0.66, 2.2], ['TO04', 'Toalla de baño 500 g', 118, 0.66, 2.8], ['TO05', 'Toalla de baño 600 g', 150, 0.64, 1.7], ['TO06', 'Toalla de alberca a rayas', 163, 0.66, 1.2], ['TO07', 'Toalla de alberca lisa', 156, 0.67, 1.1], ['TO08', 'Toalla para gimnasio', 60.5, 0.67, 2],
  ['BT01', 'Bata de nido de abeja', 272, 0.61, 0.6], ['BT02', 'Bata de felpa', 397, 0.6, 0.4], ['BT03', 'Pantuflas cerradas', 24.5, 0.62, 4, 'par'], ['BT04', 'Tapete de baño', 87.5, 0.64, 1.3], ['BT05', 'Tapete antiderrapante', 112, 0.64, 0.8], ['BT06', 'Cortina de baño', 156, 0.65, 0.7],
  ['MN01', 'Servilleta de tela', 22.5, 0.61, 6], ['MN02', 'Mantel cuadrado de 1.5 m', 131, 0.6, 1.2], ['MN03', 'Mantel rectangular de 3 m', 234, 0.59, 0.9], ['MN04', 'Mantel redondo de 2.7 m', 297, 0.59, 0.7], ['MN05', 'Cubremantel', 112, 0.6, 1.1], ['MN06', 'Camino de mesa', 81.5, 0.58, 1], ['MN07', 'Funda para silla', 70.5, 0.62, 1.6],
].map(([id, nombre, lista, parte, sale, unidad = 'pieza']) => { const f = FAMILIAS.find((x) => x.id === DE[id.slice(0, 2)]); return { id, nombre, linea: f.linea, familia: f.id, unidad, lista0: lista, costo0: cent(lista * parte), sale }; });
const deId = new Map(PRODUCTOS.map((p) => [p.id, p]));
// Desde qué mes y cuánto cambió la lista y el costo. Las toallas acaban de subir; a los cobertores les subió el costo y su lista no se ha movido
const SUBE_LISTA = [['2026-02', 4, () => true], ['2026-10', 5, (p) => p.familia === 'TOA']], SUBE_COSTO = [['2026-01', 3.2, () => true], ['2026-08', 3, (p) => p.familia === 'TOA'], ['2026-09', 7.5, (p) => p.familia === 'COB']];
const tramos = (p, x0, sube, redondo) => { let x = x0; return [[PRIMERO, x], ...sube.filter(([, , a]) => a(p)).map(([m, pct]) => { x = redondo(x * (1 + pct / 100)); return [M(m), x]; })]; };
for (const p of PRODUCTOS) { p.listas = tramos(p, p.lista0, SUBE_LISTA, deLista); p.costos = tramos(p, p.costo0, SUBE_COSTO, cent); }
const en = (t, m) => t.findLast(([d]) => d <= m)[1], lista = (id, m) => en(deId.get(id).listas, m);

// ------------------------------------------------------------------ a quién le vende
const VENDEDORES = [['V1', 'Ofelia Dobladillo'], ['V2', 'Baltasar Pespunte'], ['V3', 'Nicandro Ojal'], ['V4', 'Eduviges Bastilla']].map(([id, nombre]) => ({ id, nombre })), QUIEN = 'Leocadia Zurcido';
// [clave, nombre, vendedor, plazo, tamaño, descuento de siempre, qué compra, flete %, bonificación %, a cuántos días paga, vencido, en aclaración]
const CLIENTES = [
  ['101', 'Hotel Nube Cuadrada', 'V1', 45, 4.4, 10, 'SB03 SB04 SB05 TO02 TO04 CB02 CB04', 2.6, 2, 58, 96400], ['102', 'Hotel Nube Cuadrada Costa', 'V1', 45, 2.2, 7, 'SB03 SB05 TO04 TO06 TO07', 3.8, 0, 49], ['103', 'Posada El Caracol Despierto', 'V1', 30, 1.1, 5, 'SB02 SB05 AL01 TO04', 0, 0, 31], ['104', 'Hotel Tres Paraguas Rojos', 'V1', 30, 3.2, 8, 'TO01 TO04 TO06 BT01 BT04 BT06', 3.2, 1.5, 34],
  ['105', 'Mesón de la Luna Torcida', 'V2', 30, 1.7, 6, 'MN01 MN02 MN05 TO02', 0, 0, 29], ['106', 'Spa Piedra que Flota', 'V2', 15, 1.6, 6, 'BT01 BT02 BT03 TO05', 0, 0, 18], ['107', 'Hostal La Tortuga con Prisa', 'V2', 15, 0.8, 21, 'SB01 AL01 AL04', 0, 0, 22], ['108', 'Hotel Siesta de Lagartija', 'V1', 45, 3.8, 10, 'SB02 SB04 SB06 AL02 AL05 TO03 TO05', 2.9, 2, 47],
  ['109', 'Cabañas El Grillo Zurdo', 'V3', 30, 1.3, 5, 'CB01 CB02 CB03 SB01', 5.5, 0, 41, 18350], ['110', 'Hotel Faro sin Mar', 'V3', 45, 3, 8, 'SB02 SB07 CB02 CB05 TO07', 4.1, 1.5, 52], ['111', 'Banquetes La Cuchara Chueca', 'V2', 30, 3.6, 9, 'MN01 MN03 MN04 MN05 MN06 MN07', 1.8, 2, 33], ['112', 'Restaurante El Mantel Volador', 'V2', 15, 1.6, 6, 'MN01 MN02 MN06', 0, 0, 16],
  ['113', 'Lavandería Burbuja Terca', 'V3', 30, 2.6, 19, 'SB01 SB02 SB05 TO01 TO02', 9.4, 4, 64, 41200], ['114', 'Hotel Escalera al Sótano', 'V3', 30, 1.8, 7, 'SB03 AL02 AL04 TO04 TO03', 0, 0, 30], ['115', 'Posada La Llave Perdida', 'V4', 30, 1, 5, 'SB01 SB05 TO03', 0, 0, 36], ['116', 'Club de Playa Cangrejo Formal', 'V4', 45, 3.6, 10, 'TO06 TO07 TO02 BT01 BT03 MN01 MN02', 4.4, 2, 61, 0, 52800],
  ['117', 'Hotel Reloj de Arena Mojada', 'V4', 45, 2.6, 7, 'SB04 SB06 AL03 AL06 CB02 CB04', 3.1, 0, 33], ['118', 'Eventos Globo Cuadrado', 'V2', 15, 2, 8, 'MN02 MN03 MN04 MN07', 0, 0, 15], ['119', 'Hostería El Perico Mudo', 'V4', 30, 1, 5, 'SB02 TO04 BT04', 0, 0, 44, 9800], ['120', 'Hotel Puerta Giratoria Azul', 'V1', 45, 4, 11, 'SB03 SB04 SB06 TO03 BT05 BT06', 2.7, 2, 46],
  ['121', 'Rancho La Vaca Astronauta', 'V3', 15, 0.9, 12, 'CB01 CB06 MN05', 36, 0, 17], ['122', 'Baños Termales Volcán Tibio', 'V4', 30, 2.3, 8, 'TO04 TO08 BT01 BT03 BT05', 3.6, 0, 35], ['123', 'Hotel Bugambilia de Papel', 'V1', 30, 1.8, 6, 'SB03 AL01 AL05 TO05', 0, 0, 28], ['124', 'Restaurante La Sopa Cantora', 'V2', 15, 0.8, 14, 'MN01 MN05 MN06', 0, 0, 14],
  ['125', 'Gimnasio Músculo Dormido', 'V4', 30, 1.6, 7, 'TO08 TO02 TO03', 0, 0, 39], ['126', 'Hotel Hamaca Eléctrica', 'V4', 30, 2.4, 7, 'SB02 AL02 AL04 TO02 TO04 TO06', 3.3, 0, 32], ['127', 'Posada Los Siete Bostezos', 'V3', 30, 1, 5, 'SB01 AL01 AL04', 0, 0, 30], ['128', 'Hotel Sombrero sin Ala', 'V3', 30, 1.7, 6, 'SB04 SB06 TO05 TO01', 0, 0, 34],
  ['129', 'Cabañas Pino Despeinado', 'V3', 30, 1.2, 5, 'CB01 CB03 AL03 CB06', 6.2, 0, 37], ['130', 'Salón Vals de Cuatro Pies', 'V2', 15, 1.6, 6, 'MN03 MN04 MN05 MN07', 0, 0, 20], ['131', 'Hotel Ventana Redonda', 'V1', 45, 2.8, 8, 'SB04 SB07 TO05 TO03 MN02 MN06', 2.8, 1.5, 45], ['132', 'Estancia El Burro Bilingüe', 'V3', 15, 0.8, 4, 'SB02 CB03 CB05', 0, 0, 19],
  ['133', 'Hotel Marea de Lunes', 'V4', 45, 3.2, 9, 'TO06 TO07 TO08 BT02 BT03 BT04 SB01', 3.9, 2, 50], ['134', 'Retiro Silencio a Gritos', 'V4', 30, 0.9, 5, 'BT02 BT05 AL03', 0, 0, 27], ['199', 'Público en general', null, 0, 1.1, 0, 'SB05 TO01 TO04 MN01', 0, 0, 0],
].map(([id, nombre, vendedor, plazo, tam, descuento, compra, flete = 0, bono = 0, paga_a = null, vencido = 0, en_aclaracion = 0]) => ({ id, nombre, vendedor, plazo, tam, descuento, compra: compra.split(' '), flete, bono, paga_a, vencido, en_aclaracion, mostrador: id === '199' }));
const TEMPORADA = [0.9, 0.93, 1.1, 1.02, 0.95, 1.08, 1.06, 0.92, 0.88, 0.96, 1.1, 1.1];         // de enero a diciembre

/** Lo que compró cada cliente de cada producto en cada mes: { q: piezas, d: descuento, q2 y d2: las piezas que se facturaron a otro precio }. */
const r = azar(2612), compras = new Map(), i = (m) => m - PRIMERO, clave = (c, p) => `${c}|${p}`;
for (const c of CLIENTES) for (const id of c.compra) {
  const p = deId.get(id), base = c.tam * p.sale * 52 * (0.65 + 0.7 * r()), suyo = c.mostrador ? 0 : Math.max(0, c.descuento + Math.round(r.normal() * 1.3)), cada = c.mostrador || c.tam > 1.5 ? 1 : 0.8, noLlego = !c.mostrador && r() < 0.2, alza = p.familia === 'TOA' ? 1.05 ** -3.2 : 1;
  compras.set(clave(c.id, id), Array.from({ length: MESES }, (_, n) => { const m = PRIMERO + n; return { q: r() < cada ? Math.max(1, Math.round((base / cada) * TEMPORADA[m % 12] * 1.04 ** (n / 12) * Math.exp(0.13 * r.normal()) * (m >= M('2026-10') ? alza : 1))) : 0, d: suyo + (noLlego && m >= M('2026-02') ? 3 : 0) }; }));
}
const suyas = (c, p) => { const v = compras.get(clave(c, p)); if (!v) throw new Error(`${c} no compra ${p}`); return v; };
/** Lo que compraba al mes en los seis meses de antes, y el descuento que tenía. */
const antes = (c, p, m) => suyas(c, p).slice(Math.max(0, i(m) - 6), i(m)).reduce((s, x) => s + x.q, 0) / Math.min(6, i(m)), tenia = (c, p, m) => suyas(c, p)[i(m) - 1].d;
/** Pone cuánto compra en los meses que siguen, en veces de lo que compraba, y a qué descuento. */
const pon = (c, p, desde, veces, d) => { const a = antes(c, p, desde), v = suyas(c, p); veces.forEach((k, n) => { const x = v[i(desde) + n]; if (x) Object.assign(x, { q: Math.round(a * k), d }); }); };
const aDiez = (x) => Math.max(5, Math.round(x / (x < 60 ? 5 : 10)) * (x < 60 ? 5 : 10)), aMil = (x) => Math.round(x / 1000) * 1000, enPesos = (c, ps, m) => ps.reduce((s, p) => s + antes(c, p, m) * lista(p, m) * (1 - tenia(c, p, m) / 100), 0);

// ------------------------------------------------------------------ los descuentos ya contestados, con lo que de verdad compró cada quien
const solicitudes = [], de = (c) => CLIENTES.find((x) => x.id === c), compraDe = (c, linea) => de(c).compra.filter((p) => !linea || deId.get(p).linea === linea);
const dia = (t, n) => new Date(Date.parse(`${t}T00:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
/** Un trato en unos productos. veces: lo prometido, en veces de lo que compraba; real: lo que compró cada mes; luego: si después sigue pagando el precio del trato. */
function trato({ pidio, cliente, renglones, meses, motivo, ofrece = '', real, luego = false, desde: d0, decision = {}, ...resto }) {
  const desde = d0 ?? mes(M(pidio.slice(0, 7)) + 1), m = M(desde), filas = renglones.map(([producto, pide, veces, autorizado = pide]) => ({ producto, descuento_pedido_pct: pide, ...(veces && { volumen_prometido: aDiez(antes(cliente, producto, m) * veces) }), descuento_actual_pct: tenia(cliente, producto, m), volumen_hoy: aDiez(antes(cliente, producto, m)), ...(decision.estado !== 'rechazada' && { descuento_autorizado_pct: autorizado }) }));
  if (real) renglones.forEach(([p, pide, , autorizado = pide]) => { const v = suyas(cliente, p), hasta = Math.min(ULTIMO, m + real.length - 1), k = antes(cliente, p, m); if (decision.alcance === 'adicional') { const tope = decision.desde_volumen; pon(cliente, p, desde && m, real, tenia(cliente, p, m)); for (let n = m; n <= hasta; n += 1) { const x = v[i(n)]; if (x.q > tope) Object.assign(x, { q2: x.q - tope, d2: autorizado, q: tope }); } } else { pon(cliente, p, m, real, autorizado); if (luego) for (let n = hasta + 1; n <= ULTIMO; n += 1) v[i(n)].d = autorizado; } if (!k) throw new Error(`${cliente} no compraba ${p}`); });
  solicitudes.push({ id: `${pidio}-${cliente}-${renglones[0][0]}`, fecha: pidio, cliente, vendedor: de(cliente).vendedor, tipo: 'precio', motivo, ofrece, meses, renglones: filas, ...resto, decision: { fecha: dia(pidio, 2), estado: 'autorizada', persona: QUIEN, ...(decision.estado !== 'rechazada' && { alcance: 'todo', meses, desde: `${desde}-01` }), ...decision } });
}
/** Un trato en todo lo que compra, o en una línea. */
function parejo({ pidio, cliente, linea = null, pct, sube, meses, motivo, ofrece, real, luego = false, ...resto }) {
  const m = M(pidio.slice(0, 7)) + 1, ps = compraDe(cliente, linea), venta = enPesos(cliente, ps, m), actual = de(cliente).descuento, extra = pct - actual;
  for (const p of ps) { const v = suyas(cliente, p), d = pct; pon(cliente, p, m, real, d); if (luego) for (let n = m + real.length; n <= ULTIMO; n += 1) v[i(n)].d = d; }
  if (extra <= 0) throw new Error(`${cliente} ya tenía ${actual}%`);
  solicitudes.push({ id: `${pidio}-${cliente}-${linea ?? 'TODO'}`, fecha: pidio, cliente, vendedor: de(cliente).vendedor, tipo: 'precio', motivo, ofrece, meses, en: linea ? 'linea' : 'todo', ...(linea && { linea }), descuento_pct: pct, descuento_actual_pct: actual, promete_pesos_al_mes: aMil(venta * sube), ...resto, decision: { fecha: dia(pidio, 3), estado: 'autorizada', persona: QUIEN, alcance: 'todo', meses, desde: `${mes(m)}-01`, descuento_pct: pct } });
}
const COMPITE = 'Otro proveedor le da mejor precio', CRECE = 'Va a comprar más';
trato({ pidio: '2025-12-12', cliente: '126', renglones: [['TO02', 14, 1.5]], meses: 3, motivo: CRECE, ofrece: 'Surtir también las habitaciones nuevas', desde: '2026-01', real: Array(11).fill(0).map((_, n) => [1.12, 1.06, 1.1, 1.02, 0.98, 1.05, 1.03, 0.95, 0.97, 0.9, 0.93][n]), decision: { sin_termino: true, condicion: 'Se lo dejamos hasta nuevo aviso' } });
trato({ pidio: '2026-01-19', cliente: '113', renglones: [['SB02', 25, 1.7, 23]], meses: 3, motivo: COMPITE, ofrece: 'Pasar con nosotros toda la sábana matrimonial', real: [1.15, 1.08, 1.02], luego: true });
trato({ pidio: '2026-02-17', cliente: '101', renglones: [['TO04', 14, 1.35]], meses: 3, motivo: CRECE, ofrece: 'Estrenar toallas en las dos torres', real: [1.38, 1.41, 1.36] });
trato({ pidio: '2026-02-23', cliente: '116', renglones: [['TO07', 16, 1.6, 15]], meses: 3, motivo: CRECE, ofrece: 'Comprar para toda la temporada', real: [1.2, 1.14, 1.05] });
parejo({ pidio: '2026-03-11', cliente: '108', linea: 'CAMA', pct: 13, sube: 1.25, meses: 3, motivo: CRECE, ofrece: 'Cambiar la ropa de cama de 80 habitaciones', real: [1.3, 1.36, 1.31] });
trato({ pidio: '2026-04-16', cliente: '111', renglones: [['MN01', 13, 1.4], ['MN03', 13, 1.3], ['MN04', 13, 1.3]], meses: 3, motivo: CRECE, ofrece: 'Tiene bodas todos los fines de semana', real: [1.42, 1.37, 1.45] });
trato({ pidio: '2026-05-21', cliente: '131', renglones: [['TO05', 15, 1.4]], meses: 3, motivo: CRECE, ofrece: 'Abre un piso más', real: [1.44, 1.52, 1.47], decision: { alcance: 'adicional', get desde_volumen() { return aDiez(antes('131', 'TO05', M('2026-06'))); }, condicion: 'El descuento nuevo es solo en lo adicional que compre' } });
trato({ pidio: '2026-06-18', cliente: '110', renglones: [['CB02', 15, 1.6]], meses: 3, motivo: 'Se le hizo cara la última alza', ofrece: 'Renovar los cobertores antes del frío', real: [1.1, 1.04, 1.12], luego: true, renegociada: { accion: 'regresa', fecha: '2026-11-12' } });
parejo({ pidio: '2026-07-14', cliente: '120', pct: 14, sube: 1.25, meses: 3, motivo: COMPITE, ofrece: 'Dejarnos todo lo de baño', real: [1.09, 1.04, 1.02], luego: true });
trato({ pidio: '2026-07-22', cliente: '125', renglones: [['TO08', 24, 1.3]], meses: 3, motivo: COMPITE, ofrece: 'Comprar para sus dos sucursales', decision: { estado: 'rechazada', condicion: 'Con ese precio no deja nada' } });
solicitudes.push({ id: '2026-08-20-117-PLAZO', fecha: '2026-08-20', cliente: '117', vendedor: 'V4', tipo: 'plazo', motivo: 'Le pagan tarde los grupos', ofrece: 'Pagar siempre en la fecha', meses: 6, en: 'todo', plazo_actual: 30, plazo_pedido: 60, decision: { fecha: '2026-08-24', estado: 'autorizada', persona: QUIEN, plazo: 45, meses: 6, desde: '2026-09-01', condicion: 'Pidió 60 días y quedamos en 45' } });
trato({ pidio: '2026-09-15', cliente: '104', renglones: [['TO06', 14, 1.4]], meses: 3, motivo: CRECE, ofrece: 'Vestir la alberca nueva', real: [1.46, 1.43] });
trato({ pidio: '2026-09-22', cliente: '133', renglones: [['BT03', 15, 1.6], ['BT04', 14, 1.4]], meses: 3, motivo: CRECE, ofrece: 'Poner pantuflas en todos los cuartos', real: [1.1, 1.04] });
trato({ pidio: '2026-10-27', cliente: '112', renglones: [['MN01', 26, 1.2]], meses: 3, motivo: COMPITE, ofrece: 'Comprar cada mes sin fallar', decision: { estado: 'rechazada', condicion: 'Le ofrecimos 9% y lo está pensando' } });
trato({ pidio: '2026-11-24', cliente: '118', renglones: [['MN02', 27, 1.8]], meses: 3, motivo: COMPITE, ofrece: 'Un contrato por todas las bodas de la primavera', decision: { estado: 'autorizada con condición', falta: 'que firme la dirección general', desde: null, condicion: 'Queda abajo del precio mínimo' } });

// ------------------------------------------------------------------ lo que falta por contestar
const D = ULTIMO + 1, pide = (id, fecha_, cliente, x) => solicitudes.push({ id: `${fecha_}-${cliente}-${id}`, fecha: fecha_, cliente, vendedor: de(cliente).vendedor, tipo: 'precio', ...x, decision: null }), quiere = (cliente, producto, pct, veces) => ({ producto, descuento_pedido_pct: pct, volumen_prometido: aDiez(antes(cliente, producto, D) * veces), descuento_actual_pct: tenia(cliente, producto, D) });
pide('CB04', '2026-12-01', '101', { motivo: CRECE, ofrece: 'Cambiar los edredones de una torre', meses: 3, renglones: [quiere('101', 'CB04', 15, 1.5)] });
pide('SB03', '2026-12-02', '114', { motivo: COMPITE, ofrece: 'Quedarse solo con nosotros', meses: 3, renglones: [quiere('114', 'SB03', 26, 1.3)] });
pide('TO07', '2026-12-03', '116', { motivo: 'Prepara la temporada alta', ofrece: 'Hacer un solo pedido al mes', meses: 4, renglones: [quiere('116', 'TO07', 14, 1.5), quiere('116', 'BT03', 14, 1.4), quiere('116', 'MN02', 14, 1.3)] });
pide('TODO', '2026-12-04', '108', { motivo: CRECE, ofrece: 'Darnos también el hotel que abre en enero', meses: 6, en: 'todo', descuento_pct: 13, descuento_actual_pct: 10, promete_pesos_al_mes: aMil(enPesos('108', compraDe('108'), D) * 1.35) });
pide('PLAZO', '2026-12-07', '122', { tipo: 'plazo', motivo: 'Le pagan tarde los grupos', ofrece: 'Subir su pedido de batas', meses: 6, en: 'todo', plazo_actual: 30, plazo_pedido: 60 });
pide('SB04', '2026-12-08', '128', { motivo: CRECE, ofrece: 'Cambiar las sábanas del segundo piso', meses: 3, renglones: [quiere('128', 'SB04', 9, 1.4)] });   // esta la puede dar solo su vendedor

// ------------------------------------------------------------------ ventas, cargos y los tres años de antes
const ventas = [], cargos = [], por = new Map(), facturo = Array(MESES).fill(0);
for (let m = PRIMERO; m <= ULTIMO; m += 1) for (const c of CLIENTES) for (const p of c.compra) {
  const x = suyas(c.id, p)[i(m)]; for (const [q, d] of [[x.q, x.d], [x.q2, x.d2]]) { if (!q) continue; const importe = cent(q * cent(lista(p, m) * (1 - d / 100))); ventas.push({ fecha: fecha(m), cliente: c.id, producto: p, cantidad: q, importe }); por.set(`${c.id}|${m}`, (por.get(`${c.id}|${m}`) ?? 0) + importe); facturo[i(m)] += importe; }
}
for (const c of CLIENTES) for (let m = PRIMERO; m <= ULTIMO; m += 1) {
  const f = por.get(`${c.id}|${m}`) ?? 0, tres = [m, m - 1, m - 2].reduce((s, n) => s + (por.get(`${c.id}|${n}`) ?? 0), 0);
  if (c.flete && f) cargos.push({ fecha: fecha(m, 28), cliente: c.id, tipo: 'flete', monto: cent((f * c.flete * (0.85 + 0.3 * r())) / 100) });
  if (c.bono && m % 3 === 2) cargos.push({ fecha: fecha(m, 28), cliente: c.id, tipo: 'bonificacion', monto: cent((tres * c.bono) / 100) });
}
for (const [m, c, pct, corrige] of [['2025-09', '104', 2.1, true], ['2025-12', '120', 1.4, false], ['2026-03', '101', 1.2, true], ['2026-04', '113', 3.5, true], ['2026-06', '116', 2.4, false], ['2026-08', '110', 1.6, true], ['2026-10', '120', 1.3, true], ['2026-11', '116', 2.2, true]]) cargos.push({ fecha: fecha(M(m), 20), cliente: c, tipo: 'nota', monto: cent((por.get(`${c}|${M(m)}`) * pct) / 100), corrige_precio: corrige });

/** Seis veces cambió la lista en esos tres años, y en cada una se movió más o menos la mitad de los productos, cada quien lo suyo. Se arma hacia atrás desde la lista de junio de 2025. */
function haceHistoria() {
  const salida = [], RUIDO = 0.16, RACHA = 0.9, FUERZA = 0.05;
  FAMILIAS.forEach((f, k) => {
    const z = azar(7919 * (k + 1) + 62), suyos = PRODUCTOS.filter((p) => p.familia === f.id), inicio = PRIMERO - ANTES, olas = [3, 9, 14, 20, 26, 31].map((n) => inicio + n + Math.floor(z() * 3)), cambia = new Map(suyos.map((p) => [p.id, []]));
    for (const m of olas) { const todas = Math.round((2 + z() * 3) * 2) / 200; for (const p of suyos) { if (f.pareja) cambia.get(p.id).push([m, todas]); else if (z() < 0.6) { const c = Math.round(Math.max(-5, Math.min(10, 3 + z.normal() * 4)) * 2) / 200; if (c) cambia.get(p.id).push([m, c]); } } }
    const precio = new Map(suyos.map((p) => { const t = []; let x = p.lista0; for (const [m, c] of cambia.get(p.id).reverse()) { t.unshift([m, x]); x = cent(x / (1 + c)); } t.unshift([inicio, x]); return [p.id, t]; })), contra = (p, m) => Math.log(en(precio.get(p.id), m) / p.lista0);
    const nivel = new Map(suyos.map((p) => [p.id, CLIENTES.filter((c) => c.compra.includes(p.id)).reduce((s, c) => s + suyas(c.id, p.id).slice(0, 12).reduce((t, x) => t + x.q + (x.q2 ?? 0), 0), 0) / 12])), racha = new Map(suyos.map((p) => [p.id, (FUERZA * z.normal()) / Math.sqrt(1 - RACHA ** 2)]));
    for (let m = inicio; m < PRIMERO; m += 1) {
      const familia = suyos.reduce((s, p) => s + contra(p, m), 0) / suyos.length;
      for (const p of suyos) { racha.set(p.id, RACHA * racha.get(p.id) + FUERZA * z.normal()); salida.push({ producto: p.id, mes: mes(m), cantidad: Math.max(1, Math.round(nivel.get(p.id) * TEMPORADA[m % 12] * 1.04 ** ((m - PRIMERO - 6) / 12) * Math.exp(f.mueve * (contra(p, m) - familia) + racha.get(p.id) + RUIDO * z.normal() - RUIDO ** 2 / 2))), lista: en(precio.get(p.id), m) }); }
    }
  });
  return salida;
}

export function hazEmpresa() {
  const sin = (x) => Object.fromEntries(Object.entries(x).filter(([, v]) => v !== null && v !== '' && v !== 0));
  return {
    inventada: true, nota: 'Empresa inventada: ni Blancos La Cobija Despierta ni sus clientes existen. La hace hace_ejemplo.mjs.',
    empresa: 'Blancos La Cobija Despierta', usuario: QUIEN, hoy: HOY, datos_hasta: '2026-11-30', parametros: { tasa_anual_pct: 14, vendedor_pct: 10, minimo_despues_de_cargos: false },
    lineas: LINEAS, familias: FAMILIAS.map(({ id, nombre }) => ({ id, nombre })), vendedores: VENDEDORES,
    productos: PRODUCTOS.map((p) => ({ id: p.id, nombre: p.nombre, linea: p.linea, familia: p.familia, unidad: p.unidad, lista: p.listas.at(-1)[1], costo: p.costos.at(-1)[1], ...(p.id === 'TO01' && { minimo: 20.5 }) })),
    clientes: CLIENTES.map((c) => ({ id: c.id, nombre: c.nombre, vendedor: c.vendedor, plazo: c.plazo, ...(c.mostrador && { mostrador: true }), ...sin({ paga_a: c.paga_a, vencido: c.vencido, en_aclaracion: c.en_aclaracion }) })),
    cambios: PRODUCTOS.flatMap((p) => [...p.listas.map(([m, lista]) => ({ producto: p.id, desde: fecha(m), lista })), ...p.costos.map(([m, costo]) => ({ producto: p.id, desde: fecha(m), costo }))]),
    control: [ULTIMO - 2, ULTIMO - 1, ULTIMO].map((m) => ({ mes: mes(m), facturado: Math.round(facturo[i(m)]) })),
    revisado: { cargo_muy_alto: 'El rancho queda a cuatro horas y el flete lo paga la empresa.' },
    solicitudes: solicitudes.map((s) => ({ ...sin({ ...s, decision: null }), decision: s.decision })), cargos, ventas, historia: haceHistoria(),
  };
}
/** Un renglón por dato en las tablas, para que se pueda leer y para que dos versiones se comparen. */
export const enArchivo = (t) => `{\n${Object.entries(t).map(([k, v]) => `${JSON.stringify(k)}: ${Array.isArray(v) ? `[\n${v.map((x) => JSON.stringify(x)).join(',\n')}\n]` : JSON.stringify(v)}`).join(',\n')}\n}\n`;

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const t = hazEmpresa(), texto = enArchivo(t);
  writeFileSync(new URL('./empresa.json', import.meta.url), texto);
  console.log(`empresa.json: ${t.ventas.length} ventas, ${t.solicitudes.length} solicitudes y ${Math.round(Buffer.byteLength(texto) / 1024)} KB`);
}
