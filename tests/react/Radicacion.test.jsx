import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { PaginaRadicacion } from "../../src/paginas/Radicacion.jsx";
import { confirmarSesion, solicitarApi } from "../../src/servicios/api.js";
import { crearPdfComprobante } from "../../src/servicios/comprobante.js";

vi.mock("../../src/servicios/api.js", () => ({
  confirmarSesion: vi.fn(),
  solicitarApi: vi.fn(),
}));

vi.mock("../../src/servicios/comprobante.js", () => ({
  crearPdfComprobante: vi.fn(),
}));

const usuario = { id: 7, nombre: "Ana Pérez", rol: "administrador" };

function prepararCatalogos() {
  solicitarApi.mockImplementation(async (ruta) => {
    const respuestas = {
      "/api/tipos-tramite": {
        tipos_tramite: [
          { id: 10, nombre: "Solicitud general", termino_legal_id: 22 },
        ],
      },
      "/api/dependencias": {
        dependencias: [{ id: 3, nombre: "Secretaría de Gobierno" }],
      },
      "/api/usuarios/ventanilla": {
        usuarios: [{ id: 8, nombre: "Luis Gómez" }],
      },
    };
    if (!respuestas[ruta]) throw new Error(`Ruta inesperada: ${ruta}`);
    return { json: async () => respuestas[ruta] };
  });
}

const RECEPCION = /tipo de recepción/i;
const CLASE = /clase de comunicación/i;
const PERSONA = /tipo de persona/i;

function opcion(grupo, nombre) {
  return within(screen.getByRole("group", { name: grupo })).getByRole("radio", { name: nombre });
}

function elegir(grupo, nombre) {
  fireEvent.click(opcion(grupo, nombre));
}

function valorElegido(grupo) {
  return screen.getByRole("group", { name: grupo }).querySelector("input:checked")?.value ?? "";
}

function datoCaratula(nombre) {
  const caratula = screen.getByRole("region", { name: "Carátula del radicado" });
  return within(caratula).getByText(nombre).nextElementSibling.textContent;
}

async function abrirRadicacion() {
  render(<PaginaRadicacion />);
  await screen.findByText("Solicitud general", { selector: "option" });
  await screen.findByText("Secretaría de Gobierno", { selector: "option" });
  expect(screen.getByRole("main").id).toBe("contenido-principal");
  expect(screen.getByLabelText(/funcionario \/ quién registra/i).value).toBe(usuario.nombre);
}

async function completarFormulario(user, destino = "3") {
  await user.click(opcion(RECEPCION, "Digital"));
  await user.click(opcion(CLASE, "Externa"));
  await user.selectOptions(screen.getByLabelText(/tipo de trámite/i), "10");
  await user.click(opcion(PERSONA, "Natural"));
  for (const [etiqueta, valor] of [
    [/nombre completo del remitente/i, "María Torres"],
    [/cédula/i, "12345678"],
    [/teléfono/i, "3001234567"],
    [/entidad \/ empresa/i, "Persona natural"],
    [/correo electrónico/i, "maria@example.com"],
  ]) {
    fireEvent.change(screen.getByLabelText(etiqueta), { target: { value: valor } });
  }
  await user.selectOptions(
    screen.getByLabelText(/dependencia de destino/i),
    destino,
  );
  fireEvent.change(screen.getByLabelText(/asunto \/ resumen/i), {
    target: { value: "Solicitud de información" },
  });
}

