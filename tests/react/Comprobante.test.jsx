import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { crearMatrizQr, crearPdfComprobante } from "../../src/servicios/comprobante.js";

afterEach(() => vi.unstubAllGlobals());

beforeEach(() => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue({
    ok: true, arrayBuffer: async () => new Uint8Array([137, 80, 78, 71]).buffer,
  }));
});

// Aproxima el ancho de Helvetica medido con jsPDF: 0,55 en negrita y 0,46 en
// normal, para comprobar márgenes y saltos.
function crearPdfMock({ textos = [], rectangulos = [], imagenes = [] } = {}) {
  let numeroPaginas = 1;
  let estiloFuente = "normal";
  let tamanoFuente = 10;
  const medir = (texto) => String(texto).length * tamanoFuente * 0.3528
    * (estiloFuente === "bold" ? 0.55 : 0.46);
  return {
    getImageProperties: () => ({ width: 350, height: 355 }),
    setFont: vi.fn((_familia, estilo) => { estiloFuente = estilo; }),
    setFontSize: vi.fn((tamano) => { tamanoFuente = tamano; }),
    setTextColor: vi.fn(), setFillColor: vi.fn(),
    rect(...argumentos) { rectangulos.push(argumentos); },
    addImage: vi.fn((...argumentos) => { imagenes.push(argumentos); }),
    text: vi.fn((texto, x, y) => {
      textos.push({ texto, x, y, estiloFuente, tamanoFuente, ancho: medir(texto), pagina: numeroPaginas });
    }),
    getTextWidth: medir,
    splitTextToSize(texto, ancho) {
      const lineas = [""];
      for (const palabra of texto.split(" ")) {
        const candidata = lineas.at(-1) ? `${lineas.at(-1)} ${palabra}` : palabra;
        if (lineas.at(-1) && medir(candidata) > ancho) lineas.push(palabra);
        else lineas[lineas.length - 1] = candidata;
      }
      return lineas;
    },
    addPage: vi.fn(() => { numeroPaginas += 1; }),
    getNumberOfPages: () => numeroPaginas,
  };
}

const DATOS = {
  numero_radicado: "RAD-20261113-0008",
  fecha_hora: "13/11/2026, 10:36:47 a. m.",
  tipo_tramite: "Derecho de petición",
  numero_folios: 5,
  dependencia_destino: "Destino ficticio",
  usuario_recibe: "Ana Pérez",
  remitente_nombre: "Juan Pérez",
  remitente_documento: "123456",
  asunto_documento: "Asunto que no se imprime",
};
const INTERNO = { ...DATOS, tipo_comunicacion: "Interna", dependencia_remitente: "Origen ficticio" };
const EXTERNO = {
  ...DATOS, tipo_comunicacion: "Externa", remitente_tipo_persona: "juridica",
  remitente_entidad: "Empresa ficticia", remitente_nit: "900123", remitente_email: "a@example.com",
};
const PORTAL = {
  portal_url: "http://localhost:5173/consultar.html?radicado=RAD-20261113-0008",
  portal_pin: "12345678",
};
const RESPUESTA = { numero_radicado_respuesta: "RAD-20261114-0009" };

async function generar(datos) {
  const registro = { textos: [], rectangulos: [], imagenes: [] };
  const pdf = crearPdfMock(registro);
  let opciones;
  vi.stubGlobal("jspdf", { jsPDF: function (configuracion) { opciones = configuracion; return pdf; } });
  await expect(crearPdfComprobante(datos)).resolves.toBe(pdf);
  return { ...registro, pdf, opciones, contenido: registro.textos.map(({ texto }) => texto) };
}

function comprobarMargenes(textos, limiteDerecho) {
  for (const { x, y, ancho } of textos) {
    expect(x).toBeGreaterThanOrEqual(2);
    expect(x + ancho).toBeLessThanOrEqual(limiteDerecho);
    expect(y).toBeGreaterThan(1.5);
    expect(y).toBeLessThanOrEqual(23.5);
  }
}

