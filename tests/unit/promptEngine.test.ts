import { describe, expect, it } from 'vitest';
import {
  FALLBACK_QUESTIONS,
  QUESTIONS_SCHEMA,
  RESULT_SCHEMA,
  SYSTEM_PROMPT,
  buildGenerationMessage,
  buildQuestionsMessage,
  buildRefineMessage,
  countWords,
  fullPromptText,
  parsePromptResult,
  parseQuestions,
  schemaInstruction,
  shouldAskQuestions,
  type GenerationInput,
  type PromptResult,
} from '../../src/lib/promptEngine';
import { GENERATORS, getGenerator } from '../../src/lib/generators';
import { STYLES, FRAMINGS, getStyle } from '../../src/lib/styles';

const input = (patch: Partial<GenerationInput> = {}): GenerationInput => ({
  description: 'une guerrière elfe aux cheveux argentés',
  generator: 'chatgpt',
  style: 'photo',
  ratio: '2:3',
  framing: 'auto',
  copyrightMode: 'auto',
  language: 'en',
  imageCount: 0,
  ...patch,
});

const result = (patch: Partial<PromptResult> = {}): PromptResult => ({
  analysis: { subject_fr: '', key_traits_fr: [], is_licensed_character: false, character_name: '', franchise: '', is_real_person: false },
  prompt: 'A photo of a knight',
  negative_prompt: '',
  parameters: '',
  short_prompt: '',
  prompt_fr: '',
  copyright_notes_fr: '',
  tips_fr: [],
  ...patch,
});

describe('questions trigger', () => {
  it('counts words', () => {
    expect(countWords('  un   chevalier noir ')).toBe(3);
    expect(countWords('')).toBe(0);
  });

  it('asks only for short descriptions without image', () => {
    expect(shouldAskQuestions('un chevalier', 0)).toBe(true);
    expect(shouldAskQuestions('un chevalier', 1)).toBe(false);
    expect(shouldAskQuestions('', 0)).toBe(false);
    expect(shouldAskQuestions(Array(25).fill('mot').join(' '), 0)).toBe(false);
  });
});

describe('system prompt', () => {
  it('covers real-life rendering, licensed characters and real people', () => {
    expect(SYSTEM_PROMPT).toMatch(/licensed/i);
    expect(SYSTEM_PROMPT).toMatch(/real people|real person/i);
    expect(SYSTEM_PROMPT).toMatch(/photograph/i);
  });

  it('result schema requires every field (strict structured outputs)', () => {
    const props = Object.keys(RESULT_SCHEMA.properties);
    expect([...RESULT_SCHEMA.required].sort()).toEqual(props.sort());
    expect(RESULT_SCHEMA.additionalProperties).toBe(false);
    expect(QUESTIONS_SCHEMA.additionalProperties).toBe(false);
  });
});

describe('generation message', () => {
  it('describes generator, style, ratio, copyright mode and language', () => {
    const msg = buildGenerationMessage(input({ generator: 'midjourney', style: 'anime', ratio: '16:9', copyrightMode: 'always', language: 'fr' }));
    expect(msg).toContain(`Target generator: ${getGenerator('midjourney').name}`);
    expect(msg).toContain(getGenerator('midjourney').guide);
    expect(msg).toContain(`Requested style: ${getStyle('anime').label}`);
    expect(msg).toContain('Aspect ratio: 16:9');
    expect(msg).toMatch(/Copyright mode: ALWAYS/i);
    expect(msg).toMatch(/Prompt language: French/);
    expect(msg).toContain('Reference images: none.');
  });

  it('mentions attached images and keeps answered questions only', () => {
    const msg = buildGenerationMessage(
      input({
        imageCount: 2,
        description: '',
        answers: [
          { question: 'Quel décor ?', answer: 'Forêt' },
          { question: 'Quelle ambiance ?', answer: '  ' },
        ],
      }),
    );
    expect(msg).toContain('Reference images: 2 attached');
    expect(msg).toContain('(none — rely on the images)');
    expect(msg).toContain('- Quel décor ? → Forêt');
    expect(msg).not.toContain('Quelle ambiance');
  });

  it('refine message carries the previous result and the change', () => {
    const msg = buildRefineMessage(input(), result(), '  de nuit sous la pluie ');
    expect(msg).toContain('"prompt":"A photo of a knight"');
    expect(msg).toContain('Change requested by the user');
    expect(msg).toContain('"""de nuit sous la pluie"""');
  });

  it('questions message repeats the short description', () => {
    expect(buildQuestionsMessage(input({ description: 'un chevalier' }))).toContain('"""un chevalier"""');
  });

  it('schema instruction embeds the schema', () => {
    expect(schemaInstruction({ type: 'object' })).toContain('{"type":"object"}');
  });

  it('every generator, style and framing has guidance', () => {
    for (const g of GENERATORS) expect(g.guide.length).toBeGreaterThan(50);
    for (const s of STYLES) expect(s.guide.length).toBeGreaterThan(20);
    for (const f of FRAMINGS) expect(f.guide.length).toBeGreaterThan(5);
    expect(getGenerator('unknown').id).toBe('generic');
  });
});

