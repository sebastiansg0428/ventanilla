# Ventanilla Única — interfaz React + Vite

## Requisitos de desarrollo

Usa Node.js 22.22.2 o una versión compatible con las dependencias actuales y
ejecuta `npm install` desde esta carpeta. Las pruebas visuales requieren
Microsoft Edge instalado; Playwright lo usa mediante su canal Chromium local.

## Estado de los radicados

El selector de Consulta conserva `Recibido` mientras sea el estado inicial.
Al avanzar a `En trámite` o `Pendiente`, deja de ofrecer el retorno a
`Recibido`; los dos estados intermedios pueden alternarse. Esto aplica también
al seguimiento de cada dependencia en radicados globales y al cliente legacy.
La API verifica la misma restricción. Si falla el guardado, se restablecen el
estado anterior y sus opciones; no cambian las reglas de cierre.

## Visibilidad de respuestas internas

Consulta carga la bandeja interna al entrar y muestra siempre los conteos de
respuestas totales, sin apertura y con apertura, incluso con el panel plegado.
Si inicialmente hay respuestas sin abrir, despliega sus tarjetas automáticamente.
Plegarla manualmente se respeta durante los filtros y actualizaciones.
Las respuestas al radicado de la dependencia de origen se presentan aquí,
separadas del listado de documentos recibidos. Mostrar tarjetas o contadores no
registra apertura: se mantiene la confirmación solo tras cargar el contenido y
los adjuntos mediante **Abrir respuesta**. Los errores y el reintento quedan
visibles también con la bandeja plegada.

**Abrir respuesta** despliega el contenido dentro de la tarjeta seleccionada,
no al final del listado. Solo se abre una respuesta a la vez; al cerrarla el
foco vuelve a su botón. Las actualizaciones conservan el detalle mientras
cargan; cambiar de filtro o página lo cierra y descarta cargas pendientes.
Si una actualización retira la tarjeta del listado, se limpia el detalle y el
foco vuelve al control de actualización.

## Consulta para dependencias

El panel de funcionarios organiza la consulta en tres pestañas:

- **Radicados**: vista inicial con conteos, búsqueda, tipo de comunicación,
  listado, paginación y alertas por dependencia.
- **Respuestas internas**: respuestas a documentos iniciados por la dependencia,
  con filtros, recepción digital y detalle dentro de la tarjeta seleccionada.
- **Traslados**: solicitudes propias y seguimiento de su estado.

La vista comparte el aspecto de la bandeja de Ventanilla y Administrador: los
conteos funcionan como filtros, **Ver alertas por dependencia** lleva al final, y
cada fila muestra el asunto y una franja roja o ámbar según el plazo. La acción
principal, **Responder** o **Ver respuesta**, va primero. El funcionario no ve el
destino, el alcance de dependencia ni acciones de otros roles.

En el listado de radicados, la paginación solo se muestra cuando hay dos o más
páginas de resultados, tanto para dependencias como para administrador y
Ventanilla. Con cero o una página se oculta; no cambia la paginación de las otras
bandejas.

Las dos últimas muestran su contenido directamente, sin un segundo botón para
desplegar la bandeja. Las pestañas admiten flechas izquierda/derecha, Inicio y Fin.
Cambiar de pestaña conserva los filtros; salir de Respuestas internas cierra su
detalle, libera adjuntos temporales y descarta cargas pendientes.

Al ingresar siempre se muestra Radicados. Una insignia en la pestaña **Respuestas
internas** indica cuántas hay sin abrir, sin cambiar automáticamente de pestaña. Consultar el resumen o navegar
no registra apertura: esta se confirma solo al mostrar la respuesta y sus PDF.
Si falla el resumen, la insignia no aparece y la pestaña informa el error con
reintento. Traslados se consulta al acceder a su pestaña.

Las pestañas y sus ajustes se limitan al panel de dependencias: no modifican la
organización de administrador/Ventanilla, el cliente legacy, los permisos ni los
endpoints del backend.

## Iniciar en el computador

1. Abre una terminal en esta carpeta y ejecuta `npm install`.
2. En otra terminal, inicia el servidor desde `../backend` con `npm start`.
3. Ejecuta `npm run dev` aquí y abre la dirección que muestre Vite, normalmente `http://localhost:5173`.

La URL del backend se puede configurar con `VITE_API_URL`. Si no se define,
el frontend usa automáticamente `http://localhost:3000` para `localhost` o
`127.0.0.1`, y `https://6fldsq9w-3000.use2.devtunnels.ms` cuando se abre desde
`https://6fldsq9w-5173.use2.devtunnels.ms`. Consulta `.env.example` para la
configuración opcional.

Para generar la versión de publicación ejecuta `npm run build`; para verla localmente usa `npm run preview`.

Para compartir el avance mediante Dev Tunnel:

```powershell
npm run build
npm run preview -- --host --port 5173
```

Si defines `VITE_API_URL`, hazlo antes del build porque Vite la incorpora durante
la compilación:

```powershell
$env:VITE_API_URL = 'https://6fldsq9w-3000.use2.devtunnels.ms'
npm run build
npm run preview -- --host --port 5173
```

## Consulta para Ventanilla y Administrador

La bandeja operativa reúne en una sola hoja la búsqueda, la tabla y la
paginación. Los conteos Total, Por vencer, Vencidos y Registrados hoy funcionan
como filtros, y **Ver alertas por dependencia** lleva a esa sección, al final.

Cada fila muestra el asunto en máximo dos líneas y la dependencia de destino.
Una franja roja o ámbar señala lo vencido y lo próximo a vencer, siempre junto al
texto del semáforo. La regla de respuesta solo aparece cuando el radicado no la
requiere. Los permisos, estados y acciones de cada rol no cambian.

En los radicados globales, **Ver seguimiento de N dependencias** abre un panel a
todo el ancho de la tabla, con la dependencia responsable en primer lugar.

**Ver comprobante** abre, para todos los roles, una ventana de hasta 44rem de ancho
y 92 % del alto. El PDF se pide ajustado al ancho (`#view=FitH`); el zoom final lo
decide el visor del navegador. **Abrir PDF** lo abre en otra pestaña, como
alternativa para celulares que no muestran el PDF dentro de la ventana. Si el
navegador informa que no puede mostrarlo ahí, un aviso reemplaza la vista previa.
En los externos, solo Administrador y Ventanilla ven el QR y el PIN del ciudadano, y
cada consulta o rotación queda en la trazabilidad; el Funcionario ve el comprobante sin ellos
(SEC-120 y FE-108).

## Dashboard del Administrador

`dashboard.html` muestra primero los radicados vencidos, por vencer y con traslado
pendiente, y después el avance del periodo. Todos los números cuentan radicados
recibidos entre las fechas elegidas: para ver vencidos anteriores, amplía el
periodo.

Fechas, dependencia y tipo de comunicación cambian los indicadores, el Excel y el
listado de **Ver radicados**. Dependencia y tipo se aplican al elegirlos; las
fechas, con **Actualizar indicadores**. Estado, usuario y evento, en **Filtrar el informe**,
solo cambian el Excel. El archivo usa los filtros aplicados en pantalla. El
contrato está en las specs FE-107 y FEAT-118.

## Portal ciudadano

`consultar.html?radicado=…` es la dirección del QR del comprobante y no exige
sesión interna. El ciudadano ingresa su radicado y su PIN; el resultado reemplaza
al formulario y muestra primero la situación del trámite y la descarga, si existe,
y después los hitos.

El número del QR se usa una sola vez y se quita de la dirección; al recargar, el
formulario aparece vacío. Para entrar sin escanear el código se usa
`consultar.html?radicado`, sin número. Sin el parámetro, `consultar.html` abre la
consulta interna, que exige sesión.

