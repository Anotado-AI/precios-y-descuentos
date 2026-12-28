# Precios y descuentos

Una app que te dice cuánto ganas o dejas de ganar con cada descuento que te piden, y qué clientes cumplieron lo que prometieron a cambio.

Es para quien autoriza los descuentos en una empresa que vende a otras empresas. Funciona en tu computadora, con tus datos, y Anotado no los recibe. Puedes probarla antes con una empresa inventada en [anotado.ai/app/precios-y-descuentos/](https://anotado.ai/app/precios-y-descuentos/).

## Cómo armarla con tus datos

Tu IA la arma por ti: acomoda tus archivos, comprueba contigo que los totales cuadren y te la deja lista. Necesitas dos cosas:

- **Una IA que abra carpetas de tu computadora:** Claude, ChatGPT (en su parte «Codex») o Antigravity, de Google. El chat del navegador no alcanza. En [anotado.ai/con-tu-ia](https://anotado.ai/con-tu-ia) están los pasos y los precios de cada una.
- **Tus archivos.** Tus ventas de los últimos 12 meses, producto por producto, y tu lista de productos con su costo, en Excel o CSV.

### Si ya usas una de esas IA

Crea una carpeta nueva llamada `Mis precios`, ábrela en tu IA y pégale este mensaje. Ella baja lo que falta.

```text
Quiero armar mi app «Precios y descuentos» con el paquete de Anotado. Usa el que ya esté en esta carpeta (`precios.zip` o la carpeta `precios`). Si no está, baja `https://github.com/Anotado-AI/precios-y-descuentos/releases/download/v1.0.0/precios.zip` a esta carpeta. No hace falta git; si necesitas permiso para usar internet, pídemelo y dime de qué dirección es. Si no puedes bajarlo, no busques otra vía: dime que lo baje yo de `anotado.ai/app/precios-y-descuentos`.

Antes de abrir o mover nada, revisa la carpeta. Si hay otra app, detente y avísame. Si ya está armada mi app aquí, no encimes nada y sigue «Si aquí ya está esta misma app» en `precios/CONSTRUYELA.md` para respaldar mis datos y cambios. Si no, descomprime el `.zip` si hace falta, comprueba con `HUELLAS.txt` que llegó completo; si algo no coincide, no corras nada y dime que baje otra vez el `.zip` de esa página. Si todo coincide, lee `precios/CONSTRUYELA.md`. Antes de usar sus programas, lee el código, explícame en palabras sencillas qué hace y si viste algo raro, y sigue los pasos.

No programo: háblame en palabras de mi negocio. Trabaja solo en esta carpeta, no me pidas contraseñas y pregúntame antes de abrir cualquier archivo con nombres de clientes o empleados.
```

### Si prefieres bajar el archivo tú

1. Baja [precios.zip](https://github.com/Anotado-AI/precios-y-descuentos/releases/download/v1.0.0/precios.zip). No necesitas cuenta de GitHub.
2. Ponlo en una carpeta nueva llamada `Mis precios` sin abrirlo (si tu navegador lo abrió solo, mueve la carpeta que salió).
3. Abre esa carpeta en tu IA y pégale el mensaje de arriba.

### Si usas plugins o skills

- **En Claude,** agrega `Anotado-AI/precios-y-descuentos` desde la pantalla de plugins e instala `precios`. En Claude Code también puedes escribir `/plugin install precios --marketplace Anotado-AI/precios-y-descuentos`.
- **En otra IA que use skills,** copia la carpeta `es/skills/precios` a donde guardas tus skills.

Después pídele: «Ayúdame a armar mi app Precios y descuentos».

## Cuando ya esté armada

La abres con doble clic, sin IA. Para cargar las ventas de cada mes sí necesitas tu IA.

## Qué hay en este repositorio

| Carpeta o archivo | Qué es |
|---|---|
| `es/skills/precios/` | La app completa en español. Trae lo mismo que `precios.zip` |
| `es/skills/precios/CONSTRUYELA.md` | La guía que sigue tu IA. La primera parte es para ti |
| `es/skills/precios/HUELLAS.txt` | La lista de archivos para comprobar que llegaron completos |

La app no manda tus datos a internet. Tu IA sí envía lo que lee de tus archivos a la empresa que la hace: la guía explica qué ve y qué no.

Ya la armamos completa con Claude, ChatGPT y Antigravity. La probamos en Mac y todavía no en Windows, así que ahí algo puede fallar.

## Qué puedes hacer con ella

Puedes usarla y cambiarla en tu empresa, y compartirla sin cobrar y sin fines comerciales. Un consultor puede cobrarte por instalarla o adaptarla a tu negocio.

Nadie puede venderla, ni sola ni como parte de otro producto. Las condiciones completas están en [LICENSE.txt](LICENSE.txt), en inglés (Sustainable Use License 1.0).

¿Encontraste un error? Repórtalo en [Issues](https://github.com/Anotado-AI/precios-y-descuentos/issues), sin datos de tu negocio.
