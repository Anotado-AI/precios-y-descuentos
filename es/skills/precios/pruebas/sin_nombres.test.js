// Ninguna orden del paquete enseña el nombre de un cliente, de un vendedor ni de otra persona mientras quien usa la app no lo permita. Tampoco cuando falla.
import { test as prueba } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { RESERVADO, delReporte, esClave, nombreDeArchivo, nombreDeHoja, sale, titulo, trato } from '../herramientas/ensena.mjs';
import { nombrador, ponRespuestas, quienEs } from '../herramientas/nombres.mjs';

// mi_app.mjs corre estas pruebas, y estas pruebas corren mi_app.mjs: la segunda vez se saltan, o no acabarían nunca
const ADENTRO = process.env.PRECIOS_SIN_NOMBRES === '1', test = (nombre, f) => prueba(nombre, { skip: ADENTRO }, f); test.after = prueba.after;
const PAQUETE = fileURLToPath(new URL('..', import.meta.url)), EJEMPLO = JSON.parse(readFileSync(join(PAQUETE, 'ejemplo/empresa.json'), 'utf8')), plano = (t) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const raiz = mkdtempSync(join(tmpdir(), 'sin-nombres-')); test.after(() => rmSync(raiz, { recursive: true, force: true }));

/** Los datos de ejemplo, con lo que trae una empresa de verdad: un cliente sin dar de alta, una clave que es un nombre, un RFC, un teléfono y comentarios que nombran a todos. */
function datos(cambia = () => {}) {
  const t = structuredClone(EJEMPLO); delete t.hoy; delete t.inventada; delete t.nota; t.datos_hasta = '2026-11-30'; t.usuario = 'Leocadia Zurcido';
  Object.assign(t.clientes[0], { rfc: 'HNC010203AB1', contacto: 'Petronila Ostoja', telefono: '55 5555 0101', correo: 'compras@nubecuadrada.example' });
  t.clientes.push({ id: 'FONDA MURCIÉLAGO', nombre: 'Fonda El Murciélago Bailarín, S.A. de C.V.', vendedor: 'Tiburcio Guayabo', plazo: 15 });
  t.ventas.push({ fecha: '2026-10-04', cliente: 'FONDA MURCIÉLAGO', producto: 'MN01', cantidad: 40, importe: 800 }, { fecha: '2026-11-04', cliente: 'Merendero Pingüino Azteca', producto: 'MN01', cantidad: 40, importe: 800 });
  // Un producto y una línea que se hacen para un cliente, y una clave de producto que es un nombre
  t.productos.find((p) => p.id === 'TO01').nombre = 'Toalla con logotipo Burbuja Terca'; const suya = t.lineas[1].id; t.lineas[1].nombre = 'Maquila para Hotel Nube Cuadrada'; for (const x of [...t.productos, ...t.solicitudes]) if (x.linea === suya) x.linea = 'NUBE CUADRADA'; t.lineas[1].id = 'NUBE CUADRADA';
  t.productos.push({ ...t.productos.find((p) => p.id === 'MN01'), id: 'CANGREJO FORMAL', clave: 'CANGREJO FORMAL', nombre: 'Mantel del Cangrejo' }); t.ventas.push({ fecha: '2026-11-05', cliente: '113', producto: 'CANGREJO FORMAL', cantidad: 4, importe: 80, folio: 'Burbuja Terca' });
  t.control = []; const s = t.solicitudes; s[1].decision.condicion = 'Ya cumplió, dice Tiburcio. Los de la Burbuja Terca hablaron con Wendoline Ostoja al 55 5555 0101'; s[1].motivo = 'Me lo pidió doña Petronila, de NUBE CUADRADA'; s[3].duda = '¿Le cuenta lo del Cangrejo?'; s[8].decision.persona = 'Fulgencia Pantufla';
  s.push({ id: '2026-09-02-FONDA MURCIÉLAGO-MN01', fecha: '2026-09-02', cliente: 'FONDA MURCIÉLAGO', vendedor: 'Tiburcio Guayabo', meses: 2, ofrece: 'El Murciélago quiere surtir a su hermano', renglones: [{ producto: 'MN01', descuento_pedido_pct: 12, volumen_prometido: 60 }], decision: { fecha: '2026-09-03', estado: 'autorizada', persona: 'Leocadia', meses: 2 } });
  // La app mete la condición en una frase suya, con minúscula y sin punto: ahí tampoco debe salir
  s.push({ id: 'sin-volumen', fecha: '2026-09-02', cliente: '101', vendedor: s[0].vendedor, meses: 2, renglones: [{ producto: 'SB03', descuento_pedido_pct: 6 }], decision: { fecha: '2026-09-03', estado: 'autorizada', persona: 'Leocadia', meses: 2, condicion: 'Wendoline pasa por el cheque con los de la Burbuja Terca.' } });
  cambia(t); return t;
}
const DE_NADIE = new Set('hotel club playa publico general salon eventos banquetes restaurante cabanas posada meson hostal hosteria estancia rancho retiro banos spa lavanderia gimnasio fonda merendero mantel puerta agua arena papel lunes formal costa azul rojos alto perdida siete tres cuatro pies cuadrado cuadrada redonda'.split(' '));
const PROHIBIDAS = [...new Set([...datos().clientes.map((c) => c.nombre), ...EJEMPLO.vendedores.map((v) => v.nombre), 'Merendero Pingüino Azteca', 'Tiburcio Guayabo', 'Petronila Ostoja', 'Wendoline', 'Fulgencia Pantufla', 'Leocadia Zurcido', 'Anacleto', 'nubecuadrada', 'HNC010203AB1'].flatMap((n) => plano(n).split(/[^a-z0-9ñ]+/)).filter((w) => w.length > 3 && !DE_NADIE.has(w)))], ENTERAS = ['nube cuadrada', 'ventana redonda', 'publico en general', '5555 0101', 'puerta giratoria', 'globo cuadrado'];
const seSale = (t) => { const p = plano(t); return [...PROHIBIDAS.filter((w) => new RegExp(`(?<![a-z0-9])${w}(?![a-z0-9])`).test(p)), ...ENTERAS.filter((x) => p.includes(x))]; };

