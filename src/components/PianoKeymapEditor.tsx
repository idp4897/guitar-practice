'use client';

import { useEffect, useEffectEvent, useState } from 'react';
import type { Accidental } from '@/domain/music/fretboard';
import { pitchName } from '@/domain/music/piano';
import {
  DEFAULT_KEYMAP,
  KEYMAP_SIZE,
  bindKey,
  codeLabel,
  isBindable,
  offsetForCode,
  unbindKey,
} from '@/domain/music/piano-keymap';
import type { PianoKeymap } from '@/domain/music/piano-keymap';

export interface PianoKeymapEditorProps {
  keymap:     PianoKeymap;
  onChange:   (keymap: PianoKeymap) => void;
  /** Piano key being bound, as an offset from the lowest key. */
  selected:   number | null;
  onSelect:   (offset: number | null) => void;
  startMidi:  number;
  accidental: Accidental;
  onDone:     () => void;
}

export function PianoKeymapEditor({
  keymap, onChange, selected, onSelect, startMidi, accidental, onDone,
}: PianoKeymapEditorProps) {
  const [notice, setNotice] = useState<string | null>(null);
  const name = (offset: number) => pitchName(startMidi + offset, accidental);

  const onKeyDown = useEffectEvent((e: KeyboardEvent) => {
    if (selected == null || e.ctrlKey || e.metaKey || e.altKey) return;
    if (/^(Shift|Control|Alt|Meta|OS|Fn)/.test(e.code)) return;
    e.preventDefault();
    e.stopPropagation();

    if (e.code === 'Escape') return onSelect(null);
    if (e.code === 'Backspace' || e.code === 'Delete') {
      onChange(unbindKey(keymap, selected));
      setNotice(`Removed the key for ${name(selected)}.`);
      return;
    }
    if (!isBindable(e.code)) {
      setNotice(`${codeLabel(e.code)} can’t be used — pick another key.`);
      return;
    }

    const previous = offsetForCode(keymap, e.code);
    onChange(bindKey(keymap, selected, e.code));
    setNotice(previous != null && previous !== selected
      ? `${codeLabel(e.code)} moved from ${name(previous)} to ${name(selected)}.`
      : null);
    onSelect(selected + 1 < KEYMAP_SIZE ? selected + 1 : null);
  });

  useEffect(() => {
    window.addEventListener('keydown', onKeyDown, { capture: true });
    return () => window.removeEventListener('keydown', onKeyDown, { capture: true });
  }, []);

  const current = selected == null ? undefined : keymap[selected];

  return (
    <div className="rounded-xl border border-amber-500/40 bg-amber-500/5 p-3 space-y-2">
      <p className="text-sm text-zinc-200">
        {selected == null ? (
          'Click a piano key below, then press the computer key you want for it.'
        ) : (
          <>
            Press a key for <span className="font-semibold text-amber-400">{name(selected)}</span>
            {current && <> (now <kbd className="font-mono">{codeLabel(current)}</kbd>)</>}
            <span className="text-zinc-500"> · Esc to stop · Backspace to remove</span>
          </>
        )}
      </p>
      {notice && <p className="text-xs text-zinc-400">{notice}</p>}
      <div className="flex flex-wrap items-center gap-2">
        <EditorButton
          label="Reset to default"
          onClick={() => { onChange(DEFAULT_KEYMAP); setNotice('Restored the default layout.'); }}
        />
        <EditorButton
          label="Clear all"
          onClick={() => { onChange({}); setNotice('Removed every key.'); }}
        />
        <div className="flex-1" />
        <button
          type="button"
          onClick={onDone}
          className="px-4 py-1.5 rounded-lg bg-amber-500 text-zinc-950 text-xs font-semibold
            hover:bg-amber-400 transition-colors"
        >
          Done
        </button>
      </div>
    </div>
  );
}

function EditorButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="px-3 py-1.5 rounded-lg text-xs font-medium transition-colors
        border border-zinc-700 text-zinc-300 hover:text-zinc-100 hover:bg-zinc-800"
    >
      {label}
    </button>
  );
}
