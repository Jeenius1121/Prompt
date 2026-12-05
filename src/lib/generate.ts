import { generateJsonText, AIError, type AIImage, type JsonRequest, type ProviderConfig } from './ai';
import {
  SYSTEM_PROMPT,
  QUESTIONS_SYSTEM_PROMPT,
  RESULT_SCHEMA,
  QUESTIONS_SCHEMA,
  buildGenerationMessage,
  buildRefineMessage,
  buildQuestionsMessage,
  parsePromptResult,
  parseQuestions,
  type GenerationInput,
  type PromptResult,
  type QuestionSet,
} from './promptEngine';
import type { Settings } from './storage';

export function providerConfig(s: Settings): ProviderConfig {
  return {
    provider: s.provider,
    apiKey: s.keys[s.provider] ?? '',
    model: s.models[s.provider] ?? '',
    baseUrl: s.provider === 'openai' ? s.openaiBaseUrl : undefined,
    effort: s.effort,
  };
}

/** Calls the provider and parses the JSON answer, retrying once if the JSON is malformed. */
async function callAndParse<T>(cfg: ProviderConfig, req: JsonRequest, parse: (text: string) => T): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt < 2; attempt++) {
    const text = await generateJsonText(cfg, req);
    try {
      return parse(text);
    } catch (e) {
      lastError = e;
      if (req.signal?.aborted) break;
    }
  }
  throw new AIError(
    'La réponse de l’IA était illisible. Réessaie (ou change de modèle).',
    'invalid',
    lastError instanceof Error ? lastError.message : String(lastError),
  );
}

export function generatePrompt(
  settings: Settings,
  input: GenerationInput,
  images: AIImage[],
  signal?: AbortSignal,
): Promise<PromptResult> {
  return callAndParse(
    providerConfig(settings),
    {
      system: SYSTEM_PROMPT,
      user: buildGenerationMessage(input),
      images,
      schema: RESULT_SCHEMA as unknown as Record<string, unknown>,
      speed: 'normal',
      signal,
    },
    parsePromptResult,
  );
}

export function refinePrompt(
  settings: Settings,
  input: GenerationInput,
  images: AIImage[],
  previous: PromptResult,
  instruction: string,
  signal?: AbortSignal,
): Promise<PromptResult> {
  return callAndParse(
    providerConfig(settings),
    {
      system: SYSTEM_PROMPT,
      user: buildRefineMessage(input, previous, instruction),
      images,
      schema: RESULT_SCHEMA as unknown as Record<string, unknown>,
      speed: 'normal',
      signal,
    },
    parsePromptResult,
  );
}

export async function generateQuestions(
  settings: Settings,
  input: GenerationInput,
  signal?: AbortSignal,
): Promise<QuestionSet> {
  const set = await callAndParse(
    providerConfig(settings),
    {
      system: QUESTIONS_SYSTEM_PROMPT,
      user: buildQuestionsMessage(input),
      images: [],
      schema: QUESTIONS_SCHEMA as unknown as Record<string, unknown>,
      speed: 'fast',
      signal,
    },
    parseQuestions,
  );
  if (!set.questions.length) throw new AIError('Aucune question générée', 'invalid');
  return set;
}
