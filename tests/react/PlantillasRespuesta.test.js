import { describe, expect, it } from "vitest";
import {
  NOMBRES_PLANTILLA,
  PLANTILLAS_RESPUESTA,
  crearTextoPlantilla,
  dependenciaQueResponde,
  espaciosPendientes,
} from "../../src/servicios/plantillas-respuesta.js";

const usuario = { nombre: "Funcionaria Sintética" };
const radicado = {
  numero_radicado: "RAD-20261229-0001",
  asunto_documento: "Solicitud de  certificado. ",
  remitente_nombre: "Persona Sintética",
  dependencia_destino: "Oficina de Planeación",
};
const inicio = "Cordial saludo, Persona Sintética:\n\nEn atención a su comunicación con asunto «Solicitud de certificado», radicada con el número RAD-20261229-0001, ";
const cierre = "\n\nAtentamente,\n\nFuncionaria Sintética\nOficina de Planeación";

describe("plantillas de respuesta institucional", () => {
  it.each([
    ["general", "nos permitimos informarle lo siguiente:\n\n[Escribe aquí la respuesta]"],
    ["informacion", "adjuntamos la información requerida:\n\n[Indica qué documentos o datos entregas]"],
    ["no_disponible", "le informamos que esta dependencia no dispone de la información solicitada por el siguiente motivo:\n\n[Explica el motivo]"],
    ["no_procedente", "le informamos que no es posible acceder a lo solicitado por las siguientes razones:\n\n[Explica las razones]\n\nFundamento: [Indica la norma o el procedimiento aplicable]"],
  ])("arma el texto completo de «%s»", (clave, cuerpo) => {
    expect(crearTextoPlantilla(clave, { radicado, usuario })).toBe(`${inicio}${cuerpo}${cierre}`);
  });

  it("omite los datos ausentes sin dejar huecos", () => {
    expect(crearTextoPlantilla("general", { radicado: { numero_radicado: "RAD-1" }, usuario: {} })).toBe(
      "Cordial saludo:\n\nEn atención a su comunicación radicada con el número RAD-1, nos permitimos informarle lo siguiente:\n\n[Escribe aquí la respuesta]\n\nAtentamente,",
    );
    expect(crearTextoPlantilla("general", { radicado: null, usuario: null })).not.toMatch(/undefined|null|«»/);
  });

  it("no crea texto sin plantilla ni para la opción histórica de traslado", () => {
    expect(crearTextoPlantilla("", { radicado, usuario })).toBe("");
    expect(crearTextoPlantilla("traslado", { radicado, usuario })).toBe("");
    expect(PLANTILLAS_RESPUESTA.map(({ clave }) => clave)).not.toContain("traslado");
    expect(NOMBRES_PLANTILLA.traslado).toBe("Traslado por competencia");
  });

  it("guarda claves que caben en la columna del servidor", () => {
    for (const { clave } of PLANTILLAS_RESPUESTA) expect(clave.length).toBeLessThanOrEqual(40);
  });

  it("firma los globales con la dependencia responsable", () => {
    const global = { destino_todas_dependencias: 1, dependencia_responsable_id: 8, dependencia_destino: "Todas las dependencias" };
    expect(dependenciaQueResponde({ ...global, asignaciones: [
      { dependencia_id: 3, dependencia_nombre: "Talento Humano" },
      { dependencia_id: "8", dependencia_nombre: "Oficina de Planeación" },
    ] })).toBe("Oficina de Planeación");
    expect(dependenciaQueResponde({ ...global, dependencia_responsable: "Jurídica" })).toBe("Jurídica");
    expect(dependenciaQueResponde(global)).toBe("");
  });

  it("firma al Administrador en nombre de la dependencia, sin presentarlo como parte de ella", () => {
    const firma = (rol, datos = radicado) => crearTextoPlantilla("general", {
      radicado: datos, usuario: { nombre: "Persona de Prueba", rol },
    }).split("Atentamente,\n\n")[1];
    expect(firma("administrador")).toBe("Persona de Prueba\nAdministrador, en nombre de Oficina de Planeación");
    expect(firma("administrador", {})).toBe("Persona de Prueba\nAdministrador");
    expect(firma("funcionario")).toBe("Persona de Prueba\nOficina de Planeación");
  });

  it("detecta solo los espacios de las plantillas, en orden", () => {
    const texto = crearTextoPlantilla("no_procedente", { radicado, usuario });
    expect(espaciosPendientes(texto).map(({ inicio: desde, fin }) => texto.slice(desde, fin))).toEqual([
      "[Explica las razones]",
      "[Indica la norma o el procedimiento aplicable]",
    ]);
    expect(espaciosPendientes("Ver anexo [1] y la nota [sic].")).toEqual([]);
    expect(espaciosPendientes("")).toEqual([]);
  });
});
