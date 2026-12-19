type SignupConfig = {
  appId: string;
  apiVersion: string;
  configId: string;
};

type MetaSdk = {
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

const metaWindow = () => window as Window & { FB?: MetaSdk };
const facebookOrigins = new Set([
  "https://www.facebook.com",
  "https://web.facebook.com",
  "https://facebook.com",
]);

let sdkLoading: Promise<MetaSdk> | undefined;

export function loadMetaSdk(config: SignupConfig) {
  sdkLoading ??= new Promise<MetaSdk>((resolve, reject) => {
    const loaded = metaWindow().FB;
    if (loaded) {
      resolve(loaded);
      return;
    }

    const script = document.createElement("script");
    script.src = "https://connect.facebook.net/es_LA/sdk.js";
    script.async = true;
    const fail = () => {
      window.clearTimeout(timeout);
      script.remove();
      reject(new Error("No se pudo cargar la conexión con Meta."));
    };
    const timeout = window.setTimeout(fail, 12_000);
    script.onerror = fail;
    script.onload = () => {
      const sdk = metaWindow().FB;
      if (!sdk) {
        fail();
        return;
      }
      window.clearTimeout(timeout);
      resolve(sdk);
    };
    document.head.append(script);
  }).catch((error: unknown) => {
    sdkLoading = undefined;
    throw error;
  });

  return sdkLoading.then((sdk) => {
    sdk.init({ appId: config.appId, version: config.apiVersion });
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
    const fail = () => {
      cleanup();
      reject(
        new Error("Meta no completó la conexión con un número de WhatsApp."),
      );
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
        data?: { waba_id?: unknown; phone_number_id?: unknown };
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
      if (
        payload.event === "ERROR" ||
        payload.event === "FINISH_ONLY_WABA" ||
        payload.event === "FINISH_WHATSAPP_BUSINESS_APP_ONBOARDING"
      ) {
        fail();
        return;
      }
      if (payload.event === "FINISH") {
        const { waba_id, phone_number_id } = payload.data ?? {};
        if (
          typeof waba_id !== "string" ||
          typeof phone_number_id !== "string"
        ) {
          fail();
          return;
        }
        number = { businessAccountId: waba_id, phoneNumberId: phone_number_id };
        finish();
      }
    };

    const timeout = window.setTimeout(fail, 15 * 60_000);
    window.addEventListener("message", onMessage);
    signal.addEventListener("abort", cancel, { once: true });

    try {
      sdk.login(
        (response) => {
          code = response.authResponse?.code;
          if (code) finish();
          else cancel();
        },
        {
          config_id: configId,
          response_type: "code",
          override_default_response_type: true,
          extras: { setup: {} },
        },
      );
    } catch {
      fail();
    }
  });
}
