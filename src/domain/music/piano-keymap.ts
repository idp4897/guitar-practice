import { PIANO_OCTAVES } from './piano';

/**
 * Computer-keyboard bindings for the on-screen piano, keyed by semitone offset
 * from the keyboard's lowest key, so they follow octave shifts.
 * Values are `KeyboardEvent.code` — the physical key — so they keep working
 * when the OS layout is switched (e.g. to Thai).
 */
export type PianoKeymap = Readonly<Record<number, string>>;

export const KEYMAP_SIZE = PIANO_OCTAVES * 12 + 1;

// Tracker layout: bottom letter row is the lower octave (S D G H J as black keys),
// top letter row the upper octave (number row as black keys).
const DEFAULT_CODES = [
  'KeyZ', 'KeyS', 'KeyX', 'KeyD', 'KeyC', 'KeyV', 'KeyG', 'KeyB', 'KeyH', 'KeyN', 'KeyJ', 'KeyM',
  'KeyQ', 'Digit2', 'KeyW', 'Digit3', 'KeyE', 'KeyR', 'Digit5', 'KeyT', 'Digit6', 'KeyY', 'Digit7', 'KeyU',
  'KeyI',
];

export const DEFAULT_KEYMAP: PianoKeymap = Object.fromEntries(
  DEFAULT_CODES.map((code, offset) => [offset, code]),
);

/** Keys that drive the binding editor, or that the browser and OS keep for themselves. */
const RESERVED = new Set(['Escape', 'Backspace', 'Delete', 'Tab', 'Enter', 'NumpadEnter', 'CapsLock']);
const MODIFIER = /^(Shift|Control|Alt|Meta|OS|Fn)/;

export function isBindable(code: string): boolean {
  return code !== '' && !RESERVED.has(code) && !MODIFIER.test(code);
}

const SYMBOLS: Record<string, string> = {
  Backquote: '`', Minus: '-', Equal: '=', BracketLeft: '[', BracketRight: ']',
  Backslash: '\\', Semicolon: ';', Quote: "'", Comma: ',', Period: '.', Slash: '/',
  Space: 'Space', ArrowLeft: '←', ArrowRight: '→', ArrowUp: '↑', ArrowDown: '↓',
};

/** Short label for a key code: "KeyA" → "A", "Digit2" → "2", "Comma" → ",". */
export function codeLabel(code: string): string {
  if (code.startsWith('Key'))    return code.slice(3);
  if (code.startsWith('Digit'))  return code.slice(5);
  if (code.startsWith('Numpad')) return `N${code.slice(6)}`;
  return SYMBOLS[code] ?? code;
}

export function offsetForCode(keymap: PianoKeymap, code: string): number | undefined {
  const hit = Object.entries(keymap).find(([, c]) => c === code);
  return hit ? Number(hit[0]) : undefined;
}

/** Binds `code` to `offset`, taking it off any other key so one key never plays two notes. */
export function bindKey(keymap: PianoKeymap, offset: number, code: string): PianoKeymap {
  if (!isBindable(code) || offset < 0 || offset >= KEYMAP_SIZE) return keymap;
  const next = Object.fromEntries(Object.entries(keymap).filter(([, c]) => c !== code));
  return { ...next, [offset]: code };
}

export function unbindKey(keymap: PianoKeymap, offset: number): PianoKeymap {
  return Object.fromEntries(Object.entries(keymap).filter(([o]) => Number(o) !== offset));
}

/** Reads a stored keymap, dropping anything malformed. Falls back to the default. */
export function parseKeymap(raw: unknown): PianoKeymap {
  if (raw == null || typeof raw !== 'object' || Array.isArray(raw)) return DEFAULT_KEYMAP;
  return Object.entries(raw as Record<string, unknown>).reduce<PianoKeymap>((map, [o, code]) => {
    const offset = Number(o);
    if (!Number.isInteger(offset) || typeof code !== 'string') return map;
    return bindKey(map, offset, code);
  }, {});
}
