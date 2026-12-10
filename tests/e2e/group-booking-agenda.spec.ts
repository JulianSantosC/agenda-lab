import { readFileSync } from "node:fs";
import { expect, test, type Locator, type Page } from "@playwright/test";

const fixturePath = process.env.AVAILABILITY_STUDENT_FIXTURE;
const fixture = fixturePath ? JSON.parse(readFileSync(fixturePath, "utf8")) as {
  laboratoryId: string;
  groupActivityId?: string;
  teacherTokens?: string[];
  administratorToken?: string;
} : undefined;

const bogotaDate = new Intl.DateTimeFormat("en-CA", {
  timeZone: "America/Bogota", year: "numeric", month: "2-digit", day: "2-digit",
});

async function selectAvailableSlot(scope: Page | Locator) {
  const slot = scope.getByRole("region", { name: "Franjas disponibles", exact: true })
    .getByRole("button", { name: /Quedan? \d+ cupo/ }).first();
  const empty = scope.getByText("No hay franjas disponibles esta semana");
  for (let week = 0; week < 3; week += 1) {
    await expect(slot.or(empty)).toBeVisible();
    if (await slot.isVisible()) {
      await slot.press("Enter");
      return;
    }
    await scope.getByRole("button", { name: "Semana siguiente" }).click();
    await expect(empty).toBeHidden();
  }
  throw new Error("The group practice fixture has no bookable slot.");
}

