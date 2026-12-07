import type {
  KenBurnsMotion,
  Scene3DConfig,
  StageTheme3D,
  StickmanPose,
  StoryProp3D,
  Subtitle,
  VideoClip,
} from '../types/editor';
import { buildFreeAiImageUrl } from './aiStory';

export type SceneVisualStyle = 'stickman-2d' | 'diorama-25d' | 'slideshow-kenburns';
export type SceneGeneratorPresetStyle = SceneVisualStyle | 'mixed';

export interface GeneratedSceneDraft {
  id: string;
  index: number;
  narration: string;
  headline: string;
  duration: number;
  visualStyle: SceneVisualStyle;
  pose: StickmanPose;
  prop: StoryProp3D;
  stageTheme: StageTheme3D;
  kenBurns: KenBurnsMotion;
  imagePrompt: string;
  customImageUrl?: string;
}

const KEN_BURNS_CYCLE: KenBurnsMotion[] = ['zoom-in', 'pan-right', 'zoom-out', 'pan-left'];
const THEME_CYCLE: StageTheme3D[] = [
  'paper-sketch',
  'cozy-room',
  'chalkboard',
  'countryside',
  'cosmic',
];

function detectPoseFromText(text: string, index: number): StickmanPose {
  const lower = text.toLowerCase();
  if (index === 0 && /(halo|hai|selamat|pernah|tahukah)/.test(lower)) return 'wave';
  if (/\?/.test(text) || /(kenapa|mengapa|bagaimana|apa itu|kok bisa|bingung)/.test(lower)) {
    return 'think';
  }
  if (/!/.test(text) || /(kaget|ternyata|luar biasa|fakta|ajaib|bahaya|gila|wow)/.test(lower)) {
    return 'shock';
  }
  if (/(langkah|cara|tips|pertama|kedua|ketiga|lihat|perhatikan|poin)/.test(lower)) {
    return 'point';
  }
  if (/(jalan|pergi|mulai|bergerak|proses|perjalanan)/.test(lower)) {
    return 'walk';
  }
  return 'explain';
}

function detectPropFromText(text: string): StoryProp3D {
  const lower = text.toLowerCase();
  if (/(uang|duit|bisnis|kaya|investasi|rupiah|dolar|profit|modal)/.test(lower)) return 'money-gold';
  if (/(ide|solusi|tips|rahasia|trik|pintar|otak|kreatif)/.test(lower)) return 'idea-bulb';
  if (/(planet|antariksa|bintang|mars|bulan|matahari|angkasa)/.test(lower)) return 'planet-space';
  if (/(bumi|dunia|global|negara|indonesia|peta)/.test(lower)) return 'earth-globe';
  if (/(waktu|jam|detik|menit|hari|tahun|cepat|lama)/.test(lower)) return 'clock-time';
  if (/(buku|sejarah|ilmu|belajar|studi|riset|sekolah|baca)/.test(lower)) return 'ancient-book';
  if (/(cari|detektif|teliti|cek|analisis|fakta|bukti)/.test(lower)) return 'magnifier';
  if (/(semangat|api|energi|panas|bakar|kuat|power)/.test(lower)) return 'fire-energy';
  if (/(kopi|santai|pagi|minum|istirahat|kafe)/.test(lower)) return 'coffee-cup';
  if (/(suara|podcast|bicara|narasi|musik|lagu|mic)/.test(lower)) return 'microphone';
  if (/(foto|kamera|video|konten|rekam|gambar)/.test(lower)) return 'camera-flash';
  if (/(juara|menang|sukses|terbaik|piala|target|hasil)/.test(lower)) return 'trophy-star';
  if (/(gurita|laut|hewan|ikan|jantung)/.test(lower)) return 'octopus-hearts';
  if (/\?/.test(text)) return 'thought-question';
  if (/!/.test(text)) return 'comic-shock';
  return 'idea-bulb';
}

function extractHeadline(text: string, index: number): string {
  const cleaned = text.replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim();
  const words = cleaned.split(' ').filter(Boolean);
  if (words.length === 0) return `ADEGAN ${index + 1}`;
  return words.slice(0, 4).join(' ').toUpperCase();
}

function estimateSpeechDuration(text: string): number {
  const words = text.trim().split(/\s+/).filter(Boolean).length;
  // Average Indonesian narration speed ~2.4 words/sec + 0.6s breathing pause
  const raw = words / 2.4 + 0.6;
  return parseFloat(Math.max(2.5, Math.min(12, raw)).toFixed(1));
}

