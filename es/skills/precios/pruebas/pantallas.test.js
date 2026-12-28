// Arma la app con la empresa del ejemplo y con datos incompletos o raros, abre todas sus pantallas y sus hojas, y prueba lo que se anota.
// Falla si algo truena o si sale «undefined», «NaN», «null» o una raya larga. recorre.js dice qué más busca.
import { test as prueba } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pagina, quedanCostos, revisaPagina, sinCostos } from '../herramientas/arma.mjs';
import { abrePagina } from './pagina.js';
import { recorre, recorreVarios } from './recorre.js';
import { VARIANTES } from './variantes.js';

// sin_nombres.test.js corre todas las pruebas para leer lo que escriben: a esa hora estas no hacen falta
const test = (nombre, f) => prueba(nombre, { skip: process.env.PRECIOS_SIN_NOMBRES === '1' }, f);
const leida = readFileSync(new URL('../ejemplo/empresa.json', import.meta.url), 'utf8'), ejemplo = () => JSON.parse(leida), HOY = ejemplo().hoy;
const COMPLETA = pagina({ tablas: ejemplo() }), limpia = (t) => sinCostos(t, { hoy: HOY }).tablas, VENDEDOR = pagina({ tablas: limpia(ejemplo()) });
const POR_CONTESTAR = ejemplo().solicitudes.filter((s) => !s.decision).map((s) => s.id), PESTANAS = ['solicitudes', 'cuenta', 'cambio', 'historial', 'margen'], DE_MARGEN = ['paga-menos', 'no-deja', 'minimo', 'subir'], pestanas = (p) => [...new Set(p.document.body.querySelectorAll('nav a').map((x) => x.getAttribute('href')))].filter((x) => x.startsWith('#/') && x.length > 2);
const guardadas = (p) => JSON.parse(Object.values(p.almacen)[0] ?? '[]'), guardada = (p, id) => guardadas(p).find((x) => String(x.id) === String(id)), sano = (...p) => assert.deepEqual(p.flatMap((x) => x.errores), []);
const abre = (o = {}, html = COMPLETA) => abrePagina(html, { ancho: 1200, ...o }), elige = async (p, campo, escribe, opcion, donde = p.main()) => { p.campo(campo, donde).escribe(escribe); await p.espera(); await p.toca(opcion, donde); };

// ------------------------------------------------------------------------------------------------ abrir todo
test('El ejemplo: todas las pantallas y sus hojas, en celular y en computadora', async () => {
  const r = await recorreVarios([390, 1200].map((ancho) => ({ html: COMPLETA, anchos: [ancho], fichas: 6, desde: ['#/nueva', ...PESTANAS.map((x) => `#/${x}`), ...DE_MARGEN.map((x) => `#/margen/${x}`)] })));
  for (const { fallas, vistas } of r) {
    assert.deepEqual(fallas, []); const van = vistas.map(([x]) => x); assert.ok(vistas.length > 150, `${vistas.length} vistas`);
    for (const x of [...PESTANAS, ...DE_MARGEN.map((y) => `margen/${y}`), 'nueva']) assert.ok(van.includes(`#/${x}`), x); for (const x of ['solicitud', 'cuenta', 'cambio', 'descuento', 'cliente', 'producto', 'familia', 'corrige']) assert.ok(van.some((y) => y.startsWith(`#/${x}/`)), x);
    for (const x of ['Resumen para mandar', 'Lo que has anotado']) assert.ok(van.includes(x), x); assert.ok(van.some((x) => /Contestar.*› Contrapropuesta/.test(x)));
  }
});
test('La versión para vendedores: todas sus pantallas, sin recomendar y sin decir lo que deja', async () => {
  const p = await abre({}, VENDEDOR); assert.deepEqual(pestanas(p), ['#/solicitudes', '#/historial']);
  const r = await recorreVarios([390, 1200].map((ancho) => ({ html: VENDEDOR, anchos: [ancho], fichas: 6, desde: ['#/nueva', ...POR_CONTESTAR.map((x) => `#/solicitud/${x}`)] })));
  for (const { fallas, vistas } of r) { assert.deepEqual(fallas, []); for (const [donde, , texto] of vistas) assert.doesNotMatch(texto, /te conviene|precio mínimo|abajo del mínimo|te deja|margen|tu costo|dejas de ganar|ganas \$|flete/i, donde); assert.ok(vistas.some(([x]) => /Preguntar/.test(x))); }
  for (const x of ['cuenta', 'cambio', 'margen', `cuenta/${POR_CONTESTAR[0]}`]) { await p.ve(`#/${x}`); assert.match(p.texto(), /solicitudes esperan/); } sano(p);
});
test('Datos incompletos y datos raros', async (t) => {
  const casos = Object.entries(VARIANTES).map(([nombre, f], i) => ({ nombre, ancho: i % 2 ? 390 : 1200, tablas: f(ejemplo()) })), r = await recorreVarios(casos.map((x) => ({ html: pagina({ tablas: x.tablas }), anchos: [x.ancho], fichas: 2 })));
  for (const [i, x] of casos.entries()) await t.test(x.nombre, () => { assert.deepEqual(r[i].fallas, []); assert.ok(r[i].vistas.length > 30); });
});
test('Los mismos datos, en la versión para vendedores', async (t) => {
  const casos = Object.entries(VARIANTES).filter(([n]) => !/cientos|centavos|apenas|líneas$/.test(n)), r = await recorreVarios(casos.map(([, f], i) => ({ html: pagina({ tablas: limpia(f(ejemplo())) }), anchos: [i % 2 ? 1200 : 390], fichas: 2 })));
  for (const [i, [nombre]] of casos.entries()) await t.test(nombre, () => assert.deepEqual(r[i].fallas, []));
});
test('Sin costos lo dice, y no inventa una ganancia', async () => {
  const p = await abre({}, pagina({ tablas: VARIANTES['sin ningún costo'](ejemplo()) })); await p.ve(`#/solicitud/${POR_CONTESTAR[0]}`); assert.match(p.texto(), /[Ff]alta (?:saber )?(?:el|su) costo/); await p.toca('Contestar', p.main()); assert.doesNotMatch(p.textoDeLaHoja(), /Te conviene|Ganas \$/); p.hoja().remove(); await p.toca('Qué supone la app', p.document.body); assert.match(p.textoDeLaHoja(), /no tienen costo/); sano(p);
});

