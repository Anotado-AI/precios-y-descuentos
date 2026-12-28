# Las reglas de cada cuenta

La app contesta cuatro preguntas: ¿le doy este descuento?, ¿qué pido a cambio?, ¿el cliente cumplió lo que prometió? y ¿dónde puedo subir el precio? Aquí está cómo se hace cada cuenta y por qué. Te va a tocar explicárselo a quien decide, así que cada regla trae su razón y un ejemplo que puedes repetir en voz alta.

Todo está programado en `motor/` y probado con estos mismos ejemplos. Los montos van sin IVA.

## 1. Lo que de verdad queda de un precio

Por unidad, en este orden:

| Renglón | Ejemplo |
|---|---:|
| Precio de lista | $100.00 |
| menos descuento en factura (8%) | −$8.00 |
| **Precio facturado** | **$92.00** |
| menos bonificación (3% de lo facturado) | −$2.76 |
| menos notas de crédito (1.5%) | −$1.38 |
| menos flete a tu cargo | −$2.40 |
| menos costo de dar crédito (45 días al 14% anual) | −$1.61 |
| **Precio neto** | **$83.85** |
| menos costo del producto | −$58.00 |
| **Contribución** | **$25.85** |

La contribución es lo que esa pieza deja para pagar sueldos, renta y ganancia. El margen es la contribución entre el precio neto: 30.8% en el ejemplo.

- **Por qué no basta la factura.** Dos clientes con el mismo precio de factura pueden dejar cantidades muy distintas, porque a uno se le paga el flete, se le bonifica al cierre y se le dan 60 días para pagar.
- **El costo de dar crédito** es el precio facturado por la tasa anual por los días de plazo, entre 360. Dar crédito cuesta aunque nadie lo cobre: es dinero que la empresa tiene que conseguir en otro lado. Si no se sabe a cuántos días quedó de pagar el cliente, la cuenta usa los días en que de verdad paga, y la app dice «Plazo sin confirmar». Si tampoco se saben, no lo cuenta y lo dice. Si lo que pide son más días, sí hace falta ese dato: el desglose deja sin cifra el crédito y lo que te deja, y la app no dice cuánto cambia lo que ganas. Lo mismo pasa si falta decir cuánto te cuesta el dinero al año. Un plazo de 0 sí es de contado.
- **De dónde salen la bonificación, las notas y el flete.** Del último año de cada cliente, como porcentaje de lo que se le facturó. Si tiene menos de tres meses de compras, la app usa el promedio de los clientes de la misma línea y lo dice.
- **Si un producto no tiene costo,** la app lo estima y lo marca, con lo que la persona sepa: qué parte de la lista le cuesta (`costo_pct_de_lista`) o cuánto gana en esa línea (`margen_pct`). Si no sabe ninguno de los dos, saca esa venta de lo que queda, junto con su flete, sus bonificaciones y su crédito, y dice de cuánto es. Así no parece ganancia ni pérdida. Por lo mismo, lo que queda «de cada $100» se mide solo sobre lo que sí trae costo.
- **Los redondeos.** Cada paso se redondea como se enseña y el siguiente usa la cifra ya redondeada, para que la persona pueda repetir la cuenta con lo que ve: la cascada a centavos, el volumen a piezas, la elasticidad y los cambios de volumen a un decimal. Lo más que se aguanta dar o perder se redondea hacia abajo.

## 2. ¿Le doy el descuento?

El descuento de una solicitud es el total contra la lista: quien tiene 11.5% y pide 15.5% pide cuatro puntos más. La solicitud se compara contra lo que el cliente paga hoy, no contra la lista. La pregunta no es qué tan grande suena el descuento, sino qué cambia si dices que sí.

*Ejemplo: un cliente compra $4,800,000 al año con margen de 28%. Pide 10% y promete comprar 25% más.*

| Si se lo das | Lo que cambia al año |
|---|---:|
| En todo lo que compre | Dejas de ganar $264,000 |
| Solo en lo adicional que compre | Ganas $216,000 |

Para quedar igual dándolo en todo tendría que comprar 55.6% más, y promete 25%. Casi siempre pasa lo mismo: un descuento en todo el pedido se paga también en las piezas que ya compraba, y el volumen nuevo no alcanza a cubrirlo.

Las fórmulas cortas, con *m* de margen, *d* de descuento y *g* de crecimiento prometido:

