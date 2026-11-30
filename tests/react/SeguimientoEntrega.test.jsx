import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { prepararEstilosDom } from "./helpers/estilos-dom.js";
import { SeguimientoEntrega } from "../../src/componentes/SeguimientoEntrega";
import { solicitarApi } from "../../src/servicios/api";
vi.mock("../../src/servicios/api", () => ({ solicitarApi: vi.fn() }));
const radicado = { numero_radicado: "RAD-FICTICIO", remitente_nombre: "Persona ficticia", remitente_email: "fixture@example.test" };
const registro = { id: 1, resultado: "entrega_acreditada", canal: "correo_electronico", destinatario: "Persona ficticia",
  destino: "fixture@example.test", actor_nombre: "Actor ficticio", observaciones: "Constancia ficticia",
  fecha_actuacion_utc: "2026-01-05 15:00:00.000000", creado_en_utc: "2026-01-05 15:00:00.000000",
  anulado_en_utc: null, evidencias: [{ id: 1, nombre_archivo: "evidencia.pdf", tamano_bytes: 100, sha256: "a".repeat(64) }] };
const json = objeto => ({ json: async () => Array.isArray(objeto.documentos)
  ? { fecha_respuesta_epoch: 1735689600, ...objeto } : objeto });
const historial = (registros = [], cambios = {}) => json({ success: true, registros,
  automatico_disponible: true, fecha_real_disponible: true,
  resumen: registros.length ? "entrega_acreditada" : "pendiente_de_envio", total: registros.length,
  pagina: 1, paginas: registros.length ? 1 : 0, ...cambios });
const props = (rol = "ventanilla") => ({ radicado, usuario: { id: 1, rol }, alProceso: vi.fn(), alPerderAcceso: vi.fn(() => false) });
const esPostEntrega = (ruta, opciones) => opciones?.method === "POST" &&
  (ruta.endsWith("/entregas") || ruta.includes("/anulacion"));
beforeAll(prepararEstilosDom);

