import { test, expect } from "@playwright/test";
import {
  ADMIN_USER,
  assertAllowedCalls,
  assertNoHorizontalOverflow,
  assertVisibleFocus,
  mockApi,
} from "./fixtures.js";

const DASHBOARD_CALLS = [
  /^GET \/api\/auth\/me$/,
  /^GET \/api\/dashboard\/indicadores\?/,
  /^GET \/api\/dashboard\/opciones-exportacion$/,
];

test("dashboard administrativo conserva indicadores, filtros y distribuciones", async ({ page }) => {
  const calls = await mockApi(page, { user: ADMIN_USER });
  await page.goto("/dashboard.html");

  await expect(page.getByRole("heading", { name: "Dashboard de indicadores" })).toBeVisible();
  await expect(page.locator(".dashboard-intro")).toHaveCSS("border-top-width", "4px");
  await expect(page.locator(".dashboard-intro")).toHaveCSS(
    "border-top-color",
    "rgb(29, 78, 216)",
  );
  await expect(page.getByText("Radicados recibidos")).toBeVisible();
  await expect(
    page.locator(".dashboard-distribucion").getByText("Oficina de Planeación"),
  ).toBeVisible();
  await expect(page.getByRole("link", { name: "Ver radicados" }).first()).toBeVisible();
  await expect(page.getByLabel("Desde")).toBeVisible();
  await assertVisibleFocus(page, page.getByRole("button", { name: "Actualizar indicadores" }));
  await assertNoHorizontalOverflow(page);
  assertAllowedCalls(calls, DASHBOARD_CALLS);
});
