# Guía de trabajo SDD para el frontend

Este repositorio contiene el frontend React/Vite de Ventanilla Única y sus
entradas HTML históricas. Los contratos compartidos de API, base de datos y
reglas de negocio se definen en `../backend/specs/` durante el desarrollo local
y deben consultarse antes de modificar un flujo integrado.

La línea base de herramientas usa Node.js 22.22.2 o una versión compatible
con las dependencias instaladas y npm con el lockfile vigente.

## Fuente de verdad y ubicación de specs

- `AGENTS.md` contiene reglas permanentes del frontend.
- `specs/` contiene las specs cuyo alcance principal sea frontend: React, CSS,
  vistas, interacción, accesibilidad y estados de UI.
- `../backend/specs/` contiene specs backend y funcionalidades mixtas que
  definan contratos de API, permisos, estados de negocio, migraciones o
  validaciones del servidor.
- `docs/specs-frontend.md` registra decisiones visuales y de interacción.
- Los tests son evidencia del comportamiento implementado.

Las funcionalidades mixtas permanecen en `../backend/specs/` como fuente
compartida y deben indicar explícitamente el impacto en este frontend. Si
requieren criterios independientes, usa specs relacionadas por ID, una por
repositorio. No dupliques specs.

## Prioridad y resolución de instrucciones

- La solicitud explícita del usuario tiene prioridad sobre este archivo, salvo
  contradicción con las instrucciones del sistema o la seguridad.
- El `AGENTS.md` más cercano prevalece sobre uno más general.
- `backend/specs/` y el contrato efectivo del backend son la fuente de verdad
  para API, permisos, estados y reglas de negocio.
- Las instrucciones de Copilot complementan este documento y no pueden
  contradecirlo ni inventar contratos.

## Comunicación, mentoría y documentación

Antes de modificar código:

1. Explica brevemente el problema, el objetivo y el concepto de interfaz o
   estado relevante en lenguaje sencillo.
2. Identifica los componentes React, servicios API, estilos, specs y pruebas
   que probablemente cambiarán.
3. Evalúa los riesgos para accesibilidad, foco, responsive, llamadas HTTP
   duplicadas, rendimiento, XSS y compatibilidad con las páginas existentes.
4. Propón la solución más pequeña, reversible y compatible con los contratos
   del backend.
5. Indica qué pruebas y documentación deben actualizarse. Si falta una decisión
   funcional que cambie el flujo o el contrato, pregunta antes de editar.

Durante la implementación:

- Mantén cambios pequeños, enfocados y fáciles de revertir.
- Usa exclusivamente el servicio API centralizado y no inventes rutas, campos,
  estados ni payloads.
- No concedas permisos desde el cliente; refleja únicamente la autorización y
  los estados confirmados por el backend.
- Conserva rutas, payloads, clases, IDs, estructura HTML y comportamiento
  público salvo que una spec aprobada autorice cambiarlos.
- Evita duplicar lógica, estilos, llamadas HTTP u objetos temporales; libera
  `ObjectURL` cuando ya no se necesite.
- Explica los supuestos y las decisiones que puedan afectar accesibilidad,
  responsive o compatibilidad con la interfaz legacy.

Después de modificar código:

- Actualiza la spec relacionada y `README.md`, `TESTING.md` o la documentación
  visual cuando el cambio afecte su contenido, sin duplicar instrucciones sin
  necesidad.
- Cada vez que el usuario apruebe un ajuste, cambio de lógica o regla de
  negocio, actualiza también la spec correspondiente y, cuando aplique, su
  entrada en `../backend/specs/indice.md`. La documentación debe describir
  exactamente lo implementado y probado, sin contradicciones entre código,
  pruebas y spec.
- Ejecuta las pruebas pertinentes: React, legacy, `npm run lint:css`, build,
  Playwright y `git diff --check` cuando correspondan al alcance.
