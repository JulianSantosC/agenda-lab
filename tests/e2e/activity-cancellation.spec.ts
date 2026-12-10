import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";

const fixturePath = process.env.ACTIVITY_CANCELLATION_FIXTURE;
const fixture = fixturePath ? JSON.parse(readFileSync(fixturePath, "utf8")) as {
  administratorToken: string;
  tokens: string[];
} : undefined;

for (const [width, name] of [[360, "Corte de prueba"], [1366, "Práctica con aprobación"]] as const) {
  test(`cancels an activity and its future reservations at ${width}px`, async ({ page, context, baseURL }, info) => {
    test.skip(!fixture, "Use a disposable activity cancellation fixture.");
    await context.addCookies([{ name: "agenda_lab_session", value: fixture!.administratorToken, url: baseURL!, httpOnly: true }]);
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/activities");
    const row = page.getByRole("row").filter({ has: page.getByRole("rowheader", { name }) });
    const action = row.getByRole("button", { name: `Cancelar actividad ${name}` });
    await action.press("Enter");
    const dialog = page.getByRole("dialog", { name: `Cancelar «${name}»` });
    await expect(dialog.getByRole("heading", { level: 2 })).toBeFocused();
    await expect(dialog.getByRole("heading", { name: "Reservas futuras afectadas (1)" })).toBeVisible();
    await expect(dialog.getByRole("listitem")).toContainText(name);
    const confirm = dialog.getByRole("button", { name: "Confirmar cancelación definitiva" });
    await expect(confirm).toBeDisabled();
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
    await expect(action).toBeFocused();

    const previewResponse = page.waitForResponse((response) => response.url().endsWith("/cancellation-impact"));
    await action.press("Enter");
    const preview = await previewResponse;
    const { confirmation } = await preview.json();
    const endpoint = preview.url().replace(/cancellation-impact$/, "cancellations");
    const origin = new URL(baseURL!).origin;
    const invalid = await page.request.post(endpoint, { headers: { origin }, data: { reason: " ", confirmation } });
    expect(invalid.status()).toBe(400);
    const stale = await page.request.post(endpoint, {
      headers: { origin }, data: { reason: "Motivo de prueba", confirmation: "0".repeat(64) },
    });
    expect(await stale.json()).toMatchObject({ status: "confirmation_required", confirmation });
    const denied = await page.request.get(preview.url(), { headers: { cookie: `agenda_lab_session=${fixture!.tokens[0]}` } });
    expect(denied.status()).toBe(403);
    await dialog.getByRole("textbox", { name: "Motivo de la cancelación (obligatorio)" }).fill("Cierre definitivo de prueba.");
    expect(await dialog.evaluate((element) => element.scrollWidth)).toBeLessThanOrEqual(
      await dialog.evaluate((element) => element.clientWidth),
    );
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    await page.screenshot({ path: info.outputPath("activity-cancellation.png") });
    await confirm.press("Enter");
    await expect(page.getByText("Actividad cancelada. Reservas canceladas: 1.")).toBeVisible();
    await expect(row.getByRole("cell", { name: "Cancelada", exact: true })).toBeVisible();
    await expect(row.getByRole("button")).toHaveCount(0);
    const repeated = await page.request.post(endpoint, { headers: { origin }, data: { reason: "Reintento", confirmation } });
    expect(await repeated.json()).toMatchObject({ status: "cancelled", cancelledCount: 0 });
  });
}
