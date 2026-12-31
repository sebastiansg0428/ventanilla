---
id: FE-109
title: Rediseño de la ventana Rotar PIN
status: completed
risk: low
repository: ventanilla
backend_specs:
  - ../backend/specs/120-pin-portal-solo-ventanilla.md
---

# Contexto

La ventana era muy ancha para una sola frase, repetía el radicado y daba al PIN nuevo el
mismo peso que a la versión. Además decía que el PIN no se mostraría otra vez, aunque
Administrador y Ventanilla pueden verlo en **Ver comprobante**.

# Objetivo

Que el Administrador entienda qué provoca la rotación antes de confirmarla y, después, vea
el PIN y el paso que sigue.

# Fuera de alcance

- API, permisos, registro en el historial y generación del comprobante.
- Copiar el PIN al portapapeles y enviarlo por correo.

# Comportamiento esperado

- **Antes:** a quién afecta y tres consecuencias: el PIN anterior deja de funcionar, el
  comprobante del ciudadano queda desactualizado y, si tiene el portal abierto, debe entrar
  de nuevo. Indica que la rotación queda en el historial.
- **Después:** confirmación, PIN destacado y el paso siguiente: entregar el comprobante
  actualizado. La versión no se muestra: no ayuda a decidir.
- El texto indica que el PIN se puede consultar otra vez en **Ver comprobante**.
- Durante el envío y ante un error se conserva el comportamiento anterior.
- En la trazabilidad, los eventos del PIN no muestran la línea de dependencia, porque nunca
  tienen una.

# Contrato backend relacionado

Sin cambios: `POST /api/public/portal/pin`.

# Accesibilidad y responsive

Al generarse el PIN, el foco pasa al resultado. Botones de 2.75rem, foco visible y sin
desbordamiento desde 320 px.

# Criterios de aceptación

**Dado que** el Administrador confirma la rotación

**Cuando** el servidor devuelve el PIN nuevo

**Entonces** el PIN aparece destacado, recibe el foco y la acción principal es
**Generar comprobante actualizado**.

# Plan de pruebas

- React: `ConsultaRadicados`.
- Visual: `tests/visual/consulta.visual.spec.js`, caso FE-109, en 320, 375, 440 y 1280 px.
- `npm run lint:css` y build en carpeta temporal.
- Revisión humana: antes, después y en celular.

# Evidencia de verificación — 2026-12-30

- React: 574 aprobadas. Legacy: 39 aprobadas. `lint:css` y build temporal: aprobados.
- Visual: caso FE-109 aprobado en los cuatro anchos, con capturas revisadas; suite de
  Consulta en 1280 px: 34 aprobadas.
- Revisión humana del responsable el 2026-12-30, en computador: aviso previo, PIN nuevo,
  comprobante actualizado e historial. En celular solo hay pruebas automáticas.

# Trazabilidad

- Frontend: `src/paginas/ConsultaRadicados.jsx` y `css/pages/consulta-rotar-pin.css`.
- Backend relacionado: SEC-120.
