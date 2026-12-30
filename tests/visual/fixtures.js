import { expect } from "@playwright/test";

export const ADMIN_USER = {
  id: 1,
  nombre: "Administrador Visual",
  email: "admin.visual@example.com",
  rol: "administrador",
  dependencia_id: null,
};

export const FUNCIONARIO_USER = {
  id: 2,
  nombre: "Funcionario Visual",
  email: "funcionario.visual@example.com",
  rol: "funcionario",
  dependencia_id: 3,
};

const DEPENDENCIAS = [
  { id: 3, nombre: "Talento Humano", activo: 1 },
  { id: 8, nombre: "Oficina de Planeación", activo: 1 },
];

const TIPOS_TRAMITE = [
  {
    id: 1,
    codigo: "peticion_general",
    nombre: "Petición general",
    categoria_general: "peticion_general",
    termino_legal_id: 22,
    dias: 15,
    tipo_dias: "habiles",
    requiere_respuesta: true,
    activo: 1,
    orden: 1,
  },
];

export const RADICADO = {
  numero_radicado: "RAD-20261124-0001",
  estado: "Recibido",
  asunto: "Solicitud visual con un texto suficientemente largo para comprobar el ajuste responsive.",
  asunto_documento: "Solicitud visual con un texto suficientemente largo para comprobar que el asunto ocupa como máximo dos líneas en la fila y se lee completo en el detalle del radicado.",
  fecha_hora_recepcion: "2026-11-24 10:15:00",
  tipo_comunicacion: "interna",
  tipo_recepcion: "digital",
  remitente_nombre: "Persona remitente para revisión visual",
  remitente_documento: "1111111111",
  remitente_telefono: "3000000000",
  remitente_correo: "persona.visual@example.com",
  dependencia_remitente_id: 3,
  dependencia_remitente_nombre: "Talento Humano",
  dependencia_destino_id: 8,
  dependencia_destino: "Oficina de Planeación",
  dependencia_destino_nombre: "Oficina de Planeación",
  tipo_tramite_id: 1,
  tipo_tramite_nombre: "Petición general",
  requiere_respuesta: 1,
  semaforo: { nivel: "a_tiempo", texto: "A tiempo" },
  fundamento_legal: "Ley 1755 de 2015.",
  fecha_limite: "2026-12-15",
};

export const GLOBAL_AGRUPADO = {
  ...RADICADO,
  numero_radicado: "RAD-GLOBAL-VISUAL-0046",
  estado: "Respondido",
  semaforo: { nivel: "completado", texto: "Completado" },
  destino_todas_dependencias: 1,
  requiere_respuesta: 1,
  dependencia_responsable_id: 8,
  respuesta_disponible: 1,
  global_agrupado: true,
  asignaciones: [
    { radicado_dependencia_id: 1, dependencia_id: 8, dependencia_nombre: "Oficina de Planeación", estado: "Respondido" },
    { radicado_dependencia_id: 2, dependencia_id: 3, dependencia_nombre: "Talento Humano", estado: "Enterado" },
    { radicado_dependencia_id: 3, dependencia_id: 9, dependencia_nombre: "SEDAM", estado: "Recibido" },
  ],
  resumen_global: {
    total_dependencias: 3,
    estado_global: "Respondido",
    respuesta_disponible: true,
    respondidas: 1,
    enteradas: 1,
    recibidas: 1,
    en_tramite: 0,
    pendientes: 0,
  },
};

const GLOBAL_PENDIENTE = {
  ...GLOBAL_AGRUPADO,
  estado: "Recibido",
  tipo_comunicacion: "externa",
  respuesta_disponible: 0,
  fecha_limite_actual: "2026-12-15",
  semaforo: { nivel: "vencido", texto: "Vencido (3 días)" },
  asignaciones: GLOBAL_AGRUPADO.asignaciones.map((asignacion) => ({ ...asignacion, estado: "Recibido" })),
  resumen_global: { ...GLOBAL_AGRUPADO.resumen_global, estado_global: "Recibido", respuesta_disponible: false, respondidas: 0, enteradas: 0, recibidas: 3 },
};

const RADICADO_ENTREGA = {
  ...GLOBAL_AGRUPADO,
  tipo_comunicacion: "externa",
};

const RADICADO_ENVIADO = {
  ...RADICADO,
  estado: "Respondido",
  dependencia_destino: "Oficina de Planeación",
  fecha_respuesta: "2026-11-24 15:00:00",
  radicado_dependencia_id: 1,
};

