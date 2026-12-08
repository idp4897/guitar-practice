import { describe, expect, it } from 'vitest';
import {
  PIANO_MAX_START,
  PIANO_MIN_START,
  isBlackKey,
  midiToFrequency,
  pianoKeys,
  pitchName,
  shiftOctave,
} from '@/domain/music/piano';

describe('midiToFrequency', () => {
  it('tunes A4 to 440 Hz and doubles per octave', () => {
    expect(midiToFrequency(69)).toBe(440);
    expect(midiToFrequency(81)).toBe(880);
    expect(midiToFrequency(60)).toBeCloseTo(261.63, 2);
  });
});

describe('pitchName', () => {
  it('adds the octave in scientific pitch notation', () => {
    expect(pitchName(60, 'sharp')).toBe('C4');
    expect(pitchName(40, 'sharp')).toBe('E2');
    expect(pitchName(61, 'sharp')).toBe('C#4');
    expect(pitchName(61, 'flat')).toBe('Db4');
    expect(pitchName(59, 'sharp')).toBe('B3');
  });
});

describe('isBlackKey', () => {
  it('marks the five accidentals of each octave', () => {
    const blacks = Array.from({ length: 12 }, (_, i) => 60 + i).filter(isBlackKey);
    expect(blacks).toEqual([61, 63, 66, 68, 70]);
  });
});

describe('pianoKeys', () => {
  it('spans two octaves and closes on the top C', () => {
    const keys = pianoKeys(48);
    expect(keys).toHaveLength(25);
    expect(keys[0].midi).toBe(48);
    expect(keys[keys.length - 1].midi).toBe(72);
    expect(keys.filter((k) => !k.isBlack)).toHaveLength(15);
  });

  it('numbers white keys in order and puts black keys after their left neighbour', () => {
    const keys = pianoKeys(60, 1);
    const byMidi = new Map(keys.map((k) => [k.midi, k]));
    expect(byMidi.get(60)?.whiteIndex).toBe(0); // C
    expect(byMidi.get(61)?.whiteIndex).toBe(0); // C# sits right of C
    expect(byMidi.get(62)?.whiteIndex).toBe(1); // D
    expect(byMidi.get(65)?.whiteIndex).toBe(3); // F
    expect(byMidi.get(72)?.whiteIndex).toBe(7); // top C
  });
});

describe('shiftOctave', () => {
  it('moves by twelve semitones within the limits', () => {
    expect(shiftOctave(48, 1)).toBe(60);
    expect(shiftOctave(48, -1)).toBe(36);
    expect(shiftOctave(PIANO_MIN_START, -1)).toBe(PIANO_MIN_START);
    expect(shiftOctave(PIANO_MAX_START, 1)).toBe(PIANO_MAX_START);
  });
});
