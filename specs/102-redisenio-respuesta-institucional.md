---
id: FE-102
title: Rediseño visual de la consulta de la respuesta institucional
status: completed
risk: medium
repository: ventanilla
backend_specs:
  - ../backend/specs/092-portal-externo-ciudadano.md
---

# Contexto

El modal «Respuesta institucional» era una sola columna. El estado de entrega, el
portal y los documentos no se veían juntos, un registro anulado pesaba lo mismo que
el vigente y cada evento del portal ocupaba una tarjeta.

# Objetivo

Reconocer al abrir si la respuesta fue entregada, si está publicada y qué dice.

# Fuera de alcance

- Backend, base de datos, permisos, rutas, payloads, estados e IDs.
- Formularios de responder, registrar envío/entrega y rotar PIN.
- Carga del historial: sigue siendo diferida, al pulsar «Ver seguimiento de entrega».

# Comportamiento esperado

- El diseño es el mismo para Ventanilla, Administrador y Funcionario.
- Desde 900 px hay dos columnas: contenido, documentos y entrega a la izquierda;
  ficha con estado, portal y datos a la derecha. La ficha permanece a la vista y se
  desplaza por separado si no cabe. Por debajo hay una columna.
- «Portal ciudadano» aparece solo en externos para Administrador y Ventanilla, con
  una acción según el estado: publicar o retirar.
- Retirar pide confirmación en la misma ficha. Cancelar o Escape no envían nada.
- Con acuse ciudadano confirmado no hay acción y se explica el bloqueo.
- Publicar o retirar no muestra «Respuesta guardada correctamente». Su aviso no
  pasa a otro radicado. Si la lectura posterior falla, el modal sigue abierto y
  «Reintentar consulta de respuesta» no repite el envío.
- Cerrar el modal durante la publicación no lo reabre. Si esa publicación falla, se
  informa con el número de radicado.
- Un registro anulado muestra quién, motivo y fecha; los demás datos y PDF quedan en
  «Ver datos del registro».
- El portal web usa una línea por evento. Solo se agrupan accesos ciudadanos
  consecutivos, con cada fecha desplegable. Publicaciones, retiros, descargas y
  acuses nunca se agrupan.

# Contrato backend relacionado

Sin cambios. Usa `GET /respuesta`, `POST /respuesta/publicacion` y `GET /entregas`
de `/api/radicados/:numero_radicado`. El servidor decide permisos y conflictos `409`.

# Accesibilidad y responsive

- El orden de lectura coincide con el orden visual en móvil.
- La confirmación recibe el foco en «Cancelar» y lo devuelve a «Retirar del portal».
- Los estados siempre tienen texto; los desplegables son `details` nativos.
- Foco visible y controles de 2.75rem.
- Sin desbordamiento horizontal en 320, 375, 440 y 1280 px.
- Entre 600 y 1280 px los datos de la ficha se leen completos, sin valores partidos.

# Criterios de aceptación

## Escenario 1: respuesta entregada y publicada

**Dado que** una respuesta externa está entregada y publicada

**Cuando** Ventanilla o Administrador la abre

**Entonces** la ficha muestra «Entregado» y «Publicada», y solo ofrece retirarla.

## Escenario 2: retiro cancelado

**Dado que** se pulsó «Retirar del portal»

**Cuando** se elige «Cancelar» o Escape

**Entonces** no se envía ninguna solicitud y el modal sigue abierto.

## Escenario 3: accesos repetidos

**Dado que** el ciudadano entró cinco veces seguidas

**Cuando** se abre el seguimiento

**Entonces** aparece una línea «5 veces» que despliega las cinco fechas.

# Plan de pruebas

- React: `ConsultaRadicados` y `SeguimientoEntrega`.
- Suite legacy, `npm run lint:css` y compilación.
- Visual: `tests/visual/consulta.visual.spec.js` con respuesta entregada, pendiente e
  interna en 320, 375, 440 y 1280 px.
- Revisión humana: aprobada el 2026-12-28 con Administrador, Ventanilla y Funcionario.

# Trazabilidad

- Frontend: `src/paginas/ConsultaRadicados.jsx`,
  `src/componentes/SeguimientoEntrega.jsx` y `css/pages/consulta-respuesta.css`.
- Backend relacionado: sin cambios.
- Specs relacionadas: [035](035-trazabilidad-entrega-final.md),
  [076](076-respuesta-institucional-css.md) y [098](098-redisenio-detalle-radicado.md).
- Documentación: `README.md`, confirmación, consulta y entrega de respuestas.
