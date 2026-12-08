'use client';

import Link from 'next/link';
import { useMemo, useRef, useState } from 'react';
import {
  ALL_CHROMAS,
  FRET_COUNT,
  NATURAL_CHROMAS,
  mapNotesToFretboard,
  midiAtFret,
  noteName,
  positionsOfMidi,
} from '@/domain/music/fretboard';
import type { Accidental, FretPosition } from '@/domain/music/fretboard';
import {
  PIANO_DEFAULT_START,
  PIANO_MAX_START,
  PIANO_MIN_START,
  pitchName,
  shiftOctave,
} from '@/domain/music/piano';
import { getTuning, TUNINGS } from '@/domain/music/tuning';
import type { Transcription } from '@/domain/transcription/types';
import { usePianoKeyboard, usePianoKeymap } from '@/hooks/usePianoKeyboard';
import { usePianoSynth } from '@/hooks/usePianoSynth';
import { useTranscriptionDraft } from '@/hooks/useTranscriptionDraft';
import { Fretboard } from './Fretboard';
import type { FretboardDot } from './Fretboard';
import { PianoKeyboard } from './PianoKeyboard';
import { PianoKeymapEditor } from './PianoKeymapEditor';
import { TranscriptionPanel } from './TranscriptionPanel';
import { NOTE_COLORS } from './noteColors';

const sameSet = (a: ReadonlySet<number>, b: readonly number[]) =>
  a.size === b.length && b.every((c) => a.has(c));

const positionKey = (p: FretPosition) => `${p.string}-${p.fret}`;

export interface FretboardNotesPageProps {
  transcriptions: Transcription[];
}

