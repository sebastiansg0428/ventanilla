import { test, expect } from "@playwright/test";
import {
  ADMIN_USER,
  DETALLES,
  RESPUESTAS,
  FUNCIONARIO_USER,
  assertAllowedCalls,
  assertNoHorizontalOverflow,
  assertVisibleFocus,
  assertWithinViewport,
  mockApi,
} from "./fixtures.js";

const CONSULTA_CALLS = [
  /^GET \/api\/auth\/me$/,
  /^GET \/api\/radicados\?/, 
  /^GET \/api\/dependencias(?:\?.*)?$/,
  /^GET \/api\/alertas\?/,
  /^GET \/api\/traslados(?:\/dependencias|\?).*$/,
  /^GET \/api\/respuestas-internas\?/,
];

async function assertResultadoCards(page) {
  const grupo = page.locator(".entregas-resultado");
  const opciones = grupo.locator(".entregas-resultado__opcion");
  await expect(opciones).toHaveCount(3);
  const columnas = await grupo.locator(".entregas-resultado__opciones").evaluate((element) =>
    getComputedStyle(element).gridTemplateColumns.trim().split(/\s+/).length);
  expect(columnas).toBe(page.viewportSize().width <= 640 ? 1 : 2);
  const metricas = await opciones.evaluateAll((elements) => elements.map((element) => {
    const caja = element.getBoundingClientRect();
    const textos = [...element.querySelectorAll("strong, small")];
    return {
      overflow: element.scrollWidth > element.clientWidth + 1,
      textoFuera: textos.some((texto) => {
        const textoCaja = texto.getBoundingClientRect();
        return textoCaja.left < caja.left - 1 || textoCaja.right > caja.right + 1;
      }),
    };
  }));
  expect(metricas).toEqual([
    { overflow: false, textoFuera: false },
    { overflow: false, textoFuera: false },
    { overflow: false, textoFuera: false },
  ]);
  await expect(opciones.nth(0)).toContainText("La respuesta fue enviada; no significa que haya sido recibida.");
  await expect(opciones.nth(1)).toContainText("No fue posible entregar la respuesta.");
  await expect(opciones.nth(2)).toContainText("El destinatario recibió la respuesta.");
}

test("consulta conserva tarjetas, filtros, tabla y navegación por teclado", async ({ page }) => {
  const calls = await mockApi(page, { user: ADMIN_USER });
  await page.goto("/consultar.html");
  await expect(page.getByRole("heading", { name: "Consultar radicados" })).toBeVisible();
  await expect(page.locator("#tabla-radicados")).toBeVisible();
  await expect(page.locator(".dashboard-cards")).toBeVisible();
  await assertWithinViewport(page, page.locator("#tabla-radicados"));
  await assertVisibleFocus(page, page.getByLabel("Buscar radicados"));
  await assertNoHorizontalOverflow(page);
  assertAllowedCalls(calls, CONSULTA_CALLS);
});

test("FE-097: la fila operativa se lee sin partir el número y marca el plazo vencido", async ({ page }) => {
  const calls = await mockApi(page, { user: ADMIN_USER, vencido: true });
  await page.goto("/consultar.html");
  const numero = page.getByRole("button", { name: "RAD-20261124-0001" });
  await expect(numero).toBeVisible();
  const lineasNumero = await numero.evaluate((boton) => {
    const rango = document.createRange();
    rango.selectNodeContents(boton);
    return rango.getClientRects().length;
  });
  expect(lineasNumero).toBe(1);
  const fila = page.locator("#tabla-radicados tbody tr");
  const lineasAsunto = await fila.locator(".radicado-asunto").evaluate((asunto) =>
    Math.round(asunto.getBoundingClientRect().height / parseFloat(getComputedStyle(asunto).lineHeight)));
  expect(lineasAsunto).toBeLessThanOrEqual(2);
  await expect(fila).toContainText("Para: Oficina de Planeación");
  await expect(fila).toContainText("Vencido (3 días)");
  const franja = page.viewportSize().width < 768 ? fila : fila.locator("td").first();
  await expect(franja).toHaveCSS("box-shadow", "rgb(220, 38, 38) 4px 0px 0px 0px inset");
  const sobrante = await page.locator("#resultados-radicados").evaluate((region) =>
    region.scrollWidth - region.clientWidth);
  expect(sobrante).toBeLessThanOrEqual(0);
  await page.getByRole("link", { name: "Ver alertas por dependencia" }).click();
  await expect(page.getByRole("heading", { name: "Alertas por dependencia" })).toBeInViewport();
  await assertNoHorizontalOverflow(page);
  assertAllowedCalls(calls, CONSULTA_CALLS);
});

test("buscador confirma el texto y separa el alcance de dependencia", async ({ page }) => {
  const calls = await mockApi(page, { user: ADMIN_USER });
  await page.goto("/consultar.html");
  const busqueda = page.getByLabel("Buscar radicados");
  await busqueda.fill("Talento");
  await expect(busqueda).toHaveValue("Talento");
  const sugerencias = page.getByRole("listbox", { name: "Sugerencias de dependencias" });
  await expect(sugerencias).toBeVisible();
  await expect(sugerencias.getByRole("option")).toHaveCount(1);
  await expect(sugerencias).toHaveCSS("background-color", "rgb(255, 255, 255)");
  await expect(sugerencias.getByRole("option")).toHaveCSS(
    "background-color",
    "rgb(255, 255, 255)",
  );
  await expect(page.locator("datalist")).toHaveCount(0);
  expect(calls.filter((llamada) => llamada.includes("/api/radicados?") && llamada.includes("busqueda=Talento+Humano"))).toHaveLength(0);
  await busqueda.fill("Talento Humano");
  await expect(busqueda).toHaveValue("Talento Humano");
  await page.getByRole("button", { name: "Buscar", exact: true }).click();
  await expect.poll(() => calls.filter((llamada) => llamada.includes("/api/radicados?") && llamada.includes("busqueda=Talento+Humano")).length).toBe(1);
  await expect(page.getByLabel("Buscar dependencia en")).toHaveValue("todos");
  await page.getByLabel("Buscar dependencia en").selectOption("enviados");
  await expect.poll(() => calls.some((llamada) => llamada.includes("alcance_dependencia=enviados"))).toBe(true);
  await expect(page.getByText("Aplicado: Enviados / remitente")).toBeVisible();
  await assertNoHorizontalOverflow(page);
  assertAllowedCalls(calls, CONSULTA_CALLS);
});

