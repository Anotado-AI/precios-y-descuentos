# Los datos: qué pedir, en qué forma y qué hacer cuando se complican

Tu programa lee los archivos de la persona y escribe `datos/empresa.json` con las tablas de aquí abajo. Son tablas simples, con las claves y las fechas de su sistema. De ahí en adelante todo está hecho: `herramientas/entradas.js` las pasa al motor y `herramientas/revisa.mjs` dice qué falta. `ejemplo/empresa.json` es una empresa inventada con todas las tablas llenas: míralo cuando dudes de una forma.

## Lo mínimo y lo que cada dato agrega

| Con esto | La app ya puede |
|---|---|
| **Ventas** (fecha, cliente, producto, cantidad, importe sin IVA) y **costo de cada producto** | Decir cuánto deja cada cliente y producto, y contestar un descuento con su cuenta |
| y el **precio de lista** | Decir qué descuento lleva cada quien y dónde se va el margen |
| y el **precio mínimo**, por producto o como margen mínimo de la línea | Poner en rojo lo que no se debe autorizar |
| y los **días para pagar** de cada cliente y la tasa | Contar lo que cuesta esperar el pago |
| y el **vendedor** de cada cliente | Ver el margen y el historial por vendedor |
| y **fletes, bonificaciones y notas de crédito** | Encontrar al cliente que compra mucho y no deja nada |
| y los **cambios de costo y de lista** | No juzgar los meses viejos con los costos de hoy |
| y los **descuentos ya autorizados**, con el que tenía antes cada cliente y lo que prometió | Decir quién cumplió, cuánto costó y a quién se le sigue dando un precio que ya venció |
| y lo **vencido** de cada cliente | Avisar que quien pide descuento no está pagando |
| y **ventas y lista por mes de los dos o tres años anteriores** | Medir cuánto deja de venderse cuando sube el precio. Sin esta historia la app funciona igual y lo dice |

Empieza con lo mínimo y enséñaselo. Los demás archivos se piden mejor cuando la persona ya vio para qué sirven.

## Qué archivo trae cada cosa

| Archivo de su sistema | Cómo suele llamarse | Qué sale de ahí |
|---|---|---|
| Ventas por documento y artículo | «Ventas detalladas», «Facturación por producto», «Kardex de ventas» | `ventas` |
| Lista o catálogo de productos | «Lista de precios», «Catálogo de artículos», «Inventario con costo» | `productos`, `lineas` |
| Catálogo de clientes | «Clientes», «Condiciones de crédito» | `clientes`, `vendedores` |
| Compras o entradas de almacén | «Compras por artículo», «Costos de entrada» | `cambios` de costo |
| Notas de crédito | «Notas de crédito», «Devoluciones y bonificaciones» | `cargos` |
| Cartera | «Antigüedad de saldos», «Cuentas por cobrar» | `vencido` de cada cliente |
| Pagos a transportistas | A veces solo lo sabe Contabilidad | `cargos` de flete, o un porcentaje |
| El cuaderno o el Excel de descuentos | Lo lleva la persona o su asistente | `solicitudes` |

Si el sistema solo da las ventas por mes, también sirven: usa el día primero de cada mes como fecha.

## Las tablas de `datos/empresa.json`

Reglas para todas: las fechas van como `"2026-11-30"`, los montos y cantidades como número, los porcentajes en puntos (12 es 12%) y las claves como texto, iguales en todas las tablas. Lo que no se sabe se deja vacío, nunca en cero, porque un costo en cero se calcula como si el producto fuera regalado. Todo va sin IVA, menos lo vencido, que es lo que el cliente debe de verdad. Lo que lleva `?` es opcional.

