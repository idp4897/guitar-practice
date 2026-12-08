import type { Tuning } from '@/domain/music/tuning';
import type { CursorMove, TabCursor, TabMeasure } from './types';

// ─── Limits ───────────────────────────────────────────────────────────────────

export const STRING_COUNT      = 6;
export const DEFAULT_SLOTS     = 8;
export const SLOT_OPTIONS      = [4, 8, 12, 16] as const;
export const MAX_MEASURES      = 128;
export const MAX_CELL_LENGTH   = 8;
export const MEASURES_PER_LINE = 4;

// ─── Cells ────────────────────────────────────────────────────────────────────
//
// A cell holds a fret number plus common technique marks:
//   h hammer-on · p pull-off · / \ slides · b bend · r release · ~ vibrato
//   x muted · ( ) ghost note

const CELL_CHAR = /^[0-9xhpbr~/\\()]$/;

export function isCellChar(char: string): boolean {
  return CELL_CHAR.test(char.toLowerCase());
}

export function normalizeCell(raw: string): string {
  return [...raw.toLowerCase()]
    .filter(isCellChar)
    .join('')
    .slice(0, MAX_CELL_LENGTH);
}

/** Text entry: the first keystroke on a freshly selected cell replaces it, later ones append. */
export function typeIntoCell(current: string, char: string, replace: boolean): string {
  if (!isCellChar(char)) return current;
  return normalizeCell(replace ? char : current + char);
}

// ─── Measures ─────────────────────────────────────────────────────────────────

export function createMeasure(id: string, slotCount: number = DEFAULT_SLOTS): TabMeasure {
  return {
    id,
    slots: Array.from({ length: slotCount }, () => Array<string>(STRING_COUNT).fill('')),
  };
}

export function isSlotEmpty(slot: string[]): boolean {
  return slot.every((cell) => cell === '');
}

export function isMeasureEmpty(measure: TabMeasure): boolean {
  return measure.slots.every(isSlotEmpty);
}

/** True when shrinking `measure` to `slotCount` would discard written notes. */
export function wouldDropNotes(measure: TabMeasure, slotCount: number): boolean {
  return measure.slots.slice(slotCount).some((slot) => !isSlotEmpty(slot));
}

/** Pads with empty slots or truncates from the end. */
export function resizeMeasure(measure: TabMeasure, slotCount: number): TabMeasure {
  const kept  = measure.slots.slice(0, slotCount);
  const extra = createMeasure('', slotCount - kept.length).slots;
  return { ...measure, slots: [...kept, ...extra] };
}

export function setCell(measures: TabMeasure[], at: TabCursor, value: string): TabMeasure[] {
  return measures.map((measure, m) => {
    if (m !== at.measure) return measure;
    return {
      ...measure,
      slots: measure.slots.map((slot, s) => {
        if (s !== at.slot) return slot;
        return slot.map((cell, str) => (str === at.string ? normalizeCell(value) : cell));
      }),
    };
  });
}

export function getCell(measures: TabMeasure[], at: TabCursor): string {
  return measures[at.measure]?.slots[at.slot]?.[at.string] ?? '';
}

// ─── Cursor ───────────────────────────────────────────────────────────────────
//
// Left/right walk slots and wrap across bar lines; up/down move toward the high
// and low strings respectively (high e is drawn on top). Movement stops at the
// edges instead of wrapping around the whole sheet.

export function moveCursor(cursor: TabCursor, move: CursorMove, measures: TabMeasure[]): TabCursor {
  if (measures.length === 0) return cursor;

  if (move === 'up')   return { ...cursor, string: Math.min(cursor.string + 1, STRING_COUNT - 1) };
  if (move === 'down') return { ...cursor, string: Math.max(cursor.string - 1, 0) };

  if (move === 'right') {
    const slotCount = measures[cursor.measure].slots.length;
    if (cursor.slot < slotCount - 1) return { ...cursor, slot: cursor.slot + 1 };
    if (cursor.measure < measures.length - 1) return { ...cursor, measure: cursor.measure + 1, slot: 0 };
    return cursor;
  }

  if (cursor.slot > 0) return { ...cursor, slot: cursor.slot - 1 };
  if (cursor.measure > 0) {
    const previous = measures[cursor.measure - 1];
    return { ...cursor, measure: cursor.measure - 1, slot: previous.slots.length - 1 };
  }
  return cursor;
}

/** Keeps a cursor inside the sheet after measures are removed or resized. */
export function clampCursor(cursor: TabCursor, measures: TabMeasure[]): TabCursor {
  if (measures.length === 0) return { measure: 0, slot: 0, string: cursor.string };
  const measure = Math.min(cursor.measure, measures.length - 1);
  const slot    = Math.min(cursor.slot, measures[measure].slots.length - 1);
  return { measure, slot, string: cursor.string };
}

// ─── Rendering ────────────────────────────────────────────────────────────────

/**
 * String names, high string first, padded to equal width. The high string is
 * lower-cased when it shares a name with the low one (E … e), per tab convention.
 */
export function stringLabels(tuning: Tuning): string[] {
  const names = [...tuning.strings].reverse();
  const low   = tuning.strings[0];
  const high  = names[0];
  if (high === low) names[0] = high.charAt(0).toLowerCase() + high.slice(1);
  const width = Math.max(...names.map((n) => n.length));
  return names.map((n) => n.padEnd(width, ' '));
}

function renderMeasureRow(measure: TabMeasure, stringIndex: number): string {
  const cells = measure.slots.map((slot) => {
    const width = Math.max(1, ...slot.map((cell) => cell.length));
    return slot[stringIndex].padEnd(width, '-');
  });
  return `-${cells.join('-')}-`;
}

/** Plain-text tab: one 6-line system per `perLine` measures, systems separated by a blank line. */
export function renderTab(
  measures: TabMeasure[],
  tuning: Tuning,
  perLine: number = MEASURES_PER_LINE,
): string {
  if (measures.length === 0) return '';

  const labels = stringLabels(tuning);
  const systems: string[] = [];

  for (let start = 0; start < measures.length; start += perLine) {
    const group = measures.slice(start, start + perLine);
    const lines = labels.map((label, row) => {
      const stringIndex = STRING_COUNT - 1 - row;
      const bars = group.map((measure) => renderMeasureRow(measure, stringIndex));
      return `${label}|${bars.join('|')}|`;
    });
    systems.push(lines.join('\n'));
  }

  return systems.join('\n\n');
}

export interface TabTextInput {
  title:    string;
  artist?:  string;
  tuning:   Tuning;
  measures: TabMeasure[];
}

/** Copy/export text: header lines followed by the rendered tab. */
export function formatTabText({ title, artist, tuning, measures }: TabTextInput): string {
  const heading = [title.trim(), artist?.trim()].filter(Boolean).join(' — ');
  const header  = [
    heading,
    `Tuning: ${tuning.name} (${tuning.strings.join(' ')})`,
  ].filter(Boolean);
  return `${header.join('\n')}\n\n${renderTab(measures, tuning)}\n`;
}

// ─── Validation ───────────────────────────────────────────────────────────────

export function validateTab(title: string, measures: TabMeasure[]): string[] {
  const errors: string[] = [];
  if (!title.trim()) errors.push('Give the tab a title.');
  if (measures.length === 0) errors.push('Add at least one measure.');
  if (measures.length > MAX_MEASURES) errors.push(`A tab can have at most ${MAX_MEASURES} measures.`);
  return errors;
}
