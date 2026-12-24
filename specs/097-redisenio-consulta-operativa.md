---
id: FE-097
title: Rediseño visual de la consulta para Ventanilla y Administrador
status: completed
risk: medium
repository: ventanilla
backend_specs: []
---

# Contexto

La bandeja operativa de `consultar.html` repetía títulos y ayudas, usaba cinco
tarjetas altas y dejaba el primer radicado a 1337 px del inicio en escritorio.
En la tabla, el número se partía en dos líneas y no se veían el asunto ni el
destino. Una regla legacy por posición (`main > div:nth-child(2)`) deformaba el
botón «Registrar nuevo radicado».

Esta spec sustituye la apariencia y los textos que fijaba la spec 041 para estos
dos roles. Los permisos y el comportamiento descritos allí siguen vigentes.

# Objetivo

Ver los radicados casi al entrar y reconocer de un vistazo cuáles urgen.

# Fuera de alcance

- Vista de funcionarios, que conserva contenido, orden y apariencia.
- Backend, base de datos, permisos, llamadas a la API, estados e IDs.
- Ventanas de detalle, respuesta, comprobante y PIN; encabezado y `legacy/`.

# Comportamiento esperado

- Un solo `h1` y «Registrar nuevo radicado» como acción principal.
- «Revisión de Ventanilla» ocupa una línea hasta que se despliega. El aviso de
  solicitudes pendientes sigue visible.
- Total, Por vencer, Vencidos y Registrados hoy forman una tira de filtros, con
  el enlace «Ver alertas por dependencia» hacia esa sección.
- Título del listado, búsqueda, tabla y paginación comparten una sola hoja.
- «Aplicado: …» aparece solo si el alcance de dependencia no es «Todos».
- Cada fila muestra el asunto en máximo dos líneas y «Para: …» con el destino, o
  «Todas las dependencias» en los globales. Sin destino registrado, se omite.
- La regla de respuesta se muestra solo como excepción: «No requiere respuesta»,
  y no se repite si el semáforo ya lo dice.
- Una franja marca las filas vencidas (rojo) y por vencer (ámbar). El texto del
  semáforo se conserva: el color no es la única señal.
- «Responder» o «Ver respuesta» va primero, como botón. «Ver comprobante» y
  «Rotar PIN» son enlaces discretos. Los permisos de cada acción no cambian.
- El selector de estado bloqueado para Ventanilla se lee como etiqueta.
- En los globales, «Ver seguimiento de N dependencias» abre un panel bajo la fila,
  a todo el ancho de la tabla, con las dependencias en varias columnas. La
  responsable va primero y el resto conserva el orden del servidor. El panel sigue
  abierto cuando la tabla se recarga.
- Sin resultados y con filtros activos, se sugiere quitar un filtro o cambiar la
  búsqueda. Carga, error y reintento no cambian.

# Contrato backend relacionado

Sin cambios. `asunto_documento` y `dependencia_destino` ya venían en
`GET /api/radicados` y se mostraban en el detalle.

# Accesibilidad y responsive

- El orden del teclado coincide con el orden visual de las acciones.
- Foco visible; controles principales de 2.75rem, y todos en móvil.
- Hasta 767 px cada radicado es un bloque de la hoja. Entre 768 y 899 px la tabla
  se desplaza dentro de su contenedor. Desde 900 px cabe completa.
- Con `prefers-reduced-motion: reduce` no hay transiciones propias.

# Criterios de aceptación

## Escenario 1: radicado vencido

**Dado que** un radicado superó su fecha límite

**Cuando** Ventanilla o Administrador abre la consulta

**Entonces** la fila muestra la franja roja, el texto «Vencido», el asunto y el
destino, sin abrir el detalle.

## Escenario 2: el funcionario no cambia

**Dado que** entra una persona con rol funcionario

**Cuando** abre la pestaña Radicados

**Entonces** ve los mismos textos, columnas, orden y apariencia anteriores.

## Escenario 3: seguimiento de un global

**Dado que** un radicado se envió a todas las dependencias

**Cuando** se abre su seguimiento

**Entonces** el panel ocupa el ancho de la tabla, la responsable aparece primero y
en móvil la lista queda en una columna sin desbordarse.

# Plan de pruebas

- React: `ConsultaRadicados`, `Traslados` y `RespuestasInternas`.
- Suite legacy, `npm run lint:css` y compilación.
- Visual: `tests/visual/consulta.visual.spec.js` en 320, 375, 440 y 1280 px.
- Revisión humana del 2026-12-24 con rol Ventanilla: el responsable comprobó la
  búsqueda, un radicado vencido con su comprobante y detalle, y un global con su
  seguimiento, y aprobó la interfaz.
- Revisión humana del mismo día con rol Administrador: el responsable comprobó la
  búsqueda, el comprobante y el seguimiento de un global.

# Trazabilidad

- Frontend: `src/paginas/ConsultaRadicados.jsx` y `css/pages/consulta.css`.
- Backend relacionado: ninguno.
- Specs relacionadas: [041](041-mejora-bandeja-ventanilla.md),
  [051](051-consulta-css.md) y [096](096-redisenio-radicacion.md).
- Documentación: `README.md`, secciones de consulta.

## Evidencia técnica — 2026-12-24

- React: 202 pruebas aprobadas. Legacy: 39. CSS y compilación: aprobados.
- Visual: 60 aprobadas (15 por ancho), con API simulada.
- Primer radicado en escritorio: de 1337 a 668 px, con los mismos datos.
- `npm run test:visual:cleanup`: aprobado.
- Funcionario a 1280 y 375 px: capturas idénticas píxel a píxel antes y después.
