import type { AIImage } from './ai/types';

export interface PickedImage {
  id: string;
  name: string;
  /** JPEG data URL, resized (used for display and sent to the AI). */
  dataUrl: string;
  ai: AIImage;
  /** Small JPEG data URL for the history. */
  thumb: string;
}

export const MAX_IMAGES = 4;
/** Long edge sent to the AI: enough detail for analysis while keeping uploads light. */
const AI_MAX_DIM = 1568;
const THUMB_DIM = 220;

function loadImage(file: Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Image illisible (format non supporté ?)'));
    };
    img.src = url;
  });
}

function render(img: HTMLImageElement, maxDim: number, quality: number): string {
  const w = img.naturalWidth || img.width;
  const h = img.naturalHeight || img.height;
  if (!w || !h) throw new Error('Image vide');
  const scale = Math.min(1, maxDim / Math.max(w, h));
  const cw = Math.max(1, Math.round(w * scale));
  const ch = Math.max(1, Math.round(h * scale));
  const canvas = document.createElement('canvas');
  canvas.width = cw;
  canvas.height = ch;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas indisponible');
  // Transparent PNGs: neutral white background instead of black.
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, cw, ch);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, cw, ch);
  return canvas.toDataURL('image/jpeg', quality);
}

/** HEIC/HEIF photos (some Samsung phones, iPhones): Android's WebView cannot decode them. */
const isHeic = (file: File) => /hei[cf]/i.test(file.type) || /\.hei[cf]$/i.test(file.name);

export async function processImageFile(file: File): Promise<PickedImage> {
  if (file.type && !file.type.startsWith('image/')) throw new Error(`« ${file.name} » n’est pas une image`);
  let img: HTMLImageElement;
  try {
    img = await loadImage(file);
  } catch (e) {
    if (isHeic(file)) throw new Error('Photo HEIC non prise en charge : enregistre-la en JPEG ou fais une capture d’écran.');
    throw e;
  }
  const dataUrl = render(img, AI_MAX_DIM, 0.88);
  const thumb = render(img, THUMB_DIM, 0.72);
  return {
    id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
    name: file.name || 'image',
    dataUrl,
    ai: { mediaType: 'image/jpeg', base64: dataUrl.slice(dataUrl.indexOf(',') + 1) },
    thumb,
  };
}
