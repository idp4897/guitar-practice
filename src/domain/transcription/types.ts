import type { FretPosition } from '@/domain/music/fretboard';

/** One step of a transcribed line: a pitch, or a break between phrases. */
export type TranscriptionEntry =
  | { id: string; kind: 'note'; midi: number; position?: FretPosition }
  | { id: string; kind: 'break' };

export interface Transcription {
  id:        string;
  title:     string;
  artist?:   string;
  tuningId:  string;
  entries:   TranscriptionEntry[];
  memo?:     string;
  createdAt: string;
  updatedAt: string;
}
