import type { Subtitle } from '../types/editor';

export interface SrtCueInput {
  text: string;
  startTime: number;
  endTime: number;
}

/**
 * Formats seconds into standard SubRip timestamp: HH:MM:SS,mmm
 */
export function formatSrtTimestamp(seconds: number): string {
  const safe = Math.max(0, Number.isFinite(seconds) ? seconds : 0);
  const totalMs = Math.round(safe * 1000);
  const hours = Math.floor(totalMs / 3_600_000);
  const minutes = Math.floor((totalMs % 3_600_000) / 60_000);
  const secs = Math.floor((totalMs % 60_000) / 1000);
  const ms = totalMs % 1000;

  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(secs).padStart(2, '0')},${String(ms).padStart(3, '0')}`;
}

/**
 * Generates standard .SRT subtitle file content sorted by startTime.
 */
export function generateSrtContent(cues: Array<Pick<Subtitle, 'text' | 'startTime' | 'endTime'> | SrtCueInput>): string {
  const valid = cues
    .map((c) => ({
      text: (c.text || '').trim(),
      startTime: Math.max(0, c.startTime),
      endTime: Math.max(c.startTime + 0.1, c.endTime),
    }))
    .filter((c) => c.text.length > 0)
    .sort((a, b) => a.startTime - b.startTime);

  return valid
    .map(
      (cue, idx) =>
        `${idx + 1}\n${formatSrtTimestamp(cue.startTime)} --> ${formatSrtTimestamp(cue.endTime)}\n${cue.text}`
    )
    .join('\n\n');
}

/**
 * Triggers a browser download for an .srt file and revokes its Object URL cleanly.
 */
export function downloadSrtFile(
  cues: Array<Pick<Subtitle, 'text' | 'startTime' | 'endTime'> | SrtCueInput>,
  filename = 'subtitles.srt'
): boolean {
  const content = generateSrtContent(cues);
  if (!content) return false;

  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename.endsWith('.srt') ? filename : `${filename}.srt`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return true;
}
