import Anthropic from '@anthropic-ai/sdk';
import type { BetaMessageStreamParams } from '@anthropic-ai/sdk/resources/beta/messages';
import { AIError, type JsonRequest, type ProviderConfig } from './types';
import { schemaInstruction } from '../promptEngine';

/** Models accepting the server-side refusal fallback (`fallbacks: "default"`). */
const FALLBACK_MODELS = /^claude-(opus-5-5|opus-5|sonnet-5-5|fable-5-1|fable-5-2)$/;
/** Models accepting `output_config.effort`. */
const EFFORT_MODELS = /^claude-(opus-4-[5-9]|opus-[5-9]|sonnet-4-[6-9]|sonnet-[5-9]|haiku-[5-9]|fable|mythos)/;
/** Models accepting structured outputs (`output_config.format`). */
const STRUCTURED_MODELS = /^claude-(opus-4|sonnet-4|haiku-4-5|haiku-[5-9]|opus-[5-9]|sonnet-[5-9]|fable|mythos)/;

function client(cfg: ProviderConfig): Anthropic {
  return new Anthropic({
    apiKey: cfg.apiKey.trim(),
    // The key is the user's own and stays on their phone; calls go straight to the API.
    dangerouslyAllowBrowser: true,
    maxRetries: 2,
    timeout: 5 * 60 * 1000,
  });
}

export async function anthropicJson(cfg: ProviderConfig, req: JsonRequest): Promise<string> {
  const model = cfg.model.trim();
  const structured = STRUCTURED_MODELS.test(model);
  const content: Anthropic.Beta.BetaContentBlockParam[] = [
    ...req.images.map(
      (img): Anthropic.Beta.BetaImageBlockParam => ({
        type: 'image',
        source: { type: 'base64', media_type: img.mediaType, data: img.base64 },
      }),
    ),
    { type: 'text', text: structured ? req.user : req.user + schemaInstruction(req.schema) },
  ];

  const effort = req.speed === 'fast' ? 'low' : (cfg.effort ?? 'medium');
  const outputConfig: Anthropic.Beta.BetaOutputConfig = {};
  if (EFFORT_MODELS.test(model)) outputConfig.effort = effort;
  if (structured) outputConfig.format = { type: 'json_schema', schema: req.schema };

  const params: BetaMessageStreamParams = {
    model,
    max_tokens: EFFORT_MODELS.test(model) ? 32000 : 8192,
    // Stable system prompt, cached across requests.
    system: [{ type: 'text', text: req.system, cache_control: { type: 'ephemeral' } }],
    messages: [{ role: 'user', content }],
    ...(Object.keys(outputConfig).length ? { output_config: outputConfig } : {}),
    // If a safety classifier declines, the API retries on Anthropic's recommended fallback model.
    ...(FALLBACK_MODELS.test(model) ? { betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' as const } : {}),
  };

  let message: Anthropic.Beta.BetaMessage;
  try {
    const stream = client(cfg).beta.messages.stream(params, { signal: req.signal });
    message = await stream.finalMessage();
  } catch (e) {
    throw mapAnthropicError(e, model);
  }

  if (message.stop_reason === 'refusal') {
    throw new AIError(
      'Claude a refusé cette demande. Reformule la description (ou essaie un autre fournisseur).',
      'refusal',
      message.stop_details?.explanation ?? undefined,
    );
  }
  const text = message.content
    .filter((b): b is Anthropic.Beta.BetaTextBlock => b.type === 'text')
    .map((b) => b.text)
    .join('');
  if (message.stop_reason === 'max_tokens' && !text.trim().endsWith('}')) {
    throw new AIError('La réponse a été coupée (trop longue). Réessaie.', 'truncated');
  }
  return text;
}

export async function anthropicModels(cfg: ProviderConfig): Promise<string[]> {
  const ids: string[] = [];
  try {
    for await (const m of client(cfg).models.list({ limit: 100 })) ids.push(m.id);
  } catch (e) {
    throw mapAnthropicError(e, cfg.model);
  }
  return ids;
}

function mapAnthropicError(e: unknown, model: string): AIError {
  if (e instanceof AIError) return e;
  const detail = e instanceof Error ? e.message : String(e);
  if (e instanceof Anthropic.APIUserAbortError) return new AIError('Génération annulée.', 'aborted');
  if (e instanceof Anthropic.APIConnectionTimeoutError) {
    return new AIError('Claude met trop de temps à répondre. Réessaie.', 'network', detail);
  }
  if (e instanceof Anthropic.APIConnectionError) {
    return new AIError('Connexion à Claude impossible. Vérifie ta connexion Internet.', 'network', detail);
  }
  if (e instanceof Anthropic.AuthenticationError) {
    return new AIError('Clé API Claude invalide. Vérifie-la dans Réglages.', 'auth', detail);
  }
  if (e instanceof Anthropic.PermissionDeniedError) {
    return new AIError('Accès refusé par Claude (droits de la clé ou région).', 'auth', detail);
  }
  if (e instanceof Anthropic.NotFoundError) {
    return new AIError(`Modèle « ${model} » introuvable chez Claude. Choisis-en un autre dans Réglages.`, 'model', detail);
  }
  if (e instanceof Anthropic.RateLimitError) {
    return new AIError('Limite d’utilisation Claude atteinte. Réessaie dans un moment.', 'quota', detail);
  }
  if (e instanceof Anthropic.PaymentRequiredError) {
    return new AIError('Crédit insuffisant sur ton compte Claude (Console Anthropic → Billing).', 'quota', detail);
  }
  if (e instanceof Anthropic.OverloadedError || e instanceof Anthropic.ServiceUnavailableError) {
    return new AIError('Les serveurs de Claude sont surchargés. Réessaie dans quelques secondes.', 'overloaded', detail);
  }
  if (e instanceof Anthropic.BadRequestError) {
    if (/credit balance/i.test(detail)) {
      return new AIError('Crédit insuffisant sur ton compte Claude (Console Anthropic → Billing).', 'quota', detail);
    }
    return new AIError(`Requête refusée par Claude : ${detail.slice(0, 220)}`, 'invalid', detail);
  }
  if (e instanceof Anthropic.InternalServerError) {
    return new AIError('Erreur serveur chez Claude. Réessaie.', 'other', detail);
  }
  if (e instanceof Anthropic.APIError) {
    return new AIError(`Erreur Claude (${e.status ?? '?'}) : ${detail.slice(0, 200)}`, 'other', detail);
  }
  if (e instanceof DOMException && e.name === 'AbortError') return new AIError('Génération annulée.', 'aborted');
  return new AIError(`Erreur inattendue : ${detail.slice(0, 200)}`, 'other', detail);
}
