'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, useTransition } from 'react';
import { createTabAction, updateTabAction } from '@/application/tabs/tab.actions';
import { getTuning, TUNINGS } from '@/domain/music/tuning';
import { extractVideoId } from '@/lib/youtube';
import {
  CUE_KEYS,
  cueToDraft,
  nextCueKey,
  parsePlayAlong,
  type CueDraft,
} from '@/domain/tab/playback';
import {
  DEFAULT_SLOTS,
  MAX_MEASURES,
  MEASURES_PER_LINE,
  SLOT_OPTIONS,
  STRING_COUNT,
  clampCursor,
  createMeasure,
  formatTabText,
  getCell,
  isCellChar,
  isMeasureEmpty,
  moveCursor,
  renderTab,
  resizeMeasure,
  setCell,
  stringLabels,
  typeIntoCell,
  validateTab,
  wouldDropNotes,
} from '@/domain/tab/tab';
import type { CursorMove, TabCursor, TabMeasure, TabSheet } from '@/domain/tab/types';

const INITIAL_MEASURES = 4;
const COPY_FEEDBACK_MS = 1500;

/** Display order: high string on top. */
const ROWS = Array.from({ length: STRING_COUNT }, (_, row) => STRING_COUNT - 1 - row);

const ARROW_MOVES: Record<string, CursorMove> = {
  ArrowLeft:  'left',
  ArrowRight: 'right',
  ArrowUp:    'up',
  ArrowDown:  'down',
};

const KEYPAD = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9', 'h', 'p', '/', '\\', 'b', 'r', '~', 'x'];

function newMeasure(slotCount: number = DEFAULT_SLOTS): TabMeasure {
  return createMeasure(crypto.randomUUID(), slotCount);
}

function chunk<T>(items: T[], size: number): T[][] {
  const groups: T[][] = [];
  for (let i = 0; i < items.length; i += size) groups.push(items.slice(i, i + size));
  return groups;
}

