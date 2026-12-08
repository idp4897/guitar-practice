'use server';

import { revalidatePath, refresh } from 'next/cache';
import { tabStore, type CreateTabInput, type UpdateTabInput } from '@/lib/tab-store';

export async function getTabsAction() {
  return tabStore.findAll();
}

export async function getTabAction(id: string) {
  return tabStore.findById(id);
}

export async function createTabAction(input: CreateTabInput): Promise<string> {
  const tab = await tabStore.create(input);
  revalidatePath('/tabs');
  refresh();
  return tab.id;
}

export async function updateTabAction(id: string, input: UpdateTabInput): Promise<void> {
  await tabStore.update(id, input);
  revalidatePath('/tabs');
  revalidatePath(`/tabs/${id}`);
  revalidatePath(`/tabs/${id}/edit`);
  refresh();
}

export async function deleteTabAction(id: string): Promise<void> {
  await tabStore.delete(id);
  revalidatePath('/tabs');
  refresh();
}