Una respuesta registrada pero sin publicar se ve como «Tu solicitud está en
trámite». Al expirar la sesión de 15 minutos se vuelve al formulario, con el
radicado escrito y el PIN vacío. **Consultar otro radicado** vacía ambos campos.

La pantalla está en `src/paginas/PortalCiudadano.jsx` y sus estilos en
`css/pages/portal-ciudadano.css`. Comparte el paisaje con el inicio de sesión
mediante `PaisajeInstitucional`. El detalle está en la spec FE-101.

## Organización del código

- `index.html`, `consultar.html`, `login.html`, `registro_usuario.html` y `catalogos.html` son las entradas de Vite y conservan las direcciones que ya usa el proyecto.
- `src/main.jsx` inicia React; `src/Aplicacion.jsx` selecciona la pantalla correspondiente a la dirección abierta.
- `src/paginas/` contiene las pantallas: radicación, consulta, inicio de sesión, gestión de usuarios y gestión de catálogos.
- `src/componentes/Compartidos.jsx` reúne componentes que varias pantallas reutilizan, como la protección de sesión y la navegación.
- `src/servicios/api.js` centraliza las solicitudes autenticadas al backend; `src/servicios/comprobante.js` genera el recibo.
- `public/vendor/jspdf.umd.min.js` contiene la copia local de jsPDF, por lo que no se depende de un CDN.

### Carga perezosa de jsPDF

Radicación y Consulta no descargan jsPDF al abrir la página. El servicio de
comprobantes carga la copia UMD local mediante `src/servicios/cargar-jspdf.js`
solo cuando necesita generar un PDF, respetando la ruta base de Vite. En
Consulta ocurre al pulsar **Ver comprobante**; en Radicación se conserva la
generación automática después del guardado confirmado y el reintento manual.
Consultar una respuesta o sus PDF adjuntos no necesita esta librería.

Las solicitudes concurrentes comparten una carga y las siguientes generaciones
reutilizan el constructor. Un error de red, exportación inválida o espera de
más de 15 segundos informa un fallo y permite reintentar; no vuelve a radicar
un documento ya guardado. Este límite es de carga del recurso, no de las
pruebas. No se modifica el contenido, escudo, nombre ni paginación del PDF,
ni el generador legado.

La copia local pesa 441160 bytes (430,8 KiB sin comprimir): se difiere esa
descarga, no se elimina. La primera generación puede tardar más porque ahora
incluye cargar/evaluar la librería. Para verificarlo, usar el build con caché
desactivada en Network: cero solicitudes `jspdf.umd.min.js` al inicio, una al
primer comprobante y ninguna carga adicional en el segundo. Los bytes
transferidos dependen de compresión, caché y servidor.

Validación dirigida:

```powershell
npm run test:react -- tests\react\CargarJsPdf.test.jsx tests\react\Comprobante.test.jsx tests\react\Radicacion.test.jsx tests\react\ConsultaRadicados.test.jsx
npm run test:legacy
npm run build
```
- `css/style.css` conserva los estilos existentes y los complementa para los componentes de React.

## Diagrama de flujo

Consulta el [diagrama actual de navegación, sesión y operaciones](./docs/diagrama-flujo.md). Describe los flujos implementados en el frontend React y su comunicación con el backend independiente.

Los nombres de carpetas, pantallas, componentes y funciones propios de la interfaz están en español. Algunas claves se conservan intencionalmente: nombres de campos, rutas y respuestas como `usuario_recibe`, `/api/radicados` y `message` forman parte de la comunicación con el backend o el navegador. Cambiarlas unilateralmente puede romper el contrato entre frontend y servidor.

## Sesión y permisos

El inicio de sesión guarda el token en `sessionStorage`. Las pantallas protegidas confirman la sesión con `/api/auth/me`. La interfaz organiza la navegación según el rol, y el backend mantiene la autoridad para validar permisos.

Al crear o cambiar una contraseña, la gestion valida antes de enviar la misma
politica del backend: minimo 10 caracteres (puntos de codigo Unicode), una
mayuscula, una minuscula, un digito del 0 al 9 y un simbolo que no sea espacio;
maximo 72 bytes UTF-8 y sin caracter nulo. No equivale a 72 caracteres cuando
hay acentos u otros caracteres multibyte. En edicion, dejar la clave vacia la
conserva. El login no aplica esta complejidad retroactivamente a claves antiguas.
La validacion del navegador es una ayuda; el servidor sigue validando siempre.

Para `ventanilla` y `administrador`, el responsable se muestra en un campo de
solo lectura con el nombre de la sesión autenticada, sin cargar ni seleccionar
otro funcionario. El backend registra `req.usuario.nombre`, no un valor enviado
por el formulario. El comprobante conserva el responsable confirmado por el servidor.

La pantalla `registro_usuario.html` es la gestión de usuarios, disponible solo para administradores. Consume `GET/POST /api/usuarios`, `GET/PUT /api/usuarios/:id`, `PATCH /api/usuarios/:id/estado` y `GET /api/dependencias` mediante el servicio centralizado, que adjunta el token guardado en `sessionStorage`. Las cuentas se activan o inactivan (no se eliminan físicamente). Al editar la propia cuenta, el administrador cierra la sesión local porque el backend revoca sus sesiones. El backend debe tener aplicada la migración `006_usuarios_activos.sql` antes de usar estas funciones.

La gestión presenta un encabezado y dos tarjetas independientes: el formulario
arriba y el listado de usuarios debajo. En pantallas amplias, nombre/correo y
rol/dependencia comparten fila; contraseña y su política ocupan el ancho completo.
En móvil, los campos se apilan y se conserva la tabla adaptable. No se modifican
permisos, validaciones ni contratos del backend.

En la segunda etapa, el listado distingue **Activo** e **Inactivo** mediante
badges con texto y colores contrastados, y presenta los roles como Administrador,
Ventanilla Única y Funcionario de dependencia sin cambiar sus valores internos.
Las acciones siguen siendo **Editar**, **Activar** e **Inactivar**, con la
confirmación existente y el bloqueo de auto-inactivación del administrador.
Se conservan Actualizar lista, los estados de carga/vacío/error y las seis
columnas adaptables a móvil; no se agregan filtros ni paginación.

La edición se abre en un **drawer lateral derecho** basado en un diálogo modal
nativo. Conserva el borrador de registro, muestra carga y errores dentro del panel
y utiliza identificadores de campos distintos de los del alta. Se cierra con
**Cerrar edición**, **Cancelar edición** o Escape; el fondo no lo cierra.
El foco permanece dentro del diálogo y vuelve a Editar al cerrar, o a Actualizar
lista si la cuenta desapareció. Mientras se guarda, los campos y cierres se
bloquean y no se permiten envíos repetidos. Un fallo conserva los datos para
corregir o reintentar; el éxito actualiza la lista y muestra la confirmación fuera
del panel. Si falla esa actualización, se muestra el error en lugar de afirmar
que la lista está actualizada. La contraseña vacía no se envía en edición y
editar la propia cuenta mantiene el cierre de sesión existente.
El drawer se adapta al móvil y respeta la preferencia de movimiento reducido.

La pantalla `catalogos.html` permite a administradores crear, editar e inactivar/reactivar dependencias y tipos de trámite. Usa los endpoints de `/api/dependencias` y `/api/tipos-tramite`; al crear un tipo que requiere respuesta envía también los datos de su término legal inicial. La edición del tipo permite modificar sus datos y la regla de respuesta para futuras radicaciones; no modifica términos ya aplicados. Los cambios de plazo se registran como nuevas versiones con `POST /api/terminos-legales` y `tipo_tramite_id`, para conservar el historial.

### Configurar plazos y disponibilidad en radicación

En **Gestión de catálogos → Tipos de trámite**, el administrador utiliza
**Configurar plazo** cuando el trámite no tiene un término vigente o **Actualizar
plazo** cuando ya lo tiene. Ambas acciones reutilizan el formulario de términos:

- Número de días positivo, tipo **hábiles** o **calendario** y fundamento legal.
- Vigencia desde hoy o una fecha posterior; dejarla vacía equivale a hoy.
- Los días hábiles excluyen sábados, domingos y festivos colombianos; los días
  calendario cuentan todos los días.

Revisar el historial antes de guardar: puede haber versiones vencidas o futuras.
Un plazo con vigencia futura no habilita el trámite antes de esa fecha. Los nuevos
términos no reescriben los plazos guardados en radicados anteriores.

El formulario de radicación ofrece los trámites activos con término vigente y los
que no requieren respuesta. Los que requieren respuesta y no tienen término vigente
quedan fuera del selector, con un aviso que indica cuántos están pendientes de
configuración. Esto no significa que estén inactivos ni que haya fallado la carga.
Los catálogos se consultan automáticamente al abrir el formulario. Después de
configurar un plazo, vuelve a abrir o recarga la página de radicación para consultar
la disponibilidad; si la selección dejó de ser válida, se limpia. Un catálogo vacío
y un error de carga se informan por separado.

Informativo sigue disponible sin exigir plazo cuando su regla es «No requiere
respuesta», aunque conserve un término histórico en el catálogo. No se asignan
plazos por defecto ni se certifican jurídicamente los valores existentes:
el administrador debe configurarlos con el fundamento validado por el responsable
competente.

## Detalle e historial de actuaciones

El detalle organiza asunto, resumen, remitente, trámite, documentos e historial.
La dependencia responsable **actual** del resumen no se atribuye a los eventos
anteriores; los destinos globales conservan su seguimiento por dependencia.
El diálogo tiene nombre accesible, foco inicial en el título y retorno al botón
del radicado al cerrarlo, también con Escape.

**Registrado por** identifica la cuenta que realizó o confirmó la operación.
La oficina se explica **en cada evento**: destinataria al radicar, atendida al
responder, origen de la solicitud en traslados u origen que abrió una respuesta
interna. No identifica necesariamente la oficina del usuario. Si falta ese dato,
no se hereda de otro evento ni se reconstruye desde el catálogo actual.

Los registros consecutivos del mismo usuario y minuto se agrupan visualmente,
conservando cada evento y su hora. No significa simultaneidad exacta ni acciones
manuales independientes: una radicación genera también registros automáticos,
como la regla de respuesta. Los identificadores de usuario distintos no se unen
por tener el mismo nombre. Para externos, guardar una respuesta no acredita su
envío o entrega; esta advertencia no exige evidencias físicas para internos.

El orden es el de registro dentro del conjunto cargado; **Cargar eventos
anteriores** conserva la paginación. Las fechas UTC se muestran en Bogotá y las
históricas sin zona confirmada mantienen esa advertencia. No se modifican los
datos históricos, los permisos ni la base de datos.

## Confirmación al guardar una respuesta

Al pulsar **Enviar respuesta**, el modal bloquea el doble envío y el cierre
mientras espera la confirmación del servidor. Si el guardado falla, conserva
texto, plantilla y PDF seleccionados y muestra el error.

Tras confirmar el guardado, el modal permanece abierto en modo consulta con
**Respuesta guardada correctamente** y carga la respuesta y sus PDF autenticados.
Para externos, esa confirmación no acredita envío ni entrega al destinatario.
La tabla se actualiza sin exigir cerrar el modal.

Si falla la consulta posterior o la descarga de un PDF, se conserva la confirmación
del guardado y se permite **Reintentar consulta de respuesta**: repite solamente
la lectura, nunca el envío. No se muestran adjuntos ausentes como si no existieran.
Al cerrar o perder acceso se descartan resultados tardíos y se liberan los enlaces
temporales. Abrir después desde **Ver respuesta** no repite la confirmación de
guardado. No se cambian permisos ni el circuito interno o externo.

Publicar o retirar en el portal tampoco muestra esa confirmación: tiene su propio
aviso dentro de **Portal ciudadano**, que se descarta al cerrar o abrir otro
radicado. Si falla la lectura posterior, el modal sigue abierto y permite reintentar.

### Consulta de la respuesta

Desde 900 px el modal muestra contenido, documentos y entrega a la izquierda, y una
ficha fija a la derecha con el estado, el portal y los datos de la respuesta. Con
menos ancho queda en una columna: contenido, ficha, documentos y entrega. El diseño
es igual para todos los roles; **Portal ciudadano** solo aparece en externos para
Ventanilla y Administrador. Ofrece una acción según el estado: **Publicar respuesta
en portal** o **Retirar del portal**, que pide confirmación. Con acuse ciudadano no
hay acción y se explica el motivo. Ver `specs/102-redisenio-respuesta-institucional.md`.

## Respuestas internas digitales

Para internos individuales, responde únicamente la dependencia responsable.
Ventanilla y administrador consultan respuesta/trazabilidad; no responden ni
marcan apertura por el origen. La excepción administrativa para responder
externos permanece. Globales e informativos mantienen su comportamiento.

En Consulta, cada funcionario dispone de **Respuestas internas recibidas**
para su dependencia de origen, con filtros, contadores y páginas de 25.
Al guardar una respuesta queda disponible en esta bandeja; entrar/actualizar
consulta los cambios, sin correo, push ni actualización en tiempo real.
El origen solo accede a respuesta y PDF autenticados, no a la gestión del expediente.
No se exigen constancias físicas ni el formulario externo de envío/entrega.

Mostrar correctamente la respuesta y sus PDF registra automáticamente la
primera apertura en el servidor. Listar, precargar, consultar trazabilidad desde
Ventanilla/destino y descargar un archivo no marcan lectura. Una consulta desde
el origen que también es destino sí registra apertura al mostrar la respuesta.
La primera apertura conserva actor/hora en reintentos; si falla se muestra error
y botón de reintento sin ocultar el contenido ni fingir un acuse confirmado.
La hora se muestra en Bogotá. Las respuestas históricas no inventan lecturas
ni disponibilidad anterior; la apertura técnica no acredita comprensión legal.
Se descartan respuestas tardías al cerrar y se liberan los enlaces blob.

El modal de respuesta institucional y el detalle de la bandeja identifican
**Respuesta dirigida a** con la dependencia de origen, distinta de la oficina
que respondió. Comparten dos hitos: **Respuesta disponible**, con fecha de
disponibilidad en Bogotá, y **Primera apertura pendiente/registrada**, con fecha
y funcionario cuando está confirmada. La bandeja muestra tarjetas con radicado,
receptor de origen, oficina que respondió, estado y fechas resumidas de
disponibilidad/primera apertura en Bogotá; listar no marca apertura. Un nombre
de origen ausente se indica como **Dependencia de origen no
registrada**, sin sustituirlo por la oficina responsable de responder. Las
fechas ausentes e históricas se aclaran sin inventar disponibilidad anterior.
Los indicadores siempre incluyen texto y los hitos se apilan en pantallas
pequeñas. Esto no agrega correo ni actualización automática, ni cambia quién
puede registrar apertura. La apertura no acredita comprensión ni notificación
legal.

El encabezado y los controles siguen el estilo compacto de Traslados, con
botones adaptables y foco visible. La bandeja inicia contraída, con filtro
**Todas**, y no hace consultas hasta abrirla. Total/Sin apertura/Con apertura
resumen toda la bandeja de la dependencia, no la página visible; el total del
filtro se indica aparte. El vacío distingue filtros y permite **Ver todas las
respuestas internas** cuando corresponde, sin paginación vacía. La carga y los
errores se muestran explícitamente, no como ausencia de respuestas.

