import { noteName } from './fretboard';
import type { Accidental } from './fretboard';

export interface PianoKey {
  midi:       number;
  isBlack:    boolean;
  /** Index of this white key, or of the white key directly left of a black key. */
  whiteIndex: number;
}

export const PIANO_OCTAVES      = 2;
export const PIANO_DEFAULT_START = 48; // C3
export const PIANO_MIN_START     = 36; // C2 — below the low E of a guitar
export const PIANO_MAX_START     = 72; // C5 — the top C reaches C7

const BLACK_CHROMAS = new Set([1, 3, 6, 8, 10]);

export function isBlackKey(midi: number): boolean {
  return BLACK_CHROMAS.has(((midi % 12) + 12) % 12);
}

export function midiToFrequency(midi: number): number {
  return 440 * 2 ** ((midi - 69) / 12);
}

/** Scientific pitch notation: 60 → "C4", 61 → "C#4" / "Db4". */
export function pitchName(midi: number, accidental: Accidental): string {
  return `${noteName(midi, accidental)}${Math.floor(midi / 12) - 1}`;
}

/** Keys from `startMidi` up `octaves` octaves, closing on the top C. */
export function pianoKeys(startMidi: number, octaves: number = PIANO_OCTAVES): PianoKey[] {
  const keys: PianoKey[] = [];
  let whiteIndex = -1;
  for (let midi = startMidi; midi <= startMidi + octaves * 12; midi++) {
    const isBlack = isBlackKey(midi);
    if (!isBlack) whiteIndex++;
    keys.push({ midi, isBlack, whiteIndex: Math.max(whiteIndex, 0) });
  }
  return keys;
}

export function shiftOctave(startMidi: number, delta: number): number {
  return Math.min(PIANO_MAX_START, Math.max(PIANO_MIN_START, startMidi + delta * 12));
}