test("alertas muestran cinco resultados por página y controles arriba y abajo", async ({ page }) => {
  const calls = await mockApi(page, { user: ADMIN_USER, alertas: 6 });
  await page.goto("/consultar.html");
  await page.getByLabel("Dependencia", { exact: true }).selectOption("8");
  await expect(page.getByText("6 alertas encontradas. Mostrando 5.")).toBeVisible();
  const navegaciones = page.getByRole("navigation", { name: /Paginación de alertas/ });
  await expect(navegaciones).toHaveCount(2);
  await expect(navegaciones.first()).toContainText("Página 1 de 2");
  await expect(navegaciones.first()).toContainText("Mostrando 1-5 de 6 alertas");
  await expect(navegaciones.last()).toContainText("Página 1 de 2");
  await navegaciones.first().getByRole("button", { name: "Siguientes" }).click();
  await expect(navegaciones.first()).toContainText("Página 2 de 2");
  await expect(page.getByText("RAD-ALERTA-VISUAL-06")).toBeVisible();
  expect(calls.some((llamada) => llamada.includes("/api/alertas?") && llamada.includes("limite=5"))).toBe(true);
  await assertNoHorizontalOverflow(page);
  assertAllowedCalls(calls, CONSULTA_CALLS);
});

test("funcionario conserva solo la búsqueda básica", async ({ page }) => {
  const calls = await mockApi(page, { user: FUNCIONARIO_USER });
  await page.goto("/consultar.html");
  await expect(page.getByLabel("Buscar dependencia en")).toHaveCount(0);
  await expect(page.getByLabel("Buscar radicados")).toHaveAttribute(
    "placeholder",
    "Buscar por número de radicado, nombre del remitente, CC o NIT…",
  );
  await page.getByLabel("Buscar radicados").fill("Talento Humano");
  await expect(page.getByRole("listbox", { name: "Sugerencias de dependencias" }))
    .toHaveCount(0);
  await page.getByRole("button", { name: "Buscar", exact: true }).click();
  await expect.poll(() => calls.some(
    (llamada) => llamada.includes("/api/radicados?") &&
      llamada.includes("busqueda=Talento+Humano"),
  )).toBe(true);
  expect(calls.some(
    (llamada) => llamada.includes("/api/radicados?") &&
      (llamada.includes("alcance_dependencia=") ||
        llamada.includes("dependencia_busqueda_id=")),
  )).toBe(false);
  assertAllowedCalls(calls, CONSULTA_CALLS);
});

test("FE-099: el funcionario recorre sus tres pestañas con la bandeja operativa", async ({ page }) => {
  const calls = await mockApi(page, { user: FUNCIONARIO_USER, vencido: true, alertas: 6, pendingInternas: 2 });
  await page.goto("/consultar.html");
  const fila = page.locator("#tabla-radicados tbody tr");
  await expect(fila).toContainText("Vencido (3 días)");
  await expect(fila.locator(".radicado-asunto")).toBeVisible();
  await expect(fila).not.toContainText("Para:");
  await expect(fila.locator("td").last().getByRole("button")).toHaveText(["Responder", "Solicitar traslado", "Ver comprobante"]);
  const franja = page.viewportSize().width < 768 ? fila : fila.locator("td").first();
  await expect(franja).toHaveCSS("box-shadow", "rgb(220, 38, 38) 4px 0px 0px 0px inset");
  const etiqueta = await page.getByText("Buscar radicados", { exact: true }).boundingBox();
  const campo = await page.getByLabel("Buscar radicados").boundingBox();
  expect(etiqueta.y + etiqueta.height).toBeLessThanOrEqual(campo.y);
  const sobrante = await page.locator("#resultados-radicados").evaluate((region) =>
    region.scrollWidth - region.clientWidth);
  expect(sobrante).toBeLessThanOrEqual(0);
  await assertNoHorizontalOverflow(page);
  await page.getByRole("link", { name: "Ver alertas por dependencia" }).click();
  await expect(page.getByRole("heading", { name: "Alertas por dependencia" })).toBeInViewport();
  await expect(page.getByLabel("Dependencia", { exact: true })).toBeDisabled();

  const internas = page.getByRole("tab", { name: /Respuestas internas/ });
  await assertVisibleFocus(page, internas);
  await internas.click();
  await expect(internas).toHaveCSS("box-shadow", "rgb(29, 78, 216) 0px -3px 0px 0px inset");
  await expect(page.getByRole("heading", { name: "RAD-20261124-0001" })).toBeVisible();
  await assertWithinViewport(page, page.locator(".internas-bandeja"));
  await assertNoHorizontalOverflow(page);

  await page.getByRole("tab", { name: "Traslados" }).click();
  await expect(page.getByText("Sin traslados pendientes")).toBeVisible();
  await expect(page.getByRole("button", { name: "Resolver traslado" })).toHaveCount(0);
  await assertWithinViewport(page, page.locator(".traslados-panel"));
  await assertNoHorizontalOverflow(page);
  assertAllowedCalls(calls, CONSULTA_CALLS);
});

test("FE-100: el funcionario ve el radicado y el plazo al solicitar un traslado", async ({ page }) => {
  const calls = await mockApi(page, { user: FUNCIONARIO_USER, vencido: true });
  await page.goto("/consultar.html");
  await page.getByRole("button", { name: "Solicitar traslado" }).click();
  const modal = page.getByRole("dialog", { name: /Solicitar traslado/ });
  await expect(modal.getByRole("region", { name: "Radicado a trasladar" })).toContainText("Vencido (3 días)");
  await modal.getByLabel("Dependencia sugerida").selectOption("3");
  const motivo = modal.getByLabel("Motivo de la solicitud");
  await motivo.fill("El trámite corresponde a otra dependencia.");
  await assertVisibleFocus(page, motivo);
  const enviar = modal.getByRole("button", { name: "Enviar solicitud a Ventanilla" });
  await expect(enviar).toBeEnabled();
  await expect(enviar).toHaveCSS("background-color", "rgb(29, 78, 216)");
  await expect(enviar).toBeInViewport({ ratio: 1 });
  const sobrante = await modal.locator(".modal-content").evaluate((zona) => zona.scrollWidth - zona.clientWidth);
  expect(sobrante).toBeLessThanOrEqual(0);
  await assertWithinViewport(page, modal);
  await assertNoHorizontalOverflow(page);
  await modal.getByRole("button", { name: "Cancelar" }).click();
  await expect(modal).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Solicitar traslado" })).toBeFocused();

  await page.route("**/api/radicados/*/traslados", (route) => route.fulfill({
    status: 201,
    contentType: "application/json",
    body: JSON.stringify({ success: true, traslado: { id: 1, estado: "pendiente", numero_radicado: "RAD-20261124-0001" } }),
  }));
  await page.getByRole("button", { name: "Solicitar traslado" }).click();
  await modal.getByLabel("Dependencia sugerida").selectOption("3");
  await motivo.fill("El trámite corresponde a otra dependencia.");
  await enviar.click();
  await expect(page.getByText(/Solicitud de traslado confirmada/)).toBeVisible();
  await expect(modal).toHaveCount(0);
  await expect(page.getByRole("button", { name: "RAD-20261124-0001" })).toBeFocused();
  assertAllowedCalls(calls, [...CONSULTA_CALLS, /^GET \/api\/radicados\/[^/]+\/traslados\/resumen$/]);
});

