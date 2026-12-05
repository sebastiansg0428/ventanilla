import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { PaginaGestionCatalogos } from "../../src/paginas/GestionCatalogos.jsx";
import { confirmarSesion, solicitarApi } from "../../src/servicios/api.js";

vi.mock("../../src/servicios/api.js", () => ({
  confirmarSesion: vi.fn(),
  limpiarSesion: vi.fn(),
  solicitarApi: vi.fn(),
}));

const administrador = {
  id: 1,
  nombre: "Admin",
  rol: "administrador",
  dependencia_id: null,
};
const funcionario = {
  id: 2,
  nombre: "Funcionario",
  rol: "funcionario",
  dependencia_id: 3,
};
const dependencia = { id: 3, nombre: "Planeación", activo: 1 };
const tipoTramite = {
  id: 10,
  codigo: "peticion_general",
  nombre: "Petición general",
  categoria_general: "peticion_general",
  termino_legal_id: 22,
  dias: 15,
  tipo_dias: "habiles",
  activo: 1,
};

const metodosDialogo = ["showModal", "close"].map((nombre) => [
  nombre,
  Object.getOwnPropertyDescriptor(HTMLDialogElement.prototype, nombre),
]);

beforeAll(() => {
  Object.defineProperty(HTMLDialogElement.prototype, "showModal", {
    configurable: true,
    value() {
      this.setAttribute("open", "");
    },
  });
  Object.defineProperty(HTMLDialogElement.prototype, "close", {
    configurable: true,
    value() {
      this.removeAttribute("open");
    },
  });
});

afterAll(() => {
  for (const [nombre, descriptor] of metodosDialogo) {
    if (descriptor) {
      Object.defineProperty(HTMLDialogElement.prototype, nombre, descriptor);
    } else {
      delete HTMLDialogElement.prototype[nombre];
    }
  }
});

function respuestaJson(resultado) {
  return { json: async () => resultado };
}

async function pegarTexto(user, control, texto) {
  await user.click(control);
  await user.paste(texto);
}

function prepararApi() {
  let dependencias = [{ ...dependencia }];
  solicitarApi.mockImplementation(async (ruta, opciones = {}) => {
    if (
      (ruta.startsWith("/api/dependencias?") ||
        ruta === "/api/dependencias") &&
      !opciones.method
    ) {
      return respuestaJson({ success: true, dependencias });
    }
    if (ruta === "/api/dependencias/3" && !opciones.method) {
      return respuestaJson({ success: true, dependencia });
    }
    if (ruta === "/api/dependencias/3" && opciones.method === "PUT") {
      return { status: 204, json: async () => {
        throw new Error("204 No Content has no JSON body");
      } };
    }
    if (
      (ruta.startsWith("/api/tipos-tramite?") ||
        ruta === "/api/tipos-tramite") &&
      !opciones.method
    ) {
      return respuestaJson({ success: true, tipos_tramite: [tipoTramite] });
    }
    if (ruta === "/api/dependencias" && opciones.method === "POST") {
      return respuestaJson({ success: true, message: "Dependencia creada." });
    }
    if (ruta === "/api/tipos-tramite" && opciones.method === "POST") {
      return respuestaJson({ success: true, message: "Trámite creado." });
    }
    if (ruta === "/api/tipos-tramite/10" && !opciones.method) {
      return respuestaJson({ success: true, tipo_tramite: tipoTramite });
    }
    if (ruta === "/api/tipos-tramite/10" && opciones.method === "PUT") {
      return respuestaJson({ success: true, message: "Trámite actualizado." });
    }
    if (ruta === "/api/dependencias/3/estado" && opciones.method === "PATCH") {
      dependencias = [
        { ...dependencia, activo: JSON.parse(opciones.body).activo },
      ];
      return respuestaJson({ success: true, message: "Estado actualizado." });
    }
    if (ruta === "/api/terminos-legales?tipo_tramite_id=10") {
      return respuestaJson({
        success: true,
        terminos_legales: [{ id: 22, dias: 15, tipo_dias: "habiles" }],
      });
    }
    if (ruta === "/api/terminos-legales" && opciones.method === "POST") {
      return respuestaJson({ success: true, message: "Término registrado." });
    }
    throw new Error(`Ruta inesperada: ${ruta} ${opciones.method || "GET"}`);
  });
}

