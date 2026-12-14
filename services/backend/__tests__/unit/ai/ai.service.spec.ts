import { Test, TestingModule } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { AiService } from 'src/ai/ai.service';

describe('AiService', () => {
  let service: AiService;
  let config: ConfigService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AiService,
        {
          provide: ConfigService,
          useValue: {
            get: jest.fn(),
          },
        },
      ],
    }).compile();

    service = module.get<AiService>(AiService);
    config = module.get<ConfigService>(ConfigService);
  });

  afterEach(() => jest.restoreAllMocks());

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('uses local parsing for unsupported providers even with an OpenAI key', async () => {
    const settings: Record<string, string> = {
      AI_PROVIDER: 'unsupported',
      OPENAI_API_KEY: 'test-key',
    };
    jest
      .spyOn(config, 'get')
      .mockImplementation((key: string) => settings[key]);
    const fetchMock = jest
      .spyOn(globalThis, 'fetch')
      .mockRejectedValue(new Error());

    await expect(
      service.interpretMessage('Pedido de jitomate'),
    ).resolves.toMatchObject({
      intent: 'CREATE_ORDER',
      provider: 'heuristic',
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('extracts order items without setting an unsupported OpenAI temperature', async () => {
    const settings: Record<string, string> = {
      AI_PROVIDER: 'openai',
      OPENAI_API_KEY: 'test-key',
    };
    jest
      .spyOn(config, 'get')
      .mockImplementation((key: string) => settings[key]);

    const message = 'Pedido\nJitomate 10k';
    const context = {
      products: [{ id: 'p1', name: 'Jitomate', folio: 'JT' }],
    };
    const order = {
      intent: 'CREATE_ORDER',
      confidence: 0.95,
      extractedData: { items: [{ product_id: 'p1', quantity: 10 }] },
      replyText: 'Pedido de jitomate recibido.',
    };
    const response = Response.json({
      choices: [{ message: { content: JSON.stringify(order) } }],
    });
    const fetchMock = jest
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(response);

    await expect(service.interpretMessage(message, context)).resolves.toEqual({
      ...order,
      provider: 'openai',
    });
    const [[url, request]] = fetchMock.mock.calls;
    expect(url).toBe('https://api.openai.com/v1/chat/completions');
    if (typeof request?.body !== 'string') {
      throw new Error('Expected a JSON request body');
    }
    const body: unknown = JSON.parse(request.body);
    expect(body).toMatchObject({
      model: 'gpt-6-luna',
      messages: expect.arrayContaining([
        {
          role: 'user',
          content: `message=${message}\ncontext=${JSON.stringify(context)}`,
        },
      ]) as unknown,
    });
    expect(body).not.toHaveProperty('temperature');
  });
});
