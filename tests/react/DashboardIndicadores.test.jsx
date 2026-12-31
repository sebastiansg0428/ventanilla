import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { PaginaDashboardIndicadores } from "../../src/paginas/DashboardIndicadores.jsx";
import { confirmarSesion, solicitarApi } from "../../src/servicios/api.js";

vi.mock("../../src/servicios/api.js", () => ({
  confirmarSesion: vi.fn(),
  limpiarSesion: vi.fn(),
  solicitarApi: vi.fn(),
}));

afterEach(() => {
  vi.useRealTimers();
  vi.clearAllMocks();
});

const enlaceDe = (etiqueta) =>
  within(screen.getByText(etiqueta).closest("article")).getByRole("link", {
    name: "Ver radicados",
  });
const rutasPedidas = (inicio) =>
  solicitarApi.mock.calls.map(([ruta]) => ruta).filter((ruta) => ruta.startsWith(inicio));

const indicadores = {
  total: 12,
  pendientes: 5,
  respondidos: 3,
  entregados: 2,
  por_vencer: 1,
  vencidos: 1,
  traslados_pendientes: 2,
  respuestas_externas: 4,
};

function respuestaDashboard() {
  return {
    ok: true,
    json: async () => ({
      success: true,
      filtros: { desde: "2026-12-01", hasta: "2026-12-10" },
      indicadores,
      distribuciones: {
        estados: [{ etiqueta: "Pendiente", valor: 5 }],
        comunicaciones: [{ etiqueta: "Externa", valor: 7 }],
        dependencias: [{ etiqueta: "Oficina de Planeación", valor: 12 }],
      },
    }),
  };
}

beforeEach(() => {
  window.history.replaceState(
    {},
    "",
    "/dashboard.html?desde=2026-12-01&hasta=2026-12-10",
  );
  confirmarSesion.mockResolvedValue({
    id: 1,
    nombre: "Administrador",
    rol: "administrador",
    dependencia_id: null,
  });
  solicitarApi.mockResolvedValue(respuestaDashboard());
});

it("muestra indicadores y distribuciones para Administrador", async () => {
  render(<PaginaDashboardIndicadores />);

  expect(await screen.findByRole("heading", { name: "Dashboard de indicadores" })).toBeTruthy();
  await screen.findByText("Radicados recibidos");
  expect(screen.getByText("Radicados recibidos").closest("article").textContent).toContain("12");
  expect(screen.getByText("Vencidos").closest("article").textContent).toContain("1");
  expect(screen.getByRole("heading", { name: "Por dependencia destino" })).toBeTruthy();
  expect(screen.getByText("Oficina de Planeación")).toBeTruthy();
  expect(screen.getAllByRole("link", { name: "Ver radicados" })).toHaveLength(8);
  expect(enlaceDe("Radicados recibidos").getAttribute("href"))
    .toBe("consultar.html?desde=2026-12-01&hasta=2026-12-10&indicador=total#resultados-radicados");
  expect(enlaceDe("Pendientes").getAttribute("href"))
    .toBe("consultar.html?desde=2026-12-01&hasta=2026-12-10&indicador=pendientes#resultados-radicados");
  expect(solicitarApi).toHaveBeenCalledWith(
    "/api/dashboard/indicadores?desde=2026-12-01&hasta=2026-12-10",
    { cache: "no-store" },
  );
});

it("aplica un periodo nuevo y valida fechas invertidas", async () => {
  render(<PaginaDashboardIndicadores />);
  await screen.findByRole("heading", { name: "Dashboard de indicadores" });
  await screen.findByText("Radicados recibidos");
  const desde = screen.getByLabelText("Desde");
  const hasta = screen.getByLabelText("Hasta");
  fireEvent.change(desde, { target: { value: "2026-12-20" } });
  fireEvent.change(hasta, { target: { value: "2026-12-10" } });
  fireEvent.submit(screen.getByRole("button", { name: "Actualizar indicadores" }).closest("form"));
  expect(screen.getByRole("alert").textContent).toContain("fecha inicial");

  fireEvent.change(desde, { target: { value: "2026-12-01" } });
  fireEvent.submit(screen.getByRole("button", { name: "Actualizar indicadores" }).closest("form"));
  await waitFor(() =>
    expect(solicitarApi).toHaveBeenCalledWith(
      "/api/dashboard/indicadores?desde=2026-12-01&hasta=2026-12-10",
      { cache: "no-store" },
    ),
  );
});

