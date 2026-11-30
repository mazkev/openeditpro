import type { VideoClip, Voiceover } from '../types/editor';

export type WhisperModelId =
  | 'Xenova/whisper-tiny'
  | 'Xenova/whisper-base'
  | 'Xenova/whisper-small';

export interface TranscribedSegment {
  id: string;
  text: string;
  startTime: number;
  endTime: number;
}

export interface WhisperProgressInfo {
  status: string;
  progress: number; // 0 - 100
}

const TARGET_SAMPLE_RATE = 16000;
const pipelineCache = new Map<string, Promise<unknown>>();

async function decodeUrlToMono16k(
  audioCtx: AudioContext,
  url: string,
  trimStart = 0,
  maxDuration?: number
): Promise<Float32Array | null> {
  try {
    const response = await fetch(url);
    if (!response.ok) return null;
    const arrayBuffer = await response.arrayBuffer();
    const decoded = await audioCtx.decodeAudioData(arrayBuffer);

    const availableDuration = Math.max(0, decoded.duration - trimStart);
    const duration =
      maxDuration !== undefined ? Math.min(availableDuration, maxDuration) : availableDuration;
    if (duration <= 0.05) return null;

    const frameCount = Math.max(1, Math.ceil(duration * TARGET_SAMPLE_RATE));
    const offlineCtx = new OfflineAudioContext(1, frameCount, TARGET_SAMPLE_RATE);
    const source = offlineCtx.createBufferSource();
    source.buffer = decoded;
    source.connect(offlineCtx.destination);
    source.start(0, trimStart, duration);

    const rendered = await offlineCtx.startRendering();
    return rendered.getChannelData(0);
  } catch {
    // Silent video, image clip, or unsupported audio stream
    return null;
  }
}

/**
 * Extracts and mixes all playable internal audio (video clips + voiceovers)
 * into a single 16 kHz mono Float32Array aligned to the timeline.
 */
async function extractTimelineAudio(
  clips: VideoClip[],
  voiceovers: Voiceover[],
  totalDuration: number,
  onProgress?: (info: WhisperProgressInfo) => void
): Promise<Float32Array> {
  onProgress?.({ status: 'Mengekstrak audio internal dari video & voiceover...', progress: 5 });

  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const audioCtx = new AudioCtx();

  try {
    const segments: { startTime: number; samples: Float32Array }[] = [];
    let cursor = 0;

    for (const clip of clips) {
      const clipDuration = Math.max(0, clip.trimEnd - clip.trimStart);
      if (clip.url && clip.clipType !== 'image' && clip.volume > 0 && clipDuration > 0.05) {
        const samples = await decodeUrlToMono16k(audioCtx, clip.url, clip.trimStart, clipDuration);
        if (samples && samples.length > 0) {
          segments.push({ startTime: cursor, samples });
        }
      }
      cursor += clipDuration;
    }

    for (const vo of voiceovers) {
      if (vo.url) {
        const samples = await decodeUrlToMono16k(audioCtx, vo.url, 0, vo.duration > 0 ? vo.duration : undefined);
        if (samples && samples.length > 0) {
          segments.push({ startTime: Math.max(0, vo.startTime), samples });
        }
      }
    }

    if (segments.length === 0) {
      throw new Error(
        'Tidak ada track suara internal yang bisa diekstrak dari klip video atau voiceover di timeline.'
      );
    }

    const maxSegmentEnd = segments.reduce(
      (max, seg) => Math.max(max, seg.startTime + seg.samples.length / TARGET_SAMPLE_RATE),
      0
    );
    const effectiveDuration = Math.max(totalDuration, maxSegmentEnd);
    const mixed = new Float32Array(Math.ceil(effectiveDuration * TARGET_SAMPLE_RATE));

    for (const seg of segments) {
      const offset = Math.floor(seg.startTime * TARGET_SAMPLE_RATE);
      for (let i = 0; i < seg.samples.length; i++) {
        const idx = offset + i;
        if (idx >= mixed.length) break;
        const sum = mixed[idx] + seg.samples[i];
        mixed[idx] = Math.max(-1, Math.min(1, sum));
      }
    }

    // Peak-normalize audio so quiet recordings are transcribed accurately
    let peak = 0;
    for (let i = 0; i < mixed.length; i++) {
      const abs = Math.abs(mixed[i]);
      if (abs > peak) peak = abs;
    }
    if (peak > 0.005 && peak < 0.85) {
      const gain = Math.min(12, 0.92 / peak);
      for (let i = 0; i < mixed.length; i++) {
        mixed[i] = Math.max(-1, Math.min(1, mixed[i] * gain));
      }
    }

    return mixed;
  } finally {
    await audioCtx.close().catch(() => {});
  }
}

