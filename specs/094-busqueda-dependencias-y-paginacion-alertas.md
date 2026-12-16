---
id: FE-094
title: Búsqueda por dependencia y paginación compacta de alertas
status: completed
risk: medium
repositories:
  - ventanilla
  - backend
related_specs:
  - ../backend/specs/contrato-consulta-radicados.md
---

# Objetivo

Permitir que el buscador principal de radicados también encuentre nombres de
dependencias, y reducir la cantidad visible de alertas por página para evitar
listados demasiado largos.

# Alcance

- Ampliar el campo existente `busqueda-radicados`; no crear otro buscador.
- Buscar por dependencia destino, dependencia remitente y dependencia asignada
  a un radicado global.
- Mantener el selector existente de dependencia para consultar alertas.
- Mostrar cinco alertas por página.
- Mostrar la paginación de alertas arriba y abajo del listado cuando existan
  más de cinco alertas.
- Conservar permisos, filtros, orden, estados y contratos exitosos.
- Confirmar la búsqueda con Enter o el botón `Buscar`, sin consultar por cada
  tecla.
- Mostrar el alcance de la dependencia con `Todos` como opción inicial y
  permitir `Recibidos`, `Enviados` y `Asignados`.

# Fuera de alcance

- No reemplazar el selector de dependencia de alertas.
- No cambiar la autorización por rol o dependencia.
- No modificar la página legacy ni archivos generados.
- No agregar llamadas independientes para cargar dependencias.

# Comportamiento visible

- El placeholder del buscador indica que admite dependencias para Administrador
  y Ventanilla; para Funcionario indica número de radicado, nombre del
  remitente, CC o NIT.
- El texto aparece inmediatamente mientras se escribe y la consulta se ejecuta
  al presionar Enter o `Buscar`.
- El catálogo ya cargado de dependencias ofrece sugerencias en el campo
  existente, limita la lista a ocho coincidencias y una coincidencia exacta usa
  el identificador de la dependencia.
- El texto del alcance, el selector y la confirmación del alcance son controles
  independientes; solo el selector abre sus opciones.
- Las sugerencias tienen contraste visible, estado hover y foco de teclado.
  `ArrowUp` y `ArrowDown` cambian la sugerencia activa sin cerrar la lista;
  `Enter` confirma la sugerencia y `Tab` acepta la sugerencia activa antes de
  continuar la navegación.
- `Todos` combina las relaciones; los otros alcances restringen los campos de
  dependencia consultados.
- El selector se aplica al cambiarlo, envía siempre `alcance_dependencia` y
  muestra el alcance confirmado por el servidor. El campo heredado `vista` no
  sustituye este filtro.
- La búsqueda por dependencia y sus sugerencias solo están disponibles para
  Administrador y Ventanilla. Funcionario conserva únicamente la búsqueda
  básica por radicado, nombre y documento.
- Las alertas muestran `Página X de Y` y el rango visible.
- Los botones `Anteriores` y `Siguientes` aparecen solo cuando hay más de una
  página.
- En una sola página no aparecen controles vacíos.

# Accesibilidad y responsive

- Los dos controles conservan navegación por teclado, foco visible y nombres
  accesibles diferenciados.
- Las sugerencias de dependencia usan un listbox accesible y no bloquean la
  escritura con un listado nativo completo.
- El rango de página se anuncia mediante `aria-live`.
- Los controles se adaptan a móvil sin overflow horizontal.

# Criterios de aceptación

- El buscador existente encuentra un radicado por nombre de dependencia.
- Escribir no dispara solicitudes hasta confirmar la búsqueda.
- La búsqueda exacta de una dependencia usa su identificador preparado.
- El alcance `Todos` es el valor inicial y se puede cambiar a recibidos,
  enviados o asignados.
- El texto “Buscar dependencia en” no abre el selector al recibir el foco o un
  clic; únicamente la interacción directa con el `<select>` despliega sus
  opciones.
- Recibidos puede compartir radicados globales con Asignados, porque una
  asignación visible también representa una recepción por dependencia; Enviados
  evalúa únicamente la dependencia remitente y Asignados únicamente el
  seguimiento.
- Para Funcionario no se muestran el selector ni las sugerencias de
  dependencia, y sus solicitudes no incluyen filtros de dependencia.
- La búsqueda anterior por radicado, documento y remitente continúa funcionando.
- El backend mantiene parámetros preparados y permisos existentes.
- `/api/alertas` se solicita con `limite=5`.
- Con seis alertas se muestran dos grupos de controles y la segunda página
  contiene el sexto resultado.
- Con cinco o menos alertas no se muestran controles de paginación.
- Las pruebas React, visuales, build y lint CSS pasan.

# Verificación

- `npm run test:react -- tests/react/ConsultaRadicados.test.jsx`.
- `npm run build`.
- `npm run lint:css`.
- `npm run test:visual`.
- `npm run test:legacy`.
- Backend: `node --check consulta-radicados.js`, `npm test`,
  `npm run test:mysql` y `git diff --check`.

# Revisión manual

Validada por el usuario en la aplicación con los roles Administrador, Ventanilla
y Funcionario. El placeholder de Funcionario muestra únicamente número de
radicado, nombre del remitente, CC o NIT; Administrador y Ventanilla conservan
la referencia a dependencia. También se confirmó que Funcionario no obtiene
resultados de otras dependencias y que Administrador/Ventanilla sí pueden
consultarlas.