function carpeta(nombre, { tablas = datos(), archivos = {} } = {}) {
  const c = join(raiz, nombre); mkdirSync(join(c, 'datos'), { recursive: true }); mkdirSync(join(c, 'entrada')); cpSync(PAQUETE, join(c, 'precios'), { recursive: true, filter: (x) => !/\.zip$/.test(x) });
  if (tablas) writeFileSync(join(c, 'datos/empresa.json'), typeof tablas === 'string' ? tablas : JSON.stringify(tablas)); for (const [k, v] of Object.entries(archivos)) writeFileSync(join(c, k), v); return c;
}
const corre = (c, ...a) => new Promise((si) => { const p = spawn(process.execPath, a, { cwd: c, timeout: 60000, env: { ...process.env, PRECIOS_SIN_NOMBRES: '1' } }); let t = ''; p.stdout.on('data', (x) => { t += x; }); p.stderr.on('data', (x) => { t += x; }); p.on('close', (n) => si({ orden: a.join(' '), estado: n, texto: t })); });
async function ninguna(ordenes) { const v = await Promise.all(ordenes); for (const { orden, texto } of v) { assert.ok(texto.trim(), `${orden} no dijo nada`); assert.deepEqual(seSale(texto), [], `${orden} enseñó un nombre:\n${texto.split('\n').filter((x) => seSale(x).length).slice(0, 4).join('\n').slice(0, 900)}`); } return v; }

const VENTAS = `Reporte de ventas de Hotel Nube Cuadrada y otros,,,,,,\nImpreso por: Tiburcio Guayabo,,,,,,\nFecha,Cve. cliente,Razón social,Agente,Artículo,Cant.,Subtotal\n04/11/2026,101,Hotel Nube Cuadrada,Ofelia Dobladillo,SB03,10,2300.50\n05/11/2026,102,Hotel Nube Cuadrada Costa,Ofelia Dobladillo,SB03,5,1150.25\n15/11/2026,113,Lavandería Burbuja Terca,Nicandro Ojal,TO01,cien Burbuja,900\n16/11/2026,113,Lavandería Burbuja Terca,Nicandro Ojal,TO01,,900\nTotal,,,,,,4350.75\n`;
const CUADERNO = `Fecha,Quién,Vendedor,Producto,Qué quedamos,Notas de Leocadia\n20/08/2026,Nube Cuadrada costa,Ofelia,SB03,"15% por 3 meses, promete 120 al mes. Petronila dice que sí",hablar con Anacleto\n22/08/2026,BURBUJA TERCA,NICANDRO,TO01,"24% EN TODO POR 70 MIL AL MES, AUTORIZO FULGENCIA",\n25/08/2026,Grillo surdo,Nicandro,CB01,"9% sin fecha de término",tel 55 5555 0101\n`;
const CRUZADA = `Artículo,Hotel Nube Cuadrada,Cangrejo Formal,Lagartija,Burbuja Terca,Total\nSB03,10,20,5,1,36\nTO01,100,250,50,10,410\n`;

