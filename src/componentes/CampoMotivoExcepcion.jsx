import { useState } from "react";

/**
 * Justificación del Administrador cuando responde en lugar de la dependencia (spec 105).
 * Como CampoRespuesta, guarda su texto para que escribir no redibuje toda la página.
 * Sin `required`: el aviso del formulario indica qué falta y en qué orden.
 */
export function CampoMotivoExcepcion({ dependencia, alCambiar, ref, disabled }) {
  const [texto, setTexto] = useState("");
  const corto = texto.trim().length < 10;
  return (
    <div
      className="respuesta-excepcion"
      role="group"
      aria-labelledby="excepcion-respuesta-titulo"
    >
      <p id="excepcion-respuesta-titulo" className="respuesta-excepcion-titulo">
        Respondes en nombre de {dependencia || "la dependencia responsable"}
      </p>
      <label htmlFor="motivo-excepcion">Motivo de la excepción *</label>
      <textarea
        id="motivo-excepcion"
        ref={ref}
        disabled={disabled}
        aria-required="true"
        maxLength={2000}
        rows={2}
        value={texto}
        onChange={(evento) => {
          setTexto(evento.target.value);
          alCambiar(evento.target.value);
        }}
        placeholder="Ejemplo: la dependencia no tiene funcionario disponible y el plazo está por vencer."
        aria-describedby="ayuda-motivo-excepcion contador-motivo-excepcion"
      />
      <div className="respuesta-excepcion-pie">
        <p id="ayuda-motivo-excepcion">
          Queda en la trazabilidad interna; no se incluye en la respuesta al ciudadano.
        </p>
        <p
          id="contador-motivo-excepcion"
          className={`respuesta-contador${corto ? " respuesta-contador--corto" : ""}`}
        >
          {texto.length.toLocaleString("es-CO")} / 2.000
          {corto && " · mínimo 10"}
        </p>
      </div>
    </div>
  );
}