- En todo: la contribución pasa de venta × *m* a venta × (1 + *g*) × (*m* − *d*).
- Solo en lo adicional: se suma venta × *g* × (*m* − *d*).
- Volumen adicional para quedar igual: *d* ÷ (*m* − *d*).

La app no usa estas fórmulas, sino la cuenta completa de la sección 1, porque el flete no baja cuando baja el precio. Por eso su resultado no es idéntico al de lápiz y papel. Si el descuento es igual o mayor que el margen, no hay volumen que lo compense, y la app lo dice con esas palabras.

### Con qué volumen se hace la cuenta

Lo que el cliente promete es solo una posibilidad. La app enseña las que apliquen:

| Volumen | De dónde sale |
|---|---|
| Compra lo mismo | El promedio de los últimos seis meses completos. Si hace un año, en los meses que duraría el descuento, compró por lo menos 25% más, la cuenta parte de lo de hace un año, salvo que el cliente venga bajando |
| Como suelen cumplir | Lo de hoy más la parte de lo prometido que los clientes de esta empresa sí han comprado. Hacen falta cinco descuentos terminados |
| Si cumple | Lo que promete |
| Para quedar igual | El que deja lo mismo que hoy |

Partir de lo de hace un año evita contar como ganancia del descuento lo que el cliente iba a comprar de todos modos. La app lo avisa en la pantalla, porque la persona sabe si ese cliente de veras tiene temporada.

### El color de cada solicitud

- **Rojo:** el precio queda abajo del mínimo, o la pieza ya no deja nada.
- **Amarillo:** queda arriba del mínimo, pero falta algo. O se gana menos que hoy aunque compre lo que promete, o solo se gana si cumple todo, o sigue pagando otro descuento que ya terminó.
- **Verde:** queda arriba del mínimo y se gana más, tanto si cumple como si solo compra la parte de lo adicional que los clientes de esta empresa suelen cumplir. Con menos de cinco descuentos terminados, la app usa la mitad.

Lo que el cliente debe vencido y las facturas que tiene en aclaración se dicen junto al color, pero no lo cambian, porque son otra decisión. Se usan como condición: «empieza cuando pague».

### Cuando lo pide para no irse

La app compara dos cifras al mes: lo que cuesta darle lo que pide si no compra más, y lo que se dejaría de ganar si se va. Enseña dos casos, porque la respuesta cambia mucho: que deje ese producto y que se vaya con todo lo que compra. *Ejemplo: el descuento cuesta $32,151 al mes. Si el cliente deja ese producto se pierden $34,230, casi lo mismo. Si se va con todo se pierden $59,100.* No pone una probabilidad, porque nadie la sabe. Para juzgarlo, la app enseña qué pasó las veces anteriores que se dijo que no.

### Si pide días para pagar y no descuento

El precio no cambia. Solo se mueve el costo de dar crédito, con los días que pide. Vale para todo lo que compra, salvo que los pida solo en una línea o en unos productos. Si a cambio promete comprar más, lo que deja esa compra adicional entra en la cuenta.

Los días los decide quien lleva la cobranza, porque ahí se sabe si el cliente paga. La app dice cuánto cuestan al mes, escribe el mensaje y anota si cobranza dijo que sí o que no. Para decir cuánto cambia lo que ganas necesita saber cuándo paga hoy ese cliente. Si no lo sabe, no da la diferencia: dice «Falta saber cuándo paga hoy» y enseña aparte cuánto cuesta al mes financiarle todos los días que pide. No recomienda ni propone otros días. Por eso esa solicitud va al final de la lista y no entra en lo que cambia si dices que sí a todas.

### Si paga más tarde, o si ofrece pagar antes

La cuenta usa los días para pagar que tiene pactados. Si en la práctica paga más tarde, la app dice cuánto deja cada pieza con los días reales. Si en lo que ofrece dice que va a pagar de contado o a 15 días, dice cuánto cambia la cuenta si cumple.

### A quién más habría que dárselo

La app busca a los clientes que compran ese producto en igual o mayor cantidad y pagan más, y dice cuánto costaría al mes darles el mismo precio. Un descuento rara vez se queda en un cliente.

### Qué recomienda

Una sola respuesta, la misma en todas las pantallas (`sugiere` en `seguimiento.js`). Sin costo no recomienda nada, porque no saber no es un no. Con costo:

