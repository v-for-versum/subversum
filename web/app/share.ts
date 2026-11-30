import { SEED_VERSION, seedToStr } from './seed';

type ShareNavigator = Partial<Pick<Navigator, 'share'>> & {
  clipboard?: Pick<Clipboard, 'writeText'>;
};

export function shareUrl(href: string, skin: string, seed: number): string {
  const url = new URL(href);
  url.search = '';
  url.hash = '';
  url.searchParams.set('skin', skin);
  url.searchParams.set('seed', seedToStr(seed));
  url.searchParams.set('v', String(SEED_VERSION));
  return url.href;
}

export async function shareLink(url: string, nav: ShareNavigator, onCopied: () => void): Promise<void> {
  try {
    if (nav.share) {
      await nav.share({ title: 'Subversum', url });
      return;
    }
    const clipboard = nav.clipboard;
    if (!clipboard) return;
    await clipboard.writeText(url);
  } catch {
    // Sharing can be cancelled and clipboard access can be denied.
    return;
  }
  onCopied();
}