const LISTA = 'LISTA DE PRECIOS MZO 2026 HOTEL NUBE CUADRADA,,\n"Precios en pesos, CON IVA INCLUIDO",,\nCve,Descripción,Precio\nSB03,Sábana queen,258\n';
test('Sin decir cuál, lee.mjs no abre nada: enseña qué archivos hay y pide escoger', async () => {
  const c = carpeta('escoge', { archivos: { 'entrada/Precios Hotel Nube Cuadrada.csv': LISTA, 'entrada/Ventas 2026.csv': VENTAS, 'entrada/zz cartera.pdf': 'x', 'entrada/~$Ventas 2026.csv': 'x' } });
  const [lista, uno, varios, no] = await ninguna([corre(c, 'precios/herramientas/lee.mjs'), corre(c, 'precios/herramientas/lee.mjs', '1'), corre(c, 'precios/herramientas/lee.mjs', '1', 'Ventas 2026.csv'), corre(c, 'precios/herramientas/lee.mjs', '9')]);
  assert.equal(lista.estado, 0); assert.match(lista.texto, /hay 3 archivos\. Todavía no abro ninguno/); assert.match(lista.texto, /1\. archivo 1\.csv, 1 KB\n +2\. Ventas 2026\.csv, 1 KB\n +3\. .*\.pdf, 1 KB\. No sé leer/); assert.match(lista.texto, /Pídele a la persona que le ponga otro/); assert.doesNotMatch(lista.texto, /SB03|Subtotal/);
  // Lo que decide sí se ve: de qué mes es la lista y si lleva IVA
  assert.match(uno.texto, /LISTA DE PRECIOS MZO 2026/); assert.match(uno.texto, /CON IVA INCLUIDO/); assert.doesNotMatch(uno.texto, /Subtotal/); assert.match(varios.texto, /CON IVA INCLUIDO[^]*Subtotal/); assert.equal(no.estado, 1); assert.match(no.texto, /No encuentro el archivo 9/);
  // La primera vez todavía no hay lista de clientes con qué reconocerlos
  const d = carpeta('escoge_primero', { tablas: null, archivos: { 'entrada/Precios Hotel Nube Cuadrada.csv': LISTA } }), [primera, abre] = await ninguna([corre(d, 'precios/herramientas/lee.mjs'), corre(d, 'precios/herramientas/lee.mjs', '1')]); assert.match(primera.texto, /un archivo\. Todavía no abro ninguno:\n +1\. archivo 1\.csv/); assert.match(abre.texto, /LISTA DE PRECIOS MZO 2026 · texto reservado/); assert.match(abre.texto, /CON IVA INCLUIDO/);
});
test('En el cuaderno se ven la columna de respuesta y lo que traía antes, sin que salga un nombre', async () => {
  const c = carpeta('respuesta', { archivos: { 'entrada/cuaderno.csv': 'Fecha,Cliente,Qué pide,Respuesta,Autorizó\n20/08/2026,Nube Cuadrada costa,"Traía 9%, quiere 12%",Sí,Leocadia\n22/08/2026,BURBUJA TERCA,"Traía Tiburcio el 8%, pide 15%","No, dice Petronila",Fulgencia\n' } });
  const [cols, todo] = await ninguna([corre(c, 'precios/herramientas/lee.mjs', '1'), corre(c, 'precios/herramientas/lee.mjs', '1', '--renglones')]);
  for (const x of ['Qué pide', 'Respuesta', 'Autorizó']) assert.ok(cols.texto.includes(x), `${x}\n${cols.texto}`); assert.match(todo.texto, /Traía 9%, quiere 12%/); assert.match(todo.texto, /Respuesta: Sí/);
});
test('Leer los archivos: ejemplos solo de lo que está en la lista, y los renglones sin nombres', async () => {
  const c = carpeta('leer', { archivos: { 'entrada/ventas.csv': VENTAS, 'entrada/cuaderno.csv': CUADERNO, 'entrada/cruzada.csv': CRUZADA, 'entrada/vacio.csv': '', 'entrada/pagina.xls': '<html><table><tr><td>Hotel Nube Cuadrada</td></tr></table>' } });
  writeFileSync(join(c, 'lee_mal.mjs'), "import { dimeReporte, lee } from './precios/herramientas/lee.mjs';\nconst prueba = (f) => { try { f(); } catch (e) { console.log(e.message); } };\nprueba(() => lee('entrada/ventas.csv', { columnas: { costo: 'Costo' } }));\nprueba(() => lee('entrada/ventas.csv', { encabezado: 4, columnas: { fecha: 'Fecha', costo: 'Costo' } }));\nprueba(() => lee('entrada/cruzada.csv', { columnas: { producto: 'Artículo', costo: 'Costo' } }));\nconst x = lee('entrada/ventas.csv', { columnas: { fecha: 'Fecha', cliente: 'Cve. cliente', cantidad: 'Cant.', importe: 'Subtotal' } }); console.log(dimeReporte('entrada/ventas.csv', x.reporte)); console.log(JSON.stringify(x.reporte));\nconst y = lee('entrada/cruzada.csv', { columnas: { producto: 'Artículo', cantidad: 2 } }); console.log(dimeReporte('cruzada', y.reporte), y.renglones.length);\n");
  const [todo, cuaderno, suyos, , mal] = await ninguna([corre(c, 'precios/herramientas/lee.mjs', '1', '2', '3', '4', 'entrada/ventas.csv'), corre(c, 'precios/herramientas/lee.mjs', 'entrada/cuaderno.csv', '--renglones'), corre(c, 'precios/herramientas/lee.mjs', 'entrada/ventas.csv', '--renglones', '4-7'), corre(c, 'precios/herramientas/lee.mjs', 'entrada/cruzada.csv', '--renglones', '1-9'), corre(c, 'lee_mal.mjs')]);
  for (const x of ['Cve. cliente: ', '101 | 102 | 113', 'SB03 | TO01', 'Trae nombres o datos de contacto', 'escrito a mano']) assert.ok(todo.texto.includes(x), `${x}\n${todo.texto}`);
  assert.match(cuaderno.texto, /Cliente 2/); assert.match(cuaderno.texto, /Cliente 13/); assert.match(cuaderno.texto, /15% por 3 meses, promete 120 al mes/); assert.match(cuaderno.texto, /24% EN TODO POR 70 MIL AL MES/); assert.match(cuaderno.texto, /9% sin fecha de término/);
  assert.match(suyos.texto, /Cve\. cliente: 101 \| Razón social: Cliente 1 \| Agente: Vendedor 1/); assert.match(mal.texto, /Me salté el renglón 6/); assert.match(mal.texto, /cruzada: Leí 2 renglones/);
});
test('Una línea, un estatus o una sucursal que nombra a alguien, y el texto que cae en una columna de cifras', async () => {
  const fila = (i, x = {}) => ({ Fecha: `2026-11-${String(i + 1).padStart(2, '0')}`, Clave: 'SB03', Cantidad: 5, Importe: 1000 + i, Sucursal: 'Matriz', Estatus: 'Vigente', 'Línea': 'Blancos', 'Tipo_docto': 'Venta', ...x }), raros = [{ Estatus: 'Cancelada por Wendoline Ostoja' }, { 'Línea': 'Maquila Merendero Pingüino Azteca' }, { Tipo_docto: 'Venta a Burbuja Terca' }, { Sucursal: 'Bodega de Petronila' }, { Cantidad: 'cinco para wendoline' }, { Importe: 'pagó Anacleto' }, { Fecha: 'burbuja terca' }, { Cantidad: 'Ana' }];
  const filas = [...raros, ...Array.from({ length: 22 }, () => ({}))].map((x, i) => fila(i, x)), hoja = (l) => [Object.keys(l[0]), ...l.map(Object.values)].map((x) => x.join(',')).join('\n'), c = carpeta('columnas', { archivos: { 'entrada/a.csv': hoja(filas), 'entrada/b.csv': hoja([...filas].reverse()) } });
  // El primer archivo los trae arriba, en los ejemplos; el segundo, en el último renglón
  const [arriba, abajo, todo] = await ninguna([corre(c, 'precios/herramientas/lee.mjs', '1'), corre(c, 'precios/herramientas/lee.mjs', '2'), corre(c, 'precios/herramientas/lee.mjs', '1', '--renglones', '1-40')]);
  for (const { texto } of [arriba, abajo, todo]) assert.doesNotMatch(texto, /\bAna\b/); assert.match(todo.texto, /Cantidad: texto reservado/); assert.match(todo.texto, /Estatus: texto reservado/); assert.match(todo.texto, /Estatus: Vigente/);
  // Un estado y un tipo de documento sí se ven: sin eso, no se sabe qué trae la columna. Una línea o una sucursal, no: pueden llamarse como alguien
  for (const x of ['Vigente', 'Venta']) assert.ok(arriba.texto.includes(x), `${x}\n${arriba.texto}`); assert.doesNotMatch(arriba.texto, /Blancos|Matriz/); assert.match(arriba.texto, /Línea: texto, 2 distintas\. Texto reservado/);
});
// Los archivos con que otra revisión encontró nombres a la vista: en la descripción, en un comentario, en el estatus, en el título de una columna y en el renglón que falla
test('El nombre de un cliente no sale por la descripción, un comentario, un estatus, una marca, un título ni un error', async () => {
  const L = 'Lavandería Burbuja Terca', archivos = Object.entries({
    linea: `Cliente,Linea,Venta\n${L},Maquila para lavandería burbuja terca,370\n${L},especial para ${L},120`, descripcion: `Cliente,SKU,Descripción,Importe\n${L},L-2,Caja con logotipo ${L},300`,
    nombre: `Nombre,SKU,Importe\n${L},L-2,300\nTaller Anacleto,H-3,150`, estatus: `Cliente,SKU,Estatus,Importe\n${L},XD2,cancelada por lavandería burbuja terca,250`, comentario: `Cliente,Comentario,Importe\n${L},se respetó precio a lavandería burbuja terca,350`,
    marca: `Cliente,Marca,Importe\n${L},${L},350`, titulo: `Folio,Fecha,Importe,${L}\nF1,2026-11-12,100,200`, total: `Folio,Cliente,Fecha,Importe\nF1,101,2026-11-12,100\nTotal ${L},,,100\n${L},,ayer Anacleto,cien`, error: `Folio,Fecha,Importe\n${L},,\nF1,2026-11-12,100\n,cuando pagó ${L},100`,
  }).map(([k, v]) => [`entrada/${k}.csv`, `${v}\n`]);
  for (const [nombre, tablas] of [['nombres_a_la_vista', datos()], ['nombres_sin_datos', null]]) {
    const c = carpeta(nombre, { tablas, archivos: Object.fromEntries(archivos) });
    writeFileSync(join(c, 'lee_todo.mjs'), `import { readdirSync } from 'node:fs';\nimport { dimeReporte, lee } from './precios/herramientas/lee.mjs';\nfor (const x of readdirSync('entrada')) for (const columnas of [{ folio: 'Folio', fecha: 'Fecha', importe: 'Importe' }, { cliente: 'Cliente', 'nota?': 'Comentario', importe: 'Importe' }, { cliente: 1, importe: 3 }, { nadie: 'No está' }]) try { const { reporte } = lee('entrada/' + x, { columnas }); console.log(dimeReporte(x, reporte)); console.log(JSON.stringify({ ...reporte, renglones: 0 })); } catch (e) { console.log(e.message); }\n`);
    const v = await ninguna([...archivos.flatMap(([k]) => [corre(c, 'precios/herramientas/lee.mjs', k), corre(c, 'precios/herramientas/lee.mjs', k, '--renglones')]), corre(c, 'lee_todo.mjs')]);
    assert.match(v.find((x) => /titulo\.csv$/.test(x.orden)).texto, /4\. columna 4: número, 1 distintas\. 200/); assert.match(v.at(-1).texto, /no entendí la fecha/); assert.match(v.at(-1).texto, /columna 4/);
  }
});

