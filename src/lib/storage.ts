import type { Effort, ProviderId } from './ai/types';
import { PROVIDERS, OPENAI_DEFAULT_BASE } from './ai';
import type { AspectRatio, GeneratorId } from './generators';
import type { CopyrightMode, GenerationInput, PromptLanguage, PromptResult } from './promptEngine';

export interface Defaults {
  generator: GeneratorId;
  style: string;
  ratio: AspectRatio;
  framing: string;
  copyrightMode: CopyrightMode;
  language: PromptLanguage;
}

export interface Settings {
  provider: ProviderId;
  keys: Record<ProviderId, string>;
  models: Record<ProviderId, string>;
  openaiBaseUrl: string;
  effort: Effort;
  defaults: Defaults;
  /** Offer optional questions when the description is short and there is no image. */
  askQuestions: boolean;
  /** Check for updates at launch. */
  autoUpdate: boolean;
}

export const DEFAULT_SETTINGS: Settings = {
  provider: 'gemini',
  keys: { anthropic: '', gemini: '', openai: '' },
  models: {
    anthropic: PROVIDERS.anthropic.defaultModel,
    gemini: PROVIDERS.gemini.defaultModel,
    openai: PROVIDERS.openai.defaultModel,
  },
  openaiBaseUrl: OPENAI_DEFAULT_BASE,
  effort: 'medium',
  defaults: {
    generator: 'chatgpt',
    style: 'photo',
    ratio: '2:3',
    framing: 'auto',
    copyrightMode: 'auto',
    language: 'en',
  },
  askQuestions: true,
  autoUpdate: true,
};

const SETTINGS_KEY = 'pp.settings.v1';
const HISTORY_KEY = 'pp.history.v1';
const MAX_HISTORY = 80;

function readJson<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

export function loadSettings(): Settings {
  const saved = readJson<Partial<Settings>>(SETTINGS_KEY);
  if (!saved) return structuredClone(DEFAULT_SETTINGS);
  return {
    ...DEFAULT_SETTINGS,
    ...saved,
    keys: { ...DEFAULT_SETTINGS.keys, ...(saved.keys ?? {}) },
    models: { ...DEFAULT_SETTINGS.models, ...(saved.models ?? {}) },
    defaults: { ...DEFAULT_SETTINGS.defaults, ...(saved.defaults ?? {}) },
  };
}

export function saveSettings(s: Settings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(s));
  } catch {
    /* storage full or unavailable */
  }
}

export function hasApiKey(s: Settings): boolean {
  return Boolean(s.keys[s.provider]?.trim());
}

/* ---------------------------------------------------------------------------------------------- */

export interface HistoryEntry {
  id: string;
  createdAt: number;
  input: GenerationInput;
  /** Small thumbnails (data URLs) of the reference images. */
  thumbs: string[];
  result: PromptResult;
  provider: ProviderId;
  model: string;
  favorite?: boolean;
}

export function loadHistory(): HistoryEntry[] {
  const list = readJson<HistoryEntry[]>(HISTORY_KEY);
  return Array.isArray(list) ? list : [];
}

function writeHistory(list: HistoryEntry[]): HistoryEntry[] {
  let items = list.slice(0, MAX_HISTORY);
  // If storage is full, drop the oldest non-favorite entries until it fits.
  for (let attempt = 0; attempt < 30; attempt++) {
    try {
      localStorage.setItem(HISTORY_KEY, JSON.stringify(items));
      return items;
    } catch {
      const idx = [...items].reverse().findIndex((e) => !e.favorite);
      if (idx === -1 || items.length <= 1) break;
      items = items.filter((_, i) => i !== items.length - 1 - idx);
    }
  }
  return items;
}

export function addHistory(entry: HistoryEntry): HistoryEntry[] {
  return writeHistory([entry, ...loadHistory().filter((e) => e.id !== entry.id)]);
}

export function updateHistory(id: string, patch: Partial<HistoryEntry>): HistoryEntry[] {
  return writeHistory(loadHistory().map((e) => (e.id === id ? { ...e, ...patch } : e)));
}

export function deleteHistory(id: string): HistoryEntry[] {
  return writeHistory(loadHistory().filter((e) => e.id !== id));
}

export function clearHistory(keepFavorites: boolean): HistoryEntry[] {
  return writeHistory(keepFavorites ? loadHistory().filter((e) => e.favorite) : []);
}

export function newId(): string {
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
}