export function FretboardNotesPage({ transcriptions }: FretboardNotesPageProps) {
  const [tuningId,   setTuningId]   = useState('standard');
  const [accidental, setAccidental] = useState<Accidental>('sharp');
  const [selected,   setSelected]   = useState<ReadonlySet<number>>(() => new Set(ALL_CHROMAS));
  const [pianoStart, setPianoStart] = useState(PIANO_DEFAULT_START);
  const [activeMidi, setActiveMidi] = useState<number | null>(null);
  const [recording,  setRecording]  = useState(false);
  const [editingKeys,   setEditingKeys]   = useState(false);
  const [bindingOffset, setBindingOffset] = useState<number | null>(null);

  const synth = usePianoSynth();
  const draft = useTranscriptionDraft();
  const { keymap, setKeymap } = usePianoKeymap();

  const tuning = getTuning(tuningId);

  const activePositions = useMemo(
    () => (activeMidi == null ? [] : positionsOfMidi(tuning, activeMidi)),
    [tuning, activeMidi],
  );

  const dots = useMemo<FretboardDot[]>(() => {
    const ringed = new Set(activePositions.map(positionKey));
    const shown = mapNotesToFretboard(tuning, selected, accidental)
      .map((n) => ({
        string: n.string, fret: n.fret, note: n.note, tone: n.chroma,
        ring: ringed.has(positionKey(n)),
      }));

    // The played pitch stays visible on the neck even when the filter hides it.
    const shownKeys = new Set(shown.map(positionKey));
    const extra = activeMidi == null ? [] : activePositions
      .filter((p) => !shownKeys.has(positionKey(p)))
      .map((p) => ({
        ...p, note: noteName(activeMidi, accidental), tone: activeMidi % 12, ring: true,
      }));

    return [...shown, ...extra];
  }, [tuning, selected, accidental, activeMidi, activePositions]);

  const record = (midi: number, position?: FretPosition) => {
    setActiveMidi(midi);
    if (recording) draft.addNote(midi, position);
  };

  const playPiano = (midi: number) => {
    synth.noteOn(midi);
    record(midi);
  };

  const playFret = (position: FretPosition) => {
    const midi = midiAtFret(tuning, position);
    synth.pluck(midi);
    record(midi, position);
  };

  const keyboardPressed = usePianoKeyboard({
    keymap,
    startMidi: pianoStart,
    enabled:   !editingKeys,
    onNoteOn:  playPiano,
    onNoteOff: synth.noteOff,
  });

  const toggleKeyEditor = () => {
    setEditingKeys((on) => !on);
    setBindingOffset(null);
  };

  const fretboardRef = useRef<HTMLElement>(null);

  const showScale = (chromas: number[]) => {
    setSelected(new Set(chromas));
    fretboardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  const loadTranscription = (t: Transcription | null) => {
    if (draft.load(t) && t) setTuningId(t.tuningId);
  };

  const toggle = (chroma: number) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(chroma)) next.delete(chroma);
      else next.add(chroma);
      return next;
    });
  };

  const allSelected  = selected.size === ALL_CHROMAS.length;
  const noneSelected = selected.size === 0;

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100">
      <header className="sticky top-0 z-10 bg-zinc-950/90 backdrop-blur border-b border-zinc-800">
        <div className="max-w-6xl mx-auto px-4 py-4 flex items-center gap-3">
          <Link href="/" className="text-zinc-500 hover:text-zinc-300 transition-colors text-sm shrink-0">
            ← Songs
          </Link>
          <h1 className="text-lg font-bold text-zinc-100 flex-1 truncate">Fretboard Notes</h1>
          <select
            value={tuningId}
            onChange={(e) => setTuningId(e.target.value)}
            aria-label="Tuning"
            className="px-3 py-2 rounded-xl bg-zinc-800 border border-zinc-700
              text-sm text-zinc-200 focus:outline-none focus:ring-1 focus:ring-amber-500"
          >
            {TUNINGS.map((t) => (
              <option key={t.id} value={t.id}>{t.name}</option>
            ))}
          </select>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 py-6 space-y-6">
        <section className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs text-zinc-500 w-14 shrink-0">Notes</span>
            {ALL_CHROMAS.map((chroma) => (
              <NoteChip
                key={chroma}
                label={noteName(chroma, accidental)}
                colorClass={NOTE_COLORS[chroma].bg}
                active={selected.has(chroma)}
                onClick={() => toggle(chroma)}
              />
            ))}
            <span className="w-px h-5 bg-zinc-800 mx-1" />
            <ActionButton
              label="Select all"
              disabled={allSelected}
              onClick={() => setSelected(new Set(ALL_CHROMAS))}
            />
            <ActionButton
              label="Deselect all"
              disabled={noneSelected}
              onClick={() => setSelected(new Set())}
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs text-zinc-500 w-14 shrink-0">Show</span>
            <Chip
              label="Naturals"
              active={sameSet(selected, NATURAL_CHROMAS)}
              onClick={() => setSelected(new Set(NATURAL_CHROMAS))}
            />
            <span className="w-px h-5 bg-zinc-800 mx-1" />
            <Chip label="♯" active={accidental === 'sharp'} onClick={() => setAccidental('sharp')} />
            <Chip label="♭" active={accidental === 'flat'}  onClick={() => setAccidental('flat')} />
          </div>
        </section>

        <section
          ref={fretboardRef}
          className="rounded-2xl bg-zinc-900 border border-zinc-800 p-4 space-y-3"
        >
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-zinc-500 tabular-nums">
            <p>
              {dots.length === 0
                ? 'Pick a note to show it on the neck.'
                : `${dots.length} position${dots.length === 1 ? '' : 's'} · frets 0–${FRET_COUNT}`}
            </p>
            {activeMidi != null && (
              <button
                type="button"
                onClick={() => setActiveMidi(null)}
                title="Clear highlight"
                className="text-zinc-300 hover:text-zinc-100"
              >
                Playing <span className="font-semibold">{pitchName(activeMidi, accidental)}</span>
                {' · '}
                {activePositions.length === 0
                  ? 'out of the guitar’s range'
                  : `${activePositions.length} place${activePositions.length === 1 ? '' : 's'} on the neck`}
                {' ×'}
              </button>
            )}
            <p className="ml-auto">Click any fret to hear it</p>
          </div>
          <Fretboard
            notes={dots}
            tuning={tuning}
            range={[0, FRET_COUNT]}
            onPositionClick={playFret}
          />
        </section>

        <section className="rounded-2xl bg-zinc-900 border border-zinc-800 p-4 space-y-3">
          <div className="flex items-center gap-2">
            <h2 className="text-sm font-semibold text-zinc-200 mr-auto">
              Electric Piano
            </h2>
            <Chip label="⌨ Keys" active={editingKeys} onClick={toggleKeyEditor} />
            <span className="w-px h-5 bg-zinc-800 mx-1" />
            <ActionButton
              label="− Octave"
              disabled={pianoStart <= PIANO_MIN_START}
              onClick={() => setPianoStart((s) => shiftOctave(s, -1))}
            />
            <span className="text-xs text-zinc-400 tabular-nums w-16 text-center">
              {pitchName(pianoStart, accidental)}–{pitchName(pianoStart + 24, accidental)}
            </span>
            <ActionButton
              label="+ Octave"
              disabled={pianoStart >= PIANO_MAX_START}
              onClick={() => setPianoStart((s) => shiftOctave(s, 1))}
            />
          </div>
          {editingKeys && (
            <PianoKeymapEditor
              keymap={keymap}
              onChange={setKeymap}
              selected={bindingOffset}
              onSelect={setBindingOffset}
              startMidi={pianoStart}
              accidental={accidental}
              onDone={toggleKeyEditor}
            />
          )}
          <PianoKeyboard
            startMidi={pianoStart}
            accidental={accidental}
            activeMidi={activeMidi}
            pressed={keyboardPressed}
            keymap={keymap}
            selection={editingKeys ? { offset: bindingOffset, onSelect: setBindingOffset } : undefined}
            onNoteOn={playPiano}
            onNoteOff={synth.noteOff}
          />
          {!editingKeys && (
            <p className="text-xs text-zinc-500">
              Play from your computer keyboard with the key shown on each piano key. Change them with ⌨ Keys.
            </p>
          )}
        </section>

        <TranscriptionPanel
          saved={transcriptions}
          draft={draft}
          synth={synth}
          recording={recording}
          onRecording={setRecording}
          accidental={accidental}
          tuningId={tuningId}
          onLoad={loadTranscription}
          onShowScale={showScale}
        />
      </main>
    </div>
  );
}

function NoteChip({ label, colorClass, active, onClick }: {
  label: string; colorClass: string; active: boolean; onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={[
        'min-w-11 px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors touch-manipulation',
        active
          ? `${colorClass} text-zinc-950`
          : 'bg-zinc-800 text-zinc-500 hover:text-zinc-100 hover:bg-zinc-700',
      ].join(' ')}
    >
      {label}
    </button>
  );
}

function ActionButton({ label, disabled, onClick }: {
  label: string; disabled: boolean; onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="px-3 py-1.5 rounded-lg text-xs font-medium transition-colors touch-manipulation
        border border-zinc-700 text-zinc-300 hover:text-zinc-100 hover:bg-zinc-800
        disabled:opacity-40 disabled:pointer-events-none"
    >
      {label}
    </button>
  );
}

function Chip({ label, active, onClick }: {
  label: string; active: boolean; onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={[
        'px-3 py-1.5 rounded-lg text-xs font-medium transition-colors touch-manipulation',
        active
          ? 'bg-amber-500 text-zinc-950'
          : 'bg-zinc-800 text-zinc-400 hover:text-zinc-100 hover:bg-zinc-700',
      ].join(' ')}
    >
      {label}
    </button>
  );
}
