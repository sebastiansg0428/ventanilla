---
id: FE-108
title: Comprobante del Funcionario sin QR ni PIN
status: completed
risk: medium
repository: ventanilla
backend_specs:
  - ../backend/specs/120-pin-portal-solo-ventanilla.md
---

# Contexto

El Funcionario veía en el comprobante de un externo el QR y el PIN del ciudadano. SEC-120
deja de entregárselos.

# Objetivo

Que el Funcionario siga abriendo el comprobante, sin los datos de acceso del ciudadano.

# Fuera de alcance

- Diseño y tamaño de la etiqueta, radicación, ventana de **Rotar PIN** y portal ciudadano.
- Comprobantes de Administrador y Ventanilla.

# Comportamiento esperado

- El Funcionario no solicita el PIN: el comprobante de un externo usa la presentación sin
  portal, con el escudo en lugar del QR y sin aviso de error.
- Esto incluye los globales externos de los que su dependencia no es responsable, que
  antes mostraban un error.
- Administrador y Ventanilla conservan QR y PIN.
- La trazabilidad y el filtro del informe Excel muestran el evento
  `comprobante_pin_consultado` como «Comprobante con PIN consultado» y
  `pin_portal_generado` como «Nuevo PIN de consulta generado».

# Contrato backend relacionado

SEC-120. El servidor es la autoridad: ocultar el PIN en la interfaz no reemplaza el `403`.

# Accesibilidad y responsive

Sin cambios en la ventana del comprobante.

# Criterios de aceptación

**Dado que** un Funcionario abre el comprobante de un radicado externo

**Cuando** se genera el PDF

**Entonces** no se solicita el PIN y el comprobante no incluye QR ni PIN.

# Plan de pruebas

- React: `ConsultaRadicados` (tres roles y nombre del evento) y `DashboardIndicadores`.
- Suite legacy y build en carpeta temporal.
- Revisión humana: comprobante como Funcionario y como Ventanilla, e historial.

# Evidencia de verificación — 2026-12-30

- React: 574 aprobadas. Legacy: 39 aprobadas. Build en carpeta temporal: aprobado.
- Suite visual: no ejecutada; no cambian estilos ni la ventana del comprobante.
- Revisión humana aprobada por el responsable el 2026-12-30, con un radicado de prueba:
  comprobante sin PIN para el Funcionario y con PIN para Ventanilla y Administrador, ambos
  eventos en el historial, PIN anterior rechazado por el portal y PIN nuevo aceptado.

# Trazabilidad

- Frontend: `src/paginas/ConsultaRadicados.jsx` y `src/servicios/eventos-radicado.js`.
- Backend relacionado: SEC-120.
- Documentación: `README.md`.
