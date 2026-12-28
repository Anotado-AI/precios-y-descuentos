# Las pantallas

Ya vienen hechas. Lee esto para enseñárselas a la persona y para saber dónde se cambia algo.

En celular las pestañas van abajo y cada pantalla es una sola columna. En computadora van a un lado y hay dos columnas. La primera frase de cada pantalla contesta la pregunta de esa pantalla, y casi toda cifra trae «Ver la cuenta», que suma al peso.

| Pantalla | Qué contesta | Qué se puede hacer ahí | Archivo |
|---|---|---|---|
| **Solicitudes** | ¿Qué me piden y qué conviene contestar? | Anotar una solicitud, corregirla, ver qué la vuelve buena o mala, contestar y mandar el mensaje al vendedor, al cliente y a facturación | `solicitudes.js`, `contestar.js` |
| **La cuenta** | Si le doy ese precio, ¿cuánto gano o pierdo? | Mover el descuento, las piezas, los meses y los días para pagar, y ver cuánto tendría que comprar para que quedes igual | `cuenta.js` |
| **A cambio** | ¿Qué le puedo pedir? | Comparar un descuento menor, uno solo en lo adicional, una bonificación al cumplir, pago más rápido o que recoja, y contestar con ese trato | `acambio.js` |
| **Historial** | ¿Cumplieron los que ya tienen descuento? | Ver mes por mes lo prometido contra lo comprado, regresar un precio, renovarlo o dejarlo, y comprobar en las facturas si de veras regresó | `historial.js` |
| **Margen** | ¿Dónde se va lo que gano? | Cinco vistas: a dónde se va, quién paga menos, qué deja cada uno, abajo del mínimo y subir precios. De ahí se abre la ficha de un cliente, de un producto o de una familia | `margen.js`, `subir.js` |

Al pie de todas están «Resumen para mandar», que arma una hoja del mes, y «Lo que has anotado», donde se quita algo, se guarda una copia y se trae otra. Si la app tuvo que suponer un dato, ahí sale también «Qué supone la app».

Los archivos de la tabla están en `precios/app/vistas/`. La hoja del mes está en `resumen.js` y lo que usan varias pantallas, en `comun.js`.

## Cómo está armada

| Archivo de `precios/app/` | Qué hace |
|---|---|
| `pantallas.js` | Qué pestañas hay y qué pantalla abre cada dirección. Aquí se conecta una pantalla nueva |
| `vendedor.js` | Lo mismo, para la versión sin costos. Trae sus propias pantallas |
| `hasta_donde.js` | Hasta qué precio llega un vendedor sin preguntar |
| `capturar.js` | Anotar una solicitud y corregirla |
| `datos.js` | Prepara los datos una vez y guarda lo que se anota en el navegador |
| `app.js` | La navegación, el pie y lo que recibe cada pantalla |
| `piezas/` | Los botones, las listas, las gráficas, las letras y los dibujos |

Las cuentas están en `precios/motor/`. **Ninguna pantalla suma ni redondea por su cuenta:** si una hace su propia resta, tarde o temprano dirá algo distinto que la de junto.

## Cómo se cambia algo

Nada se cambia dentro de `precios/`. Lo de la persona va en su carpeta `app/`, junto a `precios/`, con el mismo nombre y en el mismo lugar que tiene en `precios/app/`. Ahí van solo los archivos que cambiaste. Al armar, el archivo de la persona gana y los demás salen del paquete. Así una actualización no le borra nada.

Por ejemplo, para cambiar Historial, guarda primero cómo está todo y luego haz tu copia:

```sh
node precios/herramientas/respaldo.mjs guarda antes de cambiar Historial
mkdir -p app/vistas
cp precios/app/vistas/historial.js app/vistas/historial.js
```

Cambia la copia, deja sus `import` como están y vuelve a armar:

```sh
node precios/herramientas/arma.mjs && node precios/pruebas/mi_app.mjs
```

Si ella también tiene la versión para vendedores, ármala antes de revisar, con `arma.mjs --sin-costos`. Si no, `mi_app.mjs` la encuentra vieja y falla.

`mi_app.mjs` abre todas las pantallas y dice si alguna truena. También dice qué archivos de `app/` no entran en la página, por ejemplo porque quedaron en otra carpeta. Apunta en el `AGENTS.md` de la persona qué cambiaste y por qué. Cuando actualices el paquete, compara cada archivo de `app/` con el nuevo, porque el del paquete pudo cambiar.

**Para deshacer un cambio,** corre `node precios/herramientas/respaldo.mjs regresa pantallas` y vuelve a armar. La carpeta `app/` queda como estaba en la última copia, y los datos, los colores y lo que la persona anotó no se mueven. Para los colores es `regresa colores`. Si ella prefiere la pantalla original del paquete, guarda una copia y quita su archivo de `app/`.

**El color.** Escribe `datos/mia.css` con el color de su empresa. Los botones, el fondo, la pestaña escogida y las gráficas salen de ese dato:

```css
:root { --azul: #7A2E1D; }
```