describe("gestión de catálogos React", () => {
  let scrollIntoViewMock;
  const scrollIntoViewOriginal = HTMLElement.prototype.scrollIntoView;

  beforeEach(() => {
    vi.restoreAllMocks();
    vi.clearAllMocks();
    scrollIntoViewMock = vi.fn();
    Object.defineProperty(HTMLElement.prototype, "scrollIntoView", {
      configurable: true,
      value: scrollIntoViewMock,
    });
    confirmarSesion.mockResolvedValue(administrador);
    prepararApi();
  });

  afterEach(() => {
    if (scrollIntoViewOriginal) {
      Object.defineProperty(HTMLElement.prototype, "scrollIntoView", {
        configurable: true,
        value: scrollIntoViewOriginal,
      });
    } else {
      delete HTMLElement.prototype.scrollIntoView;
    }
  });

  it("etiqueta las tarjetas de dependencias, trámites e historial sin duplicar acciones", async () => {
    render(<PaginaGestionCatalogos />);
    const etiquetas = (fila) => Array.from(fila.querySelectorAll(".tarjeta-etiqueta"), (nodo) => nodo.textContent);
    const dependenciaFila = (await screen.findByRole("cell", { name: "Planeación" })).closest("tr");
    expect(screen.getByRole("main").id).toBe("contenido-principal");
    expect(etiquetas(dependenciaFila)).toEqual(["Nombre", "Estado", "Acciones"]);
    expect(within(dependenciaFila).getAllByRole("button", { name: "Editar" })).toHaveLength(1);
    fireEvent.click(screen.getByRole("tab", { name: "Tipos de trámite" }));
    const tramiteFila = screen.getByRole("cell", { name: "Petición general" }).closest("tr");
    expect(etiquetas(tramiteFila)).toEqual(["Nombre", "Código", "Categoría", "Término vigente", "Estado", "Acciones"]);
    expect(within(tramiteFila).getAllByRole("button", { name: "Editar" })).toHaveLength(1);
    expect(
      Array.from(
        tramiteFila.querySelectorAll(
          ".catalog-code-badge, .catalog-category-badge, .catalog-term-badge, .catalog-status",
        ),
        (nodo) => nodo.classList.contains("tabla-etiqueta-consulta"),
      ),
    ).toEqual([true, true, true, true]);
    fireEvent.click(within(tramiteFila).getByRole("button", { name: "Actualizar plazo" }));
    const historial = await screen.findByRole("table", { name: "Términos legales" });
    const panelTermino = screen.getByRole("region", { name: "Historial de términos legales" })
      .closest(".catalog-term-panel");
    const tituloTermino = within(panelTermino).getByRole("heading", {
      name: "Actualizar plazo: Petición general",
    });
    expect(panelTermino).toBeTruthy();
    await waitFor(() => expect(document.activeElement).toBe(tituloTermino));
    expect(scrollIntoViewMock).toHaveBeenCalledWith({
      behavior: "smooth",
      block: "start",
      inline: "nearest",
    });
    expect(scrollIntoViewMock.mock.instances[0]).toBe(panelTermino);
    const filaTermino = within(historial).getAllByRole("row")[1];
    expect(etiquetas(filaTermino)).toEqual(["Días", "Tipo", "Fundamento legal", "Vigente desde", "Vigente hasta"]);
    expect(within(historial).getAllByRole("columnheader")).toHaveLength(5);
    expect(screen.getByRole("region", { name: "Historial de términos legales" }).tabIndex).toBe(0);
  });

  it("muestra el resumen y filtra localmente por nombre, código o categoría", async () => {
    const user = userEvent.setup({ delay: null });
    const dependencias = [
      { ...dependencia },
      { id: 4, nombre: "Control Disciplinario", activo: 0 },
    ];
    const tramites = [
      { ...tipoTramite },
      {
        id: 11,
        codigo: "licencia_urbanistica",
        nombre: "Licencia urbanística",
        categoria_general: "consulta",
        termino_legal_id: null,
        activo: 1,
      },
    ];
    solicitarApi.mockImplementation(async (ruta) => {
      if (ruta.startsWith("/api/dependencias")) {
        return respuestaJson({ success: true, dependencias });
      }
      if (ruta.startsWith("/api/tipos-tramite")) {
        return respuestaJson({ success: true, tipos_tramite: tramites });
      }
      throw new Error(`Ruta inesperada: ${ruta}`);
    });

    render(<PaginaGestionCatalogos />);
    await screen.findByText("Control Disciplinario");
    expect(
      Array.from(document.querySelectorAll(".catalog-summary-card strong"),
        (nodo) => nodo.textContent),
    ).toEqual(["2", "1", "1"]);
    const buscador = screen.getByRole("searchbox", { name: "Buscar Dependencia" });
    expect(buscador).toBeTruthy();
    expect(buscador.getAttribute("id")).toBe("catalogo-busqueda");
    expect(buscador.getAttribute("name")).toBe("busqueda_catalogo");
    const filtroInactivos = screen.getByRole("checkbox", { name: "Mostrar inactivos" });
    expect(filtroInactivos.getAttribute("id")).toBe("catalogo-incluir-inactivos");
    expect(filtroInactivos.getAttribute("name")).toBe("incluir_inactivos");

    await user.type(
      screen.getByRole("searchbox", { name: "Buscar Dependencia" }),
      "disciplinario",
    );
    expect(screen.getByRole("cell", { name: "Control Disciplinario" })).toBeTruthy();
    expect(screen.queryByRole("cell", { name: "Planeación" })).toBeNull();
    expect(screen.getByText("1 resultado para tu búsqueda.")).toBeTruthy();

    const solicitudesAntesDeConfirmarBusqueda = solicitarApi.mock.calls.length;
    fireEvent.keyDown(buscador, { key: "Enter", code: "Enter" });
    expect(scrollIntoViewMock).toHaveBeenCalledWith({
      behavior: "smooth",
      block: "start",
      inline: "nearest",
    });
    expect(scrollIntoViewMock.mock.instances.at(-1)).toBe(
      screen.getByRole("region", { name: "Listado del catálogo" }).closest(".catalog-list-panel"),
    );
    expect(solicitarApi.mock.calls.length).toBe(solicitudesAntesDeConfirmarBusqueda);

    await user.click(screen.getByRole("tab", { name: "Tipos de trámite" }));
    expect(screen.getByRole("searchbox", { name: "Buscar tramites" }).placeholder)
      .toBe("Buscar por nombre, código o categoría");
    await user.type(
      screen.getByRole("searchbox", { name: "Buscar tramites" }),
      "consulta",
    );
    expect(screen.getByRole("cell", { name: "Licencia urbanística" })).toBeTruthy();
    expect(screen.getByText("1 resultado para tu búsqueda.")).toBeTruthy();
  });

  it("comunica un catálogo vacío y conserva el estado de error de carga", async () => {
    solicitarApi.mockImplementation(async (ruta) => {
      if (ruta.startsWith("/api/dependencias")) {
        return respuestaJson({ success: true, dependencias: [] });
      }
      if (ruta.startsWith("/api/tipos-tramite")) {
        return respuestaJson({ success: true, tipos_tramite: [] });
      }
      throw new Error(`Ruta inesperada: ${ruta}`);
    });
    const { unmount } = render(<PaginaGestionCatalogos />);
    expect(await screen.findByText("No hay registros para mostrar.")).toBeTruthy();
    unmount();

    solicitarApi.mockRejectedValue(new Error("No fue posible cargar los catálogos."));
    render(<PaginaGestionCatalogos />);
    expect(await screen.findByText("No fue posible cargar los catálogos.")).toBeTruthy();
  });

  it("carga los catálogos incluyendo inactivos y crea una dependencia", async () => {
    const user = userEvent.setup({ delay: null });
    render(<PaginaGestionCatalogos />);
    await screen.findByText("Planeación");
    expect(screen.queryByRole("heading", { level: 2, name: "Nueva dependencia" })).toBeNull();
    await user.click(screen.getByRole("button", { name: /Nueva dependencia/ }));
    expect(screen.getByRole("heading", { level: 2, name: "Nueva dependencia" })).toBeTruthy();
    expect(screen.getByText("Nuevo registro")).toBeTruthy();
    expect(screen.getByText("Administra las dependencias disponibles para recibir y tramitar documentos.")).toBeTruthy();

    expect(solicitarApi).toHaveBeenCalledWith(
      "/api/dependencias?incluir_inactivos=1",
    );
    expect(solicitarApi).toHaveBeenCalledWith(
      "/api/tipos-tramite?incluir_inactivos=1",
    );

    await pegarTexto(user,
      screen.getByLabelText("Nombre de la dependencia *"),
      "Secretaría General",
    );
    await user.click(screen.getByRole("button", { name: "Crear" }));

    await waitFor(() => {
      expect(solicitarApi).toHaveBeenCalledWith(
        "/api/dependencias",
        expect.objectContaining({
          method: "POST",
          body: JSON.stringify({ nombre: "Secretaría General" }),
        }),
      );
    });
    expect(await screen.findByText("Dependencia creada.")).toBeTruthy();
  });

  it("crea un tipo de trámite con su término legal inicial", async () => {
    const user = userEvent.setup({ delay: null });
    render(<PaginaGestionCatalogos />);
    await screen.findByText("Planeación");
    await user.click(screen.getByRole("tab", { name: "Tipos de trámite" }));
    await user.click(screen.getByRole("button", { name: /Nuevo tipo de trámite/ }));

    expect(screen.getByRole("heading", { level: 2, name: "Nuevo tipo de trámite" })).toBeTruthy();
    expect(screen.getByText("Datos básicos")).toBeTruthy();
    expect(screen.getByText("Clasificación y respuesta")).toBeTruthy();
    expect(screen.getByText("Plazo legal inicial")).toBeTruthy();
    expect(
      screen.getByText("Si la dejas vacía, el plazo aplicará desde hoy."),
    ).toBeTruthy();

    await pegarTexto(user, screen.getByLabelText("Nombre *"), "Petición consulta");
    expect(screen.queryByLabelText("Código técnico *")).toBeNull();
    await user.selectOptions(
      screen.getByLabelText("Categoría general *"),
      "consulta",
    );
    await user.type(
      screen.getByLabelText("Cantidad de días para responder *"),
      "15",
    );
    await user.selectOptions(
      screen.getByLabelText("Cómo contar los días *"),
      "calendario",
    );
    await pegarTexto(user,
      screen.getByLabelText("Norma que establece el plazo *"),
      "Ley aplicable",
    );
    await user.type(
      screen.getByLabelText("Fecha desde la que aplica (opcional)"),
      "2026-01-01",
    );
    await user.click(screen.getByRole("button", { name: "Crear" }));

    await waitFor(() => {
      expect(solicitarApi).toHaveBeenCalledWith(
        "/api/tipos-tramite",
        expect.objectContaining({
          method: "POST",
          body: JSON.stringify({
            codigo: "peticion_consulta",
            nombre: "Petición consulta",
            categoria_general: "consulta",
            requiere_respuesta: true,
            dias: 15,
            tipo_dias: "calendario",
            fundamento_legal: "Ley aplicable",
            vigente_desde: "2026-01-01",
          }),
        }),
      );
    });
    expect(await screen.findByText("Trámite creado.")).toBeTruthy();
  });

  it("genera el código técnico sin mostrarlo en el formulario", async () => {
    const user = userEvent.setup({ delay: null });
    render(<PaginaGestionCatalogos />);
    await screen.findByText("Planeación");
    await user.click(screen.getByRole("tab", { name: "Tipos de trámite" }));
    await user.click(screen.getByRole("button", { name: /Nuevo tipo de trámite/ }));

    const campoNombre = screen.getByLabelText("Nombre *");
    await user.type(campoNombre, "Acción de tutela");
    expect(screen.queryByLabelText("Código técnico *")).toBeNull();
    const categoria = screen.getByLabelText("Categoría general *");
    expect(categoria.tagName).toBe("SELECT");
    expect(
      within(categoria).getByRole("option", { name: "Trámite especial" }).value,
    ).toBe("especial");
  });

  it("edita los datos del tipo en un panel lateral sin modificar el término legal", async () => {
    const user = userEvent.setup({ delay: null });
    render(<PaginaGestionCatalogos />);
    await screen.findByText("Planeación");
    await user.click(screen.getByRole("tab", { name: "Tipos de trámite" }));
    const row = within(screen.getByRole("table")).getAllByRole("row")[1];
    await user.click(
      within(row).getByRole("button", { name: "Editar" }),
    );
    const drawer = screen.getByRole("dialog", { name: "Editar tipo de trámite" });
    expect(drawer.classList.contains("catalog-edit-drawer")).toBe(true);
    expect(within(drawer).queryByRole("button", { name: "Cerrar edición" })).toBeNull();
    expect(within(drawer).queryByLabelText("Código técnico *")).toBeNull();
    expect(screen.getByText("Edición de catálogo")).toBeTruthy();
    await waitFor(() => expect(document.activeElement).toBe(
      within(drawer).getByRole("heading", { name: "Editar tipo de trámite" }),
    ));

    await user.clear(screen.getByLabelText("Nombre *"));
    await pegarTexto(user, screen.getByLabelText("Nombre *"), "Petición actualizada");
    await user.clear(screen.getByLabelText("Orden (opcional)"));
    await user.type(screen.getByLabelText("Orden (opcional)"), "4");
    await user.click(screen.getByRole("button", { name: "Guardar cambios" }));

    await waitFor(() => {
      const llamada = solicitarApi.mock.calls.find(
        ([ruta, opciones]) =>
          ruta === "/api/tipos-tramite/10" && opciones?.method === "PUT",
      );
      expect(llamada).toBeTruthy();
      expect(JSON.parse(llamada[1].body)).toEqual({
        codigo: "peticion_general",
        nombre: "Petición actualizada",
        categoria_general: "peticion_general",
        requiere_respuesta: true,
        orden: 4,
      });
    });
    expect(screen.queryByRole("dialog", { name: "Editar tipo de trámite" })).toBeNull();
  });

  it("crea un tipo sin respuesta sin pedir plazo ni enviar término ficticio", async () => {
    const user = userEvent.setup({ delay: null });
    render(<PaginaGestionCatalogos />);
    await screen.findByRole("cell", { name: "Planeación" });
    await user.click(screen.getByRole("tab", { name: "Tipos de trámite" }));
    await user.click(screen.getByRole("button", { name: /Nuevo tipo de trámite/ }));
    const nombre = screen.getByLabelText("Nombre *");
    await user.click(nombre);
    await user.paste("Informativo nuevo");
    await user.selectOptions(screen.getByLabelText(/Categoría general/), "peticion_general");
    await user.click(screen.getByLabelText("Requiere respuesta"));
    expect(screen.queryByLabelText(/Cantidad de días para responder/)).toBeNull();
    await user.click(screen.getByRole("button", { name: "Crear" }));
    await waitFor(() => {
      const llamada = solicitarApi.mock.calls.find(([ruta, opciones]) =>
        ruta === "/api/tipos-tramite" && opciones?.method === "POST");
      expect(llamada).toBeTruthy();
      expect(JSON.parse(llamada[1].body)).toEqual({
        codigo: "informativo_nuevo", nombre: "Informativo nuevo",
        categoria_general: "peticion_general", requiere_respuesta: false,
      });
    });
  });

  it("abre y cierra el formulario nuevo con estado ARIA, foco y Escape", async () => {
    const user = userEvent.setup({ delay: null });
    render(<PaginaGestionCatalogos />);
    await screen.findByText("Planeación");
    await user.click(screen.getByRole("tab", { name: "Tipos de trámite" }));

    const trigger = screen.getByRole("button", { name: /Nuevo tipo de trámite/ });
    expect(trigger.getAttribute("aria-expanded")).toBe("false");
    await user.click(trigger);
    expect(trigger.getAttribute("aria-expanded")).toBe("true");
    const titulo = screen.getByRole("heading", {
      level: 2,
      name: "Nuevo tipo de trámite",
    });
    await waitFor(() => expect(document.activeElement).toBe(titulo));

    await user.keyboard("{Escape}");
    expect(trigger.getAttribute("aria-expanded")).toBe("false");
    expect(screen.queryByRole("heading", { name: "Nuevo tipo de trámite" })).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });

  it("mantiene un solo editor activo al pasar de creación a edición", async () => {
    const user = userEvent.setup({ delay: null });
    render(<PaginaGestionCatalogos />);
    await screen.findByText("Planeación");
    await user.click(screen.getByRole("tab", { name: "Tipos de trámite" }));
    await user.click(screen.getByRole("button", { name: /Nuevo tipo de trámite/ }));

    const fila = within(screen.getByRole("table")).getAllByRole("row")[1];
    await user.click(within(fila).getByRole("button", { name: "Editar" }));

    const drawer = await screen.findByRole("dialog", { name: "Editar tipo de trámite" });
    expect(drawer).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Nuevo tipo de trámite/ })).toBeNull();
    expect(screen.queryByRole("heading", { name: "Nuevo tipo de trámite" })).toBeNull();
  });

  it("inactiva la dependencia vía baja lógica y refleja el estado confirmado", async () => {
    const user = userEvent.setup({ delay: null });
    vi.stubGlobal("confirm", vi.fn(() => true));
    render(<PaginaGestionCatalogos />);
    const row = (await screen.findByText("Planeación")).closest("tr");

    await user.click(
      within(row).getByRole("button", { name: "Inactivar" }),
    );

    await waitFor(() => {
      expect(solicitarApi).toHaveBeenCalledWith(
        "/api/dependencias/3/estado",
        expect.objectContaining({
          method: "PATCH",
          body: JSON.stringify({ activo: 0 }),
        }),
      );
      expect(within(row).getByText("Inactivo")).toBeTruthy();
    });
  });

  it("abre la edición de dependencia en un panel lateral y acepta PUT confirmado con HTTP 204", async () => {
    const user = userEvent.setup({ delay: null });
    render(<PaginaGestionCatalogos />);
    const row = (await screen.findByText("Planeación")).closest("tr");
    const botonEditar = within(row).getByRole("button", { name: "Editar" });

    await user.click(botonEditar);

    const campoNombre = await screen.findByDisplayValue("Planeación");
    const drawer = screen.getByRole("dialog", { name: "Editar dependencia" });
    expect(drawer.classList.contains("catalog-edit-drawer")).toBe(true);
    expect(within(drawer).queryByRole("button", { name: "Cerrar edición" })).toBeNull();
    expect(screen.getByText("Edición de catálogo")).toBeTruthy();
    expect(campoNombre).toBeTruthy();
    await waitFor(() => expect(document.activeElement).toBe(
      within(drawer).getByRole("heading", { name: "Editar dependencia" }),
    ));
    await user.clear(campoNombre);
    await pegarTexto(user, campoNombre, "Planeación actualizada");
    await user.click(screen.getByRole("button", { name: "Guardar cambios" }));

    await waitFor(() => {
      expect(solicitarApi).toHaveBeenCalledWith(
        "/api/dependencias/3",
        expect.objectContaining({
          method: "PUT",
          body: JSON.stringify({ nombre: "Planeación actualizada" }),
        }),
      );
      expect(screen.getByRole("button", { name: /Nueva dependencia/ })).toBeTruthy();
    });
    expect(screen.queryByRole("dialog", { name: "Editar dependencia" })).toBeNull();
    expect(
      screen.getByText("Cambios guardados correctamente."),
    ).toBeTruthy();
  });

  it("mantiene abierto el panel y muestra el error cuando falla la carga del registro", async () => {
    const user = userEvent.setup({ delay: null });
    const cargaOriginal = solicitarApi.getMockImplementation();
    solicitarApi.mockImplementation(async (ruta, opciones = {}) => {
      if (ruta === "/api/dependencias/3" && !opciones.method) {
        throw new Error("No fue posible cargar la dependencia.");
      }
      return cargaOriginal(ruta, opciones);
    });
    render(<PaginaGestionCatalogos />);
    const fila = (await screen.findByText("Planeación")).closest("tr");
    const botonEditar = within(fila).getByRole("button", { name: "Editar" });

    await user.click(botonEditar);

    const drawer = screen.getByRole("dialog", { name: "Editar dependencia" });
    expect(await within(drawer).findByText("No fue posible cargar la dependencia.")).toBeTruthy();
    expect(drawer.open).toBe(true);
    expect(scrollIntoViewMock).not.toHaveBeenCalled();

    const cancelEvent = new Event("cancel", { cancelable: true });
    fireEvent(drawer, cancelEvent);
    expect(cancelEvent.defaultPrevented).toBe(true);
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "Editar dependencia" })).toBeNull());
    expect(document.activeElement).toBe(botonEditar);
  });

  it("registra una versión de término usando tipo_tramite_id", async () => {
    const user = userEvent.setup({ delay: null });
    render(<PaginaGestionCatalogos />);
    await screen.findByText("Planeación");
    await user.click(screen.getByRole("tab", { name: "Tipos de trámite" }));
    const row = within(screen.getByRole("table")).getAllByRole("row")[1];
    await user.click(
      within(row).getByRole("button", { name: "Actualizar plazo" }),
    );
    const panelTermino = await screen.findByRole("region", { name: "Historial de términos legales" });
    expect(within(panelTermino.closest(".catalog-term-panel")).getByRole("heading", {
      name: "Actualizar plazo: Petición general",
    })).toBeTruthy();
    await user.type(screen.getByLabelText("Plazo (días) *"), "20");
    await user.selectOptions(document.getElementById("termino-tipo-dias"), "calendario");
    await pegarTexto(user,
      document.getElementById("termino-fundamento"),
      "Nueva norma",
    );
    await user.click(
      screen.getByRole("button", { name: "Guardar plazo" }),
    );

    await waitFor(() => {
      expect(solicitarApi).toHaveBeenCalledWith(
        "/api/terminos-legales",
        expect.objectContaining({
          method: "POST",
          body: JSON.stringify({
            tipo_tramite_id: 10,
            dias: 20,
            tipo_dias: "calendario",
            fundamento_legal: "Nueva norma",
          }),
        }),
      );
    });
    expect(await screen.findByText(/Término registrado\. Se aplicará a nuevas radicaciones/)).toBeTruthy();
  });

  it.each(["habiles", "calendario"])("configura el primer plazo en %s sin cambiar los datos del trámite", async tipoDias => {
    const user = userEvent.setup({ delay: null });
    const base = solicitarApi.getMockImplementation();
    let configurado = false;
    solicitarApi.mockImplementation(async (ruta, opciones = {}) => {
      if (ruta.startsWith("/api/tipos-tramite?")) return respuestaJson({
        success: true, tipos_tramite: [{ ...tipoTramite, requiere_respuesta: 1,
          termino_legal_id: configurado ? 23 : null }],
      });
      if (ruta === "/api/terminos-legales?tipo_tramite_id=10") {
        return respuestaJson({ success: true, terminos_legales: [] });
      }
      if (ruta === "/api/terminos-legales" && opciones.method === "POST") configurado = true;
      return base(ruta, opciones);
    });
    render(<PaginaGestionCatalogos />);
    await screen.findByText("Planeación");
    await user.click(screen.getByRole("tab", { name: "Tipos de trámite" }));
    await user.click(screen.getByRole("button", { name: "Configurar plazo" }));
    const tituloTermino = await screen.findByRole("heading", {
      name: "Configurar plazo: Petición general",
    });
    const panelTermino = tituloTermino.closest(".catalog-term-panel");
    expect(panelTermino).toBeTruthy();
    await waitFor(() => expect(document.activeElement).toBe(tituloTermino));
    expect(scrollIntoViewMock).toHaveBeenCalledWith({
      behavior: "smooth",
      block: "start",
      inline: "nearest",
    });
    const dias = screen.getByLabelText("Plazo (días) *");
    const fundamento = screen.getByLabelText("Fundamento legal *");
    expect(dias.required).toBe(true);
    expect(fundamento.required).toBe(true);
    expect(dias.min).toBe("1");
    await user.click(screen.getByRole("button", { name: "Guardar plazo" }));
    expect(solicitarApi.mock.calls.some(([, opciones]) => opciones?.method === "POST")).toBe(false);
    await user.type(dias, "12");
    await user.selectOptions(screen.getByLabelText("Tipo de días *"), tipoDias);
    await pegarTexto(user, fundamento, "Norma de prueba validada");
    fireEvent.change(screen.getByLabelText("Vigente desde (opcional)"), { target: { value: "2099-01-01" } });
    expect(screen.getByText(/Una vigencia futura no habilita/)).toBeTruthy();
    expect(within(dias.closest("form")).getByText(/Hábiles: no cuentan sábados, domingos ni festivos\. Calendario: cuenta todos los días\./)).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Guardar plazo" }));
    await waitFor(() => expect(solicitarApi).toHaveBeenCalledWith("/api/terminos-legales", expect.objectContaining({
      method: "POST", body: JSON.stringify({ tipo_tramite_id: 10, dias: 12, tipo_dias: tipoDias,
        fundamento_legal: "Norma de prueba validada", vigente_desde: "2099-01-01" }),
    })));
    expect(await screen.findByRole("button", { name: "Actualizar plazo" })).toBeTruthy();
    expect(solicitarApi.mock.calls.some(([, opciones]) => opciones?.method === "PUT")).toBe(false);
  });

  it("impide entrar a funcionarios y evita solicitar los catálogos", async () => {
    confirmarSesion.mockResolvedValue(funcionario);
    render(<PaginaGestionCatalogos />);

    expect(await screen.findByText("Acceso restringido")).toBeTruthy();
    expect(solicitarApi).not.toHaveBeenCalled();
  });
});
