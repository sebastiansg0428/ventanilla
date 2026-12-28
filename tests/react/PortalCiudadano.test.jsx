import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import Aplicacion from "../../src/Aplicacion.jsx";
import { PortalCiudadano } from "../../src/paginas/PortalCiudadano.jsx";
import { solicitarApi } from "../../src/servicios/api.js";

vi.mock("../../src/servicios/api.js", () => ({ solicitarApi: vi.fn() }));

const estadoRespondido = {
  numero_radicado: "RAD-20261203-0001",
  estado: "Respondido",
  respuesta_disponible: true,
  documentos: [{ id: 9, nombre_archivo: "respuesta.pdf" }],
  hitos: [
    { codigo: "radicado_recibido", titulo: "Radicado recibido", estado: "completado", fecha: "2026-12-03 14:00:00.000000" },
    { codigo: "en_tramite", titulo: "En trámite", estado: "completado", dependencia: "Planeación", fecha: "2026-12-03 14:00:00.000000" },
    { codigo: "respuesta_emitida", titulo: "Respuesta emitida", estado: "completado", fecha: "2026-12-03 15:00:00.000000" },
    { codigo: "entregado", titulo: "Entregado", estado: "pendiente", fecha: null },
  ],
};

function json(resultado) {
  return { json: async () => resultado };
}

function estadoEntregado() {
  return {
    ...estadoRespondido,
    estado: "Entregado",
    hitos: estadoRespondido.hitos.map(hito => hito.codigo === "entregado"
      ? { ...hito, estado: "completado", fecha: "2026-12-03 16:00:00.000000" }
      : hito),
  };
}

beforeEach(() => {
  window.history.pushState({}, "", "/consultar.html?radicado=RAD-20261203-0001");
  sessionStorage.clear();
  solicitarApi.mockReset();
});

let clicEnlaceDescarga;

beforeEach(() => {
  clicEnlaceDescarga = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
});

afterEach(() => {
  clicEnlaceDescarga?.mockRestore();
});

