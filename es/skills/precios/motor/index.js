// Copia de la app «Precios y descuentos» de Anotado, igual a la que ya está probada. No se edita: si la persona quiere otra regla,
// lee «Si quiere otra regla» en REGLAS.md. Las pruebas están en ../pruebas/.
//
// Todo lo que usan las pantallas, en un solo lugar:  import { prepara, bandeja } from './precios/motor/index.js';
export * from './logica.js';
export * from './seguimiento.js';
export * from './elasticidad.js';
export * from './textos.js';
export { ErrorDeApp } from './comun.js';
