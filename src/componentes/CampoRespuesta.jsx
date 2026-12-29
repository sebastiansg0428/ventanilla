import { useState } from "react";

/**
 * Área de escritura de la respuesta. Guarda el texto en su propio estado para que
 * cada tecla redibuje solo este campo y no toda la página de Consulta.
 * `base` es un objeto `{ texto }`: uno nuevo reemplaza lo que haya en el campo.
 */
export function CampoRespuesta({ base, alCambiar, ref, disabled }) {
  const [baseAplicada, setBaseAplicada] = useState(base);
  const [texto, setTexto] = useState(base.texto);
  if (base !== baseAplicada) {
    setBaseAplicada(base);
    setTexto(base.texto);
  }
  const corto = texto.trim().length < 10;
  return (
    <>
      <textarea
        id="contenido-respuesta"
        ref={ref}
        disabled={disabled}
        required
        minLength={10}
        maxLength={10000}
        rows={8}
        value={texto}
        onChange={(evento) => {
          setTexto(evento.target.value);
          alCambiar(evento.target.value);
        }}
        placeholder="Redacta la respuesta para el remitente…"
        aria-describedby="contador-respuesta"
      />
      <p
        id="contador-respuesta"
        className={`respuesta-contador${corto ? " respuesta-contador--corto" : ""}`}
      >
        {texto.length.toLocaleString("es-CO")} / 10.000
        caracteres
        {corto && " · mínimo 10"}
      </p>
    </>
  );
}