// Expediente sintético con textos largos, dos PDF e historial para revisar el detalle.
const RADICADO_DETALLE = {
  ...RADICADO,
  tipo_comunicacion: "Externa",
  tipo_tramite: "Petición general",
  remitente_tipo_persona: "juridica",
  remitente_entidad: "Asociación sintética de usuarios del acueducto veredal",
  remitente_nit: "900000000-1",
  remitente_email: "correspondencia.asociacion.visual@example.com",
  fundamento_legal_aplicado: "Artículo 14 de la Ley 1437 de 2011, sustituido por la Ley 1755 de 2015.",
  tiempo_de_respuesta: "15 días hábiles",
  fecha_limite_actual: "2026-12-15",
  semaforo: { nivel: "vencido", texto: "Vencido (3 días)" },
};
export const DETALLES = {
  vencido: RADICADO_DETALLE,
  entregado: { ...RADICADO_DETALLE, estado: "Entregado", semaforo: { nivel: "completado", texto: "Completado" } },
  global: {
    ...RADICADO_DETALLE, tipo_comunicacion: "Interna", dependencia_remitente: "Talento Humano",
    destino_todas_dependencias: 1, dependencia_responsable_id: 8,
    semaforo: { nivel: "alerta", texto: "Por vencer (2 días)" },
  },
  informativo: {
    ...RADICADO_DETALLE, tipo_comunicacion: "Interna", dependencia_remitente: "Talento Humano",
    requiere_respuesta: 0, estado: "Enterado", fecha_enterado: "2026-11-25 09:00:00",
    fecha_limite_actual: null, tiempo_de_respuesta: "No requiere respuesta",
    semaforo: { nivel: "completado", texto: "Enterado" },
  },
};
// Respuestas sintéticas para la vista «Respuesta institucional» (FE-102).
export const RESPUESTAS = {
  entregada: { ...RADICADO, tipo_comunicacion: "Externa", estado: "Entregado", semaforo: { nivel: "completado", texto: "Completado" } },
  pendiente: { ...RADICADO, tipo_comunicacion: "Externa", estado: "Respondido", semaforo: { nivel: "completado", texto: "Completado" } },
  interna: { ...RADICADO, tipo_comunicacion: "Interna", estado: "Respondido", semaforo: { nivel: "completado", texto: "Completado" } },
};
const registroEntrega = (id, datos = {}) => ({
  id, canal: "presencial", resultado: "entrega_acreditada", destinatario: "Persona destinataria sintética",
  destino: "Alcaldía municipal - Ventanilla única", actor_nombre: "Administrador Visual", observaciones: "",
  fecha_real_declarada: true, fecha_actuacion_utc: "2026-12-02 20:56:00.000000", creado_en_utc: "2026-12-02 20:56:30.000000",
  anulado_en_utc: null,
  evidencias: [
    { id: id * 10 + 1, nombre_archivo: "CONSTANCIA_DE_RECEPCION_CON_UN_NOMBRE_BASTANTE_LARGO_2026.pdf", tamano_bytes: 2048, sha256: "a".repeat(64), origen: "evidencia_adicional" },
    { id: id * 10 + 2, nombre_archivo: "oficio-respuesta.pdf", tamano_bytes: 2048, sha256: "b".repeat(64), origen: "documento_respuesta" },
  ],
  ...datos,
});
const eventoPortal = (tipo, hora, titulo = "Ciudadano accedió al portal", datos = {}) => ({
  tipo, titulo, ocurrido_en_utc: `2026-12-02 ${hora}:00.000000`, ...datos,
});
const ACTOR_PORTAL = { actor_nombre: "Administrador Visual", actor_rol: "administrador" };
const HISTORIAL_ENTREGADA = {
  registros: [
    registroEntrega(34),
    registroEntrega(33, {
      observaciones: "Se hace entrega de la respuesta al ciudadano en ventanilla.",
      anulado_en_utc: "2026-12-02 20:55:00.000000", anulador_nombre: "Administrador Visual",
      motivo_anulacion: "Corrección sintética de la constancia adjunta.",
    }),
  ],
  resumen: "entrega_acreditada", total: 2, paginas: 1,
  eventos_portal: [
    eventoPortal("acceso", "21:00"),
    eventoPortal("publicacion", "20:59", "Respuesta publicada en portal", ACTOR_PORTAL),
    eventoPortal("acceso", "20:57"), eventoPortal("acceso", "20:32"),
    eventoPortal("descarga", "20:20", "PDF descargado: oficio-respuesta-con-un-nombre-de-archivo-bastante-largo-2026.pdf"),
    ...["20:16", "20:14", "20:08", "20:00", "19:59"].map((hora) => eventoPortal("acceso", hora)),
  ],
};
const eventoDetalle = (id, event_type, ocurrido_en_utc, datos = {}) => ({
  id, event_type, ocurrido_en_utc, actor_id: 1, actor_name: "Administrador Visual",
  dependencia_nombre: "Oficina de Planeación", ...datos,
});
const HISTORIAL_DETALLE = [
  eventoDetalle(1, "regla_respuesta_aplicada", "2026-11-24 15:15:00.000000", { dependencia_nombre: null }),
  eventoDetalle(2, "radicado_creado", "2026-11-24 15:15:00.000000", { motivo: "Radicado recibido y registrado." }),
  eventoDetalle(3, "radicado_asignado", "2026-11-24 15:15:00.000000"),
  eventoDetalle(4, "documentos_radicado_adjuntados", "2026-11-24 15:15:00.000000"),
  eventoDetalle(5, "termino_ampliado", "2026-11-27 14:00:00.000000", {
    actor_id: 2, actor_name: "Funcionario Visual", valor_anterior: "2026-12-10", valor_nuevo: "2026-12-15",
    motivo: "Ampliación justificada con un motivo sintético suficientemente largo para ocupar más de una línea en el historial.",
  }),
  eventoDetalle(6, "respuesta_enviada", "2026-12-01 16:00:00.000000", {
    actor_id: 2, actor_name: "Funcionario Visual", valor_anterior: "En trámite", valor_nuevo: "Respondido",
  }),
  eventoDetalle(7, "entrega_acreditada", "2026-12-02 16:00:00.000000", {
    actor_role: "ventanilla", valor_anterior: "Respondido", valor_nuevo: "Entregado",
  }),
];

