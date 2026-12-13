---
id: FE-093
title: Visibilidad segura del PIN en el portal ciudadano
status: implementing
risk: low
repositories:
  - ventanilla
related:
  - FEAT-092
---

# Objetivo

Evitar que el PIN de consulta quede visible por defecto en la pantalla pública
del portal ciudadano y permitir su revisión puntual cuando el usuario lo
necesite.

# Alcance

- Renderizar el campo del PIN como contraseña inicialmente.
- Permitir alternar entre mostrar y ocultar el PIN con un control accesible.
- Mantener el mismo valor, validación, payload y contrato HTTP existentes.
- Restablecer el PIN oculto al iniciar otra consulta o limpiar el portal.

# Exclusiones

- No modificar la API, el backend, el almacenamiento ni el PIN del comprobante.
- No registrar, persistir ni copiar el PIN automáticamente.
- No modificar el campo del número de radicado ni la pantalla de login interno.

# Criterios de aceptación

1. El campo `PIN de consulta` usa `type="password"` al cargar.
2. El botón alterna entre `Mostrar PIN` y `Ocultar PIN`.
3. El botón expone `aria-controls` y `aria-pressed` coherentes.
4. El control conserva foco visible, teclado y contraste en escritorio y móvil.
5. El campo continúa aceptando únicamente ocho dígitos y envía el mismo payload.
6. Limpiar el portal devuelve el campo al modo oculto.

# Pruebas

- Prueba React de enmascaramiento y alternancia accesible.
- Build y lint CSS.
- Pruebas visuales del portal en escritorio y móvil.
- Revisión manual de foco, teclado y ausencia de overflow horizontal.

# Rollback

Revertir el componente, los estilos, la prueba y esta spec; no requiere cambios
en backend ni migraciones.