1. Si sale verde, que sí.
2. Si está molesto por una factura que tiene en aclaración, o sigue pagando otro descuento que ya terminó y no cumplió, que no. Primero se arregla eso.
3. Si no, la opción de la sección 3 que más deja, siempre que respete el mínimo, no deje menos que hoy, salga verde y al cliente le baje el precio promedio por lo menos 1%. Con menos que eso, él siente que se le dijo que no.
4. Si ninguna pasa, que no.

Si debe algo vencido, todo sí lleva la condición de que pague.

### Quién lo puede autorizar

| Precio | Quién lo autoriza |
|---|---|
| Hasta la mitad del camino entre la lista y el mínimo | El vendedor, sin preguntar |
| De ahí al mínimo | Quien dirige ventas |
| Abajo del mínimo | La dirección general, por escrito y con fecha de término |

*Ejemplo: con lista de $900 y mínimo de $826, el vendedor llega a $863, que es 4.1% de descuento.* La mitad es un punto de partida: usa lo que contestó la persona. Si dice «hasta 10% de descuento», va en `parametros`, en `vendedor_pct`; si es otra parte del camino, en `parte_del_vendedor`; y si decidió un precio para cada producto, en `vendedor_hasta`, que le gana a los otros dos.

- **Sin precio mínimo,** todo lo decide quien dirige ventas, aunque el vendedor tenga su porcentaje. La excepción es el producto que trae su propio `vendedor_hasta`.
- **Si lo que puede dar el vendedor llega al mínimo o lo pasa,** en ese producto pregunta por cualquier rebaja. *Con lista de $588.50, mínimo de $494.34 y permiso de hasta 20%, llegaría a $470.80: por eso pregunta.* Decirle otro número sería enseñarle el mínimo.
- **La versión para vendedores no usa la mitad del camino.** Con la lista y la mitad, cualquiera saca el mínimo: si la lista es $588.50 y llega a $529.72, el mínimo es $470.94. Para armarla hace falta un porcentaje o un precio que haya decidido la persona.

La app completa, la del vendedor y la hoja que se lee sin programas usan esta misma regla.

### De dónde sale el precio mínimo

Es el que la persona dio para ese producto o, si dio un margen para la línea, costo ÷ (1 − margen). *Con costo de $58 y margen de 20%, son $72.50.* La app lo compara con el precio de la factura, así que ese margen es antes de flete y bonificaciones.

Si la persona dice que su margen es ya después de esos cargos, el precio también tiene que cubrirlos: costo ÷ (1 − margen − cargos). *Si de cada $100 que factura se le van $10 en flete y bonificaciones, son 58 ÷ 0.70, o sea $82.86. De ahí salen $8.29 de cargos y $58 de costo, y quedan $16.57, que son 20 de cada $100.* Los cargos son el promedio de toda la empresa en doce meses, sin las notas de crédito. Es un solo mínimo para todos: lo que cuesta de más un cliente en especial se ve en lo que deja ese cliente. Se prende con `minimo_despues_de_cargos`.

### Un descuento parejo

«24% en todo» o «18% en la línea» vale para todos esos productos, también para los que el cliente todavía no compra. La cuenta de si conviene se hace con los que ya compra: lo que promete en pesos se reparte como ha venido comprando, al precio ya con descuento. Si lo que pide son más días para pagar, se reparte al precio que ya paga. De cuatro productos en adelante, los mensajes dicen cuántos son y la lista de precios va aparte.

## 3. Qué pedir a cambio

Cada opción trae su valor en pesos, con la misma cuenta. Ninguna baja del precio mínimo.

| Opción | Cómo se calcula |
|---|---|
| **Arregla la factura, no el precio** | Solo sale si el cliente tiene una factura en aclaración y el descuento cuesta. Una nota de crédito se da una vez; un descuento se paga todos los meses |
| **Solo en lo adicional** | El precio nuevo aplica nada más en lo que pase de lo que ya compra. Se mide sumando toda la vigencia, porque un mes alto y dos bajos no son más compra |
| **Bonificación al cumplir** | Paga el precio de siempre y al final se le devuelve la diferencia, si llegó. Si no cumple, no costó nada. Se ofrece el descuento más alto con el que se gana algo si cumple |
| **Un descuento menor** | El más grande que no deja menos que hoy con el volumen que promete: *m* × *g* ÷ (1 + *g*). En el ejemplo, 5.6%. Se redondea hacia abajo, y si el precio mínimo lo detiene antes, la app lo dice |
| **Pago más rápido** | Monto × tasa × días que se acortan ÷ 360. Bajar 30 días el plazo de $1,000,000 al 14% vale $11,667 |
| **Otra línea** | Cuánto tendría que comprar de una línea que deja más |
| **Menos flete** | Lo que se ahorra si recoge en la sucursal |

