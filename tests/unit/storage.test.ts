import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_SETTINGS,
  addHistory,
  clearHistory,
  deleteHistory,
  hasApiKey,
  loadHistory,
  loadSettings,
  saveSettings,
  updateHistory,
  type HistoryEntry,
} from '../../src/lib/storage';

const entry = (id: string, favorite = false): HistoryEntry => ({
  id,
  createdAt: Date.now(),
  input: {
    description: id,
    generator: 'chatgpt',
    style: 'photo',
    ratio: '2:3',
    framing: 'auto',
    copyrightMode: 'auto',
    language: 'en',
    imageCount: 0,
  },
  thumbs: [],
  result: {
    analysis: { subject_fr: '', key_traits_fr: [], is_licensed_character: false, character_name: '', franchise: '', is_real_person: false },
    prompt: `prompt ${id}`,
    negative_prompt: '',
    parameters: '',
    short_prompt: '',
    prompt_fr: '',
    copyright_notes_fr: '',
    tips_fr: [],
  },
  provider: 'gemini',
  model: 'gemini-flash-latest',
  favorite,
});

beforeEach(() => localStorage.clear());
afterEach(() => vi.restoreAllMocks());

describe('settings', () => {
  it('defaults to free Gemini and photorealistic prompts', () => {
    const s = loadSettings();
    expect(s.provider).toBe('gemini');
    expect(s.defaults.style).toBe('photo');
    expect(s.askQuestions).toBe(true);
    expect(hasApiKey(s)).toBe(false);
  });

  it('merges saved settings over the defaults (new fields keep their default)', () => {
    localStorage.setItem('pp.settings.v1', JSON.stringify({ provider: 'anthropic', keys: { anthropic: 'sk-ant' }, defaults: { ratio: '16:9' } }));
    const s = loadSettings();
    expect(s.provider).toBe('anthropic');
    expect(s.keys.gemini).toBe('');
    expect(s.models.anthropic).toBe(DEFAULT_SETTINGS.models.anthropic);
    expect(s.defaults).toMatchObject({ ratio: '16:9', style: 'photo' });
    expect(hasApiKey(s)).toBe(true);
  });

  it('round-trips and survives corrupted storage', () => {
    saveSettings({ ...DEFAULT_SETTINGS, effort: 'high' });
    expect(loadSettings().effort).toBe('high');
    localStorage.setItem('pp.settings.v1', '{oops');
    expect(loadSettings()).toEqual(DEFAULT_SETTINGS);
  });
});

describe('history', () => {
  it('adds newest first, updates, deletes', () => {
    addHistory(entry('a'));
    addHistory(entry('b'));
    expect(loadHistory().map((e) => e.id)).toEqual(['b', 'a']);
    updateHistory('a', { favorite: true });
    expect(loadHistory().find((e) => e.id === 'a')?.favorite).toBe(true);
    deleteHistory('b');
    expect(loadHistory().map((e) => e.id)).toEqual(['a']);
  });

  it('keeps at most 80 entries', () => {
    for (let i = 0; i < 85; i++) addHistory(entry(`e${i}`));
    const list = loadHistory();
    expect(list).toHaveLength(80);
    expect(list[0].id).toBe('e84');
  });

  it('clears all but favorites when asked', () => {
    addHistory(entry('a', true));
    addHistory(entry('b'));
    expect(clearHistory(true).map((e) => e.id)).toEqual(['a']);
    expect(clearHistory(false)).toEqual([]);
  });

  it('drops the oldest non-favorite entries when storage is full', () => {
    addHistory(entry('old-fav', true));
    addHistory(entry('old'));
    const realSet = Storage.prototype.setItem;
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (this: Storage, key: string, value: string) {
      if (key === 'pp.history.v1' && JSON.parse(value).length > 2) throw new DOMException('full', 'QuotaExceededError');
      return realSet.call(this, key, value);
    });
    const list = addHistory(entry('new'));
    expect(list.map((e) => e.id)).toEqual(['new', 'old-fav']);
  });
});
