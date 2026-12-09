import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

const PRODUCT_MATCHING_INSTRUCTIONS = `The catalog is in context.products, with fields id, name, and folio.
Use an exact folio when supplied. Otherwise match by name, allowing minor spelling and Spanish gender or number differences (for example, "manzana rojo" and "manzana roja"). A catalog name may include an extra prefix or grade (such as "Prueba" or "Primera"). Use the unique matching product and keep requested varietal details such as color. If multiple products still match, ask which folio or variant the customer wants. Use the selected catalog entry's id as product_id.`;

function describeItems(value: unknown): string {
  if (Array.isArray(value)) return `array(${value.length})`;
  if (value === undefined) return 'missing';
  if (value === null) return 'null';
  return typeof value;
}

export interface AiInterpretation {
  intent: string;
  confidence: number;
  extractedData: Record<string, unknown>;
  replyText: string;
  provider: string;
}

@Injectable()
export class AiService {
  private readonly logger = new Logger(AiService.name);

  constructor(private readonly configService: ConfigService) {}

  async interpretMessage(
    message: string,
    context: Record<string, unknown> = {},
  ): Promise<AiInterpretation> {
    const provider =
      this.configService.get<string>('AI_PROVIDER')?.toLowerCase() ??
      'heuristic';

    try {
      if (provider === 'openai') {
        return await this.callOpenAi(message, context);
      }

      if (provider === 'gemini') {
        return await this.callGemini(message, context);
      }
    } catch (error) {
      this.logger.warn(
        `AI provider ${provider} failed, using heuristic fallback: ${String(error)}`,
      );
    }

    return this.buildHeuristicInterpretation(message, context, provider);
  }

