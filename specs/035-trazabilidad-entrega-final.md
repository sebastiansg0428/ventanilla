---
id: FEAT-TRAZABILIDAD-ENTREGA-FINAL
title: Trazabilidad clara de la entrega final
status: completed
risk: high
repositories:
  - backend
  - ventanilla
---

# Objetivo

Presentar la entrega final acreditada de un radicado externo como una sola
actuación comprensible, sin eliminar los eventos técnicos de auditoría.
Integrar en el mismo historial los eventos del portal ciudadano y los canales
físicos de entrega.

# Comportamiento

- `entrega_registrada` seguido de `entrega_acreditada`, con el mismo actor y
  minuto, se unifica visualmente como `Entrega final acreditada`.
- La tarjeta muestra responsable, rol, fecha, motivo de la actuación original
  y la transición `Respondido → Entregado`.
- `entrega_anulada` seguido de `entrega_estado_restaurado` se presenta de forma
  equivalente como `Entrega final anulada`, con `Entregado → Respondido`.
- Una pareja incompleta o que no coincida en actor/minuto permanece visible sin
  inventar ni ocultar información.
- El backend conserva ambos eventos y no cambia el contrato `/historial`.
- El seguimiento unificado muestra respuesta registrada, publicación o retiro
  oficial, acceso ciudadano, descargas por documento y acuse web.
- El modal de detalle del radicado muestra, en una sección propia, las descargas
  de PDF y los acuses web confirmados, con su fecha y el canal Portal web.
- La sección reutiliza la línea de tiempo existente, sin agregar una tarjeta
  exterior con un estilo distinto.
- Las descargas y los acuses aparecen en orden cronológico, con segundos para
  que se distinga la secuencia cuando ocurren dentro del mismo minuto. Sus
  marcas UTC se convierten a la hora local de Bogotá antes de mostrarse.
- El encabezado del grupo muestra fecha, hora de Bogotá y actor `Ciudadano`;
  cada descarga y acuse conserva además su propia hora detallada.
- La descarga y el acuse se agrupan bajo el actor genérico `Ciudadano` y el
  canal `Portal web`, con el mismo borde azul de los grupos de actuaciones
  internas; no se inventa el nombre de quien consulta.
- Publicación, acceso y descarga no se presentan como entrega final acreditada;
  solo el acuse web o la acreditación física confirman el cierre.
- Los eventos de publicación identifican actor/rol y fecha; las descargas
  identifican cada PDF como máximo una vez.
- Los eventos `respuesta_publicada_portal` y `respuesta_retirada_portal` tienen
  títulos específicos en el historial, conservando actor, fecha y motivo.
- El canal `Portal web` se distingue de correo electrónico, presencial y
  mensajería, sin duplicar el registro de entrega web existente.
- El retiro después de un acuse está bloqueado por backend y no altera la
  entrega final vigente.

# Aceptación

- La entrega acreditada aparece como una sola tarjeta, no como `Evento histórico`.
- No se muestra `No registrada en este evento` para la tarjeta de entrega final.
- Los demás eventos mantienen su contexto de dependencia.
- La interfaz mantiene accesibilidad, foco y comportamiento responsive.
- Se conservan idempotencia, límites de acceso y conflictos de entrega `409`.

## Revisión humana aprobada

Se revisó el flujo con el radicado `RAD-20261130-0054` desde Consulta de
radicados:

- La entrega acreditada se presenta como una sola actuación con responsable,
  rol, fecha, actuación registrada y transición `Respondido → Entregado`.
- La anulación se presenta como `Entrega final anulada` con la transición
  `Entregado → Respondido`.
- La evidencia y el historial permanecen disponibles después de la anulación.
- La revisión visual no mostró eventos técnicos duplicados en la tarjeta final.

La spec queda en `completed` después de la implementación, las pruebas React y
la revisión visual humana.

## Verificación final — 2026-12-17

- React completo: 443 pruebas aprobadas; las pruebas de entrega, consulta,
  respuestas y trazabilidad no registraron fallos.
- Backend completo: 330 pruebas aprobadas y 59 pruebas MySQL aisladas aprobadas.
- Playwright: 80 casos aprobados en 320, 375 y 440 px y escritorio; confirmó
  historial, entrega, anulación, portal web, descargas, acuses, foco y ausencia
  de overflow.
- `npm run test:visual:cleanup` confirmó que no quedaron procesos ni sockets
  propios.
- La revisión funcional confirmó que publicación, acceso y descarga no se
  presentan como entrega final, que el acuse web se distingue de la entrega
  física y que los eventos técnicos se conservan.