**Los tres textos.** El del vendedor trae las razones y las cifras. El del cliente trae solo la oferta, la condición y desde cuándo, y nunca el mínimo, el costo ni lo que se gana, porque ese mensaje se reenvía. El de facturación dice qué precio poner y cuándo quitarlo.

## 4. ¿Cumplió?

Cada descuento autorizado con volumen prometido se revisa mes con mes. **Cumplió quien compró el 100% de lo que prometió en toda la vigencia,** sin redondear a su favor: con 99.9% no cumplió, y la app dice qué tan cerca quedó. Un mes bajo se compensa con uno alto, y los meses se cuentan completos.

| Lo que prometió | Contra qué se mide |
|---|---|
| Pesos al mes | Lo que la empresa le facturó sin IVA en lo que cubre el descuento, o en toda su compra si así quedaron. *Prometió $12,000 al mes por tres meses y compró $33,600: es 93% de $36,000 y no cumplió* |
| Piezas de un producto | Las piezas |
| Piezas de varios productos | Todas las piezas, al precio autorizado del primer mes. *Prometió 100 martillos de $90 y 50 pinzas de $180 al mes, $18,000. Compró 60 y 75, que son $18,900: cumplió, aunque faltaron martillos. Si a medio trato sube la lista, las piezas siguen contando a $90 y $180, para que el alza no cumpla por él* |

Si sus compras se suman con las de otra clave del mismo dueño, cuentan las dos. Si falta un dato que cambia el resultado, la app no dice ni que cumplió ni que no: enseña la pregunta. Si la promesa se cierra antes que el descuento, como un solo pedido grande en mayo, se revisa cuando termina ese mes: si no llegó, el descuento ya no le toca; si llegó, lo conserva hasta su fecha. Un descuento sin fecha de término se mide hasta el último mes completo y no sale como vencido.

- **Lo que importa es lo adicional que ofreció.** *Si compraba 1,000 al mes, prometió 1,250 y compró 1,030, llegó a 82% del total. Pero de las 250 adicionales que ofreció solo compró 30: 12%.*
- **Lo que costó** es el descuento que la persona autorizó, contra el que el cliente tenía antes, por las piezas que sí compró. Si el mismo trato traía una bonificación, va en su propio renglón. Si la factura sale con otro descuento, la app lo avisa, y el costo sigue siendo el de lo autorizado.
- **Lo que dejó** compara los meses del descuento contra otros tantos al ritmo de los seis meses de antes, con los cargos que de verdad hubo. Si el periodo no es de tres meses, la bonificación se reparte según lo facturado, porque suele pagarse cada trimestre.
- **Cuánto regresó de cada peso** es lo que dejaron las piezas adicionales, entre lo que costó dar el descuento en todas. En el total de la empresa, quien compró menos que antes resta: si no, los descuentos que salieron mal desaparecerían de la cuenta.
- **Si va atrasado,** la app dice cuánto tendría que comprar en cada mes que falta. Sirve para llamarle a tiempo.
- **Si solo se adelantó:** cumplió, y en los dos meses siguientes compró 20% menos que antes. Llenó su almacén con el precio bajo.
- **Al mismo precio.** Cuando el descuento es en varios productos o en todo lo que compra, todo se mide en pesos. Para saber si compró más o menos que antes, la app pone lo de antes y lo de ahora al precio que pagaba antes. Con 10% de descuento y las mismas piezas factura 10% menos, y eso no es comprar menos: es justo lo que costó el descuento.
- **Si la lista cambia,** el precio del trato cambia con ella, porque el trato es un porcentaje. La app lo dice para que alguien le avise al cliente.
- **Mientras espera el pago,** si el trato no empieza hasta que pague lo vencido, la app enseña si sigue comprando y si ya debe más.
- **Para renegociar.** Quien no cumplió y sigue pagando el precio bajo sale en esa lista, con lo que cuesta al mes. Primero van los descuentos sin fecha de término que no se están cumpliendo, porque nada los detiene: hay que regresar el precio, o ponerles fecha y un volumen que sí alcance. Si el precio de antes también queda abajo del mínimo, lo dice. La app no quita ningún descuento: cuando la persona lo pide de vuelta, revisa en las compras siguientes si el precio de veras regresó.

