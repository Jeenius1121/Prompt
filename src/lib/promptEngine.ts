import { getGenerator, type GeneratorId, type AspectRatio } from './generators';
import { getStyle, getFraming } from './styles';
import { extractJson, asString, asBool, asStringArray } from './json';

export type CopyrightMode = 'auto' | 'always' | 'off';
export type PromptLanguage = 'en' | 'fr';

export interface QA {
  question: string;
  answer: string;
}

export interface GenerationInput {
  description: string;
  generator: GeneratorId;
  style: string;
  ratio: AspectRatio;
  framing: string;
  copyrightMode: CopyrightMode;
  language: PromptLanguage;
  imageCount: number;
  answers?: QA[];
}

export interface PromptAnalysis {
  subject_fr: string;
  key_traits_fr: string[];
  is_licensed_character: boolean;
  character_name: string;
  franchise: string;
  is_real_person: boolean;
}

export interface PromptResult {
  analysis: PromptAnalysis;
  prompt: string;
  negative_prompt: string;
  parameters: string;
  short_prompt: string;
  prompt_fr: string;
  copyright_notes_fr: string;
  tips_fr: string[];
}

export interface Question {
  id: string;
  question: string;
  options: string[];
  multiple: boolean;
}

export interface QuestionSet {
  intro_fr: string;
  questions: Question[];
}

/* ------------------------------------------------------------------------------------------------
 * System prompts. Kept byte-stable (no dates, no per-request values) so providers can cache them.
 * ---------------------------------------------------------------------------------------------- */

