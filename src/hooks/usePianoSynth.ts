'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { midiToFrequency } from '@/domain/music/piano';
import type { PlaybackStep } from '@/domain/transcription/transcription';

// ─── Electric piano voice (2-operator FM, 1:1 ratio) ──────────────────────────
// A modulator at the carrier's own frequency gives the bell-like Rhodes bark;
// its index decays quickly so the tone mellows while the note rings.

const PEAK        = 0.32;
const FLOOR       = 0.0001;
const ATTACK_SEC  = 0.005;
const RELEASE_TAU = 0.08;

interface Voice {
  release: (atSec: number) => void;
}

function decaySec(midi: number): number {
  return Math.min(4, Math.max(0.9, 3.2 - (midi - 48) * 0.045));
}

function createVoice(
  ctx:          AudioContext,
  out:          AudioNode,
  midi:         number,
  holdSec?:     number,
): Voice {
  const now   = ctx.currentTime;
  const freq  = midiToFrequency(midi);
  const decay = decaySec(midi);

  const carrier = ctx.createOscillator();
  const mod     = ctx.createOscillator();
  const index   = ctx.createGain();
  const amp     = ctx.createGain();

  carrier.frequency.value = freq;
  mod.frequency.value     = freq;

  index.gain.setValueAtTime(freq * 1.6, now);
  index.gain.exponentialRampToValueAtTime(freq * 0.12, now + 0.6);

  amp.gain.setValueAtTime(0, now);
  amp.gain.linearRampToValueAtTime(PEAK, now + ATTACK_SEC);
  amp.gain.exponentialRampToValueAtTime(FLOOR, now + decay);

  mod.connect(index).connect(carrier.frequency);
  carrier.connect(amp).connect(out);

  let stopped = false;
  const stopAt = (t: number) => {
    if (stopped) return;
    stopped = true;
    carrier.stop(t);
    mod.stop(t);
  };

  carrier.onended = () => {
    carrier.disconnect();
    mod.disconnect();
    index.disconnect();
    amp.disconnect();
  };

  carrier.start(now);
  mod.start(now);

  const release = (atSec: number) => {
    if (stopped) return;
    const g = amp.gain;
    if (typeof g.cancelAndHoldAtTime === 'function') g.cancelAndHoldAtTime(atSec);
    else {
      g.cancelScheduledValues(atSec);
      g.setValueAtTime(g.value, atSec);
    }
    g.setTargetAtTime(0, atSec, RELEASE_TAU);
    stopAt(atSec + RELEASE_TAU * 6);
  };

  if (holdSec != null) release(now + Math.min(holdSec, decay));
  else stopAt(now + decay + 0.05);

  return { release };
}

// ─── Hook ─────────────────────────────────────────────────────────────────────

export interface UsePianoSynthReturn {
  /** Held note: rings until `noteOff`. Must follow a user gesture (AudioContext). */
  noteOn:          (midi: number) => void;
  noteOff:         (midi: number) => void;
  /** One-shot note that decays on its own. */
  pluck:           (midi: number) => void;
  playSequence:    (steps: PlaybackStep[], stepSec: number, totalSec: number) => void;
  stopSequence:    () => void;
  /** Entry index sounding during sequence playback, or null when idle. */
  playingIndex:    number | null;
  isSequencePlaying: boolean;
}

export function usePianoSynth(): UsePianoSynthReturn {
  const ctxRef    = useRef<AudioContext | null>(null);
  const outRef    = useRef<AudioNode | null>(null);
  const heldRef   = useRef(new Map<number, Voice>());
  const timersRef = useRef<ReturnType<typeof setTimeout>[]>([]);

  const [playingIndex,      setPlayingIndex]      = useState<number | null>(null);
  const [isSequencePlaying, setIsSequencePlaying] = useState(false);

  const audio = useCallback((): { ctx: AudioContext; out: AudioNode } => {
    if (!ctxRef.current || !outRef.current) {
      const Ctor =
        window.AudioContext ??
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx        = new Ctor();
      const compressor = ctx.createDynamicsCompressor();
      const master     = ctx.createGain();
      master.gain.value = 0.8;
      master.connect(compressor).connect(ctx.destination);
      ctxRef.current = ctx;
      outRef.current = master;
    }
    if (ctxRef.current.state === 'suspended') void ctxRef.current.resume();
    return { ctx: ctxRef.current, out: outRef.current };
  }, []);

  const noteOff = useCallback((midi: number) => {
    const voice = heldRef.current.get(midi);
    if (!voice || !ctxRef.current) return;
    voice.release(ctxRef.current.currentTime);
    heldRef.current.delete(midi);
  }, []);

  const noteOn = useCallback((midi: number) => {
    noteOff(midi);
    const { ctx, out } = audio();
    heldRef.current.set(midi, createVoice(ctx, out, midi));
  }, [audio, noteOff]);

  const pluck = useCallback((midi: number) => {
    const { ctx, out } = audio();
    createVoice(ctx, out, midi);
  }, [audio]);

  const stopSequence = useCallback(() => {
    timersRef.current.forEach(clearTimeout);
    timersRef.current = [];
    setPlayingIndex(null);
    setIsSequencePlaying(false);
  }, []);

  const playSequence = useCallback((steps: PlaybackStep[], stepSec: number, totalSec: number) => {
    stopSequence();
    if (steps.length === 0) return;
    const { ctx, out } = audio();
    setIsSequencePlaying(true);
    timersRef.current = [
      ...steps.map((step) => setTimeout(() => {
        createVoice(ctx, out, step.midi, stepSec * 0.9);
        setPlayingIndex(step.index);
      }, step.atSec * 1000)),
      setTimeout(stopSequence, totalSec * 1000),
    ];
  }, [audio, stopSequence]);

  useEffect(() => () => {
    timersRef.current.forEach(clearTimeout);
    void ctxRef.current?.close();
  }, []);

  return { noteOn, noteOff, pluck, playSequence, stopSequence, playingIndex, isSequencePlaying };
}
