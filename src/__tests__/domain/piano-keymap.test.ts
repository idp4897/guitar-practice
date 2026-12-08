import { describe, expect, it } from 'vitest';
import {
  DEFAULT_KEYMAP,
  KEYMAP_SIZE,
  bindKey,
  codeLabel,
  isBindable,
  offsetForCode,
  parseKeymap,
  unbindKey,
} from '@/domain/music/piano-keymap';

describe('DEFAULT_KEYMAP', () => {
  it('binds every key of the two-octave piano to a distinct key', () => {
    const codes = Object.values(DEFAULT_KEYMAP);
    expect(Object.keys(DEFAULT_KEYMAP)).toHaveLength(KEYMAP_SIZE);
    expect(new Set(codes).size).toBe(codes.length);
  });

  it('uses the tracker layout', () => {
    expect(DEFAULT_KEYMAP[0]).toBe('KeyZ');  // C
    expect(DEFAULT_KEYMAP[1]).toBe('KeyS');  // C#
    expect(DEFAULT_KEYMAP[12]).toBe('KeyQ'); // C, one octave up
    expect(DEFAULT_KEYMAP[24]).toBe('KeyI'); // top C
  });
});

describe('codeLabel', () => {
  it('shortens key codes to what is printed on the key', () => {
    expect(codeLabel('KeyA')).toBe('A');
    expect(codeLabel('Digit2')).toBe('2');
    expect(codeLabel('Comma')).toBe(',');
    expect(codeLabel('Numpad4')).toBe('N4');
    expect(codeLabel('F5')).toBe('F5');
  });
});

describe('isBindable', () => {
  it('rejects editor keys and modifiers', () => {
    expect(isBindable('KeyA')).toBe(true);
    expect(isBindable('Space')).toBe(true);
    expect(isBindable('Escape')).toBe(false);
    expect(isBindable('Backspace')).toBe(false);
    expect(isBindable('Tab')).toBe(false);
    expect(isBindable('ShiftLeft')).toBe(false);
    expect(isBindable('MetaRight')).toBe(false);
    expect(isBindable('')).toBe(false);
  });
});

describe('bindKey', () => {
  it('assigns a key to a piano key', () => {
    const map = bindKey({}, 3, 'KeyA');
    expect(map).toEqual({ 3: 'KeyA' });
    expect(offsetForCode(map, 'KeyA')).toBe(3);
  });

  it('moves a key that was already bound elsewhere', () => {
    const map = bindKey({ 0: 'KeyA', 1: 'KeyB' }, 1, 'KeyA');
    expect(map).toEqual({ 1: 'KeyA' });
  });

  it('replaces the previous key of that piano key', () => {
    expect(bindKey({ 0: 'KeyA' }, 0, 'KeyQ')).toEqual({ 0: 'KeyQ' });
  });

  it('ignores reserved keys and out-of-range offsets', () => {
    const map = { 0: 'KeyA' };
    expect(bindKey(map, 1, 'Escape')).toBe(map);
    expect(bindKey(map, KEYMAP_SIZE, 'KeyB')).toBe(map);
    expect(bindKey(map, -1, 'KeyB')).toBe(map);
  });
});

describe('unbindKey', () => {
  it('removes one binding only', () => {
    expect(unbindKey({ 0: 'KeyA', 1: 'KeyB' }, 0)).toEqual({ 1: 'KeyB' });
  });
});

describe('offsetForCode', () => {
  it('is undefined for an unbound key', () => {
    expect(offsetForCode(DEFAULT_KEYMAP, 'KeyL')).toBeUndefined();
  });
});

describe('parseKeymap', () => {
  it('round-trips through JSON', () => {
    const map = bindKey(bindKey({}, 0, 'KeyA'), 4, 'KeyF');
    expect(parseKeymap(JSON.parse(JSON.stringify(map)))).toEqual(map);
  });

  it('keeps an empty map — the user cleared every key', () => {
    expect(parseKeymap({})).toEqual({});
  });

  it('falls back to the default for garbage', () => {
    expect(parseKeymap(null)).toBe(DEFAULT_KEYMAP);
    expect(parseKeymap('KeyA')).toBe(DEFAULT_KEYMAP);
    expect(parseKeymap([1, 2])).toBe(DEFAULT_KEYMAP);
  });

  it('drops malformed entries and duplicate keys', () => {
    expect(parseKeymap({ 0: 'KeyA', x: 'KeyB', 2: 42, 3: 'Escape', 99: 'KeyC', 5: 'KeyA' }))
      .toEqual({ 5: 'KeyA' });
  });
});