for (const [index, width] of [360, 1366].entries()) {
  test(`books a group practice and manages it from the laboratory agenda at ${width}px`, async ({ context, page, baseURL }, info) => {
    test.skip(!fixture?.teacherTokens || !fixture.administratorToken || !fixture.groupActivityId,
      "Use the PostgreSQL-backed group practice fixture.");
    const course = `Diseño de máquinas · Grupo ${index + 1}`;
    const { laboratoryId, groupActivityId } = fixture!;
    const teacherToken = fixture!.teacherTokens![index];
    async function authenticate(value: string) {
      await context.addCookies([{ name: "agenda_lab_session", value, url: baseURL!, httpOnly: true }]);
    }

    await page.setViewportSize({ width, height: 820 });
    await authenticate(teacherToken);
    await page.goto("/catalog");
    await expect(page.getByRole("link", { name: "Mis prácticas" })).toBeVisible();
    await page.getByRole("link", { name: "Reservar Práctica de grupo de prueba para un grupo" }).click();
    await page.getByRole("link", { name: "Reservar para un grupo" }).click();
    await expect(page).toHaveURL(new RegExp(`/catalog/${laboratoryId}/${groupActivityId}/availability`));
    await selectAvailableSlot(page);
    await page.getByRole("button", { name: "Continuar a la reserva" }).press("Enter");
    await expect(page.getByRole("heading", { name: "Reserve para su grupo" })).toBeFocused();
    const confirmGroup = page.getByRole("button", { name: "Confirmar reserva", exact: true });
    await confirmGroup.press("Enter");
    const groupInput = page.getByRole("textbox", { name: "Curso o grupo" });
    await expect(groupInput).toBeFocused();
    await groupInput.fill(course);
    if (width === 360) {
      await page.route("**/reservations/evaluations", (route) => route.fulfill({
        status: 409, json: { code: "group_capacity_unavailable", message: "No hay cupo para su grupo en esta franja." },
      }), { times: 1 });
      await confirmGroup.press("Enter");
      await expect(page.getByRole("main").getByRole("alert")).toContainText("No hay cupo para su grupo");
      await page.getByRole("button", { name: "Cambiar franja" }).click();
      await selectAvailableSlot(page);
      await page.getByRole("button", { name: "Continuar a la reserva" }).press("Enter");
      await expect(groupInput).toHaveValue(course);
    }
    await confirmGroup.press("Enter");
    const review = page.getByRole("dialog", { name: "¿Confirma esta reserva?" });
    await expect(review.getByText(course)).toBeVisible();
    await info.attach("group-confirmation", { body: await page.screenshot(), contentType: "image/png" });
    await review.getByRole("button", { name: "Sí, confirmar reserva" }).press("Enter");
    await expect(page.getByRole("heading", { name: "Reserva confirmada" })).toBeVisible();
    await page.getByRole("link", { name: "Ir a Mis prácticas" }).click();
    const practice = page.getByRole("row").filter({ hasText: course });
    await expect(practice).toContainText("Confirmada");
    const startsAt = await practice.locator("time").getAttribute("datetime");
    expect(startsAt).toBeTruthy();

    await authenticate(fixture!.administratorToken!);
    await page.goto("/catalog");
    await expect(page).toHaveURL(/\/agenda$/);
    await page.getByLabel("Fecha").fill(bogotaDate.format(new Date(startsAt!)));
    await page.getByLabel("Actividad", { exact: true }).selectOption(groupActivityId!);
    const entry = page.getByRole("listitem").filter({ hasText: course });
    const moveButton = entry.getByRole("button", { name: /Reprogramar reserva/ });
    await moveButton.press("Enter");
    const move = page.getByRole("dialog", { name: "Reprogramar reserva" });
    await expect(move.getByRole("heading", { name: "Reprogramar reserva" })).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(moveButton).toBeFocused();
    await page.getByRole("button", { name: "Alto contraste" }).click();
    await expect(page.locator("html")).toHaveAttribute("data-high-contrast", "");
    await moveButton.press("Enter");
    await move.getByLabel("Causa del cambio").selectOption("laboratory");
    await selectAvailableSlot(move);
    await move.getByRole("button", { name: "Continuar", exact: true }).press("Enter");
    await expect(move.getByText("Nueva franja", { exact: true })).toBeVisible();
    await expect(move.getByText("Necesidad del laboratorio", { exact: false })).toBeVisible();
    await info.attach("administrative-move", { body: await page.screenshot(), contentType: "image/png" });
    await move.getByRole("button", { name: "Confirmar reprogramación" }).press("Enter");
    await expect(page.getByRole("status").filter({ hasText: "Reserva reprogramada para el" })).toBeFocused();

    await entry.getByRole("button", { name: /Cancelar reserva/ }).press("Enter");
    const cancellation = page.getByRole("dialog", { name: "¿Cancelar esta reserva?" });
    await cancellation.getByRole("button", { name: "Sí, cancelar reserva" }).press("Enter");
    await expect(cancellation.getByRole("alert")).toHaveText("Escriba el motivo de la cancelación.");
    const reason = cancellation.getByRole("textbox", { name: "Motivo de la cancelación" });
    await expect(reason).toBeFocused();
    await reason.fill("Mantenimiento de la máquina.");
    if (width === 360) {
      await page.route("**/administrative-cancellations", async (route) => {
        expect((await route.fetch()).status()).toBe(200);
        await route.abort();
      }, { times: 1 });
    }
    await info.attach("administrative-cancellation", { body: await page.screenshot(), contentType: "image/png" });
    await cancellation.getByRole("button", { name: "Sí, cancelar reserva" }).press("Enter");
    if (width === 360) {
      await expect(cancellation.getByRole("alert")).toContainText("No pudimos comprobar el resultado");
      await expect(reason).toHaveValue("Mantenimiento de la máquina.");
      await cancellation.getByRole("button", { name: "Confirmar de nuevo" }).press("Enter");
    }
    await expect(entry).toContainText("Cancelada por el laboratorio");
    await expect(entry).toContainText("Motivo: Mantenimiento de la máquina.");
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);

    await authenticate(teacherToken);
    await page.goto("/notifications");
    const notice = page.getByRole("listitem").filter({ hasText: "El laboratorio canceló su reserva" });
    await notice.getByRole("link", { name: "Ver en Mis prácticas" }).click();
    await expect(practice).toBeFocused();
    await expect(practice).toContainText("Motivo: Mantenimiento de la máquina.");
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);

    if (width === 1366) {
      const ownCourse = "Procesos de manufactura · Grupo 2";
      await page.goto(`/catalog/${laboratoryId}/${groupActivityId}/availability`);
      await selectAvailableSlot(page);
      await page.getByRole("button", { name: "Continuar a la reserva" }).press("Enter");
      await page.getByRole("textbox", { name: "Curso o grupo" }).fill(ownCourse);
      await page.getByRole("button", { name: "Confirmar reserva", exact: true }).press("Enter");
      await page.getByRole("button", { name: "Sí, confirmar reserva" }).press("Enter");
      await page.getByRole("link", { name: "Ir a Mis prácticas" }).click();
      const ownPractice = page.getByRole("row").filter({ hasText: ownCourse });
      await ownPractice.getByRole("button", { name: /Cancelar práctica/ }).press("Enter");
      const ownCancellation = page.getByRole("dialog", { name: "¿Cancelar su reserva?" });
      await ownCancellation.getByRole("button", { name: /Sí, cancelar reserva|Cancelar de todos modos/ }).press("Enter");
      await expect(page.getByRole("status").filter({ hasText: "La práctica quedó cancelada" })).toBeFocused();
      await expect(ownPractice).toContainText(/Cancelada por usted|Cancelada · Tardía/);
    }
  });
}
