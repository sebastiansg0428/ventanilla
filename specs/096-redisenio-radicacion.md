---
id: FE-096
title: Rediseño visual de la pantalla de radicación
status: completed
risk: medium
repository: ventanilla
backend_specs: []
---

# Contexto

`index.html` permite a Administrador y Ventanilla registrar documentos. La
pantalla anidaba tarjetas, repetía títulos y dejaba el botón de registro y el
número asignado al final de un desplazamiento largo. Además, en ventanas
medianas «Cerrar sesión» bajaba a una segunda fila del menú.

Esta spec sustituye la conservación de apariencia que exigía la spec 050 para
`css/pages/radicacion.css`. La ubicación de los estilos no cambia.

# Objetivo

Radicar con menos clics, ver siempre qué se va a registrar y reconocer de
inmediato el número asignado.

# Fuera de alcance

- Backend, base de datos, permisos, `src/servicios/api.js` y contenido del PDF.
- `index.html`, `legacy/` y el rediseño del encabezado compartido.
- Nombres de los campos enviados, idempotencia y límites de archivos. El único
  valor que se normaliza es `remitente_nombre`.

# Comportamiento esperado

- El formulario es una sola hoja con cuatro secciones. Desde 56rem de ancho, la
  carátula y el botón de registro lo acompañan a la derecha; por debajo van al
  final.
- La carátula refleja remitente, origen (solo Interna), trámite, comunicación,
  recepción, destino, folios y cantidad de adjuntos. Lo vacío dice «Sin definir».
- Tipo de recepción, clase de comunicación y tipo de persona se eligen con
  botones de opción visibles, sin valor inicial.
- El nombre del remitente se unifica al salir del campo y al enviar: inicial de
  cada nombre y apellido en mayúscula y el resto en minúscula. Los conectores
  internos quedan en minúscula («María de la Cruz»). No modifica radicados
  anteriores ni otros campos.
- El autocompletado del navegador se mantiene activo por decisión del
  responsable, para reutilizar datos en radicados de prueba.
- El aviso de trámites pendientes de plazo muestra la cantidad y permite
  desplegar la explicación.
- Si falta el PDF al registrar, el foco va al selector de archivos.
- Al guardar se limpia todo el formulario, incluida la dependencia de destino,
  que antes conservaba la selección anterior.
- El número confirmado aparece destacado en «Último radicado guardado», con
  «Descargar comprobante otra vez». El PIN no se muestra en pantalla.
- Ese aviso se oculta mientras otro envío está en curso o sin confirmar.
- Entre 768 y 1023 px, el menú compartido conserva una sola fila con
  «Cerrar sesión». El menú móvil sigue activo hasta 767 px.

# Contrato backend relacionado

Sin cambios: `POST /api/radicados` conserva ruta, `Idempotency-Key`, campos y
valores (`Digital`, `Fisico`, `Interna`, `Externa`, `natural`, `juridica`).
Descargar otra vez el comprobante usa los datos en memoria y no llama a la API.

# Accesibilidad y responsive

- Cada grupo de opciones usa `fieldset`, `legend` y `input type="radio"`.
- El resultado recibe el foco al aparecer y se anuncia con su número.
- La carátula no es una región viva, para no interrumpir la escritura.
- Controles de al menos 2.75rem de alto y foco visible.
- La carátula solo queda fija si la ventana mide al menos 44rem de alto.
- Sin overflow horizontal en 320, 375, 440, 930 y 1280 px.
- Con `prefers-reduced-motion: reduce` no hay transiciones propias.

# Criterios de aceptación

## Escenario 1: la carátula acompaña el registro

**Dado que** la persona diligencia el formulario

**Cuando** cambia el remitente, el trámite, el destino o los adjuntos

**Entonces** la carátula muestra esos valores sin enviar solicitudes.

## Escenario 2: registro exitoso

**Dado que** el servidor confirma el radicado

**Cuando** termina el registro

**Entonces** el número aparece destacado, recibe el foco, el PIN no se muestra y
el formulario queda limpio.

## Escenario 3: segundo envío sin confirmar

**Dado que** ya hay un radicado guardado en pantalla

**Cuando** el siguiente envío queda sin confirmar

**Entonces** el número anterior se oculta y se ofrece «Reintentar confirmación».

# Plan de pruebas

- Pruebas React: `tests/react/Radicacion.test.jsx`, `Nombres.test.js` y
  `Compartidos.test.jsx`.
- Build, `npm run lint:css` y suite legacy.
- Prueba visual: `tests/visual/radicacion.visual.spec.js`.
- Revisión humana del 2026-12-24 con roles Administrador y Ventanilla: el
  responsable comprobó arrastre de PDF, teclado y registro sin anomalías.
- Revisión humana posterior del mismo día: el responsable probó el formato del
  nombre y los textos, y aprobó la interfaz.

# Trazabilidad

- Frontend: `src/paginas/Radicacion.jsx`, `src/servicios/nombres.js`,
  `css/pages/radicacion.css`,
  `css/pages/registro-legacy.css` y `css/layout/responsive.css`.
- Backend relacionado: ninguno.
- Specs relacionadas: [050](050-pagina-radicacion-css.md),
  [052](052-limite-archivos-radicacion.md) y
  [053](053-selector-pdf-accesible.md).
- Documentación: `README.md`, sección de confirmación y comprobante.

## Evidencia de cierre — 2026-12-24

- `Radicacion.test.jsx` y `Nombres.test.js`: 68 pruebas aprobadas.
- `radicacion.visual.spec.js`: 17 aprobadas y 3 omitidas a propósito en 320,
  375, 440 y 1280 px, con API simulada. Se ejecutó antes de retirar
  `autocomplete="off"`, que no altera la apariencia.
- Suite legacy (39), `npm run lint:css` y compilación: aprobadas.
- El responsable del proyecto revisó y aprobó la interfaz el 2026-12-24.