```text
{
  empresa:      "Ferretería La Tuerca Floja"
  usuario?:     quién contesta los descuentos. Queda en el historial
  firma_aparte?: false si quien usa la app también decide los precios abajo del mínimo. Sin este dato, la app pide que los firme la dirección general
  ganancia_al_vendedor?: true si el mensaje para el vendedor puede decir cuánto ganan con el trato. Sin este dato no lo dice: con esa cifra y las piezas, un vendedor puede sacar tu margen
  datos_hasta:  "2026-11-30"      hasta qué día llegan las ventas
  parametros:   { tasa_anual_pct: 14, vendedor_pct?, parte_del_vendedor?, minimo_despues_de_cargos? }

  ventas:       [{ fecha, cliente, producto, cantidad, importe, lista?, folio?, flete?, bonificacion?, notas? }]
  productos:    [{ id, nombre, linea?, familia?, unidad?, lista?, costo?, costo_pct_de_lista?, minimo?, vendedor_hasta?, clave?, mismo_que? }]
  clientes:     [{ id, nombre, vendedor?, plazo?, mostrador?, vencido?, en_aclaracion?, flete_pct?, bonificacion_pct?, paga_a?, detenido?, rfc?, mismo_que? }]

  lineas?:      [{ id, nombre, margen_minimo_pct?, costo_pct_de_lista?, margen_pct? }]
  familias?:    [{ id, nombre }]
  vendedores?:  [{ id, nombre }]
  cambios?:     [{ producto, desde, lista?, costo?, minimo? }]
  cargos?:      [{ fecha, cliente, producto?, tipo, monto, corrige_precio? }]
  condiciones?: [{ cliente, producto?, linea?, desde?, descuento_pct }]
  solicitudes?: [{ id, fecha, cliente, vendedor?, tipo?, motivo?, ofrece?, para_vendedor?, meses?, renglones?, en?, plazo_actual?, plazo_pedido?, decision?, renegociada?, por_avisar?, … }]
  historia?:    [{ producto, mes, cantidad, lista }]

  control:      [{ mes: "2026-11", facturado: 1234567 }]      la cifra de afuera contra la que se comparan las ventas; con 0 confirmas que ese mes no se vendió nada
  revisado?:    { costo_fijo: "El proveedor no ha cambiado precios" }      lo que la persona ya explicó, por código
}
```

| Tabla | Lo que hay que saber |
|---|---|
| `parametros` | Hasta dónde llega un vendedor sin preguntar: `vendedor_pct: 10` es hasta 10% de descuento, y `parte_del_vendedor: 0.5`, la mitad del camino entre la lista y el mínimo. Para armar la versión de los vendedores hace falta `vendedor_pct`, o `vendedor_hasta` en cada producto: si su tope fuera una parte del camino, cualquiera que tenga la lista sacaría el mínimo con una resta. `minimo_despues_de_cargos: true` si el margen mínimo de la persona es después de flete y bonificaciones: el precio mínimo sube para cubrirlos |
| `ventas` | Un renglón por producto de cada factura. `importe` es el subtotal del renglón, ya con el descuento de la factura y sin IVA. Las devoluciones llevan cantidad e importe en negativo. Si el sistema no da importe, `precio` por unidad. `lista` es la lista vigente ese día, si la factura la trae: con ella ya no hacen falta los `cambios` de lista |
| `productos` | `unidad` en singular: pieza, caja, litro. `lista`, `costo` y `minimo` son los de hoy. `familia` es más chica que la línea y junta productos que se parecen: ahí se mide la elasticidad. `vendedor_hasta` es el precio más bajo que un vendedor puede dar en ese producto sin preguntar, si la persona lo decidió uno por uno: le gana a `vendedor_pct` |
| `clientes` | `plazo` en días; 0 es de contado. Si no sabes a cuántos días quedó, no pongas 0: déjalo vacío. La app dice «Plazo sin confirmar» y calcula lo que cuesta su crédito con `paga_a`. `mostrador: true` en la cuenta que junta al público en general. `paga_a` son los días en que de verdad paga, si se sabe. `en_aclaracion` es lo que no ha pagado porque tiene una factura en aclaración. `detenido` son los días en que no se le surtió porque debía: `[{ "desde": "2026-10-13", "hasta": null }]`, con `hasta` en nulo si sigue detenido. Así la app dice que no compró porque su pedido está detenido, y no que dejó de comprar |
| `lineas` | `margen_minimo_pct` es lo menos que la persona acepta ganar de cada $100 que cobra, y de ahí sale el mínimo de cada producto. Los otros dos estiman el costo de los productos que no lo traen. Si te dice «me cuesta 60 de cada $100 de lista», va en `costo_pct_de_lista`, que también puede ir en un solo producto. Si te dice cuánto gana de cada $100 que cobra, va en `margen_pct`. No pases uno al otro: quien cobra 85 de cada $100 de lista y paga 60 gana 29%, y no 40% |
| `cambios` | Cada vez que cambió la lista, el costo o el mínimo, con su fecha. Las cuentas van por mes: un cambio de antes del día 16 rige ese mes, y uno posterior, el que sigue. Si la lista cambia a media quincena, pon en cada venta la `lista` del día de su factura, aunque la saques tú de la fecha: así ningún descuento sale más grande o más chico de lo que fue |
| `cargos` | `tipo` es `flete`, `bonificacion` o `nota`, y `monto` va en positivo. En las notas, `corrige_precio: true` solo si bajan un precio mal facturado |
| `condiciones` | El descuento que cada cliente tiene siempre. Sin `producto` vale para todo lo que compra, y con `linea`, para los productos de esa línea. No hace falta que estén todas: donde falta una, la app toma el descuento de su última compra |
| `historia` | Un renglón por producto y mes de los años anteriores a `ventas`, con las piezas vendidas y la lista de ese mes. `mes` es `"2024-03"` |

