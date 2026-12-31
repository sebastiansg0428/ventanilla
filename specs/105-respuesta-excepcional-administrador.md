---
id: FE-105
title: Respuesta excepcional del Administrador con motivo
status: completed
risk: medium
repository: ventanilla
backend_specs:
  - ../backend/specs/117-respuesta-excepcional-administrador.md
---

# Contexto

El Administrador puede responder externos como excepción. El formulario no pedía el
motivo, firmaba como si perteneciera a la dependencia y la acción no aparecía en globales.

# Objetivo

Que la excepción sea explícita para quien responde, para el ciudadano y para quien revise
la trazabilidad.

# Fuera de alcance

- Formulario del Funcionario, internos individuales y permisos de Ventanilla.
- Reporte de excepciones en el dashboard.

# Comportamiento esperado

- El Administrador ve **Responder** en externos y en globales que requieren respuesta. En
  internos individuales sigue sin verlo.
- Solo para ese rol, Redacción empieza con «Respondes en nombre de <dependencia>» y
  **Motivo de la excepción**, de 10 a 2.000 caracteres.
- Los avisos aparecen de uno en uno: espacios de la plantilla, motivo y PDF. El del motivo
  dice «Escribe el motivo de la excepción para poder enviar.» y ofrece **Ir al motivo**.
- Las plantillas firman con el nombre y «Administrador, en nombre de <dependencia>».
- El motivo cuenta como borrador: Cancelar, la X y Escape piden confirmación.
- Si el servidor rechaza el envío, se conservan motivo, texto, plantilla y PDF.
- La trazabilidad muestra el motivo con su presentación actual.

# Contrato backend relacionado

Se envía `motivo_excepcion` solo si el rol es Administrador (FEAT-117). El servidor es la
autoridad de la regla.

# Accesibilidad y responsive

Grupo con nombre, etiqueta y ayuda asociadas, `aria-required` y foco al motivo desde el
aviso o el botón bloqueado. Sin desbordamiento de 320 a 1690 px.

# Criterios de aceptación

**Dado que** el Administrador completó la respuesta sin motivo

**Cuando** pulsa «Enviar respuesta»

**Entonces** no se envía nada y el foco pasa a «Motivo de la excepción».

# Plan de pruebas

- React: `ConsultaRadicados` y `PlantillasRespuesta`.
- Visual: `tests/visual/consulta.visual.spec.js`, casos FE-105.
- Revisión humana: externo, global, interno y Funcionario.

# Evidencia de verificación — 2026-12-29

- React: 547 aprobadas. Legacy: 39 aprobadas. `lint:css` y `build`: aprobados.
- Visual de Consulta: 104 aprobadas, 9 omitidas y 19 fallidas por tiempo de carga del
  equipo; las 19 se repitieron con menos carga y pasaron.
- Revisión humana aprobada por el responsable el 2026-12-30:
  - Administrador en un externo: envío bloqueado sin motivo y sin PDF, respuesta guardada
    y motivo visible en la trazabilidad.
  - Funcionario en un global: el formulario no pide motivo.
  - Administrador en un global: solo se vio la acción **Responder**. El envío en globales y
    el bloqueo en internos individuales quedan cubiertos por las pruebas automáticas.

# Trazabilidad

- Frontend: `src/componentes/CampoMotivoExcepcion.jsx`,
  `src/paginas/ConsultaRadicados.jsx`, `src/servicios/plantillas-respuesta.js` y
  `css/pages/consulta-responder.css`.
- Backend relacionado: FEAT-117.
- Documentación: `README.md`.