describe("radicación React", () => {
  let guardarPdf;

  beforeEach(() => {
    confirmarSesion.mockReset().mockResolvedValue(usuario);
    solicitarApi.mockReset();
    prepararCatalogos();
    guardarPdf = vi.fn();
    crearPdfComprobante.mockReset().mockReturnValue({ save: guardarPdf });
  });

  it("explica siete pendientes entre 19 tipos sin ocultar Informativo ni alterar el orden disponible", async () => {
    confirmarSesion.mockResolvedValue({ ...usuario, rol: "ventanilla" });
    const base = solicitarApi.getMockImplementation();
    const registros = Array.from({ length: 19 }, (_, indice) => ({
      id: indice + 1, nombre: `Trámite ${indice + 1}`, requiere_respuesta: 1,
      termino_legal_id: indice < 12 ? indice + 1 : null,
    }));
    registros[0] = { id: 7, nombre: "Informativo", requiere_respuesta: 0, termino_legal_id: null };
    registros[6].id = 1;
    solicitarApi.mockImplementation((ruta, opciones) => ruta === "/api/tipos-tramite"
      ? Promise.resolve({ json: async () => ({ success: true, tipos_tramite: registros }) }) : base(ruta, opciones));
    render(<PaginaRadicacion />);
    await screen.findByRole("option", { name: "Informativo" });
    const selector = screen.getByLabelText(/tipo de trámite/i);
    expect(selector.options).toHaveLength(13);
    expect(Array.from(selector.options).slice(1).map(opcion => opcion.textContent))
      .toEqual(registros.slice(0, 12).map(tipo => tipo.nombre));
    expect(screen.getByText(/7 trámites pendientes de configuración de plazo/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Actualizar trámites" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Reintentar dependencias remitentes" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Reintentar trámites" })).toBeNull();
    expect(screen.queryByRole("link", { name: /catálogos/i })).toBeNull();
  });

  it("consulta la disponibilidad al volver a abrir el formulario", async () => {
    const base = solicitarApi.getMockImplementation();
    let configurado = false;
    let retirado = false;
    solicitarApi.mockImplementation((ruta, opciones) => ruta === "/api/tipos-tramite"
      ? Promise.resolve({ json: async () => ({ tipos_tramite: [
        { id: 10, nombre: "Solicitud general", termino_legal_id: retirado ? null : 22 },
        { id: 11, nombre: "Trámite por configurar", termino_legal_id: configurado ? 23 : null },
      ] }) }) : base(ruta, opciones));
    const { rerender } = render(<PaginaRadicacion key="primera" />);
    await screen.findByText("Solicitud general", { selector: "option" });
    await screen.findByText("Secretaría de Gobierno", { selector: "option" });
    const user = userEvent.setup({ delay: null });
    await user.selectOptions(screen.getByLabelText(/tipo de trámite/i), "10");
    expect(screen.queryByRole("option", { name: "Trámite por configurar" })).toBeNull();
    expect(screen.getByText(/1 trámite pendiente de configuración/)).toBeTruthy();
    configurado = true;
    rerender(<PaginaRadicacion key="segunda" />);
    await screen.findByText("Solicitud general", { selector: "option" });
    await screen.findByText("Secretaría de Gobierno", { selector: "option" });
    expect(await screen.findByRole("option", { name: "Trámite por configurar" })).toBeTruthy();
    expect(screen.getByLabelText(/tipo de trámite/i).value).toBe("");
    expect(screen.queryByText(/pendiente de configuración de plazo/)).toBeNull();
    retirado = true;
    rerender(<PaginaRadicacion key="tercera" />);
    await screen.findByText("Secretaría de Gobierno", { selector: "option" });
    expect(screen.queryByRole("option", { name: "Solicitud general" })).toBeNull();
  });

  it.each([null, {}, { tipos_tramite: "incorrecto" }])("distingue catálogo inválido de catálogo vacío: %j", async resultado => {
    const base = solicitarApi.getMockImplementation();
    solicitarApi.mockImplementation((ruta, opciones) => ruta === "/api/tipos-tramite"
      ? Promise.resolve({ json: async () => resultado }) : base(ruta, opciones));
    render(<PaginaRadicacion />);
    await screen.findByRole("alert");
    expect(screen.getByRole("alert").textContent).toContain("No se pudieron cargar los trámites");
    expect(screen.queryByRole("button", { name: /trámites/i })).toBeNull();
    expect(screen.queryByText(/pendientes de configuración/)).toBeNull();
  });

  it("informa un fallo de carga sin mostrar controles para actualizar catálogos", async () => {
    const base = solicitarApi.getMockImplementation();
    let fallo = true;
    solicitarApi.mockImplementation((ruta, opciones) => ruta === "/api/tipos-tramite" && fallo
      ? Promise.reject(new Error("Fallo de red de prueba")) : base(ruta, opciones));
    render(<PaginaRadicacion />);
    await screen.findByRole("alert");
    expect(screen.getByRole("alert").textContent).toContain("Fallo de red de prueba");
    expect(screen.getByLabelText(/tipo de trámite/i).disabled).toBe(true);
    expect(screen.queryByRole("button", { name: /trámites/i })).toBeNull();
    expect(fallo).toBe(true);
  });

  it.each([
    { registros: [] },
    { registros: [{ id: 11, nombre: "Trámite con vigencia futura", requiere_respuesta: 1, termino_legal_id: null }] },
  ])(
    "distingue catálogo sin tipos de trámites sin plazo vigente: %j", async ({ registros }) => {
      const base = solicitarApi.getMockImplementation();
      solicitarApi.mockImplementation((ruta, opciones) => ruta === "/api/tipos-tramite"
        ? Promise.resolve({ json: async () => ({ tipos_tramite: registros }) }) : base(ruta, opciones));
      render(<PaginaRadicacion />);
      if (registros.length) {
        await screen.findByText(/1 trámite pendiente de configuración de plazo/);
        expect(screen.getByText("No hay trámites disponibles para radicar hasta configurar sus plazos.")).toBeTruthy();
      } else {
        await screen.findByText("No hay tipos de trámite activos en el catálogo.");
        expect(screen.queryByText(/pendiente de configuración de plazo/)).toBeNull();
      }
      expect(screen.getByLabelText(/tipo de trámite/i).disabled).toBe(true);
      expect(screen.queryByRole("alert")).toBeNull();
    });

  it.each(["administrador", "ventanilla"])("muestra responsable autenticado de solo lectura para %s", async (rol) => {
    confirmarSesion.mockResolvedValue({ ...usuario, rol });
    await abrirRadicacion();
    const responsable = screen.getByLabelText(/funcionario \/ quién registra/i);
    expect(responsable.readOnly).toBe(true);
    expect(responsable.name).toBe("");
    expect(solicitarApi.mock.calls.some(([ruta]) => ruta === "/api/usuarios/ventanilla")).toBe(false);
  });

  it("permite radicar tipo sin respuesta y sin término y usa la regla confirmada en el comprobante", async () => {
    const base = solicitarApi.getMockImplementation();
    solicitarApi.mockImplementation(async (ruta, opciones) => {
      if (ruta === "/api/tipos-tramite") return { json: async () => ({
        tipos_tramite: [{ id: 10, nombre: "Solicitud general", requiere_respuesta: 0, termino_legal_id: null }],
      }) };
      if (ruta === "/api/radicados") return { json: async () => ({
        success: true, radicado: "RAD-INFO", tipo_comunicacion: "Externa", requiere_respuesta: false, termino: null,
      }) };
      return base(ruta, opciones);
    });
    const user = userEvent.setup({ delay: null });
    await abrirRadicacion();
    await completarFormulario(user);
    expect(screen.getByText(/No requiere respuesta: el destino/)).toBeTruthy();
    await user.upload(screen.getByLabelText("Documentos PDF de soporte"),
      new File(["PDF"], "informativo.pdf", { type: "application/pdf" }));
    await user.click(screen.getByRole("button", { name: "Generar radicado y registrar" }));
    await screen.findByText(/Radicado RAD-INFO guardado/);
    expect(crearPdfComprobante).toHaveBeenCalledWith(expect.objectContaining({ requiere_respuesta: false }));
    const body = solicitarApi.mock.calls.find(([ruta]) => ruta === "/api/radicados")[1].body;
    expect(body.has("requiere_respuesta")).toBe(false);
  }, 10_000);

  it("muestra solo el origen interno y limpia selecciones incompatibles al cambiar de clase", async () => {
    await abrirRadicacion();
    elegir(CLASE, "Interna");
    const origen = screen.getByLabelText(/dependencia remitente/i);
    expect(origen.required).toBe(true);
    expect(Array.from(origen.options).map((opcion) => opcion.value)).toEqual(["", "3"]);
    expect(screen.queryByRole("group", { name: PERSONA })).toBeNull();
    expect(screen.getByLabelText(/correo electrónico/i).required).toBe(false);
    fireEvent.change(origen, { target: { value: "3" } });
    elegir(CLASE, "Externa");
    expect(screen.queryByLabelText(/dependencia remitente/i)).toBeNull();
    expect(screen.getByLabelText(/correo electrónico/i).required).toBe(true);
    elegir(PERSONA, "Jurídica");
    expect(screen.getByLabelText(/razón social/i).maxLength).toBe(150);
    expect(screen.getByLabelText(/nit de la entidad/i).required).toBe(true);
    elegir(CLASE, "Interna");
    expect(screen.getByLabelText(/dependencia remitente/i).value).toBe("");
    expect(screen.getByLabelText(/nit de la entidad/i).required).toBe(false);
    elegir(CLASE, "Externa");
    expect(valorElegido(PERSONA)).toBe("");
  });

  it.each(["natural", "juridica"])("conserva entidad al alternar desde externa %s sin enviarla en interna y mantiene NIT opcional", async (persona) => {
    await abrirRadicacion();
    elegir(CLASE, "Externa");
    elegir(PERSONA, persona === "juridica" ? "Jurídica" : "Natural");
    const entidad = screen.getByLabelText(persona === "juridica" ? /razón social/i : /entidad \/ empresa/i);
    const nit = screen.getByLabelText(/nit de la entidad/i);
    fireEvent.change(entidad, { target: { value: "Entidad conservada" } });
    fireEvent.change(nit, { target: { value: "900123" } });
    expect(entidad.disabled).toBe(false);
    expect(entidad.required).toBe(true);
    elegir(CLASE, "Interna");
    expect(screen.getByLabelText(/entidad \/ empresa/i)).toBe(entidad);
    expect(entidad.disabled).toBe(true);
    expect(entidad.required).toBe(false);
    expect(entidad.labels[0].querySelector(".campo-obligatorio")).toBeNull();
    expect(entidad.value).toBe("Entidad conservada");
    expect(nit.disabled).toBe(false);
    expect(nit.required).toBe(false);
    const datosInternos = new FormData(entidad.form);
    expect(datosInternos.has("remitente_entidad")).toBe(false);
    expect(datosInternos.get("remitente_nit")).toBe("900123");
    elegir(CLASE, "Externa");
    elegir(PERSONA, persona === "juridica" ? "Jurídica" : "Natural");
    expect(entidad.disabled).toBe(false);
    expect(entidad.required).toBe(true);
    expect(entidad.labels[0].querySelector(".campo-obligatorio")).not.toBeNull();
    expect(entidad.value).toBe("Entidad conservada");
    expect(nit.required).toBe(persona === "juridica");
    expect(new FormData(entidad.form).get("remitente_entidad")).toBe("Entidad conservada");
  });

  it.each([true, false])("envía origen interno y conserva los datos solo ante rechazo: éxito %s", async (exito) => {
    const catalogos = solicitarApi.getMockImplementation();
    solicitarApi.mockImplementation(async (ruta, opciones) => {
      if (ruta === "/api/radicados") return { json: async () => exito ? {
        success: true, radicado: "RAD-INTERNA", tipo_comunicacion: "Interna",
        dependencia_remitente: "Nombre histórico confirmado", dependencia_remitente_id: 3,
      } : { success: false, message: "Origen inactivo" } };
      return catalogos(ruta, opciones);
    });
    const user = userEvent.setup({ delay: null });
    await abrirRadicacion();
    await completarFormulario(user);
    if (exito) fireEvent.change(screen.getByLabelText(/entidad \/ empresa/i), { target: { value: "" } });
    elegir(CLASE, "Interna");
    fireEvent.change(screen.getByLabelText(/dependencia remitente/i), { target: { value: "3" } });
    fireEvent.change(screen.getByLabelText(/correo electrónico/i), { target: { value: "" } });
    await user.upload(screen.getByLabelText("Documentos PDF de soporte"),
      new File(["PDF"], "interna.pdf", { type: "application/pdf" }));
    await user.click(screen.getByRole("button", { name: "Generar radicado y registrar" }));
    await screen.findByText(exito ? /Radicado RAD-INTERNA guardado/ : "Origen inactivo");
    const datos = solicitarApi.mock.calls.find(([ruta]) => ruta === "/api/radicados")[1].body;
    expect(datos.get("dependencia_remitente_id")).toBe("3");
    expect(datos.has("remitente_tipo_persona")).toBe(false);
    expect(datos.has("remitente_entidad")).toBe(false);
    if (exito) {
      expect(crearPdfComprobante).toHaveBeenCalledWith(expect.objectContaining({
        dependencia_remitente: "Nombre histórico confirmado", tipo_comunicacion: "Interna",
      }));
      expect(valorElegido(CLASE)).toBe("");
      expect(screen.queryByLabelText(/dependencia remitente/i)).toBeNull();
      expect(screen.getByLabelText(/entidad \/ empresa/i).value).toBe("");
    } else {
      expect(screen.getByLabelText(/dependencia remitente/i).value).toBe("3");
      expect(screen.getByLabelText(/entidad \/ empresa/i).value).toBe("Persona natural");
      expect(screen.getByLabelText(/entidad \/ empresa/i).disabled).toBe(true);
      expect(crearPdfComprobante).not.toHaveBeenCalled();
    }
  }, 10_000);

  it("exige correo externo y NIT jurídico antes de enviar, sin enviar origen institucional", async () => {
    const catalogos = solicitarApi.getMockImplementation();
    solicitarApi.mockImplementation(async (ruta, opciones) => {
      if (ruta === "/api/radicados") return { json: async () => ({
        success: true, radicado: "RAD-JURIDICA", tipo_comunicacion: "Externa",
        remitente_tipo_persona: "juridica",
      }) };
      return catalogos(ruta, opciones);
    });
    const user = userEvent.setup({ delay: null });
    await abrirRadicacion();
    await completarFormulario(user);
    elegir(PERSONA, "Jurídica");
    await user.upload(screen.getByLabelText("Documentos PDF de soporte"),
      new File(["PDF"], "externa.pdf", { type: "application/pdf" }));
    const boton = screen.getByRole("button", { name: "Generar radicado y registrar" });
    await user.click(boton);
    expect(solicitarApi.mock.calls.some(([ruta]) => ruta === "/api/radicados")).toBe(false);
    fireEvent.change(screen.getByLabelText(/nit de la entidad/i), { target: { value: "123456789" } });
    const correo = screen.getByLabelText(/correo electrónico/i);
    fireEvent.change(correo, { target: { value: "" } });
    await user.click(boton);
    expect(correo.checkValidity()).toBe(false);
    expect(solicitarApi.mock.calls.some(([ruta]) => ruta === "/api/radicados")).toBe(false);
    fireEvent.change(correo, { target: { value: "juridica@example.com" } });
    await user.click(boton);
    await screen.findByText(/Radicado RAD-JURIDICA guardado/);
    const datos = solicitarApi.mock.calls.find(([ruta]) => ruta === "/api/radicados")[1].body;
    expect(datos.has("dependencia_remitente_id")).toBe(false);
    expect(datos.get("remitente_tipo_persona")).toBe("juridica");
    expect(datos.get("remitente_nit")).toBe("123456789");
    expect(crearPdfComprobante).toHaveBeenCalledWith(expect.objectContaining({ remitente_tipo_persona: "juridica" }));
  }, 10_000);

  it.each(["generación", "descarga"])(
    "confirma el guardado si falla la %s y reintenta solo el comprobante",
    async (fallo) => {
      const catalogos = solicitarApi.getMockImplementation();
      solicitarApi.mockImplementation(async (ruta, opciones) => {
        if (ruta === "/api/radicados") {
          return { json: async () => ({
            success: true, radicado: "RAD-PRUEBA-001",
            tipo_comunicacion: "Externa", usuario_recibe: "Ana Pérez",
          }) };
        }
        return catalogos(ruta, opciones);
      });
      const error = new Error("Fallo de PDF simulado");
      if (fallo === "generación") crearPdfComprobante.mockRejectedValueOnce(error);
      else guardarPdf.mockImplementationOnce(() => { throw error; });
      const user = userEvent.setup({ delay: null });
      await abrirRadicacion();
      await completarFormulario(user);
      await user.upload(screen.getByLabelText("Documentos PDF de soporte"),
        new File(["PDF"], "solicitud.pdf", { type: "application/pdf" }));
      await user.click(screen.getByRole("button", { name: "Generar radicado y registrar" }));

      expect(await screen.findByText(/Radicado RAD-PRUEBA-001 guardado/)).toBeTruthy();
      expect(screen.getByRole("alert").textContent).toContain("Fallo de PDF simulado");
      expect(screen.getByRole("alert").textContent).toContain("No vuelvas a registrar");
      expect(screen.getByLabelText(/nombre completo del remitente/i).value).toBe("");
      expect(screen.queryByRole("list", { name: "Archivos de radicación seleccionados" })).toBeNull();
      const datos = crearPdfComprobante.mock.calls[0][0];
      await user.click(screen.getByLabelText(/nombre completo del remitente/i));
      await user.paste("Otro remitente");
      crearPdfComprobante.mockImplementationOnce(() => { throw new Error("Fallo al reintentar"); });
      await user.click(screen.getByRole("button", { name: "Reintentar comprobante" }));
      expect(screen.getByRole("alert").textContent).toContain("Fallo al reintentar");
      await user.click(screen.getByRole("button", { name: "Reintentar comprobante" }));
      await waitFor(() => expect(screen.queryByRole("alert")).toBeNull());
      expect(crearPdfComprobante.mock.calls.at(-1)[0]).toEqual(datos);
      expect(guardarPdf).toHaveBeenLastCalledWith("Comprobante_RAD-PRUEBA-001.pdf");
      expect(solicitarApi.mock.calls.filter(([ruta]) => ruta === "/api/radicados")).toHaveLength(1);
      expect(screen.queryByRole("button", { name: "Reintentar comprobante" })).toBeNull();
    }, 10_000,
  );

  it("mantiene bloqueado el registro mientras espera el comprobante sin duplicar la radicación", async () => {
    const catalogos = solicitarApi.getMockImplementation();
    solicitarApi.mockImplementation(async (ruta, opciones) => ruta === "/api/radicados"
      ? { json: async () => ({ success: true, radicado: "RAD-MARCA", tipo_comunicacion: "Externa" }) }
      : catalogos(ruta, opciones));
    let terminar;
    crearPdfComprobante.mockImplementationOnce(() => new Promise(resolve => { terminar = resolve; }));
    const user = userEvent.setup({ delay: null });
    await abrirRadicacion();
    await completarFormulario(user);
    await user.upload(screen.getByLabelText("Documentos PDF de soporte"),
      new File(["PDF"], "solicitud.pdf", { type: "application/pdf" }));
    await user.click(screen.getByRole("button", { name: "Generar radicado y registrar" }));
    await screen.findByText("Generando comprobante…");
    expect(guardarPdf).not.toHaveBeenCalled();
    const boton = screen.getByRole("button", { name: "Preparando comprobante…" });
    expect(boton.disabled).toBe(true);
    terminar({ save: guardarPdf });
    await waitFor(() => expect(guardarPdf).toHaveBeenCalledWith("Comprobante_RAD-MARCA.pdf"));
    expect(solicitarApi.mock.calls.filter(([ruta]) => ruta === "/api/radicados")).toHaveLength(1);
  });

  it.each(["rechazo", "red", "cifrado"])("conserva el formulario ante un fallo de %s y no ofrece comprobante", async (fallo) => {
    const mensajeCifrado = "El archivo PDF está cifrado o protegido con contraseña y no se puede validar. Adjunta una copia sin protección, si tienes autorización para hacerlo.";
    const mensajeEsperado = fallo === "red" ? "Sin conexión" : fallo === "cifrado" ? mensajeCifrado : "Registro rechazado";
    const catalogos = solicitarApi.getMockImplementation();
    solicitarApi.mockImplementation(async (ruta, opciones) => {
      if (ruta === "/api/radicados") {
        if (fallo === "red") throw new Error("Sin conexión");
        if (fallo === "cifrado") throw new Error(mensajeCifrado);
        return { json: async () => ({ success: false, message: "Registro rechazado" }) };
      }
      return catalogos(ruta, opciones);
    });
    const user = userEvent.setup();
    await abrirRadicacion();
    await completarFormulario(user);
    await user.upload(screen.getByLabelText("Documentos PDF de soporte"),
      new File(["PDF"], "solicitud.pdf", { type: "application/pdf" }));
    await user.click(screen.getByRole("button", { name: "Generar radicado y registrar" }));
    expect(await screen.findByText(mensajeEsperado)).toBeTruthy();
    expect(screen.getByLabelText(/nombre completo del remitente/i).value).toBe("María Torres");
    expect(crearPdfComprobante).not.toHaveBeenCalled();
    expect(screen.queryByRole("button", { name: "Reintentar comprobante" })).toBeNull();
  }, 10_000);

  it("carga los catálogos y exige adjuntar el PDF antes de registrar", async () => {
    const user = userEvent.setup();
    await abrirRadicacion();
    await completarFormulario(user);

    await user.click(
      screen.getByRole("button", { name: "Generar radicado y registrar" }),
    );

    expect(
      await screen.findByText("Adjunta al menos un archivo PDF."),
    ).toBeTruthy();
    expect(solicitarApi).not.toHaveBeenCalledWith(
      "/api/radicados",
      expect.anything(),
    );
  });

  it("inicia la clase de comunicación vacía y la exige", async () => {
    await abrirRadicacion();
    expect(valorElegido(CLASE)).toBe("");
    for (const nombre of ["Interna", "Externa"]) {
      expect(opcion(CLASE, nombre).required).toBe(true);
      expect(opcion(CLASE, nombre).checkValidity()).toBe(false);
    }
  });

  it("ofrece las opciones visibles con los nombres y valores que espera el servidor", async () => {
    await abrirRadicacion();
    elegir(RECEPCION, "Físico");
    elegir(CLASE, "Externa");
    elegir(PERSONA, "Jurídica");
    const datos = new FormData(document.getElementById("radicadoForm"));
    expect(datos.getAll("tipo_recepcion")).toEqual(["Fisico"]);
    expect(datos.getAll("tipo_comunicacion")).toEqual(["Externa"]);
    expect(datos.getAll("remitente_tipo_persona")).toEqual(["juridica"]);
    expect(opcion(RECEPCION, "Digital").value).toBe("Digital");
    expect(opcion(CLASE, "Interna").value).toBe("Interna");
    expect(opcion(PERSONA, "Natural").value).toBe("natural");
  });

  it("indica qué dependencia elegir como remitente en una comunicación interna", async () => {
    await abrirRadicacion();
    elegir(CLASE, "Interna");
    const campo = screen.getByLabelText(/dependencia remitente/i).parentElement;
    expect(within(campo).getByText("Selecciona la dependencia que envía el documento.")).toBeTruthy();
    expect(screen.getAllByText("Selecciona la dependencia de destino.")).toHaveLength(1);
  });

  it.each([true, false])("unifica el nombre del remitente en pantalla, servidor y comprobante (sale del campo: %s)", async (saleDelCampo) => {
    const base = solicitarApi.getMockImplementation();
    solicitarApi.mockImplementation(async (ruta, opciones) => ruta === "/api/radicados"
      ? { json: async () => ({ success: true, radicado: "RAD-NOMBRE", tipo_comunicacion: "Externa" }) }
      : base(ruta, opciones));
    const user = userEvent.setup({ delay: null });
    await abrirRadicacion();
    await completarFormulario(user);
    await user.upload(screen.getByLabelText("Documentos PDF de soporte"),
      new File(["PDF"], "solicitud.pdf", { type: "application/pdf" }));
    const nombre = screen.getByLabelText(/nombre completo del remitente/i);
    fireEvent.change(nombre, { target: { value: "gLORIA  DE LA CRUZ" } });
    expect(datoCaratula("Remitente")).toBe("Gloria de la Cruz");
    if (saleDelCampo) {
      fireEvent.blur(nombre);
      expect(nombre.value).toBe("Gloria de la Cruz");
      await user.click(screen.getByRole("button", { name: "Generar radicado y registrar" }));
    } else {
      // El envío con Enter real se comprueba en radicacion.visual.spec.js.
      fireEvent.submit(nombre.form);
    }
    await screen.findByText(/Radicado RAD-NOMBRE guardado/);
    const cuerpo = solicitarApi.mock.calls.find(([ruta]) => ruta === "/api/radicados")[1].body;
    expect(cuerpo.getAll("remitente_nombre")).toEqual(["Gloria de la Cruz"]);
    expect(crearPdfComprobante).toHaveBeenCalledWith(expect.objectContaining({ remitente_nombre: "Gloria de la Cruz" }));
  }, 10_000);

  it("lleva el foco al selector cuando falta el PDF", async () => {
    const user = userEvent.setup({ delay: null });
    await abrirRadicacion();
    await completarFormulario(user);
    await user.click(screen.getByRole("button", { name: "Generar radicado y registrar" }));
    await screen.findByText("Adjunta al menos un archivo PDF.");
    expect(document.activeElement).toBe(screen.getByLabelText("Documentos PDF de soporte"));
  });

  it("refleja los datos en la carátula, destaca el número sin mostrar el PIN y limpia todo al guardar", async () => {
    const base = solicitarApi.getMockImplementation();
    solicitarApi.mockImplementation(async (ruta, opciones) => ruta === "/api/radicados"
      ? { json: async () => ({ success: true, radicado: "RAD-CARATULA", tipo_comunicacion: "Externa", portal_pin: "PIN-SINTETICO" }) }
      : base(ruta, opciones));
    const user = userEvent.setup({ delay: null });
    await abrirRadicacion();
    expect(datoCaratula("Remitente")).toBe("Sin definir");
    expect(datoCaratula("Folios")).toBe("1");
    await completarFormulario(user);
    fireEvent.change(screen.getByLabelText(/número de folios/i), { target: { value: "4" } });
    await user.upload(screen.getByLabelText("Documentos PDF de soporte"),
      new File(["PDF"], "solicitud.pdf", { type: "application/pdf" }));
    expect(["Remitente", "Trámite", "Comunicación", "Recepción", "Destino", "Folios", "Adjuntos"].map(datoCaratula))
      .toEqual(["María Torres", "Solicitud general", "Externa", "Digital", "Secretaría de Gobierno", "4", "1 PDF"]);

    await user.click(screen.getByRole("button", { name: "Generar radicado y registrar" }));
    const resultado = await screen.findByRole("region", { name: "Último radicado guardado RAD-CARATULA" });
    expect(document.activeElement).toBe(resultado);
    expect(document.body.textContent).not.toContain("PIN-SINTETICO");
    expect(["Remitente", "Trámite", "Comunicación", "Recepción", "Destino", "Folios", "Adjuntos"].map(datoCaratula))
      .toEqual(["Sin definir", "Sin definir", "Sin definir", "Sin definir", "Sin definir", "1", "Sin definir"]);
    expect(screen.getByLabelText(/dependencia de destino/i).value).toBe("");
    expect(screen.getByLabelText(/número de folios/i).value).toBe("1");
    expect(valorElegido(RECEPCION)).toBe("");

    await user.click(within(resultado).getByRole("button", { name: "Descargar comprobante otra vez" }));
    await waitFor(() => expect(guardarPdf).toHaveBeenCalledTimes(2));
    expect(crearPdfComprobante.mock.calls[1][0]).toEqual(crearPdfComprobante.mock.calls[0][0]);
    expect(solicitarApi.mock.calls.filter(([ruta]) => ruta === "/api/radicados")).toHaveLength(1);
  }, 10_000);

  it("oculta el radicado anterior mientras el siguiente no está confirmado", async () => {
    const base = solicitarApi.getMockImplementation();
    let envios = 0;
    solicitarApi.mockImplementation(async (ruta, opciones) => {
      if (ruta !== "/api/radicados") return base(ruta, opciones);
      if (++envios === 2) throw Object.assign(new Error("Sin confirmación"), { status: 500 });
      return { json: async () => ({ success: true, radicado: `RAD-ENVIO-${envios}` }) };
    });
    const user = userEvent.setup({ delay: null });
    await abrirRadicacion();
    const adjuntar = () => user.upload(screen.getByLabelText("Documentos PDF de soporte"),
      new File(["PDF"], "solicitud.pdf", { type: "application/pdf" }));
    await completarFormulario(user);
    await adjuntar();
    await user.click(screen.getByRole("button", { name: "Generar radicado y registrar" }));
    await screen.findByRole("region", { name: /RAD-ENVIO-1/ });
    await waitFor(() => expect(screen.getByRole("button", { name: "Generar radicado y registrar" }).disabled).toBe(false));
    await completarFormulario(user);
    await adjuntar();
    await user.click(screen.getByRole("button", { name: "Generar radicado y registrar" }));
    const reintentar = await screen.findByRole("button", { name: "Reintentar confirmación" });
    expect(screen.queryByRole("region", { name: /RAD-ENVIO/ })).toBeNull();
    await user.click(reintentar);
    expect(await screen.findByRole("region", { name: /RAD-ENVIO-3/ })).toBeTruthy();
  }, 10_000);

  it("ofrece el destino compartido sin cambiar los IDs de dependencias", async () => {
    await abrirRadicacion();
    expect(
      screen.getByRole("option", { name: "Todas las dependencias" }).value,
    ).toBe("todas");
    expect(
      screen.getByRole("option", { name: "Secretaría de Gobierno" }).value,
    ).toBe("3");
  });

  it("muestra responsable para un global interno cuando el trámite requiere respuesta", async () => {
    const user = userEvent.setup();
    await abrirRadicacion();
    await user.selectOptions(screen.getByLabelText(/tipo de trámite/i), "10");
    await user.click(opcion(CLASE, "Interna"));
    await user.selectOptions(screen.getByLabelText(/dependencia de destino/i), "todas");
    expect(screen.getByLabelText(/dependencia responsable del global/i)).toBeTruthy();
  });

  it("envía y muestra en el comprobante el destino de todas las dependencias", async () => {
    solicitarApi.mockImplementation(async (ruta) => {
      if (ruta === "/api/radicados") {
        return {
          json: async () => ({
            success: true,
            radicado: "RAD-20261013-0002",
            dependencia_destino: "Todas las dependencias",
            destino_todas_dependencias: true,
            tipo_comunicacion: "Externa",
            usuario_recibe: "Luis Gómez",
          }),
        };
      }
      const respuestas = {
        "/api/tipos-tramite": {
          tipos_tramite: [
            { id: 10, nombre: "Solicitud general", termino_legal_id: 22 },
          ],
        },
        "/api/dependencias": {
          dependencias: [{ id: 3, nombre: "Secretaría de Gobierno" }],
        },
        "/api/usuarios/ventanilla": {
          usuarios: [{ id: 8, nombre: "Luis Gómez" }],
        },
      };
      if (!respuestas[ruta]) throw new Error(`Ruta inesperada: ${ruta}`);
      return { json: async () => respuestas[ruta] };
    });
    const user = userEvent.setup();
    await abrirRadicacion();
    await completarFormulario(user, "todas");
    await user.upload(
      document.querySelector('input[type="file"]'),
      new File(["contenido PDF"], "circular.pdf", { type: "application/pdf" }),
    );
    await user.click(screen.getByRole("button", { name: "Generar radicado y registrar" }));

    await screen.findByText(/Radicado RAD-20261013-0002 guardado/);
    const [, opcionesRegistro] = solicitarApi.mock.calls.find(
      ([ruta]) => ruta === "/api/radicados",
    );
    expect(opcionesRegistro.body.get("dependencia_destino_id")).toBe("todas");
    expect(crearPdfComprobante).toHaveBeenCalledWith(
      expect.objectContaining({
        dependencia_destino: "Todas las dependencias",
      }),
    );
  });

  it.each([
    [undefined, true], [500, false], [409, false],
  ])("reintenta el mismo intento inmutable ante resultado incierto (%s)", async (status, resultadoIncierto) => {
    const base = solicitarApi.getMockImplementation();
    const error = Object.assign(new Error("Confirmación no disponible"), { status, resultadoIncierto });
    let envios = 0;
    solicitarApi.mockImplementation(async (ruta, opciones) => {
      if (ruta !== "/api/radicados") return base(ruta, opciones);
      if (++envios === 1) throw error;
      return { json: async () => ({ success: true, radicado: "RAD-REINTENTO" }) };
    });
    const user = userEvent.setup({ delay: null });
    await abrirRadicacion();
    await completarFormulario(user);
    await user.upload(screen.getByLabelText("Documentos PDF de soporte"),
      new File(["PDF original"], "original.pdf", { type: "application/pdf" }));
    await user.click(screen.getByRole("button", { name: "Generar radicado y registrar" }));
    const reintentar = await screen.findByRole("button", { name: "Reintentar confirmación" });
    const fieldset = screen.getByRole("group", { name: "Datos del radicado" });
    expect(fieldset.disabled).toBe(true);
    const enviosPrevios = solicitarApi.mock.calls.filter(([ruta]) => ruta === "/api/radicados");
    const original = enviosPrevios[0][1];
    expect(original.headers["Idempotency-Key"]).toMatch(/^[a-f0-9-]{36}$/);
    fireEvent.drop(screen.getByLabelText("Documentos PDF de soporte").closest(".upload-field"), {
      dataTransfer: { files: [new File(["otro PDF"], "otro.pdf", { type: "application/pdf" })] },
    });
    expect(screen.queryByText(/otro.pdf/)).toBeNull();
    await user.click(reintentar);
    await screen.findByText(/Radicado RAD-REINTENTO guardado/);
    const enviados = solicitarApi.mock.calls.filter(([ruta]) => ruta === "/api/radicados");
    expect(enviados).toHaveLength(2);
    expect(enviados[1][1].headers).toEqual(original.headers);
    expect(enviados[1][1].body).toBe(original.body);
    expect(enviados[1][1].body.get("archivos").name).toBe("original.pdf");
    expect(fieldset.disabled).toBe(false);
    expect(screen.getByLabelText(/asunto \/ resumen/i).value).toBe("");
  });

  it("un rechazo definitivo permite corregir y genera una clave nueva", async () => {
    const base = solicitarApi.getMockImplementation();
    let envios = 0;
    solicitarApi.mockImplementation(async (ruta, opciones) => {
      if (ruta !== "/api/radicados") return base(ruta, opciones);
      if (++envios === 1) throw Object.assign(new Error("Corrige los datos"), { status: 422 });
      return { json: async () => ({ success: true, radicado: "RAD-CORREGIDO" }) };
    });
    const user = userEvent.setup({ delay: null });
    await abrirRadicacion();
    await completarFormulario(user);
    await user.upload(screen.getByLabelText("Documentos PDF de soporte"),
      new File(["PDF"], "original.pdf", { type: "application/pdf" }));
    await user.click(screen.getByRole("button", { name: "Generar radicado y registrar" }));
    await screen.findByText("Corrige los datos");
    expect(screen.getByRole("group", { name: "Datos del radicado" }).disabled).toBe(false);
    fireEvent.change(screen.getByLabelText(/asunto \/ resumen/i), { target: { value: "Asunto corregido" } });
    await user.click(screen.getByRole("button", { name: "Generar radicado y registrar" }));
    await screen.findByText(/Radicado RAD-CORREGIDO guardado/);
    const enviados = solicitarApi.mock.calls.filter(([ruta]) => ruta === "/api/radicados");
    expect(enviados).toHaveLength(2);
    expect(enviados[0][1].headers["Idempotency-Key"]).not.toBe(enviados[1][1].headers["Idempotency-Key"]);
    expect(enviados[1][1].body.get("asunto_documento")).toBe("Asunto corregido");
  });

  it("doble submit sincronico ejecuta un solo POST", async () => {
    const base = solicitarApi.getMockImplementation();
    let confirmar;
    solicitarApi.mockImplementation(async (ruta, opciones) => ruta === "/api/radicados"
      ? new Promise(resolve => { confirmar = resolve; }) : base(ruta, opciones));
    const user = userEvent.setup({ delay: null });
    await abrirRadicacion();
    await completarFormulario(user);
    await user.upload(screen.getByLabelText("Documentos PDF de soporte"),
      new File(["PDF"], "original.pdf", { type: "application/pdf" }));
    const formulario = screen.getByLabelText(/asunto \/ resumen/i).closest("form");
    fireEvent.submit(formulario);
    fireEvent.submit(formulario);
    expect(solicitarApi.mock.calls.filter(([ruta]) => ruta === "/api/radicados")).toHaveLength(1);
    confirmar({ json: async () => ({ success: true, radicado: "RAD-UNICO" }) });
    await screen.findByText(/Radicado RAD-UNICO guardado/);
  });

  it("rechaza un archivo que no sea PDF", async () => {
    const user = userEvent.setup({ applyAccept: false });
    await abrirRadicacion();

    await user.upload(
      document.querySelector('input[type="file"]'),
      new File(["texto"], "solicitud.txt", { type: "text/plain" }),
    );

    expect(
      await screen.findByText('El archivo "solicitud.txt" no tiene extensión PDF. Selecciona un documento .pdf.'),
    ).toBeTruthy();
    expect(solicitarApi).not.toHaveBeenCalledWith(
      "/api/radicados",
      expect.anything(),
    );
  });

  it("acepta un PDF de exactamente 10 MB", async () => {
    const user = userEvent.setup();
    await abrirRadicacion();

    await user.upload(
      document.querySelector('input[type="file"]'),
      new File([new Uint8Array(10 * 1024 * 1024)], "solicitud.pdf", {
        type: "application/pdf",
      }),
    );

    expect(await screen.findByText("solicitud.pdf (10.00 MB)")).toBeTruthy();
  });

  it("presenta un selector PDF accesible con instrucciones y atributos conservados", async () => {
    await abrirRadicacion();
    const selector = screen.getByLabelText("Documentos PDF de soporte");

    expect(selector.id).toBe("archivo-soporte");
    expect(selector.name).toBe("archivos");
    expect(selector.multiple).toBe(true);
    expect(selector.accept).toContain("application/pdf");
    expect(screen.getByRole("button", { name: "Seleccionar archivos PDF" })).toBeTruthy();
    expect(screen.getByText("Hasta 5 archivos PDF · Máximo 10 MB por archivo")).toBeTruthy();
    expect(screen.getByText("Selecciona o arrastra hasta 5 archivos PDF")).toBeTruthy();
  });

  it("rechaza un PDF que supera el límite de 10 MB", async () => {
    const user = userEvent.setup();
    await abrirRadicacion();

    await user.upload(
      document.querySelector('input[type="file"]'),
      new File([new Uint8Array(10 * 1024 * 1024 + 1)], "solicitud.pdf", {
        type: "application/pdf",
      }),
    );

    expect(
      await screen.findByText('El archivo "solicitud.pdf" pesa 10.00 MB (10485761 bytes) y supera el máximo de 10 MB (10485760 bytes) por archivo.'),
    ).toBeTruthy();
    expect(solicitarApi).not.toHaveBeenCalledWith(
      "/api/radicados",
      expect.anything(),
    );
  });

  it("rechaza un PDF vacío y asocia el error al selector", async () => {
    const user = userEvent.setup();
    await abrirRadicacion();
    const selector = screen.getByLabelText("Documentos PDF de soporte");
    await user.upload(selector, new File([], "vacio.pdf", { type: "application/pdf" }));

    expect(await screen.findByText(
      'El archivo "vacio.pdf" está vacío. Selecciona un PDF con contenido.',
    )).toBeTruthy();
    expect(selector.getAttribute("aria-invalid")).toBe("true");
    expect(selector.getAttribute("aria-describedby")).toContain("error-archivos");
    expect(selector.value).toBe("");
    expect(solicitarApi).not.toHaveBeenCalledWith("/api/radicados", expect.anything());
  });

  it("mantiene el motivo del rechazo y los campos con un asunto mayor de 500 caracteres", async () => {
    const user = userEvent.setup();
    await abrirRadicacion();
    await completarFormulario(user);
    const asunto = screen.getByLabelText(/asunto \/ resumen/i);
    fireEvent.change(asunto, { target: { value: "a".repeat(1184) } });
    const selector = screen.getByLabelText("Documentos PDF de soporte");
    await user.upload(selector, new File(
      [new Uint8Array(12169228)], "portadas para cuaderno.pdf",
      { type: "application/pdf" },
    ));
    const error = 'El archivo "portadas para cuaderno.pdf" pesa 11.61 MB (12169228 bytes) y supera el máximo de 10 MB (10485760 bytes) por archivo.';
    expect(await screen.findByText(error)).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Generar radicado y registrar" }));
    expect(screen.getByText(error)).toBeTruthy();
    expect(screen.queryByText("Adjunta al menos un archivo PDF.")).toBeNull();
    expect(asunto.value).toBe("a".repeat(1184));
    expect(screen.getByLabelText(/nombre completo del remitente/i).value).toBe("María Torres");
    expect(screen.getByLabelText(/dependencia de destino/i).value).toBe("3");
    expect(solicitarApi).not.toHaveBeenCalledWith("/api/radicados", expect.anything());

    await user.upload(selector, new File(["PDF"], "valido.pdf", { type: "application/pdf" }));
    expect(await screen.findByText(/valido.pdf/)).toBeTruthy();
    expect(screen.queryByText(error)).toBeNull();
    expect(selector.getAttribute("aria-invalid")).toBe("false");
    expect(asunto.value).toBe("a".repeat(1184));
  }, 10_000);

  it("descarta toda la selección si contiene un archivo inválido y permite corregirla por arrastre", async () => {
    await abrirRadicacion();
    const selector = screen.getByLabelText("Documentos PDF de soporte");
    const zona = selector.closest(".upload-field");
    const valido = new File(["PDF"], "valido.pdf", { type: "application/pdf" });
    const invalido = new File(["texto"], "invalido.txt", { type: "text/plain" });
    fireEvent.drop(zona, { dataTransfer: { files: [valido, invalido] } });
    expect(await screen.findByText(/"invalido.txt" no tiene extensión PDF/)).toBeTruthy();
    expect(screen.queryByRole("list", { name: "Archivos de radicación seleccionados" })).toBeNull();
    expect(solicitarApi).not.toHaveBeenCalledWith("/api/radicados", expect.anything());
    fireEvent.drop(zona, { dataTransfer: { files: [valido] } });
    expect(await screen.findByText(/valido.pdf/)).toBeTruthy();
    expect(screen.queryByText(/"invalido.txt" no tiene extensión PDF/)).toBeNull();
  });

  it("rechaza más de cinco archivos y acepta una selección corregida de cinco", async () => {
    const user = userEvent.setup();
    await abrirRadicacion();
    const selector = screen.getByLabelText("Documentos PDF de soporte");
    const archivos = Array.from({ length: 6 }, (_, indice) =>
      new File(["PDF"], `adjunto-${indice}.pdf`, { type: "application/pdf" }),
    );
    await user.upload(selector, archivos);
    const mensaje = await screen.findByText("Puedes adjuntar máximo 5 archivos PDF.");
    expect(mensaje.closest('[role="status"]')).toBeTruthy();
    expect(await screen.findByText(
      "Se rechazó la selección completa de 6 archivos. No se adjuntó ningún archivo. Selecciona hasta 5 PDF.",
    )).toBeTruthy();
    expect(screen.queryByRole("list", { name: "Archivos de radicación seleccionados" })).toBeNull();
    expect(selector.value).toBe("");
    expect(solicitarApi).not.toHaveBeenCalledWith("/api/radicados", expect.anything());
    await user.upload(selector, archivos.slice(0, 5));
    expect(await screen.findByRole("list", { name: "Archivos de radicación seleccionados" })).toBeTruthy();
    expect(screen.getAllByRole("button", { name: "Quitar" })).toHaveLength(5);
    const contador = screen.getByText("5 de 5 archivos seleccionados");
    expect(contador.closest('[role="status"]')).toBeTruthy();
    expect(screen.queryByText("Puedes adjuntar máximo 5 archivos PDF.")).toBeNull();
  });

  it("actualiza el contador al quitar un archivo seleccionado", async () => {
    const user = userEvent.setup();
    await abrirRadicacion();
    const selector = screen.getByLabelText("Documentos PDF de soporte");
    const archivos = Array.from({ length: 2 }, (_, indice) =>
      new File(["PDF"], `contador-${indice}.pdf`, { type: "application/pdf" }),
    );

    await user.upload(selector, archivos);
    expect(screen.getByText("2 de 5 archivos seleccionados").closest('[role="status"]')).toBeTruthy();
    await user.click(screen.getAllByRole("button", { name: "Quitar" })[0]);
    expect(screen.getByText("1 de 5 archivos seleccionados").closest('[role="status"]')).toBeTruthy();
    expect(screen.getAllByRole("button", { name: "Quitar" })).toHaveLength(1);
  });

  it("rechaza más de cinco archivos también mediante arrastre", async () => {
    await abrirRadicacion();
    const selector = screen.getByLabelText("Documentos PDF de soporte");
    const zona = selector.closest(".upload-field");
    const archivos = Array.from({ length: 6 }, (_, indice) =>
      new File(["PDF"], `arrastre-${indice}.pdf`, { type: "application/pdf" }),
    );

    fireEvent.drop(zona, { dataTransfer: { files: archivos } });

    const mensaje = await screen.findByText("Puedes adjuntar máximo 5 archivos PDF.");
    expect(mensaje.closest('[role="status"]')).toBeTruthy();
    expect(await screen.findByText(
      "Se rechazó la selección completa de 6 archivos. No se adjuntó ningún archivo. Selecciona hasta 5 PDF.",
    )).toBeTruthy();
    expect(screen.queryByRole("list", { name: "Archivos de radicación seleccionados" })).toBeNull();
    expect(solicitarApi).not.toHaveBeenCalledWith("/api/radicados", expect.anything());
  });

  it("envía el formulario y genera el comprobante después del registro exitoso", async () => {
    solicitarApi.mockImplementation(async (ruta, opciones) => {
      if (ruta === "/api/radicados") {
        return {
          json: async () => ({
            success: true,
            radicado: "RAD-20261013-0001",
            tipo_comunicacion: "Externa",
            usuario_recibe: "Luis Gómez",
          }),
        };
      }
      const respuestas = {
        "/api/tipos-tramite": {
          tipos_tramite: [
            { id: 10, nombre: "Solicitud general", termino_legal_id: 22 },
          ],
        },
        "/api/dependencias": {
          dependencias: [{ id: 3, nombre: "Secretaría de Gobierno" }],
        },
        "/api/usuarios/ventanilla": {
          usuarios: [{ id: 8, nombre: "Luis Gómez" }],
        },
      };
      if (!respuestas[ruta]) throw new Error(`Ruta inesperada: ${ruta}`);
      return { json: async () => respuestas[ruta] };
    });
    const user = userEvent.setup();
    await abrirRadicacion();
    await completarFormulario(user);
    const archivo = new File(["contenido PDF"], "solicitud.pdf", {
      type: "application/pdf",
    });
    await user.upload(document.querySelector('input[type="file"]'), archivo);
    await user.click(
      screen.getByRole("button", { name: "Generar radicado y registrar" }),
    );

    await screen.findByText(/Radicado RAD-20261013-0001 guardado/);
    const [rutaRegistro, opcionesRegistro] = solicitarApi.mock.calls.find(
      ([ruta]) => ruta === "/api/radicados",
    );
    expect(rutaRegistro).toBe("/api/radicados");
    expect(opcionesRegistro.method).toBe("POST");
    expect(opcionesRegistro.body.get("tipo_tramite_id")).toBe("10");
    expect(opcionesRegistro.body.get("tipo_comunicacion")).toBe("Externa");
    expect(opcionesRegistro.body.get("dependencia_destino_id")).toBe("3");
    expect(opcionesRegistro.body.has("usuario_recibe")).toBe(false);
    expect(opcionesRegistro.body.get("archivos").name).toBe("solicitud.pdf");
    expect(crearPdfComprobante).toHaveBeenCalledWith(
      expect.objectContaining({
        numero_radicado: "RAD-20261013-0001",
        tipo_comunicacion: "Externa",
        dependencia_destino: "Secretaría de Gobierno",
        usuario_recibe: "Luis Gómez",
      }),
    );
    expect(guardarPdf).toHaveBeenCalledWith("Comprobante_RAD-20261013-0001.pdf");
    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: "Generar radicado y registrar" })
          .disabled,
      ).toBe(false),
    );
    expect(screen.getByLabelText(/funcionario \/ quién registra/i).value).toBe(usuario.nombre);
  }, 10_000);
});