test("consulta distingue estado global, respuesta y dependencia responsable", async ({ page }) => {
  const calls = await mockApi(page, { user: ADMIN_USER, groupedGlobal: true });
  await page.goto("/consultar.html");
  const fila = page.getByRole("button", { name: /RAD-GLOBAL-VISUAL-0046/ }).first().locator("xpath=ancestor::tr");
  const estado = fila.locator(".estado-global");
  await expect(estado).toHaveText("Respondido");
  await expect(estado).toHaveClass(/estado-global/);
  await expect(estado).toHaveAttribute("aria-label", "Estado global de RAD-GLOBAL-VISUAL-0046");
  await expect(estado).toHaveCSS("background-color", "rgb(241, 245, 249)");
  await expect(estado).toHaveCSS("border-color", "rgb(203, 213, 225)");
  await expect(estado).toHaveCSS("border-radius", "8px");
  await expect(estado).toHaveCSS("color", "rgb(51, 65, 85)");
  await expect(fila.locator(".semaforo--verde")).toContainText("Completado");
  await fila.getByText(/Ver seguimiento de 3 dependencias/).click();
  const seguimiento = page.getByRole("group", { name: "Seguimiento por dependencia de RAD-GLOBAL-VISUAL-0046" });
  await expect(seguimiento).toBeVisible();
  const [anchoPanel, anchoTabla] = await Promise.all([seguimiento, page.locator("#tabla-radicados")]
    .map((elemento) => elemento.evaluate((nodo) => nodo.getBoundingClientRect().width)));
  expect(anchoPanel).toBeGreaterThan(anchoTabla * 0.85);
  await assertWithinViewport(page, seguimiento);
  const respondido = seguimiento.locator(".seguimiento-estado--respondido");
  await expect(respondido).toHaveText("Respondido");
  await expect(respondido).toHaveCSS("background-color", "rgb(209, 250, 229)");
  await expect(respondido).toHaveCSS("color", "rgb(6, 95, 70)");
  const enterado = seguimiento.locator(".seguimiento-estado--enterado");
  await expect(enterado).toHaveText("Enterado");
  await expect(enterado).toHaveCSS("background-color", "rgb(237, 233, 254)");
  await expect(enterado).toHaveCSS("color", "rgb(91, 33, 182)");
  const insignia = seguimiento.locator(".seguimiento-global__responsable-badge");
  await expect(insignia).toHaveText("Responsable");
  await expect(insignia).toHaveCSS("background-color", "rgb(29, 78, 216)");
  await expect(insignia).toHaveCSS("color", "rgb(255, 255, 255)");
  await assertNoHorizontalOverflow(page);
  assertAllowedCalls(calls, CONSULTA_CALLS);
});

test("consulta presenta el estado final con la misma etiqueta gris", async ({ page }) => {
  const calls = await mockApi(page, { user: ADMIN_USER, finalState: true });
  await page.goto("/consultar.html");
  const fila = page.getByRole("button", { name: /RAD-20261124-0001/ }).first().locator("xpath=ancestor::tr");
  const estado = fila.locator(".estado-final");
  await expect(estado).toHaveText("Entregado");
  await expect(estado).toHaveAttribute("aria-label", "Estado de RAD-20261124-0001: Entregado");
  await expect(estado).toHaveCSS("background-color", "rgb(241, 245, 249)");
  await expect(estado).toHaveCSS("border-color", "rgb(203, 213, 225)");
  await expect(estado).toHaveCSS("border-radius", "8px");
  await expect(estado).toHaveCSS("color", "rgb(51, 65, 85)");
  await assertNoHorizontalOverflow(page);
  assertAllowedCalls(calls, CONSULTA_CALLS);
});

test("entrega muestra el selector visual de constancia adicional", async ({ page }) => {
  const calls = await mockApi(page, { user: ADMIN_USER, delivery: true });
  await page.goto("/consultar.html");
  const fila = page.getByRole("button", { name: /RAD-GLOBAL-VISUAL-0046/ }).first().locator("xpath=ancestor::tr");
  await fila.getByRole("button", { name: "Ver respuesta" }).click();
  await expect(page.getByText("Respuesta visual de Planeación para validar el registro de entrega.")).toBeVisible();
  await page.getByRole("button", { name: "Ver seguimiento de entrega" }).click();
  await page.getByRole("button", { name: "Registrar envío/entrega" }).click();
  const selector = page.locator(".respuesta-adjuntos-selector");
  await expect(selector).toBeVisible();
  await expect(selector.locator(".respuesta-adjuntos-selector__icono")).toHaveText("PDF");
  await expect(selector.locator(".respuesta-adjuntos-selector__titulo")).toContainText("Constancia de recepción adicional");
  await expect(selector.getByRole("button", { name: "Seleccionar archivos PDF" })).toBeVisible();
  await expect(selector).toContainText("o arrástralos aquí");
  await expect(page.getByRole("radio", { name: /Envío registrado/ })).toBeVisible();
  await expect(page.getByRole("radio", { name: /Intento fallido/ })).toBeVisible();
  await expect(page.getByRole("radio", { name: /Entrega acreditada/ })).toBeVisible();
  await assertResultadoCards(page);
  await expect(page.getByRole("button", { name: "Registrar envío" })).toBeVisible();
  await page.getByRole("radio", { name: /Envío registrado/ }).check();
  await expect(page.getByRole("button", { name: "Registrar envío" })).toBeVisible();
  await page.getByLabel("Canal").selectOption("presencial");
  await expect(page.getByLabel("Lugar de entrega")).toBeVisible();
  await expect(page.getByRole("radio", { name: /Entrega registrada/ })).toBeVisible();
  await expect(page.getByText("Se registró la gestión presencial; esto no acredita que el ciudadano recibió la respuesta.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Registrar entrega" })).toBeVisible();
  await page.getByRole("radio", { name: /Intento fallido/ }).check();
  await expect(page.getByLabel("Motivo del intento fallido (obligatorias)")).toBeVisible();
  await expect(page.getByRole("button", { name: "Registrar intento fallido" })).toBeVisible();
  await expect(page.getByText("0/10 caracteres mínimos")).toBeVisible();
  await page.getByLabel("Canal").selectOption("correo_electronico");
  await expect(page.getByLabel("Correo de destino")).toBeVisible();
  await expect(page.getByRole("radio", { name: /Envío registrado/ })).toBeVisible();
  await page.getByRole("radio", { name: /Entrega acreditada/ }).check();
  await expect(page.getByRole("button", { name: "Acreditar entrega" })).toBeVisible();
  await expect(page.getByText(/Constancia de recepción adjunta pendiente/)).toBeVisible();
  await assertWithinViewport(page, selector);
  await assertNoHorizontalOverflow(page);
  assertAllowedCalls(calls, [
    ...CONSULTA_CALLS,
    /^GET \/api\/radicados\/[^/]+\/respuesta$/,
    /^GET \/api\/radicados\/[^/]+\/entregas\?/,
    /^GET \/api\/radicados\/[^/]+\/entregas\/documentos-respuesta$/,
  ]);
});

