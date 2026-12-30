---
id: FE-106
title: Comprobante en etiqueta de 70 × 25 mm
status: implementing
risk: medium
repository: ventanilla
backend_specs:
  - FEAT-092
  - FEAT-095
---

# Contexto

La [031](031-comprobante-etiqueta-digitalpos.md) definió etiquetas de
100 x 150 mm. En la primera prueba física con la DigitalPOS DIG-2406T Pro el PDF
se redujo para caber en el rollo: la letra salió muy pequeña y el fondo gris se
imprimió como puntos. La entidad usará etiquetas de 70 x 25 mm.

# Objetivo

Generar un comprobante legible en 70 mm de ancho x 25 mm de alto, solo con los
datos necesarios para identificar el radicado.

# Fuera de alcance

- Backend, base de datos, permisos y contratos de API.
- Datos que entregan `Radicacion.jsx` y `ConsultaRadicados.jsx`.
- El generador de `legacy/`, que conserva su formato.
- Impresión directa desde el navegador.

# Comportamiento esperado

- Cada página mide 70 x 25 mm en orientación horizontal.
- Se imprimen: número de radicado, fecha y hora, folios, dependencia destino
  («Destino»), quién recibe y remitente con documento. Si existen, también el radicado de
  respuesta y «No requiere respuesta».
- No se imprimen: el título «ALCALDÍA MUNICIPAL», tipo de comunicación,
  dependencia remitente, tipo de trámite, asunto, tipo de persona, entidad, NIT ni correo. Siguen
  visibles en el detalle del radicado.
- Con portal disponible, la columna derecha contiene el QR vectorial de 22,5 mm,
  con su zona blanca incluida, y el PIN aparece separado en la izquierda.
- Sin portal no hay QR ni PIN y la columna derecha muestra el escudo.
- No hay fondos grises ni códigos de barras.
- El número de radicado usa hasta 14 puntos y los demás datos entre 8 y 6, con el
  mayor tamaño que quepa sin partir fecha, PIN ni folios. Si un nombre no cabe con 6 puntos, continúa en otra
  etiqueta identificada con el radicado, sin cortar texto.
- En un externo con portal, si así se evita la segunda etiqueta, los folios
  comparten línea con el PIN.
- Al regenerar el comprobante de un radicado anterior se usa este diseño; sus
  datos guardados no cambian.

# Contrato backend relacionado

Sin cambios. Se mantienen las reglas de QR y PIN de `../backend/specs/092` y la
presencia de ambos números de radicado de `../backend/specs/095`.

# Accesibilidad y responsive

No cambia la interfaz: el visor, el foco y el cierre siguen igual.

# Criterios de aceptación

## Escenario 1: comprobante interno

**Dado que** el radicado es interno

**Cuando** se genera el comprobante

**Entonces** cabe en una etiqueta de 70 x 25 mm con escudo, sin QR ni PIN y sin
los datos retirados.

## Escenario 2: comprobante externo con portal

**Dado que** el radicado externo tiene URL pública y PIN

**Cuando** se genera el comprobante

**Entonces** el texto no invade el QR, el PIN aparece separado y no se imprime la
URL como texto.

## Escenario 3: nombre muy largo

**Dado que** un nombre no cabe con la letra mínima

**Cuando** se genera el comprobante

**Entonces** continúa en otra etiqueta del mismo tamaño sin perder texto.

## Escenario 4: impresión física

**Dado que** la impresora tiene el rollo de 70 x 25 mm y está calibrada

**Cuando** se imprime en tamaño real

**Entonces** el texto se lee, nada se corta y un celular lee el QR.

# Plan de pruebas

- Pruebas React: `Comprobante.test.jsx`, `Radicacion.test.jsx` y
  `ConsultaRadicados.test.jsx`.
- Build: `npm run build`.
- Suite legacy: no aplica.
- Revisión visual manual: muestras sintéticas a 203 dpi y prueba física.

# Pendiente

Prueba física del escenario 4. Requiere corregir la cinta (ribbon), instalar el
rollo de 70 x 25 mm, crear ese tamaño en el driver y calibrar el sensor.

# Trazabilidad

- Frontend: `src/servicios/comprobante.js`.
- Backend relacionado: sin cambios.
- Tests: `tests/react/Comprobante.test.jsx`.
- Documentación: `README.md`, `specs/indice.md` y nota en la 031.