describe("PortalCiudadano", () => {
  it("normaliza el radicado al escribir y limita el valor a 17 caracteres", () => {
    render(<PortalCiudadano />);
    const input = screen.getByLabelText("Número de radicado");

    expect(input.getAttribute("aria-describedby")).toBe("portal-radicado-ayuda");
    expect(input.getAttribute("placeholder")).toBe("RAD-YYYYMMDD-NNNN");
    expect(screen.getByText(/Revisa con cuidado la fecha y los últimos cuatro números/)).toBeTruthy();
    fireEvent.change(input, { target: { value: "rad-2026 1204-0063!!extra" } });

    expect(input.value).toBe("RAD-20261204-0063");
    expect(input.value).toHaveLength(17);
  });

  it("normaliza el radicado precargado desde la URL", () => {
    window.history.pushState({}, "", "/consultar.html?radicado=%20rad-2026%201204-0063!!");

    render(<PortalCiudadano />);

    expect(screen.getByLabelText("Número de radicado").value).toBe("RAD-20261204-0063");
  });

  it("usa el número del QR una sola vez y aparece vacío al recargar", () => {
    const { unmount } = render(<Aplicacion />);
    expect(screen.getByLabelText("Número de radicado").value).toBe("RAD-20261203-0001");
    expect(window.location.pathname + window.location.search).toBe("/consultar.html?radicado");

    unmount();
    render(<Aplicacion />);

    expect(screen.getByLabelText("Número de radicado").value).toBe("");
    expect(screen.getByRole("heading", { level: 1, name: "Consulta tu radicado" })).toBeTruthy();
  });

  it("muestra un error claro y no consulta con un radicado inválido", async () => {
    render(<PortalCiudadano />);
    const input = screen.getByLabelText("Número de radicado");
    fireEvent.change(input, { target: { value: "RAD-20261204-006" } });
    fireEvent.change(screen.getByLabelText("PIN de consulta"), { target: { value: "12345678" } });
    const formulario = screen.getByRole("button", { name: "Consultar estado" }).closest("form");

    fireEvent.submit(formulario);

    const alerta = await screen.findByRole("alert");
    expect(alerta.textContent).toContain("RAD-YYYYMMDD-NNNN");
    expect(formulario.noValidate).toBe(true);
    expect(document.activeElement).toBe(input);
    expect(solicitarApi).not.toHaveBeenCalled();
  });

  it("muestra un error claro y no consulta con un PIN inválido", async () => {
    render(<PortalCiudadano />);
    const input = screen.getByLabelText("PIN de consulta");
    fireEvent.change(input, { target: { value: "123" } });
    const formulario = screen.getByRole("button", { name: "Consultar estado" }).closest("form");

    fireEvent.submit(formulario);

    const alerta = await screen.findByRole("alert");
    expect(alerta.textContent).toContain("8 dígitos");
    expect(document.activeElement).toBe(input);
    expect(solicitarApi).not.toHaveBeenCalled();
  });

  it("oculta el PIN inicialmente en un campo de contraseña", () => {
    render(<PortalCiudadano />);
    const input = screen.getByLabelText("PIN de consulta");

    expect(input.type).toBe("password");
    expect(screen.queryByRole("button", { name: /Mostrar PIN|Ocultar PIN/ })).toBeNull();
  });

  it("pide al navegador no rellenar los campos con credenciales guardadas", () => {
    render(<PortalCiudadano />);

    expect(screen.getByLabelText("Número de radicado").getAttribute("autocomplete")).toBe("off");
    expect(screen.getByLabelText("PIN de consulta").getAttribute("autocomplete")).toBe("one-time-code");
  });

  it("presenta la estructura institucional del portal", () => {
    const { container } = render(<PortalCiudadano />);

    expect(container.querySelector("main.portal-ciudadano")).toBeTruthy();
    expect(container.querySelector("header.portal-ciudadano-cabecera")).toBeTruthy();
    expect(container.querySelector("footer.portal-ciudadano-pie")).toBeTruthy();
    expect(container.textContent).toContain("Alcaldía Municipal");
    expect(container.textContent).toContain("Ventanilla Única de Atención Ciudadana");
    expect(screen.getByRole("heading", { level: 1, name: "Consulta tu radicado" })).toBeTruthy();
    expect(screen.getByAltText("Escudo del municipio de Miranda")).toBeTruthy();
    expect(screen.getByText(/Acércate a la Ventanilla Única/)).toBeTruthy();
    expect(container.textContent).toContain("La sesión dura 15 minutos");
  });

  it("desplaza al detalle y enfoca su título después de consultar correctamente", async () => {
    const scrollIntoView = vi.fn();
    const scrollIntoViewOriginal = HTMLElement.prototype.scrollIntoView;
    Object.defineProperty(HTMLElement.prototype, "scrollIntoView", {
      configurable: true,
      writable: true,
      value: scrollIntoView,
    });
    solicitarApi.mockResolvedValueOnce(json({
      success: true,
      token: "token",
      expira_en: "2026-12-03T20:00:00.000Z",
      estado: estadoRespondido,
    }));

    try {
      render(<PortalCiudadano />);
      fireEvent.change(screen.getByLabelText("PIN de consulta"), { target: { value: "12345678" } });
      fireEvent.submit(screen.getByRole("button", { name: "Consultar estado" }).closest("form"));

      const titulo = await screen.findByRole("heading", { name: "RAD-20261203-0001" });
      await waitFor(() => expect(scrollIntoView).toHaveBeenCalledWith({ behavior: "smooth", block: "start" }));
      await waitFor(() => expect(document.activeElement).toBe(titulo));
    } finally {
      if (scrollIntoViewOriginal) {
        Object.defineProperty(HTMLElement.prototype, "scrollIntoView", {
          configurable: true,
          writable: true,
          value: scrollIntoViewOriginal,
        });
      } else {
        delete HTMLElement.prototype.scrollIntoView;
      }
    }
  });

  it("no desplaza al detalle cuando la consulta falla", async () => {
    const scrollIntoView = vi.fn();
    const scrollIntoViewOriginal = HTMLElement.prototype.scrollIntoView;
    Object.defineProperty(HTMLElement.prototype, "scrollIntoView", {
      configurable: true,
      writable: true,
      value: scrollIntoView,
    });
    solicitarApi.mockRejectedValueOnce(Object.assign(new Error("PIN inválido"), { status: 401 }));

    try {
      render(<PortalCiudadano />);
      fireEvent.change(screen.getByLabelText("PIN de consulta"), { target: { value: "12345678" } });
      fireEvent.submit(screen.getByRole("button", { name: "Consultar estado" }).closest("form"));

      await screen.findByRole("alert");
      expect(scrollIntoView).not.toHaveBeenCalled();
      expect(screen.queryByRole("heading", { name: "RAD-20261203-0001" })).toBeNull();
    } finally {
      if (scrollIntoViewOriginal) {
        Object.defineProperty(HTMLElement.prototype, "scrollIntoView", {
          configurable: true,
          writable: true,
          value: scrollIntoViewOriginal,
        });
      } else {
        delete HTMLElement.prototype.scrollIntoView;
      }
    }
  });

  it("consulta con radicado y PIN, muestra solo hitos públicos y conserva el token en memoria", async () => {
    solicitarApi.mockResolvedValueOnce(json({
      success: true,
      token: "token-privado-de-prueba",
      expira_en: "2026-12-03T20:00:00.000Z",
      estado: estadoRespondido,
    }));
    render(<PortalCiudadano />);

    expect(screen.getByDisplayValue("RAD-20261203-0001")).toBeTruthy();
    fireEvent.change(screen.getByLabelText("PIN de consulta"), { target: { value: "12345678" } });
    fireEvent.submit(screen.getByRole("button", { name: "Consultar estado" }).closest("form"));

    await screen.findByRole("heading", { name: "RAD-20261203-0001" });
    expect(screen.getByText("Radicado recibido")).toBeTruthy();
    expect(screen.getByText("En trámite")).toBeTruthy();
    expect(screen.getByText("Respuesta emitida")).toBeTruthy();
    expect(screen.getByText("Entregado")).toBeTruthy();
    expect(screen.queryByText(/observaciones internas/i)).toBeNull();
    const horas = screen.getAllByRole("time");
    expect(horas).toHaveLength(2);
    expect(horas[0].textContent).toContain(new Intl.DateTimeFormat("es-CO", {
      dateStyle: "medium",
      timeStyle: "short",
      timeZone: "America/Bogota",
    }).format(new Date("2026-12-03T14:00:00-05:00")));
    expect(within(screen.getByRole("heading", { name: "En trámite" }).closest("li")).queryByRole("time")).toBeNull();
    expect(within(screen.getByRole("heading", { name: "Entregado" }).closest("li")).queryByRole("time")).toBeNull();
    expect(screen.getByRole("status").textContent).toMatch(/Consulta pública activa hasta/);
    expect(screen.getByRole("button", { name: "Actualizar estado" }).classList.contains("entregas-boton--primario")).toBe(true);
    expect(screen.getByRole("button", { name: "Consultar otro radicado" }).classList.contains("entregas-boton--secundario")).toBe(true);
    expect(sessionStorage.getItem("ventanilla.sesion")).toBeNull();
    expect(solicitarApi).toHaveBeenCalledWith("/api/public/portal/acceso", expect.objectContaining({ requiereSesion: false }));
    expect(screen.queryByRole("checkbox")).toBeNull();
  });

  it("muestra seguimiento sin respuesta ni acuse para un externo informativo", async () => {
    solicitarApi.mockResolvedValueOnce(json({
      success: true,
      token: "token-informativo",
      expira_en: "2026-12-03T20:00:00.000Z",
      estado: {
        numero_radicado: "RAD-20261203-0001",
        estado: "Recibido",
        requiere_respuesta: false,
        respuesta_disponible: false,
        documentos: [],
        hitos: [
          { codigo: "radicado_recibido", titulo: "Radicado recibido", estado: "completado", fecha: "2026-12-03 14:00:00.000000" },
          { codigo: "en_tramite", titulo: "En trámite", estado: "actual", fecha: "2026-12-03 14:00:00.000000" },
        ],
      },
    }));
    render(<PortalCiudadano />);
    fireEvent.change(screen.getByLabelText("PIN de consulta"), { target: { value: "12345678" } });
    fireEvent.submit(screen.getByRole("button", { name: "Consultar estado" }).closest("form"));

    await screen.findByRole("heading", { name: "RAD-20261203-0001" });
    expect(screen.getByText(/es informativo/i)).toBeTruthy();
    expect(screen.queryByText("Respuesta emitida")).toBeNull();
    expect(screen.queryByRole("button", { name: /acuse|confirmar recepción/i })).toBeNull();
  });

  it("no permite confirmar digitalmente una respuesta que no tiene PDF", async () => {
    const sinDocumentos = { ...estadoRespondido, documentos: [] };
    solicitarApi.mockResolvedValueOnce(json({
      success: true,
      token: "token",
      expira_en: "2026-12-03T20:00:00.000Z",
      estado: sinDocumentos,
    }));
    render(<PortalCiudadano />);
    fireEvent.change(screen.getByLabelText("PIN de consulta"), { target: { value: "12345678" } });
    fireEvent.submit(screen.getByRole("button", { name: "Consultar estado" }).closest("form"));
    await screen.findByRole("heading", { name: "RAD-20261203-0001" });

    expect(screen.getByText(/La confirmación digital no está disponible/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: /confirmar recepción/i })).toBeNull();
    expect(solicitarApi.mock.calls.some(([ruta]) => ruta === "/api/public/portal/acuse")).toBe(false);
    expect(solicitarApi.mock.calls.some(([ruta]) => ruta.includes("/respuesta/"))).toBe(false);
  });

  it("descarga primero, confirma automáticamente el acuse y libera el ObjectURL", async () => {
    const crearUrl = vi.fn(() => "blob:respuesta");
    const liberarUrl = vi.fn();
    vi.stubGlobal("URL", { ...URL, createObjectURL: crearUrl, revokeObjectURL: liberarUrl });
    solicitarApi
      .mockResolvedValueOnce(json({ success: true, token: "token", expira_en: "2026-12-03T20:00:00.000Z", estado: estadoRespondido }))
      .mockResolvedValueOnce({ blob: async () => new Blob(["pdf"], { type: "application/pdf" }) })
      .mockResolvedValueOnce(json({ success: true, estado: estadoEntregado(), acuse: { id: 4 } }));
    render(<PortalCiudadano />);
    fireEvent.change(screen.getByLabelText("PIN de consulta"), { target: { value: "12345678" } });
    fireEvent.submit(screen.getByRole("button", { name: "Consultar estado" }).closest("form"));
    const documento = await screen.findByText("respuesta.pdf");
    fireEvent.click(within(documento.closest("li")).getByRole("button", { name: "Descargar y confirmar recepción" }));
    await waitFor(() => expect(solicitarApi).toHaveBeenCalledWith("/api/public/portal/respuesta/9", expect.objectContaining({
      requiereSesion: false,
      headers: expect.objectContaining({ Authorization: "Bearer token" }),
    })));
    expect(solicitarApi.mock.calls.map(([ruta]) => ruta)).toEqual([
      "/api/public/portal/acceso",
      "/api/public/portal/respuesta/9",
      "/api/public/portal/acuse",
    ]);
    expect(crearUrl).toHaveBeenCalled();
    expect(clicEnlaceDescarga).toHaveBeenCalledTimes(1);
    await new Promise(resolve => setTimeout(resolve, 0));
    expect(liberarUrl).toHaveBeenCalledWith("blob:respuesta");
  });

  it("conserva la misma Idempotency-Key y reintenta el acuse sin descargar otra vez", async () => {
    const falloRed = new Error("La red no respondió");
    solicitarApi
      .mockResolvedValueOnce(json({ success: true, token: "token", expira_en: "2026-12-03T20:00:00.000Z", estado: estadoRespondido }))
      .mockResolvedValueOnce({ blob: async () => new Blob(["pdf"], { type: "application/pdf" }) })
      .mockRejectedValueOnce(falloRed)
      .mockResolvedValueOnce(json({ success: true, estado: estadoEntregado(), acuse: { id: 5 } }));
    render(<PortalCiudadano />);
    fireEvent.change(screen.getByLabelText("PIN de consulta"), { target: { value: "12345678" } });
    fireEvent.submit(screen.getByRole("button", { name: "Consultar estado" }).closest("form"));
    await screen.findByRole("heading", { name: "RAD-20261203-0001" });
    const boton = () => screen.getByRole("button", { name: "Descargar y confirmar recepción" });
    fireEvent.click(boton());
    await screen.findByRole("alert");
    const primeraClave = solicitarApi.mock.calls.find(([ruta]) => ruta === "/api/public/portal/acuse")[1].headers["Idempotency-Key"];
    expect(primeraClave).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i);

    fireEvent.click(screen.getByRole("button", { name: "Reintentar confirmación de recepción" }));
    await screen.findByText("Acuse digital registrado. El radicado quedó entregado.");
    const claves = solicitarApi.mock.calls.filter(([ruta]) => ruta === "/api/public/portal/acuse").map(([, opciones]) => opciones.headers["Idempotency-Key"]);
    expect(claves).toEqual([primeraClave, primeraClave]);
    expect(solicitarApi.mock.calls.some(([ruta]) => ruta === "/api/public/portal/respuesta/9")).toBe(true);
    expect(solicitarApi.mock.calls.filter(([ruta]) => ruta === "/api/public/portal/respuesta/9")).toHaveLength(1);
    expect(clicEnlaceDescarga).toHaveBeenCalledTimes(1);
  });

  it("no anuncia una respuesta sin publicar", async () => {
    solicitarApi.mockResolvedValueOnce(json({
      success: true, token: "token", expira_en: "2026-12-22T20:00:00.000Z",
      estado: { ...estadoRespondido, estado: "Recibido", respuesta_disponible: false, documentos: [], respuesta_pendiente_publicacion: true },
    }));
    render(<PortalCiudadano />);
    fireEvent.change(screen.getByLabelText("PIN de consulta"), { target: { value: "12345678" } });
    fireEvent.click(screen.getByRole("button", { name: "Consultar estado" }));

    await screen.findByText("Recibido");
    expect(screen.queryByText(/no está publicada/)).toBeNull();
    expect(screen.queryByText("Respuesta disponible")).toBeNull();
  });

  it("descarga directamente si el radicado ya está entregado", async () => {
    solicitarApi
      .mockResolvedValueOnce(json({ success: true, token: "token", expira_en: "2026-12-03T20:00:00.000Z", estado: estadoEntregado() }))
      .mockResolvedValueOnce({ blob: async () => new Blob(["pdf"], { type: "application/pdf" }) });
    render(<PortalCiudadano />);
    fireEvent.change(screen.getByLabelText("PIN de consulta"), { target: { value: "12345678" } });
    fireEvent.submit(screen.getByRole("button", { name: "Consultar estado" }).closest("form"));
    const documento = await screen.findByText("respuesta.pdf");
    fireEvent.click(within(documento.closest("li")).getByRole("button", { name: "Descargar PDF de respuesta" }));
    await waitFor(() => expect(solicitarApi).toHaveBeenCalledWith("/api/public/portal/respuesta/9", expect.anything()));
    expect(solicitarApi.mock.calls.some(([ruta]) => ruta === "/api/public/portal/acuse")).toBe(false);
    expect(clicEnlaceDescarga).toHaveBeenCalledTimes(1);
  });

  it("convierte la fecha UTC de Entregado a la hora local de Bogotá", async () => {
    const estado = {
      ...estadoEntregado(),
      hitos: estadoEntregado().hitos.map(hito => hito.codigo === "entregado"
        ? { ...hito, fecha: "2026-12-04 20:35:00.000000" }
        : hito),
    };
    solicitarApi.mockResolvedValueOnce(json({
      success: true,
      token: "token",
      expira_en: "2026-12-04T20:48:00.000Z",
      estado,
    }));
    render(<PortalCiudadano />);
    fireEvent.change(screen.getByLabelText("PIN de consulta"), { target: { value: "12345678" } });
    fireEvent.submit(screen.getByRole("button", { name: "Consultar estado" }).closest("form"));

    const hitoEntregado = await screen.findByRole("heading", { name: "Entregado" });
    const hora = within(hitoEntregado.closest("li")).getByRole("time");
    const esperada = new Intl.DateTimeFormat("es-CO", {
      dateStyle: "medium",
      timeStyle: "short",
      timeZone: "America/Bogota",
    }).format(new Date("2026-12-04T20:35:00Z"));
    expect(hora.textContent).toContain(esperada);
    expect(hora.textContent).not.toContain("8:35 p. m.");
    expect(hora.getAttribute("dateTime")).toBe("2026-12-04T20:35:00.000000Z");
  });

  async function consultarCon(estado) {
    solicitarApi.mockResolvedValueOnce(json({
      success: true, token: "token", expira_en: "2026-12-03T20:00:00.000Z", estado,
    }));
    render(<PortalCiudadano />);
    fireEvent.change(screen.getByLabelText("PIN de consulta"), { target: { value: "12345678" } });
    fireEvent.submit(screen.getByRole("button", { name: "Consultar estado" }).closest("form"));
    return screen.findByRole("heading", { name: "RAD-20261203-0001" });
  }

  it("reemplaza el formulario por el resultado y vuelve con los campos vacíos", async () => {
    await consultarCon(estadoRespondido);
    expect(screen.queryByLabelText("PIN de consulta")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Consultar otro radicado" }));

    const radicado = screen.getByLabelText("Número de radicado");
    expect(radicado.value).toBe("");
    expect(screen.getByLabelText("PIN de consulta").value).toBe("");
    expect(document.activeElement).toBe(radicado);
    expect(screen.queryByRole("heading", { name: "RAD-20261203-0001" })).toBeNull();
  });

  it("conserva lo escrito cuando el servidor rechaza el ingreso", async () => {
    solicitarApi.mockRejectedValueOnce(Object.assign(new Error("Radicado o PIN no validos."), { status: 401 }));
    render(<PortalCiudadano />);
    fireEvent.change(screen.getByLabelText("PIN de consulta"), { target: { value: "12345678" } });
    const formulario = screen.getByRole("button", { name: "Consultar estado" }).closest("form");
    fireEvent.submit(formulario);

    expect(formulario.contains(await screen.findByRole("alert"))).toBe(true);
    expect(screen.getByLabelText("Número de radicado").value).toBe("RAD-20261203-0001");
    expect(screen.getByLabelText("PIN de consulta").value).toBe("12345678");
  });

  it.each([
    ["Actualizar estado", "/api/public/portal/estado"],
    ["Descargar y confirmar recepción", "/api/public/portal/respuesta/9"],
  ])("vuelve al formulario si la sesión expira al pulsar «%s»", async (nombre, ruta) => {
    await consultarCon(estadoRespondido);
    solicitarApi.mockRejectedValueOnce(Object.assign(new Error("Sesión vencida"), { status: 401 }));
    fireEvent.click(screen.getByRole("button", { name: nombre }));

    expect((await screen.findByRole("alert")).textContent).toBe("La consulta expiró. Ingresa de nuevo el PIN.");
    const pin = screen.getByLabelText("PIN de consulta");
    expect(pin.value).toBe("");
    await waitFor(() => expect(document.activeElement).toBe(pin));
    expect(screen.getByLabelText("Número de radicado").value).toBe("RAD-20261203-0001");
    expect(solicitarApi).toHaveBeenLastCalledWith(ruta, expect.anything());
  });

  it.each([
    ["Recibimos tu comunicación", { ...estadoRespondido, requiere_respuesta: false, respuesta_disponible: false, documentos: [] }],
    ["Tu respuesta fue entregada", estadoEntregado()],
    ["Tu respuesta está lista", estadoRespondido],
    ["Tu respuesta fue emitida", { ...estadoRespondido, documentos: [] }],
    ["Tu solicitud está en trámite", { ...estadoRespondido, estado: "Recibido", respuesta_disponible: false, documentos: [], respuesta_pendiente_publicacion: true }],
  ])("resume la situación como «%s» antes de los hitos", async (frase, estado) => {
    await consultarCon(estado);
    const titulo = screen.getByRole("heading", { name: frase });
    const hitos = screen.getByRole("list", { name: "Trazabilidad pública del radicado" });
    expect(titulo.compareDocumentPosition(hitos) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("no permite salir del resultado mientras una descarga está en curso", async () => {
    await consultarCon(estadoRespondido);
    solicitarApi.mockReturnValueOnce(new Promise(() => {}));
    fireEvent.click(screen.getByRole("button", { name: "Descargar y confirmar recepción" }));

    expect(screen.getByRole("button", { name: "Consultar otro radicado" }).disabled).toBe(true);
  });

  it("limpia la clave ante un conflicto y actualiza el estado", async () => {
    const falloConflicto = Object.assign(new Error("Ya existe una entrega final vigente."), { status: 409 });
    solicitarApi
      .mockResolvedValueOnce(json({ success: true, token: "token", expira_en: "2026-12-03T20:00:00.000Z", estado: estadoRespondido }))
      .mockResolvedValueOnce({ blob: async () => new Blob(["pdf"], { type: "application/pdf" }) })
      .mockRejectedValueOnce(falloConflicto)
      .mockResolvedValueOnce(json({ success: true, estado: estadoEntregado() }));
    render(<PortalCiudadano />);
    fireEvent.change(screen.getByLabelText("PIN de consulta"), { target: { value: "12345678" } });
    fireEvent.submit(screen.getByRole("button", { name: "Consultar estado" }).closest("form"));
    await screen.findByRole("heading", { name: "RAD-20261203-0001" });
    fireEvent.click(screen.getByRole("button", { name: "Descargar y confirmar recepción" }));
    await screen.findByText("Ya existe una entrega final vigente.");
    await screen.findByRole("button", { name: "Descargar PDF de respuesta" });
    expect(solicitarApi.mock.calls.map(([ruta]) => ruta)).toEqual([
      "/api/public/portal/acceso",
      "/api/public/portal/respuesta/9",
      "/api/public/portal/acuse",
      "/api/public/portal/estado",
    ]);
  });
});
