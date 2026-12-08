import { randomUUID } from 'crypto';
import { getDb, ensureDb } from '@/lib/db';
import type { Transcription, TranscriptionEntry } from '@/domain/transcription/types';

export type { Transcription, TranscriptionEntry };

export interface SaveTranscriptionInput {
  title:    string;
  artist?:  string;
  tuningId: string;
  entries:  TranscriptionEntry[];
  memo?:    string;
}

const UNTITLED = 'Untitled';

function stamp(): string {
  return new Date().toISOString();
}

function cleanOptional(value: string | undefined): string | undefined {
  return value?.trim() || undefined;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function rowToTranscription(row: Record<string, any>): Transcription {
  return {
    id:        row.id as string,
    title:     row.title as string,
    artist:    (row.artist as string | null) ?? undefined,
    tuningId:  row.tuning as string,
    entries:   JSON.parse(row.entries as string) as TranscriptionEntry[],
    memo:      (row.memo as string | null) ?? undefined,
    createdAt: row.created_at as string,
    updatedAt: row.updated_at as string,
  };
}

function clean(input: SaveTranscriptionInput): SaveTranscriptionInput {
  return {
    title:    input.title.trim() || UNTITLED,
    artist:   cleanOptional(input.artist),
    tuningId: input.tuningId,
    entries:  input.entries,
    memo:     cleanOptional(input.memo),
  };
}

export const transcriptionStore = {
  findAll: async (): Promise<Transcription[]> => {
    await ensureDb();
    const result = await getDb().execute('SELECT * FROM transcriptions ORDER BY updated_at DESC');
    return result.rows.map(rowToTranscription);
  },

  create: async (input: SaveTranscriptionInput): Promise<Transcription> => {
    await ensureDb();
    const now = stamp();
    const t: Transcription = { id: randomUUID(), ...clean(input), createdAt: now, updatedAt: now };
    await getDb().execute({
      sql: `INSERT INTO transcriptions
              (id, title, artist, tuning, entries, memo, created_at, updated_at)
            VALUES (?,?,?,?,?,?,?,?)`,
      args: [
        t.id, t.title, t.artist ?? null, t.tuningId, JSON.stringify(t.entries),
        t.memo ?? null, t.createdAt, t.updatedAt,
      ],
    });
    return t;
  },

  update: async (id: string, input: SaveTranscriptionInput): Promise<void> => {
    await ensureDb();
    const t = clean(input);
    const result = await getDb().execute({
      sql: `UPDATE transcriptions
              SET title = ?, artist = ?, tuning = ?, entries = ?, memo = ?, updated_at = ?
            WHERE id = ?`,
      args: [
        t.title, t.artist ?? null, t.tuningId, JSON.stringify(t.entries),
        t.memo ?? null, stamp(), id,
      ],
    });
    if (result.rowsAffected === 0) throw new Error(`Transcription ${id} not found`);
  },

  delete: async (id: string): Promise<void> => {
    await ensureDb();
    await getDb().execute({ sql: 'DELETE FROM transcriptions WHERE id = ?', args: [id] });
  },
};
