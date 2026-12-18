---
id: 055
title: Modularización CSS de respuestas internas
status: completed
repository: ventanilla
---

# Modularización CSS de respuestas internas

**Estado:** completed

## Objetivo

Separar los estilos exclusivos de la bandeja de respuestas internas en su
módulo CSS propio, manteniendo la apariencia, accesibilidad y comportamiento
actuales.

## Alcance

- Mover a `ventanilla/css/pages/respuestas-internas.css` el bloque scoped de
  `.internas-bandeja` y sus clases anidadas.
- Conservar encabezados, controles, subpestañas, tarjetas recibidas y enviadas,
  filtros, indicadores, estados de carga/error/vacío, adjuntos, paginación,
  foco y reglas responsive.
- Mantener en `legacy.css` los estilos compartidos de recepción interna,
  modales, detalles, trazabilidad y respuestas institucionales.

## Compatibilidad

- No se modifican JSX, clases públicas, rutas, APIs, payloads, permisos,
  consultas, datos ni lógica de negocio por esta extracción CSS.
- Se conserva el orden de imports de `style.css`.
- La regla contextual de `.consulta-dependencia` para `.internas-bandeja`
  permanece sin cambios.
- Las specs 050, 051 y 054 mantienen sus estados y contenido actuales.

## Criterios de aceptación

- Las reglas exclusivas de `.internas-bandeja` aparecen únicamente en
  `respuestas-internas.css`.
- La bandeja conserva apariencia equivalente en dependencias, Ventanilla y
  Administrador.
- Subpestañas, filtros, paginación, tarjetas, adjuntos y acciones mantienen su
  comportamiento y foco visible.
- Los estados de carga, error y vacío continúan siendo legibles y responsive.
- Las pruebas relacionadas, el build, la suite legacy y `git diff --check`
  pasan.
- La revisión visual descrita a continuación forma parte de la evidencia de
  cierre de esta spec.

## Revisión visual aprobada

Se validaron manualmente respuestas recibidas y radicados enviados, tarjetas,
filtros, subpestañas, paginación, estados vacío/carga/error, apertura de PDF,
acciones, foco visible, navegación por teclado y adaptación móvil sin
desbordamiento horizontal.

## Evidencia de cierre — 2026-12-17

- `RespuestasInternas.test.jsx` y `ConsultaRadicados.test.jsx`, junto con las
  pruebas relacionadas de autenticación y radicación, aprobaron 240 pruebas
  React.
- `npm run test:legacy`: 39 pruebas aprobadas.
- `npm run build` y `npm run lint:css`: aprobados.
- Las pruebas visuales aprobaron login y la insignia de respuestas internas
  pendientes en 320, 375, 440 px y escritorio; se verificaron foco,
  navegación, estados y ausencia de overflow.
- Las reglas exclusivas de `.internas-bandeja` permanecen en
  `pages/respuestas-internas.css`; la regla contextual de
  `.consulta-dependencia` permanece en `pages/consulta.css`.
