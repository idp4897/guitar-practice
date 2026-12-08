'use client';

import { useEffect, useRef, useState } from 'react';
import { ensureYouTubeApi, YT_STATE, type YTPlayer } from '@/lib/youtube';

export type YouTubeStatus =
  | 'idle' | 'loading' | 'ready' | 'playing' | 'paused' | 'buffering' | 'ended' | 'error';

export interface UseYouTubePlayerReturn {
  player:      YTPlayer | null;
  status:      YouTubeStatus;
  errorCode:   number | null;
  currentTime: number;
  duration:    number;
  /** The rate YouTube is actually using — it may round a requested rate. */
  actualRate:  number;
}

const STATE_TO_STATUS: Record<number, YouTubeStatus> = {
  [YT_STATE.UNSTARTED]: 'ready',
  [YT_STATE.PLAYING]:   'playing',
  [YT_STATE.PAUSED]:    'paused',
  [YT_STATE.BUFFERING]: 'buffering',
  [YT_STATE.ENDED]:     'ended',
};

/** Mounts a visible YouTube player into the element with `domId`, once per video. */
export function useYouTubePlayer(videoId: string | null, domId: string): UseYouTubePlayerReturn {
  const [player,      setPlayer]      = useState<YTPlayer | null>(null);
  const [status,      setStatus]      = useState<YouTubeStatus>(videoId ? 'loading' : 'idle');
  const [errorCode,   setErrorCode]   = useState<number | null>(null);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration,    setDuration]    = useState(0);
  const [actualRate,  setActualRate]  = useState(1);
  const playerRef = useRef<YTPlayer | null>(null);

  useEffect(() => {
    if (!videoId) return;
    let abandoned = false;
    setStatus('loading');

    ensureYouTubeApi(() => {
      if (abandoned || !document.getElementById(domId)) return;
      playerRef.current = new window.YT.Player(domId, {
        videoId,
        width:  '100%',
        height: '100%',
        playerVars: { playsinline: 1, rel: 0, modestbranding: 1, iv_load_policy: 3, controls: 0, fs: 0 },
        events: {
          onReady: ({ target }) => {
            if (abandoned) return;
            playerRef.current = target;
            setPlayer(target);
            setStatus('ready');
          },
          onStateChange: ({ data }) => {
            if (abandoned) return;
            const next = STATE_TO_STATUS[data];
            if (next) setStatus(next);
          },
          onError: ({ data }) => {
            if (abandoned) return;
            setStatus('error');
            setErrorCode(data);
          },
        },
      });
    });

    return () => {
      abandoned = true;
      try { playerRef.current?.destroy(); } catch { /* already gone */ }
      playerRef.current = null;
      setPlayer(null);
    };
  }, [videoId, domId]);

  useEffect(() => {
    if (!player) return;
    let frame = 0;
    const tick = () => {
      setCurrentTime(player.getCurrentTime?.() ?? 0);
      const d = player.getDuration?.() ?? 0;
      if (d > 0) setDuration(d);
      setActualRate(player.getPlaybackRate?.() ?? 1);
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [player]);

  return { player, status, errorCode, currentTime, duration, actualRate };
}
