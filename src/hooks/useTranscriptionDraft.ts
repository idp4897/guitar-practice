'use client';

import { useState, useTransition } from 'react';
import {
  createTranscriptionAction,
  deleteTranscriptionAction,
  updateTranscriptionAction,
} from '@/application/transcriptions/transcription.actions';
import type { FretPosition } from '@/domain/music/fretboard';
import { appendBreak } from '@/domain/transcription/transcription';
import type { Transcription, TranscriptionEntry } from '@/domain/transcription/types';

export interface TranscriptionDraft {
  id:       string | null;
  title:    string;
  artist:   string;
  memo:     string;
  entries:  TranscriptionEntry[];
}

const EMPTY: TranscriptionDraft = { id: null, title: '', artist: '', memo: '', entries: [] };

function fromSaved(t: Transcription): TranscriptionDraft {
  return { id: t.id, title: t.title, artist: t.artist ?? '', memo: t.memo ?? '', entries: t.entries };
}

export function useTranscriptionDraft() {
  const [draft,     setDraft]     = useState<TranscriptionDraft>(EMPTY);
  const [dirty,     setDirty]     = useState(false);
  const [error,     setError]     = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const edit = (patch: Partial<TranscriptionDraft>) => {
    setDraft((d) => ({ ...d, ...patch }));
    setDirty(true);
  };

  const editEntries = (fn: (entries: TranscriptionEntry[]) => TranscriptionEntry[]) => {
    setDraft((d) => ({ ...d, entries: fn(d.entries) }));
    setDirty(true);
  };

  const confirmDiscard = () =>
    !dirty || window.confirm('Discard unsaved changes to this transcription?');

  const load = (t: Transcription | null) => {
    if (!confirmDiscard()) return false;
    setDraft(t ? fromSaved(t) : EMPTY);
    setDirty(false);
    setError(null);
    return true;
  };

  const addNote = (midi: number, position?: FretPosition) =>
    editEntries((e) => [...e, { id: crypto.randomUUID(), kind: 'note', midi, position }]);

  const addBreak = () => editEntries((e) => appendBreak(e, crypto.randomUUID()));
  const removeAt = (index: number) => editEntries((e) => e.filter((_, i) => i !== index));
  const undo     = () => editEntries((e) => e.slice(0, -1));
  const clear    = () => editEntries(() => []);

  const save = (tuningId: string) => {
    const { title, artist, memo, entries } = draft;
    const input = { title, artist, memo, entries, tuningId };
    startTransition(async () => {
      try {
        if (draft.id) await updateTranscriptionAction(draft.id, input);
        else {
          const id = await createTranscriptionAction(input);
          setDraft((d) => ({ ...d, id }));
        }
        setDirty(false);
        setError(null);
      } catch {
        setError('Could not save. Try again.');
      }
    });
  };

  const remove = () => {
    const id = draft.id;
    if (!id || !window.confirm(`Delete “${draft.title || 'Untitled'}”?`)) return;
    startTransition(async () => {
      try {
        await deleteTranscriptionAction(id);
        setDraft(EMPTY);
        setDirty(false);
        setError(null);
      } catch {
        setError('Could not delete. Try again.');
      }
    });
  };

  return {
    draft, dirty, error, isPending,
    edit, load, addNote, addBreak, removeAt, undo, clear, save, remove,
  };
}

export type UseTranscriptionDraftReturn = ReturnType<typeof useTranscriptionDraft>;
