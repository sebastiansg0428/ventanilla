import { test, expect } from "@playwright/test";
import {
  ADMIN_USER,
  assertAllowedCalls,
  assertNoHorizontalOverflow,
  assertVisibleFocus,
  assertWithinViewport,
  mockApi,
} from "./fixtures.js";

const DASHBOARD_CALLS = [
  /^GET \/api\/auth\/me$/,
  /^GET \/api\/dashboard\/indicadores\?/,
  /^GET \/api\/dashboard\/opciones-exportacion$/,
];

// Reemplaza solo los indicadores; las demás rutas siguen en mockApi.
async function mockIndicadores(page, indicadores, distribuciones) {
  await page.route("**/api/dashboard/indicadores?**", (route) =>
    route.fulfill({
      contentType: "application/json",
      body: JSON.stringify({
        success: true,
        filtros: { desde: "2026-12-01", hasta: "2026-12-10" },
        indicadores,
        distribuciones,
      }),
    }),
  );
}

test("dashboard administrativo conserva indicadores, filtros y distribuciones", async ({ page }) => {
  const calls = await mockApi(page, { user: ADMIN_USER });
  await page.goto("/dashboard.html");

  await expect(page.getByRole("heading", { name: "Dashboard de indicadores" })).toBeVisible();
  await expect(page.getByText("Radicados recibidos", { exact: true })).toBeVisible();
  await expect(page.locator(".dashboard-atencion .dashboard-indicador--vencidos")).toHaveCSS(
    "box-shadow",
    /rgb\(220, 38, 38\)/,
  );
  await expect(
    page.locator(".dashboard-distribucion").getByText("Oficina de Planeación"),
  ).toBeVisible();
  await expect(page.getByRole("link", { name: "Ver radicados" })).toHaveCount(8);
  await expect(page.getByLabel("Desde")).toBeVisible();
  await assertVisibleFocus(page, page.getByRole("button", { name: "Actualizar indicadores" }));
  await assertNoHorizontalOverflow(page);
  assertAllowedCalls(calls, DASHBOARD_CALLS);
});

test("dashboard resiste nombres largos, muchas dependencias y cifras altas", async ({ page }) => {
  await mockApi(page, { user: ADMIN_USER });
  await mockIndicadores(
    page,
    {
      total: 12480, pendientes: 4210, respondidos: 5030, entregados: 3239, por_vencer: 318,
      vencidos: 1204, traslados_pendientes: 45, respuestas_externas: 2876,
    },
    {
      estados: [{ etiqueta: "Respondido", valor: 5030 }, { etiqueta: "En trámite", valor: 4210 }],
      comunicaciones: [{ etiqueta: "Externa", valor: 9000 }, { etiqueta: "Interna", valor: 3480 }],
      dependencias: Array.from({ length: 14 }, (_, i) => ({
        etiqueta: `Secretaría sintética de Planeación, Infraestructura y Desarrollo Territorial ${i + 1}`,
        valor: 2000 - i * 120,
      })),
    },
  );
  await page.goto("/dashboard.html");
  const desplegar = page.getByRole("button", { name: "Ver las 14" });
  await assertVisibleFocus(page, desplegar);
  await desplegar.press("Enter");
  await expect(page.locator(".dashboard-distribucion").nth(2).locator("li")).toHaveCount(14);
  await page.getByText("Filtrar el informe").click();
  await expect(page.getByLabel("Evento de auditoría")).toBeVisible();
  for (const articulo of await page.locator("article").all()) {
    await assertWithinViewport(page, articulo);
  }
  await assertNoHorizontalOverflow(page);
});

test("dashboard sin radicados orienta y no usa colores de alerta", async ({ page }) => {
  await mockApi(page, { user: ADMIN_USER });
  await mockIndicadores(
    page,
    {
      total: 0, pendientes: 0, respondidos: 0, entregados: 0, por_vencer: 0,
      vencidos: 0, traslados_pendientes: 0, respuestas_externas: 0,
    },
    { estados: [], comunicaciones: [], dependencias: [] },
  );
  await page.goto("/dashboard.html");
  await expect(page.getByText(/No se recibieron radicados con estos filtros/)).toBeVisible();
  await expect(page.locator(".dashboard-avance")).toHaveCount(0);
  await expect(page.locator(".dashboard-atencion .dashboard-indicador--vencidos")).toHaveCSS(
    "box-shadow",
    /rgb\(148, 163, 184\)/,
  );
  await assertNoHorizontalOverflow(page);
});

test("dashboard muestra el error y permite reintentar", async ({ page }) => {
  await mockApi(page, { user: ADMIN_USER });
  let falla = true;
  await page.route("**/api/dashboard/indicadores?**", (route) =>
    falla
      ? route.fulfill({
          status: 500,
          contentType: "application/json",
          body: JSON.stringify({
            success: false,
            message: "No se pudieron consultar los indicadores.",
          }),
        })
      : route.fallback(),
  );
  await page.goto("/dashboard.html");
  const reintentar = page.getByRole("button", { name: "Reintentar" });
  await expect(page.getByText("No se pudieron consultar los indicadores.")).toBeVisible();
  await assertVisibleFocus(page, reintentar);
  await assertNoHorizontalOverflow(page);
  falla = false;
  await reintentar.click();
  await expect(page.getByText("Radicados recibidos", { exact: true })).toBeVisible();
});

test("«Ver radicados» lleva la dependencia y el tipo a la consulta", async ({ page }) => {
  await mockApi(page, { user: ADMIN_USER });
  await page.goto("/dashboard.html?desde=2026-12-01&hasta=2026-12-10");
  await page.locator("#dashboard-dependencia").selectOption({ label: "Talento Humano" });
  await page.locator("#dashboard-tipo-comunicacion").selectOption("externa");
  await expect(page.getByText(/Talento Humano · Comunicación externa/)).toBeVisible();
  await page
    .locator(".dashboard-indicador--vencidos")
    .getByRole("link", { name: "Ver radicados" })
    .click();
  await expect(page).toHaveURL(/consultar\.html\?.*dependencia_id=3&tipo_comunicacion=externa/);
  await expect(page.getByRole("button", { name: /Dependencia destino: Talento Humano/ })).toBeVisible();
  await expect(page.getByRole("button", { name: /Tipo: Externa/ })).toBeVisible();
  await assertNoHorizontalOverflow(page);
});