**Una solicitud** es un descuento que alguien pidió. Las contestadas llevan `decision`; las pendientes no.

```json
{ "id": "2026-08-20-121-13", "fecha": "2026-08-20", "cliente": "121", "tipo": "precio", "motivo": "Otro proveedor le da mejor precio", "meses": 3,
  "renglones": [{ "producto": "13", "precio_pedido": 128.35, "volumen_prometido": 60, "precio_actual": 142.8, "precio_autorizado": 128.35 }],
  "decision": { "fecha": "2026-08-23", "estado": "autorizada", "alcance": "todo", "meses": 3, "desde": "2026-09-01" } }
```

Si el descuento es en todo lo que compra o en una línea, va sin `renglones`:

```json
{ "id": "2026-08-28-107", "fecha": "2026-08-28", "cliente": "107", "meses": 3,
  "en": "todo", "descuento_pct": 24, "descuento_actual_pct": 18, "promete_pesos_al_mes": 70000,
  "decision": { "fecha": "2026-08-28", "estado": "autorizada", "desde": "2026-09-01", "condicion": "24% en todo por 70 mil al mes. Dicen que ya cumplió" } }
```

- En cada renglón va el precio que pide (`precio_pedido`) o el descuento sobre la lista (`descuento_pedido_pct`), el que la empresa use. Lo mismo con `precio_actual` o `descuento_actual_pct`, y con `precio_autorizado` o `descuento_autorizado_pct`. Sin renglones, lo que autorizó va en `descuento_pct`, dentro de `decision`.
- **El descuento que tenía antes va siempre en los ya autorizados,** en `descuento_actual_pct` o `precio_actual`. De ahí sale lo que costó el trato y a qué precio regresa. Si falta, la app toma su última compra antes de que empezara, que pudo llevar otro descuento. Cuando el cuaderno no lo dice, usa el que más se repite en sus compras de los seis meses anteriores: `revisa.mjs` te dice cuál es. Si era distinto en cada línea, ponlo en `condiciones` con una fecha anterior.
- Lo prometido va por mes: `volumen_prometido` en piezas, dentro de su renglón, o `promete_pesos_al_mes` sin IVA. En los cuadernos suele estar el total de todo el periodo: divídelo.
- `estado` es `autorizada`, `autorizada con condición` o `rechazada`. `alcance` es `todo`, `adicional` (solo en lo adicional que compre, con `desde_volumen`) o `al_cumplir` (se devuelve al final si llegó).
- Quien pide más días para pagar lleva `"tipo": "plazo"`, `plazo_actual` y `plazo_pedido`, y vale para todo lo que compra. Si los pide solo en una línea, agrega `en: "linea"` y su `linea`; si es en unos productos, ponlos en `renglones`. Lo que promete comprar a cambio va en `promete_pesos_al_mes`, o en el `volumen_prometido` de cada producto. No le pongas precio ni descuento: la app reparte los pesos entre lo que compra, al precio que ya paga.
- `id` no debe cambiar de un mes a otro, porque con él se junta lo que la persona contestó en la app. Si el cuaderno no trae número, hazlo con la fecha, el cliente y el producto: `2026-08-20-121-13`. El número del renglón no sirve, porque cambia en cuanto alguien inserta otro arriba. Lo que se captura en la app se numera aparte: `app-1`, `app-2`.
- `falta` es lo que tiene que pasar para que empiece, como «que pague lo vencido». Mientras falte, `desde` va en nulo.
- `renegociada` dice qué se decidió con un descuento que ya terminó. Casi siempre lo anota la persona en la app, y solo va aquí si ya lo había decidido antes: `{ "accion": "regresa", "fecha": "2026-11-20" }`. `accion` es `regresa` (pidió regresar el precio), `se_queda` (se lo deja; con `renueva`, solo esos meses) u `otro_trato` (el descuento solo en lo que pase de `desde_volumen` al mes, por `meses`). El otro trato es una propuesta: no cambia ningún precio hasta que lleva `acepto`, con la fecha en que el cliente aceptó.
- `por_avisar` es la fecha en que se decidió quitarle el descuento, si todavía falta avisarle al cliente.

