'use client';

import Link from 'next/link';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { useYouTubePlayer } from '@/hooks/useYouTubePlayer';
import { extractVideoId, YT_ERROR_MSG } from '@/lib/youtube';
import { getTuning } from '@/domain/music/tuning';
import { renderTab } from '@/domain/tab/tab';
import {
  RATE_MAX,
  RATE_MIN,
  RATE_PRESETS,
  RATE_STEP,
  findCue,
  formatRate,
  formatTimestamp,
  parseRate,
  stepRate,
} from '@/domain/tab/playback';
import type { TabCuePoint, TabSheet } from '@/domain/tab/types';

const CUE_FLASH_MS = 400;

/** Cue keys and Space must not fire while the user is typing in a text field. */
function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  if (target.tagName === 'TEXTAREA' || target.tagName === 'SELECT') return true;
  if (target.tagName !== 'INPUT') return false;
  return !['range', 'button', 'checkbox', 'radio'].includes((target as HTMLInputElement).type);
}

export function TabPlayer({ tab }: { tab: TabSheet }) {
  const videoId = useMemo(() => (tab.youtubeUrl ? extractVideoId(tab.youtubeUrl) : null), [tab.youtubeUrl]);
  const domId   = `yt-tab-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const { player, status, errorCode, currentTime, duration, actualRate } = useYouTubePlayer(videoId, domId);

  const [mounted,   setMounted]   = useState(false);
  const [rate,      setRate]      = useState<number>(RATE_MAX);
  const [rateInput, setRateInput] = useState(formatRate(RATE_MAX));
  const [flashKey,  setFlashKey]  = useState<string | null>(null);
  const [seekValue, setSeekValue] = useState<number | null>(null);

  useEffect(() => { setMounted(true); }, []);

  useEffect(() => { player?.setPlaybackRate(rate); }, [player, rate]);

  useEffect(() => {
    if (!flashKey) return;
    const t = setTimeout(() => setFlashKey(null), CUE_FLASH_MS);
    return () => clearTimeout(t);
  }, [flashKey]);

  const canPlay   = mounted && player != null && status !== 'error' && status !== 'loading';
  const isPlaying = status === 'playing';

  const applyRate = (next: number) => {
    setRate(next);
    setRateInput(formatRate(next));
  };

  const commitRateInput = () => {
    const parsed = parseRate(rateInput);
    if (parsed === null) setRateInput(formatRate(rate));
    else applyRate(parsed);
  };

  const togglePlay = () => {
    if (!player) return;
    if (isPlaying) player.pauseVideo();
    else player.playVideo();
  };

  const skip = (delta: number) => {
    if (!player) return;
    player.seekTo(Math.max(0, Math.min(duration, player.getCurrentTime() + delta)), true);
  };

  const jumpTo = (cue: TabCuePoint) => {
    if (!player) return;
    player.seekTo(cue.startSec, true);
    player.playVideo();
    setFlashKey(cue.key);
  };

  const commitSeek = () => {
    if (seekValue === null) return;
    player?.seekTo(seekValue, true);
    setSeekValue(null);
  };

  const handleKey = (e: KeyboardEvent) => {
    if (!player) return;
    if (e.metaKey || e.ctrlKey || e.altKey || e.repeat) return;
    if (isTypingTarget(e.target)) return;

    if (e.key === ' ') {
      if (e.target instanceof HTMLButtonElement) return;
      e.preventDefault();
      togglePlay();
      return;
    }

    const cue = findCue(tab.cuePoints, e.key);
    if (!cue) return;
    e.preventDefault();
    jumpTo(cue);
  };

  const handleKeyRef = useRef(handleKey);
  useEffect(() => { handleKeyRef.current = handleKey; });

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => handleKeyRef.current(e);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const tuning   = getTuning(tab.tuningId);
  const rounded  = canPlay && Math.abs(actualRate - rate) > 0.001;
  const shownTime = seekValue ?? currentTime;
  const progress  = duration > 0 ? shownTime / duration : 0;

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100">
      <header className="sticky top-0 z-10 bg-zinc-950/90 backdrop-blur border-b border-zinc-800">
        <div className="max-w-6xl mx-auto px-4 py-4 flex items-center gap-3">
          <Link href="/tabs" className="text-zinc-500 hover:text-zinc-300 transition-colors text-sm shrink-0">
            ← Tabs
          </Link>
          <div className="flex-1 min-w-0">
            <h1 className="text-lg font-bold text-zinc-100 truncate">{tab.title}</h1>
            <p className="text-xs text-zinc-500 truncate">
              {tab.artist && <>{tab.artist}<span className="text-zinc-600"> · </span></>}
              {tuning.name}
            </p>
          </div>
          <Link
            href={`/tabs/${tab.id}/edit`}
            className="px-4 py-2 rounded-xl shrink-0 text-sm font-medium text-zinc-300
              bg-zinc-800 hover:bg-zinc-700 transition-colors touch-manipulation"
          >
            Edit
          </Link>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 py-6 lg:grid lg:grid-cols-[400px_minmax(0,1fr)] lg:gap-6 lg:items-start
        space-y-6 lg:space-y-0">

        {/* Player column */}
        <section className="lg:sticky lg:top-24 space-y-4">
          {!videoId ? (
            <div className="rounded-2xl border border-dashed border-zinc-700 p-6 text-center space-y-2">
              <p className="text-sm text-zinc-400">No YouTube link yet.</p>
              <p className="text-xs text-zinc-600">
                Add one in <Link href={`/tabs/${tab.id}/edit`} className="text-amber-400 hover:underline">Edit</Link>,
                along with cue keys for the parts you want to repeat.
              </p>
            </div>
          ) : (
            <div className="rounded-2xl border border-zinc-800 bg-zinc-900 p-3 space-y-3">
              {/* The overlay keeps focus on the page — a click inside the iframe would swallow cue keys. */}
              <div className="relative aspect-video w-full rounded-xl overflow-hidden bg-black">
                <div id={domId} className="w-full h-full" />
                <button
                  type="button"
                  onClick={togglePlay}
                  disabled={!canPlay}
                  aria-label={isPlaying ? 'Pause' : 'Play'}
                  className="absolute inset-0 w-full h-full cursor-pointer disabled:cursor-default"
                />
              </div>

              {mounted && status === 'error' ? (
                <p className="text-sm text-red-400 px-1">
                  {YT_ERROR_MSG[errorCode ?? 0] ?? 'Player error — video may be unavailable'}
                </p>
              ) : (
                <>
                  {/* Transport */}
                  <div className="flex items-center gap-2">
                    <TransportButton label="Back 5 seconds" onClick={() => skip(-5)} disabled={!canPlay}>−5</TransportButton>
                    <button
                      type="button"
                      onClick={togglePlay}
                      disabled={!canPlay}
                      aria-label={isPlaying ? 'Pause' : 'Play'}
                      className="flex items-center justify-center w-11 h-11 rounded-full shrink-0
                        bg-amber-500 text-zinc-950 hover:bg-amber-400 active:bg-amber-300
                        disabled:bg-zinc-800 disabled:text-zinc-600 transition-colors touch-manipulation"
                    >
                      {isPlaying ? <PauseIcon /> : <PlayIcon />}
                    </button>
                    <TransportButton label="Forward 5 seconds" onClick={() => skip(5)} disabled={!canPlay}>+5</TransportButton>
                    <input
                      type="range"
                      min={0}
                      max={duration || 1}
                      step={0.1}
                      value={shownTime}
                      onChange={(e) => setSeekValue(Number(e.target.value))}
                      onPointerUp={commitSeek}
                      onKeyUp={commitSeek}
                      onBlur={commitSeek}
                      disabled={!canPlay || duration === 0}
                      aria-label="Seek"
                      className="flex-1 min-w-0 h-1.5 rounded-full appearance-none cursor-pointer
                        disabled:cursor-default
                        [&::-webkit-slider-thumb]:appearance-none
                        [&::-webkit-slider-thumb]:w-3.5 [&::-webkit-slider-thumb]:h-3.5
                        [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-amber-500
                        [&::-moz-range-thumb]:w-3.5 [&::-moz-range-thumb]:h-3.5
                        [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:bg-amber-500
                        [&::-moz-range-thumb]:border-0"
                      style={{
                        background: `linear-gradient(to right, #f59e0b ${progress * 100}%, #3f3f46 ${progress * 100}%)`,
                      }}
                    />
                    <span className="text-xs text-zinc-400 tabular-nums shrink-0">
                      {formatTimestamp(shownTime)}
                      <span className="text-zinc-600"> / {duration > 0 ? formatTimestamp(duration) : '--:--'}</span>
                    </span>
                  </div>

                  {/* Speed */}
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[10px] uppercase tracking-wider text-zinc-600">Speed</span>
                    <div className="flex items-center rounded-lg border border-zinc-700 bg-zinc-800">
                      <StepButton
                        label="Slower"
                        onClick={() => applyRate(stepRate(rate, -RATE_STEP))}
                        disabled={rate <= RATE_MIN}
                      >
                        −
                      </StepButton>
                      <input
                        type="text"
                        inputMode="decimal"
                        value={rateInput}
                        onChange={(e) => setRateInput(e.target.value)}
                        onBlur={commitRateInput}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') e.currentTarget.blur();
                          if (e.key === 'Escape') { setRateInput(formatRate(rate)); e.currentTarget.blur(); }
                        }}
                        aria-label={`Playback speed, ${formatRate(RATE_MIN)} to ${formatRate(RATE_MAX)}`}
                        className="w-14 py-1 bg-transparent text-center text-sm font-mono tabular-nums
                          text-zinc-100 focus:outline-none"
                      />
                      <StepButton
                        label="Faster"
                        onClick={() => applyRate(stepRate(rate, RATE_STEP))}
                        disabled={rate >= RATE_MAX}
                      >
                        +
                      </StepButton>
                    </div>
                    <div className="flex gap-0.5 rounded-lg bg-zinc-800 p-0.5">
                      {RATE_PRESETS.map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => applyRate(preset)}
                          aria-pressed={rate === preset}
                          className={[
                            'px-2 py-1 rounded-md text-xs font-medium transition-colors touch-manipulation',
                            rate === preset ? 'bg-zinc-600 text-zinc-100' : 'text-zinc-500 hover:text-zinc-300',
                          ].join(' ')}
                        >
                          {formatRate(preset)}
                        </button>
                      ))}
                    </div>
                  </div>
                  {rounded && (
                    <p className="text-[11px] text-amber-400/80">
                      YouTube is playing at {formatRate(actualRate)}× — it doesn&apos;t support {formatRate(rate)}× for this video.
                    </p>
                  )}
                </>
              )}
            </div>
          )}

          {/* Cue keys */}
          {videoId && tab.cuePoints.length > 0 && (
            <div className="space-y-2">
              <p className="text-[10px] uppercase tracking-wider text-zinc-600">
                Jump to · press the key or click
              </p>
              <div className="grid grid-cols-2 gap-2">
                {tab.cuePoints.map((cue) => (
                  <button
                    key={cue.id}
                    type="button"
                    onClick={() => jumpTo(cue)}
                    disabled={!canPlay}
                    className={[
                      'flex items-center gap-2.5 px-3 py-2 rounded-xl border text-left transition-colors',
                      'disabled:opacity-40 disabled:cursor-not-allowed touch-manipulation',
                      flashKey === cue.key
                        ? 'border-amber-400 bg-amber-500/15'
                        : 'border-zinc-800 bg-zinc-900 hover:border-zinc-700 hover:bg-zinc-800',
                    ].join(' ')}
                  >
                    <kbd className="flex items-center justify-center w-7 h-7 shrink-0 rounded-md
                      bg-zinc-800 border border-zinc-700 font-mono text-sm text-amber-400">
                      {cue.key}
                    </kbd>
                    <span className="min-w-0">
                      <span className="block text-sm text-zinc-200 truncate">{cue.label || 'Cue'}</span>
                      <span className="block text-[11px] text-zinc-500 tabular-nums">{formatTimestamp(cue.startSec)}</span>
                    </span>
                  </button>
                ))}
              </div>
              <p className="text-[11px] text-zinc-600">Space plays / pauses.</p>
            </div>
          )}
        </section>

        {/* Tab */}
        <section className="rounded-2xl border border-zinc-800 bg-zinc-900 p-4">
          <pre className="overflow-x-auto font-mono text-sm leading-6 text-zinc-200">
            {renderTab(tab.measures, tuning)}
          </pre>
        </section>
      </main>
    </div>
  );
}

// ─── Bits ─────────────────────────────────────────────────────────────────────

function TransportButton({
  label, onClick, disabled, children,
}: {
  label: string;
  onClick: () => void;
  disabled: boolean;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      className="w-9 h-9 shrink-0 rounded-lg text-xs font-medium tabular-nums text-zinc-400
        hover:text-zinc-100 hover:bg-zinc-800 disabled:opacity-30 disabled:cursor-not-allowed
        transition-colors touch-manipulation"
    >
      {children}
    </button>
  );
}

function StepButton({
  label, onClick, disabled, children,
}: {
  label: string;
  onClick: () => void;
  disabled: boolean;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      className="w-7 h-7 text-sm text-zinc-400 hover:text-zinc-100 disabled:opacity-30
        disabled:cursor-not-allowed transition-colors"
    >
      {children}
    </button>
  );
}

function PlayIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
      <polygon points="6,3 20,12 6,21" />
    </svg>
  );
}

function PauseIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor">
      <rect x="5" y="3" width="4" height="18" rx="1" />
      <rect x="15" y="3" width="4" height="18" rx="1" />
    </svg>
  );
}
