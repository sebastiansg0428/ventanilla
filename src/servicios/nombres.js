const CONECTORES = new Set(["de", "del", "y"]);
const ARTICULOS = new Set(["la", "las", "los"]);

// Unifica un nombre de persona: inicial en mayúscula y resto en minúscula.
// Los conectores internos («de la», «del», «y») quedan en minúscula.
export function formatearNombrePersona(texto) {
  const palabras = String(texto ?? "")
    .trim()
    .toLocaleLowerCase("es")
    .split(/\s+/);
  return palabras
    .map((palabra, indice) => {
      const esInterna = indice > 0 && indice < palabras.length - 1;
      const esConector =
        CONECTORES.has(palabra) ||
        (ARTICULOS.has(palabra) && palabras[indice - 1] === "de");
      if (esInterna && esConector) return palabra;
      // También después de guion, apóstrofo o punto: Pérez-Gómez, D'Angelo, J.P.
      return palabra.replace(/(^|[-'’.])(\p{L})/gu, (_, previo, letra) =>
        previo + letra.toLocaleUpperCase("es"),
      );
    })
    .join(" ");
}
