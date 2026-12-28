// El calendario de la app. Los días se cuentan desde 1970 y los meses son año × 12 + mes − 1: así los usa el motor.
//
// `hoy` es el día con el que se hacen las cuentas y `real`, la fecha de la computadora. Son el mismo, salvo cuando faltan ventas por cargar: entonces
// las cuentas se quedan en el último día del mes que sigue a esas ventas, y lo que se lee en la pantalla sigue siendo la fecha de verdad.
import { cuando, fechaCorta, fechaLarga, nombreDelMes } from '../motor/formato.js';
import { diaDeFecha } from '../motor/logica.js';
import { fechaDeDia, fechaDeMes } from '../herramientas/entradas.js';

/** La fecha de esta computadora, como 2026-12-24. */
export const fechaDeHoy = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

export function creaReloj({ hoy, real }) {
  const iso = (dia) => (dia === hoy ? real : fechaDeDia(dia));
  return {
    hoy, iso,
    /** mar 22 dic */ corta: (dia, o) => fechaCorta(iso(dia), o),
    /** martes 22 de diciembre de 2026 */ larga: (dia, o) => fechaLarga(iso(dia), o),
    /** hoy, ayer, hace 12 días */ cuando: (dia) => cuando(dia, hoy),
    mes: (m) => { const nombre = nombreDelMes((((m % 12) + 12) % 12) + 1); return { mes: m, nombre, corto: nombre.slice(0, 3), anio: Math.floor(m / 12), dia_inicio: diaDeFecha(fechaDeMes(m)) }; },
  };
}