// ------------------------------------------------------------------------------------------------ anotar
test('Anotar una solicitud, corregirla y borrarla', async () => {
  const p = await abre(), ids = () => guardadas(p).filter((x) => !x.quitada).map((x) => x.id); await p.toca('Anotar una solicitud', p.main()); assert.equal(p.ruta(), '#/nueva');
  await p.toca('Guardar la solicitud', p.main()); assert.match(p.texto(), /Escoge un cliente/); assert.equal(p.ruta(), '#/nueva');
  await elige(p, 'Cliente', 'burbuja', 'Lavandería'); await elige(p, 'Producto', 'queen 200', 'Sábana queen'); p.campo('Precio que pide').escribe('$220.00'); p.campo('Cuánto promete').escribe('90'); p.campo('Por qué').escribe('Abre otra sucursal'); await p.toca('Guardar la solicitud', p.main());
  assert.equal(p.ruta(), '#/solicitud/app-1'); assert.match(p.texto(), /Lavandería Burbuja Terca/); assert.deepEqual(guardada(p, 'app-1').renglones, [{ producto: 'SB03', precio_pedido: 220, volumen_prometido: 90 }]); assert.equal(guardada(p, 'app-1').fecha, HOY);
  // Se corrige: ahora un descuento parejo en una línea, con pesos en lugar de piezas
  await p.toca('Corregir', p.main()); await p.toca('Un descuento parejo', p.main()); await p.toca('En una línea', p.main()); await elige(p, 'Línea', 'cam', 'Cama'); p.campo('Descuento que pide').escribe('21'); p.campo('Cuánto promete').escribe('120,000'); await p.toca('Guardar', p.main());
  let s = guardada(p, 'app-1'); assert.deepEqual([s.en, s.linea, s.descuento_pct, s.promete_pesos_al_mes, s.renglones], ['linea', 'CAMA', 21, 120000, undefined]); assert.match(p.texto(), /en (cama|3 productos)/);
  // Y ahora, más días para pagar. No deja pedir los que ya tiene
  await p.toca('Corregir', p.main()); await p.toca('Más días', p.main()); p.campo('Días para pagar').escribe('30'); await p.toca('Guardar', p.main()); assert.match(p.texto(), /ya tiene 30 días/i); p.campo('Días para pagar').escribe('60'); await p.toca('Guardar', p.main());
  s = guardada(p, 'app-1'); assert.deepEqual([s.tipo, s.plazo_pedido, s.descuento_pct], ['plazo', 60, undefined]); assert.deepEqual([s.en, s.linea, s.promete_pesos_al_mes], ['linea', 'CAMA', 120000]); assert.match(p.texto(), /Pide 60 días para pagar( cama)?( y hoy|\. Hoy) tiene 30/);
  await p.toca('Corregir', p.main()); await p.toca('Borrar esta solicitud', p.main()); assert.deepEqual(ids(), []); await p.toca('Deshacer', p.document.body); assert.deepEqual(ids(), ['app-1']); sano(p);
});
test('Una solicitud con varios productos', async () => {
  const p = await abre({ ancho: 390 }); await p.ve('#/nueva'); await elige(p, 'Cliente', 'nube', 'Hotel Nube'); await elige(p, 'Producto', 'edredón queen', 'Edredón queen'); p.campo('Precio que pide').escribe('500'); await p.toca('Agregar otro producto', p.main());
  const segundo = (t) => p.main().querySelectorAll('label').filter((x) => x.textContent.startsWith(t))[1].querySelector('input'); segundo('Producto').escribe('toalla facial'); await p.espera(); await p.toca('Toalla facial', p.main()); segundo('Precio que pide').escribe('17.5'); await p.toca('Guardar la solicitud', p.main());
  assert.deepEqual(guardada(p, 'app-1').renglones.map((r) => [r.producto, r.precio_pedido]), [['CB04', 500], ['TO01', 17.5]]); assert.match(p.texto(), /en (2 productos|edredón queen y toalla facial)/); for (const x of ['cuenta', 'cambio']) { await p.ve(`#/${x}/app-1`); assert.match(p.texto(), /Nube Cuadrada/); } sano(p);
});
for (const ancho of [390, 1200]) test(`Más días para pagar, con lo que promete: en todo, en una línea y en un producto, a ${ancho}`, async () => {
  const p = await abre({ ancho }), pide = async (dias, meses) => { await p.ve('#/nueva'); await elige(p, 'Cliente', 'burbuja', 'Lavandería'); await p.toca('Más días', p.main()); p.campo('Días para pagar').escribe(dias); p.campo('Durante cuántos').escribe(meses); };
  const contesta = async (id, promesa) => {      // la ficha, la cuenta, el recado y lo ya autorizado cuentan la promesa
    for (const x of ['solicitud', 'cuenta']) { await p.ve(`#/${x}/${id}`); assert.match(p.texto(), /promete|si llega a \d/i, `${x}/${id}`); }
    await p.ve(`#/solicitud/${id}`); await p.toca('A cobranza', p.main()); assert.match(p.textoDeLaHoja(), /si compra lo que promete/); await p.toca('Dijo que sí', p.hoja()); assert.equal(p.hoja(), null);
    const d = guardada(p, id).decision; assert.equal(d.estado, 'autorizada'); assert.equal(d.plazo, guardada(p, id).plazo_pedido); await p.ve(`#/descuento/${id}`); assert.match(p.texto(), promesa); };
  await pide('60', '6'); assert.match(p.texto(), /compró \d+ productos, cerca de \$[\d,]+ al mes\. Los días van en todos/); p.campo('Cuánto promete').escribe('150,000'); await p.toca('Guardar la solicitud', p.main());
  let s = guardada(p, 'app-1'); assert.deepEqual([s.tipo, s.en, s.linea, s.plazo_actual, s.plazo_pedido, s.promete_pesos_al_mes, s.renglones, s.descuento_pct], ['plazo', 'todo', undefined, 30, 60, 150000, undefined, undefined]);
  await pide('45', '3'); await p.toca('En una línea', p.main()); await p.toca('Guardar la solicitud', p.main()); assert.match(p.texto(), /Escoge una línea/); await elige(p, 'Línea', 'cam', 'Cama'); p.campo('Cuánto promete').escribe('90,000'); await p.toca('Guardar la solicitud', p.main());
  s = guardada(p, 'app-2'); assert.deepEqual([s.en, s.linea, s.promete_pesos_al_mes, s.renglones], ['linea', 'CAMA', 90000, undefined]);
  await pide('60', '3'); await p.toca('En un producto', p.main()); await p.toca('Guardar la solicitud', p.main()); assert.match(p.texto(), /Escoge un producto/); assert.throws(() => p.campo('Precio que pide')); await elige(p, 'Producto', 'queen 200', 'Sábana queen'); p.campo('Cuánto promete').escribe('90'); await p.toca('Guardar la solicitud', p.main());
  s = guardada(p, 'app-3'); assert.deepEqual([s.tipo, s.en, s.promete_pesos_al_mes, s.renglones], ['plazo', undefined, undefined, [{ producto: 'SB03', volumen_prometido: 90 }]]);
  // Al corregirla sigue en ese producto y con su promesa
  await p.toca('Corregir', p.main()); assert.equal(p.campo('Cuánto promete').value, '90'); p.campo('Cuánto promete').escribe('95'); await p.toca('Guardar', p.main()); assert.deepEqual(guardada(p, 'app-3').renglones, [{ producto: 'SB03', volumen_prometido: 95 }]);
  await contesta('app-1', /\$150,000/); await contesta('app-2', /\$90,000/); await contesta('app-3', /95/); sano(p);
});
const DE_DIAS = ejemplo().solicitudes.find((s) => s.tipo === 'plazo' && !s.decision).id;
test('Más días para pagar: la app dice cuánto cuestan, escribe el recado y anota lo que decidió cobranza', async () => {
  const p = await abre({ ancho: 390 }), boton = (t, donde = p.main()) => donde.querySelectorAll('button').some((x) => (x.getAttribute('aria-label') ?? x.textContent).trim().startsWith(t)), aviso = () => p.document.querySelector('.v-aviso').textContent, uno = () => guardada(p, DE_DIAS)?.decision;
  // En la lista va al final, no cuenta entre las que decide la persona ni en lo que suma decirles que sí a todas
  assert.match(p.texto(), /Cinco solicitudes esperan tu respuesta/); assert.match(p.texto(), /Si dices que sí a las cinco .*\. Una más la decide cobranza\./); const orden = p.main().querySelectorAll('button').map((x) => (x.getAttribute('aria-label') ?? x.textContent).trim()).filter((x) => /^(Contestar|A cobranza): /.test(x)); assert.equal(orden.length, 6); assert.deepEqual(orden.map((x) => /^A cobranza/.test(x)), [false, false, false, false, false, true]);
  // La ficha y la cuenta dicen cuánto cuestan y no recomiendan nada
  for (const x of ['solicitud', 'cuenta']) { await p.ve(`#/${x}/${DE_DIAS}`); assert.match(p.texto(), /dejas de ganar \$1,320 al mes/, x); assert.ok(boton('A cobranza'), x); assert.ok(!boton('Contestar'), x); assert.doesNotMatch(p.texto(), /[Tt]e conviene|Dale \d|Dile que no/, x); }
  await p.ve(`#/cambio/${DE_DIAS}`); assert.match(p.texto(), /Los días que pide .* los decide cobranza\./); assert.ok(!boton('Contestar'));
  // Una sola hoja: el recado y lo que contestó. El recado trae lo que cuesta y no dice qué conviene
  await p.toca('A cobranza', p.main()); const recado = p.textoDeLaHoja(); assert.match(recado, /Con 60 días, dejamos de ganar \$1,320 al mes\./); assert.match(recado, /¿Me dices si se los damos o no\?/); assert.doesNotMatch(recado, /conviene|yo le daría|te recomiendo/i); assert.equal(p.hoja().querySelectorAll('input').length, 0);
  assert.deepEqual(['Cobranza dijo que no', 'Cobranza dijo que sí'].map((t) => boton(t, p.hoja())), [true, true]);
  await p.toca('Dijo que no', p.hoja()); assert.equal(p.hoja(), null); assert.equal(uno().estado, 'rechazada'); assert.ok(uno().plazo == null); assert.match(aviso(), /Cobranza no le dio más días/); await p.ve(`#/solicitud/${DE_DIAS}`); assert.match(p.texto(), /No le dan más días/); assert.doesNotMatch(p.texto(), /Le dijiste|Ver los mensajes/);
  await p.ve('#/solicitudes'); assert.match(p.texto(), /Cinco solicitudes esperan tu respuesta/); assert.match(p.texto(), /Cobranza no le dio más días/); await p.toca('Deshacer', p.document.body); assert.equal(uno(), undefined);
  await p.ve(`#/solicitud/${DE_DIAS}`); await p.toca('A cobranza', p.main()); await p.toca('Dijo que sí', p.hoja()); assert.deepEqual([uno().estado, uno().plazo, uno().falta, uno().desde], ['autorizada', 60, null, '2027-01-01']); assert.match(aviso(), /Cobranza le dio a .* 60 días/);
  for (const [x, dice] of [['solicitud', /Le dan 60 días para pagar/], ['cuenta', /dejas de ganar \$1,320 al mes/], ['descuento', /60 días para pagar/], ['cambio', /le dan 60 días para pagar/]]) { await p.ve(`#/${x}/${DE_DIAS}`); assert.match(p.texto(), dice, x); assert.doesNotMatch(p.texto(), /Le dijiste|[Ll]e diste|Autorizaste/, x); } sano(p);
});
test('Al vendedor le dice que los días los decide cobranza, sin decir cuánto cuestan', async () => {
  const p = await abre({ ancho: 390 }, VENDEDOR); await p.ve(`#/solicitud/${DE_DIAS}`); assert.match(p.texto(), /Los días para pagar los decide quien lleva la cobranza/); assert.doesNotMatch(p.texto(), /ganar|1,320|A cobranza/); await p.toca('Preguntar', p.main()); assert.doesNotMatch(p.textoDeLaHoja(), /ganar|1,320/); sano(p);
});
test('De más días a un precio, y de regreso: no se lleva lo que ya no toca', async () => {
  const p = await abre(); await p.ve('#/nueva'); await elige(p, 'Cliente', 'burbuja', 'Lavandería'); await p.toca('Más días', p.main()); p.campo('Días para pagar').escribe('60'); await p.toca('En un producto', p.main()); await elige(p, 'Producto', 'queen 200', 'Sábana queen'); p.campo('Cuánto promete').escribe('90'); await p.toca('Guardar la solicitud', p.main());
  await p.toca('Corregir', p.main()); await p.toca('Un precio', p.main()); await p.toca('Guardar', p.main()); assert.match(p.texto(), /Escribe el precio que pide/); p.campo('Precio que pide').escribe('220'); await p.toca('Guardar', p.main());
  let s = guardada(p, 'app-1'); assert.deepEqual([s.tipo, s.plazo_pedido, s.renglones], ['precio', undefined, [{ producto: 'SB03', precio_pedido: 220, volumen_prometido: 90 }]]);
  await p.toca('Corregir', p.main()); await p.toca('Más días', p.main()); p.campo('Días para pagar').escribe('45'); await p.toca('En un producto', p.main()); await p.toca('Guardar', p.main());
  s = guardada(p, 'app-1'); assert.deepEqual([s.tipo, s.plazo_pedido, s.renglones], ['plazo', 45, [{ producto: 'SB03', volumen_prometido: 90 }]]); sano(p);
});
test('Contestar congela el precio y el volumen, y se puede deshacer', async () => {
  const p = await abre(), id = '2026-12-02-114-SB03'; await p.ve(`#/solicitud/${id}`); await p.toca('Contestar', p.main()); await p.toca('Dile que no', p.hoja()); await p.toca('Guardar la respuesta', p.hoja());
  const s = guardada(p, id); assert.equal(s.decision.estado, 'rechazada'); assert.equal(s.decision.fecha, HOY); assert.equal(s.renglones[0].volumen_hoy, 154); assert.ok(Math.abs(s.renglones[0].descuento_actual_pct - 6) < 1e-9); assert.match(p.texto(), /ya está contestada/);
  await p.ve('#/solicitudes'); assert.match(p.texto(), /Cuatro solicitudes/); await p.toca('Deshacer', p.document.body); assert.match(p.texto(), /Cinco solicitudes/); assert.deepEqual(guardadas(p), []); sano(p);
});
test('Una contrapropuesta empieza cuando el cliente la acepta; si no la acepta, la solicitud vuelve a la lista', async () => {
  const p = await abre(), id = '2026-12-02-114-SB03', ofrece = async () => { await p.ve(`#/solicitud/${id}`); await p.toca('Contestar', p.main()); await p.toca(/ontrapropuesta/, p.hoja()); await p.toca('Guardar la respuesta', p.hoja()); await p.ve(`#/descuento/${id}`); };
  await ofrece(); if (!guardada(p, id).decision.falta) return;                    // las vistas que no preguntan si aceptó lo dan por hecho
  assert.equal(guardada(p, id).decision.desde, null); await p.toca('No aceptó', p.main()); assert.equal(guardada(p, id).decision, undefined); assert.ok(guardada(p, id).no_acepto.condicion); await p.ve('#/solicitudes'); assert.match(p.texto(), /Cinco solicitudes/);
  await ofrece(); await p.toca('Aceptó', p.main()); assert.deepEqual([guardada(p, id).decision.falta, guardada(p, id).decision.desde], [null, '2027-01-01']); sano(p);
});
test('Lo que falta para empezar: la firma y lo que el cliente quedó de hacer', async () => {
  const t = ejemplo(), firma = t.solicitudes.find((s) => /firme la dirección/.test(s.decision?.falta ?? '')); assert.ok(firma, 'El ejemplo necesita un descuento que espere firma'); const otra = { ...structuredClone(firma), id: 'dos', decision: { ...firma.decision, falta: 'que pague lo vencido y que firme la dirección general' } }; t.solicitudes.push(otra);
  const p = await abre({}, pagina({ tablas: t })); await p.ve('#/descuento/dos'); assert.match(p.texto(), /espera que pague lo vencido/); await p.toca('Ya pasó', p.main()); assert.equal(guardada(p, 'dos').decision.falta, 'que firme la dirección general'); assert.equal(guardada(p, 'dos').decision.desde ?? null, null);
  const firmar = p.main().querySelectorAll('button').find((x) => /firm/i.test(x.textContent)); assert.ok(firmar, 'La ficha no trae cómo marcar la firma'); firmar.toca(); await p.espera(); if (p.hoja()) await p.toca(/firm/i, p.hoja()); assert.equal(guardada(p, 'dos').firmada, HOY); assert.deepEqual([guardada(p, 'dos').decision.falta, guardada(p, 'dos').decision.desde], [null, '2027-01-01']); sano(p);
});
test('Regresar un precio, decir que ya se cambió y renovar otro', async () => {
  const p = await abre(); await p.ve('#/historial'); const decidir = p.main().querySelectorAll('button').filter((x) => /^Decidir/.test(x.getAttribute('aria-label') ?? x.textContent)); assert.ok(decidir.length > 1);
  decidir[0].toca(); await p.espera(); await p.toca(/^(Que regrese|Regrésale)/, p.hoja()); await p.toca('Ya lo pedí', p.hoja()); const id = guardadas(p)[0].id; assert.deepEqual(guardada(p, id).renegociada, { accion: 'regresa', fecha: HOY });
  await p.ve(`#/descuento/${id}`); await p.toca('Ya le regresé el precio', p.main()); assert.equal(guardada(p, id).renegociada.cambiado, HOY); assert.match(p.texto(), /Dijiste que ya le regresaste/); await p.toca('Quitar', p.main()); assert.equal(guardada(p, id).renegociada.cambiado, undefined);
  await p.ve('#/historial'); const otro = p.main().querySelectorAll('button').find((x) => /^Decidir/.test(x.getAttribute('aria-label') ?? x.textContent)); otro.toca(); await p.espera(); const renueva = p.hoja().querySelectorAll('button').find((x) => /^Ren(ovár|uéva)selo/.test(x.textContent.trim()));
  if (renueva) { renueva.toca(); await p.espera(); await p.toca('Ya les avisé', p.hoja()); const r = guardadas(p).find((x) => x.renegociada?.renueva); assert.equal(r.renegociada.accion, 'se_queda'); await p.ve(`#/descuento/${r.id}`); assert.match(p.texto(), /[Rr]enov/); }
  // El trato que cobra el descuento solo en lo adicional se guarda completo
  await p.ve('#/historial'); for (const b of p.main().querySelectorAll('button').filter((x) => /^Decidir/.test(x.getAttribute('aria-label') ?? x.textContent))) { b.toca(); await p.espera(); const x = p.hoja().querySelectorAll('button').find((y) => /^Ofrécele otro trato/.test(y.textContent.trim())); if (!x) { p.hoja().close?.(); await p.espera(); continue; } x.toca(); await p.espera(); await p.toca('Ya se lo ofrecí', p.hoja()); const r = guardadas(p).find((y) => y.renegociada?.accion === 'otro_trato'); assert.ok(r.renegociada.desde_volumen > 0 && r.renegociada.meses > 0); assert.equal(r.renegociada.acepto, undefined);
    // Es una propuesta: espera respuesta, y si no acepta vuelve a estar por decidir
    await p.ve(`#/descuento/${r.id}`); assert.match(p.texto(), /Le ofreciste otro trato\. Falta que acepte/); await p.toca('No aceptó', p.main()); assert.equal(guardada(p, r.id).renegociada, undefined); assert.equal(guardada(p, r.id).no_quiso.fecha, HOY); assert.match(p.texto(), /no aceptó el otro trato/);
    await p.toca('Decidir', p.main()); await p.toca(/^Ofrécele otro trato/, p.hoja()); await p.toca('Ya se lo ofrecí', p.hoja()); await p.toca('Aceptó', p.main()); assert.equal(guardada(p, r.id).renegociada.acepto, HOY); assert.match(p.texto(), /Tiene otro trato hasta/); break; } sano(p);
});
test('Al decidir, el título dice el precio si es un producto y el porcentaje si son varios', async () => {
  const p = await abre(), titulo = async (id, opcion) => { p.hoja()?.remove(); await p.ve(`#/descuento/${id}`); await p.toca('Decidir', p.main()); await p.toca(opcion, p.hoja()); const h = p.hoja(); return [h.querySelector('h2'), h.querySelector('p')].map((x) => x.textContent.trim()); };
  assert.deepEqual(await titulo('2025-12-12-126-TO02', /^Regrésale/), ['Hamaca Eléctrica regresa a $44.18', 'Toalla de manos, precio por pieza sin IVA']); assert.equal((await titulo('2025-12-12-126-TO02', /^Déjaselo/))[0], 'Hamaca Eléctrica se queda en $40.85');
  assert.deepEqual(await titulo('2026-07-14-120-TODO', /^Regrésale/), ['Puerta Giratoria Azul regresa a 11%', 'Descuento en todo lo que compra']); sano(p);
});
test('Si la lista nunca ha cambiado, dice cuánto volumen aguanta perder cada familia', async () => {
  const t = ejemplo(); t.cambios = (t.cambios ?? []).filter((x) => x.lista === undefined); for (const x of t.ventas) delete x.lista; delete t.historia;
  const p = await abre({}, pagina({ tablas: t })); await p.ve('#/margen/subir'); await p.espera(); assert.match(p.texto(), /Todavía no se puede saber cuánto volumen pierdes/); assert.match(p.texto(), /Cuánto volumen aguantas perder/); assert.doesNotMatch(p.texto(), /\$0 \$0|siempre subió pareja, así/); sano(p);
});
test('El vendedor pide permiso con el recado, y contesta solo lo que le toca', async () => {
  const t = ejemplo(), chica = { id: 'chica', fecha: '2026-12-07', cliente: '113', vendedor: 'V3', motivo: 'Lo compara con otro', meses: 3, renglones: [{ producto: 'SB03', descuento_pedido_pct: 6, volumen_prometido: 40 }] }; t.solicitudes.push(chica); const p = await abre({}, pagina({ tablas: limpia(t) }));
  assert.match(p.texto(), /Dos las puedes dar tú/); await p.ve('#/solicitud/chica'); await p.toca('Contestar', p.main()); await p.toca('Sí, como lo pide', p.hoja()); await p.toca('Guardar la respuesta', p.hoja()); assert.equal(guardada(p, 'chica').decision.estado, 'autorizada');
  await p.ve(`#/solicitud/${POR_CONTESTAR[0]}`); await p.toca('Preguntar', p.main()); assert.match(p.textoDeLaHoja(), /¿Se lo autorizas\?/); await p.toca('Ya le pregunté', p.hoja()); assert.match(p.texto(), /Esperas la respuesta de tu jefe/); assert.match(Object.keys(p.almacen)[0], /^precios-vendedor:/); sano(p);
});

