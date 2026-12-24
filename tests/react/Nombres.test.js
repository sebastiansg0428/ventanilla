import { describe, expect, it } from "vitest";
import { formatearNombrePersona } from "../../src/servicios/nombres.js";

describe("formato de nombres de persona", () => {
  it.each([
    ["JUAN PÉREZ GONZÁLEZ", "Juan Pérez González"],
    ["juan pérez gonzález", "Juan Pérez González"],
    ["jUaN pÉrEz", "Juan Pérez"],
    ["  ana   maría  ñáñez ", "Ana María Ñáñez"],
    ["ÁLVARO ÚSUGA", "Álvaro Úsuga"],
    ["MARÍA DE LA CRUZ", "María de la Cruz"],
    ["PEDRO DE LOS RÍOS", "Pedro de los Ríos"],
    ["LUIS DEL VALLE", "Luis del Valle"],
    ["JOSÉ ORTEGA Y GASSET", "José Ortega y Gasset"],
    ["CARLOS LA ROTTA", "Carlos La Rotta"],
    ["DE LA CRUZ PEDRO", "De la Cruz Pedro"],
    ["ana pérez-gómez", "Ana Pérez-Gómez"],
    ["LUCÍA D'ANGELO", "Lucía D'Angelo"],
    ["j.p. rojas", "J.P. Rojas"],
    ["gloria 2", "Gloria 2"],
    ["   ", ""],
    [undefined, ""],
  ])("convierte %j en %j", (entrada, esperado) => {
    expect(formatearNombrePersona(entrada)).toBe(esperado);
    expect(formatearNombrePersona(esperado)).toBe(esperado);
  });
});
