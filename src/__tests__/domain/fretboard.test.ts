import { describe, expect, it } from 'vitest';
import {
  ALL_CHROMAS,
  FRET_COUNT,
  NATURAL_CHROMAS,
  mapNotesToFretboard,
  midiAtFret,
  noteName,
  openStringMidis,
  positionsOfMidi,
} from '@/domain/music/fretboard';
import { getTuning } from '@/domain/music/tuning';

const standard = getTuning('standard');

describe('noteName', () => {
  it('spells black keys with the chosen accidental', () => {
    expect(noteName(1, 'sharp')).toBe('C#');
    expect(noteName(1, 'flat')).toBe('Db');
    expect(noteName(10, 'flat')).toBe('Bb');
  });

  it('leaves naturals alone', () => {
    expect(noteName(4, 'sharp')).toBe('E');
    expect(noteName(4, 'flat')).toBe('E');
  });

  it('wraps out-of-range chromas', () => {
    expect(noteName(12, 'sharp')).toBe('C');
    expect(noteName(-1, 'sharp')).toBe('B');
  });
});

describe('mapNotesToFretboard', () => {
  it('covers every string and fret 0–22 when all notes are selected', () => {
    const notes = mapNotesToFretboard(standard, new Set(ALL_CHROMAS), 'sharp');
    expect(FRET_COUNT).toBe(22);
    expect(notes).toHaveLength(6 * 23);
  });

  it('returns nothing when no note is selected', () => {
    expect(mapNotesToFretboard(standard, new Set(), 'sharp')).toEqual([]);
  });

  it('places notes correctly on the low E string', () => {
    const notes = mapNotesToFretboard(standard, new Set(ALL_CHROMAS), 'sharp')
      .filter((n) => n.string === 0);
    expect(notes[0]).toMatchObject({ fret: 0, note: 'E', chroma: 4 });
    expect(notes[5]).toMatchObject({ fret: 5, note: 'A' });
    expect(notes[12]).toMatchObject({ fret: 12, note: 'E' });
    expect(notes[22]).toMatchObject({ fret: 22, note: 'D' });
  });

  it('keeps only the selected pitch classes', () => {
    const notes = mapNotesToFretboard(standard, new Set([0]), 'sharp');
    expect(notes.every((n) => n.note === 'C')).toBe(true);
    expect(notes.filter((n) => n.string === 1).map((n) => n.fret)).toEqual([3, 15]);
    expect(notes.filter((n) => n.string === 4).map((n) => n.fret)).toEqual([1, 13]);
  });

  it('shows only naturals with the naturals preset', () => {
    const notes = mapNotesToFretboard(standard, new Set(NATURAL_CHROMAS), 'sharp');
    expect(notes.some((n) => n.note.includes('#'))).toBe(false);
  });

  it('uses flats when asked', () => {
    const notes = mapNotesToFretboard(standard, new Set([3]), 'flat');
    expect(notes.every((n) => n.note === 'Eb')).toBe(true);
  });

  it('follows the tuning', () => {
    const dropD = mapNotesToFretboard(getTuning('drop_d'), new Set(ALL_CHROMAS), 'sharp');
    expect(dropD.find((n) => n.string === 0 && n.fret === 0)?.note).toBe('D');

    const ebStd = mapNotesToFretboard(getTuning('eb_standard'), new Set(ALL_CHROMAS), 'flat');
    expect(ebStd.find((n) => n.string === 5 && n.fret === 0)?.note).toBe('Eb');
  });

  it('respects a custom fret count', () => {
    const notes = mapNotesToFretboard(standard, new Set(ALL_CHROMAS), 'sharp', 12);
    expect(notes).toHaveLength(6 * 13);
  });
});

describe('openStringMidis', () => {
  it('puts standard tuning at E2 A2 D3 G3 B3 E4', () => {
    expect(openStringMidis(standard)).toEqual([40, 45, 50, 55, 59, 64]);
  });

  it('lowers strings for down-tunings instead of jumping an octave', () => {
    expect(openStringMidis(getTuning('drop_d'))).toEqual([38, 45, 50, 55, 59, 64]);
    expect(openStringMidis(getTuning('eb_standard'))).toEqual([39, 44, 49, 54, 58, 63]);
    expect(openStringMidis(getTuning('drop_db'))).toEqual([37, 44, 49, 54, 58, 63]);
  });
});

describe('midiAtFret', () => {
  it('adds the fret to the open string', () => {
    expect(midiAtFret(standard, { string: 0, fret: 0 })).toBe(40);
    expect(midiAtFret(standard, { string: 5, fret: 22 })).toBe(86);
    expect(midiAtFret(standard, { string: 1, fret: 3 })).toBe(48); // C3
  });
});

describe('positionsOfMidi', () => {
  it('finds every place to play an exact pitch', () => {
    // E4 (64): open high E, B string 5th, G 9th, D 14th, A 19th
    expect(positionsOfMidi(standard, 64)).toEqual([
      { string: 1, fret: 19 },
      { string: 2, fret: 14 },
      { string: 3, fret: 9 },
      { string: 4, fret: 5 },
      { string: 5, fret: 0 },
    ]);
  });

  it('is empty outside the guitar range', () => {
    expect(positionsOfMidi(standard, 39)).toEqual([]);
    expect(positionsOfMidi(standard, 87)).toEqual([]);
  });

  it('only reaches the low E in standard tuning', () => {
    expect(positionsOfMidi(standard, 40)).toEqual([{ string: 0, fret: 0 }]);
  });
});
