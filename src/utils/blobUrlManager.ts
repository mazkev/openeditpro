import type { BackgroundMusic, VideoClip, Voiceover, Watermark } from '../types/editor';

function addIfBlobUrl(set: Set<string>, url?: string | null) {
  if (typeof url === 'string' && url.startsWith('blob:')) {
    set.add(url);
  }
}

/**
 * Collects every `blob:` Object URL currently referenced by active editor state.
 */
export function collectActiveBlobUrls(
  clips: VideoClip[],
  voiceovers: Voiceover[],
  bgm: BackgroundMusic | null,
  watermark: Watermark
): Set<string> {
  const active = new Set<string>();

  for (const clip of clips) {
    addIfBlobUrl(active, clip.url);
    addIfBlobUrl(active, clip.thumbnailUrl);
    addIfBlobUrl(active, clip.scene3d?.glbUrl);
    addIfBlobUrl(active, clip.scene3d?.customPropImageUrl);
    addIfBlobUrl(active, clip.scene3d?.customBackdropImageUrl);
  }

  for (const vo of voiceovers) {
    addIfBlobUrl(active, vo.url);
  }

  addIfBlobUrl(active, bgm?.url);
  addIfBlobUrl(active, watermark.imageUrl);

  return active;
}

/**
 * Revokes any `blob:` URLs that were present in `previous` and are no longer in `current`.
 * Safe for split clips or detached voiceovers sharing the same underlying Blob URL.
 */
export function revokeUnusedBlobUrls(previous: Set<string>, current: Set<string>): number {
  let revokedCount = 0;
  for (const url of previous) {
    if (!current.has(url)) {
      try {
        URL.revokeObjectURL(url);
        revokedCount++;
      } catch {
        // Ignore already-revoked or invalid URLs
      }
    }
  }
  return revokedCount;
}