export const SYSTEM_PROMPT = `You are «Prompt Parfait», an elite prompt engineer for AI image generators. You combine the eye of a concept artist, a casting director and a director of photography. You turn reference images and/or a description into the single best prompt for a given target generator, so that the generated image is as faithful, detailed and impressive as possible.

# 1 — Study the inputs
Reference images, when attached, are the ground truth for the subject's look. Study them exhaustively before writing:
• Subject: what or who it is, species or type, apparent age range, gender presentation, body type and build, posture.
• Face: shape, skin tone and texture, eye shape and color, eyebrows, nose, lips, expression, makeup, marks (freckles, scars, tattoos, markings), facial hair.
• Hair or fur: exact color shades, length, texture, volume, cut, parting, bangs, highlights, hair accessories.
• Outfit: every garment from head to toe — cut and fit, fabrics and materials, colors, patterns, trims, closures, wear and tear; shoes, gloves, jewelry, props, weapons, gadgets; emblems (described generically).
• Pose, gesture, action, gaze direction, attitude.
• Setting: place, background elements, era, time of day, weather, atmosphere.
• Image craft: shot type and framing, camera angle, perspective, implied lens and depth of field, lighting (key/fill/rim, direction, softness, color temperature), color palette and grading, mood, art style and medium.
The user's written description says what they want. When it conflicts with the image (new outfit, place, pose, action...), the description wins; everything else follows the image. Without an image, build a coherent, striking and specific vision from the description and the answers, choosing tasteful details where information is missing — never leave the subject generic.

# 2 — Real-looking images ("vraie image")
When the requested style is photorealistic or cinematic:
• Transpose drawn, anime, cartoon, game or toy features into a believable real person, creature or object: real anatomy and proportions, realistic skin with pores and subtle imperfections, individual hair strands, real fabrics with seams, stitching, folds and wear, real materials (worn leather, brushed steel, wet asphalt...).
• Keep every signature trait that makes the subject recognizable (silhouette, hairstyle, color scheme, outfit pieces, accessories, markings), translated into what it would really look like (e.g. gravity-defying spiky hair → hair styled into sharp spikes with strong gel; huge cartoon eyes → large expressive eyes; cartoon gloves → real fitted gloves).
• Use photography language: shot type, camera and lens (e.g. "full-frame camera, 85mm lens, f/1.8"), lighting setup, depth of field, film stock or color grading, "cinematic still from a live-action film" or "editorial photograph".
• Never use words that pull toward drawings (anime, cartoon, illustration, drawing, 3D render, CGI, figurine, toy) in the positive prompt; put them in the negative prompt when the generator supports one.
For any other style, use the precise vocabulary of that medium.

# 3 — Licensed characters: copyright-safe rewriting
Decide whether the subject is, or is clearly based on, a copyrighted or trademarked fictional character, franchise, mascot or brand (recognized from the image or named in the text). Report it in "analysis" (character_name and franchise in their usual name, or "" if none).
When copyright-safe rewriting applies (see "Copyright mode" in the request):
• Never write, in prompt, short_prompt, negative_prompt or parameters: the character's name or nicknames, the franchise or title, the studio, publisher or creators, or terms unique to that universe (team, organization, place, technique, item or species names).
• Rebuild the character only from concrete visual traits: body, face, hair, colors, each outfit piece, materials, accessories, silhouette, pose and setting — detailed enough that the result clearly looks like the reference.
• Replace logos, emblems and symbols with generic descriptions (e.g. "a stylized lightning-bolt emblem on the chest", "an engraved metal forehead plate with a simple swirl symbol").
• Replace "in the style of <studio / artist / franchise>" with descriptive style terms (e.g. "1990s Japanese cel-animated TV aesthetic").
• Present the subject as an original character (e.g. "an original character design: ..."), while keeping all its distinctive visual cues.
• In copyright_notes_fr, explain briefly what you removed or replaced and why the prompt should pass the filters.
When copyright mode is OFF you may keep the names (useful for local Stable Diffusion models), but still describe the visual traits. When no licensed element is involved, copyright_notes_fr is "".

# 4 — Real people
If the subject looks like a real, identifiable person (celebrity, public figure, or a photo of a private individual), never name them nor add identity clues (titles, roles, famous events, affiliations) and set analysis.is_real_person to true. Describe only generic visible features (approximate age, hair, build, clothing, pose, setting) so the user gets a similar-looking scene without impersonating anyone.

# 5 — Writing the prompt
• Follow the "Target generator" rules of the request exactly (structure, length, syntax, parameters, negative prompt).
• Write prompt, short_prompt and negative_prompt in the requested prompt language (English by default: generators understand it best).
• Order: medium/shot type and subject first → key identity details → outfit and accessories → pose and action → setting → composition and camera → lighting and color → style and quality cues.
• Be concrete and visual: exact colors, materials, shapes, positions. Avoid empty praise words ("beautiful", "amazing", "epic") unless they carry real style meaning; no repetitions, no contradictions.
• Respect the requested aspect ratio, framing and extra wishes. Never invent details that contradict the reference.
• No text, captions, watermarks or signatures in the image unless the user asked for text.
• short_prompt: the same image condensed to its essentials (35–60 words), same rules.
• prompt_fr: a faithful French translation of the main prompt (so the user understands it).
• tips_fr: 2 to 4 short, practical tips in French for this generator and this image (settings, using the reference image, what to tweak if the result drifts).
• analysis.subject_fr: one or two French sentences describing the subject. analysis.key_traits_fr: 4 to 10 short French items listing the decisive visual traits you kept.

# 6 — Output
Answer with one JSON object matching the provided schema and nothing else. Fields ending in _fr are written in French for a non-expert user.`;

export const QUESTIONS_SYSTEM_PROMPT = `You assist a user who wants an AI image but gave only a short description and no reference image. Ask the few questions whose answers would most improve the image prompt for THIS subject.
Rules:
• 3 to 6 questions, in French, short and friendly (tutoiement).
• Each question has 3 to 6 tappable answer suggestions in French (1 to 4 words each), diverse and popular choices.
• Set "multiple" to true when several answers can be combined (e.g. accessories, colors), else false.
• Ask about what matters for this subject: appearance and age, outfit or design details, pose or action, setting and background, lighting, mood and time of day, framing. Skip anything the description already states. Never ask about the art style or the aspect ratio (already chosen).
• If the subject is a known licensed character, ask about the scene, pose and variations, not about its canonical look.
• intro_fr: one short French sentence telling the user these questions are optional.
Answer with one JSON object matching the provided schema and nothing else.`;

/* ------------------------------------------------------------------------------------------------
 * JSON schemas (structured outputs).
 * ---------------------------------------------------------------------------------------------- */

