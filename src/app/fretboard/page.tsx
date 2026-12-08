export const dynamic = 'force-dynamic';

import type { Metadata } from 'next';
import { getTranscriptionsAction } from '@/application/transcriptions/transcription.actions';
import { FretboardNotesPage } from '@/components/FretboardNotesPage';

export const metadata: Metadata = {
  title: 'Fretboard Notes — Guitar Practice',
  description: 'Every note on the guitar neck up to fret 22, with a piano for finding and jotting down notes',
};

export default async function FretboardPage() {
  const transcriptions = await getTranscriptionsAction();
  return <FretboardNotesPage transcriptions={transcriptions} />;
}