**Abrir respuesta** conserva la vista dentro de la bandeja, agrupando contenido
con sus saltos de línea, adjuntos PDF y los dos hitos completos. Los adjuntos
muestran nombre/tamaño y abren en otra pestaña; si no existen, se informa.
Un fallo de carga permite **Reintentar carga de respuesta** sin registrar
apertura antes de cargar correctamente el contenido y todos sus PDF.
Cerrar durante la carga descarta resultados tardíos y libera URLs temporales.
El foco pasa al radicado abierto; al cerrar vuelve a la tarjeta o a Actualizar
bandeja interna si la lista reemplazó el botón original.

Las fechas históricas siguen identificándose como disponibilidad anterior
desconocida; una primera apertura ausente no significa respuesta no disponible.
Los estilos nuevos están acotados a la bandeja, sin rediseñar el modal
institucional, Traslados ni seguimiento de entrega. La validación histórica de
esta fase incluyó 28 pruebas dirigidas, regresiones de
Consulta/Traslados/SeguimientoEntrega, build y 39 escenarios en Edge aislado a
320/390/1440 px, además de apertura por teclado. La suite visual vigente se
documenta en la sección de pruebas al final de este README.
No requiere cambios de backend o migraciones.

Requiere **027 aplicada y verificada en desarrollo**, con respaldo restaurado y
ensayo local previo. Se incorporaron cuatro respuestas históricas sin inventar
lecturas. Reiniciar el backend y recargar el frontend para usar el circuito.
En otras bases sin 027 se informa no activado y no se permiten nuevas respuestas
internas individuales; los externos y la consulta histórica conservan su circuito.

## Envío y entrega manual de respuestas

En Consulta → **Ver respuesta**, las respuestas externas individuales incluyen
**Ver seguimiento de entrega**, con carga diferida, historial de 25 y evidencias.
El panel destaca el estado y muestra acciones compactas. **Registrar envío/entrega**
abre una vista dedicada dentro del mismo modal: oculta temporalmente respuesta
e historial, sin abrir otro modal. Organiza datos, fecha, documentos y constancia
en secciones, con dos columnas y una en móvil; las acciones permanecen en el pie
y solo el contenido se desplaza. **Volver al historial** conserva el borrador y los PDF seleccionados
mientras el componente siga montado; la lista permite quitar esos archivos.
El formulario coloca el foco en Canal al abrir y vuelve al resumen tras confirmar.
El historial usa tarjetas y solo muestra paginación si hay más de una página.
Un registro anulado muestra quién lo anuló, el motivo y la fecha; **Ver datos del
registro** despliega el resto y sus PDF. Los eventos del portal forman una línea de
tiempo: solo se agrupan los accesos ciudadanos seguidos, con cada fecha desplegable.
Solo Ventanilla/administrador registran o anulan; funcionarios con acceso actual
consultan. Internos, globales y documentos sin respuesta no muestran el módulo.
Requiere backend con **025** activada; **aplicada y verificada en desarrollo**
con respaldo restaurado y ensayo local previo. Reiniciar el backend para cargar
el código del módulo. Otras bases sin 025 muestran el error 503, sin impedir
ver la respuesta. El nuevo formulario requiere además **026, aplicada y verificada
en desarrollo** con respaldo restaurado y ensayo local previo. En otras bases
sin 026 se muestra el aviso y no permite registrar nuevos envíos; el historial,
descargas y anulaciones siguen funcionando. El registro con fecha real requiere
también **029, aplicada y verificada en desarrollo local**, con respaldo SQL
y adjuntos verificados, restauración y ensayo aislado; los históricos permanecen
intactos. El usuario reinicia manualmente el backend después de la aplicación.
Sin 029 se explica el requisito y no se permiten nuevos registros, manteniendo
historial, descargas y anulaciones. Cada base requiere autorización y
respaldo verificado independientes antes de aplicar migraciones.

Se registra correo manual, presencial o mensajería, con destinatario/destino
confirmados y resultado. La fecha real de actuación es editable, obligatoria y
no futura, en hora de Bogotá. Si precede al registro institucional de la respuesta,
exige justificación de 10 a 2000 caracteres. La fecha de registro en el sistema
se genera en el servidor al confirmar; ambas se muestran por separado.
Reintentar la misma operación confirmada no crea duplicados y conserva ambas
fechas originales. El historial y último resultado
siguen la fecha real, con desempate ID y prioridad de acreditación vigente.
Los históricos mantienen sus fechas y significado original, sin reconstrucción.
Los PDF institucionales aparecen preseleccionados en
una lista con casillas junto al selector de nuevas evidencias (el navegador no
permite rellenar su input de archivos con rutas del servidor).
**Recargar lista de PDF** conserva marcados y desmarcados si ID y SHA256 no
cambiaron; los nuevos o modificados quedan sin marcar, se retiran los ausentes
y se informa la diferencia. No cambia los PDF originales ni borra el borrador.
Se admiten hasta 5 PDF de respuesta y 5 evidencias nuevas de 10 MB sin contraseña;
los originales se conservan y se guarda una copia independiente por envío.
Acreditar requiere evidencia adicional de recepción; en envío o intento fallido
las evidencias adicionales son opcionales. Se validan cantidad, extensión y
tamaño al seleccionar; una selección inválida conserva la anterior y bloquea
su envío hasta corregir o quitar los archivos. Adjuntar de nuevo el mismo
oficio no sirve como único soporte. La comparación detecta igualdad de bytes,
no certifica validez jurídica del documento.
Intento fallido exige
observaciones. Una acreditación vigente bloquea nuevas actuaciones; anular con
motivo conserva tarjeta y PDFs y permite corregir mediante otro registro.
La fecha legada se rotula **Fecha de registro de respuesta**, no entrega.
No se envían correos ni se determina notificación legal o cierre documental.

Durante el envío se bloquean doble clic, edición y cierre del modal. Si el
resultado es incierto, se conserva FormData/UUID/PDF para reintento exacto;
también se bloquean volver al historial y cambiar de operación hasta resolverlo.
al cerrar/recargar, consultar historial antes de registrar de nuevo.
Las descargas usan el servicio autenticado, descartan resultados tardíos y
liberan URLs blob al cerrar la vista. Se reutilizan los estilos adaptativos del
modal y sus formularios, sin modificar globalmente otros diálogos.

## Traslados mediados por Ventanilla

### Avisos informativos de reiteracion y devolucion

Se mantienen los traslados sin limite acumulado y una sola solicitud pendiente
por radicado. Al abrir Solicitar traslado o Resolver traslado se consulta
`GET /api/radicados/:numero_radicado/traslados/resumen`, con autorizacion de lectura
del expediente. No se consulta por cada tarjeta ni desde los comprobantes
historicos de oficinas que ya perdieron acceso.

- Con dos o mas aprobaciones previas, se advierte que la aprobacion propuesta
  seria la tercera o posterior. Solo cuentan movimientos aprobados, no
  solicitudes rechazadas, pendientes o canceladas.
- Se advierte si el destino seleccionado ya tuvo el radicado, incluida su
  primera dependencia asignada cuando existe evidencia. Los IDs proceden de
  movimientos aprobados, asignacion inicial registrada, primer origen conocido
  y destino actual; no se confunden con la dependencia que remitio la comunicacion
  ni se infieren visitas historicas a partir de nombres.
- Los avisos se recalculan si cambia el destino aprobado; se ocultan al elegir
  Rechazar. No agregan bloqueos, confirmaciones, requisitos de motivo ni topes.
- En el detalle se muestra el total de aprobados registrados, independiente
  de los eventos visibles o cargados en la linea de tiempo.