describe('parsing', () => {
  it('normalises a loosely formatted result', () => {
    const r = parsePromptResult(
      '```json\n' +
        JSON.stringify({
          analysis: { subject_fr: 'Un ninja', key_traits_fr: '- cheveux blonds\n- bandeau', is_licensed_character: 'true', character_name: 'X' },
          prompt: '  A live-action still  ',
          tips_fr: ['astuce'],
        }) +
        '\n```',
    );
    expect(r.prompt).toBe('A live-action still');
    expect(r.analysis.key_traits_fr).toEqual(['cheveux blonds', 'bandeau']);
    expect(r.analysis.is_licensed_character).toBe(true);
    expect(r.analysis.is_real_person).toBe(false);
    expect(r.negative_prompt).toBe('');
    expect(r.tips_fr).toEqual(['astuce']);
  });

  it('rejects a result without prompt', () => {
    expect(() => parsePromptResult('{"prompt":""}')).toThrow();
  });

  it('parses questions, drops empty ones and fills ids', () => {
    const set = parseQuestions(
      JSON.stringify({
        intro_fr: 'Facultatif',
        questions: [
          { question: 'Quel âge ?', options: ['Ado', 'Adulte'], multiple: false },
          { question: '', options: ['x'] },
          { id: 'mood', question: 'Ambiance ?', options: 'Nuit\nJour', multiple: 'yes' },
        ],
      }),
    );
    expect(set.intro_fr).toBe('Facultatif');
    expect(set.questions).toHaveLength(2);
    expect(set.questions[0].id).toBe('q1');
    expect(set.questions[1]).toEqual({ id: 'mood', question: 'Ambiance ?', options: ['Nuit', 'Jour'], multiple: true });
  });

  it('fallback questions are well-formed', () => {
    expect(FALLBACK_QUESTIONS.questions.length).toBeGreaterThanOrEqual(3);
    for (const q of FALLBACK_QUESTIONS.questions) expect(q.options.length).toBeGreaterThan(1);
  });
});

describe('fullPromptText', () => {
  it('appends Midjourney parameters', () => {
    expect(fullPromptText(result({ parameters: '--ar 2:3 --style raw' }), 'midjourney')).toBe('A photo of a knight --ar 2:3 --style raw');
  });

  it('never duplicates parameters already written in the prompt', () => {
    const r = result({ prompt: 'A knight at dawn, film grain --ar 2:3 --style raw --s 150', parameters: '--ar 2:3 --style raw --s 150' });
    const text = fullPromptText(r, 'midjourney');
    expect(text).toBe('A knight at dawn, film grain --ar 2:3 --style raw --s 150');
    expect(text.match(/--ar/g)).toHaveLength(1);
  });

  it('keeps em dashes and returns the bare prompt for other generators', () => {
    const r = result({ prompt: 'A knight -- proud and tall', parameters: 'Steps 30' });
    expect(fullPromptText(r, 'midjourney')).toBe('A knight -- proud and tall Steps 30');
    expect(fullPromptText(r, 'stable-diffusion')).toBe('A knight -- proud and tall');
  });
});
