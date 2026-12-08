import { notFound } from 'next/navigation';
import { getTabAction } from '@/application/tabs/tab.actions';
import { TabEditor } from '@/components/TabEditor';

export default async function TabEditPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  const tab = await getTabAction(id);
  if (!tab) notFound();

  return <TabEditor key={tab.id} tab={tab} />;
}