test("consulta muestra detalle y permite cerrarlo sin llamadas fuera del contrato", async ({ page }) => {
  const calls = await mockApi(page, { user: ADMIN_USER });
  await page.goto("/consultar.html");
  const detalle = page.getByRole("button", { name: /RAD-20261124-0001/ }).first();
  await expect(detalle).toBeVisible();
  await detalle.click();
  await expect(page.getByRole("dialog", { name: /Detalle del radicado/ })).toBeVisible();
  await assertNoHorizontalOverflow(page);
  await page.getByRole("button", { name: /Cerrar detalle/ }).click();
  await expect(page.getByRole("dialog", { name: /Detalle del radicado/ })).toBeHidden();
  assertAllowedCalls(calls, [
    ...CONSULTA_CALLS,
    /^GET \/api\/radicados\/[^/]+\/documentos$/,
    /^GET \/api\/radicados\/[^/]+\/historial\?/,
    /^GET \/api\/radicados\/[^/]+\/traslados\/resumen$/,
  ]);
});

for (const caso of Object.keys(DETALLES)) {
  test(`el detalle distribuye un radicado ${caso} sin desbordarse`, async ({ page }, testInfo) => {
    await mockApi(page, { user: ADMIN_USER, detalle: caso });
    await page.goto("/consultar.html");
    await page.getByRole("button", { name: /RAD-20261124-0001/ }).first().click();
    const modal = page.getByRole("dialog", { name: /Detalle del radicado/ });
    await expect(modal.getByRole("button", { name: "Ver Anexo.pdf" })).toBeVisible();
    await expect(modal.getByRole("button", { name: "Cargar eventos anteriores" })).toBeVisible();
    await assertWithinViewport(page, modal);
    await assertNoHorizontalOverflow(page);

    const contenido = modal.locator(".modal-content");
    const lateral = modal.locator(".detalle-lateral");
    for (const zona of [contenido, lateral]) {
      expect(await zona.evaluate((nodo) => nodo.scrollWidth <= nodo.clientWidth)).toBe(true);
    }
    const cajaLateral = await lateral.boundingBox();
    const cajaPrincipal = await modal.locator(".detalle-principal").boundingBox();
    const dosColumnas = page.viewportSize().width >= 900;
    if (dosColumnas) {
      expect(cajaLateral.x).toBeGreaterThan(cajaPrincipal.x + cajaPrincipal.width);
    } else {
      expect(cajaPrincipal.y).toBeGreaterThanOrEqual(cajaLateral.y + cajaLateral.height);
    }
    await testInfo.attach(`detalle-${caso}`, { body: await page.screenshot(), contentType: "image/png" });

    await contenido.evaluate((nodo) => nodo.scrollTo(0, nodo.scrollHeight));
    await testInfo.attach(`detalle-${caso}-final`, { body: await page.screenshot(), contentType: "image/png" });
    if (dosColumnas) await expect(modal.getByText("Fecha límite", { exact: true }).first()).toBeInViewport();
    await assertVisibleFocus(page, modal.getByRole("button", { name: "Cargar eventos anteriores" }));
    await page.keyboard.press("Escape");
    await expect(modal).toBeHidden();
  });
}

for (const caso of Object.keys(RESPUESTAS)) {
  test(`FE-102: la respuesta ${caso} muestra estado, contenido y documentos sin desbordarse`, async ({ page }, testInfo) => {
    await mockApi(page, { user: ADMIN_USER, respuesta: caso });
    await page.route("**/uploads/respuestas/oficio.pdf", (route) => route.fulfill({
      status: 200, contentType: "application/pdf", body: Buffer.from("%PDF-1.4\n% prueba visual\n"),
    }));
    await page.goto("/consultar.html");
    await page.getByRole("button", { name: "Ver respuesta" }).first().click();
    const modal = page.getByRole("dialog", { name: /Respuesta institucional/ });
    const contenido = modal.locator(".modal-content");
    const ficha = modal.getByRole("complementary", { name: "Estado y datos de la respuesta" });
    const estado = ficha.getByText(RESPUESTAS[caso].estado, { exact: true });
    await expect(estado).toBeInViewport();
    const captura = async (nombre) => testInfo.attach(`respuesta-${caso}-${nombre}`, {
      body: await page.screenshot({ path: testInfo.outputPath(`${nombre}.png`) }), contentType: "image/png",
    });
    const sinDesborde = async () => {
      for (const zona of [contenido, ficha]) {
        expect(await zona.evaluate((nodo) => nodo.scrollWidth <= nodo.clientWidth)).toBe(true);
      }
      await assertWithinViewport(page, modal);
      await assertNoHorizontalOverflow(page);
    };
    await sinDesborde();
    await captura("inicio");

    const dosColumnas = page.viewportSize().width >= 900;
    const cajaFicha = await ficha.boundingBox();
    const cajaContenido = await modal.getByRole("region", { name: "Contenido de la respuesta" }).boundingBox();
    if (dosColumnas) expect(cajaFicha.x).toBeGreaterThan(cajaContenido.x + cajaContenido.width);
    else expect(cajaFicha.y).toBeGreaterThanOrEqual(cajaContenido.y + cajaContenido.height);

    if (caso === "entregada") {
      await expect(modal.getByRole("button", { name: "Publicar respuesta en portal" })).toHaveCount(0);
      await modal.getByRole("button", { name: "Retirar del portal" }).click();
      await expect(modal.getByRole("button", { name: "Cancelar" })).toBeFocused();
      await captura("confirmar-retiro");
      await page.keyboard.press("Escape");
      await expect(modal.getByRole("button", { name: "Retirar del portal" })).toBeFocused();
    }
    if (caso === "interna") {
      await expect(modal.getByText("Portal ciudadano")).toHaveCount(0);
      await modal.getByRole("button", { name: "Ver recepción digital" }).click();
      await expect(modal.getByText("Primera apertura pendiente")).toBeVisible();
      if (dosColumnas) {
        const ocultar = await modal.getByRole("button", { name: "Ocultar recepción digital" }).boundingBox();
        const actualizar = await modal.getByRole("button", { name: "Actualizar recepción digital" }).boundingBox();
        expect(actualizar.y).toBe(ocultar.y);
        expect(ocultar.width).toBeLessThan(260);
      }
    } else {
      await modal.getByRole("button", { name: "Ver seguimiento de entrega" }).click();
      await expect(modal.getByText(/^Seguimiento:/)).toBeVisible();
    }
    if (caso === "entregada") {
      await modal.getByRole("heading", { name: "Envío y entrega de la respuesta" }).scrollIntoViewIfNeeded();
      await captura("seguimiento");
      await expect(modal.getByText("Destinatario", { exact: true })).toHaveCount(2);
      await expect(modal.getByText("Destinatario", { exact: true }).last()).toBeHidden();
      await modal.getByText("Ver datos del registro 33").click();
      await expect(modal.getByText("Destinatario", { exact: true }).last()).toBeVisible();
      await modal.getByText("Ciudadano accedió al portal · 5 veces").click();
      await sinDesborde();
    }
    await contenido.evaluate((nodo) => nodo.scrollTo(0, nodo.scrollHeight));
    await captura("final");
    await sinDesborde();
    if (dosColumnas) await expect(estado).toBeInViewport();
  });
}

