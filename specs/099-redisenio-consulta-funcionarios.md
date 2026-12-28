---
id: FE-099
title: Rediseño visual de la consulta para funcionarios
status: completed
risk: medium
repository: ventanilla
backend_specs: []
---

# Contexto

La spec 097 rediseñó `consultar.html` para Ventanilla y Administrador y dejó
igual la vista de funcionarios. Esa vista repetía títulos y ayudas, usaba
tarjetas altas y tres botones apilados por fila, y mostraba el encabezado
«Buscar y filtrar» y la etiqueta del buscador debajo del campo.

Esta spec sustituye la apariencia fijada por la 039 y el escenario 2 de la 097.
Los permisos y el comportamiento descritos allí siguen vigentes.

# Objetivo

Que las tres pestañas del funcionario compartan el aspecto de la bandeja
operativa y muestren antes los radicados y su urgencia.

# Fuera de alcance

- Backend, base de datos, permisos, llamadas a la API, estados e IDs.
- Ventanas de detalle, respuesta, traslado y comprobante; encabezado y `legacy/`.
- Apariencia y contenido de Ventanilla y Administrador.

# Comportamiento esperado

- «Consultar radicados» va acompañado del nombre de la dependencia. No se ofrece
  «Registrar nuevo radicado».
- Las pestañas forman una tira; la activa se marca con fondo y línea inferior.
  Conservan la insignia de respuestas sin abrir y el teclado de la spec 062.
- Los conteos forman una tira de filtros con el enlace «Ver alertas por
  dependencia». Título, búsqueda, tabla y paginación comparten una hoja.
- Cada fila muestra el asunto en máximo dos líneas y la franja de plazo, siempre
  junto al texto del semáforo. No muestra «Para: …».
- La regla de respuesta se muestra solo como excepción: «No requiere respuesta»,
  y no se repite si el semáforo ya lo dice.
- «Responder» o «Ver respuesta» va primero, como botón. «Solicitar traslado» y
  «Ver comprobante» son enlaces discretos.
- «Solicitar traslado» no se ofrece mientras el radicado tenga una solicitud
  pendiente. Vuelve si se rechaza. Las demás condiciones no cambian.
- Un estado bloqueado por traslado pendiente se lee como etiqueta, con su aviso.
- En las alertas, la dependencia fija se lee como etiqueta y cada grupo ocupa
  solo el alto de su contenido.
- «Respuestas internas» y «Traslados» conservan textos y funciones.
- Sin resultados y con filtros activos, se sugiere quitar un filtro o cambiar la
  búsqueda. Carga, error y reintento no cambian.

# Contrato backend relacionado

Sin cambios. El servidor ya respondía `409` a una segunda solicitud
pendiente; la interfaz ahora usa `traslado_pendiente` para no ofrecerla.
`asunto_documento` ya venía en `GET /api/radicados` y el funcionario
lo veía en el detalle. La búsqueda sigue limitada a radicado, nombre y documento.

# Accesibilidad y responsive

- El orden del teclado coincide con el orden visual de las acciones.
- Foco visible y controles principales de 2.75rem; en móvil, todos.
- Hasta 767 px cada radicado es un bloque de la hoja. Entre 768 y 899 px la tabla
  se desplaza dentro de su contenedor. Desde 900 px cabe completa.

# Criterios de aceptación

## Escenario 1: radicado vencido

**Dado que** la dependencia tiene un radicado vencido que debe responder

**Cuando** el funcionario abre la consulta

**Entonces** la fila muestra la franja roja, «Vencido», el asunto y «Responder»
como primera acción.

## Escenario 2: permisos sin cambios

**Dado que** entra una persona con rol funcionario

**Cuando** revisa la bandeja

**Entonces** no ve «Registrar nuevo radicado», «Rotar PIN», «Para: …» ni el
alcance de dependencia, y conserva las acciones que ya tenía.

## Escenario 3: traslado pendiente

**Dado que** el funcionario ya solicitó el traslado de un radicado

**Cuando** Ventanilla o Administrador aún no decide

**Entonces** la fila muestra «Traslado pendiente de decisión», sin «Solicitar
traslado», y conserva «Responder» y «Ver comprobante».

## Escenario 4: los otros roles no cambian

**Dado que** entra Ventanilla o Administrador

**Cuando** abre la consulta

**Entonces** ve los mismos textos, orden y apariencia de la spec 097.

# Plan de pruebas

- React: `ConsultaRadicados`, `Traslados` y `RespuestasInternas`.
- Suite legacy, `npm run lint:css` y compilación.
- Visual: `tests/visual/consulta.visual.spec.js` en 320, 375, 440 y 1280 px.
- Revisión humana del 2026-12-28 con rol funcionario, en escritorio y celular: el
  responsable comprobó la búsqueda, un vencido, un informativo, la respuesta y las tres
  pestañas. Detectó que se ofrecía otra solicitud con un traslado pendiente.
- Revisión del mismo día tras la corrección: la fila pendiente ya no ofrece
  «Solicitar traslado», y Administrador ve la solicitud. El responsable aprobó.

# Trazabilidad

- Frontend: `src/paginas/ConsultaRadicados.jsx` y `css/pages/consulta.css`.
- Backend relacionado: ninguno.
- Specs relacionadas: [039](039-mejora-interfaz-panel-dependencia.md),
  [062](062-navegacion-pestanas-consulta.md) y
  [097](097-redisenio-consulta-operativa.md).
- Documentación: `README.md`, «Consulta para dependencias».

## Evidencia técnica — 2026-12-28

- React: 493 pruebas aprobadas. Legacy: 39. CSS y compilación: aprobados.
- Visual, con API simulada: suite completa aprobada antes de corregir el traslado
  (121 aprobadas y 3 omitidas; cinco agotaron el tiempo por carga del equipo y
  pasaron al repetirlas). Después de corregirlo, se repitió solo la consulta.
- `npm run test:visual:cleanup`: aprobado.
- Administrador y Ventanilla a 1280, 800 y 375 px: mismas posiciones, estilos y
  textos antes y después del rediseño.
