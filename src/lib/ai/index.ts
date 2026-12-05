import { anthropicJson, anthropicModels } from './anthropic';
import { geminiJson, geminiModels } from './gemini';
import { openaiJson, openaiModels, OPENAI_DEFAULT_BASE } from './openai';
import { AIError, type JsonRequest, type ProviderConfig, type ProviderId } from './types';

export * from './types';
export { OPENAI_DEFAULT_BASE };

export interface ProviderInfo {
  id: ProviderId;
  name: string;
  badge: string;
  note: string;
  keyUrl: string;
  keySteps: string[];
  keyPlaceholder: string;
  defaultModel: string;
  suggestedModels: string[];
}

export const PROVIDERS: Record<ProviderId, ProviderInfo> = {
  anthropic: {
    id: 'anthropic',
    name: 'Claude (Anthropic)',
    badge: 'Meilleure qualité',
    note: 'Analyse d’image et rédaction excellentes. Payant à l’usage : quelques centimes par prompt (moins avec Sonnet ou Haiku).',
    keyUrl: 'https://platform.claude.com/settings/keys',
    keySteps: [
      'Ouvre la Console Claude (lien ci-dessous) et connecte-toi.',
      'Ajoute quelques euros de crédit (Billing).',
      'Crée une clé (« Create Key ») puis copie-la ici.',
    ],
    keyPlaceholder: 'sk-ant-…',
    defaultModel: 'claude-opus-5-5',
    suggestedModels: ['claude-opus-5-5', 'claude-sonnet-5-5', 'claude-haiku-5-5', 'claude-fable-5-2'],
  },
  gemini: {
    id: 'gemini',
    name: 'Google Gemini',
    badge: 'Gratuit',
    note: 'Clé gratuite (avec limites quotidiennes) depuis Google AI Studio. Très bonne analyse d’image.',
    keyUrl: 'https://aistudio.google.com/apikey',
    keySteps: [
      'Ouvre Google AI Studio (lien ci-dessous) avec ton compte Google.',
      'Appuie sur « Create API key ».',
      'Copie la clé et colle-la ici.',
    ],
    keyPlaceholder: 'AIza…',
    defaultModel: 'gemini-flash-latest',
    suggestedModels: ['gemini-flash-latest', 'gemini-flash-lite-latest', 'gemini-2.5-flash', 'gemini-2.5-pro'],
  },
  openai: {
    id: 'openai',
    name: 'OpenAI / compatible',
    badge: 'Flexible',
    note: 'OpenAI, ou tout service compatible (OpenRouter, Mistral, Groq…) en changeant l’URL.',
    keyUrl: 'https://platform.openai.com/api-keys',
    keySteps: ['Crée une clé API chez ton fournisseur.', 'Colle-la ici et choisis le modèle.'],
    keyPlaceholder: 'sk-…',
    defaultModel: 'gpt-5-mini',
    suggestedModels: ['gpt-5-mini', 'gpt-5', 'gpt-4.1-mini'],
  },
};

export const OPENAI_PRESETS = [
  { label: 'OpenAI', url: OPENAI_DEFAULT_BASE },
  { label: 'OpenRouter', url: 'https://openrouter.ai/api/v1' },
  { label: 'Mistral', url: 'https://api.mistral.ai/v1' },
  { label: 'Groq', url: 'https://api.groq.com/openai/v1' },
];

function ensureConfigured(cfg: ProviderConfig): void {
  if (!cfg.apiKey.trim()) {
    throw new AIError(`Ajoute ta clé API ${PROVIDERS[cfg.provider].name} dans Réglages.`, 'auth');
  }
  if (!cfg.model.trim()) throw new AIError('Choisis un modèle dans Réglages.', 'model');
}

/** Sends the request to the configured provider and returns the raw JSON text. */
export async function generateJsonText(cfg: ProviderConfig, req: JsonRequest): Promise<string> {
  ensureConfigured(cfg);
  switch (cfg.provider) {
    case 'anthropic':
      return anthropicJson(cfg, req);
    case 'gemini':
      return geminiJson(cfg, req);
    case 'openai':
      return openaiJson(cfg, req);
  }
}

export async function listModels(cfg: ProviderConfig): Promise<string[]> {
  if (!cfg.apiKey.trim()) throw new AIError('Ajoute d’abord ta clé API.', 'auth');
  const ids =
    cfg.provider === 'anthropic'
      ? await anthropicModels(cfg)
      : cfg.provider === 'gemini'
        ? await geminiModels(cfg)
        : await openaiModels(cfg);
  return [...new Set(ids)].sort((a, b) => a.localeCompare(b));
}
