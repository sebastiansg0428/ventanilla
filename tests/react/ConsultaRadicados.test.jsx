import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { prepararEstilosDom } from "./helpers/estilos-dom.js";
import { PaginaConsultaRadicados } from "../../src/paginas/ConsultaRadicados.jsx";
import { confirmarSesion, solicitarApi } from "../../src/servicios/api.js";
import { crearPdfComprobante } from "../../src/servicios/comprobante.js";
import { formatearFechaDia, formatearFechaRadicacion, obtenerDiaRadicacion, obtenerFechaBogota } from "../../src/servicios/fechas.js";

vi.mock("../../src/servicios/api.js", () => ({
  confirmarSesion: vi.fn(),
  solicitarApi: vi.fn(),
}));
vi.mock("../../src/servicios/comprobante.js", () => ({
  crearPdfComprobante: vi.fn(),
}));

const usuario = {
  id: 7,
  nombre: "Ana Pérez",
  rol: "administrador",
  dependencia_id: null,
};
let registrosSimulados;

beforeAll(prepararEstilosDom);

function crearRadicados() {
  const hoy = new Date().toISOString();
  const ayer = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  return [
    {
      numero_radicado: "RAD-001",
      fecha_creacion: hoy,
      tipo_comunicacion: "Externa",
      remitente_nombre: "Ana García",
      remitente_documento: "12345678",
      estado: "Recibido",
      semaforo: { nivel: "alerta", texto: "Por vencer" },
    },
    {
      numero_radicado: "RAD-002",
      fecha_creacion: ayer,
      tipo_comunicacion: "Interna",
      remitente_nombre: "Luis Gómez",
      remitente_documento: "87654321",
      estado: "Recibido",
      semaforo: { nivel: "a_tiempo", texto: "A tiempo" },
    },
    {
      numero_radicado: "RAD-003",
      fecha_creacion: hoy,
      tipo_comunicacion: null,
      remitente_nombre: "Sofía Ruiz",
      remitente_documento: "23456789",
      estado: "Pendiente",
      semaforo: { nivel: "vencido", texto: "Vencido" },
    },
  ];
}

function respuestaJson(resultado) {
  return { json: async () => resultado };
}