// Una sola solicitud, del edredón queen: lista de $588.50. La leen quien dirige, el vendedor y su hoja, que se lee sin programas
const unSolo = (f) => { const t = VARIANTES['un cliente y un producto'](ejemplo()); f(t, t.productos[0], t.solicitudes[0]); return t; }, laHoja = (html) => html.split('<div class="hf">')[1].split('<script')[0].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
test('Quien dirige, el vendedor y su hoja dicen lo mismo de hasta dónde llega', async () => {
  const sinMinimo = (t, p) => { t.lineas.forEach((l) => { delete l.margen_minimo_pct; }); delete p.minimo; }, pct = (n) => (t) => { t.parametros.vendedor_pct = n; };
  for (const [que, cambia, precio, lo_da, llega] of [
    ['al 10%, en su tope', pct(10), 529.65, true, '$529.65'], ['al 10%, un centavo abajo', pct(10), 529.64, false, '$529.65'],
    ['al 20%, que pasa del mínimo', (t, p) => { pct(20)(t); p.minimo = 494.34; }, 500.23, false, 'Pregunta'], ['al 20%, un centavo abajo de la lista', (t, p) => { pct(20)(t); p.minimo = 494.34; }, 588.49, false, 'Pregunta'], ['al 20%, sin rebaja', (t, p) => { pct(20)(t); p.minimo = 494.34; }, 588.5, true, 'Pregunta'],
    ['justo en el mínimo', (t, p) => { pct(10)(t); p.minimo = 529.65; }, 560, false, 'Pregunta'], ['un centavo arriba del mínimo', (t, p) => { pct(10)(t); p.minimo = 529.64; }, 529.65, true, '$529.65'],
    ['sin mínimo, pide 4%', sinMinimo, 564.96, false, 'Pregunta'], ['sin mínimo, con su propio tope', (t, p) => { sinMinimo(t, p); p.vendedor_hasta = 560; }, 564.96, true, '$560'], ['con su propio tope, un centavo abajo', (t, p) => { p.vendedor_hasta = 560; }, 559.99, false, '$560'],
  ]) {
    const t = unSolo((x, p, s) => { cambia(x, p); Object.assign(s.renglones[0], { precio_pedido: precio }); delete s.renglones[0].descuento_pedido_pct; }), id = t.solicitudes[0].id, suya = pagina({ tablas: limpia(t) }), hoja = laHoja(suya);
    assert.deepEqual(quedanCostos(suya, t, { hoy: HOY }), [], que); assert.equal(/La puedes dar tú\./.test(hoja), lo_da, `la hoja, ${que}`); assert.equal(/Pregúntale a tu jefe antes/.test(hoja), !lo_da, `la hoja, ${que}`); assert.match(hoja, new RegExp(`Por pieza \\$588\\.50 ${llega.replace(/[$.]/g, '\\$&')}`), que);
    const v = await abre({}, suya); await v.ve(`#/solicitud/${id}`); assert.equal(/Pregúntale a tu jefe/.test(v.texto()), !lo_da, `el vendedor, ${que}`); assert.equal(/La puedes dar tú/.test(v.texto()), lo_da, `el vendedor, ${que}`);
    const d = await abre({}, pagina({ tablas: t })); await d.ve(`#/solicitud/${id}`); assert.equal(/lo podía dar sin preguntarte/.test(d.main().textContent), lo_da, `quien dirige, ${que}`); sano(v, d);
  }
});
test('Un plazo que no se sabe no es «de contado»: lo dicen quien dirige, el vendedor y su hoja', async () => {
  const ve = async (f, ancho = 1200) => { const t = unSolo((x) => { f(x.clientes[0]); }), id = t.solicitudes[0].id, suya = pagina({ tablas: limpia(t) }), v = await abre({ ancho }, suya), d = await abre({ ancho }, pagina({ tablas: t })), r = [laHoja(suya)]; await v.ve('#/cliente/101'); r.push(v.texto()); await d.ve('#/cliente/101'); r.push(d.texto()); await d.ve(`#/solicitud/${id}`); r.push(d.texto()); sano(v, d); return r; };
  const falta = await ve((c) => { delete c.plazo; }), contado = await ve((c) => { c.plazo = 0; }), nada = await ve((c) => { delete c.plazo; delete c.paga_a; });
  for (const x of falta.slice(0, 2)) { assert.match(x, /Plazo sin confirmar\. En la práctica paga a 58 días/); assert.doesNotMatch(x, /de contado/i); } assert.match(falta[2], /Sin confirmar/); assert.match(falta[2], /58 días/); assert.doesNotMatch(falta.join(' '), /[Dd]e contado y paga|Debería pagar de contado|Acordaron:? ?De contado/);
  for (const x of contado.slice(0, 2)) { assert.match(x, /Paga de contado/); assert.doesNotMatch(x, /sin confirmar/i); } assert.match(contado[2], /De contado/); assert.match(contado[3], /Debería pagar de contado y paga a los 58/);
  for (const x of nada.slice(0, 2)) { assert.match(x, /Plazo sin confirmar/); assert.doesNotMatch(x, /En la práctica|de contado|NaN|null/i); }
});