test("FE-102: la ficha cabe completa al confirmar el retiro y al mostrar el aviso", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop", "Solo aplica a dos columnas.");
  await page.setViewportSize({ width: 1690, height: 813 });
  await mockApi(page, { user: ADMIN_USER, respuesta: "entregada" });
  await page.route("**/uploads/respuestas/oficio.pdf", (route) => route.fulfill({
    status: 200, contentType: "application/pdf", body: Buffer.from("%PDF-1.4\n% prueba visual\n"),
  }));
  await page.route("**/respuesta/publicacion", (route) => route.fulfill({ json: { success: true } }));
  await page.goto("/consultar.html");
  await page.getByRole("button", { name: "Ver respuesta" }).first().click();
  const modal = page.getByRole("dialog", { name: /Respuesta institucional/ });
  const ficha = modal.getByRole("complementary", { name: "Estado y datos de la respuesta" });
  const oculto = () => ficha.evaluate((nodo) => nodo.scrollHeight - nodo.clientHeight);
  await expect(ficha).toBeVisible();
  expect.soft(await oculto(), "ficha inicial").toBeLessThanOrEqual(0);
  expect(await ficha.locator(".portal-publicacion-fecha").evaluate((nodo) => nodo.getClientRects().length)).toBe(1);
  await modal.getByRole("button", { name: "Retirar del portal" }).click();
  await page.screenshot({ path: testInfo.outputPath("ficha-confirmar.png") });
  expect.soft(await oculto(), "ficha con confirmación").toBeLessThanOrEqual(0);
  await modal.getByRole("button", { name: "Sí, retirar" }).click();
  await expect(modal.getByText("Respuesta retirada del portal ciudadano.")).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath("ficha-aviso.png") });
  expect.soft(await oculto(), "ficha con aviso").toBeLessThanOrEqual(0);
});

test("FE-102: los datos de la respuesta se leen completos en ventanas medianas", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop", "Recorre sus propios anchos.");
  await mockApi(page, { user: ADMIN_USER, respuesta: "entregada" });
  await page.route("**/uploads/respuestas/oficio.pdf", (route) => route.fulfill({
    status: 200, contentType: "application/pdf", body: Buffer.from("%PDF-1.4\n% prueba visual\n"),
  }));
  await page.goto("/consultar.html");
  await page.getByRole("button", { name: "Ver respuesta" }).first().click();
  const modal = page.getByRole("dialog", { name: /Respuesta institucional/ });
  const resumen = modal.getByRole("region", { name: "Resumen de la respuesta" });
  await expect(resumen).toBeVisible();
  for (const width of [600, 641, 700, 768, 860, 899, 900, 1024, 1280]) {
    await page.setViewportSize({ width, height: 700 });
    // Ningún valor de estos datos sintéticos necesita más de una línea.
    const partidos = await resumen.locator(".modal-field p").evaluateAll((valores) => valores
      .filter((valor) => {
        const rango = document.createRange();
        rango.selectNodeContents(valor);
        return rango.getBoundingClientRect().height > parseFloat(getComputedStyle(valor).lineHeight) * 1.8;
      }).map((valor) => valor.textContent));
    expect(partidos, `valores partidos a ${width} px`).toEqual([]);
    await assertWithinViewport(page, modal);
    await assertNoHorizontalOverflow(page);
    if ([700, 860].includes(width)) {
      await resumen.scrollIntoViewIfNeeded();
      await page.screenshot({ path: testInfo.outputPath(`mediana-${width}.png`) });
    }
  }
});

async function abrirFormularioRespuesta(page, opciones = { user: FUNCIONARIO_USER, vencido: true }) {
  const calls = await mockApi(page, opciones);
  await page.goto("/consultar.html");
  await page.getByRole("button", { name: "Responder" }).click();
  const modal = page.getByRole("dialog", { name: /Respuesta institucional/ });
  await expect(modal.getByRole("region", { name: "Radicado a responder" })).toContainText("Vencido (3 días)");
  const sinDesborde = async () => {
    expect(await modal.locator(".modal-content").evaluate((zona) => zona.scrollWidth - zona.clientWidth)).toBeLessThanOrEqual(0);
    await assertWithinViewport(page, modal);
    await assertNoHorizontalOverflow(page);
  };
  return { calls, modal, sinDesborde };
}

const PDF_LARGO = {
  name: "oficio_de_respuesta_con_un_nombre_de_archivo_bastante_largo_para_revision_visual_2026.pdf",
  mimeType: "application/pdf",
  buffer: Buffer.from("%PDF-1.4\n% prueba visual\n"),
};

test("FE-103: el formulario de respuesta guía la redacción sin desbordarse", async ({ page }, testInfo) => {
  const { calls, modal, sinDesborde } = await abrirFormularioRespuesta(page);
  const captura = (nombre) => page.screenshot({ path: testInfo.outputPath(`${nombre}.png`) });
  const enviar = modal.getByRole("button", { name: "Enviar respuesta" });
  await sinDesborde();
  await captura("vacio");

  const plantilla = modal.getByLabel("Plantilla institucional");
  const contenido = modal.getByLabel("Contenido de la respuesta *");
  await plantilla.selectOption("no_procedente");
  await expect(modal.getByText("Completa 2 espacios de la plantilla para poder enviar.")).toBeInViewport();
  await expect(enviar).toBeInViewport({ ratio: 1 });
  await sinDesborde();
  await captura("plantilla");
  await modal.getByRole("button", { name: "Ir al espacio" }).click();
  await expect(contenido).toBeFocused();
  await page.keyboard.type("Motivo sintético.");
  await expect(modal.getByText("Completa 1 espacio de la plantilla para poder enviar.")).toBeVisible();
  await captura("espacio");

  // FE-104: sin PDF, el botón bloqueado lleva a los adjuntos.
  await modal.getByRole("button", { name: "Ir al espacio" }).click();
  await page.keyboard.type("Norma sintética.");
  await expect(modal.getByText("Adjunta al menos un PDF para poder enviar.")).toBeInViewport();
  // Clic real: Playwright espera por defecto a que aria-disabled desaparezca.
  await enviar.click({ force: true });
  const seleccionar = modal.getByRole("button", { name: "Seleccionar archivos PDF" });
  await expect(seleccionar).toBeFocused();
  await expect(seleccionar).toBeInViewport({ ratio: 1 });
  await sinDesborde();
  await captura("sin-pdf");

  await modal.locator("#adjunto-respuesta").setInputFiles(PDF_LARGO);
  await expect(modal.getByText("1 de 5 archivos seleccionados")).toBeVisible();
  await modal.locator(".modal-content").evaluate((zona) => zona.scrollTo(0, zona.scrollHeight));
  await expect(enviar).not.toHaveAttribute("aria-disabled");
  await sinDesborde();
  await captura("adjunto");
  assertAllowedCalls(calls, CONSULTA_CALLS);
});

