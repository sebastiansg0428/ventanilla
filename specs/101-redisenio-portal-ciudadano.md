---
id: FE-101
title: Rediseño visual del portal ciudadano
status: completed
risk: medium
repository: ventanilla
backend_specs:
  - FEAT-092
---

# Contexto

`consultar.html?radicado=…` se abre desde el QR del comprobante, casi siempre en un
celular. El formulario quedaba debajo de un encabezado, un título y una «Ruta de
consulta»; el PIN y los 15 minutos se explicaban varias veces, y estilos de la
consulta interna reducían el título y pintaban de blanco el pie. Usaba las letras
«VU» en lugar del escudo que ya muestra el inicio de sesión (FE-095).

# Objetivo

Que el ciudadano ingrese sus datos sin buscar el formulario y entienda la situación
de su trámite de un vistazo.

# Fuera de alcance

- Backend, base de datos, API, datos enviados, permisos y estados.
- `consultar.html`, consulta interna, inicio de sesión y `legacy/`.
- Reglas de FE-092 (formato del radicado) y FE-093 (PIN enmascarado, sin botón
  propio para mostrarlo).

# Comportamiento esperado

## Ingreso

- Una franja con el escudo, el título y el paisaje municipal enmarca el formulario.
- Una sola ayuda indica dónde están los datos, que no se comparta el PIN y que la
  sesión dura 15 minutos.
- Quien perdió el comprobante o el PIN es orientado a la Ventanilla Única.
- El número del QR rellena el formulario una sola vez y se quita de la dirección. Al
  recargar, el formulario aparece vacío.
- `consultar.html?radicado`, sin número, abre el portal con el formulario vacío. Sin
  el parámetro se conserva la consulta interna.
- El navegador no debe rellenar el radicado ni el PIN con credenciales guardadas:
  `autocomplete="off"` y `autocomplete="one-time-code"`.
- Si el ingreso falla, se conserva lo escrito y el error aparece junto al botón.

## Resultado

- Reemplaza al formulario. El PIN se borra y el foco pasa al número del radicado.
- Primero aparece la situación y la descarga, si existe; después, los hitos.
- La frase de situación usa solo datos que ya envía el servidor:

| Condición, en este orden | Frase |
| --- | --- |
| `requiere_respuesta === false` | Recibimos tu comunicación |
| `estado === "Entregado"` | Tu respuesta fue entregada |
| `respuesta_disponible` con documentos | Tu respuesta está lista |
| `respuesta_disponible` sin documentos | Tu respuesta fue emitida |
| Cualquier otro caso | Tu solicitud está en trámite |

- Una respuesta sin publicar corresponde al último caso: no se revela.
- Los errores y la confirmación del acuse se muestran en el resultado, junto a la
  descarga.
- «Consultar otro radicado» vuelve al formulario con los campos vacíos y el foco en
  el radicado.
- Si la sesión expira, vuelve al formulario con el radicado, el PIN vacío, el mensaje
  visible y el foco en el PIN.

# Contrato backend relacionado

Sin cambios. Rige [FEAT-092](../../backend/specs/092-portal-externo-ciudadano.md):
token solo en memoria, descarga antes del acuse y la misma `Idempotency-Key` al
reintentar.

# Accesibilidad y responsive

- Foco visible, controles de al menos 2.75rem, errores con `role="alert"` y ayudas
  asociadas con `aria-describedby`.
- Los hitos completado, actual y pendiente se distinguen por forma y texto, no solo
  por color.
- El paisaje es decorativo y no se anima con `prefers-reduced-motion: reduce`.
- Radicado, PIN y botón visibles sin desplazarse en 375 × 667 px.
- Sin desbordamiento horizontal en 320, 375, 440 y 1280 px.

# Criterios de aceptación

## Escenario 1: consulta correcta

**Dado que** el ciudadano escribió su radicado y su PIN

**Cuando** el servidor acepta la consulta

**Entonces** el resultado reemplaza al formulario, el foco queda en el número del
radicado y la situación aparece antes que los hitos.

## Escenario 2: respuesta sin publicar

**Dado que** la dependencia respondió, pero la respuesta no está publicada

**Cuando** el ciudadano consulta

**Entonces** ve «Tu solicitud está en trámite», sin descarga ni aviso de respuesta.

## Escenario 3: sesión expirada

**Dado que** pasaron los 15 minutos

**Cuando** el ciudadano actualiza o descarga

**Entonces** vuelve al formulario con su radicado, el PIN vacío y el motivo.

## Escenario 4: acuse sin confirmar

**Dado que** el PDF se descargó y el acuse falló

**Cuando** se muestra el error

**Entonces** aparece junto a «Reintentar confirmación de recepción», sin exigir otra
descarga.

# Plan de pruebas

- React: `PortalCiudadano` y `PaginasAutenticacion`.
- Suite legacy, `npm run lint:css` y compilación.
- Visual: `tests/visual/consulta.visual.spec.js` y
  `tests/visual/autenticacion.visual.spec.js` en 320, 375, 440 y 1280 px.
- Revisión humana en computador y en un celular real.

# Trazabilidad

- Frontend: `src/paginas/PortalCiudadano.jsx`, `src/Aplicacion.jsx`,
  `src/componentes/Compartidos.jsx` y `css/pages/portal-ciudadano.css`.
- Backend relacionado: FEAT-092, sin cambios.
- Specs relacionadas: [FE-092](092-portal-ciudadano-radicado-legible.md),
  [FE-093](093-portal-ciudadano-pin-seguro.md) y
  [FE-095](095-redisenio-inicio-sesion.md).
- Documentación: `README.md`, «Portal ciudadano».

## Evidencia de cierre — 2026-12-28

- React: 510 pruebas aprobadas, con todos los ajustes incluidos. Legacy: 39. CSS, compilación e índices: aprobados.
- Visual, con API simulada, en 320, 375, 440 y 1280 px: portal e inicio de sesión
  aprobados. En la primera ejecución, con tres navegadores a la vez, tres casos
  agotaron el tiempo; pasaron al repetirlos con uno solo. El resto de la suite visual
  no se ejecutó.
- `npm run test:visual:cleanup`: aprobado.
- Inicio de sesión: capturas idénticas antes y después en 320, 375, 1280 y 1920 px.

Revisión humana del 2026-12-28, en computador, con un radicado de prueba: el
responsable comprobó «en trámite» sin publicar, la publicación como Administrador,
«Tu respuesta está lista», la descarga, el acuse y «Entregado». Detectó que, al
consultar otro radicado, el navegador rellenaba el formulario con un usuario y una
contraseña guardados. Se corrigió con `one-time-code` en el PIN; una prueba React
comprueba el atributo, no el comportamiento del navegador.

Revisión del mismo día tras la corrección, en Edge: «Consultar otro radicado» dejó
ambos campos vacíos y el foco en el radicado.

El responsable pidió que el formulario apareciera vacío al recargar. Se aplicó sin
cambiar el QR de los comprobantes; quedó cubierto con pruebas React y visuales.

El responsable probó el portal en un celular real, sin capturas porque el teléfono no
las permitió, y aprobó el cierre de la spec.
