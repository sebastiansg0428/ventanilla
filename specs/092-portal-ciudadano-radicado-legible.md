---
id: FE-092
title: Lectura clara del número de radicado en el portal ciudadano
status: implementing
risk: low
repositories:
  - ventanilla
related:
  - FEAT-092
---

# Objetivo

Ayudar al ciudadano a distinguir los caracteres del radicado al escribirlo,
especialmente los números de la fecha y los cuatro dígitos finales.

# Alcance

- Mostrar el radicado con una fuente monoespaciada y separación ligera entre
  caracteres.
- Mantener el mismo formato, valor enviado y validación actuales.
- Asociar una instrucción breve al campo para tecnologías de asistencia.

# Fuera de alcance

- No cambiar cómo se genera ni se valida el radicado.
- No modificar el PIN, la API, permisos ni datos almacenados.

# Criterios de aceptación

1. El valor del campo se presenta con caracteres fáciles de comparar.
2. El campo conserva el formato `RAD-YYYYMMDD-NNNN` y su comportamiento actual.
   Cuando está vacío, el placeholder muestra ese formato genérico y no un
   radicado de ejemplo que pueda confundirse con uno real.
3. La ayuda asociada indica que se revisen la fecha y los últimos cuatro
   números.
4. En móvil, el texto sigue cabiendo y se puede leer sin desplazamiento
   horizontal de la página.

# Pruebas

- Prueba React: verificar que la ayuda esté asociada al campo y que la
  normalización del radicado se conserve.
- Verificación manual pendiente: revisar la lectura del campo en escritorio y
  móvil.
