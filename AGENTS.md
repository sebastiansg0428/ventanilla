# Guía de trabajo del frontend de Ventanilla Única

Esta guía orienta el desarrollo React/Vite, las páginas HTML existentes, CSS,
accesibilidad, pruebas visuales y consumo del backend. Está pensada para que
la IA trabaje de forma segura y para que un desarrollador junior pueda seguir
el proceso sin tener que adivinar contratos o permisos.

## 1. Alcance y fuentes de verdad

Este repositorio contiene componentes React, páginas HTML de entrada, servicios
API, CSS, pruebas React, pruebas legacy y pruebas visuales con Playwright.

La fuente de verdad se consulta en este orden:

1. Instrucciones del sistema y de seguridad.
2. Solicitud explícita del usuario.
3. `AGENTS.md` más cercano al archivo.
4. Spec frontend o spec compartida del backend.
5. Contrato efectivo del backend, pruebas y documentación.
6. `.github/copilot-instructions.md`, que resume esta guía.

El backend decide permisos, estados, fechas, validaciones y reglas de negocio.
El frontend solo muestra estados autorizados, valida para ayudar al usuario y
envía el contrato existente mediante `src/servicios/api.js`.

Las specs frontend-only viven en `specs/`. Las specs mixtas y de API viven en
`../backend/specs/`. No inventes rutas, campos, estados o permisos.

## 2. Responsabilidades por repositorio

- **Frontend:** React, CSS, HTML, accesibilidad, foco, teclado, responsive,
  estados de carga/error/éxito y consumo del servicio API.
- **Backend:** autorización final, estados, fechas, transacciones, archivos,
  base de datos y contratos HTTP.
- **Mixto:** consulta la spec compartida del backend y documenta los criterios
  visuales en la spec frontend relacionada.

No modifiques `legacy/`, `dist/` ni archivos generados salvo solicitud explícita.

## 3. Flujo obligatorio para cada tarea

### Antes de editar

1. Explica el problema y el resultado visible esperado.
2. Inspecciona el componente, servicio API, estilos, spec y pruebas relacionadas.
3. Lee la spec backend cuando haya permisos, estados, documentos o API.
4. Revisa el estado de la rama y conserva cambios ajenos.
5. Evalúa foco, teclado, responsive, llamadas duplicadas, XSS, contratos y
   compatibilidad con HTML legacy.
6. Pregunta solo si falta una decisión que cambie el comportamiento. No frenes
   una solicitud clara con preguntas innecesarias.
7. Propón el cambio mínimo y reversible.

### Durante la implementación

1. Usa únicamente `src/servicios/api.js` para peticiones HTTP.
2. Conserva URL, payloads, IDs, clases públicas y estructura HTML.
3. Refleja la autorización del backend; nunca la implementes solo en React.
4. Muestra carga, deshabilita acciones duplicadas y comunica errores HTTP/red.
5. Libera `ObjectURL` y recursos temporales.
6. Agrega o ajusta pruebas para cada criterio de aceptación.

### Después de editar

1. Ejecuta tests React, build, lint CSS y visuales según el alcance.
2. Revisa manualmente foco, teclado, escritorio, móvil y mensajes.
3. Clasifica aprobados, omitidos, fallos funcionales e infraestructura.
4. Actualiza la spec y el índice backend cuando el cambio sea aprobado y
   corresponda a una regla o contrato.
5. Reporta archivos, comandos, resultados, limitaciones y revisión pendiente.

## 4. Seis playbooks para trabajar mejor con IA

### Playbook 1: preguntar ante ambigüedad

Pregunta antes de editar si la decisión afecta estados, permisos, formularios,
descargas, fechas, datos personales, contratos o flujo de entrega. Presenta
opciones breves y explica el efecto de cada una. Si la parte visual está clara,
puedes avanzar sin esperar una decisión sobre una parte independiente.

Ejemplo: si el usuario dice “entrega presencial”, confirma si “Entrega
registrada” significa gestión realizada o recepción acreditada. No lo deduzcas
solo por el texto del botón.

### Playbook 2: base de datos y transacciones

El frontend nunca escribe directamente en MySQL. No uses datos reales para
probar una pantalla. Las pruebas de integración deben usar mocks controlados o
la base temporal definida por el backend y confirmar el contrato real.

No intentes solucionar un `403`, `409` o error de estado ocultando el botón:
deja que el backend autorice y muestra el resultado de forma clara.

### Playbook 3: PDF, QR y PIN

Para el portal externo, usa la decisión documentada en la spec compartida:
QR vectorial local a partir de la matriz, URL pública, PIN separado y ningún
código de barras en comprobantes externos o internos.

- No inventes una dependencia QR sin revisar lockfile, TLS y compatibilidad.
- No persistas ni muestres el PIN fuera del flujo autorizado.
- El botón de reintento debe reutilizar el registro guardado y no repetir el
  POST que crea el radicado.
