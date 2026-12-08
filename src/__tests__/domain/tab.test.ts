import { describe, expect, it } from 'vitest';
import { getTuning } from '@/domain/music/tuning';
import {
  DEFAULT_SLOTS,
  MAX_CELL_LENGTH,
  MAX_MEASURES,
  STRING_COUNT,
  clampCursor,
  createMeasure,
  formatTabText,
  getCell,
  isCellChar,
  isMeasureEmpty,
  moveCursor,
  normalizeCell,
  renderTab,
  resizeMeasure,
  setCell,
  stringLabels,
  typeIntoCell,
  validateTab,
  wouldDropNotes,
} from '@/domain/tab/tab';
import type { TabCursor, TabMeasure } from '@/domain/tab/types';

const STANDARD = getTuning('standard');
const HIGH_E   = 5;
const LOW_E    = 0;

function at(measure: number, slot: number, string: number): TabCursor {
  return { measure, slot, string };
}

function sheet(...slotCounts: number[]): TabMeasure[] {
  return slotCounts.map((count, i) => createMeasure(`m${i + 1}`, count));
}

// ─── Cells ────────────────────────────────────────────────────────────────────

describe('isCellChar', () => {
  it.each(['0', '9', 'h', 'p', '/', '\\', 'b', 'r', '~', 'x', '(', ')', 'H', 'X'])(
    'accepts %s', (char) => expect(isCellChar(char)).toBe(true),
  );

  it.each(['a', '-', '|', ' ', 'e', '.'])(
    'rejects %s', (char) => expect(isCellChar(char)).toBe(false),
  );
});

describe('normalizeCell', () => {
  it('lowercases and strips characters that are not tab notation', () => {
    expect(normalizeCell(' 5H7 ')).toBe('5h7');
    expect(normalizeCell('1-2|3')).toBe('123');
  });

  it('keeps two-fret slides and hammer-ons between high frets', () => {
    expect(normalizeCell('12/14')).toBe('12/14');
    expect(normalizeCell('12b14r12')).toBe('12b14r12');
  });

  it(`caps length at ${MAX_CELL_LENGTH}`, () => {
    expect(normalizeCell('12b14r12~')).toBe('12b14r12');
  });
});

describe('typeIntoCell', () => {
  it('replaces the cell on the first keystroke', () => {
    expect(typeIntoCell('3', '5', true)).toBe('5');
  });

  it('appends on later keystrokes so multi-digit frets work', () => {
    expect(typeIntoCell('1', '2', false)).toBe('12');
    expect(typeIntoCell('5', 'h', false)).toBe('5h');
  });

  it('builds 12/14 one keystroke at a time', () => {
    const typed = [...'12/14'].reduce((cell, char, i) => typeIntoCell(cell, char, i === 0), '');
    expect(typed).toBe('12/14');
  });

  it('ignores invalid characters', () => {
    expect(typeIntoCell('3', 'q', true)).toBe('3');
  });
});

// ─── Measures ─────────────────────────────────────────────────────────────────

describe('createMeasure', () => {
  it(`defaults to ${DEFAULT_SLOTS} empty slots of ${STRING_COUNT} strings`, () => {
    const measure = createMeasure('m');
    expect(measure.slots).toHaveLength(DEFAULT_SLOTS);
    expect(measure.slots.every((slot) => slot.length === STRING_COUNT)).toBe(true);
    expect(isMeasureEmpty(measure)).toBe(true);
  });

  it('gives each slot its own array', () => {
    const [measure] = setCell(sheet(4), at(0, 0, LOW_E), '3');
    expect(measure.slots[1][LOW_E]).toBe('');
  });
});

describe('setCell / getCell', () => {
  it('writes one cell without mutating the input', () => {
    const before = sheet(4, 4);
    const after  = setCell(before, at(1, 2, HIGH_E), '7');
    expect(getCell(after, at(1, 2, HIGH_E))).toBe('7');
    expect(getCell(before, at(1, 2, HIGH_E))).toBe('');
    expect(after[0]).toBe(before[0]);
  });

  it('normalizes the written value', () => {
    expect(getCell(setCell(sheet(4), at(0, 0, 0), 'X'), at(0, 0, 0))).toBe('x');
  });

  it('returns empty string for an out-of-range cursor', () => {
    expect(getCell(sheet(4), at(3, 0, 0))).toBe('');
  });
});

describe('resizeMeasure / wouldDropNotes', () => {
  it('pads with empty slots', () => {
    const grown = resizeMeasure(createMeasure('m', 4), 8);
    expect(grown.slots).toHaveLength(8);
    expect(grown.id).toBe('m');
  });

  it('truncates from the end and keeps earlier notes', () => {
    const [measure] = setCell(sheet(8), at(0, 1, LOW_E), '3');
    const shrunk = resizeMeasure(measure, 4);
    expect(shrunk.slots).toHaveLength(4);
    expect(shrunk.slots[1][LOW_E]).toBe('3');
  });

  it('reports only notes past the new length', () => {
    const [measure] = setCell(sheet(8), at(0, 6, LOW_E), '3');
    expect(wouldDropNotes(measure, 4)).toBe(true);
    expect(wouldDropNotes(measure, 8)).toBe(false);
    expect(wouldDropNotes(createMeasure('m', 8), 4)).toBe(false);
  });
});

