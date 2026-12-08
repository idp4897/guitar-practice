import { notFound } from 'next/navigation';
import { getTabAction } from '@/application/tabs/tab.actions';
import { TabPlayer } from '@/components/TabPlayer';

export default async function TabPlayPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  const tab = await getTabAction(id);
  if (!tab) notFound();

  return <TabPlayer key={tab.id} tab={tab} />;
}