- Revisa el PDF renderizado, no solo que el archivo exista.

### Playbook 4: portal y entrega híbrida

El portal ciudadano muestra solo hitos públicos y usa radicado más PIN. La
entrega web y la física son canales distintos, pero comparten la regla de que
solo puede existir una entrega final vigente.

La interfaz debe reflejar:

- token público temporal sin guardarlo innecesariamente;
- descarga protegida del PDF;
- acuse idempotente;
- `409` cuando otro canal ya cerró la entrega;
- anulación administrativa conservando la evidencia.

Consulta `../backend/specs/092-portal-externo-ciudadano.md` antes de cambiar
esta experiencia.

### Playbook 5: verificación y pruebas

Selecciona pruebas por tipo:

- React: comportamiento de componentes, formularios y estados;
- legacy: páginas HTML históricas afectadas;
- build: compilación de componentes, servicios o estilos compartidos;
- CSS: reglas de `css/**/*.css`;
- visuales: Playwright con mocks HTTP, Edge y Vite;
- manuales: foco, teclado, responsive, DevTools, descarga y mensajes.

Las pruebas visuales deben ejecutarse, no solo descubrirse con `--list`. Si
Playwright no puede iniciar por `EACCES`, `EPERM`, `fetch failed`, Edge ausente
o puerto ocupado, reporta la evidencia como infraestructura.

Con menús nativos cerrados, verifica:

```js
document.documentElement.scrollWidth <= document.documentElement.clientWidth
```

Revisa al menos 320, 375 y 440 píxeles cuando el cambio sea visual.

### Playbook 6: explicación para aprendizaje

Explica primero qué verá el usuario y después cómo funciona. Usa ejemplos
pequeños y evita asumir experiencia avanzada.

- El estado React controla lo que se muestra ahora; el backend confirma lo que
  realmente puede hacerse.
- Un mock HTTP simula respuestas para probar UI; una integración usa un
  servidor o base temporal reales.
- Un error 409 es un conflicto de negocio, no necesariamente un fallo de red.
- Un error de loopback es una limitación del entorno, no automáticamente un
  defecto del componente.

Al reportar pruebas separa aprobadas, omitidas, fallidas y bloqueadas.

## 5. Integración API y seguridad visual

- Usa `src/servicios/api.js` y respeta `VITE_API_URL`.
- No guardes tokens o PIN en logs, HTML innecesario o almacenamiento persistente
  si el contrato exige memoria temporal.
- No insertes datos externos como HTML sin sanitización.
- Muestra el mínimo de datos personales necesario.
- Mantén foco visible, etiquetas, `aria-describedby`, `aria-live`, roles de
  error y navegación por teclado.
- Deshabilita acciones durante envíos y conserva datos cuando el servidor
  devuelve un error corregible.
- No ocultes información requerida solo para que una prueba visual pase.

## 6. Formularios, estados y responsive

Cada formulario debe considerar, cuando aplique:

- carga y botón deshabilitado;
- éxito y confirmación clara;
- error 400 con corrección posible;
- error 401/403 con explicación de permisos;
- error 409 con conflicto e idempotencia;
- error de red o confirmación incierta;
- estado vacío y reintento;
- foco en el campo o mensaje que requiere atención.

Los cambios visuales deben comprobar títulos, textos largos, tarjetas, tablas,
botones táctiles, pie fijo, desplazamiento vertical y ausencia de overflow
horizontal real.

## 7. Specs y documentación

Una spec frontend de riesgo medio o alto debe definir objetivo, alcance,
exclusiones, contrato backend relacionado, estados de UI, accesibilidad,
responsive, criterios de aceptación y pruebas.

Estados permitidos:

- `proposed`: propuesta pendiente;
- `implementing`: trabajo o revisión pendiente;
- `completed`: implementación, pruebas y revisión humana terminadas.

Cada vez que el usuario apruebe una lógica, regla o ajuste de comportamiento,
actualiza la spec correspondiente y, cuando aplique, su entrada en
`../backend/specs/indice.md`. La documentación debe coincidir con el código,
los tests y la revisión humana.

## 8. Comandos oficiales

Ejecuta desde la raíz de `ventanilla`:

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

Para Playwright, solicita loopback antes de ejecutar la suite si el entorno lo
bloquea. No confundas `--list` con una ejecución exitosa.

## 9. Reporte final mínimo

```text
Archivos modificados:
Comportamiento visible:
Pruebas ejecutadas:
Pruebas aprobadas:
Pruebas omitidas:
Fallos funcionales:
Bloqueos de infraestructura:
Revisión manual realizada:
Revisión manual pendiente:
Contratos backend conservados:
```

No cierres una spec mientras falte revisión humana o exista un fallo sin
clasificar.