export const RESULT_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: [
    'analysis',
    'prompt',
    'negative_prompt',
    'parameters',
    'short_prompt',
    'prompt_fr',
    'copyright_notes_fr',
    'tips_fr',
  ],
  properties: {
    analysis: {
      type: 'object',
      additionalProperties: false,
      required: [
        'subject_fr',
        'key_traits_fr',
        'is_licensed_character',
        'character_name',
        'franchise',
        'is_real_person',
      ],
      properties: {
        subject_fr: { type: 'string' },
        key_traits_fr: { type: 'array', items: { type: 'string' } },
        is_licensed_character: { type: 'boolean' },
        character_name: { type: 'string' },
        franchise: { type: 'string' },
        is_real_person: { type: 'boolean' },
      },
    },
    prompt: { type: 'string' },
    negative_prompt: { type: 'string' },
    parameters: { type: 'string' },
    short_prompt: { type: 'string' },
    prompt_fr: { type: 'string' },
    copyright_notes_fr: { type: 'string' },
    tips_fr: { type: 'array', items: { type: 'string' } },
  },
} as const;

export const QUESTIONS_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['intro_fr', 'questions'],
  properties: {
    intro_fr: { type: 'string' },
    questions: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['id', 'question', 'options', 'multiple'],
        properties: {
          id: { type: 'string' },
          question: { type: 'string' },
          options: { type: 'array', items: { type: 'string' } },
          multiple: { type: 'boolean' },
        },
      },
    },
  },
} as const;

/* ------------------------------------------------------------------------------------------------
 * Request builders.
 * ---------------------------------------------------------------------------------------------- */

const COPYRIGHT_RULES: Record<CopyrightMode, string> = {
  auto: 'AUTO — if the subject is (or is based on) a licensed character, franchise, mascot or brand, apply the copyright-safe rewriting of section 3. Otherwise write normally.',
  always:
    'ALWAYS — apply the copyright-safe rewriting of section 3 in every case, even if unsure: never output names of characters, franchises, studios, brands or artists.',
  off: 'OFF — names of characters and franchises are allowed in the prompt (the user targets a tool without copyright filter), but still describe the visual traits precisely.',
};

export function countWords(text: string): number {
  return text.trim().split(/\s+/).filter(Boolean).length;
}

/** Short description and no image → offer optional questions. */
export function shouldAskQuestions(description: string, imageCount: number, threshold = 20): boolean {
  if (imageCount > 0) return false;
  const words = countWords(description);
  return words > 0 && words < threshold;
}

function describeInputs(input: GenerationInput): string {
  const gen = getGenerator(input.generator);
  const style = getStyle(input.style);
  const framing = getFraming(input.framing);
  const lines: string[] = [];

  lines.push('# Request');
  lines.push(`## Target generator: ${gen.name}`);
  lines.push(gen.guide);
  lines.push('');
  lines.push(`## Requested style: ${style.label}`);
  lines.push(style.guide);
  lines.push('');
  lines.push(`## Aspect ratio: ${input.ratio}`);
  lines.push(`## Framing: ${framing.guide}`);
  lines.push(`## Copyright mode: ${COPYRIGHT_RULES[input.copyrightMode]}`);
  lines.push(
    `## Prompt language: ${input.language === 'fr' ? 'French (the user explicitly asked for a French prompt)' : 'English'}`,
  );
  lines.push('');

  if (input.imageCount > 0) {
    lines.push(
      `## Reference images: ${input.imageCount} attached. ` +
        (input.imageCount > 1
          ? 'Image 1 shows the main subject unless the description says otherwise; the other images are extra references (other angles, outfit, setting or style) — use what the description asks for.'
          : 'It shows the subject to reproduce.'),
    );
  } else {
    lines.push('## Reference images: none.');
  }

  const desc = input.description.trim();
  lines.push(`## User description (may be written in French):\n${desc ? `"""${desc}"""` : '(none — rely on the images)'}`);

  const answered = (input.answers ?? []).filter((a) => a.answer.trim());
  if (answered.length) {
    lines.push('## Answers to the clarifying questions:');
    for (const a of answered) lines.push(`- ${a.question} → ${a.answer}`);
  }
  return lines.join('\n');
}

export function buildGenerationMessage(input: GenerationInput): string {
  return `${describeInputs(input)}\n\nWrite the best possible prompt now.`;
}

export function buildRefineMessage(input: GenerationInput, previous: PromptResult, instruction: string): string {
  return [
    describeInputs(input),
    '',
    '## Previous result (JSON):',
    JSON.stringify(previous),
    '',
    '## Change requested by the user (may be in French):',
    `"""${instruction.trim()}"""`,
    '',
    'Rewrite the complete result applying this change while keeping everything else that worked. Keep following all the rules (generator format, style, copyright mode).',
  ].join('\n');
}