La carga, los errores y el reintento se muestran expresamente. Si falla el
resumen, no se presenta cero ni se afirma ausencia de riesgo; se permite continuar
con las validaciones existentes. Las respuestas tardias se descartan al cerrar
o cambiar expediente. Al reabrir se consultan antecedentes nuevamente y las
decisiones conservan su refresco de bandeja/detalle.
La informacion refleja los antecedentes registrados al consultar: no certifica
un recorrido anterior sin evidencia ni reemplaza validaciones transaccionales.
El aviso recuerda que el plazo no se suspende ni reinicia.
Estilos locales `traslados-seguimiento` y `traslados-aviso`, con texto y estado
accesible, no solo color. Backend y frontend deben actualizarse juntos.
No requiere migracion adicional ni cambios de datos reales.
La validación histórica de esta fase incluyó 138 pruebas React entre
ResumenTraslados, Traslados y
ConsultaRadicados, build de produccion y Edge aislado con fixtures a
390/768/1440 px. Avisos sin desbordamiento horizontal, contraste 8.74:1,
cambio de destino y rechazo comprobados; ningun POST real en la validacion visual.

### Flujo y bandeja

Requiere backend con la migracion **023** aplicada antes de iniciar esta version.
Desde Consulta, el funcionario puede **Solicitar traslado** solo para radicados
individuales abiertos. Indica motivo y dependencia activa sugerida; no cambia
directamente el destino. Mientras se revisa, su dependencia sigue responsable,
puede responder o registrar Enterado si corresponde y el plazo continua.

Si el listado indica `traslado_pendiente`, el selector de estado del funcionario
queda deshabilitado y muestra **Traslado pendiente de decisión**. **Solicitar
traslado** no se ofrece hasta que se resuelva la solicitud. Responder sigue
disponible. Un informativo pasa a **Enterado** cuando el funcionario abre
correctamente su documento adjunto; ese cierre cancela la solicitud pendiente. Al confirmar una
solicitud o actualizar su decision se recarga el listado: un rechazo libera
el selector y una aprobacion respeta la nueva dependencia responsable.
Si otra sesion creo la solicitud, el HTTP 409 revierte el cambio optimista,
muestra el error y recarga Consulta. Administrador conserva sus permisos y
Ventanilla sigue sin editar estados; no cambia plazos ni estados ya guardados.

Al confirmar la solicitud, el aviso indica «Solicitud de traslado confirmada
para [radicado]. Consulta Traslados para ver su estado.», usando el número
devuelto por el servidor. La dependencia consulta su seguimiento desde la
pestaña **Traslados**, sin cambiar de pestaña automáticamente.

Los selectores de solicitud y aprobacion usan `/api/traslados/dependencias`,
independiente del catalogo limitado de alertas. Ofrecen todas las dependencias
activas excepto el origen actual (por ejemplo, SEDAM si esta activa). Muestran
carga, error con reintento o ausencia de destinos disponibles, sin permitir
enviar una solicitud o aprobacion sin destino valido. Un fallo del catalogo no
impide rechazar una solicitud con justificacion. El catalogo se consulta al
abrir el modal o la bandeja central y no concede acceso a expedientes ajenos.

**Mis solicitudes de traslado** conserva comprobantes de la dependencia de
origen aunque el expediente deje de aparecer. **Gestionar traslados**, para
Ventanilla/administrador, abre la bandeja paginada de 25 con filtro, contador
de pendientes y decision justificada. Al aprobar se confirma el destino; al
rechazar A conserva la asignacion. El control central debe explicar tambien
cualquier cambio frente al destino sugerido. Una finalizacion previa cancela
automaticamente la solicitud pendiente.

El panel mantiene el titulo por rol visible aun contraido y consulta solo al
abrirlo. El filtro inicial sigue siendo Pendiente de Ventanilla. Los indicadores
distinguen pendientes de la bandeja (del origen para funcionarios) y solicitudes
del filtro completo, no solo las de la pagina actual. Un estado vacio muestra
una explicacion segun filtro y permite Ver todos los estados, sin paginacion
vacia; los errores y la carga nunca se presentan como ausencia de solicitudes.

Cada tarjeta resume radicado, estado textual, origen, destino sugerido o aprobado
y vencimiento conservado. **Ver motivos y trazabilidad** despliega todos los
detalles, incluidos solicitante, decisor, motivos y fechas en Bogota. Los datos
ausentes se identifican sin inventar actores o fechas. El destino sugerido no
significa que esa oficina ya sea responsable. Las etiquetas combinan texto y
color, con controles de teclado y un diseno apilado para movil.

**Resolver traslado** abre el formulario solo en pendientes de Ventanilla o
administrador; no envia ninguna decision al abrirlo. El foco pasa al formulario
y vuelve al boton al cerrarlo. Cerrar decision esta bloqueado durante un envio
y ante confirmacion incierta. En este ultimo caso tambien se bloquean ocultar,
cambiar filtro, paginar y otras decisiones: permanece disponible Reintentar
decision o Actualizar traslados para consultar el resultado. Actualizar puede
descartar el formulario incierto, por lo que debe comprobarse el estado antes
de decidir de nuevo. Ninguna de estas consultas envia otro POST por si sola.

**Solicitar traslado** muestra primero el asunto, la dependencia actual y la fecha
límite con su semáforo. Los antecedentes aparecen junto al destino y solo se
resaltan si hay una advertencia. El motivo tiene ayuda y contador. Con resultado
incierto, el botón secundario dice **Cerrar** en lugar de **Cancelar**, porque la
solicitud pudo haberse guardado. En **Resolver solicitud** la ayuda de la
justificación cambia según se apruebe o rechace.

Los estilos del redisenio estan acotados al panel: no cambian los paneles de
recepcion interna o seguimiento de entrega que comparten `traslados-datos`.
La validación histórica de esta fase incluyó 29 casos en
`tests\react\Traslados.test.jsx`, regresiones de Consulta,
RespuestasInternas y SeguimientoEntrega, build y navegador Edge aislado con
fixtures a 320/390/1440 px. No requiere migraciones ni cambios de backend.

Se mantienen numero, fechas, documentos, estado operativo y vencimiento.
No aplica a globales ni radicados finalizados. El origen pierde acceso al
expediente tras aprobar; el comprobante no incluye PDFs ni respuestas posteriores.
No confundir con la plantilla de respuesta "Traslado por competencia".

Los envios bloquean doble clic y controles durante confirmacion. Ante resultado
incierto se conserva el intento y se bloquea su edicion para repetir exactamente
los datos. La clave vive solo mientras sigue abierto el formulario: si se
recarga o cierra, consultar la bandeja antes de iniciar otra solicitud. Los errores se muestran,
sin anunciar exito antes de confirmarlo. No hay correo ni notificaciones push.
Las vistas temporales se limpian al recibir un rechazo de acceso 403/404;
no se pueden revocar copias ya descargadas en otro dispositivo.

## Interfaz adaptable

Las cinco pantallas (login, radicacion, consulta, usuarios y catalogos) ajustan
formularios, filtros y acciones al espacio disponible. Hasta 767px, la
navegacion usa **Abrir/Cerrar menu**, con estado accesible; Escape lo cierra y
devuelve el foco al boton. Los enlaces siguen respetando el rol de la sesion.

En movil, los listados de radicados, usuarios, dependencias, tramites e
historial de terminos se presentan como tarjetas con todos sus campos
etiquetados. Cada registro mantiene una sola estructura y sus acciones
originales. Desde 768px se conservan las tablas; cuando no caben, su contenedor
permite desplazamiento horizontal y acceso por teclado, sin ensanchar la pagina.
Los modales conservan desplazamiento interno y acciones alcanzables.

La validación histórica se realizó con datos ficticios en Edge aislado y anchos
de 320, 360, 440, 768, 1024, 1366 y 1920px, incluyendo poca altura y nombres PDF
largos. Es emulacion de navegador, no una certificacion en dispositivos fisicos.
Estos ajustes no modifican permisos, operaciones del backend ni MySQL.

## Reintentos de radicación

El backend debe tener aplicada la migración 022. Cada envío lleva una clave
`Idempotency-Key`; ante pérdida de conexión, confirmación ilegible, 5xx o 409,
la pantalla conserva el formulario y los PDFs originales, bloquea su edición
y ofrece **Reintentar confirmación** con la misma clave y contenido.
Un rechazo definitivo 4xx (excepto 409) permite corregir y hacer otro intento.
El guardado confirmado limpia el intento; si falla el comprobante, reintentar
su descarga no vuelve a radicar.

