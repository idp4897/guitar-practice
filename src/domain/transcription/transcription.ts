import type { Accidental } from '@/domain/music/fretboard';
import { pitchName } from '@/domain/music/piano';
import type { TranscriptionEntry } from './types';

export const PLAYBACK_STEP_SEC = 0.45;

export interface PlaybackStep {
  index: number; // position in the entry list, for highlighting
  midi:  number;
  atSec: number;
}

/** Notes become one step each; a break becomes one step of silence. */
export function buildPlayback(
  entries: readonly TranscriptionEntry[],
  stepSec: number = PLAYBACK_STEP_SEC,
): PlaybackStep[] {
  const steps: PlaybackStep[] = [];
  entries.forEach((entry, index) => {
    const atSec = index * stepSec;
    if (entry.kind === 'note') steps.push({ index, midi: entry.midi, atSec });
  });
  return steps;
}

export function playbackDurationSec(
  entries: readonly TranscriptionEntry[],
  stepSec: number = PLAYBACK_STEP_SEC,
): number {
  return entries.length * stepSec;
}

/** Plain text for copying: notes separated by spaces, one phrase per line. */
export function formatTranscription(
  entries:    readonly TranscriptionEntry[],
  accidental: Accidental,
): string {
  const lines: string[][] = [[]];
  for (const entry of entries) {
    if (entry.kind === 'break') {
      if (lines[lines.length - 1].length > 0) lines.push([]);
      continue;
    }
    lines[lines.length - 1].push(pitchName(entry.midi, accidental));
  }
  return lines.filter((l) => l.length > 0).map((l) => l.join(' ')).join('\n');
}

/** Appends a break unless the line is empty or already ends with one. */
export function appendBreak(
  entries: readonly TranscriptionEntry[],
  id:      string,
): TranscriptionEntry[] {
  const last = entries[entries.length - 1];
  if (!last || last.kind === 'break') return [...entries];
  return [...entries, { id, kind: 'break' }];
}
