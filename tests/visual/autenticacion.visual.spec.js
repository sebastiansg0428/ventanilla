import { test, expect } from "@playwright/test";
import {
  ADMIN_USER,
  assertAllowedCalls,
  assertNoHorizontalOverflow,
  assertVisibleFocus,
  assertWithinViewport,
  mockApi,
} from "./fixtures.js";

test("login conserva formulario, foco y ausencia de overflow", async ({ page }) => {
  const calls = await mockApi(page, { user: ADMIN_USER });
  await page.goto("/login.html");
  await expect(page.getByRole("heading", { name: "Bienvenido de nuevo" })).toBeVisible();
  const form = page.locator(".auth-form");
  await expect(form).toBeVisible();
  await assertWithinViewport(page, form);
  await assertVisibleFocus(page, page.getByLabel("Correo electrónico"));
  await assertNoHorizontalOverflow(page);
  assertAllowedCalls(calls, [/^GET \/api\/auth\/me$/]);
});

test("gestión de usuarios conserva tabla, controles y foco", async ({ page }) => {
  const calls = await mockApi(page, { user: ADMIN_USER });
  await page.goto("/registro_usuario.html");
  await expect(page.getByRole("heading", { name: "Gestión de usuarios" })).toBeVisible();
  await expect(page.locator("#tabla-usuarios")).toBeVisible();
  await assertWithinViewport(page, page.locator("#tabla-usuarios"));
  await assertVisibleFocus(page, page.getByRole("button", { name: "Registrar usuario" }));
  await assertNoHorizontalOverflow(page);
  assertAllowedCalls(calls, [/^GET \/api\/auth\/me$/, /^GET \/api\/usuarios(?:\?.*)?$/, /^GET \/api\/dependencias(?:\?.*)?$/]);
});

