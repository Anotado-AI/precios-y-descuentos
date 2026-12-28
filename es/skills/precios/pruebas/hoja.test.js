// Lo que se lee donde no corren los programas de la página, como en un iPhone que abre el archivo desde WhatsApp, el correo o Archivos.
import { test as prueba } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { bandeja, pesos, prepara, valorEn } from '../motor/logica.js';
import { fichaDeCliente } from '../motor/seguimiento.js';
import { entradasDe } from '../herramientas/entradas.js';
import { pagina, revisaPagina, sinCostos } from '../herramientas/arma.mjs';
import { EMPIEZA, hojaDelVendedor } from '../herramientas/hoja.mjs';
import { abrePagina } from './pagina.js';
import { VARIANTES } from './variantes.js';

const test = (nombre, f) => prueba(nombre, { skip: process.env.PRECIOS_SIN_NOMBRES === '1' }, f), leida = readFileSync(new URL('../ejemplo/empresa.json', import.meta.url), 'utf8'), ejemplo = () => JSON.parse(leida), HOY = ejemplo().hoy;
const limpia = (t) => sinCostos(t, { hoy: HOY }).tablas, hoja = (t, mas) => hojaDelVendedor({ tablas: limpia(t), hoy: HOY, ...mas }), base = prepara(entradasDe(ejemplo(), { hoy: HOY })), llano = (h) => h.replace(/<[^>]+>/g, ' ').replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
const parte = (h, k) => h.split(`data-hf="${k}">`)[1]?.split('</section>')[0] ?? '', filas = (h) => [...h.matchAll(/<tr><th scope="row">([^<]*)<small>[^<]*<\/small><\/th><td>([^<]*)<\/td><td[^>]*>([^<]*)<\/td><\/tr>/g)].map((x) => x.slice(1).map(llano));
const deCliente = (h, nombre) => h.split('<details class="hf-cliente">').find((x) => llano(x.split('</summary>')[0]).startsWith(nombre)) ?? '';

