# Instrucciones de Copilot para el frontend

Usa `ventanilla/AGENTS.md` como fuente completa. Este archivo resume las
reglas frontend y nunca puede inventar ni contradecir contratos del backend.

## Antes de editar

- Lee `AGENTS.md`, la spec relacionada, el componente, `src/servicios/api.js`,
  estilos y pruebas.
- Consulta `../backend/specs/` para permisos, estados, API, documentos o reglas
  de negocio.
- Pregunta solo si falta una decisión funcional; no inventes rutas, campos,
  estados o permisos.
- Conserva cambios ajenos y propone el cambio mínimo.

## Reglas obligatorias

- Usa exclusivamente `src/servicios/api.js` para peticiones HTTP.
- El frontend no concede autorización: muestra lo confirmado por el backend.
- Conserva URL, payloads, IDs, clases públicas y contratos actuales.
- Maneja carga, éxito, vacío, errores 400/401/403/409, red y reintento.
- Evita envíos duplicados, libera `ObjectURL` y no expongas tokens o PIN.
- Mantén foco visible, teclado, etiquetas ARIA, responsive y textos legibles.
- Para comprobantes del portal conserva QR vectorial + PIN y no reincorpores
  códigos de barras.
- Para el flujo híbrido refleja la primera entrega final vigente, conflictos
  `409`, replay idempotente y anulación con evidencia.
- No edites `legacy/` ni `dist/` salvo autorización explícita.

## Verificación y reporte

Ejecuta según el alcance:

```powershell
npm run test:react -- tests/react/<archivo>
npm run build
npm run test:legacy
npm run lint:css
npm run test:visual -- --list
npm run test:visual
npm run test:visual:cleanup
git diff --check
```

Solicita loopback antes de Playwright/Vite cuando el entorno lo requiera.
`--list` solo descubre pruebas. Clasifica `EACCES`, `EPERM`, `fetch failed`,
Edge ausente o puerto ocupado como infraestructura únicamente con evidencia.

Actualiza la spec y el índice correspondiente después de un ajuste aprobado.
No marques una spec como `completed` sin pruebas y revisión humana.

## Forma de explicar

Explica primero qué verá el usuario. Usa ejemplos sencillos para diferenciar
estado React y respuesta del servidor, mock e integración, error 409 y error de
red, y prueba aislada y datos reales.
