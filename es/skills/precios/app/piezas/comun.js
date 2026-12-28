// Lo chico que usan las pantallas.

/** Deja que la pantalla se pinte antes de seguir con un cálculo. */
export const respira = () => new Promise((sigue) => { setTimeout(sigue); });

// La razón social y el giro casi nunca se dicen al hablar: «Comercializadora El Tornillo Feliz, S.A. de C.V.» es «El Tornillo Feliz».
// Si tu empresa le dice de otro modo a sus clientes, cambia aquí la lista de giros.
const SOCIEDAD = /[\s,]+(?:s\.?\s*a\.?\s*p\.?\s*i\.?|s\.?\s*de\s*r\.?\s*l\.?|s\.?\s*a\.?|s\.?\s*c\.?|a\.?\s*c\.?)(?:\s*de\s*c\.?\s*v\.?)?\s*$/i;
const GIRO = /^(?:abarrotes|almacenes|autotransportes|boutique|cadena|comercial|comercializadora|constructora|corporativo|distribuciones|distribuidora|empresas?|fábrica|ferretería|grupo|hoteles|hotel|importadora|industrias?|materiales|operadora|productos|proveedora|refaccionaria|restaurantes?|servicios|super|taller|talleres|tiendas?)\s+/i;
/** El nombre de un cliente como se dice al hablar. El giro solo se quita si lo que queda se entiende solo. */
export const corto = (nombre) => {
  const t = String(nombre).trim().replace(SOCIEDAD, '') || String(nombre).trim(), sin = t.replace(GIRO, '');
  return sin.split(/\s+/).length > 1 && !/^(?:de|del|la|las|los|y|e)\s/i.test(sin.replace(/^(?:la|las|los)\s+(?=\S+\s+\S)/i, '')) ? sin : t;
};
/** La primera letra en mayúscula. */
export const mayuscula = (t) => String(t).replace(/^./, (x) => x.toUpperCase());
