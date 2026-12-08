import { describe, expect, it } from 'vitest';
import {
  analyzeMelody,
  pitchClassWeights,
  rankKeys,
  rankScales,
} from '@/domain/music/melody-analysis';

// MIDI helpers — octave 4
const C = 60, D = 62, Eb = 63, E = 64, F = 65, Fs = 66, G = 67, A = 69, B = 71;
const A3 = 57, C5 = 72;

describe('pitchClassWeights', () => {
  it('counts pitch classes across octaves and favours the first and last note', () => {
    const w = pitchClassWeights([A3, C, A]);
    expect(w[9]).toBe(2 + 0.5 + 1.5);
    expect(w[0]).toBe(1);
  });
});

describe('rankKeys', () => {
  it('finds C major from an ascending C major scale', () => {
    expect(rankKeys([C, D, E, F, G, A, B, C5])[0]).toMatchObject({ tonic: 0, mode: 'major', name: 'C major' });
  });

  it('finds A minor when the melody leans on A, C and E', () => {
    const melody = [A3, C, E, A, G, E, D, C, B - 12, A3];
    expect(rankKeys(melody)[0]).toMatchObject({ tonic: 9, mode: 'minor', name: 'A minor' });
  });

  it('finds G major from a tune with F#', () => {
    const melody = [G, A, B, D + 12, B, A, G, Fs, G];
    expect(rankKeys(melody)[0]).toMatchObject({ tonic: 7, mode: 'major' });
  });

  it('ranks all 24 keys', () => {
    expect(rankKeys([C, E, G])).toHaveLength(24);
  });
});

describe('rankScales', () => {
  it('puts the tightest full fit first', () => {
    const riff = [A3, C, D, E, G, A, G, E, D, C, A3];
    const [top] = rankScales(riff, 9);
    expect(top.entry.name).toBe('A Minor Pentatonic');
    expect(top.coverage).toBe(1);
    expect(top.missing).toBe(0);
    expect(top.outside).toEqual([]);
  });

  it('uses the likely tonic to choose between scales with the same notes', () => {
    const riff = [C, D, E, G, A, C5, A, G, E, C];
    expect(rankScales(riff, 0)[0].entry.name).toBe('C Major Pentatonic');
  });

  it('picks the blues scale when the blue note is played', () => {
    const lick = [A3, C, D, Eb, E, G, A];
    expect(rankScales(lick, 9)[0].entry.name).toBe('A Minor Blues');
  });

  it('reports notes outside a scale', () => {
    const melody = [C, D, E, Fs, G, A, B, C5];
    const cMajor = rankScales(melody, 0).find((m) => m.entry.name === 'C Major (Ionian)');
    expect(cMajor?.outside).toEqual([6]);
    expect(cMajor?.coverage).toBeCloseTo(7 / 8);
  });

  it('never suggests the chromatic scale', () => {
    const all = rankScales([C, D, E], 0);
    expect(all.some((m) => m.entry.scaleType === 'chromatic')).toBe(false);
  });
});

describe('analyzeMelody', () => {
  it('needs at least three notes', () => {
    expect(analyzeMelody([])).toBeNull();
    expect(analyzeMelody([C, E])).toBeNull();
  });

  it('returns the top keys and scales', () => {
    const result = analyzeMelody([C, D, E, F, G, A, B, C5]);
    expect(result?.noteCount).toBe(8);
    expect(result?.distinctCount).toBe(7);
    expect(result?.keys).toHaveLength(3);
    expect(result?.scales).toHaveLength(5);
    expect(result?.keys[0].name).toBe('C major');
    expect(result?.ambiguous).toBe(false);
  });

  it('flags a guess built on very few distinct notes', () => {
    expect(analyzeMelody([C, E, G, C5])?.ambiguous).toBe(true);
  });
});
