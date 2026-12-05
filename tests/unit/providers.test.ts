import { afterEach, describe, expect, it, vi } from 'vitest';
import { AIError, errorFromStatus, generateJsonText, type JsonRequest, type ProviderConfig } from '../../src/lib/ai';
import { generatePrompt } from '../../src/lib/generate';
import { DEFAULT_SETTINGS } from '../../src/lib/storage';
import { RESULT_SCHEMA, type GenerationInput } from '../../src/lib/promptEngine';

interface Call {
  url: string;
  headers: Record<string, string>;
  body: Record<string, any>;
}

/** Replaces fetch: records each call and answers with `respond`. */
function mockFetch(respond: (call: Call, index: number) => Response): Call[] {
  const calls: Call[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const request = new Request(input, init);
      const text = await request.text();
      const call: Call = {
        url: request.url,
        headers: Object.fromEntries(request.headers.entries()),
        body: text ? JSON.parse(text) : {},
      };
      calls.push(call);
      return respond(call, calls.length - 1);
    }),
  );
  return calls;
}

function sse(text: string, stopReason = 'end_turn'): Response {
  const events: [string, object][] = [
    ['message_start', { type: 'message_start', message: { id: 'msg_1', type: 'message', role: 'assistant', model: 'claude-opus-5-5', content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 10, output_tokens: 1 } } }],
    ['content_block_start', { type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } }],
    ['content_block_delta', { type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text } }],
    ['content_block_stop', { type: 'content_block_stop', index: 0 }],
    ['message_delta', { type: 'message_delta', delta: { stop_reason: stopReason, stop_sequence: null }, usage: { output_tokens: 5 } }],
    ['message_stop', { type: 'message_stop' }],
  ];
  const body = events.map(([event, data]) => `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`).join('');
  return new Response(body, { status: 200, headers: { 'content-type': 'text/event-stream' } });
}

const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json' } });

const REQUEST: JsonRequest = {
  system: 'SYSTEM',
  user: 'USER MESSAGE',
  images: [{ mediaType: 'image/jpeg', base64: 'AAAA' }],
  schema: { type: 'object', properties: { prompt: { type: 'string' } }, required: ['prompt'], additionalProperties: false },
  speed: 'normal',
};

const cfg = (patch: Partial<ProviderConfig>): ProviderConfig => ({ provider: 'gemini', apiKey: ' key-123 ', model: 'gemini-flash-latest', ...patch });

afterEach(() => vi.unstubAllGlobals());

describe('Gemini', () => {
  it('sends system prompt, inline image, JSON mode and the key header', async () => {
    const calls = mockFetch(() => json({ candidates: [{ content: { parts: [{ text: 'thinking…', thought: true }, { text: '{"prompt":"ok"}' }] }, finishReason: 'STOP' }] }));
    const text = await generateJsonText(cfg({}), REQUEST);
    expect(text).toBe('{"prompt":"ok"}');
    const [call] = calls;
    expect(call.url).toBe('https://generativelanguage.googleapis.com/v1beta/models/gemini-flash-latest:generateContent');
    expect(call.headers['x-goog-api-key']).toBe('key-123');
    expect(call.body.systemInstruction.parts[0].text).toBe('SYSTEM');
    expect(call.body.contents[0].parts[0]).toEqual({ inlineData: { mimeType: 'image/jpeg', data: 'AAAA' } });
    expect(call.body.contents[0].parts[1].text).toMatch(/^USER MESSAGE[\s\S]*JSON Schema/);
    expect(call.body.generationConfig.responseMimeType).toBe('application/json');
  });

  it('maps blocks and HTTP errors to French messages', async () => {
    mockFetch(() => json({ promptFeedback: { blockReason: 'SAFETY' } }));
    await expect(generateJsonText(cfg({}), REQUEST)).rejects.toMatchObject({ kind: 'refusal' });
    mockFetch(() => json({ error: { message: 'API key not valid. Please pass a valid API key.' } }, 400));
    await expect(generateJsonText(cfg({}), REQUEST)).rejects.toMatchObject({ kind: 'auth', message: expect.stringContaining('Clé API Gemini invalide') });
  });
});

