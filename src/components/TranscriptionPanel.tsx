'use client';

import { useMemo, useState } from 'react';
import { Note } from 'tonal';
import type { Accidental } from '@/domain/music/fretboard';
import { noteName } from '@/domain/music/fretboard';
import { MIN_ANALYSIS_NOTES, analyzeMelody } from '@/domain/music/melody-analysis';
import type { MelodyAnalysis } from '@/domain/music/melody-analysis';
import { pitchName } from '@/domain/music/piano';
import type { ScaleEntry } from '@/domain/music/scale';
import {
  PLAYBACK_STEP_SEC,
  buildPlayback,
  formatTranscription,
  playbackDurationSec,
} from '@/domain/transcription/transcription';
import type { Transcription } from '@/domain/transcription/types';
import type { UsePianoSynthReturn } from '@/hooks/usePianoSynth';
import type { UseTranscriptionDraftReturn } from '@/hooks/useTranscriptionDraft';
import { NOTE_COLORS } from './noteColors';

export interface TranscriptionPanelProps {
  saved:       Transcription[];
  draft:       UseTranscriptionDraftReturn;
  synth:       UsePianoSynthReturn;
  recording:   boolean;
  onRecording: (on: boolean) => void;
  accidental:  Accidental;
  tuningId:    string;
  onLoad:      (t: Transcription | null) => void;
  /** Filters the fretboard to a scale's pitch classes. */
  onShowScale: (chromas: number[]) => void;
}

const inputClass = `px-3 py-2 rounded-xl bg-zinc-800 border border-zinc-700 text-sm text-zinc-100
  placeholder:text-zinc-500 focus:outline-none focus:ring-1 focus:ring-amber-500 focus:border-amber-500`;

export function TranscriptionPanel({
  saved, draft: d, synth, recording, onRecording, accidental, tuningId, onLoad, onShowScale,
}: TranscriptionPanelProps) {
  const { draft } = d;
  const [copied,       setCopied]       = useState(false);
  const [showAnalysis, setShowAnalysis] = useState(false);
  const hasNotes = draft.entries.some((e) => e.kind === 'note');

  // Recomputed live, so the result follows every note added or removed while it is open.
  const analysis = useMemo(
    () => analyzeMelody(draft.entries.flatMap((e) => (e.kind === 'note' ? [e.midi] : []))),
    [draft.entries],
  );

  const togglePlayback = () => {
    if (synth.isSequencePlaying) return synth.stopSequence();
    synth.playSequence(
      buildPlayback(draft.entries),
      PLAYBACK_STEP_SEC,
      playbackDurationSec(draft.entries),
    );
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(formatTranscription(draft.entries, accidental));
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch { /* clipboard blocked — nothing to do */ }
  };

  const select = (id: string) => {
    synth.stopSequence();
    onLoad(saved.find((t) => t.id === id) ?? null);
  };

  return (
    <section className="rounded-2xl bg-zinc-900 border border-zinc-800 p-4 space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="text-sm font-semibold text-zinc-200 mr-auto">
          Transcription
          {d.dirty && <span className="ml-2 text-xs font-normal text-amber-400">• unsaved</span>}
        </h2>
        <select
          value={draft.id ?? ''}
          onChange={(e) => select(e.target.value)}
          aria-label="Saved transcriptions"
          className={`${inputClass} max-w-56`}
        >
          <option value="">+ New transcription</option>
          {saved.map((t) => (
            <option key={t.id} value={t.id}>
              {t.title}{t.artist ? ` — ${t.artist}` : ''}
            </option>
          ))}
        </select>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        <input
          type="text"
          placeholder="Song title"
          value={draft.title}
          onChange={(e) => d.edit({ title: e.target.value })}
          className={inputClass}
        />
        <input
          type="text"
          placeholder="Artist (optional)"
          value={draft.artist}
          onChange={(e) => d.edit({ artist: e.target.value })}
          className={inputClass}
        />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => onRecording(!recording)}
          aria-pressed={recording}
          className={[
            'flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors',
            recording
              ? 'bg-red-500 text-zinc-950'
              : 'bg-zinc-800 text-zinc-300 hover:bg-zinc-700',
          ].join(' ')}
        >
          <span className={`w-2 h-2 rounded-full ${recording ? 'bg-zinc-950 animate-pulse' : 'bg-red-500'}`} />
          {recording ? 'Recording' : 'Record'}
        </button>
        <ToolButton label={synth.isSequencePlaying ? '■ Stop' : '▶ Play'} disabled={!hasNotes} onClick={togglePlayback} />
        <ToolButton label="Phrase break" disabled={!hasNotes} onClick={d.addBreak} />
        <ToolButton label="Undo" disabled={draft.entries.length === 0} onClick={d.undo} />
        <ToolButton
          label="Clear"
          disabled={draft.entries.length === 0}
          onClick={() => { if (window.confirm('Clear all notes?')) d.clear(); }}
        />
        <ToolButton label={copied ? 'Copied' : 'Copy text'} disabled={!hasNotes} onClick={copy} />
        <button
          type="button"
          onClick={() => setShowAnalysis((on) => !on)}
          aria-pressed={showAnalysis}
          className={[
            'px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors',
            showAnalysis
              ? 'bg-amber-500 text-zinc-950'
              : 'border border-amber-500/60 text-amber-400 hover:bg-amber-500/10',
          ].join(' ')}
        >
          Detect key &amp; scale
        </button>
      </div>

      {showAnalysis && (
        <AnalysisCard analysis={analysis} accidental={accidental} onShowScale={onShowScale} />
      )}

      <div className="min-h-16 rounded-xl bg-zinc-950 border border-zinc-800 p-3">
        {draft.entries.length === 0 ? (
          <p className="text-xs text-zinc-500">
            Turn on Record, then play notes on the piano or click the fretboard. Each one is added here in order.
          </p>
        ) : (
          <ol className="flex flex-wrap items-center gap-1.5">
            {draft.entries.map((entry, i) => entry.kind === 'break' ? (
              <li key={entry.id} className="basis-full h-0" aria-label="Phrase break" />
            ) : (
              <li
                key={entry.id}
                className={[
                  'group flex items-center rounded-md text-xs font-semibold text-zinc-950 tabular-nums',
                  NOTE_COLORS[entry.midi % 12].bg,
                  synth.playingIndex === i ? 'ring-2 ring-zinc-100' : '',
                ].join(' ')}
              >
                <button
                  type="button"
                  onClick={() => synth.pluck(entry.midi)}
                  title={entry.position
                    ? `String ${6 - entry.position.string}, fret ${entry.position.fret}`
                    : 'Play'}
                  className="pl-2 py-1"
                >
                  {pitchName(entry.midi, accidental)}
                  {entry.position && (
                    <span className="ml-1 font-normal opacity-60">
                      {6 - entry.position.string}/{entry.position.fret}
                    </span>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => d.removeAt(i)}
                  aria-label={`Remove ${pitchName(entry.midi, accidental)}`}
                  className="px-1.5 py-1 opacity-40 hover:opacity-100"
                >
                  ×
                </button>
              </li>
            ))}
          </ol>
        )}
      </div>

      <textarea
        placeholder="Memo — e.g. intro riff starts at 0:12, verse repeats twice…"
        value={draft.memo}
        onChange={(e) => d.edit({ memo: e.target.value })}
        rows={3}
        className={`${inputClass} w-full resize-y`}
      />

      <div className="flex items-center gap-2">
        {d.error && <p className="text-xs text-red-400 mr-auto">{d.error}</p>}
        <div className="flex-1" />
        {draft.id && (
          <button
            type="button"
            onClick={d.remove}
            disabled={d.isPending}
            className="px-3 py-2 rounded-xl text-sm text-red-400 hover:bg-zinc-800 transition-colors
              disabled:opacity-40"
          >
            Delete
          </button>
        )}
        <button
          type="button"
          onClick={() => d.save(tuningId)}
          disabled={d.isPending || !d.dirty}
          className="px-4 py-2 rounded-xl bg-amber-500 text-zinc-950 text-sm font-semibold
            hover:bg-amber-400 transition-colors disabled:opacity-40 disabled:pointer-events-none"
        >
          {d.isPending ? 'Saving…' : 'Save'}
        </button>
      </div>
    </section>
  );
}

