# Lo que la app debe pasar

Hay tres revisiones. Dos las hace la computadora; la tercera la haces tú, con la página abierta.

## 1. Las cuentas, las herramientas y las pantallas

```sh
node --test precios/pruebas/*.test.js
```

Tardan menos de un minuto. Prueban las cuentas con casos chicos que se pueden hacer a mano, y las pantallas, las copias y los nombres con la empresa inventada de `ejemplo/`. Estas son las cuentas que conviene saberse:

| Caso | Resultado |
|---|---|
| Lista $100, 8% de descuento, 3% de bonificación, 1.5% de notas, $2.40 de flete, 45 días al 14%, costo $58 | Neto $83.85, contribución $25.85, margen 30.8% |
| $4,800,000 al año, margen 28%, pide 10%, promete 25% más | En todo, −$264,000. Solo en lo adicional, +$216,000. Para quedar igual, 55.6% más |
| Un descuento igual o mayor que el margen | No hay volumen que lo compense, y lo dice con palabras |
| Alza de 5% con margen de 28% | Se aguanta perder 15.1% |
| Compraba 1,000, prometió 1,250, compró 1,030 | Cumplió 12% de lo adicional que ofreció |
| Prometió $12,000 al mes por tres meses y se le facturaron $33,600 | No cumplió: 93% de $36,000 |
| Costo $58, margen mínimo 20% | Mínimo de $72.50. Si se le van $10 de cada $100 en flete y bonificaciones y el margen es después de eso, $82.86 |

`herramientas.test.js` arma una ferretería inventada y le mete los defectos de siempre, uno por uno: IVA, cajas contra piezas, un archivo cargado dos veces, un mes que falta, un descuento sin el que tenía antes. `revisa.mjs` debe encontrar cada uno. También arma la versión para vendedores y busca adentro costos, mínimos, la tasa del crédito, quién autorizó cada descuento, notas y cualquier texto escrito a mano que nadie haya aprobado. `sin_nombres.test.js` corre todas las órdenes, también las que fallan, con archivos que traen el nombre de un cliente en la descripción, en un comentario, en el estatus y hasta en el título de una columna. No debe salir ninguno, y las cifras deben ser las mismas que con los nombres. `datos.test.js` comprueba que no se toque un archivo de la persona, aunque se llame como los de la app, que escribir encima deje una copia y que cada parte se pueda regresar sin mover las demás: los datos, el programa que los acomoda, las pantallas, los colores y lo anotado.

## 2. La app construida, con los datos de la persona

```sh
node precios/pruebas/mi_app.mjs --sin-pagina     # antes de armar la app
node precios/pruebas/mi_app.mjs                  # antes de enseñársela
```

Vuelve a correr las pruebas de arriba y dice «Bien» o «Falla» en cada punto:

- El paquete está completo y nadie le cambió nada.
- Los datos no tienen errores y la venta se comparó con un reporte de la persona.
- Sin los nombres salen las mismas cifras que con ellos.
- Cada función da cifras completas, las cuentas que dicen que suman, suman, y no quedó un renglón sin leer.
- Lo facturado en doce meses es la suma de las ventas contada aparte, y sale lo mismo por línea, por vendedor y en total.
- Ningún descuento que ya terminó sale en «¿A cómo se lo doy?», y ningún cliente con dos claves sale como incumplido sin haberlo preguntado.
- Lo que dice que compró cada cliente es lo que se le facturó, también contado aparte.
- El texto para el cliente no trae el mínimo, el costo ni lo que se gana, en ninguna solicitud ni con ninguna respuesta.
- Las cuentas dan lo mismo dentro de la página que en la terminal.
- `Precios.html` está al día y no puede conectarse a ningún lado. Si existe `Precios_vendedor.html`, tampoco trae costos ni notas, no recomienda y se puede leer en un iPhone, que no corre programas.

Si algo falla, arréglalo donde nace: los datos en `prepara_datos.mjs`, y una pantalla que hayas cambiado, en la carpeta `app/` de la persona. No cambies la prueba para que pase.

## 3. Lo que se revisa a ojo

Abre `Precios.html` con doble clic, como lo hará la persona. Si puedes manejar un navegador, hazlo tú primero.

1. **Cada pestaña, un cliente y un producto, tocándolos.** Si abres cada dirección, no ves lo que le pasa a la persona. El título debe verse completo y nada se encima, también en una ventana angosta como de celular.
2. **Un cliente a mano.** Escoge un cliente y un producto. Con la factura, el costo y la calculadora, haz la cuenta de lo que deja una pieza y compárala con la pantalla. Una sola cuenta hecha aparte encuentra más errores que mirar veinte pantallas.
3. **Una solicitud completa.** Anota una, prueba otro precio, contéstala, cierra la página, vuelve a abrirla y ve que siga ahí, en el historial. Al final quítala en «Lo que has anotado», al pie de la app.
4. **El texto del cliente.** Cópialo y léelo como si fueras el cliente.
5. **Lo que falta se dice.** Busca un producto sin costo, un cliente nuevo y, en Margen, la parte de subir precios si no hay historia de años anteriores. Ninguna debe enseñar un cero, un hueco o una palabra en inglés. Si cambiaste una pantalla y un recuadro sale vacío, casi siempre es un campo mal escrito: búscalo con `que_da.mjs`.
6. **Los nombres.** La persona los ve completos en la app. Tú no los necesitas: si vas a mirar la pantalla, pídele permiso antes, porque ahí salen.
7. **Sin internet.** Pídele que apague el wifi y abra la página. Debe funcionar igual.
8. **Con la persona.** Pídele que conteste un descuento real sin ayudarle. Donde se detenga, hay algo que arreglar.
