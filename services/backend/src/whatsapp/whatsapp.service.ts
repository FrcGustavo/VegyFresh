import {
  Injectable,
  Logger,
  UnauthorizedException,
  BadRequestException,
  Inject,
} from '@nestjs/common';
import type { ConfigType } from '@nestjs/config';
import { createHmac, timingSafeEqual } from 'crypto';
import { AiService } from '../ai/ai.service';
import { ClientsService } from '../clients/clients.service';
import { ProductsService } from '../catalog/products/products.service';
import { Product } from '../catalog/products/entities/product.entity';
import { OrdersService } from '../orders/orders.service';
import { OrderOrigin, OrderStatus } from '../orders/entities/order.entity';
import config from '../config';
import {
  WhatsappOrderSettingsService,
  type WhatsappOrderAssignment,
} from './whatsapp-order-settings.service';

type MetaMessage = {
  from: string;
  text?: { body?: string };
};

type MetaWebhookPayload = {
  entry?: Array<{
    changes?: Array<{
      value?: {
        metadata?: { phone_number_id?: string };
        messages?: MetaMessage[];
      };
    }>;
  }>;
};

@Injectable()
export class WhatsappService {
  private readonly logger = new Logger(WhatsappService.name);

  constructor(
    @Inject(config.KEY) private readonly appConfig: ConfigType<typeof config>,
    private readonly aiService: AiService,
    private readonly clientsService: ClientsService,
    private readonly productsService: ProductsService,
    private readonly ordersService: OrdersService,
    private readonly orderSettings: WhatsappOrderSettingsService,
  ) {}

  verifyWebhook(
    mode?: string,
    verifyToken?: string,
    challenge?: string,
  ): string | null {
    const expectedToken = this.appConfig.whatsapp.verifyToken;

    if (
      mode === 'subscribe' &&
      challenge &&
      verifyToken &&
      expectedToken &&
      verifyToken === expectedToken
    ) {
      this.logger.log(`[webhook:verify] ✅ Verification successful`);
      return challenge;
    }

    this.logger.warn(`[webhook:verify] ❌ Verification failed`);
    return null;
  }

  async handleWebhook(
    payload: unknown,
    signature?: string,
    rawBody?: string,
  ): Promise<void> {
    const signatureFailure = this.getSignatureFailure(signature, rawBody);
    if (signatureFailure) {
      this.logger.warn(
        `[webhook:incoming] Invalid signature httpStatus=401 reason=${signatureFailure}`,
      );
      throw new UnauthorizedException('Invalid webhook signature');
    }

    for (const value of this.extractMessageEvents(payload)) {
      const assignment = await this.orderSettings.findAssignment(
        value.metadata?.phone_number_id,
      );
      if (!assignment) {
        this.logger.warn('[webhook:incoming] No WhatsApp assignment');
        continue;
      }

      for (const message of value.messages ?? []) {
        const incomingText = message.text?.body?.trim();
        if (!incomingText) continue;

        await this.processMessage(
          this.normalizePhone(message.from),
          incomingText,
          assignment,
        );
      }
    }
  }

  private async processMessage(
    phone: string,
    text: string,
    assignment: WhatsappOrderAssignment,
  ): Promise<void> {
    const { organizationId } = assignment;
    const client = await this.clientsService.findByPhone(phone, organizationId);
    const catalog = await this.productsService.listOrderCatalog(organizationId);

    const interpretation = await this.aiService.interpretMessage(text, {
      channel: 'whatsapp',
      from: phone,
      clientId: client?.id ?? null,
      products: catalog,
    });

    const hasIntent = interpretation.intent === 'CREATE_ORDER';
    const hasClient = !!client;
    const hasItems =
      Array.isArray(interpretation.extractedData?.items) &&
      (interpretation.extractedData.items as unknown[]).length > 0;

    let replyText = interpretation.replyText;
    if (hasIntent && !hasClient) {
      replyText =
        'No pude asociar este número con un cliente para registrar el pedido.';
    } else if (hasIntent && !hasItems) {
      replyText =
        'No pude registrar tu pedido. Indícame el nombre o folio de cada producto y la cantidad con su unidad.';
    } else if (hasIntent && client) {
      const created = await this.createOrderFromInterpretation(
        client.id,
        interpretation.extractedData,
        assignment,
      );
      if (!created) {
        replyText =
          'No pude registrar tu pedido. Por favor, inténtalo de nuevo.';
      }
    }

    await this.sendTextMessage(phone, replyText, assignment);
  }