function diferida() {
  let resolve; let reject;
  const promise = new Promise((ok, no) => { resolve = ok; reject = no; });
  return { promise, resolve, reject };
}
async function abrir() {
  await act(async () => fireEvent.click(screen.getByRole("button", { name: "Ver seguimiento de entrega" })));
  expect(screen.getByText(/Seguimiento:/)).toBeTruthy();
}
function formulario() { return screen.getByRole("button", { name: /Confirmar envío\/entrega|Reintentar registro|Crear nuevo intento/ }).closest("form"); }
async function completar() {
  solicitarApi.mockResolvedValueOnce(json({ success: true, documentos: [] }));
  await act(async () => fireEvent.click(screen.getByRole("button", { name: "Registrar envío/entrega" })));
  expect(screen.getByText("La respuesta institucional no tiene PDF adjuntos.")).toBeTruthy();
}
beforeEach(() => {
  vi.resetAllMocks();
  solicitarApi.mockImplementation(ruta => Promise.resolve(ruta.endsWith("/documentos-respuesta")
    ? json({ success: true, documentos: [] }) : historial()));
  URL.createObjectURL = vi.fn(() => "blob:evidencia");
  URL.revokeObjectURL = vi.fn();
});
describe("seguimiento manual de entrega", () => {
  it("sin 029 conserva lectura y evidencia pero explica y bloquea nuevos registros", async () => {
    solicitarApi.mockResolvedValue(historial([registro], { fecha_real_disponible: false }));
    render(<SeguimientoEntrega {...props()} />); await abrir();
    expect(screen.getByRole("button", { name: "Registrar envío/entrega" }).disabled).toBe(true);
    expect(screen.getByText(/requiere aplicar y verificar la migración 029/)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Abrir evidencia: evidencia.pdf" })).toBeTruthy();
    expect(screen.getByText(/requiere aplicar y verificar la migración 029/).className)
      .toContain("entregas-aviso--sistema");
  });
  it("asocia el formulario con su título y ayuda, y conserva estados distinguibles", async () => {
    render(<SeguimientoEntrega {...props()} />); await abrir(); await completar();
    const form = formulario();
    expect(form.getAttribute("aria-labelledby")).toBe("entrega-formulario-titulo");
    expect(form.getAttribute("aria-describedby")).toBe("entrega-formulario-ayuda");
    expect(screen.getByRole("heading", { name: "Registrar envío/entrega" })).toBeTruthy();
    expect(screen.getByText(/Registro manual: no envía correos/).className)
      .toContain("entregas-aviso--legal");
    fireEvent.change(screen.getByLabelText("Fecha y hora de actuación (Bogotá)"),
      { target: { value: "2999-01-01T10:00" } });
    fireEvent.submit(form);
    expect(screen.getByRole("alert").className).toContain("entregas-mensaje--error");
  });
  it("presenta la constancia con el selector visual de adjuntos", async () => {
    render(<SeguimientoEntrega {...props()} />); await abrir(); await completar();
    const selector = document.querySelector(".respuesta-adjuntos-selector");
    expect(selector).toBeTruthy();
    expect(selector.querySelector(".respuesta-adjuntos-selector__titulo").textContent)
      .toMatch(/Constancia de recepción adicional/);
    expect(screen.getByRole("button", { name: "Seleccionar archivos PDF" })).toBeTruthy();
    expect(screen.getByText("o arrástralos aquí")).toBeTruthy();
    expect(screen.getByText(/Hasta 5 archivos PDF adicionales/)).toBeTruthy();
  });
  it("muestra contador, tarjeta y permite cargar por arrastre y quitar la constancia", async () => {
    render(<SeguimientoEntrega {...props()} />); await abrir(); await completar();
    const archivo = new File(["fixture"], "constancia-arrastrada.pdf", { type: "application/pdf" });
    const selector = document.querySelector(".respuesta-adjuntos-selector");
    fireEvent.dragEnter(selector, { dataTransfer: { files: [archivo] } });
    expect(selector.className).toContain("respuesta-adjuntos-selector--arrastrando");
    fireEvent.drop(selector, { dataTransfer: { files: [archivo] } });
    await screen.findByText("constancia-arrastrada.pdf");
    expect(screen.getByText("1 de 5 archivos seleccionados")).toBeTruthy();
    expect(screen.getByText("0.0 MB")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Quitar PDF seleccionados" }));
    expect(screen.queryByText("constancia-arrastrada.pdf")).toBeNull();
    expect(screen.queryByText("1 de 5 archivos seleccionados")).toBeNull();
  });
  it("fecha anterior exige justificacion, rechaza futuro y congela la fecha durante replay", async () => {
    render(<SeguimientoEntrega {...props()} />); await abrir(); await completar();
    const campo = screen.getByLabelText("Fecha y hora de actuación (Bogotá)");
    fireEvent.change(campo, { target: { value: "2024-12-01T10:30" } });
    const motivo = screen.getByLabelText("Justificación de actuación anterior a la respuesta");
    expect(motivo.required).toBe(true);
    fireEvent.submit(formulario());
    expect(screen.getByRole("alert").textContent).toContain("justifica");
    expect(solicitarApi.mock.calls.some(([ruta, o]) => esPostEntrega(ruta, o))).toBe(false);
    fireEvent.change(motivo, { target: { value: "Registro posterior de la respuesta." } });
    const pendiente = diferida();
    solicitarApi.mockReturnValueOnce(pendiente.promise);
    fireEvent.submit(formulario());
    const form = solicitarApi.mock.calls.find(([ruta, o]) => esPostEntrega(ruta, o))[1].body;
    expect(form.get("justificacion_fecha_anterior")).toBe("Registro posterior de la respuesta.");
    expect(form.get("fecha_actuacion")).toContain("2024-12-01T10:30");
    await act(async () => pendiente.reject(new Error("Sin confirmación")));
    expect(campo.disabled).toBe(true);
    expect(motivo.disabled).toBe(true);
  });
  it("fecha futura no permite POST, historico y fecha real se distinguen al consultar", async () => {
    render(<SeguimientoEntrega {...props()} />); await abrir(); await completar();
    fireEvent.change(screen.getByLabelText("Fecha y hora de actuación (Bogotá)"), { target: { value: "2999-01-01T10:00" } });
    fireEvent.submit(formulario());
    expect(screen.getByRole("alert").textContent).toContain("no futura");
    expect(document.activeElement).toBe(screen.getByRole("alert"));
    expect(solicitarApi.mock.calls.some(([ruta, o]) => esPostEntrega(ruta, o))).toBe(false);
    fireEvent.click(screen.getByRole("button", { name: "Volver al historial" }));
    solicitarApi.mockResolvedValue(historial([registro, { ...registro, id: 2, fecha_real_declarada: true,
      justificacion_fecha_anterior: "Actuación anterior justificada." }]));
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Actualizar entregas" })));
    expect(screen.getByText("Fecha de actuación histórica")).toBeTruthy();
    expect(screen.getByText("Fecha real de la actuación")).toBeTruthy();
    expect(screen.getByText("Actuación anterior justificada.")).toBeTruthy();
  });
  it("recargar conserva marcado/desmarcado por ID y hash; nuevos, cambiados y retirados requieren revision", async () => {
    let docs = [1, 2, 3, 4].map(id => ({ id, nombre_archivo: `oficio-${id}.pdf`, tamano_bytes: 100, sha256: String(id).repeat(64) }));
    solicitarApi.mockImplementation(ruta => Promise.resolve(ruta.endsWith("/documentos-respuesta")
      ? json({ success: true, documentos: docs }) : historial()));
    render(<SeguimientoEntrega {...props()} />); await abrir();
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Registrar envío/entrega" })));
    fireEvent.click(screen.getByRole("checkbox", { name: /oficio-2/ }));
    const archivo = new File(["fixture"], "constancia.pdf");
    fireEvent.change(screen.getByLabelText("Evidencias PDF (opcionales)"), { target: { files: [archivo] } });
    docs = [docs[0], docs[1], { ...docs[2], sha256: "a".repeat(64) },
      { id: 5, nombre_archivo: "nuevo.pdf", tamano_bytes: 100, sha256: "b".repeat(64) }];
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Recargar lista de PDF" })));
    expect(screen.getByRole("checkbox", { name: /oficio-1/ }).checked).toBe(true);
    expect(screen.getByRole("checkbox", { name: /oficio-2/ }).checked).toBe(false);
    expect(screen.getByRole("checkbox", { name: /oficio-3/ }).checked).toBe(false);
    expect(screen.getByRole("checkbox", { name: /nuevo/ }).checked).toBe(false);
    expect(screen.queryByRole("checkbox", { name: /oficio-4/ })).toBeNull();
    expect(screen.getByText(/2 PDF nuevos o modificados sin seleccionar; 1 retirados/)).toBeTruthy();
    expect(screen.getByText(/constancia.pdf/)).toBeTruthy();
  });
  it("seleccion invalida conserva PDF valido sin enviarlo accidentalmente", async () => {
    render(<SeguimientoEntrega {...props()} />); await abrir(); await completar();
    const input = screen.getByLabelText("Evidencias PDF (opcionales)");
    fireEvent.change(input, { target: { files: [new File(["fixture"], "conservar.pdf")] } });
    await screen.findByText(/conservar\.pdf/);
    await waitFor(() => expect(input.disabled).toBe(false));
    fireEvent.change(input, { target: { files: [new File(["x"], "invalido.txt", { type: "text/plain" })] } });
    expect(screen.getByText(/conservar.pdf/)).toBeTruthy();
    expect((await screen.findByRole("alert")).textContent).toContain("conserva");
    expect(document.activeElement).toBe(screen.getByRole("alert"));
    fireEvent.submit(formulario());
    expect(solicitarApi.mock.calls.some(([ruta, o]) => esPostEntrega(ruta, o))).toBe(false);
  });
  it("prevalida PDFs antes de aceptarlos y deshabilita confirmar mientras espera", async () => {
    render(<SeguimientoEntrega {...props()} />); await abrir(); await completar();
    const pendiente = diferida();
    solicitarApi.mockImplementation((ruta, opciones) => ruta.endsWith("/validar-archivos")
      ? pendiente.promise : Promise.resolve(historial()));
    const input = screen.getByLabelText("Evidencias PDF (opcionales)");
    fireEvent.change(input, { target: { files: [new File(["fixture"], "pendiente.pdf", { type: "application/pdf" })] } });
    expect(screen.getByRole("status", { name: "" }).textContent).toContain("Validando PDFs");
    expect(screen.getByRole("button", { name: "Confirmar envío/entrega" }).disabled).toBe(true);
    await act(async () => pendiente.resolve(json({ success: true, archivos: [{ nombre_archivo: "pendiente.pdf", tamano_bytes: 7 }] })));
    await screen.findByText(/pendiente\.pdf/);
    await waitFor(() => expect(input.disabled).toBe(false));
    expect(screen.getByRole("button", { name: "Confirmar envío/entrega" }).disabled).toBe(false);
  });
  it("timeout de prevalidacion libera la carga y conserva la seleccion valida anterior", async () => {
    solicitarApi.mockImplementation(ruta => ruta.endsWith("/validar-archivos")
      ? json({ success: true, archivos: [{ nombre_archivo: "anterior.pdf", tamano_bytes: 7 }] })
      : Promise.resolve(historial()));
    render(<SeguimientoEntrega {...props()} />); await abrir(); await completar();
    const input = screen.getByLabelText("Evidencias PDF (opcionales)");
    fireEvent.change(input, { target: { files: [new File(["anterior"], "anterior.pdf", { type: "application/pdf" })] } });
    await screen.findByText(/anterior\.pdf/);
    const pendiente = diferida();
    solicitarApi.mockImplementation(ruta => ruta.endsWith("/validar-archivos") ? pendiente.promise : Promise.resolve(historial()));
    vi.useFakeTimers();
    try {
      fireEvent.change(input, { target: { files: [new File(["nuevo"], "nuevo.pdf", { type: "application/pdf" })] } });
      expect(screen.getByText("Validando PDFs seleccionados…")).toBeTruthy();
      await act(async () => { await vi.advanceTimersByTimeAsync(30001); });
    } finally { vi.useRealTimers(); }
    await waitFor(() => expect(screen.queryByText("Validando PDFs seleccionados…")).toBeNull());
    expect(screen.getByText(/anterior\.pdf/)).toBeTruthy();
    expect(screen.queryByText(/nuevo\.pdf/)).toBeNull();
    expect(screen.getByRole("alert").textContent).toContain("tardó demasiado");
  });
  it("rechaza desde la prevalidacion un PDF cifrado sin enviar la entrega", async () => {
    render(<SeguimientoEntrega {...props()} />); await abrir(); await completar();
    solicitarApi.mockImplementation((ruta, opciones) => ruta.endsWith("/validar-archivos")
      ? Promise.reject(Object.assign(new Error("El archivo \"protegido.pdf\" no es válido: el PDF está cifrado o protegido con contraseña."), { status: 400 }))
      : Promise.resolve(historial()));
    fireEvent.change(screen.getByLabelText("Evidencias PDF (opcionales)"), {
      target: { files: [new File(["fixture"], "protegido.pdf", { type: "application/pdf" })] },
    });
    expect((await screen.findByRole("alert")).textContent).toMatch(/cifrado|protegido/);
    expect(solicitarApi.mock.calls.some(([ruta, opciones]) => esPostEntrega(ruta, opciones))).toBe(false);
  });
  it("bloquea el formulario ante una entrega final ya acreditada y permite volver al historial", async () => {
    render(<SeguimientoEntrega {...props()} />); await abrir(); await completar();
    solicitarApi.mockImplementation((ruta, opciones) => esPostEntrega(ruta, opciones)
      ? Promise.reject(Object.assign(new Error("El radicado ya tiene una entrega final acreditada."), { status: 409 }))
      : Promise.resolve(historial()));
    fireEvent.submit(formulario());
    await screen.findByText("El radicado ya tiene una entrega final acreditada.");
    expect(screen.getByRole("button", { name: "Confirmar envío/entrega" }).disabled).toBe(true);
    const volver = screen.getByRole("button", { name: "Volver al historial" });
    expect(volver.disabled).toBe(false);
    fireEvent.click(volver);
    expect(screen.getByRole("button", { name: "Registrar envío/entrega" })).toBeTruthy();
  });
  it("consulta la clave pendiente y mantiene bloqueada una entrega final ya registrada", async () => {
    render(<SeguimientoEntrega {...props()} />); await abrir(); await completar();
    let pendiente = true;
    solicitarApi.mockImplementation((ruta, opciones) => {
      if (ruta.includes("/intentos/")) return Promise.resolve(json({ success: true, registrado: true, entrega_final_vigente: true }));
      if (esPostEntrega(ruta, opciones) && pendiente) {
        pendiente = false;
        return Promise.reject(Object.assign(new Error("Confirmación incierta"), { resultadoIncierto: true }));
      }
      return Promise.resolve(historial());
    });
    fireEvent.submit(formulario());
    await screen.findByText(/Confirmación pendiente/);
    fireEvent.click(screen.getByRole("button", { name: "Consultar historial" }));
    await screen.findByText("La entrega final ya fue acreditada. Anula el registro vigente antes de registrar otra actuación.");
    expect(screen.queryByRole("button", { name: "Editar nuevo intento" })).toBeNull();
    expect(screen.getByRole("button", { name: "Registrar envío/entrega" }).disabled).toBe(true);
  });
  it("desconexion final permite consultar la clave y crear un intento editable con nueva clave", async () => {
    render(<SeguimientoEntrega {...props()} />); await abrir(); await completar();
    const archivo = new File(["fixture"], "evidencia.pdf", { type: "application/pdf" });
    let envios = 0;
    solicitarApi.mockImplementation((ruta, opciones) => {
      if (ruta.includes("/intentos/")) return Promise.resolve(json({ success: true, registrado: false, entrega_final_vigente: false }));
      if (ruta.endsWith("/validar-archivos")) return Promise.resolve(json({ success: true }));
      if (esPostEntrega(ruta, opciones)) {
        envios += 1;
        return envios === 1
          ? Promise.reject(Object.assign(new Error("No se pudo conectar con el servidor. Failed to fetch"), { resultadoIncierto: true }))
          : Promise.resolve(json({ success: true, registro: { ...registro, resultado: "enviado" } }));
      }
      return Promise.resolve(historial());
    });
    fireEvent.change(screen.getByLabelText("Evidencias PDF (opcionales)"), { target: { files: [archivo] } });
    await screen.findByText(/evidencia\.pdf/);
    fireEvent.submit(formulario());
    await screen.findByText(/Confirmación pendiente/);
    expect(screen.getByLabelText("Canal").disabled).toBe(true);
    const consultar = screen.getByRole("button", { name: "Consultar historial" });
    expect(consultar.disabled).toBe(false);
    const primerFormData = solicitarApi.mock.calls.find(([ruta, opciones]) => esPostEntrega(ruta, opciones))[1].body;
    fireEvent.click(consultar);
    await screen.findByRole("button", { name: "Editar nuevo intento" });
    fireEvent.click(screen.getByRole("button", { name: "Editar nuevo intento" }));
    fireEvent.change(screen.getByLabelText("Destinatario"), { target: { value: "Persona corregida" } });
    fireEvent.click(screen.getByRole("button", { name: "Quitar PDF seleccionados" }));
    const nuevoArchivo = new File(["nuevo"], "constancia-corregida.pdf", { type: "application/pdf" });
    fireEvent.change(screen.getByLabelText("Evidencias PDF (opcionales)"), { target: { files: [nuevoArchivo] } });
    await screen.findByText(/constancia-corregida\.pdf/);
    expect(screen.getByRole("button", { name: "Crear nuevo intento" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Crear nuevo intento" }));
    await screen.findByText("Registro de envío/entrega confirmado.");
    const posts = solicitarApi.mock.calls.filter(([ruta, opciones]) => esPostEntrega(ruta, opciones));
    expect(posts).toHaveLength(2);
    expect(posts[1][1].body).not.toBe(primerFormData);
    expect(posts[1][1].body.get("clave")).not.toBe(primerFormData.get("clave"));
    expect(posts[1][1].body.get("destinatario")).toBe("Persona corregida");
    expect(posts[1][1].body.get("archivos").name).toBe("constancia-corregida.pdf");
  });
  it("mantiene editable un 400 y genera una clave nueva al corregir", async () => {
    render(<SeguimientoEntrega {...props()} />); await abrir(); await completar();
    let envios = 0;
    solicitarApi.mockImplementation((ruta, opciones) => {
      if (esPostEntrega(ruta, opciones)) {
        envios += 1;
        return envios === 1
          ? Promise.reject(Object.assign(new Error("Destino inválido"), { status: 400 }))
          : Promise.resolve(json({ success: true, registro: { ...registro, resultado: "enviado" } }));
      }
      return Promise.resolve(historial());
    });
    fireEvent.submit(formulario());
    await screen.findByText("Destino inválido");
    expect(screen.getByLabelText("Destinatario").disabled).toBe(false);
    const primeraClave = solicitarApi.mock.calls.find(([ruta, opciones]) => esPostEntrega(ruta, opciones))[1].body.get("clave");
    fireEvent.change(screen.getByLabelText("Destinatario"), { target: { value: "Persona corregida" } });
    fireEvent.submit(formulario());
    await screen.findByText("Registro de envío/entrega confirmado.");
    const posts = solicitarApi.mock.calls.filter(([ruta, opciones]) => esPostEntrega(ruta, opciones));
    expect(posts[1][1].body.get("clave")).not.toBe(primeraClave);
    expect(posts[1][1].body.get("destinatario")).toBe("Persona corregida");
  });
  it("preselecciona documentos, permite desmarcar y congela IDs/hash y fecha real", async () => {
    const docs = [{ id: 8, nombre_archivo: "oficio-uno.pdf", tamano_bytes: 100, sha256: "a".repeat(64) },
      { id: 9, nombre_archivo: "oficio-dos.pdf", tamano_bytes: 200, sha256: "b".repeat(64) }];
    const pendiente = diferida();
    solicitarApi.mockImplementation((ruta, o) => esPostEntrega(ruta, o) ? pendiente.promise
      : Promise.resolve(ruta.endsWith("/documentos-respuesta") ? json({ success: true, documentos: docs }) : historial()));
    render(<SeguimientoEntrega {...props()} />); await abrir();
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Registrar envío/entrega" })));
    const primero = screen.getByRole("checkbox", { name: /oficio-uno/ });
    const segundo = screen.getByRole("checkbox", { name: /oficio-dos/ });
    expect(primero.checked).toBe(true); expect(segundo.checked).toBe(true);
    expect(screen.getByLabelText("Fecha y hora de actuación (Bogotá)").required).toBe(true);
    fireEvent.click(primero);
    fireEvent.click(screen.getByRole("button", { name: "Volver al historial" }));
    fireEvent.click(screen.getByRole("button", { name: "Registrar envío/entrega" }));
    expect(screen.getByRole("checkbox", { name: /oficio-uno/ }).checked).toBe(false);
    fireEvent.submit(formulario());
    const post = solicitarApi.mock.calls.find(([ruta, o]) => esPostEntrega(ruta, o));
    expect(JSON.parse(post[1].body.get("documentos_respuesta"))).toEqual([{ id: 9, sha256: "b".repeat(64) }]);
    expect(post[1].body.get("fecha_actuacion")).toMatch(/^\d{4}-\d\d-\d\dT\d\d:\d\d/);
    await act(async () => pendiente.reject(Object.assign(new Error("Confirmación incierta"), { status: 500 })));
    expect(screen.getByRole("checkbox", { name: /oficio-dos/ }).closest("fieldset").disabled).toBe(true);
    expect(screen.getByRole("button", { name: "Consultar historial" }).disabled).toBe(false);
  });
  it("catalogo fallido no se interpreta vacio; permite reintentar sin enviar", async () => {
    solicitarApi.mockImplementation(ruta => ruta.endsWith("/documentos-respuesta")
      ? Promise.reject(new Error("PDF no disponible")) : Promise.resolve(historial()));
    render(<SeguimientoEntrega {...props()} />); await abrir();
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Registrar envío/entrega" })));
    await screen.findByText("PDF no disponible");
    expect(screen.getByRole("button", { name: "Confirmar envío/entrega" }).disabled).toBe(true);
    expect(screen.queryByText("La respuesta institucional no tiene PDF adjuntos.")).toBeNull();
    solicitarApi.mockResolvedValue(json({ success: true, documentos: [] }));
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Reintentar documentos de respuesta" })));
    await screen.findByText("La respuesta institucional no tiene PDF adjuntos.");
    expect(screen.getByRole("button", { name: "Confirmar envío/entrega" }).disabled).toBe(false);
  });
  it("permite actualizar un catalogo cambiado sin perder el destinatario", async () => {
    render(<SeguimientoEntrega {...props()} />); await abrir(); await completar();
    fireEvent.change(screen.getByLabelText("Destinatario"), { target: { value: "Persona de prueba" } });
    solicitarApi.mockResolvedValue(json({ success: true, documentos: [
      { id: 8, nombre_archivo: "oficio-actualizado.pdf", tamano_bytes: 100, sha256: "c".repeat(64) },
    ] }));
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Recargar lista de PDF" })));
    expect(screen.getByRole("checkbox", { name: /oficio-actualizado/ }).checked).toBe(false);
    expect(screen.getByLabelText("Destinatario").value).toBe("Persona de prueba");
  });
  it("sin 026 conserva historial pero bloquea nuevos registros", async () => {
    solicitarApi.mockResolvedValue(historial([registro], { automatico_disponible: false }));
    render(<SeguimientoEntrega {...props()} />); await abrir();
    expect(screen.getByRole("button", { name: "Registrar envío/entrega" }).disabled).toBe(true);
    expect(screen.getByText(/registro automático requiere activar/)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Abrir evidencia: evidencia.pdf" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Anular registro 1" })).toBeTruthy();
  });
  it("historial admite cinco documentos de respuesta y cinco evidencias con origen visible", async () => {
    const r = { ...registro, evidencias: Array.from({ length: 10 }, (_, i) => ({
      id: i + 1, nombre_archivo: `documento-${i}.pdf`, tamano_bytes: 100, sha256: "a".repeat(64),
      origen: i < 5 ? "documento_respuesta" : "evidencia_adicional",
    })) };
    solicitarApi.mockResolvedValue(historial([r]));
    render(<SeguimientoEntrega {...props("funcionario")} />); await abrir();
    expect(screen.getAllByText("Documento de respuesta")).toHaveLength(5);
    expect(screen.getAllByText("Evidencia adicional")).toHaveLength(5);
    expect(screen.getAllByRole("button", { name: /Abrir evidencia:/ })).toHaveLength(10);
  });
  it("muestra estado vacio sin formulario ni paginacion; abre por accion y devuelve foco", async () => {
    render(<SeguimientoEntrega {...props()} />); await abrir();
    expect(screen.queryByRole("button", { name: "Confirmar envío/entrega" })).toBeNull();
    expect(screen.queryByRole("navigation", { name: "Páginas de entregas" })).toBeNull();
    const abrirBoton = screen.getByRole("button", { name: "Registrar envío/entrega" });
    fireEvent.click(abrirBoton);
    expect(document.activeElement).toBe(screen.getByLabelText("Canal"));
    fireEvent.click(screen.getByRole("button", { name: "Volver al historial" }));
    expect(document.activeElement).toBe(abrirBoton);
    expect(screen.queryByRole("button", { name: "Confirmar envío/entrega" })).toBeNull();
  });
  it("conserva borrador y PDF al volver al historial; permite quitar archivos", async () => {
    render(<SeguimientoEntrega {...props()} />); await abrir(); await completar();
    fireEvent.change(screen.getByLabelText("Resultado"), { target: { value: "entrega_acreditada" } });
    const pdf = new File(["fixture"], "borrador.pdf", { type: "application/pdf" });
    fireEvent.change(screen.getByLabelText("Evidencias PDF (obligatorias)"), { target: { files: [pdf] } });
    await screen.findByText(/borrador\.pdf/);
    fireEvent.change(screen.getByLabelText("Destinatario"), { target: { value: "Otro destinatario ficticio" } });
    fireEvent.click(screen.getByRole("button", { name: "Volver al historial" }));
    fireEvent.click(screen.getByRole("button", { name: "Registrar envío/entrega" }));
    expect(screen.getByLabelText("Destinatario").value).toBe("Otro destinatario ficticio");
    expect(screen.getByLabelText("Fecha y hora de actuación (Bogotá)").value).toBeTruthy();
    expect(screen.getByText(/borrador.pdf/)).toBeTruthy();
    expect(screen.getByLabelText("Evidencias PDF (obligatorias)").required).toBe(false);
    fireEvent.click(screen.getByRole("button", { name: "Quitar PDF seleccionados" }));
    expect(screen.queryByText(/borrador.pdf/)).toBeNull();
    expect(screen.getByLabelText("Evidencias PDF (obligatorias)").required).toBe(false);
    expect(screen.getByLabelText("Evidencias PDF (obligatorias)").getAttribute("aria-required")).toBe("true");
  });
  it("envia PDF conservado tras reabrir el formulario sin exigir nueva seleccion", async () => {
    render(<SeguimientoEntrega {...props()} />); await abrir(); await completar();
    fireEvent.change(screen.getByLabelText("Resultado"), { target: { value: "entrega_acreditada" } });
    const pdf = new File(["fixture"], "conservado.pdf", { type: "application/pdf" });
    fireEvent.change(screen.getByLabelText("Evidencias PDF (obligatorias)"), { target: { files: [pdf] } });
    await screen.findByText(/conservado\.pdf/);
    fireEvent.click(screen.getByLabelText(/Confirmo que la entrega ocurrió/));
    fireEvent.click(screen.getByRole("button", { name: "Volver al historial" }));
    fireEvent.click(screen.getByRole("button", { name: "Registrar envío/entrega" }));
    solicitarApi.mockImplementation((ruta, o) => Promise.resolve(esPostEntrega(ruta, o)
      ? json({ success: true, registro }) : historial([registro])));
    fireEvent.submit(formulario());
    await screen.findByText("Registro de envío/entrega confirmado.");
    const post = solicitarApi.mock.calls.find(([ruta, o]) => esPostEntrega(ruta, o));
    expect(post[1].body.get("archivos").name).toBe("conservado.pdf");
    expect(post[1].body.get("resultado")).toBe("entrega_acreditada");
    const registrar = screen.getByRole("button", { name: "Registrar envío/entrega" });
    await waitFor(() => expect(registrar.isConnected && registrar.disabled).toBe(true));
  });
  it("carga solo al abrir; funcionario consulta sin registrar ni anular", async () => {
    solicitarApi.mockResolvedValue(historial([registro]));
    render(<SeguimientoEntrega {...props("funcionario")} />);
    expect(solicitarApi).not.toHaveBeenCalled();
    await abrir();
    expect(screen.getByText(/no envía correos/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Confirmar envío/ })).toBeNull();
    expect(screen.queryByRole("button", { name: /Anular registro/ })).toBeNull();
    expect(screen.getByRole("heading", { name: "Entrega acreditada" })).toBeTruthy();
  });
  it("precompleta datos editables y exige PDF y observaciones segun resultado", async () => {
    render(<SeguimientoEntrega {...props()} />); await abrir(); await completar();
    expect(screen.getByLabelText("Correo de destino").value).toBe("fixture@example.test");
    expect(screen.getByLabelText("Destinatario").value).toBe("Persona ficticia");
    fireEvent.change(screen.getByLabelText("Resultado"), { target: { value: "entrega_acreditada" } });
    const evidencia = screen.getByLabelText("Evidencias PDF (obligatorias)");
    expect(evidencia.required).toBe(false);
    expect(evidencia.getAttribute("aria-required")).toBe("true");
    fireEvent.submit(formulario());
    expect(screen.getByRole("alert").textContent).toContain("Acreditar requiere evidencia");
    expect(formulario().isConnected).toBe(true);
    expect(solicitarApi).toHaveBeenCalledTimes(2);
    fireEvent.change(screen.getByLabelText("Resultado"), { target: { value: "intento_fallido" } });
    expect(screen.getByLabelText("Observaciones (obligatorias)").required).toBe(true);
    fireEvent.change(screen.getByLabelText("Canal"), { target: { value: "presencial" } });
    expect(screen.getByLabelText("Lugar o dirección de entrega").value).toBe("");
  });
  it("conserva el destino editado por cada canal y muestra el resumen de preparación", async () => {
    render(<SeguimientoEntrega {...props()} />); await abrir(); await completar();
    const destino = screen.getByLabelText("Correo de destino");
    fireEvent.change(destino, { target: { value: "nuevo@example.test" } });
    fireEvent.change(screen.getByLabelText("Canal"), { target: { value: "presencial" } });
    const presencial = screen.getByLabelText("Lugar o dirección de entrega");
    fireEvent.change(presencial, { target: { value: "Ventanilla principal" } });
    fireEvent.change(screen.getByLabelText("Canal"), { target: { value: "correo_electronico" } });
    expect(screen.getByLabelText("Correo de destino").value).toBe("nuevo@example.test");
    fireEvent.change(screen.getByLabelText("Canal"), { target: { value: "presencial" } });
    expect(screen.getByLabelText("Lugar o dirección de entrega").value).toBe("Ventanilla principal");
    expect(screen.getByText("Formulario listo para confirmar")).toBeTruthy();
    expect(screen.getByText(/Datos del destinatario y destino completo/)).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Resultado"), { target: { value: "entrega_acreditada" } });
    expect(screen.getByText("Revisión antes de confirmar")).toBeTruthy();
    expect(screen.getByText(/Constancia de recepción adjunta pendiente/)).toBeTruthy();
  });
  it("identifica el lugar de entrega cuando el canal es presencial", async () => {
    solicitarApi.mockResolvedValue(historial([{ ...registro, canal: "presencial", destino: "Ventanilla principal" }]));
    render(<SeguimientoEntrega {...props("funcionario")} />); await abrir();
    expect(screen.getByText("Lugar de entrega")).toBeTruthy();
    expect(screen.getByText("Ventanilla principal")).toBeTruthy();
    expect(screen.queryByText("Destino", { selector: "dt" })).toBeNull();
  });
  it("requiere confirmación explícita para acreditar la entrega", async () => {
    render(<SeguimientoEntrega {...props()} />); await abrir(); await completar();
    const archivo = new File(["constancia"], "constancia.pdf", { type: "application/pdf" });
    fireEvent.change(screen.getByLabelText("Resultado"), { target: { value: "entrega_acreditada" } });
    fireEvent.change(screen.getByLabelText("Evidencias PDF (obligatorias)"), { target: { files: [archivo] } });
    await screen.findByText(/constancia\.pdf/);
    fireEvent.submit(formulario());
    expect(screen.getByRole("alert").textContent).toContain("Confirma que la entrega ocurrió");
    expect(solicitarApi.mock.calls.some(([ruta, o]) => esPostEntrega(ruta, o))).toBe(false);
    fireEvent.click(screen.getByLabelText(/Confirmo que la entrega ocurrió/));
    expect(screen.getByText(/Confirmación del operador completo/)).toBeTruthy();
  });
  it.each([
    [new File(["x"], "imagen.png")],
    [new File([new Uint8Array(10 * 1024 * 1024 + 1)], "grande.pdf")],
    Array.from({ length: 6 }, () => new File(["x"], "evidencia.pdf")),
  ])("rechaza archivos fuera de limites sin enviar: %s", async (...archivos) => {
    render(<SeguimientoEntrega {...props()} />); await abrir(); await completar();
    fireEvent.change(screen.getByLabelText("Evidencias PDF (opcionales)"), { target: { files: archivos } });
    fireEvent.submit(formulario());
    expect(screen.getByRole("alert").textContent).toMatch(/PDF|10 MB|máximo/);
    expect(solicitarApi.mock.calls.some(([ruta, o]) => esPostEntrega(ruta, o))).toBe(false);
  });
  it("bloquea doble envio y reintenta exactamente FormData/UUID/PDF tras incertidumbre", async () => {
    const pendiente = diferida(); const p = props();
    solicitarApi.mockImplementation((ruta, opciones) => esPostEntrega(ruta, opciones) ? pendiente.promise : Promise.resolve(historial()));
    render(<SeguimientoEntrega {...p} />); await abrir(); await completar();
    const pdf = new File(["fixture"], "evidencia.pdf", { type: "application/pdf" });
    fireEvent.change(screen.getByLabelText("Evidencias PDF (opcionales)"), { target: { files: [pdf] } });
    await screen.findByText(/evidencia\.pdf/);
    await waitFor(() => expect(screen.getByLabelText("Evidencias PDF (opcionales)").disabled).toBe(false));
    const form = formulario();
    fireEvent.submit(form); fireEvent.submit(form);
    expect(solicitarApi.mock.calls.filter(([ruta, o]) => esPostEntrega(ruta, o))).toHaveLength(1);
    expect(screen.getByLabelText("Canal").disabled).toBe(true);
    expect(screen.getByRole("button", { name: "Volver al historial" }).disabled).toBe(true);
    expect(p.alProceso).toHaveBeenCalledWith(true);
    await act(async () => pendiente.reject(Object.assign(new Error("Resultado incierto"), { status: 500 })));
    expect(screen.getByLabelText("Canal").disabled).toBe(true);
    expect(screen.getByRole("button", { name: "Consultar historial" }).disabled).toBe(false);
    const datos = solicitarApi.mock.calls.find(([ruta, o]) => esPostEntrega(ruta, o))[1].body;
    expect(datos.has("fecha_actuacion")).toBe(true);
    expect(datos.get("version")).toBe("3");
    expect(datos.get("documentos_respuesta")).toBe("[]");
    expect(datos.get("archivos").name).toBe("evidencia.pdf");
    solicitarApi.mockImplementation((ruta, o) => Promise.resolve(esPostEntrega(ruta, o)
      ? json({ success: true, registro: { ...registro, resultado: "enviado" } }) : historial()));
    fireEvent.submit(form);
    await screen.findByText("Registro de envío/entrega confirmado.");
    expect(screen.queryByRole("button", { name: "Confirmar envío/entrega" })).toBeNull();
    const titulo = screen.getByRole("heading", { name: "Envío y entrega de la respuesta" });
    await waitFor(() => expect(document.activeElement).toBe(titulo));
    const posts = solicitarApi.mock.calls.filter(([ruta, o]) => esPostEntrega(ruta, o));
    expect(posts[1][1].body).toBe(datos);
    expect(p.alProceso).toHaveBeenLastCalledWith(false);
  });
  it("muestra 503 sin formulario; fallo definitivo permite corregir datos", async () => {
    solicitarApi.mockRejectedValueOnce(Object.assign(new Error("Falta migración 025"), { status: 503 }));
    render(<SeguimientoEntrega {...props()} />);
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Ver seguimiento de entrega" })));
    expect(screen.getByRole("alert").textContent).toBe("Falta migración 025");
    expect(screen.queryByRole("button", { name: "Confirmar envío/entrega" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Actualizar entregas" }));
    await screen.findByText(/Seguimiento:/); await completar();
    solicitarApi.mockRejectedValueOnce(Object.assign(new Error("Destino inválido"), { status: 400 }));
    fireEvent.submit(formulario());
    await screen.findByText("Destino inválido");
    expect(screen.getByLabelText("Canal").disabled).toBe(false);
  });
  it("acreditacion bloquea registro; anula con motivo, conserva tarjeta y evidencia", async () => {
    solicitarApi.mockResolvedValue(historial([registro]));
    render(<SeguimientoEntrega {...props("administrador")} />); await abrir();
    expect(screen.queryByRole("button", { name: "Confirmar envío/entrega" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Anular registro 1" }));
    expect(document.activeElement).toBe(screen.getByLabelText("Motivo de anulación"));
    fireEvent.change(screen.getByLabelText("Motivo de anulación"), { target: { value: "  Corrección ficticia documentada.  " } });
    const anulado = { ...registro, anulado_en_utc: "2026-01-06 15:00:00.000000", anulador_nombre: "Actor ficticio",
      motivo_anulacion: "Corrección ficticia documentada." };
    solicitarApi.mockImplementation((ruta, o) => Promise.resolve(esPostEntrega(ruta, o)
      ? json({ success: true, registro: anulado }) : historial([anulado], { resumen: "pendiente_de_envio" })));
    fireEvent.submit(screen.getByRole("button", { name: "Confirmar anulación" }).closest("form"));
    await screen.findByText("Anulación confirmada. La evidencia se conserva.");
    await screen.findByRole("button", { name: "Registrar envío/entrega" });
    expect(await screen.findByText(/· Anulado/)).toBeTruthy();
    expect(await screen.findByRole("button", { name: "Abrir evidencia: evidencia.pdf" })).toBeTruthy();
    const post = solicitarApi.mock.calls.find(([ruta, o]) => esPostEntrega(ruta, o));
    expect(post[0]).toContain("/1/anulacion");
    expect(JSON.parse(post[1].body)).toEqual({ motivo: "Corrección ficticia documentada." });
  });
  it("comunica la transición a Entregado y notifica al padre", async () => {
    const alEntregaConfirmada = vi.fn();
    render(<SeguimientoEntrega {...props()} alEntregaConfirmada={alEntregaConfirmada} />); await abrir(); await completar();
    const confirmado = { ...registro, resultado: "entrega_acreditada" };
    solicitarApi.mockImplementation((ruta, opciones) => esPostEntrega(ruta, opciones)
      ? json({ success: true, estado: "Entregado", registro: confirmado })
      : Promise.resolve(historial()));
    const archivo = new File(["constancia"], "constancia.pdf", { type: "application/pdf" });
    fireEvent.change(screen.getByLabelText("Resultado"), { target: { value: "entrega_acreditada" } });
    fireEvent.change(screen.getByLabelText("Evidencias PDF (obligatorias)"), { target: { files: [archivo] } });
    await screen.findByText(/constancia\.pdf/);
    fireEvent.click(screen.getByLabelText(/Confirmo que la entrega ocurrió/));
    fireEvent.submit(formulario());
    await screen.findByText("Entrega final acreditada. El radicado quedó en estado Entregado.");
    expect(alEntregaConfirmada).toHaveBeenCalledWith("Entregado");
  });
  it("paginas de 25 y callback parental cambiante no recargan innecesariamente", async () => {
    const p = props("funcionario");
    solicitarApi.mockResolvedValue(historial([registro], { total: 26, paginas: 2 }));
    const vista = render(<SeguimientoEntrega {...p} />); await abrir();
    vista.rerender(<SeguimientoEntrega {...p} alPerderAcceso={vi.fn()} />);
    expect(solicitarApi).toHaveBeenCalledTimes(1);
    solicitarApi.mockResolvedValue(historial([registro], { total: 26, paginas: 2, pagina: 2 }));
    fireEvent.click(screen.getByRole("button", { name: "Siguiente" }));
    await waitFor(() => expect(solicitarApi.mock.calls.at(-1)[0]).toContain("?pagina=2"));
  });
  it("PDF autenticado y URLs liberadas al desmontar", async () => {
    solicitarApi.mockResolvedValue(historial([registro]));
    const vista = render(<SeguimientoEntrega {...props("funcionario")} />); await abrir();
    solicitarApi.mockResolvedValue({ blob: async () => new Blob(["fixture"], { type: "application/pdf" }) });
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Abrir evidencia: evidencia.pdf" })));
    expect(screen.getByRole("link", { name: "evidencia.pdf" }).getAttribute("href")).toBe("blob:evidencia");
    expect(solicitarApi.mock.calls.at(-1)[0]).toContain("/1/evidencias/1");
    vista.unmount(); expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:evidencia");
  });
  it("historial mal formado es error explicito, nunca ausencia de entregas", async () => {
    solicitarApi.mockResolvedValue(historial([{ ...registro, evidencias: null }]));
    render(<SeguimientoEntrega {...props()} />);
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Ver seguimiento de entrega" })));
    expect(screen.getByRole("alert").textContent).toBe("Historial de entrega inválido.");
    expect(screen.queryByText("No hay registros de envío o entrega.")).toBeNull();
  });
  it("confirmacion incompleta no informa exito y conserva intento para replay", async () => {
    render(<SeguimientoEntrega {...props()} />); await abrir(); await completar();
    solicitarApi.mockResolvedValueOnce(json({ success: true, registro: { id: 1 } }));
    await act(async () => fireEvent.submit(formulario()));
    expect(screen.getByRole("alert").textContent).toContain("Confirmación incompleta");
    expect(screen.queryByText("Registro de envío/entrega confirmado.")).toBeNull();
    expect(screen.getByRole("button", { name: "Reintentar registro" })).toBeTruthy();
  });
  it("perdida de permiso durante consulta se comunica al padre", async () => {
    const p = props(); p.alPerderAcceso.mockReturnValue(true);
    const error = Object.assign(new Error("Sin acceso"), { status: 404 });
    solicitarApi.mockRejectedValue(error);
    render(<SeguimientoEntrega {...p} />);
    fireEvent.click(screen.getByRole("button", { name: "Ver seguimiento de entrega" }));
    await waitFor(() => expect(p.alPerderAcceso).toHaveBeenCalledWith(error));
  });
  it("descarta descargas y GET tardios tras desmontar", async () => {
    solicitarApi.mockResolvedValue(historial([registro]));
    const vista = render(<SeguimientoEntrega {...props("funcionario")} />); await abrir();
    const lenta = diferida(); solicitarApi.mockReturnValue(lenta.promise);
    fireEvent.click(screen.getByRole("button", { name: "Abrir evidencia: evidencia.pdf" }));
    vista.unmount();
    await act(async () => lenta.resolve({ blob: async () => new Blob(["fixture"]) }));
    expect(URL.createObjectURL).not.toHaveBeenCalled();
    const get = diferida(); solicitarApi.mockReturnValue(get.promise);
    const otra = render(<SeguimientoEntrega {...props()} />);
    fireEvent.click(screen.getByRole("button", { name: "Ver seguimiento de entrega" }));
    otra.unmount();
    await act(async () => get.resolve(historial([registro])));
    expect(screen.queryByText(/Seguimiento:/)).toBeNull();
  });
});