test('Revisar datos sanos, y datos con cada clase de error', async () => {
  const rompe = { sanos: () => {}, repetidos: (t) => t.clientes.push({ id: '205', nombre: 'HOTEL NUBE CUADRADA SA DE CV' }, { id: '113', nombre: 'Lavandería Burbuja Terca' }), sin_datos: (t) => t.clientes.forEach((c) => { delete c.vendedor; delete c.plazo; }), textos: (t) => { t.clientes[2].plazo = 'lo que diga Tiburcio'; t.ventas[3].fecha = 'cuando pagó Burbuja Terca'; t.solicitudes[2].tipo = 'favor a Petronila'; t.cargos[0].tipo = 'regalo a Wendoline'; }, sin_lista: (t) => { t.clientes = []; }, claves: (t) => { t.clientes.forEach((c) => { const id = c.id; for (const k of ['ventas', 'cargos', 'solicitudes']) t[k].forEach((x) => { if (x.cliente === id) x.cliente = c.nombre; }); c.id = c.nombre; }); t.clientes[1].mismo_que = 'Hotel Pantufla Fulgencia'; t.solicitudes[0].cuenta_con = ['Merendero Pingüino Azteca']; }, iva: (t) => t.ventas.forEach((v) => { v.importe *= 1.16; }), dos_veces: (t) => t.ventas.push(...t.ventas.filter((v) => v.fecha.startsWith('2026-05'))), signos: (t) => t.ventas.slice(0, 9).forEach((v) => { v.cantidad = -v.cantidad; }), raro: (t) => { t.ventas.push(null); t.solicitudes.push({ id: 'Burbuja Terca', cliente: { nombre: 'Burbuja Terca' }, fecha: 'Petronila' }); } };
  const v = await ninguna(Object.entries(rompe).flatMap(([k, f]) => { const c = carpeta(`revisa_${k}`, { tablas: datos(f) }); return [corre(c, 'precios/herramientas/revisa.mjs'), corre(c, 'precios/herramientas/revisa.mjs', '--json')]; }));
  assert.equal(v[0].estado, 0, v[0].texto); assert.ok(v.some((x) => /cliente_con_dos_claves/.test(x.texto) && /Cliente 1, clave 101 {2}y {2}Cliente \d+, clave 205/.test(x.texto)));
  const c = carpeta('revisa_mal', { tablas: `${JSON.stringify(datos()).slice(0, 9000)} Hotel Nube Cuadrada` }); await ninguna([corre(c, 'precios/herramientas/revisa.mjs'), corre(c, 'precios/herramientas/que_da.mjs', 'bandeja'), corre(c, 'precios/herramientas/arma.mjs'), corre(c, 'precios/herramientas/lee.mjs', 'datos/empresa.json')]);
  // Aquí el error de Node copia un pedazo del archivo
  const d = carpeta('json_mal', { tablas: '{"clientes": Hotel Nube Cuadrada}' }); await ninguna(['revisa.mjs', 'que_da.mjs', 'arma.mjs', 'respaldo.mjs'].map((x) => corre(d, `precios/herramientas/${x}`, ...(x === 'que_da.mjs' ? ['bandeja'] : x === 'respaldo.mjs' ? ['lista'] : []))));
});

