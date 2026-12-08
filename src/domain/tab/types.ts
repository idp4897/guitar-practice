// ─── Tab writing domain types ─────────────────────────────────────────────────

/**
 * One bar of tablature. `slots[slot][string]` holds the text written on that
 * string at that rhythmic position ('' = nothing played). String index follows
 * Tuning.strings: index 0 = string 6 (low), index 5 = string 1 (high).
 */
export interface TabMeasure {
  id:    string;
  slots: string[][];
}

/** A keyboard shortcut that jumps the play-along video to a part of the song. */
export interface TabCuePoint {
  id:       string;
  key:      string;   // '1'–'9'
  label?:   string;
  startSec: number;
}

export interface TabSheet {
  id:          string;
  title:       string;
  artist?:     string;
  tuningId:    string;
  measures:    TabMeasure[];
  youtubeUrl?: string;
  cuePoints:   TabCuePoint[];
  createdAt:   string;
  updatedAt:   string;
}

export interface TabCursor {
  measure: number;
  slot:    number;
  string:  number;
}

export type CursorMove = 'left' | 'right' | 'up' | 'down';
