// Plantillas de redacción de la respuesta institucional (spec 103).
// Solo preparan texto editable: no cambian estados ni inician traslados.
export const PLANTILLAS_RESPUESTA = [
  {
    clave: "general",
    nombre: "Respuesta general",
    cuerpo: "nos permitimos informarle lo siguiente:\n\n[Escribe aquí la respuesta]",
  },
  {
    clave: "informacion",
    nombre: "Entrega de información",
    cuerpo: "adjuntamos la información requerida:\n\n[Indica qué documentos o datos entregas]",
  },
  {
    clave: "no_disponible",
    nombre: "Información no disponible",
    cuerpo: "le informamos que esta dependencia no dispone de la información solicitada por el siguiente motivo:\n\n[Explica el motivo]",
  },
  {
    clave: "no_procedente",
    nombre: "Solicitud no procedente",
    cuerpo: "le informamos que no es posible acceder a lo solicitado por las siguientes razones:\n\n[Explica las razones]\n\nFundamento: [Indica la norma o el procedimiento aplicable]",
  },
];

// «traslado» ya no se ofrece, pero existe en respuestas antiguas.
export const NOMBRES_PLANTILLA = {
  ...Object.fromEntries(PLANTILLAS_RESPUESTA.map(({ clave, nombre }) => [clave, nombre])),
  traslado: "Traslado por competencia",
};

const ESPACIOS = PLANTILLAS_RESPUESTA.flatMap(({ cuerpo }) => cuerpo.match(/\[[^\]]+\]/g));

const limpiar = (valor) => String(valor ?? "").replace(/\s+/g, " ").trim();

/** Dependencia que responde: la de destino o, en globales, la responsable. */
export function dependenciaQueResponde(radicado) {
  if (Number(radicado?.destino_todas_dependencias) !== 1)
    return limpiar(radicado?.dependencia_destino);
  const responsable = (radicado.asignaciones || []).find(
    ({ dependencia_id }) =>
      Number(dependencia_id) === Number(radicado.dependencia_responsable_id),
  );
  return limpiar(
    responsable?.dependencia_nombre ||
      radicado.dependencia_responsable ||
      radicado.seguimiento_dependencia_nombre,
  );
}

/** Texto completo de una plantilla; omite los datos que el radicado no tenga. */
export function crearTextoPlantilla(clave, { radicado, usuario }) {
  const plantilla = PLANTILLAS_RESPUESTA.find((opcion) => opcion.clave === clave);
  if (!plantilla) return "";
  const remitente = limpiar(radicado?.remitente_nombre);
  const asunto = limpiar(radicado?.asunto_documento).replace(/[.\s]+$/, "");
  const numero = limpiar(radicado?.numero_radicado);
  const referencia = [
    "En atención a su comunicación",
    asunto && ` con asunto «${asunto}»`,
    numero && `${asunto ? "," : ""} radicada con el número ${numero}`,
  ].filter(Boolean).join("");
  const dependencia = dependenciaQueResponde(radicado);
  // El Administrador responde como excepción y no pertenece a la dependencia (spec 105).
  const cargo = usuario?.rol === "administrador"
    ? `Administrador${dependencia ? `, en nombre de ${dependencia}` : ""}`
    : dependencia;
  const firma = [limpiar(usuario?.nombre), cargo]
    .filter(Boolean)
    .join("\n");
  return [
    `Cordial saludo${remitente ? `, ${remitente}` : ""}:`,
    `${referencia}, ${plantilla.cuerpo}`,
    "Atentamente,",
    firma,
  ].filter(Boolean).join("\n\n");
}

/** Espacios de las plantillas que siguen sin completar, en orden de aparición. */
export function espaciosPendientes(texto) {
  return ESPACIOS
    .map((espacio) => ({ espacio, inicio: texto.indexOf(espacio) }))
    .filter(({ inicio }) => inicio >= 0)
    .sort((a, b) => a.inicio - b.inicio)
    .map(({ espacio, inicio }) => ({ inicio, fin: inicio + espacio.length }));
}
