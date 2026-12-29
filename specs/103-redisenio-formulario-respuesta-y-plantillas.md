---
id: FE-103
title: Rediseño del formulario de respuesta y plantillas institucionales
status: completed
risk: medium
repository: ventanilla
backend_specs: []
---

# Contexto

El formulario de responder era una sola columna y no mostraba el plazo. Las dos
plantillas eran una frase, una de ellas incompleta. Cambiar de plantilla borraba lo
escrito, y Cancelar, la X o Escape descartaban texto y PDF sin avisar.

# Objetivo

Redactar viendo a quién se responde y hasta cuándo, con un texto formal ya armado y
sin perder trabajo por accidente.

# Fuera de alcance

- Backend, base de datos, permisos, rutas, payloads, estados, IDs y límites.
- Plantillas editables por Administrador.
- Formularios de envío/entrega, traslado y PIN.

# Comportamiento esperado

- Desde 900 px hay dos columnas: redacción y adjuntos a la izquierda; ficha del
  radicado a la derecha con asunto, remitente, tipo, dependencia, fecha límite y
  semáforo. Por debajo hay una columna: ficha, redacción y adjuntos.
- El selector ofrece `Sin plantilla` y cuatro plantillas fijas: Respuesta general,
  Entrega de información, Información no disponible y Solicitud no procedente.
- Cada plantilla incluye saludo, referencia al asunto y al radicado, cuerpo y cierre
  con quien responde y su dependencia. Los datos ausentes se omiten. En globales
  firma la dependencia responsable. No se citan normas.
- Con el texto vacío o una plantilla sin tocar, la nueva plantilla se aplica directo.
  Si el texto fue modificado, se pregunta antes de reemplazarlo. `Sin plantilla`
  nunca borra texto propio.
- Mientras quede un espacio de plantilla sin completar, **Enviar respuesta** está
  bloqueado y un aviso ofrece **Ir al espacio**. Pulsar el botón bloqueado no envía y
  lleva al espacio. Otros corchetes del texto no se cuentan. El bloqueo es de la
  interfaz; el servidor no lo valida.
- Escribir redibuja solo el campo de respuesta, no la tabla ni los demás modales.
- Cancelar, la X y Escape piden confirmación si hay texto propio o PDF. Si el
  navegador fuerza el cierre, el formulario se reabre con el borrador.
- Respuestas históricas con `plantilla: "traslado"` conservan su etiqueta.
- **Ver/Ocultar** y **Actualizar recepción digital** quedan en la misma fila.

# Contrato backend relacionado

Sin cambios. `POST /api/radicados/:numero_radicado/respuesta` recibe `contenido`,
`plantilla` y los PDF. `plantilla` admite dos claves nuevas, `no_disponible` y
`no_procedente`, dentro del límite de 40 caracteres de la columna existente.

# Accesibilidad y responsive

- El orden de lectura coincide con el visual en móvil.
- Las confirmaciones reciben el foco en la opción que conserva el trabajo y lo
  devuelven al control de origen. Escape cierra primero la confirmación abierta.
- El aviso de espacios es una región `status`; elegir plantilla no mueve el foco. El
  botón bloqueado usa `aria-disabled`: sigue enfocable y el aviso lo describe.
- Foco visible y controles de 2.75rem.
- Sin desbordamiento horizontal en 320, 375, 440 y 1280 px, ni datos de la ficha
  partidos entre 600 y 1690 px.

# Criterios de aceptación

## Escenario 1: cambio de plantilla con texto propio

**Dado que** el funcionario modificó el texto

**Cuando** elige otra plantilla y pulsa «Conservar mi texto»

**Entonces** el texto y la plantilla anterior no cambian.

## Escenario 2: espacio sin completar

**Dado que** queda un espacio de la plantilla

**Cuando** se pulsa «Ir al espacio»

**Entonces** el espacio queda seleccionado. «Enviar respuesta» no envía hasta completarlo.

## Escenario 3: borrador

**Dado que** hay texto propio o un PDF

**Cuando** se pulsa Cancelar, la X o Escape

**Entonces** se pregunta «¿Descartar la respuesta?» y «Seguir escribiendo» conserva todo.

# Plan de pruebas

- React: `PlantillasRespuesta`, `ConsultaRadicados` y `RespuestasInternas`.
- Suite legacy, `npm run lint:css` y compilación.
- Visual: `tests/visual/consulta.visual.spec.js`, casos FE-103.
- Revisión humana: aprobada el 2026-12-29 con Funcionario y Administrador, en un radicado
  interno y con el envío de una respuesta externa con PDF.
- Revisión de Jurídica de los textos: recomendada antes de producción.

# Trazabilidad

- Frontend: `src/servicios/plantillas-respuesta.js`,
  `src/paginas/ConsultaRadicados.jsx`, `src/componentes/CampoRespuesta.jsx`,
  `src/componentes/RespuestasInternas.jsx` y
  `css/pages/consulta-responder.css`.
- Backend relacionado: sin cambios.
- Specs relacionadas: [076](076-respuesta-institucional-css.md),
  [078](078-plantillas-respuesta-institucional.md) y
  [102](102-redisenio-respuesta-institucional.md).
- Documentación: `README.md`, plantillas y adjuntos de respuesta.