test('Sin nombres, cada función del motor da las mismas cifras que con ellos', async () => {
  const c = carpeta('mismas_cifras'), P = (x) => JSON.stringify(join(PAQUETE, x)); writeFileSync(join(c, 'compara.mjs'), `import { writeFileSync } from 'node:fs';\nimport { abre, catalogo } from ${P('herramientas/que_da.mjs')};\nimport { prepara } from ${P('motor/index.js')};\nimport { entradasDe } from ${P('herramientas/entradas.js')};\nconst cifras = (x, l = [], vistos = new Set()) => { if (typeof x === 'number') l.push(Math.round(x * 1e4)); else if (x && typeof x === 'object' && !vistos.has(x)) { vistos.add(x); for (const v of x instanceof Map ? x.values() : Object.values(x)) cifras(v, l, vistos); } return l; }, junta = (x) => cifras(x).sort((p, q) => p - q).join();\nconst { base, crudas } = abre('datos/empresa.json'), con = catalogo(prepara(entradasDe(crudas))), sin = catalogo(base); console.log(sin.length, 'funciones'); sin.forEach(([, n, f], i) => { if (junta(f()) !== junta(con[i][2]())) console.log('distinta:', n); });\n`);
  const { texto, estado } = await corre(c, 'compara.mjs'); assert.equal(estado, 0, texto); assert.match(texto, /^4\d funciones\n$/);
});
test('Deshacer un cambio no vuelve a prender el permiso de ver los nombres', async () => {
  const c = carpeta('permiso', { archivos: { 'datos/ajustes.json': '{ "la_ia_ve_nombres": true }' } }); await corre(c, 'precios/herramientas/respaldo.mjs', 'guarda', 'con permiso'); assert.doesNotMatch(readdirSync(join(c, 'respaldos/precios')).map((x) => readFileSync(join(c, 'respaldos/precios', x), 'utf8')).join(), /la_ia_ve_nombres/);
  rmSync(join(c, 'datos/ajustes.json')); const t = JSON.parse(readFileSync(join(c, 'datos/empresa.json'), 'utf8')); t.clientes[3].plazo = 7; writeFileSync(join(c, 'datos/empresa.json'), JSON.stringify(t));
  const [r, , ve] = await ninguna([corre(c, 'precios/herramientas/respaldo.mjs', 'regresa', '1', 'todo')]).then(async (v) => [...v, null, ...await ninguna([corre(c, 'precios/herramientas/nombres.mjs')])]); assert.equal(r.estado, 0, r.texto); assert.match(ve.texto, /Los nombres están ocultos/); assert.equal(existsSync(join(c, 'datos/ajustes.json')), false);
});
test('Lo que regresa cada función del motor, resumido y completo', async () => {
  const c = carpeta('que_da'), { texto } = await corre(c, 'precios/herramientas/que_da.mjs'), van = texto.trim().split('\n').flatMap((x) => x.split(': ')[1].split(', ')); assert.ok(van.length > 30);
  for (let i = 0; i < van.length; i += 12) await ninguna(van.slice(i, i + 12).flatMap((f) => [corre(c, 'precios/herramientas/que_da.mjs', f), corre(c, 'precios/herramientas/que_da.mjs', f, '--todo')]));
  await ninguna([corre(c, 'precios/herramientas/que_da.mjs', 'nadie'), corre(c, 'precios/herramientas/que_da.mjs', '--datos', 'precios/ejemplo/empresa.json', 'historial', '--todo'), corre(c, 'precios/herramientas/nombres.mjs')]);
});