it("conserva el periodo personalizado en la URL y en los enlaces", async () => {
  render(<PaginaDashboardIndicadores />);
  await screen.findByText("Radicados recibidos");

  fireEvent.change(screen.getByLabelText("Desde"), {
    target: { value: "2026-12-05" },
  });
  fireEvent.change(screen.getByLabelText("Hasta"), {
    target: { value: "2026-12-08" },
  });
  fireEvent.submit(
    screen.getByRole("button", { name: "Actualizar indicadores" }).closest("form"),
  );

  await waitFor(() =>
    expect(solicitarApi).toHaveBeenCalledWith(
      "/api/dashboard/indicadores?desde=2026-12-05&hasta=2026-12-08",
      { cache: "no-store" },
    ),
  );
  expect(window.location.search).toBe(
    "?desde=2026-12-05&hasta=2026-12-08",
  );
  expect(enlaceDe("Radicados recibidos").getAttribute("href"))
    .toBe("consultar.html?desde=2026-12-05&hasta=2026-12-08&indicador=total#resultados-radicados");
});

it("inicia con el último periodo válido guardado en la URL", async () => {
  window.history.replaceState(
    {},
    "",
    "/dashboard.html?desde=2026-12-05&hasta=2026-12-08",
  );
  render(<PaginaDashboardIndicadores />);

  expect(await screen.findByText("Radicados recibidos")).toBeTruthy();
  expect(screen.getByLabelText("Desde").value).toBe("2026-12-05");
  expect(screen.getByLabelText("Hasta").value).toBe("2026-12-08");
  expect(solicitarApi).toHaveBeenCalledWith(
    "/api/dashboard/indicadores?desde=2026-12-05&hasta=2026-12-08",
    { cache: "no-store" },
  );
});

it("identifica los campos de fecha del dashboard", async () => {
  render(<PaginaDashboardIndicadores />);
  await screen.findByText("Radicados recibidos");

  expect(screen.getByLabelText("Desde").getAttribute("id")).toBe("dashboard-desde");
  expect(screen.getByLabelText("Desde").getAttribute("name")).toBe("desde");
  expect(screen.getByLabelText("Hasta").getAttribute("id")).toBe("dashboard-hasta");
  expect(screen.getByLabelText("Hasta").getAttribute("name")).toBe("hasta");
});

it("identifica los filtros avanzados del informe Excel", async () => {
  render(<PaginaDashboardIndicadores />);
  await screen.findByText("Radicados recibidos");

  const campos = [
    ["Estado", "dashboard-estado", "estado"],
    ["Dependencia", "dashboard-dependencia", "dependencia_id"],
    ["Tipo de comunicación", "dashboard-tipo-comunicacion", "tipo_comunicacion"],
    ["Usuario o actor", "dashboard-actor", "actor_id"],
    ["Evento de auditoría", "dashboard-evento", "evento"],
  ];

  campos.forEach(([etiqueta, id, nombre]) => {
    const campo = screen.getByLabelText(etiqueta);
    expect(campo.getAttribute("id")).toBe(id);
    expect(campo.getAttribute("name")).toBe(nombre);
  });
});