function buildImagePrompt(text: string, headline: string): string {
  const clean = text.replace(/["'`]/g, '').trim().slice(0, 120);
  return `cinematic clean editorial illustration of ${clean || headline}, vibrant lighting, crisp details, no text, 16:9`;
}

/**
 * Splits a multi-sentence narration script into structured animated scene drafts.
 */
export function parseScriptToScenes(
  script: string,
  presetStyle: SceneGeneratorPresetStyle = 'mixed',
  maxScenes = 15
): GeneratedSceneDraft[] {
  const rawSegments = script
    .split(/\r?\n+/)
    .flatMap((line) => line.split(/(?<=[.!?])\s+/))
    .map((s) => s.trim())
    .filter((s) => s.length > 0);

  if (rawSegments.length === 0) return [];

  // Merge tiny trailing fragments (< 3 words) into the previous sentence
  const merged: string[] = [];
  for (const seg of rawSegments) {
    const wordCount = seg.split(/\s+/).filter(Boolean).length;
    if (merged.length > 0 && wordCount < 3) {
      merged[merged.length - 1] = `${merged[merged.length - 1]} ${seg}`;
    } else {
      merged.push(seg);
    }
  }

  const limited = merged.slice(0, Math.max(1, maxScenes));

  return limited.map((narration, index) => {
    const visualStyle: SceneVisualStyle =
      presetStyle === 'mixed'
        ? index % 2 === 0
          ? 'diorama-25d'
          : 'slideshow-kenburns'
        : presetStyle;
    const headline = extractHeadline(narration, index);

    return {
      id: `scene-draft-${Date.now()}-${index}`,
      index,
      narration,
      headline,
      duration: estimateSpeechDuration(narration),
      visualStyle,
      pose: detectPoseFromText(narration, index),
      prop: detectPropFromText(narration),
      stageTheme: THEME_CYCLE[index % THEME_CYCLE.length],
      kenBurns: KEN_BURNS_CYCLE[index % KEN_BURNS_CYCLE.length],
      imagePrompt: buildImagePrompt(narration, headline),
    };
  });
}

/**
 * Converts edited SceneDrafts into timeline VideoClips and synced Subtitles.
 */
export function buildTimelineFromSceneDrafts(
  drafts: GeneratedSceneDraft[],
  options: {
    useAiBackdropImages?: boolean;
    createSubtitles?: boolean;
    create3DThumbnail?: (cfg: Scene3DConfig) => string;
  } = {}
): { clips: VideoClip[]; subtitles: Subtitle[] } {
  const {
    useAiBackdropImages = true,
    createSubtitles = true,
    create3DThumbnail,
  } = options;

  const clips: VideoClip[] = [];
  const subtitles: Subtitle[] = [];
  let cursor = 0;

  drafts.forEach((draft, i) => {
    const duration = Math.max(1.5, Number.isFinite(draft.duration) ? draft.duration : 4);
    const seed = 1000 + i * 137;
    const resolvedImageUrl =
      draft.customImageUrl ||
      (useAiBackdropImages ? buildFreeAiImageUrl(draft.imagePrompt, seed) : '');

    if (draft.visualStyle === 'slideshow-kenburns') {
      const slideUrl = resolvedImageUrl || buildFreeAiImageUrl(draft.imagePrompt, seed);
      clips.push({
        id: `gen-slide-${Date.now()}-${i}`,
        name: `Slide ${i + 1}: ${draft.headline}`,
        url: slideUrl,
        duration,
        trimStart: 0,
        trimEnd: duration,
        thumbnailUrl: slideUrl,
        volume: 0,
        speed: 1,
        clipType: 'image',
        blurBackground: true,
        kenBurns: draft.kenBurns,
        transition: { type: 'fade', duration: 0.5 },
      });
    } else {
      const scene3d: Scene3DConfig = {
        mode: 'stickman',
        pose: draft.pose,
        characterColor: '#f8fafc',
        characterStyle: 'blangkon',
        sarungPattern: 'plaid-red',
        stageTheme: draft.stageTheme,
        cameraPreset: i % 3 === 0 ? 'zoom-in' : 'presenter',
        animationSpeed: 1.0,
        storyProp: draft.prop,
        ambientEffect: 'auto',
        factBadgeText: draft.headline,
        diorama25d: draft.visualStyle === 'diorama-25d',
        ...(resolvedImageUrl ? { customBackdropImageUrl: resolvedImageUrl } : {}),
      };

      clips.push({
        id: `gen-anim-${Date.now()}-${i}`,
        name: `Adegan ${i + 1}: ${draft.headline}`,
        url: '',
        duration,
        trimStart: 0,
        trimEnd: duration,
        thumbnailUrl: create3DThumbnail ? create3DThumbnail(scene3d) : resolvedImageUrl || undefined,
        volume: 0,
        speed: 1,
        clipType: '3d',
        scene3d,
        transition: { type: 'fade', duration: 0.4 },
      });
    }

    if (createSubtitles && draft.narration.trim()) {
      subtitles.push({
        id: `gen-sub-${Date.now()}-${i}`,
        text: draft.narration.trim(),
        startTime: parseFloat(cursor.toFixed(2)),
        endTime: parseFloat((cursor + duration - 0.1).toFixed(2)),
        fontSize: 26,
        color: '#ffffff',
        bgColor: 'rgba(0,0,0,0.65)',
        strokeColor: '#000000',
        strokeWidth: 3,
        fontFamily: 'impact',
        isUppercase: false,
        positionY: 84,
        karaokeHighlight: true,
        karaokeColor: '#facc15',
      });
    }

    cursor += duration;
  });

  return { clips, subtitles };
}