Escoge un tono oscuro, porque encima lleva texto blanco. Lo que quieras afinar va ahí mismo, después de esa línea. El verde, el ámbar y el rojo no se cambian: dicen si algo conviene, si conviene con una condición o si te deja menos.

**Lo que se le escribe al cliente, al vendedor y a facturación.** Las frases están en `precios/motor/plantillas.json`. En `app/plantillas.json` pon solo las que cambien, en su mismo lugar. Si la frase trae algo entre llaves, consérvalo, porque ahí entran las cifras:

```json
{ "para_el_cliente": { "confirma": "Gracias por su confianza. Quedamos en esto:" } }
```

**Las palabras de una pantalla.** Si en su empresa dicen «utilidad» en lugar de «lo que te deja», cámbialo en una copia de esa vista. Algunas frases las arma el motor, en `precios/motor/`. Esas no se cambian copiando: lee «Si quiere otra regla», al final de [REGLAS.md](REGLAS.md).

**Quitar una pestaña.** Copia `precios/app/pantallas.js` a `app/pantallas.js` y borra su renglón en `pestanas`. Deja la pantalla en la lista de abajo, porque otras tienen ligas a ella.

## Cómo se agrega una pantalla

Una pantalla es una función que recibe `e` y `c` y regresa lo que se pinta.

- **`e` trae los datos:** `e.base` es el primer argumento de casi todas las cuentas, `e.bandeja` son las solicitudes por contestar y `e.entradas` es lo que se cargó, con sus `supuestos`.
- **`c` trae lo demás:** `c.ruta.id` es lo que va después de la segunda diagonal en la dirección, `c.liga('cliente', '107')` da la dirección de otra pantalla, `c.mem` recuerda algo mientras la página está abierta, `c.compu` dice si la pantalla es ancha y `c.anota` guarda una decisión. `app.js` los explica todos.
- **Las claves van como texto,** tal como vienen en los datos: `'107'`, no `107`.

Este ejemplo agrega una pestaña que dice a qué precio le toca un producto a cada cliente. Primero, la pantalla:

```js
// app/vistas/precios.js
import * as v from '../piezas/componentes.js';
import { pesos } from '../../motor/logica.js';
import { precioVigente } from '../../motor/seguimiento.js';

export const precios = {
  de: 'precios',
  titulo: 'Precios de hoy',
  pinta(e, c) {
    const { base } = e, p = base.productos.get(c.ruta.id);
    if (!p) return v.lista({ titulo: 'Escoge un producto', buscar: 'Busca un producto', limite: 12, filas: [...base.productos.values()].map((x) => ({ id: x.id, nombre: x.nombre, href: c.liga('precios', x.id) })) });
    const filas = [...base.clientes.values()].map((x) => ({ x, hoy: precioVigente(base, { cliente: x.id, producto: p.id }) })).filter(({ hoy }) => hoy.precio !== null);
    return [
      v.frase({ titulo: `A cómo le toca ${p.nombre} a cada cliente`, regresar: { texto: 'Los productos', href: c.liga('precios') } }),
      v.lista({ suelta: true, buscar: 'Busca un cliente', limite: 12, filas: filas.map(({ x, hoy }) => ({ id: x.id, nombre: x.nombre, contexto: hoy.texto, monto: pesos(hoy.precio), href: c.liga('cliente', x.id) })) }),
    ];
  },
};
```

Después conéctala en una copia de `precios/app/pantallas.js`, con tres cambios:

```js
// app/pantallas.js
import { precios } from './vistas/precios.js';                          // junto a los otros import
{ id: 'precios', nombre: 'Precios', icono: 'etiqueta' },                // en pestanas
precios: con(precios),                                                  // en pantallas
```

En el celular caben cinco pestañas. Si agregas una sexta, quita otra o llega a la nueva desde una liga.

Para que el paquete la pueda armar, cada `import` va en un renglón, con la dirección completa y la extensión `.js`, y la página no puede pedir nada de internet: ni letras, ni imágenes, ni datos. Las piezas que ya hay están explicadas en `precios/app/piezas/componentes.js` y `precios/app/piezas/graficas.js`.

## De dónde sale cada cosa

Para ver qué regresa una función con los datos de la persona, con un ejemplo de cada campo:

```sh
node precios/herramientas/que_da.mjs                  # las funciones que hay, por pantalla
node precios/herramientas/que_da.mjs quienPagaMenos   # lo que regresa una
```

