# Guía de trabajo del frontend de Ventanilla Única

Esta guía complementa el `AGENTS.md` raíz para React/Vite, HTML existente, CSS,
accesibilidad, responsive, pruebas visuales y consumo del backend.

## Antes de modificar

1. Resume el problema y el resultado visible esperado.
2. Lee la spec frontend y la spec backend relacionada cuando haya API, permisos,
   estados, fechas, documentos o reglas de negocio.
3. Inspecciona componente/página, `src/servicios/api.js`, estilos y pruebas.
4. Comprueba cambios ajenos y conserva los que no pertenecen a la tarea.
5. Evalúa contratos, llamadas duplicadas, XSS, foco, teclado, responsive y
   compatibilidad con HTML legacy.
6. Pregunta solo si falta una decisión que cambie el comportamiento.

Consulta `README.md`, `TESTING.md`, `docs/specs-frontend.md` y los índices de
`specs/` para detalles. No copies contratos de API o portal en esta guía.

## Reglas de implementación

- Usa exclusivamente `src/servicios/api.js` para peticiones HTTP.
- El backend concede permisos; React solo ayuda a validar y muestra la respuesta
  autorizada. No ocultes un `403`, `409` o conflicto de estado para simular éxito.
- Conserva URL, payloads, IDs, clases públicas, estructura HTML y contratos.
- Muestra carga, éxito, vacío, errores corregibles, conflictos, red y reintento.
- Deshabilita acciones durante envíos y evita solicitudes duplicadas.
- No insertes datos externos como HTML sin sanitización.
- Libera `ObjectURL` y recursos temporales al cerrar, reemplazar o perder acceso.
- Mantén foco visible, etiquetas, mensajes asociados, `aria-live`, teclado y
  objetivos táctiles utilizables.
- Revisa responsive con textos largos y ausencia de overflow horizontal real.
- No edites `legacy/`, `dist/` ni archivos generados salvo autorización explícita.

Ejemplo real con datos sintéticos: si guardar una respuesta devuelve `500`, el
modal conserva texto y PDF, muestra el error y permite reintentar la consulta;
no vuelve a enviar el `POST` automáticamente ni afirma que la lista se actualizó.

## Flujos sensibles

- Para portal, QR, PIN, entregas e idempotencia consulta las specs backend
  vigentes; conserva el contrato de QR vectorial, PIN separado y descarga protegida.
- Ante una confirmación incierta conserva la misma clave y datos cuando el
  contrato lo exija; nunca generes otra operación silenciosamente.
- No guardes tokens o PIN en logs, HTML innecesario o almacenamiento persistente
  si el contrato exige memoria temporal.
- El frontend nunca escribe directamente en MySQL ni usa datos reales para probar.

## Verificación solicitada

Desde `ventanilla/`:

```powershell
npm run test:react -- tests/react/<archivo>
npm run test:legacy
npm run build
npm run lint:css
npm run test:visual
npm run test:visual:cleanup
git diff --check
```

- Ejecuta solo las verificaciones solicitadas y pertinentes al alcance.
- `npm run test:visual -- --list` solo descubre casos; no es una aprobación.
- Solicita loopback antes de Playwright/Vite si el entorno lo bloquea.
- Clasifica resultados como aprobados, omitidos, fallos funcionales o
  infraestructura, con evidencia concreta.
- Reporta revisión manual de foco, teclado, responsive, mensajes y descargas.

## Specs y conflictos

- Una spec frontend de riesgo medio o alto define objetivo, exclusiones, contrato
  backend, estados de UI, accesibilidad, responsive, aceptación y pruebas.
- Actualiza el índice correspondiente, no siempre el índice backend.
- `completed` requiere implementación, pruebas y revisión humana.
- Si código, tests, spec o README difieren, informa sus rutas y detén la parte
  afectada. No cambies una fuente para ocultar la discrepancia.