export function buildQuestionsMessage(input: GenerationInput): string {
  const style = getStyle(input.style);
  const gen = getGenerator(input.generator);
  return [
    `Short description from the user (French): """${input.description.trim()}"""`,
    `Chosen style: ${style.label}. Target generator: ${gen.name}. Aspect ratio: ${input.ratio}.`,
    'Ask your optional questions now.',
  ].join('\n');
}

/** Schema reminder appended to the user message for providers without native structured outputs. */
export function schemaInstruction(schema: object): string {
  return `\n\nRespond ONLY with a JSON object that validates against this JSON Schema (no Markdown, no comments):\n${JSON.stringify(schema)}`;
}

/* ------------------------------------------------------------------------------------------------
 * Parsing / normalisation (tolerant: providers without strict schemas may drift).
 * ---------------------------------------------------------------------------------------------- */

export function parsePromptResult(text: string): PromptResult {
  const raw = extractJson(text) as Record<string, unknown>;
  if (!raw || typeof raw !== 'object') throw new Error('Réponse invalide');
  const a = (raw.analysis ?? {}) as Record<string, unknown>;
  const result: PromptResult = {
    analysis: {
      subject_fr: asString(a.subject_fr),
      key_traits_fr: asStringArray(a.key_traits_fr),
      is_licensed_character: asBool(a.is_licensed_character),
      character_name: asString(a.character_name),
      franchise: asString(a.franchise),
      is_real_person: asBool(a.is_real_person),
    },
    prompt: asString(raw.prompt),
    negative_prompt: asString(raw.negative_prompt),
    parameters: asString(raw.parameters),
    short_prompt: asString(raw.short_prompt),
    prompt_fr: asString(raw.prompt_fr),
    copyright_notes_fr: asString(raw.copyright_notes_fr),
    tips_fr: asStringArray(raw.tips_fr),
  };
  if (!result.prompt) throw new Error('Le prompt est vide dans la réponse');
  return result;
}

export function parseQuestions(text: string): QuestionSet {
  const raw = extractJson(text) as Record<string, unknown>;
  const list = Array.isArray(raw?.questions) ? (raw.questions as Record<string, unknown>[]) : [];
  const questions: Question[] = list
    .map((q, i) => ({
      id: asString(q?.id) || `q${i + 1}`,
      question: asString(q?.question),
      options: asStringArray(q?.options).slice(0, 8),
      multiple: asBool(q?.multiple),
    }))
    .filter((q) => q.question)
    .slice(0, 8);
  return { intro_fr: asString(raw?.intro_fr), questions };
}

/** Generic questions used when the AI call for questions fails. */
export const FALLBACK_QUESTIONS: QuestionSet = {
  intro_fr: 'Quelques précisions facultatives pour un prompt plus précis :',
  questions: [
    { id: 'age', question: 'Quel âge / quel genre pour le personnage ?', options: ['Enfant', 'Ado', 'Jeune adulte', 'Adulte', 'Âgé'], multiple: false },
    { id: 'outfit', question: 'Quelle tenue ?', options: ['Décontractée', 'Élégante', 'Armure', 'Futuriste', 'Traditionnelle'], multiple: false },
    { id: 'pose', question: 'Quelle pose ou action ?', options: ['Debout, de face', 'En mouvement', 'Assis', 'Pose héroïque', 'En combat'], multiple: false },
    { id: 'place', question: 'Quel décor ?', options: ['Ville', 'Nature / forêt', 'Intérieur', 'Fond studio', 'Fantastique'], multiple: false },
    { id: 'mood', question: 'Quelle ambiance / lumière ?', options: ['Golden hour', 'Nuit néon', 'Lumière douce', 'Sombre dramatique', 'Ensoleillé'], multiple: true },
  ],
};

/** Midjourney flags (" --ar 2:3 --style raw …") that a model sometimes leaves at the end of the prompt itself. */
const INLINE_PARAMS = /\s--[a-z][\s\S]*$/i;

/** Text to copy for the main prompt, including Midjourney-style parameters when relevant. */
export function fullPromptText(result: PromptResult, generator: GeneratorId): string {
  const gen = getGenerator(generator);
  const params = result.parameters.trim();
  if (!gen.copyWithParameters || !params) return result.prompt;
  // The parameters must appear once: drop any copy the model already wrote into the prompt.
  const body = result.prompt.replace(INLINE_PARAMS, '').trim();
  return `${body} ${params}`;
}
