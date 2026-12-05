import { AIError, errorFromStatus, type JsonRequest, type ProviderConfig } from './types';
import { schemaInstruction } from '../promptEngine';

const BASE = 'https://generativelanguage.googleapis.com/v1beta';

interface GeminiPart {
  text?: string;
  thought?: boolean;
}

interface GeminiResponse {
  candidates?: { content?: { parts?: GeminiPart[] }; finishReason?: string }[];
  promptFeedback?: { blockReason?: string };
  error?: { code?: number; message?: string; status?: string };
}

function modelName(model: string): string {
  return model.trim().replace(/^models\//, '');
}

export async function geminiJson(cfg: ProviderConfig, req: JsonRequest): Promise<string> {
  const model = modelName(cfg.model);
  const body = {
    systemInstruction: { parts: [{ text: req.system }] },
    contents: [
      {
        role: 'user',
        parts: [
          ...req.images.map((img) => ({ inlineData: { mimeType: img.mediaType, data: img.base64 } })),
          { text: req.user + schemaInstruction(req.schema) },
        ],
      },
    ],
    generationConfig: {
      responseMimeType: 'application/json',
      // Thinking tokens count against this budget on recent Gemini models: keep it large.
      maxOutputTokens: 32768,
    },
  };

  let res: Response;
  try {
    res = await fetch(`${BASE}/models/${encodeURIComponent(model)}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': cfg.apiKey.trim() },
      body: JSON.stringify(body),
      signal: req.signal,
    });
  } catch (e) {
    if (e instanceof DOMException && e.name === 'AbortError') throw new AIError('Génération annulée.', 'aborted');
    throw new AIError('Connexion à Gemini impossible. Vérifie ta connexion Internet.', 'network', String(e));
  }

  const data = (await res.json().catch(() => ({}))) as GeminiResponse;
  if (!res.ok) throw errorFromStatus('Gemini', res.status, data.error?.message ?? '', model);

  if (data.promptFeedback?.blockReason) {
    throw new AIError(
      `Gemini a bloqué la demande (${data.promptFeedback.blockReason}). Reformule ou essaie un autre fournisseur.`,
      'refusal',
    );
  }
  const cand = data.candidates?.[0];
  const text = (cand?.content?.parts ?? [])
    .filter((p) => !p.thought && typeof p.text === 'string')
    .map((p) => p.text)
    .join('');
  const reason = cand?.finishReason ?? '';
  if (!text.trim()) {
    if (/SAFETY|PROHIBITED|BLOCKLIST|RECITATION|SPII/.test(reason)) {
      throw new AIError(`Gemini a bloqué la réponse (${reason}). Reformule ou essaie un autre fournisseur.`, 'refusal');
    }
    if (reason === 'MAX_TOKENS') throw new AIError('La réponse de Gemini a été coupée. Réessaie.', 'truncated');
    throw new AIError('Gemini a renvoyé une réponse vide. Réessaie.', 'invalid', reason);
  }
  return text;
}

export async function geminiModels(cfg: ProviderConfig): Promise<string[]> {
  let res: Response;
  try {
    res = await fetch(`${BASE}/models?pageSize=1000`, { headers: { 'x-goog-api-key': cfg.apiKey.trim() } });
  } catch (e) {
    throw new AIError('Connexion à Gemini impossible.', 'network', String(e));
  }
  const data = (await res.json().catch(() => ({}))) as {
    models?: { name: string; supportedGenerationMethods?: string[] }[];
    error?: { message?: string };
  };
  if (!res.ok) throw errorFromStatus('Gemini', res.status, data.error?.message ?? '', cfg.model);
  return (data.models ?? [])
    .filter((m) => (m.supportedGenerationMethods ?? []).includes('generateContent'))
    .map((m) => modelName(m.name))
    .filter((n) => n.startsWith('gemini') && !/embedding|tts|image|audio|live/i.test(n));
}