**El precio que rige.** Para un cliente, un producto y un mes manda el descuento autorizado y vigente. Si no hay, el que ha tenido siempre, que es el de su última compra. Si tampoco, la lista. Un descuento que venció regresa al precio de antes, aunque nadie lo haya quitado del sistema. Si era a cambio de pagar de contado o de recoger y no lo hace, se cobra el precio de siempre.

## 5. Dónde se va el margen

1. **La cascada del mes.** De todo lo que se vendió a precio de lista, cuánto se fue en descuentos, bonificaciones, notas, fletes y costo del crédito. De cada $100 de lista, los renglones suman $100 exactos. Por línea y por vendedor. Lo que queda se dice también de cada $100 facturados, que es la base de los clientes y la que la gente tiene en la cabeza.
2. **Quién paga menos por lo mismo.** A cada cliente se le compara, producto por producto, con los que compran igual o más que él en los últimos seis meses completos. Se toma lo que paga el de en medio de ese grupo, y si él paga menos, sale en la lista. Para que la comparación sea justa se mira qué parte de la lista vigente pagó cada quien, no los pesos, porque quien compró antes de un alza parecería barato. Cuenta la bonificación y las notas que corrigieron un precio; no cuentan el flete, el crédito, las devoluciones ni los faltantes. Una diferencia no siempre es un error, así que la lista empieza por los casos firmes: tres clientes o más para comparar, y el que paga menos no es un cliente más grande que ellos. Los que compran más en toda la empresa, los que solo tienen uno o dos para comparar y los que tienen permiso van aparte.
3. **Lo que deja cada cliente, y lo que no deja.** Todos los clientes en doce meses, de más a menos, después de todo lo que cuesta atenderlos. Los clientes y productos que quedaron en cero o en negativo salen aparte, con lo que más les pesa. El alza que haría falta sale de los precios y costos de hoy, no de los del año, y para un cliente lo primero es subir a su mínimo los productos que están abajo. **Si falta el costo de una parte de lo que compra un cliente,** esa parte no se cuenta como pérdida: sale en la lista solo si pierde aunque esa parte se quedara completa, y la app dice cuánto no está contando.
4. **Ventas abajo del mínimo.** Cuántas hubo en el mes, con quién y cuánto faltó. Las que tenían un descuento autorizado y vigente se cuentan aparte. Primero van las que se vendieron abajo de lo que cuesta el producto. Aquí una venta es lo que un cliente compró de un producto en el mes al mismo precio, no cada factura. El mínimo es el de la sección 2.

## 6. ¿Y si subo el precio?

Con un alza *a*, el volumen que se puede perder y quedar igual es *a* ÷ (*m* + *a*). Con margen de 28% y alza de 5%, se aguanta perder hasta 15.1%, ya redondeado hacia abajo. Esa cuenta dice cuánto se aguanta. La elasticidad dice cuánto se espera. En una familia van juntas; para un cliente solo se enseña nada más cuánto se aguanta, porque un cliente no se comporta como el promedio.

### La elasticidad

Dice cuánto cambia el volumen cuando el precio cambia 1%, medido con las ventas de la propia empresa y por familia de productos. Cada producto se compara contra los demás de su familia en los mismos meses: si el que subió más que sus vecinos vendió menos que ellos, ahí está el efecto del precio. Así la temporada no engaña, porque les pega a todos por igual. En términos técnicos es una regresión del logaritmo de las piezas contra el logaritmo de la lista, con efectos fijos por producto y por mes.

- **Cuándo se usa.** Hacen falta por lo menos 12 cambios de precio distintos a los de su familia, en cinco productos o más, y un resultado que no sea demasiado incierto. Un cambio es distinto si se separa medio punto o más del promedio de su familia ese mes. No entran los meses sin venta ni los productos con menos de un año de ventas. Si una familia no alcanza, la app usa la de en medio de su línea, con un rango más ancho, y lo dice. Para eso hacen falta por lo menos dos familias medidas en la línea.
- **Cuando no se puede medir,** no da cifra. Dice por qué y propone cómo medirla: que la próxima alza empiece con la mitad de los productos. Un alza pareja no enseña nada, porque no queda contra qué comparar.
- **Sin la historia de años anteriores** casi siempre pasa esto. La app funciona igual y sigue diciendo cuánto se aguanta perder.

