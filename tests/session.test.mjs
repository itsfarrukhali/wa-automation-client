import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import ts from "typescript";

async function loadModule(path) {
  const source = await readFile(new URL(path, import.meta.url), "utf8");
  const { outputText } = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ES2022 } });
  return import(`data:text/javascript;base64,${Buffer.from(outputText).toString("base64")}`);
}
const { createSessionController, sessionNeedsRenewal } = await loadModule("../src/lib/session-controller.ts");
const { apiRequest, ApiError, configureSessionRecovery } = await loadModule("../src/lib/api.ts");
const user = (id = "owner-a") => ({ id, businessId: id, isEmailVerified: true, name: id, role: "owner" });
const session = (accessToken, id) => ({ accessToken, user: user(id) });
function setup(renew) {
  const changes = [];
  const controller = createSessionController({ renew, changed: (value) => changes.push(value), terminal: (error) => error instanceof ApiError && [401, 403].includes(error.statusCode) });
  controller.set(session("old"));
  return { controller, changes };
}
function deferred() {
  let resolve, reject;
  const promise = new Promise((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}

test("concurrent expired requests share one rotation; delayed old requests reuse its result", async () => {
  let calls = 0;
  const next = deferred();
  const { controller } = setup(() => { calls++; return next.promise; });
  const results = [controller.recover("old"), controller.recover("old"), controller.restore()];
  assert.equal(calls, 1);
  next.resolve(session("new"));
  assert.deepEqual((await Promise.all(results)).slice(0, 2), ["new", "new"]);
  assert.equal(await controller.recover("old"), "new");
  assert.equal(calls, 1);
});

test("logout prevents an in-flight renewal from restoring a session", async () => {
  const next = deferred();
  const { controller } = setup(() => next.promise);
  const renewal = controller.restore();
  controller.clear();
  next.resolve(session("new"));
  await assert.rejects(renewal, /Session changed/);
  assert.equal(controller.get(), null);
});

test("an old account's pending response cannot replace a newly signed-in account", async () => {
  const next = deferred();
  const { controller } = setup(() => next.promise);
  const renewal = controller.restore();
  controller.set(session("owner-b-token", "owner-b"));
  next.resolve(session("late-owner-a"));
  await assert.rejects(renewal, /Session changed/);
  assert.equal(controller.get().user.id, "owner-b");
  assert.equal(await controller.recover("old"), null);
  assert.equal(controller.requestToken("old"), "old");
});

test("renewal does not silently switch identity when another account owns the cookie", async () => {
  const { controller } = setup(async () => session("b-token", "owner-b"));
  await assert.rejects(controller.restore(), /Account changed/);
  assert.equal(controller.get(), null);
});

test("expired refresh session clears state; a temporary network error retains it", async () => {
  const denied = setup(async () => { throw new ApiError("Expired", 401); });
  await assert.rejects(denied.controller.restore());
  assert.equal(denied.controller.get(), null);
  const offline = setup(async () => { throw new ApiError("Offline", 0); });
  await assert.rejects(offline.controller.restore());
  assert.equal(offline.controller.get().accessToken, "old");
});

test("profile updates preserve token history for outstanding requests", async () => {
  const { controller } = setup(async () => session("new"));
  await controller.recover("old");
  controller.updateUser({ ...user(), name: "Updated" });
  assert.equal(await controller.recover("old"), "new");
  assert.equal(controller.get().user.name, "Updated");
});

test("expiry scheduling handles valid, almost-expired and missing expiry", () => {
  const token = (exp) => `header.${Buffer.from(JSON.stringify({ exp })).toString("base64url")}.signature`;
  assert.equal(sessionNeedsRenewal(token(200), 100_000), false);
  assert.equal(sessionNeedsRenewal(token(150), 100_000), true);
  assert.equal(sessionNeedsRenewal("invalid", 100_000), true);
});

async function withFetch(controller, fetcher, check) {
  const original = globalThis.fetch;
  globalThis.fetch = fetcher;
  configureSessionRecovery(controller);
  try { await check(); } finally { globalThis.fetch = original; configureSessionRecovery(null); }
}
const response = (status, message = "test") => new Response(JSON.stringify({ message, data: "ok" }), { status });

test("API renews an expired session and retries an explicitly rejected mutation exactly once", async () => {
  const { controller } = setup(async () => session("new"));
  const requests = [];
  await withFetch(controller, async (_url, options) => {
    requests.push(options);
    return response(options.headers.Authorization === "Bearer old" ? 401 : 200);
  }, async () => {
    assert.equal((await apiRequest("/customers", { method: "POST", body: '{"name":"QA"}', token: "old" })).data, "ok");
    assert.equal(requests.length, 2);
    assert.equal(requests[1].body, requests[0].body);
    assert.equal(requests[1].credentials, "include");
  });
});

test("second authentication rejection clears state without a retry loop", async () => {
  const { controller } = setup(async () => session("new"));
  let calls = 0;
  await withFetch(controller, async () => { calls++; return response(401); }, async () => {
    await assert.rejects(apiRequest("/customers", { token: "old" }), (error) => error.statusCode === 401);
    assert.equal(calls, 2);
    assert.equal(controller.get(), null);
  });
});

test("network failures and server errors never replay a potentially applied mutation", async () => {
  for (const network of [true, false]) {
    const { controller } = setup(async () => { throw new Error("must not renew"); });
    let calls = 0;
    await withFetch(controller, async () => { calls++; if (network) throw new TypeError("offline"); return response(500); }, async () => {
      await assert.rejects(apiRequest("/bookings", { token: "old", method: "POST", body: "{}" }));
      assert.equal(calls, 1);
      assert.equal(controller.get().accessToken, "old");
    });
  }
});

test("wrong-current-password rejection does not rotate or replay the auth operation", async () => {
  const { controller } = setup(async () => { throw new Error("must not renew"); });
  let calls = 0;
  await withFetch(controller, async () => { calls++; return response(401); }, async () => {
    await assert.rejects(apiRequest("/auth/change-password", { token: "old", method: "POST" }));
    assert.equal(calls, 1);
    assert.equal(controller.get().accessToken, "old");
  });
});

test("old account request cannot acquire the new account's credentials after sign-in", async () => {
  const { controller } = setup(async () => { throw new Error("must not renew"); });
  controller.set(session("owner-b-token", "owner-b"));
  let calls = 0;
  await withFetch(controller, async (_url, options) => {
    calls++;
    assert.equal(options.headers.Authorization, "Bearer old");
    return response(401);
  }, async () => {
    await assert.rejects(apiRequest("/customers", { token: "old" }));
    assert.equal(calls, 1);
    assert.equal(controller.get().user.id, "owner-b");
  });
});