it("descarga el informe Excel con el periodo aplicado", async () => {
  const respuestaExcel = {
    ok: true,
    headers: new Headers({
      "content-type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    }),
    blob: async () => new Blob(["excel"]),
  };
  solicitarApi.mockImplementation((ruta) => (
    ruta.startsWith("/api/dashboard/exportar.xlsx")
      ? Promise.resolve(respuestaExcel)
      : Promise.resolve(respuestaDashboard())
  ));
  globalThis.URL.createObjectURL = vi.fn(() => "blob:informe");
  globalThis.URL.revokeObjectURL = vi.fn();

  render(<PaginaDashboardIndicadores />);
  await screen.findByText("Radicados recibidos");
  fireEvent.change(screen.getByLabelText("Estado"), {
    target: { value: "pendientes" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Descargar informe Excel" }));

  await waitFor(() =>
    expect(solicitarApi).toHaveBeenCalledWith(
      "/api/dashboard/exportar.xlsx?desde=2026-12-01&hasta=2026-12-10&estado=pendientes",
      { cache: "no-store" },
    ),
  );
});

it("restringe la vista aunque se intente abrir con Ventanilla", async () => {
  confirmarSesion.mockResolvedValueOnce({
    id: 2,
    nombre: "Ventanilla",
    rol: "ventanilla",
    dependencia_id: null,
  });
  render(<PaginaDashboardIndicadores />);

  expect(await screen.findByRole("heading", { name: "Acceso restringido" })).toBeTruthy();
  expect(solicitarApi).not.toHaveBeenCalled();
});

function responderPorRuta({ indicadores: respuestaIndicadores = respuestaDashboard } = {}) {
  solicitarApi.mockImplementation(async (ruta) => {
    if (ruta === "/api/dashboard/opciones-exportacion") {
      return {
        ok: true,
        json: async () => ({
          success: true,
          dependencias: [
            { id: 3, nombre: "Talento Humano", activo: 1 },
            { id: 8, nombre: "Oficina Jurídica", activo: 1 },
          ],
          usuarios: [],
        }),
      };
    }
    if (ruta.startsWith("/api/dashboard/exportar.xlsx")) {
      return { ok: true, blob: async () => new Blob(["excel"]) };
    }
    return respuestaIndicadores();
  });
}

function respuestaCon(cambios, distribuciones) {
  return {
    ok: true,
    json: async () => {
      const datos = await respuestaDashboard().json();
      return {
        ...datos,
        indicadores: { ...datos.indicadores, ...cambios },
        distribuciones: { ...datos.distribuciones, ...distribuciones },
      };
    },
  };
}

it("FE-107: muestra primero la atención requerida y después el avance", async () => {
  render(<PaginaDashboardIndicadores />);
  await screen.findByText("Radicados recibidos");
  const orden = [...document.querySelectorAll("article > span")].map((e) => e.textContent);
  expect(orden).toEqual([
    "Vencidos",
    "Por vencer",
    "Traslados pendientes",
    "Radicados recibidos",
    "Pendientes",
    "Respondidos",
    "Entregados",
    "Otros estados",
    "Respuestas externas",
  ]);
  expect(enlaceDe("Vencidos").getAttribute("aria-describedby")).toBe(
    screen.getByText("Vencidos").id,
  );
  expect(screen.getByText(/Solo se cuentan radicados recibidos en este periodo/)).toBeTruthy();
});

it("FE-107: la barra de avance suma el total, con los demás estados aparte", async () => {
  render(<PaginaDashboardIndicadores />);
  await screen.findByText("Radicados recibidos");
  expect(screen.getByRole("img", { name: /^Pendientes/ }).getAttribute("aria-label")).toBe(
    "Pendientes: 5 (42 %), Respondidos: 3 (25 %), Entregados: 2 (17 %), Otros estados: 2 (17 %)",
  );
  expect(screen.getByText("Otros estados").closest("article").textContent).toContain("2");
});

it("FE-107: un periodo sin radicados orienta y no dibuja la barra", async () => {
  const ceros = Object.fromEntries(Object.keys(indicadores).map((clave) => [clave, 0]));
  responderPorRuta({
    indicadores: () =>
      respuestaCon(ceros, { estados: [], comunicaciones: [], dependencias: [] }),
  });
  render(<PaginaDashboardIndicadores />);
  expect(await screen.findByText(/No se recibieron radicados con estos filtros/)).toBeTruthy();
  expect(screen.queryByRole("img", { name: /Pendientes/ })).toBeNull();
  expect(screen.queryByText("Otros estados")).toBeNull();
  expect(screen.getAllByText("No hay datos para el periodo seleccionado.")).toHaveLength(3);
});

it("FE-107: dependencia y tipo filtran indicadores, URL, enlaces y Excel", async () => {
  responderPorRuta();
  globalThis.URL.createObjectURL = vi.fn(() => "blob:informe");
  globalThis.URL.revokeObjectURL = vi.fn();
  render(<PaginaDashboardIndicadores />);
  await screen.findByText("Radicados recibidos");
  await screen.findByRole("option", { name: "Oficina Jurídica" });

  expect(screen.queryByText(/enviados a todas las dependencias/)).toBeNull();
  // Se aplican al elegirlos, sin pulsar «Actualizar indicadores».
  fireEvent.change(screen.getByLabelText("Dependencia"), { target: { value: "8" } });
  fireEvent.change(screen.getByLabelText("Tipo de comunicación"), {
    target: { value: "externa" },
  });
  const filtros = "desde=2026-12-01&hasta=2026-12-10&dependencia_id=8&tipo_comunicacion=externa";
  await waitFor(() =>
    expect(rutasPedidas("/api/dashboard/indicadores").at(-1)).toBe(
      `/api/dashboard/indicadores?${filtros}`,
    ),
  );
  await screen.findByRole("button", { name: "Actualizar indicadores" });
  expect(screen.queryByText(/sin aplicar/)).toBeNull();
  expect(screen.getByText(/enviados a todas las dependencias/)).toBeTruthy();
  expect(window.location.search).toBe(`?${filtros}`);
  expect(screen.getByText(/Oficina Jurídica · Comunicación externa/)).toBeTruthy();
  expect(enlaceDe("Vencidos").getAttribute("href")).toBe(
    "consultar.html?desde=2026-12-01&hasta=2026-12-10&indicador=vencidos&dependencia_id=8&tipo_comunicacion=externa#resultados-radicados",
  );

  fireEvent.click(screen.getByRole("button", { name: "Descargar informe Excel" }));
  await waitFor(() =>
    expect(rutasPedidas("/api/dashboard/exportar.xlsx")).toEqual([
      `/api/dashboard/exportar.xlsx?${filtros}`,
    ]),
  );
});

it("FE-107: elegir dependencia no aplica ni borra una fecha a medio editar", async () => {
  responderPorRuta();
  render(<PaginaDashboardIndicadores />);
  await screen.findByText("Radicados recibidos");
  await screen.findByRole("option", { name: "Oficina Jurídica" });
  fireEvent.change(screen.getByLabelText("Desde"), { target: { value: "2026-12-05" } });
  expect(screen.getByText(/Hay fechas sin aplicar/)).toBeTruthy();
  fireEvent.change(screen.getByLabelText("Dependencia"), { target: { value: "8" } });
  await waitFor(() =>
    expect(rutasPedidas("/api/dashboard/indicadores").at(-1)).toBe(
      "/api/dashboard/indicadores?desde=2026-12-01&hasta=2026-12-10&dependencia_id=8",
    ),
  );
  expect(screen.getByLabelText("Desde").value).toBe("2026-12-05");
  expect(screen.getByText(/Hay fechas sin aplicar/)).toBeTruthy();
});

it("FE-107: el Excel usa los filtros aplicados, no los pendientes", async () => {
  responderPorRuta();
  globalThis.URL.createObjectURL = vi.fn(() => "blob:informe");
  globalThis.URL.revokeObjectURL = vi.fn();
  render(<PaginaDashboardIndicadores />);
  await screen.findByText("Radicados recibidos");
  fireEvent.change(screen.getByLabelText("Desde"), { target: { value: "2026-12-05" } });
  fireEvent.change(screen.getByLabelText("Evento de auditoría"), {
    target: { value: "traslado_aprobado" },
  });
  expect(screen.getByText("Filtrar el informe (1 activo)")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Descargar informe Excel" }));
  await waitFor(() =>
    expect(rutasPedidas("/api/dashboard/exportar.xlsx")).toEqual([
      "/api/dashboard/exportar.xlsx?desde=2026-12-01&hasta=2026-12-10&evento=traslado_aprobado",
    ]),
  );
});

it("FE-107: los periodos rápidos se aplican al pulsarlos, también en enero", async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2027-01-15T15:00:00Z"));
  responderPorRuta();
  render(<PaginaDashboardIndicadores />);
  await screen.findByText("Radicados recibidos");
  for (const [nombre, periodo] of [
    ["Mes anterior", "desde=2026-12-01&hasta=2026-12-31"],
    ["Este mes", "desde=2027-01-01&hasta=2027-01-15"],
  ]) {
    fireEvent.click(screen.getByRole("button", { name: nombre }));
    await waitFor(() =>
      expect(rutasPedidas("/api/dashboard/indicadores").at(-1)).toBe(
        `/api/dashboard/indicadores?${periodo}`,
      ),
    );
    expect(screen.getByRole("button", { name: nombre }).getAttribute("aria-pressed")).toBe("true");
    expect(screen.getAllByRole("button", { pressed: true })).toHaveLength(1);
  }
});

it("FE-107: ante un error permite reintentar con los mismos filtros", async () => {
  let falla = true;
  responderPorRuta({
    indicadores: () => {
      if (falla) throw new Error("No se pudieron consultar los indicadores.");
      return respuestaDashboard();
    },
  });
  render(<PaginaDashboardIndicadores />);
  expect(await screen.findByText("No se pudieron consultar los indicadores.")).toBeTruthy();
  expect(screen.queryByText("Radicados recibidos")).toBeNull();
  falla = false;
  fireEvent.click(screen.getByRole("button", { name: "Reintentar" }));
  expect(await screen.findByText("Radicados recibidos")).toBeTruthy();
  expect(screen.queryByRole("button", { name: "Reintentar" })).toBeNull();
  const rutas = rutasPedidas("/api/dashboard/indicadores");
  expect(rutas).toHaveLength(2);
  expect(rutas[1]).toBe(rutas[0]);
});

it("FE-107: muestra 8 dependencias y despliega el resto", async () => {
  const dependencias = Array.from({ length: 11 }, (_, i) => ({
    etiqueta: `Dependencia sintética ${i + 1}`,
    valor: 20 - i,
  }));
  responderPorRuta({ indicadores: () => respuestaCon({}, { dependencias }) });
  render(<PaginaDashboardIndicadores />);
  await screen.findByText("Dependencia sintética 8");
  expect(screen.queryByText("Dependencia sintética 9")).toBeNull();
  const boton = screen.getByRole("button", { name: "Ver las 11" });
  expect(boton.getAttribute("aria-expanded")).toBe("false");
  fireEvent.click(boton);
  expect(screen.getByText("Dependencia sintética 11")).toBeTruthy();
  expect(screen.getByRole("button", { name: "Ver solo 8" }).getAttribute("aria-expanded")).toBe("true");
});

it("FE-107: los eventos de auditoría se leen en español y sin repetirse", async () => {
  render(<PaginaDashboardIndicadores />);
  await screen.findByText("Radicados recibidos");
  const opciones = [...screen.getByLabelText("Evento de auditoría").options];
  const textos = opciones.map((opcion) => opcion.textContent);
  expect(opciones).toHaveLength(24);
  expect(new Set(textos).size).toBe(24);
  expect(textos.some((texto) => texto.includes("_"))).toBe(false);
  expect(opciones.map((opcion) => opcion.value)).toContain("dependencia_responsable_corregida");
  expect(textos).toContain("Comprobante con PIN consultado");
});

it("FE-107: descarta filtros inválidos de la URL", async () => {
  window.history.replaceState(
    {},
    "",
    "/dashboard.html?desde=2026-12-01&hasta=2026-12-10&dependencia_id=abc&tipo_comunicacion=otro",
  );
  render(<PaginaDashboardIndicadores />);
  await screen.findByText("Radicados recibidos");
  expect(rutasPedidas("/api/dashboard/indicadores")).toEqual([
    "/api/dashboard/indicadores?desde=2026-12-01&hasta=2026-12-10",
  ]);
});
