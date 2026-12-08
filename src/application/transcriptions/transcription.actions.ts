'use server';

import { revalidatePath, refresh } from 'next/cache';
import { transcriptionStore, type SaveTranscriptionInput } from '@/lib/transcription-store';

export async function getTranscriptionsAction() {
  return transcriptionStore.findAll();
}

export async function createTranscriptionAction(input: SaveTranscriptionInput): Promise<string> {
  const t = await transcriptionStore.create(input);
  revalidatePath('/fretboard');
  refresh();
  return t.id;
}

export async function updateTranscriptionAction(
  id: string,
  input: SaveTranscriptionInput,
): Promise<void> {
  await transcriptionStore.update(id, input);
  revalidatePath('/fretboard');
  refresh();
}

export async function deleteTranscriptionAction(id: string): Promise<void> {
  await transcriptionStore.delete(id);
  revalidatePath('/fretboard');
  refresh();
}
