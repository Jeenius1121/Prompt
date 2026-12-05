export interface StylePreset {
  id: string;
  label: string;
  emoji: string;
  /** Instructions for the AI. */
  guide: string;
}

export const STYLES: StylePreset[] = [
  {
    id: 'photo',
    label: 'Photo réaliste',
    emoji: '📸',
    guide:
      'Photorealistic "real-life version": the subject must look like a real photograph or a live-action film still — real anatomy and proportions, realistic skin texture, real fabrics and materials, physically plausible lighting and lens behaviour.',
  },
  {
    id: 'cinema',
    label: 'Cinéma',
    emoji: '🎬',
    guide:
      'Cinematic live-action film still: realistic subject, dramatic motivated lighting, anamorphic lens character, shallow depth of field, rich color grading, atmosphere (haze, particles) when relevant.',
  },
  {
    id: 'portrait',
    label: 'Portrait studio',
    emoji: '💡',
    guide:
      'High-end studio portrait photography: realistic subject, controlled studio lighting (key light, soft fill, rim light), seamless or simple textured backdrop, sharp eyes, editorial retouching that keeps skin texture.',
  },
  {
    id: 'keep',
    label: 'Style de l’image',
    emoji: '🖼️',
    guide:
      'Keep the art style, medium and rendering of the reference image (describe that style precisely with neutral terms). If there is no reference image, choose the style that best fits the description.',
  },
  {
    id: 'anime',
    label: 'Anime / manga',
    emoji: '🌸',
    guide:
      'High-quality Japanese anime illustration: clean line art, cel shading, expressive eyes, vibrant palette, detailed background art.',
  },
  {
    id: '3d',
    label: '3D animation',
    emoji: '🧸',
    guide:
      'High-end 3D animated feature film look: stylized appealing proportions, soft global illumination, subsurface scattering on skin, detailed textures, expressive face (describe it without naming any studio).',
  },
  {
    id: 'illustration',
    label: 'Concept art',
    emoji: '🎨',
    guide:
      'Professional digital concept art / illustration: painterly yet detailed rendering, strong composition, dramatic lighting, production-quality design.',
  },
  {
    id: 'painting',
    label: 'Peinture',
    emoji: '🖌️',
    guide:
      'Fine-art painting (oil by default, or watercolor if it suits better): visible brushwork, canvas texture, classical composition and lighting.',
  },
  {
    id: 'comics',
    label: 'Comics / BD',
    emoji: '💥',
    guide:
      'Comic book art: bold inking, dynamic composition, halftone or flat colors, expressive action (describe the style without naming publishers or artists).',
  },
  {
    id: 'fantasy',
    label: 'Fantasy épique',
    emoji: '🐉',
    guide:
      'Epic fantasy artwork with a realistic rendering: grand scale, magical lighting, intricate costume and armor details, atmospheric depth.',
  },
  {
    id: 'cyberpunk',
    label: 'Cyberpunk',
    emoji: '🌃',
    guide:
      'Cyberpunk aesthetic with realistic rendering: neon lighting, rain-soaked reflective streets, holograms, high-tech wardrobe, teal-magenta color grading.',
  },
  {
    id: 'pixel',
    label: 'Pixel art',
    emoji: '👾',
    guide: 'Detailed pixel art: limited palette, crisp pixels, retro video-game look, clear silhouette.',
  },
];

export function getStyle(id: string): StylePreset {
  return STYLES.find((s) => s.id === id) ?? STYLES[0];
}

export interface FramingOption {
  id: string;
  label: string;
  guide: string;
}

export const FRAMINGS: FramingOption[] = [
  { id: 'auto', label: 'Auto', guide: 'Choose the framing that best showcases the subject and the request.' },
  { id: 'closeup', label: 'Visage', guide: 'Close-up portrait (head and shoulders), focus on the face.' },
  { id: 'medium', label: 'Buste', guide: 'Medium shot (from the waist up).' },
  { id: 'cowboy', label: 'Mi-cuisses', guide: 'Medium-long "cowboy" shot (from mid-thigh up).' },
  { id: 'full', label: 'En pied', guide: 'Full-body shot, the whole character visible from head to toe, including shoes.' },
  { id: 'wide', label: 'Plan large', guide: 'Wide establishing shot: the subject inside a large, detailed environment.' },
];

export function getFraming(id: string): FramingOption {
  return FRAMINGS.find((f) => f.id === id) ?? FRAMINGS[0];
}
