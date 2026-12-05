import { AIError, errorFromStatus, type JsonRequest, type ProviderConfig } from './types';
import { schemaInstruction } from '../promptEngine';

export const OPENAI_DEFAULT_BASE = 'https://api.openai.com/v1';

function baseUrl(cfg: ProviderConfig): string {
  return (cfg.baseUrl?.trim() || OPENAI_DEFAULT_BASE).replace(/\/+$/, '');
}

function isOfficialOpenAI(base: string): boolean {
  return /^https:\/\/api\.openai\.com\//.test(base + '/');
}

function headers(cfg: ProviderConfig): Record<string, string> {
  const h: Record<string, string> = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${cfg.apiKey.trim()}`,
  };
  if (/openrouter\.ai/.test(baseUrl(cfg))) h['X-Title'] = 'Prompt Parfait';
  return h;
}

interface ChatResponse {
  choices?: {
    message?: { content?: string | { type: string; text?: string }[] | null; refusal?: string | null };
    finish_reason?: string;
  }[];
  error?: { message?: string } | string;
}

function apiMessage(data: ChatResponse): string {
  if (!data.error) return '';
  return typeof data.error === 'string' ? data.error : (data.error.message ?? '');
}

export async function openaiJson(cfg: ProviderConfig, req: JsonRequest): Promise<string> {
  const base = baseUrl(cfg);
  const official = isOfficialOpenAI(base);
  const body: Record<string, unknown> = {
    model: cfg.model.trim(),
    messages: [
      { role: 'system', content: req.system },
      {
        role: 'user',
        content: [
          { type: 'text', text: req.user + schemaInstruction(req.schema) },
          ...req.images.map((img) => ({
            type: 'image_url',
            image_url: { url: `data:${img.mediaType};base64,${img.base64}` },
          })),
        ],
      },
    ],
  };
  if (official) {
    body.response_format = { type: 'json_object' };
    body.max_completion_tokens = 16000;
  } else {
    body.max_tokens = 8000;
  }

  let res: Response;
  try {
    res = await fetch(`${base}/chat/completions`, {
      method: 'POST',
      headers: headers(cfg),
      body: JSON.stringify(body),
      signal: req.signal,
    });
  } catch (e) {
    if (e instanceof DOMException && e.name === 'AbortError') throw new AIError('Génération annulée.', 'aborted');
    throw new AIError('Connexion impossible au fournisseur. Vérifie ta connexion et l’URL.', 'network', String(e));
  }
  const data = (await res.json().catch(() => ({}))) as ChatResponse;
  if (!res.ok) throw errorFromStatus('le fournisseur', res.status, apiMessage(data), cfg.model);

  const choice = data.choices?.[0];
  const msg = choice?.message;
  if (msg?.refusal) throw new AIError(`Le modèle a refusé : ${msg.refusal}`, 'refusal');
  const content = msg?.content;
  const text = typeof content === 'string' ? content : (content ?? []).map((c) => c.text ?? '').join('');
  if (!text.trim()) {
    if (choice?.finish_reason === 'content_filter') {
      throw new AIError('Le fournisseur a bloqué la réponse (filtre de contenu).', 'refusal');
    }
    if (choice?.finish_reason === 'length') throw new AIError('La réponse a été coupée. Réessaie.', 'truncated');
    throw new AIError('Réponse vide du fournisseur. Réessaie ou change de modèle.', 'invalid');
  }
  return text;
}

export async function openaiModels(cfg: ProviderConfig): Promise<string[]> {
  const base = baseUrl(cfg);
  let res: Response;
  try {
    res = await fetch(`${base}/models`, { headers: headers(cfg) });
  } catch (e) {
    throw new AIError('Connexion impossible au fournisseur.', 'network', String(e));
  }
  const data = (await res.json().catch(() => ({}))) as { data?: { id: string }[]; error?: { message?: string } };
  if (!res.ok) throw errorFromStatus('le fournisseur', res.status, data.error?.message ?? '', cfg.model);
  const ids = (data.data ?? []).map((m) => m.id);
  return isOfficialOpenAI(base)
    ? ids.filter((id) => /^(gpt|o\d|chatgpt)/.test(id) && !/audio|realtime|transcribe|tts|image|search|embedding/.test(id))
    : ids;
}
