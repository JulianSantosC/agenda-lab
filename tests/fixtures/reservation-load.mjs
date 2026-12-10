import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { setTimeout as delay } from "node:timers/promises";
import { Pool } from "pg";

const fixturePath = process.env.AVAILABILITY_STUDENT_FIXTURE;
const databaseUrl = process.env.AVAILABILITY_TEST_DATABASE_URL;
if (!fixturePath || !databaseUrl) throw new Error("Configure the local journey fixture and database.");
const database = new URL(databaseUrl);
const api = new URL(process.env.AVAILABILITY_API_URL ?? "http://127.0.0.1:3001");
const origin = process.env.RESERVATION_WEB_ORIGIN ?? "http://127.0.0.1:3000";
const loopback = ["localhost", "127.0.0.1"];
if (!loopback.includes(database.hostname) || !loopback.includes(api.hostname) ||
    database.pathname !== "/availability_journey_fixture") {
  throw new Error("Run the benchmark only on a local API with the disposable availability_journey_fixture database.");
}
const fixture = JSON.parse(await readFile(fixturePath, "utf8"));
if (fixture.tokens.length !== 20) throw new Error("The benchmark requires 20 student sessions.");
const laboratory = new URL(`/laboratories/${fixture.laboratoryId}/`, api);
const availability = new URL("availability", laboratory);
availability.search = new URLSearchParams({
  activityId: fixture.loadActivityId, from: fixture.from, to: fixture.to, attendees: "2",
});
const reservations = new URL("reservations", laboratory);
const pool = new Pool({ connectionString: databaseUrl, max: 8 });

const warmUp = 120_000;
const measurement = 600_000;
const start = performance.now() + warmUp;
const end = start + measurement;
const metrics = Object.fromEntries(["availability", "confirmation"].map((name) => [
  name, { successes: [], conflicts: 0, errors: 0, timeouts: 0 },
]));

async function measure(name, url, options) {
  const sent = performance.now();
  const metric = sent >= start && sent < end ? metrics[name] : undefined;
  try {
    const response = await fetch(url, { ...options, signal: AbortSignal.timeout(5000) });
    const result = await response.json();
    if (response.ok) metric?.successes.push(performance.now() - sent);
    else if (metric) {
      if (response.status === 409) metric.conflicts++;
      else metric.errors++;
    }
    return response.ok ? result : undefined;
  } catch (error) {
    if (metric) {
      if (error.name === "TimeoutError") metric.timeouts++;
      else metric.errors++;
    }
  }
}

console.log("CP-16: 20 students, 120 s warm-up, 600 s measurement.");
try {
  await Promise.all(fixture.tokens.map(async (token, index) => {
    const Cookie = `agenda_lab_session=${token}`;
    let attempt = 0;
    while (performance.now() < end) {
      const result = await measure("availability", availability, { headers: { Cookie } });
      if (performance.now() + 3000 >= end) break;
      await delay(3000);
      if (result?.slots.length) {
        const slot = result.slots[(11 * index + 17 * attempt++) % result.slots.length];
        const operation = randomUUID();
        const receipt = await measure("confirmation", reservations, {
          method: "POST", headers: { Cookie, Origin: origin, "Content-Type": "application/json", "Idempotency-Key": operation },
          body: JSON.stringify({ activityId: fixture.loadActivityId, timeSlotId: slot.id, attendees: 2 }),
        });
        if (receipt) {
          // Restore only the synthetic booking from this attempt so the fixture maintains a stable offer.
          await pool.query(`update availability_fixture.reservations
            set status = 'cancelled_by_user' where id = $1 and operation_id = $2`, [receipt.id, operation]);
        }
      }
      await delay(3000);
    }
  }));
} finally {
  await pool.end();
}
for (const [name, { successes, conflicts, errors, timeouts }] of Object.entries(metrics)) {
  successes.sort((left, right) => left - right);
  const attempts = successes.length + conflicts + errors + timeouts;
  const p95Ms = successes.length ? Math.round(successes[Math.ceil(successes.length * 0.95) - 1]) : null;
  const failureRate = (errors + timeouts) / Math.max(1, attempts);
  console.log(JSON.stringify({ name, attempts, successes: successes.length, conflicts, errors, timeouts, p95Ms,
    requestsPerSecond: +(attempts / 600).toFixed(2), failurePercent: +(100 * failureRate).toFixed(2) }));
  if (successes.length < 100 || p95Ms === null || p95Ms >= 2000 || failureRate > 0.01) process.exitCode = 1;
}