it.each([
  ["interno", INTERNO, 52],
  ["interno con respuesta", { ...INTERNO, ...RESPUESTA }, 52],
  ["externo sin portal", EXTERNO, 52],
  ["externo con portal", { ...EXTERNO, ...PORTAL }, 46.5],
  ["externo con portal y respuesta", { ...EXTERNO, ...PORTAL, ...RESPUESTA }, 46.5],
])("cabe en una etiqueta horizontal de 70 x 25 mm: %s", async (_caso, datos, limiteDerecho) => {
  const { opciones, pdf, textos, contenido } = await generar(datos);
  expect(opciones).toEqual({ unit: "mm", format: [70, 25], orientation: "landscape", compress: true });
  expect(pdf.addPage).not.toHaveBeenCalled();
  comprobarMargenes(textos, limiteDerecho);
  expect(contenido.filter((texto) => texto === "RAD-20261113-0008")).toHaveLength(1);
  expect(contenido).toEqual(expect.arrayContaining([
    "Fecha y hora:", "13/11/2026, 10:36:47 a. m.",
    "Folios:", "5", "Destino:", "Destino ficticio", "Recibe:", "Ana Pérez", "Remitente:", "Juan Pérez (123456)",
  ]));
  expect(contenido.includes("RAD-20261114-0009")).toBe(Boolean(datos.numero_radicado_respuesta));
  expect(contenido.includes("Respuesta:")).toBe(Boolean(datos.numero_radicado_respuesta));
});

it.each([["interno", INTERNO], ["externo", { ...EXTERNO, ...PORTAL }]])(
  "no imprime los datos retirados en un comprobante %s", async (_caso, datos) => {
    const { contenido } = await generar(datos);
    const todo = contenido.join("\n");
    for (const retirado of [
      "Tipo de comunicación", "Interna", "Externa", "Dependencia", "Origen ficticio", "ALCALDÍA MUNICIPAL",
      "Tipo de trámite", "Derecho de petición", "Asunto", "Tipo de persona", "Jurídica",
      "Empresa ficticia", "NIT", "900123", "Correo", "a@example.com", "Conserve este número",
    ]) expect(todo).not.toContain(retirado);
  },
);

it("destaca el radicado, usa etiquetas en negrita y no dibuja fondos", async () => {
  const { textos, rectangulos } = await generar(INTERNO);
  const buscar = (buscado) => textos.find(({ texto }) => texto === buscado);
  expect(buscar("RAD-20261113-0008")).toEqual(expect.objectContaining({ estiloFuente: "bold", tamanoFuente: 14 }));
  expect(buscar("Recibe:").estiloFuente).toBe("bold");
  expect(buscar("Ana Pérez").estiloFuente).toBe("normal");
  expect(buscar("Ana Pérez").tamanoFuente).toBeGreaterThanOrEqual(7);
  expect(rectangulos).toHaveLength(0);
});

it.each([false, 0, true, undefined])("solo imprime la regla explícita sin respuesta (%s)", async (regla) => {
  const { contenido } = await generar({ ...INTERNO, requiere_respuesta: regla });
  expect(contenido.includes("5 · No requiere respuesta")).toBe(regla === false || regla === 0);
});

it("reduce la letra y continúa en otra etiqueta sin perder texto de un nombre muy largo", async () => {
  const nombre = Array.from({ length: 40 }, (_, indice) => `Nombre${indice}`).join(" ");
  const { textos, contenido, pdf } = await generar({ ...EXTERNO, ...PORTAL, remitente_nombre: nombre });
  expect(pdf.addPage).toHaveBeenCalledWith([70, 25], "landscape");
  expect(contenido).toContain("RAD-20261113-0008 - continuación");
  expect(textos.find(({ texto }) => texto === "Remitente:").tamanoFuente).toBe(6);
  expect(contenido.join(" ")).toContain("(123456)");
  for (const palabra of nombre.split(" ")) expect(contenido.join(" ").split(" ")).toContain(palabra);
  comprobarMargenes(textos, 46.5);
});

it("une los folios al PIN solo cuando así evita gastar otra etiqueta", async () => {
  const largo = {
    ...EXTERNO, ...PORTAL, ...RESPUESTA,
    dependencia_destino: "Secretaría Ficticia de Planeación e Infraestructura",
    remitente_nombre: "Remitente Ficticio de Prueba Extenso", remitente_documento: "9999999999",
  };
  const compacto = await generar(largo);
  expect(compacto.pdf.addPage).not.toHaveBeenCalled();
  expect(compacto.contenido).toContain("12345678 · Folios: 5");
  expect(compacto.contenido).not.toContain("Folios:");
  comprobarMargenes(compacto.textos, 46.5);

  const normal = await generar({ ...EXTERNO, ...PORTAL, ...RESPUESTA });
  expect(normal.contenido).toEqual(expect.arrayContaining(["12345678", "Folios:", "5"]));
});