- Distingue fallos funcionales de bloqueos de Vite, loopback, Edge o Playwright;
  conserva la evidencia concreta y no reportes éxito solo porque las pruebas
  fueron descubiertas con `--list`.
- Informa archivos modificados, comandos ejecutados, resultados, limitaciones y
  revisión manual pendiente.
- No marques una spec como `completed` sin implementación, pruebas y revisión
  humana.

Modo mentor:

- Explica con ejemplos sencillos la diferencia entre estado React y datos del
  servidor, entre renderizar una vista y autorizar una acción, y entre un mock
  HTTP y una integración real.
- Relaciona cada cambio con su beneficio práctico y menciona ventajas,
  desventajas y dudas pendientes.
- No ocultes incertidumbres ni presentes una revisión visual o prueba no
  ejecutada como aprobada.

## Comandos oficiales

Ejecuta los comandos desde la raíz del frontend:

```powershell
npm run test:react -- tests/react/<archivo>
npm run build
npm run test:legacy
npm run lint:css
npm run test:visual -- --list
npm run test:visual
git diff --check
```

Usa la suite React enfocada para el cambio y ejecuta el build cuando se
modifiquen componentes, servicios o estilos compartidos.

La suite visual usa Microsoft Edge mediante Playwright y mocks HTTP estables;
no depende de usuarios reales, MariaDB ni datos persistentes. `--list` solo
descubre y enumera pruebas: no equivale a ejecutarlas ni a aprobarlas.

`npm run test:visual` pasa por un preflight que comprueba Edge, el loopback y
el puerto 5173 antes de iniciar Playwright. No mata procesos ni borra reportes;
ante `EACCES`, `EPERM` o un puerto ocupado debe terminar con evidencia clara y
pedir una terminal con acceso permitido a `127.0.0.1`. `--list` omite el
preflight porque solo enumera casos.

Para diagnosticar una ejecución visual bloqueada, comprueba primero la versión
local de Playwright y Edge, revisa el puerto y los procesos `node`/`msedge`, y
ejecuta primero un caso aislado antes de repetir la suite completa. Si aparece
`EACCES`, `EPERM`, `fetch failed`, puerto ocupado o Edge no disponible sin
aserciones de la aplicación, clasifica el resultado como infraestructura y
registra la evidencia; no lo reportes como éxito. No desactives TLS para
resolverlo.

## Flujo SDD

Para cambios de riesgo medio o alto —formularios, consumo de API,
autenticación, permisos, documentos, entregas, traslados y reglas de negocio—
se debe crear o enlazar la spec en el repositorio correcto antes de editar
código. La spec debe definir estados
de carga, validación, errores, accesibilidad y criterios de aceptación.

Después de implementar:

1. Confirmar que los nombres y tipos coinciden con el backend.
2. Actualizar o crear tests para los criterios de aceptación.
3. Ejecutar las pruebas pertinentes y el build.
4. Revisar manualmente accesibilidad, responsive y estados de error.
5. Marcar la spec como `completed` solo con revisión humana.

Cambios triviales de texto o estilos pueden omitir una spec formal, pero no
pueden romper un contrato ni contradecir una spec existente.

## Reglas de integración

- Consultar primero `specs/` para cambios frontend-only y
  `../backend/specs/` para contratos backend o flujos mixtos.
- Para una funcionalidad mixta, la spec backend compartida es la autoridad del
  contrato y la spec frontend relacionada documenta la experiencia de UI.
- Usar exclusivamente `src/servicios/api.js` para las peticiones HTTP.
- Respetar `VITE_API_URL` y su respaldo local configurado en el servicio API.
- No inventar rutas, campos, estados ni payloads; conservar los contratos del
  backend.
- La autorización final pertenece al backend; el frontend solo refleja el
  resultado autorizado.
- Mantener las URL, nombres de campos, clases públicas y estructura HTML
  existentes salvo que una spec aprobada autorice cambiarlos.

## Criterios de interfaz y límites

