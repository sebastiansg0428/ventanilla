---
id: FE-095
title: Rediseño visual de la pantalla de inicio de sesión
status: completed
risk: medium
repository: ventanilla
backend_specs: []
---

# Contexto

La pantalla `login.html` mostraba una tarjeta dentro de otra, porque `main` y
`.auth-card` repetían fondo y sombra. Además no se centraba en vertical y usaba
las letras «VU» en lugar del escudo municipal.

Esta spec sustituye la conservación de apariencia que exigía la spec 049 para
`css/pages/login.css`. La ubicación de los estilos no cambia.

# Objetivo

Ofrecer un inicio de sesión reconocible como institucional, legible y cómodo en
móvil y escritorio, sin modificar la autenticación.

# Fuera de alcance

- Backend, base de datos, permisos, `src/servicios/api.js` y mensajes del servidor.
- `login.html`, `legacy/` y las demás pantallas.
- Recuperación de contraseña y cambios en la política de contraseñas.

# Comportamiento esperado

- Desde 56rem de ancho se muestran dos paneles: identidad institucional con el
  paisaje del escudo, y formulario. Por debajo, la identidad es una franja superior.
- La contraseña empieza oculta. El botón «Mostrar»/«Ocultar» cambia su
  visibilidad sin borrar lo escrito ni enviar el formulario.
- Al enviar, la contraseña vuelve a ocultarse, el botón se deshabilita y muestra
  «Verificando…» con un indicador giratorio.
- El error del servidor se muestra en el formulario y se conserva lo escrito.
- El paisaje se anima una sola vez al abrir la página, durante 1,4 s. El
  formulario puede usarse desde el inicio.

# Contrato backend relacionado

Sin cambios: `POST /api/auth/login` conserva ruta, payload y respuesta.

# Accesibilidad y responsive

- Orden de tabulación: marca, correo, contraseña, mostrar contraseña, enviar.
- El botón de visibilidad anuncia «Mostrar contraseña» u «Ocultar contraseña».
- El paisaje y el indicador giratorio llevan `aria-hidden="true"`.
- Controles de al menos 2.75rem de alto y foco visible.
- Con `prefers-reduced-motion: reduce` no se ejecuta ninguna animación.
- Sin overflow horizontal en 320, 375 y 440 px ni en escritorio.

# Criterios de aceptación

## Escenario 1: mostrar y ocultar la contraseña

**Dado que** la persona escribió su contraseña

**Cuando** pulsa «Mostrar» y luego «Ocultar»

**Entonces** el campo alterna su visibilidad, conserva el valor y no se envía
ninguna solicitud.

## Escenario 2: envío con la contraseña visible

**Dado que** la contraseña está visible

**Cuando** se envía el formulario

**Entonces** el campo vuelve a ocultarse y se envía el valor escrito.

## Escenario 3: movimiento reducido

**Dado que** el sistema solicita reducir el movimiento

**Cuando** se abre la página

**Entonces** el contenido aparece en su posición final, sin animaciones.

# Plan de pruebas

- Pruebas React: `tests/react/PaginasAutenticacion.test.jsx`.
- Build y `npm run lint:css`.
- Prueba visual: `tests/visual/autenticacion.visual.spec.js`.
- Revisión visual manual: estados inicial, foco, verificación y error.
- Revisión humana de la interfaz.

# Trazabilidad

- Frontend: `src/paginas/PaginasAutenticacion.jsx`,
  `src/componentes/Compartidos.jsx` y `css/pages/login.css`.
- Backend relacionado: ninguno.
- Specs relacionadas: [049](049-pagina-login-css.md) y
  [FE-065](065-auth-compartidos-css.md).

## Evidencia de cierre — 2026-12-24

- `PaginasAutenticacion.test.jsx`: 42 pruebas aprobadas.
- `autenticacion.visual.spec.js`: 20 pruebas aprobadas en 320, 375, 440 y
  1280 px, con API simulada.
- `npm run lint:css` y `npm run build`: aprobados.
- Gestión de usuarios: capturas idénticas antes y después del cambio.
- El responsable del proyecto revisó y aprobó la interfaz el 2026-12-24.
- El responsable confirmó que los campos autocompletados por el navegador se ven
  blancos.
