// La elasticidad: que encuentre la verdad cuando la hay, que lo diga cuando no se puede, y que el dinero cuadre a mano.
import test from 'node:test';
import assert from 'node:assert/strict';
import { elasticidadDe, cambioDeVolumen, siMueveElPrecio } from '../motor/elasticidad.js';
import { con, CERRADO, cerca, revisaSalida } from './ayuda.js';

/** Seis productos de una familia, 24 meses. Cada uno cambia de precio a su tiempo, y el volumen responde exactamente con la elasticidad dada. */
function exacta(e, { productos = 6, parejo = false } = {}) {
  const historia = [];
  for (let p = 0; p < productos; p += 1) for (let i = 0; i < 24; i += 1) {
    let precio = 100 + 10 * p;
    for (let k = 0; k < 3; k += 1) if (i >= 4 + 6 * k + (parejo ? 0 : p % 5)) precio *= parejo ? 1.04 : 1 + 0.02 * (1 + ((p + k) % 4));
    historia.push({ producto: `H${p}`, mes: CERRADO - 36 + i, cantidad: (500 + 100 * p) * (1 + 0.3 * Math.sin(i / 2)) * (precio / 100) ** e, lista: precio });
  }
  return con({ familias: [{ id: 'F', nombre: 'Familia F' }], productos: [{ id: 'P', nombre: 'Producto P', linea: 'A', familia: 'G', lista: 100, costo: 72, minimo: 80 }, ...Array.from({ length: productos }, (_, p) => ({ id: `H${p}`, nombre: `H ${p}`, linea: 'A', familia: 'F', lista: 100, costo: 72 }))], historia_de_precios: historia });
}

test('Encuentra la elasticidad exacta, aunque todos suban y bajen juntos con la temporada', () => {
  for (const e of [-0.5, -1, -2.3, -4]) { const r = elasticidadDe(exacta(e), { familia: 'F' }); assert.equal(r.nivel, 'familia'); assert.equal(r.valor, e); cerca(r.sin_redondear, e, 1e-6); cerca(r.error, 0, 1e-6); }
});

test('Si la lista siempre subió pareja, dice que no se puede medir y qué hacer', () => {
  const b = exacta(-2, { parejo: true }), r = elasticidadDe(b, { familia: 'F' });
  assert.equal(r.nivel, 'no_alcanza'); assert.equal(r.valor, null); assert.match(r.de_donde, /siempre subió pareja/); assert.match(r.de_donde, /empieza con la mitad de los productos/);
  assert.equal(elasticidadDe(exacta(-2, { productos: 3 }), { familia: 'F' }).nivel, 'no_alcanza');      // con tres productos no alcanza
  assert.equal(elasticidadDe(con({}), { producto: 'P' }).nivel, 'no_alcanza');                           // y sin historia, tampoco
});

test('El dinero, a mano: $4,800,000 con margen de 28%, alza de 5% y elasticidad de −2', () => {
  const b = con({}), r = siMueveElPrecio(b, { producto: 'P' }, 5, { elasticidad: -2 });
  // 1.05⁻² = 0.907: se va 9.3%. Precio: 4,800,000 × 5% × 90.7% = 217,680. Volumen: 1,344,000 × −9.3% = −124,992
  assert.equal(r.volumen_pct, -9.3); assert.equal(r.precio, 217680); assert.equal(r.volumen, -124992); assert.equal(r.cambio, 92688);
  assert.equal(r.empata_con_volumen_pct, -15.2);                                                         // la misma cuenta de REGLAS.md: 5 ÷ 33
  cerca(cambioDeVolumen(r.empata_con_elasticidad, 5), -15.2, 0.3);
  const baja = siMueveElPrecio(b, { producto: 'P' }, -5, { elasticidad: -2 });
  // 0.95⁻² = 1.108. Precio: −240,000 × 110.8% = −265,920. Volumen: 1,344,000 × 10.8% = 145,152
  assert.deepEqual([baja.volumen_pct, baja.precio, baja.volumen, baja.cambio, baja.empata_con_volumen_pct], [10.8, -265920, 145152, -120768, 21.7]);
  revisaSalida(r); revisaSalida(baja);
  // Sin elasticidad medida no inventa el resultado, pero sí dice cuánto se aguanta perder
  const nada = siMueveElPrecio(b, { producto: 'P' }, 5); assert.equal(nada.cambio, null); assert.match(nada.texto, /puedes perder hasta 15\.2% del volumen y quedas igual/);
});