Esta recuperación existe **solo mientras permanece abierta la misma pantalla**.
No recargues, cierres ni abandones la radicación con confirmación pendiente.
Si ya lo hiciste, busca primero el expediente en Consulta antes de radicarlo
de nuevo: no se conserva el intento en almacenamiento del navegador.
La idempotencia se aplica a crear radicados, no a respuestas o traslados.

## Adjuntos de respuesta institucional

Ver respuesta y Responder comparten el encabezado azul institucional, el numero
de radicado en una segunda linea, las tarjetas y el estilo de adjuntos.
Enviar respuesta se distingue como accion principal; Cerrar/Cancelar son
secundarias. Los campos muestran foco visible y estados deshabilitados.
El cuerpo tiene desplazamiento interno y mantiene encabezado y acciones
fuera de ese desplazamiento. En movil los datos se apilan y los nombres PDF
largos se ajustan sin ensanchar el dialogo.

Desde 900 px, Responder muestra redacción y adjuntos a la izquierda y, a la derecha,
la ficha del radicado con su fecha límite y semáforo. Con menos ancho queda en una
columna. Ver `specs/103-redisenio-formulario-respuesta-y-plantillas.md`.

### Plantillas y borrador

Hay cuatro plantillas fijas en `src/servicios/plantillas-respuesta.js`: **Respuesta
general**, **Entrega de información**, **Información no disponible** y **Solicitud no
procedente**. Incluyen saludo, referencia al radicado y cierre con quien responde y su
dependencia. El texto se puede editar antes de enviarlo y las plantillas no citan normas.

Si el texto fue modificado, cambiar de plantilla pregunta antes de reemplazarlo. Los
espacios entre corchetes de las plantillas bloquean **Enviar respuesta** hasta
completarlos: **Ir al espacio**, o pulsar el botón bloqueado, lleva al que falta. **Cancelar**, la X y Escape piden confirmación
cuando hay texto propio o PDF.

El modal admite de 1 a 5 PDFs de hasta 10 MB (10.485.760 bytes) cada uno.
Una selección inválida muestra una alerta fuera del cuerpo desplazable y
conserva los adjuntos válidos anteriores, el contenido y la plantilla. La lista
de archivos seleccionados indica qué documentos se enviarán aunque el selector
nativo quede vacío tras el rechazo. Una selección válida nueva reemplaza la
anterior. Desde FE-104 se exige al menos un PDF: sin él, **Enviar respuesta** queda
bloqueado y lleva a los adjuntos; el servidor también lo rechaza (FEAT-116).

### Respuesta excepcional del Administrador

El Administrador puede responder externos y globales que requieren respuesta en nombre de
la dependencia responsable; los internos individuales, no. Solo para ese rol, el
formulario pide **Motivo de la excepción** (10 a 2.000 caracteres), que se envía como
`motivo_excepcion` y queda en la trazabilidad, no en la respuesta. Las plantillas firman
«Administrador, en nombre de» la dependencia. Ver
`specs/105-respuesta-excepcional-administrador.md` y FEAT-117.

Mientras se envía la respuesta, se bloquean los campos, el cierre, Cancelar y
Escape, y no se permite un segundo envío simultáneo. Si falla, se conservan el
contenido, la plantilla y los PDFs para corregir o reintentar; si se confirma,
se actualiza la asignación correspondiente y el modal queda abierto en consulta.

En Consulta, cerrar o cambiar un detalle o respuesta invalida sus lecturas
pendientes: una solicitud tardía no puede reabrir el modal ni mostrar documentos
de otra selección. Las URLs temporales de los PDFs se liberan al descartarlos,
cerrar, reemplazar la vista o salir de la página.

## Fecha de radicacion

Tabla, detalle, contador y filtro de hoy y comprobante de Consulta usan
`fecha_hora_recepcion` en `America/Bogota`. Un DATETIME sin zona se interpreta
como hora de Bogotá; una fecha con `Z` u offset conserva su instante.
`fecha_creacion` solo se usa como respaldo histórico cuando falta la recepción.
Si la recepción existe pero es inválida, se muestra **Fecha no válida**, no
cuenta como registro de hoy y no se genera un comprobante con otra fecha.
La ausencia de ambas fechas se muestra como **Fecha no disponible**.

El comprobante inicial conserva la fecha legible que confirma el servidor;
Consulta usa la misma zona y formato. No se cambian registros existentes,
plazos legales, semáforos ni fechas de respuesta o enterado.

## Consulta paginada y alertas

Consulta carga hasta 25 filas por pagina y envia los filtros al backend.
La busqueda se aplica al presionar **Buscar** o Enter (maximo 150 caracteres).
Cambiar filtros vuelve a la primera pagina; los contadores Total, Por vencer,
Vencidos y Registrados hoy provienen del conjunto autorizado completo, no de la pagina.
El total filtrado se muestra por separado. Los globales mantienen una fila por
asignacion autorizada. Consultas tardias no sustituyen filtros mas recientes.

Alertas tiene paginacion independiente por dependencia. Sus grupos muestran
solo la pagina actual, mientras el mensaje informa el total real. Cambiar de
dependencia descarta respuestas pendientes de la oficina anterior. Una respuesta
o cambio de estado exitoso recarga Consulta y las alertas seleccionadas; errores
de carga se muestran explicitamente y Consulta permite reintentar.

El panel **Alertas por dependencia** conserva el selector restringido y
preseleccionado del funcionario; Ventanilla y administrador eligen entre sus
dependencias permitidas. Sin seleccion muestra orientacion, sin grupos ni
paginacion vacios. Una consulta valida sin alertas muestra un aviso unico;
errores de catalogo/consulta se distinguen de carga y ausencia de resultados.
Actualizar vuelve a consultar, sin acciones nuevas ni notificaciones.

Los grupos **Proximos a vencer** y **Vencidos** usan tarjetas con radicado,
remitente, etiqueta textual de urgencia y fecha limite actual recibida de la API.
Una fecha ausente se indica como No registrada, sin calcular ni alterar plazos.
Los conteos de grupo estan etiquetados **en esta pagina**; el total real y
cantidad mostrada se informan aparte. Un grupo sin filas no significa que no
existan alertas de ese tipo en otras paginas. La paginacion independiente se
muestra solo con una consulta valida de varias paginas.
Los estilos estan acotados al panel, con columnas en escritorio, apilado en
movil y foco visible, sin cambiar la paginacion de radicados ni paneles vecinos.
Las tarjetas no conceden acceso a expedientes ni incorporan acciones de gestion.
Se verifican seleccion inicial, vacio/error/carga, fechas ausentes, grupos,
conteos, paginacion y descarte de respuestas tardias, incluida seleccion vacia.
La validación histórica de esta fase usó Edge aislado: 45 escenarios a
320/390/1440 px con tres roles y datos ficticios, sin escrituras; navegación por
teclado comprobada.

Reinicia el backend actualizado antes de usar esta interfaz: necesita los campos
de paginacion y resumen nuevos de `/api/radicados` y `/api/alertas`. No requiere
migracion ni envio automatico al ciudadano.

## Trazabilidad del expediente

El modal de detalle consulta `GET /api/radicados/:numero_radicado/historial` y
muestra una línea de tiempo paginada de eventos de negocio. La API aplica los
permisos existentes del radicado; el Timeline no muestra direcciones IP ni UUID
de sesión. Las filas históricas anteriores a la migración 021 aparecen como
eventos heredados y conservan su hora sin asumir que sea hora Bogotá. Los
eventos nuevos se presentan en `America/Bogota`.

