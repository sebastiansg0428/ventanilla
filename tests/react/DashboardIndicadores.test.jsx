import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { PaginaDashboardIndicadores } from "../../src/paginas/DashboardIndicadores.jsx";
import { confirmarSesion, solicitarApi } from "../../src/servicios/api.js";

vi.mock("../../src/servicios/api.js", () => ({
  confirmarSesion: vi.fn(),
  limpiarSesion: vi.fn(),
  solicitarApi: vi.fn(),
}));

afterEach(() => vi.clearAllMocks());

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
  const enlacesRadicados = screen.getAllByRole("link", { name: "Ver radicados" });
  expect(enlacesRadicados).toHaveLength(8);
  expect(enlacesRadicados[0].getAttribute("href"))
    .toBe("consultar.html?desde=2026-12-01&hasta=2026-12-10&indicador=total#resultados-radicados");
  expect(enlacesRadicados[1].getAttribute("href"))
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
  expect(screen.getAllByRole("link", { name: "Ver radicados" })[0].getAttribute("href"))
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