it("muestra el escudo únicamente cuando no hay QR", async () => {
  const interno = await generar(INTERNO);
  expect(interno.imagenes).toHaveLength(1);
  const [, formato, x, y, ancho, alto] = interno.imagenes[0];
  expect([formato, x, ancho]).toEqual(["PNG", 54, 14]);
  expect(y).toBeGreaterThanOrEqual(1.5);
  expect(y + alto).toBeLessThanOrEqual(23.5);
  expect(fetch).toHaveBeenCalledWith(`${import.meta.env.BASE_URL}img/escudo-miranda.png`);

  fetch.mockClear();
  const externo = await generar({ ...EXTERNO, ...PORTAL });
  expect(externo.imagenes).toHaveLength(0);
  expect(fetch).not.toHaveBeenCalled();
});

it("rechaza la carga fallida del escudo y permite reintentar sin PDF incompleto", async () => {
  const pdf = crearPdfMock();
  vi.stubGlobal("jspdf", { jsPDF: function () { return pdf; } });
  fetch.mockResolvedValueOnce({ ok: false, status: 404 });
  await expect(crearPdfComprobante({})).rejects.toThrow(/escudo institucional.*404/);
  expect(pdf.addImage).not.toHaveBeenCalled();
  expect(pdf.text).not.toHaveBeenCalled();
  fetch.mockRejectedValueOnce(new Error("Sin conexión"));
  await expect(crearPdfComprobante({})).rejects.toThrow("Sin conexión");
  expect(fetch).toHaveBeenCalledTimes(2);
});

it("usa QR y PIN separados para un radicado externo con portal disponible", async () => {
  const { textos, rectangulos, contenido } = await generar({ ...EXTERNO, ...PORTAL });
  const [fondo, ...modulos] = rectangulos;
  expect(fondo).toEqual([46.5, 1.25, 22.5, 22.5, "F"]);
  // Zona blanca de cuatro módulos (2 mm) alrededor del código.
  expect(modulos.every(([x, y, ancho, alto]) =>
    x >= 48.5 && y >= 3.25 && x + ancho <= 67 && y + alto <= 21.75)).toBe(true);
  const areaOscura = modulos.reduce((total, [, , ancho, alto]) => total + (ancho * alto), 0);
  expect(areaOscura / (18.5 * 18.5)).toBeGreaterThan(0.25);
  expect(contenido).toEqual(expect.arrayContaining(["PIN de consulta:", "12345678"]));
  expect(textos.some(({ texto }) => texto.includes("consultar.html"))).toBe(false);
});

it.each([["interno", { ...INTERNO, ...PORTAL }], ["externo sin PIN", { ...EXTERNO, portal_url: PORTAL.portal_url }]])(
  "no dibuja QR ni PIN en un comprobante %s", async (_caso, datos) => {
    const { rectangulos, contenido } = await generar(datos);
    expect(rectangulos).toHaveLength(0);
    expect(contenido).not.toContain("PIN de consulta:");
  },
);

it("genera la matriz QR estándar completa para la URL pública", () => {
  const matriz = crearMatrizQr(
    "https://6fldsq9w-5173.use2.devtunnels.ms/consultar.html?radicado=RAD-20261204-0063",
  );
  const serializada = matriz.map((fila) => fila.map((modulo) => (modulo ? "1" : "0")).join("")).join("|");
  let huella = 2166136261;
  for (const caracter of serializada) {
    huella ^= caracter.charCodeAt(0);
    huella = Math.imul(huella, 16777619);
  }

  expect(matriz).toHaveLength(37);
  expect(matriz.every((fila) => fila.length === 37 && fila.every((modulo) => typeof modulo === "boolean"))).toBe(true);
  expect(matriz.flat().filter(Boolean)).toHaveLength(718);
  expect(huella >>> 0).toBe(4221053733);
});
