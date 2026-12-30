---
id: FE-107
title: Rediseño visual del dashboard del Administrador
status: completed
risk: medium
repository: ventanilla
backend_specs: [FEAT-DASHBOARD-INDICADORES, FEAT-118]
---

# Contexto

`dashboard.html` no recibió el rediseño de las specs 095 a 103. Los filtros iban
antes que los indicadores, cinco de ellos parecían filtrar la pantalla y solo
cambiaban el Excel, los eventos se mostraban con su clave interna y ocho tarjetas
iguales no distinguían lo urgente. Un error de carga no se podía reintentar.

# Objetivo

Que el Administrador vea primero lo que requiere atención y pueda acotarlo por
periodo, dependencia y tipo sin perder esos filtros al abrir el listado.

# Fuera de alcance

- Gestión de usuarios, catálogos, `legacy/` y `dist/`. Del encabezado compartido
  solo se ajusta la alineación del menú entre 768 y 1023 px.
- Permisos, exportación y cálculo de «Por vencer» y «Vencidos».
- La consulta de funcionarios.

# Comportamiento esperado

- Orden: filtros, «Atención requerida», «Avance del periodo», distribuciones e
  «Informe Excel».
- «Este mes», «Mes anterior», «Este año», dependencia y tipo se aplican al
  elegirlos. Las fechas se aplican con «Actualizar indicadores»; mientras tanto se
  avisa que hay fechas sin aplicar.
- Con una dependencia elegida se aclara que se incluyen los radicados enviados a
  todas las dependencias, igual que en la bandeja de su funcionario.
- Entre 768 y 1023 px los enlaces del menú tienen el mismo ancho y el texto
  centrado, para que un nombre en dos líneas no corra al vecino.
- Un texto aclara que solo se cuentan radicados recibidos en el periodo.
- La barra de avance reparte el total en pendientes, respondidos, entregados y
  «Otros estados» (por ejemplo, Enterado). Cada parte tiene su cifra en texto.
- El rojo y el ámbar se usan solo en plazos y desaparecen cuando el valor es cero.
- «Ver radicados» conserva periodo, indicador, dependencia y tipo.
- La consulta muestra la dependencia recibida como filtro activo, y se puede
  quitar. Solo aplica a Administrador y Ventanilla.
- «Por dependencia destino» muestra 8 y despliega el resto.
- El Excel usa los filtros aplicados en pantalla. Estado, usuario y evento están
  en «Filtrar el informe» y solo cambian el archivo.
- Los eventos usan los mismos nombres del expediente
  (`src/servicios/eventos-radicado.js`).

## Estados

- Carga inicial: «Consultando indicadores…». Al recargar, los números anteriores
  quedan atenuados.
- Error: mensaje del servidor y «Reintentar», que repite la misma consulta.
- Sin radicados: se sugiere cambiar las fechas o quitar un filtro.

# Contrato backend relacionado

- [FEAT-DASHBOARD-INDICADORES](../../backend/specs/096-dashboard-indicadores-administrador.md)
- [FEAT-118](../../backend/specs/118-filtros-indicadores-dashboard.md), que
  también registra las diferencias conocidas con el listado.

# Accesibilidad y responsive

- Cada «Ver radicados» se asocia a su indicador con `aria-describedby`.
- La barra tiene descripción textual; el color no es la única señal.
- Foco visible, controles de 2.75rem y sin transiciones con
  `prefers-reduced-motion: reduce`.
- Sin desbordamiento horizontal en 320, 375, 440 y 1280 px.
- Se conservan `h1`, IDs, `name` y URL.

# Criterios de aceptación

## Escenario 1: revisar vencidos de una dependencia

**Dado que** el Administrador eligió una dependencia y un tipo

**Cuando** abre «Ver radicados» en «Vencidos»

**Entonces** la consulta muestra los mismos filtros como activos.

## Escenario 2: descargar con cambios sin aplicar

**Dado que** cambió una fecha y no la aplicó

**Cuando** descarga el informe

**Entonces** el archivo corresponde al periodo que se ve en pantalla.

## Escenario 3: error y reintento

**Dado que** la consulta de indicadores falla

**Cuando** pulsa «Reintentar»

**Entonces** se repite la misma consulta y, si responde, aparecen los indicadores.

# Plan de pruebas

- React: `DashboardIndicadores` y `ConsultaRadicados`.
- Suite legacy, `npm run lint:css` y compilación.
- Visual: `tests/visual/dashboard.visual.spec.js` en los cuatro anchos.
- Revisión humana en computador y celular, pendiente.

# Trazabilidad

- Frontend: `src/paginas/DashboardIndicadores.jsx`, `css/pages/dashboard.css`,
  `src/paginas/ConsultaRadicados.jsx` y `src/servicios/eventos-radicado.js`.
- Specs relacionadas: [097](097-redisenio-consulta-operativa.md).
- Documentación: `README.md`, «Dashboard del Administrador».

## Evidencia técnica — 2026-12-30

- React: 568 pruebas aprobadas (12 nuevas). Legacy: 39. CSS y compilación en una
  carpeta temporal: aprobados.
- Visual: 180 aprobadas y 12 omitidas por aplicar a un solo ancho, con API
  simulada. Se ejecutó en dos procesos simultáneos contra un mismo Vite.
- La prueba visual ya no exige el borde superior azul de 4 px, retirado aquí.
- Colores de la barra validados para daltonismo sobre fondo blanco.
- Ajustes tras la primera revisión humana (dependencia sin aplicar y menú corrido):
  React, 569 aprobadas; visual de dashboard y radicación, aprobadas en los cuatro
  anchos; consulta y autenticación, 38 aprobadas en 1280 px.
- Revisión humana aprobada por el responsable el 2026-12-30, en computador y
  celular, sin errores visuales ni de lógica.