function jsonResponse(route, body, status = 200) {
  return route.fulfill({
    status,
    contentType: "application/json",
    body: JSON.stringify(body),
  });
}

export async function mockApi(page, {
  user = ADMIN_USER,
  sessionError = false,
  emptyRadicados = false,
  errorRadicados = false,
  pendingInternas = 0,
  pendingTraslado = false,
  groupedGlobal = false,
  globalPendiente = false,
  finalState = false,
  delivery = false,
  vencido = false,
  alertas = 0,
  detalle = null,
  respuesta = null,
} = {}) {
  const calls = [];
  let trasladoPendiente = pendingTraslado ? {
    id: 1,
    numero_radicado: RADICADO.numero_radicado,
    origen_id: 3,
    origen_nombre: "Talento Humano",
    destino_sugerido_id: 8,
    destino_sugerido_nombre: "Oficina de Planeación",
    solicitante_nombre: "Funcionario Visual",
    motivo_solicitud: "La dependencia actual no es competente para continuar el trámite.",
    estado: "pendiente",
    creado_en_utc: "2026-11-24 20:00:00",
    fecha_limite_conservada: "2026-12-15",
  } : null;
  await page.addInitScript(({ sessionUser }) => {
    sessionStorage.setItem(
      "ventanilla.sesion",
      JSON.stringify({ token: "visual-token", usuario: sessionUser }),
    );
  }, { sessionUser: user });

  await page.route("**/api/**", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const path = url.pathname;
    const method = request.method();
    calls.push(`${method} ${path}${url.search}`);

    if (path === "/api/auth/me") {
      if (sessionError) return jsonResponse(route, { success: false, message: "Sesión visual no disponible." }, 503);
      return jsonResponse(route, { success: true, usuario: user });
    }
    if (path === "/api/auth/logout") return jsonResponse(route, { success: true });
    if (path === "/api/auth/login") return jsonResponse(route, { success: true, token: "visual-token", usuario: user });
    if (path === "/api/dashboard/indicadores") {
      return jsonResponse(route, {
        success: true,
        filtros: { desde: "2026-12-01", hasta: "2026-12-10" },
        indicadores: {
          total: 12,
          pendientes: 5,
          respondidos: 3,
          entregados: 2,
          por_vencer: 1,
          vencidos: 1,
          traslados_pendientes: 2,
          respuestas_externas: 4,
        },
        distribuciones: {
          estados: [
            { etiqueta: "Pendiente", valor: 5 },
            { etiqueta: "Respondido", valor: 3 },
          ],
          comunicaciones: [
            { etiqueta: "Externa", valor: 7 },
            { etiqueta: "Interna", valor: 5 },
          ],
          dependencias: [
            { etiqueta: "Oficina de Planeación", valor: 8 },
            { etiqueta: "Talento Humano", valor: 4 },
          ],
        },
      });
    }
    if (path === "/api/dashboard/opciones-exportacion") {
      return jsonResponse(route, {
        success: true,
        dependencias: DEPENDENCIAS,
        usuarios: [{ id: 4, nombre: "Usuario Visual", rol: "funcionario", activo: 1 }],
      });
    }
    if (path === "/api/dependencias" || path === "/api/dependencias/") {
      return jsonResponse(route, { success: true, dependencias: DEPENDENCIAS });
    }
    if (/^\/api\/dependencias\/\d+$/.test(path)) {
      return jsonResponse(route, { success: true, dependencia: DEPENDENCIAS[0] });
    }
    if (path === "/api/tipos-tramite" || path === "/api/tipos-tramite/") {
      return jsonResponse(route, { success: true, tipos_tramite: TIPOS_TRAMITE });
    }
    if (/^\/api\/tipos-tramite\/\d+$/.test(path)) {
      return jsonResponse(route, { success: true, tipo_tramite: TIPOS_TRAMITE[0] });
    }
    if (path === "/api/terminos-legales") {
      return jsonResponse(route, {
        success: true,
        terminos_legales: [{
          id: 22,
          dias: 15,
          tipo_dias: "habiles",
          fundamento_legal: "Artículo 30 de la Ley 1755 de 2015.",
          vigente_desde: "2026-10-19",
          vigente_hasta: null,
        }],
      });
    }
    if (path === "/api/usuarios") {
      return jsonResponse(route, {
        success: true,
        usuarios: [{ id: 4, nombre: "Usuario Visual", email: "usuario@example.com", rol: "funcionario", dependencia_id: 3, dependencia_nombre: "Talento Humano", activo: 1 }],
        total: 1,
        paginas: 1,
      });
    }
    if (/^\/api\/usuarios\/\d+$/.test(path)) {
      return jsonResponse(route, { success: true, usuario: { id: 4, nombre: "Usuario Visual", email: "usuario@example.com", rol: "funcionario", dependencia_id: 3, activo: 1 } });
    }
    if (path === "/api/alertas") {
      const pagina = Number(url.searchParams.get("pagina") || 1);
      const limite = Number(url.searchParams.get("limite") || 5);
      const filasAlertas = Array.from({ length: alertas }, (_, indice) => ({
        ...RADICADO,
        numero_radicado: `RAD-ALERTA-VISUAL-${String(indice + 1).padStart(2, "0")}`,
        semaforo: {
          nivel: indice % 2 ? "vencido" : "alerta",
          texto: indice % 2 ? "Vencido" : "Por vencer",
        },
        fecha_limite_actual: "2026-12-15",
      }));
      return jsonResponse(route, {
        success: true,
        alertas: filasAlertas.slice((pagina - 1) * limite, pagina * limite),
        total: alertas,
        paginas: alertas ? Math.ceil(alertas / limite) : 0,
      });
    }
    if (path === "/api/traslados/dependencias") {
      return jsonResponse(route, { success: true, dependencias: DEPENDENCIAS });
    }
    if (/^\/api\/traslados\/\d+\/decision$/.test(path) && method === "POST") {
      trasladoPendiente = null;
      return jsonResponse(route, {
        success: true,
        traslado: { id: 1, numero_radicado: RADICADO.numero_radicado, estado: "aprobada" },
      });
    }
    if (path === "/api/traslados") {
      const traslados = trasladoPendiente ? [trasladoPendiente] : [];
      return jsonResponse(route, {
        success: true,
        traslados,
        total: traslados.length,
        paginas: traslados.length ? 1 : 0,
        pendientes: traslados.filter((traslado) => traslado.estado === "pendiente").length,
      });
    }
    if (path.startsWith("/api/radicados/") && path.endsWith("/traslados/resumen")) {
      return jsonResponse(route, {
        success: true,
        resumen: { total_aprobados: 0, umbral_reiteracion: 3, dependencias_visitadas_ids: [] },
      });
    }
    if (path === "/api/respuestas-internas") {
      return jsonResponse(route, {
        success: true,
        registros: [],
        pagina: 1,
        total: 0,
        paginas: 0,
        resumen: { total: pendingInternas, pendientes: pendingInternas, leidas: 0 },
      });
    }
    if (path.startsWith("/api/radicados/") && path.endsWith("/recepcion-interna")) {
      return jsonResponse(route, {
        success: true,
        recepcion: {
          id: 9,
          respuesta_id: 10,
          dependencia_origen_id: 3,
          numero_radicado: RADICADO_ENVIADO.numero_radicado,
          contenido: "Respuesta visual de prueba.",
          disponible_en_utc: "2026-11-24 20:00:00",
          primera_apertura_utc: null,
          actor_nombre: "",
          dependencia_remitente: "Talento Humano",
          dependencia_destino: "Oficina de Planeación",
          tipo_recepcion: "digital",
          radicado_estado: "Respondido",
        },
      });
    }
    if (detalle && path.startsWith("/api/radicados/") && path.endsWith("/documentos")) {
      return jsonResponse(route, { success: true, documentos: [
        { id: 1, nombre_archivo: "Solicitud_original_con_un_nombre_de_archivo_bastante_largo_2026.pdf", ruta_archivo: "uno.pdf" },
        { id: 2, nombre_archivo: "Anexo.pdf", ruta_archivo: "dos.pdf" },
      ] });
    }
    if (detalle && path.startsWith("/api/radicados/") && path.endsWith("/historial")) {
      const historial = HISTORIAL_DETALLE.slice(0, detalle === "entregado" ? 7 : 5).reverse();
      return jsonResponse(route, { success: true, historial, next_cursor: 1, has_more: true });
    }
    if (detalle && path.startsWith("/api/radicados/") && path.endsWith("/entregas")) {
      return jsonResponse(route, { success: true, eventos_portal: [
        { tipo: "descarga", titulo: "PDF descargado: respuesta.pdf", ocurrido_en_utc: "2026-12-02 17:01:09.000000" },
        { tipo: "acuse", titulo: "Recepción confirmada por portal web", ocurrido_en_utc: "2026-12-02 17:01:14.000000" },
      ] });
    }
    if (path.startsWith("/api/radicados/") && path.endsWith("/documentos")) {
      return jsonResponse(route, { success: true, documentos: [] });
    }
    if (path.startsWith("/api/radicados/") && path.endsWith("/historial")) {
      return jsonResponse(route, { success: true, historial: [], eventos: [], cursor: null, hayMas: false });
    }
    if (respuesta && path.startsWith("/api/radicados/") && path.endsWith("/entregas")) {
      return jsonResponse(route, {
        success: true, automatico_disponible: true, fecha_real_disponible: true, pagina: 1,
        ...(respuesta === "entregada" ? HISTORIAL_ENTREGADA
          : { registros: [], resumen: "pendiente_de_envio", total: 0, paginas: 0, eventos_portal: [] }),
      });
    }
    if (respuesta && path.startsWith("/api/radicados/") && path.endsWith("/respuesta")) {
      const publicada = respuesta === "entregada";
      return jsonResponse(route, {
        success: true,
        respuesta: {
          id: 90,
          funcionario_nombre: "Funcionario Visual",
          dependencia_responsable: "Talento Humano",
          plantilla: "informacion",
          fecha_envio: "2026-12-02 15:06:00",
          numero_radicado_respuesta: respuesta === "interna" ? null : "RAD-20261202-0090",
          contenido: "En atención a su solicitud, adjuntamos la información requerida.\n\nEste contenido sintético ocupa varias líneas para comprobar la lectura.",
          documentos: [{ id: 1, nombre_archivo: "OFICIO_DE_RESPUESTA_CON_UN_NOMBRE_DE_ARCHIVO_BASTANTE_LARGO_2026.pdf", ruta_archivo: "respuestas/oficio.pdf", tamano_bytes: 3145728 }],
          publicacion_portal_estado: publicada ? "publicada" : null,
          publicacion_portal_actor_nombre: publicada ? "Administrador Visual" : null,
          publicacion_portal_fecha_utc: publicada ? "2026-12-02 20:59:00" : null,
          portal_acuse_confirmado_en: null,
        },
      });
    }
    if (delivery && path.startsWith("/api/radicados/") && path.endsWith("/entregas/documentos-respuesta")) {
      return jsonResponse(route, { success: true, documentos: [], fecha_respuesta_epoch: 1795964400 });
    }
    if (delivery && path.startsWith("/api/radicados/") && path.endsWith("/entregas")) {
      return jsonResponse(route, {
        success: true,
        registros: [],
        automatico_disponible: true,
        fecha_real_disponible: true,
        resumen: "pendiente_de_envio",
        total: 0,
        pagina: 1,
        paginas: 0,
      });
    }
    if (delivery && path.startsWith("/api/radicados/") && path.endsWith("/respuesta")) {
      return jsonResponse(route, {
        success: true,
        respuesta: {
          id: 46,
          funcionario_nombre: "Planeación Visual",
          dependencia_responsable: "Oficina de Planeación",
          fecha_envio: "2026-11-29 15:00:00",
          contenido: "Respuesta visual de Planeación para validar el registro de entrega.",
          documentos: [],
        },
      });
    }
    if (path.startsWith("/api/radicados/") && path.endsWith("/respuesta")) {
      return jsonResponse(route, { success: true, respuesta: null });
    }
    if (path === "/api/radicados") {
      if (errorRadicados) return jsonResponse(route, { success: false, message: "Error visual de consulta." }, 503);
      const enviados = url.searchParams.get("vista") === "generados";
      const radicadoBase = globalPendiente && !enviados
        ? GLOBAL_PENDIENTE
        : delivery && !enviados
        ? RADICADO_ENTREGA
        : (groupedGlobal && !enviados ? GLOBAL_AGRUPADO : (enviados ? RADICADO_ENVIADO : RADICADO));
      const radicadoFinal = finalState && !groupedGlobal && !delivery && !enviados
        ? { ...radicadoBase, estado: "Entregado" }
        : radicadoBase;
      const radicados = emptyRadicados ? [] : [vencido
        ? { ...radicadoFinal, fecha_limite_actual: "2026-12-15", semaforo: { nivel: "vencido", texto: "Vencido (3 días)" } }
        : (respuesta && !enviados ? RESPUESTAS[respuesta]
          : (detalle && !enviados ? DETALLES[detalle] : radicadoFinal))];
      return jsonResponse(route, {
        success: true,
        radicados,
        total: radicados.length,
        paginas: radicados.length ? 1 : 0,
        resumen: { total: radicados.length, hoy: radicados.length, criticos: 0, por_vencer: 0, vencidos: 0 },
      });
    }
    return jsonResponse(route, { success: true });
  });

  await page.route("**/uploads/**", (route) => route.fulfill({ status: 404, body: "" }));
  return calls;
}

