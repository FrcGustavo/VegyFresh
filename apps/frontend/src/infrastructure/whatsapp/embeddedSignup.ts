type SignupConfig = {
  appId: string;
  apiVersion: string;
  configId: string;
};

type MetaSdk = {
  __buffer?: unknown;
  init(options: { appId: string; version: string }): void;
  login(
    callback: (response: { authResponse?: { code?: string } }) => void,
    options: {
      config_id: string;
      response_type: "code";
      override_default_response_type: true;
      extras: { setup: Record<string, never> };
    },
  ): void;
};

const metaWindow = () => window as Window & { FB?: MetaSdk; fbAsyncInit?: () => void };
const facebookOrigins = new Set([
  "https://www.facebook.com",
  "https://web.facebook.com",
  "https://facebook.com",
]);

let sdkLoading: Promise<MetaSdk> | undefined;
let initializedApp: { sdk: MetaSdk; appId: string; version: string } | undefined;

export function loadMetaSdk(config: SignupConfig) {
  sdkLoading ??= new Promise<MetaSdk>((resolve, reject) => {
    const meta = metaWindow();
    const sdk = meta.FB;
    if (sdk && !sdk.__buffer && typeof sdk.login === "function") {
      resolve(sdk);
      return;
    }

    const previousInit = meta.fbAsyncInit;
    const script = sdk ? undefined : document.createElement("script");
    const cleanup = () => {
      window.clearTimeout(timeout);
      if (meta.fbAsyncInit === onReady) meta.fbAsyncInit = previousInit;
    };
    const fail = () => {
      cleanup();
      if (script) {
        script.remove();
        if (meta.FB?.__buffer) delete meta.FB;
      }
      reject(new Error("No se pudo cargar la conexión con Meta."));
    };
    const onReady = () => {
      const loaded = meta.FB;
      if (!loaded || loaded.__buffer || typeof loaded.login !== "function") return;
      cleanup();
      resolve(loaded);
      previousInit?.();
    };
    const timeout = window.setTimeout(fail, 12_000);
    // The loader publishes a proxy before the full SDK calls fbAsyncInit.
    meta.fbAsyncInit = onReady;
    if (script) {
      script.src = "https://connect.facebook.net/es_LA/sdk.js";
      script.async = true;
      script.crossOrigin = "anonymous";
      script.onerror = fail;
      document.head.append(script);
    }
  }).catch((error: unknown) => {
    sdkLoading = undefined;
    throw error;
  });

  return sdkLoading.then((sdk) => {
    const { appId, apiVersion: version } = config;
    if (initializedApp?.sdk !== sdk || initializedApp.appId !== appId || initializedApp.version !== version) {
      sdk.init({ appId, version });
      initializedApp = { sdk, appId, version };
    }
    return sdk;
  });
}

export function startMetaSignup(
  sdk: MetaSdk,
  configId: string,
  signal: AbortSignal,
) {
  return new Promise<{
    code: string;
    businessAccountId: string;
    phoneNumberId: string;
  } | null>((resolve, reject) => {
    let code: string | undefined;
    let number:
      | { businessAccountId: string; phoneNumberId: string }
      | undefined;

    const cleanup = () => {
      window.clearTimeout(timeout);
      window.removeEventListener("message", onMessage);
      signal.removeEventListener("abort", cancel);
    };
    const cancel = () => {
      cleanup();
      resolve(null);
    };
    const fail = (message: string) => {
      cleanup();
      reject(new Error(message));
    };
    const finish = () => {
      if (!code || !number) return;
      cleanup();
      resolve({ code, ...number });
    };

    const onMessage = (event: MessageEvent<unknown>) => {
      if (
        !facebookOrigins.has(event.origin) ||
        typeof event.data !== "string"
      ) {
        return;
      }
      let payload: {
        type?: string;
        event?: string;
        data?: { waba_id?: unknown; phone_number_id?: unknown; error_code?: unknown };
      } | null;
      try {
        payload = JSON.parse(event.data) as typeof payload;
      } catch {
        return;
      }
      if (payload?.type !== "WA_EMBEDDED_SIGNUP") return;
      if (payload.event === "CANCEL") {
        cancel();
        return;
      }
      if (payload.event === "ERROR") {
        const errorCode = payload.data?.error_code;
        const code = typeof errorCode === "string" || typeof errorCode === "number"
          ? String(errorCode)
          : "";
        fail(/^\d{1,12}$/.test(code)
          ? `Meta informó un error al conectar WhatsApp (código ${code}).`
          : "Meta informó un error al conectar WhatsApp.");
        return;
      }
      if (payload.event === "FINISH_ONLY_WABA" || payload.event === "FINISH_WHATSAPP_BUSINESS_APP_ONBOARDING") {
        fail("Selecciona un número de WhatsApp en el flujo de Cloud API de Meta.");
        return;
      }
      if (payload.event === "FINISH") {
        const { waba_id, phone_number_id } = payload.data ?? {};
        if (
          typeof waba_id !== "string" ||
          typeof phone_number_id !== "string"
        ) {
          fail("Meta completó la autorización sin devolver un número de WhatsApp.");
          return;
        }
        number = { businessAccountId: waba_id, phoneNumberId: phone_number_id };
        finish();
      }
    };

    const timeout = window.setTimeout(() => {
      fail("Meta no respondió a tiempo. Cierra la ventana de Meta si sigue abierta y vuelve a intentar.");
    }, 15 * 60_000);
    window.addEventListener("message", onMessage);
    signal.addEventListener("abort", cancel, { once: true });

    try {
      sdk.login(
        (response) => {
          code = response?.authResponse?.code;
          if (code) finish();
          else fail("Meta cerró la autorización sin devolver un código. Revisa el mensaje en la ventana de Meta y vuelve a intentar.");
        },
        {
          config_id: configId,
          response_type: "code",
          override_default_response_type: true,
          extras: { setup: {} },
        },
      );
    } catch {
      fail("El SDK de Meta no pudo iniciar la autorización de WhatsApp.");
    }
  });
}
