export const dynamic = 'force-dynamic';

import type { Metadata } from 'next';
import { getTabsAction } from '@/application/tabs/tab.actions';
import { TabLibrary } from '@/components/TabLibrary';

export const metadata: Metadata = {
  title: 'Tabs — Guitar Practice',
  description: 'Write and keep guitar tablature',
};

export default async function TabsPage() {
  const tabs = await getTabsAction();
  return <TabLibrary tabs={tabs} />;
}