async function getWhisperPipeline(
  modelId: WhisperModelId,
  onProgress?: (info: WhisperProgressInfo) => void
) {
  let cached = pipelineCache.get(modelId);
  if (!cached) {
    cached = (async () => {
      const { pipeline, env } = await import('@huggingface/transformers');
      env.allowLocalModels = false;

      return pipeline('automatic-speech-recognition', modelId, {
        dtype: 'q8',
        progress_callback: (evt: { status?: string; progress?: number; file?: string }) => {
          if (evt.status === 'progress' && typeof evt.progress === 'number') {
            onProgress?.({
              status: `Mengunduh model AI (${evt.file ? evt.file.split('/').pop() : modelId})...`,
              progress: Math.min(85, Math.max(10, Math.round(10 + evt.progress * 0.75))),
            });
          } else if (evt.status === 'ready') {
            onProgress?.({ status: 'Model AI siap, menganalisis ucapan...', progress: 88 });
          }
        },
      });
    })();
    pipelineCache.set(modelId, cached);
  } else {
    onProgress?.({ status: 'Memuat model AI dari cache...', progress: 85 });
  }

  try {
    return await cached;
  } catch (err) {
    pipelineCache.delete(modelId);
    throw err;
  }
}

export async function transcribeInternalAudioWithWhisper(params: {
  clips: VideoClip[];
  voiceovers: Voiceover[];
  totalDuration: number;
  language: 'id-ID' | 'en-US' | 'auto';
  modelId: WhisperModelId;
  onProgress?: (info: WhisperProgressInfo) => void;
}): Promise<TranscribedSegment[]> {
  const { clips, voiceovers, totalDuration, language, modelId, onProgress } = params;

  const audio = await extractTimelineAudio(clips, voiceovers, totalDuration, onProgress);

  onProgress?.({ status: 'Menyiapkan model Whisper lokal di browser...', progress: 12 });
  const transcriber = (await getWhisperPipeline(modelId, onProgress)) as (
    audioInput: Float32Array,
    options: Record<string, unknown>
  ) => Promise<{
    text?: string;
    chunks?: Array<{ text: string; timestamp: [number, number | null] }>;
  }>;

  onProgress?.({ status: 'Mentranskrip suara internal menjadi subtitle...', progress: 90 });

  const whisperLang =
    language === 'id-ID' ? 'indonesian' : language === 'en-US' ? 'english' : undefined;

  const result = await transcriber(audio, {
    return_timestamps: true,
    chunk_length_s: 20,
    stride_length_s: 4,
    num_beams: 2,
    ...(whisperLang ? { language: whisperLang, task: 'transcribe' } : { task: 'transcribe' }),
  });

  onProgress?.({ status: 'Menyusun timestamp subtitle...', progress: 100 });

  const fallbackDuration = Math.max(1, audio.length / TARGET_SAMPLE_RATE);
  const chunks = Array.isArray(result.chunks) ? result.chunks : [];

  const segments: TranscribedSegment[] = chunks
    .map((chunk, idx) => {
      const cleanText = (chunk.text || '').trim();
      if (!cleanText) return null;
      const start = typeof chunk.timestamp?.[0] === 'number' ? chunk.timestamp[0] : 0;
      const rawEnd = typeof chunk.timestamp?.[1] === 'number' ? chunk.timestamp[1] : start + 2.5;
      const end = Math.max(start + 0.6, rawEnd);
      return {
        id: `whisper-sub-${Date.now()}-${idx}`,
        text: cleanText,
        startTime: parseFloat(start.toFixed(1)),
        endTime: parseFloat(end.toFixed(1)),
      };
    })
    .filter((item): item is TranscribedSegment => item !== null);

  if (segments.length === 0 && result.text && result.text.trim()) {
    return [
      {
        id: `whisper-sub-${Date.now()}-0`,
        text: result.text.trim(),
        startTime: 0,
        endTime: parseFloat(fallbackDuration.toFixed(1)),
      },
    ];
  }

  return segments;
}
