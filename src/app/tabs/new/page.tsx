import type { Metadata } from 'next';
import { TabEditor } from '@/components/TabEditor';

export const metadata: Metadata = {
  title: 'New tab — Guitar Practice',
};

export default function NewTabPage() {
  return <TabEditor />;
}
