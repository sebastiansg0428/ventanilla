# Instrucciones de Copilot para el frontend

Usa `ventanilla/AGENTS.md` como fuente completa y el `AGENTS.md` raíz como guía
compartida. Este resumen nunca inventa ni contradice contratos del backend.

## Antes de editar

- Lee la spec relacionada, componente, `src/servicios/api.js`, estilos y pruebas.
- Consulta `../backend/specs/` para API, permisos, estados y documentos.
- Conserva cambios ajenos y pregunta solo por decisiones funcionales bloqueantes.

## Reglas esenciales

- Usa exclusivamente `src/servicios/api.js` y conserva contratos públicos.
- El frontend no concede autorización ni oculta `403`, `409` o conflictos.
- Maneja carga, éxito, vacío, errores, reintentos y confirmaciones inciertas.
- Libera `ObjectURL`, protege tokens/PIN y conserva foco, teclado y responsive.
- No edites `legacy/` ni `dist/` sin autorización.

## Verificación y explicación

- Ejecuta pruebas o servidores solo con solicitud/autorización explícita.
- `--list` solo descubre pruebas; clasifica bloqueos con evidencia.
- Explica primero qué verá el usuario usando escenarios reales y datos sintéticos.
- Si código, spec, tests o README difieren, informa la discrepancia y pregunta.
