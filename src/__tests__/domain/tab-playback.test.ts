import { describe, expect, it } from 'vitest';
import {
  CUE_KEYS,
  RATE_MAX,
  RATE_MIN,
  cueToDraft,
  findCue,
  formatRate,
  formatTimestamp,
  nextCueKey,
  parsePlayAlong,
  parseRate,
  parseTimestamp,
  stepRate,
  type CueDraft,
} from '@/domain/tab/playback';
import type { TabCuePoint } from '@/domain/tab/types';

function draft(overrides: Partial<CueDraft> = {}): CueDraft {
  return { id: 'c1', key: '1', label: 'Solo', time: '1:10', ...overrides };
}

const LINK = 'https://youtube.com/watch?v=abcdefghijk';

// ─── Rate ─────────────────────────────────────────────────────────────────────

describe('parseRate', () => {
  it.each([
    ['0.65', 0.65],
    ['.8',   0.8],
    ['1',    1],
    ['0.5',  0.5],
    [' 0.75 ', 0.75],
  ])('parses %s', (input, expected) => {
    expect(parseRate(input)).toBe(expected);
  });

  it('rounds to two decimals', () => {
    expect(parseRate('0.666')).toBe(0.67);
  });

  it(`clamps to ${RATE_MIN}–${RATE_MAX}`, () => {
    expect(parseRate('0.3')).toBe(RATE_MIN);
    expect(parseRate('1.5')).toBe(RATE_MAX);
  });

  it.each(['', 'abc', '0.6x', '-0.7', '1..2'])('rejects %j', (input) => {
    expect(parseRate(input)).toBeNull();
  });
});

describe('stepRate', () => {
  it('steps without float drift', () => {
    expect(stepRate(0.7, 0.05)).toBe(0.75);
    expect(stepRate(0.6, -0.05)).toBe(0.55);
  });

  it('stops at the range limits', () => {
    expect(stepRate(1, 0.05)).toBe(1);
    expect(stepRate(0.5, -0.05)).toBe(0.5);
  });
});

describe('formatRate', () => {
  it('always shows two decimals', () => {
    expect(formatRate(1)).toBe('1.00');
    expect(formatRate(0.5)).toBe('0.50');
    expect(formatRate(0.65)).toBe('0.65');
  });
});

// ─── Timestamps ───────────────────────────────────────────────────────────────

describe('parseTimestamp', () => {
  it.each([
    ['1:10',    70],
    ['01:10',   70],
    ['0:05',    5],
    ['70',      70],
    ['1:02:30', 3750],
    [' 2:00 ',  120],
  ])('parses %s as %i seconds', (input, expected) => {
    expect(parseTimestamp(input)).toBe(expected);
  });

  it.each(['', '1:', ':10', '1:60', '1:2:3:4', 'a:10', '1.5', '1:10s'])('rejects %j', (input) => {
    expect(parseTimestamp(input)).toBeNull();
  });
});

describe('formatTimestamp', () => {
  it('formats as m:ss, or h:mm:ss past an hour', () => {
    expect(formatTimestamp(70)).toBe('1:10');
    expect(formatTimestamp(5.9)).toBe('0:05');
    expect(formatTimestamp(3750)).toBe('1:02:30');
  });

  it('round-trips through parseTimestamp', () => {
    for (const sec of [0, 59, 70, 599, 3600, 3750]) {
      expect(parseTimestamp(formatTimestamp(sec))).toBe(sec);
    }
  });
});

// ─── Cue points ───────────────────────────────────────────────────────────────

describe('findCue / nextCueKey', () => {
  const cues: TabCuePoint[] = [
    { id: 'a', key: '1', startSec: 70 },
    { id: 'b', key: '3', startSec: 120 },
  ];

  it('finds a cue by its key', () => {
    expect(findCue(cues, '1')?.startSec).toBe(70);
    expect(findCue(cues, '2')).toBeUndefined();
  });

  it('suggests the lowest unused key', () => {
    expect(nextCueKey([])).toBe('1');
    expect(nextCueKey(cues)).toBe('2');
  });

  it('returns undefined when all keys are taken', () => {
    expect(nextCueKey(CUE_KEYS.map((key) => ({ key })))).toBeUndefined();
  });
});

describe('cueToDraft', () => {
  it('formats the time and defaults a missing label', () => {
    expect(cueToDraft({ id: 'a', key: '2', startSec: 70 })).toEqual({
      id: 'a', key: '2', label: '', time: '1:10',
    });
  });
});

describe('parsePlayAlong', () => {
  it('turns drafts into cue points', () => {
    const { cues, errors } = parsePlayAlong({
      youtubeUrl: LINK, hasValidVideo: true, drafts: [draft({ label: '  Solo  ' })],
    });
    expect(errors).toEqual([]);
    expect(cues).toEqual([{ id: 'c1', key: '1', label: 'Solo', startSec: 70 }]);
  });

  it('omits a blank label', () => {
    const { cues } = parsePlayAlong({ youtubeUrl: LINK, hasValidVideo: true, drafts: [draft({ label: ' ' })] });
    expect(cues[0]).not.toHaveProperty('label');
  });

  it('allows no link and no cues', () => {
    expect(parsePlayAlong({ youtubeUrl: '', hasValidVideo: false, drafts: [] }).errors).toEqual([]);
  });

  it('rejects an unrecognized link', () => {
    const { errors } = parsePlayAlong({ youtubeUrl: 'not a link', hasValidVideo: false, drafts: [] });
    expect(errors).toEqual(['That YouTube link is not recognized.']);
  });

  it('requires a link when cues exist', () => {
    const { errors } = parsePlayAlong({ youtubeUrl: ' ', hasValidVideo: false, drafts: [draft()] });
    expect(errors).toContain('Add a YouTube link to use cue keys.');
  });

  it('reports a bad time', () => {
    const { cues, errors } = parsePlayAlong({
      youtubeUrl: LINK, hasValidVideo: true, drafts: [draft({ time: '1:75' })],
    });
    expect(cues).toEqual([]);
    expect(errors).toEqual(['Cue 1: enter a time like 1:10.']);
  });

  it('reports a duplicated key once', () => {
    const { errors } = parsePlayAlong({
      youtubeUrl: LINK,
      hasValidVideo: true,
      drafts: [draft({ id: 'a' }), draft({ id: 'b' }), draft({ id: 'c' })],
    });
    expect(errors).toEqual(['Key 1 is used by more than one cue.']);
  });

  it('rejects keys outside 1–9', () => {
    const { errors } = parsePlayAlong({ youtubeUrl: LINK, hasValidVideo: true, drafts: [draft({ key: '0' })] });
    expect(errors).toEqual(['Cue key must be 1–9 (got "0").']);
  });
});