test("FE-103: reemplazar y descartar piden confirmación sin perder el borrador", async ({ page }, testInfo) => {
  const { calls, modal, sinDesborde } = await abrirFormularioRespuesta(page);
  const captura = (nombre) => page.screenshot({ path: testInfo.outputPath(`${nombre}.png`) });
  const plantilla = modal.getByLabel("Plantilla institucional");
  const contenido = modal.getByLabel("Contenido de la respuesta *");
  await plantilla.selectOption("no_procedente");
  await modal.getByRole("button", { name: "Ir al espacio" }).click();
  await page.keyboard.type("Motivo sintético.");

  await plantilla.selectOption("general");
  const reemplazo = modal.getByRole("group", { name: "¿Reemplazar el texto escrito?" });
  await expect(reemplazo.getByRole("button", { name: "Conservar mi texto" })).toBeFocused();
  await expect(reemplazo.getByRole("button", { name: "Conservar mi texto" })).toBeInViewport({ ratio: 1 });
  await sinDesborde();
  await captura("reemplazo");
  await page.keyboard.press("Enter");
  await expect(plantilla).toBeFocused();
  await expect(plantilla).toHaveValue("no_procedente");

  // Repetir Escape alterna la confirmación; el borrador nunca se pierde.
  await page.keyboard.press("Escape");
  await expect(modal.getByRole("button", { name: "Seguir escribiendo" })).toBeFocused();
  await sinDesborde();
  await captura("descarte");
  for (let i = 0; i < 4; i += 1) await page.keyboard.press("Escape");
  await expect(modal).toBeVisible();
  await expect(contenido).toHaveValue(/Motivo sintético\./);
  const seguir = modal.getByRole("button", { name: "Seguir escribiendo" });
  if (await seguir.isVisible()) await seguir.click();
  await modal.getByRole("button", { name: "Cancelar" }).click();
  await modal.getByRole("button", { name: "Descartar" }).click();
  await expect(modal).toHaveCount(0);
  assertAllowedCalls(calls, CONSULTA_CALLS);
});

test("FE-103: la ficha y el formulario se leen completos en cada ancho", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "desktop", "Recorre sus propios anchos.");
  const { modal, sinDesborde } = await abrirFormularioRespuesta(page);
  const ficha = modal.getByRole("region", { name: "Radicado a responder" });
  const redaccion = modal.getByRole("region", { name: "Redacción" });
  await modal.getByLabel("Plantilla institucional").selectOption("general");
  for (const width of [600, 641, 700, 768, 860, 899, 900, 957, 1024, 1199, 1200, 1280, 1690]) {
    await page.setViewportSize({ width, height: 813 });
    const estrechos = await ficha.locator(".modal-field p").evaluateAll((valores) =>
      valores.filter((valor) => valor.getBoundingClientRect().width < 140).map((valor) => valor.textContent));
    expect(estrechos, `valores aplastados a ${width} px`).toEqual([]);
    const [cajaFicha, cajaRedaccion] = [await ficha.boundingBox(), await redaccion.boundingBox()];
    if (width >= 900) expect(cajaFicha.x).toBeGreaterThan(cajaRedaccion.x + cajaRedaccion.width);
    else expect(cajaRedaccion.y).toBeGreaterThanOrEqual(cajaFicha.y + cajaFicha.height);
    const tituloAdjuntos = await modal.getByText("Adjunta los documentos de la respuesta *").boundingBox();
    expect(tituloAdjuntos.height, `título de adjuntos partido a ${width} px`).toBeLessThan(30);
    await sinDesborde();
    if (width === 957) await modal.locator(".respuesta-grupo--adjuntos").scrollIntoViewIfNeeded();
    if ([700, 860, 957, 1024, 1690].includes(width))
      await page.screenshot({ path: testInfo.outputPath(`ancho-${width}.png`) });
  }
  // En un computador, los adjuntos se alcanzan sin desplazar el formulario.
  await expect(modal.getByRole("button", { name: "Seleccionar archivos PDF" })).toBeInViewport({ ratio: 1 });
});

test("FE-105: el Administrador justifica la excepción sin desbordar el formulario", async ({ page }, testInfo) => {
  const { calls, modal, sinDesborde } = await abrirFormularioRespuesta(page, { user: ADMIN_USER, globalPendiente: true });
  const captura = (nombre) => page.screenshot({ path: testInfo.outputPath(`${nombre}.png`) });
  const grupo = modal.getByRole("group", { name: "Respondes en nombre de Oficina de Planeación" });
  const motivo = grupo.getByLabel("Motivo de la excepción *");
  await expect(motivo).toBeVisible();
  await sinDesborde();
  await captura("excepcion-vacio");

  const contenido = modal.getByLabel("Contenido de la respuesta *");
  await modal.getByLabel("Plantilla institucional").selectOption("general");
  await expect(contenido).toHaveValue(/Administrador Visual\nAdministrador, en nombre de Oficina de Planeación$/);
  await modal.getByRole("button", { name: "Ir al espacio" }).click();
  await page.keyboard.type("Respuesta sintética.");
  await expect(modal.getByText("Escribe el motivo de la excepción para poder enviar.")).toBeInViewport();
  await modal.getByRole("button", { name: "Ir al motivo" }).click();
  await expect(motivo).toBeFocused();
  await expect(motivo).toBeInViewport({ ratio: 1 });
  await page.keyboard.type("La dependencia no tiene funcionario disponible y el plazo ya venció.");
  await expect(modal.getByText("Adjunta al menos un PDF para poder enviar.")).toBeInViewport();
  await sinDesborde();
  await captura("excepcion-motivo");

  if (testInfo.project.name === "desktop") {
    for (const width of [600, 700, 860, 900, 957, 1280, 1690]) {
      await page.setViewportSize({ width, height: 813 });
      expect((await motivo.boundingBox()).width, `motivo a ${width} px`).toBeGreaterThan(280);
      await sinDesborde();
      await page.screenshot({ path: testInfo.outputPath(`excepcion-${width}.png`) });
    }
  }
  assertAllowedCalls(calls, CONSULTA_CALLS);
});

