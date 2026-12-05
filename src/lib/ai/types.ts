export type ProviderId = 'anthropic' | 'gemini' | 'openai';

export type ImageMediaType = 'image/jpeg' | 'image/png' | 'image/webp' | 'image/gif';

export interface AIImage {
  mediaType: ImageMediaType;
  /** Base64 data, without the data: prefix. */
  base64: string;
}

export interface JsonRequest {
  system: string;
  user: string;
  images: AIImage[];
  /** JSON schema the answer must follow. */
  schema: Record<string, unknown>;
  /** 'fast' = small task (questions): lower reasoning effort. */
  speed: 'fast' | 'normal';
  signal?: AbortSignal;
}

export type Effort = 'low' | 'medium' | 'high';

export interface ProviderConfig {
  provider: ProviderId;
  apiKey: string;
  model: string;
  /** OpenAI-compatible endpoints only. */
  baseUrl?: string;
  /** Claude reasoning effort. */
  effort?: Effort;
}

export type AIErrorKind =
  | 'auth'
  | 'quota'
  | 'network'
  | 'refusal'
  | 'truncated'
  | 'model'
  | 'overloaded'
  | 'aborted'
  | 'invalid'
  | 'other';

/** Error with a French message that can be shown as-is to the user. */
export class AIError extends Error {
  readonly kind: AIErrorKind;
  readonly detail?: string;

  constructor(message: string, kind: AIErrorKind, detail?: string) {
    super(message);
    this.name = 'AIError';
    this.kind = kind;
    this.detail = detail;
  }
}

export function errorFromStatus(provider: string, status: number, apiMessage: string, model: string): AIError {
  const detail = apiMessage ? apiMessage.slice(0, 400) : undefined;
  const lower = (apiMessage || '').toLowerCase();
  if (status === 401 || lower.includes('api key not valid') || lower.includes('invalid api key') || lower.includes('api_key_invalid')) {
    return new AIError(`Clé API ${provider} invalide. Vérifie-la dans Réglages.`, 'auth', detail);
  }
  if (status === 403) {
    return new AIError(`Accès refusé par ${provider} (clé sans droit sur ce modèle ou région non autorisée).`, 'auth', detail);
  }
  if (status === 404) {
    return new AIError(`Modèle « ${model} » introuvable chez ${provider}. Choisis-en un autre dans Réglages (bouton « Charger les modèles »).`, 'model', detail);
  }
  if (status === 429) {
    return new AIError(`Limite d’utilisation ${provider} atteinte (quota ou trop de requêtes). Réessaie dans un moment.`, 'quota', detail);
  }
  if (status === 402 || lower.includes('credit balance') || lower.includes('insufficient_quota') || lower.includes('billing')) {
    return new AIError(`Crédit insuffisant sur ton compte ${provider}.`, 'quota', detail);
  }
  if (status === 529 || status === 503 || status === 502 || lower.includes('overloaded')) {
    return new AIError(`Les serveurs ${provider} sont surchargés. Réessaie dans quelques secondes.`, 'overloaded', detail);
  }
  if (status >= 500) {
    return new AIError(`Erreur serveur ${provider} (${status}). Réessaie.`, 'other', detail);
  }
  return new AIError(`Erreur ${provider} (${status})${apiMessage ? ` : ${apiMessage.slice(0, 200)}` : ''}`, 'other', detail);
}