// ─── Cursor ───────────────────────────────────────────────────────────────────

describe('moveCursor', () => {
  const measures = sheet(4, 8);

  it('moves right within a measure, then wraps across the bar line', () => {
    expect(moveCursor(at(0, 1, 0), 'right', measures)).toEqual(at(0, 2, 0));
    expect(moveCursor(at(0, 3, 0), 'right', measures)).toEqual(at(1, 0, 0));
  });

  it('wraps left onto the last slot of the previous measure', () => {
    expect(moveCursor(at(1, 0, 2), 'left', measures)).toEqual(at(0, 3, 2));
  });

  it('stops at the start and end of the sheet', () => {
    expect(moveCursor(at(0, 0, 0), 'left', measures)).toEqual(at(0, 0, 0));
    expect(moveCursor(at(1, 7, 0), 'right', measures)).toEqual(at(1, 7, 0));
  });

  it('moves up toward the high string and clamps at both ends', () => {
    expect(moveCursor(at(0, 0, LOW_E), 'up', measures)).toEqual(at(0, 0, 1));
    expect(moveCursor(at(0, 0, HIGH_E), 'up', measures)).toEqual(at(0, 0, HIGH_E));
    expect(moveCursor(at(0, 0, LOW_E), 'down', measures)).toEqual(at(0, 0, LOW_E));
  });
});

describe('clampCursor', () => {
  it('pulls the cursor back inside after a measure is removed', () => {
    expect(clampCursor(at(2, 7, 3), sheet(4, 4))).toEqual(at(1, 3, 3));
  });

  it('leaves a valid cursor unchanged', () => {
    expect(clampCursor(at(0, 2, 1), sheet(4))).toEqual(at(0, 2, 1));
  });
});

// ─── Rendering ────────────────────────────────────────────────────────────────

describe('stringLabels', () => {
  it('lists high string first and lower-cases the high e in standard', () => {
    expect(stringLabels(STANDARD)).toEqual(['e', 'B', 'G', 'D', 'A', 'E']);
  });

  it('keeps Drop D high E upper-case since the low string differs', () => {
    expect(stringLabels(getTuning('drop_d'))).toEqual(['E', 'B', 'G', 'D', 'A', 'D']);
  });

  it('pads flat names to equal width', () => {
    expect(stringLabels(getTuning('eb_standard'))).toEqual(['eb', 'Bb', 'Gb', 'Db', 'Ab', 'Eb']);
    expect(stringLabels(getTuning('drop_d')).every((l) => l.length === 1)).toBe(true);
  });
});

describe('renderTab', () => {
  it('renders an empty sheet as nothing', () => {
    expect(renderTab([], STANDARD)).toBe('');
  });

  it('renders frets with high e on top and bar lines between measures', () => {
    let measures = sheet(4, 4);
    measures = setCell(measures, at(0, 0, LOW_E), '0');
    measures = setCell(measures, at(0, 2, HIGH_E), '3');
    measures = setCell(measures, at(1, 1, 3), '5');

    expect(renderTab(measures, STANDARD)).toBe([
      'e|-----3---|---------|',
      'B|---------|---------|',
      'G|---------|---5-----|',
      'D|---------|---------|',
      'A|---------|---------|',
      'E|-0-------|---------|',
    ].join('\n'));
  });

  it('widens a slot to its longest cell so columns stay aligned', () => {
    let measures = sheet(2);
    measures = setCell(measures, at(0, 0, HIGH_E), '12');
    measures = setCell(measures, at(0, 0, 4), '5');

    const lines = renderTab(measures, STANDARD).split('\n');
    expect(lines[0]).toBe('e|-12---|');
    expect(lines[1]).toBe('B|-5----|');
    expect(new Set(lines.map((l) => l.length)).size).toBe(1);
  });

  it('starts a new system every N measures', () => {
    const systems = renderTab(sheet(1, 1, 1), STANDARD, 2).split('\n\n');
    expect(systems).toHaveLength(2);
    expect(systems[0].split('\n')[0]).toBe('e|---|---|');
    expect(systems[1].split('\n')[0]).toBe('e|---|');
  });
});

describe('formatTabText', () => {
  it('prefixes title, artist and tuning', () => {
    const text = formatTabText({ title: ' Riff ', artist: 'Band', tuning: STANDARD, measures: sheet(1) });
    expect(text.split('\n').slice(0, 3)).toEqual([
      'Riff — Band',
      'Tuning: Standard (E A D G B E)',
      '',
    ]);
  });

  it('omits a blank artist', () => {
    const text = formatTabText({ title: 'Riff', artist: '  ', tuning: STANDARD, measures: sheet(1) });
    expect(text.startsWith('Riff\n')).toBe(true);
  });
});

// ─── Validation ───────────────────────────────────────────────────────────────

describe('validateTab', () => {
  it('accepts a titled tab with measures', () => {
    expect(validateTab('Riff', sheet(8))).toEqual([]);
  });

  it('requires a title and at least one measure', () => {
    expect(validateTab('  ', [])).toHaveLength(2);
  });

  it(`rejects more than ${MAX_MEASURES} measures`, () => {
    const many = Array.from({ length: MAX_MEASURES + 1 }, (_, i) => createMeasure(`m${i}`, 1));
    expect(validateTab('Riff', many)).toHaveLength(1);
  });
});
