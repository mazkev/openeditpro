import { describe, it, expect, vi, afterEach } from 'vitest';
import {
  buildClipCssFilter,
  getActiveKaraokeWordIndex,
  getKenBurnsTransform,
  type VideoClip,
  type Voiceover,
  type Watermark,
} from '../../types/editor';
import { getActiveTransitionInfo } from '../transition';
import { collectActiveBlobUrls, revokeUnusedBlobUrls } from '../blobUrlManager';
import { formatTime } from '../time';
import { formatSrtTimestamp, generateSrtContent } from '../srt';
import { buildTimelineFromSceneDrafts, parseScriptToScenes } from '../sceneGenerator';
import { generatePrompt3DSceneLocal } from '../prompt3dGenerator';

const makeClip = (overrides: Partial<VideoClip> = {}): VideoClip => ({
  id: 'c1',
  name: 'clip.mp4',
  url: 'blob:http://localhost/clip-1',
  duration: 5,
  trimStart: 0,
  trimEnd: 5,
  volume: 1,
  speed: 1,
  ...overrides,
});

describe('buildClipCssFilter', () => {
  it('returns "none" when clip has no colorFilter and sharpen is off', () => {
    expect(buildClipCssFilter(makeClip(), false)).toBe('none');
  });

  it('combines brightness, contrast, saturate and subtle sharpen', () => {
    const clip = makeClip({
      colorFilter: { brightness: 1.2, contrast: 0.9, saturate: 1.5 },
    });
    expect(buildClipCssFilter(clip, true, 'subtle')).toBe(
      'brightness(1.20) contrast(0.90) saturate(1.50) contrast(1.09) saturate(1.04) brightness(1.01)'
    );
  });

  it('skips sharpen for 3D clips while preserving custom colorFilter', () => {
    const clip = makeClip({
      clipType: '3d',
      colorFilter: { brightness: 1.1 },
    });
    expect(buildClipCssFilter(clip, true, 'high')).toBe('brightness(1.10)');
  });
});

describe('getActiveKaraokeWordIndex', () => {
  const words = ['Halo', 'dunia', 'video'];

  it('returns 0 at start progress and last word index near end progress', () => {
    expect(getActiveKaraokeWordIndex(words, 0)).toBe(0);
    expect(getActiveKaraokeWordIndex(words, 0.99)).toBe(2);
  });

  it('advances smoothly across words in the middle of progress', () => {
    expect(getActiveKaraokeWordIndex(words, 0.5)).toBe(1);
  });
});

describe('getActiveTransitionInfo', () => {
  it('returns null when fewer than 2 clips exist', () => {
    expect(getActiveTransitionInfo([makeClip()], 2.5)).toBeNull();
  });

  it('returns null when transition type is none', () => {
    const c1 = makeClip({ id: 'c1', transition: { type: 'none', duration: 0.5 } });
    const c2 = makeClip({ id: 'c2' });
    expect(getActiveTransitionInfo([c1, c2], 5.0)).toBeNull();
  });

  it('detects active transition window and computes progress around cutTime', () => {
    const c1 = makeClip({ id: 'c1', trimEnd: 5, transition: { type: 'fade', duration: 1.0 } });
    const c2 = makeClip({ id: 'c2', trimEnd: 5 });

    // Window is [4.5, 5.5]
    expect(getActiveTransitionInfo([c1, c2], 4.0)).toBeNull();
    const mid = getActiveTransitionInfo([c1, c2], 5.0);
    expect(mid).not.toBeNull();
    expect(mid?.type).toBe('fade');
    expect(mid?.progress).toBeCloseTo(0.5, 4);
    expect(mid?.cutIndex).toBe(0);
  });
});

describe('blobUrlManager', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('collects only blob: URLs across clips, voiceovers, bgm, and watermark', () => {
    const clips = [
      makeClip({
        url: 'blob:http://localhost/video-a',
        thumbnailUrl: 'data:image/png;base64,abc',
      }),
      makeClip({
        id: 'c2',
        url: '',
        clipType: '3d',
        scene3d: {
          mode: 'glb',
          pose: 'explain',
          characterColor: '#fff',
          stageTheme: 'paper-sketch',
          cameraPreset: 'presenter',
          animationSpeed: 1,
          glbUrl: 'blob:http://localhost/model.glb',
          customBackdropImageUrl: 'blob:http://localhost/bg.png',
        },
      }),
    ];
    const voiceovers: Voiceover[] = [
      { id: 'v1', name: 'vo', url: 'blob:http://localhost/vo.mp3', duration: 3, startTime: 0, volume: 1 },
    ];
    const watermark: Watermark = {
      enabled: true,
      type: 'image',
      text: '',
      imageUrl: 'blob:http://localhost/logo.png',
      position: 'top-right',
      opacity: 1,
      scale: 1,
      color: '#fff',
    };

    const set = collectActiveBlobUrls(clips, voiceovers, null, watermark);
    expect(set.size).toBe(5);
    expect(set.has('blob:http://localhost/video-a')).toBe(true);
    expect(set.has('blob:http://localhost/model.glb')).toBe(true);
    expect(set.has('blob:http://localhost/bg.png')).toBe(true);
    expect(set.has('blob:http://localhost/vo.mp3')).toBe(true);
    expect(set.has('blob:http://localhost/logo.png')).toBe(true);
  });

  it('revokes only unreferenced URLs while preserving shared URLs (e.g. split clips)', () => {
    const revokeSpy = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
    const prev = new Set(['blob:http://localhost/shared', 'blob:http://localhost/deleted']);
    const curr = new Set(['blob:http://localhost/shared']);

    const count = revokeUnusedBlobUrls(prev, curr);
    expect(count).toBe(1);
    expect(revokeSpy).toHaveBeenCalledTimes(1);
    expect(revokeSpy).toHaveBeenCalledWith('blob:http://localhost/deleted');
  });
});

