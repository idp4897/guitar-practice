'use client';

import { useState } from 'react';
import type { Accidental } from '@/domain/music/fretboard';
import { noteName } from '@/domain/music/fretboard';
import { pianoKeys, pitchName } from '@/domain/music/piano';
import { codeLabel } from '@/domain/music/piano-keymap';
import type { PianoKeymap } from '@/domain/music/piano-keymap';
import { NOTE_COLORS } from './noteColors';

const WHITE_W = 38;
const WHITE_H = 150;
const BLACK_W = 24;
const BLACK_H = 92;

export interface PianoKeySelection {
  offset:   number | null;
  onSelect: (offset: number) => void;
}

export interface PianoKeyboardProps {
  startMidi:  number;
  accidental: Accidental;
  /** Last pitch played anywhere on the page — lit until something else plays. */
  activeMidi: number | null;
  /** Pitches held on the computer keyboard. */
  pressed?:   ReadonlySet<number>;
  /** Shows each key's computer-keyboard binding. */
  keymap?:    PianoKeymap;
  /** Binding editor: clicks pick a key instead of playing it. */
  selection?: PianoKeySelection;
  onNoteOn:   (midi: number) => void;
  onNoteOff:  (midi: number) => void;
}

export function PianoKeyboard({
  startMidi, accidental, activeMidi, pressed, keymap, selection, onNoteOn, onNoteOff,
}: PianoKeyboardProps) {
  const [held, setHeld] = useState<ReadonlySet<number>>(new Set());
  const keys       = pianoKeys(startMidi);
  const whiteCount = keys.filter((k) => !k.isBlack).length;

  const press = (midi: number) => {
    if (selection) return selection.onSelect(midi - startMidi);
    setHeld((prev) => new Set(prev).add(midi));
    onNoteOn(midi);
  };

  const lift = (midi: number) => {
    if (!held.has(midi)) return;
    setHeld((prev) => {
      const next = new Set(prev);
      next.delete(midi);
      return next;
    });
    onNoteOff(midi);
  };

  const lit = (midi: number) =>
    !selection && (held.has(midi) || (pressed?.has(midi) ?? false) || midi === activeMidi);

  return (
    <div className="overflow-x-auto">
      <div
        className="relative select-none touch-manipulation mx-auto"
        style={{ width: whiteCount * WHITE_W, height: WHITE_H }}
        role="group"
        aria-label="Piano keyboard"
      >
        {keys.map((k) => {
          const offset   = k.midi - startMidi;
          const chroma   = k.midi % 12;
          const on       = lit(k.midi);
          const picked   = selection?.offset === offset;
          const bound    = keymap?.[offset];
          const handlers = {
            onPointerDown:   (e: React.PointerEvent) => { e.preventDefault(); press(k.midi); },
            onPointerUp:     () => lift(k.midi),
            onPointerLeave:  () => lift(k.midi),
            onPointerCancel: () => lift(k.midi),
          };
          const binding = keymap && (
            <span
              className={[
                'absolute inset-x-0 text-center font-mono leading-none truncate px-0.5',
                k.isBlack ? 'top-1.5 text-[8px]' : 'top-2 text-[10px]',
                bound ? 'opacity-70' : 'opacity-25',
              ].join(' ')}
            >
              {bound ? codeLabel(bound) : '·'}
            </span>
          );

          if (k.isBlack) return (
            <button
              key={k.midi}
              type="button"
              aria-label={pitchName(k.midi, accidental)}
              aria-pressed={selection ? picked : undefined}
              {...handlers}
              className={[
                'absolute top-0 z-10 rounded-b-md flex items-end justify-center pb-1.5',
                'text-[9px] font-semibold border border-zinc-950 transition-colors',
                on ? `${NOTE_COLORS[chroma].bg} text-zinc-950` : 'bg-zinc-900 text-zinc-500 hover:bg-zinc-800',
                picked ? 'ring-2 ring-amber-400 ring-inset' : '',
              ].join(' ')}
              style={{
                left:   (k.whiteIndex + 1) * WHITE_W - BLACK_W / 2,
                width:  BLACK_W,
                height: BLACK_H,
              }}
            >
              {binding}
              {noteName(k.midi, accidental)}
            </button>
          );

          return (
            <button
              key={k.midi}
              type="button"
              aria-label={pitchName(k.midi, accidental)}
              aria-pressed={selection ? picked : undefined}
              {...handlers}
              className={[
                'absolute top-0 rounded-b-lg border border-zinc-400 flex items-end justify-center pb-2',
                'text-[10px] font-semibold transition-colors',
                on ? `${NOTE_COLORS[chroma].bg} text-zinc-950` : 'bg-zinc-100 text-zinc-500 hover:bg-white',
                picked ? 'ring-4 ring-amber-400 ring-inset' : '',
              ].join(' ')}
              style={{ left: k.whiteIndex * WHITE_W, width: WHITE_W, height: WHITE_H }}
            >
              {binding}
              {chroma === 0 ? pitchName(k.midi, accidental) : noteName(k.midi, accidental)}
            </button>
          );
        })}
      </div>
    </div>
  );
}