### Cómo pasar el cuaderno de descuentos

**Primero carga los clientes y las ventas, y después lee el cuaderno.** Corre `prepara_datos.mjs` sin los descuentos: así la lista de clientes ya está en `datos/empresa.json`, y en el cuaderno cada uno sale como «Cliente 14». Sin esa lista todos salen como `[nombre]`, y no sabes de quién es cada renglón. Con las ventas cargadas también puedes revisar qué descuento tenía antes y si cumplió.

Léelo por partes con `node precios/herramientas/lee.mjs entrada/cuaderno.xlsx --renglones 5-60`. El que no se reconoce sigue saliendo como `[nombre]`. En `prepara_datos.mjs` usa `quienEs`, como en el programa de abajo: lo que no reconozca lo deja como «Duda 1» en la lista de la persona, y ella te contesta con el número.

Nadie apunta sus descuentos en este formato. Así se pasa lo que suele venir:

| Lo que dice el cuaderno | Cómo va |
|---|---|
| «24% en todo» o «18% en la loza» | `en: "todo"`, o `en: "linea"` con su `linea`. No hagas una lista de productos: lo que el cliente empiece a comprar después se quedaría sin su descuento y no contaría para lo que prometió |
| «Me compra 70 mil al mes» | `promete_pesos_al_mes: 70000`. Si los 70 mil traen IVA, divídelos antes entre 1.16 |
| «Va a crecer 15% contra el año pasado» | `promete_pesos_al_mes` es lo que compró en esos mismos meses del año pasado, por 1.15 y entre los meses que dura |
| «20% en la loza, por 900 mil contando todo» | `en: "linea"` y además `mide: "todo"`, para que sume lo que compre de cualquier línea |
| «Un pedido de 350 mil en mayo» | `medido: { prometido: 350000, comprado, hasta: "2026-05", nota }`, en la solicitud y no dentro de `decision`. En `comprado` va la factura más grande de mayo, que tú sumas por `folio`. Con todo lo de mayo, sus compras de siempre harían parecer que llegó. `hasta` es el mes en que se cierra la promesa, cuando es antes de que termine el descuento. Si mayo cierra y no llegó, la app dice que no cumplió y que el descuento ya no le toca. Si llegó, lo conserva hasta su fecha |
| Lo prometido va en otros meses que el descuento | También `medido`, con lo que compró en los meses de la promesa. Si esos meses acaban antes que el descuento, pon el último en `hasta` |
| Lo prometido es entre dos negocios del mismo dueño | `cuenta_con: ["47"]`, con la otra clave. Suma lo que compran las dos, y cada una conserva su precio |
| Sin fecha de término | `sin_termino: true`, dentro de `decision`. La app lo mide hasta el último mes completo y no lo da por vencido |
| «Si paga de contado», «si recoge» | No es una promesa de volumen: déjala vacía. La app enseña lo acordado, pero no puede revisar si lo hizo |
| «24% y además 6% al final» | El 24 es el descuento y el 6 va en `decision`, como `bonificacion_pct`, para que lo que costó el trato traiga los dos. Lo que la empresa ya le pagó de esa bonificación va en `cargos`, como siempre |

**Copia completo lo que dice el cuaderno** en `condicion`, dentro de `decision`, con todo y comentarios. Que lo pase el programa desde su columna: si lo escribes tú desde lo que ves, se quedan los `[…]`. Quién lo autorizó va en `persona`. Los dos salen en la ficha.