- Probar estados de carga, éxito, error, reintento y vacío cuando existan.
- Conservar foco visible, navegación por teclado, etiquetas accesibles y
  comportamiento responsive.
- Revisar manualmente en navegador cualquier cambio visual o de interacción.
- No modificar `legacy/` salvo solicitud explícita.
- No editar `dist/` ni otros archivos generados.
- No implementar autorización en el cliente.
- Liberar `ObjectURL` y evitar llamadas duplicadas al cargar documentos o
  actualizar estados.
- Las pruebas visuales deben comprobar estados de carga, error, éxito y vacío
  con mocks, además de foco, teclado y `scrollWidth <= clientWidth`.

## Validación responsive

Para cambios visuales o de interacción, revisar la vista con anchos de al
menos 320 px, 375 px y 440 px. Con los menús nativos cerrados, comprobar en la
consola del navegador que no exista desplazamiento horizontal real:

```js
const anchoVisible = document.documentElement.clientWidth;
const anchoContenido = document.documentElement.scrollWidth;

anchoContenido <= anchoVisible;
```

`true` significa que el contenido cabe en el ancho visible. `false` indica
que algún elemento supera el viewport y debe investigarse. Un menú nativo de
`select` abierto puede sobresalir visualmente por decisión del navegador o del
sistema operativo; no debe clasificarse automáticamente como overflow de la
página. La revisión también debe confirmar botones y campos sin recortes,
tablas y tarjetas sin desbordamiento, navegación por teclado, foco visible y
lectura correcta de textos largos. Si no fue posible validar manualmente en
un navegador, se debe dejar registrada esa limitación.

## Resolución de ambigüedades y fallos

- La solicitud explícita del usuario tiene prioridad sobre este archivo.
- El `AGENTS.md` más cercano al archivo modificado tiene prioridad sobre uno
  más general.
- Si backend y frontend parecen contradecirse, prevalecen el contrato del
  backend y la spec compartida.
- Corregir los fallos funcionales; documentar por separado los fallos de
  infraestructura como `EACCES`, `fetch failed`, backend no disponible o
  servicios externos inaccesibles.
- No marcar una tarea como terminada mientras la causa de un fallo permanezca
  sin clasificar.

## Reglas técnicas permanentes

- Usa el servicio API centralizado y no inventes rutas o campos.
- La autorización final pertenece al backend; el frontend no debe confiar en
  valores del cliente para conceder acceso.
- Valida campos antes de enviar, pero conserva la validación del backend como
  autoridad.
- Muestra carga, deshabilita acciones duplicadas y comunica errores HTTP o de
  red de forma clara.
- No expongas datos personales innecesarios ni tokens en la interfaz o logs.
- No insertes datos externos como HTML sin una justificación y sanitización.
- Libera `ObjectURL` y otros recursos temporales cuando ya no se necesiten.
- Conserva las entradas HTML, URL, nombres de campos y comportamiento público
  existentes salvo que una spec aprobada autorice cambiarlos.
- Mantén componentes pequeños y evita reescribir archivos completos para
  cambios localizados.
- Los comentarios en el código deben ser claros, concisos y explicar el propósito y riesgo de los cambios realizados.

## Criterios de terminado

- Las pruebas React relacionadas pasan.
- El build de Vite termina correctamente.
- `npm run test:legacy` se ejecuta cuando el cambio afecta las entradas HTML
  históricas o el código legacy relacionado.
- La revisión manual confirma accesibilidad, responsive y estados de error
  cuando corresponda.
- Las pruebas visuales automatizadas fueron ejecutadas, o la limitación de
  infraestructura quedó clasificada con evidencia; descubrir pruebas no basta.
- Se confirma que no cambiaron rutas, payloads ni contratos del backend.
- Las specs usan únicamente `proposed`, `implementing` o `completed`;
  `completed` requiere implementación y revisión humana. No usar `implemented`.

Las instrucciones específicas de GitHub Copilot en
`.github/copilot-instructions.md` deben mantenerse alineadas con este archivo.