const percent = (x: number) => `${Math.round(x * 100)}%`;

const scaleChromas = (entry: ScaleEntry) =>
  entry.notes.map((n) => Note.chroma(n)).filter((c): c is number => c != null);

function AnalysisCard({ analysis, accidental, onShowScale }: {
  analysis:    MelodyAnalysis | null;
  accidental:  Accidental;
  onShowScale: (chromas: number[]) => void;
}) {
  if (!analysis) return (
    <div className="rounded-xl border border-zinc-800 bg-zinc-950 p-3 text-xs text-zinc-500">
      Add at least {MIN_ANALYSIS_NOTES} notes to detect a key and scale.
    </div>
  );

  const [best, ...others] = analysis.keys;

  return (
    <div className="rounded-xl border border-zinc-800 bg-zinc-950 p-3 space-y-4">
      <div className="space-y-1">
        <p className="text-[10px] uppercase tracking-wider text-zinc-500">Key</p>
        <p className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <span className="text-lg font-bold text-amber-400">{best.name}</span>
          <span className="text-xs text-zinc-500 tabular-nums">fit {percent(best.fit)}</span>
          {others.length > 0 && (
            <span className="text-xs text-zinc-500">
              also possible: {others.map((k) => `${k.name} (${percent(k.fit)})`).join(', ')}
            </span>
          )}
        </p>
        {analysis.ambiguous && (
          <p className="text-xs text-amber-400/80">
            Only {analysis.distinctCount} different note{analysis.distinctCount === 1 ? '' : 's'} so
            far, or the top keys are close — treat this as a guess and add more notes to narrow it down.
          </p>
        )}
      </div>

      <div className="space-y-1.5">
        <p className="text-[10px] uppercase tracking-wider text-zinc-500">
          Scales that fit · {analysis.noteCount} notes
        </p>
        <ul className="divide-y divide-zinc-800">
          {analysis.scales.map((m) => (
            <li key={m.entry.name} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2">
              <span className="text-sm font-medium text-zinc-100 min-w-44">{m.entry.name}</span>
              <span className="text-xs text-zinc-500 tabular-nums">
                {percent(m.coverage)} of notes · uses {m.entry.notes.length - m.missing}/{m.entry.notes.length} tones
              </span>
              {m.outside.length > 0 && (
                <span className="text-xs text-zinc-500">
                  outside: <span className="text-red-400">
                    {m.outside.map((c) => noteName(c, accidental)).join(' ')}
                  </span>
                </span>
              )}
              <button
                type="button"
                onClick={() => onShowScale(scaleChromas(m.entry))}
                className="ml-auto px-2.5 py-1 rounded-lg text-xs text-zinc-300 border border-zinc-700
                  hover:text-zinc-100 hover:bg-zinc-800 transition-colors"
              >
                Show on fretboard
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

function ToolButton({ label, disabled, onClick }: {
  label: string; disabled: boolean; onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="px-3 py-1.5 rounded-lg text-xs font-medium transition-colors
        border border-zinc-700 text-zinc-300 hover:text-zinc-100 hover:bg-zinc-800
        disabled:opacity-40 disabled:pointer-events-none"
    >
      {label}
    </button>
  );
}
