---
id: FE-093
title: Enmascaramiento seguro del PIN en el portal ciudadano
status: implementing
risk: low
repositories:
  - ventanilla
related:
  - FEAT-092
---

# Objetivo

Evitar que el PIN de consulta quede visible por defecto en la pantalla pública
del portal ciudadano usando el control nativo de contraseña del navegador,
sin duplicar controles en la interfaz.

# Alcance

- Renderizar el campo del PIN como contraseña.
- Conservar la opción nativa de mostrar u ocultar que ofrezca el navegador.
- Mantener el mismo valor, validación, payload y contrato HTTP existentes.
- No añadir un botón propio duplicado para mostrar u ocultar el PIN.

# Exclusiones

- No modificar la API, el backend, el almacenamiento ni el PIN del comprobante.
- No registrar, persistir ni copiar el PIN automáticamente.
- No modificar el campo del número de radicado ni la pantalla de login interno.

# Criterios de aceptación

1. El campo `PIN de consulta` usa `type="password"` al cargar.
2. El navegador puede ofrecer su control nativo para mostrar u ocultar el PIN.
3. No existe un botón adicional que duplique esa función.
4. El campo conserva foco visible, teclado y contraste en escritorio y móvil.
5. El campo continúa aceptando únicamente ocho dígitos y envía el mismo payload.

# Pruebas

- Prueba React de enmascaramiento del campo.
- Build y lint CSS.
- Pruebas visuales del portal en escritorio y móvil.
- Revisión manual de foco, teclado y ausencia de overflow horizontal.

# Rollback

Revertir el componente, los estilos, la prueba y esta spec; no requiere cambios
en backend ni migraciones.
