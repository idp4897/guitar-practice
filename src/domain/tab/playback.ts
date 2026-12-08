import type { TabCuePoint } from './types';

// ─── Playback rate ────────────────────────────────────────────────────────────

export const RATE_MIN     = 0.5;
export const RATE_MAX     = 1;
export const RATE_STEP    = 0.05;
export const RATE_PRESETS = [0.5, 0.75, 1] as const;

function roundRate(rate: number): number {
  return Math.round(Math.min(RATE_MAX, Math.max(RATE_MIN, rate)) * 100) / 100;
}

/** Parses a typed speed like "0.65" or ".8", clamped to 0.50–1.00 at two decimals. */
export function parseRate(input: string): number | null {
  const trimmed = input.trim();
  if (!/^(\d+(\.\d*)?|\.\d+)$/.test(trimmed)) return null;
  return roundRate(Number(trimmed));
}

export function stepRate(rate: number, delta: number): number {
  return roundRate(rate + delta);
}

export function formatRate(rate: number): string {
  return rate.toFixed(2);
}

// ─── Timestamps ───────────────────────────────────────────────────────────────

/** Parses "1:10", "01:10", "1:02:30" or plain seconds "70". */
export function parseTimestamp(input: string): number | null {
  const trimmed = input.trim();
  if (/^\d+$/.test(trimmed)) return Number(trimmed);

  const parts = trimmed.split(':');
  if (parts.length < 2 || parts.length > 3) return null;
  if (!parts.every((p) => /^\d+$/.test(p))) return null;

  const numbers = parts.map(Number);
  if (numbers.slice(1).some((n) => n >= 60)) return null;
  return numbers.reduce((total, n) => total * 60 + n, 0);
}

export function formatTimestamp(totalSec: number): string {
  const sec   = Math.max(0, Math.floor(totalSec));
  const hours = Math.floor(sec / 3600);
  const mins  = Math.floor((sec % 3600) / 60);
  const secs  = String(sec % 60).padStart(2, '0');
  return hours > 0 ? `${hours}:${String(mins).padStart(2, '0')}:${secs}` : `${mins}:${secs}`;
}

// ─── Cue points ───────────────────────────────────────────────────────────────

export const CUE_KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9'] as const;

export function isCueKey(key: string): boolean {
  return (CUE_KEYS as readonly string[]).includes(key);
}

export function findCue(cues: TabCuePoint[], key: string): TabCuePoint | undefined {
  return cues.find((cue) => cue.key === key);
}

/** First key in 1–9 not yet taken, or undefined when all are used. */
export function nextCueKey(cues: Pick<TabCuePoint, 'key'>[]): string | undefined {
  return CUE_KEYS.find((key) => !cues.some((cue) => cue.key === key));
}

/** Editable form of a cue — the time is kept as typed until save. */
export interface CueDraft {
  id:    string;
  key:   string;
  label: string;
  time:  string;
}

export function cueToDraft(cue: TabCuePoint): CueDraft {
  return { id: cue.id, key: cue.key, label: cue.label ?? '', time: formatTimestamp(cue.startSec) };
}

export interface PlayAlongInput {
  youtubeUrl:    string;
  hasValidVideo: boolean;
  drafts:        CueDraft[];
}

export interface PlayAlongResult {
  cues:   TabCuePoint[];
  errors: string[];
}

export function parsePlayAlong({ youtubeUrl, hasValidVideo, drafts }: PlayAlongInput): PlayAlongResult {
  const errors: string[] = [];
  const hasLink = youtubeUrl.trim() !== '';

  if (hasLink && !hasValidVideo) errors.push('That YouTube link is not recognized.');
  if (!hasLink && drafts.length > 0) errors.push('Add a YouTube link to use cue keys.');

  const cues: TabCuePoint[] = [];
  const seenKeys = new Set<string>();

  for (const draft of drafts) {
    if (!isCueKey(draft.key)) {
      errors.push(`Cue key must be 1–9 (got "${draft.key}").`);
      continue;
    }
    if (seenKeys.has(draft.key)) errors.push(`Key ${draft.key} is used by more than one cue.`);
    seenKeys.add(draft.key);

    const startSec = parseTimestamp(draft.time);
    if (startSec === null) {
      errors.push(`Cue ${draft.key}: enter a time like 1:10.`);
      continue;
    }

    const label = draft.label.trim();
    cues.push({ id: draft.id, key: draft.key, startSec, ...(label ? { label } : {}) });
  }

  return { cues, errors: [...new Set(errors)] };
}
