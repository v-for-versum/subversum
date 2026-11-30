import { describe, expect, it, vi } from 'vitest';
import { readParams } from './params';
import { shareLink, shareUrl } from './share';

const url = 'https://x.test/next/?skin=amber&seed=1z141z3&v=2';

describe('shareUrl', () => {
  it('keeps only the current skin, base36 seed and version', () => {
    expect(shareUrl('https://x.test/next/?seed=1&v=2&hud=1#h', 'amber', 4294967295))
      .toBe(url);
  });

  it('reopens the same skin and seed', () => {
    const link = new URL(shareUrl(url, 'debug', 0));
    expect(readParams(link.search, null)).toMatchObject({ skin: 'debug', seed: 0 });
  });
});

describe('shareLink', () => {
  it('prefers native share to the clipboard', async () => {
    const share = vi.fn().mockResolvedValue(undefined);
    const writeText = vi.fn();
    const onCopied = vi.fn();
    await shareLink(url, { share, clipboard: { writeText } }, onCopied);
    expect(share).toHaveBeenCalledExactlyOnceWith({ title: 'Subversum', url });
    expect(writeText).not.toHaveBeenCalled();
    expect(onCopied).not.toHaveBeenCalled();
  });

  it('signals a copy only after the clipboard write resolves', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    const onCopied = vi.fn();
    const sharing = shareLink(url, { clipboard: { writeText } }, onCopied);
    expect(writeText).toHaveBeenCalledExactlyOnceWith(url);
    expect(onCopied).not.toHaveBeenCalled();
    await sharing;
    expect(onCopied).toHaveBeenCalledTimes(1);
  });

  it('leaves the clipboard alone when native share rejects', async () => {
    const share = vi.fn().mockRejectedValue(new Error('cancelled'));
    const writeText = vi.fn();
    const onCopied = vi.fn();
    await expect(shareLink(url, { share, clipboard: { writeText } }, onCopied))
      .resolves.toBeUndefined();
    expect(writeText).not.toHaveBeenCalled();
    expect(onCopied).not.toHaveBeenCalled();
  });

  it('handles an unavailable or denied clipboard without signalling a copy', async () => {
    const writeText = vi.fn().mockRejectedValue(new Error('denied'));
    const onCopied = vi.fn();
    await expect(shareLink(url, {}, onCopied)).resolves.toBeUndefined();
    await expect(shareLink(url, { clipboard: { writeText } }, onCopied)).resolves.toBeUndefined();
    expect(onCopied).not.toHaveBeenCalled();
  });
});
