export type GeneratorId =
  | 'chatgpt'
  | 'midjourney'
  | 'gemini'
  | 'stable-diffusion'
  | 'flux'
  | 'leonardo'
  | 'ideogram'
  | 'grok'
  | 'copilot'
  | 'generic';

export interface GeneratorProfile {
  id: GeneratorId;
  /** Display name (French UI). */
  name: string;
  /** One-line description shown under the name. */
  hint: string;
  /** Website to open after copying the prompt ('' = none). */
  url: string;
  /** True when the generator has a separate negative-prompt field. */
  negativeField: boolean;
  /** True when "Copy" should append the parameters to the prompt (Midjourney syntax). */
  copyWithParameters: boolean;
  /** Instructions given to the AI to format the prompt for this generator. */
  guide: string;
}

export const GENERATORS: GeneratorProfile[] = [
  {
    id: 'chatgpt',
    name: 'ChatGPT / GPT-Image',
    hint: 'Images ChatGPT (ex-DALL·E), filtre copyright strict',
    url: 'https://chatgpt.com/',
    negativeField: false,
    copyWithParameters: false,
    guide: [
      'OpenAI image generation inside ChatGPT (GPT-Image, formerly DALL·E).',
      '- Write a rich natural-language description in English: one long paragraph or 2–3 short paragraphs, 120–250 words.',
      '- Start with the image type and the subject ("A cinematic photograph of ..."), then identity details, outfit, pose, setting, camera, lighting, mood.',
      '- State the aspect ratio in words at the end of the prompt (e.g. "Vertical 2:3 portrait format.").',
      '- No parameters, no weights, no tag lists. negative_prompt must be "" (express exclusions as positive constraints inside the prompt, e.g. "no text, no watermark").',
      '- parameters: "" (or a short French reminder of the format to choose in the interface).',
      '- Its copyright/likeness filter is strict: names of characters, franchises, studios, brands and living artists get refused — describe them instead.',
    ].join('\n'),
  },
  {
    id: 'midjourney',
    name: 'Midjourney',
    hint: 'Paramètres --ar, --style raw, --no…',
    url: 'https://www.midjourney.com/imagine',
    negativeField: false,
    copyWithParameters: true,
    guide: [
      'Midjourney (V7 or later).',
      '- prompt: one dense descriptive paragraph in English (comma-separated descriptive phrases are fine), 50–120 words, subject first. No "masterpiece/best quality" spam, no (word:1.2) weights, no parameters inside prompt.',
      '- parameters: the Midjourney parameters to append after the prompt, always starting with "--ar W:H" (requested ratio). Add "--style raw" for photorealistic/real-life renders, and a stylize value ("--s 50" to "--s 250", lower = more literal). Put unwanted elements as "--no item1, item2" (max 6 items) at the end of parameters.',
      '- negative_prompt must be "" (Midjourney uses --no inside parameters).',
      '- short_prompt: condensed version WITHOUT parameters.',
      '- Mention in tips_fr that the reference image can be added as an image prompt or Omni Reference ("--oref <url de l\'image> --ow 100") to keep the character consistent, when a reference exists.',
    ].join('\n'),
  },
  {
    id: 'gemini',
    name: 'Gemini / Imagen (Nano Banana)',
    hint: 'Google — préfère les descriptions narratives',
    url: 'https://gemini.google.com/',
    negativeField: false,
    copyWithParameters: false,
    guide: [
      'Google Gemini image generation ("Nano Banana") / Imagen.',
      '- Write a narrative, descriptive paragraph in English like a director or photographer briefing a shoot (not a keyword list), 100–250 words.',
      '- For photorealism use camera/lens/lighting vocabulary. State the aspect ratio in words at the end (e.g. "Vertical 9:16 format.").',
      '- negative_prompt must be "": phrase exclusions positively (e.g. "an empty street" instead of "no cars").',
      '- parameters: "".',
      '- Filters are strict about real people and copyrighted characters: rely on visual description only.',
    ].join('\n'),
  },
  {
    id: 'stable-diffusion',
    name: 'Stable Diffusion (SDXL…)',
    hint: 'Tags + poids + prompt négatif',
    url: '',
    negativeField: true,
    copyWithParameters: false,
    guide: [
      'Stable Diffusion XL (also suitable for SD 1.5 and community checkpoints, e.g. in Automatic1111, Forge, ComfyUI, Fooocus, Civitai, Tensor.art).',
      '- prompt: comma-separated tags and short phrases in English, most important first, ideally 40–75 tokens.',
      '- Start with medium/quality tags matching the style (photorealistic: "RAW photo, photorealistic, ultra detailed skin, 8k uhd, dslr, film grain"; anime: "masterpiece, best quality, anime style, ...").',
      '- You may use weights like (red scarf:1.2) sparingly for the 1–3 most important traits (max 1.4).',
      '- negative_prompt: ALWAYS fill it with a strong negative prompt adapted to the style (photorealistic example: "cartoon, anime, 3d render, cgi, illustration, painting, drawing, deformed, bad anatomy, extra fingers, mutated hands, poorly drawn face, blurry, lowres, jpeg artifacts, watermark, text, logo").',
      '- parameters: recommended settings on one line: resolution matching the ratio (SDXL buckets: 1024x1024, 896x1152, 832x1216, 768x1344, 1152x896, 1216x832, 1344x768), Steps 30, CFG 5–7, Sampler DPM++ 2M Karras; suggest a type of checkpoint suited to the style (e.g. a photorealistic SDXL checkpoint).',
    ].join('\n'),
  },
  {
    id: 'flux',
    name: 'Flux',
    hint: 'Black Forest Labs — prose très détaillée',
    url: '',
    negativeField: false,
    copyWithParameters: false,
    guide: [
      'Black Forest Labs Flux (Flux.1 / Flux 2, used in many apps such as Krea, Leonardo, Freepik, ComfyUI).',
      '- prompt: natural, highly descriptive English prose, 80–200 words; it follows long prompts and spatial relations well. Put any text that must appear in the image between quotes.',
      '- No weights, no quality-tag spam.',
      '- negative_prompt must be "" (Flux usually ignores negatives): phrase exclusions positively.',
      '- parameters: resolution matching the ratio, guidance ≈ 3–3.5, 28–30 steps (Flux dev).',
    ].join('\n'),
  },
  {
    id: 'leonardo',
    name: 'Leonardo.ai',
    hint: 'Prompt + prompt négatif',
    url: 'https://app.leonardo.ai/',
    negativeField: true,
    copyWithParameters: false,
    guide: [
      'Leonardo.ai.',
      '- prompt: natural descriptive English, 60–160 words, subject first.',
      '- negative_prompt: a concise negative prompt adapted to the style (Leonardo has a negative prompt field).',
      '- parameters: in French, what to select in the interface: aspect ratio, a model suited to the style (a photorealistic model for real-life renders), and whether to enable a character/style reference if the user has an image.',
    ].join('\n'),
  },
  {
    id: 'ideogram',
    name: 'Ideogram',
    hint: 'Excellent pour le texte dans l’image',
    url: 'https://ideogram.ai/',
    negativeField: true,
    copyWithParameters: false,
    guide: [
      'Ideogram.',
      '- prompt: natural descriptive English, 50–150 words. Any text to render goes between double quotes, with its placement and typography.',
      '- negative_prompt: short, only for clearly unwanted elements.',
      '- parameters: in French, the settings to choose: aspect ratio, style "Realistic" for photorealism (or the matching style), and Magic Prompt OFF to keep this exact prompt.',
    ].join('\n'),
  },
  {
    id: 'grok',
    name: 'Grok (xAI)',
    hint: 'Descriptions naturelles détaillées',
    url: 'https://grok.com/',
    negativeField: false,
    copyWithParameters: false,
    guide: [
      'xAI Grok image generation.',
      '- prompt: detailed natural-language English description, 80–200 words, subject first; state the aspect ratio in words at the end.',
      '- negative_prompt must be ""; parameters: "".',
    ].join('\n'),
  },
  {
    id: 'copilot',
    name: 'Copilot / Bing / Designer',
    hint: 'Microsoft — prompts courts, filtres stricts',
    url: 'https://copilot.microsoft.com/',
    negativeField: false,
    copyWithParameters: false,
    guide: [
      'Microsoft Copilot / Bing Image Creator / Designer.',
      '- prompt: natural English, 60–110 words maximum (long prompts get truncated), subject first, aspect ratio stated in words.',
      '- short_prompt must stay under 400 characters.',
      '- negative_prompt must be ""; parameters: "".',
      '- Filters are very strict: no names of characters, franchises, brands, artists or real people.',
    ].join('\n'),
  },
  {
    id: 'generic',
    name: 'Autre générateur',
    hint: 'Format universel',
    url: '',
    negativeField: true,
    copyWithParameters: false,
    guide: [
      'Generic image generator (unknown).',
      '- prompt: universal natural-language English description, 80–180 words, subject first, aspect ratio stated in words.',
      '- negative_prompt: a short generic negative prompt adapted to the style (usable if the tool has such a field).',
      '- parameters: "".',
    ].join('\n'),
  },
];

/** Unknown ids (e.g. a history entry from another version) fall back to the generic profile. */
export function getGenerator(id: string): GeneratorProfile {
  return GENERATORS.find((g) => g.id === id) ?? GENERATORS.find((g) => g.id === 'generic') ?? GENERATORS[0];
}

export const ASPECT_RATIOS = ['1:1', '2:3', '3:2', '4:5', '9:16', '16:9'] as const;
export type AspectRatio = (typeof ASPECT_RATIOS)[number];

export const ASPECT_LABELS: Record<AspectRatio, string> = {
  '1:1': 'Carré',
  '2:3': 'Portrait',
  '3:2': 'Paysage',
  '4:5': 'Insta',
  '9:16': 'Story',
  '16:9': 'Écran',
};
