import { Capacitor } from '@capacitor/core';
import { Clipboard } from '@capacitor/clipboard';
import { Share } from '@capacitor/share';

export const isNative = (): boolean => Capacitor.isNativePlatform();

export async function copyText(text: string): Promise<void> {
  if (isNative()) {
    await Clipboard.write({ string: text });
    return;
  }
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    // Old WebViews / insecure contexts.
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    ta.remove();
  }
}

/** Opens the Android share sheet (send the prompt straight to ChatGPT, Discord, Gemini…). */
export async function shareText(text: string, title = 'Prompt'): Promise<'shared' | 'copied'> {
  try {
    if (isNative()) {
      await Share.share({ title, text, dialogTitle: 'Envoyer le prompt vers…' });
      return 'shared';
    }
    if (navigator.share) {
      await navigator.share({ title, text });
      return 'shared';
    }
  } catch (e) {
    // User closed the share sheet: not an error.
    if (e instanceof Error && /cancel|abort/i.test(e.message)) return 'shared';
  }
  await copyText(text);
  return 'copied';
}

/** Opens a URL outside the app (browser or the matching installed app). */
export function openExternal(url: string): void {
  window.open(url, '_blank', 'noopener');
}