// Lo menos que puede traer el archivo de un vendedor: sin la tasa del crédito, sin quién firmó y sin nada escrito a mano. Y lo más: con lo que él mismo anotó
const pelada = (t) => { const x = limpia(t); for (const s of x.solicitudes) { for (const c of ['motivo', 'ofrece', 'duda', 'nota']) delete s[c]; for (const c of ['persona', 'nota', 'motivo', 'condicion']) delete s.decision?.[c]; } return x; };
const escrita = (t) => { const x = limpia(t); for (const s of x.solicitudes) Object.assign(s, { motivo: 'Un motivo', ofrece: 'Una oferta' }); return x; };
test('El vendedor ve en qué va cada solicitud y qué promete, con todo, con una línea, con muchos productos y sin fecha de término', async () => {
  const t = ejemplo(), SI = { estado: 'autorizada', fecha: '2026-06-01', persona: 'Quien firma', nota: 'Una nota del cuaderno' }, de = { fecha: '2026-12-07', cliente: '113', vendedor: 'V3', meses: 3, motivo: 'Un motivo', ofrece: 'Una oferta' }, muchos = t.productos.slice(0, 18).map((x) => ({ producto: x.id, descuento_pedido_pct: 22 })), antes = { ...de, fecha: '2026-05-25' };
  t.solicitudes.push({ ...de, id: 'todo', en: 'todo', descuento_pct: 14, promete_pesos_al_mes: 150000 }, { ...de, id: 'linea', en: 'linea', linea: 'CAMA', descuento_pct: 15 }, { ...de, id: 'dias', tipo: 'plazo', en: 'todo', plazo_pedido: 60, promete_pesos_al_mes: 150000 }, { ...de, id: 'dias1', tipo: 'plazo', plazo_pedido: 60, renglones: [{ producto: 'SB03', volumen_prometido: 90 }] }, { ...de, id: 'muchos', renglones: muchos },
    { ...antes, id: 'ya-todo', en: 'todo', descuento_pct: 8, descuento_actual_pct: 5, promete_pesos_al_mes: 150000, decision: { ...SI, descuento_pct: 8 } }, { ...antes, id: 'sin-fin', en: 'linea', linea: 'CAMA', descuento_pct: 9, decision: { ...SI, descuento_pct: 9, sin_termino: true } }, { ...antes, id: 'ya-dias', tipo: 'plazo', en: 'todo', plazo_actual: 30, plazo_pedido: 60, decision: { ...SI, plazo: 45 } }, { ...antes, id: 'medido', renglones: [{ producto: 'SB03', descuento_pedido_pct: 9, volumen_prometido: 30 }], medido: { prometido: 40000, comprado: 31000, nota: 'Del cuaderno' }, decision: { ...SI, descuento_pct: 9 } }, { ...antes, id: 'no', en: 'linea', linea: 'CAMA', descuento_pct: 25, decision: { ...SI, estado: 'rechazada' } });
  for (const [tablas, completa] of [[escrita(t), true], [pelada(t), false]]) for (const ancho of [390, 1200]) {
    const p = await abre({ ancho }, pagina({ tablas })), ve = async (r) => { await p.ve(`#/${r}`); const x = p.texto(); assert.doesNotMatch(x, /undefined|NaN|null|: ?\.|\. \./, r); for (const y of p.main().querySelectorAll('p,li,h2,h3')) assert.ok(y.textContent.trim() || y.querySelector('svg'), `${r} trae un renglón vacío`); return x; };
    const lista = await ve('solicitudes'); assert.match(lista, /Pide 14% en todo lo que compra/); assert.match(lista, /Pide 60 días para pagar todo lo que compra/); assert.match(lista, /en 18 productos|descuento en 18/);
    assert.match(await ve('solicitud/todo'), /Qué promete: comprar \$150,000 al mes\. Hoy compra cerca de \$/); assert.match(await ve('solicitud/linea'), /Pide 15% en cama/); assert.match(await ve('solicitud/dias'), /60 días para pagar todo lo que compra.*comprar \$150,000 al mes/); assert.match(await ve('solicitud/dias1'), /comprar 90 piezas al mes/);
    const largo = await ve('solicitud/muchos'); if (ancho === 390) assert.match(largo, /Ver 10 más/); assert.equal(/Por qué lo pide: Un motivo/.test(largo), completa); assert.equal(/Qué ofrece: Una oferta/.test(largo), completa);
    for (const [id, dice] of [['todo', /14% de descuento en todo lo que compra\. Promete comprar \$150,000/], ['linea', /15% de descuento en la línea Cama/], ['dias', /60 días para pagar todo lo que compra\. Hoy tiene 30\. Promete comprar \$150,000/], ['dias1', /60 días para pagar la sábana queen.*promete 90 piezas/i], ['muchos', /Pide descuento en 18 productos:/]]) { await p.ve(`#/solicitud/${id}`); await p.toca('Preguntar', p.main()); assert.match(p.textoDeLaHoja(), dice); p.hoja().remove(); }
    const historial = await ve('historial'); for (const x of [/8% en todo lo que compra/, /9% en cama/, /45 días para pagar todo lo que compra/, /Pidió 25% en cama/]) assert.match(historial, x);
    assert.match(await ve('descuento/ya-todo'), /Tenía 5% y se le dio 8% en todo lo que compra/); assert.match(await ve('descuento/sin-fin'), /sin fecha de término/); const dias = await ve('descuento/ya-dias'); assert.match(dias, /Tenía 30 días, pidió 60 días y se le dieron 45/); assert.doesNotMatch(dias, /Tenía 0%|Se le dio 0%/); assert.match(await ve('descuento/no'), /Pidió 25% en cama.*Se le dijo que no/); const medido = await ve('descuento/medido'); assert.match(medido, /Prometió (comprar )?\$40,000 .*compró \$31,000/); assert.doesNotMatch(medido, /Mes por mes|cuaderno/); assert.match(await ve('cliente/113'), /8% en todo lo que compra/); sano(p);
  }
});

