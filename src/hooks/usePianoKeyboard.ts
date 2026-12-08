'use client';

import { useCallback, useEffect, useEffectEvent, useRef, useState } from 'react';
import { DEFAULT_KEYMAP, offsetForCode, parseKeymap } from '@/domain/music/piano-keymap';
import type { PianoKeymap } from '@/domain/music/piano-keymap';

const STORAGE_KEY = 'piano-keymap';

/** Key bindings are per device, so they live in localStorage rather than the database. */
export function usePianoKeymap() {
  const [keymap, setKeymapState] = useState<PianoKeymap>(DEFAULT_KEYMAP);

  useEffect(() => {
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (stored) setKeymapState(parseKeymap(JSON.parse(stored)));
    } catch { /* storage blocked or corrupt — keep the default */ }
  }, []);

  const setKeymap = useCallback((next: PianoKeymap) => {
    setKeymapState(next);
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(next)); } catch { /* not persisted */ }
  }, []);

  return { keymap, setKeymap };
}

/** Typing into a field must never play notes. */
export function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return target.isContentEditable || target.tagName === 'INPUT' || target.tagName === 'TEXTAREA';
}

interface UsePianoKeyboardOptions {
  keymap:    PianoKeymap;
  startMidi: number;
  enabled:   boolean;
  onNoteOn:  (midi: number) => void;
  onNoteOff: (midi: number) => void;
}

/** Plays the piano from the computer keyboard. Returns the pitches currently held down. */
export function usePianoKeyboard({
  keymap, startMidi, enabled, onNoteOn, onNoteOff,
}: UsePianoKeyboardOptions): ReadonlySet<number> {
  // code → the pitch it started, so key-up releases the right note after an octave shift
  const heldRef = useRef(new Map<string, number>());
  const [pressed, setPressed] = useState<ReadonlySet<number>>(new Set());

  const sync = () => setPressed(new Set(heldRef.current.values()));

  const releaseAll = useEffectEvent(() => {
    if (heldRef.current.size === 0) return;
    heldRef.current.forEach((midi) => onNoteOff(midi));
    heldRef.current.clear();
    sync();
  });

  const onKeyDown = useEffectEvent((e: KeyboardEvent) => {
    if (!enabled || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    if (isTypingTarget(e.target)) return;
    const offset = offsetForCode(keymap, e.code);
    if (offset == null) return;
    e.preventDefault();
    if (heldRef.current.has(e.code)) return;
    const midi = startMidi + offset;
    heldRef.current.set(e.code, midi);
    onNoteOn(midi);
    sync();
  });

  const onKeyUp = useEffectEvent((e: KeyboardEvent) => {
    const midi = heldRef.current.get(e.code);
    if (midi == null) return;
    heldRef.current.delete(e.code);
    onNoteOff(midi);
    sync();
  });

  useEffect(() => {
    const blur = () => releaseAll();
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', blur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', blur);
    };
  }, []);

  useEffect(() => {
    if (!enabled) releaseAll();
  }, [enabled]);

  return pressed;
}
