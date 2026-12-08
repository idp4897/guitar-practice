import { randomUUID } from 'crypto';
import { getDb, ensureDb } from '@/lib/db';
import type { TabCuePoint, TabMeasure, TabSheet } from '@/domain/tab/types';

export type { TabSheet, TabMeasure, TabCuePoint };

export interface CreateTabInput {
  title:       string;
  artist?:     string;
  tuningId:    string;
  measures:    TabMeasure[];
  youtubeUrl?: string;
  cuePoints:   TabCuePoint[];
}

export type UpdateTabInput = Partial<CreateTabInput>;

function stamp(): string {
  return new Date().toISOString();
}

function cleanOptional(value: string | undefined): string | undefined {
  return value?.trim() || undefined;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function rowToTab(row: Record<string, any>): TabSheet {
  return {
    id:         row.id as string,
    title:      row.title as string,
    artist:     (row.artist as string | null) ?? undefined,
    tuningId:   row.tuning as string,
    measures:   JSON.parse(row.measures as string) as TabMeasure[],
    youtubeUrl: (row.youtube_url as string | null) ?? undefined,
    cuePoints:  row.cue_points ? JSON.parse(row.cue_points as string) as TabCuePoint[] : [],
    createdAt:  row.created_at as string,
    updatedAt:  row.updated_at as string,
  };
}

export const tabStore = {
  findAll: async (): Promise<TabSheet[]> => {
    await ensureDb();
    const result = await getDb().execute('SELECT * FROM tabs ORDER BY updated_at DESC');
    return result.rows.map(rowToTab);
  },

  findById: async (id: string): Promise<TabSheet | undefined> => {
    await ensureDb();
    const result = await getDb().execute({ sql: 'SELECT * FROM tabs WHERE id = ?', args: [id] });
    return result.rows[0] ? rowToTab(result.rows[0]) : undefined;
  },

  create: async (input: CreateTabInput): Promise<TabSheet> => {
    await ensureDb();
    const now = stamp();
    const tab: TabSheet = {
      id:         randomUUID(),
      title:      input.title.trim(),
      artist:     cleanOptional(input.artist),
      tuningId:   input.tuningId,
      measures:   input.measures,
      youtubeUrl: cleanOptional(input.youtubeUrl),
      cuePoints:  input.cuePoints,
      createdAt:  now,
      updatedAt:  now,
    };
    await getDb().execute({
      sql: `INSERT INTO tabs
              (id, title, artist, tuning, measures, youtube_url, cue_points, created_at, updated_at)
            VALUES (?,?,?,?,?,?,?,?,?)`,
      args: [
        tab.id, tab.title, tab.artist ?? null, tab.tuningId, JSON.stringify(tab.measures),
        tab.youtubeUrl ?? null, JSON.stringify(tab.cuePoints), tab.createdAt, tab.updatedAt,
      ],
    });
    return tab;
  },

  update: async (id: string, input: UpdateTabInput): Promise<TabSheet> => {
    await ensureDb();
    const existing = await tabStore.findById(id);
    if (!existing) throw new Error(`Tab ${id} not found`);

    const updated: TabSheet = {
      ...existing,
      ...input,
      title:      (input.title ?? existing.title).trim(),
      artist:     'artist' in input ? cleanOptional(input.artist) : existing.artist,
      youtubeUrl: 'youtubeUrl' in input ? cleanOptional(input.youtubeUrl) : existing.youtubeUrl,
      updatedAt:  stamp(),
    };
    await getDb().execute({
      sql: `UPDATE tabs SET title = ?, artist = ?, tuning = ?, measures = ?,
              youtube_url = ?, cue_points = ?, updated_at = ?
            WHERE id = ?`,
      args: [
        updated.title, updated.artist ?? null, updated.tuningId, JSON.stringify(updated.measures),
        updated.youtubeUrl ?? null, JSON.stringify(updated.cuePoints), updated.updatedAt, id,
      ],
    });
    return updated;
  },

  delete: async (id: string): Promise<void> => {
    await ensureDb();
    await getDb().execute({ sql: 'DELETE FROM tabs WHERE id = ?', args: [id] });
  },
};
