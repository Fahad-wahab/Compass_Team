import { GoogleGenAI, type Schema } from '@google/genai';
import { type z } from 'zod';
import { type GroundingSource } from '../src/shared/schemas.ts';

const DEFAULT_MODEL = 'gemini-4-hydrogen';
const FALLBACK_LITE_MODEL = 'gemini-3.5-flash-lite';

export class GeminiApiError extends Error {
  readonly statusCode: number;
  readonly isQuotaExhausted: boolean;

  constructor(message: string, statusCode: number, isQuotaExhausted = false) {
    super(message);
    this.name = 'GeminiApiError';
    this.statusCode = statusCode;
    this.isQuotaExhausted = isQuotaExhausted;
  }
}

let cachedClient: GoogleGenAI | null = null;

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new GeminiApiError(
      'GEMINI_API_KEY is not configured in the server environment. Please add it in Settings > Secrets.',
      503,
    );
  }

  if (!cachedClient) {
    cachedClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }

  return cachedClient;
}

function classifyGeminiError(error: unknown): GeminiApiError {
  if (error instanceof GeminiApiError) {
    return error;
  }

  const rawMsg = error instanceof Error ? error.message : String(error);
  const lower = rawMsg.toLowerCase();

  if (lower.includes('429') || lower.includes('resource_exhausted') || lower.includes('quota')) {
    return new GeminiApiError(
      'Gemini API rate limit or quota reached. Please wait a few seconds and retry, or check your billing-enabled API key in Settings > Secrets.',
      429,
      true,
    );
  }

  if (
    lower.includes('403') ||
    lower.includes('permission_denied') ||
    lower.includes('api_key_invalid') ||
    lower.includes('api key')
  ) {
    return new GeminiApiError(
      'The configured Gemini API key could not be authorized. Please verify GEMINI_API_KEY in Settings > Secrets.',
      403,
    );
  }

  return new GeminiApiError(
    'The AI service encountered a temporary error. Please try again in a moment.',
    502,
  );
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function runWithBackoff<T>(fn: () => Promise<T>, maxRetries = 1): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (error) {
      lastError = error;
      const classified = classifyGeminiError(error);
      const isTransient = classified.statusCode === 429 || classified.statusCode === 502;
      if (!isTransient || attempt === maxRetries) {
        throw classified;
      }
      await delay(1200 * (attempt + 1));
    }
  }
  throw classifyGeminiError(lastError);
}

export interface GroundedSearchResult {
  summaryText: string;
  sources: GroundingSource[];
}

/**
 * Queries Gemini with live Google Search grounding to retrieve real-world
 * opportunities and verified source URLs from groundingChunks.
 */
export async function generateGroundedSearch(
  prompt: string,
  model: string = DEFAULT_MODEL,
): Promise<GroundedSearchResult> {
  if (!prompt || prompt.trim().length === 0) {
    throw new GeminiApiError('generateGroundedSearch requires a non-empty prompt.', 400);
  }

  const ai = getGeminiClient();

  const response = await runWithBackoff(
    () =>
      ai.models.generateContent({
        model,
        contents: prompt,
        config: {
          tools: [{ googleSearch: {} }],
        },
      }),
    0,
  );

  const summaryText = response.text?.trim() ?? '';
  const rawChunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];

  const seenUrls = new Set<string>();
  const sources: GroundingSource[] = [];

  for (const chunk of rawChunks) {
    const uri = chunk.web?.uri?.trim();
    const title = chunk.web?.title?.trim();
    if (!uri || (!uri.startsWith('https://') && !uri.startsWith('http://'))) {
      continue;
    }
    if (seenUrls.has(uri)) {
      continue;
    }
    seenUrls.add(uri);
    sources.push({
      title: (title && title.length > 0 ? title : uri).slice(0, 200),
      url: uri.slice(0, 500),
    });
    if (sources.length >= 12) {
      break;
    }
  }

  if (!summaryText && sources.length === 0) {
    throw new GeminiApiError('Live search grounding did not return usable findings.', 502);
  }

  return {
    summaryText,
    sources,
  };
}

/**
 * Generates structured JSON output from Gemini using a responseSchema and
 * validates the parsed result against a strict Zod schema.
 */
export async function generateStructured<T>(
  prompt: string,
  jsonSchema: Schema,
  zodSchema: z.ZodType<T>,
  model: string = DEFAULT_MODEL,
): Promise<T> {
  if (!prompt || prompt.trim().length === 0) {
    throw new GeminiApiError('generateStructured requires a non-empty prompt.', 400);
  }

  const ai = getGeminiClient();

  let response;
  try {
    response = await runWithBackoff(
      () =>
        ai.models.generateContent({
          model,
          contents: prompt,
          config: {
            responseMimeType: 'application/json',
            responseSchema: jsonSchema,
          },
        }),
      1,
    );
  } catch (err) {
    const classified = classifyGeminiError(err);
    if (classified.isQuotaExhausted && model !== FALLBACK_LITE_MODEL) {
      response = await runWithBackoff(
        () =>
          ai.models.generateContent({
            model: FALLBACK_LITE_MODEL,
            contents: prompt,
            config: {
              responseMimeType: 'application/json',
              responseSchema: jsonSchema,
            },
          }),
        0,
      );
    } else {
      throw classified;
    }
  }

  const rawText = response.text?.trim();
  if (!rawText) {
    throw new GeminiApiError(
      'Gemini returned an empty response when structured JSON was expected.',
      502,
    );
  }

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(rawText);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    throw new GeminiApiError(`Failed to parse Gemini JSON output: ${message}`, 502);
  }

  const validation = zodSchema.safeParse(parsedJson);
  if (!validation.success) {
    const issueSummary = validation.error.issues
      .map((issue) => `${issue.path.join('.') || 'root'}: ${issue.message}`)
      .join('; ');
    throw new GeminiApiError(`Gemini output failed schema validation: ${issueSummary}`, 502);
  }

  return validation.data;
}