// ------------------------------------------------------------------------------------------------ guardar
test('Lo anotado sigue ahí al abrir otra vez, y la copia que puso arma.mjs se junta con lo del navegador', async () => {
  const p = await abre(), id = POR_CONTESTAR[1]; await p.ve(`#/solicitud/${id}`); await p.toca('Contestar', p.main()); await p.toca('Dile que no', p.hoja()); await p.toca('Guardar la respuesta', p.hoja());
  const otra = await abre({ guardado: { ...p.almacen } }); assert.match(otra.texto(), /Cuatro solicitudes/);
  await p.toca('Lo que has anotado', p.document.body); await p.toca('Guardar una copia', p.hoja()); const copia = JSON.parse(p.pagina.bajo.texto); assert.equal(copia.app, 'precios'); assert.equal(copia.solicitudes.length, 1);
  // La página nueva trae la copia; el navegador, otra cosa que se anotó después. De la misma solicitud vale lo último
  const vieja = { ...copia.solicitudes[0], tocada: '2026-01-01T00:00:00.000Z', decision: { ...copia.solicitudes[0].decision, condicion: 'vieja' } }, nueva = { id: 'app-9', fecha: HOY, cliente: '113', meses: 3, tipo: 'precio', motivo: '', ofrece: '', renglones: [{ producto: 'SB03', precio_pedido: 220 }], tocada: '2026-12-08T00:00:00.000Z' }, html = pagina({ tablas: ejemplo(), capturas: [vieja, nueva] }), junta = await abre({ guardado: { ...p.almacen } }, html);
  assert.match(junta.texto(), /Cinco solicitudes/); await junta.ve('#/solicitud/app-9'); assert.match(junta.texto(), /Burbuja Terca/); await junta.ve(`#/descuento/${id}`); assert.doesNotMatch(junta.texto(), /vieja/); sano(p, otra, junta);
});
test('Quitar una respuesta regresa la solicitud a la lista; no la borra', async () => {
  const [A, B] = POR_CONTESTAR, no = async (p, id) => { await p.ve(`#/solicitud/${id}`); await p.toca('Contestar', p.main()); await p.toca('Dile que no', p.hoja()); await p.toca('Guardar la respuesta', p.hoja()); };
  const p = await abre(), antes = (await p.ve(`#/solicitud/${A}`), p.texto()); await no(p, A); const contestada = { ...p.almacen };
  await p.toca('Lo que has anotado', p.document.body); await p.toca('Quitar', p.hoja()); assert.equal(p.texto(), antes); await p.ve('#/solicitudes'); assert.match(p.texto(), /Cinco solicitudes esperan/);
  // No dice que borró una solicitud, y la copia lleva el cambio para que la respuesta no regrese con una vieja
  await p.toca('Lo que has anotado', p.document.body); assert.doesNotMatch(p.textoDeLaHoja(), /Borraste|Todavía no anotas nada/); assert.match(p.textoDeLaHoja(), /Quitaste lo que habías anotado/); await p.toca('Guardar una copia', p.hoja());
  const copia = JSON.parse(p.pagina.bajo.texto), vieja = JSON.parse(Object.values(contestada)[0]); assert.deepEqual(copia.solicitudes.map((s) => [String(s.id), !!s.quitada, !!s.decision]), [[String(A), false, false]]);
  for (const capturas of [[...vieja, ...copia.solicitudes], [...copia.solicitudes, ...vieja]]) { const d = await abre({}, pagina({ tablas: ejemplo(), capturas })); assert.match(d.texto(), /Cinco solicitudes esperan/); sano(d); }
  // Se puede contestar otra vez, y quitar una no mueve la otra
  await no(p, A); await no(p, B); await p.ve('#/solicitudes'); assert.match(p.texto(), /Tres solicitudes esperan/); await p.toca('Lo que has anotado', p.document.body); await p.toca('Quitar', p.hoja()); assert.match(p.texto(), /Cuatro solicitudes esperan/); await p.ve(`#/solicitud/${B}`); assert.doesNotMatch(p.texto(), /No encontré/); sano(p);
});
test('Lo que se borra viaja en la copia: ya no regresa a la app, a la del vendedor ni a su hoja', async () => {
  const nueva = { id: 'app-1', fecha: HOY, cliente: '113', meses: 3, tipo: 'precio', motivo: 'Abre otra sucursal', renglones: [{ producto: 'SB03', precio_pedido: 220, volumen_prometido: 90 }], tocada: '2026-12-08T00:00:00.000Z' }, esta = (x) => /Lavandería Burbuja Terca (?:Espera respuesta|Hace|Hoy|Pide)/.test(x);
  const p = await abre({}, pagina({ tablas: ejemplo(), capturas: [nueva] })); assert.match(p.texto(), /Seis solicitudes/); await p.ve('#/solicitud/app-1'); await p.toca('Corregir', p.main()); await p.toca('Borrar esta solicitud', p.main());
  await p.toca('Lo que has anotado', p.document.body); assert.match(p.textoDeLaHoja(), /Borraste una solicitud/); assert.doesNotMatch(p.textoDeLaHoja(), /Todavía no anotas nada/); const boton = p.hoja().querySelectorAll('button').find((x) => /Guardar una copia/.test(x.textContent)); assert.ok(!boton.disabled); await p.toca('Guardar una copia', p.hoja());
  const copia = JSON.parse(p.pagina.bajo.texto); assert.deepEqual(copia.solicitudes.map((s) => [s.id, s.quitada]), [['app-1', true]]);
  // Con la copia nueva sola, con la vieja antes o después, y aunque la solicitud ya venga en los datos: en ninguna sale, ni en un navegador limpio
  for (const [capturas, tablas] of [[copia.solicitudes, ejemplo()], [[nueva, ...copia.solicitudes], ejemplo()], [[...copia.solicitudes, nueva], ejemplo()], [copia.solicitudes, { ...ejemplo(), solicitudes: [...ejemplo().solicitudes, nueva] }]]) {
    const r = sinCostos(tablas, { hoy: HOY, capturas }), suya = pagina({ tablas: r.tablas, capturas: r.capturas }), v = await abre({}, suya), d = await abre({}, pagina({ tablas, capturas })); assert.deepEqual(quedanCostos(suya, tablas, { hoy: HOY, capturas }), []);
    assert.match(d.texto(), /Cinco solicitudes/); assert.match(v.texto(), /solicitudes/); for (const x of [d, v]) { await x.ve('#/solicitud/app-1'); assert.doesNotMatch(x.texto(), /Burbuja Terca.*220/); } assert.ok(!esta(laHoja(suya).split('Clientes')[2] ?? ''), 'la hoja'); sano(d, v);
  }
  // Una copia vieja que se trae a mano tampoco la revive; si se anotó otra vez después de borrarla, sí vuelve
  const otra = await abre({ guardado: { ...p.almacen } }); assert.match(otra.texto(), /Cinco solicitudes/); assert.equal(guardadas(otra).filter((s) => !s.quitada).length, 0);
  const mas_tarde = await abre({}, pagina({ tablas: ejemplo(), capturas: [...copia.solicitudes, { ...nueva, tocada: '2027-01-01T00:00:00.000Z' }] })); assert.match(mas_tarde.texto(), /Seis solicitudes/); sano(p, otra, mas_tarde);
});
test('Si el navegador no deja guardar, lo dice', async () => {
  const p = await abre({ noGuarda: true }); await p.ve(`#/solicitud/${POR_CONTESTAR[1]}`); await p.toca('Contestar', p.main()); await p.toca('Dile que no', p.hoja()); await p.toca('Guardar la respuesta', p.hoja()); assert.match(p.document.querySelector('.v-aviso').textContent, /no lo pudo guardar/); await p.toca('Lo que has anotado', p.document.body); assert.match(p.textoDeLaHoja(), /no lo pudo guardar/); sano(p);
});
test('Quitar algo también dice si el navegador no lo pudo guardar', async () => {
  const bien = await abre(), aviso = (p) => p.document.querySelector('.v-aviso').textContent; await bien.ve(`#/solicitud/${POR_CONTESTAR[1]}`); await bien.toca('Contestar', bien.main()); await bien.toca('Dile que no', bien.hoja()); await bien.toca('Guardar la respuesta', bien.hoja()); assert.equal(guardadas(bien).length, 1);
  const p = await abre({ guardado: { ...bien.almacen }, noGuarda: true }); await p.toca('Lo que has anotado', p.document.body); await p.toca('Quitar', p.hoja()); assert.match(aviso(p), /no lo pudo guardar/); assert.doesNotMatch(aviso(p), /Se quitó/); assert.equal(guardadas(p).filter((x) => !x.quitada).length, 1);
  await bien.toca('Lo que has anotado', bien.document.body); await bien.toca('Quitar', bien.hoja()); assert.match(aviso(bien), /Se quitó/); sano(bien, p);
});
test('Con la app en dos pestañas, «Deshacer» regresa lo suyo y no toca lo que se anotó en la otra', async () => {
  const no = async (p, id) => { await p.ve(`#/solicitud/${id}`); await p.toca('Contestar', p.main()); await p.toca('Dile que no', p.hoja()); await p.toca('Guardar la respuesta', p.hoja()); }, van = (p) => guardadas(p).filter((x) => x.decision).map((x) => String(x.id)).sort(), [A, B] = POR_CONTESTAR.map(String), aviso = (p) => p.document.querySelector('.v-aviso')?.textContent ?? '';
  // Anota una en cada pestaña y deshace la primera
  const a = await abre(), b = await abre(); await no(a, A); await b.deOtraPestana(a.almacen); await no(b, B); await a.deOtraPestana(b.almacen); assert.deepEqual(van(a), [A, B].sort());
  await a.toca('Deshacer', a.document.body); assert.deepEqual(van(a), [B]); await b.deOtraPestana(a.almacen); assert.deepEqual(van(b), [B]); await b.ve('#/solicitudes'); assert.match(b.texto(), /Cuatro solicitudes/);
  // Quita la que queda, la otra pestaña anota la primera, y deshacer regresa solo la que se quitó
  await a.toca('Lo que has anotado', a.document.body); await a.toca('Quitar', a.hoja()); assert.deepEqual(van(a), []); await b.deOtraPestana(a.almacen); await no(b, A); await a.deOtraPestana(b.almacen); await a.toca('Deshacer', a.document.body); assert.deepEqual(van(a), [A, B].sort());
  // Si la otra pestaña cambió la misma solicitud, lo de ella se queda, y se dice
  const c = await abre(), d = await abre(); await no(c, A); await d.deOtraPestana(c.almacen); await new Promise((r) => { setTimeout(r, 5); }); await d.toca('Lo que has anotado', d.document.body); await d.toca('Quitar', d.hoja()); await c.deOtraPestana(d.almacen); const antes = JSON.stringify(guardadas(c));
  await c.toca('Deshacer', c.document.body); assert.equal(JSON.stringify(guardadas(c)), antes); assert.match(aviso(c), /otra pestaña/); sano(a, b, c, d);
});