**Nada de lo escrito a mano le llega al vendedor.** Si la persona les manda `Precios_vendedor.html`, ahí la condición sale de las cifras del trato: «24% en todo lo que compra por tres meses». No van `condicion`, `ofrece`, `motivo`, `nota`, `persona` ni la pregunta de `duda`, porque en cualquiera de ellos pudo quedar un costo, y un programa no sabe reconocerlo: «Piso $470» no dice que sea un mínimo. Si `falta` dice algo distinto de pagar lo vencido, la firma o que el cliente acepte, el vendedor lee «que se cumpla lo acordado».

Si a los vendedores les sirve leer un texto, como lo que el cliente ofreció, enséñaselo a la persona ya escrito, sin costos ni comentarios. Cuando te diga que sí, ponlo en la solicitud: `para_vendedor: { ofrece: "Un solo pedido al mes", condicion: "24% en todo si junta sus pedidos" }`. Los dos son opcionales y pasan tal cual. Al armar esa versión, `arma.mjs --sin-costos` te dice en qué solicitudes van, para que ella los lea otra vez, y se detiene si uno trae la cifra del costo o del mínimo de su producto.

Si el cuaderno dice «ya cumplió» y la cuenta dice que no, busca la causa antes de enseñarlo: primero las facturas canceladas, que alguien pudo contar, y después otra clave, otros meses o el IVA. Díselo a la persona con la factura a la vista, porque a ella ya le dieron otra respuesta.

**Si algo cambia el resultado y nadie lo sabe todavía,** escribe la pregunta en `duda`. La app la enseña y no dice ni que cumplió ni que no.

## Un programa completo, para partir de él

```js
// prepara_datos.mjs: de los archivos de entrada/ a datos/empresa.json
import { clave, dimeReporte, lee } from './precios/herramientas/lee.mjs';
import { quienEs } from './precios/herramientas/nombres.mjs';
import { escribeDatos } from './precios/herramientas/respaldo.mjs';

// Lee un archivo y cuenta lo que pasó: cuántos renglones, cuáles se saltó y si la suma cuadra con el total del propio archivo
const trae = (ruta, opciones) => { const x = lee(ruta, opciones); console.log(dimeReporte(ruta, x.reporte)); return x.renglones; };

const productos = trae('entrada/lista de precios.csv', { columnas: { id: 'CLAVE', nombre: 'DESCRIPCION', linea: 'LINEA', lista: 'PRECIO C/IVA', 'costo?': 'ULT. COSTO' } })
  .map((p) => ({ id: clave(p.id), nombre: p.nombre, linea: p.linea, unidad: 'pieza', lista: Math.round((p.lista / 1.16) * 100) / 100, costo: p.costo ?? null }));   // la lista trae IVA

const clientes = trae('entrada/clientes.xlsx', { columnas: { id: 'Clave', nombre: 'Razón social', rfc: 'RFC', 'plazo?': 'Días de crédito', 'vendedor?': 'Agente', 'vencido?': 'Saldo vencido' } })
  .map(({ _renglon, ...c }) => ({ ...c, id: clave(c.id), mostrador: clave(c.id) === '999' }));

const ventas = ['entrada/ventas 2025.xlsx', 'entrada/ventas 2026.xlsx']
  .flatMap((ruta) => trae(ruta, { columnas: { fecha: 'Fecha', folio: 'Folio', cliente: 'Cve. cliente', producto: 'Cve. art.', cantidad: 'Cant.', importe: 'Subtotal', estatus: 'Estatus' } }))
  .filter((v) => v.estatus !== 'Cancelada')
  .map((v) => ({ fecha: v.fecha, folio: v.folio, cliente: clave(v.cliente), producto: clave(v.producto), cantidad: v.cantidad, importe: v.importe }));

// El cuaderno trae el nombre del cliente y no su clave. El trato lo leíste tú con --renglones, y aquí lo pasas renglón por renglón
const quien = quienEs(clientes), TRATOS = {
  2: { en: 'todo', descuento_pct: 12, descuento_actual_pct: 8, promete_pesos_al_mes: 9000, meses: 3, decision: { estado: 'autorizada', desde: '2026-08-01' } },
};
const solicitudes = trae('entrada/descuentos.csv', { columnas: { fecha: 'Fecha', cliente: 'Cliente', trato: 'Qué quedamos', 'persona?': 'Autorizó' } })
  .filter((d) => TRATOS[d._renglon] && quien(d.cliente))
  .map((d) => { const { decision, ...x } = TRATOS[d._renglon], cliente = quien(d.cliente); return { id: `${d.fecha}-${cliente}`, fecha: d.fecha, cliente, ...x, decision: { fecha: d.fecha, condicion: d.trato, persona: d.persona, ...decision } }; });
console.log(quien.dice());

console.log(escribeDatos({
  empresa: 'Ferretería La Tuerca Floja', datos_hasta: '2026-11-30', parametros: { tasa_anual_pct: 14 },
  lineas: [{ id: 'HERRAMIENTA', nombre: 'Herramienta', margen_minimo_pct: 18 }],
  productos, clientes, ventas, cargos: [], solicitudes, control: [{ mes: '2026-11', facturado: 1234567 }],
}));
```