  private async callOpenAi(
    message: string,
    context: Record<string, unknown>,
  ): Promise<AiInterpretation> {
    const apiKey = this.configService.get<string>('OPENAI_API_KEY');
    const model = this.configService.get<string>('AI_MODEL') ?? 'gpt-6-luna';
    const baseUrl =
      this.configService.get<string>('OPENAI_BASE_URL') ??
      'https://api.openai.com/v1';

    if (!apiKey) {
      this.logger.warn('OpenAI fallback: OPENAI_API_KEY is not configured');
      return this.buildHeuristicInterpretation(message, context, 'openai');
    }

    const prompt = `You are an order assistant for a produce business. The user message may be in Spanish.
${PRODUCT_MATCHING_INSTRUCTIONS}

Respond with ONLY a JSON object with these keys:
- intent: "CREATE_ORDER" if the user wants to order products, otherwise "GENERAL_QUERY"
- confidence: number between 0 and 1
- extractedData: object with key "items" as array of { product_id, quantity } matched from catalog. Empty array if no match.
- replyText: a brief reply in Spanish confirming the order items found, or asking for clarification if nothing matched.`;

    const response = await fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        messages: [
          { role: 'system', content: prompt },
          {
            role: 'user',
            content: `message=${message}\ncontext=${JSON.stringify(context)}`,
          },
        ],
      }),
    });

    if (!response.ok) {
      this.logger.warn(`OpenAI fallback: HTTP ${response.status}`);
      return this.buildHeuristicInterpretation(message, context, 'openai');
    }

    const data = (await response.json()) as {
      choices?: Array<{
        message?: { content?: string };
        finish_reason?: unknown;
      }>;
    };

    const choice = data.choices?.[0];
    const content = choice?.message?.content;
    if (!content) {
      this.logger.warn('OpenAI fallback: response has no message content');
    }

    const requestId = response.headers.get('x-request-id') ?? '';
    const finishReason =
      typeof choice?.finish_reason === 'string' ? choice.finish_reason : '';
    const diagnostic = `requestId=${/^req_[a-zA-Z0-9]{1,80}$/.test(requestId) ? requestId : 'none'} finishReason=${/^(stop|length|content_filter|tool_calls|function_call)$/.test(finishReason) ? finishReason : 'unknown'}`;
    return this.parseModelResponse(
      content,
      message,
      context,
      'openai',
      diagnostic,
    );
  }

  private async callGemini(
    message: string,
    context: Record<string, unknown>,
  ): Promise<AiInterpretation> {
    const apiKey = this.configService.get<string>('GEMINI_API_KEY');
    const model =
      this.configService.get<string>('AI_MODEL') ?? 'gemini-1.5-flash';
    const baseUrl =
      this.configService.get<string>('GEMINI_BASE_URL') ??
      'https://generativelanguage.googleapis.com/v1beta';

    if (!apiKey) {
      return this.buildHeuristicInterpretation(message, context, 'gemini');
    }

    const prompt = `You are an order assistant for a produce business. The user message may be in Spanish.
${PRODUCT_MATCHING_INSTRUCTIONS}

Respond with ONLY a raw JSON object (no markdown, no code fences) with these keys:
- intent: "CREATE_ORDER" if the user wants to order products, otherwise "GENERAL_QUERY"
- confidence: number between 0 and 1
- extractedData: object with key "items" as array of { product_id, quantity } matched from catalog. Empty array if no match.
- replyText: a brief reply in Spanish confirming the order items found, or asking for clarification if nothing matched.`;
    const response = await fetch(`${baseUrl}/models/${model}:generateContent`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey,
      },
      body: JSON.stringify({
        contents: [
          {
            parts: [
              {
                text: `${prompt}\nmessage=${message}\ncontext=${JSON.stringify(context)}`,
              },
            ],
          },
        ],
      }),
    });

    const data = (await response.json()) as {
      candidates?: Array<{
        content?: { parts?: Array<{ text?: string }> };
      }>;
    };

    const content = data.candidates?.[0]?.content?.parts
      ?.map((part) => part.text ?? '')
      .join('')
      .trim();
    return this.parseModelResponse(content, message, context, 'gemini');
  }

  private parseModelResponse(
    content: string | undefined,
    message: string,
    context: Record<string, unknown>,
    provider: string,
    diagnostic?: string,
  ): AiInterpretation {
    if (!content) {
      return this.buildHeuristicInterpretation(message, context, provider);
    }

    // Strip markdown code fences if the model wrapped its response in ```json ... ```
    const stripped = content
      .replace(/^```(?:json)?\s*/i, '')
      .replace(/\s*```$/, '')
      .trim();

    try {
      const parsed = JSON.parse(stripped) as Partial<AiInterpretation> & {
        items?: unknown;
        extracted_data?: { items?: unknown };
      };
      const items = parsed.extractedData?.items;
      if (
        diagnostic &&
        parsed.intent === 'CREATE_ORDER' &&
        !(Array.isArray(items) && items.length > 0)
      ) {
        this.logger.warn(
          `[openai:order-extraction] ${diagnostic} extractedData.items=${describeItems(items)} root.items=${describeItems(parsed.items)} extracted_data.items=${describeItems(parsed.extracted_data?.items)}`,
        );
      }
      return {
        intent: parsed.intent ?? 'GENERAL_QUERY',
        confidence:
          typeof parsed.confidence === 'number' ? parsed.confidence : 0.7,
        extractedData: parsed.extractedData ?? {},
        replyText:
          parsed.replyText ??
          'Gracias por tu mensaje. En breve te confirmamos detalles.',
        provider,
      };
    } catch {
      return {
        intent: 'GENERAL_QUERY',
        confidence: 0.65,
        extractedData: {},
        replyText: content,
        provider,
      };
    }
  }

  private buildHeuristicInterpretation(
    message: string,
    context: Record<string, unknown>,
    provider: string,
  ): AiInterpretation {
    const normalized = message.toLowerCase();
    const looksLikeOrder = /(pedido|orden|comprar|cotiza|precio|kilo|kg)/.test(
      normalized,
    );

    if (looksLikeOrder) {
      return {
        intent: 'CREATE_ORDER',
        confidence: 0.72,
        extractedData: { rawText: message, ...context },
        replyText:
          'Por el momento no pude identificar los productos y las cantidades de tu pedido.',
        provider,
      };
    }

    return {
      intent: 'GENERAL_QUERY',
      confidence: 0.6,
      extractedData: { rawText: message, ...context },
      replyText:
        'Gracias por escribirnos. Contanos qué productos necesitás y te ayudamos al instante.',
      provider,
    };
  }
}