export async function assertNoHorizontalOverflow(page) {
  await page.waitForLoadState("domcontentloaded");
  const result = await page.evaluate(() => ({
    valid: document.documentElement.scrollWidth <= document.documentElement.clientWidth,
    clientWidth: document.documentElement.clientWidth,
    scrollWidth: document.documentElement.scrollWidth,
  }));
  if (!result.valid) throw new Error(`Overflow horizontal: ${JSON.stringify(result)}`);
}

export async function assertWithinViewport(page, locator) {
  const box = await locator.boundingBox();
  if (!box) throw new Error("El elemento esperado no tiene caja visible.");
  const width = page.viewportSize().width;
  if (box.x < -1 || box.x + box.width > width + 1) {
    throw new Error(`Elemento fuera del viewport: x=${box.x}, ancho=${box.width}, viewport=${width}`);
  }
}

export async function assertVisibleFocus(page, locator, { cycle = true } = {}) {
  await locator.focus();
  await expect(locator).toBeFocused();
  if (cycle) {
    await page.keyboard.press("Tab");
    await page.keyboard.press("Shift+Tab");
    await expect(locator).toBeFocused();
  } else {
    await page.keyboard.press("ArrowRight");
    await expect(locator).toBeFocused();
  }
  const visible = await locator.evaluate((element) => {
    if (element.matches(":focus-visible")) return true;
    const styles = getComputedStyle(element);
    const outlineVisible = styles.outlineStyle !== "none" && parseFloat(styles.outlineWidth) > 0;
    return outlineVisible || styles.boxShadow !== "none";
  });
  if (!visible) {
    throw new Error("El foco regresó al control, pero no se observó un indicador visual.");
  }
}

export function assertAllowedCalls(calls, allowedPatterns) {
  const unexpected = calls.filter((call) => !allowedPatterns.some((pattern) => pattern.test(call)));
  if (unexpected.length) throw new Error(`Llamadas HTTP no esperadas: ${unexpected.join(", ")}`);
}
