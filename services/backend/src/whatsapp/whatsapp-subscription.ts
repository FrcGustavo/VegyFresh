import { BadGatewayException, ConflictException } from '@nestjs/common';
import { createHmac, randomInt } from 'node:crypto';

export class WhatsappGraphError extends Error {
  constructor(readonly code?: number) {
    super('Meta Graph API rejected the WhatsApp request');
  }
}

type GraphPage<T> = {
  data: T[];
  paging?: { next?: string; cursors?: { after?: string } };
};

type TokenInfo = {
  is_valid: boolean;
  app_id: string;
  scopes?: string[];
  expires_at?: number;
};

export class WhatsappGraph {
  constructor(
    private readonly version: string,
    private readonly appId: string,
    private readonly appSecret: string,
  ) {}

  async exchange(code: string) {
    const { access_token: token } = await this.request<{
      access_token: string;
    }>('oauth/access_token', {
      client_id: this.appId,
      client_secret: this.appSecret,
      code,
    });
    return { token, ...(await this.inspect(token)) };
  }

  async renew(token: string) {
    const { id, client_business_id: businessId } = await this.request<{
      id: string;
      client_business_id: string;
    }>('me', { fields: 'client_business_id' }, token);
    if (!/^\d+$/.test(businessId) || !/^\d+$/.test(id)) {
      throw new WhatsappGraphError();
    }

    const { access_token: nextToken } = await this.request<{
      access_token: string;
    }>(`${businessId}/system_user_access_tokens`, {}, token, {
      appsecret_proof: this.proof(token),
      system_user_id: id,
      set_token_expires_in_60_days: true,
    });
    return { token: nextToken, ...(await this.inspect(nextToken)) };
  }

  async ensureSubscription(
    token: string,
    businessAccountId: string,
    phoneNumberId: string,
  ) {
    const phone = await this.find<{
      id: string;
      status?: string;
      platform_type?: string;
      display_phone_number?: string;
    }>(
      `${businessAccountId}/phone_numbers`,
      { fields: 'id,status,platform_type,display_phone_number' },
      token,
      (number) => number.id === phoneNumberId,
    );
    if (!phone) {
      throw new ConflictException(
        'El número elegido no pertenece a la cuenta autorizada en Meta.',
      );
    }

    const subscriptions = `${businessAccountId}/subscribed_apps`;
    const hasApp = () =>
      this.find<{ whatsapp_business_api_data?: { id?: string } }>(
        subscriptions,
        {},
        token,
        (entry) => entry.whatsapp_business_api_data?.id === this.appId,
      );

    if (!(await hasApp())) {
      await this.request(subscriptions, {}, token, {});
      if (!(await hasApp())) throw new WhatsappGraphError();
    }

    if (phone.status !== 'CONNECTED' || phone.platform_type !== 'CLOUD_API') {
      const { success } = await this.request<{ success: boolean }>(
        `${phoneNumberId}/register`,
        {},
        token,
        {
          messaging_product: 'whatsapp',
          pin: randomInt(1_000_000).toString().padStart(6, '0'),
        },
      );
      if (!success) throw new WhatsappGraphError();
    }
    return phone.display_phone_number ?? null;
  }

  private async inspect(token: string) {
    if (!token) throw new WhatsappGraphError();
    const { data } = await this.request<{ data: TokenInfo }>(
      'debug_token',
      { input_token: token },
      `${this.appId}|${this.appSecret}`,
    );
    if (
      !data?.is_valid ||
      data.app_id !== this.appId ||
      ![
        'business_management',
        'whatsapp_business_management',
        'whatsapp_business_messaging',
      ].every((scope) => data.scopes?.includes(scope))
    ) {
      throw new WhatsappGraphError(190);
    }
    return {
      expiresAt: data.expires_at ? new Date(data.expires_at * 1000) : null,
    };
  }

  private async find<T>(
    path: string,
    params: Record<string, string>,
    token: string,
    matches: (item: T) => boolean,
  ): Promise<T | undefined> {
    const cursors = new Set<string>();
    while (true) {
      const page = await this.request<GraphPage<T>>(path, params, token);
      const match = page.data.find(matches);
      if (match || !page.paging?.next) return match;

      // Graph's next URL can include the token. Rebuild the query on our fixed origin.
      const after = page.paging.cursors?.after;
      if (!after || cursors.has(after)) throw new WhatsappGraphError();
      cursors.add(after);
      params = { ...params, after };
    }
  }

  private proof(token: string) {
    return createHmac('sha256', this.appSecret).update(token).digest('hex');
  }

  private async request<T>(
    path: string,
    params: Record<string, string>,
    token?: string,
    body?: Record<string, string | boolean>,
  ): Promise<T> {
    const url = new URL(`https://graph.facebook.com/${this.version}/${path}`);
    url.search = new URLSearchParams(params).toString();
    try {
      const response = await fetch(url, {
        method: body ? 'POST' : 'GET',
        headers: {
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          ...(body ? { 'Content-Type': 'application/json' } : {}),
        },
        body: body ? JSON.stringify(body) : undefined,
        redirect: 'error',
        signal: AbortSignal.timeout(8_000),
      });
      const result = (await response.json()) as T & {
        error?: { code?: number };
      };
      if (!response.ok || result.error) {
        throw new WhatsappGraphError(result.error?.code);
      }
      return result;
    } catch (error) {
      if (error instanceof WhatsappGraphError) throw error;
      throw new BadGatewayException(
        'No se pudo completar la conexión con Meta.',
      );
    }
  }
}