El detalle inicia con el asunto. Una ficha reúne la fecha límite con el semáforo del
servidor, el resumen (estado, requisito de respuesta, fecha de radicación y tiempo de
respuesta), Remitente y Trámite. Después van Documentos adjuntos y el historial.
Desde 900 px la ficha ocupa una columna a la derecha que permanece a la vista; en
pantallas menores todo queda en una columna. El semáforo se omite si el radicado no
requiere respuesta o el registro no lo trae. Consulta la spec
[FE-098](specs/098-redisenio-detalle-radicado.md).

Cada evento muestra acción, fecha y hora, descripción, actor y dependencia. Los
cambios de estado y ampliaciones muestran sus valores anteriores y nuevos. Los
eventos consecutivos del mismo actor identificado ocurridos en el mismo minuto se
agrupan en una sola tarjeta (por ejemplo, los registrados al crear el radicado);
la agrupación es solo visual: cada evento sigue listado y no se modifica la base.
La lista conserva el orden cronológico de los eventos cargados y permite
solicitar los anteriores.
El modal aprovecha su ancho disponible y mantiene el encabezado y cierre visibles
mientras se desplaza el contenido, también en pantallas estrechas.

El modal de respuesta usa el mismo ancho y estilo. En modo consulta muestra un
resumen (responsable, dependencia, fecha de envío y plantilla como etiqueta), el
contenido de la respuesta y los PDF adjuntos con su tamaño. En modo redacción
resume el radicado a responder (asunto, remitente, tipo, dependencia y fecha límite)
y separa las secciones Redacción, con contador de caracteres, y Adjuntos de la respuesta.

Aplica `021_audit_log_radicados.sql` después de la migración 020 antes de
esperar que el nuevo registro de eventos funcione en el backend.

## Confirmacion de radicacion y comprobante

Cuando el servidor confirma el registro, la pantalla muestra el numero guardado
y reinicia el formulario aunque falle la generacion o el inicio de descarga del
PDF. El error del comprobante se muestra por separado y permite usar
**Reintentar comprobante** sin enviar otra solicitud de radicacion.

El numero confirmado se destaca en **Ultimo radicado guardado**, junto a la
caratula, con la accion **Descargar comprobante otra vez**. Esa accion tampoco
repite la radicacion y el PIN del portal no se muestra en pantalla. El aviso se
oculta mientras el siguiente envio esta en curso o sin confirmar. Al guardar se
limpian todos los campos, incluida la dependencia de destino.

El reintento usa los datos del ultimo comprobante guardados en memoria, no los
campos que se esten diligenciando para otro documento. Esos datos se pierden al
recargar o salir de la pagina; el comprobante tambien se puede obtener desde
Consultar radicados. Una descarga iniciada no confirma que el usuario haya
guardado el archivo en su equipo.

Esto no agrega idempotencia: si se pierde la respuesta de red despues de guardar
en el servidor, se debe comprobar el registro en Consulta antes de repetirlo.

## Código anterior
Los scripts de la interfaz anterior se conservan en `legacy/js/`; las páginas
actuales cargan los componentes de `src/`. Se mantiene el generador de recibos
legado y sus pruebas, separado del generador React.

## Validacion y pruebas

```powershell
npm run test:react
npm run test:legacy
npm run lint:css
npm run test:visual -- --list
npm run test:visual
npm run build
git diff --check
```

La configuración visual vigente usa Microsoft Edge mediante Playwright,
respuestas HTTP simuladas y Vite en `127.0.0.1:5173`. No inicia el backend, no
usa MariaDB ni depende de usuarios o datos persistentes. Hay 11 escenarios en
los viewports 320, 375, 440 y 1280 px: 44 ejecuciones en total.

`npm run test:visual` ejecuta un preflight que verifica Edge, el acceso al
loopback y que el puerto 5173 esté libre antes de levantar Vite. Si detecta
`EACCES`, `EPERM` o un puerto ocupado, termina sin matar procesos ni borrar
reportes y muestra cómo repetir la ejecución con acceso permitido a
`127.0.0.1`. El modo `--list` solo enumera pruebas y omite ese preflight.

`--list` solo descubre pruebas; no demuestra que se hayan ejecutado. Si la
suite no inicia, comprueba el puerto 5173, los procesos `node` y `msedge`, y
que `/login.html` responda. Clasifica como infraestructura únicamente errores
con evidencia como `EACCES`, `EPERM`, `fetch failed`, puerto ocupado, servicio
local no disponible o Edge no disponible. No desactives TLS.

Stylelint se ejecuta con `npm run lint:css` sobre `css/**/*.css`. Las capturas
y trazas visuales solo se conservan cuando una prueba falla. La revisión
humana de responsive, foco y ausencia de overflow sigue siendo necesaria para
marcar una spec como `completed`.

En las pruebas de Consulta, los helpers completan con `act` el render y los mocks
inmediatos antes de consultar sus resultados. Los escenarios de solicitudes
pendientes conservan sus promesas diferidas y las comprobaciones de cierre,
permisos, doble envío y limpieza de PDF.

La prueba de paginación conserva 53 registros y comprueba el debounce de búsqueda:
no hay consulta antes de 250 ms y al cumplirse ese plazo se vuelve a la primera
página. Solo esa fase usa reloj falso, restaurado en `finally`; las interacciones
de `userEvent` se ejecutan antes, con reloj real. No combinar ese reloj falso con
las esperas asíncronas de Testing Library: su drenaje de cola usa un temporizador
de cero ms y esta configuración Vitest no lo avanza automáticamente. El pegado
con `userEvent` sigue cubierto por las pruebas de filtros.

Las cuatro suites del comando dirigido conservaron los mismos 108 casos y
aprobaron dos ejecuciones completas consecutivas, sin aumentar timeouts ni
desactivar el aislamiento. Estos resultados no garantizan tiempos constantes
bajo cualquier carga del equipo ni sustituyen validar toda React cuando se
modifica el setup compartido.

`tests/react/` cubre formularios, sesion, catalogos, consulta, adjuntos y
comprobantes con React Testing Library y servicios simulados. Las pruebas
legadas cubren `legacy/js/`; no sustituyen las pruebas React. Ninguna de estas
suites constituye una prueba de extremo a extremo con el backend y MySQL reales.
Para comprobar estabilidad, ejecuta `npm run test:react` dos veces consecutivas:
ambas deben aprobar sin errores no controlados. Se conserva el aislamiento por
archivo y no se amplian los timeouts globales. Las pruebas usan consultas
acotadas al control o region y pegado para preparar textos; los casos que
comprueban escritura manual siguen simulando las teclas. Los dobles de alerta
y URLs de descarga conservan el objeto `window` y el constructor `URL`.

Vitest usa `pool: 'threads'` con un solo worker y aislamiento por archivo para
reducir la presion de procesos en el entorno local. No usar `vmThreads` como
sustituto directo: el doble de navegacion del login necesita poder sustituir
`window`, que no es configurable en ese entorno VM.

En seguimiento de entrega, esperar con `waitFor` el foco que establece React y
con `findBy*` la tarjeta anulada que llega al actualizar el historial. El mensaje
de confirmacion del POST no garantiza que ya haya terminado el GET posterior.
No sustituir estas comprobaciones por pausas fijas ni ampliar timeouts.

Para validar solo consulta, seguimiento de entrega y respuestas internas:

```powershell
npm run test:react -- tests\react\ConsultaRadicados.test.jsx tests\react\SeguimientoEntrega.test.jsx tests\react\RespuestasInternas.test.jsx
```

Estas tres suites incluyen 102 casos, con regresiones de receptor e hitos de
recepción interna. Acotan las consultas con `within` al
modal, fila o seccion y reutilizan controles cuando siguen montados, evitando
recalcular nombres accesibles de toda la pagina. No omiten las comprobaciones
de visibilidad, foco ni bloqueo de controles. Para mocks de respuesta inmediata,
`await act(...)` completa las actualizaciones antes de consultar el resultado;
las pruebas de solicitudes pendientes mantienen promesas diferidas y esperas
observables para comprobar cargas, carreras y respuestas tardias.

