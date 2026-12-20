export const DEFAULT_MODEL = 'gemini-3.5-flash-lite';

export class LlmError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(message: string, status: number, code: string) {
    super(message);
    this.name = 'LlmError';
    this.status = status;
    this.code = code;
  }
}

export interface JsonRequest {
  system: string;
  user: string;
  schema: unknown;
  maxOutputTokens: number;
}

/** All model calls go through this interface so the provider can be swapped. */
export interface LlmProvider {
  name: string;
  generateJson(request: JsonRequest): Promise<string>;
}

const GEMINI_API_BASE = 'https://generativelanguage.googleapis.com/v1beta/models';
const TIMEOUT_MS = 25_000;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

class GeminiProvider implements LlmProvider {
  readonly name = 'gemini';

  async generateJson(request: JsonRequest): Promise<string> {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      throw new LlmError(
        'Extraction is not set up yet. Add GEMINI_API_KEY on the server.',
        503,
        'not_configured',
      );
    }
    const model = process.env.GEMINI_MODEL || DEFAULT_MODEL;

    let response: Response;
    try {
      response = await fetch(`${GEMINI_API_BASE}/${model}:generateContent`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey,
        },
        signal: AbortSignal.timeout(TIMEOUT_MS),
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: request.system }] },
          contents: [{ role: 'user', parts: [{ text: request.user }] }],
          generationConfig: {
            responseMimeType: 'application/json',
            responseJsonSchema: request.schema,
            maxOutputTokens: request.maxOutputTokens,
            temperature: 0.1,
          },
        }),
      });
    } catch (error) {
      const timedOut = error instanceof Error && error.name === 'TimeoutError';
      throw new LlmError(
        timedOut
          ? 'The reader took too long. Please try again.'
          : 'Could not reach the reader. Please try again.',
        502,
        timedOut ? 'timeout' : 'network',
      );
    }

    let payload: unknown = null;
    try {
      payload = await response.json();
    } catch {
      payload = null;
    }

    if (!response.ok) {
      throw mapGeminiError(response.status, payload);
    }

    const candidates =
      isRecord(payload) && Array.isArray(payload.candidates) ? payload.candidates : [];
    const candidate = candidates.length > 0 && isRecord(candidates[0]) ? candidates[0] : null;
    const content = candidate && isRecord(candidate.content) ? candidate.content : null;
    const parts = content && Array.isArray(content.parts) ? content.parts : [];
    const text = parts
      .filter(
        (part): part is { text: string } =>
          isRecord(part) && part.thought !== true && typeof part.text === 'string',
      )
      .map((part) => part.text)
      .join('');

    const finishReason =
      candidate && typeof candidate.finishReason === 'string' ? candidate.finishReason : '';
    if (!text || finishReason === 'MAX_TOKENS') {
      throw new LlmError(
        'The reader returned an incomplete answer. Try a shorter capture.',
        502,
        'truncated',
      );
    }
    return text;
  }
}

function mapGeminiError(httpStatus: number, payload: unknown): LlmError {
  const error = isRecord(payload) && isRecord(payload.error) ? payload.error : null;
  const status = error && typeof error.status === 'string' ? error.status.toUpperCase() : '';
  const message = error && typeof error.message === 'string' ? error.message.toLowerCase() : '';

  if (
    httpStatus === 401 ||
    httpStatus === 403 ||
    status === 'UNAUTHENTICATED' ||
    status === 'PERMISSION_DENIED' ||
    (httpStatus === 400 && (message.includes('api key') || message.includes('api_key')))
  ) {
    return new LlmError(
      'The reader is not set up correctly. Check GEMINI_API_KEY.',
      503,
      'not_configured',
    );
  }
  if (httpStatus === 429 || status === 'RESOURCE_EXHAUSTED') {
    return new LlmError('The reader is busy. Please try again in a minute.', 503, 'busy');
  }
  if (httpStatus === 404 || status === 'NOT_FOUND') {
    return new LlmError(
      'The reader model is not available. Check GEMINI_MODEL.',
      503,
      'model_unavailable',
    );
  }
  return new LlmError('The reader returned an unexpected answer. Please try again.', 502, 'failed');
}

export function getLlmProvider(): LlmProvider {
  const name = (process.env.LLM_PROVIDER || 'gemini').toLowerCase();
  switch (name) {
    case 'gemini':
      return new GeminiProvider();
    default:
      throw new LlmError(`Unknown LLM provider: ${name}`, 503, 'not_configured');
  }
}