*Ejemplo del dinero: se venden $4,800,000 al año con margen de 28%, el alza es de 5% y la elasticidad de −2. El volumen baja 9.3%. Se ganan $217,680 por precio y se pierden $124,992 por volumen: quedan $92,688 más.*

Las piezas son las de los últimos 12 meses, pero a la lista, el descuento y el costo de hoy. Si un costo acaba de subir, la diferencia es grande: una familia puede haber dejado $2 millones en el año y dejar $665 mil a los costos de hoy.

**Conviene** si se gana aun en el peor caso del rango. **No conviene** si no se gana ni en el mejor. Lo demás **depende**, y así se dice. Si la cuenta sale a favor pero en esa familia nunca se ha subido tanto, queda **sin probar**: se propone empezar con la mitad de los productos.

En la lista de todas las familias, dos casos van aparte y no entran en el total de lo que se ganaría:

- **Sin medida propia:** su cifra es prestada de otras familias. Sirve para darse una idea, no para prometer dinero.
- **Acaba de subir:** tuvo un alza y todavía no pasan tres meses completos. Primero hay que ver cuánto volumen se fue con esa. La app lo compara contra lo que se esperaba, ya sin la temporada, que es lo que cambió en esas fechas un año antes.

**Lo que esta medida no contesta.** Dice qué pasa cuando unos productos suben y otros no, y ahí parte de los clientes se cambia al de al lado, que también es de la empresa. Si sube toda la familia, lo normal es perder menos. Por eso «conviene» se sostiene y «no conviene» puede ser exagerado. Dilo en la pantalla: el texto está en `SI_SUBES_TODOS`.

**El plan.** Cada familia que conviene lleva su propia alza: la que recupera el costo que ya subió y todavía no pasa al precio o, si no le falta nada, la que ponga la persona. Nunca pasa de lo que ya se ha subido ahí. Van de tres en tres, una tanda cada trimestre, porque con más ya no se sabe qué cliente se fue por cuál. Primero las que cargan un costo sin pasar; después, las que más dejan. De cada familia se dice también cuántos productos pierden dinero hoy y cuántos seguirían perdiendo con el alza. La app también dice cuánto de la última alza general llegó de veras a las facturas, familia por familia.

## Lo que no hace

- No sabe a qué precio vende la competencia ni si el cliente dice la verdad.
- No da una elasticidad por cliente ni por producto, porque uno solo no cambia de precio las veces que hacen falta para medirla.
- No descuenta la comisión del vendedor. Si se paga sobre la venta, súmale esos puntos al margen mínimo de cada línea.
- No separa el pronto pago: va junto con las bonificaciones.
- No cambia precios en ningún sistema y no decide por la persona.

## Si quiere otra regla

Primero ve si se resuelve con los datos, que es lo más común: el mínimo, la tasa, el margen de una línea, qué cuenta como nota de precio, desde cuándo rige un costo. Eso se cambia en `prepara_datos.mjs` y no toca las cuentas.

Si de veras es otra regla, por ejemplo mirar tres meses en lugar de seis para saber cuánto compra hoy:

1. Dile a la persona qué cifras van a cambiar, con un cliente suyo de ejemplo, y espera su sí.
2. Haz una copia de `precios/` en `respaldos/precios/` y cambia el archivo de `motor/`. Los plazos que más se piden están al principio de `logica.js`, `seguimiento.js` y `elasticidad.js`, con su nombre en mayúsculas.
3. Escribe un caso con la cuenta a mano en `pruebas/mis_reglas.test.js` y corre todas las pruebas. Si se rompe una de las que venían, entiende por qué antes de cambiarla: puede ser la regla nueva o un error.
4. En `HUELLAS.txt`, cambia el renglón de ese archivo por el que da `shasum -a 256` (en Windows, `Get-FileHash`).
5. Apúntala en el `AGENTS.md` de la carpeta, en «Reglas que cambiamos en las cuentas»: el archivo, qué decía y qué dice ahora, por qué, la fecha y un caso con su cifra. Con eso la siguiente actualización la vuelve a poner. Un paquete nuevo trae otra vez la regla de fábrica, y sin ese apunte la app regresa a ella sin avisar.