El helper `tests/react/helpers/estilos-dom.js` prepara los estilos reales de
jsdom en `beforeAll` solo en estas suites: evita que su inicializacion diferida
consuma el tiempo del primer caso. No sustituye `getComputedStyle` ni elimina
ese coste del tiempo total. Se mantienen los timeouts, el aislamiento, las
interacciones de `userEvent` y los archivos PDF reales de las pruebas de limites.
Al ajustar estos helpers, repetir el comando dirigido dos veces consecutivas;
ambas ejecuciones deben aprobar todos los casos sin omisiones ni errores no
controlados. La duracion total puede variar con la carga del equipo.

Para ensayos reales de navegador, usar backend/base/uploads y perfil separados,
con usuarios y PDF ficticios; no basta con cambiar la base dejando la API de la
interfaz apuntando al servidor de desarrollo. Comprobar persistencia y retirar
solo los recursos creados por el ensayo.

Para preparar una base nueva consulta la secuencia 000-020 en el
[README del backend](../backend/README.md); su ejecucion real en una base aislada
sigue pendiente de validacion y no debe hacerse sobre la base de uso actual.

### Responsable en el modal de respuesta institucional

«Ver respuesta» muestra «Respondida por», «Dependencia responsable» y
«Fecha de envío» en el modal **Respuesta institucional**, junto al contenido y
los adjuntos. Aplica a internas y externas; en globales corresponde a la
asignación de la fila seleccionada. El endpoint completo
`/api/radicados/:numero_radicado/respuesta` proporciona estos datos sin otra
consulta adicional. Una dependencia no disponible se muestra «No registrada».

El detalle del radicado conserva el estado, pero no incluye el bloque de
respuesta ni consulta `/respuesta/resumen`. Ese endpoint se conserva en el
backend por compatibilidad. El formulario para redactar respuestas no cambia;
los datos del autor se muestran al consultar una respuesta ya guardada.

Esta mejora no cambia los permisos de consulta ni permite radicar a funcionarios.
Requiere el backend actualizado y reiniciado; no necesita migración.

### Procedencia en el registro de radicados

En «Clasificación y tipo de recepción», elegir **Interna** muestra el select
obligatorio **Dependencia remitente** con oficinas activas del mismo catálogo
del destino, sin la opción «Todas». Nombre y cédula siguen siendo obligatorios.
Elegir **Externa** elimina el origen del formulario y exige tipo de persona
natural/jurídica y correo válido. Para jurídicas también exige razón social y
NIT; no sustituye la identificación de la persona de contacto. El límite de
entidad/razón social es 150 caracteres, compatible con MySQL.

En internas, «Entidad / empresa» sigue visible pero deshabilitado y sin
obligatoriedad; no se envía al servidor. El texto escrito previamente se conserva
para recuperarlo al volver a Externa. El NIT sigue habilitado y opcional en
internas; para externas jurídicas conserva su obligatoriedad.

Cambiar de clase limpia las selecciones incompatibles. Un rechazo conserva
el formulario; un guardado exitoso limpia los campos y conserva el comprobante
para reintentar solo su descarga. El recibo inicial usa el nombre de origen
confirmado por el servidor, igual que el detalle y el recibo regenerado.
Las internas históricas sin procedencia muestran «No registrada».
Los generadores React y legado aceptan la procedencia, pero el formulario
legado no se amplía: un cliente antiguo debe actualizar su payload.

Requiere la migración 019 y el backend actualizado, desplegados conjuntamente.
Registrar una dependencia remitente no concede acceso a esa oficina: los
permisos siguen dependiendo del destino. No se agregan dirección física ni
destinatarios externos.

## Escudo del encabezado

El encabezado React compartido de Radicacion, Consulta, Usuarios y Catalogos
usa `public/img/escudo-miranda.png`: copia recortada del escudo con sus ramas y
cintas sobre fondo blanco. El archivo original del escritorio no se modifica
ni se necesita en otros equipos. La ruta respeta la base de Vite y el recurso
se copia a `dist/img` durante la compilacion.

Para reemplazarlo, conserva ese nombre de archivo y la proporcion del escudo;
actualiza las dimensiones intrinsecas del `<img>` si cambian. Los estilos
mantienen una altura de 64 px en escritorio y 48 px en movil sin deformarlo.
Incluye texto alternativo institucional. No modifica el login.

### Escudo en los comprobantes de recepcion

En React, los PDF iniciales y regenerados desde Consulta miden 70 x 25 mm para la
DigitalPOS DIG-2406T Pro (spec 106). El escudo ocupa 14 mm a la derecha cuando el
comprobante no lleva QR; en los externos con portal ese espacio es del QR y el
escudo no se solicita. Imprime el PDF en tamano real, sin ajustar a la pagina.

`crearPdfComprobante` y el generador legado `crearComprobantePDF` son asincronos:
sus consumidores deben esperar el resultado antes de `save` u `output`.
React resuelve la imagen con la base de Vite; el legado desde su script hacia
`public/img`. No usa servicios externos. Si falla la carga o generacion se
muestra el error, sin entregar silenciosamente un PDF incompleto.
En Radicacion se conserva el registro exitoso y se ofrece reintentar solo el
comprobante, sin volver a enviar el formulario. En Consulta se bloquean acciones
duplicadas durante la generacion y se descartan resultados obsoletos.
No se modifican adjuntos recibidos ni documentos de respuesta institucional.

## Informativos y confirmacion Enterado

Requiere la migracion backend 020 y despliegue coordinado de ambos clientes y
servidor. En Catalogos, el administrador configura «Requiere respuesta» por
tipo de tramite. Al crear un tipo sin respuesta no se solicita un termino
legal ficticio. Para activar respuesta posteriormente, registra un termino
vigente antes de usarlo en radicacion. La regla solo afecta radicados futuros.

Radicacion admite un tipo sin respuesta aunque no tenga termino legal; muestra
la advertencia y usa la regla confirmada por la API en el PDF. Interna/Externa
no decide si un documento requiere respuesta. Los historicos no se reclasifican.

Consulta muestra la regla y ofrece Enterado solo cuando no se exige respuesta.
El selector se bloquea al guardar, revierte ante errores y muestra el rechazo.
Respondido ya no es una opcion manual: solo se alcanza guardando una respuesta
institucional. Enterado y Respondido se presentan como estados finales sin
reapertura. En globales cada dependencia confirma su propia asignacion.
Los documentos sin respuesta no tienen vencimiento ni alertas, no muestran
Responder y no admiten ampliaciones. El detalle muestra la fecha de enterado
y el comprobante indica «No requiere respuesta».

La clasificacion debe revisarse segun el contenido y las reglas juridicas
aplicables: no debe usarse Informativo para evitar responder una peticion real.

Las pruebas de consulta buscan los registros dentro de botones y filas concretas
para no recalcular la accesibilidad de todo el documento en cada espera. Los
casos de consulta y catalogos que no prueban tiempos usan `userEvent` sin
retardos artificiales; conservan los eventos y las comprobaciones de permisos.
El llenado comun de radicacion usa pegado real de usuario para no repetir una
renderizacion por cada caracter de datos de preparacion. Las pruebas que
verifican escritura incremental, como el codigo automatico de tramite, siguen
escribiendo caracter a caracter. No se aumentan los timeouts globales.

Para diagnosticar un caso concreto con argumentos directos al runner:

```powershell
node node_modules\vitest\vitest.mjs run --config vitest.config.js tests/react/ConsultaRadicados.test.jsx --testNamePattern="muestra el rechazo"
```

Los resultados pueden variar con la carga del equipo: repetir las suites ayuda
a detectar intermitencias, pero una ejecucion exitosa no garantiza su ausencia.
