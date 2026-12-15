---
id: FE-094
title: Búsqueda por dependencia y paginación compacta de alertas
status: implementing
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

- El placeholder del buscador indica que también admite dependencias.
- El texto aparece inmediatamente mientras se escribe y la consulta se ejecuta
  al presionar Enter o `Buscar`.
- El catálogo ya cargado de dependencias ofrece sugerencias en el campo
  existente, limita la lista a ocho coincidencias y una coincidencia exacta usa
  el identificador de la dependencia.
- `Todos` combina las relaciones; los otros alcances restringen los campos de
  dependencia consultados.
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

Pendiente de validar en escritorio y móvil con roles administrador, ventanilla
y funcionario.