  private async createOrderFromInterpretation(
    clientId: string,
    extractedData: Record<string, unknown>,
    { organizationId, botUserId }: WhatsappOrderAssignment,
  ): Promise<boolean> {
    const rawItems = extractedData.items as Array<{
      product_id: string;
      quantity: number;
    }>;

    const validRaw = rawItems.filter((i) => i?.product_id && i.quantity > 0);
    if (validRaw.length === 0) {
      this.logger.warn('[order:create] No valid items extracted — skipping');
      return false;
    }

    // Load client with its price list
    const client = await this.clientsService.findOne(clientId, organizationId);
    const priceListId = client.priceList?.id ?? null;

    // Fetch each product from DB and resolve unit_price from client's price list
    const items: Array<{
      product_id: string;
      quantity: number;
      unit_price: number;
    }> = [];

    for (const raw of validRaw) {
      let product: Product;
      try {
        product = await this.productsService.findOne(
          raw.product_id,
          organizationId,
        );
      } catch {
        this.logger.warn(
          `[order:create] Product id=${raw.product_id} not found in DB — skipping item`,
        );
        continue;
      }

      // Resolve price: match client price list, fallback to 0
      let unit_price = 0;
      if (priceListId && product.productPrices?.length) {
        const match = product.productPrices.find(
          (pp) => pp.price_list_id === priceListId,
        );
        if (match) unit_price = match.price;
      }

      items.push({
        product_id: product.id,
        quantity: raw.quantity,
        unit_price,
      });
    }

    if (items.length === 0) {
      this.logger.warn(
        '[order:create] No products resolved from DB — skipping',
      );
      return false;
    }

    try {
      const order = await this.ordersService.create(
        {
          client_id: clientId,
          user_id: botUserId,
          status: OrderStatus.PENDING_REVIEW,
          origin: OrderOrigin.WHATSAPP,
          items,
        },
        organizationId,
      );
      this.logger.log(
        `[order:create] ✅ Draft order created id=${order.id} items=${items.length}`,
      );
      return true;
    } catch (err) {
      this.logger.error(
        `[order:create] ❌ Failed to create order: ${String(err)}`,
      );
      return false;
    }
  }

  async sendTextMessage(
    to: string,
    text: string,
    assignment: WhatsappOrderAssignment | null,
  ) {
    if (!to || !text) {
      throw new BadRequestException('Both to and text are required');
    }

    const normalizedTo = this.normalizePhone(to);
    const accessToken =
      assignment && this.orderSettings.getAccessToken(assignment);
    const version = this.appConfig.whatsapp.apiVersion || 'v27.0';

    if (!assignment || !accessToken) {
      this.logger.warn('[webhook:send] No usable WhatsApp credential');
      return { sent: false, skipped: 'missing_credentials' };
    }

    const url = `https://graph.facebook.com/${version}/${assignment.phoneNumberId}/messages`;

    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify({
        messaging_product: 'whatsapp',
        to: normalizedTo,
        type: 'text',
        text: { body: text },
      }),
    });

    const data = (await response.json()) as {
      messages?: Array<{ id?: string }>;
      error?: { message?: string; code?: number; error_subcode?: number };
    };

    if (!response.ok) {
      const message =
        data.error?.message ?? `Meta API error ${response.status}`;
      this.logger.error(
        `[webhook:send] Meta rejected message httpStatus=${response.status} code=${data.error?.code ?? 'none'} subcode=${data.error?.error_subcode ?? 'none'}`,
      );
      if (data.error?.code === 190) {
        await this.orderSettings.flagInvalidToken(assignment).catch(() => {
          this.logger.warn(
            'Could not save the WhatsApp reauthorization status',
          );
        });
        return {
          sent: false,
          error: 'La credencial de WhatsApp fue rechazada por Meta.',
        };
      }
      return { sent: false, error: message };
    }

    return {
      sent: true,
      providerMessageId: data.messages?.[0]?.id ?? null,
    };
  }

  /**
   * Normalizes phone numbers for the WhatsApp Cloud API.
   * Mexico numbers arrive as 521XXXXXXXXXX but the API requires 52XXXXXXXXXX.
   */
  private normalizePhone(phone: string): string {
    const digits = phone.replace(/\D/g, '');
    if (digits.startsWith('521') && digits.length === 13) {
      return `52${digits.slice(3)}`;
    }
    return digits;
  }

  private getSignatureFailure(signature?: string, rawBody?: string) {
    const appSecret = this.appConfig.whatsapp.appSecret;

    if (!appSecret) return 'missing_app_secret';
    if (!signature) return 'missing_signature_header';
    if (!rawBody) return 'missing_raw_body';

    const expected = `sha256=${createHmac('sha256', appSecret).update(rawBody).digest('hex')}`;
    const signatureBuffer = Buffer.from(signature);
    const expectedBuffer = Buffer.from(expected);

    if (signatureBuffer.length !== expectedBuffer.length) {
      return 'invalid_signature_length';
    }

    return timingSafeEqual(signatureBuffer, expectedBuffer)
      ? null
      : 'signature_mismatch';
  }

  private extractMessageEvents(payload: unknown) {
    if (!payload || typeof payload !== 'object') {
      return [];
    }

    const metaPayload = payload as MetaWebhookPayload;
    const entries = metaPayload.entry ?? [];

    return entries.flatMap((entry) =>
      (entry.changes ?? []).flatMap(({ value }) =>
        value?.messages?.length ? [value] : [],
      ),
    );
  }
}