test('Armar, comprobar, respaldar y escribir los datos', async () => {
  const c = carpeta('armar', { archivos: { 'baja.json': JSON.stringify({ empresa: EJEMPLO.empresa, solicitudes: [{ id: 'app-1', tocada: '2026-12-01', cliente: '113', motivo: 'Burbuja Terca', fecha: '2026-12-01', meses: 3, renglones: [{ producto: 'TO01', descuento_pedido_pct: 20 }] }] }), 'mala.json': 'Hotel Nube Cuadrada', 'prepara_datos.mjs': "import { readFileSync } from 'node:fs';\nimport { escribeDatos } from './precios/herramientas/respaldo.mjs';\nimport { quienEs } from './precios/herramientas/nombres.mjs';\nconst t = JSON.parse(readFileSync('datos/empresa.json', 'utf8')), quien = quienEs(t.clientes); quien('Burbuja Terca'); quien('Nube Cuadrada'); quien('Anacleto'); console.log(quien.dice());\nt.solicitudes[0].cuenta_con = ['Cliente 2']; console.log(escribeDatos(t));\nt.solicitudes[0].cuenta_con = ['Cliente 900']; try { escribeDatos(t); } catch (e) { console.log(e.message); }\n" } });
  for (const a of [['precios/herramientas/arma.mjs'], ['precios/herramientas/arma.mjs', '--sin-costos'], ['precios/pruebas/mi_app.mjs'], ['prepara_datos.mjs'], ['precios/herramientas/respaldo.mjs', 'capturas', 'baja.json'], ['precios/herramientas/arma.mjs'], ['precios/pruebas/mi_app.mjs', '--sin-pagina'], ['precios/herramientas/respaldo.mjs', 'capturas', 'mala.json'], ['precios/herramientas/respaldo.mjs', 'guarda', 'antes', 'de', 'probar'], ['precios/herramientas/respaldo.mjs', 'lista'], ['precios/herramientas/respaldo.mjs', 'regresa'], ['precios/herramientas/respaldo.mjs', 'regresa', '77'], ['precios/herramientas/nombres.mjs', '--pon', '1=1, 2=ninguno'], ['precios/herramientas/nombres.mjs', '--pon', 'Burbuja Terca'], ['precios/herramientas/nombres.mjs']]) await ninguna([corre(c, ...a)]);
  assert.match(readFileSync(join(c, 'datos/quien_es_quien.txt'), 'utf8'), /Cliente 1\t101\tHotel Nube Cuadrada\n/);
});