describe('formatTime', () => {
  it('formats seconds into MM:SS and optional milliseconds', () => {
    expect(formatTime(0)).toBe('00:00');
    expect(formatTime(65)).toBe('01:05');
    expect(formatTime(12.5, true)).toBe('00:12.50');
  });
});

describe('getKenBurnsTransform', () => {
  it('returns identity transform when motion is none or undefined', () => {
    expect(getKenBurnsTransform(undefined, 0.5)).toEqual({ scale: 1, offsetXNorm: 0, offsetYNorm: 0 });
    expect(getKenBurnsTransform('none', 0.5)).toEqual({ scale: 1, offsetXNorm: 0, offsetYNorm: 0 });
  });

  it('interpolates zoom-in, zoom-out, pan-left, and pan-right smoothly', () => {
    expect(getKenBurnsTransform('zoom-in', 0).scale).toBeCloseTo(1.0, 4);
    expect(getKenBurnsTransform('zoom-in', 1).scale).toBeCloseTo(1.15, 4);
    expect(getKenBurnsTransform('zoom-out', 0).scale).toBeCloseTo(1.15, 4);
    expect(getKenBurnsTransform('zoom-out', 1).scale).toBeCloseTo(1.0, 4);
    expect(getKenBurnsTransform('pan-left', 0).offsetXNorm).toBeGreaterThan(0);
    expect(getKenBurnsTransform('pan-left', 1).offsetXNorm).toBeLessThan(0);
    expect(getKenBurnsTransform('pan-right', 0).offsetXNorm).toBeLessThan(0);
    expect(getKenBurnsTransform('pan-right', 1).offsetXNorm).toBeGreaterThan(0);
  });
});

describe('SRT export', () => {
  it('formats SubRip timestamps with hours, minutes, seconds, and comma milliseconds', () => {
    expect(formatSrtTimestamp(0)).toBe('00:00:00,000');
    expect(formatSrtTimestamp(3661.25)).toBe('01:01:01,250');
  });

  it('generates sorted, numbered SRT cues and ignores empty text', () => {
    const srt = generateSrtContent([
      { text: 'Baris kedua', startTime: 3.5, endTime: 6.0 },
      { text: '   ', startTime: 1.0, endTime: 2.0 },
      { text: 'Baris pertama', startTime: 0.5, endTime: 2.5 },
    ]);
    expect(srt).toBe(
      '1\n00:00:00,500 --> 00:00:02,500\nBaris pertama\n\n2\n00:00:03,500 --> 00:00:06,000\nBaris kedua'
    );
  });
});

describe('sceneGenerator', () => {
  it('splits script into scenes with smart pose, prop, and alternating mixed visual styles', () => {
    const script =
      'Tahukah kamu kenapa uang bisa terus tumbuh? Ternyata tips investasi ini sangat luar biasa!';
    const drafts = parseScriptToScenes(script, 'mixed');

    expect(drafts).toHaveLength(2);
    expect(drafts[0].visualStyle).toBe('diorama-25d');
    expect(drafts[0].pose).toBe('wave');
    expect(drafts[0].prop).toBe('money-gold');
    expect(drafts[1].visualStyle).toBe('slideshow-kenburns');
    expect(drafts[1].pose).toBe('shock');
    expect(drafts[1].prop).toBe('money-gold');
  });

  it('builds image slideshow clips, 2.5D diorama clips, and synced karaoke subtitles', () => {
    const drafts = parseScriptToScenes(
      'Halo dunia! Mari belajar sejarah nusantara bersama.',
      'mixed'
    );
    const { clips, subtitles } = buildTimelineFromSceneDrafts(drafts, {
      useAiBackdropImages: false,
      createSubtitles: true,
    });

    expect(clips).toHaveLength(2);
    expect(clips[0].clipType).toBe('3d');
    expect(clips[0].scene3d?.diorama25d).toBe(true);
    expect(clips[1].clipType).toBe('image');
    expect(clips[1].blurBackground).toBe(true);
    expect(clips[1].kenBurns).toBe('pan-right');

    expect(subtitles).toHaveLength(2);
    expect(subtitles[0].startTime).toBe(0);
    expect(subtitles[0].karaokeHighlight).toBe(true);
    expect(subtitles[1].startTime).toBeCloseTo(clips[0].duration, 2);
  });
});

describe('prompt3dGenerator', () => {
  it('generates cyberpunk 3D world with buildings, cars, and neon grid', () => {
    const spec = generatePrompt3DSceneLocal('Kota cyberpunk malam hari dengan hujan');
    expect(spec.groundType).toBe('grid');
    expect(spec.particles).toBe('rain');
    expect(spec.objects.some((o) => o.type === 'building')).toBe(true);
    expect(spec.objects.some((o) => o.type === 'car')).toBe(true);
  });

  it('generates space 3D world with planet, rocket, stars, and injects explicit robot keyword', () => {
    const spec = generatePrompt3DSceneLocal('Planet saturnus luar angkasa dengan robot dan kristal');
    expect(spec.groundType).toBe('none');
    expect(spec.particles).toBe('stars');
    expect(spec.objects.some((o) => o.type === 'planet')).toBe(true);
    expect(spec.objects.some((o) => o.type === 'rocket')).toBe(true);
    expect(spec.objects.some((o) => o.type === 'robot')).toBe(true);
  });
});
