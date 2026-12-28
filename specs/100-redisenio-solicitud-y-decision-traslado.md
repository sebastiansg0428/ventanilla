---
id: FE-100
title: Rediseño visual de la solicitud y la decisión de traslado
status: completed
risk: medium
repository: ventanilla
backend_specs: []
---

# Contexto

El modal «Solicitar traslado» solo mostraba el número del radicado, sin asunto ni
plazo. «Enviar solicitud a Ventanilla» se veía blanco, como un botón secundario,
los errores salían como texto suelto y los antecedentes ocupaban un recuadro aunque
no hubiera nada que advertir. «Resolver solicitud» tenía los mismos problemas de
ayuda, contador y errores.

# Objetivo

Que quien solicita y quien decide entiendan qué se traslada, a dónde y por qué.

# Fuera de alcance

- Backend, base de datos, permisos, llamadas a la API, datos enviados e IDs.
- Resto de la bandeja de traslados, detalle, respuesta y `legacy/`.
- Buscador de dependencias: se conserva la lista normal.

# Comportamiento esperado

## Solicitar traslado (funcionario)

- El encabezado muestra el título y, debajo, el número del radicado.
- Un resumen muestra asunto, dependencia actual y fecha límite con el semáforo que
  envía el servidor. Si no requiere respuesta, dice «No aplica».
- Los antecedentes van después del destino, porque el aviso de regreso depende de
  él. Sin advertencias son una línea; el recuadro ámbar aparece solo si las hay.
- El motivo tiene ayuda y contador de 10 a 2.000 caracteres.
- «Enviar solicitud a Ventanilla» es el botón principal. El secundario dice
  «Cancelar»; con resultado incierto dice «Cerrar», porque la solicitud pudo
  haberse guardado.
- Errores, envío y confirmación pendiente se muestran sobre los botones, fuera del
  área que se desplaza.

## Resolver solicitud (Administrador y Ventanilla)

- Decisión y destino comparten fila desde 768 px. Después van antecedentes,
  justificación y acciones.
- La ayuda de la justificación cambia al aprobar o rechazar.
- «Cerrar decisión» y «Confirmar decisión» conservan nombre y bloqueos.

El envío único, el bloqueo durante la confirmación y la repetición con los mismos
datos ante un resultado incierto no cambian.

# Contrato backend relacionado

Sin cambios. `asunto_documento`, `dependencia_destino`, `fecha_limite_actual` y
`semaforo` ya venían en `GET /api/radicados`. El servidor valida el mismo límite de
10 a 2.000 caracteres.

# Accesibilidad y responsive

- El título del modal recibe el foco al abrir. Al cerrar, vuelve a «Solicitar
  traslado»; tras enviar, pasa al número del radicado (spec 099) y se mantiene ahí
  cuando el listado termina de recargar.
- Ayuda y contador se asocian al campo con `aria-describedby`.
- El plazo y las advertencias siempre tienen texto, no solo color.
- Botones de 2.75rem. Sin desbordamiento horizontal en 320, 375, 440, 800 y
  1280 px.

# Criterios de aceptación

## Escenario 1: solicitar un traslado vencido

**Dado que** un radicado individual está vencido

**Cuando** el funcionario abre «Solicitar traslado»

**Entonces** ve el asunto, su dependencia, la fecha límite y «Vencido» antes de
elegir el destino.

## Escenario 2: destino que ya tuvo el radicado

**Dado que** el destino elegido ya tuvo el radicado

**Cuando** se selecciona

**Entonces** aparece el aviso ámbar junto al destino y se puede continuar.

## Escenario 3: resultado incierto

**Dado que** el servidor no confirma la solicitud

**Cuando** se muestra el error

**Entonces** los datos quedan bloqueados, el botón principal dice «Reintentar
confirmación» y el secundario, «Cerrar».

## Escenario 4: rechazar una solicitud

**Dado que** Administrador o Ventanilla elige «Rechazar»

**Cuando** escribe la justificación

**Entonces** no se pide destino y la ayuda indica explicar por qué el radicado
continúa en la dependencia de origen.

# Plan de pruebas

- React: `Traslados`, `ResumenTraslados` y `ConsultaRadicados`.
- Suite legacy, `npm run lint:css` y compilación.
- Visual: `tests/visual/consulta.visual.spec.js` en 320, 375, 440 y 1280 px.

Resultados del 2026-12-28: React, 498 aprobadas; legacy, 39 aprobadas; visuales, 125
aprobadas y 3 omitidas; CSS, compilación, limpieza visual e índices, aprobados.

Revisión humana del 2026-12-28, en computador: el responsable solicitó un traslado
como Funcionario, con aviso de regreso a una dependencia anterior, y como
Administrador aprobó una solicitud y rechazó otra. Aprobó el cierre de la spec.

**Pendiente:** revisión en un celular real. Los anchos de 320, 375 y 440 px solo se
comprobaron con pruebas automáticas, que no cubren el teclado ni la lista de
dependencias propios del teléfono.

# Trazabilidad

- Frontend: `src/componentes/Traslados.jsx`, `src/paginas/ConsultaRadicados.jsx`,
  `css/pages/traslados.css` y `css/pages/consulta-detalle.css`.
- Backend relacionado: ninguno.
- Specs relacionadas: [058](058-traslados-css.md),
  [089](089-estado-traslado-y-boton-comprobante.md) y
  [099](099-redisenio-consulta-funcionarios.md).
- Documentación: `README.md`, «Traslados mediados por Ventanilla».
