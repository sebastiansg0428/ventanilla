import { test, expect } from "@playwright/test";
import {
  ADMIN_USER,
  assertAllowedCalls,
  assertNoHorizontalOverflow,
  assertVisibleFocus,
  assertWithinViewport,
  mockApi,
} from "./fixtures.js";

const VENTANILLA_USER = { ...ADMIN_USER, id: 5, nombre: "Ventanilla Visual", rol: "ventanilla" };
const NUMERO = "RAD-20261224-0001";
const LLAMADAS = [
  /^GET \/api\/auth\/me$/,
  /^GET \/api\/tipos-tramite$/,
  /^GET \/api\/dependencias$/,
];

async function abrir(page, user) {
  const calls = await mockApi(page, { user });
  await page.goto("/index.html");
  await expect(page.getByRole("heading", { name: "Registrar nuevo trámite o documento" })).toBeVisible();
  await expect(page.getByLabel(/Dependencia de destino/)).toBeEnabled();
  await expect(page.getByLabel(/Tipo de trámite/)).toBeEnabled();
  return calls;
}

async function completar(page) {
  await page.getByRole("radio", { name: "Digital" }).check();
  await page.getByRole("radio", { name: "Externa" }).check();
  await page.getByRole("radio", { name: "Natural" }).check();
  await page.getByLabel(/Tipo de trámite/).selectOption("1");
  await page.getByLabel(/Nombre completo del remitente/).fill("María Fernanda de los Ríos Castañeda");
  await page.getByLabel(/Cédula/).fill("1111111111");
  await page.getByLabel(/Teléfono/).fill("3000000000");
  await page.getByLabel(/Correo electrónico/).fill("persona.visual@example.com");
  await page.getByLabel(/Entidad \/ empresa/).fill("Particular");
  await page.getByLabel(/Dependencia de destino/).selectOption("8");
  await page.getByLabel(/Asunto/).fill("Solicitud sintética para revisión visual.");
}

for (const user of [ADMIN_USER, VENTANILLA_USER]) {
  test(`radicación se adapta y conserva el foco para ${user.rol}`, async ({ page }) => {
    const calls = await abrir(page, user);
    const caratula = page.getByRole("region", { name: "Carátula del radicado" });
    await completar(page);
    await expect(caratula).toContainText("María Fernanda de los Ríos Castañeda");
    await expect(caratula).toContainText("Oficina de Planeación");
    await assertWithinViewport(page, caratula);
    await assertVisibleFocus(page, page.getByLabel(/Asunto/));

    const boton = page.getByRole("button", { name: "Generar radicado y registrar" });
    await boton.click();
    await expect(page.locator("#archivo-soporte")).toBeFocused();
    await expect(page.getByText("Adjunta al menos un archivo PDF.")).toBeInViewport();
    await assertNoHorizontalOverflow(page);
    assertAllowedCalls(calls, LLAMADAS);
  });
}

test("radicación destaca el número guardado sin mostrar el PIN", async ({ page }) => {
  await abrir(page, ADMIN_USER);
  let envios = 0;
  await page.route("**/api/radicados", (route) => {
    envios += 1;
    return route.fulfill({
      json: {
        success: true,
        radicado: NUMERO,
        tipo_comunicacion: "Externa",
        usuario_recibe: ADMIN_USER.nombre,
        portal_pin: "PIN-SINTETICO",
      },
    });
  });
  await completar(page);
  await page.locator("#archivo-soporte").setInputFiles({
    name: "solicitud.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.from("%PDF-1.4"),
  });
  const descarga = page.waitForEvent("download");
  await page.getByRole("button", { name: "Generar radicado y registrar" }).click();
  expect((await descarga).suggestedFilename()).toBe(`Comprobante_${NUMERO}.pdf`);

  const resultado = page.getByRole("region", { name: `Último radicado guardado ${NUMERO}` });
  await expect(resultado).toBeInViewport();
  await expect(page.getByText("PIN-SINTETICO")).toHaveCount(0);
  await expect(page.getByLabel(/Dependencia de destino/)).toHaveValue("");

  const otraDescarga = page.waitForEvent("download");
  await resultado.getByRole("button", { name: "Descargar comprobante otra vez" }).click();
  await otraDescarga;
  expect(envios).toBe(1);
  await assertNoHorizontalOverflow(page);
});

test("radicación con Enter envía el nombre unificado sin errores", async ({ page }) => {
  const errores = [];
  page.on("pageerror", (error) => errores.push(error.message));
  await abrir(page, ADMIN_USER);
  let cuerpo = "";
  await page.route("**/api/radicados", (route) => {
    cuerpo = route.request().postDataBuffer().toString("utf8");
    return route.fulfill({ json: { success: true, radicado: NUMERO, tipo_comunicacion: "Externa" } });
  });
  await completar(page);
  await page.locator("#archivo-soporte").setInputFiles({
    name: "solicitud.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.from("%PDF-1.4"),
  });
  const nombre = page.getByLabel(/Nombre completo del remitente/);
  await nombre.fill("");
  await nombre.pressSequentially("gLORIA DE LA CRUZ");
  await nombre.press("Enter");
  await expect(
    page.getByRole("region", { name: `Último radicado guardado ${NUMERO}` }),
  ).toBeFocused();
  expect(cuerpo).toContain("Gloria de la Cruz");
  expect(cuerpo).not.toContain("gLORIA");
  await expect(nombre).toHaveValue("");
  expect(errores).toEqual([]);
});

test("el menú conserva una sola fila en ventanas medianas", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop", "Usa anchos propios; basta un proyecto.");
  for (const ancho of [768, 930, 1023]) {
    await page.setViewportSize({ width: ancho, height: 900 });
    await abrir(page, ADMIN_USER);
    const centros = await page.locator(".app-nav-links > *").evaluateAll((elementos) =>
      elementos.map((elemento) => {
        const caja = elemento.getBoundingClientRect();
        return Math.round(caja.top + caja.height / 2);
      }),
    );
    expect(Math.max(...centros) - Math.min(...centros)).toBeLessThanOrEqual(1);
    // Un nombre en dos líneas no debe dejar un hueco que corra al vecino.
    const anchos = await page.locator(".app-nav-links > a").evaluateAll((enlaces) =>
      enlaces.map((enlace) => enlace.getBoundingClientRect().width),
    );
    expect(Math.max(...anchos) - Math.min(...anchos)).toBeLessThanOrEqual(1);
    await assertNoHorizontalOverflow(page);
  }
});