test('Sin programas se leen todos los productos, con su precio de lista y hasta dónde baja el vendedor', () => {
  const l = new Map(filas(parte(hoja(ejemplo()), 'precios')).map(([n, ...x]) => [n, x])), pct = ejemplo().parametros.vendedor_pct; assert.equal(pct, 10); assert.equal(l.size, base.productos.size);
  for (const p of base.productos.values()) { const lista = valorEn(p.lista, base.mesHoy), [dice, hasta] = l.get(p.nombre); assert.equal(dice, pesos(lista), p.nombre); assert.equal(hasta, pesos(Math.round(lista * (100 - pct)) / 100), p.nombre); }
});
test('De cada cliente se lee lo mismo que dice su ficha, y no ofrece bajar a quien ya paga menos', () => {
  const h = parte(hoja(ejemplo()), 'clientes'); let preguntan = 0, bajan = 0;
  for (const k of base.clientes.values()) {
    const compra = fichaDeCliente(base, k.id).productos.filter((p) => p.al_mes > 0), suyo = deCliente(h, k.nombre); if (k.mostrador || !compra.length) continue;
    const l = new Map(filas(suyo).map(([n, ...x]) => [n, x])); assert.equal(l.size, compra.length, k.nombre); if (k.vencido > 0) assert.match(llano(suyo), /que ya se vencieron, con IVA\./);
    for (const p of compra) { const [paga, hasta] = l.get(p.producto.nombre); assert.equal(paga, pesos(p.precio), `${k.nombre}, ${p.producto.nombre}`); if (hasta === 'Pregunta') preguntan += 1; else { bajan += 1; assert.ok(Number(hasta.replace(/[$,]/g, '')) < p.precio, `${k.nombre}, ${p.producto.nombre}`); } }
  }
  assert.ok(preguntan > 10 && bajan > 10, `${preguntan} y ${bajan}`); assert.match(llano(h), /Donde dice «Pregunta», solo tu jefe puede autorizar un precio más bajo\./);
});
test('De lo que espera respuesta dice lo mismo que la app: si la da el vendedor o si le pregunta a su jefe', async () => {
  const t = ejemplo(); t.solicitudes.push({ ...t.solicitudes.find((s) => !s.decision && s.renglones?.length === 1), id: 'cabe', renglones: [{ producto: t.productos[0].id, descuento_pedido_pct: 3 }] });
  const h = parte(hoja(t), 'clientes'), p = await abrePagina(pagina({ tablas: limpia(t) }), { ancho: 390, hoy: HOY }), pendientes = bandeja(prepara(entradasDe(t, { hoy: HOY }))).lista; let las_da = 0;
  for (const x of pendientes) { await p.ve(`#/solicitud/${x.id}`); const si = /La puedes dar tú\./.test(p.texto()), suyo = llano(deCliente(h, x.cliente.nombre)); las_da += si; assert.match(suyo, /Espera respuesta/, x.id); assert.match(suyo, si ? /La puedes dar tú\./ : /Pregúntale a tu jefe antes de decirle que sí\./, x.id); }
  assert.ok(las_da > 0 && las_da < pendientes.length); assert.deepEqual(p.errores, []);
});
test('No trae un costo, un mínimo ni lo que deja una venta', () => {
  const h = hoja(ejemplo()); assert.doesNotMatch(llano(h), /costo|m[ií]nimo|margen|flete|te deja|ganas/i); const de = new Map([...base.productos.values()].map((p) => [p.nombre, [p.costo, p.minimo].map((v) => valorEn(v, base.mesHoy)).filter((v) => v !== null).map((v) => pesos(v))]));
  for (const [n, a, b] of filas(h)) for (const x of [a, b]) assert.ok(!de.get(n).includes(x), `${n}: ${x}`);
});
test('Con datos incompletos o raros también se lee, y lo escrito por la persona no se vuelve código', () => {
  for (const [nombre, f] of Object.entries(VARIANTES)) { const h = hoja(f(ejemplo())); assert.doesNotMatch(llano(h), /undefined|NaN|null|\[object|\u2014/, nombre); assert.match(h, /^<div class="hf">/); assert.equal(h.split('<details').length, h.split('</details>').length, nombre); }
  const t = ejemplo(); t.empresa = 'Blancos <b>& Más</b>'; t.productos[0].nombre = '<script>alert(1)</script>'; t.clientes[0].nombre = '"><img src=x onerror=alert(1)>'; const h = hoja(t); assert.doesNotMatch(h, /<script|<img|<b>& /); assert.match(h, /Blancos &lt;b&gt;&amp; Más/);
  assert.equal(hoja(ejemplo(), { capturas: [{ id: 'a-medias' }] }), hoja(ejemplo()), 'una solicitud guardada a medias no tira la página');
  assert.match(llano(hoja({ ...ejemplo(), productos: [], ventas: [], solicitudes: [], clientes: [], cambios: [], condiciones: [], cargos: [], historia: [], control: undefined })), /Abre este archivo en una computadora/);
});
test('Va dentro del archivo, se esconde donde sí corren los programas y vuelve si la app no abre', () => {
  const v = pagina({ tablas: limpia(ejemplo()) }), c = pagina({ tablas: ejemplo() }), afuera = (h) => llano(h.split('<body')[1].replace(/<script[\s\S]*?<\/script>/g, ''));
  assert.match(afuera(v), /Tus precios y hasta dónde puedes bajar/); assert.match(afuera(c), /Abre este archivo en una computadora/); assert.doesNotMatch(afuera(c), /\$\d/);
  for (const h of [v, c]) { assert.deepEqual(revisaPagina(h), []); assert.ok(h.includes('.js .hf, html:not(.js) .v-armazon { display: none; }')); assert.ok(h.indexOf('<script id="empieza">') < h.indexOf('<body')); }
  assert.ok(revisaPagina(v.replace("h.add('js')", "h.add('x')")).length, 'cambiar el primer programa debe notarse');
  for (const [abrio, queda] of [[false, []], [true, ['js']]]) { const clases = new Set(), oye = {}; vm.runInNewContext(EMPIEZA, { document: { documentElement: { classList: { add: (x) => clases.add(x), remove: (x) => clases.delete(x) } }, querySelector: () => (abrio ? null : {}) }, addEventListener: (t, f) => { oye[t] = f; } }); assert.deepEqual([...clases], ['js']); oye.error(); assert.deepEqual([...clases], queda); }
});