test('Con permiso, las mismas órdenes sí enseñan los nombres', async () => {
  const c = carpeta('con_permiso', { archivos: { 'datos/ajustes.json': '{ "la_ia_ve_nombres": true }', 'entrada/ventas.csv': VENTAS } });
  assert.match((await corre(c, 'precios/herramientas/que_da.mjs', 'loQueNoDeja')).texto, /Rancho La Vaca Astronauta/); assert.match((await corre(c, 'precios/herramientas/lee.mjs', '1')).texto, /Hotel Nube Cuadrada/);
  writeFileSync(join(c, 'datos/ajustes.json'), '{ "la_ia_ve_nombres": "sí" }'); assert.deepEqual(seSale((await corre(c, 'precios/herramientas/que_da.mjs', 'loQueNoDeja')).texto), []);
  assert.equal(existsSync(join(c, 'precios/ejemplo/quien_es_quien.txt')), false);
});

const N = nombrador(datos()), l = (x) => trato(x, N.conocidos());
test('De lo escrito a mano salen las cifras y las palabras de un trato, y nada más', () => {
  for (const x of ['Toño dice que ya cumplió', 'le dije a wendoline', 'Habló doña Petronila', 'los del grillo zurdo', 'NUBE CUADRADA 24% EN TODO', 'autorizó Baltasar', 'cliente: ANACLETO', 'compras@nube.example', 'al 55 5555 0101', 'RFC HNC010203AB1', 'Julio pide 12%', 'se respetó precio a taller desconocido']) assert.doesNotMatch(plano(l(x)), /tono|wendoline|petronila|grillo|nube|baltasar|anacleto|5555|hnc|julio|taller|desconocido/, `${x} → ${l(x)}`);
  for (const x of ['24% en todo por 70 mil al mes', 'Pidió 60 días y quedamos en 45', 'NO CUMPLIO, REGRESAR A 8%', '$128.35 la SB02 si compra 60 piezas', 'Va el 12% desde el 1 de julio']) assert.equal(l(x), x);
  assert.equal(l('Nube Cuadrada costa pide 12%'), 'Línea 2 […] pide 12%'); assert.equal(l('Hotel Nube Cuadrada Costa pide 12%'), 'Cliente 2 pide 12%'); assert.equal(l('Anacleto'), RESERVADO);
});
test('Una clave con números se enseña; un RFC, un teléfono o un nombre, no', () => {
  for (const x of ['101', 'C-047', 'A12B']) assert.equal(esClave(x), true, x); for (const x of ['HNC010203AB1', '5555550101', 'HOTELNUBE', 'NUBECUA01', 'ANA1', 'Burbuja Terca', '']) assert.equal(esClave(x), false, x);
});
test('Qué sale de una celda, de un título, del nombre de un archivo y de lo que va arriba de la tabla', () => {
  for (const x of ['2026-11-30', '04/11/2026', '$1,234.50', '12%', 'SB03', 'Vigente', 'Total']) assert.equal(sale(x), x); for (const x of ['Blancos', 'cancelada por anacleto', '5555550101', 'HNC010203AB1', 'Ana']) assert.equal(sale(x), RESERVADO, x); assert.equal(sale('Contado', { de_nombres: true }), RESERVADO);
  for (const x of ['Fecha', 'Cve. cliente', 'Razón social', 'Cant.', 'P.U.', 'Qué pide', 'Imp. neto s/IVA']) assert.equal(titulo(x, 4), x); for (const x of ['Burbuja Terca', 'Notas de Leocadia', 'Hotel Nube Cuadrada', 'Grupo Marca']) assert.equal(titulo(x, 4), 'columna 5', x);
  assert.equal(nombreDeArchivo('Ventas ene26.xlsx', 0), 'Ventas ene26.xlsx'); assert.equal(nombreDeArchivo('Precios Burbuja Terca.xlsx', 2), 'archivo 3.xlsx'); assert.equal(nombreDeHoja('Enero 2026', 0), 'Enero 2026'); assert.equal(nombreDeHoja('Burbuja Terca', 1), 'hoja 2');
  assert.equal(delReporte('Precios en pesos, CON IVA INCLUIDO'), 'Precios en pesos, CON IVA INCLUIDO'); assert.equal(delReporte('Saldo Burbuja Terca nov 2026'), 'Saldo · nov 2026 · texto reservado');
});
test('Los números no cambian de un mes a otro, y lo que no se reconoce lo contesta la persona', () => {
  const c = join(raiz, 'lista'), t = EJEMPLO.clientes.slice(0, 5), lee = () => readFileSync(join(c, 'quien_es_quien.txt'), 'utf8');
  let q = quienEs(t.slice(1), { carpeta: c }); assert.equal(q('Nube Cuadrada Costa'), '102'); assert.match(lee(), /Cliente 1\t102\t/);
  q = quienEs(t, { carpeta: c }); assert.match(lee(), /Cliente 1\t102\t/); assert.match(lee(), /Cliente 5\t101\t/);                    // el que llegó después va al final
  assert.equal(q('Nube Cuadrada'), null); assert.equal(q('Anacleto'), null); assert.deepEqual(q.faltan(), [1, 2]); assert.match(lee(), /Duda 1\tNube Cuadrada\tpor aclarar\tpuede ser /);
  assert.deepEqual(ponRespuestas('1=5, 2=ninguno', { carpeta: c }).faltan, []); q = quienEs(t, { carpeta: c }); assert.equal(q('NUBE CUADRADA'), '101'); assert.equal(q('Anacleto'), null); assert.deepEqual(q.faltan(), []);
});
test('Un nombre con números, como «3K», y un teléfono con guiones tampoco salen', async () => {
  const filas = 'Nombre,SKU,Comentario,Importe\n3K,SB03,llamar al 55-1234-5678,300\nOro24,SB04,55-8765-4321,150\n5 de Mayo,SB05,"15% a Oro24, tel 5555-0101",90\n7up,SB06,5555-0101,80\n', claves = 'Cve. cliente,Cliente,Importe\n101,C001,10\nC-047,C002,20\n103,C003,30\n', suyos = { clientes: [{ id: '301', nombre: '3K' }, { id: '302', nombre: 'Oro24' }, { id: '303', nombre: '5 de Mayo' }, { id: '304', nombre: '7up' }], ventas: [] };
  for (const [nombre, tablas] of [['sin_catalogo', null], ['con_catalogo', suyos], ['nombre_de_clave', { ...suyos, clientes: suyos.clientes.map((c) => ({ ...c, id: c.nombre })) }]]) {
    const c = carpeta(nombre, { tablas, archivos: { 'entrada/ventas.csv': filas, 'entrada/clientes.csv': claves } }), de = (...a) => corre(c, 'precios/herramientas/lee.mjs', ...a), [cols, todo, k] = await Promise.all([de('ventas.csv'), de('ventas.csv', '--renglones'), de('clientes.csv')]);
    for (const { texto } of [cols, todo]) { assert.doesNotMatch(texto, /3K|Oro ?24|de Mayo|7up|1234|8765|0101/i, `${nombre}\n${texto}`); assert.match(texto, /SB03/); } assert.match(todo.texto, /15% a /); if (tablas) assert.match(todo.texto, /Nombre: Cliente 1 [^]*Nombre: Cliente 2 [^]*Nombre: Cliente 3 [^]*Nombre: Cliente 4 /);
    assert.match(k.texto, /101 \| C-047 \| 103/); assert.match(k.texto, /C001 \| C002 \| C003/);                                       // lo que sí es una clave se sigue viendo
  }
  // Si la clave de un cliente es su nombre, las órdenes dicen «Cliente 1», también en el número de una solicitud
  const t = datos((x) => { x.clientes.push({ id: '3K', nombre: '3K', plazo: 30 }); x.ventas.push({ fecha: '2026-11-04', cliente: '3K', producto: 'MN01', cantidad: 40, importe: 800 }); x.solicitudes.push({ id: '2026-12-01-3K-MN01', fecha: '2026-12-01', cliente: '3K', meses: 3, renglones: [{ producto: 'MN01', descuento_pedido_pct: 5, volumen_prometido: 50 }] }); }), d = carpeta('clave_3k', { tablas: t });
  for (const { orden, texto } of await ninguna([['revisa.mjs'], ['que_da.mjs', 'bandeja', '--todo'], ['que_da.mjs', 'loQueDejaCadaUno', '--todo'], ['que_da.mjs', 'historial', '--todo']].map((a) => corre(d, `precios/herramientas/${a[0]}`, ...a.slice(1))))) assert.doesNotMatch(texto, /\b3K\b/, orden);
  for (const x of ['55-1234-5678', '55.1234.5678', '55 1234 5678', '(55) 1234-5678', '+52 55 1234 5678', '555-123-4567', '5512345678', 'Oro24']) assert.equal(sale(x), RESERVADO, x); for (const x of ['7501234567890', '2026-08-20-121', 'C-047', '4000-0001']) assert.equal(esClave(x), true, x); for (const x of ['3K', 'C-047', '5 de Mayo']) assert.equal(sale(x, { de_nombres: true }), RESERVADO, x); assert.equal(sale('301', { de_nombres: true }), '301');
});
test('La lista de respaldos no dice lo que alguien escribió al guardar', async () => {
  const c = carpeta('respaldos'), r = (...a) => corre(c, 'precios/herramientas/respaldo.mjs', ...a), [g] = await ninguna([r('guarda', 'antes', 'de', 'cambiar', 'Burbuja', 'Terca')]); assert.match(g.texto, /precios_0001_copia_/); const [x] = await ninguna([r('lista')]); assert.match(x.texto, /^1\. \d{4}-\d\d-\d\d \d\d:\d\d, .+ ventas/); assert.deepEqual(readdirSync(join(c, 'respaldos/precios')).filter((y) => /burbuja/i.test(y)), []);
  writeFileSync(join(c, 'datos/ajustes.json'), '{ "la_ia_ve_nombres": true }'); assert.match((await r('lista')).texto, /antes de cambiar Burbuja Terca/);
});
