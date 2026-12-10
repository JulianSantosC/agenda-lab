import { readFile } from "node:fs/promises";
import { setTimeout as delay } from "node:timers/promises";

const fixturePath = process.env.AVAILABILITY_STUDENT_FIXTURE;
if (!fixturePath) throw new Error("Set AVAILABILITY_STUDENT_FIXTURE to the seed JSON path.");
const fixture = JSON.parse(await readFile(fixturePath, "utf8"));
if (fixture.tokens.length !== 20) throw new Error("The load test requires 20 student sessions.");
const endpoint = new URL(
  `/laboratories/${fixture.laboratoryId}/availability`,
  process.env.AVAILABILITY_API_URL ?? "http://127.0.0.1:3001",
);
if (!["localhost", "127.0.0.1"].includes(endpoint.hostname)) {
  throw new Error("The load test must use a local test API.");
}
endpoint.search = new URLSearchParams({
  activityId: fixture.loadActivityId, from: fixture.from, to: fixture.to, attendees: "2",
}).toString();

const warmUpUntil = performance.now() + 120_000;
const measureUntil = warmUpUntil + 600_000;
const successes = [];
let errors = 0;
let timeouts = 0;

console.log("Availability: 20 students, 120 s warm-up and 600 s measurement.");
await Promise.all(fixture.tokens.map(async (token) => {
  while (performance.now() < measureUntil) {
    const started = performance.now();
    const measured = started >= warmUpUntil;
    try {
      const response = await fetch(endpoint, {
        headers: { Cookie: `agenda_lab_session=${token}` },
        signal: AbortSignal.timeout(5000),
      });
      const result = await response.json();
      if (result.slots?.length > 0 && response.ok) {
        if (measured) successes.push(performance.now() - started);
      } else if (measured) {
        errors++;
      }
    } catch (error) {
      if (measured) {
        if (error.name === "TimeoutError") timeouts++;
        else errors++;
      }
    }
    await delay(3000);
  }
}));

successes.sort((left, right) => left - right);
const attempts = successes.length + errors + timeouts;
const p95Ms = Math.round(successes[Math.ceil(successes.length * 0.95) - 1] ?? Infinity);
const failureRate = (errors + timeouts) / Math.max(1, attempts);
console.log(JSON.stringify({
  attempts, successes: successes.length, errors, timeouts, p95Ms,
  requestsPerSecond: +(attempts / 600).toFixed(2),
  failurePercent: +(100 * failureRate).toFixed(2),
}, null, 2));
if (successes.length < 100 || p95Ms >= 2000 || failureRate > 0.01) process.exitCode = 1;