describe('OpenAI-compatible', () => {
  it('uses JSON mode and max_completion_tokens on api.openai.com', async () => {
    const calls = mockFetch(() => json({ choices: [{ message: { content: '{"prompt":"ok"}' }, finish_reason: 'stop' }] }));
    await generateJsonText(cfg({ provider: 'openai', model: 'gpt-5-mini', baseUrl: 'https://api.openai.com/v1/' }), REQUEST);
    const [call] = calls;
    expect(call.url).toBe('https://api.openai.com/v1/chat/completions');
    expect(call.headers.authorization).toBe('Bearer key-123');
    expect(call.body.response_format).toEqual({ type: 'json_object' });
    expect(call.body.max_completion_tokens).toBeGreaterThan(0);
    expect(call.body.messages[0]).toEqual({ role: 'system', content: 'SYSTEM' });
    expect(call.body.messages[1].content[1]).toEqual({ type: 'image_url', image_url: { url: 'data:image/jpeg;base64,AAAA' } });
  });

  it('stays generic on other services (OpenRouter)', async () => {
    const calls = mockFetch(() => json({ choices: [{ message: { content: '{"prompt":"ok"}' } }] }));
    await generateJsonText(cfg({ provider: 'openai', model: 'some/model', baseUrl: 'https://openrouter.ai/api/v1' }), REQUEST);
    expect(calls[0].body.response_format).toBeUndefined();
    expect(calls[0].body.max_tokens).toBeGreaterThan(0);
    expect(calls[0].headers['x-title']).toBe('Prompt Parfait');
  });

  it('reports refusals', async () => {
    mockFetch(() => json({ choices: [{ message: { content: null, refusal: 'nope' } }] }));
    await expect(generateJsonText(cfg({ provider: 'openai', model: 'gpt-5-mini' }), REQUEST)).rejects.toMatchObject({ kind: 'refusal' });
  });
});

describe('Claude', () => {
  const claude = cfg({ provider: 'anthropic', model: 'claude-opus-5-5', apiKey: 'sk-ant-test', effort: 'high' });

  it('streams with structured output, effort, cached system prompt and the refusal fallback', async () => {
    const calls = mockFetch(() => sse('{"prompt":"ok"}'));
    expect(await generateJsonText(claude, REQUEST)).toBe('{"prompt":"ok"}');
    const [call] = calls;
    expect(call.url).toMatch(/^https:\/\/api\.anthropic\.com\/v1\/messages(\?beta=true)?$/);
    expect(call.headers['anthropic-beta']).toContain('server-side-fallback-2026-07-01');
    expect(call.body).toMatchObject({
      model: 'claude-opus-5-5',
      stream: true,
      fallbacks: 'default',
      output_config: { effort: 'high', format: { type: 'json_schema', schema: REQUEST.schema } },
      system: [{ type: 'text', text: 'SYSTEM', cache_control: { type: 'ephemeral' } }],
    });
    expect(call.body.messages[0].content).toEqual([
      { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: 'AAAA' } },
      { type: 'text', text: 'USER MESSAGE' },
    ]);
    expect(call.body.thinking).toBeUndefined();
  });

  it('uses low effort for the quick questions call', async () => {
    const calls = mockFetch(() => sse('{"prompt":"ok"}'));
    await generateJsonText(claude, { ...REQUEST, speed: 'fast' });
    expect(calls[0].body.output_config.effort).toBe('low');
  });

  it('turns a refusal into a French error', async () => {
    mockFetch(() => sse('', 'refusal'));
    await expect(generateJsonText(claude, REQUEST)).rejects.toMatchObject({ kind: 'refusal' });
  });

  it('maps authentication errors', async () => {
    mockFetch(() => json({ type: 'error', error: { type: 'authentication_error', message: 'invalid x-api-key' } }, 401));
    await expect(generateJsonText(claude, REQUEST)).rejects.toMatchObject({ kind: 'auth', message: expect.stringContaining('Clé API Claude invalide') });
  });
});

describe('errors and orchestration', () => {
  it('maps HTTP statuses', () => {
    expect(errorFromStatus('Gemini', 429, '', 'm').kind).toBe('quota');
    expect(errorFromStatus('Gemini', 404, '', 'gemini-x').message).toContain('gemini-x');
    expect(errorFromStatus('Gemini', 503, '', 'm').kind).toBe('overloaded');
    expect(errorFromStatus('X', 400, 'insufficient_quota', 'm').kind).toBe('quota');
  });

  it('refuses to call without key', async () => {
    await expect(generateJsonText(cfg({ apiKey: '  ' }), REQUEST)).rejects.toBeInstanceOf(AIError);
  });

  const input: GenerationInput = {
    description: 'un chevalier',
    generator: 'chatgpt',
    style: 'photo',
    ratio: '2:3',
    framing: 'auto',
    copyrightMode: 'auto',
    language: 'en',
    imageCount: 0,
  };
  const settings = { ...DEFAULT_SETTINGS, keys: { ...DEFAULT_SETTINGS.keys, gemini: 'k' } };
  const answer = (text: string) => json({ candidates: [{ content: { parts: [{ text }] }, finishReason: 'STOP' }] });

  it('retries once when the JSON is unreadable', async () => {
    const calls = mockFetch((_, i) => answer(i === 0 ? 'not json' : '{"prompt":"A knight"}'));
    const result = await generatePrompt(settings, input, []);
    expect(result.prompt).toBe('A knight');
    expect(calls).toHaveLength(2);
    expect(calls[0].body.contents[0].parts[0].text).toContain(JSON.stringify(RESULT_SCHEMA).slice(0, 40));
  });

  it('gives up after two unreadable answers', async () => {
    const calls = mockFetch(() => answer('still not json'));
    await expect(generatePrompt(settings, input, [])).rejects.toMatchObject({ kind: 'invalid' });
    expect(calls).toHaveLength(2);
  });
});