| Pantalla | Lo que enseña | Función |
|---|---|---|
| **Solicitudes** | La lista, en orden de lo que está en juego | `bandeja` |
| | Qué pasa si dices que sí a todas, sin contar las que piden más días para pagar | `siDicesQueSi` |
| | La ficha: lo que pide, lo que ganas o pierdes y lo que hay que saber antes de contestar | `analiza` |
| | Qué te conviene contestar y por qué. Si pide más días para pagar, no recomienda: remite a quien lleva la cobranza | `sugiere`, `porQueConviene` |
| | A quién más tendrías que dárselo | `precedente` |
| | Quién puede autorizar ese precio | `quienAutoriza` |
| | Los tratos que van atrasados o terminan pronto | `porVer` |
| **Contestar** | El acuerdo en una frase | `condicionEnCorto` |
| | El mensaje para el vendedor, el del cliente y el de facturación | `respuestaFija`, `textoParaCliente`, `paraFacturar` |
| | Si pide más días para pagar, el mensaje para quien lleva la cobranza. Ahí mismo se anota si dijo que sí o que no | `paraCobranza` |
| | Si el precio necesita firma, y el mensaje para pedirla | `pideFirma`, `paraLaDireccion` |
| | El precio de cada producto, en su propia pestaña, cuando son más de tres | `listaDePrecios` |
| **La cuenta** | Lo que cambia tu ganancia con otro precio, otras piezas o más días | `simula` |
| | Lo que pasa si compra lo prometido, lo mismo o lo que hace falta para quedar igual | `volumenes` |
| **A cambio** | Lo que se le puede pedir, con lo que te deja cada cosa. En las de más días para pagar no hay lista | `alternativas` |
| **Historial** | Quién cumplió y cuánto costaron los que no | `historial` |
| | Los que ya terminaron y siguen con el precio bajo | `paraRenegociar` |
| | Si el precio de veras regresó en las facturas | `compruebaRegreso` |
| | Cuánto suelen cumplir | `comoCumplen` |
| | Cómo le va a cada vendedor | `porVendedor` |
| | Qué ha pasado cuando dices que no | `alDecirNo` |
| **Margen** | De cada $100 de lista, a dónde se fueron | `margenDelMes` |
| | Quién paga menos por lo mismo | `quienPagaMenos` |
| | Lo que deja cada cliente, y los que no dejan nada | `loQueDejaCadaUno`, `loQueNoDeja` |
| | Las ventas abajo del mínimo | `debajoDelMinimo` |
| | La ficha de un cliente y la de un producto | `fichaDeCliente`, `preciosDeProducto` |
| | El precio que le toca hoy a un cliente. Es el del ejemplo de arriba | `precioVigente` |
| **Subir precios** | En qué familias te deja más subir | `dondeSubir` |
| | Cuánto baja la venta cuando sube el precio | `elasticidades`, `elasticidadDe` |
| | Lo que ganas o pierdes con cada cambio | `siMueveElPrecio`, `curvaDePrecio` |
| | Cuánto del alza de lista llegó a la factura, y cómo va un alza reciente | `cuantoLlego`, `comoVaElAlza` |
| | Lo que subió tu costo y no has pasado al precio | `costoSinPasar` |
| | Cuánto aguanta perder un cliente si le subes, y cuánto se espera que pierda | `siSuboElPrecio`, `siLeSubo` |
| **Resumen para mandar** | La hoja del mes | `resumenDelMes` |

`precioVigente`, `costoSinPasar` y `siLeSubo` ya están probadas y ninguna pantalla las usa todavía. Sirven para agregar algo sin escribir una cuenta nueva.

## La versión para vendedores

`arma.mjs --sin-costos` hace otra página, con las pantallas de `vendedor.js` y sin los costos adentro. Trae dos pestañas: Solicitudes e Historial. En cada solicitud dice una de dos cosas: que el vendedor la puede dar solo, y hasta qué precio llega, o que le pregunte a su jefe, con el mensaje ya escrito. No recomienda, porque sin el costo no se sabe qué conviene.

De cada solicitud lleva solo lo que el vendedor necesita: qué pide el cliente, qué promete, la respuesta y su condición. Quién la autorizó, por qué la pidió el cliente, las notas y la tasa del crédito no van en el archivo. Si agregas una pantalla que use otro dato de la solicitud, ahí no lo vas a encontrar: la lista de lo que sí va está en `DE_SOLICITUD`, dentro de `arma.mjs`.

**En un iPhone** el archivo se abre en una vista previa que no corre programas. En lugar de la app se ve una hoja con dos pestañas: Precios, con la lista y hasta dónde llega el vendedor, y Clientes, con lo que paga hoy cada uno. La escribe `herramientas/hoja.mjs` al armar la página, con los colores de `datos/mia.css`. Lo que cambies en las pantallas de `app/` no la cambia.

Lo que el vendedor anota vive en el aparato donde abrió la app. Para que llegue a la app del dueño, guarda una copia y se la manda; el dueño la mete con «Traer una copia».

Si agregas ahí una pantalla, `mi_app.mjs` revisa que no hable de costos, mínimos ni margen.

## Lo que no conviene cambiar

- **Las cuentas de `precios/motor/`.** Están probadas por dos caminos. Si crees que una está mal, enséñale a la persona el caso y la cuenta a mano antes de tocarla.
- **Lo que no se sabe se dice con palabras.** Un cliente sin costo dice «Sin costo», no $0. Si agregas algo, revisa qué enseña cuando falta el dato.
- **De qué meses habla cada cifra.** El margen es del último mes completo, quién paga menos es de seis meses y lo que no deja, de doce. Por eso la frase de arriba lo dice.
- **La política que le prohíbe a la página conectarse.** Si la persona pide algo que necesita internet, platícalo antes: dejaría de ser cierto que sus datos no salen de su computadora.
