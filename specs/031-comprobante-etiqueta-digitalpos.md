---
id: FEAT-031
title: Comprobante PDF para etiqueta DigitalPOS DIG-2406T Pro
status: completed
risk: medium
repositories:
  - backend
  - ventanilla
---

> **Reemplazada en parte por la [106](106-comprobante-etiqueta-70x25.md):** el
> tamaño de la etiqueta, los datos impresos y la distribución vigentes son los de
> la 106. Esta spec se conserva como registro histórico.

# Contexto

El frontend genera un comprobante de recepción con jsPDF y lo descarga desde
Radicación o lo muestra en Consulta de radicados. La implementación actual usa
el formato A4 por defecto, aunque el comprobante se imprimirá en una
DigitalPOS DIG-2406T Pro con etiquetas de 100 x 150 mm.

# Problema

Un PDF A4 obliga al controlador de la impresora de etiquetas a escalar o
recortar el contenido. Esto produce una salida desproporcionada. El mecanismo
escaneable vigente para comprobantes externos es el QR vectorial asociado a la
URL pública del portal; los comprobantes internos no incluyen códigos
escaneables.

# Objetivo

Generar un comprobante de alto contraste en formato 100 x 150 mm, conservando
todos los datos actuales. Para radicados externos con portal disponible, incluir
un QR vectorial de la URL pública y el PIN separado. No se incluyen códigos de
barras en comprobantes externos ni internos.

# Fuera de alcance

- No se modifica el contrato de `/api/radicados` ni el backend.
- No se cambia la información construida por `Radicacion.jsx` o
  `ConsultaRadicados.jsx`.
- No se implementa impresión directa desde el navegador.
- No se instala una dependencia externa para generar códigos.
- No se modifica la configuración del driver de Windows.

# Comportamiento esperado

- `crearPdfComprobante` crea páginas de 100 x 150 mm en orientación vertical.
- El contenido usa márgenes horizontales de 6 mm y contraste suficiente para
  impresión térmica.
- El número de radicado se muestra como texto en el bloque superior y no se
  repite como fila de detalles.
- Cuando el radicado externo tiene `portal_url` y `portal_pin`, el comprobante
  incluye un QR vectorial de la URL pública, con margen blanco, y el PIN
  separado para consulta ciudadana.
- Los comprobantes internos y los comprobantes externos sin portal no incluyen
  QR, códigos de barras ni PIN.
- El escudo institucional se conserva como imagen pequeña y sin marca de agua
  dominante.
- Los campos actuales del comprobante se conservan y se ajustan con saltos de
  línea dentro del ancho disponible. Las etiquetas de los campos se dibujan en
  negrita y sus valores en peso normal.
- Si el contenido excede la altura de una etiqueta, se agrega otra página del
  mismo tamaño sin cortar texto.
- `pdf.save(...)` y `pdf.output("blob")` continúan funcionando sin cambios.

# Contrato de API

Sin cambios. El generador recibe el mismo objeto `datos` que ya construyen las
pantallas de radicación y consulta.

# Cambios de base de datos

No aplica. No se modifica el esquema ni se transforman datos.

# Reglas de seguridad

El QR solo representa la URL pública ya autorizada para mostrarse en el
comprobante. El PIN se muestra separado únicamente en el comprobante externo
del flujo autorizado. No se agregan tokens, credenciales ni datos secretos. El
generador no realiza solicitudes nuevas salvo la carga existente del escudo
institucional.

# Comportamiento del frontend

- Se mantiene la carga local de jsPDF mediante `cargarJsPdf`.
- El QR se calcula en memoria y se dibuja como rectángulos vectoriales en el
  PDF, sin dependencia externa ni SVG.
- El texto y el QR se dibujan dentro del área útil de la etiqueta.
- La función de escritura envuelve texto y crea páginas adicionales cuando el
  cursor supera el área útil inferior.
- El resultado conserva compatibilidad con descarga y vista previa Blob.

# Criterios de aceptación

## Escenario 1: tamaño de etiqueta

**Dado que** se genera un comprobante

**Cuando** se crea el documento PDF

**Entonces** cada página mide 100 x 150 mm y está en orientación vertical.

## Escenario 2: consulta QR externa

**Dado que** el radicado es `RAD-20261113-0008`

**Cuando** se genera el comprobante

**Entonces**, si el portal está disponible, el PDF contiene el texto completo
una vez en el bloque superior, un QR vectorial de la URL pública y el PIN de
consulta separado.

## Escenario 2a: ausencia de códigos prohibidos y repeticiones

**Dado que** el radicado ya aparece en el bloque superior

**Cuando** se genera la etiqueta

**Entonces** no se imprime una fila `Número de radicado` adicional ni se
incluyen códigos de barras. El número se conserva una sola vez en el bloque
superior.

Para un comprobante interno, tampoco se incluye QR ni PIN.

## Escenario 2b: jerarquía de campos

**Dado que** el comprobante contiene datos internos o externos

**Cuando** se dibujan sus detalles

**Entonces** cada etiqueta de campo se muestra en negrita y cada valor en
tipografía normal, conservando el ajuste de línea.

## Escenario 3: contenido extenso

**Dado que** el asunto supera el espacio de una etiqueta

**Cuando** se genera el comprobante

**Entonces** se agrega una página adicional de 100 x 150 mm y no se corta el
texto.

## Escenario 4: integración existente

**Dado que** Radicación o Consulta solicitan un comprobante

**Cuando** reciben el objeto PDF

**Entonces** siguen funcionando sus llamadas actuales a `save` y `output` sin
cambiar rutas ni payloads.

# Plan de pruebas

- Tests frontend: `tests/react/Comprobante.test.jsx`.
- Build: `npm run build`.
- Dimensiones: validar una muestra con `pdfinfo`.
- Renderizado: convertir la muestra con `pdftoppm` y revisar texto, QR
  vectorial, márgenes y páginas.
- Verificación visual: revisar el comprobante externo QR+PIN y el comprobante
  interno sin códigos en escritorio y en la etiqueta de 100 x 150 mm.

# Migración, despliegue y rollback

No hay migración ni cambio de backend. El rollback consiste en revertir el
generador y sus pruebas; las pantallas consumidoras permanecen compatibles.

# Decisión aplicada

Se adopta la regla vigente del proyecto: no se usan códigos de barras en
comprobantes externos ni internos. El QR vectorial reemplaza el mecanismo
escaneable para comprobantes externos con portal disponible y el comprobante
interno conserva únicamente el número visible y sus datos autorizados. No se
requiere una excepción DigitalPOS ni una dependencia adicional.

## Evidencia de cierre — 2026-12-17

- `tests/react/Comprobante.test.jsx`: aprobado dentro de la suite React completa
  de 443 pruebas.
- Se verificaron páginas de 100 x 150 mm, texto único del radicado, jerarquía
  tipográfica, paginación de asuntos extensos y ausencia de códigos de barras.
- Se verificó el QR vectorial completo para la URL pública externa, el PIN
  separado y la ausencia de URL completa en el texto del comprobante.
- `npm run build`, `npm run lint:css` y `npm run test:visual`: aprobados.
- La revisión visual confirmó el comprobante externo QR+PIN y el comprobante
  interno sin QR, PIN ni código de barras.

# Trazabilidad

- Backend: sin cambios.
- Frontend: `src/servicios/comprobante.js`.
- Tests: `tests/react/Comprobante.test.jsx`.
- Migraciones: no aplica.
- Documentación: esta spec.
