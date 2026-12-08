import { describe, expect, it } from 'vitest';
import {
  appendBreak,
  buildPlayback,
  formatTranscription,
  playbackDurationSec,
} from '@/domain/transcription/transcription';
import type { TranscriptionEntry } from '@/domain/transcription/types';

const note = (id: string, midi: number): TranscriptionEntry => ({ id, kind: 'note', midi });
const brk  = (id: string): TranscriptionEntry => ({ id, kind: 'break' });

describe('formatTranscription', () => {
  it('joins notes with spaces and starts a new line at each break', () => {
    const entries = [note('a', 64), note('b', 67), brk('c'), note('d', 69), note('e', 70)];
    expect(formatTranscription(entries, 'sharp')).toBe('E4 G4\nA4 A#4');
    expect(formatTranscription(entries, 'flat')).toBe('E4 G4\nA4 Bb4');
  });

  it('ignores leading, trailing and repeated breaks', () => {
    const entries = [brk('a'), note('b', 60), brk('c'), brk('d'), note('e', 62), brk('f')];
    expect(formatTranscription(entries, 'sharp')).toBe('C4\nD4');
  });

  it('is empty for no notes', () => {
    expect(formatTranscription([], 'sharp')).toBe('');
  });
});

describe('buildPlayback', () => {
  it('gives each entry one step and skips breaks as silence', () => {
    const entries = [note('a', 60), brk('b'), note('c', 62)];
    expect(buildPlayback(entries, 0.5)).toEqual([
      { index: 0, midi: 60, atSec: 0 },
      { index: 2, midi: 62, atSec: 1 },
    ]);
    expect(playbackDurationSec(entries, 0.5)).toBe(1.5);
  });
});

describe('appendBreak', () => {
  it('adds a break after a note', () => {
    expect(appendBreak([note('a', 60)], 'x')).toEqual([note('a', 60), brk('x')]);
  });

  it('does not start with a break or double one up', () => {
    expect(appendBreak([], 'x')).toEqual([]);
    expect(appendBreak([note('a', 60), brk('b')], 'x')).toEqual([note('a', 60), brk('b')]);
  });
});