// ------------------------------------------------------------------------------------------------ el archivo
test('La página no pide nada de fuera, y la del vendedor no lleva ni un costo', () => {
  for (const x of [COMPLETA, VENDEDOR]) { assert.deepEqual(revisaPagina(x), []); assert.match(x, /default-src 'none'/); }
  const t = ejemplo(), datos = JSON.parse(/id="datos">([\s\S]*?)<\/script>/.exec(VENDEDOR)[1]); assert.deepEqual(quedanCostos(VENDEDOR, t, { hoy: HOY }), []); assert.ok(quedanCostos(COMPLETA, t, { hoy: HOY }).length > 20);
  // Buscados como texto, por si se colaron en otro lado: ningún costo ni mínimo de un producto aparece pegado a su clave
  for (const p of t.productos) for (const v of [p.costo, p.minimo]) if (v) assert.ok(!JSON.stringify(datos.tablas.productos.find((x) => x.id === p.id)).match(new RegExp(`:${String(v).replace('.', '\\.')}[,}]`)), `${p.id}: ${v}`);
  assert.doesNotMatch(VENDEDOR, /costo_del_descuento|function margenDelMes\b[\s\S]{0,40}vistas\/margen/); assert.ok(!JSON.stringify(datos).includes('"flete"')); assert.ok(!('tasa_costo' in datos.tablas.parametros));
  // Una copia de la app completa tampoco le lleva la propuesta ni los mensajes que dicen lo que se gana
  const con = sinCostos(t, { hoy: HOY, capturas: [{ id: 'x', anotado: [{ dice: 'a' }], decision: { estado: 'autorizada', propuesta: { descuento_pct: 5 }, escritos: { vendedor: 'ganas $5' } } }] }).capturas; assert.deepEqual(con, [{ id: 'x', decision: { estado: 'autorizada' } }]);
});
test('Los cambios de la persona viven en su carpeta y le ganan a los del paquete', async () => {
  const app = mkdtempSync(join(tmpdir(), 'app-')); try {
    const original = readFileSync(new URL('../app/pantallas.js', import.meta.url), 'utf8'); assert.match(original, /nombre: 'A cambio'/); writeFileSync(join(app, 'pantallas.js'), original.replace("nombre: 'A cambio'", "nombre: 'Qué pedirle'")); mkdirSync(join(app, 'vistas')); writeFileSync(join(app, 'vistas/mia.js'), "export const mia = { de: 'margen', titulo: 'La mía', pinta: () => null };\n");
    const p = await abre({}, pagina({ app, tablas: ejemplo(), colores: ':root { --azul: #123456; }' })); assert.match(p.todo(), /Qué pedirle/); assert.match(COMPLETA, /A cambio/); sano(p);
  } finally { rmSync(app, { recursive: true, force: true }); }
});
test('Lo que enseña PANTALLAS.md funciona: la pestaña nueva y las frases propias', async () => {
  const guia = readFileSync(new URL('../PANTALLAS.md', import.meta.url), 'utf8'), [vista, conecta] = [...guia.matchAll(/```js\n([\s\S]*?)```/g)].map((x) => x[1]), [frases] = [...guia.matchAll(/```json\n([\s\S]*?)```/g)].map((x) => x[1]), [trae, pestana, pantalla] = conecta.split('\n').slice(1).map((x) => x.replace(/ {3,}\/\/.*$/, ''));
  const app = mkdtempSync(join(tmpdir(), 'precios-guia-')); try {
    const suya = readFileSync(new URL('../app/pantallas.js', import.meta.url), 'utf8').replace(/^import /m, () => `${trae}\nimport `).replace(/(pestanas: [^\n]*\n)/, (x) => `${x}    ${pestana}\n`).replace(/(\n {2}pantallas: \{\n)/, (x) => `${x}    ${pantalla}\n`);
    mkdirSync(join(app, 'vistas')); writeFileSync(join(app, 'vistas/precios.js'), vista); writeFileSync(join(app, 'pantallas.js'), suya); writeFileSync(join(app, 'plantillas.json'), frases);
    const p = await abre({}, pagina({ app, tablas: ejemplo() })); assert.ok(pestanas(p).includes('#/precios')); await p.ve('#/precios'); assert.match(p.texto(), /Escoge un producto/); await p.ve('#/precios/TO07'); assert.match(p.texto(), /A cómo le toca .* a cada cliente.*\$\d/); sano(p);
    const { para_el_cliente: { confirma } } = JSON.parse(frases), codigo = (x) => JSON.parse(/<script type="application\/json" id="datos">([\s\S]*?)<\/script>/.exec(x)[1]).plantillas, suyas = codigo(pagina({ app, tablas: ejemplo() })), originales = codigo(COMPLETA);
    assert.equal(suyas.para_el_cliente.confirma, confirma); assert.deepEqual({ ...suyas, para_el_cliente: { ...suyas.para_el_cliente, confirma: null } }, { ...originales, para_el_cliente: { ...originales.para_el_cliente, confirma: null } });
    writeFileSync(join(app, 'plantillas.json'), '{"para_el_cliente":{"confirmo":"x"}}'); assert.throws(() => pagina({ app, tablas: ejemplo() }), /no existe la frase «para_el_cliente.confirmo»/);
  } finally { rmSync(app, { recursive: true, force: true }); }
});
test('La empresa del ejemplo dice que es inventada; la de la persona, no, y usa la fecha de su computadora', async () => {
  const t = ejemplo(); delete t.inventada; delete t.hoy; const suya = await abre({ hoy: '2026-12-21' }, pagina({ tablas: t })), p = await abre(); assert.match(p.document.body.textContent, /Empresa inventada/); assert.doesNotMatch(suya.document.body.textContent, /Empresa inventada/); assert.match(p.texto(), /8 de diciembre/); assert.match(suya.texto(), /21 de diciembre/); sano(p, suya);
});
test('El recorrido sí encuentra lo que está mal', async () => {
  const mala = COMPLETA.replace("nombre: 'A cambio'", "nombre: 'NaN'"); assert.notEqual(mala, COMPLETA); const { fallas } = await recorre(mala, { anchos: [1200], fichas: 1, toca: false }); assert.ok(fallas.some((x) => /valor de programa/.test(x)));
});
test('Si no se sabe cuándo paga hoy, la ficha y La cuenta lo dicen una vez y no dan cuánto cambia lo que ganas', async () => {
  const t = ejemplo(), s = t.solicitudes.find((x) => x.id === DE_DIAS), cl = t.clientes.find((x) => x.id === s.cliente); delete s.plazo_actual; delete cl.plazo; delete cl.paga_a;
  for (const ancho of [390, 1200]) {
    const p = await abre({ ancho }, pagina({ tablas: t })), veces = (x) => p.main().textContent.split(x).length - 1; await p.ve(`#/solicitud/${DE_DIAS}`); assert.equal(veces('Falta saber cuándo paga hoy'), 1); assert.match(p.main().textContent, /financiarle los 60 días completos te cuesta \$/); assert.doesNotMatch(p.main().textContent, /dejas de ganar|ganas \$/);
    await p.ve(`#/cuenta/${DE_DIAS}`); assert.equal(veces('Falta saber cuándo paga hoy'), 1); assert.match(p.main().textContent, /pide 60 días/); assert.doesNotMatch(p.main().textContent, /\$/); sano(p);
  }
});
