import { Note } from 'tonal';
import type { Tuning } from './tuning';

export const FRET_COUNT = 22;

export type Accidental = 'sharp' | 'flat';

export interface FretboardNote {
  string: number; // 0 = lowest-pitched string (string 6)
  fret:   number;
  chroma: number; // 0 = C … 11 = B
  note:   string;
}

const SHARP_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const FLAT_NAMES  = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];

export const ALL_CHROMAS: readonly number[]     = SHARP_NAMES.map((_, i) => i);
export const NATURAL_CHROMAS: readonly number[] = [0, 2, 4, 5, 7, 9, 11];

export function noteName(chroma: number, accidental: Accidental): string {
  const names = accidental === 'sharp' ? SHARP_NAMES : FLAT_NAMES;
  return names[((chroma % 12) + 12) % 12];
}

export interface FretPosition {
  string: number;
  fret:   number;
}

// MIDI numbers of standard tuning's open strings, low E (E2) to high E (E4).
const STANDARD_OPEN_MIDI = [40, 45, 50, 55, 59, 64];

/** Open-string MIDI numbers, each string taken as the nearest pitch to its standard counterpart. */
export function openStringMidis(tuning: Tuning): number[] {
  return tuning.strings.map((open, i) => {
    const base   = STANDARD_OPEN_MIDI[Math.min(i, STANDARD_OPEN_MIDI.length - 1)];
    const chroma = Note.chroma(open) ?? base % 12;
    let diff = chroma - (base % 12);
    if (diff > 6) diff -= 12;
    if (diff < -6) diff += 12;
    return base + diff;
  });
}

export function midiAtFret(tuning: Tuning, position: FretPosition): number {
  return openStringMidis(tuning)[position.string] + position.fret;
}

/** Every place on the neck where that exact pitch (octave included) can be played. */
export function positionsOfMidi(
  tuning:    Tuning,
  midi:      number,
  fretCount: number = FRET_COUNT,
): FretPosition[] {
  return openStringMidis(tuning)
    .map((open, string) => ({ string, fret: midi - open }))
    .filter((p) => p.fret >= 0 && p.fret <= fretCount);
}

/** Every position on the neck whose pitch class is in `selected`, frets 0…`fretCount`. */
export function mapNotesToFretboard(
  tuning:     Tuning,
  selected:   ReadonlySet<number>,
  accidental: Accidental,
  fretCount:  number = FRET_COUNT,
): FretboardNote[] {
  if (selected.size === 0) return [];

  return tuning.strings.flatMap((open, string) => {
    const openChroma = Note.chroma(open);
    if (openChroma == null) return [];

    return Array.from({ length: fretCount + 1 }, (_, fret) => (openChroma + fret) % 12)
      .map((chroma, fret) => ({ string, fret, chroma, note: noteName(chroma, accidental) }))
      .filter((n) => selected.has(n.chroma));
  });
}
