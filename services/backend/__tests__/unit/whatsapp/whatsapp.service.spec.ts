import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHmac } from 'node:crypto';
import { AiService } from 'src/ai/ai.service';
import { WhatsappService } from 'src/whatsapp/whatsapp.service';

describe('WhatsappService', () => {
  let service: WhatsappService;
  const findAssignment = jest.fn((phoneNumberId?: string) =>
    Promise.resolve(
      phoneNumberId === 'test-number'
        ? {
            organizationId: 'org-1',
            botUserId: 'user-1',
            phoneNumberId,
            encryptedToken: 'fixture-ciphertext',
            reauthorizationRequired: false,
          }
        : null,
    ),
  );
  const findByPhone = jest.fn().mockResolvedValue({ id: 'client-1' });
  const product = {
    id: 'product-1',
    name: 'Prueba Manzana roja – Primera',
    folio: 'P0007',
  };
  const orderCatalog = [
    ...Array.from({ length: 25 }, (_, index) => ({
      id: `product-${index + 2}`,
      name: `Producto ${index + 2}`,
      folio: `P${index + 2}`,
    })),
    product,
  ];
  const listOrderCatalog = jest.fn().mockResolvedValue(orderCatalog);
  const createOrder = jest.fn().mockResolvedValue({ id: 'order-1' });
  const interpretMessage = jest.fn<
    ReturnType<AiService['interpretMessage']>,
    Parameters<AiService['interpretMessage']>
  >();

  beforeEach(() => {
    jest.clearAllMocks();
    interpretMessage.mockResolvedValue({
      intent: 'CREATE_ORDER',
      confidence: 1,
      extractedData: { items: [{ product_id: product.id, quantity: 1 }] },
      replyText: 'Pedido recibido',
      provider: 'openai',
    });
    service = new WhatsappService(
      {
        whatsapp: {
          verifyToken: 'verify-token',
          apiVersion: 'v20.0',
          appSecret: 'secret',
        },
      } as never,
      { interpretMessage } as never,
      {
        findByPhone,
        findOne: jest.fn().mockResolvedValue({ id: 'client-1' }),
      } as never,
      {
        listOrderCatalog,
        findOne: jest.fn().mockResolvedValue(product),
      } as never,
      { create: createOrder } as never,
      { findAssignment, getAccessToken: () => undefined } as never,
    );
  });

  it('asks for order details when the OpenAI fallback extracts no items', async () => {
    const config = {
      get: (key: string) => (key === 'AI_PROVIDER' ? 'openai' : undefined),
    } as ConfigService;
    const ai = new AiService(config);
    interpretMessage.mockImplementationOnce((message, context) =>
      ai.interpretMessage(message, context),
    );
    const send = jest.spyOn(service, 'sendTextMessage').mockResolvedValue({
      sent: true,
      providerMessageId: null,
    });
    const payload = {
      entry: [
        {
          changes: [
            {
              value: {
                metadata: { phone_number_id: 'test-number' },
                messages: [
                  {
                    from: '5215551234567',
                    text: {
                      body: 'Pedido\nJitomate 10k\nCebolla 5k\nMango 3 k\nHaba seca 1k',
                    },
                  },
                ],
              },
            },
          ],
        },
      ],
    };
    const rawBody = JSON.stringify(payload);
    const signature = `sha256=${createHmac('sha256', 'secret').update(rawBody).digest('hex')}`;

    await service.handleWebhook(payload, signature, rawBody);

    expect(createOrder).not.toHaveBeenCalled();
    expect(send).toHaveBeenCalledWith(
      '525551234567',
      expect.stringContaining('No pude registrar tu pedido'),
      expect.objectContaining({ phoneNumberId: 'test-number' }),
    );
  });

  it('logs the reason for rejection without exposing the signature or message ID', async () => {
    const log = jest.spyOn(Logger.prototype, 'log').mockImplementation();
    const warn = jest.spyOn(Logger.prototype, 'warn').mockImplementation();
    const messageId = 'wamid.test-message';
    const payload = {
      entry: [{ changes: [{ value: { messages: [{ id: messageId }] } }] }],
    };
    const rawBody = JSON.stringify(payload);
    const signature = `sha256=${createHmac('sha256', 'different-secret').update(rawBody).digest('hex')}`;
    try {
      await expect(
        service.handleWebhook(payload, signature, rawBody),
      ).rejects.toThrow('Invalid webhook signature');
      expect(log).not.toHaveBeenCalled();
      expect(warn.mock.calls).toEqual([
        [
          '[webhook:incoming] Invalid signature httpStatus=401 reason=signature_mismatch',
        ],
      ]);
    } finally {
      log.mockRestore();
      warn.mockRestore();
    }
  });

  it('creates orders using the assignment for the signed receiving number only', async () => {
    const changes = ['unlinked-number', 'test-number', undefined].map(
      (phoneNumberId) => ({
        value: {
          metadata: { phone_number_id: phoneNumberId },
          messages: [
            { from: '5215551234567', text: { body: 'Manzana rojo 1k' } },
          ],
        },
      }),
    );
    const payload = { entry: [{ changes }] };
    const rawBody = JSON.stringify(payload);
    const signature = `sha256=${createHmac('sha256', 'secret').update(rawBody).digest('hex')}`;

    await expect(
      service.handleWebhook(payload, 'invalid', rawBody),
    ).rejects.toThrow('Invalid webhook signature');
    expect(findAssignment).not.toHaveBeenCalled();

    await service.handleWebhook(payload, signature, rawBody);

    expect(findByPhone).toHaveBeenCalledTimes(1);
    expect(findByPhone).toHaveBeenCalledWith('525551234567', 'org-1');
    expect(listOrderCatalog).toHaveBeenCalledWith('org-1');
    expect(interpretMessage).toHaveBeenCalledWith('Manzana rojo 1k', {
      channel: 'whatsapp',
      from: '525551234567',
      clientId: 'client-1',
      products: orderCatalog,
    });
    expect(createOrder).toHaveBeenCalledTimes(1);
    expect(createOrder).toHaveBeenCalledWith(
      expect.objectContaining({
        user_id: 'user-1',
        client_id: 'client-1',
        status: 'PENDING_REVIEW',
        origin: 'WHATSAPP',
        items: [{ product_id: product.id, quantity: 1, unit_price: 0 }],
      }),
      'org-1',
    );
  });
});
