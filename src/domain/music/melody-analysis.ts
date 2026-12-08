import { Note } from 'tonal';
import { SCALE_CATALOGUE, preferredRoot } from './scale';
import type { ScaleEntry } from './scale';

export type KeyMode = 'major' | 'minor';

export interface MelodyKeyCandidate {
  tonic: number;   // chroma
  mode:  KeyMode;
  name:  string;   // "A minor"
  /** Correlation with the key profile, clamped to 0–1. */
  fit:   number;
}

export interface MelodyScaleMatch {
  entry:    ScaleEntry;
  /** Share of played notes (by count) that are in the scale. */
  coverage: number;
  /** Pitch classes played that are not in the scale. */
  outside:  number[];
  /** Scale tones never played. */
  missing:  number;
}

export interface MelodyAnalysis {
  noteCount:     number;
  distinctCount: number;
  keys:          MelodyKeyCandidate[];
  scales:        MelodyScaleMatch[];
  /** Too few distinct notes, or the top keys score nearly the same. */
  ambiguous:     boolean;
}

export const MIN_ANALYSIS_NOTES = 3;

const KEY_RESULTS   = 3;
const SCALE_RESULTS = 5;
const AMBIGUOUS_GAP = 0.05;

// Krumhansl–Kessler probe-tone profiles, index 0 = tonic.
const MAJOR_PROFILE = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88];
const MINOR_PROFILE = [6.33, 2.68, 3.52, 5.38, 2.60, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17];

// Melodies tend to start, and especially end, on the tonic.
const FIRST_NOTE_BONUS = 0.5;
const LAST_NOTE_BONUS  = 1.5;

// Scales that fit anything and so say nothing about a melody.
const UNINFORMATIVE = new Set(['chromatic']);

const mod12 = (n: number) => ((n % 12) + 12) % 12;

/** How often each pitch class is played, with the first and last notes weighted up. */
export function pitchClassWeights(midis: readonly number[]): number[] {
  const weights = new Array<number>(12).fill(0);
  midis.forEach((m) => { weights[mod12(m)] += 1; });
  if (midis.length > 0) {
    weights[mod12(midis[0])] += FIRST_NOTE_BONUS;
    weights[mod12(midis[midis.length - 1])] += LAST_NOTE_BONUS;
  }
  return weights;
}

function correlation(a: readonly number[], b: readonly number[]): number {
  const mean = (xs: readonly number[]) => xs.reduce((s, x) => s + x, 0) / xs.length;
  const ma = mean(a);
  const mb = mean(b);
  let num = 0, da = 0, db = 0;
  for (let i = 0; i < a.length; i++) {
    num += (a[i] - ma) * (b[i] - mb);
    da  += (a[i] - ma) ** 2;
    db  += (b[i] - mb) ** 2;
  }
  return da === 0 || db === 0 ? 0 : num / Math.sqrt(da * db);
}

/** All 24 keys ranked by how well the melody's pitch weights match each key profile. */
export function rankKeys(midis: readonly number[]): MelodyKeyCandidate[] {
  const weights = pitchClassWeights(midis);
  const candidates: (MelodyKeyCandidate & { raw: number })[] = [];

  for (let tonic = 0; tonic < 12; tonic++) {
    const rotated = weights.map((_, i) => weights[mod12(i + tonic)]);
    for (const mode of ['major', 'minor'] as const) {
      const raw = correlation(rotated, mode === 'major' ? MAJOR_PROFILE : MINOR_PROFILE);
      candidates.push({
        tonic, mode, raw,
        name: `${preferredRoot(tonic, mode)} ${mode}`,
        fit:  Math.max(0, raw),
      });
    }
  }

  return candidates
    .sort((a, b) => b.raw - a.raw)
    .map(({ tonic, mode, name, fit }) => ({ tonic, mode, name, fit }));
}

/** Catalogue scales ranked by fit: most notes covered, then tightest, then a likely tonic. */
export function rankScales(
  midis:      readonly number[],
  likelyTonic: number | null,
): MelodyScaleMatch[] {
  if (midis.length === 0) return [];

  const counts = new Array<number>(12).fill(0);
  midis.forEach((m) => { counts[mod12(m)] += 1; });
  const played = counts.flatMap((c, chroma) => (c > 0 ? [chroma] : []));
  const last   = mod12(midis[midis.length - 1]);

  const scored = SCALE_CATALOGUE
    .filter((entry) => !UNINFORMATIVE.has(entry.scaleType))
    .map((entry) => {
      const tones   = new Set(entry.notes.map((n) => Note.chroma(n)).filter((c): c is number => c != null));
      const inside  = played.filter((c) => tones.has(c));
      const outside = played.filter((c) => !tones.has(c));
      const covered = inside.reduce((s, c) => s + counts[c], 0);
      const rootScore =
        (entry.rootChroma === likelyTonic ? 2 : 0) +
        (entry.rootChroma === last ? 1 : 0) +
        counts[entry.rootChroma] / midis.length;
      return {
        match: { entry, coverage: covered / midis.length, outside, missing: tones.size - inside.length },
        rootScore,
      };
    });

  return scored
    .sort((a, b) =>
      b.match.coverage - a.match.coverage ||
      a.match.missing - b.match.missing ||
      b.rootScore - a.rootScore)
    .map((s) => s.match);
}

export function analyzeMelody(midis: readonly number[]): MelodyAnalysis | null {
  if (midis.length < MIN_ANALYSIS_NOTES) return null;

  const distinctCount = new Set(midis.map(mod12)).size;
  const keys   = rankKeys(midis);
  const best   = keys[0];
  const scales = rankScales(midis, best.fit > 0 ? best.tonic : null);

  return {
    noteCount: midis.length,
    distinctCount,
    keys:      keys.slice(0, KEY_RESULTS),
    scales:    scales.slice(0, SCALE_RESULTS),
    ambiguous: distinctCount < 4 || best.fit - keys[1].fit < AMBIGUOUS_GAP,
  };
}