`escribeDatos` guarda en `respaldos/precios/` una copia de lo que había y otra de cómo quedó, cada una con el programa que la escribió, para poder deshacer el cambio. Si pones «Cliente 14», «Vendedor 3» o «Línea 2» donde va una clave, la cambia por la suya. Si ya había un `empresa.json` que no es de esta app, no lo toca y lo dice. No imprimas renglones tú: los nombres saldrían en la conversación.

`lee` encuentra sola el renglón de los encabezados, los acentos de los archivos viejos, el punto y coma, los montos con signo de pesos o entre paréntesis, las fechas de Excel y los renglones de total. Pasa siempre las claves por `clave()`: en un archivo el cliente es «00123», en otro es 123, y sin eso parecen dos. Una columna o una hoja también se piden por su número, como `{ importe: 7 }` o `hoja: 2`: así se hace cuando `lee.mjs` la enseña como «columna 7», porque su título no dice qué trae y puede ser un nombre. El tipo de cada columna sale del nombre que tú le pones: `notas` se lee como un monto, porque así se llaman las notas de crédito, y un texto ahí queda vacío. Si son notas escritas a mano, dilo: `{ notas: { de: 7, tipo: 'texto' } }`.

Los renglones de total no se suman. Si el archivo trae un total general, `dimeReporte` dice si el detalle cuadra con él y, si no, cuánto falta por explicar. Cuando un renglón dice «Total» y no está claro si es un total o una venta, lo cuenta y te lo pregunta. Con la respuesta de la persona, agrega `decide: { 4: 'total' }` o `decide: { 4: 'dato' }`, con el número del renglón.

## Los casos que se complican

