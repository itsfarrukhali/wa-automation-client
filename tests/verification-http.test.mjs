import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createServer } from "node:net";
import { resolve } from "node:path";
import { setTimeout as delay } from "node:timers/promises";

let server;
let origin;
let output = "";

before(async () => {
  const reservation = createServer();
  await new Promise((done) => reservation.listen(0, "127.0.0.1", done));
  const port = reservation.address().port;
  await new Promise((done) => reservation.close(done));
  origin = `http://127.0.0.1:${port}`;
  server = spawn(process.execPath, [resolve("node_modules/next/dist/bin/next"), "start", "--hostname", "127.0.0.1", "--port", String(port)], {
    env: { ...process.env, NODE_ENV: "production", NEXT_TELEMETRY_DISABLED: "1" },
    stdio: ["ignore", "pipe", "pipe"],
  });
  server.stdout.on("data", (data) => { output = (output + data).slice(-3000); });
  server.stderr.on("data", (data) => { output = (output + data).slice(-3000); });
  for (let attempt = 0; attempt < 100; attempt++) {
    if (server.exitCode !== null) throw new Error(`Production server exited: ${output}`);
    try {
      await fetch(`${origin}/login`, { signal: AbortSignal.timeout(1000) });
      return;
    } catch { await delay(200); }
  }
  throw new Error(`Production server did not start: ${output}`);
}, { timeout: 40_000 });

after(async () => {
  if (!server || server.exitCode !== null) return;
  const stopped = new Promise((done) => server.once("exit", done));
  server.kill("SIGTERM");
  await Promise.race([stopped, delay(5000)]);
  if (server.exitCode === null) server.kill("SIGKILL");
});

async function page(path, cookie) {
  return fetch(`${origin}${path}`, { redirect: "manual", headers: cookie ? { Cookie: cookie } : {}, signal: AbortSignal.timeout(10_000) });
}

test("signup verification landing exists without a session", async () => {
  const response = await page("/verify-email");
  assert.equal(response.status, 200);
  assert.match(await response.text(), /Verify your email/);
});

test("an unverified session can open the waiting page without a guest-guard redirect", async () => {
  const response = await page("/verify-email", "zario_session_hint=unverified");
  assert.equal(response.status, 200);
  assert.match(await response.text(), /Check your inbox/);
});

test("query-token email links expose the confirmation action", async () => {
  const response = await page("/verify-email?token=synthetic-qa-token");
  assert.equal(response.status, 200);
  assert.match(await response.text(), /Confirm email/);
});

test("legacy path-token links also render confirmation", async () => {
  const response = await page("/verify-email/synthetic-qa-token");
  assert.equal(response.status, 200);
  assert.match(await response.text(), /Confirm email/);
});

test("an existing verified session does not swallow a token verification link", async () => {
  const response = await page("/verify-email?token=synthetic-qa-token", "zario_session_hint=verified");
  assert.equal(response.status, 200);
  assert.match(await response.text(), /Confirm email/);
});

test("verified users leave the waiting screen for the dashboard", async () => {
  const response = await page("/verify-email", "zario_session_hint=verified");
  assert.equal(response.status, 307);
  assert.equal(new URL(response.headers.get("location"), origin).pathname, "/dashboard");
});

test("anonymous reloads of critical app routes redirect to sign-in", async () => {
  for (const path of ["/dashboard", "/dashboard/inbox", "/dashboard/customers", "/dashboard/bookings", "/dashboard/campaigns", "/onboarding/step-5", "/platform-admin"]) {
    const response = await page(path);
    assert.equal(response.status, 307, path);
    const target = new URL(response.headers.get("location"), origin);
    assert.equal(target.pathname, "/login", path);
    assert.equal(target.searchParams.get("next"), path);
  }
});

test("unverified session hints send critical app reloads to verification", async () => {
  for (const path of ["/dashboard/inbox", "/dashboard/bookings", "/onboarding/step-5", "/platform-admin"]) {
    const response = await page(path, "zario_session_hint=unverified");
    assert.equal(response.status, 307, path);
    assert.equal(new URL(response.headers.get("location"), origin).pathname, "/verify-email", path);
  }
});

test("verified hints allow critical page reloads without a server redirect loop", async () => {
  for (const path of ["/dashboard", "/dashboard/inbox", "/dashboard/customers", "/dashboard/bookings", "/dashboard/campaigns", "/onboarding/step-5"]) {
    assert.equal((await page(path, "zario_session_hint=verified")).status, 200, path);
  }
  // This is routing acceptance only: a hint is never proof of authorization.
});

test("logged-in hints leave login while a cleared hint opens the sign-in route", async () => {
  assert.equal((await page("/login", "zario_session_hint=verified")).status, 307);
  const loggedOut = await page("/login");
  assert.equal(loggedOut.status, 200);
  assert.match(loggedOut.headers.get("content-type"), /text\/html/);
  // GuestGuard waits for client session restoration before showing the form.
  // Form visibility after hydration is a separate manual browser check.
});