test("FE-109: Rotar PIN explica las consecuencias y destaca el PIN nuevo", async ({ page }, testInfo) => {
  const calls = await mockApi(page, { user: ADMIN_USER, respuesta: "pendiente" });
  let rechazar = true;
  await page.route("**/api/public/portal/pin", (route) => {
    const fallo = rechazar;
    rechazar = false;
    return route.fulfill({
      status: fallo ? 500 : 200,
      contentType: "application/json",
      body: JSON.stringify(fallo
        ? { success: false, message: "No se pudo emitir el PIN." }
        : { success: true, numero_radicado: "RAD-SINTETICO", pin: "40718263", version: 2 }),
    });
  });
  const captura = (nombre) => page.screenshot({ path: testInfo.outputPath(`${nombre}.png`) });
  await page.goto("/consultar.html");
  await page.getByRole("button", { name: "Rotar PIN" }).first().click();
  const ventana = page.getByRole("dialog", { name: /Rotar PIN de consulta/ });
  const revisar = async () => {
    await assertWithinViewport(page, ventana);
    await assertNoHorizontalOverflow(page);
    expect(await ventana.locator(".modal-content").evaluate((e) => e.scrollWidth <= e.clientWidth)).toBe(true);
    for (const boton of await ventana.getByRole("button").all())
      expect((await boton.boundingBox()).height).toBeGreaterThanOrEqual(43.5);
  };
  await expect(ventana.getByRole("listitem")).toHaveCount(3);
  await revisar();
  await captura("pin-antes");

  const confirmar = ventana.getByRole("button", { name: "Confirmar rotación" });
  await confirmar.click();
  await expect(ventana.getByRole("alert")).toBeVisible();
  await revisar();
  await captura("pin-error");

  await confirmar.click();
  const pin = ventana.getByText("40718263");
  await expect(pin).toBeInViewport({ ratio: 1 });
  await expect(ventana.getByRole("region", { name: "Nuevo PIN de consulta" })).toBeFocused();
  // Los ocho dígitos deben quedar en una sola línea.
  expect(await pin.evaluate((e) => e.getBoundingClientRect().height < 1.5 * parseFloat(getComputedStyle(e).fontSize))).toBe(true);
  await assertVisibleFocus(page, ventana.getByRole("button", { name: "Generar comprobante actualizado" }), { cycle: false });
  await revisar();
  await captura("pin-despues");
  assertAllowedCalls(calls, CONSULTA_CALLS);
});

test("consulta genera y visualiza el comprobante", async ({ page }) => {
  const calls = await mockApi(page, { user: ADMIN_USER });
  await page.goto("/consultar.html");
  await page.getByRole("button", { name: "Ver comprobante" }).first().click();
  const comprobante = page.locator(".receipt-dialog");
  await expect(comprobante).toBeVisible();
  const visor = page.getByTitle("Vista previa del comprobante");
  await expect(visor).toBeVisible();
  const [medidas, pantalla] = [await visor.boundingBox(), page.viewportSize()];
  expect(medidas.width).toBeGreaterThanOrEqual(Math.min(700, pantalla.width - 26));
  expect(medidas.height).toBeGreaterThan(pantalla.height * 0.75);
  await expect(page.locator(".comprobante-cerrar")).toBeVisible();
  await assertVisibleFocus(page, page.locator(".comprobante-cerrar"), { cycle: false });
  const abrirPdf = page.getByRole("link", { name: "Abrir PDF en otra pestaña" });
  await expect(abrirPdf).toBeVisible();
  await assertWithinViewport(page, abrirPdf);
  await assertVisibleFocus(page, abrirPdf, { cycle: false });
  await assertWithinViewport(page, comprobante);
  await page.getByRole("button", { name: "Cerrar", exact: true }).click();
  await expect(comprobante).toBeHidden();
  await assertNoHorizontalOverflow(page);
  assertAllowedCalls(calls, CONSULTA_CALLS);
});

test("Ventanilla conserva la bandeja abierta después de aprobar un traslado", async ({ page }) => {
  const calls = await mockApi(page, { user: ADMIN_USER, pendingTraslado: true });
  await page.goto("/consultar.html");
  await page.getByRole("button", { name: "Gestionar traslados" }).click();
  await expect(page.getByRole("button", { name: "Resolver traslado" })).toBeVisible();
  await page.getByRole("button", { name: "Resolver traslado" }).click();
  const decision = page.getByRole("form", { name: /Resolver traslado/ });
  await expect(decision).toBeVisible();
  await expect(decision.getByText("0 / 2.000 caracteres · mínimo 10")).toBeVisible();
  await expect(decision.getByRole("button", { name: "Confirmar decisión" }))
    .toHaveCSS("background-color", "rgb(29, 78, 216)");
  await assertWithinViewport(page, decision);
  await page.getByLabel("Justificación de la decisión").fill("La dependencia actual no es competente para continuar el trámite.");
  await page.getByRole("button", { name: "Confirmar decisión" }).click();
  await expect(page.getByText(/Decisión confirmada para RAD-20261124-0001: Aprobada\./)).toBeVisible();
  await expect(page.getByText("Sin traslados pendientes")).toBeVisible();
  await expect(page.getByRole("button", { name: "Ocultar traslados" })).toBeVisible();
  await assertWithinViewport(page, page.locator("#bandeja-traslados"));
  await assertNoHorizontalOverflow(page);
  assertAllowedCalls(calls, [
    /^GET \/api\/auth\/me$/,
    /^GET \/api\/radicados\?/,
    /^GET \/api\/dependencias(?:\?.*)?$/,
    /^GET \/api\/alertas\?/,
    /^GET \/api\/traslados(?:\/dependencias|\?).*$/,
    /^GET \/api\/radicados\/[^/]+\/traslados\/resumen$/,
    /^POST \/api\/traslados\/\d+\/decision$/,
    /^GET \/api\/respuestas-internas\?/,
  ]);
});

test("consulta mantiene la insignia previa de respuestas sin abrir", async ({ page }) => {
  const calls = await mockApi(page, { user: FUNCIONARIO_USER, pendingInternas: 2 });
  await page.goto("/consultar.html");
  const pestaña = page.getByRole("tab", { name: /Respuestas internas/ });
  await expect(pestaña).toContainText("2 nuevas");
  await expect(pestaña).toHaveAccessibleName(/2 respuestas internas sin abrir/);
  await assertNoHorizontalOverflow(page);
  assertAllowedCalls(calls, CONSULTA_CALLS);
});

test("consulta conserva el estado vacío con mensaje visible", async ({ page }) => {
  const calls = await mockApi(page, { user: ADMIN_USER, emptyRadicados: true });
  await page.goto("/consultar.html");
  await expect(page.locator("#tabla-radicados")).toBeVisible();
  await expect(page.locator("#tabla-radicados")).toContainText(/no hay|sin resultados|no se encontraron/i);
  await assertNoHorizontalOverflow(page);
  assertAllowedCalls(calls, CONSULTA_CALLS);
});

test("consulta conserva el estado de error con mensaje visible", async ({ page }) => {
  const calls = await mockApi(page, { user: ADMIN_USER, errorRadicados: true });
  await page.goto("/consultar.html");
  await expect(page.getByRole("status").filter({ hasText: "Error visual de consulta" })).toBeVisible();
  await assertNoHorizontalOverflow(page);
  assertAllowedCalls(calls, CONSULTA_CALLS);
});

