---
id: FE-104
title: PDF obligatorio en el formulario de respuesta
status: completed
risk: medium
repository: ventanilla
backend_specs:
  - ../backend/specs/116-pdf-obligatorio-en-respuesta.md
---

# Contexto

El formulario permitía enviar una respuesta solo con texto. FEAT-116 exige al menos un
PDF en toda respuesta nueva.

# Objetivo

Que quien responde sepa, antes de enviar, que falta el PDF y dónde adjuntarlo.

# Fuera de alcance

- Permisos, estados, límites de archivos y campos enviados.
- Consulta de respuestas anteriores sin PDF: siguen mostrando «La respuesta no tiene PDF
  adjuntos.».

# Comportamiento esperado

- **Enviar respuesta** exige contenido válido, ningún espacio de plantilla pendiente y
  al menos un PDF. Aplica a internas, externas y globales, y a todos los roles.
- Los avisos aparecen de uno en uno, en ese orden. Con el texto listo y sin PDF:
  «Adjunta al menos un PDF para poder enviar.» e **Ir a adjuntos**.
- Pulsar el botón bloqueado no envía y lleva a **Seleccionar archivos PDF**.
- Quitar el último PDF vuelve a bloquear el envío.
- La zona de adjuntos ya no dice «opcional».
- Si el servidor rechaza el envío, se conservan texto, plantilla y PDF.

# Contrato backend relacionado

`POST /api/radicados/:numero_radicado/respuesta` responde `400` sin PDF (FEAT-116). El
servidor es la autoridad; la interfaz solo orienta.

# Accesibilidad y responsive

El aviso usa la misma región `status` de FE-103 y describe el botón bloqueado, que sigue
enfocable con `aria-disabled`. Sin desbordamiento en 320, 375, 440 y 1280 px.

# Criterios de aceptación

**Dado que** el contenido está completo y no hay PDF

**Cuando** se pulsa «Enviar respuesta»

**Entonces** no se envía nada y el foco pasa a «Seleccionar archivos PDF».

# Plan de pruebas

- React: `ConsultaRadicados`.
- Visual: `tests/visual/consulta.visual.spec.js`, casos FE-103 y FE-104.
- Revisión humana: aprobada el 2026-12-29 con Funcionario en un interno (bloqueo y envío)
  y con el formulario del Administrador.

# Trazabilidad

- Frontend: `src/paginas/ConsultaRadicados.jsx` y `css/pages/consulta-responder.css`.
- Backend relacionado: FEAT-116.
- Reemplaza la regla de adjuntos opcionales de [068](068-selector-adjuntos-respuesta-css.md),
  [077](077-formulario-respuesta-institucional-ui.md) y
  [078](078-plantillas-respuesta-institucional.md).
- Documentación: `README.md`.