| Caso | Cómo se nota | Qué hacer | Por qué |
|---|---|---|---|
| **IVA** | `revisa.mjs` compara cada venta con su lista y con la columna de importe | Usa el subtotal. Si la lista o el costo traen IVA, divídelos entre 1.16. Pregunta si hay productos con otra tasa | Un costo sin IVA contra una venta con IVA infla el margen 16%, y se ve creíble |
| **Canceladas** | Una columna de estatus, o folios con importe en cero | Quítalas en tu programa. `revisa.mjs` no las reconoce: solo se ven contra la cifra de control | Suman ventas que no existieron |
| **Notas de crédito** | Vienen en su propio archivo, y a veces también en negativo entre las ventas | Las devoluciones de mercancía van en `ventas`, en negativo, y no en `cargos`. Las que corrigen precio y las bonificaciones van en `cargos` | Contadas en los dos lados se restan dos veces |
| **Costo que cambia** | Hay un solo costo por producto para muchos meses | Saca los cambios del archivo de compras y ponlos en `cambios` | Con el costo de hoy, los meses viejos parecen haber dejado menos |
| **Productos sin costo** | `revisa.mjs` dice cuáles y qué parte de la venta son | Pide el costo de los que más venden. Para el resto, `costo_pct_de_lista` o `margen_pct` en su línea. La app marca lo estimado y con eso también calcula su mínimo | Es mejor un estimado que se dice que un hueco que se calla |
| **Cliente con dos claves** | `revisa.mjs` dice qué dos números se parecen, por el nombre o por el RFC | La persona los busca en su lista. Son dos preguntas. ¿Pagan el mismo precio? Si sí, `mismo_que` en la clave que se deja de usar; si no, se quedan aparte. ¿Sus compras cuentan juntas para lo que prometió? Si sí, `cuenta_con` en esa solicitud. Mientras no te contesten, `duda` | Partido en dos, el cliente parece más chico y sus promesas parecen incumplidas. Si las juntas sin preguntar, se pierde el precio de cada sucursal |
| **Mes incompleto** | El archivo se sacó antes del cierre | Pon en `datos_hasta` el último día que trae. El mes a medias se carga, pero no cuenta como cerrado. Si el primer mes empieza a la mitad, quítalo | Un mes a medias tomado como completo parece una caída de ventas |
| **Mes sin ventas** | `revisa.mjs` marca `mes_sin_ventas` | Pregúntale a la persona si falta el archivo o si ese mes no vendió nada. Si falta, pídelo. Si fue cero, ponlo en `control`: `{ mes: "2026-11", facturado: 0 }`. Mientras no conteste, no le des la cifra de ese mes: si es el último, las cuentas llegan al anterior | Un archivo que no llegó se ve igual que un mes en que no se vendió, y la app diría que facturó $0 |
| **Caja y pieza con la misma clave** | Precios que se llevan más de tres veces en un mismo producto | Pasa todo a una unidad, con las piezas por caja del catálogo | El precio promedio de cajas y piezas revueltas no es el de nadie |
| **Descuento al pie de la factura** | El importe no es cantidad por precio, o hay un renglón de descuento sin producto | Repártelo entre los renglones de esa factura, o ponlo en `cargos` como `bonificacion` de ese cliente | Si se pierde, los precios se ven más altos de lo que fueron |
| **Pronto pago** | Notas de crédito que se dan por pagar antes | Va en `cargos` como `bonificacion` | Es precio que se regresa. La app no lo separa de las demás bonificaciones |
| **Flete** | Lo paga la empresa y no viene en las ventas | Por cliente y mes en `cargos`. Si solo se sabe a ojo, `flete_pct` en los clientes que lo reciben | Es la causa más común de un cliente grande que no deja |
| **Flete de solo una parte del año** | Hay fletes de 2026 y ninguno de 2025, o faltan clientes | Completa los meses que faltan con lo que costó de cada $100 en los meses que sí hay, y dilo como supuesto. `flete_pct` solo sirve en quien no trae ningún flete suyo | Un mes sin flete se ve como un mes en que dejó más |
| **Fechas con el mes primero** | «07/01/2026» y nunca un número mayor de 12 en el primer lugar, o un «12/15/2026» | `lee` toma primero el día. Si el sistema escribe primero el mes, voltéalas en tu programa y revisa que las ventas caigan en todos los meses del periodo | Leída al revés, una venta de julio cae en enero |
| **Dos archivos con los mismos días** | Uno llega a julio y el otro empieza en julio | Quita de uno los días que ya trae el otro. `revisa.mjs` avisa si hay renglones idénticos, pero no si uno de los archivos trae el importe distinto | El mes que se repite sale al doble |
| **Dólares** | Una columna de moneda | Convierte cada importe con el tipo de cambio de su factura | Sumados sin convertir, no dan ningún aviso |
| **Público en general** | Una cuenta con miles de compras chicas | `mostrador: true` | No se compara con clientes que tienen precio negociado |
| **Traspasos y ventas entre empresas del dueño** | Clientes con su propia razón social y precio de costo | Pregunta y quítalos | No son ventas: ensucian el margen y la comparación de precios |
| **Reporte con el cliente escrito solo en el primer renglón** | `lee` dice que a muchos renglones les falta un dato | `hereda: ['cliente']` | Los demás renglones son del mismo cliente |

## Cómo sabes que quedó bien

1. `lee` dice que la suma cuadra con el total del archivo y no se saltó renglones que importan.
2. `revisa.mjs` no trae nada en «Hay que corregir».
3. La venta de dos o tres meses cuadra con un reporte distinto, puesto en `control`. Se acepta medio punto de diferencia; si es más, hay algo que explicar.
4. La persona reconoce a su cliente más grande, que busca por su número en la lista, a su producto más vendido y lo que le queda de cada $100 que facturó.