function paginaRadicados(radicados, ruta) {
  const parametros = new URLSearchParams(ruta.split("?")[1]);
  const normalizar = valor => String(valor || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const hoy = obtenerFechaBogota(new Date());
  const NIVEL_INDICADOR = { por_vencer: "alerta", vencidos: "vencido" };
  const alcance = parametros.get("alcance_dependencia") || "todos";
  const camposDependencia = parametros.get("presentacion") === "detallada"
    ? []
    : {
        todos: ["dependencia_destino", "dependencia_remitente", "seguimiento_dependencia_nombre"],
        recibidos: ["dependencia_destino", "seguimiento_dependencia_nombre"],
        enviados: ["dependencia_remitente"],
        asignados: ["seguimiento_dependencia_nombre"],
      }[alcance];
  const clase = r => {
    const valor = normalizar(r.tipo_comunicacion || r.tipo_documento);
    return valor.includes("interna") ? "interna" : valor.includes("externa") ? "externa" : "sin-tipo";
  };
  const filtrados = radicados.filter(r =>
    (!parametros.get("busqueda") || [
      "numero_radicado",
      "remitente_nombre",
      "remitente_documento",
      "remitente_nit",
      ...camposDependencia,
    ]
      .some(campo => normalizar(r[campo]).includes(normalizar(parametros.get("busqueda"))))) &&
    (parametros.get("hoy") !== "1" || obtenerDiaRadicacion(r) === hoy) &&
    (!NIVEL_INDICADOR[parametros.get("indicador")] || r.semaforo?.nivel === NIVEL_INDICADOR[parametros.get("indicador")]) &&
    (!parametros.get("tipo_comunicacion") || clase(r) === parametros.get("tipo_comunicacion")));
  const pagina = Number(parametros.get("pagina"));
  const limite = Number(parametros.get("limite"));
  return respuestaJson({ success: true, total: filtrados.length, pagina, limite,
    paginas: Math.ceil(filtrados.length / limite),
    resumen: { total: radicados.length, hoy: radicados.filter(r => obtenerDiaRadicacion(r) === hoy).length,
      por_vencer: radicados.filter(r => r.semaforo?.nivel === "alerta").length,
      vencidos: radicados.filter(r => r.semaforo?.nivel === "vencido").length },
    alcance_dependencia: alcance,
    radicados: filtrados.slice((pagina - 1) * limite, pagina * limite) });
}

async function abrirConsulta() {
  let vista;
  await act(async () => { vista = render(<PaginaConsultaRadicados />); });
  screen.getByText("RAD-001", { selector: "button" });
  screen.getByText("RAD-002", { selector: "button" });
  screen.getByText("RAD-003", { selector: "button" });
  return vista;
}

function prepararDialogos() {
  document.querySelectorAll("dialog").forEach((dialogo) => {
    dialogo.showModal = vi.fn(() => dialogo.setAttribute("open", ""));
    dialogo.close = vi.fn(() => {
      dialogo.removeAttribute("open");
      fireEvent(dialogo, new Event("close"));
    });
  });
}

function diferida() {
  let resolve;
  let reject;
  const promise = new Promise((res, rej) => { resolve = res; reject = rej; });
  return { promise, resolve, reject };
}

async function abrirHistorial() {
  await abrirConsulta();
  prepararDialogos();
  await act(async () => fireEvent.click(screen.getByText("RAD-001", { selector: "button" })));
  return within(document.querySelector("#modal-detalle")).getByRole("list", {
    name: "Línea de tiempo del radicado",
  });
}

async function abrirRespuesta() {
  await abrirConsulta();
  const dialogo = document.querySelector(".respuesta-dialog");
  dialogo.showModal = vi.fn(() => dialogo.setAttribute("open", ""));
  dialogo.close = vi.fn(() => {
    dialogo.removeAttribute("open");
  });
  const fila = screen.getByText("RAD-001", { selector: "button" }).closest("tr");
  fireEvent.click(within(fila).getByRole("button", { name: "Responder" }));
  return within(dialogo).getByLabelText(/Documentos de respuesta/);
}

// Sin espacios de plantilla pendientes y con un PDF, la respuesta se puede enviar.
function completarRespuesta(consulta) {
  completarPlantilla(consulta);
  fireEvent.change(consulta.getByLabelText(/Documentos de respuesta/), {
    target: { files: [crearPdf("respuesta.pdf", 32)] },
  });
}

const MOTIVO_EXCEPCION = "La dependencia no tiene funcionario disponible.";

function completarPlantilla(consulta) {
  // Solo existe cuando responde el Administrador (FE-105).
  const motivo = consulta.queryByLabelText("Motivo de la excepción *");
  if (motivo) fireEvent.change(motivo, { target: { value: MOTIVO_EXCEPCION } });
  const contenido = consulta.getByLabelText("Contenido de la respuesta *");
  fireEvent.change(contenido, {
    target: { value: contenido.value.replace("[Escribe aquí la respuesta]", "Respuesta sintética.") },
  });
}

function crearPdf(nombre, tamano) {
  return new File([new Uint8Array(tamano)], nombre, { type: "application/pdf" });
}

function simularUrlsBlob(url) {
  vi.stubGlobal("URL", class extends URL {
    static createObjectURL = vi.fn(() => url);
    static revokeObjectURL = vi.fn();
  });
}

function simularAlerta() {
  return vi.spyOn(window, "alert").mockImplementation(() => {});
}

describe("consulta de radicados React", () => {
  beforeEach(() => {
    window.history.replaceState({}, "", "/consultar.html");
    const registros = crearRadicados();
    registrosSimulados = registros;
    confirmarSesion.mockReset().mockResolvedValue(usuario);
    solicitarApi.mockReset().mockImplementation(async (ruta, opciones = {}) => {
      if (ruta.startsWith("/api/radicados?") && !opciones.method) {
        return paginaRadicados(registros, ruta);
      }
      if (ruta === "/api/dependencias") {
        return respuestaJson({
          success: true,
          dependencias: [{ id: 3, nombre: "Secretaría de Gobierno" }],
        });
      }
      if (ruta.startsWith("/api/respuestas-internas?")) {
        return respuestaJson({ success: true, registros: [], pagina: 1, paginas: 0, total: 0,
          resumen: { total: 0, pendientes: 0, leidas: 0 } });
      }
      if (ruta.startsWith("/api/traslados?")) {
        return respuestaJson({ success: true, traslados: [], total: 0, paginas: 0, pendientes: 0 });
      }
      if (ruta.endsWith("/traslados/resumen")) {
        return respuestaJson({ success: true, resumen: {
          total_aprobados: 0, umbral_reiteracion: 3, dependencias_visitadas_ids: [],
        } });
      }
      if (ruta.startsWith("/api/public/portal/reimpresion/")) {
        return respuestaJson({ success: true, portal_pin: "12345678" });
      }
      if (/^\/api\/radicados\/[^/]+\/historial(?:\?|$)/.test(ruta)) {
        return respuestaJson({ success: true, historial: [], siguiente_cursor: null });
      }
      if (ruta.startsWith("/api/radicados/") && opciones.method === "PUT") {
        const { estado } = JSON.parse(opciones.body);
        Object.assign(registros.find(r => ruta.includes(r.numero_radicado)), {
          estado, semaforo: { nivel: "completado", texto: "Completado" },
        });
        return respuestaJson({
          estado,
          semaforo: { nivel: "completado", texto: "Completado" },
        });
      }
      throw new Error(`Ruta inesperada: ${ruta}`);
    });
  });

  it("aplica el indicador y el periodo recibidos desde el dashboard", async () => {
    window.history.replaceState(
      {},
      "",
      "/consultar.html?desde=2026-12-01&hasta=2026-12-10&indicador=pendientes",
    );

    await abrirConsulta();

    expect(
      screen.getByRole("heading", { name: "Radicados: Pendientes" }),
    ).toBeTruthy();
    expect(
      screen.getByRole("button", { name: /Indicador: Pendientes/ }),
    ).toBeTruthy();
    expect(
      screen.getByRole("button", { name: /Periodo: 2026-12-01 a 2026-12-10/ }),
    ).toBeTruthy();
    expect(
      solicitarApi.mock.calls.some(([ruta]) =>
        ruta.includes("indicador=pendientes") &&
        ruta.includes("desde=2026-12-01") &&
        ruta.includes("hasta=2026-12-10"),
      ),
    ).toBe(true);
  });

  const FILTROS_DASHBOARD =
    "/consultar.html?indicador=vencidos&dependencia_id=3&tipo_comunicacion=externa";
  const ultimaConsulta = () => solicitarApi.mock.calls
    .map(([ruta]) => ruta).filter(ruta => ruta.startsWith("/api/radicados?")).at(-1);

  it("FE-107: aplica la dependencia y el tipo recibidos del dashboard y permite quitarlos", async () => {
    confirmarSesion.mockResolvedValue({ ...usuario, rol: "administrador", dependencia_id: null });
    window.history.replaceState({}, "", FILTROS_DASHBOARD);
    const user = userEvent.setup({ delay: null });
    await act(async () => { render(<PaginaConsultaRadicados />); });
    const inicial = new URLSearchParams(ultimaConsulta().split("?")[1]);
    expect(inicial.get("dependencia_busqueda_id")).toBe("3");
    expect(inicial.get("alcance_dependencia")).toBe("recibidos");
    expect(inicial.get("tipo_comunicacion")).toBe("externa");
    expect(screen.getByRole("button", { name: /Tipo: Externa/ })).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Recibidos \/ destino/ })).toBeNull();

    await user.click(screen.getByRole("button", { name: /Dependencia destino:/ }));
    await waitFor(() => {
      const actual = new URLSearchParams(ultimaConsulta().split("?")[1]);
      expect(actual.has("dependencia_busqueda_id")).toBe(false);
      expect(actual.get("alcance_dependencia")).toBe("todos");
      expect(actual.get("tipo_comunicacion")).toBe("externa");
    });
    expect(screen.queryByRole("button", { name: /Dependencia destino:/ })).toBeNull();
  });

  it("FE-107: el funcionario ignora la dependencia y el tipo de la URL", async () => {
    confirmarSesion.mockResolvedValue({ ...usuario, rol: "funcionario", dependencia_id: 3 });
    window.history.replaceState({}, "", FILTROS_DASHBOARD);
    await act(async () => { render(<PaginaConsultaRadicados />); });
    const consulta = new URLSearchParams(ultimaConsulta().split("?")[1]);
    expect(consulta.has("dependencia_busqueda_id")).toBe(false);
    expect(consulta.has("alcance_dependencia")).toBe(false);
    expect(consulta.get("tipo_comunicacion")).toBe("");
  });

  it("FEAT-114: marca la tarjeta Vencidos al llegar desde el dashboard", async () => {
    window.history.replaceState({}, "", "/consultar.html?indicador=vencidos");
    await act(async () => { render(<PaginaConsultaRadicados />); });
    const resumen = within(screen.getByLabelText("Resumen y filtros"));
    expect(resumen.getByRole("button", { name: /Vencidos/ }).getAttribute("aria-pressed")).toBe("true");
    expect(resumen.getByRole("button", { name: /Por vencer/ }).getAttribute("aria-pressed")).toBe("false");
  });

  it.each(["administrador", "ventanilla", "funcionario"])(
    "FEAT-114: separa Por vencer y Vencidos y retira No especificado para %s", async (rol) => {
      confirmarSesion.mockResolvedValue({ ...usuario, rol, dependencia_id: rol === "funcionario" ? 3 : null });
      const user = userEvent.setup({ delay: null });
      await abrirConsulta();
      const resumen = within(screen.getByLabelText("Resumen y filtros"));
      const tarjeta = nombre => resumen.getByRole("button", { name: nombre });
      const numero = nombre => tarjeta(nombre).querySelector("strong").textContent;
      const activa = nombre => tarjeta(nombre).getAttribute("aria-pressed");
      expect(resumen.queryByRole("button", { name: /Críticos/ })).toBeNull();
      expect([/Total/, /Por vencer/, /Vencidos/].map(numero)).toEqual(["3", "1", "1"]);
      expect([...screen.getByLabelText("Tipo de comunicación").options].map(o => o.textContent))
        .toEqual(["Todos", "Interna", "Externa"]);

      await user.click(tarjeta(/Por vencer/));
      await screen.findByText("Mostrando 1 de 1. Hay filtros activos.");
      expect(screen.getByText("RAD-001", { selector: "button" })).toBeTruthy();
      await user.click(tarjeta(/Vencidos/));
      await screen.findByText("RAD-003", { selector: "button" });
      expect(screen.queryByText("RAD-001", { selector: "button" })).toBeNull();
      expect([activa(/Por vencer/), activa(/Vencidos/)]).toEqual(["false", "true"]);
      expect([/Total/, /Por vencer/, /Vencidos/].map(numero)).toEqual(["3", "1", "1"]);
      await user.click(tarjeta(/Vencidos/));
      await screen.findByText("Mostrando 3 de 3. Sin filtros activos.");
      expect(activa(/Vencidos/)).toBe("false");
    });

  it("enfoca los resultados cuando llega desde un enlace del dashboard", async () => {
    window.history.replaceState(
      {},
      "",
      "/consultar.html?desde=2026-12-05&hasta=2026-12-08&indicador=pendientes#resultados-radicados",
    );
    const desplazamiento = vi.fn();
    const desplazamientoOriginal = HTMLElement.prototype.scrollIntoView;
    HTMLElement.prototype.scrollIntoView = desplazamiento;

    try {
      await abrirConsulta();

      const resultados = document.querySelector("#resultados-radicados");
      expect(resultados).toBeTruthy();
      expect(document.activeElement).toBe(resultados);
      expect(desplazamiento).toHaveBeenCalledWith({
        behavior: "auto",
        block: "start",
      });
    } finally {
      HTMLElement.prototype.scrollIntoView = desplazamientoOriginal;
    }
  });

  it("sincroniza la tabla principal después de abrir una respuesta interna", async () => {
    const radicados = crearRadicados();
    Object.assign(radicados[0], {
      tipo_comunicacion: "Interna",
      estado: "Respondido",
      dependencia_remitente_id: 7,
      dependencia_destino_id: 3,
      dependencia_destino: "Oficina de Planeación",
      tipo_recepcion: "Digital",
      fecha_hora_recepcion: "2026-11-05 12:00:00",
      fecha_respuesta: "2026-11-05 15:00:00",
    });
    const recepcion = {
      id: 1,
      respuesta_id: 10,
      dependencia_origen_id: 7,
      numero_radicado: "RAD-001",
      contenido: "Respuesta interna confirmada.",
      dependencia_destino: "Oficina de Planeación",
      tipo_recepcion: "Digital",
      radicado_estado: "Respondido",
      disponible_en_utc: "2026-11-05 15:00:00.000000",
      primera_apertura_utc: null,
      actor_nombre: null,
    };
    const confirmada = {
      ...recepcion,
      primera_apertura_utc: "2026-11-05 15:10:00.000000",
      actor_nombre: "Ana Pérez",
      radicado_estado: "Entregado",
    };
    confirmarSesion.mockResolvedValue({
      id: 7,
      nombre: "Ana Pérez",
      rol: "funcionario",
      dependencia_id: 7,
      dependencia_nombre: "Talento Humano",
    });
    const base = solicitarApi.getMockImplementation();
    solicitarApi.mockImplementation(async (ruta, opciones = {}) => {
      if (ruta.startsWith("/api/radicados?") && !ruta.includes("vista=generados")) return paginaRadicados(radicados, ruta);
      if (ruta.includes("vista=generados")) return respuestaJson({ success: true, radicados: [radicados[0]], pagina: 1, paginas: 1, total: 1 });
      if (ruta.startsWith("/api/alertas?")) return respuestaJson({
        success: true, total: 0, pagina: 1, paginas: 0,
        alertas: [], porVencer: [], vencidos: [],
      });
      if (ruta === "/api/respuestas-internas?pagina=1&estado=todas") return respuestaJson({
        success: true, registros: [recepcion], pagina: 1, paginas: 1, total: 1,
        resumen: { total: 1, pendientes: 1, leidas: 0 },
      });
      if (ruta === "/api/radicados/RAD-001/recepcion-interna") return respuestaJson({ success: true, recepcion });
      if (ruta === "/api/respuestas-internas/1") return respuestaJson({ success: true, recepcion, documentos: [] });
      if (ruta.endsWith("/apertura") && opciones.method === "POST") return respuestaJson({ success: true, recepcion: confirmada });
      return base(ruta, opciones);
    });
    await abrirConsulta();
    fireEvent.click(screen.getByRole("tab", { name: /Respuestas internas/ }));
    const boton = await screen.findByRole("button", { name: "Ver respuesta de Oficina de Planeación" });
    fireEvent.click(boton);
    await screen.findByRole("article", { name: "Respuesta interna abierta" });
    const fila = screen.getByText("RAD-001", { selector: "button" }).closest("tr");
    await waitFor(() => expect(within(fila).getByText("Entregado")).toBeTruthy());
    expect(solicitarApi.mock.calls.filter(([ruta]) => ruta.startsWith("/api/radicados?") && !ruta.includes("vista=generados"))).toHaveLength(1);
  });

  it("vuelve a consultar Radicados al regresar desde Respuestas internas", async () => {
    const radicados = crearRadicados();
    Object.assign(radicados[0], { tipo_comunicacion: "Interna", estado: "Respondido" });
    confirmarSesion.mockResolvedValue({
      id: 7, nombre: "Ana Pérez", rol: "funcionario", dependencia_id: 7,
      dependencia_nombre: "Talento Humano",
    });
    solicitarApi.mockImplementation(async (ruta, opciones = {}) => {
      if (ruta.startsWith("/api/radicados?") && ruta.includes("vista=generados")) {
        return respuestaJson({ success: true, radicados: [], pagina: 1, paginas: 0, total: 0 });
      }
      if (ruta.startsWith("/api/radicados?") && !opciones.method) return paginaRadicados(radicados, ruta);
      if (ruta.startsWith("/api/respuestas-internas?")) return respuestaJson({
        success: true, registros: [], pagina: 1, paginas: 0, total: 0,
        resumen: { total: 0, pendientes: 0, leidas: 0 },
      });
      return respuestaJson({ success: true, traslados: [], total: 0, paginas: 0, pendientes: 0 });
    });
    await abrirConsulta();
    const consultasIniciales = solicitarApi.mock.calls.filter(([ruta]) =>
      ruta.startsWith("/api/radicados?") && !ruta.includes("vista=generados"),
    ).length;
    expect(within(screen.getByText("RAD-001", { selector: "button" }).closest("tr")).getByText("Respondido")).toBeTruthy();

    fireEvent.click(screen.getByRole("tab", { name: "Respuestas internas" }));
    radicados[0].estado = "Entregado";
    await act(async () => fireEvent.click(screen.getByRole("tab", { name: "Radicados" })));

    const fila = (await screen.findByText("RAD-001", { selector: "button" })).closest("tr");
    await waitFor(() => expect(within(fila).getByText("Entregado")).toBeTruthy());
    expect(solicitarApi.mock.calls.filter(([ruta]) =>
      ruta.startsWith("/api/radicados?") && !ruta.includes("vista=generados"),
    )).toHaveLength(consultasIniciales + 1);
  });

  it("actualiza la bandeja de Ventanilla al volver a una ventana visible", async () => {
    const radicados = crearRadicados();
    Object.assign(radicados[0], { tipo_comunicacion: "Interna", estado: "Respondido" });
    let estadoRespuesta = "Respondido";
    confirmarSesion.mockResolvedValue({ ...usuario, rol: "ventanilla" });
    solicitarApi.mockImplementation(async (ruta, opciones = {}) => {
      if (ruta.startsWith("/api/radicados?") && !opciones.method) {
        const respuesta = radicados.map((radicado, indice) =>
          indice === 0
            ? {
                ...radicado,
                estado: estadoRespuesta,
                semaforo: estadoRespuesta === "Entregado"
                  ? { nivel: "completado", texto: "Completado" }
                  : radicado.semaforo,
              }
            : { ...radicado },
        );
        return paginaRadicados(respuesta, ruta);
      }
      return respuestaJson({ success: true, dependencias: [], traslados: [], total: 0, paginas: 0, pendientes: 0 });
    });
    await abrirConsulta();
    const consultasIniciales = solicitarApi.mock.calls.filter(([ruta]) => ruta.startsWith("/api/radicados?")).length;
    estadoRespuesta = "Entregado";
    Object.defineProperty(document, "visibilityState", { configurable: true, value: "visible" });
    await act(async () => document.dispatchEvent(new Event("visibilitychange")));

    const fila = screen.getByText("RAD-001", { selector: "button" }).closest("tr");
    await waitFor(() => expect(solicitarApi.mock.calls.filter(([ruta]) =>
      ruta.startsWith("/api/radicados?"),
    ).length).toBe(consultasIniciales + 1));
    await waitFor(() => expect(within(fila).getByText("Entregado")).toBeTruthy());
    expect(solicitarApi.mock.calls.filter(([ruta]) => ruta.startsWith("/api/radicados?")).length).toBe(consultasIniciales + 1);
  });

  it("permite al administrador rotar el PIN externo con confirmación y destaca el PIN nuevo (FE-109)", async () => {
    const base = solicitarApi.getMockImplementation();
    solicitarApi.mockImplementation(async (ruta, opciones = {}) => {
      if (ruta === "/api/public/portal/pin") {
        expect(opciones.method).toBe("POST");
        expect(JSON.parse(opciones.body)).toEqual({
          numero_radicado: "RAD-001",
          rotar: true,
        });
        return respuestaJson({
          success: true,
          numero_radicado: "RAD-001",
          pin: "47321009",
          version: 2,
        });
      }
      return base(ruta, opciones);
    });
    await abrirConsulta();
    prepararDialogos();
    const fila = screen.getByText("RAD-001", { selector: "button" }).closest("tr");

    fireEvent.click(within(fila).getByRole("button", { name: "Rotar PIN" }));
    const ventana = within(screen.getByRole("dialog", { name: /Rotar PIN de consulta/ }));
    expect(ventana.getByText("Ana García")).toBeTruthy();
    expect(ventana.getAllByRole("listitem")).toHaveLength(3);
    expect(ventana.getByText("El PIN anterior dejará de funcionar de inmediato.")).toBeTruthy();
    expect(screen.queryByText("47321009")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Confirmar rotación" }));
    expect(await screen.findByText("47321009")).toBeTruthy();
    await waitFor(() => expect(document.activeElement)
      .toBe(ventana.getByRole("region", { name: "Nuevo PIN de consulta" })));
    expect(ventana.getByRole("status").textContent).toBe("PIN generado. El anterior ya no funciona.");
    expect(ventana.getByText(/puedes verlo otra vez en «Ver comprobante»/)).toBeTruthy();
    expect(ventana.queryByText("Versión")).toBeNull();
    expect(screen.getByRole("button", { name: "Generar comprobante actualizado" })).toBeTruthy();
  });

  it.each(["Interna", "Externa"])("muestra autor, dependencia y fecha solo en Ver respuesta %s", async (tipo) => {
    const radicados = crearRadicados();
    radicados[0].tipo_comunicacion = tipo;
    radicados[0].estado = "Respondido";
    const base = solicitarApi.getMockImplementation();
    solicitarApi.mockImplementation(async (ruta, opciones) => {
      if (ruta.startsWith("/api/radicados?")) return paginaRadicados(radicados, ruta);
      if (ruta.endsWith("/documentos")) return respuestaJson({ documentos: [] });
      if (ruta.endsWith("/respuesta")) return respuestaJson({ success: true, respuesta: {
        funcionario_nombre: "Brandon Grajales", dependencia_responsable: "Talento Humano",
        numero_radicado_respuesta: tipo === "Externa" ? "RAD-20261021-0002" : null,
        fecha_envio: "2026-10-21 11:30:00", contenido: "Respuesta oficial registrada",
        documentos: [{ id: 1, nombre_archivo: "respuesta.pdf", ruta_archivo: "respuestas/archivo.pdf", tamano_bytes: 100 }],
      } });
      if (ruta === "/uploads/respuestas/archivo.pdf") return { blob: async () => new Blob(["PDF"]) };
      return base(ruta, opciones);
    });
    simularUrlsBlob("blob:respuesta");
    await abrirConsulta();
    document.querySelectorAll("dialog").forEach((dialogo) => {
      dialogo.showModal = vi.fn(() => dialogo.setAttribute("open", ""));
      dialogo.close = vi.fn(() => {
        dialogo.removeAttribute("open");
        fireEvent(dialogo, new Event("close"));
      });
    });
    const boton = screen.getByText("RAD-001", { selector: "button" });
    await act(async () => fireEvent.click(boton));
    await screen.findByText("Este radicado no tiene documentos adjuntos.");
    const detalle = document.querySelector("#modal-detalle");
    expect(within(detalle).queryByText("Respuesta institucional")).toBeNull();
    expect(within(detalle).queryByText("Dependencia responsable")).toBeNull();
    expect(within(detalle).getByText("Estado")).toBeTruthy();
    expect(solicitarApi.mock.calls.some(([ruta]) => ruta.startsWith("/uploads/") || ruta.endsWith("/respuesta"))).toBe(false);
    expect(solicitarApi.mock.calls.some(([ruta]) => ruta.includes("/respuesta/resumen"))).toBe(false);
    await act(async () => detalle.close());
    await act(async () => fireEvent.click(
      within(boton.closest("tr")).getByRole("button", { name: "Ver respuesta" }),
    ));
    const modalRespuesta = document.querySelector(".respuesta-dialog");
    expect(await within(modalRespuesta).findByText("Brandon Grajales")).toBeTruthy();
    expect(screen.getByRole("dialog", {
      name: "Respuesta institucional Trámite principal: RAD-001",
    })).toBe(modalRespuesta);
    expect(within(modalRespuesta).getByRole("heading", {
      name: "Respuesta institucional Trámite principal: RAD-001",
    }).querySelector(".respuesta-numero").textContent).toBe("Trámite principal: RAD-001");
    expect(within(modalRespuesta).getByText("Talento Humano")).toBeTruthy();
    expect(within(modalRespuesta).getByText("Fecha de registro de respuesta").closest(".modal-field").textContent).toContain("2026");
    if (tipo === "Externa") {
      expect(within(modalRespuesta).getByText("Radicado de respuesta").closest(".modal-field").textContent)
        .toContain("RAD-20261021-0002");
      expect(within(modalRespuesta).queryByRole("button", { name: "Copiar número" })).toBeNull();
      expect(within(modalRespuesta).getByRole("region", { name: "Documentos adjuntos" }).textContent)
        .toContain("RAD-20261021-0002");
    }
    expect(within(modalRespuesta).getByRole("region", { name: "Resumen de la respuesta" })).toBeTruthy();
    expect(within(modalRespuesta).getByText("Sin plantilla").className).toContain("detalle-badge--plantilla");
    const contenido = within(modalRespuesta).getByRole("region", { name: "Contenido de la respuesta" });
    const documentos = within(modalRespuesta).getByRole("region", { name: "Documentos adjuntos" });
    expect(contenido.textContent)
      .toContain("Respuesta oficial registrada");
    expect(documentos.textContent).toContain("0.0 MB");
    for (const seccion of [contenido, documentos]) {
      expect(seccion.className).toContain("respuesta-grupo");
    }
    expect(within(modalRespuesta).getByText("Respuesta oficial registrada")).toBeTruthy();
    expect(within(documentos).getByRole("link", { name: "respuesta.pdf" }).getAttribute("href")).toBe("blob:respuesta");
    expect(within(modalRespuesta).getAllByText("Respondida por")).toHaveLength(1);
    expect(within(modalRespuesta).queryByRole("button", { name: "Ver seguimiento de entrega" }) !== null)
      .toBe(tipo === "Externa");
    expect(solicitarApi).toHaveBeenCalledWith("/uploads/respuestas/archivo.pdf");
  });

  it("muestra el mensaje del servidor antes de procesar una respuesta HTTP no exitosa", async () => {
    const alertar = simularAlerta();
    const radicados = crearRadicados();
    Object.assign(radicados[0], { tipo_comunicacion: "Externa", estado: "Respondido" });
    const base = solicitarApi.getMockImplementation();
    solicitarApi.mockImplementation(async (ruta, opciones) => {
      if (ruta.startsWith("/api/radicados?")) return paginaRadicados(radicados, ruta);
      if (ruta.endsWith("/respuesta")) return {
        ok: false,
        json: async () => ({ success: false, message: "No se pudo consultar la respuesta institucional." }),
      };
      return base(ruta, opciones);
    });
    await abrirConsulta();
    prepararDialogos();
    const fila = screen.getByText("RAD-001", { selector: "button" }).closest("tr");

    await act(async () => {
      fireEvent.click(within(fila).getByRole("button", { name: "Ver respuesta" }));
      await Promise.resolve();
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(alertar).toHaveBeenCalledWith(
      "No se pudo consultar la respuesta. No se pudo consultar la respuesta institucional.",
    );
    expect(solicitarApi.mock.calls.some(([ruta]) => ruta.startsWith("/uploads/"))).toBe(false);
  });

  it("rechaza una respuesta exitosa con JSON incompleto sin leer propiedades indefinidas", async () => {
    const alertar = simularAlerta();
    const radicados = crearRadicados();
    Object.assign(radicados[0], { tipo_comunicacion: "Externa", estado: "Respondido" });
    const base = solicitarApi.getMockImplementation();
    solicitarApi.mockImplementation(async (ruta, opciones) => {
      if (ruta.startsWith("/api/radicados?")) return paginaRadicados(radicados, ruta);
      if (ruta.endsWith("/respuesta")) return respuestaJson({ success: true });
      return base(ruta, opciones);
    });
    await abrirConsulta();
    prepararDialogos();
    const fila = screen.getByText("RAD-001", { selector: "button" }).closest("tr");

    await act(async () => {
      fireEvent.click(within(fila).getByRole("button", { name: "Ver respuesta" }));
      await Promise.resolve();
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(alertar).toHaveBeenCalledWith(
      "No se pudo consultar la respuesta. El servidor devolvió una respuesta institucional incompleta.",
    );
    expect(solicitarApi.mock.calls.some(([ruta]) => ruta.startsWith("/uploads/"))).toBe(false);
  });

  it("permite publicar una respuesta externa desde Ventanilla y refleja el estado que confirma el backend", async () => {
    const radicados = crearRadicados();
    Object.assign(radicados[0], { tipo_comunicacion: "Externa", estado: "Respondido" });
    let publicada = false;
    const base = solicitarApi.getMockImplementation();
    solicitarApi.mockImplementation(async (ruta, opciones) => {
      if (ruta.startsWith("/api/radicados?")) return paginaRadicados(radicados, ruta);
      if (ruta === "/api/radicados/RAD-001/respuesta") return respuestaJson({ success: true, respuesta: {
        id: 91,
        funcionario_nombre: "Funcionario fixture",
        dependencia_responsable: "Oficina fixture",
        fecha_envio: "2026-10-21 11:30:00",
        contenido: "Respuesta pendiente de publicación.",
        documentos: [],
        publicacion_portal_estado: publicada ? "publicada" : null,
        publicacion_portal_actor_nombre: publicada ? "Ventanilla fixture" : null,
        publicacion_portal_actor_rol: publicada ? "ventanilla" : null,
        publicacion_portal_fecha_utc: publicada ? "2026-10-21 12:00:00" : null,
        portal_acuse_confirmado_en: null,
      } });
      if (ruta === "/api/radicados/RAD-001/respuesta/publicacion" && opciones?.method === "POST") {
        publicada = true;
        return respuestaJson({ success: true, estado: "publicada", respuesta_id: 91 });
      }
      return base(ruta, opciones);
    });
    simularUrlsBlob("blob:respuesta-publicacion");
    await abrirConsulta();
    prepararDialogos();
    const fila = screen.getByText("RAD-001", { selector: "button" }).closest("tr");
    await act(async () => fireEvent.click(within(fila).getByRole("button", { name: "Ver respuesta" })));
    const modal = document.querySelector(".respuesta-dialog");
    const consulta = within(modal);
    await consulta.findByText("Respuesta pendiente de publicación.");
    expect(consulta.getByText("La respuesta todavía no está publicada. Publicarla no acredita su entrega final.")).toBeTruthy();
    await act(async () => fireEvent.click(consulta.getByRole("button", { name: "Publicar respuesta en portal" })));
    expect(solicitarApi).toHaveBeenCalledWith("/api/radicados/RAD-001/respuesta/publicacion", expect.objectContaining({
      method: "POST",
      body: JSON.stringify({ respuesta_id: 91, accion: "publicar" }),
    }));
    expect(await consulta.findByText(/Publicada por Ventanilla fixture/)).toBeTruthy();
    expect(consulta.getByText("Respuesta publicada en el portal ciudadano.")).toBeTruthy();
    expect(consulta.queryByText(/Respuesta guardada correctamente/)).toBeNull();
    expect(consulta.queryByRole("button", { name: "Publicar respuesta en portal" })).toBeNull();
    expect(consulta.getByRole("button", { name: "Retirar del portal" })).toBeTruthy();
    expect(modal.textContent).not.toContain("m..");
  });

  describe("FE-102: portal en la ficha de la respuesta", () => {
    // Dos externos respondidos; `portal` guarda lo que confirmaría el servidor.
    async function abrirConPortal({ publicada = true, acuse = null, alPublicar, alLeer, radicado = {} } = {}) {
      const radicados = crearRadicados();
      for (const fila of radicados.slice(0, 2)) Object.assign(fila, { tipo_comunicacion: "Externa", estado: "Respondido" });
      Object.assign(radicados[0], radicado);
      const portal = { publicada, lecturas: 0 };
      const base = solicitarApi.getMockImplementation();
      solicitarApi.mockImplementation(async (ruta, opciones) => {
        if (ruta.startsWith("/api/radicados?")) return paginaRadicados(radicados, ruta);
        if (ruta.endsWith("/respuesta/publicacion")) {
          await alPublicar?.();
          portal.publicada = JSON.parse(opciones.body).accion === "publicar";
          return respuestaJson({ success: true });
        }
        if (/\/respuesta$/.test(ruta)) {
          portal.lecturas += 1;
          await alLeer?.(portal.lecturas);
          return respuestaJson({ success: true, respuesta: {
            id: 91, funcionario_nombre: "Funcionario fixture", fecha_envio: "2026-10-21 11:30:00",
            contenido: `Contenido de ${ruta.split("/")[3]}`, documentos: [],
            publicacion_portal_estado: portal.publicada ? "publicada" : "retirada",
            publicacion_portal_actor_nombre: "Ventanilla fixture",
            publicacion_portal_fecha_utc: "2026-10-21 12:00:00",
            portal_acuse_confirmado_en: acuse,
          } });
        }
        return base(ruta, opciones);
      });
      simularUrlsBlob("blob:portal");
      await abrirConsulta(); prepararDialogos();
      const modal = document.querySelector(".respuesta-dialog");
      const consulta = within(modal);
      const ver = async (numero) => {
        const fila = screen.getByText(numero, { selector: "button" }).closest("tr");
        await act(async () => fireEvent.click(within(fila).getByRole("button", { name: "Ver respuesta" })));
      };
      await ver("RAD-001");
      return { modal, consulta, ver, portal };
    }
    const publicaciones = () => solicitarApi.mock.calls.filter(([ruta]) => ruta.endsWith("/respuesta/publicacion"));
    const pulsar = (consulta, name) => act(async () => fireEvent.click(consulta.getByRole("button", { name })));

    it("pide confirmación para retirar; Cancelar y Escape no envían nada", async () => {
      const { modal, consulta } = await abrirConPortal();
      await pulsar(consulta, "Retirar del portal");
      expect(consulta.getByRole("group", { name: "¿Retirar la respuesta del portal?" })).toBeTruthy();
      expect(document.activeElement).toBe(consulta.getByRole("button", { name: "Cancelar" }));
      await pulsar(consulta, "Cancelar");
      expect(document.activeElement).toBe(consulta.getByRole("button", { name: "Retirar del portal" }));

      await pulsar(consulta, "Retirar del portal");
      const escape = new Event("cancel", { cancelable: true });
      fireEvent(modal, escape);
      expect(escape.defaultPrevented).toBe(true);
      expect(modal.hasAttribute("open")).toBe(true);
      expect(consulta.queryByRole("group", { name: "¿Retirar la respuesta del portal?" })).toBeNull();
      expect(document.activeElement).toBe(consulta.getByRole("button", { name: "Retirar del portal" }));
      expect(publicaciones()).toHaveLength(0);
    });

    it("retira al confirmar y vuelve a ofrecer la publicación", async () => {
      const { consulta } = await abrirConPortal();
      await pulsar(consulta, "Retirar del portal");
      await pulsar(consulta, "Sí, retirar");
      expect(publicaciones().map(([, o]) => JSON.parse(o.body))).toEqual([{ respuesta_id: 91, accion: "retirar" }]);
      expect(consulta.getByText("Respuesta retirada del portal ciudadano.")).toBeTruthy();
      expect(consulta.getByRole("button", { name: "Publicar respuesta en portal" })).toBeTruthy();
      expect(consulta.queryByRole("button", { name: "Retirar del portal" })).toBeNull();
      expect(consulta.queryByText(/Respuesta guardada correctamente/)).toBeNull();
    });

    it("muestra el conflicto del servidor y conserva la publicación", async () => {
      const { consulta } = await abrirConPortal({ alPublicar: () => {
        throw Object.assign(new Error("No se puede retirar después del acuse."), { status: 409 });
      } });
      await pulsar(consulta, "Retirar del portal");
      await pulsar(consulta, "Sí, retirar");
      expect(consulta.getByRole("alert").textContent).toBe("No se puede retirar después del acuse.");
      expect(document.activeElement).toBe(consulta.getByRole("button", { name: "Retirar del portal" }));
    });

    it("con acuse confirmado explica el bloqueo y no ofrece acciones", async () => {
      const { consulta } = await abrirConPortal({ acuse: "2026-10-21 13:00:00" });
      expect(consulta.getByText(/El ciudadano confirmó la recepción/)).toBeTruthy();
      expect(consulta.queryByRole("button", { name: "Retirar del portal" })).toBeNull();
      expect(consulta.queryByRole("button", { name: "Publicar respuesta en portal" })).toBeNull();
    });

    it("no muestra el aviso de un radicado al abrir otro", async () => {
      const { consulta, ver } = await abrirConPortal({ publicada: false });
      await pulsar(consulta, "Publicar respuesta en portal");
      expect(consulta.getByText("Respuesta publicada en el portal ciudadano.")).toBeTruthy();
      fireEvent.click(consulta.getAllByRole("button", { name: "Cerrar" })[0]);
      await ver("RAD-002");
      expect(consulta.getByText("Contenido de RAD-002")).toBeTruthy();
      expect(consulta.queryByText("Respuesta publicada en el portal ciudadano.")).toBeNull();
    });

    it("cerrar durante la publicación no reabre el modal", async () => {
      const espera = diferida();
      const { modal, consulta, portal } = await abrirConPortal({ publicada: false, alPublicar: () => espera.promise });
      await pulsar(consulta, "Publicar respuesta en portal");
      fireEvent.click(consulta.getAllByRole("button", { name: "Cerrar" })[0]);
      await act(async () => espera.resolve());
      expect(portal.publicada).toBe(true);
      expect(portal.lecturas).toBe(1);
      expect(modal.hasAttribute("open")).toBe(false);
    });

    it("si falla la lectura tras publicar conserva el modal y reintenta sin repetir el envío", async () => {
      const { modal, consulta } = await abrirConPortal({ publicada: false, alLeer: (lectura) => {
        if (lectura === 2) throw new Error("Fallo ficticio de lectura");
      } });
      await pulsar(consulta, "Publicar respuesta en portal");
      expect(modal.hasAttribute("open")).toBe(true);
      expect(consulta.getByRole("alert").textContent).toContain("Fallo ficticio de lectura");
      expect(consulta.getByText("Respuesta publicada en el portal ciudadano.")).toBeTruthy();
      expect(consulta.queryByText(/Respuesta guardada correctamente/)).toBeNull();
      await pulsar(consulta, "Reintentar consulta de respuesta");
      expect(consulta.getByText("Contenido de RAD-001")).toBeTruthy();
      expect(publicaciones()).toHaveLength(1);
    });

    it("el funcionario ve el estado y los datos, sin la sección del portal", async () => {
      confirmarSesion.mockResolvedValue({ ...usuario, rol: "funcionario", dependencia_id: 3 });
      const { consulta } = await abrirConPortal();
      const ficha = within(consulta.getByRole("complementary", { name: "Estado y datos de la respuesta" }));
      expect(ficha.getByText("Respondido")).toBeTruthy();
      expect(ficha.getByText("Funcionario fixture")).toBeTruthy();
      expect(ficha.queryByText("Portal ciudadano")).toBeNull();
    });
  });

  it("bloquea cierre y Escape durante confirmacion de entrega sin afectar la respuesta", async () => {
    registrosSimulados[0].estado = "Respondido";
    const pendiente = diferida();
    const base = solicitarApi.getMockImplementation();
    solicitarApi.mockImplementation((ruta, o) => {
      if (ruta.endsWith("/respuesta")) return Promise.resolve(respuestaJson({ success: true, respuesta: {
        id: 1, funcionario_nombre: "Actor ficticio", dependencia_responsable: "Oficina ficticia",
        fecha_envio: "2026-01-05 10:00:00", contenido: "Respuesta ficticia.", documentos: [],
      } }));
      if (ruta.endsWith("/entregas") && o?.method === "POST") return pendiente.promise;
      if (ruta.endsWith("/entregas/documentos-respuesta")) return Promise.resolve(respuestaJson({
        success: true, documentos: [], fecha_respuesta_epoch: 1735689600 }));
      if (ruta.includes("/entregas?")) return Promise.resolve(respuestaJson({ success: true, resumen: "pendiente_de_envio",
        registros: [], total: 0, pagina: 1, paginas: 0, fecha_real_disponible: true }));
      return base(ruta, o);
    });
    await abrirConsulta(); prepararDialogos();
    const fila = screen.getByText("RAD-001", { selector: "button" }).closest("tr");
    fireEvent.click(within(fila).getByRole("button", { name: "Ver respuesta" }));
    const modal = document.querySelector(".respuesta-dialog");
    const consulta = within(modal);
    await consulta.findByText("Respuesta ficticia.");
    await act(async () => fireEvent.click(consulta.getByRole("button", { name: "Ver seguimiento de entrega" })));
    await act(async () => fireEvent.click(consulta.getByRole("button", { name: "Registrar envío/entrega" })));
    const boton = consulta.getByRole("button", { name: "Registrar envío" });
    const formularioEntrega = document.getElementById(boton.getAttribute("form"));
    expect(consulta.getByRole("heading", { name: /Registrar envío\/entrega.*RAD-001/ })).toBeTruthy();
    expect(consulta.queryByRole("region", { name: "Resumen de la respuesta" })).toBeNull();
    expect(modal.querySelector(".modal-footer").contains(boton)).toBe(true);
    expect(formularioEntrega.getAttribute("aria-labelledby")).toBe("entrega-formulario-titulo");
    expect(formularioEntrega.getAttribute("aria-describedby")).toBe("entrega-formulario-ayuda");
    const selectorEntrega = consulta.getByRole("button", { name: "Seleccionar archivos PDF" });
    fireEvent.click(selectorEntrega);
    const cancelSelector = new Event("cancel", { cancelable: true });
    fireEvent(modal, cancelSelector);
    expect(cancelSelector.defaultPrevented).toBe(true);
    expect(modal.hasAttribute("open")).toBe(true);
    expect(selectorEntrega.isConnected).toBe(true);
    fireEvent.change(consulta.getByLabelText("Correo de destino"), { target: { value: "fixture@example.test" } });
    expect(consulta.getByText("La respuesta institucional no tiene PDF adjuntos.")).toBeTruthy();
    fireEvent.submit(document.getElementById(boton.getAttribute("form")));
    const botonesCerrar = consulta.getAllByRole("button", { name: "Cerrar" });
    expect(botonesCerrar.every(b => b.disabled)).toBe(true);
    const cancel = new Event("cancel", { cancelable: true });
    fireEvent(modal, cancel); expect(cancel.defaultPrevented).toBe(true);
    expect(modal.hasAttribute("open")).toBe(true);
    await act(async () => pendiente.reject(Object.assign(new Error("Destino inválido"), { status: 400 })));
    expect(botonesCerrar.every(b => b.isConnected && !b.disabled)).toBe(true);
  });
  it.each(["Planeación", null])("consulta la respuesta global seleccionada y muestra dependencia %s", async (dependencia) => {
    const radicados = crearRadicados();
    Object.assign(radicados[0], { estado: "Respondido", destino_todas_dependencias: 1, radicado_dependencia_id: 301 });
    const base = solicitarApi.getMockImplementation();
    solicitarApi.mockImplementation(async (ruta, opciones) => {
      if (ruta.startsWith("/api/radicados?")) return paginaRadicados(radicados, ruta);
      if (ruta === "/api/radicados/RAD-001/respuesta?radicado_dependencia_id=301") {
        return respuestaJson({ success: true, respuesta: {
          funcionario_nombre: "Andrea", dependencia_responsable: dependencia,
          fecha_envio: "2026-10-21 11:30:00", contenido: "Respuesta seleccionada", documentos: [],
        } });
      }
      return base(ruta, opciones);
    });
    await abrirConsulta();
    const modal = document.querySelector(".respuesta-dialog");
    modal.showModal = vi.fn();
    const fila = screen.getByText("RAD-001", { selector: "button" }).closest("tr");
    fireEvent.click(within(fila).getByRole("button", { name: "Ver respuesta" }));
    expect(await within(modal).findByText(dependencia || "No registrada")).toBeTruthy();
    expect(within(modal).getByText("Andrea")).toBeTruthy();
    expect(within(modal).getByText("La respuesta no tiene PDF adjuntos.")).toBeTruthy();
    expect(solicitarApi).toHaveBeenCalledWith("/api/radicados/RAD-001/respuesta?radicado_dependencia_id=301");
    expect(solicitarApi.mock.calls.some(([ruta]) => ruta.includes("/respuesta/resumen"))).toBe(false);
  });

  it("no renderiza el cero de respuesta_disponible en un global externo pendiente para Administrador", async () => {
    Object.assign(registrosSimulados[0], {
      tipo_comunicacion: "Externa",
      destino_todas_dependencias: 1,
      dependencia_responsable_id: 3,
      estado: "Pendiente",
      requiere_respuesta: 1,
      respuesta_disponible: 0,
    });

    await abrirConsulta();

    const fila = screen.getByText("RAD-001", { selector: "button" }).closest("tr");
    expect(within(fila).getByRole("button", { name: "Ver comprobante" })).toBeTruthy();
    expect(within(fila).getByRole("button", { name: "Rotar PIN" })).toBeTruthy();
  });

  it("muestra el resumen numérico del seguimiento externo", async () => {
    const asignaciones = [
      { radicado_dependencia_id: 1, dependencia_id: 4, dependencia_nombre: "Planeación", estado: "Respondido" },
      { radicado_dependencia_id: 2, dependencia_id: 5, dependencia_nombre: "SEDAM", estado: "Enterado" },
      ...Array.from({ length: 22 }, (_, indice) => ({
        radicado_dependencia_id: indice + 3,
        dependencia_id: indice + 6,
        dependencia_nombre: `Dependencia ${indice + 6}`,
        estado: "Recibido",
      })),
    ];
    const global = {
      numero_radicado: "RAD-GLOBAL-001",
      fecha_creacion: new Date().toISOString(),
      tipo_comunicacion: "Externa",
      remitente_nombre: "Sebastian Sánchez",
      remitente_documento: "0000000000",
      estado: "Respondido",
      semaforo: { nivel: "completado", texto: "Completado" },
      destino_todas_dependencias: 1,
      requiere_respuesta: 1,
      dependencia_responsable_id: 4,
      respuesta_disponible: 1,
      global_agrupado: true,
      asignaciones,
      resumen_global: {
        total_dependencias: 24,
        estado_global: "Respondido",
        respuesta_disponible: true,
        respondidas: 1,
        enteradas: 1,
        recibidas: 22,
        en_tramite: 0,
        pendientes: 0,
      },
    };
    const base = solicitarApi.getMockImplementation();
    solicitarApi.mockImplementation(async (ruta, opciones = {}) =>
      ruta.startsWith("/api/radicados?") ? paginaRadicados([global], ruta) : base(ruta, opciones));

    render(<PaginaConsultaRadicados />);
    const fila = await screen.findByText("RAD-GLOBAL-001", { selector: "button" });
    const filaGlobal = fila.closest("tr");
    expect(within(filaGlobal).getByText("Completado")).toBeTruthy();
    expect(within(filaGlobal).getByText("Respondido", { selector: ".estado-global" })).toBeTruthy();
    expect(within(filaGlobal).getByRole("button", { name: "Ver respuesta" })).toBeTruthy();
    const boton = within(filaGlobal).getByRole("button", { name: "Ver seguimiento de 24 dependencias" });
    expect(boton.getAttribute("aria-expanded")).toBe("false");
    expect(screen.queryByRole("group", { name: /Seguimiento por dependencia/ })).toBeNull();
    fireEvent.click(boton);
    const seguimiento = screen.getByRole("group", { name: "Seguimiento por dependencia de RAD-GLOBAL-001" });
    expect(boton.getAttribute("aria-expanded")).toBe("true");
    expect(boton.getAttribute("aria-controls")).toBe(seguimiento.id);
    expect(seguimiento.closest("td").colSpan).toBe(6);
    expect(seguimiento.closest("tr").previousElementSibling).toBe(filaGlobal);
    const contador = (texto) => within(seguimiento).getByText((_contenido, elemento) =>
      elemento?.textContent?.replace(/\s+/g, " ").trim() === texto,
    );
    expect(contador("Respondidas: 1")).toBeTruthy();
    expect(contador("Enteradas: 1")).toBeTruthy();
    expect(contador("Recibidas: 22")).toBeTruthy();
    expect(within(seguimiento).queryByText(/En trámite/)).toBeNull();
    expect(within(seguimiento).queryByText(/Pendientes/)).toBeNull();
    expect(within(seguimiento).getByText("Respondido", { selector: ".seguimiento-estado--respondido" })).toBeTruthy();
    expect(within(seguimiento).getByText("Responsable", { selector: ".seguimiento-global__responsable-badge" })).toBeTruthy();
    fireEvent.click(within(filaGlobal).getByRole("button", { name: "Ocultar seguimiento de 24 dependencias" }));
    expect(screen.queryByRole("group", { name: /Seguimiento por dependencia/ })).toBeNull();
  });

  it("FE-097: el seguimiento pone primero a la responsable y sigue abierto al corregirla", async () => {
    const global = {
      ...crearRadicados()[0],
      numero_radicado: "RAD-GLOBAL-002",
      destino_todas_dependencias: 1,
      requiere_respuesta: 1,
      dependencia_responsable_id: 5,
      global_agrupado: true,
      asignaciones: [
        { radicado_dependencia_id: 1, dependencia_id: 3, dependencia_nombre: "Secretaría de Gobierno", estado: "Recibido" },
        { radicado_dependencia_id: 2, dependencia_id: 5, dependencia_nombre: "SEDAM", estado: "Recibido" },
      ],
      resumen_global: { total_dependencias: 2, estado_global: "Pendiente", recibidas: 2 },
    };
    const base = solicitarApi.getMockImplementation();
    solicitarApi.mockImplementation(async (ruta, opciones = {}) => {
      if (ruta.startsWith("/api/radicados?")) return paginaRadicados([{ ...global }], ruta);
      if (ruta === "/api/radicados/RAD-GLOBAL-002/dependencia-responsable") {
        global.dependencia_responsable_id = JSON.parse(opciones.body).dependencia_responsable_id;
        return respuestaJson({ success: true, dependencia_responsable_id: global.dependencia_responsable_id });
      }
      return base(ruta, opciones);
    });
    render(<PaginaConsultaRadicados />);
    fireEvent.click(await screen.findByRole("button", { name: "Ver seguimiento de 2 dependencias" }));
    const nombres = () => within(screen.getByRole("group", { name: /Seguimiento por dependencia/ }))
      .getAllByRole("listitem").map((item) => item.firstElementChild.textContent);
    expect(nombres()).toEqual(["SEDAM", "Secretaría de Gobierno"]);
    await act(async () => fireEvent.change(screen.getByLabelText("Dependencia responsable"), { target: { value: "3" } }));
    await waitFor(() => expect(nombres()).toEqual(["Secretaría de Gobierno", "SEDAM"]));
  });

  it("limita al no responsable a Recibido y confirma Enterado al abrir el PDF", async () => {
    confirmarSesion.mockResolvedValue({ ...usuario, rol: "funcionario", dependencia_id: 3 });
    const radicados = crearRadicados();
    Object.assign(radicados[0], {
      tipo_comunicacion: "Externa",
      destino_todas_dependencias: 1,
      dependencia_responsable_id: 4,
      radicado_dependencia_id: 303,
      estado: "Recibido",
      requiere_respuesta: 1,
    });
    const base = solicitarApi.getMockImplementation();
    solicitarApi.mockImplementation(async (ruta, opciones = {}) => {
      if (ruta.startsWith("/api/radicados?")) return paginaRadicados(radicados, ruta);
      if (ruta.endsWith("/documentos")) return respuestaJson({ documentos: [
        { id: 1, nombre_archivo: "original.pdf", ruta_archivo: "original.pdf" },
      ] });
      if (ruta === "/uploads/original.pdf") return { blob: async () => new Blob(["PDF"]) };
      if (ruta.endsWith("/estado") && opciones.method === "PUT") {
        return respuestaJson({ success: true, estado: "Enterado", semaforo: { nivel: "completado", texto: "Enterado" }, fecha_enterado: "2026-11-26 15:00:00" });
      }
      return base(ruta, opciones);
    });

    await abrirConsulta();
    const fila = screen.getByText("RAD-001", { selector: "button" }).closest("tr");
    const estado = within(fila).getByLabelText("Estado de RAD-001");
    expect(Array.from(estado.options).map((opcion) => opcion.textContent)).toEqual(["Recibido"]);
    expect(within(fila).queryByRole("button", { name: "Responder" })).toBeNull();

    prepararDialogos();
    fireEvent.click(screen.getByRole("button", { name: "RAD-001" }));
    const detalle = document.querySelector("#modal-detalle");
    const documento = await within(detalle).findByRole("button", { name: "Ver original.pdf" });
    fireEvent.click(documento);
    await waitFor(() => expect(solicitarApi.mock.calls.some(([ruta, opciones]) =>
      ruta.endsWith("/estado") && opciones?.method === "PUT" &&
      JSON.parse(opciones.body).estado === "Enterado" &&
      JSON.parse(opciones.body).radicado_dependencia_id === 303,
    )).toBe(true));
    await waitFor(() => expect(within(fila).getByLabelText("Estado de RAD-001: Enterado")).toBeTruthy());
  });

  it("mantiene Recibido si falla la apertura del documento del no responsable", async () => {
    confirmarSesion.mockResolvedValue({ ...usuario, rol: "funcionario", dependencia_id: 3 });
    const radicados = crearRadicados();
    Object.assign(radicados[0], {
      tipo_comunicacion: "Externa", destino_todas_dependencias: 1,
      dependencia_responsable_id: 4, radicado_dependencia_id: 304,
      estado: "Recibido", requiere_respuesta: 1,
    });
    const base = solicitarApi.getMockImplementation();
    solicitarApi.mockImplementation(async (ruta, opciones = {}) => {
      if (ruta.startsWith("/api/radicados?")) return paginaRadicados(radicados, ruta);
      if (ruta.endsWith("/documentos")) return respuestaJson({ documentos: [
        { id: 1, nombre_archivo: "original.pdf", ruta_archivo: "original.pdf" },
      ] });
      if (ruta === "/uploads/original.pdf") throw new Error("PDF no disponible");
      return base(ruta, opciones);
    });

    await abrirConsulta();
    prepararDialogos();
    fireEvent.click(screen.getByRole("button", { name: "RAD-001" }));
    const detalle = document.querySelector("#modal-detalle");
    fireEvent.click(await within(detalle).findByRole("button", { name: "Ver original.pdf" }));
    await within(detalle).findByText(/No se pudo abrir el documento/);
    expect(solicitarApi.mock.calls.some(([ruta, opciones]) => ruta.endsWith("/estado") && opciones?.method === "PUT")).toBe(false);
    expect(within(screen.getByText("RAD-001", { selector: "button" }).closest("tr")).getByText("Recibido", { exact: true })).toBeTruthy();
  });

  it("solo ofrece responder al funcionario de la dependencia responsable", async () => {
    confirmarSesion.mockResolvedValue({ ...usuario, rol: "funcionario", dependencia_id: 4 });
    Object.assign(registrosSimulados[0], {
      tipo_comunicacion: "Externa", destino_todas_dependencias: 1,
      dependencia_responsable_id: 4, radicado_dependencia_id: 305,
      estado: "Recibido", requiere_respuesta: 1,
    });
    await abrirConsulta();
    const fila = screen.getByText("RAD-001", { selector: "button" }).closest("tr");
    expect(within(fila).getByRole("button", { name: "Responder" })).toBeTruthy();
  });

  it.each(["Oficina histórica", null])("muestra y regenera origen interno %s sin deducirlo del destino", async (origen) => {
    const radicados = crearRadicados();
    Object.assign(radicados[1], {
      dependencia_remitente: origen, dependencia_remitente_id: origen ? 3 : null,
      dependencia_destino: "Dependencia diferente",
    });
    const catalogos = solicitarApi.getMockImplementation();
    solicitarApi.mockImplementation(async (ruta, opciones) => {
      if (ruta.startsWith("/api/radicados?")) return paginaRadicados(radicados, ruta);
      if (ruta.endsWith("/documentos")) return respuestaJson({ documentos: [] });
      return catalogos(ruta, opciones);
    });
    const output = vi.fn(() => new Blob(["PDF"], { type: "application/pdf" }));
    crearPdfComprobante.mockReturnValue({ output });
    simularUrlsBlob("blob:comprobante");
    const user = userEvent.setup({ delay: null });
    await abrirConsulta();
    document.querySelectorAll("dialog").forEach((dialogo) => {
      dialogo.showModal = vi.fn(() => dialogo.setAttribute("open", ""));
      dialogo.close = vi.fn(() => dialogo.removeAttribute("open"));
    });
    const boton = screen.getByText("RAD-002", { selector: "button" });
    const fila = boton.closest("tr");
    await user.click(boton);
    const campo = screen.getByText("Dependencia remitente").closest(".modal-field");
    expect(campo.textContent).toContain(origen || "No registrada");
    expect(campo.textContent).not.toContain("Dependencia diferente");
    await user.click(within(fila).getByRole("button", { name: "Ver comprobante" }));
    expect(crearPdfComprobante).toHaveBeenLastCalledWith(expect.objectContaining({
      tipo_comunicacion: "Interna", dependencia_remitente: origen,
    }));
    expect(output).toHaveBeenCalledWith("blob");
  });

  it("presenta origen y destino del traslado en el historial sin confundirlo con una respuesta", async () => {
    const base = solicitarApi.getMockImplementation();
    solicitarApi.mockImplementation(async (ruta, opciones) => {
      if (ruta.includes("/historial")) return respuestaJson({ success: true, historial: [{
        id: 501, event_type: "traslado_aprobado", actor_name: "Ventanilla fixture",
        dependencia_nombre: "Origen fixture", valor_anterior: "Origen fixture", valor_nuevo: "Destino fixture",
        motivo: "Solicitud de traslado #1: Nueva dependencia competente.",
        ocurrido_en_utc: "2026-11-04 15:00:00",
      }] });
      if (ruta.endsWith("/documentos")) return respuestaJson({ documentos: [] });
      return base(ruta, opciones);
    });
    await abrirConsulta();
    prepararDialogos();
    fireEvent.click(screen.getByRole("button", { name: "RAD-001" }));
    await screen.findByText("Traslado aprobado por Ventanilla");
    const cambio = screen.getByText("Reasignación:").closest("p");
    expect(cambio.textContent).toContain("Origen fixture → Destino fixture");
    expect(screen.queryByText("Respuesta institucional registrada")).toBeNull();
  });

  it("administrador conserva respuesta externa pero solo consulta internos individuales", async () => {
    render(<PaginaConsultaRadicados />);
    const externo = (await screen.findByText("RAD-001")).closest("tr");
    const interno = screen.getByText("RAD-002").closest("tr");
    expect(within(externo).getByRole("button", { name: "Responder" })).toBeTruthy();
    expect(within(interno).queryByRole("button", { name: "Responder" })).toBeNull();
  });
  it("ofrece traslado solo al funcionario sobre individuales abiertos", async () => {
    confirmarSesion.mockResolvedValue({ ...usuario, rol: "funcionario", dependencia_id: 3 });
    registrosSimulados.forEach((radicado) => { radicado.dependencia_destino_id = 3; });
    registrosSimulados[1].destino_todas_dependencias = 1;
    registrosSimulados[2].estado = "Enterado";
    await abrirConsulta();
    expect(screen.getAllByRole("button", { name: "Solicitar traslado" })).toHaveLength(1);
    expect(screen.getByRole("button", { name: "Solicitar traslado" }).closest("tr").textContent).toContain("RAD-001");
    expect(screen.getByRole("tab", { name: "Traslados" })).toBeTruthy();
  });

  it("organiza dependencias en tres pestañas, entrando en Radicados sin desplegadores duplicados", async () => {
    confirmarSesion.mockResolvedValue({ ...usuario, rol: "funcionario", dependencia_id: 3, dependencia_nombre: "Talento Humano" });
    await abrirConsulta();
    expect(screen.getByRole("heading", { name: "Consultar radicados", level: 1 })).toBeTruthy();
    expect(screen.getByRole("main").id).toBe("contenido-principal");
    expect(screen.getAllByRole("tab")).toHaveLength(3);
    expect(screen.getByRole("tab", { name: "Radicados" }).getAttribute("aria-selected")).toBe("true");
    expect(screen.getAllByRole("tabpanel")).toHaveLength(1);
    expect(screen.getByRole("tabpanel", { name: "Radicados" }).contains(screen.getByRole("heading", { name: "Alertas por dependencia" }))).toBe(true);
    expect(solicitarApi.mock.calls.some(([ruta]) => ruta.startsWith("/api/traslados?"))).toBe(false);
    await act(async () => fireEvent.click(screen.getByRole("tab", { name: "Respuestas internas" })));
    expect(screen.getByRole("heading", { name: "RAD-002" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Ver bandeja interna" })).toBeNull();
    expect(screen.queryByRole("table", { name: "Radicados" })).toBeNull();
    await act(async () => fireEvent.click(screen.getByRole("tab", { name: "Traslados" })));
    expect(screen.getByText("Sin traslados pendientes")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Mis solicitudes de traslado" })).toBeNull();
    expect(screen.getAllByRole("tabpanel")).toHaveLength(1);
  });

  it("FE-099: presenta al funcionario la bandeja en una sola hoja con su dependencia", async () => {
    confirmarSesion.mockResolvedValue({ ...usuario, rol: "funcionario", dependencia_id: 3, dependencia_nombre: "Talento Humano" });
    await abrirConsulta();
    expect(within(screen.getByRole("main")).getAllByRole("heading", { level: 1 }).map((titulo) => titulo.textContent))
      .toEqual(["Consultar radicados"]);
    expect(within(screen.getByRole("main")).getByText("Talento Humano", { selector: "header p" })).toBeTruthy();
    const panel = within(screen.getByRole("tabpanel", { name: "Radicados" }));
    expect(panel.getByRole("region", { name: "Indicadores principales" })).toBeTruthy();
    const hoja = within(panel.getByRole("region", { name: "Listado de documentos recibidos" }));
    expect(hoja.getByRole("heading", { name: "Listado de documentos recibidos", level: 2 })).toBeTruthy();
    expect(hoja.getByLabelText("Buscar radicados")).toBeTruthy();
    expect(hoja.getByLabelText("Tipo de comunicación")).toBeTruthy();
    expect(hoja.getByRole("table", { name: "Radicados" })).toBeTruthy();
    expect(screen.queryByLabelText("Buscar dependencia en")).toBeNull();
    expect(screen.queryByRole("link", { name: /Registrar nuevo radicado/ })).toBeNull();
    const enlaceAlertas = panel.getByRole("link", { name: "Ver alertas por dependencia" });
    expect(document.querySelector(enlaceAlertas.getAttribute("href")))
      .toBe(screen.getByRole("region", { name: "Alertas por dependencia" }));
    expect(screen.getByRole("heading", { name: "Alertas por dependencia", level: 2 })).toBeTruthy();
    expect(screen.getByRole("region", { name: "Listado de radicados" })).toBeTruthy();
    expect(screen.getByRole("region", { name: "Alertas por dependencia" })).toBeTruthy();
  });

  it("mantiene foco visible y desplaza alertas al enfocar su acción como administrador", async () => {
    const base = solicitarApi.getMockImplementation();
    solicitarApi.mockImplementation((ruta, opciones) => ruta.startsWith("/api/alertas?")
      ? Promise.resolve(respuestaJson({ success: true, total: 0, paginas: 0, alertas: [] }))
      : base(ruta, opciones));
    await abrirConsulta();
    const panel = screen.getByRole("region", { name: "Alertas por dependencia" });
    const desplazamiento = vi.fn();
    panel.scrollIntoView = desplazamiento;
    await act(async () => fireEvent.change(screen.getByLabelText("Dependencia"), { target: { value: "3" } }));
    const actualizar = within(panel).getByRole("button", { name: "Actualizar alertas" });
    const llamadasAntesDeEnfocar = solicitarApi.mock.calls.length;

    actualizar.focus();

    expect(document.activeElement).toBe(actualizar);
    expect(desplazamiento).toHaveBeenCalledWith({
      behavior: "smooth",
      block: "nearest",
      inline: "nearest",
    });
    expect(solicitarApi.mock.calls.length).toBe(llamadasAntesDeEnfocar);
  });

  it("muestra la respuesta pendiente solo en el radicado interno correspondiente", async () => {
    confirmarSesion.mockResolvedValue({ ...usuario, rol: "funcionario", dependencia_id: 3 });
    Object.assign(registrosSimulados[0], { tipo_comunicacion: "Interna", estado: "Respondido",
      dependencia_remitente_id: 3, fecha_respuesta: "2026-11-23 10:00:00", respuesta_interna_pendiente: true });
    Object.assign(registrosSimulados[1], { tipo_comunicacion: "Interna", estado: "Recibido",
      dependencia_remitente_id: 3, respuesta_interna_pendiente: false });
    await abrirConsulta();
    expect(screen.getByText("Nueva respuesta interna sin abrir")).toBeTruthy();
    const filaSinRespuesta = screen.getByText("RAD-002", { selector: "button" }).closest("tr");
    expect(within(filaSinRespuesta).queryByText("Nueva respuesta interna sin abrir")).toBeNull();
    expect(screen.queryByRole("region", { name: "Avisos de respuestas internas" })).toBeNull();
    expect(screen.getByRole("tab", { name: "Respuestas internas" }).textContent).not.toMatch(/nueva/);
    expect(screen.getByRole("tab", { name: "Radicados" }).getAttribute("aria-selected")).toBe("true");
    expect(solicitarApi.mock.calls.some(([, opciones]) => opciones?.method === "POST")).toBe(false);
    expect(solicitarApi.mock.calls.filter(([ruta]) => ruta.startsWith("/api/respuestas-internas?"))).toHaveLength(1);
  });

  it("muestra la insignia de respuestas internas pendientes antes de abrir la pestaña", async () => {
    confirmarSesion.mockResolvedValue({ ...usuario, rol: "funcionario", dependencia_id: 3 });
    const base = solicitarApi.getMockImplementation();
    solicitarApi.mockImplementation(async (ruta, opciones) => {
      if (ruta.startsWith("/api/respuestas-internas?")) {
        return respuestaJson({ success: true, registros: [], pagina: 1, paginas: 1, total: 2,
          resumen: { total: 2, pendientes: 2, leidas: 0 } });
      }
      return base(ruta, opciones);
    });
    await abrirConsulta();
    const pestaña = screen.getByRole("tab", { name: /Respuestas internas/ });
    expect(pestaña.textContent).toContain("2 nuevas");
    expect(pestaña.getAttribute("aria-label")).toBeNull();
    expect(within(pestaña).getByLabelText("2 respuestas internas sin abrir")).toBeTruthy();
    expect(solicitarApi.mock.calls.filter(([ruta]) => ruta.startsWith("/api/respuestas-internas?")).length).toBe(1);
  });

  it("no muestra un aviso global aunque falle la consulta de respuestas internas", async () => {
    confirmarSesion.mockResolvedValue({ ...usuario, rol: "funcionario", dependencia_id: 3 });
    const base = solicitarApi.getMockImplementation();
    solicitarApi.mockImplementation((ruta, opciones) => {
      if (ruta.startsWith("/api/respuestas-internas?")) return Promise.reject(new Error("Fallo de prueba del resumen"));
      return base(ruta, opciones);
    });
    await abrirConsulta();
    expect(screen.queryByRole("region", { name: "Avisos de respuestas internas" })).toBeNull();
    expect(screen.getByRole("tab", { name: "Respuestas internas" }).textContent).not.toMatch(/nueva/);
    expect(screen.getByRole("tabpanel", { name: "Radicados" })).toBeTruthy();
  });

  it("navega pestañas con teclado y conserva filtros de Radicados", async () => {
    confirmarSesion.mockResolvedValue({ ...usuario, rol: "funcionario", dependencia_id: 3 });
    await abrirConsulta();
    const user = userEvent.setup({ delay: null });
    const pestañas = screen.getAllByRole("tab");
    const llamadasAntesDeEnfocar = solicitarApi.mock.calls.length;
    expect(pestañas.map((pestaña) => pestaña.tabIndex)).toEqual([0, 0, 0]);
    pestañas[0].focus();
    await user.tab();
    expect(document.activeElement).toBe(pestañas[1]);
    await user.tab();
    expect(document.activeElement).toBe(pestañas[2]);
    expect(solicitarApi.mock.calls.length).toBe(llamadasAntesDeEnfocar);
    await act(async () => fireEvent.change(screen.getByLabelText("Tipo de comunicación"), { target: { value: "interna" } }));
    const tab = screen.getByRole("tab", { name: "Radicados" });
    await act(async () => fireEvent.keyDown(tab, { key: "ArrowRight" }));
    expect(document.activeElement).toBe(screen.getByRole("tab", { name: "Respuestas internas" }));
    await act(async () => fireEvent.keyDown(document.activeElement, { key: "End" }));
    expect(document.activeElement).toBe(screen.getByRole("tab", { name: "Traslados" }));
    await act(async () => fireEvent.keyDown(document.activeElement, { key: "Home" }));
    expect(document.activeElement).toBe(tab);
    expect(screen.getByLabelText("Tipo de comunicación").value).toBe("interna");
    expect(screen.getAllByRole("tabpanel")).toHaveLength(1);
  });

  it.each(["administrador", "ventanilla"])("FE-097: presenta la bandeja operativa en una sola hoja para %s", async rol => {
    confirmarSesion.mockResolvedValue({ ...usuario, rol });
    await abrirConsulta();
    expect(screen.queryByRole("tablist", { name: "Secciones de consulta" })).toBeNull();
    const principal = within(screen.getByRole("main"));
    expect(principal.getAllByRole("heading", { level: 1 }).map((titulo) => titulo.textContent))
      .toEqual(["Consultar radicados"]);
    const hoja = within(screen.getByRole("region", { name: "Listado de documentos recibidos" }));
    expect(hoja.getByRole("heading", { name: "Listado de documentos recibidos", level: 2 })).toBeTruthy();
    expect(hoja.getByLabelText("Buscar radicados")).toBeTruthy();
    expect(hoja.getByLabelText("Tipo de comunicación")).toBeTruthy();
    expect(hoja.getByRole("table", { name: "Radicados" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Gestionar traslados" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Registrar nuevo radicado" }).getAttribute("href")).toBe("index.html");
    const enlaceAlertas = screen.getByRole("link", { name: "Ver alertas por dependencia" });
    expect(document.querySelector(enlaceAlertas.getAttribute("href")))
      .toBe(screen.getByRole("region", { name: "Alertas por dependencia" }));
    expect(screen.getByLabelText("Buscar radicados")).toBeTruthy();
    expect(screen.getByLabelText("Buscar radicados").placeholder).toBe(
      "Buscar por radicado, dependencia, documento o remitente…",
    );
    expect(screen.getByLabelText("Tipo de comunicación")).toBeTruthy();
    expect(screen.getByRole("region", { name: "Listado de radicados" })).toBeTruthy();
  });

  it("FE-097: la fila operativa muestra asunto, destino, plazo y la acción principal primero", async () => {
    Object.assign(registrosSimulados[0], {
      estado: "Respondido",
      asunto_documento: "<b>Asunto sintético</b>",
      dependencia_destino: "Oficina de Planeación",
    });
    Object.assign(registrosSimulados[1], {
      destino_todas_dependencias: 1,
      dependencia_destino: "Oficina de Planeación",
      requiere_respuesta: 0,
    });
    await abrirConsulta();
    const fila = (numero) => screen.getByRole("button", { name: numero }).closest("tr");
    expect(within(fila("RAD-001")).getByText("<b>Asunto sintético</b>")).toBeTruthy();
    expect(within(fila("RAD-001")).getByText("Para: Oficina de Planeación")).toBeTruthy();
    expect(within(fila("RAD-001")).queryByText("Requiere respuesta")).toBeNull();
    expect(within(fila("RAD-001").querySelector("td:last-child")).getAllByRole("button").map((boton) => boton.textContent))
      .toEqual(["Ver respuesta", "Ver comprobante", "Rotar PIN"]);
    expect(within(fila("RAD-002")).getByText("Para: Todas las dependencias")).toBeTruthy();
    expect(within(fila("RAD-002")).getByText("No requiere respuesta")).toBeTruthy();
    expect(within(fila("RAD-003")).queryByText(/^Para:/)).toBeNull();
    expect(fila("RAD-001").className).toContain("fila-plazo--por-vencer");
    expect(fila("RAD-002").className).toBe("");
    expect(fila("RAD-003").className).toContain("fila-plazo--vencido");
  });

  it("FE-099: la fila del funcionario muestra asunto, plazo y la acción principal primero", async () => {
    confirmarSesion.mockResolvedValue({ ...usuario, rol: "funcionario", dependencia_id: 3 });
    Object.assign(registrosSimulados[0], {
      asunto_documento: "Asunto sintético",
      dependencia_destino: "Oficina de Planeación",
      dependencia_destino_id: 3,
    });
    Object.assign(registrosSimulados[1], { requiere_respuesta: 0 });
    await abrirConsulta();
    const filaDe = (numero) => screen.getByRole("button", { name: numero }).closest("tr");
    const fila = filaDe("RAD-001");
    expect(within(fila).getByText("Asunto sintético")).toBeTruthy();
    expect(within(fila).queryByText("Requiere respuesta")).toBeNull();
    expect(within(filaDe("RAD-002")).getByText("No requiere respuesta")).toBeTruthy();
    expect(screen.queryByText(/^Para:/)).toBeNull();
    expect(fila.className).toBe("fila-plazo fila-plazo--por-vencer");
    expect(filaDe("RAD-003").className).toBe("fila-plazo fila-plazo--vencido");
    const acciones = within(fila.querySelector("td:last-child")).getAllByRole("button");
    expect(acciones.map((boton) => boton.textContent))
      .toEqual(["Responder", "Solicitar traslado", "Ver comprobante"]);
    expect(acciones.map((boton) => boton.classList.contains("accion-principal"))).toEqual([true, false, false]);
    expect(screen.queryByRole("button", { name: "Rotar PIN" })).toBeNull();
  });

  it("FE-097: orienta cuando los filtros no dejan resultados", async () => {
    const user = userEvent.setup({ delay: null });
    await abrirConsulta();
    await user.type(screen.getByLabelText("Buscar radicados"), "inexistente");
    await user.click(screen.getByRole("button", { name: "Buscar" }));
    expect(await screen.findByText("No se encontraron registros. Quita un filtro o cambia la búsqueda.")).toBeTruthy();
    const hoja = within(screen.getByRole("region", { name: "Listado de documentos recibidos" }));
    await user.click(hoja.getByRole("button", { name: "Quitar filtro Búsqueda: inexistente" }));
    await screen.findByText("Mostrando 3 de 3. Sin filtros activos.");
  });

  it("muestra el aviso de traslados pendientes dentro de Revisión de Ventanilla", async () => {
    confirmarSesion.mockResolvedValue({ ...usuario, rol: "ventanilla" });
    const base = solicitarApi.getMockImplementation();
    solicitarApi.mockImplementation(async (ruta, opciones) => {
      if (ruta.startsWith("/api/traslados?")) {
        return respuestaJson({ success: true, traslados: [], total: 0, paginas: 0, pendientes: 2 });
      }
      return base(ruta, opciones);
    });
    await abrirConsulta();
    const aviso = await screen.findByText("2 solicitudes de traslado");
    expect(aviso.closest('[role="status"]').getAttribute("aria-live")).toBe("polite");
    expect(screen.getByRole("heading", { name: "Revisión de Ventanilla" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Gestionar traslados" })).toBeTruthy();
  });

  it("carga destinos completos y confirma la solicitud remitiendo a la pestaña Traslados", async () => {
    confirmarSesion.mockResolvedValue({ ...usuario, rol: "funcionario", dependencia_id: 3 });
    registrosSimulados.forEach((radicado) => { radicado.dependencia_destino_id = 3; });
    const base = solicitarApi.getMockImplementation();
    solicitarApi.mockImplementation(async (ruta, opciones) => {
      if (ruta.endsWith("/traslados") && opciones?.method === "POST") {
        registrosSimulados[0].traslado_pendiente = true;
        return respuestaJson({ success: true, traslado: {
          id: 1, estado: "pendiente", numero_radicado: "RAD-20261110-0003",
        } });
      }
      if (ruta === "/api/dependencias") return respuestaJson({ success: true,
        dependencias: [{ id: 3, nombre: "Oficina de Planeación", activo: 1 }] });
      if (ruta === "/api/traslados/dependencias") return respuestaJson({ success: true, dependencias: [
        { id: 3, nombre: "Oficina de Planeación", activo: 1 },
        { id: 4, nombre: "SEDAM", activo: 1 },
        { id: 5, nombre: "Secretaría de Gobierno", activo: 1 },
        { id: 6, nombre: "Inactiva", activo: 0 },
      ] });
      return base(ruta, opciones);
    });
    const showModalOriginal = Object.getOwnPropertyDescriptor(HTMLDialogElement.prototype, "showModal");
    Object.defineProperty(HTMLDialogElement.prototype, "showModal", {
      configurable: true, value() { this.setAttribute("open", ""); },
    });
    try {
      await abrirConsulta();
      fireEvent.click(screen.getAllByRole("button", { name: "Solicitar traslado" })[0]);
      const selector = await screen.findByLabelText("Dependencia sugerida");
      await waitFor(() => expect(within(selector).getAllByRole("option")).toHaveLength(3));
      expect(within(selector).getByRole("option", { name: "SEDAM" }).value).toBe("4");
      expect(within(selector).getByRole("option", { name: "Secretaría de Gobierno" })).toBeTruthy();
      expect(within(selector).queryByRole("option", { name: "Oficina de Planeación" })).toBeNull();
      expect(within(selector).queryByRole("option", { name: "Inactiva" })).toBeNull();
      fireEvent.change(selector, { target: { value: "4" } });
      expect(selector.value).toBe("4");
      const alertas = screen.getByLabelText("Dependencia", { selector: "select" });
      expect(alertas.disabled).toBe(true);
      expect(within(alertas).queryByRole("option", { name: "SEDAM" })).toBeNull();
      fireEvent.change(screen.getByLabelText("Motivo de la solicitud"), {
        target: { value: "Revisar competencia de la dependencia de destino." },
      });
      fireEvent.click(screen.getByRole("button", { name: "Enviar solicitud a Ventanilla" }));
      const aviso = await screen.findByText("Solicitud de traslado confirmada para RAD-20261110-0003. Consulta Traslados para ver su estado.");
      expect(aviso.getAttribute("role")).toBe("status");
      expect(aviso.getAttribute("data-state")).toBe("success");
      await waitFor(() => expect(screen.getByLabelText("Estado de RAD-001").disabled).toBe(true));
      const fila = screen.getByLabelText("Estado de RAD-001").closest("tr");
      expect(within(fila).queryByRole("button", { name: "Solicitar traslado" })).toBeNull();
      expect(document.activeElement).toBe(within(fila).getByRole("button", { name: "RAD-001" }));
      expect(screen.getByRole("tab", { name: "Radicados" }).getAttribute("aria-selected")).toBe("true");
      expect(screen.getByRole("tab", { name: "Traslados" }).getAttribute("aria-selected")).toBe("false");
    } finally {
      if (showModalOriginal) Object.defineProperty(HTMLDialogElement.prototype, "showModal", showModalOriginal);
      else delete HTMLDialogElement.prototype.showModal;
    }
  });

  it("mantiene el detalle abierto y muestra localmente un fallo parcial de documentos", async () => {
    const alertar = simularAlerta();
    const base = solicitarApi.getMockImplementation();
    solicitarApi.mockImplementation(async (ruta, opciones) => {
      if (ruta.endsWith("/documentos")) throw Object.assign(new Error("Fuera de tu dependencia"), { status: 404 });
      return base(ruta, opciones);
    });
    await abrirConsulta();
    prepararDialogos();
    fireEvent.click(screen.getByRole("button", { name: "RAD-001" }));
    const modal = document.querySelector("#modal-detalle");
    await within(modal).findByText("Los documentos originales no están disponibles para esta dependencia.");
    expect(modal.open).toBe(true);
    expect(within(modal).getByRole("heading", { name: "Detalle del radicado: RAD-001" })).toBeTruthy();
    expect(alertar).not.toHaveBeenCalled();
  });

  it("no imprime la bandera numérica 0 en el resumen de un radicado no global", async () => {
    registrosSimulados[0].destino_todas_dependencias = 0;
    const base = solicitarApi.getMockImplementation();
    solicitarApi.mockImplementation(async (ruta, opciones) => {
      if (ruta.endsWith("/documentos")) return respuestaJson({ documentos: [] });
      return base(ruta, opciones);
    });
    await abrirConsulta();
    prepararDialogos();
    fireEvent.click(screen.getByRole("button", { name: "RAD-001" }));
    const modal = document.querySelector("#modal-detalle");
    await within(modal).findByText("Este radicado no tiene documentos adjuntos.");
    const resumen = within(modal).getByRole("region", { name: "Resumen del radicado" });
    const textosSueltos = Array.from(resumen.childNodes)
      .filter((nodo) => nodo.nodeType === Node.TEXT_NODE)
      .map((nodo) => nodo.textContent.trim())
      .filter(Boolean);
    expect(textosSueltos).not.toContain("0");
    expect(within(resumen).getByText("Dependencia responsable actual")).toBeTruthy();
    expect(within(resumen).queryByText("Destino compartido")).toBeNull();
  });

  describe("plazo y distribución del detalle", () => {
    async function abrirDetalleCon(datos, documentos = []) {
      const radicados = crearRadicados();
      Object.assign(radicados[0], {
        requiere_respuesta: 1, fecha_limite_actual: "2026-12-26", semaforo: undefined, ...datos,
      });
      const base = solicitarApi.getMockImplementation();
      solicitarApi.mockImplementation(async (ruta, opciones) => {
        if (ruta.startsWith("/api/radicados?")) return paginaRadicados(radicados, ruta);
        if (ruta.endsWith("/documentos")) return respuestaJson({ documentos });
        return base(ruta, opciones);
      });
      await abrirConsulta();
      prepararDialogos();
      await act(async () => fireEvent.click(screen.getByRole("button", { name: "RAD-001" })));
      const modal = document.querySelector("#modal-detalle");
      const resumen = within(modal).getByRole("region", { name: "Resumen del radicado" });
      return { modal, resumen, plazo: within(resumen).getByText("Fecha límite").closest(".modal-field") };
    }

    it.each([
      ["a_tiempo", "A tiempo (8 días)", "semaforo--verde"],
      ["alerta", "Por vencer (2 días)", "semaforo--amarillo"],
      ["vencido", "Vencido (3 días)", "semaforo--rojo"],
      ["completado", "Completado", "semaforo--completado"],
    ])("muestra el semáforo %s del servidor junto a la fecha límite", async (nivel, texto, clase) => {
      const { plazo } = await abrirDetalleCon({ semaforo: { nivel, texto } });
      expect(plazo.textContent).toContain(formatearFechaDia("2026-12-26"));
      expect(plazo.textContent).not.toContain("2026-12-26");
      expect(within(plazo).getByText(texto).className).toContain(clase);
    });

    it.each([
      ["no llega el semáforo", {}, formatearFechaDia("2026-12-26")],
      ["no hay término configurado", { semaforo: { nivel: "sin_termino", texto: "Sin término configurado" } },
        formatearFechaDia("2026-12-26")],
      ["no requiere respuesta", { requiere_respuesta: 0,
        semaforo: { nivel: "completado", texto: "Enterado" } }, "No aplica"],
      ["no hay fecha límite", { fecha_limite_actual: null }, "No registrado"],
    ])("omite el semáforo del detalle si %s", async (_caso, datos, fecha) => {
      const { plazo } = await abrirDetalleCon(datos);
      expect(plazo.querySelector(".semaforo")).toBeNull();
      expect(plazo.querySelector("p").textContent.trim()).toBe(fecha);
    });

    it("lee primero el asunto y el plazo, y deja documentos e historial después de la ficha", async () => {
      const { modal, resumen, plazo } = await abrirDetalleCon({});
      const contenido = modal.querySelector(".modal-content");
      expect([...contenido.querySelectorAll("h3")].map((titulo) => titulo.textContent)).toEqual([
        "Asunto", "Remitente", "Trámite", "Documentos adjuntos", "Historial de actuaciones",
      ]);
      expect(resumen.firstElementChild).toBe(plazo);
      expect(resumen.closest(".detalle-lateral")).toBeTruthy();
    });

    it.each([
      [["uno.pdf"], "1 documento disponible."],
      [["uno.pdf", "dos.pdf"], "2 documentos disponibles."],
    ])("cuenta los documentos adjuntos %j", async (nombres, texto) => {
      const { modal } = await abrirDetalleCon({}, nombres.map((nombre, indice) => ({
        id: indice + 1, nombre_archivo: nombre, ruta_archivo: nombre,
      })));
      expect(await within(modal).findByText(texto)).toBeTruthy();
      expect(within(modal).getByRole("button", { name: "Ver uno.pdf" })).toBeTruthy();
    });
  });

  it("conserva columnas y acciones únicas en las tarjetas de radicados", async () => {
    await abrirConsulta();
    const tabla = screen.getByRole("table", { name: "Radicados" });
    const fila = within(tabla).getByRole("button", { name: "RAD-001" }).closest("tr");
    const etiquetas = Array.from(fila.querySelectorAll(".tarjeta-etiqueta"));
    expect(etiquetas.map((etiqueta) => etiqueta.textContent)).toEqual([
      "Radicado", "Tipo / fecha", "Remitente", "Semáforo", "Estado", "Acciones",
    ]);
    expect(etiquetas.every((etiqueta) => etiqueta.getAttribute("aria-hidden") === "true")).toBe(true);
    expect(within(fila).getAllByRole("cell")).toHaveLength(6);
    expect(within(fila).getAllByRole("button", { name: "Responder" })).toHaveLength(1);
    expect(within(tabla).getAllByRole("columnheader")).toHaveLength(6);
    expect(screen.getByRole("region", { name: "Listado de radicados" }).tabIndex).toBe(0);
  });

  it("espera el PDF, bloquea clics duplicados y permite reintentar tras fallo de imagen", async () => {
    const alertar = simularAlerta();
    let rechazar;
    crearPdfComprobante.mockReset().mockImplementationOnce(() => new Promise((_, reject) => { rechazar = reject; }));
    const output = vi.fn(() => new Blob(["PDF"]));
    crearPdfComprobante.mockResolvedValue({ output });
    simularUrlsBlob("blob:marca");
    await abrirConsulta();
    document.querySelector(".receipt-dialog").showModal = vi.fn();
    const fila = screen.getByText("RAD-001", { selector: "button" }).closest("tr");
    const boton = within(fila).getByRole("button", { name: "Ver comprobante" });
    fireEvent.click(boton);
    fireEvent.click(boton);
    await waitFor(() => expect(crearPdfComprobante).toHaveBeenCalledTimes(1));
    expect(boton.disabled).toBe(true);
    expect(crearPdfComprobante).toHaveBeenCalledTimes(1);
    expect(screen.getByText("Generando comprobante…")).toBeTruthy();
    expect(URL.createObjectURL).not.toHaveBeenCalled();
    rechazar(new Error("No se pudo cargar el escudo"));
    await waitFor(() => expect(boton.disabled).toBe(false));
    expect(alertar).toHaveBeenCalledWith(expect.stringContaining("No se pudo cargar el escudo"));
    fireEvent.click(boton);
    await waitFor(() => expect(output).toHaveBeenCalledWith("blob"));
    expect(screen.getByTitle("Vista previa del comprobante").getAttribute("src")).toBe("blob:marca#view=FitH");
    expect(solicitarApi.mock.calls.filter(([ruta, opciones]) => ruta === "/api/radicados" && opciones?.method === "POST")).toHaveLength(0);
  });

  it("recupera el mismo PIN para reimprimir un comprobante externo sin crear otro radicado", async () => {
    const radicados = crearRadicados();
    const base = solicitarApi.getMockImplementation();
    solicitarApi.mockImplementation((ruta, opciones) => ruta.startsWith("/api/radicados?")
      ? Promise.resolve(paginaRadicados(radicados, ruta)) : base(ruta, opciones));
    const output = vi.fn(() => new Blob(["PDF"], { type: "application/pdf" }));
    crearPdfComprobante.mockResolvedValue({ output });
    simularUrlsBlob("blob:reimpresion");
    await abrirConsulta();
    prepararDialogos();
    const fila = screen.getByText("RAD-001", { selector: "button" }).closest("tr");
    await act(async () => fireEvent.click(within(fila).getByRole("button", { name: "Ver comprobante" })));
    expect(solicitarApi).toHaveBeenCalledWith("/api/public/portal/reimpresion/RAD-001");
    expect(crearPdfComprobante).toHaveBeenCalledWith(expect.objectContaining({
      portal_pin: "12345678",
      portal_url: expect.stringContaining("consultar.html?radicado=RAD-001"),
    }));
    expect(output).toHaveBeenCalledWith("blob");
    expect(solicitarApi.mock.calls.filter(([ruta]) => ruta === "/api/radicados").length).toBe(0);
  });

  it.each([
    ["funcionario", false],
    ["ventanilla", true],
    ["administrador", true],
  ])("FE-108: el comprobante externo para %s incluye el PIN: %s", async (rol, conPin) => {
    confirmarSesion.mockResolvedValue({
      ...usuario, rol, dependencia_id: rol === "funcionario" ? 3 : null,
    });
    const alertar = simularAlerta();
    crearPdfComprobante.mockResolvedValue({ output: () => new Blob(["PDF"]) });
    simularUrlsBlob("blob:por-rol");
    await abrirConsulta();
    prepararDialogos();
    const fila = screen.getByText("RAD-001", { selector: "button" }).closest("tr");
    await act(async () => fireEvent.click(within(fila).getByRole("button", { name: "Ver comprobante" })));
    expect(screen.getByTitle("Vista previa del comprobante")).toBeTruthy();
    expect(solicitarApi.mock.calls.some(([ruta]) => ruta.startsWith("/api/public/portal/reimpresion/"))).toBe(conPin);
    const [datos] = crearPdfComprobante.mock.calls.at(-1);
    expect(datos.numero_radicado).toBe("RAD-001");
    expect(datos.portal_pin).toBe(conPin ? "12345678" : undefined);
    expect(Boolean(datos.portal_url)).toBe(conPin);
    expect(alertar).not.toHaveBeenCalled();
  });

  it("mantiene el comprobante interno y explica cuando un externo antiguo no tiene PIN cifrado", async () => {
    const alertar = simularAlerta();
    const radicados = crearRadicados();
    const base = solicitarApi.getMockImplementation();
    solicitarApi.mockImplementation((ruta, opciones) => {
      if (ruta.startsWith("/api/radicados?")) return Promise.resolve(paginaRadicados(radicados, ruta));
      if (ruta.startsWith("/api/public/portal/reimpresion/")) {
        const error = new Error("Este radicado fue creado antes de habilitar la reimpresion segura; usa su comprobante inicial.");
        error.status = 409;
        throw error;
      }
      return base(ruta, opciones);
    });
    const output = vi.fn(() => new Blob(["PDF"], { type: "application/pdf" }));
    crearPdfComprobante.mockResolvedValue({ output });
    simularUrlsBlob("blob:legado");
    await abrirConsulta();
    prepararDialogos();
    const fila = screen.getByText("RAD-001", { selector: "button" }).closest("tr");
    await act(async () => fireEvent.click(within(fila).getByRole("button", { name: "Ver comprobante" })));
    expect(crearPdfComprobante).toHaveBeenCalledWith(expect.not.objectContaining({ portal_pin: expect.anything() }));
    expect(alertar).toHaveBeenCalledWith(expect.stringContaining("sin QR ni PIN"));
    expect(output).toHaveBeenCalledWith("blob");
  });

  it("reemplaza la vista previa por un aviso si el navegador no muestra PDF en la página", async () => {
    Object.defineProperty(navigator, "pdfViewerEnabled", { value: false, configurable: true });
    try {
      crearPdfComprobante.mockResolvedValue({ output: () => new Blob(["PDF"]) });
      simularUrlsBlob("blob:movil");
      await abrirConsulta();
      prepararDialogos();
      const fila = screen.getByText("RAD-001", { selector: "button" }).closest("tr");
      await act(async () => fireEvent.click(within(fila).getByRole("button", { name: "Ver comprobante" })));
      const recibo = document.querySelector(".receipt-dialog");
      expect(recibo.open).toBe(true);
      expect(recibo.querySelector(".comprobante-aviso").textContent)
        .toBe("Tu navegador no puede mostrar el PDF aquí. Usa Abrir PDF para verlo.");
      expect(screen.queryByTitle("Vista previa del comprobante")).toBeNull();
      expect(within(recibo).getByRole("link", { name: "Abrir PDF en otra pestaña" }).getAttribute("href")).toBe("blob:movil");
      fireEvent.click(within(recibo).getByRole("button", { name: "Cerrar" }));
      expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:movil");
      expect(recibo.querySelector(".comprobante-aviso")).toBeNull();
    } finally {
      delete navigator.pdfViewerEnabled;
    }
  });

  it("ignora un PDF que termina de generarse después de desmontar Consulta", async () => {
    let terminar;
    crearPdfComprobante.mockReset().mockImplementation(() => new Promise(resolve => { terminar = resolve; }));
    const output = vi.fn();
    simularUrlsBlob();
    const vista = render(<PaginaConsultaRadicados />);
    const fila = (await screen.findByText("RAD-001", { selector: "button" })).closest("tr");
    fireEvent.click(within(fila).getByRole("button", { name: "Ver comprobante" }));
    await waitFor(() => expect(terminar).toBeTypeOf("function"));
    vista.unmount();
    terminar({ output });
    await Promise.resolve();
    expect(output).not.toHaveBeenCalled();
    expect(URL.createObjectURL).not.toHaveBeenCalled();
  });

  it("descarta un comprobante pendiente si su dialogo se cierra antes de terminar", async () => {
    const pendiente = diferida();
    crearPdfComprobante.mockReturnValue(pendiente.promise);
    simularUrlsBlob("blob:descartado");
    await abrirConsulta();
    prepararDialogos();
    const fila = screen.getByText("RAD-001", { selector: "button" }).closest("tr");
    const boton = within(fila).getByRole("button", { name: "Ver comprobante" });
    fireEvent.click(boton);
    const modal = document.querySelector(".receipt-dialog");
    fireEvent(modal, new Event("close"));
    await act(async () => pendiente.resolve({ output: () => new Blob(["PDF"]) }));
    expect(modal.open).toBe(false);
    expect(URL.createObjectURL).not.toHaveBeenCalled();
    expect(boton.disabled).toBe(false);
  });

  it("presenta clasificación jurídica y contacto de una externa", async () => {
    const radicados = crearRadicados();
    Object.assign(radicados[0], {
      remitente_tipo_persona: "juridica", remitente_entidad: "Empresa registrada",
      remitente_nit: "900123456", remitente_email: "empresa@example.com",
    });
    const catalogos = solicitarApi.getMockImplementation();
    solicitarApi.mockImplementation(async (ruta, opciones) => {
      if (ruta.startsWith("/api/radicados?")) return paginaRadicados(radicados, ruta);
      if (ruta.endsWith("/documentos")) return respuestaJson({ documentos: [] });
      return catalogos(ruta, opciones);
    });
    const user = userEvent.setup({ delay: null });
    await abrirConsulta();
    document.querySelectorAll("dialog").forEach((dialogo) => {
      dialogo.showModal = vi.fn(() => dialogo.setAttribute("open", ""));
      dialogo.close = vi.fn(() => dialogo.removeAttribute("open"));
    });
    await user.click(screen.getByText("RAD-001", { selector: "button" }));
    expect(screen.getByText("Jurídica")).toBeTruthy();
    expect(screen.getByText("Empresa registrada")).toBeTruthy();
    expect(screen.getByText("900123456")).toBeTruthy();
    expect(screen.getByText("empresa@example.com")).toBeTruthy();
    expect(screen.queryByText("Dependencia remitente")).toBeNull();
  });

  it("muestra el rechazo de un PDF de más de 10 MB dentro del bloque de adjuntos", async () => {
    const user = userEvent.setup({ delay: null });
    const selector = await abrirRespuesta();
    const consulta = within(selector.closest("dialog"));

    await user.upload(selector, crearPdf("excedido.pdf", 10 * 1024 * 1024 + 1));

    const alerta = consulta.getByRole("alert");
    expect(alerta.textContent).toContain("excedido.pdf");
    expect(alerta.textContent).toContain("10485761 bytes");
    expect(alerta.textContent).toContain("10 MB");
    expect(alerta.closest(".respuesta-grupo")).toBeTruthy();
    expect(selector.getAttribute("aria-invalid")).toBe("true");
    expect(selector.getAttribute("aria-describedby")).toContain(alerta.id);
    expect(consulta.queryByRole("list", { name: "Archivos seleccionados" })).toBeNull();
  });

  it("conserva y envía los PDFs anteriores al rechazar una selección nueva", async () => {
    const user = userEvent.setup({ delay: null });
    const selector = await abrirRespuesta();
    const consulta = within(selector.closest("dialog"));
    const valido = crearPdf("anterior.pdf", 32);
    await user.selectOptions(consulta.getByLabelText("Plantilla institucional"), "general");
    completarPlantilla(consulta);
    await user.upload(selector, valido);
    await user.upload(selector, crearPdf("excedido.pdf", 10 * 1024 * 1024 + 1));

    expect(consulta.getByRole("alert").textContent).toContain("Se conservan");
    expect(within(consulta.getByRole("list", { name: "Archivos seleccionados" })).getByText(/anterior.pdf/)).toBeTruthy();
    expect(consulta.getByLabelText("Plantilla institucional").value).toBe("general");
    expect(consulta.getByLabelText(/Contenido de la respuesta/).value).toContain("En atención");
    expect(consulta.getByRole("region", { name: "Radicado a responder" })).toBeTruthy();
    expect(consulta.getByRole("region", { name: "Redacción" })).toBeTruthy();
    expect(consulta.getByRole("region", { name: "Adjuntos de la respuesta" })).toBeTruthy();
    const contador = document.getElementById("contador-respuesta");
    expect(contador.textContent).toContain(`${consulta.getByLabelText(/Contenido de la respuesta/).value.length} / 10.000`);
    expect(consulta.getByLabelText(/Contenido de la respuesta/).getAttribute("aria-describedby")).toBe("contador-respuesta");

    const original = solicitarApi.getMockImplementation();
    solicitarApi.mockImplementation(async (ruta, opciones = {}) => {
      if (opciones.method === "POST") {
        return {
          ok: true,
          json: async () => ({
            success: true,
            estado: "Respondido",
            numero_radicado_respuesta: "RAD-20261210-0009",
          }),
        };
      }
      if (ruta.endsWith("/respuesta")) return respuestaJson({
        respuesta: { contenido: "Respuesta guardada", documentos: [] },
      });
      return original(ruta, opciones);
    });
    await user.click(consulta.getByRole("button", { name: "Enviar respuesta" }));

    const envio = solicitarApi.mock.calls.find(([, opciones]) => opciones?.method === "POST");
    expect(envio[1].body.getAll("archivos")).toEqual([valido]);
    await waitFor(() => expect(consulta.queryByLabelText(/Documentos de respuesta/)).toBeNull());
    expect(
      consulta
        .getAllByRole("status")
        .some((elemento) =>
          /Respuesta guardada correctamente\.\s+Radicado de respuesta:\s+RAD-20261210-0009/.test(
            elemento.textContent,
          ),
        ),
    ).toBe(true);
  });

  it("acepta exactamente 10 MB y limpia el error al reemplazar la selección", async () => {
    const user = userEvent.setup({ delay: null });
    const selector = await abrirRespuesta();
    const consulta = within(selector.closest("dialog"));
    await user.upload(selector, crearPdf("excedido.pdf", 10 * 1024 * 1024 + 1));
    await user.upload(selector, crearPdf("limite.pdf", 10 * 1024 * 1024));

    expect(consulta.queryByRole("alert")).toBeNull();
    expect(selector.getAttribute("aria-invalid")).toBe("false");
    expect(consulta.getByText(/limite.pdf/)).toBeTruthy();
  });

  it("presenta el selector de adjuntos con contador y permite quitar archivos", async () => {
    const user = userEvent.setup({ delay: null });
    const selector = await abrirRespuesta();
    const consulta = within(selector.closest("dialog"));

    expect(selector.id).toBe("adjunto-respuesta");
    expect(selector.multiple).toBe(true);
    expect(selector.accept).toContain("application/pdf");
    expect(selector.tabIndex).toBe(-1);
    expect(selector.getAttribute("aria-describedby")).toContain("ayuda-adjuntos-respuesta");
    const botonSeleccion = consulta.getByRole("button", { name: "Seleccionar archivos PDF" });
    const cancelar = consulta.getByRole("button", { name: "Cancelar" });
    expect(botonSeleccion.tagName).toBe("BUTTON");
    expect(botonSeleccion.getAttribute("type")).toBe("button");
    botonSeleccion.focus();
    await user.tab();
    expect(document.activeElement).toBe(cancelar);
    expect(selector).not.toBe(document.activeElement);
    expect(selector.closest("dialog").contains(document.activeElement)).toBe(true);
    const abrirSelector = vi.spyOn(selector, "click");
    await user.click(botonSeleccion);
    expect(abrirSelector).toHaveBeenCalledTimes(1);
    expect(consulta.getByText("De 1 a 5 archivos PDF · Máximo 10 MB por archivo")).toBeTruthy();
    expect(consulta.getByText("o arrástralos aquí")).toBeTruthy();

    await user.upload(selector, [crearPdf("uno.pdf", 32), crearPdf("dos.pdf", 32)]);
    expect(document.activeElement).toBe(botonSeleccion);
    const contador = consulta.getByText("2 de 5 archivos seleccionados");
    expect(contador.closest('[role="status"]')).toBeTruthy();
    expect(consulta.getAllByRole("button", { name: /^Quitar / })).toHaveLength(2);

    await user.click(consulta.getByRole("button", { name: "Quitar uno.pdf" }));
    expect(consulta.getByText("1 de 5 archivos seleccionados")).toBeTruthy();
    expect(consulta.queryByText("uno.pdf")).toBeNull();
    abrirSelector.mockRestore();
  });

  it("mantiene abierto el modal al cancelar el selector nativo y conserva el formulario", async () => {
    const user = userEvent.setup({ delay: null });
    const selector = await abrirRespuesta();
    const dialogo = selector.closest("dialog");
    const consulta = within(dialogo);
    const botonSeleccion = consulta.getByRole("button", { name: "Seleccionar archivos PDF" });
    const contenido = consulta.getByLabelText("Contenido de la respuesta *");
    const archivo = crearPdf("conservar.pdf", 100);
    const texto = "Respuesta que debe permanecer abierta.";

    fireEvent.change(contenido, { target: { value: texto } });
    await user.upload(selector, archivo);
    const publicacionesAntes = solicitarApi.mock.calls.filter(([, opciones]) => opciones?.method === "POST");

    await user.click(botonSeleccion);
    const cancelacionSelector = new Event("cancel", { cancelable: true });
    await act(async () => fireEvent(dialogo, cancelacionSelector));
    await act(async () => new Promise((resolve) => window.setTimeout(resolve, 0)));

    expect(cancelacionSelector.defaultPrevented).toBe(true);
    expect(dialogo.open).toBe(true);
    expect(document.activeElement).toBe(botonSeleccion);
    expect(contenido.value).toBe(texto);
    expect(consulta.getByText("conservar.pdf")).toBeTruthy();
    expect(solicitarApi.mock.calls.filter(([, opciones]) => opciones?.method === "POST"))
      .toHaveLength(publicacionesAntes.length);

    await user.click(botonSeleccion);
    const segundaCancelacion = new Event("cancel", { cancelable: true });
    await act(async () => fireEvent(dialogo, segundaCancelacion));
    await act(async () => new Promise((resolve) => window.setTimeout(resolve, 0)));
    expect(dialogo.open).toBe(true);

    const escapeModal = new Event("cancel", { cancelable: true });
    await act(async () => fireEvent(dialogo, escapeModal));
    expect(escapeModal.defaultPrevented).toBe(true);
    expect(dialogo.open).toBe(true);
    await user.click(consulta.getByRole("button", { name: "Descartar" }));
    expect(dialogo.open).toBe(false);
  });

  it("rechaza más de cinco PDFs y extensiones inválidas sin borrar los anteriores", async () => {
    const user = userEvent.setup({ applyAccept: false, delay: null });
    const selector = await abrirRespuesta();
    const consulta = within(selector.closest("dialog"));
    await user.upload(selector, crearPdf("anterior.pdf", 32));
    await user.upload(selector, Array.from({ length: 7 }, (_, i) => crearPdf(`${i}.pdf`, 32)));
    expect(consulta.getByRole("alert").textContent).toContain("máximo 5");
    expect(consulta.getByText("Seleccionaste 7 archivos. El máximo permitido es 5 PDF.")).toBeTruthy();
    expect(consulta.getByText("Se conservan los adjuntos válidos anteriores.")).toBeTruthy();
    await user.upload(selector, new File(["texto"], "invalido.txt", { type: "text/plain" }));
    expect(consulta.getByRole("alert").textContent).toContain("invalido.txt");
    expect(consulta.getByText(/anterior.pdf/)).toBeTruthy();
    fireEvent.change(selector, { target: { files: [] } });
    expect(consulta.getByText(/anterior.pdf/)).toBeTruthy();
  });

  it("admite cinco PDFs, rechaza archivos vacíos y reinicia los adjuntos al reabrir", async () => {
    const user = userEvent.setup({ delay: null });
    const selector = await abrirRespuesta();
    const dialogo = selector.closest("dialog");
    const consulta = within(dialogo);
    await user.upload(selector, Array.from({ length: 5 }, (_, i) => crearPdf(`${i}.pdf`, 32)));
    expect(within(consulta.getByRole("list", { name: "Archivos seleccionados" })).getAllByRole("listitem")).toHaveLength(5);
    await user.upload(selector, crearPdf("vacio.pdf", 0));
    expect(consulta.getByRole("alert").textContent).toContain("está vacío");
    expect(within(consulta.getByRole("list", { name: "Archivos seleccionados" })).getAllByRole("listitem")).toHaveLength(5);

    await user.click(consulta.getByRole("button", { name: "Cancelar" }));
    await user.click(consulta.getByRole("button", { name: "Descartar" }));
    fireEvent(dialogo, new Event("close"));
    await waitFor(() => expect(consulta.queryByLabelText(/Documentos de respuesta/)).toBeNull());
    const fila = screen.getByText("RAD-001", { selector: "button" }).closest("tr");
    await user.click(within(fila).getByRole("button", { name: "Responder" }));
    consulta.getByLabelText(/Documentos de respuesta/);
    expect(consulta.queryByRole("alert")).toBeNull();
    expect(consulta.queryByRole("list", { name: "Archivos seleccionados" })).toBeNull();
  });

  describe("FE-103: plantillas y borrador al responder", () => {
    async function abrirFormulario(datos = {}, rol = "funcionario") {
      confirmarSesion.mockResolvedValue({ ...usuario, rol, dependencia_id: rol === "funcionario" ? 3 : null });
      Object.assign(registrosSimulados[0], {
        asunto_documento: "Certificado sintético", dependencia_destino: "Oficina de Planeación",
        fecha_limite_actual: "2026-12-15", ...datos,
      });
      const selector = await abrirRespuesta();
      const modal = selector.closest("dialog");
      const consulta = within(modal);
      return { modal, consulta, selector, user: userEvent.setup({ delay: null }),
        plantilla: consulta.getByLabelText("Plantilla institucional"),
        contenido: consulta.getByLabelText("Contenido de la respuesta *") };
    }
    const escape = (modal) => {
      const evento = new Event("cancel", { cancelable: true });
      fireEvent(modal, evento);
      expect(evento.defaultPrevented).toBe(true);
    };
    const REEMPLAZO = { name: "¿Reemplazar el texto escrito?" };
    const DESCARTE = { name: "¿Descartar la respuesta?" };

    it("muestra a quién se responde, la dependencia y el plazo con su semáforo", async () => {
      const { consulta } = await abrirFormulario();
      const ficha = consulta.getByRole("region", { name: "Radicado a responder" });
      for (const texto of ["Certificado sintético", "Ana García", "Externa", "Oficina de Planeación",
        formatearFechaDia("2026-12-15"), "Por vencer", "la respuesta ya no se puede editar"])
        expect(ficha.textContent).toContain(texto);
    });

    it("aplica plantillas sin preguntar mientras nadie las haya modificado", async () => {
      const { user, consulta, plantilla, contenido } = await abrirFormulario();
      await user.selectOptions(plantilla, "general");
      expect(contenido.value).toContain("Cordial saludo, Ana García:");
      expect(contenido.value).toMatch(/Atentamente,\n\nAna Pérez\nOficina de Planeación$/);
      await user.selectOptions(plantilla, "no_disponible");
      expect(contenido.value).toContain("no dispone de la información solicitada");
      expect(consulta.queryByRole("group", REEMPLAZO)).toBeNull();
      await user.selectOptions(plantilla, "");
      expect(contenido.value).toBe("");
    });

    it("pregunta antes de reemplazar un texto escrito; conservar no cambia nada", async () => {
      const { user, modal, consulta, plantilla, contenido } = await abrirFormulario();
      fireEvent.change(contenido, { target: { value: "Texto propio del funcionario." } });
      await user.selectOptions(plantilla, "general");
      expect(consulta.getByRole("group", REEMPLAZO)).toBeTruthy();
      expect(document.activeElement).toBe(consulta.getByRole("button", { name: "Conservar mi texto" }));
      expect(plantilla.value).toBe("");
      await user.click(consulta.getByRole("button", { name: "Conservar mi texto" }));
      expect(contenido.value).toBe("Texto propio del funcionario.");
      expect(document.activeElement).toBe(plantilla);

      await user.selectOptions(plantilla, "general");
      escape(modal);
      expect(modal.open).toBe(true);
      expect(consulta.queryByRole("group", REEMPLAZO)).toBeNull();
      expect(contenido.value).toBe("Texto propio del funcionario.");

      await user.selectOptions(plantilla, "general");
      await user.click(consulta.getByRole("button", { name: "Reemplazar" }));
      expect(plantilla.value).toBe("general");
      expect(contenido.value).toContain("nos permitimos informarle lo siguiente");
    });

    it("«Sin plantilla» conserva un texto modificado", async () => {
      const { user, plantilla, contenido, consulta } = await abrirFormulario();
      await user.selectOptions(plantilla, "general");
      fireEvent.change(contenido, { target: { value: `${contenido.value} Ajuste.` } });
      await user.selectOptions(plantilla, "");
      expect(plantilla.value).toBe("");
      expect(contenido.value).toContain("Ajuste.");
      expect(consulta.queryByRole("group", REEMPLAZO)).toBeNull();
    });

    it("bloquea el envío con espacios sin completar o sin PDF, lleva a lo que falta y luego envía", async () => {
      const { user, consulta, plantilla, contenido } = await abrirFormulario();
      expect(consulta.queryByRole("button", { name: "Ir al espacio" })).toBeNull();
      await user.selectOptions(plantilla, "no_procedente");
      expect(consulta.getByText("Completa 2 espacios de la plantilla para poder enviar.").getAttribute("role")).toBe("status");
      await user.click(consulta.getByRole("button", { name: "Ir al espacio" }));
      expect(document.activeElement).toBe(contenido);
      expect(contenido.value.slice(contenido.selectionStart, contenido.selectionEnd)).toBe("[Explica las razones]");
      fireEvent.change(contenido, { target: { value: contenido.value.replace("[Explica las razones]", "Motivo.") } });
      expect(consulta.getByText("Completa 1 espacio de la plantilla para poder enviar.")).toBeTruthy();

      const original = solicitarApi.getMockImplementation();
      solicitarApi.mockImplementation(async (ruta, opciones = {}) => {
        if (opciones.method === "POST") throw new Error("Fallo sintético");
        return original(ruta, opciones);
      });
      const enviar = consulta.getByRole("button", { name: "Enviar respuesta" });
      expect(enviar.getAttribute("aria-disabled")).toBe("true");
      await user.click(enviar);
      fireEvent.submit(contenido.closest("form"));
      expect(solicitarApi.mock.calls.some(([, opciones]) => opciones?.method === "POST")).toBe(false);
      expect(document.activeElement).toBe(contenido);
      expect(contenido.value.slice(contenido.selectionStart, contenido.selectionEnd)).toBe("[Indica la norma o el procedimiento aplicable]");

      fireEvent.change(contenido, { target: { value: contenido.value.replace("[Indica la norma o el procedimiento aplicable]", "Norma [1].") } });
      expect(consulta.getByText("Adjunta al menos un PDF para poder enviar.").getAttribute("role")).toBe("status");
      const seleccionar = consulta.getByRole("button", { name: "Seleccionar archivos PDF" });
      for (const accion of ["Enviar respuesta", "Ir a adjuntos"]) {
        contenido.focus();
        await user.click(consulta.getByRole("button", { name: accion }));
        expect(document.activeElement).toBe(seleccionar);
      }
      expect(enviar.getAttribute("aria-disabled")).toBe("true");
      expect(solicitarApi.mock.calls.some(([, opciones]) => opciones?.method === "POST")).toBe(false);

      const adjuntar = () => user.upload(consulta.getByLabelText(/Documentos de respuesta/), crearPdf("oficio.pdf", 32));
      await adjuntar();
      expect(enviar.hasAttribute("aria-disabled")).toBe(false);
      await user.click(consulta.getByRole("button", { name: /Quitar/ }));
      expect(enviar.getAttribute("aria-disabled")).toBe("true");
      await adjuntar();
      await user.click(enviar);
      const envio = solicitarApi.mock.calls.find(([, opciones]) => opciones?.method === "POST");
      expect([...envio[1].body.keys()]).toEqual(["contenido", "plantilla", "archivos"]);
      expect(envio[1].body.get("plantilla")).toBe("no_procedente");
      expect(envio[1].body.get("contenido")).toBe(contenido.value);
    });

    it("escribir no redibuja la página de Consulta", async () => {
      const { contenido, consulta } = await abrirFormulario();
      // React puede redibujar una vez más tras el primer cambio de estado.
      for (const texto of ["Texto propio del funcionari", "Texto propio del funcionario"])
        fireEvent.change(contenido, { target: { value: texto } });
      const formatos = vi.spyOn(Intl, "DateTimeFormat");
      for (const letra of ["a", "b", "c"])
        fireEvent.change(contenido, { target: { value: `${contenido.value}${letra}` } });
      // Las fechas de la tabla se formatean en cada redibujado de la página.
      expect(formatos).not.toHaveBeenCalled();
      formatos.mockRestore();
      expect(consulta.getByText(/^31 \/ 10\.000/)).toBeTruthy();
    });

    it.each(["Cancelar", "Cerrar", "Escape"])("con un borrador, %s confirma antes de descartar", async (cierre) => {
      const { user, modal, consulta, contenido } = await abrirFormulario();
      fireEvent.change(contenido, { target: { value: "Borrador del funcionario." } });
      contenido.focus();
      const cerrar = async () => {
        if (cierre === "Escape") escape(modal);
        else await user.click(consulta.getByRole("button", { name: cierre }));
      };
      await cerrar();
      expect(consulta.getByRole("group", DESCARTE)).toBeTruthy();
      expect(consulta.queryByRole("button", { name: "Enviar respuesta" })).toBeNull();
      const seguir = consulta.getByRole("button", { name: "Seguir escribiendo" });
      expect(document.activeElement).toBe(seguir);
      if (cierre === "Escape") escape(modal);
      else await user.click(seguir);
      expect(modal.open).toBe(true);
      expect(contenido.value).toBe("Borrador del funcionario.");
      expect(document.activeElement).toBe(cierre === "Escape"
        ? contenido : consulta.getByRole("button", { name: cierre }));

      await cerrar();
      await user.click(consulta.getByRole("button", { name: "Descartar" }));
      expect(modal.open).toBe(false);
      expect(solicitarApi.mock.calls.filter(([, opciones]) => opciones?.method === "POST")).toHaveLength(0);
    });

    it("cierra directo si solo hay una plantilla sin tocar y confirma si hay un PDF", async () => {
      const { user, modal, consulta, plantilla } = await abrirFormulario();
      await user.selectOptions(plantilla, "general");
      await user.click(consulta.getByRole("button", { name: "Cancelar" }));
      expect(modal.open).toBe(false);

      const fila = screen.getByText("RAD-001", { selector: "button" }).closest("tr");
      fireEvent.click(within(fila).getByRole("button", { name: "Responder" }));
      expect(consulta.getByLabelText("Contenido de la respuesta *").value).toBe("");
      await user.upload(consulta.getByLabelText(/Documentos de respuesta/), crearPdf("soporte.pdf", 32));
      await user.click(consulta.getByRole("button", { name: "Cancelar" }));
      expect(modal.open).toBe(true);
      expect(consulta.getByRole("group", DESCARTE)).toBeTruthy();
    });

    it("reabre con el borrador si el navegador fuerza el cierre", async () => {
      const { modal, consulta, contenido } = await abrirFormulario();
      fireEvent.change(contenido, { target: { value: "Borrador del funcionario." } });
      modal.removeAttribute("open");
      fireEvent(modal, new Event("close"));
      expect(modal.open).toBe(true);
      expect(contenido.value).toBe("Borrador del funcionario.");
      expect(consulta.getByRole("group", DESCARTE)).toBeTruthy();
    });

    describe("FE-105: excepción del Administrador", () => {
      const MOTIVO = "Motivo de la excepción *";
      const GLOBAL = {
        destino_todas_dependencias: 1, requiere_respuesta: 1, dependencia_responsable_id: 8,
        dependencia_destino: "Todas las dependencias",
        asignaciones: [{ radicado_dependencia_id: 50, dependencia_id: 8, dependencia_nombre: "Jurídica Sintética", estado: "Recibido" }],
      };

      it.each([
        ["externo", {}, "Oficina de Planeación"],
        ["global", GLOBAL, "Jurídica Sintética"],
      ])("en un %s pide el motivo, firma en nombre de la dependencia y lo envía", async (_, datos, dependencia) => {
        const { user, consulta, plantilla, contenido, selector } = await abrirFormulario(datos, "administrador");
        const grupo = within(consulta.getByRole("group", { name: `Respondes en nombre de ${dependencia}` }));
        const motivo = grupo.getByLabelText(MOTIVO);
        expect(motivo.maxLength).toBe(2000);
        await user.selectOptions(plantilla, "general");
        expect(contenido.value).toContain(`Ana Pérez\nAdministrador, en nombre de ${dependencia}`);
        expect(consulta.getByText("Completa 1 espacio de la plantilla para poder enviar.")).toBeTruthy();
        fireEvent.change(contenido, { target: { value: contenido.value.replace("[Escribe aquí la respuesta]", "Respuesta.") } });

        const enviar = consulta.getByRole("button", { name: "Enviar respuesta" });
        const envios = () => solicitarApi.mock.calls.filter(([, opciones]) => opciones?.method === "POST");
        fireEvent.change(motivo, { target: { value: "  Ausencia " } });
        expect(consulta.getByText("Escribe el motivo de la excepción para poder enviar.").getAttribute("role")).toBe("status");
        expect(enviar.getAttribute("aria-disabled")).toBe("true");
        for (const accion of ["Enviar respuesta", "Ir al motivo"]) {
          contenido.focus();
          await user.click(consulta.getByRole("button", { name: accion }));
          expect(document.activeElement).toBe(motivo);
        }
        fireEvent.change(motivo, { target: { value: `  ${MOTIVO_EXCEPCION} ` } });
        expect(consulta.getByText("Adjunta al menos un PDF para poder enviar.")).toBeTruthy();
        await user.upload(selector, crearPdf("oficio.pdf", 32));
        expect(envios()).toHaveLength(0);

        const original = solicitarApi.getMockImplementation();
        solicitarApi.mockImplementation(async (ruta, opciones = {}) => {
          if (opciones.method === "POST") throw new Error("Rechazo sintético");
          return original(ruta, opciones);
        });
        await user.click(enviar);
        expect(envios()).toHaveLength(1);
        const { body } = envios()[0][1];
        expect([...body.keys()]).toEqual(["contenido", "plantilla", "motivo_excepcion", "archivos"]);
        expect(body.get("motivo_excepcion")).toBe(MOTIVO_EXCEPCION);
        expect(await consulta.findByText(/Rechazo sintético/)).toBeTruthy();
        expect(motivo.value.trim()).toBe(MOTIVO_EXCEPCION);
      });

      it("no pide motivo al funcionario", async () => {
        const { consulta } = await abrirFormulario();
        expect(consulta.queryByLabelText(MOTIVO)).toBeNull();
        expect(consulta.queryByText(/Respondes en nombre de/)).toBeNull();
      });

      it("trata el motivo como borrador y lo descarta al volver a abrir", async () => {
        const { user, modal, consulta } = await abrirFormulario({}, "administrador");
        fireEvent.change(consulta.getByLabelText(MOTIVO), { target: { value: "Motivo" } });
        await user.click(consulta.getByRole("button", { name: "Cancelar" }));
        expect(consulta.getByRole("group", DESCARTE)).toBeTruthy();
        await user.click(consulta.getByRole("button", { name: "Descartar" }));
        const fila = screen.getByText("RAD-001", { selector: "button" }).closest("tr");
        fireEvent.click(within(fila).getByRole("button", { name: "Responder" }));
        expect(consulta.getByLabelText(MOTIVO).value).toBe("");
        await user.click(consulta.getByRole("button", { name: "Cancelar" }));
        expect(modal.open).toBe(false);
      });

      it("escribir el motivo no redibuja la página de Consulta", async () => {
        const { consulta } = await abrirFormulario({}, "administrador");
        const motivo = consulta.getByLabelText(MOTIVO);
        for (const texto of ["Motivo suficiente", "Motivo suficiente."])
          fireEvent.change(motivo, { target: { value: texto } });
        const formatos = vi.spyOn(Intl, "DateTimeFormat");
        for (const letra of ["a", "b", "c"])
          fireEvent.change(motivo, { target: { value: `${motivo.value}${letra}` } });
        expect(formatos).not.toHaveBeenCalled();
        formatos.mockRestore();
      });

      it("no ofrece Responder a Ventanilla ni a una dependencia no responsable del global", async () => {
        Object.assign(registrosSimulados[0], GLOBAL);
        for (const [rol, dependencia_id] of [["ventanilla", null], ["funcionario", 3]]) {
          confirmarSesion.mockResolvedValue({ ...usuario, rol, dependencia_id });
          const { unmount } = render(<PaginaConsultaRadicados />);
          const fila = (await screen.findByText("RAD-001", { selector: "button" })).closest("tr");
          expect(within(fila).queryByRole("button", { name: "Responder" })).toBeNull();
          unmount();
        }
      });
    });
  });

  it("comparte encabezado accesible y tarjetas en Responder con nombres PDF largos", async () => {
    const user = userEvent.setup({ delay: null });
    const selector = await abrirRespuesta();
    const modal = screen.getByRole("dialog", {
      name: "Respuesta institucional Trámite principal: RAD-001",
    });
    const consulta = within(modal);
    expect(consulta.getByRole("heading", {
      name: "Respuesta institucional Trámite principal: RAD-001",
    }).querySelector(".respuesta-numero").textContent).toBe("Trámite principal: RAD-001");
    const pie = within(modal.querySelector(".modal-footer"));
    const enviar = pie.getByRole("button", { name: "Enviar respuesta" });
    expect(enviar.className).toBe("respuesta-enviar");
    expect(enviar.disabled).toBe(true);
    for (const nombre of ["Redacción", "Adjuntos de la respuesta"]) {
      expect(consulta.getByRole("region", { name: nombre }).className).toContain("respuesta-grupo");
    }
    const plantilla = consulta.getByLabelText("Plantilla institucional");
    expect(Array.from(plantilla.options).map((opcion) => opcion.textContent)).toEqual([
      "Sin plantilla",
      "Respuesta general",
      "Entrega de información",
      "Información no disponible",
      "Solicitud no procedente",
    ]);
    expect(consulta.getByText(/Las plantillas solo preparan el texto/)).toBeTruthy();
    expect(plantilla.getAttribute("aria-describedby")).toBe("ayuda-plantilla-respuesta");
    await user.selectOptions(plantilla, "informacion");
    expect(consulta.getByLabelText(/Contenido de la respuesta/).value).toContain("adjuntamos la información requerida");
    const nombreLargo = `${"documento-institucional-".repeat(12)}.pdf`;
    await user.upload(selector, crearPdf(nombreLargo, 1024));
    const nombre = consulta.getByText(nombreLargo);
    expect(nombre.className).toBe("detalle-archivo-nombre");
    expect(nombre.closest("li").querySelector(".detalle-archivo-tamano").textContent).toBe("0.0 MB");
    expect(pie.getByRole("button", { name: "Cancelar" }).className).not.toContain("respuesta-enviar");
    await user.selectOptions(plantilla, "general");
    expect(enviar.disabled).toBe(false);
  });

  it.each([
    { errorServidor: "Cada PDF debe pesar máximo 10 MB." },
    {
      errorServidor: "El archivo PDF está cifrado o protegido con contraseña y no se puede validar. Adjunta una copia sin protección, si tienes autorización para hacerlo.",
      protegido: true,
    },
  ])("mantiene visible el rechazo del servidor: $errorServidor", async ({ errorServidor, protegido }) => {
    const user = userEvent.setup({ delay: null });
    const selector = await abrirRespuesta();
    const consulta = within(selector.closest("dialog"));
    const adjuntos = [crearPdf("protegido.pdf", 32)];
    await user.upload(selector, adjuntos);
    await user.selectOptions(consulta.getByLabelText("Plantilla institucional"), "general");
    completarPlantilla(consulta);
    const original = solicitarApi.getMockImplementation();
    solicitarApi.mockImplementation(async (ruta, opciones = {}) => {
      if (opciones.method === "POST") throw new Error(errorServidor);
      return original(ruta, opciones);
    });
    await user.click(consulta.getByRole("button", { name: "Enviar respuesta" }));
    const mensaje = await consulta.findByText(errorServidor);
    expect(mensaje.closest(".respuesta-adjuntos-error")).toBeTruthy();
    expect(consulta.getByText("No se pudo adjuntar el documento")).toBeTruthy();
    expect(consulta.queryByText("Enviando respuesta…")).toBeNull();
    expect(solicitarApi.mock.calls.filter(([, opciones]) => opciones?.method === "POST")).toHaveLength(1);
    const envio = solicitarApi.mock.calls.find(([, opciones]) => opciones?.method === "POST");
    expect(envio[1].body.getAll("archivos")).toEqual(adjuntos);
    expect(consulta.getByLabelText("Plantilla institucional").value).toBe("general");
    if (protegido) {
      expect(consulta.getByText(/protegido.pdf/)).toBeTruthy();
      expect(consulta.getByText("Retira el archivo protegido o selecciona una copia PDF sin contraseña.")).toBeTruthy();
      expect(consulta.getByLabelText(/Contenido de la respuesta/).value).toContain("En atención");
      expect(consulta.getByRole("button", { name: "Enviar respuesta" }).disabled).toBe(false);
    }
  });

  it("descarta metadatos tardios al cambiar de radicado y al cerrar el detalle", async () => {
    const primera = diferida();
    const segunda = diferida();
    const base = solicitarApi.getMockImplementation();
    solicitarApi.mockImplementation((ruta, opciones) => {
      if (ruta === "/api/radicados/RAD-001/documentos") return primera.promise;
      if (ruta === "/api/radicados/RAD-002/documentos") return segunda.promise;
      return base(ruta, opciones);
    });
    await abrirConsulta();
    prepararDialogos();
    fireEvent.click(screen.getByText("RAD-001", { selector: "button" }));
    fireEvent.click(screen.getByText("RAD-002", { selector: "button" }));
    await act(async () => segunda.resolve(respuestaJson({ documentos: [
      { id: 2, nombre_archivo: "segundo.pdf" },
    ] })));
    const modal = document.querySelector("#modal-detalle");
    expect(within(modal).getByText("Ver segundo.pdf")).toBeTruthy();
    await act(async () => primera.resolve(respuestaJson({ documentos: [
      { id: 1, nombre_archivo: "primero.pdf" },
    ] })));
    expect(within(modal).queryByText("Ver primero.pdf")).toBeNull();
    expect(within(modal).getByText("Ver segundo.pdf")).toBeTruthy();
    fireEvent.click(within(modal).getByRole("button", { name: "Cerrar" }));
    expect(modal.open).toBe(false);
    const tercera = diferida();
    solicitarApi.mockImplementation((ruta, opciones) => ruta.endsWith("/documentos") ? tercera.promise : base(ruta, opciones));
    fireEvent.click(screen.getByText("RAD-001", { selector: "button" }));
    fireEvent(modal, new Event("cancel", { cancelable: true }));
    await act(async () => tercera.reject(new Error("Fallo tardio")));
    expect(modal.open).toBe(false);
    expect(within(modal).queryByText(/Fallo tardio/)).toBeNull();
  });

  it("presenta el historial paginado y no muestra identificadores de red o sesión", async () => {
    const primera = {
      success: true,
      historial: [{
        id: 8, event_type: "estado_cambiado", valor_anterior: "Recibido",
        valor_nuevo: "En trámite", actor_name: "María", dependencia_nombre: "Planeación",
        ocurrido_en_utc: "2026-10-25 16:00:00.123000", ip_address: "192.0.2.1",
        session_id: "secreto",
      }],
      next_cursor: 8, has_more: true,
    };
    const base = solicitarApi.getMockImplementation();
    solicitarApi.mockImplementation((ruta, opciones) => {
      if (ruta.endsWith("/traslados/resumen"))
        return Promise.resolve(respuestaJson({ success: true, resumen: {
          total_aprobados: 35, umbral_reiteracion: 3, dependencias_visitadas_ids: [3, 4],
        } }));
      if (ruta.endsWith("/historial?limite=25"))
        return Promise.resolve(respuestaJson(primera));
      if (ruta.endsWith("/historial?limite=25&cursor=8"))
        return Promise.resolve(respuestaJson({
          historial: [{ id: 7, event_type: "radicado_asignado", actor_name: "Luis",
            dependencia_nombre: "Hacienda", ocurrido_en_utc: "2026-10-25 15:00:00.000000" }],
          next_cursor: null, has_more: false,
        }));
      return base(ruta, opciones);
    });
    const timeline = await abrirHistorial();
    const modal = document.querySelector("#modal-detalle");
    const resumen = within(modal).getByRole("region", { name: "Antecedentes de traslados" });
    expect(await within(resumen).findByText("35", { selector: "strong" })).toBeTruthy();
    expect(within(timeline).getByText("Cambio de estado")).toBeTruthy();
    expect(within(timeline).getByText("Recibido → En trámite")).toBeTruthy();
    expect(within(timeline).getByText("María").textContent).toBe("Registrado por: María");
    expect(within(timeline).getByText("Planeación").textContent).toBe("Dependencia responsable: Planeación");
    expect(within(timeline).getByRole("heading", { name: "Cambio de estado", level: 4 })).toBeTruthy();
    expect(within(timeline).getByText("Se actualizó el estado del expediente.")).toBeTruthy();
    expect(timeline.textContent).toContain("25/10/2026");
    expect(timeline.textContent).toMatch(/11:00:00/);
    expect(timeline.textContent).not.toContain("192.0.2.1");
    expect(timeline.textContent).not.toContain("secreto");
    await userEvent.click(within(modal).getByRole("button", { name: "Cargar eventos anteriores" }));
    expect(await within(timeline).findByText("Asignado a dependencia")).toBeTruthy();
    expect(within(timeline).getByText("Hacienda").textContent).toBe("Dependencia destinataria: Hacienda");
    expect(timeline.querySelector("li").textContent).toContain("Asignado a dependencia");
    expect(solicitarApi).toHaveBeenCalledWith("/api/radicados/RAD-001/historial?limite=25&cursor=8");
    expect(within(resumen).getByText("35", { selector: "strong" })).toBeTruthy();
    expect(solicitarApi.mock.calls.filter(([ruta]) => ruta.endsWith("/traslados/resumen"))).toHaveLength(1);
  });

  it("muestra las descargas y el acuse web en la trazabilidad del detalle", async () => {
    registrosSimulados[0].estado = "Entregado";
    const base = solicitarApi.getMockImplementation();
    solicitarApi.mockImplementation((ruta, opciones) => {
      if (ruta === "/api/radicados/RAD-001/entregas?pagina=1") {
        return Promise.resolve(respuestaJson({
          success: true,
          eventos_portal: [
            {
              tipo: "acuse",
              titulo: "Recepción confirmada por portal web",
              ocurrido_en_utc: "2026-12-08 02:01:14.000000",
            },
            {
              tipo: "descarga",
              titulo: "PDF descargado: respuesta.pdf",
              ocurrido_en_utc: "2026-12-08 02:01:09.000000",
            },
            {
              tipo: "acceso",
              titulo: "Ciudadano accedió al portal",
              ocurrido_en_utc: "2026-12-07 20:59:00.000000",
            },
          ],
        }));
      }
      if (ruta === "/api/radicados/RAD-001/documentos") {
        return Promise.resolve(respuestaJson({ success: true, documentos: [] }));
      }
      return base(ruta, opciones);
    });

    await abrirConsulta();
    prepararDialogos();
    await act(async () => {
      fireEvent.click(screen.getByText("RAD-001", { selector: "button" }));
    });

    const portal = await screen.findByRole("region", {
      name: "Descargas y acuses digitales",
    });
    expect(portal.classList.contains("detalle-seccion")).toBe(false);
    expect(within(portal).getByText("PDF descargado: respuesta.pdf")).toBeTruthy();
    expect(within(portal).getByText("Recepción confirmada por portal web")).toBeTruthy();
    expect(portal.textContent).toContain("Canal: Portal web");
    expect(portal.textContent).toContain("Registrado por: Ciudadano");
    expect(within(portal).getAllByRole("heading", { level: 4 })).toHaveLength(3);
    expect(within(portal).queryByText("Ciudadano accedió al portal")).toBeNull();
    const tarjetasPortal = [
      ...portal.querySelectorAll(".radicado-timeline > li article"),
    ];
    expect(tarjetasPortal.map(tarjeta => tarjeta.querySelector("h4").textContent)).toEqual([
      "PDF descargado: respuesta.pdf",
      "Recepción confirmada por portal web",
    ]);
    expect(tarjetasPortal.every(tarjeta =>
      tarjeta.closest(".timeline-grupo") !== null,
    )).toBe(true);
    expect(tarjetasPortal[0].querySelector("time").textContent).not.toBe(
      tarjetasPortal[1].querySelector("time").textContent,
    );
    const horaDescarga = new Intl.DateTimeFormat("es-CO", {
      timeZone: "America/Bogota",
      dateStyle: "medium",
      timeStyle: "medium",
    }).format(new Date("2026-12-08T02:01:09Z"));
    expect(tarjetasPortal[0].querySelector("time").textContent).toBe(horaDescarga);
    const fechaEncabezado = portal.querySelector(
      ".timeline-cabecera .timeline-fecha",
    );
    const fechaEncabezadoEsperada = `${new Intl.DateTimeFormat("es-CO", {
      timeZone: "America/Bogota",
      year: "numeric",
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
    }).format(new Date("2026-12-08T02:01:09Z"))} · Bogotá`;
    expect(fechaEncabezado.textContent).toBe(fechaEncabezadoEsperada);
    expect(solicitarApi).toHaveBeenCalledWith(
      "/api/radicados/RAD-001/entregas?pagina=1",
    );
  });

  it("no muestra un bloque de portal vacío cuando solo existe la respuesta institucional", async () => {
    registrosSimulados[0].estado = "Respondido";
    const base = solicitarApi.getMockImplementation();
    solicitarApi.mockImplementation((ruta, opciones) => {
      if (ruta === "/api/radicados/RAD-001/entregas?pagina=1") {
        return Promise.resolve(respuestaJson({
          success: true,
          eventos_portal: [],
        }));
      }
      if (ruta === "/api/radicados/RAD-001/documentos") {
        return Promise.resolve(respuestaJson({ success: true, documentos: [] }));
      }
      return base(ruta, opciones);
    });

    await abrirConsulta();
    prepararDialogos();
    await act(async () => {
      fireEvent.click(screen.getByText("RAD-001", { selector: "button" }));
    });

    await waitFor(() => expect(solicitarApi).toHaveBeenCalledWith(
      "/api/radicados/RAD-001/entregas?pagina=1",
    ));
    expect(screen.queryByRole("region", {
      name: "Descargas y acuses digitales",
    })).toBeNull();
  });

  it("identifica la dependencia que respondió en el registro y los adjuntos de respuesta", async () => {
    const base = solicitarApi.getMockImplementation();
    solicitarApi.mockImplementation((ruta, opciones) => ruta.endsWith("/historial?limite=25")
      ? Promise.resolve(respuestaJson({
          historial: ["respuesta_enviada", "documentos_respuesta_adjuntados"].map((event_type, indice) => ({
            id: indice + 1, event_type, actor_name: "Funcionario",
            dependencia_nombre: "SEDAM", ocurrido_en_utc: "2026-11-09 20:55:44.000000",
          })),
          next_cursor: null, has_more: false,
        }))
      : base(ruta, opciones));
    const timeline = await abrirHistorial();
    for (const titulo of ["Respuesta institucional registrada", "Documentos de respuesta adjuntados"]) {
      const evento = within(timeline).getByRole("heading", { name: titulo }).closest("article");
      expect(within(evento).getByText("SEDAM").textContent).toBe("Dependencia que respondió: SEDAM");
      expect(evento.textContent).not.toContain("Dependencia atendida");
    }
  });

  it("separa los eventos iniciales y describe cambios sin imprimir valores JSON", async () => {
    const eventos = [
      { id: 1, event_type: "regla_respuesta_aplicada",
        valor_nuevo: '{"requiere_respuesta":true,"dias":15}',
        motivo: "Regla de respuesta aplicada al crear el radicado." },
      { id: 2, event_type: "radicado_creado", actor_name: "Ana",
        dependencia_nombre: "Planeación", motivo: "Radicado recibido y registrado." },
      { id: 3, event_type: "radicado_asignado", dependencia_nombre: "Planeación" },
      { id: 4, event_type: "documentos_radicado_adjuntados",
        motivo: "Se adjuntaron 2 documento(s) PDF al radicado." },
      { id: 5, event_type: "termino_ampliado", valor_anterior: "2026-10-28",
        valor_nuevo: "2026-11-03", motivo: "Ampliación justificada de prueba." },
      { id: 6, event_type: "respuesta_enviada", valor_anterior: "En trámite",
        valor_nuevo: "Respondido" },
    ].map(evento => ({ ocurrido_en_utc: "2026-10-27 13:26:35.000000", ...evento }));
    const base = solicitarApi.getMockImplementation();
    solicitarApi.mockImplementation((ruta, opciones) => {
      if (ruta.includes("/historial?"))
        return Promise.resolve(respuestaJson({ historial: [...eventos].reverse(), has_more: false }));
      if (ruta.endsWith("/documentos")) return Promise.resolve(respuestaJson({ documentos: [] }));
      return base(ruta, opciones);
    });
    const lista = await abrirHistorial();
    expect(within(lista).getAllByRole("article")).toHaveLength(6);
    expect(within(lista).getAllByRole("heading", { level: 4 }).map(titulo => titulo.textContent))
      .toEqual(["Regla de respuesta aplicada", "Radicado recibido", "Asignado a dependencia",
        "Documentos originales adjuntados", "Término ampliado", "Respuesta institucional registrada"]);
    expect(lista.textContent).toContain("Se adjuntaron 2 documento(s) PDF");
    expect(lista.textContent).toContain(`${formatearFechaDia("2026-10-28")} → ${formatearFechaDia("2026-11-03")}`);
    expect(lista.textContent).toContain("En trámite → Respondido");
    expect(lista.textContent).toContain("Este evento no acredita su envío ni su entrega");
    expect(lista.textContent).not.toContain('{"requiere_respuesta"');
    expect(screen.getByText(/Las fechas nuevas se muestran en hora de Bogotá/)).toBeTruthy();
    expect(screen.queryByText(/Cómo leer este historial/)).toBeNull();
    expect(document.querySelector("#modal-detalle .timeline-aclaracion")).toBeNull();
  });

  it("SEC-112: nombra y describe la corrección de dependencia responsable", async () => {
    const base = solicitarApi.getMockImplementation();
    solicitarApi.mockImplementation((ruta, opciones) => {
      if (ruta.includes("/historial?"))
        return Promise.resolve(respuestaJson({
          historial: [{ id: 1, event_type: "dependencia_responsable_corregida",
            actor_name: "Ventanilla fixture", dependencia_nombre: "Hacienda ficticia",
            ocurrido_en_utc: "2026-12-21 13:00:00.000000" }],
          has_more: false,
        }));
      if (ruta.endsWith("/documentos")) return Promise.resolve(respuestaJson({ documentos: [] }));
      return base(ruta, opciones);
    });
    const lista = await abrirHistorial();
    expect(within(lista).getByRole("heading", { level: 4 }).textContent)
      .toBe("Dependencia responsable corregida");
    expect(lista.textContent)
      .toContain("Se corrigió la dependencia responsable del global antes de su respuesta.");
  });

  it.each([
    ["comprobante_pin_consultado", "Comprobante con PIN consultado",
      "Se abrió el comprobante con el PIN de consulta del ciudadano."],
    ["pin_portal_generado", "Nuevo PIN de consulta generado",
      "El Administrador generó un PIN de consulta para el ciudadano."],
  ])("FE-108: nombra y describe el evento %s", async (tipo, nombre, descripcion) => {
    const base = solicitarApi.getMockImplementation();
    solicitarApi.mockImplementation((ruta, opciones) => {
      if (ruta.includes("/historial?"))
        return Promise.resolve(respuestaJson({
          historial: [{ id: 1, event_type: tipo,
            actor_name: "Actor fixture", ocurrido_en_utc: "2026-12-30 13:00:00.000000" }],
          has_more: false,
        }));
      if (ruta.endsWith("/documentos")) return Promise.resolve(respuestaJson({ documentos: [] }));
      return base(ruta, opciones);
    });
    const lista = await abrirHistorial();
    expect(within(lista).getByRole("heading", { level: 4 }).textContent)
      .toBe(nombre);
    expect(lista.textContent).toContain(descripcion);
    expect(lista.textContent).toContain("Actor fixture");
    expect(lista.textContent).not.toContain("Dependencia asociada al evento");
  });

  it("conserva eventos históricos y desconocidos sin inventar actor, dependencia ni zona horaria", async () => {
    const base = solicitarApi.getMockImplementation();
    solicitarApi.mockImplementation((ruta, opciones) => {
      if (ruta.includes("/historial?"))
        return Promise.resolve(respuestaJson({ historial: [
          { id: 3, event_type: "tipo_futuro", ocurrido_en_utc: "fecha-invalida" },
          { id: 2, campo_modificado: "estado", creado_en: "2025-01-02 09:00:00",
            usuario: "migracion_009", valor_anterior: "Recibido", valor_nuevo: "Pendiente" },
          { id: 1, campo_modificado: "otro" },
        ], has_more: false }));
      if (ruta.endsWith("/documentos")) return Promise.resolve(respuestaJson({ documentos: [] }));
      return base(ruta, opciones);
    });
    const lista = await abrirHistorial();
    expect(lista.textContent).toContain("zona horaria histórica no confirmada");
    expect(lista.textContent).toContain("Fecha histórica no disponible");
    expect(lista.textContent).toContain("Fecha UTC inválida");
    expect(lista.textContent).toContain("No identificado en el registro histórico");
    expect(lista.textContent).toContain("No registrada en este evento");
    expect(lista.textContent).toContain("Recibido → Pendiente");
    expect(within(lista).getByRole("heading", { name: "Cambio de estado histórico" })).toBeTruthy();
  });

  it("agrupa registros por minuto sin atribuir la oficina del destino al usuario", async () => {
    const eventos = [
      { id: 1, event_type: "regla_respuesta_aplicada", actor_name: "Karime",
        ocurrido_en_utc: "2026-11-03 15:44:59.000000" },
      { id: 2, event_type: "radicado_creado", actor_name: "Karime", dependencia_nombre: "Planeación",
        ocurrido_en_utc: "2026-11-03 15:44:59.100000" },
      { id: 3, event_type: "radicado_asignado", actor_name: "Karime", dependencia_nombre: "Planeación",
        ocurrido_en_utc: "2026-11-03 15:44:59.200000" },
      { id: 4, event_type: "estado_cambiado", actor_name: "Andrea", dependencia_nombre: "Planeación",
        valor_anterior: "Recibido", valor_nuevo: "Pendiente", ocurrido_en_utc: "2026-11-03 15:50:21.000000" },
      { id: 5, event_type: "estado_cambiado", actor_name: "Andrea", dependencia_nombre: "Hacienda",
        valor_anterior: "Pendiente", valor_nuevo: "En trámite", ocurrido_en_utc: "2026-11-03 15:58:00.000000" },
    ];
    const radicados = crearRadicados();
    Object.assign(radicados[0], { estado: "En trámite", asunto_documento: "Línea 1\nLínea 2" });
    const base = solicitarApi.getMockImplementation();
    solicitarApi.mockImplementation((ruta, opciones) => {
      if (ruta.startsWith("/api/radicados?")) return Promise.resolve(paginaRadicados(radicados, ruta));
      if (ruta.includes("/historial?"))
        return Promise.resolve(respuestaJson({ historial: [...eventos].reverse(), has_more: false }));
      if (ruta.endsWith("/documentos")) return Promise.resolve(respuestaJson({ documentos: [] }));
      return base(ruta, opciones);
    });
    const lista = await abrirHistorial();
    const modal = document.querySelector("#modal-detalle");
    const grupos = lista.querySelectorAll(":scope > li");
    expect(grupos).toHaveLength(3);
    expect(grupos[0].classList.contains("timeline-grupo")).toBe(true);
    expect(grupos[0].querySelectorAll("article")).toHaveLength(3);
    expect(grupos[0].textContent).toContain("3 registros del mismo usuario en este minuto");
    expect(within(grupos[0]).getAllByText(/^Registrado por:/)).toHaveLength(1);
    expect(within(grupos[0]).getAllByText("Planeación").every(p =>
      p.textContent === "Dependencia destinataria: Planeación")).toBe(true);
    expect(grupos[1].querySelectorAll("article")).toHaveLength(1);
    expect(grupos[2].textContent).toContain("Dependencia responsable: Hacienda");
    const regla = within(grupos[0]).getByRole("heading", { name: "Regla de respuesta aplicada" }).closest("article");
    expect(regla.textContent).toContain("No registrada en este evento");
    expect(regla.textContent).not.toContain("Planeación");
    expect(regla.textContent).toContain("Registro automático");
    expect(within(grupos[0]).getAllByRole("article").every(a => a.querySelector("time"))).toBe(true);

    const resumen = within(modal).getByRole("region", { name: "Resumen del radicado" });
    const estado = within(resumen).getByText("En trámite");
    expect(estado.className).toContain("detalle-badge--estado-en-tramite");
    expect(within(resumen).getByText("Requiere respuesta").className).toContain("detalle-badge--requiere");
    expect(within(modal).getByRole("region", { name: "Remitente" })).toBeTruthy();
    expect(within(modal).getByRole("region", { name: "Trámite" })).toBeTruthy();
    expect(within(modal).getByRole("region", { name: "Asunto" }).textContent).toContain("Línea 1\nLínea 2");
  });

  it("unifica visualmente la entrega acreditada y muestra la transición final", async () => {
    const eventos = [
      { id: 11, actor_id: 2, actor_name: "Maria Mira Manrrique", actor_role: "ventanilla",
        event_type: "entrega_registrada", ocurrido_en_utc: "2026-11-17 16:31:56.000000",
        motivo: "Registro de envio/entrega #14 (presencial)." },
      { id: 12, actor_id: 2, actor_name: "Maria Mira Manrrique", actor_role: "ventanilla",
        event_type: "entrega_acreditada", ocurrido_en_utc: "2026-11-17 16:31:56.000000",
        valor_anterior: "Respondido", valor_nuevo: "Entregado",
        motivo: "Entrega final acreditada mediante el registro #14." },
    ];
    const base = solicitarApi.getMockImplementation();
    solicitarApi.mockImplementation((ruta, opciones) => {
      if (ruta.includes("/historial?"))
        return Promise.resolve(respuestaJson({ historial: [...eventos].reverse(), has_more: false }));
      if (ruta.endsWith("/documentos")) return Promise.resolve(respuestaJson({ documentos: [] }));
      return base(ruta, opciones);
    });

    const lista = await abrirHistorial();
    const grupo = lista.querySelector(".timeline-grupo");
    expect(within(grupo).getAllByRole("article")).toHaveLength(1);
    expect(within(grupo).getByRole("heading", { name: "Entrega final acreditada" })).toBeTruthy();
    expect(grupo.textContent).toContain("Responsable de la actuación: Maria Mira Manrrique · Ventanilla Única");
    expect(grupo.textContent).toContain("Ventanilla Única confirmó la entrega final de la respuesta al ciudadano.");
    expect(grupo.textContent).toContain("Actuación registrada: Registro de envio/entrega #14 (presencial).");
    expect(grupo.textContent).toContain("Estado del radicado: Respondido → Entregado");
    expect(grupo.textContent).not.toContain("Evento histórico");
    expect(grupo.textContent).not.toContain("No registrada en este evento");
  });

  it("muestra etiquetas claras para publicar y retirar una respuesta del portal", async () => {
    const eventos = [
      {
        id: 31,
        event_type: "respuesta_retirada_portal",
        actor_name: "Administradora de prueba",
        actor_role: "administrador",
        motivo: "Publicación de la respuesta 100 retirada del portal ciudadano.",
        ocurrido_en_utc: "2026-12-07 21:31:22.000000",
      },
      {
        id: 32,
        event_type: "respuesta_publicada_portal",
        actor_name: "Administradora de prueba",
        actor_role: "administrador",
        motivo: "Respuesta 100 publicada en el portal ciudadano.",
        ocurrido_en_utc: "2026-12-07 21:36:08.000000",
      },
    ];
    const base = solicitarApi.getMockImplementation();
    solicitarApi.mockImplementation((ruta, opciones) =>
      ruta.includes("/historial?")
        ? Promise.resolve(respuestaJson({
          historial: [...eventos].sort((a, b) => b.id - a.id),
          has_more: false,
        }))
        : base(ruta, opciones));

    const lista = await abrirHistorial();
    const tarjetas = [...lista.querySelectorAll("article")];
    expect(tarjetas).toHaveLength(2);
    expect(tarjetas.map(tarjeta => tarjeta.querySelector("h4").textContent)).toEqual([
      "Respuesta retirada del portal",
      "Respuesta publicada en portal",
    ]);
    expect(lista.textContent).toContain("Administradora de prueba");
    expect(tarjetas[0].textContent).toContain(
      "Publicación de la respuesta 100 retirada del portal ciudadano.",
    );
    expect(tarjetas[1].textContent).toContain(
      "Respuesta 100 publicada en el portal ciudadano.",
    );
    expect(lista.textContent).not.toContain("Evento histórico");
  });

  it("no unifica una actuación de entrega sin acreditación ni eventos con actores distintos", async () => {
    const eventos = [
      { id: 21, actor_id: 2, actor_name: "Ventanilla", event_type: "entrega_registrada",
        ocurrido_en_utc: "2026-11-17 16:31:56.000000", motivo: "Envío #15." },
      { id: 22, actor_id: 3, actor_name: "Otro usuario", event_type: "entrega_acreditada",
        ocurrido_en_utc: "2026-11-17 16:31:56.000000", valor_anterior: "Respondido", valor_nuevo: "Entregado" },
    ];
    const base = solicitarApi.getMockImplementation();
    solicitarApi.mockImplementation((ruta, opciones) => ruta.includes("/historial?")
      ? Promise.resolve(respuestaJson({ historial: [...eventos].reverse(), has_more: false }))
      : base(ruta, opciones));

    const lista = await abrirHistorial();
    expect(within(lista).getAllByRole("article")).toHaveLength(2);
    expect(lista.textContent).toContain("Actuación de envío registrada");
    expect(lista.textContent).toContain("Entrega final acreditada");
  });

  it("no une usuarios distintos con el mismo nombre ni mezcla fechas UTC con históricas", async () => {
    const eventos = [
      { id: 1, actor_id: 7, actor_name: "Usuario ficticio", event_type: "radicado_creado",
        dependencia_nombre: "Planeación" },
      { id: 2, actor_id: 8, actor_name: "Usuario ficticio", event_type: "radicado_asignado",
        dependencia_nombre: "Hacienda" },
      { id: 3, actor_id: 8, actor_name: "Usuario ficticio", event_type: "radicado_asignado",
        dependencia_nombre: "Gobierno" },
      { id: 4, actor_id: 8, actor_name: "Usuario ficticio", event_type: "tipo_futuro",
        ocurrido_en_utc: null, creado_en: "2026-11-03 15:44:20" },
      { id: 5, usuario: "42", event_type: "tipo_futuro" },
    ].map(e => ({ ocurrido_en_utc: "2026-11-03 15:44:10.000000", ...e }));
    const base = solicitarApi.getMockImplementation();
    solicitarApi.mockImplementation((ruta, opciones) => ruta.includes("/historial?")
      ? Promise.resolve(respuestaJson({ historial: [...eventos].reverse(), has_more: false }))
      : base(ruta, opciones));
    const lista = await abrirHistorial();
    expect(lista.children).toHaveLength(4);
    expect(within(lista.children[1]).getAllByRole("article")).toHaveLength(2);
    expect(lista.children[1].textContent).toContain("Dependencia destinataria: Hacienda");
    expect(lista.children[1].textContent).toContain("Dependencia destinataria: Gobierno");
    expect(lista.children[2].textContent).toContain("zona horaria histórica no confirmada");
    expect(lista.children[3].textContent).toContain("Usuario histórico sin nombre registrado");
    expect(lista.children[3].textContent).not.toContain("Registrado por: 42");
  });

  it("describe la oficina de traslados y apertura interna por evento y distingue el destino global", async () => {
    Object.assign(registrosSimulados[0], {
      destino_todas_dependencias: 1,
      dependencia_destino: "Planeación",
      tipo_recepcion: "Fisico",
    });
    const base = solicitarApi.getMockImplementation();
    solicitarApi.mockImplementation((ruta, opciones) => ruta.includes("/historial?")
      ? Promise.resolve(respuestaJson({ historial: [
        { id: 2, event_type: "respuesta_interna_abierta", actor_id: 7, actor_name: "Usuario ficticio",
          actor_role: "funcionario", dependencia_nombre: "Origen ficticio",
          ocurrido_en_utc: "2026-11-03 15:44:20.000000",
          valor_anterior: "Respondido", valor_nuevo: "Entregado",
          motivo: "La dependencia de origen abrió la respuesta interna y confirmó su entrega (Fisico)." },
        { id: 1, event_type: "traslado_aprobado", actor_id: 7, actor_name: "Usuario ficticio",
          dependencia_nombre: "Oficina anterior", ocurrido_en_utc: "2026-11-03 15:44:10.000000",
          valor_anterior: "Oficina anterior", valor_nuevo: "Oficina nueva" },
      ], has_more: false })) : base(ruta, opciones));
    const lista = await abrirHistorial();
    expect(lista.textContent).toContain("Oficina de origen del traslado: Oficina anterior");
    expect(lista.textContent).toContain("Dependencia de origen que abrió la respuesta: Origen ficticio");
    const apertura = within(lista).getByRole("heading", { name: "Respuesta interna entregada" }).closest("article");
    expect(apertura.className).toContain("timeline-evento--entrega-interna");
    expect(apertura.textContent).toContain("La dependencia de origen abrió la respuesta interna y confirmó su entrega.");
    expect(apertura.textContent).toContain("Canal de recepción del radicado: Físico");
    expect(apertura.textContent).toContain("Apertura de la respuesta: registrada en la aplicación web");
    expect(apertura.textContent).not.toContain("Canal y detalle de la apertura:");
    expect(apertura.textContent).not.toContain("La dependencia de origen abrió la respuesta interna y confirmó su entrega (Fisico).");
    expect(apertura.textContent).toContain("Estado del radicado: Respondido → Entregado");
    expect(apertura.textContent).toContain("Usuario ficticio");
    expect(apertura.textContent).toContain("Funcionario de dependencia");
    const resumen = screen.getByRole("region", { name: "Resumen del radicado" });
    expect(resumen.textContent).toContain("Destino compartido");
    expect(resumen.textContent).toContain("Cada dependencia tiene su propio estado y respuesta");
    expect(resumen.textContent).not.toContain("Dependencia responsable actual");
  });

  it("no presenta la advertencia de entrega externa como requisito de una respuesta interna", async () => {
    registrosSimulados[0].tipo_comunicacion = "Interna";
    const base = solicitarApi.getMockImplementation();
    solicitarApi.mockImplementation((ruta, opciones) => ruta.includes("/historial?")
      ? Promise.resolve(respuestaJson({ historial: [{ id: 1, event_type: "respuesta_enviada",
        actor_id: 7, actor_name: "Usuario ficticio", ocurrido_en_utc: "2026-11-03 15:44:10.000000" }],
        has_more: false })) : base(ruta, opciones));
    const lista = await abrirHistorial();
    expect(lista.textContent).toContain("Se registró la respuesta institucional.");
    expect(lista.textContent).not.toContain("acredita su envío");
    expect(lista.textContent).not.toContain("se acredita por separado");
  });

  it.each(["botón", "Escape"])("nombra el diálogo y restaura el foco al cerrar con %s", async (cierre) => {
    await abrirConsulta();
    prepararDialogos();
    const boton = screen.getByText("RAD-001", { selector: "button" });
    fireEvent.click(boton);
    const modal = screen.getByRole("dialog", { name: "Detalle del radicado: RAD-001" });
    expect(document.activeElement).toBe(within(modal).getByRole("heading", { level: 2 }));
    if (cierre === "botón") fireEvent.click(within(modal).getByRole("button", { name: "Cerrar detalle del radicado" }));
    else fireEvent(modal, new Event("cancel", { cancelable: true }));
    expect(modal.open).toBe(false);
    expect(document.activeElement).toBe(boton);
  });

  it("solo presenta el ultimo PDF solicitado y libera las vistas previas al cerrar", async () => {
    const descargas = [diferida(), diferida(), diferida()];
    const base = solicitarApi.getMockImplementation();
    solicitarApi.mockImplementation((ruta, opciones) => {
      if (ruta.endsWith("/documentos")) return Promise.resolve(respuestaJson({ documentos: [
        { id: 1, nombre_archivo: "uno.pdf", ruta_archivo: "uno.pdf" },
        { id: 2, nombre_archivo: "dos.pdf", ruta_archivo: "dos.pdf" },
      ] }));
      if (ruta === "/uploads/uno.pdf") return descargas[0].promise;
      if (ruta === "/uploads/dos.pdf") return descargas[1].promise;
      return base(ruta, opciones);
    });
    simularUrlsBlob("blob:ultimo");
    const { unmount } = await abrirConsulta();
    prepararDialogos();
    fireEvent.click(screen.getByText("RAD-001", { selector: "button" }));
    const modal = document.querySelector("#modal-detalle");
    const uno = await within(modal).findByText("Ver uno.pdf");
    fireEvent.click(uno);
    fireEvent.click(within(modal).getByText("Ver dos.pdf"));
    await act(async () => descargas[1].resolve({ blob: async () => new Blob(["dos"]) }));
    expect(screen.getByTitle("Documento adjunto").getAttribute("src")).toBe("blob:ultimo");
    await act(async () => descargas[0].resolve({ blob: async () => new Blob(["uno"]) }));
    expect(URL.createObjectURL).toHaveBeenCalledTimes(1);
    const revocar = URL.revokeObjectURL;
    fireEvent.click(within(modal).getByRole("button", { name: "Cerrar" }));
    expect(revocar).toHaveBeenCalledWith("blob:ultimo");
    fireEvent.click(screen.getByText("RAD-001", { selector: "button" }));
    await within(modal).findByText("Ver uno.pdf");
    solicitarApi.mockImplementation((ruta, opciones) => ruta.startsWith("/uploads/") ? descargas[2].promise : base(ruta, opciones));
    fireEvent.click(within(modal).getByText("Ver uno.pdf"));
    unmount();
    await act(async () => descargas[2].resolve({ blob: async () => new Blob(["tardio"]) }));
    expect(URL.createObjectURL).toHaveBeenCalledTimes(1);
  });

  it("ignora respuestas tardias entre asignaciones globales y despues de cerrar", async () => {
    const pendientes = [diferida(), diferida()];
    const radicados = crearRadicados();
    Object.assign(radicados[0], { estado: "Respondido", radicado_dependencia_id: 301, destino_todas_dependencias: 1 });
    radicados[1] = { ...radicados[0], radicado_dependencia_id: 302 };
    const base = solicitarApi.getMockImplementation();
    solicitarApi.mockImplementation((ruta, opciones) => {
      if (ruta.startsWith("/api/radicados?")) return Promise.resolve(paginaRadicados(radicados, ruta));
      if (ruta.endsWith("radicado_dependencia_id=301")) return pendientes[0].promise;
      if (ruta.endsWith("radicado_dependencia_id=302")) return pendientes[1].promise;
      return base(ruta, opciones);
    });
    const alertar = simularAlerta();
    render(<PaginaConsultaRadicados />);
    await screen.findByText("RAD-003", { selector: "button" });
    prepararDialogos();
    const filas = screen.getAllByText("RAD-001", { selector: "button" }).map(boton => boton.closest("tr"));
    fireEvent.click(within(filas[0]).getByRole("button", { name: "Ver respuesta" }));
    fireEvent.click(within(filas[1]).getByRole("button", { name: "Ver respuesta" }));
    await act(async () => pendientes[1].resolve(respuestaJson({ respuesta: {
      contenido: "Respuesta de oficina B", documentos: [],
    } })));
    const modal = document.querySelector(".respuesta-dialog");
    expect(within(modal).getByText("Respuesta de oficina B")).toBeTruthy();
    await act(async () => pendientes[0].resolve(respuestaJson({ respuesta: {
      contenido: "Respuesta de oficina A", documentos: [],
    } })));
    expect(within(modal).queryByText("Respuesta de oficina A")).toBeNull();
    fireEvent.click(within(modal).getAllByRole("button", { name: "Cerrar", exact: true })[0]);
    const tardia = diferida();
    solicitarApi.mockImplementation(() => tardia.promise);
    fireEvent.click(within(filas[0]).getByRole("button", { name: "Ver respuesta" }));
    fireEvent(modal, new Event("cancel", { cancelable: true }));
    await act(async () => tardia.reject(new Error("Error de consulta descartada")));
    expect(modal.open).toBe(false);
    expect(alertar).not.toHaveBeenCalled();
  });

  it("libera blobs parciales de una respuesta cerrada durante la siguiente descarga", async () => {
    const segunda = diferida();
    const base = solicitarApi.getMockImplementation();
    const radicados = crearRadicados();
    radicados[0].estado = "Respondido";
    solicitarApi.mockImplementation((ruta, opciones) => {
      if (ruta.startsWith("/api/radicados?")) return Promise.resolve(paginaRadicados(radicados, ruta));
      if (ruta.endsWith("/respuesta")) return Promise.resolve(respuestaJson({ respuesta: {
        contenido: "Respuesta", documentos: [
          { id: 1, ruta_archivo: "uno.pdf" }, { id: 2, ruta_archivo: "dos.pdf" },
        ],
      } }));
      if (ruta === "/uploads/uno.pdf") return Promise.resolve({ blob: async () => new Blob(["uno"]) });
      if (ruta === "/uploads/dos.pdf") return segunda.promise;
      return base(ruta, opciones);
    });
    simularUrlsBlob("blob:parcial");
    await abrirConsulta();
    prepararDialogos();
    const fila = screen.getByText("RAD-001", { selector: "button" }).closest("tr");
    fireEvent.click(within(fila).getByRole("button", { name: "Ver respuesta" }));
    await waitFor(() => expect(solicitarApi).toHaveBeenCalledWith("/uploads/dos.pdf"));
    const modal = document.querySelector(".respuesta-dialog");
    fireEvent.click(within(modal).getAllByRole("button", { name: "Cerrar", exact: true })[0]);
    expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:parcial");
    await act(async () => segunda.resolve({ blob: async () => new Blob(["dos"]) }));
    expect(URL.createObjectURL).toHaveBeenCalledTimes(1);
    expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:parcial");
    expect(modal.open).toBe(false);
  });

  it.each(["publicada", "pendiente"])("limpia una descarga de respuesta %s al desmontar", async (estado) => {
    const descarga = diferida();
    const base = solicitarApi.getMockImplementation();
    const radicados = crearRadicados();
    radicados[0].estado = "Respondido";
    solicitarApi.mockImplementation((ruta, opciones) => {
      if (ruta.startsWith("/api/radicados?")) return Promise.resolve(paginaRadicados(radicados, ruta));
      if (ruta.endsWith("/respuesta")) return Promise.resolve(respuestaJson({ respuesta: {
        contenido: "Respuesta", documentos: [{ id: 1, nombre_archivo: "respuesta.pdf", ruta_archivo: "respuesta.pdf" }],
      } }));
      if (ruta === "/uploads/respuesta.pdf") return descarga.promise;
      return base(ruta, opciones);
    });
    simularUrlsBlob("blob:publicado");
    const vista = await abrirConsulta();
    prepararDialogos();
    const fila = screen.getByText("RAD-001", { selector: "button" }).closest("tr");
    await act(async () => fireEvent.click(within(fila).getByRole("button", { name: "Ver respuesta" })));
    const consulta = within(document.querySelector(".respuesta-dialog"));
    if (estado === "publicada") {
      await act(async () => descarga.resolve({ blob: async () => new Blob(["PDF"]) }));
      expect(URL.revokeObjectURL).not.toHaveBeenCalled();
      expect(consulta.getByRole("link", { name: "respuesta.pdf" }).getAttribute("href")).toBe("blob:publicado");
      vista.unmount();
      expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:publicado");
    } else {
      expect(solicitarApi).toHaveBeenCalledWith("/uploads/respuesta.pdf");
      vista.unmount();
      await act(async () => descarga.resolve({ blob: async () => new Blob(["tardio"]) }));
      expect(URL.createObjectURL).not.toHaveBeenCalled();
    }
  });

  it("bloquea cierre, Escape y doble envio; conserva borrador tras fallo y permite reintentar", async () => {
    const peticion = diferida();
    const base = solicitarApi.getMockImplementation();
    solicitarApi.mockImplementation((ruta, opciones) => {
      if (opciones?.method === "POST") return peticion.promise;
      return base(ruta, opciones);
    });
    const user = userEvent.setup({ delay: null });
    await abrirRespuesta();
    prepararDialogos();
    const modal = document.querySelector(".respuesta-dialog");
    expect(modal.querySelector(".respuesta-contexto")).toBeTruthy();
    expect(modal.querySelector(".respuesta-grupo--redaccion")).toBeTruthy();
    expect(modal.querySelector(".respuesta-grupo--adjuntos")).toBeTruthy();
    const cerrar = within(modal.querySelector(".modal-header")).getByRole("button", { name: "Cerrar" });
    const cancelar = within(modal.querySelector(".modal-footer")).getByRole("button", { name: "Cancelar" });
    const plantilla = within(modal).getByLabelText("Plantilla institucional");
    fireEvent.change(plantilla, { target: { value: "general" } });
    completarPlantilla(within(modal));
    const contenido = within(modal).getByLabelText("Contenido de la respuesta *");
    const texto = contenido.value;
    const adjunto = within(modal).getByLabelText(/Documentos de respuesta/);
    await user.upload(adjunto, crearPdf("conservar.pdf", 100));
    const formulario = modal.querySelector("form");
    fireEvent.submit(formulario);
    fireEvent.submit(formulario);
    const posts = () => solicitarApi.mock.calls.filter(([, opciones]) => opciones?.method === "POST");
    expect(posts()).toHaveLength(1);
    expect(cerrar.disabled).toBe(true);
    expect(cancelar.disabled).toBe(true);
    expect(plantilla.disabled).toBe(true);
    expect(contenido.disabled).toBe(true);
    expect(adjunto.disabled).toBe(true);
    expect(fireEvent(modal, new Event("cancel", { cancelable: true }))).toBe(false);
    expect(modal.open).toBe(true);
    await act(async () => peticion.reject(new Error("Fallo al guardar")));
    expect(within(modal).getByText("Fallo al guardar")).toBeTruthy();
    expect(contenido.value).toBe(texto);
    expect(plantilla.value).toBe("general");
    expect(within(modal).getByText(/conservar.pdf/)).toBeTruthy();
    expect(cancelar.isConnected && !cancelar.disabled).toBe(true);
    const baseConsulta = solicitarApi.getMockImplementation();
    solicitarApi.mockImplementation((ruta, opciones) => {
      if (opciones?.method === "POST") {
        Object.assign(registrosSimulados[0], { estado: "Respondido", semaforo: { nivel: "completado" } });
        return Promise.resolve({ ok: true, json: async () => ({
          success: true, estado: "Respondido", semaforo: { nivel: "completado" },
        }) });
      }
      if (ruta.endsWith("/respuesta")) return Promise.resolve(respuestaJson({
        respuesta: { contenido: "Respuesta guardada tras reintento", documentos: [] },
      }));
      return baseConsulta(ruta, opciones);
    });
    fireEvent.submit(formulario);
    await within(modal).findByText(/Respuesta guardada correctamente/);
    expect(modal.open).toBe(true);
    expect(posts()).toHaveLength(2);
    expect(posts()[1][1].body.getAll("archivos")[0].name).toBe("conservar.pdf");
    const fila = (await screen.findByText("RAD-001", { selector: "button" })).closest("tr");
    expect(within(fila).getByRole("button", { name: "Ver respuesta" })).toBeTruthy();
  });

  it.each([
    { tipo: "Externa", global: false, pdf: true },
    { tipo: "Externa", global: true, pdf: false },
    { tipo: "Interna", global: false, pdf: false },
    { tipo: "Externa", global: false, pdf: true, pendiente: true },
  ])("conserva el modal y muestra la respuesta confirmada: $tipo global=$global PDF=$pdf pendiente=$pendiente", async ({ tipo, global, pdf, pendiente }) => {
    if (tipo === "Interna" || pendiente) confirmarSesion.mockResolvedValue({
      ...usuario, rol: "funcionario", dependencia_id: 3,
    });
    Object.assign(registrosSimulados[0], {
      tipo_comunicacion: tipo, destino_todas_dependencias: global ? 1 : 0,
      radicado_dependencia_id: global ? 301 : null,
      traslado_pendiente: Boolean(pendiente),
    });
    const base = solicitarApi.getMockImplementation();
    const respuesta = {
      id: 20, funcionario_nombre: "Autor confirmado", dependencia_responsable: "Oficina confirmada",
      contenido: "Contenido confirmado por el servidor", fecha_envio: "2026-11-06 15:00:00",
      documentos: pdf ? [{ id: 1, nombre_archivo: "confirmado.pdf", ruta_archivo: "confirmado.pdf", tamano_bytes: 32 }] : [],
    };
    const post = diferida();
    solicitarApi.mockImplementation((ruta, opciones) => {
      if (opciones?.method === "POST") return post.promise;
      if (ruta.endsWith("/recepcion-interna")) return Promise.resolve(respuestaJson({
        success: true, recepcion: {
          id: 21, respuesta_id: 20, dependencia_origen_id: 7,
          dependencia_remitente: "Oficina de origen confirmada", dependencia_destino: "Oficina confirmada",
          numero_radicado: "RAD-001", contenido: respuesta.contenido, historica: 0,
          disponible_en_utc: "2026-11-06 15:00:00.000000", primera_apertura_utc: null, actor_nombre: null,
        },
      }));
      if (ruta.includes("/respuesta")) return Promise.resolve(respuestaJson({ success: true, respuesta }));
      if (ruta === "/uploads/confirmado.pdf") return Promise.resolve({ blob: async () => new Blob(["PDF"]) });
      return base(ruta, opciones);
    });
    simularUrlsBlob("blob:confirmado");
    await abrirRespuesta();
    prepararDialogos();
    const modal = document.querySelector(".respuesta-dialog");
    fireEvent.change(within(modal).getByLabelText("Plantilla institucional"), { target: { value: "general" } });
    completarRespuesta(within(modal));
    const formulario = modal.querySelector("form");
    fireEvent.submit(formulario);
    fireEvent.submit(formulario);
    expect(solicitarApi.mock.calls.filter(([, o]) => o?.method === "POST")).toHaveLength(1);
    await act(async () => {
      Object.assign(registrosSimulados[0], { estado: "Respondido", traslado_pendiente: false });
      post.resolve({ ok: true, json: async () => ({ success: true, estado: "Respondido" }) });
    });
    await within(modal).findByText("Contenido confirmado por el servidor");
    expect(modal.open).toBe(true);
    expect(modal.close).not.toHaveBeenCalled();
    expect(within(modal).getByText(/Respuesta guardada correctamente/)).toBeTruthy();
    expect(within(modal).getByText("Autor confirmado")).toBeTruthy();
    expect(within(modal).queryByRole("button", { name: "Enviar respuesta" })).toBeNull();
    expect(within(modal).queryByText(/Esto no acredita/)!==null).toBe(tipo === "Externa");
    expect(document.activeElement).toBe(within(modal).getByRole("heading", { level: 2 }));
    expect(solicitarApi).toHaveBeenCalledWith(
      `/api/radicados/RAD-001/respuesta${global ? "?radicado_dependencia_id=301" : ""}`,
    );
    if (global) {
      const envio = solicitarApi.mock.calls.find(([, o]) => o?.method === "POST");
      expect(envio[1].body.get("radicado_dependencia_id")).toBe("301");
      expect(within(modal).getByRole("button", { name: "Ver seguimiento de entrega" })).toBeTruthy();
    }
    if (pdf) expect(within(modal).getByRole("link", { name: "confirmado.pdf" }).getAttribute("href")).toBe("blob:confirmado");
    else expect(within(modal).getByText("La respuesta no tiene PDF adjuntos.")).toBeTruthy();
    if (tipo === "Interna") {
      await act(async () => fireEvent.click(within(modal).getByRole("button", { name: "Ver recepción digital" })));
      expect(within(modal).getByText("Oficina de origen confirmada")).toBeTruthy();
      const hitos = within(modal).getByRole("list", { name: "Hitos de recepción digital interna" });
      expect(within(hitos).getAllByRole("listitem")).toHaveLength(2);
      expect(within(hitos).getByRole("heading", { name: "Primera apertura pendiente" })).toBeTruthy();
      expect(solicitarApi.mock.calls.filter(([, o]) => o?.method === "POST")).toHaveLength(1);
    }
    fireEvent.click(within(modal).getAllByRole("button", { name: "Cerrar" })[0]);
    if (pdf) expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:confirmado");
    const fila = screen.getByText("RAD-001", { selector: "button" }).closest("tr");
    fireEvent.click(within(fila).getByRole("button", { name: "Ver respuesta" }));
    await within(modal).findByText("Contenido confirmado por el servidor");
    expect(within(modal).queryByText(/Respuesta guardada correctamente/)).toBeNull();
  });

  it.each(["consulta", "PDF"])("mantiene guardado confirmado si falla %s y reintenta solo lectura", async (fallo) => {
    let fallar = true;
    const base = solicitarApi.getMockImplementation();
    solicitarApi.mockImplementation((ruta, opciones) => {
      if (opciones?.method === "POST") return Promise.resolve({ ok: true, json: async () => ({ success: true, estado: "Respondido" }) });
      if (ruta.endsWith("/respuesta")) {
        if (fallar && fallo === "consulta") return Promise.reject(new Error("Fallo ficticio de consulta"));
        return Promise.resolve(respuestaJson({ respuesta: {
          contenido: "Respuesta recuperada", documentos: [
            { id: 1, nombre_archivo: "uno.pdf", ruta_archivo: "uno.pdf", tamano_bytes: 32 },
            { id: 2, nombre_archivo: "dos.pdf", ruta_archivo: "dos.pdf", tamano_bytes: 32 },
          ],
        } }));
      }
      if (ruta.startsWith("/uploads/")) {
        if (fallar && ruta.endsWith("dos.pdf")) return Promise.reject(new Error("Fallo ficticio de PDF"));
        return Promise.resolve({ blob: async () => new Blob(["PDF"]) });
      }
      return base(ruta, opciones);
    });
    simularUrlsBlob("blob:recuperado");
    await abrirRespuesta(); prepararDialogos();
    const modal = document.querySelector(".respuesta-dialog");
    fireEvent.change(within(modal).getByLabelText("Plantilla institucional"), { target: { value: "general" } });
    completarRespuesta(within(modal));
    await act(async () => fireEvent.submit(modal.querySelector("form")));
    expect(within(modal).getByRole("alert")).toBeTruthy();
    expect(modal.open).toBe(true);
    expect(within(modal).getByText(/Respuesta guardada correctamente/)).toBeTruthy();
    expect(within(modal).queryByText("La respuesta no tiene PDF adjuntos.")).toBeNull();
    expect(within(modal).queryByRole("button", { name: "Enviar respuesta" })).toBeNull();
    if (fallo === "PDF") expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:recuperado");
    fallar = false;
    await act(async () => fireEvent.click(within(modal).getByRole("button", { name: "Reintentar consulta de respuesta" })));
    expect(within(modal).getByText("Respuesta recuperada")).toBeTruthy();
    expect(within(modal).getAllByRole("link")).toHaveLength(2);
    expect(within(modal).queryByRole("alert")).toBeNull();
    expect(within(modal).getByText(/Respuesta guardada correctamente/)).toBeTruthy();
    expect(solicitarApi.mock.calls.filter(([, o]) => o?.method === "POST")).toHaveLength(1);
  });

  it.each(["cerrar", "permiso", "PDF tardío"])("protege la consulta posterior al guardar ante %s", async (accion) => {
    const lectura = diferida();
    const base = solicitarApi.getMockImplementation();
    solicitarApi.mockImplementation((ruta, opciones) => {
      if (opciones?.method === "POST") return Promise.resolve({ ok: true, json: async () => ({ success: true, estado: "Respondido" }) });
      if (ruta.endsWith("/respuesta")) return accion === "PDF tardío"
        ? Promise.resolve(respuestaJson({ respuesta: { contenido: "Respuesta con descarga pendiente",
          documentos: [{ id: 1, nombre_archivo: "tardio.pdf", ruta_archivo: "tardio.pdf" }] } }))
        : lectura.promise;
      if (ruta === "/uploads/tardio.pdf") return lectura.promise;
      return base(ruta, opciones);
    });
    const alertar = simularAlerta();
    simularUrlsBlob("blob:tardio");
    await abrirRespuesta(); prepararDialogos();
    const modal = document.querySelector(".respuesta-dialog");
    fireEvent.change(within(modal).getByLabelText("Plantilla institucional"), { target: { value: "general" } });
    completarRespuesta(within(modal));
    await act(async () => fireEvent.submit(modal.querySelector("form")));
    expect(within(modal).getByText(/Respuesta guardada correctamente/)).toBeTruthy();
    if (accion === "cerrar" || accion === "PDF tardío") {
      if (accion === "PDF tardío") await waitFor(() =>
        expect(solicitarApi).toHaveBeenCalledWith("/uploads/tardio.pdf"));
      fireEvent(modal, new Event("cancel", { cancelable: true }));
      await act(async () => lectura.resolve(accion === "PDF tardío"
        ? { blob: async () => new Blob(["PDF tardío"]) }
        : respuestaJson({ respuesta: { contenido: "No reaparecer", documentos: [] } })));
      expect(within(modal).queryByText("No reaparecer")).toBeNull();
      expect(alertar).not.toHaveBeenCalled();
      expect(URL.createObjectURL).not.toHaveBeenCalled();
    } else {
      await act(async () => lectura.reject(Object.assign(new Error("Acceso retirado"), { status: 403 })));
      expect(alertar).toHaveBeenCalledWith(expect.stringContaining("Acceso retirado"));
    }
    expect(modal.open).toBe(false);
    expect(solicitarApi.mock.calls.filter(([, o]) => o?.method === "POST")).toHaveLength(1);
  });

  it("usa recepcion Bogota en contador, filtro y detalle sin ocultar invalidos", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-01-02T04:30:00Z"));
    try {
      const radicados = crearRadicados();
      Object.assign(radicados[0], { fecha_hora_recepcion: "2026-01-01 23:30:00", fecha_creacion: "2026-01-02 10:00:00" });
      Object.assign(radicados[1], { fecha_creacion: "2026-01-01T23:30:00-05:00" });
      Object.assign(radicados[2], { fecha_hora_recepcion: "2026-02-30", fecha_creacion: "2026-01-01 10:00:00" });
      const base = solicitarApi.getMockImplementation();
      solicitarApi.mockImplementation((ruta, opciones) => {
        if (ruta.startsWith("/api/radicados?")) return Promise.resolve(paginaRadicados(radicados, ruta));
        if (ruta.endsWith("/documentos")) return Promise.resolve(respuestaJson({ documentos: [] }));
        return base(ruta, opciones);
      });
      await abrirConsulta();
      prepararDialogos();
      const hoy = within(screen.getByLabelText("Resumen y filtros")).getByRole("button", { name: /Registrados hoy/ });
      expect(hoy.querySelector("strong").textContent).toBe("2");
      await act(async () => fireEvent.click(hoy));
      expect(screen.getByText("RAD-001", { selector: "button" })).toBeTruthy();
      expect(screen.getByText("RAD-002", { selector: "button" })).toBeTruthy();
      expect(screen.queryByText("RAD-003", { selector: "button" })).toBeNull();
      await act(async () => fireEvent.click(hoy));
      const boton = screen.getByText("RAD-001", { selector: "button" });
      expect(boton.closest("tr").querySelector("td:nth-child(2) small").textContent)
        .toBe(formatearFechaRadicacion(radicados[0]));
      fireEvent.click(boton);
      await screen.findByText("Este radicado no tiene documentos adjuntos.");
      const detalle = document.querySelector("#modal-detalle");
      expect(within(detalle).getByText("Fecha de radicación").closest(".modal-field").querySelector("p").textContent)
        .toBe(formatearFechaRadicacion(radicados[0]));
      fireEvent.click(within(detalle).getByRole("button", { name: "Cerrar" }));
      const filaInvalida = screen.getByText("RAD-003", { selector: "button" }).closest("tr");
      expect(within(filaInvalida).getByText("Fecha no válida")).toBeTruthy();
    } finally {
      vi.useRealTimers();
    }
  });

  it("genera comprobante con recepcion y rechaza fechas invalidas aunque exista creacion", async () => {
    const radicados = crearRadicados();
    Object.assign(radicados[0], { fecha_hora_recepcion: "2026-01-01 23:30:00", fecha_creacion: "2026-01-02 10:00:00" });
    Object.assign(radicados[2], { fecha_hora_recepcion: "2026-02-30", fecha_creacion: "2026-01-01 10:00:00" });
    const base = solicitarApi.getMockImplementation();
    solicitarApi.mockImplementation((ruta, opciones) => ruta.startsWith("/api/radicados?")
      ? Promise.resolve(paginaRadicados(radicados, ruta)) : base(ruta, opciones));
    crearPdfComprobante.mockResolvedValue({ output: () => new Blob(["PDF"]) });
    simularUrlsBlob("blob:fecha");
    const alertar = simularAlerta();
    await abrirConsulta();
    prepararDialogos();
    const fila = screen.getByText("RAD-001", { selector: "button" }).closest("tr");
    await act(async () => fireEvent.click(within(fila).getByRole("button", { name: "Ver comprobante" })));
    expect(crearPdfComprobante).toHaveBeenCalledWith(expect.objectContaining({
      fecha_hora: formatearFechaRadicacion(radicados[0]),
    }));
    const recibo = document.querySelector(".receipt-dialog");
    expect(recibo.open).toBe(true);
    expect(within(recibo).getByRole("button", { name: "Cerrar" }).className).toContain("comprobante-cerrar");
    const enlace = within(recibo).getByRole("link", { name: "Abrir PDF en otra pestaña" });
    expect(enlace.getAttribute("href")).toBe("blob:fecha");
    expect(enlace.getAttribute("target")).toBe("_blank");
    expect(enlace.getAttribute("rel")).toBe("noreferrer");
    fireEvent.click(within(recibo).getByRole("button", { name: "Cerrar" }));
    expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:fecha");
    expect(recibo.querySelector(".comprobante-abrir")).toBeNull();
    const filaInvalida = screen.getByText("RAD-003", { selector: "button" }).closest("tr");
    fireEvent.click(within(filaInvalida).getByRole("button", { name: "Ver comprobante" }));
    expect(alertar).toHaveBeenCalledWith(expect.stringContaining("no tiene fecha válida"));
    expect(crearPdfComprobante).toHaveBeenCalledTimes(1);
  });

  it("combina filtros, permite quitarlos por badge y reinicia todo con Total", async () => {
    const user = userEvent.setup({ delay: null });
    await abrirConsulta();
    const resumen = within(screen.getByLabelText("Resumen y filtros"));
    const registradosHoy = resumen.getByRole("button", { name: /Registrados hoy/ });
    const porVencer = resumen.getByRole("button", { name: /Por vencer/ });
    const total = resumen.getByRole("button", { name: /Total/ });

    await user.click(registradosHoy);
    await waitFor(() => expect(screen.getByText("Mostrando 2 de 2. Hay filtros activos.")).toBeTruthy());
    expect(screen.getByText("RAD-001", { selector: "button" })).toBeTruthy();
    expect(screen.queryByText("RAD-002", { selector: "button" })).toBeNull();
    expect(screen.getByText("RAD-003", { selector: "button" })).toBeTruthy();
    expect(
      screen.getByText("Mostrando 2 de 2. Hay filtros activos."),
    ).toBeTruthy();
    expect(screen.getByLabelText("Quitar filtro Fecha: hoy")).toBeTruthy();
    await user.click(registradosHoy);
    await waitFor(() => expect(screen.getByText("Mostrando 3 de 3. Sin filtros activos.")).toBeTruthy());

    await user.click(screen.getByLabelText("Buscar radicados"));
    await user.paste("garcia");
    expect(screen.getByText("RAD-002", { selector: "button" })).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Buscar" }));
    await user.selectOptions(
      screen.getByLabelText("Tipo de comunicación"),
      "externa",
    );
    await user.click(porVencer);
    await waitFor(() => expect(screen.getByText("Mostrando 1 de 1. Hay filtros activos.")).toBeTruthy());

    expect(screen.getByText("RAD-001", { selector: "button" })).toBeTruthy();
    expect(screen.queryByText("RAD-002", { selector: "button" })).toBeNull();
    expect(screen.queryByText("RAD-003", { selector: "button" })).toBeNull();
    expect(
      screen.getByText("Mostrando 1 de 1. Hay filtros activos."),
    ).toBeTruthy();
    expect(
      screen.getByLabelText("Quitar filtro Indicador: Por vencer"),
    ).toBeTruthy();
    expect(screen.getByLabelText("Quitar filtro Tipo: Externa")).toBeTruthy();
    expect(screen.getByLabelText("Quitar filtro Búsqueda: garcia")).toBeTruthy();

    await user.click(
      screen.getByLabelText("Quitar filtro Búsqueda: garcia"),
    );
    await waitFor(() => expect(screen.getByText("Mostrando 1 de 1. Hay filtros activos.")).toBeTruthy());
    expect(screen.getByText("RAD-001", { selector: "button" })).toBeTruthy();
    expect(screen.queryByText("RAD-003", { selector: "button" })).toBeNull();

    await user.click(total);
    await waitFor(() => expect(screen.getByText("Mostrando 3 de 3. Sin filtros activos.")).toBeTruthy());

    expect(screen.getByText("RAD-001", { selector: "button" })).toBeTruthy();
    expect(screen.getByText("RAD-002", { selector: "button" })).toBeTruthy();
    expect(screen.getByText("RAD-003", { selector: "button" })).toBeTruthy();
    expect(
      screen.getByText("Mostrando 3 de 3. Sin filtros activos."),
    ).toBeTruthy();
  });

  it.each(["funcionario", "administrador", "ventanilla"].flatMap(rol =>
    [0, 1, 25].map(cantidad => ({ rol, cantidad }))
  ))("oculta paginación para $rol con $cantidad registros", async ({ rol, cantidad }) => {
    confirmarSesion.mockResolvedValue({ ...usuario, rol, dependencia_id: rol === "funcionario" ? 3 : null });
    const filas = Array.from({ length: cantidad }, (_, i) => ({
      ...crearRadicados()[0], numero_radicado: `RAD-PAG-${i + 1}`,
    }));
    const base = solicitarApi.getMockImplementation();
    solicitarApi.mockImplementation((ruta, opciones) => ruta.startsWith("/api/radicados?")
      ? Promise.resolve(paginaRadicados(filas, ruta)) : base(ruta, opciones));
    await act(async () => render(<PaginaConsultaRadicados />));
    expect(screen.getByRole("table", { name: "Radicados" })).toBeTruthy();
    expect(screen.queryByRole("navigation", { name: "Paginación de radicados" })).toBeNull();
    expect(document.querySelector('nav[aria-label="Paginación de radicados"]')).toBeNull();
  });

  it.each(["administrador", "funcionario", "ventanilla"])("pagina en servidor y reinicia al filtrar para %s", async rol => {
    confirmarSesion.mockResolvedValue({ ...usuario, rol, dependencia_id: rol === "funcionario" ? 3 : null });
    const filas = Array.from({ length: 53 }, (_, i) => ({
      ...crearRadicados()[0], numero_radicado: `RAD-${String(i + 1).padStart(3, "0")}`,
      remitente_nombre: i === 52 ? "Remitente final" : "Otra persona",
    }));
    const base = solicitarApi.getMockImplementation();
    solicitarApi.mockImplementation((ruta, opciones) => ruta.startsWith("/api/radicados?")
      ? Promise.resolve(paginaRadicados(filas, ruta)) : base(ruta, opciones));
    await abrirConsulta();
    const elementoNavegacion = screen.getByLabelText("Paginación de radicados");
    expect(elementoNavegacion.tagName).toBe("NAV");
    const navegacion = within(elementoNavegacion);
    const siguiente = navegacion.getByRole("button", { name: "Siguiente" });
    const buscar = screen.getByLabelText("Buscar radicados");
    expect(screen.getByText("Página 1 de 3")).toBeTruthy();
    expect(within(screen.getByLabelText("Resumen y filtros")).getByRole("button", { name: /Total/ }).textContent).toContain("53");
    expect(screen.queryByText("RAD-026", { selector: "button" })).toBeNull();
    await act(async () => fireEvent.click(siguiente));
    expect(screen.getByText("RAD-026", { selector: "button" })).toBeTruthy();
    expect(screen.queryByText("RAD-001", { selector: "button" })).toBeNull();
    expect(screen.getByText("Página 2 de 3")).toBeTruthy();
    await act(async () => fireEvent.click(navegacion.getByRole("button", { name: "Anterior" })));
    expect(screen.getByText("Página 1 de 3")).toBeTruthy();
    expect(screen.getByText("RAD-001", { selector: "button" })).toBeTruthy();
    await act(async () => fireEvent.click(siguiente));
    expect(screen.getByText("Página 2 de 3")).toBeTruthy();
    fireEvent.change(buscar, { target: { value: "final" } });
    expect(screen.getByDisplayValue("final")).toBeTruthy();
    expect(screen.queryByText("RAD-053", { selector: "button" })).toBeNull();
    expect(solicitarApi.mock.calls.some(([ruta]) => ruta.includes("busqueda=final"))).toBe(false);
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Buscar" })));
    await waitFor(() => expect(screen.getByText("RAD-053", { selector: "button" })).toBeTruthy());
    expect(screen.queryByRole("navigation", { name: "Paginación de radicados" })).toBeNull();
    expect(solicitarApi.mock.calls.some(([ruta]) => ruta.includes("pagina=1") && ruta.includes("busqueda=final"))).toBe(true);
  }, 15000);

  it("busca por nombre de dependencia en el buscador principal", async () => {
    const filas = [
      {
        ...crearRadicados()[0],
        dependencia_destino: "Secretaría de Gobierno",
      },
      {
        ...crearRadicados()[1],
        dependencia_destino: "Secretaría General",
      },
      {
        ...crearRadicados()[2],
        dependencia_destino: "Secretaría General",
      },
    ];
    const base = solicitarApi.getMockImplementation();
    solicitarApi.mockImplementation((ruta, opciones) =>
      ruta.startsWith("/api/radicados?")
        ? Promise.resolve(paginaRadicados(filas, ruta))
        : base(ruta, opciones),
    );
    await abrirConsulta();
    const buscar = screen.getByLabelText("Buscar radicados");
    expect(screen.getByLabelText("Buscar dependencia en").value).toBe("todos");
    fireEvent.change(buscar, { target: { value: "sec" } });
    expect(document.querySelector("datalist")).toBeNull();
    const sugerencias = screen.getByRole("listbox", { name: "Sugerencias de dependencias" });
    expect(sugerencias).toBeTruthy();
    expect(within(sugerencias).getAllByRole("option")).toHaveLength(1);
    expect(screen.getByLabelText("Buscar dependencia en").closest("label")).toBeNull();
    fireEvent.keyDown(buscar, { key: "ArrowDown" });
    expect(sugerencias).toBeTruthy();
    expect(buscar.getAttribute("aria-activedescendant")).toBe(
      "sugerencia-dependencia-3",
    );
    expect(within(sugerencias).getByRole("option").getAttribute("aria-selected")).toBe(
      "true",
    );
    fireEvent.keyDown(buscar, { key: "Tab" });
    expect(buscar.value).toBe("Secretaría de Gobierno");
    expect(screen.queryByRole("listbox", { name: "Sugerencias de dependencias" })).toBeNull();
    fireEvent.change(buscar, { target: { value: "secretaría de gobierno" } });
    expect(screen.getByDisplayValue("secretaría de gobierno")).toBeTruthy();
    expect(
      solicitarApi.mock.calls.some(([ruta]) => ruta.includes("busqueda=secretar")),
    ).toBe(false);
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Buscar" })));
    await waitFor(() => expect(screen.getByText("RAD-001", { selector: "button" })).toBeTruthy());
    expect(screen.queryByText("RAD-002", { selector: "button" })).toBeNull();
    expect(
      solicitarApi.mock.calls.some(
        ([ruta]) =>
          ruta.includes("pagina=1") &&
          ruta.includes("busqueda=secretar") &&
          ruta.includes("dependencia_busqueda_id=3"),
      ),
    ).toBe(true);
  });

  it("permite separar la dependencia enviada de la recibida", async () => {
    const base = solicitarApi.getMockImplementation();
    solicitarApi.mockImplementation((ruta, opciones) =>
      ruta.startsWith("/api/radicados?")
        ? Promise.resolve(paginaRadicados(crearRadicados(), ruta))
        : base(ruta, opciones),
    );
    await abrirConsulta();
    const buscar = screen.getByLabelText("Buscar radicados");
    fireEvent.change(screen.getByLabelText("Buscar dependencia en"), {
      target: { value: "enviados" },
    });
    fireEvent.change(buscar, { target: { value: "secretaría de gobierno" } });
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Buscar" })));
    await waitFor(() =>
      expect(
        solicitarApi.mock.calls.some(
          ([ruta]) =>
            ruta.includes("alcance_dependencia=enviados") &&
            ruta.includes("dependencia_busqueda_id=3"),
        ),
      ).toBe(true),
    );
  });

  it("devuelve conjuntos distintos según el alcance de dependencia", async () => {
    const radicados = crearRadicados().map((radicado, indice) => ({
      ...radicado,
      dependencia_destino: indice === 0 ? "Talento Humano" : "Otra dependencia",
      dependencia_remitente: indice === 1 ? "Talento Humano" : "Otra dependencia",
      seguimiento_dependencia_nombre: indice === 2 ? "Talento Humano" : "Otra dependencia",
    }));
    const base = solicitarApi.getMockImplementation();
    solicitarApi.mockImplementation((ruta, opciones) =>
      ruta.startsWith("/api/radicados?")
        ? Promise.resolve(paginaRadicados(radicados, ruta))
        : base(ruta, opciones),
    );

    await abrirConsulta();
    const buscar = screen.getByLabelText("Buscar radicados");
    fireEvent.change(buscar, { target: { value: "Talento Humano" } });
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Buscar" })));
    await waitFor(() =>
      expect(
        screen.getByRole("status", { name: "Estado de la consulta de radicados" })
          .textContent,
      ).toContain("Mostrando 3 de 3"),
    );

    const alcance = screen.getByLabelText("Buscar dependencia en");
    const resultadosEsperados = [
      ["recibidos", "Mostrando 2 de 2", ["RAD-001", "RAD-003"]],
      ["enviados", "Mostrando 1 de 1", ["RAD-002"]],
      ["asignados", "Mostrando 1 de 1", ["RAD-003"]],
    ];
    for (const [valor, resumen, radicadosEsperados] of resultadosEsperados) {
      fireEvent.change(alcance, { target: { value: valor } });
      await waitFor(() =>
        expect(
          screen.getByRole("status", { name: "Estado de la consulta de radicados" })
            .textContent,
        ).toContain(resumen),
      );
      for (const radicado of radicadosEsperados)
        expect(screen.getByText(radicado, { selector: "button" })).toBeTruthy();
      expect(
        solicitarApi.mock.calls.some(
          ([ruta]) =>
            ruta.includes(`alcance_dependencia=${valor}`) &&
            ruta.includes("busqueda=Talento+Humano"),
        ),
      ).toBe(true);
    }
  });

  it("limita al funcionario a la búsqueda básica", async () => {
    confirmarSesion.mockResolvedValue({
      ...usuario,
      rol: "funcionario",
      dependencia_id: 3,
    });
    await abrirConsulta();

    expect(screen.queryByLabelText("Buscar dependencia en")).toBeNull();
    expect(
      screen.queryByRole("listbox", { name: "Sugerencias de dependencias" }),
    ).toBeNull();

    const buscar = screen.getByLabelText("Buscar radicados");
    expect(buscar.placeholder).toBe(
      "Buscar por número de radicado, nombre del remitente, CC o NIT…",
    );
    fireEvent.change(buscar, { target: { value: "Talento Humano" } });
    await act(async () =>
      fireEvent.click(screen.getByRole("button", { name: "Buscar" })),
    );
    await waitFor(() =>
      expect(
        screen.getByRole("status", { name: "Estado de la consulta de radicados" })
          .textContent,
      ).toContain("Mostrando 0 de 0"),
    );
    expect(
      solicitarApi.mock.calls.some(
        ([ruta]) =>
          ruta.startsWith("/api/radicados?") &&
          (ruta.includes("alcance_dependencia=") ||
            ruta.includes("dependencia_busqueda_id=")),
      ),
    ).toBe(false);

    fireEvent.change(buscar, { target: { value: "Ana García" } });
    await act(async () =>
      fireEvent.click(screen.getByRole("button", { name: "Buscar" })),
    );
    await waitFor(() =>
      expect(
        screen.getByRole("status", { name: "Estado de la consulta de radicados" })
          .textContent,
      ).toContain("Mostrando 1 de 1"),
    );
    expect(screen.getByText("RAD-001", { selector: "button" })).toBeTruthy();
  });

  it("descarta una consulta tardia cuando se cambian los filtros", async () => {
    const pendiente = diferida();
    const base = solicitarApi.getMockImplementation();
    solicitarApi.mockImplementation((ruta, opciones) =>
      ruta.startsWith("/api/radicados?") && ruta.includes("indicador=vencidos")
        ? pendiente.promise : base(ruta, opciones));
    await abrirConsulta();
    const resumen = within(screen.getByLabelText("Resumen y filtros"));
    fireEvent.click(resumen.getByRole("button", { name: /Vencidos/ }));
    await act(async () => fireEvent.click(resumen.getByRole("button", { name: /Total/ })));
    await act(async () => pendiente.resolve(respuestaJson({ success: false, message: "Resultado obsoleto" })));
    expect(screen.getByText("RAD-002", { selector: "button" })).toBeTruthy();
    expect(screen.queryByText(/Resultado obsoleto/)).toBeNull();
  });

  it("muestra error de contrato sin inventar totales y permite reintentar", async () => {
    const base = solicitarApi.getMockImplementation();
    let fallo = true;
    solicitarApi.mockImplementation((ruta, opciones) =>
      ruta.startsWith("/api/radicados?") && fallo
        ? Promise.resolve(respuestaJson({ success: true, radicados: [] })) : base(ruta, opciones));
    render(<PaginaConsultaRadicados />);
    const boton = await screen.findByRole("button", { name: "Reintentar consulta" });
    fallo = false;
    await act(async () => fireEvent.click(boton));
    expect(screen.getByText("RAD-001", { selector: "button" })).toBeTruthy();
  });

  it("pagina alertas y no muestra resultados tardios de otra dependencia", async () => {
    const base = solicitarApi.getMockImplementation();
    const pendiente = diferida();
    solicitarApi.mockImplementation((ruta, opciones) => {
      if (ruta === "/api/dependencias") return Promise.resolve(respuestaJson({ success: true,
        dependencias: [{ id: 3, nombre: "Gobierno" }, { id: 4, nombre: "Planeación" }] }));
      if (ruta.startsWith("/api/alertas?")) {
        if (ruta.includes("dependencia_id=4")) return pendiente.promise;
        const pagina = Number(new URLSearchParams(ruta.split("?")[1]).get("pagina"));
        return Promise.resolve(respuestaJson({ success: true, total: 26, paginas: 6,
          alertas: [{ ...crearRadicados()[0], numero_radicado: pagina === 1 ? "ALERTA-1" : "ALERTA-26" }] }));
      }
      return base(ruta, opciones);
    });
    await abrirConsulta();
    await act(async () => fireEvent.change(screen.getByLabelText("Dependencia"), { target: { value: "3" } }));
    expect(screen.getByText(/26 alertas encontradas/)).toBeTruthy();
    const navegaciones = screen.getAllByRole("navigation", { name: /Paginación de alertas/ });
    expect(navegaciones).toHaveLength(2);
    const navegacion = within(navegaciones[0]);
    expect(solicitarApi.mock.calls.some(([ruta]) => ruta.includes("limite=5"))).toBe(true);
    await act(async () => fireEvent.click(navegacion.getByRole("button", { name: "Siguientes" })));
    expect(screen.getByText(/ALERTA-26/)).toBeTruthy();
    await act(async () => fireEvent.change(screen.getByLabelText("Dependencia"), { target: { value: "4" } }));
    expect(screen.queryByText(/ALERTA-26/)).toBeNull();
    await act(async () => fireEvent.change(screen.getByLabelText("Dependencia"), { target: { value: "3" } }));
    await act(async () => pendiente.resolve(respuestaJson({ success: true, total: 1, paginas: 1,
      alertas: [{ ...crearRadicados()[0], numero_radicado: "ALERTA-AJENA" }] })));
    expect(screen.queryByText(/ALERTA-AJENA/)).toBeNull();
    expect(screen.getByText(/ALERTA-1/)).toBeTruthy();
  });

  it("orienta antes de seleccionar sin grupos, navegación ni consultas de alertas", async () => {
    await abrirConsulta();
    const panel = within(screen.getByRole("region", { name: "Alertas por dependencia" }));
    expect(panel.getByText("Elige una dependencia para consultar alertas.")).toBeTruthy();
    expect(panel.queryByRole("region", { name: "Próximos a vencer" })).toBeNull();
    expect(panel.queryByRole("navigation")).toBeNull();
    expect(panel.getByRole("button", { name: "Actualizar alertas" }).disabled).toBe(true);
    expect(solicitarApi.mock.calls.some(([ruta]) => ruta.startsWith("/api/alertas?"))).toBe(false);
  });

  it("agrupa tarjetas y distingue conteos de página del total sin añadir acciones", async () => {
    const base = solicitarApi.getMockImplementation();
    solicitarApi.mockImplementation((ruta, opciones) => ruta.startsWith("/api/alertas?")
      ? Promise.resolve(respuestaJson({ success: true, total: 30, paginas: 6,
        alertas: [
          { ...crearRadicados()[0], numero_radicado: "ALERTA-PROXIMA", fecha_limite_actual: "2026-11-12" },
          { ...crearRadicados()[2], numero_radicado: "ALERTA-VENCIDA" },
        ] })) : base(ruta, opciones));
    await abrirConsulta();
    await act(async () => fireEvent.change(screen.getByLabelText("Dependencia"), { target: { value: "3" } }));
    const panel = within(screen.getByRole("region", { name: "Alertas por dependencia" }));
    expect(panel.getByText("30 alertas encontradas. Mostrando 2.")).toBeTruthy();
    const proximas = within(panel.getByRole("region", { name: "Próximos a vencer" }));
    const vencidas = within(panel.getByRole("region", { name: "Vencidos" }));
    expect(proximas.getByText("1 en esta página")).toBeTruthy();
    expect(vencidas.getByText("1 en esta página")).toBeTruthy();
    expect(proximas.getByRole("heading", { name: "ALERTA-PROXIMA" })).toBeTruthy();
    expect(proximas.getByText("2026-11-12")).toBeTruthy();
    expect(vencidas.getByText("No registrada")).toBeTruthy();
    expect(proximas.queryByRole("button")).toBeNull();
    expect(vencidas.queryByRole("link")).toBeNull();
  });

  it("distingue grupo vacío de ausencia global y oculta paginación de una sola página", async () => {
    const base = solicitarApi.getMockImplementation();
    solicitarApi.mockImplementation((ruta, opciones) => ruta.startsWith("/api/alertas?")
      ? Promise.resolve(respuestaJson({ success: true, total: 1, paginas: 1,
        alertas: [{ ...crearRadicados()[0], numero_radicado: "ALERTA-UNICA" }] })) : base(ruta, opciones));
    await abrirConsulta();
    await act(async () => fireEvent.change(screen.getByLabelText("Dependencia"), { target: { value: "3" } }));
    const panel = within(screen.getByRole("region", { name: "Alertas por dependencia" }));
    expect(within(panel.getByRole("region", { name: "Vencidos" })).getByText("Sin alertas de este grupo en esta página.")).toBeTruthy();
    expect(panel.queryByRole("navigation")).toBeNull();
    expect(panel.queryByText("Sin alertas para esta dependencia")).toBeNull();
  });

  it("muestra ausencia de alertas sin columnas ni paginación vacías", async () => {
    const base = solicitarApi.getMockImplementation();
    solicitarApi.mockImplementation((ruta, opciones) => ruta.startsWith("/api/alertas?")
      ? Promise.resolve(respuestaJson({ success: true, total: 0, paginas: 0, alertas: [] })) : base(ruta, opciones));
    await abrirConsulta();
    await act(async () => fireEvent.change(screen.getByLabelText("Dependencia"), { target: { value: "3" } }));
    const panel = within(screen.getByRole("region", { name: "Alertas por dependencia" }));
    expect(panel.getByRole("heading", { name: "Sin alertas para esta dependencia" })).toBeTruthy();
    expect(panel.queryByRole("region", { name: "Vencidos" })).toBeNull();
    expect(panel.queryByRole("navigation")).toBeNull();
  });

  it("presenta carga y error explícitos y permite reintentar sin mostrarlos como vacío", async () => {
    const base = solicitarApi.getMockImplementation();
    const lenta = diferida();
    let intento = 0;
    solicitarApi.mockImplementation((ruta, opciones) => ruta.startsWith("/api/alertas?")
      ? ++intento === 1 ? lenta.promise : Promise.resolve(respuestaJson({ success: true, total: 0, paginas: 0, alertas: [] }))
      : base(ruta, opciones));
    await abrirConsulta();
    fireEvent.change(screen.getByLabelText("Dependencia"), { target: { value: "3" } });
    const panel = within(screen.getByRole("region", { name: "Alertas por dependencia" }));
    expect(panel.getByRole("status").textContent).toBe("Consultando alertas…");
    expect(panel.queryByRole("navigation")).toBeNull();
    await act(async () => lenta.reject(new Error("Error de alertas ficticio")));
    expect(panel.getByRole("alert").textContent).toBe("Error de alertas ficticio");
    expect(panel.queryByText("Sin alertas para esta dependencia")).toBeNull();
    await act(async () => fireEvent.click(panel.getByRole("button", { name: "Actualizar alertas" })));
    expect(panel.queryByRole("alert")).toBeNull();
    expect(panel.getByRole("heading", { name: "Sin alertas para esta dependencia" })).toBeTruthy();
  });

  it("descarta alertas pendientes al volver a selección vacía", async () => {
    const base = solicitarApi.getMockImplementation();
    const lenta = diferida();
    solicitarApi.mockImplementation((ruta, opciones) => ruta.startsWith("/api/alertas?") ? lenta.promise : base(ruta, opciones));
    await abrirConsulta();
    fireEvent.change(screen.getByLabelText("Dependencia"), { target: { value: "3" } });
    fireEvent.change(screen.getByLabelText("Dependencia"), { target: { value: "" } });
    await act(async () => lenta.resolve(respuestaJson({ success: true, total: 1, paginas: 1,
      alertas: [{ ...crearRadicados()[0], numero_radicado: "ALERTA-DESCARTADA" }] })));
    const panel = within(screen.getByRole("region", { name: "Alertas por dependencia" }));
    expect(panel.queryByText("ALERTA-DESCARTADA")).toBeNull();
    expect(panel.getByText("Elige una dependencia para consultar alertas.")).toBeTruthy();
  });

  it("expone un fallo del catálogo en el panel de alertas", async () => {
    const base = solicitarApi.getMockImplementation();
    solicitarApi.mockImplementation((ruta, opciones) => ruta === "/api/dependencias"
      ? Promise.reject(new Error("Catálogo de dependencias no disponible")) : base(ruta, opciones));
    await abrirConsulta();
    expect(within(screen.getByRole("region", { name: "Alertas por dependencia" })).getByRole("alert").textContent).toBe("Catálogo de dependencias no disponible");
  });

  it.each([
    { total: -1, paginas: 0, alertas: [] },
    { total: 26, paginas: 1, alertas: [] },
    { total: 1, paginas: 1, alertas: [null] },
    { total: 1, paginas: 1, alertas: [{ numero_radicado: "INVÁLIDA", semaforo: { nivel: "a_tiempo" } }] },
  ])("no presenta respuestas de alertas inválidas como resultados: %j", async datos => {
    const base = solicitarApi.getMockImplementation();
    solicitarApi.mockImplementation((ruta, opciones) => ruta.startsWith("/api/alertas?")
      ? Promise.resolve(respuestaJson({ success: true, ...datos })) : base(ruta, opciones));
    await abrirConsulta();
    await act(async () => fireEvent.change(screen.getByLabelText("Dependencia"), { target: { value: "3" } }));
    const panel = within(screen.getByRole("region", { name: "Alertas por dependencia" }));
    expect(panel.getByRole("alert").textContent).toBe("La respuesta de alertas no tiene el formato esperado.");
    expect(panel.queryByRole("list")).toBeNull();
    expect(panel.queryByRole("navigation")).toBeNull();
  });

  it("bloquea estados operativos pendientes sin ocultar Responder ni enviar un PUT", async () => {
    confirmarSesion.mockResolvedValue({ ...usuario, rol: "funcionario", dependencia_id: 3 });
    Object.assign(registrosSimulados[0], { traslado_pendiente: true, estado: "Recibido" });
    await abrirConsulta();
    const fila = screen.getByText("RAD-001", { selector: "button" }).closest("tr");
    const selector = within(fila).getByLabelText("Estado de RAD-001");
    expect(selector.disabled).toBe(true);
    expect(within(fila).getByText("Traslado pendiente de decisión")).toBeTruthy();
    expect(within(fila).getByRole("button", { name: "Responder" }).disabled).toBe(false);
    expect(within(fila).queryByRole("button", { name: "Registrar Enterado" })).toBeNull();
    const user = userEvent.setup({ delay: null });
    await user.selectOptions(selector, "En trámite");
    for (const estado of ["En trámite", "Pendiente"]) {
      await act(async () => fireEvent.change(selector, { target: { value: estado } }));
    }
    expect(solicitarApi.mock.calls.some(([, o]) => o?.method === "PUT")).toBe(false);
    expect(within(fila).getByRole("alert").textContent).toContain("No puedes cambiar el estado");
    expect(registrosSimulados[0].estado).toBe("Recibido");
    expect(screen.getByLabelText("Estado de RAD-002").disabled).toBe(false);
  });

  it("FE-099: no ofrece otra solicitud mientras hay un traslado pendiente", async () => {
    confirmarSesion.mockResolvedValue({ ...usuario, rol: "funcionario", dependencia_id: 3 });
    registrosSimulados.forEach((radicado) => {
      Object.assign(radicado, { dependencia_destino_id: 3, estado: "Recibido", traslado_pendiente: false });
    });
    registrosSimulados[0].traslado_pendiente = true;
    await abrirConsulta();
    const filaDe = (numero) => within(screen.getByRole("button", { name: numero }).closest("tr"));
    expect(filaDe("RAD-001").queryByRole("button", { name: "Solicitar traslado" })).toBeNull();
    expect(filaDe("RAD-001").getByText("Traslado pendiente de decisión")).toBeTruthy();
    expect(filaDe("RAD-001").getByRole("button", { name: "Ver comprobante" })).toBeTruthy();
    expect(filaDe("RAD-002").getByRole("button", { name: "Solicitar traslado" })).toBeTruthy();
  });

  it.each([
    { requiere: 1, plazo: "26 de dic de 2026 Vencido (2 días)" },
    { requiere: 0, plazo: "No aplica" },
  ])("FE-100: el modal de traslado muestra el plazo (requiere=$requiere)", async ({ requiere, plazo }) => {
    confirmarSesion.mockResolvedValue({ ...usuario, rol: "funcionario", dependencia_id: 3 });
    Object.assign(registrosSimulados[0], {
      dependencia_destino_id: 3, estado: "Recibido", requiere_respuesta: requiere,
      asunto_documento: "Asunto sintético", fecha_limite_actual: "2026-12-26",
      semaforo: { nivel: "vencido", texto: "Vencido (2 días)" },
    });
    const showModalOriginal = Object.getOwnPropertyDescriptor(HTMLDialogElement.prototype, "showModal");
    Object.defineProperty(HTMLDialogElement.prototype, "showModal", {
      configurable: true, value() { this.setAttribute("open", ""); },
    });
    try {
      await abrirConsulta();
      const fila = screen.getByRole("button", { name: "RAD-001" }).closest("tr");
      await act(async () => fireEvent.click(within(fila).getByRole("button", { name: "Solicitar traslado" })));
      const resumen = within(screen.getByRole("region", { name: "Radicado a trasladar" }));
      expect(resumen.getByText("Asunto sintético")).toBeTruthy();
      expect(resumen.getByText("Fecha límite").nextElementSibling.textContent).toBe(plazo);
    } finally {
      if (showModalOriginal) Object.defineProperty(HTMLDialogElement.prototype, "showModal", showModalOriginal);
      else delete HTMLDialogElement.prototype.showModal;
    }
  });

  it("no ofrece cierre manual Enterado mientras hay un traslado pendiente", async () => {
    confirmarSesion.mockResolvedValue({ ...usuario, rol: "funcionario", dependencia_id: 3 });
    Object.assign(registrosSimulados[0], { traslado_pendiente: true, requiere_respuesta: 0 });
    await abrirConsulta();
    const fila = screen.getByText("RAD-001", { selector: "button" }).closest("tr");
    expect(within(fila).getByLabelText("Estado de RAD-001").disabled).toBe(true);
    expect(within(fila).queryByRole("button", { name: "Responder" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Registrar Enterado" })).toBeNull();
    expect(solicitarApi.mock.calls.some(([, o]) => o?.method === "PUT")).toBe(false);
  });

  it.each([
    { rol: "administrador", global: 0, bloqueado: false },
    { rol: "ventanilla", global: 0, bloqueado: true },
    { rol: "funcionario", global: 1, bloqueado: false },
  ])("conserva permisos de $rol global=$global", async ({ rol, global, bloqueado }) => {
    confirmarSesion.mockResolvedValue({ ...usuario, rol, dependencia_id: rol === "funcionario" ? 3 : null });
    Object.assign(registrosSimulados[0], {
      traslado_pendiente: true, destino_todas_dependencias: global,
      radicado_dependencia_id: global ? 50 : null, requiere_respuesta: 0,
    });
    await abrirConsulta();
    expect(screen.getByLabelText("Estado de RAD-001").disabled).toBe(bloqueado);
    expect(screen.queryByText("Traslado pendiente de decisión")).toBeNull();
    expect(screen.queryByRole("button", { name: "Registrar Enterado" })).toBeNull();
  });

  it("recarga tras HTTP 409, conserva el error y libera el selector tras un rechazo", async () => {
    const alertar = simularAlerta();
    confirmarSesion.mockResolvedValue({ ...usuario, rol: "funcionario", dependencia_id: 3 });
    const base = solicitarApi.getMockImplementation();
    solicitarApi.mockImplementation(async (ruta, opciones) => {
      if (ruta.endsWith("/estado") && opciones?.method === "PUT") {
        registrosSimulados[0].traslado_pendiente = true;
        throw Object.assign(new Error("Traslado pendiente de decisión. No puedes cambiar el estado."), { status: 409 });
      }
      return base(ruta, opciones);
    });
    await abrirConsulta();
    const consultas = () => solicitarApi.mock.calls.filter(([r]) => r.startsWith("/api/radicados?")).length;
    const anteriores = consultas();
    await act(async () => fireEvent.change(screen.getByLabelText("Estado de RAD-001"),
      { target: { value: "En trámite" } }));
    const selector = screen.getByLabelText("Estado de RAD-001");
    await waitFor(() => {
      expect(selector.value).toBe("Recibido");
      expect(selector.disabled).toBe(true);
      expect(consultas()).toBeGreaterThan(anteriores);
    });
    expect(alertar).toHaveBeenCalledWith("Traslado pendiente de decisión. No puedes cambiar el estado.");
    const fila = selector.closest("tr");
    expect(within(fila).getByRole("alert").textContent).toContain("No puedes cambiar el estado");
    registrosSimulados[0].traslado_pendiente = false;
    await act(async () => fireEvent.click(screen.getByRole("tab", { name: "Traslados" })));
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Actualizar traslados" })));
    await act(async () => fireEvent.click(screen.getByRole("tab", { name: "Radicados" })));
    await waitFor(() => {
      expect(screen.getByLabelText("Estado de RAD-001").disabled).toBe(false);
      expect(screen.getByLabelText("Estado de RAD-001").value).toBe("Recibido");
      expect(screen.queryByText("Traslado pendiente de decisión")).toBeNull();
    });
  });

  it("envía un cambio de estado y muestra el estado confirmado por el servidor", async () => {
    const user = userEvent.setup({ delay: null });
    await abrirConsulta();
    const fila = screen.getByText("RAD-001", { selector: "button" }).closest("tr");
    const selectorEstado = within(fila).getByRole("combobox", {
      name: "Estado de RAD-001",
    });
    await user.selectOptions(selectorEstado, "En trámite");

    await waitFor(() => expect(selectorEstado.value).toBe("En trámite"));
    expect(within(selectorEstado).queryByRole("option", { name: "Recibido" })).toBeNull();
    expect(solicitarApi).toHaveBeenCalledWith("/api/radicados/RAD-001/estado", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ estado: "En trámite", radicado_dependencia_id: null }),
    });
  });

  it.each(["En trámite", "Pendiente"])("no ofrece Recibido desde %s y conserva los estados intermedios", async (estado) => {
    const filas = crearRadicados();
    Object.assign(filas[0], { estado, destino_todas_dependencias: 1, radicado_dependencia_id: 50 });
    const base = solicitarApi.getMockImplementation();
    solicitarApi.mockImplementation(async (ruta, opciones) => ruta.startsWith("/api/radicados?")
      ? paginaRadicados(filas, ruta) : base(ruta, opciones));
    await abrirConsulta();
    const selector = screen.getByLabelText("Estado de RAD-001");
    expect(Array.from(selector.options).map(opcion => opcion.value)).toEqual(["En trámite", "Pendiente"]);
    expect(selector.value).toBe(estado);
    expect(screen.getByLabelText("Estado de RAD-002").value).toBe("Recibido");
    const siguiente = estado === "En trámite" ? "Pendiente" : "En trámite";
    await act(async () => fireEvent.change(selector, { target: { value: siguiente } }));
    expect(solicitarApi).toHaveBeenCalledWith("/api/radicados/RAD-001/estado", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ estado: siguiente, radicado_dependencia_id: 50 }),
    });
  });

  it("revierte el estado y muestra el error si el servidor rechaza el cambio", async () => {
    const alertar = simularAlerta();
    solicitarApi.mockImplementation(async (ruta, opciones = {}) => {
      if (ruta.startsWith("/api/radicados?") && !opciones.method) {
        return paginaRadicados(crearRadicados(), ruta);
      }
      if (ruta === "/api/dependencias") {
        return respuestaJson({ success: true, dependencias: [] });
      }
      if (ruta.startsWith("/api/radicados/") && opciones.method === "PUT") {
        throw new Error("No se pudo guardar el estado.");
      }
      throw new Error(`Ruta inesperada: ${ruta}`);
    });
    const user = userEvent.setup({ delay: null });
    await abrirConsulta();
    const fila = screen.getByText("RAD-001", { selector: "button" }).closest("tr");
    const selectorEstado = within(fila).getByRole("combobox", {
      name: "Estado de RAD-001",
    });

    await user.selectOptions(selectorEstado, "En trámite");

    await waitFor(() => expect(selectorEstado.value).toBe("Recibido"));
    expect(within(selectorEstado).getByRole("option", { name: "Recibido" })).toBeTruthy();
    expect(alertar).toHaveBeenCalledWith("No se pudo guardar el estado.");
  });

  it("deshabilita Enterado manualmente hasta abrir el documento informativo", async () => {
    const filas = crearRadicados();
    Object.assign(filas[0], { requiere_respuesta: 0, semaforo: { nivel: "sin_respuesta", texto: "No requiere respuesta" } });
    confirmarSesion.mockResolvedValue({ ...usuario, rol: "funcionario", dependencia_id: 3 });
    const base = solicitarApi.getMockImplementation();
    solicitarApi.mockImplementation(async (ruta, opciones = {}) => {
      if (ruta.startsWith("/api/radicados?")) return paginaRadicados(filas, ruta);
      return base(ruta, opciones);
    });
    await abrirConsulta();
    const fila = screen.getByText("RAD-001", { selector: "button" }).closest("tr");
    const selector = within(fila).getByLabelText("Estado de RAD-001");
    expect(Array.from(selector.options).map(o => o.value)).toEqual(["Recibido", "Enterado"]);
    expect(within(selector).getByRole("option", { name: "Enterado" }).disabled).toBe(true);
    expect(within(fila).queryByRole("button", { name: "Responder" })).toBeNull();
    expect(selector.disabled).toBe(false);
    expect(within(fila).queryByRole("button", { name: "Ver respuesta" })).toBeNull();
  });

  it.each(["funcionario", "ventanilla"])("limita los estados de un informativo para %s", async rol => {
    const filas = crearRadicados();
    Object.assign(filas[0], {
      requiere_respuesta: 0,
      estado: "Recibido",
      semaforo: { nivel: "sin_respuesta", texto: "No requiere respuesta" },
    });
    confirmarSesion.mockResolvedValue({ ...usuario, rol, dependencia_id: 3 });
    const base = solicitarApi.getMockImplementation();
    solicitarApi.mockImplementation(async (ruta, opciones) => ruta.startsWith("/api/radicados?")
      ? paginaRadicados(filas, ruta) : base(ruta, opciones));
    await abrirConsulta();
    const selector = screen.getByLabelText("Estado de RAD-001");
    expect(Array.from(selector.options).map(opcion => opcion.value)).toEqual(["Recibido", "Enterado"]);
    expect(within(selector).getByRole("option", { name: "Enterado" }).disabled).toBe(true);
    expect(selector.disabled).toBe(rol === "ventanilla");
  });

  it.each(["En trámite", "Pendiente"])("conserva el estado histórico %s de un informativo sin permitir seleccionarlo", async estadoHistorico => {
    const filas = crearRadicados();
    Object.assign(filas[0], { requiere_respuesta: 0, estado: estadoHistorico });
    confirmarSesion.mockResolvedValue({ ...usuario, rol: "funcionario", dependencia_id: 3 });
    const base = solicitarApi.getMockImplementation();
    solicitarApi.mockImplementation(async (ruta, opciones) => ruta.startsWith("/api/radicados?")
      ? paginaRadicados(filas, ruta) : base(ruta, opciones));
    await abrirConsulta();
    const selector = screen.getByLabelText("Estado de RAD-001");
    expect(Array.from(selector.options).map(opcion => opcion.value)).toEqual(["Enterado", estadoHistorico]);
    expect(within(selector).getByRole("option", { name: estadoHistorico }).disabled).toBe(true);
  });

  it("marca Enterado al abrir correctamente el primer PDF y actualiza la trazabilidad", async () => {
    const filas = crearRadicados();
    Object.assign(filas[0], {
      requiere_respuesta: 0,
      estado: "Recibido",
      semaforo: { nivel: "sin_respuesta", texto: "No requiere respuesta" },
    });
    confirmarSesion.mockResolvedValue({ ...usuario, rol: "funcionario", dependencia_id: 3 });
    const base = solicitarApi.getMockImplementation();
    let historial = [];
    solicitarApi.mockImplementation(async (ruta, opciones = {}) => {
      if (ruta.startsWith("/api/radicados?")) return paginaRadicados(filas, ruta);
      if (ruta.endsWith("/documentos")) return respuestaJson({ documentos: [
        { id: 1, nombre_archivo: "informativo.pdf", ruta_archivo: "informativo.pdf" },
      ] });
      if (ruta === "/uploads/informativo.pdf") return { blob: async () => new Blob(["PDF"]) };
      if (ruta.endsWith("/estado") && opciones.method === "PUT") {
        expect(JSON.parse(opciones.body)).toEqual({ estado: "Enterado", radicado_dependencia_id: null });
        Object.assign(filas[0], { estado: "Enterado", semaforo: { nivel: "completado", texto: "Enterado" } });
        historial = [{ id: 10, event_type: "estado_cambiado", actor_name: "Planeación", actor_role: "funcionario",
          dependencia_nombre: "Planeación", valor_anterior: "Recibido", valor_nuevo: "Enterado",
          ocurrido_en_utc: "2026-11-18 15:00:00.000000" }];
        return respuestaJson({ success: true, estado: "Enterado", fecha_enterado: "2026-11-18 10:00:00",
          semaforo: { nivel: "completado", texto: "Enterado" } });
      }
      if (ruta.includes("/historial?")) return respuestaJson({ success: true, historial, has_more: false });
      return base(ruta, opciones);
    });
    simularUrlsBlob("blob:informativo");
    await abrirConsulta();
    prepararDialogos();
    const fila = screen.getByText("RAD-001", { selector: "button" });
    fireEvent.click(fila);
    const modal = document.querySelector("#modal-detalle");
    await within(modal).findByText("Ver informativo.pdf");
    fireEvent.click(within(modal).getByText("Ver informativo.pdf"));
    const evento = await within(modal).findByRole("heading", { name: "Trámite informativo enterado" });
    expect(evento.closest("article").className).toContain("timeline-evento--informativo-finalizado");
    expect(within(modal).getByText("La dependencia destinataria abrió el documento y confirmó que quedó enterada.")).toBeTruthy();
    expect(within(modal).getByText("Dependencia que confirmó Enterado:")).toBeTruthy();
    expect(modal.textContent).toContain("Estado del radicado: Recibido → Enterado");
    await waitFor(() => expect(screen.getByText("RAD-001", { selector: "button" }).closest("tr").textContent).toContain("Enterado"));
    expect(solicitarApi.mock.calls.filter(([ruta, opciones]) => ruta.endsWith("/estado") && opciones?.method === "PUT")).toHaveLength(1);
    fireEvent.click(within(modal).getByText("Ver informativo.pdf"));
    await Promise.resolve();
    expect(solicitarApi.mock.calls.filter(([ruta, opciones]) => ruta.endsWith("/estado") && opciones?.method === "PUT")).toHaveLength(1);
  });

  it("no marca Enterado si falla la carga del PDF informativo", async () => {
    const filas = crearRadicados();
    Object.assign(filas[0], { requiere_respuesta: 0, estado: "Recibido" });
    confirmarSesion.mockResolvedValue({ ...usuario, rol: "funcionario", dependencia_id: 3 });
    const base = solicitarApi.getMockImplementation();
    solicitarApi.mockImplementation(async (ruta, opciones = {}) => {
      if (ruta.startsWith("/api/radicados?")) return paginaRadicados(filas, ruta);
      if (ruta.endsWith("/documentos")) return respuestaJson({ documentos: [
        { id: 1, nombre_archivo: "informativo.pdf", ruta_archivo: "informativo.pdf" },
      ] });
      if (ruta === "/uploads/informativo.pdf") throw new Error("PDF no disponible");
      return base(ruta, opciones);
    });
    await abrirConsulta();
    prepararDialogos();
    fireEvent.click(screen.getByText("RAD-001", { selector: "button" }));
    const modal = document.querySelector("#modal-detalle");
    await within(modal).findByText("Ver informativo.pdf");
    fireEvent.click(within(modal).getByText("Ver informativo.pdf"));
    await within(modal).findByText(/No se pudo abrir el documento/);
    expect(solicitarApi.mock.calls.some(([ruta, opciones]) => ruta.endsWith("/estado") && opciones?.method === "PUT")).toBe(false);
  });

  it("muestra la apertura del documento para la dependencia responsable sin marcar Enterado", async () => {
    const filas = crearRadicados();
    const global = {
      ...filas[0],
      destino_todas_dependencias: 1,
      requiere_respuesta: 1,
      dependencia_responsable_id: 8,
      radicado_dependencia_id: 808,
      seguimiento_dependencia_id: 8,
      seguimiento_dependencia_nombre: "Oficina de Planeación",
      estado: "Recibido",
    };
    confirmarSesion.mockResolvedValue({ ...usuario, rol: "funcionario", dependencia_id: 8 });
    const base = solicitarApi.getMockImplementation();
    let historial = [];
    solicitarApi.mockImplementation(async (ruta, opciones = {}) => {
      if (ruta.startsWith("/api/radicados?")) return paginaRadicados([global], ruta);
      if (ruta.endsWith("/documentos")) return respuestaJson({ documentos: [
        { id: 1, nombre_archivo: "global.pdf", ruta_archivo: "global.pdf" },
      ] });
      if (ruta === "/uploads/global.pdf") {
        historial = [{ id: 12, event_type: "documento_original_abierto",
          actor_name: "Ana Pérez", actor_role: "funcionario",
          dependencia_nombre: "Oficina de Planeación", radicado_dependencia_id: 808,
          ocurrido_en_utc: "2026-11-26 15:00:00.000000" }];
        return { blob: async () => new Blob(["PDF"]) };
      }
      if (ruta.includes("/historial?")) return respuestaJson({ success: true, historial, has_more: false });
      return base(ruta, opciones);
    });
    simularUrlsBlob("blob:global");
    render(<PaginaConsultaRadicados />);
    const fila = await screen.findByText("RAD-001", { selector: "button" });
    expect(within(fila.closest("tr")).getByRole("button", { name: "Responder" })).toBeTruthy();
    prepararDialogos();
    fireEvent.click(fila);
    const modal = document.querySelector("#modal-detalle");
    await within(modal).findByText("Ver global.pdf");
    fireEvent.click(within(modal).getByText("Ver global.pdf"));
    await within(modal).findByRole("heading", { name: "Documento original abierto" });
    expect(within(modal).getByText("La dependencia abrió correctamente el documento original.")).toBeTruthy();
    expect(solicitarApi.mock.calls.some(([ruta, opciones]) => ruta.endsWith("/estado") && opciones?.method === "PUT")).toBe(false);
    expect(within(fila.closest("tr")).getByLabelText("Estado de RAD-001").value).toBe("Recibido");
  });

  it("mantiene Respondido final y no ofrece cierre Enterado para una solicitud", async () => {
    const filas = crearRadicados();
    filas[1].estado = "Respondido";
    const base = solicitarApi.getMockImplementation();
    solicitarApi.mockImplementation(async (ruta, opciones) => ruta.startsWith("/api/radicados?")
      ? paginaRadicados(filas, ruta) : base(ruta, opciones));
    await abrirConsulta();
    const selector = screen.getByLabelText("Estado de RAD-001");
    expect(Array.from(selector.options).map(o => o.value)).toEqual(["Recibido", "En trámite", "Pendiente"]);
    expect(screen.getByLabelText("Estado de RAD-002: Respondido")).toBeTruthy();
  });

  it("bloquea el cierre manual de cada asignación global informativa", async () => {
    const filas = crearRadicados();
    const global = { ...filas[0], requiere_respuesta: 0, destino_todas_dependencias: 1 };
    confirmarSesion.mockResolvedValue({ ...usuario, rol: "funcionario", dependencia_id: 3 });
    const asignaciones = [
      { ...global, radicado_dependencia_id: 50, seguimiento_dependencia_nombre: "Planeación" },
      { ...global, radicado_dependencia_id: 51, seguimiento_dependencia_nombre: "Talento Humano" },
    ];
    const base = solicitarApi.getMockImplementation();
    solicitarApi.mockImplementation(async (ruta, opciones) => ruta.startsWith("/api/radicados?")
      ? paginaRadicados([...asignaciones, ...filas.slice(1)], ruta) : base(ruta, opciones));
    render(<PaginaConsultaRadicados />);
    const botones = await screen.findAllByText("RAD-001", { selector: "button" });
    const primera = botones[0].closest("tr");
    const segunda = botones[1].closest("tr");
    expect(within(primera).getByRole("option", { name: "Enterado" }).disabled).toBe(true);
    expect(within(segunda).getByRole("combobox").value).toBe("Recibido");
    expect(solicitarApi.mock.calls.some(([ruta, opciones]) =>
      ruta.endsWith("/estado") && opciones?.method === "PUT")).toBe(false);
  });
});
