import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import test from "node:test";
import { getAdminToken } from "./get-admin-token.mjs";

const config = {
  issuer: "https://vegyfresh.example/",
  clientId: "admin",
  audience: "https://api.example",
  clientSecret: "test-secret",
};

test("validates callback state and exchanges the code using PKCE", async () => {
  const login = Promise.withResolvers();
  let exchanges = 0;
  const result = getAdminToken(config, {
    showLoginUrl: login.resolve,
    callbackTimeoutMs: 3000,
    async fetchToken(url, request) {
      exchanges++;
      const authorization = await login.promise;
      assert.equal(url.href, "https://vegyfresh.example/oauth/token");
      assert.equal(request.method, "POST");
      assert.equal(request.redirect, "error");
      assert.equal(request.body.get("grant_type"), "authorization_code");
      assert.equal(request.body.get("client_id"), config.clientId);
      assert.equal(request.body.get("client_secret"), config.clientSecret);
      assert.equal(request.body.get("code"), "test-code");
      assert.equal(request.body.get("redirect_uri"), authorization.searchParams.get("redirect_uri"));
      const challenge = createHash("sha256")
        .update(request.body.get("code_verifier"))
        .digest("base64url");
      assert.equal(challenge, authorization.searchParams.get("code_challenge"));
      return Response.json({ access_token: "access-token", id_token: "id-token" });
    },
  });
  const authorization = await Promise.race([login.promise, result]);
  assert.equal(authorization.origin, "https://vegyfresh.example");
  assert.equal(authorization.pathname, "/authorize");
  assert.equal(authorization.searchParams.get("audience"), config.audience);
  assert.equal(authorization.searchParams.get("code_challenge_method"), "S256");

  const redirect = new URL(authorization.searchParams.get("redirect_uri"));
  redirect.search = new URLSearchParams({ state: "wrong", code: "wrong" });
  const rejected = await fetch(redirect);
  assert.equal(rejected.status, 400);
  assert.equal(exchanges, 0);

  redirect.search = new URLSearchParams({
    state: authorization.searchParams.get("state"),
    code: "test-code",
  });
  const accepted = await fetch(redirect);
  assert.equal(accepted.status, 200);
  assert.equal(accepted.headers.get("cache-control"), "no-store");
  assert.equal(await result, "access-token");
  assert.equal(exchanges, 1);
});

test("rejects an insecure issuer before starting a login", async () => {
  await assert.rejects(
    getAdminToken({ ...config, issuer: "http://vegyfresh.example" }, {
      showLoginUrl: () => assert.fail("unexpected authorization URL"),
    }),
    /HTTPS/,
  );
});