test("catálogos conserva pestañas, tabla y formulario", async ({ page }) => {
  const calls = await mockApi(page, { user: ADMIN_USER });
  await page.goto("/catalogos.html");
  await expect(page.getByRole("heading", { name: "Gestión de catálogos" })).toBeVisible();
  await expect(page.getByRole("tab", { name: /Dependencias/ })).toBeVisible();
  await expect(page.locator("#tabla-catalogos")).toBeVisible();
  const nuevo = page.getByRole("button", { name: /Nueva dependencia/ });
  await expect(nuevo).toHaveAttribute("aria-expanded", "false");
  await nuevo.click();
  await expect(nuevo).toHaveAttribute("aria-expanded", "true");
  await expect(page.getByRole("heading", { name: "Nueva dependencia" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(nuevo).toHaveAttribute("aria-expanded", "false");
  const validarTabla = async (columnasEsperadas) => {
    const tabla = page.locator("#tabla-catalogos");
    await expect(tabla).toBeVisible();
    const medidas = await tabla.locator("tbody tr").evaluateAll((filasTabla) =>
      filasTabla.map((fila) => ({
        celdas: Array.from(fila.cells, (celda) => ({
          ancho: celda.getBoundingClientRect().width,
          texto: celda.textContent.trim(),
        })),
        etiquetas: Array.from(
          fila.querySelectorAll(
            ".catalog-code-badge, .catalog-category-badge, .catalog-term-badge, .catalog-status",
          ),
          (etiqueta) => {
            const rango = document.createRange();
            rango.selectNodeContents(etiqueta);
            return {
              texto: etiqueta.textContent.trim(),
              lineas: rango.getClientRects().length,
              ancho: etiqueta.getBoundingClientRect().width,
            };
          },
        ),
      })),
    );
    expect(medidas.length).toBeGreaterThan(0);
    for (const fila of medidas) {
      expect(fila.celdas).toHaveLength(columnasEsperadas);
      for (const celda of fila.celdas) {
        expect(celda.ancho).toBeGreaterThan(90);
        expect(celda.texto).not.toBe("");
      }
      for (const etiqueta of fila.etiquetas) {
        expect(etiqueta.texto).not.toBe("");
        expect(etiqueta.ancho).toBeGreaterThan(0);
        expect(etiqueta.lineas).toBe(1);
      }
    }
    const contenedorDesplazable = tabla.locator("xpath=..");
    await assertWithinViewport(page, contenedorDesplazable);
    const desplazamiento = await contenedorDesplazable.evaluate((elemento) => ({
      clientWidth: elemento.clientWidth,
      scrollWidth: elemento.scrollWidth,
      overflowX: getComputedStyle(elemento).overflowX,
    }));
    expect(["auto", "scroll"]).toContain(desplazamiento.overflowX);
    expect(desplazamiento.scrollWidth).toBeGreaterThanOrEqual(desplazamiento.clientWidth);
    await assertNoHorizontalOverflow(page);
  };

  await validarTabla(3);
  await page.getByRole("tab", { name: "Tipos de trámite" }).click();
  await validarTabla(6);
  assertAllowedCalls(calls, [/^GET \/api\/auth\/me$/, /^GET \/api\/dependencias(?:\?.*)?$/, /^GET \/api\/tipos-tramite(?:\?.*)?$/]);
});

test("reglas de respuesta conserva las cinco columnas y el historial legible", async ({ page }) => {
  const calls = await mockApi(page, { user: ADMIN_USER });
  await page.goto("/catalogos.html");
  await page.getByRole("tab", { name: "Tipos de trámite" }).click();
  await page.getByRole("button", { name: "Actualizar plazo" }).click();

  const panel = page.locator(".catalog-term-panel");
  const tabla = page.locator("#tabla-terminos-legales");
  await expect(panel).toBeVisible();
  await expect(tabla).toBeVisible();
  await expect(page.getByRole("heading", { name: "Actualizar plazo: Petición general" })).toBeVisible();

  const encabezados = await tabla.locator("thead th").evaluateAll((nodos) =>
    nodos.map((nodo) => {
      const rango = document.createRange();
      rango.selectNodeContents(nodo);
      return {
        texto: nodo.textContent.trim(),
        lineas: rango.getClientRects().length,
      };
    }),
  );
  expect(encabezados).toHaveLength(5);
  expect(encabezados.map(({ texto }) => texto)).toEqual([
    "Días",
    "Tipo",
    "Fundamento legal",
    "Vigente desde",
    "Vigente hasta",
  ]);

  const filas = await tabla.locator("tbody tr").evaluateAll((nodos) =>
    nodos.map((fila) =>
      Array.from(fila.cells, (celda) => ({
        ancho: celda.getBoundingClientRect().width,
        texto: celda.textContent.trim(),
      })),
    ),
  );
  expect(filas.length).toBeGreaterThan(0);
  for (const fila of filas) {
    expect(fila).toHaveLength(5);
    for (const celda of fila) {
      expect(celda.ancho).toBeGreaterThan(60);
      expect(celda.texto).not.toBe("");
    }
  }

  const contenedor = tabla.locator("xpath=..");
  await assertWithinViewport(page, contenedor);
  const desplazamiento = await contenedor.evaluate((elemento) => ({
    clientWidth: elemento.clientWidth,
    scrollWidth: elemento.scrollWidth,
    overflowX: getComputedStyle(elemento).overflowX,
  }));
  expect(["auto", "scroll"]).toContain(desplazamiento.overflowX);
  expect(desplazamiento.scrollWidth).toBeGreaterThanOrEqual(desplazamiento.clientWidth);
  await assertNoHorizontalOverflow(page);
  assertAllowedCalls(calls, [
    /^GET \/api\/auth\/me$/,
    /^GET \/api\/dependencias(?:\?.*)?$/,
    /^GET \/api\/tipos-tramite(?:\?.*)?$/,
    /^GET \/api\/terminos-legales\?tipo_tramite_id=1$/,
  ]);
});

test("estado de sesión no disponible muestra error accesible", async ({ page }) => {
  const calls = await mockApi(page, { sessionError: true });
  await page.goto("/registro_usuario.html");
  await expect(page.locator('[data-state="error"]')).toContainText("Sesión visual no disponible");
  await assertNoHorizontalOverflow(page);
  assertAllowedCalls(calls, [/^GET \/api\/auth\/me$/]);
});
