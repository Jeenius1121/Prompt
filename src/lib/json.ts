/**
 * Extracts and parses the first JSON object found in a model answer.
 * Tolerates Markdown code fences, text before/after the object and trailing commas.
 */
export function extractJson(text: string): unknown {
  if (!text || !text.trim()) throw new Error('Réponse vide');
  let s = text.trim();

  const fence = s.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fence) s = fence[1].trim();

  try {
    return JSON.parse(s);
  } catch {
    // keep going
  }

  const start = s.indexOf('{');
  if (start === -1) throw new Error('Aucun objet JSON dans la réponse');
  const end = findMatchingBrace(s, start);
  const candidate = s.slice(start, end === -1 ? undefined : end + 1);

  try {
    return JSON.parse(candidate);
  } catch {
    // Remove trailing commas before } or ] (outside of strings, best effort).
    const repaired = candidate.replace(/,\s*([}\]])/g, '$1');
    return JSON.parse(repaired);
  }
}

/** Index of the brace closing the object that opens at `start`, or -1 (string-aware). */
function findMatchingBrace(s: string, start: number): number {
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let i = start; i < s.length; i++) {
    const c = s[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (c === '\\') escaped = true;
      else if (c === '"') inString = false;
      continue;
    }
    if (c === '"') inString = true;
    else if (c === '{') depth++;
    else if (c === '}') {
      depth--;
      if (depth === 0) return i;
    }
  }
  return -1;
}

export function asString(v: unknown, fallback = ''): string {
  if (typeof v === 'string') return v.trim();
  if (typeof v === 'number' || typeof v === 'boolean') return String(v);
  return fallback;
}

export function asBool(v: unknown): boolean {
  if (typeof v === 'boolean') return v;
  if (typeof v === 'string') return ['true', 'oui', 'yes', '1'].includes(v.trim().toLowerCase());
  return false;
}

export function asStringArray(v: unknown): string[] {
  if (Array.isArray(v)) return v.map((x) => asString(x)).filter(Boolean);
  if (typeof v === 'string' && v.trim()) {
    return v
      .split(/\n+/)
      .map((x) => x.replace(/^[-•*\d.)\s]+/, '').trim())
      .filter(Boolean);
  }
  return [];
}