export function TabEditor({ tab }: { tab?: TabSheet }) {
  const router = useRouter();
  const gridRef = useRef<HTMLDivElement>(null);

  const [title,    setTitle]    = useState(tab?.title ?? '');
  const [artist,   setArtist]   = useState(tab?.artist ?? '');
  const [tuningId, setTuningId] = useState(tab?.tuningId ?? 'standard');
  const [measures, setMeasures] = useState<TabMeasure[]>(
    () => tab?.measures ?? Array.from({ length: INITIAL_MEASURES }, () => newMeasure()),
  );
  const [youtubeUrl, setYoutubeUrl] = useState(tab?.youtubeUrl ?? '');
  const [cueDrafts,  setCueDrafts]  = useState<CueDraft[]>(() => tab?.cuePoints.map(cueToDraft) ?? []);
  const [cursor, setCursor] = useState<TabCursor>({ measure: 0, slot: 0, string: STRING_COUNT - 1 });
  const [fresh,  setFresh]  = useState(true);
  const [dirty,  setDirty]  = useState(false);
  const [errors, setErrors] = useState<string[]>([]);
  const [copied, setCopied] = useState(false);
  const [pending, startTransition] = useTransition();

  const tuning = getTuning(tuningId);
  const labels = stringLabels(tuning);

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  useEffect(() => {
    if (!copied) return;
    const t = setTimeout(() => setCopied(false), COPY_FEEDBACK_MS);
    return () => clearTimeout(t);
  }, [copied]);

  // ─── Editing ────────────────────────────────────────────────────────────────

  const markDirty = () => setDirty(true);

  const commit = (next: TabMeasure[]) => {
    setMeasures(next);
    setCursor((c) => clampCursor(c, next));
    markDirty();
  };

  const select = (at: TabCursor) => {
    setCursor(at);
    setFresh(true);
    gridRef.current?.focus();
  };

  const go = (move: CursorMove) => {
    setCursor((c) => moveCursor(c, move, measures));
    setFresh(true);
  };

  const type = (char: string) => {
    commit(setCell(measures, cursor, typeIntoCell(getCell(measures, cursor), char, fresh)));
    setFresh(false);
  };

  const backspace = () => {
    const current = getCell(measures, cursor);
    commit(setCell(measures, cursor, fresh ? '' : current.slice(0, -1)));
    setFresh(false);
  };

  const clear = () => commit(setCell(measures, cursor, ''));

  const handleGridKey = (e: React.KeyboardEvent) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;

    const move = ARROW_MOVES[e.key];
    if (move) { e.preventDefault(); go(move); return; }

    if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); go('right'); return; }
    if (e.key === 'Backspace') { e.preventDefault(); backspace(); return; }
    if (e.key === 'Delete')    { e.preventDefault(); clear(); return; }

    if (e.key.length === 1 && isCellChar(e.key)) { e.preventDefault(); type(e.key); }
  };

  const pressKeypad = (action: () => void) => {
    action();
    gridRef.current?.focus();
  };

  // ─── Measure operations (act on the cursor's measure) ───────────────────────

  const current = measures[cursor.measure];
  const atLimit = measures.length >= MAX_MEASURES;

  const insertAfter = () => {
    if (atLimit) return;
    const index = cursor.measure + 1;
    commit([...measures.slice(0, index), newMeasure(current.slots.length), ...measures.slice(index)]);
    setCursor({ measure: index, slot: 0, string: cursor.string });
  };

  const duplicate = () => {
    if (atLimit) return;
    const index = cursor.measure + 1;
    const copy  = { ...current, id: crypto.randomUUID() };
    commit([...measures.slice(0, index), copy, ...measures.slice(index)]);
    setCursor({ measure: index, slot: 0, string: cursor.string });
  };

  const remove = () => {
    if (measures.length === 1) return;
    if (!isMeasureEmpty(current) && !confirm(`Delete measure ${cursor.measure + 1}?`)) return;
    commit(measures.filter((_, m) => m !== cursor.measure));
  };

  const resize = (slotCount: number) => {
    if (wouldDropNotes(current, slotCount)
      && !confirm('Shrinking this measure will delete notes at the end. Continue?')) return;
    commit(measures.map((m, i) => (i === cursor.measure ? resizeMeasure(m, slotCount) : m)));
  };

  const append = () => {
    if (atLimit) return;
    commit([...measures, newMeasure(measures.at(-1)?.slots.length)]);
  };

  // ─── Play-along cues ────────────────────────────────────────────────────────

  const freeCueKey = nextCueKey(cueDrafts);

  const addCue = () => {
    if (!freeCueKey) return;
    setCueDrafts((prev) => [...prev, { id: crypto.randomUUID(), key: freeCueKey, label: '', time: '' }]);
    markDirty();
  };

  const patchCue = (id: string, changes: Partial<CueDraft>) => {
    setCueDrafts((prev) => prev.map((c) => (c.id === id ? { ...c, ...changes } : c)));
    markDirty();
  };

  const removeCue = (id: string) => {
    setCueDrafts((prev) => prev.filter((c) => c.id !== id));
    markDirty();
  };

  // ─── Save / copy ────────────────────────────────────────────────────────────

  const save = () => {
    const playAlong = parsePlayAlong({
      youtubeUrl,
      hasValidVideo: extractVideoId(youtubeUrl) !== null,
      drafts:        cueDrafts,
    });
    const found = [...validateTab(title, measures), ...playAlong.errors];
    setErrors(found);
    if (found.length > 0) return;

    startTransition(async () => {
      const input = {
        title:      title.trim(),
        artist,
        tuningId,
        measures,
        youtubeUrl: youtubeUrl.trim(),
        cuePoints:  playAlong.cues,
      };
      if (tab) {
        await updateTabAction(tab.id, input);
        setDirty(false);
        return;
      }
      const id = await createTabAction(input);
      setDirty(false);
      router.replace(`/tabs/${id}/edit`);
    });
  };

  const handleRootKey = (e: React.KeyboardEvent) => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
      e.preventDefault();
      save();
    }
  };

  const copy = async () => {
    await navigator.clipboard.writeText(formatTabText({ title, artist, tuning, measures }));
    setCopied(true);
  };

  const confirmLeave = (e: React.MouseEvent) => {
    if (dirty && !confirm('Discard unsaved changes?')) e.preventDefault();
  };

  const systems = chunk(measures.map((measure, index) => ({ measure, index })), MEASURES_PER_LINE);

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100" onKeyDown={handleRootKey}>
      <header className="sticky top-0 z-20 bg-zinc-950/90 backdrop-blur border-b border-zinc-800">
        <div className="max-w-6xl mx-auto px-4 py-4 flex items-center gap-3">
          <Link
            href="/tabs"
            onClick={confirmLeave}
            className="text-zinc-500 hover:text-zinc-300 transition-colors text-sm shrink-0"
          >
            ← Tabs
          </Link>
          <h1 className="text-lg font-bold text-zinc-100 flex-1 truncate">
            {title.trim() || (tab ? 'Untitled tab' : 'New tab')}
          </h1>
          {dirty && <span className="text-xs text-zinc-500 shrink-0">Unsaved changes</span>}
          {tab && (
            <Link
              href={`/tabs/${tab.id}`}
              onClick={confirmLeave}
              className="px-4 py-2 rounded-xl shrink-0 text-sm font-medium text-zinc-300
                bg-zinc-800 hover:bg-zinc-700 transition-colors touch-manipulation"
            >
              Play along
            </Link>
          )}
          <button
            type="button"
            onClick={save}
            disabled={pending}
            className="px-4 py-2 rounded-xl shrink-0 bg-amber-500 text-zinc-950 text-sm font-semibold
              hover:bg-amber-400 disabled:opacity-50 transition-colors touch-manipulation"
          >
            {pending ? 'Saving…' : tab ? 'Save' : 'Create tab'}
          </button>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 py-6 space-y-6">

        {/* Details */}
        <section className="grid grid-cols-1 sm:grid-cols-[2fr_2fr_1fr] gap-3">
          <input
            type="text"
            value={title}
            onChange={(e) => { setTitle(e.target.value); markDirty(); }}
            placeholder="Title — e.g. Intro riff"
            aria-label="Title"
            className={textInputClass}
          />
          <input
            type="text"
            value={artist}
            onChange={(e) => { setArtist(e.target.value); markDirty(); }}
            placeholder="Artist (optional)"
            aria-label="Artist"
            className={textInputClass}
          />
          <select
            value={tuningId}
            onChange={(e) => { setTuningId(e.target.value); markDirty(); }}
            aria-label="Tuning"
            className={textInputClass}
          >
            {TUNINGS.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
          </select>
        </section>

        {errors.length > 0 && (
          <ul className="rounded-xl border border-red-900/60 bg-red-950/40 px-4 py-3 space-y-1">
            {errors.map((error) => <li key={error} className="text-xs text-red-300">{error}</li>)}
          </ul>
        )}

        {/* Editor */}
        <section className="rounded-2xl border border-zinc-800 bg-zinc-900 p-4 space-y-4">

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="text-zinc-400 font-medium tabular-nums">
              Measure {cursor.measure + 1}<span className="text-zinc-600"> / {measures.length}</span>
            </span>
            <label className="flex items-center gap-1.5 text-zinc-500">
              Slots
              <select
                value={current.slots.length}
                onChange={(e) => resize(Number(e.target.value))}
                className="px-2 py-1 rounded-lg bg-zinc-800 border border-zinc-700 text-zinc-200
                  focus:outline-none focus:ring-1 focus:ring-amber-500"
              >
                {SLOT_OPTIONS.map((n) => <option key={n} value={n}>{n}</option>)}
              </select>
            </label>
            <ToolButton onClick={insertAfter} disabled={atLimit}>Insert after</ToolButton>
            <ToolButton onClick={duplicate} disabled={atLimit}>Duplicate</ToolButton>
            <ToolButton onClick={remove} disabled={measures.length === 1} danger>Delete</ToolButton>
          </div>

          <div
            ref={gridRef}
            tabIndex={0}
            onKeyDown={handleGridKey}
            aria-label="Tab grid — use arrow keys to move and type fret numbers"
            className="space-y-5 rounded-xl focus:outline-none focus-visible:ring-1 focus-visible:ring-amber-500/50"
          >
            {systems.map((system) => (
              <div key={system[0].measure.id} className="flex overflow-x-auto pb-1">
                <div className="shrink-0 pr-1.5">
                  <div className="h-5" />
                  {labels.map((label, row) => (
                    <div key={row} className="h-6 flex items-center font-mono text-xs text-zinc-500 whitespace-pre">
                      {label}
                    </div>
                  ))}
                </div>

                {system.map(({ measure, index }, position) => (
                  <MeasureView
                    key={measure.id}
                    measure={measure}
                    index={index}
                    cursor={cursor}
                    isLast={position === system.length - 1}
                    onSelect={select}
                  />
                ))}
              </div>
            ))}
          </div>

          <button
            type="button"
            onClick={append}
            disabled={atLimit}
            className="w-full py-2.5 rounded-xl border border-dashed border-zinc-700
              text-sm font-medium text-zinc-400 hover:text-zinc-100 hover:border-zinc-600
              disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
          >
            + Add measure
          </button>

          {/* Keypad — touch input, mirrors the keyboard */}
          <div className="flex flex-wrap gap-1">
            {KEYPAD.map((char) => (
              <KeypadButton key={char} onPress={() => pressKeypad(() => type(char))}>{char}</KeypadButton>
            ))}
            <KeypadButton onPress={() => pressKeypad(backspace)} label="Backspace">⌫</KeypadButton>
            <KeypadButton onPress={() => pressKeypad(() => go('right'))} label="Next slot">→</KeypadButton>
          </div>

          <p className="text-[11px] text-zinc-600 leading-relaxed">
            Click a cell and type fret numbers. Arrow keys move · Space next slot · Backspace / Delete clear ·
            Techniques: h hammer-on, p pull-off, / \ slide, b bend, r release, ~ vibrato, x mute · ⌘S / Ctrl+S save
          </p>
        </section>

        {/* Play-along */}
        <section className="rounded-2xl border border-zinc-800 bg-zinc-900 p-4 space-y-3">
          <div>
            <h2 className="text-sm font-semibold text-zinc-300">Play-along</h2>
            <p className="text-[11px] text-zinc-600 mt-0.5">
              On the play page, press a cue key to jump the video back to that part — e.g. 1 → solo at 1:10.
            </p>
          </div>

          <input
            type="url"
            value={youtubeUrl}
            onChange={(e) => { setYoutubeUrl(e.target.value); markDirty(); }}
            placeholder="https://youtube.com/watch?v=…"
            aria-label="YouTube link"
            className={textInputClass}
          />

          {cueDrafts.length > 0 && (
            <div className="space-y-2">
              {cueDrafts.map((cue) => (
                <div key={cue.id} className="flex items-center gap-2">
                  <select
                    value={cue.key}
                    onChange={(e) => patchCue(cue.id, { key: e.target.value })}
                    aria-label="Key"
                    className={`${smallInputClass} w-14 font-mono text-amber-400`}
                  >
                    {CUE_KEYS.map((key) => (
                      <option
                        key={key}
                        value={key}
                        disabled={key !== cue.key && cueDrafts.some((c) => c.key === key)}
                      >
                        {key}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    value={cue.label}
                    onChange={(e) => patchCue(cue.id, { label: e.target.value })}
                    placeholder="Label — e.g. Solo"
                    aria-label="Label"
                    className={`${smallInputClass} flex-1 min-w-0`}
                  />
                  <input
                    type="text"
                    inputMode="numeric"
                    value={cue.time}
                    onChange={(e) => patchCue(cue.id, { time: e.target.value })}
                    placeholder="1:10"
                    aria-label="Start time"
                    className={`${smallInputClass} w-20 font-mono tabular-nums`}
                  />
                  <button
                    type="button"
                    onClick={() => removeCue(cue.id)}
                    aria-label="Remove cue"
                    className="w-8 h-8 shrink-0 rounded-lg text-xs text-zinc-500
                      hover:text-red-400 hover:bg-red-950/40 transition-colors"
                  >
                    ✕
                  </button>
                </div>
              ))}
            </div>
          )}

          <button
            type="button"
            onClick={addCue}
            disabled={!freeCueKey}
            className="w-full py-2 rounded-xl border border-dashed border-zinc-700
              text-sm font-medium text-zinc-400 hover:text-zinc-100 hover:border-zinc-600
              disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
          >
            + Add cue key
          </button>
        </section>

        {/* Text preview */}
        <section className="rounded-2xl border border-zinc-800 bg-zinc-900 p-4 space-y-3">
          <div className="flex items-center gap-3">
            <h2 className="text-sm font-semibold text-zinc-300 flex-1">Text preview</h2>
            <button
              type="button"
              onClick={copy}
              className="px-3 py-1.5 rounded-lg text-xs font-medium text-zinc-400
                hover:text-zinc-100 hover:bg-zinc-800 transition-colors"
            >
              {copied ? 'Copied ✓' : 'Copy as text'}
            </button>
          </div>
          <pre className="overflow-x-auto font-mono text-xs leading-5 text-zinc-300">
            {renderTab(measures, tuning)}
          </pre>
        </section>
      </main>
    </div>
  );
}

// ─── Measure ──────────────────────────────────────────────────────────────────

interface MeasureViewProps {
  measure:  TabMeasure;
  index:    number;
  cursor:   TabCursor;
  isLast:   boolean;
  onSelect: (at: TabCursor) => void;
}

function MeasureView({ measure, index, cursor, isLast, onSelect }: MeasureViewProps) {
  const activeMeasure = cursor.measure === index;

  return (
    <div className="shrink-0">
      <div className={[
        'h-5 px-1 font-mono text-[10px] tabular-nums',
        activeMeasure ? 'text-amber-400' : 'text-zinc-600',
      ].join(' ')}>
        {index + 1}
      </div>

      <div className={[
        'relative flex px-1 border-l border-zinc-500',
        isLast ? 'border-r' : '',
      ].join(' ')}>
        <div aria-hidden className="absolute inset-0 flex flex-col pointer-events-none">
          {ROWS.map((row) => (
            <div key={row} className="flex-1 flex items-center">
              <div className="h-px w-full bg-zinc-700" />
            </div>
          ))}
        </div>

        {measure.slots.map((slot, s) => (
          <div key={s} className="relative flex flex-col">
            {ROWS.map((string) => {
              const active = activeMeasure && cursor.slot === s && cursor.string === string;
              const value  = slot[string];
              return (
                <button
                  key={string}
                  type="button"
                  tabIndex={-1}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => onSelect({ measure: index, slot: s, string })}
                  aria-label={`Measure ${index + 1}, slot ${s + 1}, string ${STRING_COUNT - string}`}
                  className={[
                    'min-w-6 h-6 px-0.5 flex items-center justify-center rounded',
                    'font-mono text-xs transition-colors',
                    active ? 'bg-amber-500/25 ring-1 ring-amber-400' : 'hover:bg-zinc-700/60',
                  ].join(' ')}
                >
                  {value && <span className="px-px bg-zinc-900 text-zinc-100 leading-none">{value}</span>}
                </button>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}

// ─── Bits ─────────────────────────────────────────────────────────────────────

const textInputClass = `w-full px-4 py-2.5 rounded-xl bg-zinc-800 border border-zinc-700
  text-sm text-zinc-100 placeholder:text-zinc-500
  focus:outline-none focus:ring-1 focus:ring-amber-500 focus:border-amber-500`;

const smallInputClass = `px-2.5 py-1.5 rounded-lg bg-zinc-800 border border-zinc-700
  text-sm text-zinc-100 placeholder:text-zinc-600
  focus:outline-none focus:ring-1 focus:ring-amber-500 focus:border-amber-500`;

function ToolButton({
  onClick, disabled, danger, children,
}: {
  onClick: () => void;
  disabled?: boolean;
  danger?: boolean;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={[
        'px-2.5 py-1 rounded-lg font-medium transition-colors',
        'disabled:opacity-30 disabled:cursor-not-allowed',
        danger
          ? 'text-zinc-500 hover:text-red-400 hover:bg-red-950/40'
          : 'text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800',
      ].join(' ')}
    >
      {children}
    </button>
  );
}

function KeypadButton({
  onPress, label, children,
}: {
  onPress: () => void;
  label?: string;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onMouseDown={(e) => e.preventDefault()}
      onClick={onPress}
      aria-label={label}
      className="min-w-9 h-9 px-2 rounded-lg bg-zinc-800 border border-zinc-700
        font-mono text-sm text-zinc-200 hover:bg-zinc-700 active:bg-zinc-600
        transition-colors touch-manipulation"
    >
      {children}
    </button>
  );
}
