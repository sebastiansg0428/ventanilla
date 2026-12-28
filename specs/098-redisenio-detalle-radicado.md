---
id: FE-098
title: Rediseño visual del detalle del radicado
status: completed
risk: medium
repository: ventanilla
backend_specs: []
---

# Contexto

El modal `#modal-detalle` era una sola columna de cajas iguales. El plazo no
destacaba, los documentos y el historial quedaban muy abajo y cada evento repetía
fecha, dependencia y ayudas en líneas separadas.

Esta spec sustituye la apariencia que conservaba la spec 070. Permisos, llamadas y
reglas del historial siguen vigentes.

# Objetivo

Reconocer el plazo, el asunto y los documentos al abrir el detalle, sin bajar.

# Fuera de alcance

- Backend, base de datos, permisos, llamadas a la API, estados e IDs.
- Modal de respuesta, comprobante, apariencia de la tabla y `legacy/`.
- Acciones nuevas dentro del modal.

# Comportamiento esperado

- El diseño es el mismo para Ventanilla, Administrador y Funcionario.
- Desde 900 px hay dos columnas: asunto, documentos e historial a la izquierda;
  plazo, resumen, remitente y trámite en una ficha a la derecha. La ficha permanece
  a la vista y se desplaza por separado si no cabe.
- Por debajo de 900 px hay una columna: asunto, ficha, documentos e historial.
- «Fecha límite» encabeza la ficha como «26 de dic de 2026». Si no requiere
  respuesta dice «No aplica»; sin dato, «No registrado».
- Junto a la fecha se muestra el semáforo que envía el servidor (a tiempo, por
  vencer, vencido o completado). Se omite si no requiere respuesta, no hay término
  o el registro no lo trae. También aparece al abrir desde Respuestas internas.
- El rojo y el ámbar se reservan para el plazo y las entregas anuladas. «Requiere
  respuesta» y los estados «En trámite» y «Pendiente» usan otros colores.
- El historial conserva todos sus textos y eventos, en formato compacto. Las fechas
  de «Término ampliado» usan el mismo formato que la fecha límite.
- Carga, vacío, error, reintento y eventos anteriores no cambian.

# Contrato backend relacionado

Sin cambios. `semaforo` y `fecha_limite_actual` ya venían en `GET /api/radicados`.

# Accesibilidad y responsive

- El título recibe el foco al abrir; Escape cierra y devuelve el foco al radicado.
- El orden de lectura coincide con el orden visual en móvil.
- El semáforo siempre tiene texto: el color no es la única señal.
- Foco visible y botones de 2.75rem.
- Sin desbordamiento horizontal en 320, 375, 440 y 1280 px.

# Criterios de aceptación

## Escenario 1: radicado vencido

**Dado que** un radicado superó su fecha límite

**Cuando** se abre su detalle

**Entonces** la ficha muestra primero la fecha límite y «Vencido» en rojo.

## Escenario 2: radicado informativo

**Dado que** un radicado no requiere respuesta

**Cuando** se abre su detalle

**Entonces** la fecha límite dice «No aplica» y no aparece el semáforo.

## Escenario 3: historial largo

**Dado que** el detalle está abierto en escritorio

**Cuando** se baja hasta el final del historial

**Entonces** la fecha límite sigue visible.

# Plan de pruebas

- React: `ConsultaRadicados` (plazo y distribución del detalle) y `Fechas`.
- Suite legacy, `npm run lint:css` y compilación.
- Visual: `tests/visual/consulta.visual.spec.js` con radicado vencido, entregado,
  global e informativo en 320, 375, 440 y 1280 px.
- Revisión humana del 2026-12-28: el responsable comprobó el detalle en escritorio y
  en ancho móvil con Administrador, Ventanilla y Funcionario, un radicado vencido, un global
  informativo, la vista previa de un PDF, el foco con teclado y la apertura desde
  Respuestas internas. No encontró casos anormales y aprobó la interfaz.

# Trazabilidad

- Frontend: `src/paginas/ConsultaRadicados.jsx`, `src/servicios/fechas.js` y
  `css/pages/consulta-detalle.css`.
- Backend relacionado: ninguno.
- Specs relacionadas: [070](070-modal-detalle-timeline-css.md) y
  [097](097-redisenio-consulta-operativa.md).
- Documentación: `README.md`, secciones del detalle y la trazabilidad.

## Evidencia técnica — 2026-12-28

- React: 492 pruebas aprobadas. Legacy: 39. CSS y compilación: aprobados.
- Visual, con API simulada: 117 aprobadas y 3 omitidas, que solo aplican a
  escritorio. En la ejecución con seis procesos, 12 agotaron el tiempo límite;
  repetidas en serie, las 12 pasaron.
- `npm run test:visual:cleanup`: aprobado.