test("portal ciudadano deja a la vista el formulario y muestra el error junto al botón", async ({ page }) => {
  await page.route("**/api/public/portal/acceso", route => route.fulfill({
    status: 401,
    contentType: "application/json",
    body: JSON.stringify({ success: false, message: "Radicado o PIN no validos." }),
  }));
  await page.setViewportSize({ width: page.viewportSize().width, height: 667 });
  await page.goto("/consultar.html?radicado=RAD-20261203-0001");
  const boton = page.getByRole("button", { name: "Consultar estado" });
  await expect(page.getByAltText("Escudo del municipio de Miranda")).toBeVisible();
  await expect(boton).toBeInViewport({ ratio: 1 });
  const pie = await page.locator(".portal-ciudadano-pie").evaluate(element => getComputedStyle(element).backgroundColor);
  expect(pie).toBe("rgba(0, 0, 0, 0)");
  await assertVisibleFocus(page, page.getByLabel("PIN de consulta"));
  await page.getByLabel("PIN de consulta").fill("12345678");
  await boton.click();
  await expect(page.locator(".portal-ciudadano-form").getByRole("alert")).toHaveText("Radicado o PIN no validos.");
  await expect(page.getByLabel("PIN de consulta")).toHaveValue("12345678");
  await assertWithinViewport(page, page.locator(".portal-ciudadano-acceso"));
  await assertNoHorizontalOverflow(page);
});

test("portal ciudadano toma el número del QR y aparece vacío al recargar", async ({ page }) => {
  await page.goto("/consultar.html?radicado=RAD-20261203-0001");
  const radicado = page.getByLabel("Número de radicado");
  await expect(radicado).toHaveValue("RAD-20261203-0001");
  await expect(page).toHaveURL(/\/consultar\.html\?radicado$/);
  await page.reload();
  await expect(radicado).toHaveValue("");
});

test("portal ciudadano vuelve al formulario cuando la sesión expira", async ({ page }) => {
  const estado = {
    numero_radicado: "RAD-20261203-0001",
    estado: "Recibido",
    respuesta_disponible: false,
    documentos: [],
    hitos: [{ codigo: "radicado_recibido", titulo: "Radicado recibido", estado: "completado", fecha: "2026-12-03 14:00:00.000000" }],
  };
  await page.route("**/api/public/portal/acceso", route => route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify({ success: true, token: "a".repeat(64), expira_en: "2026-12-03T20:00:00.000Z", estado }),
  }));
  await page.route("**/api/public/portal/estado", route => route.fulfill({
    status: 401,
    contentType: "application/json",
    body: JSON.stringify({ success: false, message: "Sesión vencida" }),
  }));
  await page.goto("/consultar.html?radicado=RAD-20261203-0001");
  await page.getByLabel("PIN de consulta").fill("12345678");
  await page.getByRole("button", { name: "Consultar estado" }).click();
  await expect(page.getByRole("heading", { name: "Tu solicitud está en trámite" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "RAD-20261203-0001" })).toBeFocused();
  await page.getByRole("button", { name: "Actualizar estado" }).click();
  await expect(page.getByRole("alert")).toHaveText("La consulta expiró. Ingresa de nuevo el PIN.");
  await expect(page.getByLabel("PIN de consulta")).toBeFocused();
  await expect(page.getByLabel("PIN de consulta")).toHaveValue("");
  await expect(page.getByLabel("Número de radicado")).toHaveValue("RAD-20261203-0001");
});

test("portal ciudadano muestra hitos, respuesta y acuse sin desborde", async ({ page }) => {
  const estado = {
    numero_radicado: "RAD-20261203-0001",
    estado: "Respondido",
    respuesta_disponible: true,
    documentos: [{ id: 9, nombre_archivo: "respuesta-ciudadana.pdf" }],
    hitos: [
      { codigo: "radicado_recibido", titulo: "Radicado recibido", estado: "completado", fecha: "2026-12-03 14:00:00.000000" },
      { codigo: "en_tramite", titulo: "En trámite", estado: "completado", dependencia: "Planeación", fecha: "2026-12-03 14:00:00.000000" },
      { codigo: "respuesta_emitida", titulo: "Respuesta emitida", estado: "completado", fecha: "2026-12-03 15:00:00.000000" },
      { codigo: "entregado", titulo: "Entregado", estado: "pendiente", fecha: null },
    ],
  };
  await page.route("**/api/public/portal/acceso", route => route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify({ success: true, token: "a".repeat(64), expira_en: "2026-12-03T20:00:00.000Z", estado }),
  }));
  let solicitudAcuse;
  await page.route("**/api/public/portal/acuse", async route => {
    solicitudAcuse = {
      metodo: route.request().method(),
      clave: route.request().headers()["idempotency-key"],
      cuerpo: route.request().postDataJSON(),
    };
    await route.fulfill({
      status: 201,
      contentType: "application/json",
      body: JSON.stringify({
        success: true,
        estado: {
          ...estado,
          documentos: estado.documentos.map(documento => ({ ...documento, descargado: true })),
          estado: "Entregado",
          hitos: estado.hitos.map(hito => hito.codigo === "entregado"
            ? { ...hito, estado: "completado", fecha: "2026-12-03 16:00:00.000000" }
            : hito),
        },
        acuse: { id: 1 },
      }),
    });
  });
  await page.route("**/api/public/portal/respuesta/9", route => route.fulfill({
    status: 200,
    contentType: "application/pdf",
    body: Buffer.from("%PDF-1.4\n% prueba visual\n"),
  }));
  await page.goto("/consultar.html?radicado=RAD-20261203-0001");
  const pin = page.getByLabel("PIN de consulta");
  await expect(pin).toHaveAttribute("type", "password");
  await expect(page.getByRole("button", { name: /Mostrar PIN|Ocultar PIN/ })).toHaveCount(0);
  await pin.fill("12345678");
  await page.getByRole("button", { name: "Consultar estado" }).click();
  await expect(page.getByRole("heading", { name: "RAD-20261203-0001" })).toBeVisible();
  await expect(pin).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Tu respuesta está lista" })).toBeVisible();
  await expect(page.getByText("Radicado recibido")).toBeVisible();
  await expect(page.getByText("Respuesta emitida")).toBeVisible();
  const descargar = page.getByRole("button", { name: "Descargar y confirmar recepción" });
  await expect(descargar).toBeVisible();
  const descarga = page.waitForEvent("download");
  await descargar.click();
  const archivo = await descarga;
  expect(archivo.suggestedFilename()).toBe("respuesta-ciudadana.pdf");
  await expect(page.getByText("Acuse digital registrado. El radicado quedó entregado.")).toBeVisible();
  expect(solicitudAcuse).toEqual({
    metodo: "POST",
    clave: expect.any(String),
    cuerpo: { actor_tipo: "ciudadano", confirmado: true },
  });
  expect(solicitudAcuse.clave).toMatch(/^[0-9a-f-]{36}$/i);
  await expect(page.getByText("Descargado")).toBeVisible();
  await expect(page.getByRole("button", { name: "Descargar PDF de respuesta" })).toBeVisible();
  await assertWithinViewport(page, page.locator(".portal-ciudadano-resultado"));
  await assertNoHorizontalOverflow(page);
});
