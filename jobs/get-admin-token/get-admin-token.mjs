import { createHash, randomBytes } from "node:crypto";
import { once } from "node:events";
import { createServer } from "node:http";
import { parseArgs } from "node:util";

const callback = new URL("http://127.0.0.1:8765/callback");

function waitForCode(authorizationUrl, state, showLoginUrl, callbackTimeoutMs) {
  return new Promise((resolve, reject) => {
    const server = createServer((request, response) => {
      if (
        request.method !== "GET" || request.headers.host !== callback.host ||
        !URL.canParse(request.url, callback)
      ) {
        response.writeHead(400).end();
        return;
      }

      const { pathname, searchParams } = new URL(request.url, callback);
      if (pathname !== callback.pathname) {
        response.writeHead(404).end();
        return;
      }

      const headers = {
        "Content-Type": "text/plain; charset=utf-8",
        "Cache-Control": "no-store",
        "Referrer-Policy": "no-referrer",
      };
      if (searchParams.get("state") !== state) {
        response.writeHead(400, headers).end("La respuesta no corresponde al inicio de sesión en curso.");
        return;
      }

      const code = searchParams.get("code");
      if (!code || searchParams.has("error")) {
        response.writeHead(400, headers).end("Auth0 no completó el inicio de sesión. Vuelve a la terminal.");
        finish(new Error("Auth0 no devolvió un código de autorización."));
        return;
      }

      response.writeHead(200, headers).end("Código recibido. Vuelve a la terminal.");
      finish(null, code);
    });
    server.setTimeout(5000);
    server.once("error", finish);
    const timer = setTimeout(
      () => finish(new Error("Pasó el tiempo de espera del inicio de sesión.")),
      callbackTimeoutMs,
    );

    function finish(error, code) {
      clearTimeout(timer);
      server.close();
      if (error) reject(error);
      else resolve(code);
    }

    server.listen(Number(callback.port), callback.hostname, () => {
      showLoginUrl(authorizationUrl);
    });
  });
}

export async function getAdminToken(
  { issuer, clientId, audience, clientSecret },
  { showLoginUrl, fetchToken = fetch, callbackTimeoutMs = 180_000 },
) {
  if (!issuer || !clientId || !audience || !clientSecret) {
    throw new Error("Indica el issuer de Auth0, el Client ID de Admin, el Identifier de la API y el Client Secret de Admin.");
  }
  const tenant = new URL(issuer);
  if (
    tenant.protocol !== "https:" || tenant.username || tenant.password ||
    tenant.pathname !== "/" || tenant.search || tenant.hash
  ) {
    throw new Error("El issuer debe ser la URL HTTPS del tenant de Auth0.");
  }

  const verifier = randomBytes(32).toString("base64url");
  const state = randomBytes(32).toString("base64url");
  const authorizationUrl = new URL("/authorize", tenant);
  authorizationUrl.search = new URLSearchParams({
    response_type: "code",
    client_id: clientId,
    audience,
    redirect_uri: callback.href,
    scope: "openid profile email",
    prompt: "login",
    state,
    code_challenge_method: "S256",
    code_challenge: createHash("sha256").update(verifier).digest("base64url"),
  }).toString();

  const code = await waitForCode(authorizationUrl, state, showLoginUrl, callbackTimeoutMs);
  const response = await fetchToken(new URL("/oauth/token", tenant), {
    method: "POST",
    redirect: "error",
    signal: AbortSignal.timeout(15_000),
    body: new URLSearchParams({
      grant_type: "authorization_code",
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: callback.href,
      code,
      code_verifier: verifier,
    }),
  });
  if (!response.ok) {
    throw new Error(`Auth0 rechazó el canje del código (HTTP ${response.status}). Revisa el Client Secret y el método Client Secret (Post).`);
  }
  const result = await response.json();
  if (typeof result?.access_token !== "string" || !result.access_token ||
      /\s/.test(result.access_token)) {
    throw new Error("Auth0 no devolvió un access token válido.");
  }
  return result.access_token;
}

async function main() {
  const { values } = parseArgs({
    options: {
      issuer: { type: "string" },
      "client-id": { type: "string" },
      audience: { type: "string" },
      help: { type: "boolean" },
    },
  });

  if (values.help) {
    console.log(
      "get-admin-token.mjs --issuer URL --client-id ID --audience IDENTIFIER\n" +
      "Usa OIDC_ADMIN_CLIENT_SECRET como variable de entorno.\n" +
      `Callback registrado en Auth0: ${callback.href}`,
    );
    return;
  }

  const token = await getAdminToken({
    issuer: values.issuer ?? process.env.OIDC_ISSUER,
    clientId: values["client-id"] ?? process.env.OIDC_ADMIN_CLIENT_ID,
    audience: values.audience ?? process.env.OIDC_API_AUDIENCE,
    clientSecret: process.env.OIDC_ADMIN_CLIENT_SECRET,
  }, {
    showLoginUrl(url) {
      console.error(`Callback para registrar en Auth0: ${callback.href}`);
      console.error(`Abre esta URL e inicia sesión con tu usuario de VegyFresh Admin:\n${url}`);
    },
  });

  if (!process.stdout.write(`${token}\n`)) {
    await once(process.stdout, "drain");
  }
}

if (import.meta.main) {
  main().catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
